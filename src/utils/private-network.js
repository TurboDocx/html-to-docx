/* oxlint-disable import/no-nodejs-modules, unicorn/prefer-node-protocol -- the browser builds stub these names */
/* eslint-disable promise/prefer-await-to-callbacks -- a connection's lookup takes one */
// Browser builds replace both modules with empty ones; see `isServer`.
import dns from 'dns';
import net from 'net';

// In a browser the page, not the server, makes the request, and CORS already governs it.
const isServer = typeof dns?.lookup === 'function' && typeof net?.isIP === 'function';

const PRIVATE_IPV4_RANGES = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT, and some clouds' metadata service
  ['127.0.0.0', 8],
  ['168.63.129.16', 32], // Azure's platform service
  ['169.254.0.0', 16], // link-local, and most clouds' metadata service
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3], // multicast and reserved
];

const toNumber = (ipv4) => ipv4.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);

const isPrivateIPv4 = (address) =>
  PRIVATE_IPV4_RANGES.some(([start, bits]) => {
    const size = 2 ** (32 - bits);
    return Math.floor(toNumber(address) / size) === Math.floor(toNumber(start) / size);
  });

// An IPv4 address inside an IPv6 one: mapped, or translated by NAT64.
const EMBEDDED_IPV4_REGEX = /^(?:::ffff:|64:ff9b::)([\da-f]{1,4}):([\da-f]{1,4})$/;
// Only 2000::/3 is public; 2001:0::/32 (Teredo) and 2002::/16 (6to4) wrap an IPv4 address.
const PUBLIC_IPV6_REGEX = /^(?!2001:(?:0:|:)|2002:)[23][\da-f]{3}:/;

const isPrivateIPv6 = (address) => {
  if (address.includes('%')) {
    return true; // A zone index: only link-local addresses have one.
  }
  // URL writes every spelling of an address the same way.
  const normalized = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const embedded = EMBEDDED_IPV4_REGEX.exec(normalized);
  if (embedded) {
    const [high, low] = embedded.slice(1).map((part) => Number.parseInt(part, 16));
    return isPrivateIPv4(
      [high, low].flatMap((part) => [Math.floor(part / 256), part % 256]).join('.')
    );
  }
  return !PUBLIC_IPV6_REGEX.test(normalized);
};

/**
 * Whether an IP address belongs to this machine or a private network. Anything that is not an
 * IP address counts as private.
 *
 * @param {string} address - The address, IPv6 without brackets
 * @returns {boolean} True when the address may not be requested
 */
export const isPrivateAddress = (address) => {
  const version = net.isIP(address);
  if (version === 0) {
    return true;
  }
  return version === 4 ? isPrivateIPv4(address) : isPrivateIPv6(address);
};

const refusal = (message) => Object.assign(new Error(message), { isRefusedAddress: true });

/**
 * Request options for axios that keep a download off this machine and its private network. The
 * address is checked as the connection is made, on every redirect too, so a host name cannot
 * resolve to one address for the check and another for the request.
 *
 * @param {Object} params - The request
 * @param {string} params.url - The URL about to be requested
 * @param {boolean} params.allowPrivateNetwork - Leave the address unchecked
 * @returns {Object} Options to merge into the axios request
 * @throws {Error} With `isRefusedAddress` when the URL itself may not be requested
 */
export const downloadOptions = ({ url, allowPrivateNetwork }) => {
  if (!isServer) {
    return {};
  }
  if (/^\s*data:/i.test(url)) {
    return { adapter: 'fetch' }; // Makes no request; axios's http adapter rejects `;utf8`.
  }
  if (allowPrivateNetwork) {
    return {};
  }

  let requestedHost;
  const assertAllowed = (href) => {
    let parsed;
    try {
      parsed = new URL(href);
    } catch {
      throw refusal('Invalid image URL');
    }
    requestedHost = parsed.hostname.replaceAll(/^\[|\]$/g, '');
    // Node does not look an IP address up, and a proxy looks names up itself, so these are checked
    // here.
    if (
      (net.isIP(requestedHost) && isPrivateAddress(requestedHost)) ||
      /(?:^|\.)localhost\.?$/i.test(requestedHost)
    ) {
      throw refusal(
        `${requestedHost} is on a private network (see imageProcessing.allowPrivateNetwork)`
      );
    }
  };
  assertAllowed(url);

  return {
    // The checks below are this adapter's: axios's others would ignore them.
    adapter: 'http',
    // A new connection each time: one the application holds open to a private host would be reused
    // without a lookup.
    httpAgent: false,
    httpsAgent: false,
    beforeRedirect: ({ href }) => assertAllowed(href),
    lookup: (hostname, options, callback) => {
      dns.lookup(hostname, options, (error, address, family) => {
        const addresses = Array.isArray(address) ? address : [{ address, family }];
        // Another host is the proxy the operator configured, which resolves the URL's itself.
        if (
          !error &&
          hostname === requestedHost &&
          addresses.some((entry) => isPrivateAddress(entry.address))
        ) {
          callback(
            refusal(`${hostname} is on a private network (see imageProcessing.allowPrivateNetwork)`)
          );
          return;
        }
        callback(error, address, family);
      });
    },
  };
};
