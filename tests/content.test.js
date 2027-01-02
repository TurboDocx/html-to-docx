/**
 * What each element of the HTML becomes: the paragraphs, runs, lists, figures and table cells.
 * Written out in full, so that text lost or doubled on the way shows.
 */
import { descendants } from './helpers/ooxml-structure';
import { pngUrl } from './helpers/images';
import { brief, briefs, render } from './helpers/render';

const PICTURE = `<img src="${pngUrl(20, 10)}">`;
// The settings every paragraph has when nothing asks for more.
const PLAIN = 'pPr{spacing[lineRule=auto]}';

const convert = async ({ html, options, name }) => {
  const { body } = await render({ html, options });
  return name ? briefs(body, name) : body.children.slice(0, -1).map((node) => brief(node));
};

// Each case under both layouts.
const both = (cases) => [
  ...cases.map((given) => ({ ...given, layout: 'default layout', layoutOptions: {} })),
  ...cases.map((given) => ({
    ...given,
    layout: 'browserLayout',
    layoutOptions: { browserLayout: true },
  })),
];

describe('inline elements', () => {
  it.each(
    both([
      { html: '<mark>a</mark>', run: 'r{rPr t"a"}' },
      { html: '<code>a</code>', run: 'r{rPr t"a"}' },
      { html: '<ins>a</ins>', run: 'r{rPr t"a"}' },
      { html: '<sub>a</sub>', run: 'r{rPr{vertAlign[val=subscript]} t"a"}' },
      { html: '<sup>a</sup>', run: 'r{rPr{vertAlign[val=superscript]} t"a"}' },
      { html: '<del>a</del>', run: 'r{rPr{strike[val=true]} t"a"}' },
      { html: '<s>a</s>', run: 'r{rPr{strike[val=true]} t"a"}' },
      { html: '<u>a</u>', run: 'r{rPr{u[val=single]} t"a"}' },
      { html: '<i>a</i>', run: 'r{rPr{i} t"a"}' },
      { html: '<em>a</em>', run: 'r{rPr{i} t"a"}' },
      { html: '<b>a</b>', run: 'r{rPr{b} t"a"}' },
      { html: '<strong>a</strong>', run: 'r{rPr{b} t"a"}' },
      { html: '<br>', run: 'r{rPr br[type=textWrapping]}' },
      // Text inside any other element is lost today.
      { html: '<kbd>a</kbd>', run: 'r{rPr}' },
      { html: '<small>a</small>', run: 'r{rPr}' },
      { html: '<q>a</q>', run: 'r{rPr}' },
      { html: '<unknown>a</unknown>', run: 'r{rPr}' },
    ])
  )('$layout: $html', async ({ html, run, layoutOptions }) => {
    await expect(
      convert({ html: `<p>x${html}y</p>`, options: layoutOptions })
    ).resolves.toStrictEqual([`p{${PLAIN} r{rPr t"x"} ${run} r{rPr t"y"}}`]);
  });

  it('adds up the styles of nested spans', async () => {
    await expect(
      convert({
        html: '<p><span style="color: red">a<span style="background: yellow">b</span><br></span></p>',
      })
    ).resolves.toStrictEqual([
      `p{${PLAIN} r{rPr{color[val=ff0000]} t"a"} r{rPr{color[val=ff0000] shd[val=clear fill=ffff00]} t"b"} r{rPr{color[val=ff0000]} br[type=textWrapping]}}`,
    ]);
  });

  it('goes through a span inside a strong', async () => {
    await expect(
      convert({ html: '<p><strong>a<span>b<i>c</i></span><span></span></strong></p>' })
    ).resolves.toStrictEqual([`p{${PLAIN} r{rPr{b} t"a"} r{rPr{b} t"b"} r{rPr{b i} t"c"}}`]);
  });
});

