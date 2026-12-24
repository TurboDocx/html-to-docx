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
import { fixupColorCode, isColorCode, isLightColor } from '../utils/color-conversion';

// The most a stylesheet may cost for each node of the document, in nodes looked at and characters
// written. Bootstrap on a page built with it takes about 200. Past the limit the stylesheet is not
// applied, so that CSS from a stranger cannot hold up a conversion.
const STEPS_PER_NODE = 20000;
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
        spend({ budget, steps: 1 });
        return read(...args);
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

// A browser drops a declaration it cannot read. xml-builder would write a colour it cannot read as
// black, so such a declaration is left out here.
const isReadable = ({ property, value }) =>
  !property.startsWith('--') &&
  !unreadableValue.test(value) &&
  (!COLOR_PROPERTIES.has(property) || colorlessColors.includes(value) || isColorCode(value));

// These mean "no background of its own"; any other background that cannot be read is a loss.
const NO_BACKGROUND = /^(none|inherit|initial|unset|revert|revert-layer)$/i;
const isLostBackground = (declaration) =>
  /^background(-color)?$/.test(declaration.property) &&
  !NO_BACKGROUND.test(declaration.value) &&
  !isReadable(declaration);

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

const declarationsOf = (blockNode) =>
  blockNode.children
    .toArray()
    .filter((node) => node.type === 'Declaration')
    .map(({ property, value, important }) => ({
      property: property.toLowerCase(),
      value: generate(value).trim(),
      important: Boolean(important),
    }));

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

// One entry per selector, in source order. Malformed rules are skipped, as a browser does. Only
// top-level rules are read: one inside @media and the like is conditional, so it must not apply.
const readRules = ({ cssText, names }) =>
  parse(cssText, { onParseError: () => {} })
    .children.toArray()
    .filter((node) => node.type === 'Rule' && node.prelude.type === 'SelectorList')
    .map((rule) => {
      const declarations = declarationsOf(rule.block);
      return {
        rule,
        declarations: declarations.filter((declaration) => isReadable(declaration)),
        losesBackground: declarations.some((declaration) => isLostBackground(declaration)),
      };
    })
    .filter(({ declarations, losesBackground }) => declarations.length > 0 || losesBackground)
    .flatMap(({ rule, declarations, losesBackground }) =>
      rule.prelude.children
        .toArray()
        .filter((selectorNode) => canMatch({ selectorNode, names }))
        .map((selectorNode) => ({
          selector: generate(selectorNode),
          specificity: specificityOf(selectorNode),
          declarations,
          losesBackground,
        }))
    );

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

// The shorthands of an inline style, with the names parseStyles will read from it.
const inlineShorthands = (inlineStyle) =>
  new Set(
    inlineStyle
      .split(';')
      .map((declaration) => declaration.split(':')[0].trim())
      .filter((property) => SHORTHAND.test(property))
  );

const isScreenCss = ({ attribs }) =>
  /^(text\/css)?$/i.test((attribs.type || '').trim()) &&
  /^$|\b(all|screen)\b/i.test((attribs.media || '').trim());

// Removes every <style> element from the DOM, so its text is never rendered, and returns the CSS.
export const extractAndStripStyleTags = ({ dom }) => {
  const styleNodes = selectAll('style', dom);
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
const stylesOf = ({ rules, root, budget, nodeCount }) => {
  const options = { adapter: countingAdapter({ budget }), pseudos };
  const styles = new Map();
  rules.toSorted(bySpecificity).forEach(({ selector, declarations, losesBackground }) => {
    // css-select walks the whole document for each selector.
    spend({ budget, steps: nodeCount });
    matchingElements({ selector, root, options }).forEach((element) => {
      const layers = styles.get(element) || { normal: new Map(), important: new Map() };
      declarations.forEach(({ property, value, important }) => {
        const style = important ? layers.important : layers.normal;
        spend({ budget, steps: style.size + property.length + value.length });
        removeCovered({ style, property });
        style.set(property, value);
      });
      layers.lostBackground ||= losesBackground;
      styles.set(element, layers);
    });
  });
  return styles;
};

const cssTextOf = (style) => [...style].map(([name, value]) => `${name}: ${value}; `).join('');

const INLINE_BACKGROUND = /(^|;)\s*background(-color)?\s*:(?!\s*(none|transparent))/i;
const hasBackground = ({ element, layers }) =>
  INLINE_BACKGROUND.test(element.attribs.style || '') ||
  [layers?.normal, layers?.important].some((style) =>
    ['background', 'background-color'].some(
      (name) => style?.has(name) && !colorlessColors.includes(style.get(name))
    )
  );

// Light text on a background that was left out would be white on white, so its color goes too.
// `elements` is in document order: an element comes after the ones around it.
const dropHiddenColors = ({ styles, elements }) => {
  const withLostBackground = new Set();
  elements.forEach((element) => {
    const layers = styles.get(element);
    if (hasBackground({ element, layers })) return;
    if (!layers?.lostBackground && !withLostBackground.has(element.parent)) return;
    withLostBackground.add(element);
    [layers?.normal, layers?.important]
      .filter((style) => style?.has('color') && isLightColor(fixupColorCode(style.get('color'))))
      .forEach((style) => style.delete('color'));
  });
};

// Applies `css`, then the DOM's own <style> tags, to an htmlparser2 DOM, in place.
export const applyStylesheet = ({ dom, css }) => {
  const cssText = `${css || ''}\n${extractAndStripStyleTags({ dom })}`;
  // From the document down: css-select compares the elements of a list with each other first.
  const root = dom[0]?.parent || dom;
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
      budget: { left: STEPS_PER_NODE * nodes.length },
      nodeCount: nodes.length,
    });
  } catch {
    // Too costly: the document is converted without the stylesheet.
    return;
  }

  dropHiddenColors({ styles, elements });
  styles.forEach(({ normal, important }, element) => {
    const inlineStyle = element.attribs.style || '';
    inlineShorthands(inlineStyle).forEach((property) => {
      removeCovered({ style: normal, property });
    });
    // eslint-disable-next-line no-param-reassign
    element.attribs.style = `${cssTextOf(normal)}${inlineStyle}${
      important.size > 0 ? `; ${cssTextOf(important)}` : ''
    }`;
  });
};
