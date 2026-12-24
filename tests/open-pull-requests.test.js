/**
 * What the converter does today where an open pull request changes it. Each case names the pull
 * request: when it lands, update or delete the case in the same change.
 */
import { brief, render } from './helpers/render';

const PLAIN = 'pPr{spacing[lineRule=auto]}';
const paragraph = async (html) => {
  const { body } = await render({ html });
  return brief(body.children[0]);
};

describe('until the open pull requests land', () => {
  it('#276: text does not take the style of the element around its paragraph', async () => {
    await expect(paragraph('<div style="color: red"><p>a</p></div>')).resolves.toBe(
      `p{${PLAIN} r{rPr t"a"}}`
    );
  });
});
