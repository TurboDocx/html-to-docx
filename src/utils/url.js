/**
 * Whether a string holds an http(s) link with a dot after it. Written without one large pattern:
 * that took minutes to reject a long string.
 *
 * @param {*} urlString - The value to check
 * @returns {boolean} True when it holds one
 */
const isValidUrl = (urlString) =>
  typeof urlString === 'string' &&
  urlString.split(/\s/).some((part) => {
    const start = part.search(/https?:\/\//i);
    return start !== -1 && /\.\w/.test(part.slice(start));
  });

// eslint-disable-next-line import/prefer-default-export
export { isValidUrl };
