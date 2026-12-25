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

describe('values of the newer options', () => {
  const quickly = async (html, options) => {
    const start = performance.now();
    const docx = await HTMLtoDOCX(html, null, options);
    expect(performance.now() - start).toBeLessThan(2000);
    return partsOf(docx);
  };

  test.each([
    ['a selector of many parts', '#a'.repeat(100_000) + '.a'.repeat(100_000)],
    [
      'a selector of many parts to leave out',
      `p:not(${'#b'.repeat(100_000)}${'.b'.repeat(100_000)})`,
    ],
  ])('%s is left out quickly', async (_, selector) => {
    const css = `${selector} { color: #ff0000 } p { color: #0000ff }`;
    const xml = await quickly('<p id="a" class="a">t</p>', { css });
    expect(xml).toMatch(/0000ff/i);
    expect(xml).not.toMatch(/ff0000/i);
  });

  test('a long border of a line is read quickly', async () => {
    const html = `<p>t</p><hr style="border-style:${'a('.repeat(200_000)}">`;
    await expect(quickly(html, { browserLayout: true })).resolves.toContain('>t<');
  });

  test('a long equation is read quickly', async () => {
    const converter = () => `<m:oMath><m:r><m:t>x</m:t></m:r>${'<m:t '.repeat(60_000)}</m:oMath>`;
    await expect(
      quickly('<p>t<math><mi>x</mi></math></p>', { math: { converter } })
    ).resolves.toContain('t');
  });

  test.each([
    ['a field', '<w:fldSimple w:instr="DATE"/>'],
    ['a paragraph', '<w:p/>'],
    ['a CDATA section', '<![CDATA[]]&gt;&lt;w:fldSimple w:instr="DATE"/&gt;&lt;![CDATA[]]>'],
    ['a comment', '<!--DATE-->'],
    ['a processing instruction', '<?word DATE?>'],
    [
      'an equation under another prefix',
      '<q:oMath xmlns:q="http://schemas.openxmlformats.org/officeDocument/2006/math"/>',
    ],
    ['a field in run properties', '<m:r><w:rPr><w:fldSimple w:instr="DATE"/></w:rPr></m:r>'],
    ['an element inside a run property', '<m:r><w:rPr><w:b><w:p/></w:b></w:rPr></m:r>'],
    [
      'another namespace',
      '<x:fldSimple xmlns:x="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>',
    ],
  ])('%s from a converter gives the text of the equation', async (_, markup) => {
    const converter = () => `<m:oMath><m:r><m:t>x</m:t></m:r>${markup}</m:oMath>`;
    const xml = await quickly('<p>t <math><mi>plain</mi></math></p>', { math: { converter } });
    expect(xml).toContain('plain');
    expect(xml).not.toMatch(/fldSimple|oMath>|DATE/);
  });

  test('run properties from a converter are kept', async () => {
    const run =
      '<m:r><m:rPr><m:sty m:val="p"/></m:rPr><w:rPr><w:rFonts w:ascii="Cambria Math"/><w:b/></w:rPr><m:t>x</m:t></m:r>';
    const converter = () => `<m:oMath>${run}</m:oMath>`;
    const xml = await quickly('<p>t <math><mi>x</mi></math></p>', { math: { converter } });
    expect(xml).toContain('<m:oMath');
    expect(xml).toContain('<w:b/>');
  });

  test.each(['constructor', 'toString', 'valueOf'])(
    'an element named <%s> in a styled container is kept',
    async (name) => {
      const html = `<p>keep</p><div style="color:red"><${name}>text</${name}></div>`;
      const xml = await quickly(html, { browserLayout: true });
      expect(xml).toContain('keep');
      expect(xml).toContain('text');
    }
  );

  test('a long font name on a container is cut', async () => {
    const html = `<div style="font-family:${'a'.repeat(20_000)}">${'<p>t</p>'.repeat(200)}</div>`;
    const xml = await quickly(html, { browserLayout: true });
    expect(xml).not.toContain('a'.repeat(101));
  });
});
