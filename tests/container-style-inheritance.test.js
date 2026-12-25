/**
 * Container style inheritance tests (issue #268).
 *
 * Inheritable text styles (font-family, color, font-size, line-height, ...)
 * set on a container element such as a wrapping <div> must cascade to the
 * text inside it, the way CSS inheritance works. A child's own style wins.
 *
 * Box styles (margin, background, page-break-*) are NOT inherited in CSS and
 * must not be copied onto children.
 */

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

async function bodyXml(html, options = undefined) {
  const buf = await HTMLtoDOCX(html, null, {
    deterministicIds: true,
    ...(options ?? { browserLayout: true }),
  });
  const { xml } = await parseDOCX(buf);
  return xml;
}

// Inner XML of every element matching `re` whose text contains `needle`
function elementsWithText(xml, re, needle) {
  return [...xml.matchAll(re)].map((m) => m[1]).filter((inner) => inner.includes(`>${needle}<`));
}

function runsWithText(xml, needle) {
  const runs = elementsWithText(xml, /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g, needle);
  if (runs.length === 0) throw new Error(`No run found with text "${needle}"`);
  return runs;
}

function paragraphWithText(xml, needle) {
  const paragraphs = elementsWithText(xml, /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g, needle);
  if (paragraphs.length === 0) throw new Error(`No paragraph found with text "${needle}"`);
  return paragraphs[0];
}

const fontOf = (run) => {
  const m = run.match(/<w:rFonts w:ascii="([^"]+)"/);
  return m ? m[1] : null;
};
const colorOf = (run) => {
  const m = run.match(/<w:color w:val="([^"]+)"/);
  return m ? m[1].toUpperCase() : null;
};
const sizeOf = (run) => {
  const m = run.match(/<w:sz w:val="([^"]+)"/);
  return m ? m[1] : null;
};

