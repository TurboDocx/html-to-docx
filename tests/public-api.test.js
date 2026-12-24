/**
 * The converter as callers use it: what it takes, what it makes of the wrong thing, and the parts of
 * the package that come from the options.
 */
import { descendants } from './helpers/ooxml-structure';
import { briefs, render } from './helpers/render';

const texts = (node) => descendants(node, 'w:t').map(({ text }) => text);
const textOf = async (input) => {
  const { body } = await render(input);
  return texts(body);
};

describe('the HTML', () => {
  it.each([
    { what: 'a fragment', html: '<p>a</p>', text: ['a'] },
    { what: 'bare text', html: 'a', text: ['a'] },
    { what: 'an unclosed element', html: '<p>a', text: ['a'] },
    { what: 'a stray closing tag', html: 'a</p>b', text: ['a', 'b'] },
    { what: 'entities', html: '<p>a&nbsp;&lt;&amp;&eacute;</p>', text: ['a\u00A0<&é'] },
    { what: 'white space only', html: ' \n\t ', text: [''] },
    { what: 'nothing', html: '', text: [''] },
  ])('takes $what', async ({ html, text }) => {
    await expect(textOf({ html })).resolves.toStrictEqual(text);
  });

  // eslint-disable-next-line unicorn/new-for-builtins, no-new-wrappers -- the converter takes both
  it.each([new String('<p>a</p>')])('takes a String object', async (html) => {
    await expect(textOf({ html })).resolves.toStrictEqual(['a']);
  });

  it.each([null, 123, true, {}, []])('makes an empty document of %p', async (html) => {
    await expect(textOf({ html })).resolves.toStrictEqual(['']);
  });

  // The minifier rejects the markup, and the converter carries on without any of it.
  it.each(['<', '<p>lost</p><p a=b a=c <b>x'])(
    'makes an empty document of %p, unless told not to minify',
    async (html) => {
      await expect(textOf({ html })).resolves.toStrictEqual(['']);
      await expect(
        textOf({ html, options: { preprocessing: { skipHTMLMinify: true } } })
      ).resolves.not.toStrictEqual(['']);
    }
  );

  it('keeps the white space between elements only when told not to minify', async () => {
    const html = '<p>a  <b>b</b></p>';
    await expect(textOf({ html })).resolves.toStrictEqual(['a ', 'b']);
    await expect(
      textOf({ html, options: { preprocessing: { skipHTMLMinify: true } } })
    ).resolves.toStrictEqual(['a  ', 'b']);
  });
});

describe('the options', () => {
  it.each([undefined, {}, { unknown: 1 }, 'text', 7])('takes %p', async (options) => {
    await expect(textOf({ html: '<p>a</p>', options })).resolves.toStrictEqual(['a']);
  });

  it('takes the default for each one that is null', async () => {
    const names = `title subject creator keywords description lastModifiedBy revision createdAt
      modifiedAt font fontSize complexScriptFontSize direction heading imageProcessing numbering lang
      pageSize margins table symbolFont headerType footerType`
      .trim()
      .split(/\s+/);
    const fixed = { deterministicIds: true };
    const html = '<h1>a</h1><ol><li>b</li></ol><table><tr><td>c</td></tr></table>';
    const [withNulls, withDefaults] = await Promise.all(
      [Object.fromEntries(names.map((name) => [name, null])), {}].map((options) =>
        render({ html, options: { ...fixed, ...options } })
      )
    );
    const parts = ['document', 'styles', 'numbering', 'fontTable', 'settings'];
    const read = ({ text }) => Promise.all(parts.map((part) => text(`word/${part}.xml`)));
    await expect(read(withNulls)).resolves.toStrictEqual(await read(withDefaults));
  });
});

describe('the fonts and the list indents', () => {
  it('has every font of the text in the font table', async () => {
    const { part } = await render({
      html: '<p style="font-family: Foo">a</p><p style="font-family: Bar, serif">b</p>',
    });
    const names = descendants(await part('word/fontTable.xml'), 'w:font').map(
      ({ attributes }) => attributes['w:name']
    );
    expect(names).toStrictEqual(expect.arrayContaining(['Foo', 'Bar']));
  });

  it.each([-5, 'x', null])('indents a list as usual for an indent of %p', async (indent) => {
    const { part } = await render({
      html: '<ul><li>a</li></ul>',
      options: { numbering: { levelIndent: indent, hangingIndent: indent } },
    });
    expect(briefs(await part('word/numbering.xml'), 'w:ind')[0]).toBe('ind[left=720 hanging=360]');
  });
});

describe('the heading styles', () => {
  it('take only the space that is given', async () => {
    const { part } = await render({
      options: {
        heading: {
          heading1: { spacing: null },
          heading2: { spacing: { before: 0 } },
          heading3: { spacing: { after: 0 } },
        },
      },
    });
    const styles = descendants(await part('word/styles.xml'), 'w:style');
    const spacing = (id) =>
      briefs(
        styles.find(({ attributes }) => attributes['w:styleId'] === id),
        'w:spacing'
      );
    expect(['Heading1', 'Heading2', 'Heading3'].map((id) => spacing(id))).toStrictEqual([
      [],
      ['spacing[before=0]'],
      ['spacing[after=0]'],
    ]);
  });
});

