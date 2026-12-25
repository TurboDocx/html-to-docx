/* eslint-disable no-await-in-loop */
/* eslint-disable radix */
/* eslint-disable no-param-reassign */
/* eslint-disable no-case-declarations */
/* eslint-disable no-plusplus */
/* eslint-disable no-else-return */
import { fragment } from 'xmlbuilder2';
import { cloneDeep } from 'lodash';
import { VNode, isVNode, isVText } from '../vdom/index';
import { parseDataUrl, downloadAndCacheImage, buildImage, measureImage } from '../utils/image';

import namespaces from '../namespaces';
import { buildMath, isEquation } from '../utils/math';
import {
  MINIMUM_CONTRAST,
  contrastOf,
  fixupColorCode,
  hex3ToHex,
  isColorCode,
  isLightColor,
} from '../utils/color-conversion';
import {
  pixelToEMU,
  pixelRegex,
  TWIPToEMU,
  percentageRegex,
  pointRegex,
  pointToHIP,
  pointToTWIP,
  pixelToHIP,
  pixelToTWIP,
  pixelToEIP,
  pixelToEIPExact,
  pointToEIP,
  cmToTWIP,
  cmRegex,
  inchRegex,
  inchToTWIP,
  cmToHIP,
  inchToHIP,
  HIPToTWIP,
} from '../utils/unit-conversion';
// FIXME: remove the cyclic dependency
// eslint-disable-next-line import/no-cycle
import { buildList } from './render-document-file';
import {
  defaultDocumentOptions,
  defaultFont,
  hyperlinkType,
  paragraphBordersObject,
  checklistSymbols,
  defaultSymbolFont,
  colorlessColors,
  verticalAlignValues,
  imageType,
  internalRelationship,
  defaultTableBorderOptions,
  defaultTableBorderAttributeOptions,
} from '../constants';
import { vNodeHasChildren } from '../utils/vnode';
import { applyInheritedStyles, pickInheritedStyles } from '../utils/style';
import { isValidUrl } from '../utils/url';
import { isZeroOrTruthy } from '../utils/truthy-check';

const setUpDirectionalBorderStroke = (borderStrike = 'nil') => ({
  top: borderStrike,
  bottom: borderStrike,
  left: borderStrike,
  right: borderStrike,
});

const setUpDirectionalBorderColor = (borderColor = 'nil') => ({
  top: borderColor,
  bottom: borderColor,
  left: borderColor,
  right: borderColor,
});

const setUpDirectionalBorderSize = (borderObject, borderSize = 1) => {
  borderObject.top = borderSize;
  borderObject.bottom = borderSize;
  borderObject.left = borderSize;
  borderObject.right = borderSize;
};

const setBorderIndexEquivalent = (index, length) => {
  if (index === 0 && index === length - 1) return 'firstAndLast';
  if (index === 0) return 'first';
  if (index === length - 1) return 'last';
  return 'middle';
};

const hasDimensionUnits = (value) =>
  pixelRegex.test(value) ||
  percentageRegex.test(value) ||
  pointRegex.test(value) ||
  cmRegex.test(value) ||
  inchRegex.test(value);

const isTextDecorationLine = (line) =>
  ['overline', 'underline', 'line-through', 'blink', 'none'].includes(line);

const isTextDecorationStyle = (style) =>
  ['solid', 'dotted', 'double', 'dashed', 'wavy'].includes(style);

// Whether a conversion lays out as a browser does (the browserLayout option), for helpers that
// otherwise only see the text or attributes they build.
const layoutOf = (docxDocumentInstance) => ({
  browserLayout: Boolean(docxDocumentInstance && docxDocumentInstance.browserLayout),
});

const transformText = (text, transformation, { browserLayout = false } = {}) => {
  switch (transformation) {
    case 'uppercase':
      return text.toUpperCase();
    case 'lowercase':
      return text.toLowerCase();
    case 'capitalize':
      if (!browserLayout) {
        // 1.23.3's capitalisation, kept for callers without browserLayout.
        return text.replaceAll(/\b\w/g, (char) => char.toUpperCase());
      }
      // The first letter of each word, as CSS capitalises: a word starts after
      // whitespace or at the start, never after an apostrophe or an accented
      // letter. `\b\w` is ASCII-only, so it made "don't" into "Don'T" and
      // "naïve" into "NaïVe".
      return text.replace(
        /(^|[\s\u00A0([{"\u201C\u2018-])(\p{L})/gu,
        (match, before, letter) => before + letter.toUpperCase()
      );
    default:
      return text;
  }
};

const buildRunFontFragment = (fontName = defaultFont, { eastAsia = false } = {}) => {
  const runFontFragment = fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'rFonts')
    .att('@w', 'ascii', fontName)
    .att('@w', 'hAnsi', fontName);
  if (eastAsia) {
    // Word picks the font for CJK characters from w:eastAsia, not w:ascii/w:hAnsi.
    runFontFragment.att('@w', 'eastAsia', fontName);
  }
  return runFontFragment.up();
};

const buildRunStyleFragment = (type = 'Hyperlink') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'rStyle')
    .att('@w', 'val', type)
    .up();

const buildTableRowHeight = (tableRowHeight) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'trHeight')
    .att('@w', 'val', tableRowHeight)
    .att('@w', 'hRule', 'atLeast')
    .up();

const buildVerticalAlignment = (verticalAlignment) => {
  if (verticalAlignment.toLowerCase() === 'middle') {
    verticalAlignment = 'center';
  }

  return fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'vAlign')
    .att('@w', 'val', verticalAlignment)
    .up();
};

const buildVerticalMerge = (verticalMerge = 'continue') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'vMerge')
    .att('@w', 'val', verticalMerge)
    .up();

const buildColor = (colorCode) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'color')
    .att('@w', 'val', colorCode)
    .up();

const buildFontSize = (fontSize) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'sz')
    .att('@w', 'val', fontSize)
    .up();

const buildShading = (colorCode) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'shd')
    .att('@w', 'val', 'clear')
    .att('@w', 'fill', colorCode)
    .up();

const buildHighlight = (color = 'yellow') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'highlight')
    .att('@w', 'val', color)
    .up();

const buildVertAlign = (type = 'baseline') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'vertAlign')
    .att('@w', 'val', type)
    .up();

const buildStrike = () =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'strike')
    .att('@w', 'val', true)
    .up();

// `off` writes <w:b w:val="0"/>: bold explicitly switched off, which a run
// needs to not be bold inside a style that is (Heading 1-6).
const buildBold = (off = false) => {
  const boldFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'b');
  if (off) {
    boldFragment.att('@w', 'val', '0');
  }
  return boldFragment.up();
};

// `off` writes <w:i w:val="0"/>: italic switched off on purpose, by
// font-style: normal, rather than not set.
const buildItalics = (off = false) => {
  const italicFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'i');
  if (off) {
    italicFragment.att('@w', 'val', '0');
  }
  return italicFragment.up();
};

const buildUnderline = (type = 'single') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'u')
    .att('@w', 'val', type)
    .up();

const buildLineBreak = (type = 'textWrapping') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'br')
    .att('@w', 'type', type)
    .up();

const buildBorder = (
  borderSide = 'top',
  borderSize = 0,
  borderSpacing = 0,
  borderColor = fixupColorCode('black'),
  borderStroke = 'single'
) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', borderSide)
    .att('@w', 'val', borderStroke)
    .att('@w', 'sz', borderSize)
    .att('@w', 'space', borderSpacing)
    .att('@w', 'color', borderColor)
    .up();

const buildTextElement = (text, { browserLayout = false } = {}) => {
  // Without browserLayout a tab stays inside <w:t>, as 1.23.3 wrote it.
  if (!browserLayout || typeof text !== 'string' || !text.includes('\t')) {
    return fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 't')
      .att('@xml', 'space', 'preserve')
      .txt(text)
      .up();
  }

  // A tab inside <w:t> is not a tab stop in Word: emit <w:tab/> between the
  // text segments, all inside the same run so they share its formatting.
  const textFragment = fragment({ namespaceAlias: { w: namespaces.w } });
  text.split('\t').forEach((segment, index) => {
    if (index > 0) {
      textFragment.ele('@w', 'tab').up();
    }
    if (segment) {
      textFragment.ele('@w', 't').att('@xml', 'space', 'preserve').txt(segment).up();
    }
  });
  return textFragment;
};

// An underline, named a colour only when the CSS names one: unnamed, Word
// draws the line in the text's colour, as CSS does (currentColor).
const appendUnderline = ({ parent, value }) => {
  const underline = parent.ele('@w', 'u').att('@w', 'val', value.style ? value.style : 'single');
  if (value.color) {
    underline.att('@w', 'color', value.color);
  }
  return underline.up();
};

// Word shows a line feed inside <w:t> as a space, so with browserLayout each
// <pre> line gets its own <w:t> with a <w:br/> between them.
const buildTextElements = (text, preformatted, options = {}) =>
  preformatted && options.browserLayout
    ? text
        .split(/\r?\n/)
        .flatMap((line, index) =>
          index === 0
            ? [buildTextElement(line, options)]
            : [buildLineBreak(), buildTextElement(line, options)]
        )
    : [buildTextElement(text, options)];

const importFragments = (parent, fragments) =>
  fragments.forEach((textFragment) => parent.import(textFragment));

const buildTextDecoration = (value) => {
  if (value.line === 'underline') {
    return appendUnderline({ parent: fragment({ namespaceAlias: { w: namespaces.w } }), value });
  } else if (value.line === 'line-through') {
    return fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'strike')
      .att('@w', 'val', true)
      .up();
  }

  // line has both 'underline' and 'line-through' — emit <w:strike> first
  // (spec slot 9) then <w:u> (slot 27) so the resulting <w:rPr> child
  // sequence stays valid per ECMA-376 EG_RPrBase. Word silently drops
  // out-of-order children.
  return appendUnderline({
    parent: fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'strike')
      .att('@w', 'val', true)
      .up(),
    value,
  });
};

// maps html text-decoration-style attribute values to ooxml values
const fixupTextDecorationStyle = (style) => {
  if (['dotted', 'double'].includes(style)) {
    return style;
  }
  const map = {
    solid: 'single',
    dashed: 'dash',
    wavy: 'wave',
  };
  return map[style];
};

// maps html text-decoration-line attribute values to ooxml values
const fixupTextDecorationLine = (line) => {
  if (['overline', 'blink'].includes(line)) {
    return 'none';
  }
  return line;
};
const buildTextShadow = () =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'shadow')
    .att('@w', 'val', true)
    .up();

// CSS line-height values in absolute length units (px, pt, cm, in).
const absoluteLineHeightRegex = /^\s*(?:\d+(?:\.\d+)?|\.\d+)\s*(px|pt|cm|in)\s*$/i;

// A unitless or percentage line-height is a MULTIPLE of a single line, and is
// written with lineRule="auto", where w:line counts 240ths of a line: 1.5 is
// 360 at every font size. It used to be multiplied by the element's font size,
// which is only the same number at 12pt — a 30px list item at 1.5 came out at
// 2.8 lines and an 8px one at 0.75, clipping its text.
// eslint-disable-next-line eslint-js/consistent-return
const fixupLineHeight = (lineHeight) => {
  // eslint-disable-next-line no-restricted-globals
  if (!isNaN(lineHeight)) {
    return Math.round(+lineHeight * 240);
  } else if (pointRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(pointRegex);
    return pointToTWIP(matchedParts[1]);
  } else if (pixelRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(pixelRegex);
    return pixelToTWIP(matchedParts[1]);
  } else if (cmRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(cmRegex);
    return cmToTWIP(matchedParts[1]);
  } else if (inchRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(inchRegex);
    return inchToTWIP(matchedParts[1]);
  } else if (percentageRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(percentageRegex);
    return Math.round((matchedParts[1] / 100) * 240);
  } else {
    // 240 TWIP or 12 point is default line height
    return 240;
  }
};

// An em or rem line-height. `Nem` is relative to the element's own font size,
// which for one element is what a unitless multiple already is: N lines.
// `Nrem` is N times the document's default font size, a height like an
// absolute px or pt one, so it is a minimum height. Returns undefined for any
// other value.
const emLineHeightRegex = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(r?em)\s*$/i;
const resolveEmLineHeight = ({ lineHeight, documentFontSize }) => {
  const matchedParts = emLineHeightRegex.exec(String(lineHeight));
  if (!matchedParts) return undefined;
  const size = Number(matchedParts[1]);
  if (matchedParts[2].toLowerCase() === 'em') {
    return { line: Math.round(size * 240), lineRule: 'auto' };
  }
  return { line: HIPToTWIP(size * documentFontSize), lineRule: 'atLeast' };
};

// 1.23.3's line height, kept for callers without browserLayout: a unitless value is
// multiplied by the element's font size, a percentage likewise.
const fixupLineHeightFor1233 = ({ lineHeight, fontSize }) => {
  if (!Number.isNaN(Number(lineHeight))) {
    if (fontSize) {
      const actualLineHeight = Number(lineHeight) * fontSize;

      return HIPToTWIP(actualLineHeight);
    }
    // 240 TWIP or 12 point is default line height
    return Number(lineHeight) * 240;
  } else if (pointRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(pointRegex);
    return pointToTWIP(matchedParts[1]);
  } else if (pixelRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(pixelRegex);
    return pixelToTWIP(matchedParts[1]);
  } else if (cmRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(cmRegex);
    return cmToTWIP(matchedParts[1]);
  } else if (inchRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(inchRegex);
    return inchToTWIP(matchedParts[1]);
  } else if (percentageRegex.test(lineHeight)) {
    const matchedParts = lineHeight.match(percentageRegex);
    return HIPToTWIP((matchedParts[1] * fontSize) / 100);
  }
  // 240 TWIP or 12 point is default line height
  return 240;
};

// eslint-disable-next-line eslint-js/consistent-return
const fixupFontSize = (fontSizeString, docxDocumentInstance) => {
  if (pointRegex.test(fontSizeString)) {
    const matchedParts = fontSizeString.match(pointRegex);
    // convert point to half point
    return pointToHIP(matchedParts[1]);
  } else if (pixelRegex.test(fontSizeString)) {
    const matchedParts = fontSizeString.match(pixelRegex);
    // convert pixels to half point
    return pixelToHIP(matchedParts[1]);
  } else if (cmRegex.test(fontSizeString)) {
    const matchedParts = fontSizeString.match(cmRegex);
    return cmToHIP(matchedParts[1]);
  } else if (inchRegex.test(fontSizeString)) {
    const matchedParts = fontSizeString.match(inchRegex);
    return inchToHIP(matchedParts[1]);
  } else if (percentageRegex.test(fontSizeString)) {
    // need fontsize here default
    const matchedParts = fontSizeString.match(percentageRegex);
    return (matchedParts[1] * docxDocumentInstance.fontSize) / 100;
  }
};

// CSS absolute-size keywords as a factor of the medium (document default) size.
const fontSizeKeywordScale = {
  'xx-small': 3 / 5,
  'x-small': 3 / 4,
  small: 8 / 9,
  medium: 1,
  large: 6 / 5,
  'x-large': 3 / 2,
  'xx-large': 2,
  'xxx-large': 3,
};
// CSS relative-size keywords as a factor of the inherited size.
const relativeFontSizeScale = { smaller: 1 / 1.2, larger: 1.2 };

/**
 * Resolves a CSS font-size to half-points.
 *
 * pt, px, cm, in and % convert exactly as fixupFontSize does (percentages are
 * rounded to whole half-points, as <w:sz> requires). em, smaller and larger
 * scale the inherited size; rem and the absolute keywords scale the document
 * default size. Returns undefined when the value cannot be resolved, so the
 * caller keeps the inherited size instead of falling back to 5pt.
 */
const resolveFontSize = ({ fontSizeString, docxDocumentInstance, inheritedFontSize }) => {
  const fixedFontSize = fixupFontSize(fontSizeString, docxDocumentInstance);
  if (typeof fixedFontSize === 'number' && Number.isFinite(fixedFontSize)) {
    return Number.isInteger(fixedFontSize) ? fixedFontSize : Math.round(fixedFontSize);
  }

  const documentFontSize =
    (docxDocumentInstance && docxDocumentInstance.fontSize) || defaultDocumentOptions.fontSize;
  const baseFontSize =
    typeof inheritedFontSize === 'number' && inheritedFontSize > 0
      ? inheritedFontSize
      : documentFontSize;
  const value = String(fontSizeString).trim().toLowerCase();

  let resolvedFontSize;
  const emMatch = value.match(/^(\d+(?:\.\d+)?|\.\d+)(r?em)$/);
  if (emMatch) {
    resolvedFontSize =
      Number(emMatch[1]) * (emMatch[2] === 'rem' ? documentFontSize : baseFontSize);
  } else if (Object.prototype.hasOwnProperty.call(fontSizeKeywordScale, value)) {
    resolvedFontSize = fontSizeKeywordScale[value] * documentFontSize;
  } else if (Object.prototype.hasOwnProperty.call(relativeFontSizeScale, value)) {
    resolvedFontSize = relativeFontSizeScale[value] * baseFontSize;
  }

  return resolvedFontSize > 0 ? Math.round(resolvedFontSize) : undefined;
};

// eslint-disable-next-line eslint-js/consistent-return
const fixupRowHeight = (rowHeightString, parentHeight = 0) => {
  if (pointRegex.test(rowHeightString)) {
    const matchedParts = rowHeightString.match(pointRegex);
    // convert point to half point
    return pointToTWIP(matchedParts[1]);
  } else if (pixelRegex.test(rowHeightString)) {
    const matchedParts = rowHeightString.match(pixelRegex);
    // convert pixels to half point
    return pixelToTWIP(matchedParts[1]);
  } else if (cmRegex.test(rowHeightString)) {
    const matchedParts = rowHeightString.match(cmRegex);
    return cmToTWIP(matchedParts[1]);
  } else if (inchRegex.test(rowHeightString)) {
    const matchedParts = rowHeightString.match(inchRegex);
    return inchToTWIP(matchedParts[1]);
  } else if (percentageRegex.test(rowHeightString)) {
    const matchedParts = rowHeightString.match(percentageRegex);
    return (matchedParts[1] * parentHeight) / 100;
  }
};

// eslint-disable-next-line eslint-js/consistent-return
const fixupColumnWidth = (columnWidthString, parentWidth = 0) => {
  if (pointRegex.test(columnWidthString)) {
    const matchedParts = columnWidthString.match(pointRegex);
    return pointToTWIP(matchedParts[1]);
  } else if (pixelRegex.test(columnWidthString)) {
    const matchedParts = columnWidthString.match(pixelRegex);
    return pixelToTWIP(matchedParts[1]);
  } else if (cmRegex.test(columnWidthString)) {
    const matchedParts = columnWidthString.match(cmRegex);
    return cmToTWIP(matchedParts[1]);
  } else if (inchRegex.test(columnWidthString)) {
    const matchedParts = columnWidthString.match(inchRegex);
    return inchToTWIP(matchedParts[1]);
  } else if (percentageRegex.test(columnWidthString)) {
    const matchedParts = columnWidthString.match(percentageRegex);
    return (matchedParts[1] * parentWidth) / 100;
  }
};

// eslint-disable-next-line eslint-js/consistent-return
const fixupMargin = (marginString) => {
  if (pointRegex.test(marginString)) {
    const matchedParts = marginString.match(pointRegex);
    // convert point to half point
    return pointToTWIP(matchedParts[1]);
  } else if (pixelRegex.test(marginString)) {
    const matchedParts = marginString.match(pixelRegex);
    // convert pixels to half point
    return pixelToTWIP(matchedParts[1]);
  } else if (cmRegex.test(marginString)) {
    const matchedParts = marginString.match(cmRegex);
    return cmToTWIP(matchedParts[1]);
  } else if (inchRegex.test(marginString)) {
    const matchedParts = marginString.match(inchRegex);
    return inchToTWIP(matchedParts[1]);
  } else if (percentageRegex.test(marginString)) {
    // This requires changes in lot of functions. So, for now, we are returning the percentage value as it is.
    // TODO: Revisit this and see how margins in percentages are handled and change in respective functions.
    const matchedParts = marginString.match(percentageRegex);
    return matchedParts[1];
  }
};

// Cell padding and table indent are lengths Word can only store as an absolute
// number of TWIPs, so unlike fixupMargin this rejects anything relative (a
// percentage, `auto`, `em`) and anything negative instead of guessing. A bare
// `0` is the one unitless length CSS allows, and callers need it to cancel an
// inherited default, so it is kept.
const absoluteLengthRegex = /^(\d+(?:\.\d+)?|\.\d+)\s*(px|pt|cm|in)?$/i;

// eslint-disable-next-line consistent-return
const absoluteLengthToTWIP = (lengthString) => {
  if (lengthString === undefined || lengthString === null) return undefined;
  const matchedParts = absoluteLengthRegex.exec(String(lengthString).trim());
  if (!matchedParts) return undefined;
  const value = Number(matchedParts[1]);
  if (!Number.isFinite(value)) return undefined;
  switch ((matchedParts[2] || '').toLowerCase()) {
    case 'px':
      return pixelToTWIP(value);
    case 'pt':
      return pointToTWIP(value);
    case 'cm':
      return cmToTWIP(value);
    case 'in':
      return inchToTWIP(value);
    default:
      return value === 0 ? 0 : undefined;
  }
};

// Paragraph-level elements whose CSS vertical margins and borders map to
// paragraph properties (<w:spacing> before/after, <w:pBdr>).
const paragraphLevelTags = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li'];

// Converts a CSS margin length to paragraph spacing in TWIPs. Returns
// undefined for values <w:spacing> cannot represent (negative, auto, relative
// units), so the paragraph keeps the spacing of its style.
const fixupParagraphSpacing = (marginString) => {
  const value = String(marginString).trim();
  if (/^(0+(\.0*)?|\.0+)$/.test(value)) {
    return 0;
  }
  if (value.startsWith('-') || percentageRegex.test(value)) {
    return undefined;
  }
  const spacing = fixupMargin(value);
  return typeof spacing === 'number' && Number.isFinite(spacing) ? spacing : undefined;
};

// Elements whose CSS text-indent maps to the first line of <w:ind>. A list item is not one of
// them: its first line is where Word puts the bullet or number.
const textIndentTags = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

// The font size, in half-points, that an em is a multiple of when nothing sets one: the heading
// style's on a heading, the document's anywhere else.
const defaultFontSizeOf = ({ tagName, docxDocumentInstance }) => {
  const [, level] = /^h([1-6])$/.exec(tagName) || [];
  const style = `heading${level}`;
  return (
    (level &&
      (docxDocumentInstance.heading?.[style]?.fontSize ||
        defaultDocumentOptions.heading[style].fontSize)) ||
    docxDocumentInstance.fontSize ||
    defaultDocumentOptions.fontSize
  );
};

// Converts a CSS text-indent to TWIPs, negative for a hanging indent. `fontSize` is the element's
// own, in half-points. Returns undefined for values Word has no first-line indent for (a
// percentage, a keyword), so the paragraph keeps its style's.
const textIndentToTWIP = ({ textIndent, fontSize, docxDocumentInstance }) => {
  const [, sign, length] = /^([+-]?)(.+)$/.exec(String(textIndent).trim()) || [];
  if (!length) return undefined;
  const [, count, unit] = /^((?:\d*\.)?\d+)(r?em)$/i.exec(length) || [];
  const emSize =
    unit && unit.toLowerCase() === 'rem'
      ? docxDocumentInstance.fontSize || defaultDocumentOptions.fontSize
      : fontSize;
  const indent = unit ? HIPToTWIP(Number(count) * emSize) : absoluteLengthToTWIP(length);
  return sign === '-' && indent ? -indent : indent;
};

// A paragraph's own text-indent in TWIPs. `attributes` are the ones its other styles gave: an em is
// a multiple of the font size, which may be declared after the indent.
const textIndentOf = ({ vNode, attributes, docxDocumentInstance }) => {
  if (!isVNode(vNode) || !textIndentTags.has(vNode.tagName)) return undefined;
  const textIndent = vNode.properties?.style?.['text-indent'];
  if (!textIndent || attributes.numbering || attributes.checklist) return undefined;
  return textIndentToTWIP({
    textIndent,
    fontSize:
      attributes.fontSize || defaultFontSizeOf({ tagName: vNode.tagName, docxDocumentInstance }),
    docxDocumentInstance,
  });
};

// Dark inherited text on a dark background is written without its color: Word then shows it in white.
// White on white stays, it is a way to hide text on purpose.
const isDarkOnDark = ({ color, background }) =>
  Boolean(color && background) &&
  !isLightColor(background) &&
  contrastOf(color, background) < MINIMUM_CONTRAST;

// The background a style writes, if any. One that cannot be read, such as `none`, is black.
const writtenBackground = (style) => {
  const [, background] =
    Object.entries(style || {}).findLast(
      ([key, value]) =>
        ['background', 'background-color'].includes(key) && !colorlessColors.includes(value)
    ) || [];
  return background && fixupColorCode(background);
};

// Whether text of an inherited `color` can be read on `vNode`. The background of any other element
// is not written: what is in it is on `backgroundAround`, that of a table cell, or on white paper.
const writesBackground =
  /^(?:p|pre|h[1-6]|ul|ol|li|tr|td|th|span|a|b|strong|i|em|u|ins|s|strike|del|sub|sup|mark|code)$/;
const canInheritColor = ({ vNode, color, backgroundAround }) => {
  const background =
    writesBackground.test(vNode.tagName) && writtenBackground(vNode.properties?.style);
  return (
    contrastOf(fixupColorCode(color), background || backgroundAround || 'ffffff') >=
    MINIMUM_CONTRAST
  );
};

// CSS inherits a line-height in % or em as the length it comes to in the element that sets it, and
// a number as that number. `fontSize` is that element's, in half points.
const inheritedLineHeight = ({ lineHeight, fontSize }) => {
  const [, count, unit] = String(lineHeight).match(/^\s*(\d+(?:\.\d+)?|\.\d+)\s*(%|em)\s*$/i) || [];
  if (!unit) return lineHeight;
  const multiple = unit === '%' ? count / 100 : Number(count);
  return `${Number(((multiple * fontSize) / 2).toFixed(2))}pt`;
};

// Cascades a container's inheritable text styles onto its children, as CSS does. browserLayout
// only: 1.23.3 dropped them. Font sizes become absolute on the way down, so that an em or a
// percentage scales the size of the element it is in, once.
const cascadeStyles = ({ parentVNode, childVNodes, docxDocumentInstance, backgroundAround }) => {
  const inherited = pickInheritedStyles(parentVNode.properties && parentVNode.properties.style);
  if (!inherited || !layoutOf(docxDocumentInstance).browserLayout) return;

  const inheritedFontSize = resolveFontSize({
    fontSizeString: inherited['font-size'],
    docxDocumentInstance,
  });
  if (inheritedFontSize) {
    inherited['font-size'] = `${inheritedFontSize / 2}pt`;
  }
  const containerFontSize =
    inheritedFontSize || defaultFontSizeOf({ tagName: parentVNode.tagName, docxDocumentInstance });
  if (inherited['line-height']) {
    inherited['line-height'] = inheritedLineHeight({
      lineHeight: inherited['line-height'],
      fontSize: containerFontSize,
    });
  }
  // A table does not pass an indent on to its cells.
  if (['tr', 'td', 'th'].includes(parentVNode.tagName)) {
    delete inherited['text-indent'];
  }
  // An em is the container's, not that of the paragraph that inherits the indent.
  if (inherited['text-indent']) {
    const textIndent = textIndentToTWIP({
      textIndent: inherited['text-indent'],
      fontSize: containerFontSize,
      docxDocumentInstance,
    });
    if (textIndent !== undefined) {
      inherited['text-indent'] = `${textIndent / 20}pt`;
    }
  }

  const { color, ...inheritedWithoutColor } = inherited;

  childVNodes
    .filter((childVNode) => isVNode(childVNode))
    .forEach((vNode) => {
      const ownStyle = vNode.properties && vNode.properties.style;
      if (inheritedFontSize && ownStyle && ownStyle['font-size']) {
        const [, percentage] = String(ownStyle['font-size']).match(/^\s*([\d.]+)%\s*$/) || [];
        const ownFontSize = resolveFontSize({
          fontSizeString: percentage ? `${percentage / 100}em` : ownStyle['font-size'],
          docxDocumentInstance,
          inheritedFontSize,
        });
        ownStyle['font-size'] = `${(ownFontSize || inheritedFontSize) / 2}pt`;
      }
      applyInheritedStyles({
        vNode,
        inherited:
          color && !canInheritColor({ vNode, color, backgroundAround })
            ? inheritedWithoutColor
            : inherited,
      });
    });
};

// CSS padding is read on table cells only, where it maps to <w:tcMar> — the
// per-cell override of the table's <w:tblCellMar>. Everywhere else Word has no
// box to put it in.
const tableCellPaddingProperties = [
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
];

// Expands one padding declaration into the sides it sets, in TWIPs. Returns
// undefined when any part of it is a length Word cannot store, so a broken
// declaration is dropped whole rather than applied by halves.
const parseCellPadding = ({ propertyName, value }) => {
  if (propertyName !== 'padding') {
    const sideMargin = absoluteLengthToTWIP(value);
    return sideMargin === undefined
      ? undefined
      : { [propertyName.slice('padding-'.length)]: sideMargin };
  }
  const parts = String(value).trim().split(/\s+/);
  if (parts.length > 4) return undefined;
  const lengths = parts.map(absoluteLengthToTWIP);
  if (lengths.some((length) => length === undefined)) return undefined;
  // CSS shorthand fill order: 1 value sets all four, 2 vertical/horizontal,
  // 3 top/horizontal/bottom, 4 top/right/bottom/left.
  const [top, right = top, bottom = top, left = right] = lengths;
  return { top, right, bottom, left };
};

const paragraphBorderSides = ['top', 'left', 'bottom', 'right'];
const paragraphBorderProperties = {
  border: paragraphBorderSides,
  'border-top': ['top'],
  'border-left': ['left'],
  'border-bottom': ['bottom'],
  'border-right': ['right'],
};
// CSS border-style -> ST_Border. Styles without an OOXML equivalent render as
// a single line; none/hidden (and a missing style, per CSS) draw no border.
const paragraphBorderStyles = {
  solid: 'single',
  dashed: 'dashed',
  dotted: 'dotted',
  double: 'double',
  groove: 'single',
  ridge: 'single',
  inset: 'single',
  outset: 'single',
};
// CSS border-width keywords in px.
const borderWidthKeywords = { thin: 1, medium: 3, thick: 5 };
// Distance between a paragraph border and its text, in points.
const paragraphBorderSpacing = 1;