describe('Container style inheritance (issue #268)', () => {
  test('font-family on a wrapping div reaches heading, paragraph and bold runs', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial, sans-serif;">' +
        '<h1>Title</h1>' +
        '<p>Some <strong>body</strong> text.</p>' +
        '</div>'
    );
    expect(fontOf(runsWithText(xml, 'Title')[0])).toBe('Arial');
    expect(fontOf(runsWithText(xml, 'Some ')[0])).toBe('Arial');
    expect(fontOf(runsWithText(xml, 'body')[0])).toBe('Arial');
    expect(fontOf(runsWithText(xml, ' text.')[0])).toBe('Arial');
  });

  test('bare text directly inside a styled div gets the div font', async () => {
    const xml = await bodyXml('<div style="font-family: Arial;">bare text</div>');
    expect(fontOf(runsWithText(xml, 'bare text')[0])).toBe('Arial');
  });

  test('font-family cascades through nested unstyled divs', async () => {
    const xml = await bodyXml('<div style="font-family: Arial;"><div><p>Deep</p></div></div>');
    expect(fontOf(runsWithText(xml, 'Deep')[0])).toBe('Arial');
  });

  test("a child's own font-family wins over the inherited one", async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial;">' +
        '<p style="font-family: Georgia;">Own</p>' +
        '<p>Inherited</p>' +
        '</div>'
    );
    expect(fontOf(runsWithText(xml, 'Own')[0])).toBe('Georgia');
    expect(fontOf(runsWithText(xml, 'Inherited')[0])).toBe('Arial');
  });

  test('an inner div style overrides an outer div style for its subtree', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial; color: #ff0000;">' +
        '<div style="font-family: Georgia;"><p>Inner</p></div>' +
        '<p>Outer</p>' +
        '</div>'
    );
    const inner = runsWithText(xml, 'Inner')[0];
    expect(fontOf(inner)).toBe('Georgia');
    // color was not overridden by the inner div, so it still cascades
    expect(colorOf(inner)).toBe('FF0000');
    expect(fontOf(runsWithText(xml, 'Outer')[0])).toBe('Arial');
  });

  test('color and font-size on a wrapping div cascade to runs', async () => {
    const xml = await bodyXml(
      '<div style="color: #ff0000; font-size: 20pt;"><p>Colored <em>text</em></p></div>'
    );
    ['Colored ', 'text'].forEach((needle) => {
      const run = runsWithText(xml, needle)[0];
      expect(colorOf(run)).toBe('FF0000');
      expect(sizeOf(run)).toBe('40');
    });
  });

  test('line-height on a wrapping div cascades to paragraph spacing', async () => {
    const xml = await bodyXml('<div style="line-height: 24pt;"><p>Spaced</p></div>');
    expect(paragraphWithText(xml, 'Spaced')).toMatch(/<w:spacing[^>]*w:line="480"/);
  });

  test('text-align on a wrapping div cascades to paragraph justification', async () => {
    const xml = await bodyXml('<div style="text-align: center;"><p>Centered</p></div>');
    expect(paragraphWithText(xml, 'Centered')).toMatch(/<w:jc w:val="center"/);
  });

  test('other container elements (section, article) also cascade styles', async () => {
    const xml = await bodyXml(
      '<section style="font-family: Arial;"><p>InSection</p></section>' +
        '<article style="font-family: Georgia;"><p>InArticle</p></article>'
    );
    expect(fontOf(runsWithText(xml, 'InSection')[0])).toBe('Arial');
    expect(fontOf(runsWithText(xml, 'InArticle')[0])).toBe('Georgia');
  });

  test('a div with page-break styles still cascades its text styles', async () => {
    const xml = await bodyXml(
      '<div style="page-break-before: always; font-family: Arial;"><p>AfterBreak</p></div>'
    );
    expect(fontOf(runsWithText(xml, 'AfterBreak')[0])).toBe('Arial');
  });

  test('inherited font-size does not flatten headings, but font-family still reaches them', async () => {
    const xml = await bodyXml(
      '<div style="font-size: 12pt; font-family: Arial;"><h1>BigTitle</h1><p>Body</p></div>'
    );
    const heading = runsWithText(xml, 'BigTitle')[0];
    // No explicit size: the Heading1 style keeps the heading larger than body text
    expect(sizeOf(heading)).toBeNull();
    expect(fontOf(heading)).toBe('Arial');
    expect(sizeOf(runsWithText(xml, 'Body')[0])).toBe('24');
  });

  test("a heading's own font-size still applies inside a sized container", async () => {
    const xml = await bodyXml(
      '<div style="font-size: 12pt;"><h2 style="font-size: 30pt;">OwnSize</h2></div>'
    );
    expect(sizeOf(runsWithText(xml, 'OwnSize')[0])).toBe('60');
  });

  test('<pre> keeps its monospace font inside a font-styled container', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial; color: #ff0000;"><pre>PreText</pre></div>'
    );
    const run = runsWithText(xml, 'PreText')[0];
    expect(fontOf(run)).toBe('Courier');
    // Other inheritable styles still reach the <pre>
    expect(colorOf(run)).toBe('FF0000');
  });

  test("<pre>'s own font-family still wins", async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial;"><pre style="font-family: Consolas;">OwnPre</pre></div>'
    );
    expect(fontOf(runsWithText(xml, 'OwnPre')[0])).toBe('Consolas');
  });

  test('table cells inside a styled div get the font and color', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial; color: #ff0000;">' +
        '<table><thead><tr><th>Head</th></tr></thead><tbody><tr><td>Cell</td></tr></tbody></table>' +
        '</div>'
    );
    ['Head', 'Cell'].forEach((needle) => {
      const run = runsWithText(xml, needle)[0];
      expect(fontOf(run)).toBe('Arial');
      expect(colorOf(run)).toBe('FF0000');
    });
  });

  test('font-family on a table itself reaches its cells, and row/cell styles win', async () => {
    const xml = await bodyXml(
      '<table style="font-family: Arial;">' +
        '<tr><td>Plain</td></tr>' +
        '<tr style="font-family: Georgia;"><td>RowOwn</td></tr>' +
        '<tr><td style="font-family: Verdana;">CellOwn</td></tr>' +
        '</table>'
    );
    expect(fontOf(runsWithText(xml, 'Plain')[0])).toBe('Arial');
    expect(fontOf(runsWithText(xml, 'RowOwn')[0])).toBe('Georgia');
    expect(fontOf(runsWithText(xml, 'CellOwn')[0])).toBe('Verdana');
  });

  test('list items inside a styled div get the font', async () => {
    const xml = await bodyXml('<div style="font-family: Arial;"><ul><li>Item</li></ul></div>');
    expect(fontOf(runsWithText(xml, 'Item')[0])).toBe('Arial');
  });

  test('text-shadow on a wrapping div cascades to runs', async () => {
    const xml = await bodyXml('<div style="text-shadow: 1px 1px 2px #000;"><p>Shadowed</p></div>');
    expect(runsWithText(xml, 'Shadowed')[0]).toMatch(/<w:shadow\b/);
  });

  test('an image in a text-align div is centered without invalid attributes on <w:jc>', async () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const xml = await bodyXml(`<div style="text-align: center;"><img src="${png}"></div>`);
    expect(xml).toMatch(/<w:jc w:val="center"\/>/);
    expect(xml).not.toMatch(/<w:jc[^>]*w:lineRule/);
  });

  test('<div class="page-break"> still emits only a page break', async () => {
    const xml = await bodyXml(
      '<p>Before</p><div class="page-break" style="font-family: Arial;"></div><p>After</p>'
    );
    expect(xml.match(/<w:br w:type="page"\/>/g)).toHaveLength(1);
    expect(fontOf(runsWithText(xml, 'After')[0])).toBeNull();
  });

  test('non-inherited box styles on a div are not copied to children', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial; margin-left: 2in; background-color: #00ff00; page-break-after: always;">' +
        '<p>First</p><p>Second</p>' +
        '</div>'
    );
    ['First', 'Second'].forEach((needle) => {
      const para = paragraphWithText(xml, needle);
      expect(para).not.toMatch(/<w:ind\b/);
      expect(para).not.toMatch(/<w:shd\b/);
      expect(para).not.toMatch(/<w:br w:type="page"/);
    });
    // The div's own page-break-after still produces exactly one break
    expect(xml.match(/<w:br w:type="page"\/>/g)).toHaveLength(1);
  });

  test('font-style on a wrapping div cascades to runs', async () => {
    const xml = await bodyXml('<div style="font-style: italic;"><p>Slanted</p></div>');
    expect(runsWithText(xml, 'Slanted')[0]).toMatch(/<w:i\/>/);
  });

  // The document default is 11pt (22 half-points).
  test.each([
    ['em in em', '<div style="font-size: 2em"><p style="font-size: 2em">T</p></div>', '88'],
    [
      'em through nested divs',
      '<div style="font-size: 2em"><div style="font-size: 2em"><p>T</p></div></div>',
      '88',
    ],
    ['% in %', '<div style="font-size: 200%"><p style="font-size: 150%">T</p></div>', '66'],
    ['em in pt', '<div style="font-size: 20pt"><p style="font-size: 0.5em">T</p></div>', '20'],
    ['pt in em', '<div style="font-size: 3em"><p style="font-size: 12pt">T</p></div>', '24'],
    ['rem in pt', '<div style="font-size: 40pt"><p style="font-size: 1rem">T</p></div>', '22'],
    [
      'an unreadable size',
      '<div style="font-size: 20pt"><p style="font-size: junk">T</p></div>',
      '40',
    ],
  ])('resolves a nested font-size: %s', async (_name, html, size) => {
    const [run] = runsWithText(await bodyXml(html), 'T');
    expect(sizeOf(run)).toBe(size);
  });

  test('a page section and a <figure> cascade to their content', async () => {
    const section = await bodyXml(
      '<div data-docx-section="0" style="color: #ff0000;"><p>InSection</p></div>',
      { browserLayout: true, sections: [{}] }
    );
    const figure = await bodyXml(
      '<figure style="color: #ff0000;"><table><tr><td>InFigure</td></tr></table></figure>'
    );
    expect(colorOf(runsWithText(section, 'InSection')[0])).toBe('FF0000');
    expect(colorOf(runsWithText(figure, 'InFigure')[0])).toBe('FF0000');
  });

  test('a nested list inherits from the container and from the item it sits in', async () => {
    const xml = await bodyXml(
      '<div style="font-family: Arial"><ul><li>outer<ul><li>middle<ol><li>inner</li></ol></li></ul></li>' +
        '<li style="color: #00AA00">green<ul><li>green child</li>' +
        '<li style="color: #0000FF">blue child</li></ul></li></ul></div>'
    );
    ['outer', 'middle', 'inner', 'green child'].forEach((text) => {
      expect(fontOf(runsWithText(xml, text)[0])).toBe('Arial');
    });
    expect(colorOf(runsWithText(xml, 'inner')[0])).toBeNull();
    expect(colorOf(runsWithText(xml, 'green child')[0])).toBe('00AA00');
    expect(colorOf(runsWithText(xml, 'blue child')[0])).toBe('0000FF');
  });

  test('a relative font size in a nested list scales the size of the list it is in', async () => {
    const xml = await bodyXml(
      '<ul style="font-size: 20px"><li>outer<ul style="font-size: 2em"><li>inner</li></ul></li></ul>'
    );
    expect(sizeOf(runsWithText(xml, 'outer')[0])).toBe('30');
    expect(sizeOf(runsWithText(xml, 'inner')[0])).toBe('60');
  });

  test.each(['thead', 'tbody', 'tfoot'])(
    '<%s> takes the table style and its own wins',
    async (tag) => {
      const xml = await bodyXml(
        `<table style="color: #FF0000; font-family: Arial"><${tag} style="color: #00AA00"><tr><td>cell</td></tr></${tag}></table>`
      );
      expect(colorOf(runsWithText(xml, 'cell')[0])).toBe('00AA00');
      expect(fontOf(runsWithText(xml, 'cell')[0])).toBe('Arial');
    }
  );

  test('a normal weight or style on a container leaves bold, italic and headings as they are', async () => {
    const xml = await bodyXml(
      '<div style="font-weight: normal; font-style: normal"><b>b</b><strong>strong</strong>' +
        '<i>i</i><em>em</em><h2>heading</h2></div>'
    );
    ['b', 'strong'].forEach((text) => {
      expect(runsWithText(xml, text)[0]).toContain('<w:b/>');
    });
    ['i', 'em'].forEach((text) => {
      expect(runsWithText(xml, text)[0]).toContain('<w:i/>');
    });
    expect(runsWithText(xml, 'heading')[0]).not.toContain('<w:b w:val="0"/>');
  });

  test('changes nothing without browserLayout', async () => {
    const plain = '<div><h1>T</h1>bare<table><tr><td>C</td></tr></table></div>';
    const styled = plain.replace('<div>', '<div style="color: red; font-size: 2em">');
    const plainXml = await bodyXml(plain, {});
    await expect(bodyXml(styled, {})).resolves.toBe(plainXml);
  });
});

