// Unit tests for MathML (<math>) support
// Equations are converted to OMML through the user-supplied `math.converter` option.

import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { parseDOCX } from './helpers/docx-assertions';

const MATHML_NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';

/**
 * Minimal stand-in for a real MathML -> OMML converter (e.g. mathml2omml):
 * emits one <m:r> holding the text content of the MathML.
 * @param {string} mathml - serialized <math> element
 * @returns {string} OMML markup
 */
const stubConverter = (mathml) => {
  // The text between tags is already escaped, so it goes into <m:t> as it is.
  const text = Array.from(mathml.matchAll(/>([^<]+)/g), ([, content]) => content).join('');
  return `<m:oMath><m:r><m:t>${text}</m:t></m:r></m:oMath>`;
};

const convert = async (htmlString, converter = stubConverter, options = {}) => {
  const docx = await HTMLtoDOCX(htmlString, null, { ...options, math: { converter } });
  return parseDOCX(docx);
};

const bodyXml = (parsed) => parsed.xml.replaceAll(/\s*\n\s*/g, '');

describe('MathML support', () => {
  let warnSpy;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  describe('without a converter', () => {
    test('writes what it wrote before: KaTeX markup shows its HTML copy once, not the source', async () => {
      const katex =
        `<span class="katex-mathml"><math ${MATHML_NS}><semantics><mrow><mi>x</mi><mn>2</mn></mrow>` +
        '<annotation encoding="application/x-tex">x^2</annotation></semantics></math></span>' +
        '<span class="katex-html" aria-hidden="true"><b>x</b><i>2</i></span>';
      const xml = bodyXml(await parseDOCX(await HTMLtoDOCX(`<p>Let ${katex} be</p>`)));

      const text = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map(([, run]) => run).join('');
      expect(text).toBe('Let x2 be');
      expect(warnSpy).not.toHaveBeenCalled();
    });

    // An element the converter has never heard of shows what "no MathML support" looks like. The
    // minifier does know <math>, so it is left out here.
    test.each([
      ['a paragraph', (eq) => `<p>a ${eq} b</p>`],
      ['bold text', (eq) => `<p><strong>a ${eq}</strong> b</p>`],
      ['a heading', (eq) => `<h2>a ${eq}</h2>`],
      ['a list', (eq) => `<ul><li>a ${eq}</li></ul>`],
      ['a table cell', (eq) => `<table><tr><td>${eq}</td></tr></table>`],
      ['a figure', (eq) => `<figure>${eq}</figure>`],
      ['the body', (eq) => `<p>a</p>${eq}<p>b</p>`],
    ])('treats <math> in %s as any unknown element', async (_place, html) => {
      const xmlOf = async (tagName, options) => {
        const docx = await HTMLtoDOCX(
          html(`<${tagName} display="block"><mi>x</mi><mn>2</mn></${tagName}>`),
          null,
          { deterministicIds: true, preprocessing: { skipHTMLMinify: true }, ...options }
        );
        return bodyXml(await parseDOCX(docx));
      };
      await expect(xmlOf('math', {})).resolves.toBe(await xmlOf('unknown', {}));
      await expect(xmlOf('math', { browserLayout: true })).resolves.toBe(
        await xmlOf('unknown', { browserLayout: true })
      );
    });

    test('minifies equations as before', async () => {
      const html = '<p><strong>Let <math><mi>x</mi></math></strong> be</p>';
      const xml = bodyXml(await parseDOCX(await HTMLtoDOCX(html)));
      const runs = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map(([, run]) => run);
      // 1.24.0 lost the last space here; keeping it needs a converter.
      expect(runs).toStrictEqual(['Let ', 'x', 'be']);
    });

    test('a converter that is not a function counts as none', async () => {
      const html = `<p>a <math ${MATHML_NS}><mi>x</mi></math> b</p>`;
      const options = { deterministicIds: true };
      const without = await parseDOCX(await HTMLtoDOCX(html, null, options));
      const withString = await parseDOCX(
        await HTMLtoDOCX(html, null, { ...options, math: { converter: 'mml2omml' } })
      );
      expect(bodyXml(withString)).toBe(bodyXml(without));
    });
  });

  describe('converter input', () => {
    test('receives the serialized MathML with namespace and escaped text', async () => {
      const converter = jest.fn(stubConverter);
      await convert(
        `<p><math class="eq" style="color:red"><mn>0</mn><mo>&lt;</mo><mi>n</mi></math></p>`,
        converter
      );

      expect(converter).toHaveBeenCalledTimes(1);
      const [mathml, context] = converter.mock.calls[0];
      expect(mathml).toBe(
        '<math xmlns="http://www.w3.org/1998/Math/MathML"><mn>0</mn><mo>&lt;</mo><mi>n</mi></math>'
      );
      expect(context).toStrictEqual({ display: false });
    });

    test('passes display: true for display="block" equations', async () => {
      const converter = jest.fn(stubConverter);
      await convert(`<math ${MATHML_NS} display="block"><mi>x</mi></math>`, converter);

      expect(converter.mock.calls[0][1]).toStrictEqual({ display: true });
      expect(converter.mock.calls[0][0]).toContain('display="block"');
    });

    test('self-closing MathML elements do not swallow their siblings', async () => {
      const converter = jest.fn(stubConverter);
      await convert(
        `<p><math ${MATHML_NS}><mi>a</mi><mspace width="1em"/><mo>&#x2264;</mo><mi>b</mi></math></p>`,
        converter
      );

      expect(converter.mock.calls[0][0]).toBe(
        '<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>a</mi><mspace width="1em"/><mo>≤</mo><mi>b</mi></math>'
      );
    });

    test('keeps attributes that matter in MathML, with their quotes escaped', async () => {
      const converter = jest.fn(stubConverter);
      await convert(
        `<p><math ${MATHML_NS} dir="rtl" id="e" data-a="1" aria-label="l"><mpadded width="2em" height="1em">` +
          `<mo data-b="2" stretchy='a"&lt;b' accent="&#x27E8;&amp;lt;">(</mo></mpadded></math></p>`,
        converter
      );
      const [[mathml]] = converter.mock.calls;
      [
        'dir="rtl"',
        'width="2em"',
        'height="1em"',
        'stretchy="a&quot;&lt;b"',
        'accent="⟨&amp;lt;"',
      ].forEach((kept) => {
        expect(mathml).toContain(kept);
      });
      expect(mathml).not.toMatch(/ (?:id|data-a|data-b|aria-label)=/);
    });

    test('reads tag names and the display value in any case', async () => {
      const converter = jest.fn(stubConverter);
      await convert('<MATH display="BLOCK"><MI>x</MI></MATH>', converter);
      expect(converter.mock.calls[0]).toStrictEqual([
        expect.stringContaining('<mi>x</mi>'),
        { display: true },
      ]);
    });

    test('drops insignificant whitespace between MathML elements', async () => {
      const converter = jest.fn(stubConverter);
      await convert(
        `<p><math ${MATHML_NS}>\n  <mrow>\n    <mi> x </mi>\n    <mtext> and </mtext>\n  </mrow>\n</math></p>`,
        converter
      );

      expect(converter.mock.calls[0][0]).toBe(
        '<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><mi>x</mi><mtext> and </mtext></mrow></math>'
      );
    });
  });

  describe('document output', () => {
    test('declares the math namespace only on equations', async () => {
      const namespace = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
      const withEquation = await convert('<p><math><mi>x</mi></math></p>');
      expect(withEquation.xml).toContain(`<m:oMath ${namespace}`);
      const without = await convert('<p>x</p>');
      expect(without.xml).not.toContain('xmlns:m=');
    });

    test('places an inline equation between the surrounding runs of the same paragraph', async () => {
      const parsed = await convert(`<p>Let <math ${MATHML_NS}><mi>x</mi></math> be positive.</p>`);
      const xml = bodyXml(parsed);

      expect(xml).toMatch(
        /<w:p>.*<w:t xml:space="preserve">Let <\/w:t><\/w:r><m:oMath[^>]*><m:r><m:t>x<\/m:t><\/m:r><\/m:oMath><w:r>.*<w:t xml:space="preserve"> be positive.<\/w:t>.*<\/w:p>/
      );
    });

    test('renders a top-level display equation in its own paragraph as m:oMathPara', async () => {
      const parsed = await convert(
        `<p>Before</p><math ${MATHML_NS} display="block"><mi>x</mi></math><p>After</p>`
      );
      const xml = bodyXml(parsed);

      expect(xml).toMatch(/<w:p>(<w:pPr>.*?<\/w:pPr>)?<m:oMathPara[^>]*><m:oMath>/);
      expect(xml).toContain('Before');
      expect(xml).toContain('After');
    });

    test('exports an equation inside a <figure>', async () => {
      const xml = bodyXml(
        await convert(
          `<figure><math ${MATHML_NS} display="block"><mi>x</mi></math></figure>`,
          stubConverter
        )
      );
      expect(xml).toMatch(/<w:p>(?:(?!<\/w:p>)[\s\S])*<m:oMathPara/);
    });

    test('supports adjacent equations', async () => {
      const parsed = await convert(
        `<p><math ${MATHML_NS}><mi>a</mi></math><math ${MATHML_NS}><mi>b</mi></math></p>`
      );
      expect([...bodyXml(parsed).matchAll(/<m:oMath[\s>]/g)]).toHaveLength(2);
    });

    test.each([
      ['strong', `<p><strong>Let <math ${MATHML_NS}><mi>x</mi></math></strong> ok</p>`],
      [
        'span',
        `<p><span style="color:#1a237e">Let <math ${MATHML_NS}><mi>x</mi></math></span> ok</p>`,
      ],
      ['a', `<p><a href="https://example.com">Let <math ${MATHML_NS}><mi>x</mi></math></a> ok</p>`],
      ['li', `<ul><li>Let <math ${MATHML_NS}><mi>x</mi></math> ok</li></ul>`],
      ['td', `<table><tr><td><p>Let <math ${MATHML_NS}><mi>x</mi></math> ok</p></td></tr></table>`],
      [
        'td (direct child)',
        `<table><tr><td><math ${MATHML_NS}><mi>x</mi></math></td></tr></table>`,
      ],
      ['td in tfoot', `<table><tfoot><tr><td><math><mi>x</mi></math></td></tr></tfoot></table>`],
      ['h2', '<h2>Let <math><mi>x</mi></math></h2>'],
      ['blockquote', '<blockquote>Let <math><mi>x</mi></math></blockquote>'],
      ['pre', '<pre>Let <math><mi>x</mi></math></pre>'],
      ['sub', '<p>a<sub><math><mi>x</mi></math></sub></p>'],
      ['section', '<section><math><mi>x</mi></math></section>'],
      ['div', '<div style="color: red">Let <math><mi>x</mi></math></div>'],
    ])('renders equations nested in <%s>', async (_name, html) => {
      const parsed = await convert(html);
      const xml = bodyXml(parsed);
      // Once, as an equation: its text must not also be written as a run.
      expect(xml.match(/<m:oMath[\s>]/g)).toHaveLength(1);
      expect(xml).toContain('<m:t>x</m:t>');
      expect(xml).not.toMatch(/<w:t[^>]*>x</);
    });

    test('converts equations in every header and footer', async () => {
      const band = (text) => `<p><strong>${text} <math><mi>${text}</mi></math></strong> end</p>`;
      const docx = await HTMLtoDOCX(
        '<p>body</p>',
        band('header'),
        {
          header: true,
          footer: true,
          firstPage: { headerHTML: band('firstHeader'), footerHTML: band('firstFooter') },
          math: { converter: stubConverter },
        },
        band('footer')
      );
      const zip = await JSZip.loadAsync(docx);
      const parts = await Promise.all(
        zip.file(/word\/(?:header|footer)\d+\.xml/).map((part) => part.async('string'))
      );
      const xml = parts.join('').replaceAll(/\s*\n\s*/g, '');
      ['header', 'footer', 'firstHeader', 'firstFooter'].forEach((text) => {
        expect(xml).toContain(`<m:t>${text}</m:t>`);
      });
      // The space after the bold text survives in all four.
      expect(xml.match(/> end</g)).toHaveLength(4);
    });

    test('converts equations when minification is skipped', async () => {
      const xml = bodyXml(
        await convert('<p>Let <math><mi>x</mi></math></p>', stubConverter, {
          preprocessing: { skipHTMLMinify: true },
        })
      );
      expect(xml).toContain('<m:t>x</m:t>');
    });

    test('keeps the space after an inline element that ends with an equation', async () => {
      const parsed = await convert(
        `<p><strong>Let <math ${MATHML_NS}><mi>x</mi></math></strong> be.</p>`
      );
      expect(bodyXml(parsed)).toContain('<w:t xml:space="preserve"> be.</w:t>');
    });

    test('works with right-to-left paragraphs', async () => {
      const parsed = await convert(
        `<p dir="rtl">لتكن <span dir="ltr"><math ${MATHML_NS}><mi>f</mi></math></span> دالة</p>`
      );
      const xml = bodyXml(parsed);
      expect(xml).toContain('<m:t>f</m:t>');
      expect(xml).toContain(' دالة');
    });
  });

  describe('converter output handling', () => {
    test('escapes raw "<" emitted inside m:t and does not double-escape entities', async () => {
      const parsed = await convert(
        `<p><math ${MATHML_NS}><mi>x</mi></math></p>`,
        () => '<m:oMath><m:r><m:t>a<b</m:t></m:r><m:r><m:t>c&lt;d</m:t></m:r></m:oMath>'
      );
      const xml = bodyXml(parsed);
      expect(xml).toContain('<m:t>a&lt;b</m:t>');
      expect(xml).toContain('<m:t>c&lt;d</m:t>');
      expect(xml).not.toContain('&amp;lt;');
    });

    test('accepts output that already declares namespaces or has an XML declaration', async () => {
      const parsed = await convert(
        `<p><math ${MATHML_NS}><mi>x</mi></math></p>`,
        () =>
          '<?xml version="1.0"?><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><m:r><w:rPr><w:b/></w:rPr><m:t>x</m:t></m:r></m:oMath>'
      );
      expect(bodyXml(parsed)).toContain('<m:t>x</m:t>');
    });

    test('keeps spacing-only runs', async () => {
      const parsed = await convert(
        `<p><math ${MATHML_NS}><mi>x</mi></math></p>`,
        () => '<m:oMath><m:r><m:t xml:space="preserve"> </m:t></m:r></m:oMath>'
      );
      expect(bodyXml(parsed)).toContain(' </m:t>');
    });

    test('wraps inline converter output in m:oMathPara for display equations', async () => {
      const parsed = await convert(`<math ${MATHML_NS} display="block"><mi>x</mi></math>`);
      expect(bodyXml(parsed)).toMatch(/<m:oMathPara[^>]*><m:oMath><m:r><m:t>x<\/m:t>/);
    });

    test('supports asynchronous converters', async () => {
      const parsed = await convert(`<p><math ${MATHML_NS}><mi>x</mi></math></p>`, (m) =>
        Promise.resolve(stubConverter(m))
      );
      expect(bodyXml(parsed)).toContain('<m:t>x</m:t>');
    });

    test('the fallback text leaves out annotations such as the LaTeX source', async () => {
      const failing = () => {
        throw new Error('unsupported');
      };
      const xml = bodyXml(
        await convert(
          `<p><math ${MATHML_NS}><semantics><mi>y</mi><annotation encoding="application/x-tex">\\gamma</annotation>` +
            '<annotation-xml encoding="MathML-Content"><ci>content</ci></annotation-xml></semantics></math></p>',
          failing
        )
      );
      expect(xml).toContain('>y<');
      expect(xml).not.toMatch(/gamma|content/);
    });

    test('falls back to plain text when the converter throws', async () => {
      const parsed = await convert(`<p>Let <math ${MATHML_NS}><mi>y</mi></math></p>`, () => {
        throw new Error('boom');
      });
      const xml = bodyXml(parsed);
      expect(xml).not.toContain('<m:oMath');
      expect(xml).toContain('<w:t xml:space="preserve">y</w:t>');
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('boom'));
    });

    test.each([
      ['not OMML', () => '<w:r><w:t>x</w:t></w:r>'],
      ['malformed XML', () => '<m:oMath><m:r><m:t>x</m:r></m:oMath>'],
    ])('falls back to plain text when the output is %s', async (_name, converter) => {
      const parsed = await convert(`<p><math ${MATHML_NS}><mi>z</mi></math></p>`, converter);
      const xml = bodyXml(parsed);
      expect(xml).not.toContain('<m:oMath');
      expect(xml).toContain('<w:t xml:space="preserve">z</w:t>');
    });
  });

  describe('hostile or unusual input', () => {
    test('a comment that mentions <math> does not swallow the content after it', async () => {
      const parsed = await convert(
        `<p>one<!-- <math> --></p><p>two <math ${MATHML_NS}><mi>x</mi></math></p>`
      );
      const xml = bodyXml(parsed);
      expect(xml).toContain('one');
      expect(xml).toContain('two ');
      expect(xml.match(/<m:oMath[\s>]/g)).toHaveLength(1);
    });

    test('an equation inside a comment is not exported', async () => {
      const converter = jest.fn(stubConverter);
      await convert(`<p>a<!-- <math ${MATHML_NS}><mi>x</mi></math> -->b</p>`, converter);
      expect(converter).not.toHaveBeenCalled();
    });

    test.each(['0', ':0', 'id:0', '99'])(
      'markup that imitates the internal placeholder is left alone (%s)',
      async (value) => {
        const converter = jest.fn(stubConverter);
        const xml = bodyXml(
          await convert(
            `<p><span data-math="${value}"></span>a <math ${MATHML_NS}><mi>x</mi></math></p>`,
            converter
          )
        );
        expect(converter).toHaveBeenCalledTimes(1);
        expect(xml.match(/<m:oMath[\s>]/g)).toHaveLength(1);
        expect(xml).not.toContain('undefined');
      }
    );

    test('markup inside an equation stays text, whatever the converter returns', async () => {
      const xml = bodyXml(
        await convert('<p><math><mi>&lt;/m:t&gt;&lt;w:evil/&gt;</mi></math></p>', (mathml) =>
          stubConverter(mathml).replaceAll('&lt;', '<').replaceAll('&gt;', '>')
        )
      );
      expect(xml).not.toContain('<w:evil');
    });

    test('an empty equation leaves the text around it', async () => {
      const xml = bodyXml(await convert('<p>a<math></math>b</p>', () => ''));
      expect(xml).toContain('>a<');
      expect(xml).toContain('>b<');
    });

    test('an unclosed <math> keeps the text before it', async () => {
      const parsed = await convert(`<p>before</p><p><math ${MATHML_NS}><mi>x</mi></p>`);
      expect(bodyXml(parsed)).toContain('before');
    });

    test('many unclosed <math> tags are scanned in linear time', async () => {
      const started = performance.now();
      await convert(`<p>x</p><!-- ${'<math '.repeat(200000)} -->${'<math '.repeat(20)}`);
      expect(performance.now() - started).toBeLessThan(5000);
    });

    test('falls back to text when an equation holds another one, which Word calls corrupt', async () => {
      const nested =
        '<m:oMath><m:r><m:t>a</m:t></m:r><m:oMath><m:r><m:t>b</m:t></m:r></m:oMath></m:oMath>';
      const xml = bodyXml(
        await convert(`<p><math ${MATHML_NS}><mi>z</mi></math></p>`, () => nested)
      );
      expect(xml).not.toContain('<m:oMath');
      expect(xml).toContain('>z<');
    });

    test('accepts several equations side by side in one display equation', async () => {
      const pair = '<m:oMathPara><m:oMath><m:r/></m:oMath><m:oMath><m:r/></m:oMath></m:oMathPara>';
      const xml = bodyXml(await convert(`<math ${MATHML_NS} display="block"/>`, () => pair));
      expect(xml.match(/<m:oMath>/g)).toHaveLength(2);
    });

    test('falls back to text when the converter returns more than one element', async () => {
      const parsed = await convert(
        `<p><math ${MATHML_NS}><mi>x</mi></math></p>`,
        () => '<m:oMath><m:r><m:t>y</m:t></m:r></m:oMath><w:altChunk/>'
      );
      const xml = bodyXml(parsed);
      expect(xml).not.toContain('altChunk');
      expect(xml).toContain('<w:t xml:space="preserve">x</w:t>');
    });
  });
});
