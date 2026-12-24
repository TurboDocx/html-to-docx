/**
 * CSS lengths and colours, on every property that takes one.
 *
 * By hand: a twip is 1/20 of a point, a half-point 1/2, a CSS pixel 3/4 of a point (15 twips).
 * Centimetres and inches go through whole points, so 1cm (28.35pt) is 560 twips, not 567.
 */
import { descendants } from './helpers/ooxml-structure';
import { briefs, render } from './helpers/render';
import { fontFamilyToTableObject } from '../src/utils/font-family-conversion';
import {
  EIPToPixel,
  EIPToPoint,
  EMUToPixel,
  HIPToCm,
  HIPToInch,
  HIPToPixel,
  TWIPToPixel,
  TWIPToPoint,
  cmToHIP,
  inchToHIP,
  pointToPixel,
} from '../src/utils/unit-conversion';

const LAYOUTS = [
  { layout: 'default layout', options: {}, lengthRule: 'auto' },
  { layout: 'browserLayout', options: { browserLayout: true }, lengthRule: 'atLeast' },
];
const inBothLayouts = (cases) =>
  LAYOUTS.flatMap((layout) => cases.map((given) => ({ ...given, ...layout })));

const paragraph = async ({ css, options = {}, name }) => {
  const { body } = await render({ html: `<p style="${css}">a</p>`, options });
  return briefs(body, name);
};

const TWIPS = [
  { length: '1cm', twips: 560 },
  { length: '2.54cm', twips: 1440 },
  { length: '0.5in', twips: 720 },
  { length: '10pt', twips: 200 },
  { length: '10px', twips: 150 },
  { length: '7.5PX', twips: 113 },
];

describe('line-height', () => {
  it.each(inBothLayouts(TWIPS))('$layout: $length', async (given) => {
    await expect(
      paragraph({ css: `line-height: ${given.length}`, options: given.options, name: 'w:spacing' })
    ).resolves.toStrictEqual([`spacing[line=${given.twips} lineRule=${given.lengthRule}]`]);
  });

  it.each([
    { value: '1.5', line: 360 },
    { value: '150%', line: 360 },
    { value: '2em', line: 480 },
    { value: 'normal', line: 240 },
    { value: 'bogus', line: 240 },
  ])('browserLayout: $value is a multiple of a line', async ({ value, line }) => {
    await expect(
      paragraph({
        css: `line-height: ${value}`,
        options: { browserLayout: true },
        name: 'w:spacing',
      })
    ).resolves.toStrictEqual([`spacing[line=${line} lineRule=auto]`]);
  });

  it('browserLayout: rem is a height, from the font size of the document', async () => {
    // 1.5 x 11pt (the default) is 16.5pt.
    await expect(
      paragraph({
        css: 'line-height: 1.5rem',
        options: { browserLayout: true },
        name: 'w:spacing',
      })
    ).resolves.toStrictEqual(['spacing[line=330 lineRule=atLeast]']);
  });

  it.each([
    { css: 'line-height: 1.5', line: 360 },
    { css: 'font-size: 20pt; line-height: 1.5', line: 600 },
    { css: 'font-size: 20pt; line-height: 150%', line: 600 },
    { css: 'line-height: 2em', line: 240 },
  ])('default layout: $css, as 1.23.3 did', async ({ css, line }) => {
    await expect(paragraph({ css, name: 'w:spacing' })).resolves.toStrictEqual([
      `spacing[line=${line} lineRule=auto]`,
    ]);
  });
});

describe('font-size', () => {
  it.each(
    inBothLayouts([
      { size: '1cm', halfPoints: 57 },
      { size: '0.5in', halfPoints: 72 },
      { size: '10pt', halfPoints: 20 },
      { size: '10px', halfPoints: 15 },
      { size: '50%', halfPoints: 11 },
    ])
  )('$layout: $size', async ({ size, halfPoints, options }) => {
    const sizes = await paragraph({ css: `font-size: ${size}`, options, name: 'w:sz' });
    expect(new Set(sizes)).toStrictEqual(new Set([`sz[val=${halfPoints}]`]));
  });

  it.each(['bogus', '0', '-3em', 'inherit'])(
    'browserLayout: keeps the size it had with %s',
    async (size) => {
      await expect(
        paragraph({ css: `font-size: ${size}`, options: { browserLayout: true }, name: 'w:sz' })
      ).resolves.toStrictEqual([]);
    }
  );

  it.each(['bogus', '2em', 'large'])('default layout: 5pt with %s, as 1.23.3 did', async (size) => {
    await expect(paragraph({ css: `font-size: ${size}`, name: 'w:sz' })).resolves.toStrictEqual([
      'sz[val=10]',
    ]);
  });
});

