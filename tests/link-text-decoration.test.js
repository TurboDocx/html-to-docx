/**
 * A link's own inline style, with browserLayout
 *
 * The Hyperlink character style underlines, so "no underline" has to be written on the run.
 * Without browserLayout, and for a value the converter does not read outright, a link's style
 * changes nothing.
 */

import HTMLtoDOCX from '../index';
import { renderParts } from './helpers/docx-parts';

const NO_UNDERLINE = '<w:u w:val="none"/>';

const link = (style, content = 'x') =>
  `<a href="https://a.co"${style ? ` style="${style}"` : ''}>${content}</a>`;

// Where a link sits in the text of a block, its style was ignored.
const places = {
  'a paragraph': (a) => `<p>before ${a} after</p>`,
  'a list item': (a) => `<ol><li>before ${a}<ul><li>in ${a}</li></ul></li></ol>`,
  'a table cell': (a) => `<table><tr><th><p>${a}</p></th><td><p>before ${a}</p></td></tr></table>`,
  'a heading': (a) => `<h2>before ${a}</h2>`,
  'a styled container': (a) =>
    `<div style="color:#333333;font-size:2em;font-weight:bold;text-decoration:none"><p>p ${a}</p></div>`,
};

// Where a link is a block's own child, its style has always been read as that block's as well.
const blockPlaces = {
  'a paragraph of its own': (a) => a,
  'a list item of its own': (a) => `<ul><li>${a}</li></ul>`,
  'a table cell, next to its text': (a) => `<table><tr><td>before ${a}</td></tr></table>`,
  'a container, next to its text': (a) => `<div style="font-size:2em">text ${a}</div>`,
};

const render = async (html, browserLayout = true) => {
  const parts = await renderParts(
    HTMLtoDOCX,
    { body: html, header: html, footer: html },
    { browserLayout }
  );
  return [parts.documentXml, parts.headerXml, parts.footerXml];
};

const LINK = /<w:hyperlink[\s\S]*?<\/w:hyperlink>/g;
const linksOf = (xml) => xml.match(LINK);
const withoutLinks = (xml) => xml.replaceAll(LINK, '');