describe('inline styles of a paragraph', () => {
  it.each([
    { css: 'text-align: justify', properties: 'spacing[lineRule=auto] jc[val=both]' },
    { css: 'text-align: right', properties: 'spacing[lineRule=auto] jc[val=right]' },
    { css: 'text-align: end', properties: 'spacing[lineRule=auto]' },
    { css: 'vertical-align: bogus', properties: 'spacing[lineRule=auto]' },
  ])('$css', async ({ css, properties }) => {
    await expect(
      convert({ html: `<p style="${css}">a</p>`, name: 'w:pPr' })
    ).resolves.toStrictEqual([`pPr{${properties}}`]);
  });

  it.each([
    { css: 'text-transform: uppercase', text: 'HELLO WORLD' },
    { css: 'text-transform: lowercase', text: 'hello world' },
    { css: 'text-transform: capitalize', text: 'Hello World' },
    { css: 'text-transform: none', text: 'hello World' },
  ])('$css', async ({ css, text }) => {
    await expect(
      convert({ html: `<p style="${css}">hello World</p>`, name: 'w:t' })
    ).resolves.toStrictEqual([`t${JSON.stringify(text)}`]);
  });

  it.each([
    { css: 'font-weight: 300', run: 'rPr{b[val=0]}' },
    { css: 'font-weight: lighter', run: 'rPr{b[val=0]}' },
    { css: 'font-weight: 700', run: 'rPr{b}' },
    { css: 'font-weight: 0', run: 'rPr' },
    { css: 'font-weight: bogus', run: 'rPr' },
    { css: 'font-style: oblique', run: 'rPr{i}' },
    { css: 'font-style: normal', run: 'rPr{i[val=0]}' },
    { css: 'text-decoration: none', run: 'rPr' },
    { css: 'text-decoration: overline', run: 'rPr' },
    { css: 'text-decoration: line-through', run: 'rPr{strike[val=true]}' },
    { css: 'text-decoration: wavy underline', run: 'rPr{u[val=wave]}' },
    { css: 'text-decoration: underline dotted red', run: 'rPr{u[val=dotted color=ff0000]}' },
  ])('browserLayout: $css', async ({ css, run }) => {
    await expect(
      convert({
        html: `<p style="${css}">a</p>`,
        options: { browserLayout: true },
        name: 'w:rPr',
      })
    ).resolves.toStrictEqual([run]);
  });
});

describe('markers of browserLayout', () => {
  it('reads the text in a page field, however deep', async () => {
    const html = '<p><span data-field="page">x<b>y</b></span></p>';
    await expect(convert({ html, name: 'w:t' })).resolves.toStrictEqual(['t"x"', 't"y"']);
    await expect(
      convert({ html, options: { browserLayout: true }, name: 'w:t' })
    ).resolves.toStrictEqual(['t"xy"']);
  });

  it.each([
    { wrap: 'data-wrap="left"', side: 'left', distances: [0, 180, 180] },
    { wrap: 'data-wrap="left" data-wrap-gap="0"', side: 'left', distances: [0, 0, 0] },
    { wrap: 'data-wrap="right" data-wrap-gap="x"', side: 'right', distances: [180, 0, 180] },
    { wrap: 'data-wrap="right" data-wrap-gap="-5"', side: 'right', distances: [180, 0, 180] },
    { wrap: 'data-wrap="right" data-wrap-gap="100"', side: 'right', distances: [720, 0, 720] },
  ])('wraps text around a table: $wrap', async ({ wrap, side, distances }) => {
    const { body } = await render({
      html: `<table ${wrap}><tr><td>a</td></tr></table>`,
      options: { browserLayout: true },
    });
    const [{ attributes }] = descendants(body, 'w:tblpPr');
    expect(attributes['w:tblpXSpec']).toBe(side);
    expect(
      ['left', 'right', 'bottom'].map((edge) => Number(attributes[`w:${edge}FromText`]))
    ).toStrictEqual(distances);
  });
});

