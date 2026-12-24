/**
 * An <svg> in the HTML: the file it becomes, its size, and what is kept of it.
 */
import { briefs, render } from './helpers/render';

const NATIVE = { svgHandling: 'native' };

const convert = async ({ svg, imageProcessing = NATIVE }) => {
  const { body, names, zip } = await render({ html: svg, options: { imageProcessing } });
  const files = names.filter((name) => /^word\/media\/.+\.svg$/.test(name));
  const written = await Promise.all(files.map((name) => zip.file(name).async('string')));
  // The converter writes the file twice today, under two names.
  return { extents: briefs(body, 'wp:extent'), files: [...new Set(written)] };
};
const spies = () =>
  Object.fromEntries(
    ['log', 'warn', 'error'].map((level) => [
      level,
      jest.spyOn(console, level).mockImplementation(() => {}),
    ])
  );

describe('the file', () => {
  const wrapped = (content) =>
    content
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4">${content}</svg>`
      : '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" />';

  it.each([
    { content: '', written: '' },
    {
      content: '<g></g><title></title><defs></defs>',
      written: '<g></g><title></title><defs></defs>',
    },
    { content: '<path d="M0 0"></path>', written: '<path d="M0 0" />' },
    {
      content: '<text x="1">a &lt; b &amp; c</text>',
      written: '<text x="1">a &lt; b &amp; c</text>',
    },
    {
      content: '<rect style="fill: red; stroke: blue"/>',
      written: '<rect style="fill:red;stroke:blue" />',
    },
    { content: '<!-- note --><g><circle r="3"/></g>', written: '<g><circle r="3" /></g>' },
    { content: '<rect fill="" x="0"/>', written: '<rect x="0" />' },
    { content: '<script>1</script><blink>x</blink><g></g>', written: '<g></g>' },
  ])('$content', async ({ content, written }) => {
    const { files } = await convert({ svg: `<svg width="4" height="4">${content}</svg>` });
    expect(files).toStrictEqual([wrapped(written)]);
  });
});

describe('the size', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { size: 'width="40" height="20"', extent: 'wp:extent[cx=381000 cy=190500]' },
    // 40.7px is measured as 41, 2in as 192.
    { size: 'width="40.7px" height="2in"', extent: 'wp:extent[cx=390525 cy=1828800]' },
    {
      size: 'width="7" height="9" style="width: auto; height: auto"',
      extent: 'wp:extent[cx=66675 cy=85725]',
    },
  ])('$size', async ({ size, extent }) => {
    const { extents } = await convert({ svg: `<svg ${size}><rect/></svg>` });
    expect(extents).toStrictEqual([extent]);
  });

  // The attribute whitelist is compared in lower case, so viewBox does not survive it.
  it.each([
    '',
    'width="40"',
    'width="abc"',
    'width="0" height="0"',
    'viewBox="0 0 60 30"',
    'width="30" viewBox="0 0 60 30"',
    'viewBox="0 0 60"',
    'viewBox="a b c d"',
    'viewBox="0 0 0 -3"',
    'style="width: 80px; height: 40px"',
  ])('draws nothing without a width and a height it can read: <svg %s>', async (size) => {
    const { warn } = spies();
    const { extents } = await convert({ svg: `<svg ${size}><rect/></svg>` });
    expect(extents).toStrictEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^\[BUILDRUN\] Invalid image properties for: data:image\/svg\+xml/)
    );
  });
});

describe('verboseLogging', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('names everything the sanitizer took out', async () => {
    const { log, warn } = spies();
    await convert({
      svg: '<svg width="4" height="4"><script>1</script><blink>x</blink><rect onclick="x" foo="1"/><a xlink:href="vbscript:x"><text>t</text></a></svg>',
      imageProcessing: { ...NATIVE, verboseLogging: true },
    });
    expect(warn.mock.calls.flat()).toStrictEqual([
      '[SVG SANITIZER] Blocked dangerous element: <script>',
      '[SVG SANITIZER] Removed non-whitelisted element: <blink>',
      '[SVG SANITIZER] Removed event handler: onclick="x"',
      '[SVG SANITIZER] Removed non-whitelisted attribute: foo="1"',
      '[SVG SANITIZER] Blocked dangerous protocol in xlink:href: vbscript:x',
    ]);
    expect(log.mock.calls.flat()).toStrictEqual([
      '[CACHE] Initialized LRU cache: 100 entries, 20MB max',
      '[SVG SANITIZER] Removed 2 unsafe attribute(s) from <rect>',
      '[SVG SANITIZER] Removed 1 unsafe attribute(s) from <a>',
      '[SVG SANITIZER] Removed 2 child element(s) from <svg>',
      '[SVG] Sanitization completed successfully',
      '[DEBUG] Serialized SVG (96 chars): <svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect /><a><text>t</text></a></svg>...',
    ]);
  });

  it('warns of text that reads like a script', async () => {
    const { warn } = spies();
    await convert({
      svg: '<svg width="4" height="4"><text>javascript: a language</text></svg>',
      imageProcessing: { ...NATIVE, verboseLogging: true },
    });
    expect(warn.mock.calls).toStrictEqual([
      ['[SVG] Validation warnings:', ['Contains javascript: protocol']],
    ]);
  });

  it('is silent without it', async () => {
    const { log, warn, error } = spies();
    await convert({ svg: '<svg width="4" height="4"><script>1</script><rect foo="1"/></svg>' });
    expect([log, warn, error].flatMap((spy) => spy.mock.calls)).toStrictEqual([]);
  });
});
