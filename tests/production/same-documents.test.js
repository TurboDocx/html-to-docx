import http from 'node:http';

import HTMLtoDOCX from '../../index';
import knownViolations from '../fixtures/production-guard/known-violations';
import { canonicalDocx, differences } from '../helpers/canonical-docx';
import { pngOfSize } from '../helpers/images';
import { structuralViolations } from '../helpers/ooxml-structure';
import { RELEASE, TIMEOUT_MS, convertWith, documents, releaseAsIntended } from './cases';

/**
 * Production guard: every document comes out of this branch as it comes out of the release npm's
 * `latest` tag names when the suite runs, with the default options and with the new ones. Every part
 * of the package counts, in a strict canonical form (only prefixes, attribute order and indentation
 * are forgiven).
 *
 * - A change that is meant goes in fixtures/production-guard/intended-differences.js. One the release
 *   already has is reported by stale-differences.test.js, not here.
 * - A new option or attribute gets a probe in fixtures/production-guard/probes.js.
 * - Each document is also checked for structural faults (helpers/ooxml-structure.js), except those
 *   the converter is known to write (fixtures/production-guard/known-violations.js).
 */

const knownRules = new Set(knownViolations.map(({ rule }) => rule));

const compare = async ({ name, entry }) => {
  const expected = await releaseAsIntended({ name, entry });
  const buffer = await convertWith({ convert: HTMLtoDOCX, entry });
  const actual = await canonicalDocx({ buffer, strict: true });
  const violations = await structuralViolations(buffer);
  return {
    differences: differences(expected.parts, actual, RELEASE),
    violations: violations.filter(({ rule }) => !knownRules.has(rule)),
  };
};

describe(`the same documents as ${RELEASE}, the release in production`, () => {
  it.each(documents)(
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
    const names = documents.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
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
      options: {
        browserLayout: true,
        imageProcessing: { maxRetries: 1, allowPrivateNetwork: true },
      },
    };
    await expect(compare({ name: path, entry })).resolves.toStrictEqual({
      differences: [],
      violations: [],
    });
  });
});
