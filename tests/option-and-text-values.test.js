/** Values of options and text that are unusual, but must still give a sound document. */
import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import {
  cmRegex,
  inchRegex,
  percentageRegex,
  pixelRegex,
  pointRegex,
} from '../src/utils/unit-conversion';

const MARKUP = '1" x="2"/><w:t>y</w:t><w:x y="';

// Text where Word wants a number is not a valid document, only a well-formed one: this one skips
// the check of tests/helpers/check-every-document.js.
const { default: convertUnchecked } = jest.requireActual('../index');

const partsOf = async (buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files).filter((name) => /\.(xml|rels)$/.test(name));
  const parts = await Promise.all(names.map((name) => zip.file(name).async('string')));
  return parts.join('\n');
};

describe('page options are written as text', () => {
  test.each([
    ['orientation', { orientation: MARKUP }],
    ['page width', { pageSize: { width: MARKUP, height: 15840 } }],
    ['page height', { pageSize: { width: 12240, height: MARKUP } }],
    ...['top', 'right', 'bottom', 'left', 'header', 'footer', 'gutter'].map((side) => [
      `${side} margin`,
      { margins: { [side]: MARKUP } },
    ]),
    ['header type', { header: true, headerType: MARKUP }],
    ['footer type', { footer: true, footerType: MARKUP }],
    ['header type of a section', { header: true, headerType: MARKUP, sections: [{}] }],
  ])('%s', async (_, options) => {
    const html = '<div data-docx-section="0"><p>a</p></div><p>b</p>';
    const buffer = await convertUnchecked(html, '<p>h</p>', options, '<p>f</p>');
    await expect(partsOf(buffer)).resolves.not.toContain('<w:t>y</w:t>');
  });
});

describe('characters XML does not allow', () => {
  test.each([
    ['text', '<p>a\u0001b\u000B&#2;&#x1F;\uFFFFc</p>'],
    ['a link', '<p><a href="https://a.co/\u0001x">abc</a></p>'],
    ['a font', '<p style="font-family:A\u0001B">abc</p>'],
    ['an alt text', '<p>abc</p><img alt="a\u0001" src="data:image/png;base64,iVBORw0KGgo=">'],
  ])('are left out of %s', async (_, html) => {
    const options = { header: true, footer: true, font: 'A\u0001B' };
    const xml = await partsOf(await HTMLtoDOCX(html, html, options, html));
    // eslint-disable-next-line no-control-regex
    expect(xml).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/);
    expect(xml).toMatch(/abc/);
  });

  test('tabs, line ends and characters outside the basic plane stay', async () => {
    const xml = await partsOf(await HTMLtoDOCX('<pre>a\tb</pre><p>\u{1F600}é</p>'));
    expect(xml).toContain('\u{1F600}é');
  });
});

describe('long values', () => {
  const LONG = 200_000;

  test.each([
    ['spaces in a style', `<p style="text-align:${' '.repeat(LONG)}x">t</p>`],
    ['spaces in text', `<p>a${' '.repeat(LONG)}b</p>`],
    ['digits in a font size', `<p><span style="font-size:${'1'.repeat(LONG)}x">t</span></p>`],
    ['digits in a line height', `<p style="line-height:${'1'.repeat(LONG)}x">t</p>`],
    ['digits in a border', `<p style="border:${'1'.repeat(LONG)}x solid">t</p>`],
    ['digits in an indent', `<p style="text-indent:${'1'.repeat(LONG)}x">t</p>`],
    ['digits in a margin', `<p style="margin-left:${'1'.repeat(LONG)}x">t</p>`],
  ])('%s are read quickly', async (_, html) => {
    const start = performance.now();
    await HTMLtoDOCX(html, null, { browserLayout: true });
    expect(performance.now() - start).toBeLessThan(2000);
  });

  test.each([
    ['12.5px', pixelRegex],
    ['a 12.5pt', pointRegex],
    ['.5in', inchRegex],
    ['1.5cm', cmRegex],
    ['33.3%', percentageRegex],
  ])('%s is read as before', (value, regex) => {
    expect(regex.exec(value)[1]).toBe(/[\d.]+/.exec(value)[0]);
  });
});