describe('docProps/core.xml', () => {
  const properties = async (options) => {
    const { part } = await render({ options });
    const { children } = await part('docProps/core.xml');
    return Object.fromEntries(children.map(({ name, text }) => [name, text]));
  };

  it('has what the options say', async () => {
    await expect(
      properties({
        title: 'Title',
        subject: 'Subject',
        creator: 'Creator',
        keywords: ['one', 'two'],
        description: 'Description',
        lastModifiedBy: 'Editor',
        revision: 3,
        createdAt: new Date(0),
        modifiedAt: new Date(1000),
      })
    ).resolves.toStrictEqual({
      'dc:title': 'Title',
      'dc:subject': 'Subject',
      'dc:creator': 'Creator',
      'cp:keywords': 'one, two',
      'dc:description': 'Description',
      'cp:lastModifiedBy': 'Editor',
      'cp:revision': '3',
      'dcterms:created': '1970-01-01T00:00:00.000Z',
      'dcterms:modified': '1970-01-01T00:00:01.000Z',
    });
  });

  it('credits the converter, and dates the document now, without them', async () => {
    const found = await properties({});
    expect(found).toMatchObject({
      'dc:title': '',
      'dc:creator': 'Powered by TurboDocx html-to-docx',
      'cp:keywords': 'Powered by TurboDocx html-to-docx',
      'cp:revision': '1',
    });
    ['dcterms:created', 'dcterms:modified'].forEach((name) => {
      expect(Math.abs(Date.now() - Date.parse(found[name]))).toBeLessThan(60000);
    });
  });

  it('dates the document now when a date is not a Date', async () => {
    const found = await properties({ createdAt: '2020-01-01', modifiedAt: 1577836800000 });
    ['dcterms:created', 'dcterms:modified'].forEach((name) => {
      expect(Math.abs(Date.now() - Date.parse(found[name]))).toBeLessThan(60000);
    });
  });

  it('leaves the keywords out when they are not a list', async () => {
    await expect(properties({ keywords: 'one' })).resolves.not.toHaveProperty(['cp:keywords']);
  });
});

describe('the header and the footer', () => {
  const HEADER = '<p>Top</p>';
  const FOOTER = '<p>Bottom</p>';
  const bands = async (input) => {
    const { body, part, names } = await render({ html: '<p>a</p>', ...input });
    const files = names.filter((name) => /^word\/(header|footer)\d+\.xml$/.test(name));
    const roots = await Promise.all(files.map((name) => part(name)));
    return {
      text: Object.fromEntries(files.map((name, index) => [name.slice(5), texts(roots[index])])),
      references: ['w:headerReference', 'w:footerReference'].flatMap((name) =>
        briefs(body, name).map((line) => line.replace(/ r:id=rId\d+|r:id=rId\d+ /, ''))
      ),
    };
  };

  it.each([
    { options: {}, text: {}, references: [] },
    {
      options: { header: true },
      text: { 'header1.xml': ['Top'] },
      references: ['headerReference[type=default]'],
    },
    {
      options: { footer: true },
      text: { 'footer1.xml': ['Bottom'] },
      references: ['footerReference[type=default]'],
    },
    {
      options: { header: true, headerType: 'even', footer: true, footerType: 'first' },
      text: { 'header1.xml': ['Top'], 'footer1.xml': ['Bottom'] },
      references: ['headerReference[type=even]', 'footerReference[type=first]'],
    },
  ])('with $options', async ({ options, text, references }) => {
    await expect(bands({ headerHTML: HEADER, footerHTML: FOOTER, options })).resolves.toStrictEqual(
      { text, references }
    );
  });

  it.each([
    { options: { footer: true }, header: undefined, footer: [] },
    { options: { footer: true, pageNumber: true }, footer: ['fldSimple[instr=PAGE]{r}'] },
    {
      options: { header: true, footer: true, pageNumber: true },
      header: [],
      footer: ['fldSimple[instr=PAGE]{r}'],
    },
  ])('have the page number in the footer only: $options', async ({ options, header, footer }) => {
    const { names, part } = await render({ options });
    expect(names.includes('word/header1.xml')).toBe(header !== undefined);
    expect(briefs(await part('word/footer1.xml'), 'w:fldSimple')).toStrictEqual(footer);
  });

  it.each([{ header: true }, { footer: true }])(
    'can be left off the first page, with only one of them: %p',
    async (options) => {
      const { body } = await render({ options: { ...options, skipFirstHeaderFooter: true } });
      expect(briefs(body, 'w:titlePg')).toStrictEqual(['titlePg']);
    }
  );

  it('are empty when they are asked for without HTML', async () => {
    await expect(bands({ options: { header: true, footer: true } })).resolves.toMatchObject({
      text: { 'header1.xml': [], 'footer1.xml': [] },
    });
  });
});