// Converts a CSS border width to eighths of a point, or undefined when the
// token is not a supported length.
const borderWidthToEighthPoints = (token) => {
  if (Object.prototype.hasOwnProperty.call(borderWidthKeywords, token)) {
    return borderWidthKeywords[token] * 6;
  }
  const match = token.match(/^(\d+(?:\.\d+)?|\.\d+)(px|pt|cm|in)?$/);
  if (!match || (!match[2] && Number(match[1]) !== 0)) {
    return undefined;
  }
  const value = Number(match[1]);
  const pointsPerUnit = { px: 0.75, pt: 1, cm: 72 / 2.54, in: 72 };
  return value * (match[2] ? pointsPerUnit[match[2]] : 0) * 8;
};

// Parses a CSS border shorthand value (`<width> <style> <color>`, any order)
// into a paragraph border side, or null when it draws no border.
const parseParagraphBorder = (borderString) => {
  // Split on whitespace, keeping functional colors such as rgb(0, 0, 0) whole.
  const tokens =
    String(borderString)
      .trim()
      .match(/[^\s(]+\([^)]*\)|[^\s]+/g) || [];
  let stroke;
  let size = borderWidthKeywords.medium * 6;
  let color = 'auto';

  tokens.forEach((token) => {
    const lowerCaseToken = token.toLowerCase();
    const width = borderWidthToEighthPoints(lowerCaseToken);
    if (['none', 'hidden'].includes(lowerCaseToken)) {
      stroke = null;
    } else if (Object.prototype.hasOwnProperty.call(paragraphBorderStyles, lowerCaseToken)) {
      stroke = paragraphBorderStyles[lowerCaseToken];
    } else if (width !== undefined) {
      size = width;
    } else if (isColorCode(token)) {
      color = fixupColorCode(token).toUpperCase();
    }
  });

  if (!stroke || size <= 0) {
    return null;
  }

  return {
    stroke,
    // Word accepts paragraph border widths from 1/4pt (2) to 12pt (96).
    size: Math.min(96, Math.max(2, Math.round(size))),
    spacing: paragraphBorderSpacing,
    color,
  };
};

// The line of an <hr>, as a paragraph border side, or null when its styles hide it. A browser
// draws an empty box: a bar when it has a height and a background, else its top or bottom border,
// which is a gray line of 1px unless the styles say otherwise.
const horizontalRuleLine = (style) => {
  const height = borderWidthToEighthPoints(String(style.height).trim());
  const fill = [style['background-color'], style.background].find(
    (color) => color && !colorlessColors.includes(color) && isColorCode(color)
  );
  if (height > 0 && fill) {
    return parseParagraphBorder(`${height / 8}pt solid ${fill}`);
  }

  // Later tokens win in parseParagraphBorder, so a longhand is added after what it overrides.
  const color = style.color || 'gray';
  const borders = { top: `1px solid ${color}`, bottom: `1px solid ${color}` };
  Object.entries(style).forEach(([property, value]) => {
    const [name, side, longhand] =
      property.match(/^border(?:-(top|bottom))?(-(?:width|style|color))?$/) || [];
    if (!name) return;
    // The longhands of the whole border take a value per side: top, right, bottom, left.
    const values = String(value).match(/[^\s(]+(?:\([^()]*\))?/g) || [];
    const perSide = longhand && !side;
    const bySide = { top: perSide ? values[0] : value, bottom: perSide ? values[2] : value };
    (side ? [side] : ['top', 'bottom']).forEach((key) => {
      const added = bySide[key] || values[0];
      borders[key] = longhand ? `${borders[key]} ${added}` : `${color} ${added}`;
    });
  });
  return parseParagraphBorder(borders.top) || parseParagraphBorder(borders.bottom);
};

// What buildParagraph draws an <hr> as: an empty paragraph, 1pt high, with the line as its bottom
// border. Its other styles have no text to act on, apart from the margins and the page breaks.
const horizontalRuleParagraph = ({ vNode, attributes, docxDocumentInstance }) => {
  const style = (vNode.properties && vNode.properties.style) || {};
  const { lineHeight, lineRule, ...paragraphAttributes } = attributes || {};
  const border = horizontalRuleLine(style);
  // Word joins paragraphs with equal borders into one box and draws their line once. No other
  // paragraph has its border at this distance, and the one between two rules keeps both.
  const line = border && { ...border, spacing: 0 };
  const fontSize =
    resolveFontSize({
      fontSizeString: style['font-size'],
      docxDocumentInstance,
      inheritedFontSize: paragraphAttributes.fontSize,
    }) ||
    paragraphAttributes.fontSize ||
    docxDocumentInstance.fontSize;
  // The marker of a list item takes the size of the paragraph it is in.
  const { numbering, checklist, isContinuation } = paragraphAttributes;
  const hasMarker = (numbering || checklist) && !isContinuation;
  const halfAnEm = `${fontSize / 4}pt`;
  const kept = Object.entries(style).filter(([property]) => /^(margin|page-break)/.test(property));

  return {
    vNode: new VNode('p', {
      style: {
        'margin-top': halfAnEm,
        'margin-bottom': halfAnEm,
        ...(hasMarker ? {} : { 'font-size': '1pt' }),
        ...Object.fromEntries(kept),
      },
    }),
    attributes: {
      ...paragraphAttributes,
      ...(line && { paragraphBorders: { bottom: line, between: line } }),
    },
  };
};

const borderStyleParser = (style) => {
  // Accepted OOXML Values for border style: http://officeopenxml.com/WPtableBorders.php
  if (['dashed', 'dotted', 'double', 'inset', 'outset', 'none'].includes(style)) {
    return style;
  } else if (style === 'hidden') {
    return 'nil';
  }
  return 'single';
};

const borderSizeParser = (borderSize, exactPixelBorders = false) => {
  if (pointRegex.test(borderSize)) {
    const matchedParts = borderSize.match(pointRegex);
    return pointToEIP(matchedParts[1]);
  } else if (pixelRegex.test(borderSize)) {
    const matchedParts = borderSize.match(pixelRegex);
    // convert pixels to eighth of a point
    return (exactPixelBorders ? pixelToEIPExact : pixelToEIP)(matchedParts[1]);
  }

  return borderSize;
};

const cssBorderParser = (
  borderString,
  defaultBorderOptions = { ...defaultTableBorderOptions, stroke: 'single' },
  exactPixelBorders = false
) => {
  const tokens = borderString.split(' ');

  let { size, stroke, color } = defaultBorderOptions;

  for (let tokenIdx = 0; tokenIdx < tokens.length; tokenIdx++) {
    const token = tokens[tokenIdx];
    // Accepted HTML Values for border style: https://developer.mozilla.org/en-US/docs/Web/CSS/border-style
    if (
      [
        'solid',
        'dashed',
        'dotted',
        'double',
        'groove',
        'ridges',
        'inset',
        'outset',
        'hidden',
        'none',
        'windowtext', // tinyMCE has this border property
      ].includes(token)
    ) {
      // Accepted OOXML Values for border style: http://officeopenxml.com/WPtableBorders.php
      stroke = borderStyleParser(token);
    } else if (pointRegex.test(token)) {
      const matchedParts = token.match(pointRegex);
      // convert point to eighth of a point
      size = pointToEIP(matchedParts[1]);
    } else if (pixelRegex.test(token)) {
      const matchedParts = token.match(pixelRegex);
      // convert pixels to eighth of a point
      size = (exactPixelBorders ? pixelToEIPExact : pixelToEIP)(matchedParts[1]);
    } else {
      color = fixupColorCode(token).toUpperCase();
    }
  }
  // Syntax used for border color is either hsl or rgb
  if (tokens.length !== 3) {
    const openingBracketIdx = borderString.indexOf('(');
    const closingBracketIdx = borderString.indexOf(')');
    color = borderString.substring(openingBracketIdx - 3, closingBracketIdx + 1);
    color = fixupColorCode(color).toUpperCase();
  }
  return [size, stroke, color];
};

const modifiedStyleAttributesBuilder = (docxDocumentInstance, vNode, attributes, options) => {
  const modifiedAttributes = { ...attributes };
  // Without browserLayout every style keeps 1.23.3's meaning (see the zero-regression suite).
  const browserLayout = Boolean(docxDocumentInstance && docxDocumentInstance.browserLayout);

  // styles
  if (isVNode(vNode) && vNode.properties && vNode.properties.style) {
    const vNodeStyle = vNode.properties.style;
    const vNodeStyleKeys = Object.keys(vNodeStyle);

    for (const vNodeStyleKey of vNodeStyleKeys) {
      const vNodeStyleValue = vNodeStyle[vNodeStyleKey];
      if (vNodeStyleKey === 'color') {
        if (!colorlessColors.includes(vNodeStyleValue)) {
          modifiedAttributes.color = fixupColorCode(vNodeStyleValue);
        }
      } else if (vNodeStyleKey === 'background-color') {
        if (!colorlessColors.includes(vNodeStyleValue)) {
          modifiedAttributes.backgroundColor = fixupColorCode(vNodeStyleValue);
        }
      } else if (vNodeStyleKey === 'background') {
        if (!colorlessColors.includes(vNodeStyleValue)) {
          modifiedAttributes.backgroundColor = fixupColorCode(vNodeStyleValue);
        }
      } else if (vNodeStyleKey === 'vertical-align') {
        if (verticalAlignValues.includes(vNodeStyleValue)) {
          modifiedAttributes.verticalAlign = vNodeStyleValue;
        }
      } else if (vNodeStyleKey === 'text-align') {
        if (['left', 'right', 'center', 'justify'].includes(vNodeStyleValue)) {
          modifiedAttributes.textAlign = vNodeStyleValue;
        }
      } else if (vNodeStyleKey === 'font-weight' && !browserLayout) {
        if (vNodeStyleValue === 'bold') {
          modifiedAttributes.strong = vNodeStyleValue;
        }
      } else if (vNodeStyleKey === 'font-weight') {
        // Word has bold and not-bold. 600 and up is bold, as browsers draw it
        // when a family has no face in between. A weight that is NOT bold is
        // kept as `false` rather than dropped, so it can switch off the bold a
        // heading style or an enclosing <strong> would otherwise hand down.
        const weight = String(vNodeStyleValue).trim().toLowerCase();
        if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600) {
          modifiedAttributes.strong = vNodeStyleValue;
        } else if (weight === 'normal' || weight === 'lighter' || Number(weight) > 0) {
          modifiedAttributes.strong = false;
        }
      } else if (vNodeStyleKey === 'font-style' && browserLayout) {
        // Word has italic and not; an oblique face draws as italic. `normal`
        // is kept as `false`, as font-weight's is, so it can switch off an
        // italic an enclosing <em> or span hands down. The document editor
        // writes a band's and a text style's italic this way, which came out
        // upright when only <em> and <i> made a run italic.
        const style = String(vNodeStyleValue).trim().toLowerCase();
        if (style === 'italic' || style.startsWith('oblique')) {
          modifiedAttributes.i = true;
        } else if (style === 'normal') {
          modifiedAttributes.i = false;
        }
      } else if (vNodeStyleKey === 'font-family') {
        modifiedAttributes.font = docxDocumentInstance.createFont(vNodeStyleValue);
        modifiedAttributes.eastAsiaFont = browserLayout;
      } else if (vNodeStyleKey === 'font-size' && !browserLayout) {
        modifiedAttributes.fontSize = fixupFontSize(vNodeStyleValue, docxDocumentInstance);
      } else if (vNodeStyleKey === 'font-size') {
        const fontSize = resolveFontSize({
          fontSizeString: vNodeStyleValue,
          docxDocumentInstance,
          inheritedFontSize: modifiedAttributes.fontSize,
        });
        if (fontSize !== undefined) {
          modifiedAttributes.fontSize = fontSize;
        }
      } else if (vNodeStyleKey === 'line-height' && !browserLayout) {
        modifiedAttributes.lineHeight = fixupLineHeightFor1233({
          lineHeight: vNodeStyleValue,
          fontSize: vNodeStyle['font-size']
            ? fixupFontSize(vNodeStyle['font-size'], docxDocumentInstance)
            : null,
        });
      } else if (vNodeStyleKey === 'line-height') {
        const emLineHeight = resolveEmLineHeight({
          lineHeight: vNodeStyleValue,
          documentFontSize:
            (docxDocumentInstance && docxDocumentInstance.fontSize) ||
            defaultDocumentOptions.fontSize,
        });
        modifiedAttributes.lineHeight = emLineHeight
          ? emLineHeight.line
          : fixupLineHeight(vNodeStyleValue);
        // An absolute line-height is a height, not a multiple of a single line:
        // emit it as a minimum line height. Unitless and percentage values keep
        // the "auto" rule, and an inherited "atLeast" rule must not leak onto them.
        if (
          absoluteLineHeightRegex.test(vNodeStyleValue) ||
          (emLineHeight && emLineHeight.lineRule === 'atLeast')
        ) {
          modifiedAttributes.lineRule = 'atLeast';
        } else {
          delete modifiedAttributes.lineRule;
        }
      } else if (vNodeStyleKey === 'margin') {
        const marginParts = vNodeStyleValue.split(' ');
        const margins = {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
        };
        if (marginParts.length === 1) {
          const fixedUpMargin = fixupMargin(marginParts[0]);
          margins.top = fixedUpMargin;
          margins.bottom = fixedUpMargin;
          margins.left = fixedUpMargin;
          margins.right = fixedUpMargin;
        } else if (marginParts.length === 2) {
          const fixedUpMarginVertical = fixupMargin(marginParts[0]);
          const fixedUpMarginHorizontal = fixupMargin(marginParts[1]);
          margins.top = fixedUpMarginVertical;
          margins.bottom = fixedUpMarginVertical;
          margins.left = fixedUpMarginHorizontal;
          margins.right = fixedUpMarginHorizontal;
        } else if (marginParts.length === 3) {
          margins.top = fixupMargin(marginParts[0]);
          margins.bottom = fixupMargin(marginParts[2]);
          margins.right = fixupMargin(marginParts[1]);
          margins.left = fixupMargin(marginParts[1]);
        } else if (marginParts.length === 4) {
          margins.top = fixupMargin(marginParts[0]);
          margins.right = fixupMargin(marginParts[1]);
          margins.bottom = fixupMargin(marginParts[2]);
          margins.left = fixupMargin(marginParts[3]);
        }

        const { left, right, bottom } = margins;
        const indentation = { left, right };
        if (isZeroOrTruthy(left) || isZeroOrTruthy(right)) {
          modifiedAttributes.indentation = indentation;
        }
        if (browserLayout && paragraphLevelTags.includes(vNode.tagName)) {
          // Like the margin-top / margin-bottom longhands: the top and bottom
          // are the paragraph's spacing before and after.
          const topPart = marginParts[0];
          const bottomPart = marginParts.length >= 3 ? marginParts[2] : marginParts[0];
          const beforeSpacing = fixupParagraphSpacing(topPart);
          const afterSpacing = fixupParagraphSpacing(bottomPart);
          if (isZeroOrTruthy(beforeSpacing)) {
            modifiedAttributes.beforeSpacing = beforeSpacing;
          }
          if (isZeroOrTruthy(afterSpacing)) {
            modifiedAttributes.afterSpacing = afterSpacing;
          }
        } else if (isZeroOrTruthy(bottom)) {
          modifiedAttributes.afterSpacing = bottom;
        }
      } else if (vNodeStyleKey === 'margin-left' || vNodeStyleKey === 'margin-right') {
        const leftMargin = fixupMargin(vNodeStyle['margin-left']);
        const rightMargin = fixupMargin(vNodeStyle['margin-right']);
        const indentation = {};
        if (isZeroOrTruthy(leftMargin)) {
          indentation.left = leftMargin;
        }
        if (isZeroOrTruthy(rightMargin)) {
          indentation.right = rightMargin;
        }
        if (isZeroOrTruthy(leftMargin) || isZeroOrTruthy(rightMargin)) {
          modifiedAttributes.indentation = indentation;
        }
      } else if (vNodeStyleKey === 'margin-top' && browserLayout) {
        if (paragraphLevelTags.includes(vNode.tagName)) {
          const beforeSpacing = fixupParagraphSpacing(vNodeStyleValue);
          if (isZeroOrTruthy(beforeSpacing)) {
            modifiedAttributes.beforeSpacing = beforeSpacing;
          }
        }
      } else if (vNodeStyleKey === 'margin-bottom') {
        if (vNode.tagName === 'p' && !browserLayout) {
          modifiedAttributes.afterSpacing = fixupMargin(vNodeStyle['margin-bottom']);
        } else if (browserLayout && paragraphLevelTags.includes(vNode.tagName)) {
          const afterSpacing = fixupParagraphSpacing(vNodeStyleValue);
          if (isZeroOrTruthy(afterSpacing)) {
            modifiedAttributes.afterSpacing = afterSpacing;
          }
        }
      } else if (browserLayout && tableCellPaddingProperties.includes(vNodeStyleKey)) {
        // Sides are merged one declaration at a time, in source order, so a
        // `padding-left: 0` after a `padding: 8px` cancels only the left side —
        // and a side nobody mentioned is left out of <w:tcMar> entirely so it
        // keeps inheriting the table default.
        if (vNode.tagName === 'td' || vNode.tagName === 'th') {
          const paddingSides = parseCellPadding({
            propertyName: vNodeStyleKey,
            value: vNodeStyleValue,
          });
          if (paddingSides) {
            modifiedAttributes.cellMargin = {
              ...(modifiedAttributes.cellMargin || {}),
              ...paddingSides,
            };
          }
        }
      } else if (
        browserLayout &&
        Object.prototype.hasOwnProperty.call(paragraphBorderProperties, vNodeStyleKey)
      ) {
        if (paragraphLevelTags.includes(vNode.tagName)) {
          const paragraphBorder = parseParagraphBorder(vNodeStyleValue);
          const paragraphBorders = { ...(modifiedAttributes.paragraphBorders || {}) };
          paragraphBorderProperties[vNodeStyleKey].forEach((side) => {
            if (paragraphBorder) {
              paragraphBorders[side] = paragraphBorder;
            } else {
              delete paragraphBorders[side];
            }
          });
          modifiedAttributes.paragraphBorders = paragraphBorders;
        }
      } else if (vNodeStyleKey === 'display') {
        modifiedAttributes.display = vNodeStyle.display;
      } else if (vNodeStyleKey === 'width') {
        modifiedAttributes.width = vNodeStyle.width;
      } else if (vNodeStyleKey === 'text-transform') {
        modifiedAttributes.textTransform = vNodeStyleValue;
      } else if (vNodeStyleKey === 'text-decoration') {
        const valueParts = vNodeStyleValue.split(' ').map((part) => part.toLowerCase());
        let value = {};

        if (modifiedAttributes.textDecoration) {
          value = modifiedAttributes.textDecoration;
        }

        // eslint-disable-next-line no-loop-func
        // mapping each value to specific property of text-decoration
        valueParts.forEach((valuePart) => {
          if (isColorCode(valuePart)) {
            value.color = fixupColorCode(valuePart);
          } else if (isTextDecorationStyle(valuePart)) {
            value.style = fixupTextDecorationStyle(valuePart);
          } else if (isTextDecorationLine(valuePart)) {
            const newValue = fixupTextDecorationLine(valuePart);
            if (value && value.line && value.line !== newValue) {
              value.line = 'both';
            } else {
              value.line = newValue;
            }
          }
        });

        if (value.line !== 'none') {
          modifiedAttributes.textDecoration = value;
        }
      } else if (vNodeStyleKey === 'text-decoration-line') {
        const value = fixupTextDecorationLine(vNodeStyleValue);
        if (value !== 'none') {
          modifiedAttributes.textDecoration = { line: value };
        }
      } else if (vNodeStyleKey === 'text-decoration-style') {
        modifiedAttributes.textDecoration = { style: vNodeStyleValue, line: 'underline' };
      } else if (vNodeStyleKey === 'text-decoration-color') {
        modifiedAttributes.textDecoration = {
          color: fixupColorCode(vNodeStyleValue),
          line: 'underline',
        };
      } else if (vNodeStyleKey === 'text-shadow') {
        if (vNodeStyleValue.trim() !== '' && vNodeStyleValue !== 'none') {
          modifiedAttributes.textShadow = vNodeStyleValue;
        }
      } else if (vNodeStyleKey === 'page-break-before') {
        if (vNodeStyleValue === 'always') {
          modifiedAttributes.pageBreakBefore = true;
        }
      } else if (vNodeStyleKey === 'page-break-after') {
        // Accept any truthy value for backward compatibility
        if (vNodeStyleValue) {
          modifiedAttributes.pageBreakAfter = true;
        }
      }
    }
  }

  // 1.23.3 named every underline's colour, black when the CSS named none.
  const { textDecoration } = modifiedAttributes;
  if (
    !browserLayout &&
    textDecoration &&
    (textDecoration.line === 'underline' || textDecoration.line === 'both') &&
    !textDecoration.color
  ) {
    modifiedAttributes.textDecoration = { ...textDecoration, color: '000000' };
  }

  // Handle HTML align attribute (e.g., <p align="center">, <div align="right">)
  // CSS text-align takes precedence (already set above), align is fallback
  if (!modifiedAttributes.textAlign && vNode && vNode.properties && vNode.properties.attributes) {
    const htmlAlign = vNode.properties.attributes.align;
    if (htmlAlign && ['left', 'right', 'center', 'justify'].includes(htmlAlign.toLowerCase())) {
      modifiedAttributes.textAlign = htmlAlign.toLowerCase();
    }
  }

  if (browserLayout && options && options.isParagraph) {
    const textIndent = textIndentOf({
      vNode,
      attributes: modifiedAttributes,
      docxDocumentInstance,
    });
    // Text must stay on the page: pages hide it from the screen with `text-indent: -9999px`.
    const firstLine = Math.max(textIndent, -(modifiedAttributes.indentation?.left || 0));
    if (firstLine && firstLine < docxDocumentInstance.availableDocumentSpace) {
      modifiedAttributes.indentation = { ...modifiedAttributes.indentation, firstLine };
    }
  }

  const ownStyle = vNode?.properties?.style;
  if (
    browserLayout &&
    !ownStyle?.color &&
    isDarkOnDark({ color: modifiedAttributes.color, background: writtenBackground(ownStyle) })
  ) {
    delete modifiedAttributes.color;
  }

  // paragraph only
  if (options && options.isParagraph) {
    if (isVNode(vNode) && vNode.tagName === 'blockquote') {
      modifiedAttributes.indentation = { left: 284 };
      modifiedAttributes.textAlign = 'justify';
    } else if (isVNode(vNode) && vNode.tagName === 'code') {
      modifiedAttributes.highlightColor = 'lightGray';
    } else if (isVNode(vNode) && vNode.tagName === 'pre') {
      modifiedAttributes.eastAsiaFont = browserLayout;
      modifiedAttributes.font = 'Courier';
      modifiedAttributes.preformatted = true;
    }
  }

  return modifiedAttributes;
};

// html tag to formatting function
// options are passed to the formatting function if needed
const buildFormatting = (htmlTag, options) => {
  switch (htmlTag) {
    case 'strong':
    case 'b':
      return buildBold(Boolean(options && options.off));
    case 'em':
    case 'i':
      return buildItalics(Boolean(options && options.off));
    case 'ins':
    case 'u':
      return buildUnderline();
    case 'noUnderline': {
      return buildUnderline('none');
    }
    case 'strike':
    case 'del':
    case 's':
      return buildStrike();
    case 'sub':
      return buildVertAlign('subscript');
    case 'sup':
      return buildVertAlign('superscript');
    case 'mark':
      return buildHighlight();
    case 'code':
      return buildHighlight('lightGray');
    case 'highlightColor':
      return buildHighlight(options && options.color ? options.color : 'lightGray');
    case 'font':
      return buildRunFontFragment(options.font, { eastAsia: options.eastAsiaFont });
    case 'pre':
      return buildRunFontFragment('Courier');
    case 'color':
      return buildColor(options && options.color ? options.color : 'black');
    case 'backgroundColor':
      return buildShading(options && options.color ? options.color : 'black');
    case 'fontSize':
      // does this need a unit of measure?
      return buildFontSize(options && options.fontSize ? options.fontSize : 10);
    case 'hyperlink':
      return buildRunStyleFragment('Hyperlink');
    case 'textDecoration':
      return buildTextDecoration(options && options.textDecoration ? options.textDecoration : {});
    case 'textShadow':
      return buildTextShadow();
  }

  return null;
};

// Order of HTML/JS attribute keys that map to <w:rPr> children, sorted to
// match the ECMA-376 EG_RPrBase sequence (§17.3.2.27). Word silently drops
// elements that appear out of sequence; LibreOffice tolerates the violation.
// Keys not in this list sort to the end (no-op for non-rPr attributes such
// as `type`, `maximumWidth`, etc. that pass through buildRunProperties).
const RPR_ATTRIBUTE_ORDER = [
  'hyperlink', //          → <w:rStyle>    (slot 1)
  'font', //               → <w:rFonts>    (slot 2)
  'pre', //                → <w:rFonts ...Courier> (slot 2)
  'strong', //             → <w:b>         (slot 3)
  'b', //                  → <w:b>         (slot 3)
  'em', //                 → <w:i>         (slot 5)
  'i', //                  → <w:i>         (slot 5)
  'strike', //             → <w:strike>    (slot 9)
  'del', //                → <w:strike>    (slot 9)
  's', //                  → <w:strike>    (slot 9)
  'textShadow', //         → <w:shadow>    (slot 12)
  'color', //              → <w:color>     (slot 19)
  'fontSize', //           → <w:sz>        (slot 24)
  'mark', //               → <w:highlight> (slot 26)
  'code', //               → <w:highlight> (slot 26)
  'highlightColor', //     → <w:highlight> (slot 26)
  'ins', //                → <w:u>         (slot 27)
  'u', //                  → <w:u>         (slot 27)
  'textDecoration', //     → <w:u>/<w:strike> — placed at u (slot 27)
  'noUnderline', //        → <w:u>         (slot 27), after the strike of textDecoration
  'backgroundColor', //    → <w:shd>       (slot 30)
  'sub', //                → <w:vertAlign> (slot 32)
  'sup', //                → <w:vertAlign> (slot 32)
];

const rprAttributeSortIndex = (key) => {
  const idx = RPR_ATTRIBUTE_ORDER.indexOf(key);
  return idx === -1 ? RPR_ATTRIBUTE_ORDER.length : idx;
};

// ECMA-376 EG_RPrBase child element sequence — used as the post-sort key.
// Sort buildRunProperties applies covers the attribute-iteration path; this
// post-sort catches paths that import formatting fragments directly into
// runPropertiesFragment (e.g. the phrasing-tag branch in buildRun, where
// imports happen in HTML source order rather than spec slot order).
const RPR_ELEMENT_ORDER = [
  'rStyle',
  'rFonts',
  'b',
  'bCs',
  'i',
  'iCs',
  'caps',
  'smallCaps',
  'strike',
  'dstrike',
  'outline',
  'shadow',
  'emboss',
  'imprint',
  'noProof',
  'snapToGrid',
  'vanish',
  'webHidden',
  'color',
  'spacing',
  'w',
  'kern',
  'position',
  'sz',
  'szCs',
  'highlight',
  'u',
  'effect',
  'bdr',
  'shd',
  'fitText',
  'vertAlign',
  'rtl',
  'cs',
  'em',
  'lang',
  'eastAsianLayout',
  'specVanish',
  'oMath',
];
const rprElementSortIndex = (name) => {
  const idx = RPR_ELEMENT_ORDER.indexOf(name);
  return idx === -1 ? RPR_ELEMENT_ORDER.length : idx;
};
// Puts the direct children of <w:rPr> in spec slot order, in place, and hands
// the same element back. Idempotent: applying twice produces the same output.
//
// It sorts the element's own nodes. It used to serialize the fragment and match
// `<w:rPr>` in the text — but a fragment on its own serializes as
// `<rPr xmlns="…"><color xmlns:ns1="…" ns1:val="…"/>`, unprefixed, so nothing
// ever matched and no <w:rPr> was ever sorted: a strike came out after its
// size, and Word dropped it.
const sortRprChildren = (rprFragment) => {
  const element = rprFragment && rprFragment.node;
  if (!element || !element.childNodes || element.childNodes.length <= 1) return rprFragment;
  const children = [];
  for (let index = 0; index < element.childNodes.length; index += 1) {
    children.push({ node: element.childNodes.item(index), originalIndex: index });
  }
  // Stable sort: equal slots preserve original order so multiple runs of
  // (e.g.) <w:b/> never get scrambled.
  children.sort((a, b) => {
    const slotDiff = rprElementSortIndex(a.node.localName) - rprElementSortIndex(b.node.localName);
    return slotDiff !== 0 ? slotDiff : a.originalIndex - b.originalIndex;
  });
  // Appending a child that is already there moves it to the end: in turn, the sorted order.
  children.forEach(({ node }) => element.appendChild(node));
  return rprFragment;
};

// Collects the children of a properties element under their element names so
// they can be emitted in schema order instead of in the order the attributes
// happened to be set. Word reads <w:tcPr>/<w:tblPr> children as an ordered
// sequence and drops whatever is out of place, and a child cannot simply be
// spliced into a list that is itself unordered.
const buildOrderedProperties = ({ propertiesFragment, childFragments, elementOrder, sorted }) => {
  // An element the order table does not name sorts to the end rather than to
  // the front, so adding a builder without updating the table cannot push a
  // known child out of its slot.
  const slotOf = (name) => {
    const slot = elementOrder.indexOf(name);
    return slot === -1 ? elementOrder.length : slot;
  };
  const orderedChildFragments = sorted
    ? childFragments
        .map((childFragment, originalIndex) => ({ ...childFragment, originalIndex }))
        .sort((a, b) => {
          const slotDiff = slotOf(a.name) - slotOf(b.name);
          return slotDiff !== 0 ? slotDiff : a.originalIndex - b.originalIndex;
        })
    : childFragments;
  orderedChildFragments.forEach((childFragment) =>
    propertiesFragment.import(childFragment.fragment)
  );
  propertiesFragment.up();

  return propertiesFragment;
};

