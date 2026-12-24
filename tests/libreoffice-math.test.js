/**
 * LibreOffice Check: equations
 *
 * math.test.js asserts the XML; this converts HTML with MathML to .docx, opens it in LibreOffice and
 * reads back the equations it finds. Needs soffice; runs only with RENDER_TESTS=1.
 *
 *   RENDER_TESTS=1 npx jest tests/libreoffice-math.test.js
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import HTMLtoDOCX from '../index';

const RENDER_TIMEOUT_MS = 180000;

// Skipped unless asked for; asked for without soffice, it fails rather than passing unseen.
// eslint-disable-next-line node/no-process-env
const describeRender = process.env.RENDER_TESTS === '1' ? describe : describe.skip;

// A fraction whose numerator says where the equation is.
const equation = (place, attributes = '') =>
  `<math${attributes}><mfrac><mi>${place}</mi><mn>2</mn></mfrac></math>`;

const run = (text) => `<m:r><m:t>${text}</m:t></m:r>`;

// Stands in for a real converter such as mathml2omml, for the one shape used here.
const converter = (mathml) => {
  const [, numerator, denominator] = mathml.match(/<mi>(.*)<\/mi><mn>(.*)<\/mn>/);
  return `<m:oMath><m:f><m:num>${run(numerator)}</m:num><m:den>${run(
    denominator
  )}</m:den></m:f></m:oMath>`;
};

const HEADER = `<p>${equation('header')}</p>`;
const BODY = `
  <p>before ${equation('inline')} after</p>
  ${equation('display', ' display="block"')}
  <h2>${equation('heading')}</h2>
  <ul><li>item ${equation('list')}</li></ul>
  <figure>${equation('figure')}</figure>
  <div style="color: #1a4f9c">${equation('container')}</div>
  <table>
    <tbody><tr><td>${equation('cell')}</td></tr></tbody>
    <tfoot><tr><td><p>${equation('tfoot')}</p></td></tr></tfoot>
  </table>`;

const PLACES = [
  'header',
  'inline',
  'display',
  'heading',
  'list',
  'figure',
  'container',
  'cell',
  'tfoot',
];

describeRender('equations in LibreOffice', () => {
  let workDir;
  const documents = {};

  beforeAll(async () => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'htd-math-'));
    const variants = { converted: { math: { converter } }, withoutConverter: {} };
    const files = await Promise.all(
      Object.entries(variants).map(async ([name, options]) => {
        const file = path.join(workDir, `${name}.docx`);
        fs.writeFileSync(file, await HTMLtoDOCX(BODY, HEADER, { ...options, header: true }));
        return file;
      })
    );
    const profile = `-env:UserInstallation=file://${path.join(workDir, 'profile')}`;
    execFileSync(
      'soffice',
      ['--headless', profile, '--convert-to', 'fodt', '--outdir', workDir, ...files],
      { stdio: 'pipe', timeout: RENDER_TIMEOUT_MS }
    );
    Object.keys(variants).forEach((name) => {
      documents[name] = fs.readFileSync(path.join(workDir, `${name}.fodt`), 'utf8');
    });
  }, RENDER_TIMEOUT_MS);

  afterAll(() => {
    if (workDir) fs.rmSync(workDir, { recursive: true, force: true });
  });

  test.each(PLACES)('the %s equation is a real equation with a fraction', (place) => {
    const equations = [...documents.converted.matchAll(/<math[\s>].*?<\/math>/gs)].map(String);
    const found = equations.filter((math) => math.includes(`>${place}<`));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('<mfrac>');
  });

  test('the text around an equation stays in its paragraph', () => {
    const paragraphs = [...documents.converted.matchAll(/<text:p\b.*?<\/text:p>/gs)].map(String);
    const paragraph = paragraphs.find((xml) => xml.includes('>before '));
    expect(paragraph).toContain('>inline<');
    expect(paragraph).toMatch(/after<\/text:p>$/);
  });

  test('there are no equations without a converter', () => {
    expect(documents.withoutConverter).toContain('before');
    expect(documents.withoutConverter).not.toMatch(/<math[\s>]/);
  });
});
