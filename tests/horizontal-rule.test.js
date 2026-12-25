/**
 * <hr> (issue #102): with browserLayout, an empty paragraph whose bottom border is the line.
 *
 * Units: 1px = 6 eighths of a point or 15 twips. The default font size is 11pt, so 0.5em = 110 twips.
 */

import { brief, briefs, render } from './helpers/render';

const blocks = async (html, options = {}) => {
  const { body } = await render({ html, options: { browserLayout: true, ...options } });
  return body.children.filter(({ name }) => name !== 'w:sectPr').map((node) => brief(node));
};

const border = (line) => `pBdr{bottom[${line}] between[${line}]}`;
const GRAY = 'val=single sz=6 space=0 color=808080';
const SMALL = 'rPr{sz[val=2]}';
const rule = ({ line = GRAY, before = 110, after = 110, indent = '' } = {}) =>
  `p{pPr{${
    line && `${border(line)} `
  }spacing[before=${before} after=${after} lineRule=auto]${indent} ${SMALL}} r{${SMALL}}}`;
const text = (value) => `p{pPr{spacing[lineRule=auto]} r{rPr t"${value}"}}`;

describe('<hr>', () => {
  it('is a gray line of 1px, half an em from what is around it', async () => {
    await expect(blocks('<p>a</p><hr><p>b</p>')).resolves.toStrictEqual([
      text('a'),
      rule(),
      text('b'),
    ]);
  });

  it('draws nothing without browserLayout', async () => {
    await expect(blocks('<p>a</p><hr><p>b</p>', { browserLayout: false })).resolves.toStrictEqual([
      text('a'),
      text('b'),
    ]);
  });

  it('is left out when its style hides it', async () => {
    const html = '<p>a</p><hr style="display: none"><p>b</p>';
    await expect(blocks(html)).resolves.toStrictEqual([text('a'), text('b')]);
  });

  it('is drawn in the header and the footer', async () => {
    const { part } = await render({
      headerHTML: '<hr>',
      footerHTML: '<hr>',
      options: { browserLayout: true, header: true, footer: true },
    });
    const parts = await Promise.all([part('word/header1.xml'), part('word/footer1.xml')]);
    expect(parts.map((root) => briefs(root, 'w:pBdr'))).toStrictEqual([
      [border(GRAY)],
      [border(GRAY)],
    ]);
  });

  it.each([
    ['border: 3px solid #ff0000', 'val=single sz=18 space=0 color=FF0000'],
    ['border: 1px solid', GRAY],
    ['border: 0; border-top: 2px dashed #f00', 'val=dashed sz=12 space=0 color=FF0000'],
    ['border: none; border-bottom: 1pt dotted red', 'val=dotted sz=8 space=0 color=FF0000'],
    ['border-top: 1px double rgb(1, 2, 3)', 'val=double sz=6 space=0 color=010203'],
    ['border-style: dotted; border-color: rgb(1, 2, 3)', 'val=dotted sz=6 space=0 color=010203'],
    ['border: solid red; border-width: 1px 0 0', 'val=single sz=6 space=0 color=FF0000'],
    ['border: solid red; border-width: 0 0 2px', 'val=single sz=12 space=0 color=FF0000'],
    ['border-top-width: 4px; border-top-color: blue', 'val=single sz=24 space=0 color=0000FF'],
    ['color: #ff0000', 'val=single sz=6 space=0 color=FF0000'],
    [
      'border: none; height: 3px; background-color: #336699',
      'val=single sz=18 space=0 color=336699',
    ],
    ['height: 2px; background: red', 'val=single sz=12 space=0 color=FF0000'],
    ['height: 5px', GRAY],
    ['background: red', GRAY],
    ['height: 5px; background: transparent', GRAY],
  ])('takes its line from the styles: %s', async (style, line) => {
    await expect(blocks(`<hr style="${style}">`)).resolves.toStrictEqual([rule({ line })]);
  });

  it.each(['border: 0', 'border: none', 'border-style: hidden', 'border-width: 0'])(
    'keeps only its space with %s',
    async (style) => {
      await expect(blocks(`<hr style="${style}">`)).resolves.toStrictEqual([rule({ line: '' })]);
    }
  );

  it.each([
    ['margin: 20px 0', { before: 300, after: 300 }],
    ['margin-top: 0', { before: 0 }],
    ['margin-bottom: 1in', { after: 1440 }],
    ['margin: 10px auto', { before: 150, after: 150 }],
    ['margin: 0 10px 0 20px', { before: 0, after: 0, indent: ' ind[left=300 right=150]' }],
  ])('takes its margins from the styles: %s', async (style, margins) => {
    await expect(blocks(`<hr style="${style}">`)).resolves.toStrictEqual([rule(margins)]);
  });

  it('can end the page', async () => {
    const [block] = await blocks('<hr style="border: 0; page-break-after: always">');
    expect(block).toContain('r{br[type=page]}');
  });
});

describe('<hr> among other elements', () => {
  it('has a border that differs from the one of a paragraph, which Word would join it with', async () => {
    const [paragraph, block] = await blocks('<p style="border-bottom: 1px solid gray">a</p><hr>');
    expect(paragraph).toContain('bottom[val=single sz=6 space=1 color=808080]');
    expect(block).toStrictEqual(rule());
  });

  it('takes only the size of its margins from the text styles around it', async () => {
    await expect(
      blocks(
        '<div style="color: red; font-size: 20pt; line-height: 30px; text-align: center"><hr></div>'
      )
    ).resolves.toStrictEqual([rule({ before: 200, after: 200 })]);
  });

  it('lines up with the text of its list item', async () => {
    const [, block] = await blocks('<ul><li><p>a</p><hr><p>b</p></li></ul>');
    expect(block).toStrictEqual(rule({ indent: ' ind[left=1080 hanging=0]' }));
  });

  it('leaves the marker of a list item that starts with it at its size', async () => {
    const [block] = await blocks('<ul><li><hr>a</li></ul>');
    expect(block).toContain('numPr');
    expect(block).not.toContain('sz[val=2]');
  });

  it('is drawn in a table cell, no higher than elsewhere', async () => {
    const { body } = await render({
      html: '<table><tr><td style="line-height: 30px">a<hr>b</td></tr></table>',
      options: { browserLayout: true },
    });
    expect(briefs(body, 'w:pPr').slice(0, 3)).toStrictEqual([
      'pPr{spacing[line=450 lineRule=atLeast]}',
      `pPr{${border(GRAY)} spacing[before=110 after=110 lineRule=auto] ${SMALL}}`,
      'pPr{spacing[line=450 lineRule=atLeast]}',
    ]);
  });
});