const buildRunProperties = (attributes) => {
  const runPropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'rPr');
  if (attributes && attributes.constructor === Object) {
    const orderedKeys = Object.keys(attributes).sort(
      (a, b) => rprAttributeSortIndex(a) - rprAttributeSortIndex(b)
    );
    orderedKeys.forEach((key) => {
      const options = {};
      // A run has one <w:u>: an underline of its own wins over a link's "no underline".
      if (
        key === 'noUnderline' &&
        (!attributes.noUnderline ||
          attributes.u ||
          (attributes.textDecoration && attributes.textDecoration.line !== 'line-through'))
      ) {
        return;
      }
      if (key === 'color' || key === 'backgroundColor' || key === 'highlightColor') {
        options.color = attributes[key];
      }

      if (key === 'fontSize' || key === 'font') {
        options[key] = attributes[key];
      }

      if (key === 'font') {
        options.eastAsiaFont = attributes.eastAsiaFont;
      }

      if ((key === 'strong' || key === 'i') && attributes[key] === false) {
        options.off = true;
      }

      if (key === 'textDecoration') {
        options.textDecoration = attributes[key];
      }

      if (key === 'textShadow') {
        options.textShadow = attributes[key];
      }

      const formattingFragment = buildFormatting(key, options);
      if (formattingFragment) {
        runPropertiesFragment.import(formattingFragment);
      }
    });
  }
  runPropertiesFragment.up();

  return runPropertiesFragment;
};

// ---------------------------------------------------------------------------
// Marker elements
//
// Two things a document needs cannot be written as HTML text, because they are
// not text: a page number, which only Word can know, and a shape drawn at a
// fixed spot on the paper. Both arrive as an inline element carrying data-*
// attributes, which the converter reads instead of rendering. The element
// produces no text of its own.
// ---------------------------------------------------------------------------

const collectVNodeText = (vNode) => {
  if (isVText(vNode)) return vNode.text;
  if (vNode && Array.isArray(vNode.children)) return vNode.children.map(collectVNodeText).join('');
  return '';
};

// A field is five runs, not one: Word stores the instruction and the number it
// last calculated side by side. Everything between "begin" and "end" is the
// field; the run after "separate" holds the cached result, which is what a
// reader sees until the fields are updated. All five carry the same <w:rPr> so
// the number is set in the type around it rather than falling back to Normal.
const fieldInstructions = {
  page: ' PAGE ',
  numpages: ' NUMPAGES ',
};

const buildFieldRun = ({ runPropertiesAttributes, buildContent }) => {
  const runFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'r');
  runFragment.import(sortRprChildren(buildRunProperties(cloneDeep(runPropertiesAttributes))));
  buildContent(runFragment);

  return runFragment.up();
};

const buildPageFieldRuns = ({ vNode, attributes, docxDocumentInstance }) => {
  const fieldName = String(vNode.properties.attributes['data-field']).trim().toLowerCase();
  const instruction = fieldInstructions[fieldName];
  if (!instruction) return null;

  const fieldAttributes = modifiedStyleAttributesBuilder(docxDocumentInstance, vNode, attributes);
  // The element's own text is the cached result. An empty marker still needs
  // something for a reader to see before the fields update, and "1" is the
  // only honest guess for both PAGE and NUMPAGES.
  const cachedResult = collectVNodeText(vNode).trim() || '1';

  return [
    buildFieldRun({
      runPropertiesAttributes: fieldAttributes,
      buildContent: (runFragment) =>
        runFragment.ele('@w', 'fldChar').att('@w', 'fldCharType', 'begin').up(),
    }),
    buildFieldRun({
      runPropertiesAttributes: fieldAttributes,
      buildContent: (runFragment) =>
        runFragment.ele('@w', 'instrText').att('@xml', 'space', 'preserve').txt(instruction).up(),
    }),
    buildFieldRun({
      runPropertiesAttributes: fieldAttributes,
      buildContent: (runFragment) =>
        runFragment.ele('@w', 'fldChar').att('@w', 'fldCharType', 'separate').up(),
    }),
    buildFieldRun({
      runPropertiesAttributes: fieldAttributes,
      buildContent: (runFragment) =>
        runFragment.import(buildTextElement(cachedResult, layoutOf(docxDocumentInstance))),
    }),
    buildFieldRun({
      runPropertiesAttributes: fieldAttributes,
      buildContent: (runFragment) =>
        runFragment.ele('@w', 'fldChar').att('@w', 'fldCharType', 'end').up(),
    }),
  ];
};

// CSS dash keywords Word has a preset for. Anything else falls back to solid
// rather than dropping the shape — a rule drawn wrong is better than no rule.
const shapeDashStyles = { solid: 'solid', dashed: 'dash', dotted: 'sysDot' };

const shapeSixDigitColorRegex = /^#([0-9a-f]{6})$/i;
const shapeThreeDigitColorRegex = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;

const parseShapeColor = (value) => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  const sixDigit = shapeSixDigitColorRegex.exec(trimmed);
  if (sixDigit) return sixDigit[1].toUpperCase();
  const threeDigit = shapeThreeDigitColorRegex.exec(trimmed);
  if (threeDigit) {
    return hex3ToHex(threeDigit[1], threeDigit[2], threeDigit[3]).toUpperCase();
  }
  return undefined;
};

const parseShapeNumber = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return undefined;
  const parsed = Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : undefined;
};

// Returns the shape a marker describes, or null when anything it needs is
// missing or unreadable. A half-understood marker is dropped rather than drawn
// somewhere arbitrary, and never throws: one bad attribute in a template must
// not cost the caller the whole document.
const parseShapeMarker = (vNode) => {
  const markerAttributes = vNode.properties.attributes;
  const shape = String(markerAttributes['data-shape']).trim().toLowerCase();
  if (shape !== 'rect' && shape !== 'line') return null;

  const left = parseShapeNumber(markerAttributes['data-left']);
  const top = parseShapeNumber(markerAttributes['data-top']);
  const width = parseShapeNumber(markerAttributes['data-width']);
  if (left === undefined || top === undefined || width === undefined || width <= 0) return null;

  if (shape === 'rect') {
    const height = parseShapeNumber(markerAttributes['data-height']);
    const fill = parseShapeColor(markerAttributes['data-fill']);
    if (height === undefined || height <= 0 || !fill) return null;
    return { shape, left, top, width, height, fill };
  }

  const stroke = parseShapeColor(markerAttributes['data-stroke']);
  if (!stroke) return null;
  const declaredStrokeWidth = parseShapeNumber(markerAttributes['data-stroke-width']);
  const strokeWidth =
    declaredStrokeWidth !== undefined && declaredStrokeWidth > 0 ? declaredStrokeWidth : 1;
  const dash =
    shapeDashStyles[
      String(markerAttributes['data-stroke-style'] || 'solid')
        .trim()
        .toLowerCase()
    ] || 'solid';
  // A line's box is flat, so its top edge and its centre are the same y: the
  // stroke straddles it, which is what makes data-top the centre of the rule.
  return { shape, left, top, width, height: 0, stroke, strokeWidth, dash };
};

const buildShapeGeometry = (marker) => {
  const shapePropertiesFragment = fragment({
    namespaceAlias: { wps: namespaces.wps, a: namespaces.a },
  }).ele('@wps', 'spPr');

  shapePropertiesFragment
    .ele('@a', 'xfrm')
    .ele('@a', 'off')
    .att('x', '0')
    .att('y', '0')
    .up()
    .ele('@a', 'ext')
    .att('cx', String(pixelToEMU(marker.width)))
    .att('cy', String(pixelToEMU(marker.height)))
    .up()
    .up();
  shapePropertiesFragment
    .ele('@a', 'prstGeom')
    .att('prst', marker.shape === 'line' ? 'line' : 'rect')
    .ele('@a', 'avLst')
    .up()
    .up();

  if (marker.shape === 'rect') {
    shapePropertiesFragment
      .ele('@a', 'solidFill')
      .ele('@a', 'srgbClr')
      .att('val', marker.fill)
      .up()
      .up();
    shapePropertiesFragment.ele('@a', 'ln').ele('@a', 'noFill').up().up();
  } else {
    // A line has no interior to fill — the whole shape is its outline, so the
    // colour and the dash pattern live on <a:ln>.
    shapePropertiesFragment
      .ele('@a', 'ln')
      .att('w', String(pixelToEMU(marker.strokeWidth)))
      .ele('@a', 'solidFill')
      .ele('@a', 'srgbClr')
      .att('val', marker.stroke)
      .up()
      .up()
      .ele('@a', 'prstDash')
      .att('val', marker.dash)
      .up()
      .up();
  }

  return shapePropertiesFragment.up();
};

const buildShapeGraphic = (marker) => {
  const graphicFragment = fragment({ namespaceAlias: { a: namespaces.a } }).ele('@a', 'graphic');
  const graphicDataFragment = graphicFragment.ele('@a', 'graphicData').att('uri', namespaces.wps);
  const shapeFragment = fragment({ namespaceAlias: { wps: namespaces.wps } }).ele('@wps', 'wsp');
  shapeFragment.ele('@wps', 'cNvSpPr').up();
  shapeFragment.import(buildShapeGeometry(marker));
  shapeFragment.ele('@wps', 'bodyPr').up();
  graphicDataFragment.import(shapeFragment.up());

  return graphicFragment.up();
};

// The anchor is what makes the shape page furniture rather than content: it is
// measured from the page corner, takes no space in the line (wrapNone), and
// sits behind the text. relativeHeight rises with the drawing id, so a marker
// written later in the HTML paints over one written earlier.
const buildShapeAnchor = ({ marker, drawingId }) => {
  const anchorFragment = fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'anchor')
    .att('distT', '0')
    .att('distB', '0')
    .att('distL', '0')
    .att('distR', '0')
    .att('simplePos', '0')
    .att('relativeHeight', String(drawingId))
    .att('behindDoc', '1')
    .att('locked', '0')
    .att('layoutInCell', '1')
    .att('allowOverlap', '1');

  // Required by the schema even though nothing reads it while simplePos="0".
  anchorFragment.ele('@wp', 'simplePos').att('x', '0').att('y', '0').up();
  anchorFragment
    .ele('@wp', 'positionH')
    .att('relativeFrom', 'page')
    .ele('@wp', 'posOffset')
    .txt(String(pixelToEMU(marker.left)))
    .up()
    .up();
  anchorFragment
    .ele('@wp', 'positionV')
    .att('relativeFrom', 'page')
    .ele('@wp', 'posOffset')
    .txt(String(pixelToEMU(marker.top)))
    .up()
    .up();
  anchorFragment
    .ele('@wp', 'extent')
    .att('cx', String(pixelToEMU(marker.width)))
    .att('cy', String(pixelToEMU(marker.height)))
    .up();
  anchorFragment
    .ele('@wp', 'effectExtent')
    .att('l', '0')
    .att('t', '0')
    .att('r', '0')
    .att('b', '0')
    .up();
  anchorFragment.ele('@wp', 'wrapNone').up();
  anchorFragment
    .ele('@wp', 'docPr')
    .att('id', String(drawingId))
    .att('name', `Shape ${drawingId}`)
    .up();
  anchorFragment.ele('@wp', 'cNvGraphicFramePr').up();
  anchorFragment.import(buildShapeGraphic(marker));

  return anchorFragment.up();
};

const buildShapeMarkerRun = ({ vNode, docxDocumentInstance }) => {
  if (!docxDocumentInstance) return null;
  const marker = parseShapeMarker(vNode);
  if (!marker) return null;

  const drawingId = docxDocumentInstance.createDrawingId();
  const runFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'r');
  const drawingFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'drawing');
  drawingFragment.import(buildShapeAnchor({ marker, drawingId }));
  runFragment.import(drawingFragment.up());

  return runFragment.up();
};

// Intercepts the marker elements before they are treated as text. Returns the
// runs they stand for, or null when the element is ordinary markup.
const buildMarkerRuns = ({ vNode, attributes, docxDocumentInstance }) => {
  // Markers are a browserLayout feature: without it a data-shape or data-field element is
  // ordinary markup and keeps its text, as in 1.23.3.
  if (!layoutOf(docxDocumentInstance).browserLayout) return null;
  if (!isVNode(vNode) || !vNode.properties || !vNode.properties.attributes) return null;
  const markerAttributes = vNode.properties.attributes;
  if (markerAttributes['data-shape'] !== undefined) {
    const shapeRun = buildShapeMarkerRun({ vNode, docxDocumentInstance });
    // An unreadable marker still swallows its element: it was never text, and
    // rendering the leftovers would put stray characters on the page.
    return shapeRun ? [shapeRun] : [];
  }
  if (markerAttributes['data-field'] !== undefined) {
    return buildPageFieldRuns({ vNode, attributes, docxDocumentInstance });
  }

  return null;
};

const buildRun = async (vNode, attributes, docxDocumentInstance) => {
  const runFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'r');
  const runPropertiesFragment = buildRunProperties(cloneDeep(attributes));

  // case where we have recursive spans representing font changes
  if (isVNode(vNode) && vNode.tagName === 'span') {
    // eslint-disable-next-line no-use-before-define
    return buildRunOrRuns(vNode, attributes, docxDocumentInstance);
  }

  if (
    isVNode(vNode) &&
    [
      'strong',
      'b',
      'em',
      'i',
      'u',
      'ins',
      'strike',
      'del',
      's',
      'sub',
      'sup',
      'mark',
      'blockquote',
      'code',
      'pre',
    ].includes(vNode.tagName)
  ) {
    const runFragmentsArray = [];
    let vNodes = [vNode];
    // create temp run fragments to split the paragraph into different runs
    let tempAttributes = cloneDeep(attributes);
    // if any style tags are present use that to overwrite the attributes
    let tempRunFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'r');
    let formattingFragmentAttributes = {};
    while (vNodes.length) {
      const tempVNode = vNodes.shift();
      if (isVText(tempVNode)) {
        const textFragments = buildTextElements(
          transformText(
            tempVNode.text,
            formattingFragmentAttributes.textTransform || tempAttributes.textTransform,
            layoutOf(docxDocumentInstance)
          ),
          tempAttributes.preformatted,
          layoutOf(docxDocumentInstance)
        );
        // formattingFragmentAttributes carries inline <strong>/<em>/<u>/<del>
        // overrides parsed from their `style` attributes (issue #200). Spreading
        // it LAST lets the inline element's color/font/size/etc. beat the
        // ancestor paragraph's color when both are present. The bold/italic
        // semantic from the tag itself comes in via tempAttributes earlier in
        // the spread.
        const runAttributes = {
          ...attributes,
          ...tempAttributes,
          ...formattingFragmentAttributes,
        };
        if (
          layoutOf(docxDocumentInstance).browserLayout &&
          !formattingFragmentAttributes.color &&
          isDarkOnDark({
            color: runAttributes.color,
            background: formattingFragmentAttributes.backgroundColor,
          })
        ) {
          delete runAttributes.color;
        }
        const tempRunPropertiesFragment = buildRunProperties(runAttributes);
        tempRunFragment.import(tempRunPropertiesFragment);
        importFragments(tempRunFragment, textFragments);
        runFragmentsArray.push(tempRunFragment);

        // re initialize temp run fragments with new fragment. formatting
        // fragment attributes are reset alongside tempAttributes so sibling
        // runs (e.g. the body text after </strong>) don't inherit the
        // previous inline element's color.
        tempAttributes = cloneDeep(attributes);
        formattingFragmentAttributes = {};
        tempRunFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'r');
      } else if (isVNode(tempVNode)) {
        if (
          [
            'strong',
            'b',
            'em',
            'i',
            'u',
            'ins',
            'strike',
            'del',
            's',
            'sub',
            'sup',
            'mark',
            'code',
            'pre',
          ].includes(tempVNode.tagName)
        ) {
          switch (tempVNode.tagName) {
            case 'strong':
            case 'b':
              tempAttributes.strong = true;
              break;
            case 'em':
            case 'i':
              tempAttributes.i = true;
              break;
            case 'u':
              tempAttributes.u = true;
              break;
            case 'ins': {
              // An <ins> is not underlined here, so in a link it keeps the link's underline.
              tempAttributes.noUnderline = false;
              break;
            }
            case 'sub':
              tempAttributes.sub = true;
              break;
            case 'sup':
              tempAttributes.sup = true;
              break;
            case 'del':
            case 's':
            case 'strike':
              tempAttributes.strike = true;
              break;
            case 'pre': {
              tempAttributes.preformatted = true;
              break;
            }
          }
          const formattingFragment = buildFormatting(tempVNode);
          formattingFragmentAttributes = modifiedStyleAttributesBuilder(
            docxDocumentInstance,
            tempVNode,
            { ...formattingFragmentAttributes }
          );
          if (formattingFragment) {
            runPropertiesFragment.import(formattingFragment);
          }
          // go a layer deeper if there is a span somewhere in the children
        } else if (tempVNode.tagName === 'span') {
          const modifiedAttributes = modifiedStyleAttributesBuilder(
            docxDocumentInstance,
            tempVNode,
            { ...attributes, ...tempAttributes }
          );

          // eslint-disable-next-line no-use-before-define
          const spanFragment = await buildRunOrRuns(
            tempVNode,
            modifiedAttributes,
            docxDocumentInstance
          );

          // if spanFragment is an array, we need to add each fragment to the runFragmentsArray. If the fragment is an array, perform a depth first search on the array to add each fragment to the runFragmentsArray
          if (Array.isArray(spanFragment)) {
            spanFragment.flat(Infinity);
            runFragmentsArray.push(...spanFragment);
          } else {
            runFragmentsArray.push(spanFragment);
          }

          // do not slice and concat children since this is already accounted for in the buildRunOrRuns function
          // eslint-disable-next-line no-continue
          continue;
        } else if (tempVNode.tagName === 'img' || isEquation(tempVNode, docxDocumentInstance)) {
          // Handles the cases like
          // <strong>Inside strong <img src=""/></strong>
          // <strong><img src=""/></strong>
          // <pre>Inside Pre<img src=""/></pre>
          // <pre><img src=""/></pre>
          // <strong>Let <math>…</math></strong> (the MathML children must not be walked as text)

          // Wrap the image node in a lookalike span node to render the image
          const coveringNode = {
            tagName: 'span',
            children: [tempVNode],
            // add this property to indicate that this is a covering node and not a real span node
            // also ensure that this node can also be used treated as isVNode in buildRunOrRuns
            isCoveringNode: true,
            properties: {
              style: {}, // to avoid undefined error
              attributes: {},
            },
          };

          // Now we follow the same logic as the span node conversion
          const spanFragment = await buildRunOrRuns(
            coveringNode,
            { ...attributes, ...tempAttributes },
            docxDocumentInstance
          );

          if (Array.isArray(spanFragment)) {
            spanFragment.flat(Infinity);
            runFragmentsArray.push(...spanFragment);
          } else {
            runFragmentsArray.push(spanFragment);
          }

          // do not slice and concat children since this is already accounted for in the buildRunOrRuns function
          // eslint-disable-next-line no-continue
          continue;
        } else if (tempVNode.tagName === 'br') {
          // <w:br> is only valid inside a run.
          const lineBreakRunFragment = fragment({ namespaceAlias: { w: namespaces.w } })
            .ele('@w', 'r')
            .import(buildLineBreak())
            .up();
          runFragmentsArray.push(lineBreakRunFragment);
        }
        // TODO: check if picture can occur inside inline elements(not span)
      }

      if (tempVNode.children && tempVNode.children.length) {
        if (tempVNode.children.length > 1) {
          attributes = modifiedStyleAttributesBuilder(docxDocumentInstance, tempVNode, {
            ...attributes,
            ...tempAttributes,
          });
        }
        vNodes = tempVNode.children.slice().concat(vNodes);
      }
    }
    if (runFragmentsArray.length) {
      return runFragmentsArray;
    }
  }

  // Sort <w:rPr> children to spec order before emission. Picks up any
  // imports that happened in HTML source order rather than spec slot order
  // (notably the phrasing-tag branch above).
  runFragment.import(sortRprChildren(runPropertiesFragment));
  if (isVText(vNode)) {
    const layout = layoutOf(docxDocumentInstance);
    const text = transformText(vNode.text, attributes.textTransform, layout);
    importFragments(runFragment, buildTextElements(text, attributes.preformatted, layout));
  } else if (attributes && attributes.type === 'picture') {
    const imageSource = vNode.properties.src;

    // Handle external URLs with caching and retry (same as buildImage)
    if (isValidUrl(imageSource)) {
      const imageOptions =
        docxDocumentInstance.imageProcessing || defaultDocumentOptions.imageProcessing;
      const base64Uri = await downloadAndCacheImage(
        docxDocumentInstance,
        imageSource,
        imageOptions
      );
      if (!base64Uri) {
        // Failed to download after retries, skip this image
        return runFragment;
      }
      // Update vNode to use cached data URL
      vNode.properties.src = base64Uri;
    }

    // Process the image (either from URL now cached, or data URL)
    {
      let response = null;

      try {
        response = await docxDocumentInstance.createMediaFile(
          decodeURIComponent(vNode.properties.src)
        );
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn(`[BUILDRUN] Skipping an image that cannot be read: ${error.message}`);
        return runFragment;
      }

      if (response) {
        docxDocumentInstance.zip
          .folder('word')
          .folder('media')
          .file(response.fileNameWithExtension, Buffer.from(response.fileContent, 'base64'), {
            createFolders: false,
          });

        const documentRelsId = docxDocumentInstance.createDocumentRelationships(
          docxDocumentInstance.relationshipFilename,
          imageType,
          `media/${response.fileNameWithExtension}`,
          internalRelationship
        );

        const imageBuffer = Buffer.from(response.fileContent, 'base64');

        // Validate buffer before measuring
        if (!imageBuffer || imageBuffer.length === 0) {
          console.warn(`[BUILDRUN] Empty image buffer for: ${imageSource}`);
          return runFragment;
        }

        // Check if we got HTML instead of image data (common with Wikimedia errors)
        const firstBytes = imageBuffer.slice(0, 20).toString('utf8');
        if (firstBytes.startsWith('<!DOCTYPE') || firstBytes.startsWith('<html')) {
          console.warn(`[BUILDRUN] Received HTML instead of image data for: ${imageSource}`);
          return runFragment;
        }

        let imageProperties;
        try {
          imageProperties = measureImage(imageBuffer);
          if (!imageProperties || !imageProperties.width || !imageProperties.height) {
            console.warn(`[BUILDRUN] Invalid image properties for: ${imageSource}`);
            return runFragment;
          }
        } catch (error) {
          console.warn(`[BUILDRUN] Failed to get image size for ${imageSource}: ${error.message}`);
          return runFragment;
        }

        attributes.inlineOrAnchored = true;
        attributes.relationshipId = documentRelsId;
        attributes.id = response.id;
        attributes.fileContent = response.fileContent;
        attributes.fileNameWithExtension = response.fileNameWithExtension;

        attributes.maximumWidth =
          attributes.maximumWidth || docxDocumentInstance.availableDocumentSpace;
        attributes.maximumHeight =
          attributes.maximumHeight || docxDocumentInstance.availableDocumentHeight;
        attributes.originalWidth = imageProperties.width;
        attributes.originalHeight = imageProperties.height;

        computeImageDimensions(vNode, attributes, docxDocumentInstance.browserLayout);
        // Placed against its text: an anchored picture, each its own place in
        // the stack, a later one over an earlier one.
        if (attributes.placement) {
          attributes.inlineOrAnchored = false;
          docxDocumentInstance.anchoredPictureCount =
            (docxDocumentInstance.anchoredPictureCount || 0) + 1;
          attributes.relativeHeight = 251658240 + docxDocumentInstance.anchoredPictureCount;
        }
      }

      const { type, inlineOrAnchored, ...otherAttributes } = attributes;
      // eslint-disable-next-line no-use-before-define
      const imageFragment = buildDrawing(inlineOrAnchored, type, {
        ...otherAttributes,
        // The alt text on the drawing itself (Word's Alt Text pane) is a browserLayout
        // feature; 1.23.3 wrote it on the picture only.
        descriptionOnDrawing: layoutOf(docxDocumentInstance).browserLayout,
      });
      runFragment.import(imageFragment);
    }
  } else if (isVNode(vNode) && vNode.tagName === 'br') {
    const lineBreakFragment = buildLineBreak();
    runFragment.import(lineBreakFragment);
  }
  runFragment.up();

  return runFragment;
};

const buildRunOrRuns = async (vNode, attributes, docxDocumentInstance) => {
  // MathML equation: emitted as <m:oMath> / <m:oMathPara> next to the surrounding runs
  if (isEquation(vNode, docxDocumentInstance)) {
    return buildMath(vNode, docxDocumentInstance, buildRunProperties({ ...attributes }));
  }

  // Every route an inline element can take into a run passes through here —
  // straight from a paragraph, from inside a <strong>, from a table cell — so
  // this is the one place the marker elements have to be caught. Catching them
  // here is also what keeps an empty marker alive: the span loop below walks
  // children, and a marker has none.
  const markerRuns = buildMarkerRuns({ vNode, attributes, docxDocumentInstance });
  if (markerRuns) return markerRuns;

  if ((isVNode(vNode) || vNode?.isCoveringNode) && vNode.tagName === 'span' && vNode.children) {
    let runFragments = [];

    for (let index = 0; index < vNode.children.length; index++) {
      const childVNode = vNode.children[index];

      const modifiedAttributes = modifiedStyleAttributesBuilder(
        docxDocumentInstance,
        vNode,
        attributes
      );

      const tempRunFragments = await buildRunOrHyperLink(
        childVNode,
        isVNode(childVNode) && childVNode.tagName === 'img'
          ? { ...modifiedAttributes, type: 'picture', description: childVNode.properties.alt }
          : modifiedAttributes,
        docxDocumentInstance
      );
      runFragments = runFragments.concat(
        Array.isArray(tempRunFragments) ? tempRunFragments : [tempRunFragments]
      );
    }

    return runFragments;
  } else {
    const tempRunFragments = await buildRun(vNode, attributes, docxDocumentInstance);
    return tempRunFragments;
  }
};

const linkColorRegex = /^(?:#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+|(?:rgb|hsl)\([\d\s.,%]*\))$/i;
const isLinkColor = (value) =>
  linkColorRegex.test(value) && isColorCode(value) && /^[0-9a-f]{6}$/i.test(fixupColorCode(value));
// The values of a link's own style that mean the same wherever the link is.
const linkStyleValues = {
  color: isLinkColor,
  background: isLinkColor,
  'background-color': isLinkColor,
  'font-size': (value) => /^[1-9]\d{0,2}(?:\.\d{1,4})?(?:pt|px)$/i.test(value),
  'font-style': (value) => /^(?:italic|oblique|normal)$/i.test(value),
  'font-weight': (value) => /^(?:bold|bolder|normal|lighter|[1-9]\d{2})$/i.test(value),
};
const linkDecorationKeys = new Set(['text-decoration', 'text-decoration-line']);

// browserLayout: the attributes of a link's text, with what the link's own style asks for. A value
// that is not read outright (inherit, !important, em, a shorthand) leaves the link as it was.
// shortcut: a relative size and a line other than `none` are not read, add them when asked for.
const linkAttributes = ({ vNode, attributes, docxDocumentInstance }) => {
  const style = vNode.properties && vNode.properties.style;
  if (!docxDocumentInstance.browserLayout || !style) return attributes;

  const understood = Object.fromEntries(
    Object.entries(style).filter(
      ([key, value]) =>
        Object.hasOwn(linkStyleValues, key) &&
        typeof value === 'string' &&
        linkStyleValues[key](value)
    )
  );
  // A link's color and background are chosen for each other: one without the other can hide the text.
  if (style.color && !understood.color) {
    delete understood.background;
    delete understood['background-color'];
  }
  if (
    understood.color &&
    !understood.background &&
    !understood['background-color'] &&
    isLightColor(fixupColorCode(understood.color)) &&
    isLightColor(attributes.backgroundColor || 'ffffff')
  ) {
    return attributes;
  }
  // The Hyperlink style underlines, so `none` has to be said on the run. The later declaration wins.
  const [, decoration] =
    Object.entries(style).findLast(([key]) => linkDecorationKeys.has(key)) || [];

  const linked = modifiedStyleAttributesBuilder(
    docxDocumentInstance,
    new VNode('a', { style: understood }),
    attributes
  );
  // Without a color the text has the blue of the Hyperlink style.
  if (!linked.color && isDarkOnDark({ color: '0000ff', background: linked.backgroundColor })) {
    linked.color = 'ffffff';
  }
  return {
    ...linked,
    ...(/^none$/i.test(decoration) && { noUnderline: true }),
  };
};

const buildRunOrHyperLink = async (vNode, attributes, docxDocumentInstance) => {
  if (isVNode(vNode) && vNode.tagName === 'a') {
    const relationshipId = docxDocumentInstance.createDocumentRelationships(
      docxDocumentInstance.relationshipFilename,
      hyperlinkType,
      vNode.properties && vNode.properties.href ? vNode.properties.href : ''
    );
    const hyperlinkFragment = fragment({ namespaceAlias: { w: namespaces.w, r: namespaces.r } })
      .ele('@w', 'hyperlink')
      .att('@r', 'id', `rId${relationshipId}`);
    const textAttributes = linkAttributes({ vNode, attributes, docxDocumentInstance });

    if (vNode.children) {
      for (let idx = 0; idx < vNode.children.length; idx++) {
        const childVNode = vNode.children[idx];
        const modifiedAttributes =
          isVNode(childVNode) && childVNode.tagName === 'img'
            ? { ...textAttributes, type: 'picture', description: childVNode.properties.alt }
            : { ...textAttributes };
        modifiedAttributes.hyperlink = true;

        const runFragments = await buildRunOrRuns(
          childVNode,
          modifiedAttributes,
          docxDocumentInstance
        );
        if (Array.isArray(runFragments)) {
          for (let index = 0; index < runFragments.length; index++) {
            const runFragment = runFragments[index];

            hyperlinkFragment.import(runFragment);
          }
        } else {
          hyperlinkFragment.import(runFragments);
        }
      }
    }

    hyperlinkFragment.up();

    return hyperlinkFragment;
  }
  // TODO: need to check if this case can occur somehow
  const modifiedAttributes =
    isVNode(vNode) && vNode.tagName === 'img'
      ? { ...attributes, type: 'picture', description: vNode.properties.alt }
      : attributes;
  const runFragments = await buildRunOrRuns(vNode, modifiedAttributes, docxDocumentInstance);

  return runFragments;
};

const buildNumberingProperties = (levelId, numberingId) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'numPr')
    .ele('@w', 'ilvl')
    .att('@w', 'val', String(levelId))
    .up()
    .ele('@w', 'numId')
    .att('@w', 'val', String(numberingId))
    .up()
    .up();

