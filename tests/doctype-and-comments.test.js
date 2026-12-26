import { brief, briefs, render } from './helpers/render';

/**
 * What draws nothing in a browser and is not an element (#191): a doctype, an XML declaration and,
 * when the HTML is not minified, a comment. With browserLayout they add nothing to the document.
 */

const PAGE =
  '<html lang="en"><head><meta charset="UTF-8"></head><body><h1>Title</h1></body></html>';
const NOT_MINIFIED = { preprocessing: { skipHTMLMinify: true } };

// The text of each paragraph, table and so on of the body, without the section properties.
const blocks = async ({ html, ...options }) => {
  const { body } = await render({ html, options });
  return body.children
    .slice(0, -1)
    .map((block) => briefs(block, 'w:t').map((text) => text.replaceAll(/^t"?|"$/g, '')));
};

describe('a doctype, with browserLayout', () => {
  it.each([
    [`<!DOCTYPE html>${PAGE}`],
    [`<!doctype html>\n${PAGE}`],
    [
      `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">${PAGE}`,
    ],
    [`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html>${PAGE}`],
    ['<!DOCTYPE html><h1>Title</h1>'],
  ])('is not a paragraph: %s', async (html) => {
    await expect(blocks({ html, browserLayout: true })).resolves.toStrictEqual([['Title']]);
  });

  it('leaves the same document as the HTML without it', async () => {
    const options = { browserLayout: true };
    const { body } = await render({ html: `<!DOCTYPE html>${PAGE}`, options });
    const { body: expected } = await render({ html: PAGE, options });
    expect(brief(body)).toBe(brief(expected));
  });

  it('is not a paragraph of the header or the footer', async () => {
    const { part } = await render({
      headerHTML: '<!DOCTYPE html><p>Top</p>',
      footerHTML: '<!DOCTYPE html><p>Bottom</p>',
      options: { header: true, footer: true, browserLayout: true },
    });
    const [header, footer] = await Promise.all(
      ['word/header1.xml', 'word/footer1.xml'].map((name) => part(name))
    );
    expect(briefs(header, 'w:p')).toHaveLength(1);
    expect(briefs(footer, 'w:p')).toHaveLength(1);
  });

  it('alone is an empty document', async () => {
    await expect(blocks({ html: '<!DOCTYPE html>', browserLayout: true })).resolves.toHaveLength(1);
  });

  it('keeps an empty paragraph that the HTML has', async () => {
    await expect(
      blocks({ html: '<!DOCTYPE html><p></p><p>a</p>', browserLayout: true })
    ).resolves.toStrictEqual([[], ['a']]);
  });
});

describe('a comment in HTML that is not minified, with browserLayout', () => {
  const options = { ...NOT_MINIFIED, browserLayout: true };

  it.each([
    ['before a paragraph', '<!-- c --><p>a</p>', [['a']]],
    ['between paragraphs', '<p>a</p><!-- c --><p>b</p>', [['a'], ['b']]],
    ['in a container', '<div><!-- c --><p>a</p></div>', [['a']]],
    ['in a list', '<ul><!-- c --><li>a</li><!-- c --></ul>', [['a']]],
    ['in the text', '<p>a<!-- c -->b</p>', [['a', 'b']]],
  ])('%s adds nothing', async (_, html, expected) => {
    await expect(blocks({ html, ...options })).resolves.toStrictEqual(expected);
  });

  it('at the start of a <pre> keeps the newline after it', async () => {
    const { body } = await render({ html: '<pre><!-- c -->\na</pre>', options });
    expect(briefs(body, 'w:br')).toHaveLength(1);
  });
});

describe('without browserLayout', () => {
  it('a doctype is an empty paragraph, as in 1.23.3', async () => {
    await expect(blocks({ html: `<!DOCTYPE html>${PAGE}` })).resolves.toStrictEqual([
      [''],
      ['Title'],
    ]);
  });
});
