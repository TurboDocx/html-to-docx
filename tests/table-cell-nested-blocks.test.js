/**
 * Blocks in a <div>, or another container, in a table cell (#301): each is written as it is directly
 * in the cell. The cell wrote the container as one paragraph, which lost the text of its blocks.
 */

import { pngUrl } from './helpers/images';
import { briefs, render } from './helpers/render';

const cellOf = async ({ html, tag = 'td', options = {} }) => {
  const { body } = await render({
    html: `<table><tr><${tag}>${html}</${tag}></tr></table>`,
    options,
  });
  return briefs(body, 'w:tc')[0];
};

const paragraph = (runs, properties = '') => `p{pPr{${properties}spacing[lineRule=auto]} ${runs}}`;
const run = (text) => `r{rPr t"${text}"}`;
const text = (value) => paragraph(run(value));
const item = (value, { level = 0, list = 1 } = {}) =>
  paragraph(run(value), `numPr{ilvl[val=${level}] numId[val=${list}]} `);
const cell = (...blocks) => `tc{tcPr ${blocks.join(' ')}}`;

describe.each([
  ['<td>', { tag: 'td' }],
  ['<th>', { tag: 'th' }],
  ['<td> with browserLayout', { tag: 'td', options: { browserLayout: true } }],
])('a container in a %s', (_name, given) => {
  it.each([
    ['a paragraph', '<div><p>a</p></div>', [text('a')]],
    ['paragraphs', '<div><p>a</p><p>b</p></div>', [text('a'), text('b')]],
    ['a heading', '<div><h2>a</h2></div>', [text('a')]],
    [
      'a list',
      '<div><ul><li>a<ul><li>b</li></ul></li></ul></div>',
      [item('a'), item('b', { level: 1, list: 2 })],
    ],
    ['a <section>', '<section><p>a</p></section>', [text('a')]],
    ['an <article>', '<div><article>a</article>b</div>', [text('a'), text('b')]],
    ['blocks at any depth', '<div><div><div><p>a</p></div></div></div>', [text('a')]],
    [
      'the text around its blocks',
      'a<div>b<p>c</p>d<div>e<h3>f</h3>g</div></div>h',
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((value) => text(value)),
    ],
    [
      'the runs of a text in one paragraph',
      '<div>a<b>b</b><p>c</p></div>',
      [paragraph(`${run('a')} r{rPr{b} t"b"}`), text('c')],
    ],
    [
      'a line break between its blocks',
      '<div><p>a</p><br><p>b</p></div>',
      [text('a'), paragraph('r{rPr br[type=textWrapping]}'), text('b')],
    ],
  ])('keeps %s', async (_what, html, blocks) => {
    await expect(cellOf({ html, ...given })).resolves.toStrictEqual(cell(...blocks));
  });
});

describe('a container in a table cell', () => {
  it('keeps the table in it', async () => {
    const html = '<div><table><tr><td>a</td></tr></table></div>';
    await expect(cellOf({ html })).resolves.toContain(`tr{trPr ${cell(text('a'))}}`);
  });

  it('keeps the picture of a figure in it', async () => {
    const html = `<div><figure><img src="${pngUrl(20, 10)}"></figure></div>`;
    await expect(cellOf({ html })).resolves.toContain('drawing{');
  });

  it('gives its text styles to its blocks and its text with browserLayout', async () => {
    const html = '<div style="color: #ff0000; text-align: center">a<p>b</p></div>';
    const styled = (value) =>
      `p{pPr{spacing[lineRule=auto] jc[val=center]} r{rPr{color[val=ff0000]} t"${value}"}}`;
    await expect(cellOf({ html, options: { browserLayout: true } })).resolves.toStrictEqual(
      cell(styled('a'), styled('b'))
    );
  });

  it.each([
    ['text and a paragraph', 'a<p>b</p>', [text('a'), text('b')]],
    ['a list', '<ul><li>a</li><li>b</li></ul>', [item('a'), item('b')]],
  ])('starts or ends a page once around %s', async (_name, html, blocks) => {
    const before = `<div style="page-break-before: always">${html}</div>`;
    await expect(cellOf({ html: before })).resolves.toStrictEqual(
      cell(paragraph('r{rPr}', 'pageBreakBefore '), ...blocks)
    );
    const after = `<div style="page-break-after: always">${html}</div>`;
    await expect(cellOf({ html: after })).resolves.toStrictEqual(
      cell(...blocks, paragraph('r{rPr} r{br[type=page]}'))
    );
  });

  it.each([
    ['text', '<div>a<br>b</div>', `${run('a')} r{rPr br[type=textWrapping]} ${run('b')}`],
    ['text and an empty paragraph', '<div>a<p></p></div>', `${run('a')} r{rPr}`],
    ['an empty paragraph', '<div><p><br></p></div>', 'r{rPr}'],
  ])('is still one paragraph with only %s', async (_name, html, runs) => {
    await expect(cellOf({ html })).resolves.toStrictEqual(cell(paragraph(runs)));
  });
});
