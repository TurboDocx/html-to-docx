/**
 * text-decoration: none on a link, with browserLayout
 *
 * The Hyperlink character style underlines, so "no underline" has to be written on the run.
 */

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

const xmlOf = async (html, browserLayout = true) => {
  const { xml } = await parseDOCX(await HTMLtoDOCX(html, null, { browserLayout }));
  return xml;
};

describe('text-decoration: none', () => {
  test.each([
    ['on the link', '<p><a href="https://a.co" style="text-decoration:none">x</a></p>'],
    [
      'on the text in the link',
      '<p><a href="https://a.co"><span style="text-decoration:none">x</span></a></p>',
    ],
  ])('switches a link underline off when set %s', async (_name, html) => {
    await expect(xmlOf(html)).resolves.toContain('<w:u w:val="none"/>');
  });

  test('gives the text of a link its own colour', async () => {
    await expect(
      xmlOf('<p><a href="https://a.co" style="color:#ff0000">x</a></p>')
    ).resolves.toContain('<w:color w:val="ff0000"/>');
  });

  test('does not strike text whose parent is underlined', async () => {
    const xml = await xmlOf('<p><u>a<span style="text-decoration:none">b</span></u></p>');

    expect(xml).not.toContain('<w:strike');
  });

  test('lets text inside it be underlined', async () => {
    const xml = await xmlOf(
      '<p><span style="text-decoration:none"><span style="text-decoration:underline">b</span></span></p>'
    );

    expect(xml).toMatch(/<w:u w:val="single"/);
    expect(xml).not.toContain('<w:strike');
  });

  test('keeps the underline of a <u> in the link', async () => {
    const xml = await xmlOf(
      '<p><a href="https://a.co" style="text-decoration:none"><u>x</u></a></p>'
    );

    expect(xml).toMatch(/<w:u w:val="single"/);
    expect(xml).not.toContain('<w:u w:val="none"/>');
  });

  test('is read from text-decoration-line too', async () => {
    await expect(
      xmlOf('<p><a href="https://a.co" style="text-decoration-line:none">x</a></p>')
    ).resolves.toContain('<w:u w:val="none"/>');
  });

  test('is not written on a paragraph, where Word does not allow it', async () => {
    const xml = await xmlOf('<p style="text-decoration:none">x</p>');

    const [beforeText] = xml.split('</w:pPr>');

    expect(beforeText).toContain('<w:pPr>');
    expect(beforeText).not.toContain('<w:u ');
  });

  test('leaves an inherited link colour alone', async () => {
    const xml = await xmlOf(
      '<p style="color:#ff0000"><a href="https://a.co" style="color:inherit">x</a></p>'
    );

    expect(xml).toContain('<w:color w:val="ff0000"/>');
    expect(xml).not.toContain('<w:color w:val="000000"/>');
  });

  test('changes nothing without browserLayout', async () => {
    const html = '<p><a href="https://a.co" style="text-decoration:none">x</a></p>';

    await expect(xmlOf(html, false)).resolves.not.toContain('w:val="none"');
  });
});