describe('a link with its own style, with browserLayout', () => {
  describe.each(Object.entries(places))('in %s', (_place, wrap) => {
    test.each([
      ['text-decoration:none', NO_UNDERLINE],
      ['text-decoration: NONE', NO_UNDERLINE],
      ['text-decoration-line:none', NO_UNDERLINE],
      ['color:#ff0000', '<w:color w:val="ff0000"/>'],
      ['color:rgb(0, 128, 0)', '<w:color w:val="008000"/>'],
      ['background-color:yellow', 'w:fill="ffff00"'],
      ['background:#00ff00', 'w:fill="00ff00"'],
      ['font-weight:bold', '<w:b/>'],
      ['font-style:italic', '<w:i/>'],
      ['font-size:20pt', '<w:sz w:val="40"/>'],
    ])(
      '%s is written on the runs of the link, in the body, header and footer',
      async (style, expected) => {
        const parts = await render(wrap(link(style)));
        const plainParts = await render(wrap(link()));

        parts.forEach((xml, index) => {
          linksOf(xml).forEach((hyperlink) => expect(hyperlink).toContain(expected));
          // Nothing but the link's runs changes.
          expect(withoutLinks(xml)).toBe(withoutLinks(plainParts[index]));
        });
      }
    );

    // Each of these came out wrong when a link's whole style was read as a span's is.
    test.each([
      'text-decoration:inherit',
      'text-decoration:initial',
      'text-decoration:unset',
      'text-decoration:none !important',
      'text-decoration:line-through',
      'text-decoration:underline wavy red',
      'background:none',
      'background:url(a.png#ffffff)',
      'background-color:transparent',
      'color:red !important',
      'color:inherit',
      'color:currentcolor',
      'color:rgb(1,2,3) x',
      'font-size:2em',
      'font-size:150%',
      'font-size:larger',
      'font-size:0pt',
      'font-size:99999pt',
      'font-size:12ptx',
      'font-weight:inherit',
      'font-style:unset',
      'margin:10px;padding:4px;display:block;width:50%',
    ])('%s changes nothing', async (style) => {
      const styled = await render(wrap(link(style)));
      const plain = await render(wrap(link()));

      expect(styled).toStrictEqual(plain);
    });

    test('a link without a style is as it was, whatever is around it', async () => {
      const [xml] = await render(wrap(link()));

      linksOf(xml).forEach((hyperlink) => expect(hyperlink).not.toContain(NO_UNDERLINE));
    });
  });

  // Blue on white in 1.24.0: a color without the background it was chosen for must not hide the text.
  describe('stays readable', () => {
    test.each([
      'background:linear-gradient(#06f,#03c);color:#fff',
      'background-image:url(a.png);color:white',
      'background:#0b5cff none repeat scroll 0 0;color:#fff',
      'background-color:rgba(11,92,255,1);color:#ffffff',
      'background-color:var(--b);color:#ffcc00',
      'color:#fff',
      'color:#fff;text-decoration:none;font-weight:bold',
      'background-color:#0000ee;color:#ffffff !important',
      'background:#0b5cff;color:var(--w)',
    ])('%s is not read', async (style) => {
      await expect(render(`<p>a ${link(style)}</p>`)).resolves.toStrictEqual(
        await render(`<p>a ${link()}</p>`)
      );
    });

    test.each([
      ['a table cell', (a) => `<table><tr><td bgcolor="#0b5cff"><p>a ${a}</p></td></tr></table>`],
      ['a container', (a) => `<div style="background-color:#0b5cff"><p>a ${a}</p></div>`],
      ['a light paragraph', (a) => `<p style="background-color:#fafafa">a ${a}</p>`],
    ])('white is not read on the background of %s', async (_, wrap) => {
      const [styled, plain] = [link('color:#fff'), link()].map((a) => wrap(a));
      await expect(render(styled)).resolves.toStrictEqual(await render(plain));
    });

    test.each([
      ['its own background', `<p>a ${link('color:#fff;background-color:#0b5cff')}</p>`],
      [
        'the background of its paragraph',
        `<p style="background-color:#0b5cff">a ${link('color:#fff')}</p>`,
      ],
    ])('white is read on %s', async (_, html) => {
      const [xml] = await render(html);
      expect(linksOf(xml)[0]).toContain('<w:color w:val="ffffff"/>');
      expect(linksOf(xml)[0]).toContain('w:fill="0b5cff"');
    });

    test('a dark color is read without a background', async () => {
      const [xml] = await render(`<p>a ${link('color:red;background:none')}</p>`);
      expect(linksOf(xml)[0]).toContain('<w:color w:val="ff0000"/>');
    });
  });

  test('a color out of range is not read', async () => {
    await expect(render(`<p>a ${link('color:rgb(999,999,999)')}</p>`)).resolves.toStrictEqual(
      await render(`<p>a ${link()}</p>`)
    );
  });

  test('a style that names no property changes nothing', async () => {
    await expect(render(`<p>a ${link('undefined:none')}</p>`)).resolves.toStrictEqual(
      await render(`<p>a ${link()}</p>`)
    );
  });

  test('the strike around a link comes before its underline, or Word would drop it', async () => {
    const [xml] = await render(
      `<p style="text-decoration:line-through">a ${link('text-decoration:none', '<b>x</b>')}</p>`
    );
    expect(linksOf(xml)[0]).toMatch(/<w:strike [^>]*>\s*<w:u w:val="none"\/>/);
  });

  test('the later of text-decoration and text-decoration-line decides', async () => {
    const [off] = await render(
      `<p>${link('text-decoration-line:underline;text-decoration:none')}</p>`
    );
    const [on] = await render(
      `<p>${link('text-decoration:none;text-decoration-line:underline')}</p>`
    );

    expect(off).toContain(NO_UNDERLINE);
    expect(on).not.toContain(NO_UNDERLINE);
  });

  test.each([
    ['a <u>', link('text-decoration:none', '<u>x</u>')],
    [
      'an underlined span',
      link('text-decoration:none', '<span style="text-decoration:underline">x</span>'),
    ],
    [
      'an underlined parent',
      `<span style="text-decoration:underline">${link('text-decoration:none')}</span>`,
    ],
    [
      'a parent with only a decoration colour',
      `<span style="text-decoration:red">${link('text-decoration:none')}</span>`,
    ],
  ])('the underline of %s stays, and is the only one', async (_name, html) => {
    const [xml] = await render(`<p>${html}</p>`);
    const [hyperlink] = linksOf(xml);

    expect(hyperlink.match(/<w:u /g)).toHaveLength(1);
    expect(hyperlink).not.toContain(NO_UNDERLINE);
  });

  test('an <ins>, which has no underline of its own here, keeps the underline of the link', async () => {
    const [xml] = await render(`<p>${link('text-decoration:none', '<ins>x</ins>')}</p>`);

    expect(linksOf(xml)[0]).not.toContain('<w:u ');
  });

  test('text in the link that is not underlined either way keeps the switch', async () => {
    const [xml] = await render(
      `<p>${link(
        'text-decoration:none;color:#ff0000',
        'a<b>b</b><span style="color:#0000ff">c</span>'
      )}</p>`
    );
    const runs = linksOf(xml)[0].match(/<w:r>[\s\S]*?<\/w:r>/g);

    expect(runs).toHaveLength(3);
    runs.forEach((run) => expect(run.match(/<w:u /g)).toHaveLength(1));
    runs.forEach((run) => expect(run).toContain(NO_UNDERLINE));
    expect(runs[1]).toContain('<w:color w:val="ff0000"/>');
    expect(runs[2]).toContain('<w:color w:val="0000ff"/>');
  });

  test('the style ends with the link', async () => {
    const [xml] = await render(`<p>${link('text-decoration:none;color:#ff0000')} after</p>`);
    const afterLink = xml.split('</w:hyperlink>')[1];

    expect(afterLink).not.toContain(NO_UNDERLINE);
    expect(afterLink).not.toContain('ff0000');
  });
});

