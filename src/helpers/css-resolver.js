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
  isLightColor,
} from '../utils/color-conversion';

// The most a stylesheet may cost, so that CSS from a stranger cannot hold up a conversion. Past a
// limit the stylesheet is not applied. For each node of the document: the nodes looked at, of which
// Bootstrap on a page built with it takes about 200, and the characters written.
const STEPS_PER_NODE = 20000;
const CHARACTERS_PER_NODE = 500;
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
  const steps = cssText.length + 20 * cssText.split('\n').length;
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
        }));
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

// Removes a property and, for a shorthand, its longhands (`margin-left` for `margin`): xml-builder
// reads both, so the earlier longhand would win over the later shorthand.
const removeCovered = ({ style, property }) => {
  style.delete(property);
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
  const budget = { left: STEPS_PER_NODE * nodeCount };
  const written = { left: CHARACTERS_PER_NODE * nodeCount };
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
          spend({ budget: written, steps: property.length + value.length });
          removeCovered({ style, property });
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

// Where xml-builder writes a background: behind the text of an element, or only behind the text
// that is directly in it. That of any other element, such as a <div> or <table>, is not written.
const COVERS_ITS_CONTENT = /^(p|pre|h[1-6]|li|tr|td|th|span)$/;
const COVERS_ITS_OWN_TEXT = /^(a|ul|ol|strong|b|em|i|u|ins|strike|del|s|sub|sup|mark|code)$/;

const INLINE_BACKGROUND = /(?:^|;)\s*background(?:-color)?\s*:\s*(?!none|transparent)([^;]+)/i;
const backgroundOf = ({ element, layers }) => {
  const [, inlineBackground] = INLINE_BACKGROUND.exec(element.attribs.style || '') || [];
  return [layers?.important, layers?.normal]
    .flatMap((style) => [style?.get('background-color'), style?.get('background')])
    .toSpliced(2, 0, inlineBackground)
    .find((background) => background && !colorlessColors.includes(background));
};

const removeColors = ({ layers, isRemoved }) => {
  [layers?.normal, layers?.important]
    .filter((style) => style?.has('color') && isRemoved(fixupColorCode(style.get('color'))))
    .forEach((style) => style.delete('color'));
};

const isUnreadableOnPaper = (color) => contrastOf(color, 'ffffff') < MINIMUM_CONTRAST;

// Light text needs the dark background behind it. Where that is not written, the light color is
// left out too; and where a color that cannot be read is left out on a dark background, white stands
// in for it. `behind` is what is written behind an element: 'dark', 'light', or
// 'lost' for a background that is not. `elements` is in document order: an element comes after the
// ones around it.
const dropHiddenColors = ({ styles, elements }) => {
  const states = new Map();
  elements.forEach((element) => {
    const layers = styles.get(element);
    const around = states.get(element.parent) || {};
    const background = backgroundOf({ element, layers });
    const coversContent = COVERS_ITS_CONTENT.test(element.name);
    const isLost = background
      ? !isLightColor(fixupColorCode(background)) &&
        !coversContent &&
        !COVERS_ITS_OWN_TEXT.test(element.name)
      : layers?.lostBackground;

    let { behind } = around;
    if (isLost && around.behind !== 'dark') behind = 'lost';
    if (background && !isLost) {
      behind = isLightColor(fixupColorCode(background)) ? 'light' : 'dark';
    }
    const fill = background ? fixupColorCode(background) : around.fill;
    const hasColor = [layers?.normal, layers?.important].some((style) => style?.has('color'));
    const colored = hasColor ? { layers, behind } : around.colored;
    states.set(element, {
      behind: behind === 'dark' && background && !coversContent ? 'lost' : behind,
      colored,
      fill,
    });

    if (behind === 'lost') {
      removeColors({ layers, isRemoved: isUnreadableOnPaper });
      if (isLost && colored && colored.behind !== 'dark') {
        removeColors({ layers: colored.layers, isRemoved: isUnreadableOnPaper });
      }
    }
    // Word itself only turns text white on a very dark background.
    if (behind === 'dark' && layers?.lostColor) {
      removeColors({ layers, isRemoved: (color) => !isLightColor(color) });
      if (!layers.normal.has('color') && contrastOf(fill, 'ffffff') > contrastOf(fill, '000000')) {
        layers.normal.set('color', '#ffffff');
      }
    }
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

  dropHiddenColors({ styles, elements });
  styles.forEach(({ normal, important }, element) => {
    const inline = inlineDeclarations(element.attribs.style || '');
    inline.forEach(({ property, value }) => {
      if (SHORTHAND.test(property)) removeCovered({ style: normal, property });
      if (/!\s*important$/i.test(value)) removeCovered({ style: important, property });
    });
    const inlineNames = new Map(inline.map(({ property }) => [property]));
    important.forEach((_, property) => {
      removeCovered({ style: normal, property });
      removeCovered({ style: inlineNames, property });
    });
    const inlineStyle = inline
      .filter(({ property }) => inlineNames.has(property))
      .map(({ text }) => text)
      .join(';');
    // eslint-disable-next-line no-param-reassign
    element.attribs.style = `${cssTextOf(normal)}${inlineStyle}${
      important.size > 0 ? `; ${cssTextOf(important)}` : ''
    }`;
  });
};
