/**
 * With browserLayout, run fonts set w:eastAsia, so CJK text uses the font the HTML asked for.
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/254
 */

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

const documentXml = async (html, options) => {
  const { xml } = await parseDOCX(await HTMLtoDOCX(html, null, options));
  return xml;
};

const SPAN = '<p><span style="font-family: Consolas">x = 1 # 注释</span></p>';

describe('run fonts for East Asian text', () => {
  test.each([
    ['font-family', SPAN, 'Consolas'],
    ['<pre>', '<pre><code>x = 1 # 注释</code></pre>', 'Courier'],
    [
      'font-family on a table row',
      '<table><tr style="font-family: Consolas"><td>注释</td></tr></table>',
      'Consolas',
    ],
  ])('%s sets w:eastAsia with browserLayout', async (_name, html, font) => {
    await expect(documentXml(html, { browserLayout: true })).resolves.toContain(
      `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}"/>`
    );
  });

  test('keeps the document East Asian font without browserLayout', async () => {
    const xml = await documentXml(SPAN, {});

    expect(xml).toContain('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>');
    expect(xml).not.toContain('w:eastAsia');
  });
});