describe('margin', () => {
  it.each(TWIPS)('default layout: $length is the space after and the indents', async (given) => {
    await expect(
      paragraph({ css: `margin: ${given.length}`, name: 'w:pPr' })
    ).resolves.toStrictEqual([
      `pPr{spacing[after=${given.twips} lineRule=auto] ind[left=${given.twips} right=${given.twips}]}`,
    ]);
  });

  it.each(TWIPS)('browserLayout: $length is the space before too', async ({ length, twips }) => {
    await expect(
      paragraph({ css: `margin: ${length}`, options: { browserLayout: true }, name: 'w:pPr' })
    ).resolves.toStrictEqual([
      `pPr{spacing[before=${twips} after=${twips} lineRule=auto] ind[left=${twips} right=${twips}]}`,
    ]);
  });

  it.each([
    { margin: '1cm 2cm', before: 560, after: 560, left: 1140, right: 1140 },
    { margin: '1px 2px 3px', before: 15, after: 45, left: 30, right: 30 },
    { margin: '1px 2px 3px 4px', before: 15, after: 45, left: 60, right: 30 },
  ])('reads the shorthand $margin', async ({ margin, before, after, left, right }) => {
    await expect(
      paragraph({ css: `margin: ${margin}`, options: { browserLayout: true }, name: 'w:pPr' })
    ).resolves.toStrictEqual([
      `pPr{spacing[before=${before} after=${after} lineRule=auto] ind[left=${left} right=${right}]}`,
    ]);
    await expect(paragraph({ css: `margin: ${margin}`, name: 'w:pPr' })).resolves.toStrictEqual([
      `pPr{spacing[after=${after} lineRule=auto] ind[left=${left} right=${right}]}`,
    ]);
  });

  it.each(inBothLayouts([{ value: 'auto' }, { value: '2em' }, { value: 'bogus' }]))(
    '$layout: $value changes nothing',
    async ({ value, options }) => {
      await expect(
        paragraph({
          css: `margin: ${value}; margin-left: ${value}; margin-bottom: ${value}`,
          options,
          name: 'w:pPr',
        })
      ).resolves.toStrictEqual(['pPr{spacing[lineRule=auto]}']);
    }
  );

  it('reads only the first and third of five values', async () => {
    const css = 'margin: 1px 2px 3px 4px 5px';
    await expect(paragraph({ css, name: 'w:pPr' })).resolves.toStrictEqual([
      'pPr{spacing[after=0 lineRule=auto] ind}',
    ]);
    await expect(
      paragraph({ css, name: 'w:pPr', options: { browserLayout: true } })
    ).resolves.toStrictEqual(['pPr{spacing[before=15 after=45 lineRule=auto] ind}']);
  });

  it('writes a percentage as that many twips', async () => {
    await expect(paragraph({ css: 'margin: 50%', name: 'w:ind' })).resolves.toStrictEqual([
      'ind[left=50 right=50]',
    ]);
  });

  it.each([
    { css: 'margin-left: 10px', expected: 'ind[left=150]' },
    { css: 'margin-right: 10px', expected: 'ind[right=150]' },
    { css: 'margin-left: 10px; margin-right: 20px', expected: 'ind[left=150 right=300]' },
  ])('indents with $css', async ({ css, expected }) => {
    await expect(paragraph({ css, name: 'w:ind' })).resolves.toStrictEqual([expected]);
  });

  it.each([
    { margin: '0', spacing: 'spacing[before=0 after=0 lineRule=auto]' },
    { margin: '-5px', spacing: 'spacing[lineRule=auto]' },
    { margin: '10%', spacing: 'spacing[lineRule=auto]' },
  ])('browserLayout: $margin above and below', async ({ margin, spacing }) => {
    await expect(
      paragraph({
        css: `margin-top: ${margin}; margin-bottom: ${margin}`,
        options: { browserLayout: true },
        name: 'w:spacing',
      })
    ).resolves.toStrictEqual([spacing]);
  });
});

