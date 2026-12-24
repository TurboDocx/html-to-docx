/**
 * Every CSS border property on every side of a table, a cell and a rowspan, in both layouts.
 *
 * Sizes are eighths of a point. 2px is 1.5pt: the browser layout keeps it exactly (12), the default
 * layout rounds it to 2pt first (16). 4px is 3pt in both (24).
 */
import { descendants } from './helpers/ooxml-structure';
import { render } from './helpers/render';

const SIDES = ['top', 'right', 'bottom', 'left'];
const LAYOUTS = [
  { layout: 'default layout', options: {}, twoPixels: 16 },
  { layout: 'browserLayout', options: { browserLayout: true }, twoPixels: 12 },
];

// `{ top: 'single 16 0000FF' }`: the style, size and colour of each side a borders element draws.
const sidesOf = (borders) =>
  Object.fromEntries(
    (borders?.children ?? []).map(({ name, attributes }) => [
      name.replace('w:', ''),
      `${attributes['w:val']} ${attributes['w:sz']} ${attributes['w:color']}`,
    ])
  );
const cellBorders = (cell) => sidesOf(descendants(cell, 'w:tcBorders')[0]);
const allSides = (side) => Object.fromEntries(SIDES.map((name) => [name, side]));

const ROWS = [0, 1, 2];

// A 3x3 table with one styled cell.
const gridWith = ({ row, column, css }) =>
  `<table>${ROWS.map(
    (rowIndex) =>
      `<tr>${ROWS.map(
        (columnIndex) =>
          `<td${rowIndex === row && columnIndex === column ? ` style="${css}"` : ''}>x</td>`
      ).join('')}</tr>`
  ).join('')}</table>`;

const styledCell = async ({ row, column, css, options }) => {
  const { body } = await render({ html: gridWith({ row, column, css }), options });
  const rows = descendants(body, 'w:tr');
  return cellBorders(descendants(rows[row], 'w:tc')[column]);
};

const POSITIONS = [
  { position: 'first', row: 0, column: 0, outer: new Set(['top', 'left']) },
  { position: 'middle', row: 1, column: 1, outer: new Set() },
  { position: 'last', row: 2, column: 2, outer: new Set(['bottom', 'right']) },
];

// What `border: 2px solid blue; border-<side><suffix>: <value>` makes of that side.
const SIDE_OVERRIDES = [
  { suffix: '', value: '4px dashed red', expected: () => 'dashed 24 FF0000' },
  { suffix: '', value: '3pt double #0a0', expected: () => 'double 24 00AA00' },
  { suffix: '', value: '0', expected: () => undefined },
  { suffix: '-width', value: '4px', expected: () => 'single 24 0000FF' },
  { suffix: '-width', value: '1pt', expected: () => 'single 8 0000FF' },
  { suffix: '-color', value: 'red', expected: ({ size }) => `single ${size} ff0000` },
  { suffix: '-style', value: 'dotted', expected: ({ size }) => `dotted ${size} 0000FF` },
  { suffix: '-style', value: 'groove', expected: ({ size }) => `single ${size} 0000FF` },
];

const layoutsBy = (cases) =>
  LAYOUTS.flatMap((layout) => cases.map((given) => ({ ...given, ...layout })));

const withSide = ({ size, side, value }) =>
  Object.fromEntries(
    SIDES.map((name) => [name, name === side ? value : `single ${size} 0000FF`]).filter(
      ([, line]) => line !== undefined
    )
  );
const byEdge = ({ outer, atEdge, inside }) =>
  Object.fromEntries(SIDES.map((side) => [side, outer.has(side) ? atEdge : inside]));

const HIDDEN_CASES = POSITIONS.flatMap((place) =>
  SIDES.map((side) => ({
    ...place,
    side,
    hidden: ({ size }) => (place.outer.has(side) ? undefined : `nil ${size} 0000FF`),
  }))
);

const SIDE_CASES = SIDES.flatMap((side) =>
  SIDE_OVERRIDES.map(({ suffix, value, expected }) => ({ side, suffix, value, expected }))
);
const SPAN_CASES = SIDE_CASES.filter(
  ({ side, suffix }) => side !== 'bottom' || suffix !== '-color'
);
const NOT_SPANNED = [
  { declaration: 'border-bottom-color: red' },
  { declaration: 'border-color: red' },
  { declaration: 'border-style: dashed' },
  { declaration: 'border-width: 4px' },
];