// Helper function to build list continuation paragraph indentation
// Provides proper indent without showing bullet/number (for issue #145)
const buildListContinuationIndent = ({ level, docxDocumentInstance }) => {
  // Calculate indent: 720 TWIPs = 0.5 inch per level
  // Add extra indent to align with text after bullet (not with bullet itself)
  // A document that names its own level indent has the item's text at
  // (level+1)*levelIndent, which is where a continuation lines up.
  const leftIndent =
    docxDocumentInstance && docxDocumentInstance.listLevelIndentIsSet
      ? (level + 1) * docxDocumentInstance.listLevelIndent
      : (level + 1) * 720 + 360; // Extra 360 TWIPs (0.25 inch) for text alignment
  return fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'ind')
    .att('@w', 'left', String(leftIndent))
    .att('@w', 'hanging', '0')
    .up();
};

// Hanging indent of a checklist item at `level`, matching list numbering
// (numbering.xml uses left=(level+1)*levelIndent, hanging=hangingIndent —
// Word's 720 and 360 unless the document names its own).
const checklistIndentLeft = ({ level, docxDocumentInstance }) =>
  ((level || 0) + 1) * ((docxDocumentInstance && docxDocumentInstance.listLevelIndent) ?? 720);
const checklistHanging = (docxDocumentInstance) =>
  (docxDocumentInstance && docxDocumentInstance.listHangingIndent) ?? 360;

// The checkbox glyph run and the tab that moves the item text to the indent.
const buildChecklistMarkerRuns = ({ checked, fontSize, symbolFont }) => {
  const glyphRunFragment = fragment({ namespaceAlias: { w: namespaces.w } });
  const runPropertiesElement = glyphRunFragment
    .ele('@w', 'r')
    .ele('@w', 'rPr')
    .ele('@w', 'rFonts')
    .att('@w', 'ascii', symbolFont)
    .att('@w', 'hAnsi', symbolFont)
    .att('@w', 'eastAsia', symbolFont)
    .att('@w', 'cs', symbolFont)
    .up();
  if (typeof fontSize === 'number' && fontSize > 0) {
    runPropertiesElement.ele('@w', 'sz').att('@w', 'val', fontSize).up();
  }
  runPropertiesElement
    .up()
    .ele('@w', 't')
    .att('@xml', 'space', 'preserve')
    .txt(checked ? checklistSymbols.checked : checklistSymbols.unchecked);

  const tabRunFragment = fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'r')
    .ele('@w', 'tab')
    .up()
    .up();

  return [glyphRunFragment, tabRunFragment];
};

const buildNumberingInstances = () =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'num')
    .ele('@w', 'abstractNumId')
    .up()
    .up();

const buildSpacing = (lineSpacing, beforeSpacing, afterSpacing, lineRule = 'auto') => {
  const spacingFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'spacing');
  const hasLine = typeof lineSpacing === 'number' && lineSpacing >= 0;

  if (hasLine) {
    spacingFragment.att('@w', 'line', lineSpacing);
  }
  if (typeof beforeSpacing === 'number' && beforeSpacing >= 0) {
    spacingFragment.att('@w', 'before', beforeSpacing);
  }
  if (typeof afterSpacing === 'number' && afterSpacing >= 0) {
    spacingFragment.att('@w', 'after', afterSpacing);
  }

  // "atLeast" only makes sense with an explicit line value.
  spacingFragment
    .att('@w', 'lineRule', hasLine && lineRule === 'atLeast' ? 'atLeast' : 'auto')
    .up();

  return spacingFragment;
};

const buildIndentation = ({ left, right, firstLine }) => {
  const indentationFragment = fragment({
    namespaceAlias: { w: namespaces.w },
  }).ele('@w', 'ind');

  if (left) {
    indentationFragment.att('@w', 'left', left);
  }
  if (right) {
    indentationFragment.att('@w', 'right', right);
  }
  if (firstLine > 0) {
    indentationFragment.att('@w', 'firstLine', firstLine);
  } else if (firstLine < 0) {
    indentationFragment.att('@w', 'hanging', -firstLine);
  }

  indentationFragment.up();

  return indentationFragment;
};

const buildPStyle = (style = 'Normal') =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'pStyle')
    .att('@w', 'val', style)
    .up();

const buildHorizontalAlignment = (horizontalAlignment) => {
  if (horizontalAlignment === 'justify') {
    horizontalAlignment = 'both';
  }
  return fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'jc')
    .att('@w', 'val', horizontalAlignment)
    .up();
};

// Builds <w:pBdr> from { top, left, bottom, right, between } sides of
// { size, spacing, color, stroke }. Without arguments it emits the white
// padding borders used for shaded block paragraphs.
const buildParagraphBorder = (borders = paragraphBordersObject) => {
  const paragraphBorderFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'pBdr'
  );
  const bordersObject = cloneDeep(borders);

  [...paragraphBorderSides, 'between'].forEach((borderName) => {
    if (bordersObject[borderName]) {
      const { size, spacing, color, stroke } = bordersObject[borderName];

      const borderFragment = buildBorder(borderName, size, spacing, color, stroke);
      paragraphBorderFragment.import(borderFragment);
    }
  });

  paragraphBorderFragment.up();

  return paragraphBorderFragment;
};

// ECMA-376 CT_PPrBase + CT_PPr child element sequence (Part 1, §17.3.1.26).
// Like <w:rPr> (see RPR_ELEMENT_ORDER), Word expects <w:pPr> children in this
// order while LibreOffice accepts any order. Elements that are not part of
// CT_PPr (legacy output such as <w:rtl/> or text decoration) sort to the end
// in their original order.
const PPR_ELEMENT_ORDER = [
  'pStyle',
  'keepNext',
  'keepLines',
  'pageBreakBefore',
  'framePr',
  'widowControl',
  'numPr',
  'suppressLineNumbers',
  'pBdr',
  'shd',
  'tabs',
  'suppressAutoHyphens',
  'kinsoku',
  'wordWrap',
  'overflowPunct',
  'topLinePunct',
  'autoSpaceDE',
  'autoSpaceDN',
  'bidi',
  'adjustRightInd',
  'snapToGrid',
  'spacing',
  'ind',
  'contextualSpacing',
  'mirrorIndents',
  'suppressOverlap',
  'jc',
  'textDirection',
  'textAlignment',
  'textboxTightWrap',
  'outlineLvl',
  'divId',
  'cnfStyle',
  'rPr',
  'sectPr',
  'pPrChange',
];
const pprElementSortIndex = (name) => {
  const idx = PPR_ELEMENT_ORDER.indexOf(name);
  return idx === -1 ? PPR_ELEMENT_ORDER.length : idx;
};

const buildParagraphProperties = (attributes, docxDocumentInstance) => {
  const paragraphPropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'pPr'
  );
  // Children are collected first and imported in spec order at the end, so
  // the output order does not depend on the order CSS properties were declared.
  const children = [];
  const addChild = ({ name, childFragment }) => {
    children.push({ name, childFragment, originalIndex: children.length });
  };

  // Add RTL support when direction is rtl
  if (docxDocumentInstance && docxDocumentInstance.direction === 'rtl') {
    addChild({
      name: 'bidi',
      childFragment: fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'bidi')
        .up(),
    });
    addChild({
      name: 'rtl',
      childFragment: fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'rtl')
        .att('@w', 'val', '1')
        .up(),
    });
  }

  if (attributes && attributes.constructor === Object) {
    let paragraphBorders = null;
    const isChecklistParagraph = Boolean(attributes.checklist);
    Object.keys(attributes).forEach((key) => {
      switch (key) {
        case 'checklist':
          // Checklist items are indented like list items, with the checkbox
          // glyph in the hanging indent; later blocks align with the text.
          const checklistLeft = checklistIndentLeft({
            level: attributes.checklist.level,
            docxDocumentInstance,
          });
          if (attributes.isContinuation) {
            addChild({
              name: 'ind',
              childFragment: fragment({ namespaceAlias: { w: namespaces.w } })
                .ele('@w', 'ind')
                .att('@w', 'left', String(checklistLeft))
                .att('@w', 'hanging', '0')
                .up(),
            });
          } else {
            addChild({
              name: 'tabs',
              childFragment: fragment({ namespaceAlias: { w: namespaces.w } })
                .ele('@w', 'tabs')
                .ele('@w', 'tab')
                .att('@w', 'val', 'left')
                .att('@w', 'pos', String(checklistLeft))
                .up()
                .up(),
            });
            addChild({
              name: 'ind',
              childFragment: fragment({ namespaceAlias: { w: namespaces.w } })
                .ele('@w', 'ind')
                .att('@w', 'left', String(checklistLeft))
                .att('@w', 'hanging', String(checklistHanging(docxDocumentInstance)))
                .up(),
            });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.checklist;
          break;
        case 'numbering':
          // Handle continuation paragraphs (issue #145)
          // Continuation paragraphs get indentation instead of numbering
          if (attributes.isContinuation) {
            const indentationFragment = buildListContinuationIndent({
              level: attributes.indentLevel || 0,
              docxDocumentInstance,
            });
            addChild({ name: 'ind', childFragment: indentationFragment });
          } else {
            const { levelId, numberingId } = attributes[key];
            const numberingPropertiesFragment = buildNumberingProperties(levelId, numberingId);
            addChild({ name: 'numPr', childFragment: numberingPropertiesFragment });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.numbering;
          break;
        case 'textAlign':
          const horizontalAlignmentFragment = buildHorizontalAlignment(attributes[key]);
          addChild({ name: 'jc', childFragment: horizontalAlignmentFragment });
          // eslint-disable-next-line no-param-reassign
          delete attributes.textAlign;
          break;
        case 'backgroundColor':
          // Add shading to Paragraph Properties only if display is block
          // Essentially if background color needs to be across the row
          if (attributes.display === 'block') {
            const shadingFragment = buildShading(attributes[key]);
            addChild({ name: 'shd', childFragment: shadingFragment });
            // FIXME: Inner padding in case of shaded paragraphs.
            // CSS borders (below) replace these padding borders side by side.
            paragraphBorders = { ...cloneDeep(paragraphBordersObject), ...paragraphBorders };
            // eslint-disable-next-line no-param-reassign
            delete attributes.backgroundColor;
          }
          break;
        case 'paragraphBorders':
          paragraphBorders = { ...paragraphBorders, ...attributes.paragraphBorders };
          // eslint-disable-next-line no-param-reassign
          delete attributes.paragraphBorders;
          break;
        case 'paragraphMark':
          // The paragraph's own type, on its mark: Word lays the last line off
          // the mark too, and an empty paragraph off nothing else (buildParagraph).
          // In schema order, as a run's are (sortRprChildren): Word drops an out-of-place child.
          addChild({
            name: 'rPr',
            childFragment: sortRprChildren(buildRunProperties(attributes.paragraphMark)),
          });
          delete attributes.paragraphMark;
          break;
        case 'paragraphStyle':
          const pStyleFragment = buildPStyle(attributes.paragraphStyle);
          addChild({ name: 'pStyle', childFragment: pStyleFragment });
          delete attributes.paragraphStyle;
          break;
        case 'indentation':
          // A checklist item's indent comes from its level (see 'checklist').
          if (!isChecklistParagraph) {
            const indentationFragment = buildIndentation(attributes[key]);
            addChild({ name: 'ind', childFragment: indentationFragment });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.indentation;
          break;
        case 'textDecoration':
          const textDecorationFragment = buildTextDecoration(attributes[key]);
          addChild({ name: 'textDecoration', childFragment: textDecorationFragment });
          // we don't delete attributes.textDecoration so that it could be inherited by children nodes.
          break;
        // Note: pageBreakAfter is not handled here — OOXML has no paragraph property for it.
        // It is handled in buildParagraph() as a trailing break run instead.
        case 'pageBreakBefore':
          // eslint-disable-next-line no-case-declarations
          const pageBreakBeforeFragment = fragment({ namespaceAlias: { w: namespaces.w } })
            .ele('@w', 'pageBreakBefore')
            .up();
          addChild({ name: 'pageBreakBefore', childFragment: pageBreakBeforeFragment });
          // eslint-disable-next-line no-param-reassign
          delete attributes.pageBreakBefore;
          break;
      }
    });

    if (paragraphBorders && paragraphBorderSides.some((side) => paragraphBorders[side])) {
      addChild({ name: 'pBdr', childFragment: buildParagraphBorder(paragraphBorders) });
    }

    const spacingFragment = buildSpacing(
      attributes.lineHeight,
      attributes.beforeSpacing,
      attributes.afterSpacing,
      attributes.lineRule
    );
    // eslint-disable-next-line no-param-reassign
    delete attributes.lineHeight;
    // eslint-disable-next-line no-param-reassign
    delete attributes.lineRule;
    // eslint-disable-next-line no-param-reassign
    delete attributes.beforeSpacing;
    // eslint-disable-next-line no-param-reassign
    delete attributes.afterSpacing;

    addChild({ name: 'spacing', childFragment: spacingFragment });
  }

  children
    .sort((a, b) => {
      const slotDiff = pprElementSortIndex(a.name) - pprElementSortIndex(b.name);
      return slotDiff !== 0 ? slotDiff : a.originalIndex - b.originalIndex;
    })
    .forEach(({ childFragment }) => paragraphPropertiesFragment.import(childFragment));
  paragraphPropertiesFragment.up();

  return paragraphPropertiesFragment;
};

const calculateAbsoluteValues = (attribute, originalAttributeInEMU) => {
  if (attribute !== 'auto') {
    if (pixelRegex.test(attribute)) {
      return pixelToEMU(attribute.match(pixelRegex)[1]);
    } else if (percentageRegex.test(attribute)) {
      const percentageValue = attribute.match(percentageRegex)[1];
      return Math.round((percentageValue / 100) * originalAttributeInEMU);
    } else if (pointRegex.test(attribute)) {
      const pointValue = attribute.match(pointRegex)[1];
      return TWIPToEMU(pointToTWIP(pointValue));
    } else if (cmRegex.test(attribute)) {
      const cmValue = attribute.match(cmRegex)[1];
      return TWIPToEMU(cmToTWIP(cmValue));
    } else if (inchRegex.test(attribute)) {
      const inchValue = attribute.match(inchRegex)[1];
      return TWIPToEMU(inchToTWIP(inchValue));
    }
  }
  return originalAttributeInEMU;
};

// A crop side in thousandths of a percent: a quarter cut off is 25000.
const cropUnits = (fraction) => Math.round((fraction || 0) * 100000);

/**
 * Computes the final dimensions for an image in EMU units for DOCX rendering.
 *
 * This function handles multiple scenarios:
 * 1. Images with explicit CSS dimensions (width, height, max-width, max-height)
 * 2. Images with non-dimensional CSS styles (e.g., font-family, color)
 * 3. Images with no CSS styles at all
 * 4. Images that exceed the maximum document width (auto-scaling)
 *
 * The function processes images in this order:
 * 1. Convert dimensions to EMU units
 * 2. Scale down oversized images to fit maximum width
 * 3. Apply CSS dimension styles if present
 * 4. Fallback to scaled original dimensions if no dimensional styles found
 *
 * Note: This function may be called multiple times for the same image during
 * different processing stages (HTML parsing, XML generation) - this is normal
 * and ensures images always have valid dimensions.
 *
 * @param {Object} vNode - Virtual DOM node representing the image element
 * @param {Object} attributes - Image attributes including dimensions and constraints
 * @param {number} attributes.maximumWidth - Maximum allowed width in TWIP units
 * @param {number} attributes.maximumHeight - Maximum allowed height in TWIP units (the page's text height)
 * @param {number} attributes.originalWidth - Original image width in pixels
 * @param {number} attributes.originalHeight - Original image height in pixels
 */
// What the author cut off each side of a picture, as fractions of it
// (`data-crop-*`): Word's crop, written as the picture's <a:srcRect>. A value
// that is not a fraction of the picture crops nothing.
const imageCropOf = (vNode) => {
  const htmlAttributes = (vNode && vNode.properties && vNode.properties.attributes) || {};
  const side = (name) => {
    const value = Number(htmlAttributes[`data-crop-${name}`]);
    return Number.isFinite(value) && value >= 0 && value < 1 ? value : 0;
  };
  const crop = {
    top: side('top'),
    right: side('right'),
    bottom: side('bottom'),
    left: side('left'),
  };
  // Two sides that together take the whole picture (or more) leave nothing to
  // show, so that axis is not cropped. Compared as written (each side is
  // rounded on its own), so 0.6 + 0.399996 cannot write l=60000 r=40000.
  if (cropUnits(crop.left) + cropUnits(crop.right) >= 100000) {
    crop.left = 0;
    crop.right = 0;
  }
  if (cropUnits(crop.top) + cropUnits(crop.bottom) >= 100000) {
    crop.top = 0;
    crop.bottom = 0;
  }
  return crop;
};

// The line around a picture (`data-border-width` in px, `data-border-color`),
// or null for none.
const imageBorderOf = (vNode) => {
  const htmlAttributes = (vNode && vNode.properties && vNode.properties.attributes) || {};
  const width = Number(htmlAttributes['data-border-width']);
  const color = htmlAttributes['data-border-color'];
  return Number.isFinite(width) && width > 0 && color
    ? { width, color: fixupColorCode(String(color)) }
    : null;
};

// Where a picture sits against its text (the document editor's wrap, canvas
// task 4.8): `data-wrap` left or right (Word's Square), behind or front (Behind
// Text, In Front of Text), `data-wrap-gap` px from the text, `data-position`
// text (moving with its line) or page, and `data-x` / `data-y` px from the
// column and its line, or from the page. Null for a picture in line — every
// picture that names none, so nothing written before changes.
const PLACED_WRAPS = ['left', 'right', 'behind', 'front'];

const imagePlacementOf = (vNode) => {
  const htmlAttributes = (vNode && vNode.properties && vNode.properties.attributes) || {};
  const wrap = htmlAttributes['data-wrap'];
  if (!PLACED_WRAPS.includes(wrap)) {
    return null;
  }
  const px = ({ name, fallback }) => {
    const value = Number(htmlAttributes[name]);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    wrap,
    gap: Math.max(0, Math.min(48, px({ name: 'data-wrap-gap', fallback: 12 }))),
    position: htmlAttributes['data-position'] === 'page' ? 'page' : 'text',
    x: px({ name: 'data-x', fallback: 0 }),
    y: px({ name: 'data-y', fallback: 0 }),
  };
};

// The picture's own transparency (`data-transparency`, 0-100), or 0.
const imageTransparencyOf = (vNode) => {
  const htmlAttributes = (vNode && vNode.properties && vNode.properties.attributes) || {};
  const value = Number(htmlAttributes['data-transparency']);
  return Number.isFinite(value) && value > 0 ? Math.min(100, value) : 0;
};

const computeImageDimensions = (vNode, attributes, browserLayout = false) => {
  // Its crop and border ride along to the picture's markup (buildPicture), with where it sits
  // against its text and its transparency. All four are browserLayout features: without it a
  // picture is in line, uncropped, unbordered and opaque, as in 1.23.3.
  const pictureOf = browserLayout ? vNode : null;
  // eslint-disable-next-line no-param-reassign
  attributes.crop = imageCropOf(pictureOf);
  // eslint-disable-next-line no-param-reassign
  attributes.border = imageBorderOf(pictureOf);
  // eslint-disable-next-line no-param-reassign
  attributes.placement = imagePlacementOf(pictureOf);
  // eslint-disable-next-line no-param-reassign
  attributes.transparency = imageTransparencyOf(pictureOf);
  const { maximumWidth, maximumHeight, originalWidth, originalHeight } = attributes;
  const aspectRatio = originalHeight > 0 ? originalWidth / originalHeight : 1;
  // Word lays a picture's line out OUTSIDE the picture (buildEffectExtentFragment),
  // so the picture and its line both sides are what has to fit.
  const borderReachInEMU =
    browserLayout && attributes.border ? 2 * pixelToEMU(attributes.border.width) : 0;
  const maximumWidthInEMU = Math.max(0, TWIPToEMU(maximumWidth) - borderReachInEMU);
  let originalWidthInEMU = pixelToEMU(originalWidth);
  let originalHeightInEMU = pixelToEMU(originalHeight);

  if (originalWidthInEMU > maximumWidthInEMU) {
    originalWidthInEMU = maximumWidthInEMU;
    originalHeightInEMU = Math.round(originalWidthInEMU / aspectRatio);
  }
  let modifiedHeight;
  let modifiedWidth;
  let modifiedMaxHeight;
  let modifiedMaxWidth;

  // Check for HTML width and height attributes first (e.g., from TinyMCE)
  if (vNode?.properties?.attributes) {
    const htmlWidth = vNode.properties.attributes.width;
    const htmlHeight = vNode.properties.attributes.height;

    if (htmlWidth) {
      // HTML attributes without units default to pixels
      const widthWithUnits = hasDimensionUnits(htmlWidth) ? htmlWidth : `${htmlWidth}px`;
      modifiedWidth = calculateAbsoluteValues(widthWithUnits, originalWidthInEMU);
    }
    if (htmlHeight) {
      // HTML attributes without units default to pixels
      const heightWithUnits = hasDimensionUnits(htmlHeight) ? htmlHeight : `${htmlHeight}px`;
      modifiedHeight = calculateAbsoluteValues(heightWithUnits, originalHeightInEMU);
    }

    // If only width or height is specified, maintain aspect ratio
    if (modifiedWidth && !modifiedHeight) {
      modifiedHeight = Math.round(modifiedWidth / aspectRatio);
    } else if (modifiedHeight && !modifiedWidth) {
      modifiedWidth = Math.round(modifiedHeight * aspectRatio);
    }
  }

  if (vNode?.properties?.style) {
    const styleWidth = vNode.properties.style.width;
    const styleHeight = vNode.properties.style.height;
    const styleMaxWidth = vNode.properties.style['max-width'];
    const styleMaxHeight = vNode.properties.style['max-height'];

    // style - width
    if (styleWidth) {
      modifiedWidth = calculateAbsoluteValues(styleWidth, originalWidthInEMU);
      if (styleWidth === 'auto' && styleHeight === 'auto') {
        modifiedHeight = originalHeightInEMU;
      }
    }

    // style - height
    if (styleHeight) {
      modifiedHeight = calculateAbsoluteValues(styleHeight, originalHeightInEMU);

      if (styleHeight !== 'auto') {
        if (percentageRegex.test(styleHeight)) {
          if (!modifiedWidth) {
            modifiedWidth = Math.round(modifiedHeight * aspectRatio);
          }
        }
      } else {
        // eslint-disable-next-line no-lonely-if
        if (modifiedWidth) {
          if (!modifiedHeight) {
            modifiedHeight = Math.round(modifiedWidth / aspectRatio);
          }
        } else {
          modifiedWidth = originalWidthInEMU;
        }
      }
    }

    // style - max width
    if (styleMaxWidth) {
      modifiedMaxWidth = calculateAbsoluteValues(styleMaxWidth, originalWidthInEMU);
      if (modifiedWidth) {
        modifiedWidth = modifiedWidth > modifiedMaxWidth ? modifiedMaxWidth : modifiedWidth;
      } else {
        modifiedWidth = modifiedMaxWidth;
      }
    }

    // style - max height
    if (styleMaxHeight) {
      modifiedMaxHeight = calculateAbsoluteValues(styleMaxHeight, originalHeightInEMU);
      if (modifiedHeight) {
        modifiedHeight = modifiedHeight > modifiedMaxHeight ? modifiedMaxHeight : modifiedHeight;
      } else {
        modifiedHeight = modifiedMaxHeight;
      }
    }
    if (modifiedWidth && !modifiedHeight) {
      modifiedHeight = Math.round(modifiedWidth / aspectRatio);
    } else if (modifiedHeight && !modifiedWidth) {
      modifiedWidth = Math.round(modifiedHeight * aspectRatio);
    }

    // Fallback for images with non-dimensional CSS styles
    // HTML like <img style="font-family: Poppins;" src="..."> creates a style object
    // but contains no width/height properties. The function enters this if block but never
    // sets modifiedWidth/modifiedHeight. Check if dimensions are still undefined after
    // processing styles and use the scaled original dimensions as fallback.
    // BUT: Don't override dimensions that were already set from HTML attributes!
    if (!modifiedWidth || !modifiedHeight) {
      if (!modifiedWidth) {
        modifiedWidth = originalWidthInEMU;
      }
      if (!modifiedHeight) {
        modifiedHeight = originalHeightInEMU;
      }
    }
  } else {
    // No CSS styles - only use original dimensions if HTML attributes didn't set them
    if (!modifiedWidth) {
      modifiedWidth = originalWidthInEMU;
    }
    if (!modifiedHeight) {
      modifiedHeight = originalHeightInEMU;
    }
  }

  // Final safety net: ensure dimensions are never undefined
  // This should rarely trigger after the fixes above, but provides absolute guarantee
  // that image dimensions are always set.
  if (modifiedWidth === undefined || modifiedHeight === undefined) {
    modifiedWidth = originalWidthInEMU;
    modifiedHeight = originalHeightInEMU;
  }

  // Never wider than its box — the page's text width, or the table cell it is
  // in — keeping its proportions; one that fits keeps the size it was given. The cap on the natural size above is
  // replaced by any width the <img> names, so an image an editor sized went
  // past its cell and off the page; the box is held here, last.
  if (browserLayout && maximumWidthInEMU > 0 && modifiedWidth > maximumWidthInEMU) {
    modifiedHeight = Math.round((modifiedHeight * maximumWidthInEMU) / modifiedWidth);
    modifiedWidth = maximumWidthInEMU;
  }
  // Nor taller than the page's text area: an image taller than a page runs
  // off it, in the line it sits in.
  const maximumHeightInEMU = Math.max(0, TWIPToEMU(maximumHeight) - borderReachInEMU);
  if (browserLayout && maximumHeightInEMU > 0 && modifiedHeight > maximumHeightInEMU) {
    modifiedWidth = Math.round((modifiedWidth * maximumHeightInEMU) / modifiedHeight);
    modifiedHeight = maximumHeightInEMU;
  }

  // eslint-disable-next-line no-param-reassign
  attributes.width = modifiedWidth;
  // eslint-disable-next-line no-param-reassign
  attributes.height = modifiedHeight;
};

/**
 * Process an image source and return validated image properties
 * Handles data URLs, URL downloads with caching, and buffer validation
 *
 * @param {Object} docxDocumentInstance - Document instance with cache
 * @param {Object} vNode - Virtual node containing image
 * @param {string} imageSource - Image source URL or data URL
 * @param {string} logContext - Context string for logging (e.g., 'BUILDPARAGRAPH')
 * @returns {Promise<Object|null>} Object with {base64String, imageProperties} or null if invalid
 */
const processImageSource = async (docxDocumentInstance, vNode, imageSource, logContext) => {
  let base64String;

  // Check if this is already a data URL (from cache or previous processing)
  if (imageSource?.startsWith('data:')) {
    // Already processed, extract base64 part
    const parsed = parseDataUrl(imageSource);
    if (!parsed) {
      console.warn(`[${logContext}] Invalid data URL format: ${imageSource}`);
      return null;
    }
    base64String = parsed.base64;
  } else if (isValidUrl(imageSource)) {
    // Use cached download with retry mechanism
    const imageOptions =
      docxDocumentInstance.imageProcessing || defaultDocumentOptions.imageProcessing;
    const base64Uri = await downloadAndCacheImage(docxDocumentInstance, imageSource, imageOptions);

    if (!base64Uri) {
      // Download failed after retries, skip this image
      console.warn(`[${logContext}] Skipping image due to download failure: ${imageSource}`);
      return null;
    }

    // Update vNode to use cached data URL
    vNode.properties.src = base64Uri;

    // Extract base64 part from data URL
    const parsed = parseDataUrl(base64Uri);
    if (!parsed) {
      console.warn(`[${logContext}] Invalid cached data URL: ${base64Uri}`);
      return null;
    }
    base64String = parsed.base64;
  }

  // Validate base64String before creating buffer
  if (!base64String) {
    console.warn(`[${logContext}] No valid base64 string for image: ${imageSource}`);
    return null;
  }

  let imageProperties;
  try {
    const imageBuffer = Buffer.from(decodeURIComponent(base64String), 'base64');

    // Validate buffer before measuring
    if (!imageBuffer || imageBuffer.length === 0) {
      console.warn(`[${logContext}] Empty image buffer for: ${imageSource}`);
      return null;
    }

    imageProperties = measureImage(imageBuffer);
    if (!imageProperties || !imageProperties.width || !imageProperties.height) {
      console.warn(`[${logContext}] Invalid image properties for: ${imageSource}`);
      return null;
    }
  } catch (error) {
    console.warn(`[${logContext}] Failed to get image size for ${imageSource}: ${error.message}`);
    return null;
  }

  return { base64String, imageProperties };
};

// The run formatting a paragraph's mark carries (see buildParagraph).
const paragraphMarkFormatting = [
  'font',
  'fontSize',
  'strong',
  'i',
  'u',
  'strike',
  'color',
  'textDecoration',
];

const buildParagraph = async (vNode, attributes, docxDocumentInstance) => {
  if (isVNode(vNode) && vNode.tagName === 'hr' && layoutOf(docxDocumentInstance).browserLayout) {
    const rule = horizontalRuleParagraph({ vNode, attributes, docxDocumentInstance });
    return buildParagraph(rule.vNode, rule.attributes, docxDocumentInstance);
  }
  const paragraphFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'p');
  const modifiedAttributes = modifiedStyleAttributesBuilder(
    docxDocumentInstance,
    vNode,
    attributes,
    {
      isParagraph: true,
    }
  );
  // Checklist item (see buildList): strike the text of checked items marked
  // data-strike, and start the first paragraph of the item with the checkbox.
  const checklistItem = attributes && attributes.checklist ? attributes.checklist : null;
  if (checklistItem && checklistItem.strike) {
    modifiedAttributes.strike = true;
  }
  const checklistMarkerRuns =
    checklistItem && !attributes.isContinuation
      ? buildChecklistMarkerRuns({
          checked: checklistItem.checked,
          fontSize: modifiedAttributes.fontSize,
          symbolFont: docxDocumentInstance
            ? docxDocumentInstance.symbolFont.checkbox
            : defaultSymbolFont.checkbox,
        })
      : [];
  if (checklistMarkerRuns.length && docxDocumentInstance) {
    docxDocumentInstance.registerSymbolFont({ kind: 'checkbox' });
  }
  // A paragraph that names its own font or size puts them on its mark too.
  // Word lays a paragraph's last line off the tallest of its runs AND its mark,
  // and an empty paragraph off its mark alone; a mark left to the style takes
  // the style's size (Heading 1's is 24pt), which made a 22.5pt heading's line
  // taller in Word than in the HTML it came from.
  // The mark takes the rest of the paragraph's run formatting with them, as a
  // mark typed in Word does.
  // A browserLayout feature: 1.23.3 left every mark to the paragraph style.
  const ownStyle = (isVNode(vNode) && vNode.properties && vNode.properties.style) || {};
  if (
    layoutOf(docxDocumentInstance).browserLayout &&
    (ownStyle['font-family'] || ownStyle['font-size'])
  ) {
    const paragraphMark = {};
    paragraphMarkFormatting.forEach((key) => {
      if (modifiedAttributes[key] !== undefined) {
        paragraphMark[key] = modifiedAttributes[key];
      }
    });
    modifiedAttributes.paragraphMark = paragraphMark;
  }
  // IMAGE SPACING FIX: Ensure proper spacing for paragraphs containing images
  // Images in paragraphs need specific spacing attributes to render correctly in DOCX
  if (isVNode(vNode) && vNode.children && vNode.children.some((child) => child.tagName === 'img')) {
    modifiedAttributes.lineHeight = modifiedAttributes.lineHeight || 240;
    modifiedAttributes.beforeSpacing = modifiedAttributes.beforeSpacing || 0;
    modifiedAttributes.afterSpacing = modifiedAttributes.afterSpacing || 0;
  }

  const paragraphPropertiesFragment = buildParagraphProperties(
    modifiedAttributes,
    docxDocumentInstance
  );
  paragraphFragment.import(paragraphPropertiesFragment);
  checklistMarkerRuns.forEach((markerRunFragment) => paragraphFragment.import(markerRunFragment));
  // <math> children are MathML, not paragraph content: equations take the single-node
  // path below, which hands the whole element to buildRunOrRuns -> buildMath.
  if (isVNode(vNode) && vNodeHasChildren(vNode) && !isEquation(vNode, docxDocumentInstance)) {
    if (
      [
        'span',
        'strong',
        'b',
        'em',
        'i',
        'u',
        'ins',
        'strike',
        'del',
        's',
        'sub',
        'sup',
        'mark',
        'a',
        'code',
        'pre',
      ].includes(vNode.tagName)
    ) {
      const runOrHyperlinkFragments = await buildRunOrHyperLink(
        vNode,
        modifiedAttributes,
        docxDocumentInstance
      );
      if (Array.isArray(runOrHyperlinkFragments)) {
        for (
          let iteratorIndex = 0;
          iteratorIndex < runOrHyperlinkFragments.length;
          iteratorIndex++
        ) {
          const runOrHyperlinkFragment = runOrHyperlinkFragments[iteratorIndex];

          paragraphFragment.import(runOrHyperlinkFragment);
        }
      } else {
        paragraphFragment.import(runOrHyperlinkFragments);
      }
    } else if (vNode.tagName === 'blockquote') {
      const runFragmentOrFragments = await buildRun(
        vNode,
        // 1.23.3 left the quote's own styles out of its text.
        layoutOf(docxDocumentInstance).browserLayout ? modifiedAttributes : attributes,
        docxDocumentInstance
      );
      if (Array.isArray(runFragmentOrFragments)) {
        for (let index = 0; index < runFragmentOrFragments.length; index++) {
          paragraphFragment.import(runFragmentOrFragments[index]);
        }
      } else {
        paragraphFragment.import(runFragmentOrFragments);
      }
    } else if (vNode.children) {
      for (let index = 0; index < vNode.children.length; index++) {
        const childVNode = vNode.children[index];
        if (childVNode.tagName === 'img') {
          const imageSource = childVNode.properties.src;
          const result = await processImageSource(
            docxDocumentInstance,
            childVNode,
            imageSource,
            'BUILDPARAGRAPH'
          );

          if (!result) {
            continue;
          }

          const { imageProperties } = result;
          modifiedAttributes.maximumWidth =
            modifiedAttributes.maximumWidth || docxDocumentInstance.availableDocumentSpace;
          modifiedAttributes.maximumHeight =
            modifiedAttributes.maximumHeight || docxDocumentInstance.availableDocumentHeight;
          modifiedAttributes.originalWidth = imageProperties.width;
          modifiedAttributes.originalHeight = imageProperties.height;

          computeImageDimensions(
            childVNode,
            modifiedAttributes,
            docxDocumentInstance.browserLayout
          );
        }
        const runOrHyperlinkFragments = await buildRunOrHyperLink(
          childVNode,
          isVNode(childVNode) && childVNode.tagName === 'img'
            ? { ...modifiedAttributes, type: 'picture', description: childVNode.properties.alt }
            : modifiedAttributes,
          docxDocumentInstance
        );
        if (Array.isArray(runOrHyperlinkFragments)) {
          for (
            let iteratorIndex = 0;
            iteratorIndex < runOrHyperlinkFragments.length;
            iteratorIndex++
          ) {
            const runOrHyperlinkFragment = runOrHyperlinkFragments[iteratorIndex];

            paragraphFragment.import(runOrHyperlinkFragment);
          }
        } else {
          paragraphFragment.import(runOrHyperlinkFragments);
        }
      }
    }
  } else {
    // In case paragraphs has to be rendered where vText is present. Eg. table-cell
    // Or in case the vNode is something like img
    if (isVNode(vNode) && vNode.tagName === 'img') {
      const imageSource = vNode.properties.src;
      const result = await processImageSource(
        docxDocumentInstance,
        vNode,
        imageSource,
        'BUILDPARAGRAPH-VNODE'
      );

      if (!result) {
        paragraphFragment.up();
        return paragraphFragment;
      }

      const { imageProperties } = result;
      modifiedAttributes.maximumWidth =
        modifiedAttributes.maximumWidth || docxDocumentInstance.availableDocumentSpace;
      modifiedAttributes.maximumHeight =
        modifiedAttributes.maximumHeight || docxDocumentInstance.availableDocumentHeight;
      modifiedAttributes.originalWidth = imageProperties.width;
      modifiedAttributes.originalHeight = imageProperties.height;

      computeImageDimensions(vNode, modifiedAttributes, docxDocumentInstance.browserLayout);
    }
    const runFragments = await buildRunOrRuns(vNode, modifiedAttributes, docxDocumentInstance);
    if (Array.isArray(runFragments)) {
      for (let index = 0; index < runFragments.length; index++) {
        const runFragment = runFragments[index];

        paragraphFragment.import(runFragment);
      }
    } else {
      paragraphFragment.import(runFragments);
    }
  }
  if (modifiedAttributes.pageBreakAfter) {
    const pageBreakRunFragment = fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'r')
      .ele('@w', 'br')
      .att('@w', 'type', 'page')
      .up()
      .up();
    paragraphFragment.import(pageBreakRunFragment);
    delete modifiedAttributes.pageBreakAfter;
  }
  paragraphFragment.up();

  return paragraphFragment;
};

