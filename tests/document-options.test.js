/**
 * The options that set the document up: page size, margins, font size, sections and decodeUnicode,
 * with the values callers get wrong.
 */
import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { descendants } from './helpers/ooxml-structure';
import { briefs, render } from './helpers/render';

const sectionOf = async (options) => {
  const { body } = await render({ html: '<p>a</p>', options });
  const [section] = descendants(body, 'w:sectPr');
  const [size, margins] = ['w:pgSz', 'w:pgMar'].map(
    (name) => descendants(section, name)[0].attributes
  );
  return {
    width: size['w:w'],
    height: size['w:h'],
    left: margins['w:left'],
    top: margins['w:top'],
  };
};
const DEFAULTS = { width: '12240', height: '15840', left: '1800', top: '1440' };

describe('pageSize and margins', () => {
  it.each([
    { value: '100px', twips: '1500' },
    { value: '10cm', twips: '5660' },
    { value: '5in', twips: '7200' },
    { value: 5000, twips: '5000' },
  ])('$value', async ({ value, twips }) => {
    await expect(sectionOf({ pageSize: { width: value, height: 10000 } })).resolves.toStrictEqual({
      ...DEFAULTS,
      width: twips,
      height: '10000',
    });
    await expect(sectionOf({ margins: { left: value } })).resolves.toStrictEqual({
      ...DEFAULTS,
      left: twips,
    });
  });

  it.each([0, null, undefined, ''])('takes the default for %p', async (value) => {
    await expect(
      sectionOf({ pageSize: { width: value, height: value }, margins: { left: value, top: value } })
    ).resolves.toStrictEqual(DEFAULTS);
  });

  // The defaults it falls back on are each other's: a page of the default size comes out sideways.
  it.each([
    { pageSize: {}, width: '15840', height: '12240' },
    { pageSize: { width: 10000 }, width: '10000', height: '12240' },
    { pageSize: { height: 10000 }, width: '15840', height: '10000' },
  ])('fills in what is missing from $pageSize', async ({ pageSize, width, height }) => {
    await expect(sectionOf({ pageSize })).resolves.toMatchObject({ width, height });
  });

  it.each([null, 'A4', 7])('takes the defaults for a pageSize or margins of %p', async (value) => {
    await expect(sectionOf({ pageSize: value, margins: value })).resolves.toStrictEqual(DEFAULTS);
  });

  it('turns the page for a landscape document that names no size', async () => {
    await expect(sectionOf({ orientation: 'landscape', pageSize: null })).resolves.toMatchObject({
      width: '15840',
      height: '12240',
    });
  });
});

describe('fontSize and complexScriptFontSize', () => {
  const sizes = async (options) => {
    const { part } = await render({ options });
    const defaults = descendants(await part('word/styles.xml'), 'w:docDefaults')[0];
    return [...briefs(defaults, 'w:sz'), ...briefs(defaults, 'w:szCs')];
  };

  it.each([
    { size: '12pt', halfPoints: 24 },
    { size: '10.5pt', halfPoints: 21 },
    { size: 30, halfPoints: 30 },
    { size: '30', halfPoints: 30 },
    { size: 0, halfPoints: 22 },
    { size: null, halfPoints: 22 },
  ])('$size', async ({ size, halfPoints }) => {
    await expect(sizes({ fontSize: size, complexScriptFontSize: size })).resolves.toStrictEqual([
      `sz[val=${halfPoints}]`,
      `szCs[val=${halfPoints}]`,
    ]);
  });
});