describe("a link that is a block's own child, with browserLayout", () => {
  test.each(Object.entries(blockPlaces))(
    'in %s, has what its style asks for',
    async (_place, wrap) => {
      const style =
        'text-decoration:none;color:#ff0000;background-color:#00ff00;font-size:20pt;font-weight:bold;font-style:italic';
      const parts = await render(wrap(link(style)));

      parts.forEach((xml) => {
        const [hyperlink] = linksOf(xml);
        [
          NO_UNDERLINE,
          '<w:color w:val="ff0000"/>',
          'w:fill="00ff00"',
          '<w:sz w:val="40"/>',
          '<w:b/>',
          '<w:i/>',
        ].forEach((expected) => expect(hyperlink.split(expected)).toHaveLength(2));
      });
    }
  );
});

describe('a link with its own style, without browserLayout', () => {
  const style =
    'text-decoration:none;text-decoration-line:none;background:#00ff00;font-size:20pt;font-weight:bold;font-style:italic';

  test.each(Object.entries(places))('changes nothing in %s', async (_place, wrap) => {
    const styled = await render(wrap(link(style)), false);
    const plain = await render(wrap(link()), false);

    expect(styled).toStrictEqual(plain);
  });

  test.each(Object.entries(blockPlaces))('has no underline switch in %s', async (_place, wrap) => {
    const parts = await render(wrap(link(style)), false);

    parts.forEach((xml) => expect(xml).not.toContain('w:val="none"'));
  });

  test('text-decoration: inherit around none is struck and underlined, as it was', async () => {
    const [xml] = await render(
      '<p><span style="text-decoration:underline line-through"><span style="text-decoration:inherit"><span style="text-decoration:none">x</span></span></span></p>',
      false
    );

    expect(xml).toContain('<w:strike w:val="true"/>');
    expect(xml).toMatch(/<w:u w:val="single"/);
  });
});