// A container's own background is not written, so in 1.24.0 its light text was black on white.
describe('a light color of a container, with browserLayout', () => {
  const dark = 'background-color:#003366;color:#ffffff';

  test.each([
    ['<div>', `<div style="${dark}"><p>x</p></div>`],
    ['<div> with bare text', `<div style="${dark}">x</div>`],
    ['<section>', `<section style="${dark}"><h2>x</h2></section>`],
    ['<div> without a background', '<div style="color: white"><p>x</p></div>'],
    ['<div> around a list', `<div style="${dark}"><ul><li>x</li></ul></div>`],
    [
      '<div> with a light paragraph',
      `<div style="${dark}"><p style="background:#fafafa">x</p></div>`,
    ],
    [
      '<div> with a transparent paragraph',
      `<div style="${dark}"><p style="background:transparent">x</p></div>`,
    ],
    [
      '<div> around a dark <blockquote>',
      `<div style="color:#fff"><blockquote style="background:#003366"><section><h2>a</h2></section><section>x</section></blockquote></div>`,
    ],
    ['<table>', `<table style="${dark}"><tr><td>x</td></tr></table>`],
    ['<thead>', `<table><thead style="${dark}"><tr><th>x</th></tr></thead></table>`],
    ['list, in the list inside it', `<ul style="${dark}"><li>a<ul><li>x</li></ul></li></ul>`],
    ['list item, in the list inside it', `<ul><li style="${dark}">a<ul><li>x</li></ul></li></ul>`],
  ])('does not hide the text of a %s', async (_, html) => {
    const [run] = runsWithText(await bodyXml(html), 'x');
    expect(colorOf(run)).toBeNull();
  });

  test('reaches a child with a dark background of its own, and the other styles reach all', async () => {
    const xml = await bodyXml(
      '<div style="color:#fff;font-family:Georgia"><p style="background:#003366">x</p><p>y</p></div>'
    );
    const [[x], [y]] = [runsWithText(xml, 'x'), runsWithText(xml, 'y')];
    expect(colorOf(x)).toMatch(/^ffffff$/i);
    expect(colorOf(y)).toBeNull();
    expect([fontOf(x), fontOf(y)]).toStrictEqual(['Georgia', 'Georgia']);
  });

  test('a dark color still reaches the text', async () => {
    const [run] = runsWithText(await bodyXml('<div style="color:#003366"><p>x</p></div>'), 'x');
    expect(colorOf(run)).toBe('003366');
  });
});