describe('text decoration', () => {
  it.each([
    { css: 'text-decoration: underline line-through', run: 'strike[val=true] u[val=single]' },
    { css: 'text-decoration-line: line-through', run: 'strike[val=true]' },
    { css: 'text-decoration-line: none', run: '' },
    { css: 'text-decoration: blink', run: '' },
    // Both lines, for a word it does not know.
    { css: 'text-decoration: bogus', run: 'strike[val=true] u[val=single]' },
  ])('$css', async ({ css, run }) => {
    const { body } = await render({
      html: `<p style="${css}">a</p>`,
      options: { browserLayout: true },
    });
    const [{ children }] = descendants(body, 'w:rPr');
    expect(children.map((node) => brief(node)).join(' ')).toBe(run);
  });
});

describe('two lines through and under the text', () => {
  it.each([
    { options: {}, underline: 'u[val=single color=000000]' },
    { options: { browserLayout: true }, underline: 'u[val=single]' },
  ])('are both written: $options', async ({ options, underline }) => {
    const html = '<p style="text-decoration: underline line-through">a</p>';
    await expect(convert({ html, options, name: 'w:u' })).resolves.toStrictEqual([
      underline,
      underline,
    ]);
    await expect(convert({ html, options, name: 'w:strike' })).resolves.toStrictEqual([
      'strike[val=true]',
      'strike[val=true]',
    ]);
  });
});

describe('a border or padding it cannot read', () => {
  it.each([
    { css: 'border: 1px solid nocolor', borders: 'single sz=6 space=1 color=auto' },
    { css: 'border: 1px solid red', borders: 'single sz=6 space=1 color=FF0000' },
  ])('of a paragraph: $css', async ({ css, borders }) => {
    await expect(
      convert({
        html: `<p style="${css}">a</p>`,
        options: { browserLayout: true },
        name: 'w:pBdr',
      })
    ).resolves.toStrictEqual([
      `pBdr{${['top', 'left', 'bottom', 'right']
        .map((side) => `${side}[val=${borders}]`)
        .join(' ')}}`,
    ]);
  });

  it.each(['border: 1px', 'border: 0 solid', 'border: none'])(
    'draws nothing around a paragraph with %s',
    async (css) => {
      await expect(
        convert({
          html: `<p style="${css}">a</p>`,
          options: { browserLayout: true },
          name: 'w:pBdr',
        })
      ).resolves.toStrictEqual([]);
    }
  );

  it.each(['padding-left: x', 'padding: 1px x', 'padding: 1px 2px 3px 4px 5px'])(
    'leaves the margins of a cell alone with %s',
    async (css) => {
      await expect(
        convert({
          html: `<table><tr><td style="${css}">a</td></tr></table>`,
          options: { browserLayout: true },
          name: 'w:tcMar',
        })
      ).resolves.toStrictEqual([]);
    }
  );
});

describe('lists of check boxes', () => {
  it('give a box to text that is not in an item', async () => {
    await expect(
      convert({
        html: '<ul data-checklist="true">a<li data-checked="true">b</li></ul>',
        options: { browserLayout: true },
        name: 'w:t',
      })
    ).resolves.toStrictEqual(['t"\u2610"', 't"a"', 't"\u2611"', 't"b"']);
  });
});

describe('a blockquote', () => {
  it.each(['<figure>b</figure>', '<ul><li>b</li></ul>'])(
    'is one paragraph, with the text of a block in it: %s',
    async (block) => {
      await expect(convert({ html: `<blockquote>a${block}</blockquote>` })).resolves.toStrictEqual([
        'p{pPr{spacing[lineRule=auto] ind[left=284] jc[val=both]} r{rPr t"a"} r{rPr t"b"}}',
      ]);
    }
  );
});

