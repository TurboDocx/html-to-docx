/**
 * Pictures: how large they come out, what becomes of the ones that cannot be used, and downloads.
 *
 * By hand: a pixel is 9525 EMU, a point 12700, an inch 914400. A centimetre goes through whole
 * points (1cm = 28.35pt, 5cm = 142pt).
 */
import axios from 'axios';

import { dataUrl, pngOfSize, pngUrl } from './helpers/images';
import { briefs, render } from './helpers/render';
import {
  getMimeType,
  guessMimeTypeFromBase64,
  measureImage,
  parseSVGDimensions,
} from '../src/utils/image';

jest.mock('axios');

const LAYOUTS = [
  { layout: 'default layout', options: {} },
  { layout: 'browserLayout', options: { browserLayout: true } },
];
const extentOf = async ({ html, options }) => {
  const { body } = await render({ html, options });
  return briefs(body, 'wp:extent');
};
const mediaOf = (names) => names.filter((name) => /^word\/media\/./.test(name));

const quiet = () => {
  const logs = [];
  ['log', 'warn', 'error'].forEach((level) => {
    jest.spyOn(console, level).mockImplementation((...parts) => {
      logs.push(`${level}: ${parts.join(' ')}`);
    });
  });
  return logs;
};

describe('the size of a 400 x 200 picture', () => {
  const PICTURE = pngUrl(400, 200);
  const inPixels = (width, height) => `wp:extent[cx=${width * 9525} cy=${height * 9525}]`;

  describe.each(LAYOUTS)('$layout', ({ options }) => {
    it.each([
      { attributes: '', extent: inPixels(400, 200) },
      { attributes: 'width="200"', extent: inPixels(200, 100) },
      { attributes: 'height="50"', extent: inPixels(100, 50) },
      { attributes: 'width="200" height="50"', extent: inPixels(200, 50) },
      { attributes: 'width="50%"', extent: inPixels(200, 100) },
      { attributes: 'width="2in"', extent: 'wp:extent[cx=1828800 cy=914400]' },
      { attributes: 'width="5cm"', extent: 'wp:extent[cx=1803400 cy=901700]' },
      { attributes: 'width="60pt"', extent: 'wp:extent[cx=762000 cy=381000]' },
      { attributes: 'width="bogus"', extent: inPixels(400, 200) },
      { attributes: 'style="width: 50%"', extent: inPixels(200, 100) },
      { attributes: 'style="height: 50%"', extent: inPixels(200, 100) },
      { attributes: 'style="width: 30pt"', extent: 'wp:extent[cx=381000 cy=190500]' },
      { attributes: 'style="width: 1in; height: 2cm"', extent: 'wp:extent[cx=914400 cy=723900]' },
      { attributes: 'style="width: auto"', extent: inPixels(400, 200) },
      { attributes: 'style="height: auto"', extent: inPixels(400, 200) },
      { attributes: 'style="width: auto; height: auto"', extent: inPixels(400, 200) },
      { attributes: 'style="max-width: 100px"', extent: inPixels(100, 50) },
      { attributes: 'style="width: 300px; max-width: 100px"', extent: inPixels(100, 50) },
      { attributes: 'style="width: 50px; max-width: 100px"', extent: inPixels(50, 25) },
      { attributes: 'style="max-height: 50px"', extent: inPixels(100, 50) },
      { attributes: 'style="height: 150px; max-height: 50px"', extent: inPixels(100, 50) },
      { attributes: 'style="height: 30px; max-height: 50px"', extent: inPixels(60, 30) },
      { attributes: 'style="color: red"', extent: inPixels(400, 200) },
      { attributes: 'width="x" height="y"', extent: inPixels(400, 200) },
      { attributes: 'style="width: x; height: auto"', extent: inPixels(400, 200) },
      { attributes: 'style="width: 100px; height: 50%"', extent: inPixels(100, 100) },
      // `auto` is the natural size of that side, not what the other side makes of it.
      { attributes: 'width="100" style="height: auto"', extent: inPixels(100, 200) },
      { attributes: 'width="100" style="width: auto"', extent: inPixels(400, 50) },
    ])('<img $attributes>', async ({ attributes, extent }) => {
      await expect(
        extentOf({ html: `<p><img src="${PICTURE}" ${attributes}></p>`, options })
      ).resolves.toStrictEqual([extent]);
    });
  });

  // 8640 twips lie between the margins (5486400 EMU), and 12960 between top and bottom (8229600).
  it('fits a wide picture between the margins', async () => {
    const html = `<p><img src="${pngUrl(1000, 500)}"></p>`;
    await expect(extentOf({ html })).resolves.toStrictEqual(['wp:extent[cx=5486400 cy=2743200]']);
    await expect(extentOf({ html, options: { browserLayout: true } })).resolves.toStrictEqual([
      'wp:extent[cx=5486400 cy=2743200]',
    ]);
  });

  it('fits a tall picture on the page in browserLayout only', async () => {
    const html = `<p><img src="${pngUrl(100, 2000)}"></p>`;
    await expect(extentOf({ html })).resolves.toStrictEqual([inPixels(100, 2000)]);
    await expect(extentOf({ html, options: { browserLayout: true } })).resolves.toStrictEqual([
      'wp:extent[cx=411480 cy=8229600]',
    ]);
  });

  it('fits a declared width between the margins in browserLayout only', async () => {
    const html = `<p><img src="${PICTURE}" style="width: 2000px"></p>`;
    await expect(extentOf({ html })).resolves.toStrictEqual([inPixels(2000, 1000)]);
    await expect(extentOf({ html, options: { browserLayout: true } })).resolves.toStrictEqual([
      'wp:extent[cx=5486400 cy=2743200]',
    ]);
  });
});

