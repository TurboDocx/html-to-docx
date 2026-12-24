import JSZip from 'jszip';

import HTMLtoDOCX from '../../index';
import { descendants, parseStrict } from './ooxml-structure';

/**
 * Converts, and reads the result back as nodes (see parseStrict).
 * @param {object} input What to convert.
 * @param {string} [input.html] The body.
 * @param {string|null} [input.headerHTML] The header.
 * @param {string|null} [input.footerHTML] The footer.
 * @param {object} [input.options] The document options.
 * @returns {Promise<{body: object, part: Function, text: Function, names: string[], zip: object}>}
 *   The body; `part(name)` and `text(name)` read any other part, parsed or as written.
 */
export const render = async ({
  html = '<p></p>',
  headerHTML = null,
  footerHTML = null,
  options = {},
}) => {
  const zip = await JSZip.loadAsync(await HTMLtoDOCX(html, headerHTML, options, footerHTML));
  const text = (name) => zip.file(name).async('string');
  const part = async (name) => parseStrict(await text(name));
  const document = await part('word/document.xml');
  return { body: document.children[0], part, text, names: Object.keys(zip.files), zip };
};

/**
 * A node on one line, as tests spell it: the name and attributes without the `w:` prefix, then the
 * children or the text, such as `r{rPr{b sz[val=24]} t[xml:space=preserve]"a"}`.
 * @param {object} node The node.
 * @returns {string} The line.
 */
export const brief = (node) => {
  const short = (name) => name.replace(/^w:/, '');
  const attributes = Object.entries(node.attributes)
    .filter(([name]) => name !== 'xml:space')
    .map(([name, value]) => `${short(name)}=${value}`)
    .join(' ');
  const children = node.children.map((child) => brief(child)).join(' ');
  const text = node.children.length === 0 && node.text ? JSON.stringify(node.text) : '';
  return `${short(node.name)}${attributes && `[${attributes}]`}${
    children && `{${children}}`
  }${text}`;
};

/**
 * Every descendant with a name, each on one line.
 * @param {object} node Where to look.
 * @param {string} name The name, such as `w:tcBorders`.
 * @returns {string[]} The lines.
 */
export const briefs = (node, name) => descendants(node, name).map((found) => brief(found));