describe('table rows', () => {
  const spanning = (layout) =>
    `<table style="table-layout: ${layout}; width: 400px"><colgroup><col width="100"><col width="100"><col width="200"></colgroup><tr><td>a</td><td rowspan="3" colspan="2">b</td></tr><tr><td>c</td></tr><tr><td>d</td></tr></table>`;

  it.each([
    { layout: 'auto', options: {}, one: '', two: '' },
    { layout: 'auto', options: { browserLayout: true }, one: '', two: '' },
    { layout: 'fixed', options: {}, one: '', two: '' },
    // 100px, and 100px with 200px.
    {
      layout: 'fixed',
      options: { browserLayout: true },
      one: '{tcW[w=1500 type=dxa]}',
      two: 'tcW[w=4500 type=dxa] ',
    },
  ])(
    'continue a cell over three rows, both columns of it: $layout $options',
    async ({ layout, options, one, two }) => {
      await expect(
        convert({ html: spanning(layout), options, name: 'w:tcPr' })
      ).resolves.toStrictEqual([
        `tcPr${one}`,
        `tcPr{${two}gridSpan[val=2] vMerge[val=restart]}`,
        `tcPr${one}`,
        `tcPr{${two}gridSpan[val=2] vMerge[val=continue]}`,
        `tcPr${one}`,
        `tcPr{${two}gridSpan[val=2] vMerge[val=continue]}`,
      ]);
    }
  );

  it('of a <thead> and two <tbody> share one grid', async () => {
    const row = '<tr><td>a</td></tr>';
    await expect(
      convert({
        html: `<table><thead>${row}</thead><tbody>${row}</tbody><tbody>${row}</tbody></table>`,
        name: 'w:tblGrid',
      })
    ).resolves.toStrictEqual(['tblGrid{gridCol[w=8640]}']);
  });

  it('leaves out a row without cells', async () => {
    await expect(
      convert({
        html: '<table><thead><tr></tr></thead><tbody><tr><td>a</td></tr></tbody></table>',
        name: 'w:tr',
      })
    ).resolves.toStrictEqual([`tr{trPr tc{tcPr p{${PLAIN} r{rPr t"a"}}}}`]);
  });

  it.each(['colspan="0"', 'style="column-span: 0"'])(
    'counts a cell with %s as one column',
    async (attribute) => {
      await expect(
        convert({
          html: `<table><tr><td ${attribute}>a</td></tr></table>`,
          name: 'w:gridSpan',
        })
      ).resolves.toStrictEqual(['gridSpan[val=1]']);
    }
  );
});

describe('blocks', () => {
  const EMPTY = `p{${PLAIN} r{rPr}}`;

  it.each(
    both([
      { html: '', blocks: [`p{${PLAIN} r{rPr t}}`] },
      { html: '<p></p>', blocks: [EMPTY] },
      { html: '<br>', blocks: [EMPTY] },
      { html: '<div><br></div>', blocks: [EMPTY] },
      { html: '<div></div>', blocks: [] },
      { html: '<ul></ul>', blocks: [] },
      { html: '<figure></figure>', blocks: [] },
      { html: '<h1></h1>', blocks: ['p{pPr{pStyle[val=Heading1] spacing[lineRule=auto]} r{rPr}}'] },
      { html: 'text <!-- note --> more', blocks: [`p{${PLAIN} r{rPr t"text more"}}`] },
      { html: '<unknown>a</unknown>', blocks: [`p{${PLAIN} r{rPr t"a"}}`] },
      { html: '<section><article>a</article></section>', blocks: [`p{${PLAIN} r{rPr t"a"}}`] },
      {
        html: '<dl><dt>a</dt><dd>b</dd></dl>',
        blocks: [`p{${PLAIN} r{rPr t"a"}}`, `p{${PLAIN} r{rPr t"b"}}`],
      },
      {
        html: '<blockquote>a<p>b</p></blockquote>',
        blocks: [
          'p{pPr{spacing[lineRule=auto] ind[left=284] jc[val=both]} r{rPr t"a"} r{rPr t"b"}}',
        ],
      },
    ])
  )('$layout: $html', async ({ html, blocks, layoutOptions }) => {
    await expect(convert({ html, options: layoutOptions })).resolves.toStrictEqual(blocks);
  });
});

