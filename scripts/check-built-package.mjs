/* oxlint-disable node/no-top-level-await, no-await-in-loop, import/no-dynamic-require, func-name-matching, no-console, node/no-process-env, eslint-js/no-restricted-syntax -- a script, run one case at a time */
// The private-network check depends on how the package is bundled (see rollup.config.js), and so does
// running without Node's globals. The Jest tests, running the sources in Node, see neither. Run after
// a build, on the files users load.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import vm from 'node:vm';

import JSZip from 'jszip';

const require = createRequire(import.meta.url);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const requests = [];
let redirectTo;
const server = http.createServer((request, response) => {
  requests.push(request.headers.host.split(':')[0]);
  const to = request.url === '/a.png' ? redirectTo : undefined;
  response.writeHead(to ? 302 : 200, to ? { location: to } : {});
  response.end(to ? undefined : PNG);
});
await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});
const { port } = server.address();

// Stands in for the internet: these hosts are public, and this server answers for them.
const { createConnection } = http.Agent.prototype;
http.Agent.prototype.createConnection = function connect(options, ...rest) {
  return options.host.endsWith('.example')
    ? net.connect(port, '127.0.0.1')
    : createConnection.call(this, options, ...rest);
};

const CASES = [
  { src: 'http://public.example/a.png', loads: true, reaches: ['public.example'] },
  {
    src: 'http://public.example/a.png',
    to: 'http://other.example/b.png',
    loads: true,
    reaches: ['public.example', 'other.example'],
  },
  {
    src: 'http://public.example/a.png',
    to: `http://127.0.0.1:${port}/b.png`,
    loads: false,
    reaches: ['public.example'],
  },
  {
    src: 'http://public.example/a.png',
    to: `http://localhost:${port}/b.png`,
    loads: false,
    reaches: ['public.example'],
  },
  { src: `http://localhost:${port}/a.png`, loads: false, reaches: [] },
  { src: `http://127.0.0.1:${port}/a.png`, loads: false, reaches: [] },
  {
    src: `http://localhost:${port}/a.png`,
    allowPrivateNetwork: true,
    loads: true,
    reaches: ['localhost'],
  },
  ...[false, true].map((allowPrivateNetwork) => ({
    src: `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>`,
    allowPrivateNetwork,
    // Bold text: a paragraph of its own takes base64 pictures only.
    wrap: 'b',
    loads: true,
    reaches: [],
  })),
];

const { error, warn } = console;
console.error = () => {};
console.warn = () => {};
for (const file of ['html-to-docx.umd.js', 'html-to-docx.esm.js']) {
  const path = `../dist/${file}`;
  const loaded = file.includes('esm') ? await import(path) : require(path);
  const HTMLtoDOCX = loaded.default ?? loaded;
  for (const { src, to, allowPrivateNetwork, wrap = 'span', loads, reaches } of CASES) {
    requests.length = 0;
    redirectTo = to;
    const docx = await HTMLtoDOCX(`<p><${wrap}>text<img src="${src}"></${wrap}></p>`, null, {
      imageProcessing: { maxRetries: 1, allowPrivateNetwork },
    });
    const zip = await JSZip.loadAsync(docx);
    const xml = await zip.file('word/document.xml').async('string');
    assert.deepEqual(requests, reaches, `${file}: requests made for ${src} (to ${to})`);
    assert.equal(xml.includes('<w:drawing'), loads, `${file}: image from ${src} (to ${to})`);
  }
}

// A proxy that refuses each connection: the picture is left out, and the document is still written.
const tunnels = [];
server.on('connect', (request, socket) => {
  tunnels.push(request.url);
  socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
});
const proxy = `http://127.0.0.1:${port}`;
Object.assign(process.env, { https_proxy: proxy, HTTPS_PROXY: proxy, no_proxy: '', NO_PROXY: '' });
for (const file of ['html-to-docx.umd.js', 'html-to-docx.esm.js']) {
  const path = `../dist/${file}`;
  const loaded = file.includes('esm') ? await import(path) : require(path);
  const HTMLtoDOCX = loaded.default ?? loaded;
  tunnels.length = 0;
  const docx = await HTMLtoDOCX(
    '<p><b>text<img src="https://public.example/a.png"></b></p>',
    null,
    {
      imageProcessing: { maxRetries: 1 },
    }
  );
  assert.ok(docx.length > 0, `${file}: writes the document`);
  assert.deepEqual(tunnels, ['public.example:443'], `${file}: uses the proxy`);
}

// Resolvers that do not read a package's `exports`, such as Jest 27's, find main entries only.
const umd = await readFile(new URL('../dist/html-to-docx.umd.js', import.meta.url), 'utf8');
const required = [...umd.matchAll(/\brequire\("([^"]+)"\)/g)].map(([, name]) => name);
assert.ok(required.includes('htmlparser2'), 'the packages the UMD build requires are found');
assert.deepEqual(
  required.filter((name) => /^(?:@[^/]+\/)?[^/@]+\//.test(name)),
  [],
  'the UMD build requires no file inside a package'
);

Object.assign(console, { error, warn });
server.close();
server.closeAllConnections();
console.log('Built package: private addresses are refused, public ones load.');

// A page has none of Node's globals, and not every bundler adds them: Vite does not. A page that
// brings its own Buffer gets the document as one of those.
const html = `<p>text</p><p><img src="data:image/png;base64,${PNG.toString('base64')}"></p>`;
const convertInPage = async ({ name, globals = {} }) => {
  const page = vm.createContext({
    Blob,
    TextDecoder,
    TextEncoder,
    URL,
    clearTimeout,
    console,
    crypto: webcrypto,
    location: new URL('http://localhost/'),
    setTimeout,
    html,
    ...globals,
  });
  vm.runInContext(
    `var window = globalThis, self = globalThis;
    function XMLHttpRequest() {}
    XMLHttpRequest.prototype.open = () => {};`,
    page
  );
  const bundle = await readFile(new URL(`../dist/${name}`, import.meta.url), 'utf8');
  // A context runs scripts, not modules, so the module gets a scope of its own from a function.
  const script = bundle.replace(
    /export\s*\{\s*([\w$]+) as default\s*\}/,
    'globalThis.HTMLToDOCX = $1;'
  );
  vm.runInContext(name.includes('.esm.') ? `(() => {'use strict';${script}\n})();` : script, page);
  return vm.runInContext('HTMLToDOCX(html)', page);
};

for (const name of ['html-to-docx.browser.js', 'html-to-docx.browser.esm.js']) {
  const blob = await convertInPage({ name });
  assert.ok(blob instanceof Blob, `${name}: gives a Blob`);
  const pageZip = await JSZip.loadAsync(await blob.arrayBuffer());
  const pageXml = await pageZip.file('word/document.xml').async('string');
  assert.ok(pageXml.includes('>text</w:t>'), `${name}: writes the text`);
  assert.ok(pageXml.includes('<w:drawing'), `${name}: writes the picture`);

  const buffer = await convertInPage({ name, globals: { Buffer } });
  assert.ok(buffer instanceof Buffer, `${name}: gives the page's own kind of Buffer`);
}
console.log('Built package: the browser builds run without the globals of Node.');
