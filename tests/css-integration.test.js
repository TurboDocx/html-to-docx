/**
 * End-to-end integration tests for CSS stylesheet support.
 *
 * Drives the full public API (HTMLtoDOCX) with documentOptions.css and embedded
 * <style> tags, then inspects the generated document.xml to confirm the resolved
 * styling reached the DOCX output.
 */

import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

describe('CSS stylesheet support - end to end', () => {
  test('documentOptions.css colors a matching paragraph run', async () => {
    const html = '<p class="title">Quarterly Report</p>';
    const css = '.title { color: #ff0000; }';

    const buffer = await HTMLtoDOCX(html, null, { css, deterministicIds: true });
    const parsed = await parseDOCX(buffer);

    expect(parsed.xml).toContain('<w:color w:val="ff0000"');
  });

  test('type selector from stylesheet applies text-align to a paragraph', async () => {
    const html = '<p>Centered</p>';
    const css = 'p { text-align: center; }';

    const buffer = await HTMLtoDOCX(html, null, { css, deterministicIds: true });
    const { xml } = await parseDOCX(buffer);

    expect(xml).toContain('<w:jc w:val="center"');
  });

  test('embedded <style> tag styles the body and does not leak as text', async () => {
    const html = '<style>p { color: #00aa00; }</style><p>Body text</p>';

    const buffer = await HTMLtoDOCX(html, null, { css: '', deterministicIds: true });
    const parsed = await parseDOCX(buffer);

    expect(parsed.xml).toContain('<w:color w:val="00aa00"');
    expect(parsed.xml).not.toContain('color: #00aa00'); // raw CSS text not rendered
  });

  test('inline style still overrides a matching stylesheet rule end to end', async () => {
    const html = '<p style="color: #0000ff;">Inline wins</p>';
    const css = 'p { color: #ff0000; }';

    const buffer = await HTMLtoDOCX(html, null, { css, deterministicIds: true });
    const parsed = await parseDOCX(buffer);

    expect(parsed.xml).toContain('<w:color w:val="0000ff"');
  });

  test('css applies to header and footer fragments', async () => {
    const html = '<p>Body</p>';
    const headerHTML = '<p class="hdr">Header</p>';
    const footerHTML = '<p class="ftr">Footer</p>';
    // text-align is a paragraph-level property (w:jc) that renders in header and
    // footer fragments, proving the stylesheet reaches those converters too.
    const css = '.hdr { text-align: right; } .ftr { text-align: center; }';

    const buffer = await HTMLtoDOCX(
      html,
      headerHTML,
      { css, header: true, footer: true, deterministicIds: true },
      footerHTML
    );

    // header*.xml / footer*.xml live alongside document.xml in the zip
    const zip = await JSZip.loadAsync(buffer);
    const names = Object.keys(zip.files);
    const headerName = names.find((n) => /word\/header\d*\.xml$/.test(n));
    const footerName = names.find((n) => /word\/footer\d*\.xml$/.test(n));
    const headerXml = await zip.file(headerName).async('string');
    const footerXml = await zip.file(footerName).async('string');

    expect(headerXml).toContain('<w:jc w:val="right"');
    expect(footerXml).toContain('<w:jc w:val="center"');
  });

  test('richer CSS properties from a stylesheet render (font, size, background)', async () => {
    // Guards the property list documented in the README / example.
    const html = '<table><tr><th class="hd">Region</th></tr></table>';
    const css = `
      .hd {
        font-family: 'Georgia';
        font-size: 14pt;
        color: #ffffff;
        background-color: #1a3c7a;
      }
    `;

    const buffer = await HTMLtoDOCX(html, null, { css, deterministicIds: true });
    const { xml } = await parseDOCX(buffer);

    expect(xml).toContain('Georgia'); // font-family -> w:rFonts
    expect(xml).toMatch(/<w:sz w:val="28"/); // 14pt -> 28 half-points
    expect(xml).toMatch(/<w:shd[^>]*w:fill="1a3c7a"/); // background-color -> w:shd
    expect(xml).toContain('<w:color w:val="ffffff"'); // color
  });

  test('embedded <style> tags apply together with the css option', async () => {
    const html = '<style>p { text-align: center; }</style><p>Both</p>';
    const buffer = await HTMLtoDOCX(html, null, { css: 'p { color: #ff0000; }' });
    const parsed = await parseDOCX(buffer);

    expect(parsed.xml).toContain('<w:color w:val="ff0000"');
    expect(parsed.xml).toContain('<w:jc w:val="center"');
  });

  test.each([{}, { browserLayout: true }])(
    'embedded <style> tags do nothing without css, as before: %j',
    async (options) => {
      const html = '<style>p { color: #00aa00; }</style><p>Body text</p>';
      const { xml } = await parseDOCX(await HTMLtoDOCX(html, null, options));

      expect(xml).not.toContain('<w:color');
    }
  );

  test('css applies to a page section and its own header', async () => {
    const buffer = await HTMLtoDOCX('<div data-docx-section="0"><p>Body</p></div>', null, {
      css: 'p { text-align: center; }',
      header: true,
      sections: [{ headerHTML: '<p>Section header</p>' }],
    });
    const zip = await JSZip.loadAsync(buffer);
    const parts = await Promise.all(
      zip.file(/^word\/(document|header\d+)\.xml$/).map((file) => file.async('string'))
    );
    const styledParts = parts.filter((xml) => />(Body|Section header)</.test(xml));

    expect(styledParts).toHaveLength(2);
    styledParts.forEach((xml) => expect(xml).toMatch(/<w:jc\b[^>]*val="center"/));
  });

  test.each([false, true])(
    'a stylesheet value the library cannot read does not turn cells or text black (browserLayout: %s)',
    async (browserLayout) => {
      const html = '<table><tr><td class="plain">Cell</td></tr></table><p>Text</p>';
      const css = `
        td { background: #eeeeee; }
        .plain { background: none; background-color: var(--bg); }
        p { color: inherit; font-size: calc(1rem + 2px); }
      `;

      const buffer = await HTMLtoDOCX(html, null, { css, browserLayout, deterministicIds: true });
      const { xml } = await parseDOCX(buffer);

      expect(xml).toMatch(/<w:shd[^>]*w:fill="eeeeee"/);
      expect(xml).not.toContain('000000');
      expect(xml).not.toContain('<w:sz w:val="3"');
    }
  );

  test('no css option leaves output unchanged (backward compatible)', async () => {
    const html = '<p>Plain</p>';
    const buffer = await HTMLtoDOCX(html, null, { deterministicIds: true });
    const { xml } = await parseDOCX(buffer);
    expect(xml).toContain('Plain');
  });
});
