import { briefs, render } from './helpers/render';
import { descendants } from './helpers/ooxml-structure';

/**
 * `headerType` and `footerType` (#93). Word shows a 'first' part only in a section that says its
 * first page differs (`w:titlePg`), and an 'even' one only in a document that says its even pages
 * do (`w:evenAndOddHeaders`). Those pages are then blank for a header or footer not named for them.
 */

const TWO_SECTIONS = '<div data-docx-section="0"><p>One</p></div><p>Two</p>';

const named = (node, name) => descendants(node, name).length > 0;

// What Word shows on a section's first page, its even pages and its other ones, each as
// "header/footer". A section that names no part of a type has the one of the section before.
const shownIn = async ({ html = '<p>Body</p>', headerHTML, footerHTML, options }) => {
  const { body, part } = await render({
    html,
    headerHTML: headerHTML || '<p>Top</p>',
    footerHTML: footerHTML || '<p>Bottom</p>',
    options,
  });
  const { children: relationships } = await part('word/_rels/document.xml.rels');
  const texts = Object.fromEntries(
    await Promise.all(
      relationships
        .filter(({ attributes }) => /^(header|footer)\d+\.xml$/.test(attributes.Target))
        .map(async ({ attributes: { Id, Target } }) => [
          Id,
          briefs(await part(`word/${Target}`), 'w:t')
            .join('')
            .replace(/^t"(.*)"$/, '$1'),
        ])
    )
  );
  const evenDiffers = named(await part('word/settings.xml'), 'w:evenAndOddHeaders');
  const parts = {};
  return descendants(body, 'w:sectPr').map((section) => {
    ['header', 'footer'].forEach((kind) =>
      descendants(section, `w:${kind}Reference`).forEach(({ attributes }) => {
        parts[`${kind} ${attributes['w:type']}`] = texts[attributes['r:id']];
      })
    );
    const on = (type) =>
      ['header', 'footer'].map((kind) => parts[`${kind} ${type}`] || '').join('/');
    return {
      first: on(named(section, 'w:titlePg') ? 'first' : 'default'),
      even: on(evenDiffers ? 'even' : 'default'),
      other: on('default'),
    };
  });
};

const both = { header: true, footer: true };

describe.each([false, true])(
  'the pages that show a header or footer, browserLayout %p',
  (browserLayout) => {
    it.each([
      ['default', 'default', { first: 'Top/Bottom', even: 'Top/Bottom', other: 'Top/Bottom' }],
      ['first', 'first', { first: 'Top/Bottom', even: '/', other: '/' }],
      ['first', 'default', { first: 'Top/Bottom', even: '/Bottom', other: '/Bottom' }],
      ['default', 'first', { first: 'Top/Bottom', even: 'Top/', other: 'Top/' }],
      ['even', 'even', { first: '/', even: 'Top/Bottom', other: '/' }],
      ['even', 'default', { first: '/Bottom', even: 'Top/Bottom', other: '/Bottom' }],
      ['default', 'even', { first: 'Top/', even: 'Top/Bottom', other: 'Top/' }],
      ['first', 'even', { first: 'Top/', even: '/Bottom', other: '/' }],
    ])('a header of type %s and a footer of type %s', async (headerType, footerType, expected) => {
      await expect(
        shownIn({ options: { ...both, headerType, footerType, browserLayout } })
      ).resolves.toStrictEqual([expected]);
    });

    it.each([
      [
        { header: true, headerType: 'first' },
        { first: 'Top/', even: '/', other: '/' },
      ],
      [
        { footer: true, footerType: 'even' },
        { first: '/', even: '/Bottom', other: '/' },
      ],
      // The type of a band that is off says nothing.
      [
        { header: true, footerType: 'first' },
        { first: 'Top/', even: 'Top/', other: 'Top/' },
      ],
      [
        { footer: true, headerType: 'even' },
        { first: '/Bottom', even: '/Bottom', other: '/Bottom' },
      ],
    ])('only one of them: %p', async (options, expected) => {
      await expect(shownIn({ options: { ...options, browserLayout } })).resolves.toStrictEqual([
        expected,
      ]);
    });
  }
);

describe('a header or footer type in a document of two sections', () => {
  it("shows a 'first' header on page 1 only", async () => {
    await expect(
      shownIn({ html: TWO_SECTIONS, options: { ...both, headerType: 'first', sections: [{}] } })
    ).resolves.toStrictEqual([
      { first: 'Top/Bottom', even: '/Bottom', other: '/Bottom' },
      { first: '/Bottom', even: '/Bottom', other: '/Bottom' },
    ]);
  });

  it("shows an 'even' header on the even pages of both", async () => {
    const section = { first: '/Bottom', even: 'Top/Bottom', other: '/Bottom' };
    await expect(
      shownIn({ html: TWO_SECTIONS, options: { ...both, headerType: 'even', sections: [{}] } })
    ).resolves.toStrictEqual([section, section]);
  });

  it("keeps the first section's own header on every page of it", async () => {
    const own = { headerHTML: '<p>Own</p>' };
    const [first] = await shownIn({
      html: TWO_SECTIONS,
      options: { ...both, headerType: 'first', sections: [own] },
    });
    expect(first).toStrictEqual({ first: 'Own/Bottom', even: 'Own/Bottom', other: 'Own/Bottom' });
    const [withFooter] = await shownIn({
      html: TWO_SECTIONS,
      options: { ...both, footerType: 'first', sections: [own] },
    });
    expect(withFooter).toStrictEqual({ first: 'Own/Bottom', even: 'Own/', other: 'Own/' });
    const [withEven] = await shownIn({
      html: TWO_SECTIONS,
      options: { ...both, footerType: 'even', sections: [own] },
    });
    expect(withEven).toStrictEqual({ first: 'Own/', even: 'Own/Bottom', other: 'Own/' });
  });
});

describe('a header or footer type together with the first page options', () => {
  it('firstPage takes the place of a first header', async () => {
    const firstPage = { headerHTML: '<p>Cover</p>', footerHTML: '<p>Cover foot</p>' };
    await expect(
      shownIn({ options: { ...both, headerType: 'first', firstPage } })
    ).resolves.toStrictEqual([{ first: 'Cover/Cover foot', even: '/Bottom', other: '/Bottom' }]);
  });

  it('skipFirstHeaderFooter keeps a default header and footer off page 1', async () => {
    await expect(
      shownIn({ options: { ...both, footerType: 'even', skipFirstHeaderFooter: true } })
    ).resolves.toStrictEqual([{ first: '/', even: 'Top/Bottom', other: 'Top/' }]);
  });

  it('writes one w:titlePg, after the line numbering', async () => {
    const { body } = await render({
      options: { header: true, headerType: 'first', lineNumber: true },
    });
    const [section] = descendants(body, 'w:sectPr');
    const names = section.children.map(({ name }) => name);
    expect(names.slice(-2)).toStrictEqual(['w:lnNumType', 'w:titlePg']);
    expect(names.filter((name) => name === 'w:titlePg')).toHaveLength(1);
  });
});