describe('borders of a table cell', () => {
  describe.each(POSITIONS)('$position cell', ({ row, column }) => {
    it.each(layoutsBy(SIDE_CASES))(
      '$layout: border-$side$suffix: $value',
      async ({ side, suffix, value, expected, options, twoPixels }) => {
        const css = `border: 2px solid blue; border-${side}${suffix}: ${value}`;
        await expect(styledCell({ row, column, css, options })).resolves.toStrictEqual(
          withSide({ size: twoPixels, side, value: expected({ size: twoPixels }) })
        );
      }
    );
  });

  it.each(layoutsBy(HIDDEN_CASES))(
    '$layout, $position cell: border-$side-style: hidden drops an outer side and blanks an inner one',
    async ({ row, column, side, hidden, options, twoPixels }) => {
      const css = `border: 2px solid blue; border-${side}-style: hidden`;
      await expect(styledCell({ row, column, css, options })).resolves.toStrictEqual(
        withSide({
          size: twoPixels,
          side,
          value: hidden({ size: twoPixels }),
        })
      );
    }
  );

  // The outer sides were settled from `border` alone, before the shorthands are read.
  it.each(layoutsBy(POSITIONS))(
    '$layout, $position cell: border-style reaches the sides inside the table only',
    async ({ row, column, outer, options, twoPixels }) => {
      const css = 'border: 2px solid blue; border-style: dashed';
      await expect(styledCell({ row, column, css, options })).resolves.toStrictEqual(
        byEdge({
          outer,
          atEdge: `single ${twoPixels} 0000FF`,
          inside: `dashed ${twoPixels} 0000FF`,
        })
      );
    }
  );

  it.each(layoutsBy(POSITIONS))(
    '$layout, $position cell: border-color reaches the sides inside the table only',
    async ({ row, column, outer, options, twoPixels }) => {
      const css = 'border: 2px solid blue; border-color: FF0000';
      await expect(styledCell({ row, column, css, options })).resolves.toStrictEqual(
        byEdge({
          outer,
          atEdge: `single ${twoPixels} 0000FF`,
          inside: `single ${twoPixels} FF0000`,
        })
      );
    }
  );

  it.each(POSITIONS)(
    'browserLayout, $position cell: border-width reaches the sides inside the table only',
    async ({ row, column, outer }) => {
      const css = 'border: 2px solid blue; border-width: 4px';
      await expect(
        styledCell({ row, column, css, options: { browserLayout: true } })
      ).resolves.toStrictEqual(
        byEdge({ outer, atEdge: 'single 12 0000FF', inside: 'single 24 0000FF' })
      );
    }
  );

  it.each(POSITIONS)(
    'default layout, $position cell: border-width removes the sides inside the table, as 1.23.3 did',
    async ({ row, column, outer }) => {
      const css = 'border: 2px solid blue; border-width: 4px';
      await expect(styledCell({ row, column, css, options: {} })).resolves.toStrictEqual(
        Object.fromEntries([...outer].map((side) => [side, 'single 16 0000FF']))
      );
    }
  );

  it.each(layoutsBy(POSITIONS))(
    '$layout, $position cell: a later border replaces the sides set before it',
    async ({ row, column, options, twoPixels }) => {
      const css = 'border-top: 4px dashed red; border-left-color: red; border: 2px solid blue';
      await expect(styledCell({ row, column, css, options })).resolves.toStrictEqual(
        allSides(`single ${twoPixels} 0000FF`)
      );
    }
  );

  it.each(layoutsBy(POSITIONS))(
    '$layout, $position cell: border: none draws nothing',
    async ({ row, column, options }) => {
      await expect(
        styledCell({ row, column, css: 'border: none', options })
      ).resolves.toStrictEqual({});
    }
  );

  it.each([
    { css: 'border: 2pt solid rgb(1, 2, 3)', expected: 'single 16 010203' },
    { css: 'border: 2pt solid hsl(120, 100%, 25%)', expected: 'single 16 008000' },
    { css: 'border: 2pt inset #abc', expected: 'inset 16 AABBCC' },
    { css: 'border: 2pt outset notacolor', expected: 'outset 16 000000' },
  ])('reads $css', async ({ css, expected }) => {
    await expect(styledCell({ row: 1, column: 1, css, options: {} })).resolves.toStrictEqual(
      allSides(expected)
    );
  });
});

describe('borders of the cells under a rowspan', () => {
  // Column two spans three rows: what the two cells under it draw.
  const cellsUnder = async ({ css, options }) => {
    const { body } = await render({
      html: `<table><tr><td>a</td><td rowspan="3" style="${css}">b</td><td>c</td></tr><tr><td>d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr></table>`,
      options,
    });
    const [, second, third] = descendants(body, 'w:tr');
    return [second, third].map((row) => cellBorders(descendants(row, 'w:tc')[1]));
  };

  it.each(LAYOUTS)('$layout: border', async ({ options, twoPixels }) => {
    const borders = allSides(`single ${twoPixels} 0000FF`);
    await expect(cellsUnder({ css: 'border: 2px solid blue', options })).resolves.toStrictEqual([
      borders,
      borders,
    ]);
  });

  it.each(layoutsBy(SPAN_CASES))(
    '$layout: border-$side$suffix: $value',
    async ({ side, suffix, value, expected, options, twoPixels }) => {
      const css = `border: 2px solid blue; border-${side}${suffix}: ${value}`;
      const line = expected({ size: twoPixels });
      const borders = withSide({ size: twoPixels, side, value: line });
      await expect(cellsUnder({ css, options })).resolves.toStrictEqual([borders, borders]);
    }
  );

  // Only the cell that starts the span takes these today.
  it.each(layoutsBy(NOT_SPANNED))(
    '$layout: $declaration does not reach them',
    async ({ declaration, options, twoPixels }) => {
      const css = `border: 2px solid blue; ${declaration}`;
      const borders = allSides(`single ${twoPixels} 0000FF`);
      await expect(cellsUnder({ css, options })).resolves.toStrictEqual([borders, borders]);
    }
  );
});

