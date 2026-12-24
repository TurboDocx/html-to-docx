/**
 * <br> inside <pre>
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/253
 */

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

describe('<br> inside <pre>', () => {
  test('wraps the line break in a run', async () => {
    const result = await HTMLtoDOCX('<pre><code>a<br>b</code></pre>', {});
    const { xml } = await parseDOCX(result);

    expect(xml).toMatch(/<w:br w:type="textWrapping"\/>/);
    expect(xml).not.toMatch(/<\/w:r>\s*<w:br /);
  });

  test.each([
    ['<strong> with text on both sides', '<p><strong>a<br>b</strong></p>'],
    ['<em> holding only a <br>', '<p><em><br></em></p>'],
    ['<code> in a table cell', '<table><tr><td><code>a<br>b</code></td></tr></table>'],
  ])('wraps the line break in a run inside %s', async (_name, html) => {
    const { xml } = await parseDOCX(await HTMLtoDOCX(html));
    const compact = xml.replaceAll(/>\s+</g, '><');

    expect(compact.match(/<w:br /g)).toHaveLength(1);
    expect(compact).toContain('<w:r><w:br w:type="textWrapping"/></w:r>');
  });
});