describe('lists', () => {
  const item = ({ level = 0, list = 1, runs }) =>
    `p{pPr{numPr{ilvl[val=${level}] numId[val=${list}]} spacing[lineRule=auto]} ${runs}}`;
  // A second paragraph of an item: no number, under the text of the first.
  const continued = (runs) => `p{pPr{spacing[lineRule=auto] ind[left=1080 hanging=0]} ${runs}}`;

  it.each(
    both([
      {
        what: 'text on both sides of a nested list',
        html: '<ul><li>a<ul><li>b</li></ul>c</li></ul>',
        blocks: [
          item({ runs: 'r{rPr t"a"}' }),
          item({ level: 1, list: 2, runs: 'r{rPr t"b"}' }),
          continued('r{rPr t"c"}'),
        ],
      },
      {
        what: 'two paragraphs in an item',
        html: '<ul><li><p>a</p><p>b</p></li></ul>',
        blocks: [item({ runs: 'r{rPr t"a"}' }), continued('r{rPr t"b"}')],
      },
      {
        what: 'an item that holds only a list',
        html: '<ul><li><ol><li>a</li></ol></li></ul>',
        blocks: [item({ level: 1, list: 2, runs: 'r{rPr t"a"}' })],
      },
      {
        what: 'an empty item, which gets no bullet',
        html: '<ul><li></li><li>a</li></ul>',
        blocks: [item({ runs: 'r{rPr t"a"}' })],
      },
      {
        what: 'a block after inline text, on the same line',
        html: '<ul><li>a <b>b</b><div>c</div></li></ul>',
        blocks: [item({ runs: 'r{rPr t"a "} r{rPr{b} t"b"} r{rPr t"c"}' })],
      },
      {
        what: 'children that are not items, as items',
        html: '<ul>a<li>b</li><p>c</p></ul>',
        blocks: ['a', 'b', 'c'].map((text) => item({ runs: `r{rPr t"${text}"}` })),
      },
      {
        what: 'a list directly inside a list',
        html: '<ul><ul><li>a</li></ul><li>b</li></ul>',
        blocks: [item({ level: 1, list: 2, runs: 'r{rPr t"a"}' }), item({ runs: 'r{rPr t"b"}' })],
      },
      {
        what: 'a list inside a span, whose text is lost today',
        html: '<ul><li><span>a<ul><li>b</li></ul></span></li></ul>',
        blocks: [item({ runs: 'r{rPr t"a"} r{rPr}' })],
      },
    ])
  )('$layout: $what', async ({ html, blocks, layoutOptions }) => {
    await expect(convert({ html, options: layoutOptions })).resolves.toStrictEqual(blocks);
  });

  it.each([
    { type: 'decimal', format: 'decimal', text: '%1.' },
    { type: 'decimal-bracket', format: 'decimal', text: '(%1)' },
    { type: 'decimal-bracket-end', format: 'decimal', text: '%1)' },
    { type: 'lower-alpha', format: 'lowerLetter', text: '%1.' },
    { type: 'lower-alpha-bracket-end', format: 'lowerLetter', text: '%1)' },
    { type: 'upper-alpha', format: 'upperLetter', text: '%1.' },
    { type: 'upper-alpha-bracket-end', format: 'upperLetter', text: '%1)' },
    { type: 'decimal-leading-zero', format: 'decimal', text: '%1.' }, // the zero is lost
    { type: 'lower-roman', format: 'lowerRoman', text: '%1.' },
    { type: 'upper-roman', format: 'upperRoman', text: '%1.' },
    { type: 'bogus', format: 'decimal', text: '%1.' },
  ])('numbers with $type', async ({ type, format, text }) => {
    const { part } = await render({
      html: `<ol style="list-style-type: ${type}"><li>a</li></ol>`,
    });
    const [level] = descendants(await part('word/numbering.xml'), 'w:lvl');
    expect(briefs(level, 'w:numFmt')).toStrictEqual([`numFmt[val=${format}]`]);
    expect(briefs(level, 'w:lvlText')).toStrictEqual([`lvlText[val=${text}]`]);
  });
});