describe('table lengths', () => {
  const table = async ({ html, options, name }) => {
    const { body } = await render({ html, options });
    return briefs(body, name);
  };

  it.each([...TWIPS, { length: '50%', twips: 1500 }])(
    'a row $length high, in a table 3000 twips high',
    async ({ length, twips }) => {
      await expect(
        table({
          html: `<table style="height: 200px"><tr style="height: ${length}"><td>a</td></tr></table>`,
          name: 'w:trHeight',
        })
      ).resolves.toStrictEqual([`trHeight[val=${twips} hRule=atLeast]`]);
    }
  );

  it('takes the height of a row from its first cell', async () => {
    await expect(
      table({
        html: '<table><tr><td style="height: 1cm">a</td><td style="height: 9cm">b</td></tr></table>',
        name: 'w:trHeight',
      })
    ).resolves.toStrictEqual(['trHeight[val=560 hRule=atLeast]']);
  });

  it.each(TWIPS)('a cell $length wide', async ({ length, twips }) => {
    await expect(
      table({
        html: `<table><tr><td style="width: ${length}">a</td></tr></table>`,
        name: 'w:tcW',
      })
    ).resolves.toStrictEqual([`tcW[w=${twips} type=dxa]`]);
  });

  // 8640 twips lie between the default margins.
  it.each([
    { css: 'width: 400px', twips: 6000 },
    { css: 'width: 50%', twips: 4320 },
    { css: 'width: 5000px', twips: 8640 },
    { css: 'min-width: 300px', twips: 4500 },
    { css: 'min-width: 50%', twips: 4320 },
    { css: 'width: 400px; max-width: 300px', twips: 4500 },
    { css: 'width: 400px; max-width: 50%', twips: 4320 },
    { css: 'width: 100px; max-width: 300px', twips: 1500 },
    { css: 'width: 100px; min-width: 200px', twips: 3000 },
    { css: 'width: 100px; min-width: 50%', twips: 4320 },
    { css: 'width: 300px; max-width: 100px; min-width: 200px', twips: 3000 },
  ])('a table of $css', async ({ css, twips }) => {
    await expect(
      table({ html: `<table style="${css}"><tr><td>a</td></tr></table>`, name: 'w:tblW' })
    ).resolves.toStrictEqual([`tblW[type=dxa w=${twips}]`]);
  });

  it.each(['max-width: 100px', 'width: auto', 'min-width: 9in'])(
    'leaves the width of the table to Word with %s',
    async (css) => {
      await expect(
        table({ html: `<table style="${css}"><tr><td>a</td></tr></table>`, name: 'w:tblW' })
      ).resolves.toStrictEqual([]);
    }
  );

  it.each([
    { width: '1cm', columns: [560, 6940] },
    { width: '1in', columns: [1440, 6060] },
    { width: '10pt', columns: [200, 7300] },
    { width: '100px', columns: [1500, 6000] },
    { width: '50%', columns: [3750, 3750] },
    { width: 'auto', columns: [3750, 3750] },
    { width: '900px', columns: [13500, 0] },
    { width: '7500twips', columns: [3750, 3750] },
  ])('a fixed table 500px wide with a first column of $width', async ({ width, columns }) => {
    const { body } = await render({
      html: `<table style="table-layout: fixed; width: 500px"><colgroup><col style="width: ${width}"><col></colgroup><tr><td>a</td><td>b</td></tr></table>`,
      options: { browserLayout: true },
    });
    expect(
      descendants(body, 'w:gridCol').map(({ attributes }) => Number(attributes['w:w']))
    ).toStrictEqual(columns);
  });
});

