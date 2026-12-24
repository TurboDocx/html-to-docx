import { isVNode } from '../vdom/index';

// CSS properties that inherit from an element to its descendants and that the
// builder knows how to render. Box properties such as margin, padding,
// background, border, width and page-break-* do NOT inherit in CSS and are
// intentionally left out.
const INHERITED_STYLE_KEYS = [
  'color',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'line-height',
  'text-align',
  'text-indent',
  'text-shadow',
  'text-transform',
];

// Elements whose browser default stylesheet sets one of the inherited
// properties, so an inherited value must not replace that default: headings
// are larger and bold, <b> is bold, <em> is italic, <pre> is monospace and <hr> is gray.
// Their own inline style still applies.
const HEADING_DEFAULTS = ['font-size', 'font-weight'];
const TAG_DEFAULT_STYLE_KEYS = {
  h1: HEADING_DEFAULTS,
  h2: HEADING_DEFAULTS,
  h3: HEADING_DEFAULTS,
  h4: HEADING_DEFAULTS,
  h5: HEADING_DEFAULTS,
  h6: HEADING_DEFAULTS,
  b: ['font-weight'],
  strong: ['font-weight'],
  i: ['font-style'],
  em: ['font-style'],
  pre: ['font-family'],
  hr: ['color'],
};

// The subset of `style` that descendants inherit, or null if there is none.
export const pickInheritedStyles = (style) => {
  if (!style) return null;
  const inherited = {};
  INHERITED_STYLE_KEYS.forEach((key) => {
    if (style[key] !== undefined && style[key] !== '') {
      inherited[key] = style[key];
    }
  });
  return Object.keys(inherited).length > 0 ? inherited : null;
};

// Cascades `inherited` styles onto `vNode` in place: the node's own styles win,
// and tag defaults (see TAG_DEFAULT_STYLE_KEYS) are not overridden. Mutating is
// safe because each render parses its HTML into a fresh tree; a new style
// object is assigned rather than editing a possibly shared one.
export const applyInheritedStyles = ({ vNode, inherited }) => {
  if (!isVNode(vNode)) return;
  const blocked = TAG_DEFAULT_STYLE_KEYS[vNode.tagName] || [];
  const applicable = Object.fromEntries(
    Object.entries(inherited).filter(([key]) => !blocked.includes(key))
  );
  vNode.properties ||= {};
  vNode.properties.style = { ...applicable, ...vNode.properties.style };
};