describe('sections', () => {
  const firstBreak = async (section) => {
    const { body } = await render({
      html: '<div data-docx-section="0"><p>a</p></div><p>b</p>',
      options: { sections: [section] },
    });
    const [size] = briefs(body, 'w:pgSz');
    const [margins] = briefs(body, 'w:pgMar');
    return { size, margins };
  };

  it('end in a paragraph 1pt high that carries the page', async () => {
    const { body } = await render({
      html: '<div data-docx-section="0"><p>a</p></div><p>b</p>',
      options: { sections: [{}] },
    });
    expect(briefs(body, 'w:pPr')[1]).toBe(
      'pPr{spacing[before=0 after=0 line=20 lineRule=exact] rPr{sz[val=2]} sectPr{type[val=nextPage] pgSz[w=12240 h=15840 orient=portrait] pgMar[top=1440 right=1800 bottom=1440 left=1800 header=720 footer=720 gutter=0]}}'
    );
  });

  const page = ({ width = 12240, top = 1440, left = 1800 }) => ({
    size: `pgSz[w=${width} h=15840 orient=portrait]`,
    margins: `pgMar[top=${top} right=1800 bottom=1440 left=${left} header=720 footer=720 gutter=0]`,
  });

  it.each([
    { value: '.5in', twips: 720 },
    { value: '25.4mm', twips: 1440 },
    { value: '36pt', twips: 720 },
    { value: '100px', twips: 1500 },
    { value: '2.54CM', twips: 1440 },
    { value: '900', twips: 900 },
  ])('a size of $value', async ({ value, twips }) => {
    await expect(
      firstBreak({ pageSize: { width: value }, margins: { left: value, top: value } })
    ).resolves.toStrictEqual(page({ width: twips, top: twips, left: twips }));
  });

  it.each([Number.NaN, Infinity, '10xx', '-5', '', {}, null, undefined])(
    'takes the document size for %p',
    async (value) => {
      await expect(
        firstBreak({ pageSize: { width: value }, margins: { left: value, top: value } })
      ).resolves.toStrictEqual(page({}));
    }
  );

  it('keeps a 0 margin, and a negative one above and below only', async () => {
    await expect(
      firstBreak({ pageSize: { width: 0 }, margins: { left: 0, top: -5 } })
    ).resolves.toStrictEqual(page({ left: 0, top: -5 }));
    await expect(firstBreak({ margins: { left: -5 } })).resolves.toStrictEqual(page({}));
  });

  it.each([null, 'landscape', 7, {}, { pageSize: null, margins: 'wide' }])(
    'takes the page of the document for a section of %p',
    async (section) => {
      await expect(firstBreak(section)).resolves.toStrictEqual(page({}));
    }
  );
});

describe('decodeUnicode', () => {
  const HTML = '<p>&amp;eacute;</p>';
  const parts = async (options) => {
    const { body, part, names } = await render({
      html: `<div data-docx-section="0">${HTML}</div>${HTML}`,
      headerHTML: HTML,
      footerHTML: HTML,
      options: {
        header: true,
        footer: true,
        firstPage: { headerHTML: HTML, footerHTML: HTML },
        sections: [{ headerHTML: HTML, footerHTML: HTML }],
        ...options,
      },
    });
    const bands = names.filter((name) => /^word\/(header|footer)\d+\.xml$/.test(name));
    const roots = [body, ...(await Promise.all(bands.map((name) => part(name))))];
    return roots.flatMap((root) => descendants(root, 'w:t').map(({ text }) => text));
  };

  // The body twice, then the header and footer of the document, page 1 and the section.
  it('decodes entities once more in the body and every header and footer', async () => {
    await expect(parts({ decodeUnicode: true })).resolves.toStrictEqual(
      Array.from({ length: 8 }, () => 'é')
    );
  });

  it('leaves them alone without it', async () => {
    await expect(parts({})).resolves.toStrictEqual(Array.from({ length: 8 }, () => '&eacute;'));
  });
});

describe('what the package comes in', () => {
  // The converter takes whichever the platform has: Node's Buffer, or a browser's Blob.
  const convertWithout = async (missing) => {
    const kept = missing.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    const generate = JSZip.prototype.generateAsync;
    jest.spyOn(JSZip.prototype, 'generateAsync').mockImplementation(async function write(options) {
      const content = await generate.call(this, options);
      missing.forEach((name) => Reflect.deleteProperty(globalThis, name));
      return content;
    });
    try {
      return await HTMLtoDOCX('<p>In a browser</p>');
    } finally {
      kept.forEach(([name, descriptor]) => Object.defineProperty(globalThis, name, descriptor));
      jest.restoreAllMocks();
    }
  };

  it('is a Buffer in Node', async () => {
    const result = await HTMLtoDOCX('<p>In Node</p>');
    expect(Buffer.isBuffer(result)).toBe(true);
    expect(result.subarray(0, 4).toString('latin1')).toBe('PK\u0003\u0004');
  });

  it('is a Blob of a Word document where there is no Buffer', async () => {
    const result = await convertWithout(['Buffer']);
    expect(result).toBeInstanceOf(Blob);
    expect(result.type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    const zip = await JSZip.loadAsync(await result.arrayBuffer());
    await expect(zip.file('word/document.xml').async('string')).resolves.toContain('In a browser');
  });

  it('is an error that says so where there is neither', async () => {
    await expect(convertWithout(['Buffer', 'Blob'])).rejects.toThrow(
      'Add blob support using a polyfill'
    );
  });
});
