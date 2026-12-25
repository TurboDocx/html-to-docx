/**
 * An unescaped "<" in text
 *
 * html-minifier-terser throws on it, and the document used to come out blank with no error.
 */

import JSZip from 'jszip';
import HTMLtoDOCX from '../index';

const textOfParts = async (buffer, pattern) => {
  const zip = await JSZip.loadAsync(buffer);
  const parts = Object.keys(zip.files).filter((name) => pattern.test(name));
  const xmls = await Promise.all(parts.map((name) => zip.file(name).async('string')));
  return xmls
    .map((xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(''))
    .join('\n')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
};
const bodyText = (buffer) => textOfParts(buffer, /^word\/document\.xml$/);

describe('an unescaped "<" in text', () => {
  test.each([
    ['before a space', '<p>must be < $5</p>', 'must be < $5'],
    ['before a digit', '<p>if x <5 then stop</p>', 'if x <5 then stop'],
    ['before a symbol', '<p>a <= b and c <- d</p>', 'a <= b and c <- d'],
    ['at the end of the text', '<p>a <</p>', 'a <'],
    ['doubled', '<p>1 << 2</p>', '1 << 2'],
    ['next to an escaped one', '<p>a &lt; b < c</p>', 'a < b < c'],
  ])('is kept %s', async (_name, html, expected) => {
    await expect(bodyText(await HTMLtoDOCX(html))).resolves.toBe(expected);
  });

  test.each([
    ['before a letter', '<p>a<b</p><p>after</p>', 'a<bafter'],
    ['before a letter and a quote', '<p>before</p><p>x <a"b</p><p>after</p>', 'beforex <a"bafter'],
  ])('is kept %s, with the text after it', async (_name, html, expected) => {
    await expect(bodyText(await HTMLtoDOCX(html))).resolves.toBe(expected);
  });

  test('keeps the document when the minifier cannot parse the HTML at all', async () => {
    const text = await bodyText(
      await HTMLtoDOCX('<p>before</p><p title="a"b">x < 1</p><p>after</p>')
    );

    expect(text).toContain('before');
    expect(text).toContain('x < 1');
    expect(text).toContain('after');
  });

  test.each([
    ['a closing tag cut off at the end', '<p>Hello</p><p>World</p', 'HelloWorld'],
    ['a "<" and a closing tag cut off', '<p>x < 1</p><p>y</p', 'x < 1y'],
    ['a letter after "<" at the end', '<p>x</p>a<b', 'xa<b'],
  ])('reads %s', async (_name, html, expected) => {
    await expect(bodyText(await HTMLtoDOCX(html))).resolves.toBe(expected);
  });

  test('keeps an equation in the same document', async () => {
    const convert = jest.fn(() => null);
    const math = '<math><mi>x</mi><mspace/><mn>1</mn></math>';
    const text = await bodyText(
      await HTMLtoDOCX(`<p>a < b ${math} c</p>`, null, { math: { converter: convert } })
    );

    expect(text).toContain('a < b');
    expect(convert).toHaveBeenCalledTimes(1);
    expect(text).not.toContain('data-math');
  });

  test('leaves the formatting around it alone', async () => {
    const zip = await JSZip.loadAsync(await HTMLtoDOCX('<p>a < <strong>b</strong></p>'));

    await expect(zip.file('word/document.xml').async('string')).resolves.toMatch(/<w:b\b/);
  });

  test('is kept in the header and the footer', async () => {
    const buffer = await HTMLtoDOCX(
      '<p>body</p>',
      '<p>head < 1</p>',
      { header: true, footer: true },
      '<p>foot < 2</p>'
    );

    await expect(textOfParts(buffer, /^word\/header\d*\.xml$/)).resolves.toContain('head < 1');
    await expect(textOfParts(buffer, /^word\/footer\d*\.xml$/)).resolves.toContain('foot < 2');
  });

  test('is kept in the bands of a section', async () => {
    const buffer = await HTMLtoDOCX(
      '<p>one</p><div class="page-break" style="page-break-after: always"></div><p>two</p>',
      '<p>head</p>',
      { header: true, sections: [{ headerHTML: '<p>section < 4</p>' }] }
    );

    await expect(textOfParts(buffer, /^word\/header\w*\.xml$/)).resolves.toContain('section < 4');
  });

  test('is kept in the first page band', async () => {
    const buffer = await HTMLtoDOCX('<p>body</p>', '<p>head</p>', {
      header: true,
      firstPage: { headerHTML: '<p>first < 3</p>' },
    });

    await expect(textOfParts(buffer, /^word\/header\w*\.xml$/)).resolves.toContain('first < 3');
  });
});

describe('markup inside a malformed tag', () => {
  const PICTURE =
    'src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="';

  // As a browser, the parser reads these as one tag up to its last ">": the picture is not one.
  test.each([
    `<x"y title='><img ${PICTURE}>'>z`,
    `<x"y <img ${PICTURE}>z`,
    `<x"y<img ${PICTURE}>z`,
    `<b</p title='><img ${PICTURE}>'>z`,
    `</x"y <img ${PICTURE}>z`,
    `</5 <img ${PICTURE}>z`,
    `<x"y title=<img/${PICTURE}>z`,
  ])('is not drawn: %s', async (html) => {
    const zip = await JSZip.loadAsync(await HTMLtoDOCX(`<p>ok</p>${html}`));
    const xml = await zip.file('word/document.xml').async('string');
    expect(xml).toContain('ok');
    expect(xml).not.toContain('<w:drawing');
  });
});
