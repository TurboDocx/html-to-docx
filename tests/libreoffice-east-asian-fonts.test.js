/**
 * LibreOffice Check: the font East Asian text gets
 *
 * run-fonts-east-asia.test.js asserts the XML; this converts HTML to .docx, opens it in LibreOffice and
 * reads back the font LibreOffice applies to the Chinese, Japanese and Korean characters. It does not
 * need those fonts installed. Needs soffice; runs only with RENDER_TESTS=1.
 *
 *   RENDER_TESTS=1 npx jest tests/libreoffice-east-asian-fonts.test.js
 *
 * Related issue: https://github.com/TurboDocx/html-to-docx/issues/254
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

const HEADER = '<p><span style="font-family: Verdana">页眉</span></p>';
const FOOTER = '<p><span style="font-family: Tahoma">页脚</span></p>';
const BODY = `
  <h1 style="font-family: Georgia">标题</h1>
  <p><span style="font-family: Consolas">x = 1 # 注释</span></p>
  <p style="font-family: 'MS Gothic', serif">見出し</p>
  <p style="font-family: Consolas">a <strong>粗体</strong></p>
  <ul><li style="font-family: Consolas">列表</li></ul>
  <pre><code>コード</code></pre>
  <table>
    <tr style="font-family: Cambria"><td>한국어</td></tr>
    <tr><td style="font-family: Garamond">单元格</td></tr>
  </table>
  <p>没有字体</p>`;

// [where the font is set, the East Asian text, the font the HTML asks for]
const CASES = [
  ['a heading', '标题', 'Georgia'],
  ['a span with Latin text', '注释', 'Consolas'],
  ['a font name with a space', '見出し', 'MS Gothic'],
  ['bold text inside a styled paragraph', '粗体', 'Consolas'],
  ['a list item', '列表', 'Consolas'],
  ['<pre>', 'コード', 'Courier'],
  ['a table row', '한국어', 'Cambria'],
  ['a table cell', '单元格', 'Garamond'],
  ['the page header', '页眉', 'Verdana'],
  ['the page footer', '页脚', 'Tahoma'],
];

// The East Asian and Latin fonts set on the span holding `text` in a flat OpenDocument file.
const fontsOf = ({ odt, text }) => {
  const span = odt.match(new RegExp(`<text:span text:style-name="([^"]+)">[^<]*${text}`));
  if (!span) return { eastAsian: undefined, latin: undefined };

  const [style] = odt.match(
    new RegExp(`<style:style style:name="${span[1]}" style:family="text">.*?</style:style>`, 's')
  );

  const valueOf = (attribute) => style.match(new RegExp(` ${attribute}="([^"]+)"`))?.[1];

  // A style names a font declaration, which holds the font's real name, or since LibreOffice 26 the
  // font itself.
  const fontIn = ({ declared, family }) => {
    const name = valueOf(declared);
    const face =
      name &&
      odt.match(new RegExp(`<style:font-face style:name="${name}" svg:font-family="([^"]+)"`));
    return (face ? face[1] : valueOf(family))?.replaceAll(/&apos;|'/g, '');
  };
  return {
    eastAsian: fontIn({
      declared: 'style:font-name-asian',
      family: 'style:font-family-asian',
    }),
    latin: fontIn({ declared: 'style:font-name', family: 'fo:font-family' }),
  };
};

describeRender('East Asian fonts in LibreOffice', () => {
  let workDir;
  const documents = {};

  beforeAll(async () => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'htd-east-asian-'));
    const options = { header: true, footer: true };
    const variants = {
      default: options,
      browserLayout: { ...options, browserLayout: true },
    };
    const files = await Promise.all(
      Object.entries(variants).map(async ([name, variant]) => {
        const file = path.join(workDir, `${name}.docx`);
        fs.writeFileSync(file, await HTMLtoDOCX(BODY, HEADER, variant, FOOTER));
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

  test.each(CASES)('browserLayout: %s sets the font of %s', (_where, text, font) => {
    expect(fontsOf({ odt: documents.browserLayout, text })).toStrictEqual({
      eastAsian: font,
      latin: font,
    });
  });

  test.each(CASES)(
    'default options: %s leaves the East Asian font of %s alone',
    (_where, text, font) => {
      expect(fontsOf({ odt: documents.default, text })).toStrictEqual({
        eastAsian: undefined,
        latin: font,
      });
    }
  );

  test('text without a font of its own keeps the document font', () => {
    expect(documents.browserLayout).toContain('没有字体');
    expect(fontsOf({ odt: documents.browserLayout, text: '没有字体' }).eastAsian).toBeUndefined();
  });
});