// A background that cannot be read is written as black. Text without a color is then white in Word,
// so a dark color that is only inherited would hide it.
describe('a dark color and a background that cannot be read, with browserLayout', () => {
  const dark = 'color:#333333';

  describe.each([
    ['a paragraph', (b) => `<div style="${dark}"><p style="${b}">x</p></div>`],
    ['a heading', (b) => `<div style="${dark}"><h2 style="${b}">x</h2></div>`],
    ['a span', (b) => `<div style="${dark}"><p>a <span style="${b}">x</span></p></div>`],
    ['a <strong>', (b) => `<div style="${dark}"><p>a <strong style="${b}">x</strong></p></div>`],
    ['a list', (b) => `<div style="${dark}"><ul style="${b}"><li>x</li></ul></div>`],
    ['a list item', (b) => `<ul style="${dark}"><li style="${b}">x</li></ul>`],
    ['a cell', (b) => `<table style="${dark}"><tr><td style="${b}">x</td></tr></table>`],
    [
      'a cell of a row',
      (b) => `<table><tr style="${dark}"><td style="${b}"><p>x</p></td></tr></table>`,
    ],
    ['a row', (b) => `<table style="${dark}"><tr style="${b}"><td>x</td></tr></table>`],
  ])('on %s', (_, wrap) => {
    test.each(['background:none', 'background-color:inherit', 'background:rgba(0,0,0,.05)'])(
      'the color does not reach %s',
      async (background) => {
        const xml = await bodyXml(wrap(background));
        const [run] = runsWithText(xml, 'x');
        expect(colorOf(run)).toBeNull();
        expect(xml).toContain('w:fill="000000"');
      }
    );

    test('the color reaches a background that can be read', async () => {
      const [run] = runsWithText(await bodyXml(wrap('background:#ffeecc')), 'x');
      expect(colorOf(run)).toBe('333333');
    });
  });

  test('the color goes through a container, whose background is not written', async () => {
    const xml = await bodyXml(
      `<div style="${dark}"><div style="background:none"><p>x</p></div></div>`
    );
    expect(colorOf(runsWithText(xml, 'x')[0])).toBe('333333');
  });

  test('a color of its own stays', async () => {
    const xml = await bodyXml('<p style="color:#333333;background:none">x</p>');
    expect(colorOf(runsWithText(xml, 'x')[0])).toBe('333333');
  });
});