describe('a paragraph in an item', () => {
  it('keeps its own alignment, the first one with the bullet', async () => {
    await expect(
      convert({
        html: '<ul><li><p align="right">a</p><p align="center">b</p></li></ul>',
        name: 'w:pPr',
      })
    ).resolves.toStrictEqual([
      'pPr{numPr{ilvl[val=0] numId[val=1]} spacing[lineRule=auto] jc[val=right]}',
      'pPr{spacing[lineRule=auto] ind[left=1080 hanging=0] jc[val=center]}',
    ]);
  });
});

describe('the font of the check boxes', () => {
  // The font Word takes when it does not have the first: never the same one.
  it.each([
    { checkbox: 'MS Gothic', altName: 'DejaVu Sans' },
    { checkbox: 'DejaVu Sans', altName: 'Segoe UI Symbol' },
  ])('$checkbox has $altName behind it', async ({ checkbox, altName }) => {
    const { part } = await render({
      html: '<ul data-checklist="true"><li>a</li></ul>',
      options: { browserLayout: true, symbolFont: { checkbox } },
    });
    const font = descendants(await part('word/fontTable.xml'), 'w:font').find(
      ({ attributes }) => attributes['w:name'] === checkbox
    );
    expect(briefs(font, 'w:altName')).toStrictEqual([`altName[val=${altName}]`]);
  });
});

describe('figures', () => {
  // Each block, by what is in it.
  const outline = async ({ html, options, inside }) => {
    const { body } = await render({ html, options });
    const [parent] = inside ? descendants(body, inside) : [body];
    return parent.children
      .filter(({ name }) => ['w:p', 'w:tbl'].includes(name))
      .map((block) => ({
        block: block.name,
        drawings: descendants(block, 'w:drawing').length,
        text: descendants(block, 'w:t')
          .map(({ text }) => text)
          .join('|'),
      }));
  };

  // A caption, or any other text in a figure, is lost today.
  it.each(
    both([
      {
        what: 'its picture',
        html: `<figure>${PICTURE}<figcaption>lost</figcaption></figure>`,
        blocks: [{ block: 'w:p', drawings: 1, text: '' }],
      },
      {
        what: 'its tables, with the paragraph Word needs after each',
        html: '<figure><p>lost</p><table><tr><td>a</td></tr></table></figure>',
        blocks: [
          { block: 'w:tbl', drawings: 0, text: 'a' },
          { block: 'w:p', drawings: 0, text: '' },
        ],
      },
      {
        what: 'its picture in a table cell',
        html: `<table><tr><td><figure>${PICTURE}<figcaption>lost</figcaption></figure></td></tr></table>`,
        inside: 'w:tc',
        blocks: [{ block: 'w:p', drawings: 1, text: '' }],
      },
      {
        what: 'nothing of a table in a figure in a cell',
        html: '<table><tr><td><figure><table><tr><td>lost</td></tr></table></figure></td></tr></table>',
        inside: 'w:tc',
        blocks: [{ block: 'w:p', drawings: 0, text: '' }],
      },
    ])
  )('$layout: keeps $what', async ({ html, inside, blocks, layoutOptions }) => {
    await expect(outline({ html, inside, options: layoutOptions })).resolves.toStrictEqual(blocks);
  });
});

