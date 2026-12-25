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

// Values that stand for the one of the element around it, and those that cannot be read, which a
// browser treats likewise when they come to nothing.
const TAKES_INHERITED = /\b(?:var|calc|min|max|clamp|env)\(|^\s*(?:inherit|unset|currentcolor)\b/i;
const TAKES_DEFAULT = /^\s*(?:initial|revert|revert-layer)\b/i;
const hasNoValue = (value) => TAKES_INHERITED.test(value) || TAKES_DEFAULT.test(value);

// The subset of `style` that descendants inherit, or null if there is none.
export const pickInheritedStyles = (style) => {
  if (!style) return null;
  const inherited = {};
  INHERITED_STYLE_KEYS.forEach((key) => {
    const value = style[key];
    // Lines without a height are written over each other: used around pictures, not text.
    const isFlat = key === 'line-height' && /^\s*0(?:\.0+)?[^\d.]*$/.test(value);
    if (value !== undefined && value !== '' && !hasNoValue(value) && !isFlat) {
      inherited[key] = value;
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
  const blocked = Object.hasOwn(TAG_DEFAULT_STYLE_KEYS, vNode.tagName)
    ? TAG_DEFAULT_STYLE_KEYS[vNode.tagName]
    : [];
  vNode.properties ||= {};
  const style = { ...vNode.properties.style };
  Object.entries(inherited).forEach(([key, value]) => {
    if (key in style ? TAKES_INHERITED.test(style[key]) : !blocked.includes(key)) {
      style[key] = value;
    }
  });
  vNode.properties.style = style;
};
