/**
 * CSS text-indent (issue #140), read with browserLayout: the first line of <w:ind>.
 *
 * Units: 1px = 15 twips, 1pt = 20 twips. The default font size is 11pt, so 1em = 220 twips.
 */

import { briefs, render } from './helpers/render';

const indents = async (html, options = {}) => {
  const { body } = await render({ html, options: { browserLayout: true, ...options } });
  return briefs(body, 'w:ind');
};

describe('text-indent on a paragraph', () => {
  it.each([
    ['40px', '600'],
    ['+40px', '600'],
    ['36pt', '720'],
    ['2.54cm', '1440'],
    ['0.5in', '720'],
    ['2em', '440'],
    ['.5EM', '110'],
    ['2rem', '440'],
  ])('%s indents the first line', async (value, twips) => {
    await expect(indents(`<p style="text-indent: ${value}">a</p>`)).resolves.toStrictEqual([
      `ind[firstLine=${twips}]`,
    ]);
  });

  it.each([
    ['-20px', '300'],
    ['-1em', '220'],
  ])('%s hangs the lines after the first', async (value, twips) => {
    await expect(
      indents(`<p style="margin-left: 40px; text-indent: ${value}">a</p>`)
    ).resolves.toStrictEqual([`ind[left=600 hanging=${twips}]`]);
  });

  it.each(['0', '-0', '0px', '10%', '20', 'auto', 'inherit', '2em hanging', 'px', '-'])(
    '%s writes no indent',
    async (value) => {
      await expect(indents(`<p style="text-indent: ${value}">a</p>`)).resolves.toStrictEqual([]);
    }
  );

  it.each([
    'margin-left: 20px; text-indent: 40px; margin-right: 10px',
    'text-indent: 40px; margin: 0 10px 0 20px',
  ])('joins the margins: %s', async (style) => {
    await expect(indents(`<p style="${style}">a</p>`)).resolves.toStrictEqual([
      'ind[left=300 right=150 firstLine=600]',
    ]);
  });

  it.each(['font-size: 20pt; text-indent: 2em', 'text-indent: 2em; font-size: 20pt'])(
    'takes an em from the font size of the paragraph: %s',
    async (style) => {
      await expect(indents(`<p style="${style}">a</p>`)).resolves.toStrictEqual([
        'ind[firstLine=800]',
      ]);
    }
  );

  it('is read in a table cell', async () => {
    await expect(
      indents('<table><tr><td><p style="text-indent: 40px">a</p></td></tr></table>')
    ).resolves.toStrictEqual(['ind[firstLine=600]']);
  });

  it('takes a rem from the document font size, whatever the paragraph has', async () => {
    await expect(
      indents('<p style="font-size: 20pt; text-indent: 1rem">a</p>')
    ).resolves.toStrictEqual(['ind[firstLine=220]']);
  });

  it('takes an em from the document font size', async () => {
    await expect(
      indents('<p style="text-indent: 1em">a</p>', { fontSize: 32 })
    ).resolves.toStrictEqual(['ind[firstLine=320]']);
  });
});

describe('a text-indent that would hide the text', () => {
  it.each(['-9999px', '-2em', `-${'9'.repeat(400)}em`])(
    'goes no further than the margin of the paragraph: %#',
    async (value) => {
      await expect(indents(`<p style="text-indent: ${value}">a</p>`)).resolves.toStrictEqual([]);
      await expect(
        indents(`<p style="margin-left: 20px; text-indent: ${value}">a</p>`)
      ).resolves.toStrictEqual(['ind[left=300 hanging=300]']);
    }
  );

  it.each(['9999px', '99999999999999999999999px', `${'9'.repeat(400)}em`])(
    'is left out when it is wider than the page: %#',
    async (value) => {
      await expect(indents(`<p style="text-indent: ${value}">a</p>`)).resolves.toStrictEqual([]);
    }
  );
});

describe('text-indent on a heading', () => {
  it('takes an em from the size of the heading style', async () => {
    await expect(
      indents('<h1 style="text-indent: 1em">a</h1><h2 style="text-indent: 1em">b</h2>', {
        heading: { heading2: { fontSize: 40 } },
      })
    ).resolves.toStrictEqual(['ind[firstLine=480]', 'ind[firstLine=400]']);
  });
});

describe('text-indent on a container', () => {
  it('reaches the paragraphs, the headings and the bare text in it', async () => {
    await expect(
      indents('<div style="text-indent: 40px"><p>a</p><h2>b</h2><section><p>c</p></section>d</div>')
    ).resolves.toStrictEqual(Array.from({ length: 4 }, () => 'ind[firstLine=600]'));
  });

  it('gives way to the indent of the paragraph', async () => {
    await expect(
      indents(
        '<div style="text-indent: 40px"><p style="text-indent: 0">a</p><p style="text-indent: 10px">b</p></div>'
      )
    ).resolves.toStrictEqual(['ind[firstLine=150]']);
  });

  it('is inherited as a length: an em is that of the container', async () => {
    await expect(
      indents(
        '<div style="font-size: 20pt; text-indent: 2em"><p style="font-size: 10pt">a</p></div><div style="text-indent: 1em"><h1>b</h1></div>'
      )
    ).resolves.toStrictEqual(['ind[firstLine=800]', 'ind[firstLine=220]']);
  });
});

describe('where text-indent is not read', () => {
  it.each([
    ['a list item', '<ul><li style="text-indent: 40px">a</li></ul>'],
    ['a paragraph of a list item', '<ol><li><p style="text-indent: 40px">a</p><p>b</p></li></ol>'],
    ['a list in a container', '<div style="text-indent: 40px"><ul><li>a</li></ul></div>'],
    [
      'a checklist',
      '<ul data-checklist="true"><li><p style="text-indent: 40px">a</p><p>b</p></li></ul>',
    ],
  ])('keeps the indent of %s', async (_, html) => {
    await expect(indents(html)).resolves.toStrictEqual(
      await indents(html.replaceAll('text-indent: 40px', ''))
    );
  });

  it('writes nothing without browserLayout', async () => {
    await expect(
      indents('<p style="text-indent: 40px">a</p>', { browserLayout: false })
    ).resolves.toStrictEqual([]);
  });
});