describe('table cells', () => {
  const cellsOf = ({ html, options }) =>
    convert({ html: `<table><tr>${html}</tr></table>`, options, name: 'w:tc' });

  it.each(
    both([
      { html: '<td></td>', cell: 'tcPr p' },
      {
        html: '<td>a<br>b</td>',
        cell: `tcPr p{${PLAIN} r{rPr t"a"}} p{${PLAIN} r{rPr br[type=textWrapping]}} p{${PLAIN} r{rPr t"b"}}`,
      },
      {
        html: '<td><p>a</p>b<ul><li>c</li></ul></td>',
        cell: `tcPr p{${PLAIN} r{rPr t"a"}} p{${PLAIN} r{rPr t"b"}} p{pPr{numPr{ilvl[val=0] numId[val=1]} spacing[lineRule=auto]} r{rPr t"c"}}`,
      },
      {
        html: '<td><span>a</span><b>b</b> c</td>',
        cell: `tcPr p{${PLAIN} r{rPr t"a"}} p{${PLAIN} r{rPr{b} t"b"}} p{${PLAIN} r{rPr t" c"}}`,
      },
      // A block inside a div in a cell loses its text today.
      { html: '<td><div>a<p>b</p></div></td>', cell: `tcPr p{${PLAIN} r{rPr t"a"} r{rPr}}` },
      {
        html: '<td style="vertical-align: middle">a</td>',
        cell: `tcPr{vAlign[val=center]} p{${PLAIN} r{rPr t"a"}}`,
      },
      {
        html: '<td style="vertical-align: baseline">a</td>',
        cell: `tcPr p{${PLAIN} r{rPr t"a"}}`,
      },
      {
        html: '<td style="background-color: red; color: blue; text-align: right">a</td>',
        cell: 'tcPr{shd[val=clear fill=ff0000]} p{pPr{spacing[lineRule=auto] jc[val=right]} r{rPr{color[val=0000ff]} t"a"}}',
      },
      {
        html: '<td width="100" valign="middle" bgcolor="red">a</td>',
        cell: `tcPr p{${PLAIN} r{rPr t"a"}}`,
      },
    ])
  )('$layout: $html', async ({ html, cell, layoutOptions }) => {
    await expect(cellsOf({ html, options: layoutOptions })).resolves.toStrictEqual([`tc{${cell}}`]);
  });

  it.each([
    { padding: '10px', margins: { top: 150, left: 150, bottom: 150, right: 150 } },
    { padding: '10px 20px', margins: { top: 150, left: 300, bottom: 150, right: 300 } },
  ])('browserLayout: padding $padding', async ({ padding, margins }) => {
    const sides = Object.entries(margins).map(([side, twips]) => `${side}[type=dxa w=${twips}]`);
    await expect(
      convert({
        html: `<table><tr><td style="padding: ${padding}">a</td></tr></table>`,
        options: { browserLayout: true },
        name: 'w:tcMar',
      })
    ).resolves.toStrictEqual([`tcMar{${sides.join(' ')}}`]);
  });

  const styledRow = (fonts) => ({
    css: 'color: red; background: yellow; font-weight: bold; font-size: 20px; font-family: Arial',
    cell: `tcPr{shd[val=clear fill=ffff00]} p{${PLAIN} r{rPr{rFonts[${fonts}] b color[val=ff0000] sz[val=30]} t"a"}}`,
  });

  it.each([
    {
      ...styledRow('ascii=Arial hAnsi=Arial'),
      layout: 'default layout',
      layoutOptions: {},
    },
    {
      ...styledRow('ascii=Arial hAnsi=Arial eastAsia=Arial'),
      layout: 'browserLayout',
      layoutOptions: { browserLayout: true },
    },
    // Without browserLayout these do not reach the cells of the row. A text-decoration never does.
    {
      css: 'font-weight: 700; font-style: italic; text-decoration: underline; text-align: right',
      cell: `tcPr p{${PLAIN} r{rPr t"a"}}`,
      layout: 'default layout',
      layoutOptions: {},
    },
    {
      css: 'font-weight: 700; font-style: italic; text-decoration: underline; text-align: right',
      cell: 'tcPr p{pPr{spacing[lineRule=auto] jc[val=right]} r{rPr{b i} t"a"}}',
      layout: 'browserLayout',
      layoutOptions: { browserLayout: true },
    },
  ])('$layout: of a row with $css', async ({ css, cell, layoutOptions }) => {
    await expect(
      convert({
        html: `<table><tr style="${css}"><td>a</td></tr></table>`,
        options: layoutOptions,
        name: 'w:tc',
      })
    ).resolves.toStrictEqual([`tc{${cell}}`]);
  });
});

