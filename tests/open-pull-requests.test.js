/**
 * What the converter does today where an open pull request changes it. Each case names the pull
 * request: when it lands, update or delete the case in the same change.
 */
import { brief, briefs, render } from './helpers/render';

const PLAIN = 'pPr{spacing[lineRule=auto]}';
const COURIER = 'rPr{rFonts[ascii=Courier hAnsi=Courier]}';
const paragraph = async (html) => {
  const { body } = await render({ html });
  return brief(body.children[0]);
};

describe('until the open pull requests land', () => {
  it('#274: a newline in <pre> stays in the text', async () => {
    await expect(paragraph('<pre>a\n  b</pre>')).resolves.toBe(
      `p{${PLAIN} r{${COURIER} t"a\\n  b"}}`
    );
  });

  it('#275: a <br> in <pre> or <strong> is written outside a run', async () => {
    await expect(paragraph('<pre>a<br>b</pre>')).resolves.toBe(
      `p{${PLAIN} r{${COURIER} t"a"} br[type=textWrapping] r{${COURIER} t"b"}}`
    );
    await expect(paragraph('<p><strong>a<br>b</strong></p>')).resolves.toBe(
      `p{${PLAIN} r{rPr{b} t"a"} br[type=textWrapping] r{rPr{b} t"b"}}`
    );
  });

  it('#276: text does not take the style of the element around its paragraph', async () => {
    await expect(paragraph('<div style="color: red"><p>a</p></div>')).resolves.toBe(
      `p{${PLAIN} r{rPr t"a"}}`
    );
  });

  it.each([
    { family: 'Arial', font: 'rFonts[ascii=Arial hAnsi=Arial]' },
    { family: 'Open Sans, serif', font: 'rFonts[ascii=Open Sans hAnsi=Open Sans]' },
  ])('#281: $family is not the font of East Asian text', async ({ family, font }) => {
    const { body } = await render({ html: `<p style="font-family: ${family}">a</p>` });
    expect(briefs(body, 'w:rFonts')).toStrictEqual([font]);
  });

  it('#208: the rows of a <tfoot> are lost', async () => {
    const { body } = await render({
      html: '<table><tbody><tr><td>a</td></tr></tbody><tfoot><tr><td>b</td></tr></tfoot></table>',
    });
    expect(briefs(body, 'w:t')).toStrictEqual(['t"a"']);
  });
});
