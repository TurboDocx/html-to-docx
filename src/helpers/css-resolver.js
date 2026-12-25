/**
 * Folds CSS stylesheets into each matched element's inline `style` before the HTML becomes the
 * virtual DOM. xml-builder reads styling only from inline styles, so every property it already
 * understands then works from a stylesheet too.
 *
 * At-rules and `<link>` stylesheets are not supported.
 */
import { selectAll } from 'css-select';
// Not the main entry: it loads JSON files by path, which breaks in a bundled server.
/* oxlint-disable import-js/no-unresolved -- the rule does not read the package's `exports` */
import generate from 'css-tree/generator';
import parse from 'css-tree/parser';
/* oxlint-enable import-js/no-unresolved */
import {
  existsOne,
  filter,
  findAll,
  findOne,
  getAttributeValue,
  getChildren,
  getName,
  getParent,
  getSiblings,
  getText,
  hasAttrib,
  isTag,
  prevElementSibling,
  removeElement,
  removeSubsets,
  textContent,
} from 'domutils';

import { colorlessColors } from '../constants';
import {
  MINIMUM_CONTRAST,
  contrastOf,
  fixupColorCode,
  hslToHex,
  isColorCode,
} from '../utils/color-conversion';

// The most a stylesheet may cost, so that CSS from a stranger cannot hold up a conversion. Past a
// limit the stylesheet is not applied. Nodes looked at: Bootstrap on a page built with it takes
// about 200 for each node of the document. Characters written: they take most of the memory.
const STEPS_PER_NODE = 20000;
const MOST_STEPS = 5e7;
const CHARACTERS_PER_NODE = 500;
// css-select sorts the parts of a selector, which the steps do not count.
const LONGEST_SELECTOR = 2000;
const [FEWEST_CHARACTERS, MOST_CHARACTERS] = [1e5, 5e6];
// For each error css-tree splits the whole stylesheet into lines; a line costs about 20 characters.
const ERROR_COST = 1e8;
const tooCostly = new Error('The stylesheet costs too much to apply');

const spend = ({ budget, steps }) => {
  // eslint-disable-next-line no-param-reassign
  budget.left -= steps;
  if (budget.left < 0) throw tooCostly;
};

// css-select reads the document only through these (its adapter), so counting the calls counts
// its work.
const documentReads = {
  existsOne,
  findAll,
  findOne,
  getAttributeValue,
  getChildren,
  getName,
  getParent,
  getSiblings,
  getText,
  hasAttrib,
  isTag,
  prevElementSibling,
  removeSubsets,
};

const countingAdapter = ({ budget }) =>
  Object.fromEntries(
    Object.entries(documentReads).map(([name, read]) => [
      name,
      (...args) => {
        const result = read(...args);
        // A long attribute takes longer to search.
        spend({ budget, steps: 1 + (typeof result === 'string' ? result.length / 100 : 0) });
        return result;
      },
    ])
  );

// css-select looks a pseudo-class up by name in plain objects, where `:toString` would be found and
// match every element. `:root` is <html>, not the top of a fragment. `:contains()` is not CSS, and
// reads all the text below an element in one step.
const matchesNothing = () => false;
const pseudos = {
  ...Object.fromEntries(
    Object.getOwnPropertyNames(Object.prototype).map((name) => [name, matchesNothing])
  ),
  root: 'html',
  contains: matchesNothing,
  icontains: matchesNothing,
};