describe('table properties', () => {
  const MARGINS =
    'tblCellMar{top[type=dxa w=80] bottom[type=dxa w=80] left[type=dxa w=160] right[type=dxa w=160]}';
  const borders = ({ size, color = '000000' }) =>
    `tblBorders{${['top', 'bottom', 'left', 'right']
      .map((side) => `${side}[val=single sz=${size} space=0 color=${color}]`)
      .join(' ')}} `;

  it.each(
    both([
      { attributes: '', properties: `${MARGINS} jc[val=center]` },
      { attributes: 'border="0"', properties: `${MARGINS} jc[val=center]` },
      { attributes: 'border="1"', properties: `${borders({ size: 1 })}${MARGINS} jc[val=center]` },
      { attributes: 'border="3"', properties: `${borders({ size: 3 })}${MARGINS} jc[val=center]` },
      { attributes: 'border="x"', properties: `${borders({ size: 1 })}${MARGINS} jc[val=center]` },
      { attributes: 'align="right"', properties: `${MARGINS} jc[val=right]` },
      { attributes: 'align="bogus"', properties: `${MARGINS} jc[val=center]` },
      { attributes: 'style="text-align: right"', properties: `${MARGINS} jc[val=center]` },
      { attributes: 'style="border-collapse: collapse"', properties: `${MARGINS} jc[val=center]` },
      {
        attributes: 'style="border: x"',
        properties: `${MARGINS} jc[val=center]`,
      },
      { attributes: 'cellpadding="5" cellspacing="4"', properties: `${MARGINS} jc[val=center]` },
    ])
  )('$layout: <table $attributes>', async ({ attributes, properties, layoutOptions }) => {
    await expect(
      convert({
        html: `<table ${attributes}><tr><td>a</td></tr></table>`,
        options: layoutOptions,
        name: 'w:tblPr',
      })
    ).resolves.toStrictEqual([`tblPr{${properties}}`]);
  });

  it('aligns the text of the cells with text-align on the table', async () => {
    const cell = (align) =>
      convert({
        html: `<table style="text-align: ${align}"><tr><td>a</td></tr></table>`,
        name: 'w:jc',
      });
    await expect(cell('right')).resolves.toStrictEqual(['jc[val=center]', 'jc[val=right]']);
    await expect(cell('inherit')).resolves.toStrictEqual(['jc[val=center]']);
  });

  it('takes the colour of a border="1" from the options', async () => {
    await expect(
      convert({
        html: '<table border="1"><tr><td>a</td></tr></table>',
        options: { table: { borderOptions: { size: 8, color: 'FF0000', stroke: 'dashed' } } },
        name: 'w:tblBorders',
      })
    ).resolves.toStrictEqual([borders({ size: 1, color: 'FF0000' }).trim()]);
  });

  it.each([
    { table: { row: { cantSplit: true } }, row: 'trPr{cantSplit}' },
    { table: { row: { cantSplit: false } }, row: 'trPr' },
    { table: { row: null }, row: 'trPr' },
    { table: null, row: 'trPr' },
  ])('table options $table', async ({ table, row }) => {
    await expect(
      convert({
        html: '<table><tr><td>a</td></tr></table>',
        options: { table },
        name: 'w:trPr',
      })
    ).resolves.toStrictEqual([row]);
  });

  it('drops a caption, and repeats a <thead> in browserLayout only', async () => {
    const html =
      '<table><caption>lost</caption><thead><tr><th>a</th></tr></thead><tbody><tr><td>b</td></tr></tbody></table>';
    await expect(convert({ html, name: 'w:t' })).resolves.toStrictEqual(['t"a"', 't"b"']);
    await expect(convert({ html, name: 'w:trPr' })).resolves.toStrictEqual(['trPr', 'trPr']);
    await expect(
      convert({ html, options: { browserLayout: true }, name: 'w:trPr' })
    ).resolves.toStrictEqual(['trPr{tblHeader}', 'trPr']);
  });
});
