/**
 * Folds CSS stylesheets into each matched element's inline `style` before the HTML becomes the
 * virtual DOM. xml-builder reads styling only from inline styles, so every property it already
 * understands then works from a stylesheet too.
 *
 * `!important`, at-rules and `<link>` stylesheets are not supported.
 */
import { selectAll } from 'css-select';
// Not the main entry: it loads JSON files by path, which breaks in a bundled server.
/* oxlint-disable import-js/no-unresolved -- the rule does not read the package's `exports` */
import generate from 'css-tree/generator';
import parse from 'css-tree/parser';
/* oxlint-enable import-js/no-unresolved */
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
    .map(({ property, value }) => [
      property.startsWith('--') ? property : property.toLowerCase(),
      generate(value).trim(),
    ]);

// One entry per selector, in source order. Malformed rules are skipped, as a browser does. Only
// top-level rules are read: one inside @media and the like is conditional, so it must not apply.
const readRules = (cssText) =>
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

// CSS nested too deep to read is left out: the document matters more.
const collectRules = (cssText) => {
  try {
    return readRules(cssText);
  } catch {
    return [];
  }
};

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

// Applies `css`, then the DOM's own <style> tags, to an htmlparser2 DOM, in place.
export const applyStylesheet = ({ dom, css }) => {
  const rules = collectRules(`${css || ''}\n${extractAndStripStyleTags({ dom })}`);
  // From the document down: css-select compares the elements of a list with each other first.
  const root = dom[0]?.parent || dom;

  const stylesheetStyles = new Map();
  rules.toSorted(bySpecificity).forEach(({ selector, declarations }) => {
    matchingElements({ selector, dom: root }).forEach((element) => {
      const style = stylesheetStyles.get(element) || new Map();
      declarations.forEach(([property, value]) => {
        // Deleted first, so that a later shorthand stays behind the longhands it overrides.
        style.delete(property);
        style.set(property, value);
      });
      stylesheetStyles.set(element, style);
    });
  });

  // The inline style goes last: parseStyles keeps the last declaration of a property.
  stylesheetStyles.forEach((style, element) => {
    // eslint-disable-next-line no-param-reassign
    element.attribs.style = `${[...style].map(([name, value]) => `${name}: ${value}; `).join('')}${
      element.attribs.style || ''
    }`;
  });
};
