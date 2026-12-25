/**
 * Unit tests for the CSS stylesheet resolver (css-resolver.js).
 *
 * The resolver folds a CSS stylesheet (passed via documentOptions.css and/or
 * embedded <style> tags) into each matched element's inline `style` attribute
 * BEFORE the VDOM is built. Everything downstream (xml-builder) already reads
 * only vNode.properties.style, so resolving here is the minimal-diff path.
 *
 * These tests exercise the public parser contract (convertHTML) plus the
 * resolver's cascade logic directly.
 */

import { parseDocument } from 'htmlparser2';
import { selectAll } from 'css-select';

import { applyStylesheet, extractAndStripStyleTags } from '../src/helpers/css-resolver';
import createHTMLtoVDOM from '../src/helpers/html-parser';

const convertHTML = createHTMLtoVDOM();

// Finds the first VNode with the given tag name.
function findNode(vtree, tagName) {
  const stack = Array.isArray(vtree) ? [...vtree] : [vtree];
  while (stack.length > 0) {
    const node = stack.shift();
    if (!node) continue; // eslint-disable-line no-continue
    if (node.tagName === tagName) return node;
    if (node.children) stack.push(...node.children);
  }
  return null;
}

// Collects every tag name present in a vtree.
function collectTagNames(vtree) {
  const names = [];
  const stack = Array.isArray(vtree) ? [...vtree] : [vtree];
  while (stack.length > 0) {
    const node = stack.shift();
    if (!node) continue; // eslint-disable-line no-continue
    if (node.tagName) names.push(node.tagName);
    if (node.children) stack.push(...node.children);
  }
  return names;
}

const styleOf = (node) => (node && node.properties && node.properties.style) || {};

// The style the first `tagName` of `html` has once `css` is applied.
const styleWith = ({ css, html, tagName = 'p' }) => {
  const vtree = convertHTML({ css }, html);
  return styleOf(findNode(vtree, tagName));
};

