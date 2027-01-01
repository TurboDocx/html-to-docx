/**
 * JSZip encodes the text it is given in blocks of 16,384 UTF-16 units, one by one. An emoji is two
 * units, so one on the edge of a block became two replacement characters.
 */
import JSZip from 'jszip';
import HTMLtoDOCX from '../index';

const EMOJI = 20000;
// One of two neighbouring offsets puts an emoji on the edge of a block, whatever comes before.
const html = (offset) => `<p>${'a'.repeat(offset)}${'😀'.repeat(EMOJI)}</p>`;

describe('emoji in long parts', () => {
  test.each([0, 1])('are kept whole, %i characters in', async (offset) => {
    const options = { header: true, footer: true, title: html(offset) };
    const zip = await JSZip.loadAsync(
      await HTMLtoDOCX(html(offset), html(offset), options, html(offset))
    );
    const parts = [
      'word/document.xml',
      'word/header1.xml',
      'word/footer1.xml',
      'docProps/core.xml',
    ];
    const texts = await Promise.all(parts.map((name) => zip.file(name).async('string')));

    texts.forEach((text) => {
      expect(text).not.toContain('\uFFFD');
      expect(text.match(/😀/gu)).toHaveLength(EMOJI);
    });
  });
});
