/**
 * Run fonts set w:eastAsia, so CJK text uses the font the HTML asked for.
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/254
 */

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

describe('run fonts for East Asian text', () => {
  test('font-family sets w:eastAsia', async () => {
    const result = await HTMLtoDOCX(
      '<p><span style="font-family: Consolas">x = 1 # 注释</span></p>',
      null,
      {}
    );
    const { xml } = await parseDOCX(result);

    expect(xml).toContain(
      '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Consolas"/>'
    );
  });

  test('<pre> sets w:eastAsia', async () => {
    const result = await HTMLtoDOCX('<pre><code>x = 1 # 注释</code></pre>', null, {});
    const { xml } = await parseDOCX(result);

    expect(xml).toContain('<w:rFonts w:ascii="Courier" w:hAnsi="Courier" w:eastAsia="Courier"/>');
  });
});
