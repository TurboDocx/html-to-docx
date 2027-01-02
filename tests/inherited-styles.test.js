/**
 * Text styles of an element reach the text inside it, also through a <div> in a list item, a quote,
 * a list in a table cell and the table itself (issue #289). browserLayout only.
 */
import { descendants } from './helpers/ooxml-structure';
import { brief, briefs, render } from './helpers/render';

const RED = 'color: #FF0000';
const RED_RUN = 'rPr{color[val=FF0000]}';

const bodyOf = async ({ html, browserLayout = true }) => {
  const { body } = await render({ html, options: { browserLayout } });
  return body;
};

// The run with `text`, on one line.
const runOf = async ({ text, ...input }) =>
  briefs(await bodyOf(input), 'w:r').find((run) => run.includes(`t${JSON.stringify(text)}`));

// The properties of the paragraph with `text`, on one line.
const paragraphPropertiesOf = async ({ text, ...input }) => {
  const paragraph = descendants(await bodyOf(input), 'w:p').find((node) =>
    briefs(node, 'w:t').includes(`t${JSON.stringify(text)}`)
  );
  return brief(paragraph.children[0]);
};

describe('a <div> in a list item', () => {
  it.each([
    ['its text', `<ul><li>a<div style="${RED}">x</div></li></ul>`],
    ['a paragraph', `<ul><li>a<div style="${RED}"><p>x</p></div></li></ul>`],
    [
      'a paragraph with a style',
      `<ul><li><div style="${RED}"><p style="margin: 0">x</p></div></li></ul>`,
    ],
    ['a heading', `<ul><li><div style="${RED}"><h2>x</h2></div></li></ul>`],
    ['a list', `<ul><li><div style="${RED}">a<ul><li>x</li></ul></div></li></ul>`],
    ['a table', `<ul><li><div style="${RED}"><table><tr><td>x</td></tr></table></div></li></ul>`],
    ['a plain <div> in it', `<ul><li><div style="${RED}"><div>x</div></div></li></ul>`],
    ['text, from inside a plain <div>', `<ul><li><div><div style="${RED}">x</div></div></li></ul>`],
  ])('gives its color to %s', async (_, html) => {
    await expect(runOf({ html, text: 'x' })).resolves.toBe(`r{${RED_RUN} t"x"}`);
  });

  it.each([
    ['before', `<ul><li>x<div style="${RED}">a</div></li></ul>`],
    ['after', `<ul><li>a<div style="${RED}">b</div>x</li></ul>`],
    ['after, when it comes first', `<ul><li><div style="${RED}">a</div>x</li></ul>`],
    ['after, when a paragraph is above', `<ul><li><p>a</p><div style="${RED}">b</div>x</li></ul>`],
  ])('leaves the text %s it alone', async (_, html) => {
    await expect(runOf({ html, text: 'x' })).resolves.toBe('r{rPr t"x"}');
  });

  it('gives way to a style inside it', async () => {
    const html = `<ul><li><div style="${RED}"><p style="color: #0000FF">x</p></div></li></ul>`;
    await expect(runOf({ html, text: 'x' })).resolves.toBe('r{rPr{color[val=0000FF]} t"x"}');
  });

  it('scales an em by the font size of the item', async () => {
    const html = '<ul><li style="font-size: 20px">a<div style="font-size: 0.5em">x</div></li></ul>';
    await expect(runOf({ html, text: 'x' })).resolves.toBe('r{rPr{sz[val=15]} t"x"}');
  });

  it('keeps the margin that a paragraph in it has from the item', async () => {
    const html = `<ul><li style="margin-bottom: 10px"><div style="${RED}"><p>x</p></div></li></ul>`;
    await expect(paragraphPropertiesOf({ html, text: 'x' })).resolves.toContain(
      'spacing[after=150 lineRule=auto]'
    );
  });

  it('and the style of any other first element is not for the text after it', async () => {
    const html = `<ul><li><span style="${RED}">a</span>x</li></ul>`;
    await expect(runOf({ html, text: 'x' })).resolves.toBe('r{rPr t"x"}');
    await expect(runOf({ html, text: 'a' })).resolves.toBe(`r{${RED_RUN} t"a"}`);
  });
});

