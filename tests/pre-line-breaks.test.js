/**
 * Line breaks inside <pre>
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/252
 */

import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

const convert = (html, options = {}) => HTMLtoDOCX(html, null, { browserLayout: true, ...options });
const LINE_BREAK_BETWEEN = (before, after) =>
  new RegExp(
    `${before}</w:t>\\s*<w:br w:type="textWrapping"/>\\s*<w:t xml:space="preserve">${after}`
  );

describe('<pre> line breaks', () => {
  test('writes each newline as <w:br/> instead of a raw line feed', async () => {
    const { xml } = await parseDOCX(await convert('<pre><code>a &lt; b\n  c</code></pre>'));

    expect(xml).toMatch(LINE_BREAK_BETWEEN('a &lt; b', ' {2}c'));
  });

  test('handles a plain <pre> without <code>', async () => {
    const { xml } = await parseDOCX(await convert('<pre>line 1\nline 2</pre>'));

    expect(xml).toMatch(LINE_BREAK_BETWEEN('line 1', 'line 2'));
  });

  test.each([
    ['the newline right after <pre>', '<pre>\nfirst\nsecond</pre>'],
    ['the newline that ends the block', '<pre><code>first\nsecond\n</code></pre>'],
    ['both, written as CRLF', '<pre>\r\nfirst\r\nsecond\r\n</pre>'],
  ])('draws no blank line for %s, as a browser does', async (_name, html) => {
    const { xml } = await parseDOCX(await convert(html));

    expect(xml).toMatch(LINE_BREAK_BETWEEN('first', 'second'));
    expect(xml.match(/<w:br /g)).toHaveLength(1);
  });

  test('keeps blank lines the author wrote', async () => {
    const { xml } = await parseDOCX(await convert('<pre>\n\na\n\nb\n\n</pre>'));

    // One before a, two between a and b, one after b.
    expect(xml.match(/<w:br /g)).toHaveLength(4);
  });

  test('breaks lines across the spans of highlighted code', async () => {
    const { xml } = await parseDOCX(
      await convert('<pre><code><span>if</span> x:\n  <span>y</span>\n</code></pre>')
    );

    expect(xml.match(/<w:br /g)).toHaveLength(1);
    expect(xml).toMatch(LINE_BREAK_BETWEEN(' x:', ' {2}'));
  });

  test('works in a header', async () => {
    const docx = await HTMLtoDOCX('<p>x</p>', '<pre>a\nb\n</pre>', {
      browserLayout: true,
      header: true,
    });
    const zip = await JSZip.loadAsync(docx);
    const header = await zip.file('word/header1.xml').async('string');

    expect(header.match(/<w:br /g)).toHaveLength(1);
  });

  test('leaves newlines outside <pre> alone', async () => {
    const { xml } = await parseDOCX(await convert('<p>one\ntwo</p>'));

    expect(xml).not.toMatch(/<w:br/);
  });

  test('keeps the 1.23.3 output without browserLayout', async () => {
    const { xml } = await parseDOCX(await HTMLtoDOCX('<pre>line 1\nline 2</pre>', null, {}));

    expect(xml).not.toMatch(/<w:br/);
  });
});