describe('borders of a table', () => {
  const tableBorders = async ({ css = '', attributes = '', options = {} }) => {
    const { body } = await render({
      html: `<table ${attributes} style="${css}"><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>`,
      options,
    });
    return {
      table: sidesOf(descendants(body, 'w:tblBorders')[0]),
      cells: descendants(body, 'w:tc').map((cell) => cellBorders(cell)),
    };
  };

  it.each(layoutsBy(SIDE_CASES))(
    '$layout: border-$side$suffix: $value',
    async ({ side, suffix, value, expected, options, twoPixels }) => {
      const { table } = await tableBorders({
        css: `border: 2px solid blue; border-${side}${suffix}: ${value}`,
        options,
      });
      expect(table).toStrictEqual(
        withSide({ size: twoPixels, side, value: expected({ size: twoPixels }) })
      );
    }
  );

  it.each(
    layoutsBy([
      { declaration: 'border-color: red', expected: ({ size }) => `single ${size} ff0000` },
      { declaration: 'border-style: dashed', expected: ({ size }) => `dashed ${size} 0000FF` },
      { declaration: 'border-width: 4px', expected: () => 'single 24 0000FF' },
      { declaration: 'border-width: 1pt', expected: () => 'single 8 0000FF' },
    ])
  )(
    '$layout: $declaration sets all four sides',
    async ({ declaration, expected, options, twoPixels }) => {
      const { table } = await tableBorders({
        css: `border: 2px solid blue; ${declaration}`,
        options,
      });
      expect(table).toStrictEqual(allSides(expected({ size: twoPixels })));
    }
  );

  it.each(LAYOUTS)(
    '$layout: the cells at its edge draw its sides',
    async ({ options, twoPixels }) => {
      const { cells } = await tableBorders({
        css: 'border: 2px solid blue; border-top-color: red; border-right-style: dotted',
        options,
      });
      const line = `single ${twoPixels} 0000FF`;
      expect(cells.map(({ top, bottom }) => ({ top, bottom }))).toStrictEqual([
        { top: `single ${twoPixels} ff0000`, bottom: undefined },
        { top: `single ${twoPixels} ff0000`, bottom: undefined },
        { top: undefined, bottom: line },
        { top: undefined, bottom: line },
      ]);
      expect(cells.map(({ right }) => right)).toStrictEqual([
        undefined,
        `dotted ${twoPixels} 0000FF`,
        undefined,
        `dotted ${twoPixels} 0000FF`,
      ]);
    }
  );

  it.each(LAYOUTS)('$layout: border-collapse: collapse rules the inside too', async (given) => {
    const line = `single ${given.twoPixels} 0000FF`;
    const { table } = await tableBorders({
      css: 'border: 2px solid blue; border-collapse: collapse',
      options: given.options,
    });
    expect(table).toStrictEqual({ ...allSides(line), insideV: line, insideH: line });
  });

  it('leaves the inside alone with border-collapse: separate', async () => {
    const { table } = await tableBorders({
      css: 'border: 2px solid blue; border-collapse: separate',
    });
    expect(table).toStrictEqual(allSides('single 16 0000FF'));
  });

  it.each(['border: none', 'border: 0', 'border-collapse: separate', 'color: red'])(
    'draws nothing with %s',
    async (css) => {
      await expect(tableBorders({ css })).resolves.toStrictEqual({
        table: {},
        cells: [{}, {}, {}, {}],
      });
    }
  );

  it('takes the size of a numeric border attribute, with 1 inside', async () => {
    const { table, cells } = await tableBorders({ attributes: 'border="3"' });
    expect(table).toStrictEqual(allSides('single 3 000000'));
    const outer = 'single 3 000000';
    const inner = 'single 1 000000';
    expect(cells[0]).toStrictEqual({ top: outer, left: outer, bottom: inner, right: inner });
    expect(cells[3]).toStrictEqual({ top: inner, left: inner, bottom: outer, right: outer });
  });

  it('takes any other border attribute as 1', async () => {
    const line = allSides('single 1 000000');
    await expect(tableBorders({ attributes: 'border="yes"' })).resolves.toStrictEqual({
      table: line,
      cells: [line, line, line, line],
    });
  });

  it('keeps the lines of the border attribute on the cells when the table says border-style: none', async () => {
    const { table, cells } = await tableBorders({
      attributes: 'border="1"',
      css: 'border-style: none',
    });
    expect(table).toStrictEqual(allSides('none 1 000000'));
    expect(cells).toStrictEqual(Array.from({ length: 4 }, () => allSides('single 1 000000')));
  });

  it('takes the table.borderOptions of the document as the default', async () => {
    const { table } = await tableBorders({
      options: { table: { borderOptions: { size: 4, stroke: 'double', color: '336699' } } },
    });
    expect(table).toStrictEqual(allSides('double 4 336699'));
  });
});