describe('CSS resolver - selector support via convertHTML', () => {
  test('type selector applies to matching element', () => {
    const vtree = convertHTML({ css: 'p { color: red; }' }, '<p>hello</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('red');
  });

  test('class selector applies to matching element', () => {
    const vtree = convertHTML({ css: '.brand { color: blue; }' }, '<p class="brand">hi</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });

  test('id selector applies to matching element', () => {
    const vtree = convertHTML({ css: '#lead { color: green; }' }, '<p id="lead">hi</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('green');
  });

  test('descendant selector applies only to nested match', () => {
    const vtree = convertHTML(
      { css: 'div span { color: orange; }' },
      '<div><span>in</span></div><span>out</span>'
    );
    const div = findNode(vtree, 'div');
    const innerSpan = findNode(div, 'span');
    expect(styleOf(innerSpan).color).toBe('orange');
  });

  test('grouped selectors apply to all listed elements', () => {
    const vtree = convertHTML({ css: 'h1, h2 { text-align: center; }' }, '<h1>a</h1><h2>b</h2>');
    expect(styleOf(findNode(vtree, 'h1'))['text-align']).toBe('center');
    expect(styleOf(findNode(vtree, 'h2'))['text-align']).toBe('center');
  });

  test('no css and no <style> leaves elements untouched', () => {
    const vtree = convertHTML({}, '<p>hi</p>');
    expect(styleOf(findNode(vtree, 'p'))).toStrictEqual({});
  });
});

describe('CSS resolver - cascade and specificity', () => {
  test('higher specificity wins regardless of source order', () => {
    // type rule appears AFTER the class rule but is LESS specific -> class wins
    const css = '.brand { color: red; } p { color: blue; }';
    const vtree = convertHTML({ css }, '<p class="brand">x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('red');
  });

  test('id beats class for the same property', () => {
    const css = '#x { color: green; } .brand { color: red; }';
    const vtree = convertHTML({ css }, '<p id="x" class="brand">x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('green');
  });

  test('equal specificity resolves by later source order', () => {
    const css = '.a { color: red; } .b { color: blue; }';
    const vtree = convertHTML({ css }, '<p class="a b">x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });

  test('inline style wins over a matching stylesheet rule', () => {
    const css = 'p { color: red; }';
    const vtree = convertHTML({ css }, '<p style="color: purple;">x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('purple');
  });

  test('stylesheet fills properties the inline style does not set', () => {
    const css = 'p { color: red; text-align: center; }';
    const vtree = convertHTML({ css }, '<p style="color: purple;">x</p>');
    const style = styleOf(findNode(vtree, 'p'));
    expect(style.color).toBe('purple'); // inline wins
    expect(style['text-align']).toBe('center'); // stylesheet fills the gap
  });
});

describe('CSS resolver - embedded <style> tags', () => {
  test('<style> rules are applied to the document body', () => {
    const html = '<style>p { color: teal; }</style><p>hi</p>';
    const vtree = convertHTML({ css: '' }, html);
    expect(styleOf(findNode(vtree, 'p')).color).toBe('teal');
  });

  test('<style> element is stripped so its text does not leak as content', () => {
    const html = '<style>p { color: teal; }</style><p>hi</p>';
    const vtree = convertHTML({ css: '' }, html);
    expect(collectTagNames(vtree)).not.toContain('style');
  });

  test('attached css and <style> combine; <style> wins ties by source order', () => {
    // attached sheet is treated as appearing BEFORE embedded <style>
    const html = '<style>p { color: blue; }</style><p>hi</p>';
    const vtree = convertHTML({ css: 'p { color: red; }' }, html);
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });
});

describe('CSS resolver - robustness', () => {
  test('malformed css does not throw and valid rules still apply', () => {
    // `background` is a malformed declaration (no value); css-tree recovers at
    // the rule boundary, so both rules must still apply.
    const css = 'p { color: red; background } .brand { color: blue; }';
    let vtree;
    expect(() => {
      vtree = convertHTML({ css }, '<p>a</p><span class="brand">b</span>');
    }).not.toThrow();
    expect(styleOf(findNode(vtree, 'p')).color).toBe('red');
    expect(styleOf(findNode(vtree, 'span')).color).toBe('blue');
  });

  test('an unparseable selector is skipped and other rules still apply', () => {
    const css = ':::garbage { color: red; } p { color: green; }';
    let vtree;
    expect(() => {
      vtree = convertHTML({ css }, '<p>a</p>');
    }).not.toThrow();
    expect(styleOf(findNode(vtree, 'p')).color).toBe('green');
  });

  test('empty css string is a no-op', () => {
    const vtree = convertHTML({ css: '' }, '<p>hi</p>');
    expect(styleOf(findNode(vtree, 'p'))).toStrictEqual({});
  });

  test('@media (and other at-rules) are ignored, not applied unconditionally', () => {
    // at-rules are documented as unsupported -> their nested rules must NOT be
    // baked in as always-on styles.
    const css = '@media print { p { color: red; } }';
    const vtree = convertHTML({ css }, '<p>x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBeUndefined();
  });

  test('a top-level rule still applies when an at-rule precedes it', () => {
    const css = '@media print { p { color: red; } } p { color: blue; }';
    const vtree = convertHTML({ css }, '<p>x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });
});

describe('CSS resolver - functional pseudo-class specificity', () => {
  test(':where() has no specificity, so a type selector before it wins', () => {
    const vtree = convertHTML({ css: 'p { color: blue; } :where(p) { color: red; }' }, '<p>x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });

  test('a class named "where" still counts as a class', () => {
    const vtree = convertHTML(
      { css: '.where { color: blue; } p { color: red; }' },
      '<p class="where">x</p>'
    );
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });

  test('a functional pseudo-class argument does not inflate specificity', () => {
    // p.a has specificity (0,1,1). :where(p) must not be counted as (0,1,1)
    // by walking into its argument, otherwise it would tie and win on order.
    const css = 'p.a { color: blue; } :where(p) { color: red; }';
    const vtree = convertHTML({ css }, '<p class="a">x</p>');
    expect(styleOf(findNode(vtree, 'p')).color).toBe('blue');
  });
});

describe('CSS resolver - module API (applyStylesheet / extractAndStripStyleTags)', () => {
  test('applyStylesheet mutates matched node style attribute', () => {
    const dom = parseDocument('<p class="brand">hi</p>');
    applyStylesheet({ dom, css: '.brand { color: red; }' });
    const [p] = selectAll('p', dom);
    expect(p.attribs.style).toContain('color: red');
  });

  test('extractAndStripStyleTags returns css text and removes the node', () => {
    const dom = parseDocument('<style>p{color:red}</style><p>hi</p>');
    const css = extractAndStripStyleTags({ dom });
    expect(css).toContain('color:red');
    expect(selectAll('style', dom)).toHaveLength(0);
  });
});

describe('CSS resolver - what a stylesheet may hold', () => {
  const colorOf = ({ css, html = '<p>t</p>' }) =>
    findNode(convertHTML({ css }, html), 'p').properties.style?.color;

  test.each([
    ['media="print"', undefined],
    ['type="text/x-template"', undefined],
    ['media="screen"', 'red'],
    ['media="all" type="text/css"', 'red'],
    ['', 'red'],
  ])('a <style %s> applies only when it is CSS for the screen', (attributes, expected) => {
    expect(
      colorOf({ css: '', html: `<style ${attributes}>p { color: red; }</style><p>t</p>` })
    ).toBe(expected);
  });

  test('a <style> that does not apply is still left out of the text', () => {
    const vtree = convertHTML({ css: '' }, '<style media="print">p {}</style><p>t</p>');
    expect(findNode(vtree, 'style')).toBeNull();
  });

  test('property names are read in any case', () => {
    expect(colorOf({ css: 'p { COLOR: red; }' })).toBe('red');
  });

  test.each([
    ['a value nested too deep', `p { width: ${'('.repeat(5000)}1px${')'.repeat(5000)}; }`],
    ['a selector nested too deep', `${':not('.repeat(5000)}p${')'.repeat(5000)} { color: red; }`],
  ])('%s does not stop the conversion', (_, css) => {
    expect(() => convertHTML({ css }, '<p>t</p>')).not.toThrow();
  });

  test('a property set by many rules is kept once', () => {
    const { children: dom } = parseDocument('<p>t</p>');
    applyStylesheet({ dom, css: 'p { color: red; margin: 0; } p { color: blue; }' });
    expect(dom[0].attribs.style).toBe('margin: 0; color: blue; ');
  });
});

describe('CSS resolver - values the library cannot read', () => {
  const styleFor = ({ css, html = '<p class="a">t</p>' }) =>
    styleOf(findNode(convertHTML({ css }, html), 'p'));

  test.each([
    'inherit',
    'currentColor',
    'banana',
    'rgb(1 2)',
    'hsl(none 50% 40%)',
    '#12345',
    'var(--brand)',
  ])('color: %s is dropped and an earlier color stays', (value) => {
    expect(styleFor({ css: `p { color: #ff0000; } .a { color: ${value}; }` }).color).toBe(
      '#ff0000'
    );
  });

  test.each([
    ['background', 'url(a.png)'],
    ['background-color', 'var(--bg)'],
    ['font-size', 'calc(1rem + 2px)'],
    ['font-size', 'inherit'],
    ['font-family', 'var(--font)'],
    ['--brand', '#ff0000'],
  ])('%s: %s is dropped', (property, value) => {
    expect(styleFor({ css: `p { ${property}: ${value}; }` })).toStrictEqual({});
  });

  test.each([
    ['color', 'RED'],
    ['color', '#036'],
    ['background', 'transparent'],
    ['font-size', '1.5em'],
  ])('%s: %s is kept', (property, value) => {
    expect(styleFor({ css: `p { ${property}: ${value}; }` })[property]).toBe(value);
  });

  test.each([
    ['rgb(255,0,0)', '#ff0000'],
    ['rgb(255 0 0)', '#ff0000'],
    ['rgb(100% 0% 0% / 100%)', '#ff0000'],
    ['rgb(999, 0, 0)', '#ff0000'],
    ['hsl(120,100%,50%)', '#00ff00'],
    ['hsla(120deg 100% 50% / 1)', '#00ff00'],
    ['rgba(255,255,255,.9)', '#ffffff'],
    ['rgba(0,0,0,.05)', '#f2f2f2'],
    ['#00000080', '#7f7f7f'],
    ['#f00f', '#ff0000'],
    ['#0000', 'transparent'],
    ['Transparent', 'transparent'],
    ['rgba(0,0,0,0)', 'transparent'],
  ])('the color %s is written as %s, as it looks on paper', (value, expected) => {
    expect(styleFor({ css: `p { color: ${value}; background-color: ${value} }` })).toStrictEqual({
      color: expected,
      'background-color': expected,
    });
  });

  test('of a background, only the color is written', () => {
    const css = `p { background: url("${'a'.repeat(5000)}") no-repeat center / auto #036 }`;
    expect(styleFor({ css })).toStrictEqual({ background: '#036' });
  });

  // White text on a background that is left out would be white on white.
  test.each([
    ['its own rule', '.a { background: var(--b); color: #fff }', '<p class="a">t</p>'],
    [
      'a gradient',
      '.a { background: linear-gradient(red, blue); color: white }',
      '<p class="a">t</p>',
    ],
    [
      'another rule',
      '.a { color: #fff } .b { background-color: rgba(var(--b), 1) !important }',
      '<p class="a b">t</p>',
    ],
    [
      'an element around it',
      '.b { background: var(--b) } p { color: #fff }',
      '<div class="b"><p>t</p></div>',
    ],
    [
      'an !important color',
      '.a { background: var(--b); color: #fff !important }',
      '<p class="a">t</p>',
    ],
    [
      'a paragraph in a dark <li>',
      'li { background: #036 } p { color: #fff }',
      '<ul><li><p>t</p></li></ul>',
    ],
    ['a cyan text', '.a { background: var(--b); color: #00ffff }', '<p class="a">t</p>'],
    ['a picture', '.a { background-image: url(a.png); color: #fff }', '<p class="a">t</p>'],
    [
      'a gradient that ends in a color',
      '.a { background: linear-gradient(rgba(0,0,0,.5), #ffffff); color: #fff }',
      '<p class="a">t</p>',
    ],
    ['a <div>', '.b { background: #036 } p { color: #fff }', '<div class="b"><p>t</p></div>'],
    ['a <ul>', 'ul { background: #036 } p { color: #fff }', '<ul><li><p>t</p></li></ul>'],
    ['an inline <div>', 'p { color: #fff }', '<div style="background-color: #036"><p>t</p></div>'],
  ])('a light color is dropped with the background of %s', (_, css, html) => {
    expect(styleFor({ css, html })).not.toHaveProperty('color');
  });

  test.each([
    ['no background was dropped', 'p { color: #fff }', '<p>t</p>'],
    [
      'a background can be read',
      'p { background: #036; background: var(--b); color: #fff }',
      '<p>t</p>',
    ],
    [
      'an inline background can be read',
      'p { background: var(--b); color: #fff }',
      '<p style="background: #036">t</p>',
    ],
    [
      'an element between has a background',
      'div { background: var(--b) } p { color: #fff; background: #036 }',
      '<div><p>t</p></div>',
    ],
    ['`none` was dropped', 'p { background: none; color: #fff }', '<p>t</p>'],
    [
      'the row behind it has a background',
      'tr { background: #036 } td { background: var(--b) } p { color: #fff }',
      '<table><tr><td><p>t</p></td></tr></table>',
    ],
    [
      'the background behind it is light too',
      'div { background: #fff } p { color: #fff }',
      '<div><p>t</p></div>',
    ],
  ])('a light color is kept when %s', (_, css, html) => {
    expect(styleFor({ css, html }).color).toBe('#fff');
  });

  test('a light color goes when an element in it loses its background', () => {
    const html = '<table><tr class="h"><th>t</th></tr></table>';
    const css = '.h { color: #fff } .h th { background: linear-gradient(red, blue) }';
    expect(styleWith({ css, html, tagName: 'th' }).color).toBe('#000000');
  });

  test('a color on the background of a link or a <strong> is kept', () => {
    const css = 'a, strong { background: #036; color: #fff }';
    const vtree = convertHTML({ css }, '<p><a href="#">t</a><strong>t</strong></p>');
    expect(styleOf(findNode(vtree, 'a')).color).toBe('#fff');
    expect(styleOf(findNode(vtree, 'strong')).color).toBe('#fff');
  });

  test('a dark color does not stand in for one that is lost on a dark background', () => {
    const css = 'p { color: #333 } .a { background: #444; color: var(--light) }';
    expect(styleFor({ css })).toStrictEqual({ background: '#444', color: '#ffffff' });
    const inRow = '<table><tr><td><p class="a">t</p></td></tr></table>';
    const rowCss = 'tr { background: #444 } p { color: #333 } .a { color: var(--light) }';
    expect(styleFor({ css: rowCss, html: inRow }).color).toBe('#ffffff');
  });

  test.each([
    [
      'a color that is lost on a light background in dark text',
      '.a { background: #036; color: #fff } span { background: #ffc107; color: var(--dark) }',
      '<p class="a"><span>t</span></p>',
      '#000000',
    ],
    [
      'dark text on a light table that is not written, in a dark cell',
      '.d { background: #036 } .c { background: #fff } span { color: #333 }',
      '<table><tr><td class="d"><table class="c"><tr><td><span>t</span></td></tr></table></td></tr></table>',
      '#ffffff',
    ],
    [
      'a light element in one whose lost color became white',
      'p { background: #036; color: var(--x) } span { background: #f8f9fa }',
      '<p>a <span>t</span></p>',
      '#000000',
    ],
    [
      'light text on an inline background that is transparent',
      'span { color: #fff; background: var(--x) }',
      '<p><span style="font-size: 11pt; background: transparent;">t</span></p>',
      undefined,
    ],
    [
      'no color next to an inline background that is transparent',
      'span { color: inherit }',
      '<p><span style="font-size: 11pt; background-color: transparent;">t</span></p>',
      undefined,
    ],
    [
      'light text without a background anywhere, hidden on purpose',
      'span { color: #fff }',
      '<p><span>t</span></p>',
      '#fff',
    ],
    [
      'light text on a light background, hidden on purpose',
      'p { background: #fff } span { color: #fff }',
      '<p><span>t</span></p>',
      '#fff',
    ],
  ])('%s', (...[, css, html, expected]) => {
    expect(styleWith({ css, html, tagName: 'span' }).color).toBe(expected);
  });

  test.each([
    'p { background: #036 } .a { background: none }',
    'p { background: #036 } .a { background-color: transparent }',
    'p { background: #036 } .a { background-color: transparent !important }',
  ])('a background is taken away: %s', (css) => {
    const values = Object.values(styleFor({ css }));
    expect(values.join(' ')).not.toMatch(/#036/);
  });

  test('a color that is lost on a light background is left to the document', () => {
    const css = '.a { background: #ffcc00; color: var(--dark) }';
    expect(styleFor({ css })).toStrictEqual({ background: '#ffcc00' });
  });

  test('a dark color is kept when its background is dropped', () => {
    expect(styleFor({ css: 'p { background: var(--b); color: #333 }' }).color).toBe('#333');
  });

  test('an inline value is passed on as before', () => {
    const style = styleFor({ css: '', html: '<p style="color: banana; font-size: inherit">t</p>' });
    expect(style).toStrictEqual({ color: 'banana', 'font-size': 'inherit' });
  });
});

describe('CSS resolver - shorthands, !important and :root', () => {
  const styleAttribute = ({ css, html }) => {
    const { children: dom } = parseDocument(html);
    applyStylesheet({ dom, css });
    return dom[0].attribs.style;
  };

  test('a later shorthand removes the longhands it covers', () => {
    const css = 'p { margin-left: 40px; border-top-color: red; } .b { margin: 0; border: 0; }';
    expect(styleAttribute({ css, html: '<p class="b">t</p>' })).toBe('margin: 0; border: 0; ');
  });

  test('a shorthand leaves what it does not set', () => {
    const css =
      'p { border-collapse: collapse; page-break-before: always; } .b { border: 0; page: x; }';
    expect(styleAttribute({ css, html: '<p class="b">t</p>' })).toBe(
      'border-collapse: collapse; page-break-before: always; border: 0; page: x; '
    );
  });

  test('a longhand after its shorthand is kept', () => {
    const css = 'p { margin: 0; } .b { margin-left: 40px; }';
    expect(styleAttribute({ css, html: '<p class="b">t</p>' })).toBe(
      'margin: 0; margin-left: 40px; '
    );
  });

  test('an inline shorthand removes the stylesheet longhands it covers', () => {
    const css = 'p { margin-left: 40px; color: red; }';
    expect(styleAttribute({ css, html: '<p style="margin:0">t</p>' })).toBe('color: red; margin:0');
  });

  test('an inline style alone is not rewritten', () => {
    const html = '<p style="margin-left:40px;margin:0">t</p>';
    expect(styleAttribute({ css: 'h1 { color: red; }', html })).toBe('margin-left:40px;margin:0');
  });

  test('!important beats a more specific rule and the inline style', () => {
    const css = 'p { color: red !important; text-align: center; } #x { color: blue; }';
    const style = styleOf(
      findNode(convertHTML({ css }, '<p id="x" style="color: green">t</p>'), 'p')
    );
    expect(style).toStrictEqual({ color: 'red', 'text-align': 'center' });
  });

  test('an !important shorthand removes every longhand it covers', () => {
    const css = 'p { margin-left: 80px } p { margin: 0 !important }';
    const html = '<p style="margin-top: 5px; font-size: 9pt">t</p>';
    expect(styleWith({ css, html })).toStrictEqual({
      margin: '0',
      'font-size': '9pt',
    });
  });

  test('an inline !important beats one in a stylesheet', () => {
    const css = 'p { color: #ff0000 !important; margin-left: 9px !important }';
    const html = '<p style="color: #00ff00 !important; margin: 0 !important">t</p>';
    const style = styleOf(findNode(convertHTML({ css }, html), 'p'));
    expect(style.color).toMatch(/^#00ff00/);
    expect(style).not.toHaveProperty('margin-left');
  });

  test('an inline !important longhand beats an !important shorthand in a stylesheet', () => {
    const css = 'p { margin: 0 !important; background: #fff !important }';
    const html =
      '<p style="margin-left: 80px !important; background-color: #003366 !important">t</p>';
    const style = styleWith({ css, html });
    expect(style['margin-left']).toMatch(/^80px/);
    expect(style['background-color']).toMatch(/^#003366/);
    expect(style).not.toHaveProperty('background');
  });

  test(':root is the <html> element, not the top of a fragment', () => {
    const css = ':root { color: black; } p { color: red; }';
    expect(styleAttribute({ css, html: '<p>t</p>' })).toBe('color: red; ');
    expect(styleAttribute({ css, html: '<html><body><p>t</p></body></html>' })).toBe(
      'color: black; '
    );
  });
});

describe('CSS resolver - what a stylesheet may cost', () => {
  const paragraphs = '<p>t</p>'.repeat(150);
  const colorOfFirst = ({ css, html = paragraphs }) =>
    styleOf(findNode(convertHTML({ css }, html), 'p')).color;

  test('a stylesheet that costs too much to match is not applied', () => {
    expect(
      colorOfFirst({ css: 'p { color: blue; } :not(p) ~ p ~ p ~ p ~ p { color: red; }' })
    ).toBeUndefined();
  });

  test('a stylesheet that writes too much on every element is not applied', () => {
    const css = `p { color: blue; } p { font-family: ${'a'.repeat(50000)}; }`;
    expect(colorOfFirst({ css })).toBeUndefined();
  });

  test('a stylesheet with too many errors to read is not applied', () => {
    const css = `p { color: #ff0000 } ${'p{a}'.repeat(40000)}`;
    expect(styleWith({ css, html: '<p>t</p>' })).toStrictEqual({});
  });

  test('a stylesheet with some errors is applied', () => {
    const css = `${'p{a}'.repeat(300)} p { color: #ff0000 }`;
    expect(styleWith({ css, html: '<p>t</p>' }).color).toBe('#ff0000');
  });

  test('a long value on many elements is not applied', () => {
    const css = `p { font-family: ${'a'.repeat(9000)} }`;
    const vtree = convertHTML({ css }, `<div>${'<p>t</p>'.repeat(500)}</div>`);
    expect(styleOf(findNode(vtree, 'p'))).toStrictEqual({});
  });

  test('a font stack in several rules is applied to a small document', () => {
    const fonts = `${'Some Font Name, '.repeat(12)}sans-serif`;
    const css = ['td', '.t td', 'table.t td'].map((s) => `${s} { font-family: ${fonts} }`).join('');
    const html = `<table class="t"><tr>${'<td></td>'.repeat(30)}</tr></table>`;
    expect(styleWith({ css, html, tagName: 'td' })['font-family']).toMatch(/^Some Font/);
  });

  test('a rule that looks at every pair of elements in a large document is not applied', () => {
    const css = 'b { color: #ff0000 } b:has(~ i) { color: #0000ff }';
    const vtree = convertHTML({ css }, `<div>${'<b>t</b>'.repeat(12000)}</div>`);
    expect(styleOf(findNode(vtree, 'b'))).toStrictEqual({});
  });

  test('rules that search a long attribute are not applied', () => {
    const css = `p { color: #ff0000 } ${'[title*="b"] { color: #ff0000 }'.repeat(2000)}`;
    const vtree = convertHTML({ css }, `<p title="${'a'.repeat(100000)}">t</p>`);
    expect(styleOf(findNode(vtree, 'p'))).toStrictEqual({});
  });

  test('a rule for a name the document does not hold costs nothing', () => {
    const css = `p { color: blue; } ${'.absent ~ p ~ p ~ p ~ p, #absent ~ p ~ p ~ p ~ p, h6 ~ p ~ p ~ p ~ p {}'.repeat(
      50
    )}`;
    expect(colorOfFirst({ css })).toBe('blue');
  });

  test('a large stylesheet for a small part of a large document applies', () => {
    const css = Array.from({ length: 3000 }, (_, index) => `.c${index} { color: blue; }`).join('');
    expect(colorOfFirst({ css, html: `<p class="c2999">t</p>${paragraphs}` })).toBe('blue');
  });

  test(':contains() is not CSS and matches nothing', () => {
    expect(colorOfFirst({ css: 'p:contains("t") { color: red; }' })).toBeUndefined();
  });

  test('a name from Object.prototype is not a pseudo-class or a property to keep', () => {
    const css =
      'p:toString { color: red; } p:constructor { color: red; } p { __proto__: x; constructor: y; }';
    const { children: dom } = parseDocument('<p>t</p>');
    applyStylesheet({ dom, css });
    expect(dom[0].attribs.style).toBe('__proto__: x; constructor: y; ');
    expect({}.x).toBeUndefined();
  });
});