describe('a <blockquote>', () => {
  it.each([
    ['its own styles', `<blockquote style="${RED}">x</blockquote>`, 'color[val=FF0000]'],
    ['inherited ones', `<div style="${RED}"><blockquote>x</blockquote></div>`, 'color[val=FF0000]'],
    [
      'a font',
      '<blockquote style="font-family: Arial">x</blockquote>',
      'rFonts[ascii=Arial hAnsi=Arial eastAsia=Arial]',
    ],
  ])('gives its text %s', async (_, html, properties) => {
    await expect(runOf({ html, text: 'x' })).resolves.toBe(`r{rPr{${properties}} t"x"}`);
  });

  it('gives them to the elements in it, below their own', async () => {
    const html = `<blockquote style="${RED}; text-transform: uppercase"><b>x</b><i style="color: #0000FF">y</i></blockquote>`;
    await expect(runOf({ html, text: 'X' })).resolves.toBe('r{rPr{b color[val=FF0000]} t"X"}');
    await expect(runOf({ html, text: 'Y' })).resolves.toBe('r{rPr{i color[val=0000FF]} t"Y"}');
  });
});

describe('a list in a table cell', () => {
  it.each([
    ['the cell', `<table><tr><td style="${RED}"><ul><li>x</li></ul></td></tr></table>`],
    ['the row', `<table><tr style="${RED}"><td><ul><li>x</li></ul></td></tr></table>`],
    ['the table', `<table style="${RED}"><tr><td><ol><li>x</li></ol></td></tr></table>`],
    [
      'a cell around its table',
      `<table><tr><td style="${RED}"><table><tr><td><ul><li>x</li></ul></td></tr></table></td></tr></table>`,
    ],
  ])('takes the color of %s', async (_, html) => {
    await expect(runOf({ html, text: 'x' })).resolves.toBe(`r{${RED_RUN} t"x"}`);
  });

  it.each([
    ['the cell', '<table><tr><td style="STYLE">LIST</td></tr></table>'],
    ['the row', '<table><tr style="STYLE"><td>LIST</td></tr></table>'],
    [
      'the row, on the background of the cell',
      '<table><tr style="color: #FFFF00"><td style="background-color: #000000">LIST</td></tr></table>',
    ],
  ])('takes a light color from %s when it is dark there', async (_, html) => {
    const document = html
      .replace('STYLE', 'background-color: #000000; color: #FFFF00')
      .replace('LIST', '<ul><li>x</li></ul>');
    await expect(runOf({ html: document, text: 'x' })).resolves.toBe(
      'r{rPr{color[val=FFFF00]} t"x"}'
    );
  });

  it('does not take a color that cannot be read on the background of the cell', async () => {
    const html =
      '<table><tr><td style="background-color: #000000; color: #000033"><ul><li>x</li></ul></td></tr></table>';
    await expect(runOf({ html, text: 'x' })).resolves.not.toContain('color');
  });

  it("keeps its own color, and the cell's color beats the row's", async () => {
    const html = `<table><tr style="${RED}"><td style="color: #007700"><ul><li>x</li><li style="color: #0000FF">y</li></ul></td></tr></table>`;
    await expect(runOf({ html, text: 'x' })).resolves.toBe('r{rPr{color[val=007700]} t"x"}');
    await expect(runOf({ html, text: 'y' })).resolves.toBe('r{rPr{color[val=0000FF]} t"y"}');
  });
});