const PLACES = [
  { place: 'a paragraph', around: (image) => `<p>before</p><p>${image}</p><p>after</p>` },
  { place: 'a span', around: (image) => `<p>before<span>${image}</span>after</p>` },
  { place: 'a strong', around: (image) => `<p>before</p><strong>${image}</strong><p>after</p>` },
  { place: 'a link', around: (image) => `<p>before<a href="#x">${image}</a>after</p>` },
  {
    place: 'a table cell',
    around: (image) => `<table><tr><td>before${image}after</td></tr></table>`,
  },
  {
    place: 'a figure in a table cell',
    around: (image) => `<table><tr><td>before<figure>${image}</figure>after</td></tr></table>`,
  },
  { place: 'a figure', around: (image) => `<p>before</p><figure>${image}</figure><p>after</p>` },
  { place: 'the body', around: (image) => `<p>before</p>${image}<p>after</p>` },
  { place: 'a list item', around: (image) => `<p>before</p><ul><li>${image}</li></ul>after` },
];

describe.each(PLACES)('a picture that cannot be used, in $place', ({ around }) => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { what: 'a web page', src: dataUrl({ content: '<!DOCTYPE html><p>404</p>' }) },
    { what: 'a web page without a doctype', src: dataUrl({ content: '<html><p>404</p>' }) },
    { what: 'text', src: dataUrl({ content: 'this is not a picture' }) },
    { what: 'a truncated file', src: dataUrl({ content: pngOfSize({}).subarray(0, 12) }) },
    { what: 'a picture without a width', src: pngUrl(0, 10) },
    { what: 'nothing', src: 'data:image/png;base64,=' },
  ])('leaves out $what, says so, and keeps the text around it', async ({ src }) => {
    const logs = quiet();
    const { body } = await render({ html: around(`<img src="${src}">`) });
    expect(briefs(body, 'w:drawing')).toStrictEqual([]);
    expect(briefs(body, 'w:t')).toStrictEqual(['t"before"', 't"after"']);
    expect(logs.filter((line) => /^(warn|error): /.test(line))).toHaveLength(1);
  });

  it('leaves out one that cannot be downloaded, asking for it once', async () => {
    const logs = quiet();
    axios.get.mockReset();
    axios.get.mockRejectedValue(Object.assign(new Error('refused'), { request: {} }));
    const image = '<img src="https://example.com/a.png">';
    const { body, names } = await render({
      html: `${around(image)}${around(image)}`,
      options: { imageProcessing: { maxRetries: 1 } },
    });
    expect(briefs(body, 'w:drawing')).toStrictEqual([]);
    expect(briefs(body, 'w:t')).toStrictEqual(['t"before"', 't"after"', 't"before"', 't"after"']);
    expect(mediaOf(names)).toStrictEqual([]);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain('after 1 attempts: Network error: refused');
  });

  it('writes one that can be downloaded, once', async () => {
    axios.get.mockReset();
    axios.get.mockResolvedValue({ data: pngOfSize({ width: 40, height: 20 }) });
    const image = '<img src="https://example.com/a.png" alt="A dot">';
    const { body, zip, names } = await render({ html: `${around(image)}${around(image)}` });
    expect(briefs(body, 'wp:extent')).toStrictEqual([
      'wp:extent[cx=381000 cy=190500]',
      'wp:extent[cx=381000 cy=190500]',
    ]);
    expect(briefs(body, 'w:t')).toStrictEqual(['t"before"', 't"after"', 't"before"', 't"after"']);
    const files = await Promise.all(
      mediaOf(names).map((name) => zip.file(name).async('nodebuffer'))
    );
    expect(files).not.toHaveLength(0);
    files.forEach((file) => expect(file).toStrictEqual(pngOfSize({ width: 40, height: 20 })));
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});