const buildGridSpanFragment = (spanValue) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'gridSpan')
    .att('@w', 'val', spanValue)
    .up();

const buildTableCellSpacing = (cellSpacing = 0) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'tblCellSpacing')
    .att('@w', 'w', cellSpacing)
    .att('@w', 'type', 'dxa')
    .up();

const buildTableCellBorders = (tableCellBorder) => {
  const tableCellBordersFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tcBorders'
  );

  const { colors, strokes, ...borders } = tableCellBorder;
  Object.keys(borders).forEach((border) => {
    if (tableCellBorder[border]) {
      const borderFragment = buildBorder(
        border,
        tableCellBorder[border],
        0,
        colors[border],
        strokes[border]
      );
      tableCellBordersFragment.import(borderFragment);
    }
  });

  tableCellBordersFragment.up();

  return tableCellBordersFragment;
};

// Undefined when the width is not a length (auto, 2em).
const buildTableCellWidth = (tableCellWidth, parentWidth) => {
  // A number is already TWIPs: a fixed-layout cell's own columns.
  const width =
    typeof tableCellWidth === 'number'
      ? String(Math.round(tableCellWidth))
      : fixupColumnWidth(tableCellWidth, parentWidth);
  return Number.isFinite(Number(width))
    ? fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'tcW')
        .att('@w', 'w', width)
        .att('@w', 'type', 'dxa')
        .up()
    : undefined;
};

const buildCellMargin = (side, margin) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', side)
    .att('@w', 'type', 'dxa')
    .att('@w', 'w', String(margin))
    .up();

// Only the sides the HTML actually declared are written, because <w:tcMar>
// overrides the table's <w:tblCellMar> side by side: an omitted side keeps the
// table default, while an explicit 0 is how a caller cancels it.
const buildTableCellMarginFragment = (cellMargin) => {
  const tableCellMarginFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tcMar'
  );
  // <w:tcMar> children are themselves an ordered sequence: top, left (start),
  // bottom, right (end).
  ['top', 'left', 'bottom', 'right'].forEach((side) => {
    if (typeof cellMargin[side] === 'number') {
      tableCellMarginFragment.import(buildCellMargin(side, cellMargin[side]));
    }
  });

  return tableCellMarginFragment.up();
};

// ECMA-376 CT_TcPr child element sequence (§17.4.70). Word reads the children
// as an ordered sequence and drops whatever is out of place.
const TCPR_ELEMENT_ORDER = [
  'cnfStyle',
  'tcW',
  'gridSpan',
  'hMerge',
  'vMerge',
  'tcBorders',
  'shd',
  'noWrap',
  'tcMar',
  'textDirection',
  'tcFitText',
  'vAlign',
  'hideMark',
];

const buildTableCellProperties = (attributes, parentWidth) => {
  const tableCellPropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tcPr'
  );
  const childFragments = [];
  if (attributes && attributes.constructor === Object) {
    Object.keys(attributes).forEach((key) => {
      switch (key) {
        case 'cellMargin':
          const cellMarginFragment = buildTableCellMarginFragment(attributes[key]);
          childFragments.push({ name: 'tcMar', fragment: cellMarginFragment });
          // Dropped from the attributes so the cell's own padding does not
          // travel down into a nested table's cells.
          // eslint-disable-next-line no-param-reassign
          delete attributes.cellMargin;
          break;
        case 'backgroundColor':
          const shadingFragment = buildShading(attributes[key]);
          childFragments.push({ name: 'shd', fragment: shadingFragment });
          // eslint-disable-next-line no-param-reassign
          delete attributes.backgroundColor;
          break;
        case 'verticalAlign':
          const verticalAlignmentFragment = buildVerticalAlignment(attributes[key]);
          childFragments.push({ name: 'vAlign', fragment: verticalAlignmentFragment });
          // eslint-disable-next-line no-param-reassign
          delete attributes.verticalAlign;
          break;
        case 'colSpan':
          const gridSpanFragment = buildGridSpanFragment(attributes[key]);
          childFragments.push({ name: 'gridSpan', fragment: gridSpanFragment });
          // eslint-disable-next-line no-param-reassign
          delete attributes.colSpan;
          break;
        case 'tableCellBorder':
          const { top, left, bottom, right } = attributes[key];
          if (top || bottom || left || right) {
            const tableCellBorderFragment = buildTableCellBorders(attributes[key]);
            childFragments.push({ name: 'tcBorders', fragment: tableCellBorderFragment });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableCellBorder;
          break;
        case 'rowSpan':
          const verticalMergeFragment = buildVerticalMerge(attributes[key]);
          childFragments.push({ name: 'vMerge', fragment: verticalMergeFragment });

          delete attributes.rowSpan;
          break;
        case 'width':
          const widthFragment = buildTableCellWidth(attributes[key], parentWidth);
          if (widthFragment) {
            childFragments.push({ name: 'tcW', fragment: widthFragment });
          }
          delete attributes.width;
          break;
      }
    });
  }

  // Word reads <w:tcPr> as an ordered sequence (<w:tcW> before <w:gridSpan>,
  // <w:tcMar> between <w:shd> and <w:vAlign>), so it is always put in spec order.
  return buildOrderedProperties({
    propertiesFragment: tableCellPropertiesFragment,
    childFragments,
    elementOrder: TCPR_ELEMENT_ORDER,
    sorted: true,
  });
};

/**
 *
 * @param {*} vNode Denotes the xml node
 * @param {obj} attributes Specifies attributes of the node
 * @param {obj} tableBorderOptions Denotes the tableBorderOptions given. Defaults to {}
 * @param {string} rowIndexEquivalent Denotes the row in which table cell is present
 * @param {string} columnIndexEquivalent Denotes the column in which table cell is present
 */