describe('a table', () => {
  const css = 'font-style: italic; text-transform: uppercase; line-height: 30px';

  it.each([
    ['around it', `<div style="${css}"><table><tr><td>x</td></tr></table></div>`],
    ['on it', `<table style="${css}"><tr><td>x</td></tr></table>`],
    ['on its <tbody>', `<table><tbody style="${css}"><tr><td>x</td></tr></tbody></table>`],
    ['on a row', `<table><tr style="${css}"><td>x</td></tr></table>`],
    ['on it, for a paragraph', `<table style="${css}"><tr><td><p>x</p></td></tr></table>`],
  ])('passes on the styles %s', async (_, html) => {
    await expect(runOf({ html, text: 'X' })).resolves.toBe('r{rPr{i} t"X"}');
    await expect(paragraphPropertiesOf({ html, text: 'X' })).resolves.toBe(
      'pPr{spacing[line=450 lineRule=atLeast]}'
    );
  });

  it('gives its cells the same borders, whether or not they inherit a style', async () => {
    const bordersOf = async (rowStyle) =>
      briefs(
        await bodyOf({
          html: `<table border="1" style="border-style: none"><tr${rowStyle}><td>a</td><td>b</td></tr></table>`,
        }),
        'w:tcBorders'
      );
    const borders = await bordersOf('');
    expect(borders).toHaveLength(2);
    await expect(bordersOf(` style="${RED}"`)).resolves.toStrictEqual(borders);
  });

  it('does not pass on a text-indent', async () => {
    const html =
      '<table><tr style="text-indent: 20px"><td><ul><li>a<p>x</p></li></ul></td></tr></table>';
    await expect(paragraphPropertiesOf({ html, text: 'x' })).resolves.not.toContain('firstLine');
  });
});

describe('an inherited line-height', () => {
  const small = '<p style="font-size: 10px">x</p>';

  const containers = [
    ['a <div>', (css) => `<div style="${css}">${small}</div>`],
    ['a <div> around another', (css) => `<div style="${css}"><div>${small}</div></div>`],
    ['a cell', (css) => `<table><tr><td style="${css}">${small}</td></tr></table>`],
    ['a table', (css) => `<table style="${css}"><tr><td>${small}</td></tr></table>`],
  ];

  it.each(
    [
      ['150%', 'line=450 lineRule=atLeast'],
      ['1.5em', 'line=450 lineRule=atLeast'],
      ['1.5', 'line=360 lineRule=auto'],
      ['30px', 'line=450 lineRule=atLeast'],
    ].flatMap(([lineHeight, spacing]) =>
      containers.map(([container, htmlOf]) => ({ lineHeight, spacing, container, htmlOf }))
    )
  )('of $lineHeight is that of $container', async ({ lineHeight, spacing, htmlOf }) => {
    const html = htmlOf(`font-size: 20px; line-height: ${lineHeight}`);
    await expect(paragraphPropertiesOf({ html, text: 'x' })).resolves.toContain(
      `spacing[${spacing}]`
    );
  });

  it("in % is of the document's font size, when the container has none", async () => {
    const html = '<div style="line-height: 200%"><p>x</p></div>';
    await expect(paragraphPropertiesOf({ html, text: 'x' })).resolves.toBe(
      'pPr{spacing[line=440 lineRule=atLeast]}'
    );
  });

  it('in % stays a multiple on the paragraph that sets it', async () => {
    const html = '<p style="font-size: 10px; line-height: 150%">x</p>';
    await expect(paragraphPropertiesOf({ html, text: 'x' })).resolves.toContain(
      'spacing[line=360 lineRule=auto]'
    );
  });
});

describe('without browserLayout', () => {
  it.each([
    `<ul><li>a<div style="${RED}">x</div></li></ul>`,
    `<blockquote style="${RED}">x</blockquote>`,
    `<table><tr><td style="${RED}"><ul><li>x</li></ul></td></tr></table>`,
    '<table style="font-style: italic"><tr><td>x</td></tr></table>',
  ])('nothing changes: %s', async (html) => {
    await expect(runOf({ html, text: 'x', browserLayout: false })).resolves.toBe('r{rPr t"x"}');
  });
});