describe('a <col> with a width attribute', () => {
  const grid = async (width) => {
    const { body } = await render({
      html: `<table style="table-layout: fixed; width: ${width}"><colgroup><col width="100"><col width="100px"><col></colgroup><tr><td>a</td><td>b</td><td>c</td></tr></table>`,
      options: { browserLayout: true },
    });
    return briefs(body, 'w:tblGrid');
  };

  it.each([
    { width: '400px', left: 3000 },
    { width: '100px', left: 0 },
  ])('leaves the rest of $width to the others', async ({ width, left }) => {
    await expect(grid(width)).resolves.toStrictEqual([
      `tblGrid{gridCol[w=1500] gridCol[w=1500] gridCol[w=${left}]}`,
    ]);
  });

  it('gives what rounding leaves over to the last column', async () => {
    const column = '<col style="width: 33.33%">';
    const { body } = await render({
      html: `<table style="table-layout: fixed; width: 333.33px"><colgroup>${column.repeat(
        3
      )}</colgroup><tr><td>a</td><td>b</td><td>c</td></tr></table>`,
      options: { browserLayout: true },
    });
    // 5000 twips, of which a third is 1666.5.
    expect(briefs(body, 'w:gridCol')).toStrictEqual([
      'gridCol[w=1667]',
      'gridCol[w=1667]',
      'gridCol[w=1666]',
    ]);
  });

  it('keeps to the columns it was given when a row has more', async () => {
    const { body } = await render({
      html: '<table style="table-layout: fixed; width: 400px"><colgroup><col width="100"></colgroup><tr><td>a</td><td rowspan="2" colspan="2">b</td></tr><tr><td>c</td></tr></table>',
      options: { browserLayout: true },
    });
    expect(briefs(body, 'w:gridCol')).toStrictEqual(['gridCol[w=1500]']);
    expect(briefs(body, 'w:tcPr')).toStrictEqual([
      'tcPr{tcW[w=1500 type=dxa]}',
      // Half of the 8640 twips between the margins.
      'tcPr{tcW[w=4320 type=dxa] gridSpan[val=2] vMerge[val=restart]}',
      'tcPr{tcW[w=1500 type=dxa]}',
      'tcPr{gridSpan[val=2] vMerge[val=continue]}',
    ]);
  });
});

describe('colours', () => {
  it.each([
    { color: 'hsl(0, 0%, 50%)', hex: '808080' },
    { color: 'hsl(300, 100%, 50%)', hex: 'ff00ff' },
    { color: 'hsl(120, 100%, 25%)', hex: '008000' },
    { color: 'hsl(200, 50%, 60%)', hex: '66aacc' },
    { color: 'hsl(30, 80%, 40%)', hex: 'b86614' },
    { color: 'rgb(1, 2, 3)', hex: '010203' },
    { color: 'rgb(255, 0, 128)', hex: 'ff0080' },
    { color: '#ABC', hex: 'AABBCC' },
    { color: '#a1b2c3', hex: 'a1b2c3' },
    { color: 'RebeccaPurple', hex: '663399' },
    { color: 'nonsense', hex: '000000' },
  ])('$color', async ({ color, hex }) => {
    await expect(paragraph({ css: `color: ${color}`, name: 'w:color' })).resolves.toStrictEqual([
      `color[val=${hex}]`,
    ]);
  });

  it.each(['transparent', 'auto'])('no colour for %s', async (color) => {
    await expect(
      paragraph({
        css: `color: ${color}; background-color: ${color}; background: ${color}; display: block`,
        name: 'w:rPr',
      })
    ).resolves.toStrictEqual(['rPr']);
  });

  it('keeps no colour of a row that is transparent', async () => {
    const { body } = await render({
      html: '<table><tr style="color: transparent; background-color: transparent; font-weight: normal; font-size: bogus"><td>a</td></tr></table>',
      options: { browserLayout: true },
    });
    expect(briefs(body, 'w:shd')).toStrictEqual([]);
    expect(new Set(briefs(body, 'w:rPr'))).toStrictEqual(new Set(['rPr']));
  });
});

describe('unit conversions', () => {
  // Nothing in the converter calls these eleven; they are exported, so they keep their meaning.
  it.each([
    { convert: EMUToPixel, value: 19050, expected: 2 },
    { convert: TWIPToPoint, value: 240, expected: 12 },
    { convert: TWIPToPixel, value: 1440, expected: 96 },
    { convert: HIPToPixel, value: 24, expected: 16 },
    { convert: pointToPixel, value: 12, expected: 16 },
    { convert: EIPToPoint, value: 24, expected: 3 },
    { convert: EIPToPixel, value: 24, expected: 4 },
    { convert: cmToHIP, value: 2.54, expected: 144 },
    { convert: HIPToCm, value: 144, expected: 2.54 },
    { convert: inchToHIP, value: 0.5, expected: 72 },
    { convert: HIPToInch, value: 72, expected: 0.5 },
  ])('$convert.name($value) is $expected', ({ convert, value, expected }) => {
    expect(convert(value)).toBeCloseTo(expected, 6);
  });

  it('gives the fallback font for a missing font-family', () => {
    expect(fontFamilyToTableObject(undefined, 'Arial')).toStrictEqual({
      fontName: 'Arial',
      genericFontName: 'Arial',
    });
  });
});