describe('an inherited color that cannot be read where it arrives, with browserLayout', () => {
  const colorOfX = async (html) => {
    const [run] = runsWithText(await bodyXml(html), 'x');
    return colorOf(run)?.toLowerCase();
  };

  test.each([
    ['cyan on paper', '<div style="color:#00ffff"><p>x</p></div>'],
    ['light gray on paper', '<div style="color:#c0c0c0"><p>x</p></div>'],
    ['navy on navy', '<div style="color:#003366"><p style="background-color:#003366">x</p></div>'],
    ['white on orange', '<div style="color:#fff"><p style="background:orange">x</p></div>'],
    [
      'white on the last of two backgrounds',
      '<div style="color:#fff"><p style="background-color:#003366;background:#ffffff">x</p></div>',
    ],
  ])('%s is not written', async (_, html) => {
    await expect(colorOfX(html)).resolves.toBeUndefined();
  });

  test.each([
    ['ff6600', '<div style="color:#ff6600"><p>x</p></div>'],
    ['808080', '<div style="color:#808080"><p>x</p></div>'],
    ['ff0000', '<div style="color:#ff0000"><p style="background:none">x</p></div>'],
    ['ffffff', '<div style="color:#ffffff"><p style="background-color:#003366">x</p></div>'],
    [
      'ffffff',
      '<div style="color:#ffffff"><p style="background:#003366;background-color:transparent">x</p></div>',
    ],
  ])('%s is written where it can be read: %s', async (color, html) => {
    await expect(colorOfX(html)).resolves.toBe(color);
  });

  test.each([
    ['a span', '<p style="color:#ffffff"><span style="background:#ffffff">x</span></p>'],
    [
      'a cell',
      '<table><tr style="color:#ffffff"><td style="background:#ffffff">x</td></tr></table>',
    ],
  ])('text hidden on purpose, white on white in %s, stays hidden', async (_, html) => {
    await expect(colorOfX(html)).resolves.toBe('ffffff');
  });

  test.each([
    ['light text', '<div style="color:#fff"><p><a href="https://a.co" style="B">x</a></p></div>'],
    ['dark text', '<p style="color:#333333"><a href="https://a.co" style="B">x</a></p>'],
    ['text without a color', '<p><a href="https://a.co" style="B">x</a></p>'],
  ])('a link with a dark background in %s is white, not blue', async (_, html) => {
    await expect(colorOfX(html.replace('B', 'background:#003366'))).resolves.toBe('ffffff');
    await expect(colorOfX(html.replace('B', 'background:#ffeecc'))).resolves.not.toBe('ffffff');
  });

  test.each(['b', 'code', 'mark'])('a <%s> directly in a container is readable', async (tag) => {
    const html = `<div style="color:#333333"><${tag} style="background:#000000">x</${tag}></div>`;
    await expect(colorOfX(html)).resolves.toBeUndefined();
  });

  test.each([
    '<p style="color:#333333"><span style="background:#000000">x</span></p>',
    '<p style="color:#333333"><b style="background:#000000">x</b></p>',
  ])('without browserLayout nothing changes: %s', async (html) => {
    const xml = await bodyXml(html, { browserLayout: false });
    expect(colorOf(runsWithText(xml, 'x')[0])).toBe('333333');
  });

  test('a color and background of the same element are written as they are', async () => {
    await expect(colorOfX('<p style="color:#ffffff;background:#ffffff">x</p>')).resolves.toBe(
      'ffffff'
    );
  });
});

