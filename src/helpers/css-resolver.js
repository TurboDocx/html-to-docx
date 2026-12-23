/**
 * Folds CSS stylesheets into each matched element's inline `style` before the HTML becomes the
 * virtual DOM. xml-builder reads styling only from inline styles, so every property it already
 * understands then works from a stylesheet too.
 *
 * `!important`, at-rules and `<link>` stylesheets are not supported.
 */
import { selectAll } from 'css-select';
import { generate, parse } from 'css-tree';
import { removeElement, textContent } from 'domutils';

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
    .map(({ property, value }) => `${property}: ${generate(value).trim()}`)
    .join('; ');

// One entry per selector, in source order. Malformed rules are skipped, as a browser does. Only
// top-level rules are read: one inside @media and the like is conditional, so it must not apply.
const collectRules = (cssText) =>
  parse(cssText, { onParseError: () => {} })
    .children.toArray()
    .filter((node) => node.type === 'Rule' && node.prelude.type === 'SelectorList')
    .flatMap((rule) =>
      rule.prelude.children.toArray().map((selectorNode) => ({
        selector: generate(selectorNode),
        specificity: specificityOf(selectorNode),
        declarations: declarationsOf(rule.block),
      }))
    );

// Sorting is stable, so source order breaks ties.
const bySpecificity = (left, right) =>
  left.specificity[0] - right.specificity[0] ||
  left.specificity[1] - right.specificity[1] ||
  left.specificity[2] - right.specificity[2];

const matchingElements = ({ selector, dom }) => {
  try {
    return selectAll(selector, dom);
  } catch {
    // A selector css-select does not know (e.g. a pseudo-element) matches nothing.
    return [];
  }
};

// Removes every <style> element from the DOM, so its text is never rendered, and returns the CSS.
export const extractAndStripStyleTags = ({ dom }) => {
  const styleNodes = selectAll('style', dom);
  const cssText = styleNodes.map((node) => textContent(node)).join('\n');
  styleNodes.forEach((node) => {
    removeElement(node);
  });
  return cssText;
};

// Applies `css`, then the DOM's own <style> tags, to an htmlparser2 DOM, in place.
export const applyStylesheet = ({ dom, css }) => {
  const rules = collectRules(`${css || ''}\n${extractAndStripStyleTags({ dom })}`);

  const stylesheetStyles = new Map();
  rules.toSorted(bySpecificity).forEach(({ selector, declarations }) => {
    matchingElements({ selector, dom }).forEach((element) => {
      stylesheetStyles.set(element, `${stylesheetStyles.get(element) || ''}${declarations}; `);
    });
  });

  // The inline style goes last: parseStyles keeps the last declaration of a property.
  stylesheetStyles.forEach((style, element) => {
    // eslint-disable-next-line no-param-reassign
    element.attribs.style = `${style}${element.attribs.style || ''}`;
  });
};
