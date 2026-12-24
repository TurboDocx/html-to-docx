// eslint-disable-next-line import-js/no-unresolved -- installed when the run starts (latest-release.js)
import production from 'latest-release';

import corpus from '../fixtures/zero-regression/corpus.json';
import olderProbes from '../fixtures/zero-regression/probes';
import intendedDifferences from '../fixtures/production-guard/intended-differences';
import probes from '../fixtures/production-guard/probes';
import { canonicalDocx } from '../helpers/canonical-docx';

// eslint-disable-next-line import-js/no-unresolved -- as above
export { version as RELEASE } from 'latest-release/package.json';

const FIXED_DATE = new Date('2026-01-02T03:04:05.000Z');
export const TIMEOUT_MS = 60000;

// Every document of the corpus is rendered three ways: as it is, laid out as a browser would, and with
// every newer option switched on around it.
const VARIANTS = {
  'as given': (entry) => entry,
  browserLayout: (entry) => ({ ...entry, options: { ...entry.options, browserLayout: true } }),
  'every option': (entry) => ({
    ...entry,
    html: `<div data-docx-section="0">${entry.html}</div><p>Last section</p>`,
    headerHTML: entry.headerHTML ?? '<p>Running header</p>',
    options: {
      ...entry.options,
      browserLayout: true,
      header: true,
      footer: true,
      pageNumber: true,
      lineNumber: true,
      skipFirstHeaderFooter: true,
      firstPage: { headerHTML: '<p>First <b>page</b></p>', footerHTML: '' },
      sections: [
        { orientation: 'landscape', margins: { left: '1in' }, headerHTML: '<p>Own header</p>' },
      ],
      symbolFont: { checkbox: 'Noto Sans Symbols', glyph: 'Noto Sans Symbols 2' },
      table: { ...entry.options?.table, cellHeadings: true },
      numbering: { ...entry.options?.numbering, levelIndent: 675, hangingIndent: 375 },
    },
  }),
};

export const convertWith = ({ convert, entry }) => {
  // A copy each: neither converter may see what the other did to its options.
  const { html, headerHTML = null, footerHTML = null, options = {} } = structuredClone(entry);
  return convert(
    html,
    headerHTML,
    { createdAt: FIXED_DATE, modifiedAt: FIXED_DATE, ...options, deterministicIds: true },
    footerHTML
  );
};

export const covers = ({ cases }, name) =>
  cases instanceof RegExp ? cases.test(name) : cases.includes(name);

// The release's parts as this branch is meant to write them, and the entries that changed them.
export const releaseAsIntended = async ({ name, entry }) => {
  const parts = await canonicalDocx({
    buffer: await convertWith({ convert: production, entry }),
    strict: true,
  });
  const used = intendedDifferences.filter((difference) => {
    const { reason, part, from, to } = difference;
    if (!covers(difference, name) || parts[part] === undefined) return false;
    const before = parts[part];
    parts[part] = before.replaceAll(from, to);
    // Else the entry would break the guard for everyone as soon as a release has the change.
    if (parts[part].replaceAll(from, to) !== parts[part]) {
      throw new Error(`The intended difference "${reason}" also changes what it has changed`);
    }
    return parts[part] !== before;
  });
  return { parts, used };
};

const corpusCases = Object.entries(VARIANTS).flatMap(([variant, apply]) =>
  [...corpus.entries, ...olderProbes].map((entry) => [`${entry.name} (${variant})`, apply(entry)])
);
const probeCases = probes.map((entry) => [entry.name, entry]);

// Every document that is compared: `[name, { html, headerHTML, footerHTML, options }]`.
export const documents = [...probeCases, ...corpusCases];