describe('a style of a container that has no value of its own, with browserLayout', () => {
  const runOf = async (html) => runsWithText(await bodyXml(html), 'text')[0];

  test.each([
    '<div style="color:inherit;font-family:inherit;font-size:inherit"><p>text</p></div>',
    '<div style="font-size:calc(1px + 2px)"><p>text</p></div>',
    '<div style="font-family:var(--font),Arial;color:var(--ink)"><p>text</p></div>',
    '<div style="color:currentcolor;font-size:unset;font-family:initial"><p>text</p></div>',
    '<div style="color:red"><div style="color:initial"><p>text</p></div></div>',
  ])('changes nothing: %s', async (html) => {
    const [run, plain] = [await runOf(html), await runOf('<div><p>text</p></div>')];
    expect(fontOf(run)).toBe(fontOf(plain));
    expect(colorOf(run)).toBe(colorOf(plain));
    expect(sizeOf(run)).toBe(sizeOf(plain));
  });

  test.each(['0', '0px', '0%'])('a line height of %s is not passed on', async (lineHeight) => {
    const xml = await bodyXml(`<div style="line-height:${lineHeight}"><p>text</p></div>`);
    expect(xml).toBe(await bodyXml('<div><p>text</p></div>'));
  });

  test.each([
    '<div style="color:inherit;font-size:inherit;font-family:inherit"><p>text</p></div>',
    '<div style="color:currentColor;font-size:unset;font-family:unset"><p>text</p></div>',
    '<p style="color:inherit;font-size:inherit;font-family:inherit">text</p>',
    '<div style="color:var(--ink);font-size:calc(1em);font-family:var(--font)"><p>text</p></div>',
  ])('takes the value of the container around it: %s', async (html) => {
    const outer = 'color:red;font-size:20px;font-family:Arial';
    const [run, expected] = [
      await runOf(`<div style="${outer}">${html}</div>`),
      await runOf(`<div style="${outer}"><p>text</p></div>`),
    ];
    expect(fontOf(run)).toBe('Arial');
    expect(colorOf(run)).toBe(colorOf(expected));
    expect(sizeOf(run)).toBe(sizeOf(expected));
  });
});
