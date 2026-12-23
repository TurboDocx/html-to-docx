/*
 * Structural faults the converter writes today (see ../../helpers/ooxml-structure.js for the rules).
 * Word and LibreOffice open these documents, but the markup is not valid, and Word can drop a child
 * that is out of place. Each entry holds the smallest document that shows the fault: when the fault is
 * fixed, its test fails until the entry is deleted. Never add an entry for a new fault: fix it.
 */

const table = (attributes, cell = '') => `<table ${attributes}><tr><td ${cell}>a</td></tr></table>`;

const knownViolations = [
  {
    rule: 'no content type for .gif',
    where:
      'src/schemas/content-types.js (only jpeg, png and svg are declared: gif, jpg, bmp, tiff and webp pictures are not)',
    html: '<p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></p>',
  },
  {
    rule: 'no content type for .jpg',
    where: 'src/schemas/content-types.js (a data URL that says image/jpg)',
    html: '<p><img src="data:image/jpg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/wAARCAABAAEDASIAAhEBAxEB/9k="></p>',
  },
  {
    rule: 'order w:sectPr > w:lnNumType',
    where: 'src/docx-document.js generateDocumentXML (w:titlePg is written before it)',
    html: '<p>a</p>',
    options: { header: true, skipFirstHeaderFooter: true, lineNumber: true },
  },
  {
    rule: 'value w:tcBorders@w:color',
    where:
      "src/helpers/xml-builder.js fixupTableCellBorder 'border-color' (the CSS colour as it stands)",
    html: '<table><tr><td>a</td><td>b</td></tr><tr><td style="border: 1px solid; border-color: red">c</td><td>d</td></tr></table>',
  },
  {
    rule: 'order w:sectPr > w:headerReference',
    where: 'src/docx-document.js generateSectionReferenceXML (appended after w:pgMar)',
    html: '<p>a</p>',
    options: { header: true },
  },
  {
    rule: 'order w:sectPr > w:footerReference',
    where: 'src/docx-document.js generateSectionReferenceXML (appended after w:pgMar)',
    html: '<p>a</p>',
    options: { footer: true },
  },
  {
    rule: 'order w:tblPr > w:jc',
    where:
      'src/helpers/xml-builder.js buildTableProperties (sorted only with an indent or a layout)',
    html: table(''),
  },
  {
    rule: 'order w:tblPr > w:tblW',
    where:
      'src/helpers/xml-builder.js buildTableProperties (sorted only with an indent or a layout)',
    html: table('border="1" style="width: 200px"'),
  },
  {
    rule: 'order w:tblCellMar > w:left',
    where: 'src/helpers/xml-builder.js buildTableCellMargins',
    html: table(''),
  },
  {
    rule: 'order w:tblBorders > w:left',
    where: 'src/helpers/xml-builder.js buildTableBorders (key order)',
    html: table('border="1"'),
  },
  {
    rule: 'order w:tblBorders > w:insideH',
    where: 'src/helpers/xml-builder.js buildTableBorders (key order)',
    html: table('border="1" style="border-collapse: collapse"'),
  },
  {
    rule: 'order w:tblBorders > w:top',
    where: 'src/helpers/xml-builder.js buildTableBorders (key order)',
    html: table('style="border-left: 1px solid red; border-top: 1px solid red"'),
  },
  {
    rule: 'order w:tblBorders > w:bottom',
    where: 'src/helpers/xml-builder.js buildTableBorders (key order)',
    html: table('style="border-right: 1px solid red; border-bottom: 1px solid red"'),
  },
  {
    rule: 'order w:tcBorders > w:left',
    where: 'src/helpers/xml-builder.js buildTableCellBorders (key order)',
    html: table('border="1"'),
  },
  {
    rule: 'order w:tcBorders > w:top',
    where: 'src/helpers/xml-builder.js buildTableCellBorders (key order)',
    html: '<table><tr><td>a</td></tr><tr><td style="border-right: 1px solid red; border-top: 1px solid red">b</td><td>c</td></tr></table>',
  },
  {
    rule: 'order w:tcBorders > w:bottom',
    where: 'src/helpers/xml-builder.js buildTableCellBorders (key order)',
    html: '<table><tr><td style="border-right: 1px solid red; border-bottom: 1px solid red">a</td><td>b</td></tr><tr><td>c</td></tr></table>',
  },
  {
    rule: 'value w:gridSpan@w:val',
    where:
      'src/helpers/xml-builder.js buildRowSpanCell (writes w:val="0" under a rowspan without a colspan)',
    html: '<table><tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr></table>',
  },
  {
    rule: 'value w:sz@w:val',
    where:
      'src/helpers/xml-builder.js fixupFontSize (a percentage of a row or an inline element is not rounded)',
    html: '<table><tr style="font-size: 110%"><td>a</td></tr></table>',
  },
  {
    rule: 'unexpected w:pPr > w:u',
    where: "src/helpers/xml-builder.js buildParagraphProperties 'textDecoration'",
    html: '<p style="text-decoration: underline">a</p>',
  },
  {
    rule: 'unexpected w:pPr > w:strike',
    where: "src/helpers/xml-builder.js buildParagraphProperties 'textDecoration'",
    html: '<p style="text-decoration: line-through">a</p>',
  },
  {
    rule: 'unexpected w:pPr > w:rtl',
    where: 'src/helpers/xml-builder.js buildParagraphProperties (w:rtl belongs in w:rPr)',
    html: '<p>a</p>',
    options: { direction: 'rtl' },
  },
  {
    rule: 'order w:pPr > w:bidi',
    where: 'src/docx-document.js generateXMLString (RTLDefault style)',
    html: '<p>a</p>',
    options: { direction: 'rtl' },
  },
  {
    rule: 'repeated w:pPr > w:ind',
    where:
      "src/helpers/xml-builder.js buildParagraphProperties ('numbering' and 'indentation' both add one)",
    html: '<ul><li><p>a</p><blockquote>b</blockquote></li></ul>',
  },
  {
    rule: 'repeated w:rPr > w:u',
    where: "src/helpers/xml-builder.js buildRunProperties ('u' and 'textDecoration' both add one)",
    html: '<p><u style="text-decoration: underline">a</u></p>',
  },
  {
    rule: 'unexpected w:p > w:br',
    where: 'src/helpers/xml-builder.js buildRun (a <br> in <strong>, <pre>... #275)',
    html: '<p><strong>a<br>b</strong></p>',
  },
  {
    rule: 'missing w:tbl > w:tblGrid',
    where: 'src/helpers/xml-builder.js buildTable (no row to read the grid from)',
    html: '<table></table>',
  },
  {
    rule: 'missing w:tbl > w:tr',
    where: 'src/helpers/xml-builder.js buildTable (no row at all)',
    html: '<table><colgroup><col></colgroup></table>',
  },
];

export default knownViolations;
