/**
 * LibreOffice Check: text styles inherited from a container
 *
 * container-style-inheritance.test.js asserts the XML; this converts HTML to .docx, opens it in
 * LibreOffice and reads back the look LibreOffice applies to the text. Needs soffice; runs only with
 * RENDER_TESTS=1.
 *
 *   RENDER_TESTS=1 npx jest tests/libreoffice-container-styles.test.js
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/268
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

const BODY = `
  <div style="font-family: Arial; color: #1a4f9c; font-size: 20px">
    bare text
    <p>paragraph <strong>bold run</strong></p>
    <p style="color: #00aa00">own color</p>
    <h2>heading</h2>
    <pre>code</pre>
    <section style="font-size: 2em"><p>nested section</p></section>
    <ul><li>item<ol><li>nested item</li></ol></li></ul>
    <table>
      <tbody><tr><td>cell</td></tr></tbody>
      <tfoot style="color: #aa0000"><tr><td>footer cell</td></tr></tfoot>
    </table>
  </div>
  <div style="font-weight: normal; font-style: normal"><b>still bold</b><em>still italic</em></div>
  <p>outside</p>`;

const CONTAINER = { font: 'Arial', color: '#1a4f9c', size: '15pt' };

// [the text, the look it has in a browser]
const CASES = [
  ['bare text', CONTAINER],
  ['paragraph ', CONTAINER],
  ['bold run', { ...CONTAINER, weight: 'bold' }],
  ['own color', { ...CONTAINER, color: '#00aa00' }],
  ['heading', { font: 'Arial', color: '#1a4f9c' }],
  ['code', { ...CONTAINER, font: 'Courier' }],
  ['nested section', { ...CONTAINER, size: '30pt' }],
  ['item', CONTAINER],
  ['nested item', CONTAINER],
  ['cell', CONTAINER],
  ['footer cell', { ...CONTAINER, color: '#aa0000' }],
  ['still bold', { weight: 'bold', style: 'normal' }],
  ['still italic', { weight: 'normal', style: 'italic' }],
  ['outside', {}],
];

// The look set on the text itself in a flat OpenDocument file; {} when it only has the document's.
const lookOf = ({ odt, text }) => {
  const span = odt.match(new RegExp(`<text:span text:style-name="([^"]+)">\\s*${text}\\s*<`));
  if (!span) return {};
  const [style] = odt.match(
    new RegExp(`<style:style style:name="${span[1]}" style:family="text">.*?</style:style>`, 's')
  );
  const attributes = {
    // The name of a declared font, or since LibreOffice 26 its family.
    font: '(?:style:font-name|fo:font-family)',
    color: 'fo:color',
    size: 'fo:font-size',
    weight: 'fo:font-weight',
    style: 'fo:font-style',
  };
  return Object.fromEntries(
    Object.entries(attributes)
      .map(([name, attribute]) => [
        name,
        style.match(new RegExp(` ${attribute}="([^"]+)"`))?.[1].replaceAll('&apos;', ''),
      ])
      .filter(([, value]) => value !== undefined)
  );
};

describeRender('container styles in LibreOffice', () => {
  let workDir;
  let odt;

  beforeAll(async () => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'htd-container-'));
    const file = path.join(workDir, 'container.docx');
    fs.writeFileSync(file, await HTMLtoDOCX(BODY, null, { browserLayout: true }));
    const profile = `-env:UserInstallation=file://${path.join(workDir, 'profile')}`;
    execFileSync(
      'soffice',
      ['--headless', profile, '--convert-to', 'fodt', '--outdir', workDir, file],
      { stdio: 'pipe', timeout: RENDER_TIMEOUT_MS }
    );
    odt = fs.readFileSync(path.join(workDir, 'container.fodt'), 'utf8');
  }, RENDER_TIMEOUT_MS);

  afterAll(() => {
    if (workDir) fs.rmSync(workDir, { recursive: true, force: true });
  });

  test.each(CASES)('"%s" looks as it does in a browser', (text, look) => {
    expect(odt).toMatch(new RegExp(`>\\s*${text}\\s*<`));
    expect(lookOf({ odt, text })).toStrictEqual(look);
  });
});
