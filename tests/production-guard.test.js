// The release in production (devDependency alias): what callers have today.
import http from 'node:http';

import production from 'h2d-prod';

import HTMLtoDOCX from '../index';
import corpus from './fixtures/zero-regression/corpus.json';
import olderProbes from './fixtures/zero-regression/probes';
import intendedDifferences from './fixtures/production-guard/intended-differences';
import knownViolations from './fixtures/production-guard/known-violations';
import probes from './fixtures/production-guard/probes';
import { canonicalDocx, differences } from './helpers/canonical-docx';
import { pngOfSize } from './helpers/images';
import { structuralViolations } from './helpers/ooxml-structure';

/**
 * Production guard: every document comes out of this branch as it comes out of 1.24.0, the release
 * in production, with the default options and with the new ones. Every part of the package counts, in
 * a strict canonical form (only prefixes, attribute order and indentation are forgiven).
 *
 * - A change that is meant goes in fixtures/production-guard/intended-differences.js.
 * - A new option or attribute gets a probe in fixtures/production-guard/probes.js.
 * - Each document is also checked for structural faults (helpers/ooxml-structure.js). The faults the
 *   converter already has are listed in fixtures/production-guard/known-violations.js.
 */

const RELEASE = '1.24.0';
const FIXED_DATE = new Date('2026-01-02T03:04:05.000Z');
const TIMEOUT_MS = 60000;

// Every document of the corpus is rendered three ways: as it is, laid out as a browser would, and with
// everything 1.24.0 added switched on around it.
const VARIANTS = {
  'as given': (entry) => entry,
  browserLayout: (entry) => ({ ...entry, options: { ...entry.options, browserLayout: true } }),
  'every 1.24.0 option': (entry) => ({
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

const convertWith = ({ convert, entry }) => {
  // A copy each: neither converter may see what the other did to its options.
  const { html, headerHTML = null, footerHTML = null, options = {} } = structuredClone(entry);
  return convert(
    html,
    headerHTML,
    { createdAt: FIXED_DATE, modifiedAt: FIXED_DATE, ...options, deterministicIds: true },
    footerHTML
  );
};

const usedDifferences = new Set();

// 1.24.0's parts as this branch is meant to write them.
const asIntended = ({ name, parts }) => {
  const intended = { ...parts };
  intendedDifferences
    .filter(({ cases }) => cases === 'all' || cases.includes(name))
    .forEach((difference) => {
      const { part, from, to } = difference;
      const changed = intended[part]?.replaceAll(from, to);
      if (changed !== intended[part]) usedDifferences.add(difference);
      intended[part] = changed;
    });
  return intended;
};

const knownRules = new Set(knownViolations.map(({ rule }) => rule));

const compare = async ({ name, entry }) => {
  const expected = await canonicalDocx({
    buffer: await convertWith({ convert: production, entry }),
    strict: true,
  });
  const buffer = await convertWith({ convert: HTMLtoDOCX, entry });
  const actual = await canonicalDocx({ buffer, strict: true });
  const violations = await structuralViolations(buffer);
  return {
    differences: differences(asIntended({ name, parts: expected }), actual, RELEASE),
    violations: violations.filter(({ rule }) => !knownRules.has(rule)),
  };
};

const corpusCases = Object.entries(VARIANTS).flatMap(([variant, apply]) =>
  [...corpus.entries, ...olderProbes].map((entry) => [`${entry.name} (${variant})`, apply(entry)])
);
const probeCases = probes.map((entry) => [entry.name, entry]);

describe(`the same documents as ${RELEASE}, the release in production`, () => {
  it.each([...probeCases, ...corpusCases])(
    '%s',
    async (name, entry) => {
      await expect(compare({ name, entry })).resolves.toStrictEqual({
        differences: [],
        violations: [],
      });
    },
    TIMEOUT_MS
  );

  it('has no case name twice, so an intended difference names one document', () => {
    const names = [...probeCases, ...corpusCases].map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('has no intended difference that changes nothing', () => {
    expect(intendedDifferences.filter((entry) => !usedDifferences.has(entry))).toStrictEqual([]);
  });
});

// axios is bundled in the published release, so no mock reaches it: the downloads go to a server on
// this machine instead.
describe(`the same downloaded pictures as ${RELEASE}`, () => {
  let server;
  let origin;

  const answers = {
    '/picture.png': { status: 200, body: pngOfSize({ width: 320, height: 160 }) },
    '/unnamed': { status: 200, body: pngOfSize({ width: 32, height: 16 }) },
    '/missing.png': { status: 404, body: 'Not found' },
    '/page.png': { status: 200, body: '<!DOCTYPE html><p>Not a picture</p>' },
    '/empty.png': { status: 200, body: '' },
  };

  beforeAll(async () => {
    server = http.createServer(({ url }, response) => {
      const { status, body } = answers[url];
      response.writeHead(status);
      response.end(body);
    });
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  });

  it.each(Object.keys(answers))('%s', async (path) => {
    const source = `<img src="${origin}${path}" width="100">`;
    const entry = {
      html: `<p>In text ${source}</p>${source}<table><tr><td>${source}</td></tr></table>`,
      options: { browserLayout: true, imageProcessing: { maxRetries: 1 } },
    };
    await expect(compare({ name: path, entry })).resolves.toStrictEqual({
      differences: [],
      violations: [],
    });
  });
});

describe('the structural faults this converter is known to write', () => {
  it.each(knownViolations.map((violation) => [violation.rule, violation]))(
    'still writes: %s',
    async (rule, { html, options = {} }) => {
      const violations = await structuralViolations(await HTMLtoDOCX(html, null, options));
      // Fixed? Then delete its entry in fixtures/production-guard/known-violations.js.
      expect(violations.map((violation) => violation.rule)).toContain(rule);
    }
  );
});
