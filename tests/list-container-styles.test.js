/**
 * With browserLayout, a style that a list's items inherit must not cost the list its other styles.
 * 1.24.0 kept them.
 */

import { briefs, render } from './helpers/render';

const styled = async (html, tag) => {
  const { body } = await render({ html, options: { browserLayout: true } });
  return briefs(body, tag);
};

describe('the margins of a list', () => {
  it.each([
    ['with a colour', '<ul style="color: red; margin-left: 60px"><li>a</li></ul>'],
    [
      'in a container that aligns its text',
      '<div style="text-align: center"><ul style="margin-left: 60px"><li>a</li></ul></div>',
    ],
    [
      'in a container with a line height',
      '<div style="line-height: 2"><ol style="margin-left: 60px"><li>a</li></ol></div>',
    ],
  ])('are kept %s', async (_, html) => {
    await expect(styled(html, 'w:ind')).resolves.toStrictEqual(['ind[left=900]']);
  });

  it('are not passed on to a list inside', async () => {
    await expect(
      styled(
        '<ul style="color: red; margin-left: 60px"><li>a<ul><li>b</li></ul></li></ul>',
        'w:ind'
      )
    ).resolves.toStrictEqual(['ind[left=900]']);
  });
});

describe('the background of a list', () => {
  it('is kept when it inherits a style', async () => {
    await expect(
      styled(
        '<div style="line-height: 2"><ul style="background-color: #ffff00"><li>a</li></ul></div>',
        'w:shd'
      )
    ).resolves.toHaveLength(1);
  });
});
