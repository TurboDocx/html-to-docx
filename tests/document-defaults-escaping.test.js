import JSZip from 'jszip';

import HTMLtoDOCX from '../index';

const HOSTILE = 'A&B" x="1"/><w:evil/><w:x y="';
const ESCAPED = 'A&amp;B&quot; x=&quot;1&quot;/&gt;&lt;w:evil/&gt;&lt;w:x y=&quot;';

// Text where Word wants a number is not a valid document, only a harmless one: this one skips the
// check of tests/helpers/check-every-document.js.
const { default: convertUnchecked } = jest.requireActual('../index');

const readParts = async (options, convert = HTMLtoDOCX) => {
  const zip = await JSZip.loadAsync(await convert('<p>x</p>', null, options));
  const [styles, theme] = await Promise.all(
    ['word/styles.xml', 'word/theme/theme1.xml'].map((name) => zip.file(name).async('string'))
  );
  return { styles, theme };
};

describe('document defaults in styles.xml and theme1.xml', () => {
  test('font is written as text, never as markup', async () => {
    const { styles, theme } = await readParts({ font: HOSTILE });

    expect(styles).toContain(`w:ascii="${ESCAPED}"`);
    expect(theme).toContain(`typeface="${ESCAPED}"`);
    expect(styles + theme).not.toContain('<w:evil');
  });

  test.each([
    ['lang', { lang: HOSTILE }],
    ['fontSize', { fontSize: HOSTILE }],
    ['complexScriptFontSize', { complexScriptFontSize: HOSTILE }],
    ['heading spacing before', { heading: { heading1: { spacing: { before: HOSTILE } } } }],
    ['heading spacing after', { heading: { heading1: { spacing: { after: HOSTILE } } } }],
  ])('%s is written as text, never as markup', async (_name, options) => {
    const { styles } = await readParts(options, convertUnchecked);

    expect(styles).toContain(`"${ESCAPED}"`);
    expect(styles).not.toContain('<w:evil');
  });

  test('an ampersand in a font name is kept', async () => {
    const { styles } = await readParts({ font: 'Smith & Sons' });

    expect(styles).toContain('w:ascii="Smith &amp; Sons"');
  });

  test('a heading font is escaped once, not twice', async () => {
    const { styles } = await readParts({ heading: { heading1: { font: 'Smith & Sons' } } });

    expect(styles).toContain('w:ascii="Smith &amp; Sons"');
  });

  test('a name that looks like an entity keeps its literal text', async () => {
    const { styles } = await readParts({ font: 'A &lt; B' });

    expect(styles).toContain('w:ascii="A &amp;lt; B"');
  });

  test('quotes in a list of fonts are kept', async () => {
    const single = await readParts({ font: "'Open Sans', Arial" });
    const double = await readParts({ font: '"Open Sans", Arial' });

    // As 1.24.0 writes it.
    expect(single.styles).toContain(`w:ascii="'Open Sans', Arial"`);
    expect(single.theme).toContain(`typeface="'Open Sans', Arial"`);
    expect(double.styles).toContain('w:ascii="&quot;Open Sans&quot;, Arial"');
  });

  test('an escaped apostrophe keeps its literal text', async () => {
    const { styles } = await readParts({ font: 'A&apos;B' });

    expect(styles).toContain('w:ascii="A&amp;apos;B"');
  });

  test('a null heading spacing is left out', async () => {
    const { styles } = await readParts({
      heading: { heading1: { spacing: { before: null, after: null } } },
    });

    expect(styles).not.toContain('"null"');
  });

  test('ordinary values are written unchanged', async () => {
    const { styles, theme } = await readParts({
      font: 'Times New Roman',
      lang: 'fr-FR',
      fontSize: 30,
    });

    expect(styles).toContain('w:ascii="Times New Roman"');
    expect(styles).toContain('<w:lang w:val="fr-FR" w:eastAsia="fr-FR"');
    expect(styles).toContain('<w:sz w:val="30"');
    expect(theme).toContain('typeface="Times New Roman"');
  });
});