// What xml-builder cannot read, or the `;` that would end the declaration in an inline style.
const unreadableValue =
  /;|\b(var|calc|min|max|clamp|env)\(|^(inherit|initial|unset|revert|revert-layer)$/i;
const COLOR_PROPERTIES = new Set(['color', 'background-color', 'background']);

// `rgb()` and `hsl()` in every notation, and hex with an alpha. A document has no transparency, so
// a color is mixed with the white of the paper.
const readColorChannels = ({ channels, isHsl }) => {
  const [first, second, third, alpha = 1] = channels.map((channel, index) => {
    const number = Number(channel.replace(/(%|deg)$/i, ''));
    if (!channel.endsWith('%')) return number;
    if (index === 3) return number / 100;
    return isHsl ? number : (number * 255) / 100;
  });
  if (![first, second, third, alpha].every((channel) => Number.isFinite(channel))) return undefined;
  if (alpha <= 0) return 'transparent';

  const rgb = isHsl
    ? hslToHex(first, second, third)
        .match(/../g)
        .map((channel) => Number.parseInt(channel, 16))
    : [first, second, third];
  const opacity = Math.min(alpha, 1);
  const mixed = rgb.map((channel) => {
    const onPaper = Math.min(Math.max(channel, 0), 255) * opacity + 255 * (1 - opacity);
    return Math.floor(onPaper).toString(16).padStart(2, '0');
  });
  return `#${mixed.join('')}`;
};

// The color of one part of a value, as xml-builder reads it.
const readColorPart = (node) => {
  const text = generate(node);
  if (node.type === 'Identifier') {
    const isColorless = colorlessColors.includes(text.toLowerCase());
    if (isColorless) return text.toLowerCase();
    return isColorCode(text) ? text : undefined;
  }
  if (node.type === 'Hash') {
    if (/^#([\da-f]{3}|[\da-f]{6})$/i.test(text)) return text;
    const digits = /^#([\da-f]{4}|[\da-f]{8})$/i.test(text) && text.slice(1);
    if (!digits) return undefined;
    const channels = digits.length === 4 ? [...digits].map((d) => d + d) : digits.match(/../g);
    const [red, green, blue, alpha] = channels.map((channel) => Number.parseInt(channel, 16));
    return readColorChannels({ channels: [red, green, blue, alpha / 255].map(String) });
  }
  const [, model, channels] = /^(rgb|hsl)a?\((.*)\)$/i.exec(text) || [];
  return (
    model &&
    readColorChannels({
      channels: channels.split(/[\s,/]+/).filter(Boolean),
      isHsl: model.toLowerCase() === 'hsl',
    })
  );
};

// The color in a value; a `background` may have a picture, a position and more next to it.
const readColor = ({ property, value }) => {
  if (property === 'background' && /^none$/i.test(generate(value))) return 'transparent';
  const parts = value.type === 'Value' ? value.children.toArray() : [];
  if (property !== 'background' && parts.length !== 1) return undefined;
  const colors = parts.map((part) => readColorPart(part)).filter(Boolean);
  return colors.find((color) => !colorlessColors.includes(color)) || colors[0];
};

// These mean "no background of its own"; any other background that is left out is a loss.
const NO_BACKGROUND = /^(none|inherit|initial|unset|revert|revert-layer)$/i;

// Which slot of an [ids, classes, types] specificity each part of a selector counts in.
const SPECIFICITY_SLOT = {
  IdSelector: 0,
  ClassSelector: 1,
  AttributeSelector: 1,
  PseudoClassSelector: 1,
  TypeSelector: 2,
  PseudoElementSelector: 2,
};

// Only the selector's own parts count: the argument of a functional pseudo-class (`:not(.x)`)
// is not added on top. `*` and `:where()` count for nothing.
const specificityOf = (selectorNode) => {
  const specificity = [0, 0, 0];
  selectorNode.children.forEach(({ type, name }) => {
    const countsForNothing =
      (type === 'TypeSelector' && name === '*') ||
      (type === 'PseudoClassSelector' && name === 'where');
    if (type in SPECIFICITY_SLOT && !countsForNothing) {
      specificity[SPECIFICITY_SLOT[type]] += 1;
    }
  });
  return specificity;
};

// A browser drops a declaration it cannot read. xml-builder would write a color it cannot read as
// black, so such a declaration has no value here.
const declarationsOf = (blockNode) =>
  blockNode.children
    .toArray()
    .filter((node) => node.type === 'Declaration')
    .map(({ property: name, value: valueNode, important }) => {
      const property = name.toLowerCase();
      const text = generate(valueNode).trim();
      const isUnreadable = property.startsWith('--') || unreadableValue.test(text);
      const plainValue = isUnreadable ? undefined : text;
      const value = COLOR_PROPERTIES.has(property)
        ? readColor({ property, value: valueNode })
        : plainValue;
      return {
        property,
        value,
        important: Boolean(important),
        losesColor: property === 'color' && !value,
        losesBackground:
          /^background(-color|-image)?$/.test(property) &&
          !NO_BACKGROUND.test(text) &&
          (!value || property === 'background-image'),
      };
    });

const NAME_PREFIX = { TypeSelector: '', ClassSelector: '.', IdSelector: '#' };

// A selector that names a tag, class or id the document does not hold matches nothing. What is
// inside `:not()` and the like is not looked at, and neither is an escaped name.
const canMatch = ({ selectorNode, names }) =>
  selectorNode.children
    .toArray()
    .every(
      ({ type, name }) =>
        !(type in NAME_PREFIX) ||
        name === '*' ||
        name.includes('\\') ||
        names.has(NAME_PREFIX[type] + (type === 'TypeSelector' ? name.toLowerCase() : name))
    );

const parseStylesheet = (cssText) => {
  const budget = { left: ERROR_COST };
  const steps = cssText.length + 20 * cssText.split(/[\n\r\f]/).length;
  return parse(cssText, {
    onParseError: () => {
      spend({ budget, steps });
    },
  });
};

// One entry per selector, in source order. Malformed rules are skipped, as a browser does. Only
// top-level rules are read: one inside @media and the like is conditional, so it must not apply.
const readRules = ({ cssText, names }) =>
  parseStylesheet(cssText)
    .children.toArray()
    .filter((node) => node.type === 'Rule' && node.prelude.type === 'SelectorList')
    .flatMap((rule) => {
      const all = declarationsOf(rule.block);
      const losesColor = all.some((declaration) => declaration.losesColor);
      const losesBackground = all.some((declaration) => declaration.losesBackground);
      const declarations = all.filter(({ value }) => value);
      if (declarations.length === 0 && !losesColor && !losesBackground) return [];
      return rule.prelude.children
        .toArray()
        .filter((selectorNode) => canMatch({ selectorNode, names }))
        .map((selectorNode) => ({
          selector: generate(selectorNode),
          specificity: specificityOf(selectorNode),
          declarations,
          losesColor,
          losesBackground,
        }))
        .filter(({ selector }) => selector.length <= LONGEST_SELECTOR);
    });

// CSS nested too deep to read is left out: the document matters more.
const collectRules = ({ cssText, names }) => {
  try {
    return readRules({ cssText, names });
  } catch {
    return [];
  }
};

// Sorting is stable, so source order breaks ties.
const bySpecificity = (left, right) =>
  left.specificity[0] - right.specificity[0] ||
  left.specificity[1] - right.specificity[1] ||
  left.specificity[2] - right.specificity[2];

const matchingElements = ({ selector, root, options }) => {
  try {
    return selectAll(selector, root, options);
  } catch (error) {
    if (error === tooCostly) throw error;
    // A selector css-select does not know (e.g. a pseudo-element) matches nothing.
    return [];
  }
};

// The shorthands xml-builder reads next to their longhands, and what `border` does not set.
const SHORTHAND = /^(margin|padding|background|text-decoration|border(-(top|right|bottom|left))?)$/;
const NOT_A_BORDER_LONGHAND = /^border-(collapse|spacing)$|-radius$/;

// Removes what a declaration replaces: the property and, for a shorthand, its longhands
// (`margin-left` for `margin`), as xml-builder reads both and the earlier longhand would win. It
// also reads both backgrounds, and `transparent` as no declaration at all.
const removeCovered = ({ style, property, value }) => {
  style.delete(property);
  if (property === 'background-color' && value === 'transparent') style.delete('background');
  if (SHORTHAND.test(property)) {
    [...style.keys()]
      .filter((name) => name.startsWith(`${property}-`) && !NOT_A_BORDER_LONGHAND.test(name))
      .forEach((name) => style.delete(name));
  }
};

// The declarations of an inline style, with the names parseStyles will read from it.
const inlineDeclarations = (inlineStyle) =>
  inlineStyle.split(';').map((text) => {
    const [property, ...value] = text.split(':');
    return { text, property: property.trim(), value: value.join(':').trim() };
  });

const isImportant = (value) => /!\s*important$/i.test(value);

const isScreenCss = ({ attribs }) =>
  /^(text\/css)?$/i.test((attribs.type || '').trim()) &&
  /^$|\b(all|screen)\b/i.test((attribs.media || '').trim());

// Everything is searched from the document down: css-select compares the elements of a list with
// each other first.
const rootOf = (dom) => dom[0]?.parent || dom;

// Removes every <style> element from the DOM, so its text is never rendered, and returns the CSS.
export const extractAndStripStyleTags = ({ dom }) => {
  const styleNodes = selectAll('style', rootOf(dom));
  const cssText = styleNodes
    .filter((node) => isScreenCss(node))
    .map((node) => textContent(node))
    .join('\n');
  styleNodes.forEach((node) => {
    removeElement(node);
  });
  return cssText;
};

// The declarations each element gets from the rules, by specificity: `normal` go before its inline
// style and `important` after it, as parseStyles keeps the last declaration of a property.
const stylesOf = ({ rules, root, nodeCount }) => {
  const budget = { left: Math.min(STEPS_PER_NODE * nodeCount, MOST_STEPS) };
  const written = {
    left: Math.min(Math.max(CHARACTERS_PER_NODE * nodeCount, FEWEST_CHARACTERS), MOST_CHARACTERS),
  };
  const options = { adapter: countingAdapter({ budget }), pseudos };
  const styles = new Map();
  rules
    .toSorted(bySpecificity)
    .forEach(({ selector, declarations, losesColor, losesBackground }) => {
      // css-select walks the whole document for each selector.
      spend({ budget, steps: nodeCount });
      matchingElements({ selector, root, options }).forEach((element) => {
        const layers = styles.get(element) || { normal: new Map(), important: new Map() };
        declarations.forEach(({ property, value, important }) => {
          const style = important ? layers.important : layers.normal;
          spend({ budget, steps: style.size });
          const replaced = style.has(property) ? property.length + style.get(property).length : 0;
          spend({ budget: written, steps: property.length + value.length - replaced });
          removeCovered({ style, property, value });
          style.set(property, value);
        });
        layers.lostColor ||= losesColor;
        layers.lostBackground ||= losesBackground;
        styles.set(element, layers);
      });
    });
  return styles;
};

const cssTextOf = (style) => [...style].map(([name, value]) => `${name}: ${value}; `).join('');

// Where xml-builder writes a background: behind all that is in an element, or only behind the text
// that is directly in it. That of any other element, such as a <div> or <table>, is not written.
const COVERS_ITS_CONTENT = /^(p|pre|h[1-6]|tr|td|th|span)$/;
const COVERS_ITS_OWN_TEXT = /^(a|ul|ol|li|strong|b|em|i|u|ins|strike|del|s|sub|sup|mark|code)$/;

// The color xml-builder would read for these properties, the last one there is, as hex.
const colorFrom = ({ layers, inline, names }) => {
  const value = [
    ...names.map((name) => layers?.normal.get(name)),
    ...inline.filter(({ property }) => names.includes(property)).map((entry) => entry.value),
    ...names.map((name) => layers?.important.get(name)),
  ].findLast((color) => color && !/^(none|transparent|auto)\b/i.test(color));
  return value && fixupColorCode(value);
};

// Whether a stylesheet has a say in the color of the text that is directly in an element.
const choosesColor = ({ layers, isWritten }) =>
  layers &&
  (isWritten ||
    layers.lostColor ||
    [layers.normal, layers.important].some((style) => style.has('color')));

const PAPER = 'ffffff';
const INK = '000000';
// What stands in for a color that cannot be read has to be clearer than what an author chose.
const CONTRAST_FOR_LOST_COLOR = 3;

// A stylesheet chooses a text color for the background it gives, but not every background can be
// read or is written. Where the text cannot be read on what is written behind it, its color is
// replaced; unless it could not be read in the stylesheet either, which is a way to hide text.
// `elements` is in document order: an element comes after the ones around it.
const keepTextReadable = ({ styles, elements }) => {
  const states = new Map();
  elements.forEach((element) => {
    const layers = styles.get(element);
    // `written` is the background in the document and `color` the text on it; `intended` and
    // `intendedColor` are those of the stylesheet, undefined when they cannot be read.
    const around = states.get(element.parent) || {
      written: PAPER,
      intended: PAPER,
      intendedColor: INK,
    };
    const inline = inlineDeclarations(element.attribs.style || '');
    const background = colorFrom({ layers, inline, names: ['background', 'background-color'] });
    const coversContent = COVERS_ITS_CONTENT.test(element.name);
    const isWritten = coversContent || COVERS_ITS_OWN_TEXT.test(element.name);
    const written = (isWritten && background) || around.written;
    const intended = background || (layers?.lostBackground ? undefined : around.intended);
    const ownColor = colorFrom({ layers, inline, names: ['color'] });
    const intendedColor = layers?.lostColor ? undefined : ownColor || around.intendedColor;
    let color = ownColor || around.color;

    const needed = layers?.lostColor ? CONTRAST_FOR_LOST_COLOR : MINIMUM_CONTRAST;
    const isUnreadable = () => contrastOf(color || INK, written) < needed;
    const isHiddenOnPurpose =
      intended && intendedColor && contrastOf(intendedColor, intended) < MINIMUM_CONTRAST;
    const hasInlineColor = inline.some(({ property }) => property === 'color');
    if (
      choosesColor({ layers, isWritten }) &&
      !hasInlineColor &&
      !isHiddenOnPurpose &&
      isUnreadable()
    ) {
      layers.normal.delete('color');
      layers.important.delete('color');
      color = around.color;
      if (isUnreadable()) {
        color = contrastOf(PAPER, written) > contrastOf(INK, written) ? PAPER : INK;
        layers.normal.set('color', `#${color}`);
      }
    }
    states.set(element, {
      written: coversContent ? written : around.written,
      intended,
      intendedColor,
      // Whether other elements pass their color on depends on the layout.
      color: isWritten ? color : around.color,
    });
  });
};

// Applies `css`, then the DOM's own <style> tags, to an htmlparser2 DOM, in place.
export const applyStylesheet = ({ dom, css }) => {
  const cssText = `${css || ''}\n${extractAndStripStyleTags({ dom })}`;
  const root = rootOf(dom);
  const nodes = filter(() => true, root);
  const elements = nodes.filter((node) => isTag(node));
  const names = new Set([
    ...elements.map(({ name }) => name),
    ...elements.map(({ attribs }) => `#${attribs.id}`),
    ...elements.flatMap(({ attribs }) =>
      (attribs.class || '').split(/\s+/).map((className) => `.${className}`)
    ),
  ]);

  let styles;
  try {
    styles = stylesOf({
      rules: collectRules({ cssText, names }),
      root,
      nodeCount: nodes.length,
    });
  } catch {
    // Too costly: the document is converted without the stylesheet.
    return;
  }

  keepTextReadable({ styles, elements });
  styles.forEach(({ normal, important }, element) => {
    const inline = inlineDeclarations(element.attribs.style || '');
    inline.forEach(({ property, value }) => {
      if (SHORTHAND.test(property)) removeCovered({ style: normal, property });
      if (isImportant(value)) {
        removeCovered({ style: important, property });
        if (property === 'background-color') important.delete('background');
      }
    });
    const inlineNames = new Map(inline.map(({ property }) => [property]));
    important.forEach((value, property) => {
      removeCovered({ style: normal, property, value });
      removeCovered({ style: inlineNames, property, value });
    });
    const inlineStyle = inline
      .filter(({ property, value }) => inlineNames.has(property) || isImportant(value))
      .map(({ text }) => text)
      .join(';');
    // eslint-disable-next-line no-param-reassign
    element.attribs.style = `${cssTextOf(normal)}${inlineStyle}${
      important.size > 0 ? `; ${cssTextOf(important)}` : ''
    }`;
  });
};