describe('an SVG file', () => {
  const svgUrl = (size) =>
    dataUrl({
      type: 'image/svg+xml',
      content: `<svg xmlns="http://www.w3.org/2000/svg" ${size}></svg>`,
    });
  const options = { imageProcessing: { svgHandling: 'native' } };

  it.each([
    { size: 'width="20" height="10"', extent: 'wp:extent[cx=190500 cy=95250]' },
    { size: 'height="10" viewBox="0 0 20 10"', extent: 'wp:extent[cx=190500 cy=95250]' },
    { size: 'width="10" viewBox="0 0 20 10"', extent: 'wp:extent[cx=95250 cy=47625]' },
    { size: 'width="10foo" height="5"', extent: 'wp:extent[cx=95250 cy=47625]' },
  ])('of $size', async ({ size, extent }) => {
    const { body, names } = await render({ html: `<p><img src="${svgUrl(size)}"></p>`, options });
    expect(briefs(body, 'wp:extent')).toStrictEqual([extent]);
    expect(mediaOf(names).every((name) => name.endsWith('.svg'))).toBe(true);
  });

  it.each([
    'viewBox="1 2 3"',
    'viewBox="a b c d"',
    'width="10" viewBox="0 0 0 0"',
    'width="10" height="x" viewBox="0 0 5"',
  ])('of no size it can read (%s) is left out', async (size) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const html = `<p><img src="${svgUrl(size)}"></p>`;
    await expect(extentOf({ html, options })).resolves.toStrictEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  // What sharp is asked to draw when it is installed: 300 x 150 where nothing says.
  it.each([
    { size: 'width="10foo" height="5"', width: 10, height: 5 },
    { size: 'width="1in" height="72pt"', width: 96, height: 96 },
    { size: 'height="10" viewBox="0 0 20 10"', width: 20, height: 10 },
    { size: 'width="10" viewBox="0 0 20 10"', width: 10, height: 5 },
    { size: 'viewBox="0 0 20 10"', width: 20, height: 10 },
    { size: 'viewBox="1 2 3"', width: 300, height: 150 },
    { size: 'width="10" viewBox="0 0 0 0"', width: 10, height: 150 },
    { size: '', width: 300, height: 150 },
  ])('is measured from its text: <svg $size>', ({ size, width, height }) => {
    expect(parseSVGDimensions(`<svg ${size}></svg>`)).toStrictEqual({ width, height });
  });
});

describe('a picture in browserLayout', () => {
  const BL = { browserLayout: true };
  const image = (attributes, url = pngUrl(20, 10)) => `<p><img src="${url}" ${attributes}></p>`;
  const written = async ({ html, name }) => {
    const { body } = await render({ html, options: BL });
    return briefs(body, name);
  };

  it.each([
    { crop: 'data-crop-left="1"', left: 0 },
    { crop: 'data-crop-left="1.5"', left: 0 },
    { crop: 'data-crop-left="0.5"', left: 50000 },
  ])('is cropped by a fraction below 1: $crop', async ({ crop, left }) => {
    await expect(written({ html: image(crop), name: 'a:srcRect' })).resolves.toStrictEqual([
      `a:srcRect[b=0 l=${left} r=0 t=0]`,
    ]);
  });

  it('fits on the page together with its border', async () => {
    // 9in between the margins is 8229600; a 10px border above and below takes 190500 of it.
    const html = image('data-border-width="10" data-border-color="#666666"', pngUrl(20, 2000));
    await expect(written({ html, name: 'wp:extent' })).resolves.toStrictEqual([
      'wp:extent[cx=80391 cy=8039100]',
    ]);
  });

  it('has its size, at no offset, when it is behind the text', async () => {
    const html = image('data-wrap="behind"');
    await expect(written({ html, name: 'wp:extent' })).resolves.toStrictEqual([
      'wp:extent[cx=190500 cy=95250]',
    ]);
    await expect(written({ html, name: 'wp:posOffset' })).resolves.toStrictEqual([
      'wp:posOffset"0"',
      'wp:posOffset"0"',
    ]);
  });

  it('is as transparent as it says, down to 1%', async () => {
    const html = image('data-transparency="1"') + image('data-transparency="0"');
    await expect(written({ html, name: 'a:alphaModFix' })).resolves.toStrictEqual([
      'a:alphaModFix[amt=99000]',
    ]);
  });

  it('leaves its paragraph the margins that are given, and no others', async () => {
    const html = `${image('')}<p style="margin: 10px 0"><img src="${pngUrl(20, 10)}"></p>`;
    await expect(written({ html, name: 'w:spacing' })).resolves.toStrictEqual([
      'spacing[line=240 before=0 after=0 lineRule=auto]',
      'spacing[line=240 before=150 after=150 lineRule=auto]',
    ]);
  });
});

describe('the name of the file', () => {
  it.each(['application/octet-stream', 'png'])('is a .png for the type %s', async (type) => {
    const html = `<p><img src="${dataUrl({
      type,
      content: pngOfSize({ width: 4, height: 2 }),
    })}"></p>`;
    const { names } = await render({ html });
    expect(mediaOf(names)).toStrictEqual([expect.stringMatching(/\.png$/)]);
  });
});

describe('downloads', () => {
  const HTML = '<p><img src="https://example.com/a.png"></p>';
  const refused = () => Object.assign(new Error('refused'), { request: {} });

  beforeEach(() => {
    axios.get.mockReset();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('asks for bytes, within the limits, and takes only a 200', async () => {
    axios.get.mockResolvedValue({ data: pngOfSize({ width: 4, height: 2 }) });
    await render({
      html: HTML,
      options: { imageProcessing: { downloadTimeout: 3000, maxImageSize: 5000000 } },
    });
    const [[url, { validateStatus, ...request }]] = axios.get.mock.calls;
    expect(url).toBe('https://example.com/a.png');
    // How it keeps off private addresses is in untrusted-input.test.js.
    expect(request).toMatchObject({
      responseType: 'arraybuffer',
      timeout: 3000,
      maxContentLength: 5000000,
      maxBodyLength: 5000000,
    });
    expect([200, 201, 204, 206, 301, 404].map((status) => validateStatus(status))).toStrictEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('takes the default limits when imageProcessing is false', async () => {
    axios.get.mockResolvedValue({ data: pngOfSize({ width: 4, height: 2 }) });
    const { body } = await render({
      html: PLACES.map(({ around }, index) =>
        around(`<img src="https://example.com/${index}.png">`)
      ).join(''),
      options: { imageProcessing: false },
    });
    expect(briefs(body, 'wp:extent')).toHaveLength(PLACES.length);
    expect(axios.get).toHaveBeenCalledTimes(PLACES.length);
    axios.get.mock.calls.forEach(([, request]) =>
      expect(request).toMatchObject({ timeout: 5000, maxContentLength: 10 * 1024 * 1024 })
    );
  });

  it.each(['favicon.ico', 'drawing.psd', 'film.mp4'])(
    'leaves out %s in a paragraph: its type is not one it reads',
    async (file) => {
      const logs = quiet();
      axios.get.mockResolvedValue({ data: pngOfSize({ width: 4, height: 2 }) });
      const html = `<p><img src="https://example.com/${file}">a</p>`;
      const { body } = await render({ html });
      expect(briefs(body, 'w:drawing')).toStrictEqual([]);
      expect(briefs(body, 'w:t')).toStrictEqual(['t"a"']);
      expect(logs).toStrictEqual([
        expect.stringMatching(/^warn: \[BUILDPARAGRAPH\] Invalid cached data URL: data:/),
      ]);
    }
  );

  it('tries again with a longer timeout, and reports the figures when asked to', async () => {
    const logs = quiet();
    axios.get
      .mockRejectedValueOnce(refused())
      .mockResolvedValue({ data: pngOfSize({ width: 4, height: 2 }) });
    const { body } = await render({
      html: `${HTML}${HTML}<p><img src="https://example.com/b.png"></p>`,
      options: { imageProcessing: { maxRetries: 2, downloadTimeout: 1000, verboseLogging: true } },
    });
    expect(briefs(body, 'wp:extent')).toHaveLength(3);
    expect(axios.get.mock.calls.map(([url, { timeout }]) => [url, timeout])).toStrictEqual([
      ['https://example.com/a.png', 1000],
      ['https://example.com/a.png', 2000],
      ['https://example.com/b.png', 1000],
    ]);
    expect(logs).toStrictEqual(
      expect.arrayContaining([
        'log: [RETRY] Attempt 1/2 failed for https://example.com/a.png: Network error: refused',
        'log: [RETRY] Waiting 500ms before retry...',
        'log: [RETRY] Success on attempt 2 for: https://example.com/a.png',
        'log: [CACHE] Using cached image data for: https://example.com/a.png',
      ])
    );
    // eslint-disable-next-line no-console
    expect(console.log).toHaveBeenLastCalledWith('[CACHE] Image processing statistics:', {
      totalImages: 2,
      successful: 2,
      failed: 0,
      cacheHitRatio: 'Cache prevented duplicate downloads',
      retries: { totalAttempts: 3, successAfterRetry: 1, finalFailures: 0 },
    });
  });

  it('reports a failure and the pictures it skipped for it', async () => {
    const logs = quiet();
    axios.get.mockRejectedValue(refused());
    await render({
      html: `${HTML}${HTML}`,
      options: { imageProcessing: { maxRetries: 1, verboseLogging: true } },
    });
    expect(logs).toContain(
      'log: [CACHE] Skipping previously failed image in this document: https://example.com/a.png'
    );
    // eslint-disable-next-line no-console
    expect(console.log).toHaveBeenLastCalledWith('[CACHE] Image processing statistics:', {
      totalImages: 1,
      successful: 0,
      failed: 1,
      cacheHitRatio: 'No duplicates found',
      retries: { totalAttempts: 1, successAfterRetry: 0, finalFailures: 1 },
    });
  });

  it.each([
    { error: { code: 'ECONNABORTED' }, message: 'Request timeout after 5000ms' },
    {
      error: { response: { status: 404, statusText: 'Not Found' } },
      message: 'HTTP 404: Not Found',
    },
    { error: { request: {} }, message: 'Network error: refused' },
    { error: {}, message: 'refused' },
  ])('says why: $message', async ({ error, message }) => {
    const logs = quiet();
    axios.get.mockRejectedValue(Object.assign(new Error('refused'), error));
    await render({ html: HTML, options: { imageProcessing: { maxRetries: 1 } } });
    expect(logs).toContain(
      `error: [ERROR] downloadAndCacheImage: Failed to convert URL to base64 after 1 attempts: ${message} - will skip duplicates in this document`
    );
  });
});

describe('what an image is', () => {
  const base64 = (bytes) => Buffer.from(bytes).toString('base64');

  it.each([
    { type: 'image/bmp', bytes: [0x42, 0x4d, 0, 0] },
    { type: 'image/tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
    { type: 'image/tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
    { type: false, bytes: [0x42, 0x4e, 0, 0] },
    { type: false, bytes: [0x49, 0x49, 0x2b, 0x00] },
    { type: false, bytes: [0x49, 0x49, 0x2a, 0x01] },
    { type: false, bytes: [0x4d, 0x4d, 0x01, 0x2a] },
    { type: false, bytes: [0x4d, 0x4d, 0x00, 0x2b] },
  ])('$bytes is $type', ({ type, bytes }) => {
    expect(guessMimeTypeFromBase64(base64(bytes))).toBe(type);
  });

  it.each([
    [0x88, 0x50, 0x4e, 0x47],
    [0x89, 0x51, 0x4e, 0x47],
    [0x89, 0x50, 0x4f, 0x47],
    [0x89, 0x50, 0x4e, 0x48],
  ])('does not take %i %i %i %i for a PNG', (...bytes) => {
    expect(guessMimeTypeFromBase64(base64(bytes))).toBe(false);
  });

  it('reads the type off the address first, then off the bytes', () => {
    expect(getMimeType('https://example.com/a.gif', base64([0x42, 0x4d, 0, 0]))).toBe('image/gif');
    expect(getMimeType('https://example.com/a', base64([0x42, 0x4d, 0, 0]))).toBe('image/bmp');
  });

  it.each([
    { size: 'width="72pt" height="1in"', width: 96, height: 96 },
    { size: 'width="2.54cm" height="25.4mm"', width: 96, height: 96 },
    { size: 'width="30px" height="20"', width: 30, height: 20 },
  ])('measures an SVG of $size in pixels', ({ size, width, height }) => {
    expect(
      measureImage(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" ${size}></svg>`))
    ).toMatchObject({ width, height });
  });

  it('measures nothing in something that is not a picture', () => {
    expect(measureImage(Buffer.from('not a picture'))).toBeNull();
  });
});