const fixupTableCellBorder = (
  vNode,
  attributes,
  tableBorderOptions = {},
  rowIndexEquivalent,
  columnIndexEquivalent,
  exactPixelBorders = false
) => {
  const { color } = tableBorderOptions;
  const tableCellStyles = vNode.properties.style || {};
  // assign the properties if tableCellBorder is not present in attributes
  if (!attributes.tableCellBorder) {
    attributes.tableCellBorder = { strokes: {}, colors: {} };
  }
  const tableCellStyleKeys = Object.keys(tableCellStyles);

  const rowIndexEquivalentFirst = rowIndexEquivalent.indexOf('first');
  const rowIndexEquivalentLast = rowIndexEquivalent.indexOf('last');
  // here we are checking if the row is the first row in the table
  // we adjust the top border of the cell
  if (rowIndexEquivalentFirst !== -1) {
    const indexOfBorder = tableCellStyleKeys.lastIndexOf('border');
    const indexOfBorderTop = tableCellStyleKeys.lastIndexOf('border-top');
    const indexOfBorderTopWidth = tableCellStyleKeys.lastIndexOf('border-top-width');
    const indexOfBorderTopStyle = tableCellStyleKeys.lastIndexOf('border-top-style');
    const indexOfBorderTopColor = tableCellStyleKeys.lastIndexOf('border-top-color');
    // used to store the lastIndexes of properties if present
    // in html, properties order matter hence we need to see the order in
    // which properties have arrived.
    // based on the indices, we sort in ascending order
    // then apply the properties accordingly.
    const indexes = [];

    // if border style is given and it has hidden value
    // then no matter what are the properties of the cell border styles
    // those will be overwritten and we wont have the outer border
    if (indexOfBorderTopStyle !== -1 && tableCellStyles['border-top-style'] === 'hidden') {
      attributes.tableCellBorder.top = 0;
      attributes.tableCellBorder.strokes.top = 'hidden';
    } else {
      if (indexOfBorder !== -1) {
        indexes.push({
          index: indexOfBorder,
          type: 'border',
        });
      }
      if (indexOfBorderTop !== -1) {
        indexes.push({
          index: indexOfBorderTop,
          type: 'border-top',
        });
      }
      if (indexOfBorderTopWidth !== -1) {
        indexes.push({
          index: indexOfBorderTopWidth,
          type: 'border-top-width',
        });
      }
      if (indexOfBorderTopColor !== -1) {
        indexes.push({
          index: indexOfBorderTopColor,
          type: 'border-top-color',
        });
      }
      if (indexOfBorderTopStyle !== -1) {
        indexes.push({
          index: indexOfBorderTopStyle,
          type: 'border-top-style',
        });
      }
      indexes.sort((a, b) => a.index - b.index);

      let borderSize = attributes.tableCellBorder.top;
      let borderColor = attributes.tableCellBorder.colors.top;
      let borderStrike = attributes.tableCellBorder.strokes.top;

      for (let idxItem = 0; idxItem < indexes.length; idxItem++) {
        if (indexes[idxItem].type === 'border' || indexes[idxItem].type === 'border-top') {
          [borderSize, borderStrike, borderColor] = cssBorderParser(
            tableCellStyles[indexes[idxItem].type],
            tableBorderOptions,
            exactPixelBorders
          );
        } else if (indexes[idxItem].type === 'border-top-width') {
          borderSize = borderSizeParser(tableCellStyles[indexes[idxItem].type], exactPixelBorders);
        } else if (indexes[idxItem].type === 'border-top-color') {
          borderColor = fixupColorCode(tableCellStyles[indexes[idxItem].type]);
        } else {
          borderStrike = borderStyleParser(tableCellStyles[indexes[idxItem].type]);
        }
      }

      // if there was no top attribute given to tableBorder or
      // current cell styles borderSize is greater than the table one
      // update the border styles
      if (!attributes.tableBorder.top || borderSize > attributes.tableBorder.top) {
        attributes.tableCellBorder.top = borderSize;
        attributes.tableCellBorder.strokes.top = borderStrike;
        attributes.tableCellBorder.colors.top = borderColor;
      }
    }
  }

  // here we are checking if the row is the last row in the table
  // we adjust the bottom border of the cell
  if (rowIndexEquivalentLast !== -1) {
    const indexOfBorder = tableCellStyleKeys.lastIndexOf('border');
    const indexOfBorderBottom = tableCellStyleKeys.lastIndexOf('border-bottom');
    const indexOfBorderBottomWidth = tableCellStyleKeys.lastIndexOf('border-bottom-width');
    const indexOfBorderBottomStyle = tableCellStyleKeys.lastIndexOf('border-bottom-style');
    const indexOfBorderBottomColor = tableCellStyleKeys.lastIndexOf('border-bottom-color');
    // used to store the lastIndexes of properties if present
    // in html, properties order matter hence we need to see the order in
    // which properties have arrived.
    // based on the indices, we sort in ascending order
    // then apply the properties accordingly.
    const indexes = [];

    // if border style is given and it has hidden value
    // then no matter what are the properties of the cell border styles
    // those will be overwritten and we wont have the outer border
    if (indexOfBorderBottomStyle !== -1 && tableCellStyles['border-bottom-style'] === 'hidden') {
      attributes.tableCellBorder.bottom = 0;
      attributes.tableCellBorder.strokes.bottom = 'hidden';
    } else {
      if (indexOfBorder !== -1) {
        indexes.push({
          index: indexOfBorder,
          type: 'border',
        });
      }
      if (indexOfBorderBottom !== -1) {
        indexes.push({
          index: indexOfBorderBottom,
          type: 'border-bottom',
        });
      }
      if (indexOfBorderBottomWidth !== -1) {
        indexes.push({
          index: indexOfBorderBottomWidth,
          type: 'border-bottom-width',
        });
      }
      if (indexOfBorderBottomColor !== -1) {
        indexes.push({
          index: indexOfBorderBottomColor,
          type: 'border-bottom-color',
        });
      }
      if (indexOfBorderBottomStyle !== -1) {
        indexes.push({
          index: indexOfBorderBottomStyle,
          type: 'border-bottom-style',
        });
      }
      indexes.sort((a, b) => a.index - b.index);

      let borderSize = attributes.tableCellBorder.bottom;
      let borderColor = attributes.tableCellBorder.colors.bottom;
      let borderStrike = attributes.tableCellBorder.strokes.bottom;

      for (let idxItem = 0; idxItem < indexes.length; idxItem++) {
        if (indexes[idxItem].type === 'border' || indexes[idxItem].type === 'border-bottom') {
          [borderSize, borderStrike, borderColor] = cssBorderParser(
            tableCellStyles[indexes[idxItem].type],
            tableBorderOptions,
            exactPixelBorders
          );
        } else if (indexes[idxItem].type === 'border-bottom-width') {
          borderSize = borderSizeParser(tableCellStyles[indexes[idxItem].type], exactPixelBorders);
        } else if (indexes[idxItem].type === 'border-bottom-color') {
          borderColor = fixupColorCode(tableCellStyles[indexes[idxItem].type]);
        } else {
          borderStrike = borderStyleParser(tableCellStyles[indexes[idxItem].type]);
        }
      }

      // if there was no bottom attribute given to tableBorder or
      // current cell styles borderSize is greater than the table one
      // update the border styles
      if (!attributes.tableBorder.bottom || borderSize > attributes.tableBorder.bottom) {
        attributes.tableCellBorder.bottom = borderSize;
        attributes.tableCellBorder.strokes.bottom = borderStrike;
        attributes.tableCellBorder.colors.bottom = borderColor;
      }
    }
  }

  const columnIndexEquivalentFirst = columnIndexEquivalent.indexOf('first');
  const columnIndexEquivalentLast = columnIndexEquivalent.indexOf('last');

  // here we are checking if the column is the first column in the table
  // we adjust the left border of the cell
  if (columnIndexEquivalentFirst !== -1) {
    const indexOfBorder = tableCellStyleKeys.lastIndexOf('border');
    const indexOfBorderLeft = tableCellStyleKeys.lastIndexOf('border-left');
    const indexOfBorderLeftWidth = tableCellStyleKeys.lastIndexOf('border-left-width');
    const indexOfBorderLeftStyle = tableCellStyleKeys.lastIndexOf('border-left-style');
    const indexOfBorderLeftColor = tableCellStyleKeys.lastIndexOf('border-left-color');
    // used to store the lastIndexes of properties if present
    // in html, properties order matter hence we need to see the order in
    // which properties have arrived.
    // based on the indices, we sort in ascending order
    // then apply the properties accordingly.
    const indexes = [];

    // if border style is given and it has hidden value
    // then no matter what are the properties of the cell border styles
    // those will be overwritten and we wont have the outer border
    if (indexOfBorderLeftStyle !== -1 && tableCellStyles['border-left-style'] === 'hidden') {
      attributes.tableCellBorder.left = 0;
      attributes.tableCellBorder.strokes.left = 'hidden';
    } else {
      if (indexOfBorder !== -1) {
        indexes.push({
          index: indexOfBorder,
          type: 'border',
        });
      }
      if (indexOfBorderLeft !== -1) {
        indexes.push({
          index: indexOfBorderLeft,
          type: 'border-left',
        });
      }
      if (indexOfBorderLeftWidth !== -1) {
        indexes.push({
          index: indexOfBorderLeftWidth,
          type: 'border-left-width',
        });
      }
      if (indexOfBorderLeftColor !== -1) {
        indexes.push({
          index: indexOfBorderLeftColor,
          type: 'border-left-color',
        });
      }
      if (indexOfBorderLeftStyle !== -1) {
        indexes.push({
          index: indexOfBorderLeftStyle,
          type: 'border-left-style',
        });
      }
      indexes.sort((a, b) => a.index - b.index);
      let borderSize = attributes.tableCellBorder.left;
      let borderColor = attributes.tableCellBorder.colors.left;
      let borderStrike = attributes.tableCellBorder.strokes.left;

      for (let idxItem = 0; idxItem < indexes.length; idxItem++) {
        if (indexes[idxItem].type === 'border' || indexes[idxItem].type === 'border-left') {
          [borderSize, borderStrike, borderColor] = cssBorderParser(
            tableCellStyles[indexes[idxItem].type],
            tableBorderOptions,
            exactPixelBorders
          );
        } else if (indexes[idxItem].type === 'border-left-width') {
          borderSize = borderSizeParser(tableCellStyles[indexes[idxItem].type], exactPixelBorders);
        } else if (indexes[idxItem].type === 'border-left-color') {
          borderColor = fixupColorCode(tableCellStyles[indexes[idxItem].type]);
        } else {
          borderStrike = borderStyleParser(tableCellStyles[indexes[idxItem].type]);
        }
      }

      // if there was no left attribute given to tableBorder or
      // current cell styles borderSize is greater than the table one
      // update the border styles
      if (!attributes.tableBorder.left || borderSize > attributes.tableBorder.left) {
        attributes.tableCellBorder.left = borderSize;
        attributes.tableCellBorder.strokes.left = borderStrike;
        attributes.tableCellBorder.colors.left = borderColor;
      }
    }
  }

  if (columnIndexEquivalentLast !== -1) {
    const indexOfBorder = tableCellStyleKeys.lastIndexOf('border');
    const indexOfBorderRight = tableCellStyleKeys.lastIndexOf('border-right');
    const indexOfBorderRightWidth = tableCellStyleKeys.lastIndexOf('border-right-width');
    const indexOfBorderRightStyle = tableCellStyleKeys.lastIndexOf('border-right-style');
    const indexOfBorderRightColor = tableCellStyleKeys.lastIndexOf('border-right-color');
    // used to store the lastIndexes of properties if present
    // in html, properties order matter hence we need to see the order in
    // which properties have arrived.
    // based on the indices, we sort in ascending order
    // then apply the properties accordingly.
    const indexes = [];

    // if border style is given and it has hidden value
    // then no matter what are the properties of the cell border styles
    // those will be overwritten and we wont have the outer border
    if (indexOfBorderRightStyle !== -1 && tableCellStyles['border-right-style'] === 'hidden') {
      attributes.tableCellBorder.right = 0;
      attributes.tableCellBorder.strokes.right = 'hidden';
    } else {
      if (indexOfBorder !== -1) {
        indexes.push({
          index: indexOfBorder,
          type: 'border',
        });
      }
      if (indexOfBorderRight !== -1) {
        indexes.push({
          index: indexOfBorderRight,
          type: 'border-right',
        });
      }
      if (indexOfBorderRightWidth !== -1) {
        indexes.push({
          index: indexOfBorderRightWidth,
          type: 'border-right-width',
        });
      }
      if (indexOfBorderRightColor !== -1) {
        indexes.push({
          index: indexOfBorderRightColor,
          type: 'border-right-color',
        });
      }
      if (indexOfBorderRightStyle !== -1) {
        indexes.push({
          index: indexOfBorderRightStyle,
          type: 'border-right-style',
        });
      }
      indexes.sort((a, b) => a.index - b.index);

      let borderSize = attributes.tableCellBorder.right;
      let borderColor = attributes.tableCellBorder.colors.right;
      let borderStrike = attributes.tableCellBorder.strokes.right;

      for (let idxItem = 0; idxItem < indexes.length; idxItem++) {
        if (indexes[idxItem].type === 'border' || indexes[idxItem].type === 'border-right') {
          [borderSize, borderStrike, borderColor] = cssBorderParser(
            tableCellStyles[indexes[idxItem].type],
            tableBorderOptions,
            exactPixelBorders
          );
        } else if (indexes[idxItem].type === 'border-right-width') {
          borderSize = borderSizeParser(tableCellStyles[indexes[idxItem].type], exactPixelBorders);
        } else if (indexes[idxItem].type === 'border-right-color') {
          borderColor = fixupColorCode(tableCellStyles[indexes[idxItem].type]);
        } else {
          borderStrike = borderStyleParser(tableCellStyles[indexes[idxItem].type]);
        }
      }

      // if there was no right attribute given to tableBorder or
      // current cell styles borderSize is greater than the table one
      // update the border styles
      if (!attributes.tableBorder.right || borderSize > attributes.tableBorder.right) {
        attributes.tableCellBorder.right = borderSize;
        attributes.tableCellBorder.strokes.right = borderStrike;
        attributes.tableCellBorder.colors.right = borderColor;
      }
    }
  }

  // for columnIndexEquivalentFirst, we have already processed left attributes
  // for columnIndexEquivalentLast, we have already processed right attributes
  // for rowIndexEquivalentFirst, we have already processed top attributes
  // for rowIndexEquivalentLast, we have already processed bottom attributes
  for (const tableCellStyle of tableCellStyleKeys) {
    if (tableCellStyle === 'border') {
      if (tableCellStyles[tableCellStyle] === 'none' || tableCellStyles[tableCellStyle] === 0) {
        const strokes = { ...setUpDirectionalBorderStroke('none') };
        const colors = { ...setUpDirectionalBorderColor(color) };

        // if we are at the first row, we already preprocessed the values
        // there is no need to reprocess them
        if (rowIndexEquivalentFirst !== -1) {
          delete strokes.top;
          delete colors.top;
        }

        // if we are at the last row, we already preprocessed the values
        // there is no need to reprocess them
        if (rowIndexEquivalentLast !== -1) {
          delete strokes.bottom;
          delete colors.bottom;
        }

        // if we are at the first column, we already preprocessed the values
        // there is no need to reprocess them
        if (columnIndexEquivalentFirst !== -1) {
          delete strokes.left;
          delete colors.left;
        }

        // if we are at the last column, we already preprocessed the values
        // there is no need to reprocess them
        if (columnIndexEquivalentLast !== -1) {
          delete strokes.right;
          delete colors.right;
        }
        attributes.tableCellBorder = {
          strokes: { ...attributes.tableCellBorder.strokes, ...strokes },
          colors: { ...attributes.tableCellBorder.colors, ...colors },
        };
      } else {
        // eslint-disable-next-line no-use-before-define
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          tableCellStyles[tableCellStyle],
          tableBorderOptions,
          exactPixelBorders
        );

        const strokes = { ...setUpDirectionalBorderStroke(borderStroke) };
        const colors = { ...setUpDirectionalBorderColor(borderColor) };

        // if we are at the first row, we already preprocessed the values
        // there is no need to reprocess them
        if (rowIndexEquivalentFirst !== -1) {
          delete strokes.top;
          delete colors.top;
        }

        // if we are at the last row, we already preprocessed the values
        // there is no need to reprocess them
        if (rowIndexEquivalentLast !== -1) {
          delete strokes.bottom;
          delete colors.bottom;
        }

        // if we are at the first column, we already preprocessed the values
        // there is no need to reprocess them
        if (columnIndexEquivalentFirst !== -1) {
          delete strokes.left;
          delete colors.left;
        }

        // if we are at the last column, we already preprocessed the values
        // there is no need to reprocess them
        if (columnIndexEquivalentLast !== -1) {
          delete strokes.right;
          delete colors.right;
        }

        const top =
          rowIndexEquivalentFirst === -1 ? borderSize : attributes.tableCellBorder.top || 0;
        const bottom =
          rowIndexEquivalentLast === -1 ? borderSize : attributes.tableCellBorder.bottom || 0;
        const left =
          columnIndexEquivalentFirst === -1 ? borderSize : attributes.tableCellBorder.left || 0;
        const right =
          columnIndexEquivalentLast === -1 ? borderSize : attributes.tableCellBorder.right || 0;

        attributes.tableCellBorder = {
          top,
          bottom,
          left,
          right,
          colors: {
            ...attributes.tableCellBorder.colors,
            ...colors,
          },
          strokes: {
            ...attributes.tableCellBorder.strokes,
            ...strokes,
          },
        };
      }
    } else if (tableCellStyle === 'border-top') {
      // already processed
      if (rowIndexEquivalentFirst !== -1) continue;
      // checking both 0 and '0'
      if (tableCellStyles[tableCellStyle] === '0') {
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          top: 0,
        };
      } else {
        // eslint-disable-next-line no-use-before-define
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          tableCellStyles[tableCellStyle],
          tableBorderOptions,
          exactPixelBorders
        );
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          top: borderSize,
          colors: { ...attributes.tableCellBorder.colors, top: borderColor },
          strokes: { ...attributes.tableCellBorder.strokes, top: borderStroke },
        };
      }
    } else if (tableCellStyle === 'border-bottom') {
      // already processed
      if (rowIndexEquivalentLast !== -1) continue;
      // checking for both 0 and '0'
      if (tableCellStyles[tableCellStyle] == '0') {
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          bottom: 0,
        };
      } else {
        // eslint-disable-next-line no-use-before-define
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          tableCellStyles[tableCellStyle],
          tableBorderOptions,
          exactPixelBorders
        );
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          bottom: borderSize,
          colors: { ...attributes.tableCellBorder.colors, bottom: borderColor },
          strokes: { ...attributes.tableCellBorder.strokes, bottom: borderStroke },
        };
      }
    } else if (tableCellStyle === 'border-left') {
      // already processed
      if (columnIndexEquivalentFirst !== -1) continue;
      // checking for both 0 and '0'
      if (tableCellStyles[tableCellStyle] == '0') {
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          left: 0,
        };
      } else {
        // eslint-disable-next-line no-use-before-define
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          tableCellStyles[tableCellStyle],
          tableBorderOptions,
          exactPixelBorders
        );
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          left: borderSize,
          colors: { ...attributes.tableCellBorder.colors, left: borderColor },
          strokes: { ...attributes.tableCellBorder.strokes, left: borderStroke },
        };
      }
    } else if (tableCellStyle === 'border-right') {
      // already processed
      if (columnIndexEquivalentLast !== -1) continue;

      // checking for both 0 and '0'
      if (tableCellStyles[tableCellStyle] == '0') {
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          right: 0,
        };
      } else {
        // eslint-disable-next-line no-use-before-define
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          tableCellStyles[tableCellStyle],
          tableBorderOptions,
          exactPixelBorders
        );
        attributes.tableCellBorder = {
          ...attributes.tableCellBorder,
          right: borderSize,
          colors: { ...attributes.tableCellBorder.colors, right: borderColor },
          strokes: { ...attributes.tableCellBorder.strokes, right: borderStroke },
        };
      }
    } else if (tableCellStyle === 'border-color') {
      const colors = { ...setUpDirectionalBorderColor(tableCellStyles[tableCellStyle]) };
      if (rowIndexEquivalentFirst !== -1) {
        delete colors.top;
      }
      if (rowIndexEquivalentLast !== -1) {
        delete colors.bottom;
      }
      if (columnIndexEquivalentFirst !== -1) {
        delete colors.left;
      }
      if (columnIndexEquivalentLast !== -1) {
        delete colors.right;
      }
      attributes.tableCellBorder.colors = { ...attributes.tableCellBorder.colors, ...colors };
    } else if (tableCellStyle === 'border-left-color') {
      // processed already
      if (columnIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.colors = {
        ...attributes.tableCellBorder.colors,
        left: fixupColorCode(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-right-color') {
      // processed already
      if (columnIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.colors = {
        ...attributes.tableCellBorder.colors,
        right: fixupColorCode(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-top-color') {
      // processed already
      if (rowIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.colors = {
        ...attributes.tableCellBorder.colors,
        top: fixupColorCode(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-bottom-color') {
      // processed already
      if (rowIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.colors = {
        ...attributes.tableCellBorder.colors,
        bottom: fixupColorCode(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-style') {
      const strokes = {
        ...setUpDirectionalBorderStroke(borderStyleParser(tableCellStyles[tableCellStyle])),
      };
      if (rowIndexEquivalentFirst !== -1) {
        delete strokes.top;
      }
      if (rowIndexEquivalentLast !== -1) {
        delete strokes.bottom;
      }
      if (columnIndexEquivalentFirst !== -1) {
        delete strokes.left;
      }
      if (columnIndexEquivalentLast !== -1) {
        delete strokes.right;
      }
      attributes.tableCellBorder.strokes = { ...attributes.tableCellBorder.strokes, ...strokes };
    } else if (tableCellStyle === 'border-left-style') {
      // processed already
      if (columnIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.strokes = {
        ...attributes.tableCellBorder.strokes,
        left: borderStyleParser(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-right-style') {
      // processed already
      if (columnIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.strokes = {
        ...attributes.tableCellBorder.strokes,
        right: borderStyleParser(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-top-style') {
      // processed already
      if (rowIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.strokes = {
        ...attributes.tableCellBorder.strokes,
        top: borderStyleParser(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-bottom-style') {
      // processed already
      if (rowIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.strokes = {
        ...attributes.tableCellBorder.strokes,
        bottom: borderStyleParser(tableCellStyles[tableCellStyle]),
      };
    } else if (tableCellStyle === 'border-width') {
      // 1.23.3 indexed the key with itself (always undefined) and so removed the borders; only
      // browserLayout reads the cell's own width.
      const width = borderSizeParser(
        exactPixelBorders ? tableCellStyles[tableCellStyle] : tableCellStyle[tableCellStyle],
        exactPixelBorders
      );
      if (rowIndexEquivalentFirst === -1) {
        attributes.tableCellBorder.top = width;
      }
      if (rowIndexEquivalentLast === -1) {
        attributes.tableCellBorder.bottom = width;
      }
      if (columnIndexEquivalentFirst === -1) {
        attributes.tableCellBorder.left = width;
      }
      if (columnIndexEquivalentLast === -1) {
        attributes.tableCellBorder.right = width;
      }
    } else if (tableCellStyle === 'border-left-width') {
      // processed already
      if (columnIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.left = borderSizeParser(
        tableCellStyles[tableCellStyle],
        exactPixelBorders
      );
    } else if (tableCellStyle === 'border-right-width') {
      // processed already
      if (columnIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.right = borderSizeParser(
        tableCellStyles[tableCellStyle],
        exactPixelBorders
      );
    } else if (tableCellStyle === 'border-top-width') {
      // processed already
      if (rowIndexEquivalentFirst !== -1) continue;
      attributes.tableCellBorder.top = borderSizeParser(
        tableCellStyles[tableCellStyle],
        exactPixelBorders
      );
    } else if (tableCellStyle === 'border-bottom-width') {
      // processed already
      if (rowIndexEquivalentLast !== -1) continue;
      attributes.tableCellBorder.bottom = borderSizeParser(
        tableCellStyles[tableCellStyle],
        exactPixelBorders
      );
    }
  }
};

/**
 *
 * @param {any} vNode Current working XML node
 * @param {obj} attributes Attributes of the node
 * @param {map} rowSpanMap Map denoting the row span for table cells
 * @param {obj} columnIndex Holds the index of the current column
 * @param {any} docxDocumentInstance Instance of the docx document
 * @param {string} rowIndexEquivalent Denotes the row in which table cell is present
 * @param {string} columnIndexEquivalent Denotes the column in which table cell is present
 * @param {number} parentWidth Width of the parent element
 * @returns
 */
// Hairline (1pt) line height used for the sentinel paragraphs we insert
// around nested tables. Defaults to 20 twips with an exact line rule so
// Word/LibreOffice render a thin separator (just enough to keep adjacent
// table borders from collapsing) instead of a full ~14pt blank line.
const NESTED_TABLE_SENTINEL_LINE_TWIPS = 20;

const buildNestedTableSentinelParagraph = () =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'p')
    .ele('@w', 'pPr')
    .ele('@w', 'spacing')
    .att('@w', 'before', '0')
    .att('@w', 'after', '0')
    .att('@w', 'line', String(NESTED_TABLE_SENTINEL_LINE_TWIPS))
    .att('@w', 'lineRule', 'exact')
    .up()
    .up()
    .up();

// The left and right margin every table gives its cells (<w:tblCellMar>),
// in TWIPs; top and bottom get half. A cell's own padding overrides it.
const DEFAULT_TABLE_CELL_MARGIN = 160;

const declaredColumnSpanOf = (cellVNode) =>
  cellVNode.properties.colSpan ||
  (cellVNode.properties.style && cellVNode.properties.style['column-span']);

// How many grid columns a cell spans.
const columnSpanOf = (cellVNode) => {
  const colSpan = declaredColumnSpanOf(cellVNode);
  return colSpan ? parseInt(colSpan) : 1;
};

const BORDER_STYLE_KEY = /^border(-(left|right|top|bottom))?(-(width|style|color))?$/;

// How wide a cell is: the grid columns it covers, from `start`.
const gridSpanWidth = ({ attributes, start, span }) => {
  const widths = attributes.tableGridColumnWidths;
  if (!Array.isArray(widths) || widths.length === 0 || start + span > widths.length) {
    return undefined;
  }
  return widths.slice(start, start + span).reduce((sum, width) => sum + width, 0);
};

// How many grid columns a row lays its cells over. Only its cells count: unminified HTML
// (preprocessing.skipHTMLMinify) also gives a row whitespace text children.
const gridColumnCountOfRow = (rowVNode) =>
  vNodeHasChildren(rowVNode)
    ? rowVNode.children
        .filter((childVNode) => isVNode(childVNode) && ['td', 'th'].includes(childVNode.tagName))
        .reduce((accumulator, childVNode) => accumulator + columnSpanOf(childVNode), 0)
    : 0;

// A cell's width less its horizontal margins, or undefined when its width is
// unknown or the margins leave nothing.
const cellContentWidth = (attributes) => {
  const margin = attributes.cellMargin || {};
  const side = (name) =>
    typeof margin[name] === 'number' ? margin[name] : DEFAULT_TABLE_CELL_MARGIN;
  const width = attributes.maximumWidth - side('left') - side('right');
  return attributes.maximumWidth > 0 && width > 0 ? width : undefined;
};

// The attributes of a cell with its styles, which its paragraphs inherit.
const cellAttributesOf = ({ vNode, attributes, docxDocumentInstance }) => {
  const { style } = vNode.properties;
  if (!style) return attributes;
  if (docxDocumentInstance.browserLayout && style['line-height']) {
    const fontSize = resolveFontSize({
      fontSizeString: style['font-size'],
      docxDocumentInstance,
      inheritedFontSize: attributes.fontSize,
    });
    style['line-height'] = inheritedLineHeight({
      lineHeight: style['line-height'],
      fontSize:
        fontSize ||
        attributes.fontSize ||
        defaultFontSizeOf({ tagName: vNode.tagName, docxDocumentInstance }),
    });
  }
  return modifiedStyleAttributesBuilder(docxDocumentInstance, vNode, attributes);
};

// A cell's paragraphs take its text styles from its attributes, its lists and tables from here.
const cascadeToListsAndTables = ({ cellVNode, backgroundAround, docxDocumentInstance }) =>
  cascadeStyles({
    parentVNode: cellVNode,
    childVNodes: cellVNode.children.filter(({ tagName }) =>
      ['ul', 'ol', 'table'].includes(tagName)
    ),
    backgroundAround,
    docxDocumentInstance,
  });

const buildTableCell = async (
  vNode,
  attributes,
  rowSpanMap,
  columnIndex,
  docxDocumentInstance,
  rowIndexEquivalent,
  columnIndexEquivalent,
  parentWidth,
  hasOwnStyle
) => {
  const tableCellFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tc');
  let modifiedAttributes = { ...attributes };

  // store the original attributes in case we need to revert back
  const originalTopAttributes = {
    stroke: modifiedAttributes.tableCellBorder.strokes.top,
    color: modifiedAttributes.tableCellBorder.colors.top,
    size: modifiedAttributes.tableCellBorder.top,
  };
  const originalBottomAttributes = {
    stroke: modifiedAttributes.tableCellBorder.strokes.bottom,
    color: modifiedAttributes.tableCellBorder.colors.bottom,
    size: modifiedAttributes.tableCellBorder.bottom,
  };
  const originalLeftAttributes = {
    stroke: modifiedAttributes.tableCellBorder.strokes.left,
    color: modifiedAttributes.tableCellBorder.colors.left,
    size: modifiedAttributes.tableCellBorder.left,
  };
  const originalRightAttributes = {
    stroke: modifiedAttributes.tableCellBorder.strokes.right,
    color: modifiedAttributes.tableCellBorder.colors.right,
    size: modifiedAttributes.tableCellBorder.right,
  };

  const rowIndexEquivalentFirst = rowIndexEquivalent.indexOf('first');
  const rowIndexEquivalentLast = rowIndexEquivalent.indexOf('last');

  const columnIndexEquivalentFirst = columnIndexEquivalent.indexOf('first');
  const columnIndexEquivalentLast = columnIndexEquivalent.indexOf('last');

  // if table cell styles will be given, then below 4 are overridden
  if (rowIndexEquivalentFirst !== -1) {
    // it means that the cell is in first row
    // we set the top border of cells to table top border
    modifiedAttributes.tableCellBorder.strokes.top = modifiedAttributes.tableBorder.strokes.top;
    modifiedAttributes.tableCellBorder.colors.top = modifiedAttributes.tableBorder.colors.top;
    modifiedAttributes.tableCellBorder.top =
      modifiedAttributes.tableBorder.top || docxDocumentInstance.tableBorders.size;
  }

  if (rowIndexEquivalentLast !== -1) {
    // it means that the cell is in last row
    // we set the bottom border of cells to that of table
    modifiedAttributes.tableCellBorder.strokes.bottom =
      modifiedAttributes.tableBorder.strokes.bottom;
    modifiedAttributes.tableCellBorder.colors.bottom = modifiedAttributes.tableBorder.colors.bottom;
    modifiedAttributes.tableCellBorder.bottom =
      modifiedAttributes.tableBorder.bottom || docxDocumentInstance.tableBorders.size;
  }

  if (columnIndexEquivalentFirst !== -1) {
    // it means that the cell is in first column
    // we set the left border of cells to that of table
    modifiedAttributes.tableCellBorder.strokes.left = modifiedAttributes.tableBorder.strokes.left;
    modifiedAttributes.tableCellBorder.colors.left = modifiedAttributes.tableBorder.colors.left;
    modifiedAttributes.tableCellBorder.left =
      modifiedAttributes.tableBorder.left || docxDocumentInstance.tableBorders.size;
  }

  if (columnIndexEquivalentLast !== -1) {
    // it means that the cell is in last column
    // we set the right border of cells to that of table
    modifiedAttributes.tableCellBorder.strokes.right = modifiedAttributes.tableBorder.strokes.right;
    modifiedAttributes.tableCellBorder.colors.right = modifiedAttributes.tableBorder.colors.right;
    modifiedAttributes.tableCellBorder.right =
      modifiedAttributes.tableBorder.right || docxDocumentInstance.tableBorders.size;
  }

  if (isVNode(vNode) && vNode.properties) {
    if (vNode.properties.rowSpan) {
      // if rowSpan is happening, then there must be some border properties.
      const spanObject = { rowSpan: vNode.properties.rowSpan - 1, colSpan: 0 };
      const { style } = vNode.properties;
      // Only its borders carry over to the cells below; the rest would be copied for every row.
      const styleKeys = Object.keys(style || {}).filter((key) => BORDER_STYLE_KEY.test(key));
      for (const styleKey of styleKeys) {
        // separately set the properties for 4 directions in case shorthands are given
        // as we use directional properties indiviually to generate border
        if (styleKey === 'border') {
          spanObject['border-left'] = style[styleKey];
          spanObject['border-right'] = style[styleKey];
          spanObject['border-top'] = style[styleKey];
          spanObject['border-bottom'] = style[styleKey];
        } else if (styleKey === 'border-width') {
          spanObject['border-width-top'] = style[styleKey];
          spanObject['border-width-bottom'] = style[styleKey];
          spanObject['border-width-right'] = style[styleKey];
          spanObject['border-width-left'] = style[styleKey];
        } else if (styleKey === 'border-color') {
          spanObject['border-color-top'] = style[styleKey];
          spanObject['border-color-bottom'] = style[styleKey];
          spanObject['border-color-right'] = style[styleKey];
          spanObject['border-color-left'] = style[styleKey];
        } else if (styleKey === 'border-style') {
          spanObject['border-style-top'] = style[styleKey];
          spanObject['border-style-bottom'] = style[styleKey];
          spanObject['border-style-right'] = style[styleKey];
          spanObject['border-style-left'] = style[styleKey];
        } else {
          spanObject[styleKey] = style[styleKey];
        }
      }
      rowSpanMap.set(columnIndex.index, spanObject);
      modifiedAttributes.rowSpan = 'restart';
    } else {
      const previousSpanObject = rowSpanMap.get(columnIndex.index);
      let spanObject = {};
      if (previousSpanObject) {
        spanObject = cloneDeep(spanObject);
      }
      spanObject = {
        ...spanObject,
        rowSpan: 0,
        colSpan: (previousSpanObject && previousSpanObject.colSpan) || 0,
      };
      rowSpanMap.set(
        columnIndex.index,
        // eslint-disable-next-line prefer-object-spread
        Object.assign({}, previousSpanObject, spanObject)
      );
    }
    if (
      vNode.properties.colSpan ||
      (vNode.properties.style && vNode.properties.style['column-span'])
    ) {
      modifiedAttributes.colSpan =
        vNode.properties.colSpan ||
        (vNode.properties.style && vNode.properties.style['column-span']);
      const previousSpanObject = rowSpanMap.get(columnIndex.index);
      rowSpanMap.set(
        columnIndex.index,
        // eslint-disable-next-line prefer-object-spread
        Object.assign({}, previousSpanObject, {
          colSpan: parseInt(modifiedAttributes.colSpan) || 0,
        })
      );
      columnIndex.index += parseInt(modifiedAttributes.colSpan) - 1;
    }

    modifiedAttributes = cellAttributesOf({
      vNode,
      attributes: modifiedAttributes,
      docxDocumentInstance,
    });
    // style attribute is given to table cell
    if (hasOwnStyle) {
      fixupTableCellBorder(
        vNode,
        modifiedAttributes,
        docxDocumentInstance.tableBorders,
        rowIndexEquivalent,
        columnIndexEquivalent,
        docxDocumentInstance.browserLayout
      );
    } else {
      // no style attribute was given to the table cell

      // Table tag was given the border attribute
      if (attributes.isTableBorderAttributeGiven) {
        // If border-style to table was kept as none
        // In those cases, we need to revert back to original border style
        // It is because the table cells would still have border
        // due to the table border attribute
        // original attributes are only given to the outer cells of the table
        // for inner cells the logic is defined with comments below
        if (attributes.tableBorder.strokes.top === 'none') {
          if (rowIndexEquivalentFirst !== -1) {
            modifiedAttributes.tableCellBorder.strokes.top = originalTopAttributes.stroke;
            modifiedAttributes.tableCellBorder.colors.top = originalTopAttributes.color;
            modifiedAttributes.tableCellBorder.top = originalTopAttributes.size;
          }
        }
        if (attributes.tableBorder.strokes.bottom === 'none') {
          if (rowIndexEquivalentLast !== -1) {
            modifiedAttributes.tableCellBorder.strokes.bottom = originalBottomAttributes.stroke;
            modifiedAttributes.tableCellBorder.colors.bottom = originalBottomAttributes.color;
            modifiedAttributes.tableCellBorder.bottom = originalBottomAttributes.size;
          }
        }
        if (attributes.tableBorder.strokes.left === 'none') {
          if (columnIndexEquivalentFirst !== -1) {
            modifiedAttributes.tableCellBorder.strokes.left = originalLeftAttributes.stroke;
            modifiedAttributes.tableCellBorder.colors.left = originalLeftAttributes.color;
            modifiedAttributes.tableCellBorder.left = originalLeftAttributes.size;
          }
        }
        if (attributes.tableBorder.strokes.right === 'none') {
          if (columnIndexEquivalentLast !== -1) {
            modifiedAttributes.tableCellBorder.strokes.right = originalRightAttributes.stroke;
            modifiedAttributes.tableCellBorder.colors.right = originalRightAttributes.color;
            modifiedAttributes.tableCellBorder.right = originalRightAttributes.size;
          }
        }

        const { size, stroke } = defaultTableBorderAttributeOptions;
        // here we are talking of inner cells
        // we havent provided any styling to the td cells
        // they will have 1px solid <color> border
        // this is because border attribute was given to table tag
        if (rowIndexEquivalentFirst === -1) {
          modifiedAttributes.tableCellBorder.strokes.top = stroke;
          modifiedAttributes.tableCellBorder.colors.top = docxDocumentInstance.tableBorders.color;
          modifiedAttributes.tableCellBorder.top = size;
        }
        if (rowIndexEquivalentLast === -1) {
          modifiedAttributes.tableCellBorder.strokes.bottom = stroke;
          modifiedAttributes.tableCellBorder.colors.bottom =
            docxDocumentInstance.tableBorders.color;
          modifiedAttributes.tableCellBorder.bottom = size;
        }
        if (columnIndexEquivalentFirst === -1) {
          modifiedAttributes.tableCellBorder.strokes.left = stroke;
          modifiedAttributes.tableCellBorder.colors.left = docxDocumentInstance.tableBorders.color;
          modifiedAttributes.tableCellBorder.left = size;
        }
        if (columnIndexEquivalentLast === -1) {
          modifiedAttributes.tableCellBorder.strokes.right = stroke;
          modifiedAttributes.tableCellBorder.colors.right = docxDocumentInstance.tableBorders.color;
          modifiedAttributes.tableCellBorder.right = size;
        }
      }
    }
  }
  // A fixed-layout table's cell declares the width of its columns, which is
  // what Word lays it out at; one that sets its own keeps that.
  if (
    docxDocumentInstance.browserLayout &&
    modifiedAttributes.tableLayout === 'fixed' &&
    !modifiedAttributes.width
  ) {
    modifiedAttributes.width = modifiedAttributes.maximumWidth;
  }
  // What the cell lays its content out in: its width less its left and right
  // margins — its own padding, or the table's default. Read before the cell's
  // properties are built, which drop its padding from the attributes.
  const contentWidth = cellContentWidth(modifiedAttributes);
  const { backgroundColor: backgroundAround } = modifiedAttributes; // dropped from them as well
  const tableCellPropertiesFragment = buildTableCellProperties(modifiedAttributes, parentWidth);
  tableCellFragment.import(tableCellPropertiesFragment);
  if (docxDocumentInstance.browserLayout && contentWidth) {
    modifiedAttributes.maximumWidth = contentWidth;
  }
  cascadeToListsAndTables({ cellVNode: vNode, backgroundAround, docxDocumentInstance });
  // Track whether the next nested <w:tbl> needs a leading sentinel (without
  // one, the inner table's top border lays out flush against the cell's top
  // edge and Word/LibreOffice collapse the two borders into one heavier line).
  let cellHasContent = false;
  if (vNodeHasChildren(vNode)) {
    for (let index = 0; index < vNode.children.length; index++) {
      const childVNode = vNode.children[index];
      if (isVNode(childVNode) && childVNode.tagName === 'img') {
        const imageFragment = await buildImage(
          docxDocumentInstance,
          childVNode,
          modifiedAttributes.maximumWidth,
          docxDocumentInstance.imageProcessing || {}
        );
        if (imageFragment) {
          tableCellFragment.import(imageFragment);
          cellHasContent = true;
        }
      } else if (isVNode(childVNode) && childVNode.tagName === 'figure') {
        if (vNodeHasChildren(childVNode)) {
          // eslint-disable-next-line no-plusplus
          for (let iteratorIndex = 0; iteratorIndex < childVNode.children.length; iteratorIndex++) {
            const grandChildVNode = childVNode.children[iteratorIndex];
            if (grandChildVNode.tagName === 'img') {
              const imageFragment = await buildImage(
                docxDocumentInstance,
                grandChildVNode,
                modifiedAttributes.maximumWidth,
                docxDocumentInstance.imageProcessing || {}
              );
              if (imageFragment) {
                tableCellFragment.import(imageFragment);
                cellHasContent = true;
              }
            }
          }
        }
      } else if (isVNode(childVNode) && ['ul', 'ol'].includes(childVNode.tagName)) {
        // render list in table
        if (vNodeHasChildren(childVNode)) {
          await buildList({
            vNode: childVNode,
            docxDocumentInstance,
            xmlFragment: tableCellFragment,
            tableDepth: (attributes.tableDepth || 0) + 1,
          });
          cellHasContent = true;
        }
      } else if (isVNode(childVNode) && childVNode.tagName === 'table') {
        // Issue #147: render nested <table> in a table cell.
        if (!cellHasContent) {
          // Prepend a hairline <w:p> so the inner table's top border
          // doesn't collapse against the cell's top edge.
          tableCellFragment.import(buildNestedTableSentinelParagraph());
        }
        // eslint-disable-next-line no-use-before-define
        const nestedTableFragment = await buildTable(
          childVNode,
          {
            ...modifiedAttributes,
            maximumWidth: modifiedAttributes.maximumWidth || parentWidth,
            tableDepth: (attributes.tableDepth || 0) + 1,
          },
          docxDocumentInstance
        );
        tableCellFragment.import(nestedTableFragment);
        cellHasContent = true;
      } else {
        // A heading in a cell is a Word heading, as one in the body is
        // (render-document-file), where the document asks for it
        // (table.cellHeadings): its style, so Word's navigation pane and table
        // of contents list it. Its own spacing and type, written on it, still
        // win over the style's. Otherwise a plain paragraph, as it always was.
        const headingLevel =
          docxDocumentInstance.tableCellHeadings &&
          isVNode(childVNode) &&
          /^h[1-6]$/.test(childVNode.tagName)
            ? childVNode.tagName[1]
            : null;
        const paragraphFragment = await buildParagraph(
          childVNode,
          headingLevel
            ? { ...modifiedAttributes, paragraphStyle: `Heading${headingLevel}` }
            : modifiedAttributes,
          docxDocumentInstance
        );

        tableCellFragment.import(paragraphFragment);
        cellHasContent = true;
      }
    }
  }
  // OOXML requires every <w:tc> to end with a <w:p>; Word reports the document
  // as corrupted otherwise. A cell can end in a nested table, or hold nothing
  // at all when its children emitted nothing (an empty <li>, a failed image),
  // so check what is actually there. When the last child is already a
  // paragraph, nothing is added — this avoids a redundant blank line between
  // nested tables and following paragraphs in the same cell.
  const lastCellChildName = tableCellFragment.last().node.localName;
  if (lastCellChildName === 'tbl') {
    tableCellFragment.import(buildNestedTableSentinelParagraph());
  } else if (lastCellChildName !== 'p') {
    // TODO: Figure out why building with buildParagraph() isn't working
    const paragraphFragment = fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'p')
      .up();
    tableCellFragment.import(paragraphFragment);
  }
  tableCellFragment.up();

  return tableCellFragment;
};

/**
 *
 * @param {map} rowSpanMap map denoting the row span for table cells
 * @param {obj} columnIndex obj denoting the index of the current column
 * @param {obj} attributes attributes of the table cell
 * @param {obj} tableBorderOptions options for the table border
 * @param {number} parentWidth width of the parent element
 * @returns {any} Returns the row span cell fragment
 */
const buildRowSpanCell = (
  rowSpanMap,
  columnIndex,
  attributes,
  tableBorderOptions,
  parentWidth,
  exactPixelBorders = false
) => {
  const rowSpanCellFragments = [];
  let spanObject = rowSpanMap.get(columnIndex.index);
  while (spanObject && spanObject.rowSpan) {
    const rowSpanCellFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tc');
    const cellProperties = {
      ...attributes,
      rowSpan: 'continue',
      colSpan: spanObject.colSpan ? spanObject.colSpan : 0,
      tableCellBorder: { strokes: {}, colors: {} },
    };

    const spanObjectKeys = Object.keys(spanObject);

    for (const spanObjectKey of spanObjectKeys) {
      if (spanObject === 'border') {
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          spanObject[spanObjectKey],
          tableBorderOptions,
          exactPixelBorders
        );
        setUpDirectionalBorderSize(cellProperties.tableCellBorder, borderSize);
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          colors: { ...cellProperties.tableCellBorder.colors, left: borderColor },
          strokes: { ...cellProperties.tableCellBorder.strokes, left: borderStroke },
        };
      } else if (spanObjectKey === 'border-left') {
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          spanObject[spanObjectKey],
          tableBorderOptions,
          exactPixelBorders
        );
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          left: borderSize,
          colors: { ...cellProperties.tableCellBorder.colors, left: borderColor },
          strokes: { ...cellProperties.tableCellBorder.strokes, left: borderStroke },
        };
      } else if (spanObjectKey === 'border-right') {
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          spanObject[spanObjectKey],
          tableBorderOptions,
          exactPixelBorders
        );
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          right: borderSize,
          colors: { ...cellProperties.tableCellBorder.colors, right: borderColor },
          strokes: { ...cellProperties.tableCellBorder.strokes, right: borderStroke },
        };
      } else if (spanObjectKey === 'border-top') {
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          spanObject[spanObjectKey],
          tableBorderOptions,
          exactPixelBorders
        );
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          top: borderSize,
          colors: { ...cellProperties.tableCellBorder.colors, top: borderColor },
          strokes: { ...cellProperties.tableCellBorder.strokes, top: borderStroke },
        };
      } else if (spanObjectKey === 'border-bottom') {
        const [borderSize, borderStroke, borderColor] = cssBorderParser(
          spanObject[spanObjectKey],
          tableBorderOptions,
          exactPixelBorders
        );
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          bottom: borderSize,
          colors: { ...cellProperties.tableCellBorder.colors, bottom: borderColor },
          strokes: { ...cellProperties.tableCellBorder.strokes, bottom: borderStroke },
        };
      } else if (spanObjectKey === 'border-color') {
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          colors: { ...setUpDirectionalBorderColor(fixupColorCode(spanObject[spanObjectKey])) },
        };
      } else if (spanObjectKey === 'border-left-color') {
        cellProperties.tableCellBorder.colors = {
          ...cellProperties.tableCellBorder.colors,
          left: fixupColorCode(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-right-color') {
        cellProperties.tableCellBorder.colors = {
          ...cellProperties.tableCellBorder.colors,
          right: fixupColorCode(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-top-color') {
        cellProperties.tableCellBorder.colors = {
          ...cellProperties.tableCellBorder.colors,
          top: fixupColorCode(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-style') {
        cellProperties.tableCellBorder = {
          ...cellProperties.tableCellBorder,
          strokes: {
            ...setUpDirectionalBorderStroke(borderStyleParser(spanObject[spanObjectKey])),
          },
        };
      } else if (spanObjectKey === 'border-left-style') {
        cellProperties.tableCellBorder.strokes = {
          ...cellProperties.tableCellBorder.strokes,
          left: borderStyleParser(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-right-style') {
        cellProperties.tableCellBorder.strokes = {
          ...cellProperties.tableCellBorder.strokes,
          right: borderStyleParser(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-top-style') {
        cellProperties.tableCellBorder.strokes = {
          ...cellProperties.tableCellBorder.strokes,
          top: borderStyleParser(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-bottom-style') {
        cellProperties.tableCellBorder.strokes = {
          ...cellProperties.tableCellBorder.strokes,
          bottom: borderStyleParser(spanObject[spanObjectKey]),
        };
      } else if (spanObjectKey === 'border-width') {
        setUpDirectionalBorderSize(cellProperties.tableCellBorder, spanObject[spanObjectKey]);
      } else if (spanObjectKey === 'border-left-width') {
        cellProperties.tableCellBorder.left = borderSizeParser(
          spanObject[spanObjectKey],
          exactPixelBorders
        );
      } else if (spanObjectKey === 'border-right-width') {
        cellProperties.tableCellBorder.right = borderSizeParser(
          spanObject[spanObjectKey],
          exactPixelBorders
        );
      } else if (spanObjectKey === 'border-top-width') {
        cellProperties.tableCellBorder.top = borderSizeParser(
          spanObject[spanObjectKey],
          exactPixelBorders
        );
      } else if (spanObjectKey === 'border-bottom-width') {
        cellProperties.tableCellBorder.bottom = borderSizeParser(
          spanObject[spanObjectKey],
          exactPixelBorders
        );
      }
    }

    if (exactPixelBorders && attributes.tableLayout === 'fixed') {
      const coveredWidth = gridSpanWidth({
        attributes,
        start: columnIndex.index,
        span: spanObject.colSpan || 1,
      });
      if (coveredWidth) {
        cellProperties.width = coveredWidth;
      }
    }
    const tableCellPropertiesFragment = buildTableCellProperties(cellProperties, parentWidth);
    rowSpanCellFragment.import(tableCellPropertiesFragment);

    const paragraphFragment = fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'p')
      .up();
    rowSpanCellFragment.import(paragraphFragment);
    rowSpanCellFragment.up();

    rowSpanCellFragments.push(rowSpanCellFragment);

    if (spanObject.rowSpan - 1 === 0) {
      rowSpanMap.delete(columnIndex.index);
    } else {
      const updatedSpanObject = { ...spanObject };
      rowSpanMap.set(columnIndex.index, updatedSpanObject);
      updatedSpanObject.rowSpan = spanObject.rowSpan - 1;
      updatedSpanObject.colSpan = spanObject.colSpan || 0;
    }
    columnIndex.index += spanObject.colSpan || 1;
    spanObject = rowSpanMap.get(columnIndex.index);
  }

  return rowSpanCellFragments;
};

const buildTableRowProperties = (attributes) => {
  const tableRowPropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'trPr'
  );
  if (attributes && attributes.constructor === Object) {
    Object.keys(attributes).forEach((key) => {
      switch (key) {
        case 'tableRowHeight':
          // A height that is not a length (auto, 2em) sets none.
          if (Number.isFinite(Number(attributes[key]))) {
            const tableRowHeightFragment = buildTableRowHeight(attributes[key]);
            tableRowPropertiesFragment.import(tableRowHeightFragment);
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableRowHeight;
          break;
        case 'tableHeaderRow':
          // A <thead> row: Word's header row, repeated at the top of each page.
          if (attributes.tableHeaderRow) {
            tableRowPropertiesFragment.import(
              fragment({ namespaceAlias: { w: namespaces.w } })
                .ele('@w', 'tblHeader')
                .up()
            );
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableHeaderRow;
          break;
        case 'rowCantSplit':
          if (attributes.rowCantSplit) {
            const cantSplitFragment = fragment({ namespaceAlias: { w: namespaces.w } })
              .ele('@w', 'cantSplit')
              .up();
            tableRowPropertiesFragment.import(cantSplitFragment);
            // eslint-disable-next-line no-param-reassign
            delete attributes.rowCantSplit;
          }
          break;
      }
    });
  }
  tableRowPropertiesFragment.up();
  return tableRowPropertiesFragment;
};

const isEmptyTableRow = (vNode) => {
  if (!vNode || !vNode.children || vNode.children.length === 0) {
    return true;
  }

  // Only check if the row has any cells, don't check cell contents
  const cells = vNode.children.filter((child) => ['td', 'th'].includes(child.tagName));
  return cells.length === 0;
};

/**
 * Builds a table row fragment
 *
 * @param {any} vNode  Denotes the current xml node
 * @param {obj} attributes Attributes of the node
 * @param {map} rowSpanMap stores the row span of the cells
 * @param {any} docxDocumentInstance Denotes the docx Document instance
 * @param {string} rowIndexEquivalent Denotes the row in which table cell is present
 * @returns {any} Returns the table row fragment
 */
const buildTableRow = async (
  vNode,
  attributes,
  rowSpanMap,
  docxDocumentInstance,
  rowIndexEquivalent
) => {
  // Skip empty rows
  if (isEmptyTableRow(vNode)) {
    return null;
  }

  const tableRowFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tr');
  const modifiedAttributes = cloneDeep(attributes);

  if (isVNode(vNode) && vNode.properties) {
    // FIXME: find a better way to get row height from cell style
    if (
      (vNode.properties.style && vNode.properties.style.height) ||
      (vNode.children[0] &&
        isVNode(vNode.children[0]) &&
        vNode.children[0].properties.style &&
        vNode.children[0].properties.style.height)
    ) {
      const tableHeight = modifiedAttributes.height || docxDocumentInstance.pageSize.height;
      modifiedAttributes.tableRowHeight = fixupRowHeight(
        (vNode.properties.style && vNode.properties.style.height) ||
          (vNode.children[0] &&
          isVNode(vNode.children[0]) &&
          vNode.children[0].properties.style &&
          vNode.children[0].properties.style.height
            ? vNode.children[0].properties.style.height
            : undefined),
        tableHeight
      );
    }
    if (vNode.properties.style) {
      // na in columnIndexEquivalent means not applicable and we are calling tableCellBorder from row
      fixupTableCellBorder(
        vNode,
        modifiedAttributes,
        docxDocumentInstance.tableBorders,
        rowIndexEquivalent,
        'na',
        docxDocumentInstance.browserLayout
      );

      // if there are some styles provided to table row
      // then we need to pass these to the corresponding cells
      // if cells have same style attributes, they will get overridden with the cell values
      // else cells get these properties as happens in html
      // TODO: Might need to add more properties. As of writing, was able to find only these
      const tableRowStyles = vNode.properties.style;
      const tableRowStlyeKeys = Object.keys(tableRowStyles);

      for (const tableRowStlyeKey of tableRowStlyeKeys) {
        const tableRowStyleValue = tableRowStyles[tableRowStlyeKey];
        if (tableRowStlyeKey === 'background-color' || tableRowStlyeKey === 'background') {
          if (!colorlessColors.includes(tableRowStyleValue)) {
            modifiedAttributes.backgroundColor = fixupColorCode(tableRowStyleValue);
          }
        } else if (tableRowStlyeKey === 'color') {
          if (!colorlessColors.includes(tableRowStyleValue)) {
            modifiedAttributes.color = fixupColorCode(tableRowStyleValue);
          }
        } else if (tableRowStlyeKey === 'font-size' && !docxDocumentInstance.browserLayout) {
          // 1.23.3's conversion: em, rem and keywords stay unresolved.
          modifiedAttributes.fontSize = fixupFontSize(tableRowStyleValue, docxDocumentInstance);
        } else if (tableRowStlyeKey === 'font-size') {
          const fontSize = resolveFontSize({
            fontSizeString: tableRowStyleValue,
            docxDocumentInstance,
            inheritedFontSize: modifiedAttributes.fontSize,
          });
          if (fontSize !== undefined) {
            modifiedAttributes.fontSize = fontSize;
          }
        } else if (tableRowStlyeKey === 'font-family') {
          modifiedAttributes.font = docxDocumentInstance.createFont(tableRowStyleValue);
          modifiedAttributes.eastAsiaFont = docxDocumentInstance.browserLayout;
        } else if (tableRowStlyeKey === 'font-weight') {
          // FIXME: remove bold check when other font weights are handled.
          if (tableRowStyleValue === 'bold') {
            modifiedAttributes.strong = tableRowStyleValue;
          }
        }
      }
    }
  }

  const tableRowPropertiesFragment = buildTableRowProperties(modifiedAttributes);
  tableRowFragment.import(tableRowPropertiesFragment);

  const columnIndex = { index: 0 };

  const tableWidth = modifiedAttributes.width;
  if (vNodeHasChildren(vNode)) {
    const tableColumns = vNode.children.filter((childVNode) =>
      ['td', 'th'].includes(childVNode.tagName)
    );
    const maximumColumnWidth = docxDocumentInstance.availableDocumentSpace / tableColumns.length;
    // Read before the row's styles reach its cells: only a style of its own changes a cell's borders.
    const styledColumns = new Set(tableColumns.filter(({ properties }) => properties?.style));
    cascadeStyles({
      parentVNode: vNode,
      childVNodes: tableColumns,
      docxDocumentInstance,
      backgroundAround: modifiedAttributes.backgroundColor,
    });

    // eslint-disable-next-line eslint-js/no-restricted-syntax
    for (const column of tableColumns) {
      const rowSpanCellFragments = buildRowSpanCell(
        rowSpanMap,
        columnIndex,
        modifiedAttributes,
        docxDocumentInstance.tableBorders,
        tableWidth,
        docxDocumentInstance.browserLayout
      );
      if (Array.isArray(rowSpanCellFragments)) {
        for (let iteratorIndex = 0; iteratorIndex < rowSpanCellFragments.length; iteratorIndex++) {
          const rowSpanCellFragment = rowSpanCellFragments[iteratorIndex];

          tableRowFragment.import(rowSpanCellFragment);
        }
      }
      const columnIndexEquivalent = setBorderIndexEquivalent(
        columnIndex.index,
        tableColumns.length
      );
      const tableCellFragment = await buildTableCell(
        column,
        {
          ...modifiedAttributes,
          // As wide as the grid columns it spans, from where it stands — the
          // even split is only the fallback for a table whose grid is unknown.
          maximumWidth:
            (docxDocumentInstance.browserLayout &&
              gridSpanWidth({
                attributes: modifiedAttributes,
                start: columnIndex.index,
                span: columnSpanOf(column),
              })) ||
            maximumColumnWidth,
        },
        rowSpanMap,
        columnIndex,
        docxDocumentInstance,
        rowIndexEquivalent,
        columnIndexEquivalent,
        tableWidth,
        styledColumns.has(column)
      );
      columnIndex.index++;

      tableRowFragment.import(tableCellFragment);
    }
  }

  if (columnIndex.index < rowSpanMap.size) {
    const rowSpanCellFragments = buildRowSpanCell(
      rowSpanMap,
      columnIndex,
      modifiedAttributes,
      docxDocumentInstance.tableBorders,
      tableWidth,
      docxDocumentInstance.browserLayout
    );
    if (Array.isArray(rowSpanCellFragments)) {
      for (let iteratorIndex = 0; iteratorIndex < rowSpanCellFragments.length; iteratorIndex++) {
        const rowSpanCellFragment = rowSpanCellFragments[iteratorIndex];

        tableRowFragment.import(rowSpanCellFragment);
      }
    }
  }

  tableRowFragment.up();

  return tableRowFragment;
};

const buildTableGrid = (vNode, attributes) => {
  const tableGridFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tblGrid');
  if (vNodeHasChildren(vNode)) {
    const gridColumns = vNode.children.filter((childVNode) => childVNode.tagName === 'col');
    const gridWidth = attributes.maximumWidth / gridColumns.length;
    const widths = attributes.tableGridColumnWidths;
    const known = Array.isArray(widths) && widths.length === gridColumns.length;

    for (let index = 0; index < gridColumns.length; index++) {
      tableGridFragment
        .ele('@w', 'gridCol')
        .att('@w', 'w', String(known ? widths[index] : gridWidth))
        .up();
    }
  }
  tableGridFragment.up();

  return tableGridFragment;
};

const buildTableGridFromTableRow = (vNode, attributes) => {
  const tableGridFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tblGrid');
  if (vNodeHasChildren(vNode)) {
    const numberOfGridColumns = gridColumnCountOfRow(vNode);
    const gridWidth = attributes.maximumWidth / numberOfGridColumns;
    const widths = attributes.tableGridColumnWidths;
    const known = Array.isArray(widths) && widths.length === numberOfGridColumns;

    for (let index = 0; index < numberOfGridColumns; index++) {
      tableGridFragment
        .ele('@w', 'gridCol')
        .att('@w', 'w', String(known ? widths[index] : gridWidth))
        .up();
    }
  }
  tableGridFragment.up();

  return tableGridFragment;
};

const buildTableBorders = (tableBorder) => {
  const tableBordersFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tblBorders'
  );

  const { strokes, colors, ...borders } = tableBorder;

  Object.keys(borders).forEach((border) => {
    if (borders[border]) {
      const borderFragment = buildBorder(
        border,
        borders[border],
        0,
        colors[border],
        strokes[border]
      );
      tableBordersFragment.import(borderFragment);
    }
  });

  tableBordersFragment.up();

  return tableBordersFragment;
};

const buildTableWidth = (tableWidth) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'tblW')
    .att('@w', 'type', 'dxa')
    .att('@w', 'w', String(tableWidth))
    .up();

const buildTableCellMargins = (margin) => {
  const tableCellMarFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tblCellMar'
  );

  ['top', 'bottom'].forEach((side) => {
    const marginFragment = buildCellMargin(side, margin / 2);
    tableCellMarFragment.import(marginFragment);
  });
  ['left', 'right'].forEach((side) => {
    const marginFragment = buildCellMargin(side, margin);
    tableCellMarFragment.import(marginFragment);
  });

  return tableCellMarFragment;
};

const buildTableIndent = (tableIndent) =>
  fragment({ namespaceAlias: { w: namespaces.w } })
    .ele('@w', 'tblInd')
    .att('@w', 'w', String(tableIndent))
    .att('@w', 'type', 'dxa')
    .up();

// ECMA-376 CT_TblPrBase child element sequence (§17.4.60).
const TBLPR_ELEMENT_ORDER = [
  'tblStyle',
  'tblpPr',
  'tblOverlap',
  'bidiVisual',
  'tblStyleRowBandSize',
  'tblStyleColBandSize',
  'tblW',
  'jc',
  'tblCellSpacing',
  'tblInd',
  'tblBorders',
  'shd',
  'tblLayout',
  'tblCellMar',
  'tblLook',
];

const buildTableProperties = (attributes) => {
  const tablePropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele(
    '@w',
    'tblPr'
  );
  const childFragments = [];
  let hasTableIndent = false;
  let hasTableLayout = false;

  if (attributes && attributes.constructor === Object) {
    Object.keys(attributes).forEach((key) => {
      switch (key) {
        case 'tableIndent':
          const tableIndentFragment = buildTableIndent(attributes[key]);
          childFragments.push({ name: 'tblInd', fragment: tableIndentFragment });
          hasTableIndent = true;
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableIndent;
          break;
        case 'tableBorder':
          const { top, bottom, left, right } = attributes[key];
          if (top || bottom || left || right) {
            const tableBordersFragment = buildTableBorders(attributes[key]);
            childFragments.push({ name: 'tblBorders', fragment: tableBordersFragment });
          }
          // eslint-disable-next-line no-param-reassign
          // delete attributes.tableBorder;
          break;
        case 'tableCellSpacing':
          if (attributes[key]) {
            const tableCellSpacingFragment = buildTableCellSpacing(attributes[key]);
            childFragments.push({ name: 'tblCellSpacing', fragment: tableCellSpacingFragment });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableCellSpacing;
          break;
        case 'width':
          if (attributes[key]) {
            const tableWidthFragment = buildTableWidth(attributes[key]);
            childFragments.push({ name: 'tblW', fragment: tableWidthFragment });
          }
          // eslint-disable-next-line no-param-reassign
          delete attributes.width;
          break;
        case 'tableFloat': {
          // A floating table, anchored to the text at the margin's edge, its
          // distance on the side facing the text and below.
          const { side, gap } = attributes[key];
          const fromText = String(pixelToTWIP(gap));
          childFragments.push({
            name: 'tblpPr',
            fragment: fragment({ namespaceAlias: { w: namespaces.w } })
              .ele('@w', 'tblpPr')
              .att('@w', 'leftFromText', side === 'right' ? fromText : '0')
              .att('@w', 'rightFromText', side === 'left' ? fromText : '0')
              .att('@w', 'topFromText', '0')
              .att('@w', 'bottomFromText', fromText)
              .att('@w', 'vertAnchor', 'text')
              .att('@w', 'horzAnchor', 'margin')
              .att('@w', 'tblpXSpec', side)
              .att('@w', 'tblpY', '0')
              .up(),
          });
          childFragments.push({
            name: 'tblOverlap',
            fragment: fragment({ namespaceAlias: { w: namespaces.w } })
              .ele('@w', 'tblOverlap')
              .att('@w', 'val', 'never')
              .up(),
          });
          hasTableLayout = true;
          // eslint-disable-next-line no-param-reassign
          delete attributes.tableFloat;
          break;
        }
        case 'tableLayout':
          childFragments.push({
            name: 'tblLayout',
            fragment: fragment({ namespaceAlias: { w: namespaces.w } })
              .ele('@w', 'tblLayout')
              .att('@w', 'type', attributes[key])
              .up(),
          });
          hasTableLayout = true;
          break;
      }
    });
  }
  const tableCellMarginFragment = buildTableCellMargins(DEFAULT_TABLE_CELL_MARGIN);
  childFragments.push({ name: 'tblCellMar', fragment: tableCellMarginFragment });

  // Use align attribute if provided, otherwise default to center
  const tableAlignment = attributes && attributes.tableAlign ? attributes.tableAlign : 'center';
  const alignmentFragment = buildHorizontalAlignment(tableAlignment);
  childFragments.push({ name: 'jc', fragment: alignmentFragment });
  if (attributes && attributes.tableAlign) {
    // eslint-disable-next-line no-param-reassign
    delete attributes.tableAlign;
  }

  // <w:tblInd> belongs between <w:tblCellSpacing> and <w:tblBorders>, which
  // the order the attributes were set in cannot promise, so an indented table
  // has its whole <w:tblPr> put in spec order. Tables that declared no indent
  // are emitted in the order they always were.
  return buildOrderedProperties({
    propertiesFragment: tablePropertiesFragment,
    childFragments,
    elementOrder: TBLPR_ELEMENT_ORDER,
    sorted: hasTableIndent || hasTableLayout,
  });
};

// A table's children in the order they render: <tfoot> goes last, wherever it is in the source.
const tableChildrenInRenderOrder = (tableVNode) => [
  ...tableVNode.children.filter((childVNode) => childVNode.tagName !== 'tfoot'),
  ...tableVNode.children.filter((childVNode) => childVNode.tagName === 'tfoot'),
];

// HTML's own limit for a colspan, which Word also opens.
const MAX_TABLE_COLUMNS = 1000;

// Word refuses a row that reaches far past the columns its table set up; this many are safe.
const SAFE_TABLE_COLUMNS = 63;

const childrenNamed = (vNode, tagNames) =>
  (vNode.children || []).filter(
    (childVNode) => isVNode(childVNode) && tagNames.includes(childVNode.tagName)
  );

// The grid a table is laid over: its <col>s, or else its first row's cells and
// their spans — as its <w:tblGrid> is built below.
const tableGridColumnCountOf = (tableVNode) => {
  if (!vNodeHasChildren(tableVNode)) {
    return 0;
  }
  const colgroup = tableVNode.children.find((childVNode) => childVNode.tagName === 'colgroup');
  if (colgroup && vNodeHasChildren(colgroup)) {
    return colgroup.children.filter((childVNode) => childVNode.tagName === 'col').length;
  }
  const rows = tableChildrenInRenderOrder(tableVNode).flatMap((childVNode) =>
    ['thead', 'tbody', 'tfoot'].includes(childVNode.tagName) && vNodeHasChildren(childVNode)
      ? childVNode.children
      : [childVNode]
  );
  const firstRow = rows.find((childVNode) => childVNode.tagName === 'tr');
  return firstRow ? gridColumnCountOfRow(firstRow) : 0;
};

const limitColumnSpan = (cellVNode, limit) => {
  const declared = declaredColumnSpanOf(cellVNode);
  if (!declared) {
    return 1;
  }
  // eslint-disable-next-line unicorn/prefer-number-coercion -- "2px" is 2, as in HTML
  const span = Math.min(Math.max(Number.parseInt(declared, 10) || 1, 1), limit);
  if (String(span) !== String(declared)) {
    cellVNode.properties.colSpan = String(span);
  }
  return span;
};

// What the spans of one document may still add to it, over all its tables: real tables stay far
// below this, and a little HTML cannot make a huge document. Every cell the HTML holds adds to it.
const spanAllowances = new WeakMap();
const spanAllowanceOf = ({ owner, cellCount }) => {
  const allowance = spanAllowances.get(owner) || { columns: 50_000, cells: 20_000 };
  allowance.columns += 8 * cellCount;
  allowance.cells += 8 * cellCount;
  spanAllowances.set(owner, allowance);
  return allowance;
};

// A document object may be rendered more than once, for a value of its own each time.
const resetSpanAllowance = (docxDocumentInstance) => {
  spanAllowances.delete(docxDocumentInstance);
};

// Rewrites the column spans that are not a count of columns, or that reach past the columns the
// table has, and drops the row spans that would fill more cells than the table can sensibly hold.
// Written back to the cells, so everything that reads a span agrees on it.
const limitSpans = ({ tableVNode, docxDocumentInstance, depth }) => {
  if (!vNodeHasChildren(tableVNode)) {
    return;
  }
  // An empty row is not written, so row spans do not count it either.
  const rows = [tableVNode, ...childrenNamed(tableVNode, ['thead', 'tbody', 'tfoot'])]
    .flatMap((parentVNode) => childrenNamed(parentVNode, ['tr']))
    .filter((rowVNode) => !isEmptyTableRow(rowVNode))
    .map((rowVNode) => childrenNamed(rowVNode, ['td', 'th']));

  rows.flat().forEach((cellVNode) => limitColumnSpan(cellVNode, MAX_TABLE_COLUMNS));

  const allowance = spanAllowanceOf({
    owner: docxDocumentInstance || tableVNode,
    cellCount: rows.flat().length,
  });
  // The deeper a table is nested, the more the indentation of its XML takes.
  const cost = 1 + Math.floor(depth / 5);
  const gridColumns = Math.min(
    tableGridColumnCountOf(tableVNode),
    MAX_TABLE_COLUMNS,
    SAFE_TABLE_COLUMNS + Math.floor(allowance.columns / cost)
  );
  allowance.columns -= cost * Math.max(0, gridColumns - SAFE_TABLE_COLUMNS);
  let columnLimit = Math.max(SAFE_TABLE_COLUMNS, gridColumns);
  rows.forEach((cells) => {
    columnLimit = Math.max(columnLimit, cells.length);
  });

  // Counted over the whole table, so a wide heading may merge its cells over a few rows.
  let cellsToFill = SAFE_TABLE_COLUMNS * rows.length;

  rows.forEach((cells) => {
    let spare = columnLimit - cells.length;
    cells.forEach((cellVNode) => {
      spare -= limitColumnSpan(cellVNode, spare + 1) - 1;

      const rowsBelow = cellVNode.properties.rowSpan - 1;
      if (rowsBelow) {
        // Below 1 or a fraction never counts down to 0, so it runs to the last row.
        const filled =
          Number.isInteger(rowsBelow) && rowsBelow > 0
            ? Math.min(rowsBelow, rows.length)
            : rows.length;
        if (filled > Math.min(cellsToFill, allowance.cells / cost)) {
          delete cellVNode.properties.rowSpan;
        } else {
          cellsToFill -= filled;
          allowance.cells -= cost * filled;
        }
      }
    });
  });
};

// A <col>'s own width in TWIPs, or undefined when it sets none.
const colWidthOf = ({ colVNode, tableWidth }) => {
  const declared =
    (colVNode.properties.style && colVNode.properties.style.width) ||
    (colVNode.properties.attributes && colVNode.properties.attributes.width) ||
    colVNode.properties.width;
  if (!declared) {
    return undefined;
  }
  const value = /^\d+(\.\d+)?$/.test(String(declared)) ? `${declared}px` : String(declared);
  const width = fixupColumnWidth(value, tableWidth);
  return typeof width === 'number' && Number.isFinite(width) ? width : undefined;
};

// Whole TWIPs that add up to exactly `total`: the last column takes the
// rounding, so the grid is as wide as the table.
const wholeWidths = ({ widths, total }) => {
  const rounded = widths.map((width) => Math.max(0, Math.round(width)));
  const drift = Math.round(total) - rounded.reduce((sum, width) => sum + width, 0);
  if (rounded.length > 0 && Math.abs(drift) <= rounded.length) {
    // Rounding up hundreds of narrow columns can add up to more than the last one has.
    rounded[rounded.length - 1] = Math.max(0, rounded.at(-1) + drift);
  }
  return rounded;
};

// Every grid column's width, in TWIPs. A fixed-layout table takes its <col>s'
// widths, sharing what they leave among the columns that set none; any other
// table is split evenly, as it always was.
const tableGridColumnWidthsOf = ({ tableVNode, tableWidth, isFixedLayout }) => {
  const count = tableGridColumnCountOf(tableVNode);
  if (!count || !(tableWidth > 0)) {
    return [];
  }
  const colgroup =
    isFixedLayout && vNodeHasChildren(tableVNode)
      ? tableVNode.children.find((childVNode) => childVNode.tagName === 'colgroup')
      : undefined;
  const cols =
    colgroup && vNodeHasChildren(colgroup)
      ? colgroup.children.filter((childVNode) => childVNode.tagName === 'col')
      : [];
  if (cols.length !== count) {
    return wholeWidths({ widths: new Array(count).fill(tableWidth / count), total: tableWidth });
  }
  const declared = cols.map((col) => colWidthOf({ colVNode: col, tableWidth }));
  const set = declared.reduce((sum, width) => sum + (width || 0), 0);
  const unset = declared.filter((width) => width === undefined).length;
  const share = unset ? Math.max(0, tableWidth - set) / unset : 0;
  return wholeWidths({
    widths: declared.map((width) => (width === undefined ? share : width)),
    total: unset ? Math.max(tableWidth, set) : set,
  });
};

const buildTable = async (vNode, attributes, docxDocumentInstance) => {
  limitSpans({ tableVNode: vNode, docxDocumentInstance, depth: attributes.tableDepth || 0 });
  const tableFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tbl');
  const modifiedAttributes = { ...attributes };
  const exactPixelBorders = docxDocumentInstance.browserLayout;
  // Indent, wrap, fixed layout and repeating header rows are browserLayout features.
  const { browserLayout } = layoutOf(docxDocumentInstance);
  // A nested table lays out on its own; it does not inherit its parent's fixed layout or grid.
  delete modifiedAttributes.tableLayout;
  delete modifiedAttributes.tableGridColumnWidths;
  if (isVNode(vNode) && vNode.properties) {
    const tableAttributes = vNode.properties.attributes || {};
    const tableStyles = vNode.properties.style || {};

    let {
      size: borderSize,
      stroke: borderStrike,
      color: borderColor,
    } = docxDocumentInstance.tableBorders;
    const tableBorders = {
      strokes: { ...setUpDirectionalBorderStroke(borderStrike) },
      colors: { ...setUpDirectionalBorderColor(borderColor) },
    };
    const tableCellBorders = {
      // nil here because we dont know if borders will be given.
      // If not, then we dont want to have any border
      strokes: setUpDirectionalBorderStroke(borderStrike),
      colors: setUpDirectionalBorderColor(borderColor),
    };
    if (borderSize > 0) {
      setUpDirectionalBorderSize(tableBorders, borderSize);
      setUpDirectionalBorderSize(tableCellBorders, borderSize);
    }
    // eslint-disable-next-line no-restricted-globals
    if (!isNaN(tableAttributes.border)) {
      modifiedAttributes.isTableBorderAttributeGiven = true;
      const parsedNumber = parseInt(tableAttributes.border);
      // if border is kept as non-zero element, we change the borderSize
      if (parsedNumber) {
        borderSize = parsedNumber;
        // by default the borderStrike is solid if border attribute is present
        const { stroke } = defaultTableBorderAttributeOptions;
        borderStrike = stroke;
        setUpDirectionalBorderSize(tableBorders, parsedNumber);
        tableBorders.strokes = setUpDirectionalBorderStroke(borderStrike);
        tableBorders.colors = setUpDirectionalBorderColor(borderColor);

        // in such cases, the inner cells also get a border of size 1
        // these are not overwritten by the css border property of table tag
        setUpDirectionalBorderSize(tableCellBorders, 1);
        tableCellBorders.strokes = setUpDirectionalBorderStroke(borderStrike);
        tableCellBorders.colors = setUpDirectionalBorderColor(borderColor);
      }
    } else if (tableAttributes.border) {
      modifiedAttributes.isTableBorderAttributeGiven = true;

      const { stroke, size } = defaultTableBorderAttributeOptions;

      // here we have passed a string which is not 0. In such cases, the borderSize becomes 1
      borderSize = size;
      // the srtoke is solid by default
      borderStrike = stroke;

      setUpDirectionalBorderSize(tableBorders, borderSize);
      tableBorders.strokes = setUpDirectionalBorderStroke(borderStrike);
      tableBorders.colors = setUpDirectionalBorderColor(borderColor);

      // in such cases, the inner cells also get a border of size 1
      // these are not overwritten by the css border property of table tag
      setUpDirectionalBorderSize(tableCellBorders, 1);

      tableCellBorders.strokes = setUpDirectionalBorderStroke(borderStrike);
      tableCellBorders.colors = setUpDirectionalBorderColor(borderColor);
    }

    if (Object.keys(tableStyles).length !== 0) {
      for (const tableStyle of Object.keys(tableStyles)) {
        if (tableStyle === 'border') {
          const [cssSize, cssStroke, cssColor] = cssBorderParser(
            tableStyles.border,
            docxDocumentInstance.tableBorders,
            exactPixelBorders
          );
          borderSize = cssSize ?? borderSize;
          borderColor = cssColor || borderColor;
          borderStrike = cssStroke || borderStrike;
          // TODO: Remove these comments when handling left and right borders
          setUpDirectionalBorderSize(tableBorders, borderSize);
          tableBorders.strokes = { ...setUpDirectionalBorderStroke(borderStrike) };
          tableBorders.colors = { ...setUpDirectionalBorderColor(borderColor) };
        } else if (tableStyle === 'border-collapse') {
          if (tableStyles[tableStyle] === 'collapse') {
            tableBorders.insideV = borderSize;
            tableBorders.insideH = borderSize;
            tableBorders.strokes = {
              ...tableBorders.strokes,
              insideH: borderStrike,
              insideV: borderStrike,
            };
            tableBorders.colors = {
              ...tableBorders.colors,
              insideH: borderColor,
              insideV: borderColor,
            };
          } else {
            tableBorders.insideV = 0;
            tableBorders.insideH = 0;
          }
        } else if (tableStyle === 'border-width') {
          setUpDirectionalBorderSize(
            tableBorders,
            borderSizeParser(tableStyles['border-width'], exactPixelBorders)
          );
        } else if (tableStyle === 'border-style') {
          tableBorders.strokes = {
            ...setUpDirectionalBorderStroke(borderStyleParser(tableStyles['border-style'])),
          };
        } else if (tableStyle === 'border-color') {
          tableBorders.colors = {
            ...setUpDirectionalBorderColor(fixupColorCode(tableStyles['border-color'])),
          };
        } else if (tableStyle === 'border-left') {
          const [borderThickness, borderStroke, borderStrokeColor] = cssBorderParser(
            tableStyles['border-left'],
            undefined,
            exactPixelBorders
          );
          tableBorders.left = borderThickness;
          tableBorders.colors = { ...tableBorders.colors, left: borderStrokeColor };
          tableBorders.strokes = { ...tableBorders.strokes, left: borderStroke };
        } else if (tableStyle === 'border-right') {
          const [borderThickness, borderStroke, borderStrokeColor] = cssBorderParser(
            tableStyles['border-right'],
            undefined,
            exactPixelBorders
          );
          tableBorders.right = borderThickness;
          tableBorders.colors = { ...tableBorders.colors, right: borderStrokeColor };
          tableBorders.strokes = { ...tableBorders.strokes, right: borderStroke };
        } else if (tableStyle === 'border-top') {
          const [borderThickness, borderStroke, borderStrokeColor] = cssBorderParser(
            tableStyles['border-top'],
            undefined,
            exactPixelBorders
          );
          tableBorders.top = borderThickness;
          tableBorders.colors = { ...tableBorders.colors, top: borderStrokeColor };
          tableBorders.strokes = { ...tableBorders.strokes, top: borderStroke };
        } else if (tableStyle === 'border-bottom') {
          const [borderThickness, borderStroke, borderStrokeColor] = cssBorderParser(
            tableStyles['border-bottom'],
            undefined,
            exactPixelBorders
          );
          tableBorders.bottom = borderThickness;
          tableBorders.colors = { ...tableBorders.colors, bottom: borderStrokeColor };
          tableBorders.strokes = { ...tableBorders.strokes, bottom: borderStroke };
        } else if (tableStyle === 'border-left-color') {
          tableBorders.colors = {
            ...tableBorders.colors,
            left: fixupColorCode(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-right-color') {
          tableBorders.colors = {
            ...tableBorders.colors,
            right: fixupColorCode(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-top-color') {
          tableBorders.colors = {
            ...tableBorders.colors,
            top: fixupColorCode(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-bottom-color') {
          tableBorders.colors = {
            ...tableBorders.colors,
            bottom: fixupColorCode(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-left-width') {
          tableBorders.left = borderSizeParser(tableStyles[tableStyle], exactPixelBorders);
        } else if (tableStyle === 'border-right-width') {
          tableBorders.right = borderSizeParser(tableStyles[tableStyle], exactPixelBorders);
        } else if (tableStyle === 'border-top-width') {
          tableBorders.top = borderSizeParser(tableStyles[tableStyle], exactPixelBorders);
        } else if (tableStyle === 'border-bottom-width') {
          tableBorders.bottom = borderSizeParser(tableStyles[tableStyle], exactPixelBorders);
        } else if (tableStyle === 'border-left-style') {
          tableBorders.strokes = {
            ...tableBorders.strokes,
            left: borderStyleParser(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-right-style') {
          tableBorders.strokes = {
            ...tableBorders.strokes,
            right: borderStyleParser(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-top-style') {
          tableBorders.strokes = {
            ...tableBorders.strokes,
            top: borderStyleParser(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'border-bottom-style') {
          tableBorders.strokes = {
            ...tableBorders.strokes,
            bottom: borderStyleParser(tableStyles[tableStyle]),
          };
        } else if (tableStyle === 'margin-left' && browserLayout) {
          // <w:tblInd> is the distance from the text margin to the table's
          // leading edge, so it only takes a non-negative absolute length — a
          // table cannot hang into the page margin this way.
          const tableIndent = absoluteLengthToTWIP(tableStyles[tableStyle]);
          if (tableIndent !== undefined) {
            modifiedAttributes.tableIndent = tableIndent;
          }
        } else if (tableStyle === 'text-align') {
          // CSS text-align on tables affects cell content, not table position
          // Pass it to modifiedAttributes so cells can inherit it
          if (['left', 'right', 'center', 'justify'].includes(tableStyles[tableStyle])) {
            modifiedAttributes.textAlign = tableStyles[tableStyle];
          }
        }
      }
    }

    // The document editor's wrap (canvas task 4.8): a table the text runs
    // beside, at the margin's left or right edge (`data-wrap`), `data-wrap-gap`
    // px from it — Word's Text wrapping: Around.
    if (browserLayout && ['left', 'right'].includes(tableAttributes['data-wrap'])) {
      const gap = Number(tableAttributes['data-wrap-gap']);
      modifiedAttributes.tableFloat = {
        side: tableAttributes['data-wrap'],
        gap: Number.isFinite(gap) && gap >= 0 ? Math.min(48, gap) : 12,
      };
    }

    // Handle HTML align attribute for table position (e.g., <table align="center">)
    // This controls table position, NOT cell content alignment
    if (tableAttributes.align) {
      const alignValue = tableAttributes.align.toLowerCase();
      if (['left', 'right', 'center', 'justify'].includes(alignValue)) {
        modifiedAttributes.tableAlign = alignValue;
      }
    }

    modifiedAttributes.tableBorder = tableBorders;
    modifiedAttributes.tableCellSpacing = 0;
    if (Object.keys(tableCellBorders).length) {
      modifiedAttributes.tableCellBorder = tableCellBorders;
    }

    let minimumWidth;
    let maximumWidth;
    let width;
    // Calculate minimum width of table
    if (pixelRegex.test(tableStyles['min-width'])) {
      minimumWidth = pixelToTWIP(tableStyles['min-width'].match(pixelRegex)[1]);
    } else if (percentageRegex.test(tableStyles['min-width'])) {
      const percentageValue = tableStyles['min-width'].match(percentageRegex)[1];
      minimumWidth = Math.round((percentageValue / 100) * attributes.maximumWidth);
    }

    // Calculate maximum width of table
    if (pixelRegex.test(tableStyles['max-width'])) {
      pixelRegex.lastIndex = 0;
      maximumWidth = pixelToTWIP(tableStyles['max-width'].match(pixelRegex)[1]);
    } else if (percentageRegex.test(tableStyles['max-width'])) {
      percentageRegex.lastIndex = 0;
      const percentageValue = tableStyles['max-width'].match(percentageRegex)[1];
      maximumWidth = Math.round((percentageValue / 100) * attributes.maximumWidth);
    }

    // Calculate specified width of table
    if (pixelRegex.test(tableStyles.width)) {
      pixelRegex.lastIndex = 0;
      width = pixelToTWIP(tableStyles.width.match(pixelRegex)[1]);
    } else if (percentageRegex.test(tableStyles.width)) {
      percentageRegex.lastIndex = 0;
      const percentageValue = tableStyles.width.match(percentageRegex)[1];
      width = Math.round((percentageValue / 100) * attributes.maximumWidth);
    }

    // If width isn't supplied, we should have min-width as the width.
    if (width) {
      modifiedAttributes.width = width;
      if (maximumWidth) {
        modifiedAttributes.width = Math.min(modifiedAttributes.width, maximumWidth);
      }
      if (minimumWidth) {
        modifiedAttributes.width = Math.max(modifiedAttributes.width, minimumWidth);
      }
    } else if (minimumWidth) {
      modifiedAttributes.width = minimumWidth;
    }
    if (modifiedAttributes.width) {
      modifiedAttributes.width = Math.min(modifiedAttributes.width, attributes.maximumWidth);
    }

    if (tableStyles.height) {
      modifiedAttributes.height = fixupRowHeight(
        tableStyles.height,
        docxDocumentInstance.pageSize.height
      );
    }

    // `table-layout: fixed` keeps the columns as given. Word otherwise re-fits
    // them to their content, whatever the grid says.
    if (browserLayout && tableStyles['table-layout'] === 'fixed') {
      modifiedAttributes.tableLayout = 'fixed';
    }
  }
  // Each grid column's width, so every cell knows how wide it is — never a
  // containing table's. Read before <w:tblPr> is built, which drops the width.
  modifiedAttributes.tableGridColumnWidths = tableGridColumnWidthsOf({
    tableVNode: vNode,
    tableWidth:
      modifiedAttributes.tableLayout === 'fixed'
        ? modifiedAttributes.width || attributes.maximumWidth
        : attributes.maximumWidth,
    isFixedLayout: modifiedAttributes.tableLayout === 'fixed',
  });
  const tablePropertiesFragment = buildTableProperties(modifiedAttributes);
  tableFragment.import(tablePropertiesFragment);

  // Table to row group to row; buildTableRow passes a row's styles on to its cells.
  if (vNodeHasChildren(vNode)) {
    [
      vNode,
      ...vNode.children.filter(({ tagName }) => ['thead', 'tbody', 'tfoot'].includes(tagName)),
    ].forEach((parentVNode) => {
      cascadeStyles({ parentVNode, childVNodes: parentVNode.children, docxDocumentInstance });
    });
  }

  // We need to avoid building table grid multiple times
  // So we use a bool variable to check if in for loop
  // have we already built the grid, and add conditions accordingly
  // multiple grids can cause issue with table rendering
  let isTableGridBuilt = false;
  const rowSpanMap = new Map();
  if (vNodeHasChildren(vNode)) {
    const tableChildren = tableChildrenInRenderOrder(vNode);
    for (let index = 0; index < tableChildren.length; index++) {
      const childVNode = tableChildren[index];
      if (childVNode.tagName === 'colgroup' && !isTableGridBuilt) {
        const tableGridFragment = buildTableGrid(childVNode, modifiedAttributes);
        tableFragment.import(tableGridFragment);
        isTableGridBuilt = true;
      } else if (childVNode.tagName === 'thead') {
        for (let iteratorIndex = 0; iteratorIndex < childVNode.children.length; iteratorIndex++) {
          const grandChildVNode = childVNode.children[iteratorIndex];
          if (grandChildVNode.tagName === 'tr') {
            if (iteratorIndex === 0 && !isTableGridBuilt) {
              const tableGridFragment = buildTableGridFromTableRow(
                grandChildVNode,
                modifiedAttributes
              );
              tableFragment.import(tableGridFragment);
              // One grid per table (CT_Tbl). 1.23.3 let the <tbody> build a second one between
              // the rows, which is invalid for every caller (Word on the web can refuse to edit it).
              isTableGridBuilt = true;
            }
            const tableRowFragment = await buildTableRow(
              grandChildVNode,
              { ...modifiedAttributes, tableHeaderRow: browserLayout },
              rowSpanMap,
              docxDocumentInstance,
              setBorderIndexEquivalent(iteratorIndex, childVNode.children.length)
            );
            if (tableRowFragment) {
              tableFragment.import(tableRowFragment);
            }
          }
        }
      } else if (childVNode.tagName === 'tbody' || childVNode.tagName === 'tfoot') {
        const isFooter = childVNode.tagName === 'tfoot';
        // A rowspan never crosses into the footer, and a footer below other rows is not the
        // table's first row, so it must not take the table's top border.
        const sectionRowSpanMap = isFooter ? new Map() : rowSpanMap;
        const rowsAbove = isFooter && isTableGridBuilt ? 1 : 0;
        for (let iteratorIndex = 0; iteratorIndex < childVNode.children.length; iteratorIndex++) {
          const grandChildVNode = childVNode.children[iteratorIndex];
          if (grandChildVNode.tagName === 'tr') {
            if (iteratorIndex === 0 && !isTableGridBuilt) {
              const tableGridFragment = buildTableGridFromTableRow(
                grandChildVNode,
                modifiedAttributes
              );
              tableFragment.import(tableGridFragment);
              isTableGridBuilt = true;
            }
            const tableRowFragment = await buildTableRow(
              grandChildVNode,
              modifiedAttributes,
              sectionRowSpanMap,
              docxDocumentInstance,
              setBorderIndexEquivalent(
                iteratorIndex + rowsAbove,
                childVNode.children.length + rowsAbove
              )
            );
            if (tableRowFragment) {
              tableFragment.import(tableRowFragment);
            }
          }
        }
      } else if (childVNode.tagName === 'tr') {
        if (index === 0 && !isTableGridBuilt) {
          const tableGridFragment = buildTableGridFromTableRow(childVNode, modifiedAttributes);
          tableFragment.import(tableGridFragment);
          // One grid per table: a <thead> or <tbody> after this row must not build another.
          isTableGridBuilt = true;
        }
        const tableRowFragment = await buildTableRow(
          childVNode,
          modifiedAttributes,
          rowSpanMap,
          docxDocumentInstance,
          setBorderIndexEquivalent(index, vNode.children.length)
        );
        if (tableRowFragment) {
          tableFragment.import(tableRowFragment);
        }
      }
    }
  }
  tableFragment.up();

  return tableFragment;
};

const buildPresetGeometry = () =>
  fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'prstGeom')
    .att('prst', 'rect')
    .up();

const buildExtents = ({ width, height }) =>
  fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'ext')
    .att('cx', width)
    .att('cy', height)
    .up();

const buildOffset = () =>
  fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'off')
    .att('x', '0')
    .att('y', '0')
    .up();

const buildGraphicFrameTransform = (attributes) => {
  const graphicFrameTransformFragment = fragment({ namespaceAlias: { a: namespaces.a } }).ele(
    '@a',
    'xfrm'
  );

  const offsetFragment = buildOffset();
  graphicFrameTransformFragment.import(offsetFragment);
  const extentsFragment = buildExtents(attributes);
  graphicFrameTransformFragment.import(extentsFragment);

  graphicFrameTransformFragment.up();

  return graphicFrameTransformFragment;
};

const buildShapeProperties = (attributes) => {
  const shapeProperties = fragment({ namespaceAlias: { pic: namespaces.pic } }).ele('@pic', 'spPr');

  const graphicFrameTransformFragment = buildGraphicFrameTransform(attributes);
  shapeProperties.import(graphicFrameTransformFragment);
  const presetGeometryFragment = buildPresetGeometry();
  shapeProperties.import(presetGeometryFragment);
  // The line around the picture, after its geometry as CT_ShapeProperties
  // orders them.
  if (attributes.border) {
    shapeProperties.import(
      fragment({ namespaceAlias: { a: namespaces.a } })
        .ele('@a', 'ln')
        .att('w', String(pixelToEMU(attributes.border.width)))
        .ele('@a', 'solidFill')
        .ele('@a', 'srgbClr')
        .att('val', attributes.border.color.toUpperCase())
        .up()
        .up()
        .up()
    );
  }

  shapeProperties.up();

  return shapeProperties;
};

const buildFillRect = () =>
  fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'fillRect')
    .up();

const buildStretch = () => {
  const stretchFragment = fragment({ namespaceAlias: { a: namespaces.a } }).ele('@a', 'stretch');

  const fillRectFragment = buildFillRect();
  stretchFragment.import(fillRectFragment);

  stretchFragment.up();

  return stretchFragment;
};

const cropPart = (fraction) => String(cropUnits(fraction));

const buildSrcRectFragment = (crop = {}) =>
  fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'srcRect')
    .att('b', cropPart(crop.bottom))
    .att('l', cropPart(crop.left))
    .att('r', cropPart(crop.right))
    .att('t', cropPart(crop.top))
    .up();

const buildBinaryLargeImageOrPicture = (relationshipId, isSVG = false, transparency = 0) => {
  const blipFragment = fragment({
    namespaceAlias: { a: namespaces.a, r: namespaces.r },
  })
    .ele('@a', 'blip')
    .att('@r', 'embed', `rId${relationshipId}`)
    // FIXME: possible values 'email', 'none', 'print', 'hqprint', 'screen'
    .att('cstate', 'print');

  // Its transparency, as Word's Picture Transparency writes it: the share of
  // the picture that shows, in thousandths of a percent. Before any extension.
  if (transparency > 0) {
    blipFragment
      .ele('@a', 'alphaModFix')
      .att('amt', String(Math.round((100 - transparency) * 1000)))
      .up();
  }

  // Add SVGBlip extension for native SVG support (Office 2019+)
  if (isSVG) {
    const svgBlipExtension = fragment({
      namespaceAlias: {
        a: namespaces.a,
        r: namespaces.r,
        asvg: 'http://schemas.microsoft.com/office/drawing/2016/SVG/main',
      },
    })
      .ele('@a', 'extLst')
      .ele('@a', 'ext')
      .att('uri', '{96DAC541-7B7A-43C3-8B79-37D633B846F1}')
      .ele('@asvg', 'svgBlip')
      .att('xmlns:asvg', 'http://schemas.microsoft.com/office/drawing/2016/SVG/main')
      .att('@r', 'embed', `rId${relationshipId}`)
      .up()
      .up()
      .up();

    blipFragment.import(svgBlipExtension);
  }

  return blipFragment.up();
};

const buildBinaryLargeImageOrPictureFill = (
  relationshipId,
  isSVG = false,
  crop = {},
  transparency = 0
) => {
  const binaryLargeImageOrPictureFillFragment = fragment({
    namespaceAlias: { pic: namespaces.pic },
  }).ele('@pic', 'blipFill');
  const binaryLargeImageOrPictureFragment = buildBinaryLargeImageOrPicture(
    relationshipId,
    isSVG,
    transparency
  );
  binaryLargeImageOrPictureFillFragment.import(binaryLargeImageOrPictureFragment);
  const srcRectFragment = buildSrcRectFragment(crop);
  binaryLargeImageOrPictureFillFragment.import(srcRectFragment);
  const stretchFragment = buildStretch();
  binaryLargeImageOrPictureFillFragment.import(stretchFragment);

  binaryLargeImageOrPictureFillFragment.up();

  return binaryLargeImageOrPictureFillFragment;
};

const buildNonVisualPictureDrawingProperties = () =>
  fragment({ namespaceAlias: { pic: namespaces.pic } })
    .ele('@pic', 'cNvPicPr')
    .up();

const buildNonVisualDrawingProperties = (
  pictureId,
  pictureNameWithExtension,
  pictureDescription = ''
) =>
  fragment({ namespaceAlias: { pic: namespaces.pic } })
    .ele('@pic', 'cNvPr')
    .att('id', pictureId)
    .att('name', pictureNameWithExtension)
    .att('descr', pictureDescription)
    .up();

const buildNonVisualPictureProperties = (
  pictureId,
  pictureNameWithExtension,
  pictureDescription
) => {
  const nonVisualPicturePropertiesFragment = fragment({
    namespaceAlias: { pic: namespaces.pic },
  }).ele('@pic', 'nvPicPr');
  // TODO: Handle picture attributes
  const nonVisualDrawingPropertiesFragment = buildNonVisualDrawingProperties(
    pictureId,
    pictureNameWithExtension,
    pictureDescription
  );
  nonVisualPicturePropertiesFragment.import(nonVisualDrawingPropertiesFragment);
  const nonVisualPictureDrawingPropertiesFragment = buildNonVisualPictureDrawingProperties();
  nonVisualPicturePropertiesFragment.import(nonVisualPictureDrawingPropertiesFragment);
  nonVisualPicturePropertiesFragment.up();

  return nonVisualPicturePropertiesFragment;
};

const buildPicture = ({
  id,
  fileNameWithExtension,
  description,
  relationshipId,
  width,
  height,
  isSVG = false,
  crop,
  border,
  transparency = 0,
}) => {
  const pictureFragment = fragment({ namespaceAlias: { pic: namespaces.pic } }).ele('@pic', 'pic');
  const nonVisualPicturePropertiesFragment = buildNonVisualPictureProperties(
    id,
    fileNameWithExtension,
    description
  );
  pictureFragment.import(nonVisualPicturePropertiesFragment);
  const binaryLargeImageOrPictureFill = buildBinaryLargeImageOrPictureFill(
    relationshipId,
    isSVG,
    crop,
    transparency
  );
  pictureFragment.import(binaryLargeImageOrPictureFill);
  const shapeProperties = buildShapeProperties({ width, height, border });
  pictureFragment.import(shapeProperties);
  pictureFragment.up();

  return pictureFragment;
};

const buildGraphicData = (graphicType, attributes) => {
  const graphicDataFragment = fragment({ namespaceAlias: { a: namespaces.a } })
    .ele('@a', 'graphicData')
    .att('uri', 'http://schemas.openxmlformats.org/drawingml/2006/picture');
  if (graphicType === 'picture') {
    const pictureFragment = buildPicture(attributes);
    graphicDataFragment.import(pictureFragment);
  }
  graphicDataFragment.up();

  return graphicDataFragment;
};

const buildGraphic = (graphicType, attributes) => {
  const graphicFragment = fragment({ namespaceAlias: { a: namespaces.a } }).ele('@a', 'graphic');
  // TODO: Handle drawing type
  const graphicDataFragment = buildGraphicData(graphicType, attributes);
  graphicFragment.import(graphicDataFragment);
  graphicFragment.up();

  return graphicFragment;
};

// The drawing's own name and alt text. Word's Alt Text pane reads the alt text
// here, not off the picture inside the drawing (<pic:cNvPr>), so it is written
// on both.
const buildDrawingObjectNonVisualProperties = (pictureId, pictureName, pictureDescription) => {
  const docPrFragment = fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'docPr')
    .att('id', pictureId)
    .att('name', pictureName);
  if (pictureDescription) {
    docPrFragment.att('descr', pictureDescription);
  }
  return docPrFragment.up();
};

// Text runs beside a wrapped picture and under it (Word's Square), `distances`
// away: on the side facing the text and below.
const buildWrapSquare = (distances) =>
  fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'wrapSquare')
    .att('wrapText', 'bothSides')
    .att('distT', distances.top)
    .att('distB', distances.bottom)
    .att('distL', distances.left)
    .att('distR', distances.right)
    .up();

// Behind or in front of the text: it takes no room in the lines.
const buildWrapNone = () =>
  fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'wrapNone')
    .up();

// How far the drawing paints beyond its picture: its line, if it has one. Word
// draws a picture's line outside the picture and reserves the whole width of
// it on every side here — checked on a picture Word bordered itself
// (2026-10-23: a 6pt line, effectExtent 6pt each side, painted 6pt wider).
const buildEffectExtentFragment = (border) => {
  if (!border) {
    return fragment({ namespaceAlias: { wp: namespaces.wp } })
      .ele('@wp', 'effectExtent')
      .att('b', '0')
      .att('l', '0')
      .att('r', '0')
      .att('t', '0')
      .up();
  }
  const reach = String(pixelToEMU(border.width));
  return fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'effectExtent')
    .att('l', reach)
    .att('t', reach)
    .att('r', reach)
    .att('b', reach)
    .up();
};

const buildExtent = ({ width, height }) =>
  fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'extent')
    .att('cx', width)
    .att('cy', height)
    .up();

// Where a placed picture sits (imagePlacementOf). A wrap: at the column's
// left or right edge, level with the line it belongs to. Behind or in front:
// its offsets from the column and that line, or from the page when it is
// fixed there — what the editor measures them from. A picture with a line is
// set that line's width further in: the editor keeps the line inside the
// place it measures (a margin of the line's width, pageBlockEditor.css), Word
// draws it outside the picture's — a wrapped picture's 3px line reached into
// the line above, and Word narrowed it a word short (2026-11-03).
const lineReachOf = (border) => (border ? border.width : 0);

const buildPositionH = (placement, border) => {
  const positionFragment = fragment({ namespaceAlias: { wp: namespaces.wp } }).ele(
    '@wp',
    'positionH'
  );
  if (placement.wrap === 'left' || placement.wrap === 'right') {
    positionFragment.att('relativeFrom', 'column').ele('@wp', 'align').txt(placement.wrap).up();
  } else {
    positionFragment
      .att('relativeFrom', placement.position === 'page' ? 'page' : 'column')
      .ele('@wp', 'posOffset')
      .txt(String(pixelToEMU(placement.x + lineReachOf(border))))
      .up();
  }
  return positionFragment.up();
};

const buildPositionV = (placement, border) => {
  const wrapped = placement.wrap === 'left' || placement.wrap === 'right';
  const reach = lineReachOf(border);
  return fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'positionV')
    .att('relativeFrom', !wrapped && placement.position === 'page' ? 'page' : 'line')
    .ele('@wp', 'posOffset')
    .txt(String(pixelToEMU(wrapped ? reach : placement.y + reach)))
    .up()
    .up();
};

const buildSimplePos = () =>
  fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'simplePos')
    .att('x', '0')
    .att('y', '0')
    .up();

// A picture placed against its text (imagePlacementOf), as Word stores one:
// wrapped (Square) or behind or in front of the text (no wrap), its position,
// its place in the stack, and its distances from the text. Still a picture
// Word's Layout Options edit.
const buildAnchoredDrawing = (graphicType, attributes) => {
  const placement = attributes.placement || {
    wrap: 'left',
    gap: 12,
    position: 'text',
    x: 0,
    y: 0,
  };
  const wrapped = placement.wrap === 'left' || placement.wrap === 'right';
  const gap = String(pixelToEMU(wrapped ? placement.gap : 0));
  const distances = {
    top: '0',
    bottom: gap,
    left: placement.wrap === 'right' ? gap : '0',
    right: placement.wrap === 'left' ? gap : '0',
  };
  const anchoredDrawingFragment = fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'anchor')
    .att('distT', distances.top)
    .att('distB', distances.bottom)
    .att('distL', distances.left)
    .att('distR', distances.right)
    .att('simplePos', '0')
    .att('relativeHeight', String(attributes.relativeHeight || 251658240))
    .att('behindDoc', placement.wrap === 'behind' ? '1' : '0')
    .att('locked', '0')
    .att('layoutInCell', '1')
    .att('allowOverlap', wrapped ? '0' : '1');
  // Required by the schema even though nothing reads it while simplePos="0".
  const simplePosFragment = buildSimplePos();
  anchoredDrawingFragment.import(simplePosFragment);
  anchoredDrawingFragment.import(buildPositionH(placement, attributes.border));
  anchoredDrawingFragment.import(buildPositionV(placement, attributes.border));
  const extentFragment = buildExtent({ width: attributes.width, height: attributes.height });
  anchoredDrawingFragment.import(extentFragment);
  const effectExtentFragment = buildEffectExtentFragment(attributes.border);
  anchoredDrawingFragment.import(effectExtentFragment);
  anchoredDrawingFragment.import(wrapped ? buildWrapSquare(distances) : buildWrapNone());
  const drawingObjectNonVisualPropertiesFragment = buildDrawingObjectNonVisualProperties(
    attributes.id,
    attributes.fileNameWithExtension,
    attributes.descriptionOnDrawing ? attributes.description : undefined
  );
  anchoredDrawingFragment.import(drawingObjectNonVisualPropertiesFragment);
  const graphicFragment = buildGraphic(graphicType, attributes);
  anchoredDrawingFragment.import(graphicFragment);

  anchoredDrawingFragment.up();

  return anchoredDrawingFragment;
};

const buildInlineDrawing = (graphicType, attributes) => {
  const inlineDrawingFragment = fragment({ namespaceAlias: { wp: namespaces.wp } })
    .ele('@wp', 'inline')
    .att('distB', '0')
    .att('distL', '0')
    .att('distR', '0')
    .att('distT', '0');

  const extentFragment = buildExtent({ width: attributes.width, height: attributes.height });
  inlineDrawingFragment.import(extentFragment);
  const effectExtentFragment = buildEffectExtentFragment(attributes.border);
  inlineDrawingFragment.import(effectExtentFragment);
  const drawingObjectNonVisualPropertiesFragment = buildDrawingObjectNonVisualProperties(
    attributes.id,
    attributes.fileNameWithExtension,
    attributes.descriptionOnDrawing ? attributes.description : undefined
  );
  inlineDrawingFragment.import(drawingObjectNonVisualPropertiesFragment);
  const graphicFragment = buildGraphic(graphicType, attributes);
  inlineDrawingFragment.import(graphicFragment);

  inlineDrawingFragment.up();

  return inlineDrawingFragment;
};

const buildDrawing = (inlineOrAnchored = false, graphicType, attributes) => {
  const drawingFragment = fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'drawing');
  const inlineOrAnchoredDrawingFragment = inlineOrAnchored
    ? buildInlineDrawing(graphicType, attributes)
    : buildAnchoredDrawing(graphicType, attributes);
  drawingFragment.import(inlineOrAnchoredDrawingFragment);
  drawingFragment.up();

  return drawingFragment;
};

export {
  buildParagraph,
  cascadeStyles,
  buildTable,
  resetSpanAllowance,
  buildNumberingInstances,
  buildLineBreak,
  buildIndentation,
  buildTextElement,
  buildBold,
  buildItalics,
  buildUnderline,
  processImageSource,
  buildDrawing,
  fixupLineHeight,
};
