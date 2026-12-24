/**
 * The structural checker itself: every rule finds the fault it is there for, and a sound package has
 * none. A checker that finds nothing would let every suite pass.
 */
import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { canonicalXml } from './helpers/canonical-docx';
import { parseStrict, structuralViolations } from './helpers/ooxml-structure';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TABLE = '<w:tbl><w:tblPr/><w:tblGrid/><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>';

// The rules a package breaks once `change` has edited one of its parts.
const rulesAfter = async ({ part = 'word/document.xml', change }) => {
  const zip = await JSZip.loadAsync(await HTMLtoDOCX('<p>a</p><p>b</p>'));
  const before = await zip.file(part).async('string');
  const after = change(before);
  expect(after).not.toBe(before);
  zip.file(part, after);
  const violations = await structuralViolations(
    await zip.generateAsync({ type: 'nodebuffer', createFolders: false })
  );
  return violations.map(({ rule }) => rule);
};
const bodyStart = (xml) => (document) => document.replace(/<w:body>/, `<w:body>${xml}`);

describe('structuralViolations', () => {
  it('finds nothing wrong with a plain document', async () => {
    await expect(
      structuralViolations(await HTMLtoDOCX('<p>a</p><ul><li>b</li></ul>'))
    ).resolves.toStrictEqual([]);
  });

  it.each([
    { rule: 'unexpected w:p > w:t', xml: '<w:p><w:t>a</w:t></w:p>' },
    { rule: 'unexpected w:p > w:br', xml: '<w:p><w:br/></w:p>' },
    { rule: 'order w:p > w:pPr', xml: '<w:p><w:r/><w:pPr/></w:p>' },
    { rule: 'repeated w:p > w:pPr', xml: '<w:p><w:pPr/><w:pPr/></w:p>' },
    { rule: 'order w:rPr > w:b', xml: '<w:p><w:r><w:rPr><w:i/><w:b/></w:rPr></w:r></w:p>' },
    { rule: 'repeated w:tbl > w:tblGrid', xml: TABLE.replace('<w:tr>', '<w:tblGrid/><w:tr>') },
    { rule: 'missing w:tbl > w:tblGrid', xml: TABLE.replace('<w:tblGrid/>', '') },
    { rule: 'missing w:tbl > w:tr', xml: '<w:tbl><w:tblPr/><w:tblGrid/></w:tbl>' },
    { rule: 'missing w:tr > w:tc', xml: TABLE.replace(/<w:tc>.*<\/w:tc>/, '') },
    { rule: 'w:tc does not end in w:p', xml: TABLE.replace('<w:p/>', `<w:p/>${TABLE}`) },
    {
      rule: 'value w:sz@w:val',
      xml: '<w:p><w:r><w:rPr><w:sz w:val="24.5"/></w:rPr></w:r></w:p>',
    },
    {
      rule: 'value w:pBdr@w:sz',
      xml: '<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="1.5" w:space="0" w:color="auto"/></w:pBdr></w:pPr></w:p>',
    },
    {
      rule: 'unresolved relationship',
      xml: '<w:p><w:hyperlink xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId99"/></w:p>',
    },
  ])('finds: $rule', async ({ rule, xml }) => {
    await expect(rulesAfter({ change: bodyStart(xml) })).resolves.toStrictEqual([rule]);
  });

  it('finds a drawing id used twice', async () => {
    const drawing =
      '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:docPr id="1"/></wp:inline></w:drawing></w:r></w:p>';
    await expect(rulesAfter({ change: bodyStart(drawing + drawing) })).resolves.toStrictEqual([
      'repeated wp:docPr@id',
    ]);
  });

  it.each([
    { what: 'a bare ampersand', change: (xml) => xml.replace('</w:body>', '&</w:body>') },
    { what: 'an unclosed element', change: (xml) => xml.replace('</w:body>', '') },
    { what: 'an undeclared prefix', change: bodyStart('<q:p/>') },
  ])('finds XML that is not well formed: $what', async ({ change }) => {
    await expect(rulesAfter({ change })).resolves.toStrictEqual(['not well-formed XML']);
  });

  it.each([
    {
      rule: 'relationship to a missing part',
      part: 'word/_rels/document.xml.rels',
      change: (xml) => xml.replace('numbering.xml', 'nowhere.xml'),
    },
    {
      rule: 'repeated relationship id',
      part: 'word/_rels/document.xml.rels',
      change: (xml) => xml.replace('"rId2"', '"rId1"'),
    },
    {
      rule: 'content type for a missing part',
      part: '[Content_Types].xml',
      change: (xml) =>
        xml.replace('</Types>', '<Override PartName="/word/none.xml" ContentType="a/b"/></Types>'),
    },
    {
      rule: 'no content type for .xml',
      part: '[Content_Types].xml',
      change: (xml) =>
        xml.replace(/<Override[^>]*numbering[^>]*>/, '').replace(/<Default[^>]*"xml"[^>]*>/, ''),
    },
  ])('finds: $rule', async ({ rule, part, change }) => {
    await expect(rulesAfter({ part, change })).resolves.toContain(rule);
  });
});

describe('parseStrict', () => {
  it('names elements by namespace, whatever prefix the document uses', () => {
    expect(
      parseStrict(`<x:p xmlns:x="${W}" x:a="1" b="2"><x:t>a &amp; b</x:t></x:p>`)
    ).toStrictEqual({
      name: 'w:p',
      attributes: { 'w:a': '1', b: '2' },
      children: [{ name: 'w:t', attributes: {}, children: [], text: 'a & b' }],
      text: '',
    });
  });
});

describe('the strict canonical form', () => {
  const same = ({ left, right, strict }) => {
    const [a, b] = [left, right].map((inner) =>
      canonicalXml({ xml: `<w:document xmlns:w="${W}">${inner}</w:document>`, strict })
    );
    return a === b;
  };

  it.each([
    {
      what: 'the order of run properties',
      left: '<w:rPr><w:b/><w:i/></w:rPr>',
      right: '<w:rPr><w:i/><w:b/></w:rPr>',
    },
    {
      what: 'the widths of the columns, for the same table width',
      left: '<w:tblGrid><w:gridCol w:w="100"/><w:gridCol w:w="300"/></w:tblGrid>',
      right: '<w:tblGrid><w:gridCol w:w="200"/><w:gridCol w:w="200"/></w:tblGrid>',
    },
    { what: 'a value', left: '<w:sz w:val="24"/>', right: '<w:sz w:val="25"/>' },
    { what: 'the text', left: '<w:t>a</w:t>', right: '<w:t>a </w:t>' },
  ])('sees $what', ({ left, right }) => {
    expect(same({ left, right, strict: true })).toBe(false);
  });

  it('forgives the order of attributes', () => {
    expect(
      same({
        left: '<w:ind w:left="1" w:right="2"/>',
        right: '<w:ind w:right="2" w:left="1"/>',
        strict: true,
      })
    ).toBe(true);
  });
});
