/* eslint-disable no-useless-escape */
import JSZip from 'jszip';
import { minify } from 'html-minifier-terser';
import { nanoid } from 'nanoid';

import createDocumentOptionsAndMergeWithDefaults from './src/utils/options-utils';
import addFilesToContainer from './src/html-to-docx';
import { hasMathConverter } from './src/utils/math';

// html-minifier-terser does not understand MathML: it drops the closing slash of
// self-closing elements such as <mspace/> (which then swallow their siblings) and trims
// meaningful whitespace after an inline element that ends with an equation.
// Equations to convert are set aside while minifying and put back untouched afterwards.
// Comments are matched too, so that a <math> inside one is not taken for an equation. An
// unclosed comment or <math> matches to the end of the input, which keeps the scan linear.
const COMMENT_OR_MATH_REGEX = /<!--[\s\S]*?(?:-->|$)|<math(?=[\s>/])[\s\S]*?(?:(<\/math\s*>)|$)/gi;

const MINIFY_OPTIONS = { collapseWhitespace: true, removeComments: true };

// A "<" that opens no tag, closing tag, comment or doctype is text, as in "must be < $5" or "a<b</p>".
// A closing tag cut off at the end of the HTML is still one. The parser does read "<b</p>" as a tag,
// up to the ">": it is text only if that takes nothing else out of a tag, such as an attribute's
// value or a picture.
const BARE_LESS_THAN =
  /<(?!\/?[a-z][\w:.-]*[\s/>]|\/[a-z][\w:.-]*$|[!?])(?:(?![a-z/])|(?=[^<>=]*(?:<\/[a-z][\w:.-]*\s*)?(?:>|$)))/gi;

// The minifier throws on HTML that browsers accept. Losing its whitespace cleanup is better than
// losing the document, so the last resort is the HTML without minifying it.
const minifyOrKeep = async (htmlString) => {
  try {
    return await minify(htmlString, MINIFY_OPTIONS);
  } catch {
    const escapedHTMLString = htmlString.replaceAll(BARE_LESS_THAN, '&lt;');
    if (escapedHTMLString === htmlString) return htmlString;
    try {
      return await minify(escapedHTMLString, MINIFY_OPTIONS);
    } catch {
      return escapedHTMLString;
    }
  }
};

const minifyHTMLString = async ({ htmlString, keepMath }) => {
  if (typeof htmlString !== 'string' && !(htmlString instanceof String)) {
    return null;
  }

  const mathFragments = [];
  // Random, so that no markup in the input can pass for a placeholder.
  const placeholderId = nanoid();
  const protectedHTMLString = String(htmlString).replaceAll(
    COMMENT_OR_MATH_REGEX,
    (match, closingMathTag) => {
      if (!keepMath || !closingMathTag) return match;
      mathFragments.push(match);
      return `<span data-math="${placeholderId}:${mathFragments.length - 1}"></span>`;
    }
  );

  // The minifier takes very long to read very long whitespace.
  const minifiedHTMLString = await minifyOrKeep(
    protectedHTMLString.replaceAll(/\s+/g, (spaces) => spaces.slice(0, 1000))
  );

  return minifiedHTMLString.replaceAll(
    new RegExp(`<span data-math="${placeholderId}:(\\d+)"></span>`, 'g'),
    (match, index) => mathFragments[Number(index)]
  );
};

async function generateContainer(
  htmlString,
  headerHTMLString,
  documentOptions = {},
  footerHTMLString
) {
  const zip = new JSZip();

  const normalizedDocumentOptions = createDocumentOptionsAndMergeWithDefaults(documentOptions);
  const keepMath = hasMathConverter(normalizedDocumentOptions.math);

  let contentHTML = htmlString;
  let headerHTML = headerHTMLString;
  let footerHTML = footerHTMLString;
  if (htmlString && !normalizedDocumentOptions['preprocessing']['skipHTMLMinify']) {
    contentHTML = await minifyHTMLString({ htmlString: contentHTML, keepMath });
  }
  if (headerHTMLString && !normalizedDocumentOptions['preprocessing']['skipHTMLMinify']) {
    headerHTML = await minifyHTMLString({ htmlString: headerHTML, keepMath });
  }
  if (footerHTMLString && !normalizedDocumentOptions['preprocessing']['skipHTMLMinify']) {
    footerHTML = await minifyHTMLString({ htmlString: footerHTML, keepMath });
  }

  // The bands that are not the document's own (page 1's, a section's) are HTML
  // too, so whitespace between their tags is minified away the same way.
  if (!normalizedDocumentOptions.preprocessing.skipHTMLMinify) {
    const minifyBands = async (bands) => {
      if (!bands || typeof bands !== 'object') return bands;
      const minified = { ...bands };
      await Promise.all(
        ['headerHTML', 'footerHTML']
          .filter((key) => bands[key])
          .map(async (key) => {
            minified[key] = await minifyHTMLString({ htmlString: bands[key], keepMath });
          })
      );
      return minified;
    };
    if (normalizedDocumentOptions.firstPage) {
      normalizedDocumentOptions.firstPage = await minifyBands(normalizedDocumentOptions.firstPage);
    }
    if (Array.isArray(normalizedDocumentOptions.sections)) {
      normalizedDocumentOptions.sections = await Promise.all(
        normalizedDocumentOptions.sections.map(minifyBands)
      );
    }
  }

  await addFilesToContainer(zip, contentHTML, normalizedDocumentOptions, headerHTML, footerHTML);

  const buffer = await zip.generateAsync({ type: 'arraybuffer' });
  if (Object.prototype.hasOwnProperty.call(globalThis, 'Buffer')) {
    // The page's own: in the browser builds a bare Buffer is the one bundled for reading pictures.
    return globalThis.Buffer.from(new Uint8Array(buffer));
  }
  if (Object.prototype.hasOwnProperty.call(globalThis, 'Blob')) {
    // eslint-disable-next-line no-undef
    return new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }
  throw new Error(
    'Add blob support using a polyfill eg https://github.com/bjornstar/blob-polyfill'
  );
}

export default generateContainer;
