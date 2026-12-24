import { dataUrl, pngUrl } from '../../helpers/images';

/**
 * Probes for the production guard (tests/production): a small document for each option
 * and each data-* attribute, which the older corpus never uses. A new option or attribute
 * gets a probe here once a release carries it.
 *
 * Each value is `{ html, header, footer, options }`.
 */

const PICTURE = pngUrl(400, 200);
const WIDE_PICTURE = pngUrl(3000, 1500);
const TALL_PICTURE = pngUrl(200, 4000);
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#336699"/></svg>`;
const BL = { browserLayout: true };
const BANDS = { header: true, footer: true };

const picture = (attributes) => `<p>Before <img src="${PICTURE}" ${attributes}> after</p>`;
const shape = (attributes) => `<p>A<span data-shape="${attributes}"></span>B</p>`;

const markers = {
  shapeRect: shape(
    'rect" data-left="10" data-top="20" data-width="300" data-height="40" data-fill="#336699'
  ),
  shapeRectShortColor: shape(
    'rect" data-left="0" data-top="0" data-width="1.5" data-height="1.5" data-fill="#abc'
  ),
  shapeLine: shape('line" data-left="10" data-top="20" data-width="300" data-stroke="#ff0000'),
  shapeLineDashed: shape(
    'line" data-left="1" data-top="2" data-width="3" data-stroke="#f00" data-stroke-width="4" data-stroke-style="dashed'
  ),
  shapeLineDotted: shape(
    'line" data-left="1" data-top="2" data-width="3" data-stroke="#f00" data-stroke-style="dotted'
  ),
  shapeUnreadable: shape('circle" data-left="1'),
  fields:
    '<p style="font-size:14px;color:#336699">Page <span data-field="page">3</span> of <b><span data-field="numpages"></span></b></p>',
  fieldUnknown: '<p>On <span data-field="date">today</span></p>',
};

const pictures = {
  pictureCrop: picture(
    'width="200" data-crop-top="0.1" data-crop-right="0.25" data-crop-bottom="0.05" data-crop-left="0.2"'
  ),
  pictureCropAll: picture('data-crop-left="0.6" data-crop-right="0.4"'),
  pictureBorder: picture('width="200" data-border-width="3" data-border-color="#336699"'),
  pictureTransparency: picture('data-transparency="35"'),
  pictureAlt: picture('alt="A &quot;quoted&quot; &amp; described picture"'),
  pictureWrapLeft: picture('width="100" data-wrap="left" data-wrap-gap="20"'),
  pictureWrapRight: picture(
    'width="100" data-wrap="right" data-border-width="2" data-border-color="red"'
  ),
  pictureBehindPage: picture(
    'width="100" data-wrap="behind" data-position="page" data-x="40" data-y="70"'
  ),
  pictureFront: picture('width="100" data-wrap="front" data-x="-12" data-y="7.5"'),
  picturesStacked: `<p><img src="${PICTURE}" data-wrap="behind"><img src="${PICTURE}" data-wrap="front"></p>`,
  pictureWiderThanPage: `<p><img src="${WIDE_PICTURE}" width="3000"></p>`,
  pictureTallerThanPage: `<p><img src="${TALL_PICTURE}"></p>`,
  pictureInNarrowCell: `<table style="table-layout:fixed;width:400px"><colgroup><col style="width:100px"><col></colgroup><tr><td style="padding:4px"><img src="${PICTURE}" width="400"></td><td>x</td></tr></table>`,
  pictureInFigure: `<figure><img src="${PICTURE}" style="width:50%"></figure>`,
  pictureInHeading: `<h2>Logo <img src="${PICTURE}" style="height:20px"></h2>`,
  pictureInLink: `<p><a href="https://example.com/a?b=1&amp;c=2"><img src="${PICTURE}" width="20"></a></p>`,
  pictureJpegAndGif: `<p><img src="${dataUrl({
    type: 'image/gif',
    content: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64'),
  })}"></p>`,
  svgInline: `<div>${SVG}</div>`,
  svgPicture: `<img src="${dataUrl({
    type: 'image/svg+xml',
    content: SVG,
  })}" width="80" height="40">`,
};

const text = {
  preformatted: '<pre>a\n  b</pre>',
  lineBreaksInline: '<p><strong>a<br>b</strong></p><pre>c<br>d</pre>',
  lineHeights:
    '<p style="line-height:1.5">a</p><p style="line-height:150%">b</p><p style="line-height:20px">c</p><p style="line-height:14pt">d</p><p style="line-height:2em">e</p><p style="line-height:1.5rem">f</p><p style="line-height:normal">g</p>',
  fontSizes:
    '<p style="font-size:2em">a<span style="font-size:0.5em">b</span></p><p style="font-size:1.5rem">c</p><p style="font-size:x-large">d<span style="font-size:smaller">e</span></p><p style="font-size:120%">f</p><p style="font-size:1cm">g</p><p style="font-size:0.5in">h</p>',
  fontWeights:
    '<h1><span style="font-weight:normal">a</span></h1><p><span style="font-weight:600">b</span><span style="font-weight:300">c</span><b style="font-weight:lighter">d</b></p>',
  fontStyles:
    '<p><span style="font-style:italic">a</span><span style="font-style:oblique 10deg">b</span><em><span style="font-style:normal">c</span></em></p>',
  tabs: '<p>a\tb\t\tc</p>',
  capitalize: '<p style="text-transform:capitalize">don\'t stop naïve (well-known) “quoted”</p>',
  underlines:
    '<p><u>a</u><span style="text-decoration:underline wavy #ff0000">b</span><span style="text-decoration:underline line-through">c</span></p>',
  paragraphMargins:
    '<p style="margin:10px 20px">a</p><p style="margin:1px 2px 3px 4px">b</p><h2 style="margin-top:12pt;margin-bottom:0">c</h2><p style="margin:auto">d</p>',
  textIndents:
    '<p style="text-indent:40px">a</p><p style="text-indent:-2em;margin-left:2em">b</p><div style="font-size:20pt;text-indent:1em"><p style="font-size:10pt">c</p><h1>d</h1></div>',
  paragraphBorders:
    '<p style="border:1px solid #336699">a</p><h2 style="border-bottom:2pt dashed red;border-left:thick double">b</h2><p style="border:1px solid;border-top:none">c</p>',
  paragraphMark:
    '<p style="font-family:Georgia;font-size:20px;color:#336699;font-weight:bold">a</p><p style="font-size:9px"></p>',
};

const tables = {
  tableOnGridOf100: `<table><tr><td colspan="50">a</td><td colspan="50">b</td></tr><tr><td colspan="30">c</td><td colspan="70">d</td></tr></table>`,
  tableHeadingOf80Columns: `<table><tr>${'<th rowspan="2">a</th>'.repeat(
    78
  )}<th colspan="2">b</th></tr><tr><th>c</th><th>d</th></tr></table>`,
  headerRows:
    '<table><thead><tr><th>h</th><th>i</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>',
  fixedLayout:
    '<table style="table-layout:fixed;width:500px"><colgroup><col style="width:100px"><col width="20%"><col></colgroup><tr><td colspan="2">a</td><td>b</td></tr><tr><td>c</td><td rowspan="2">d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr></table>',
  unevenGrid:
    '<table><tr><td>1</td><td>2</td><td>3</td><td>4</td><td>5</td><td>6</td><td>7</td></tr></table>',
  cellPadding:
    '<table><tr><td style="padding:8px">a</td><td style="padding:1px 2px 3px 4px">b</td><td style="padding:4pt;padding-left:0">c</td></tr></table>',
  indent: '<table style="margin-left:36px"><tr><td>a</td></tr></table>',
  noSpacingAfter: '<table data-no-spacing-after="true"><tr><td>a</td></tr></table><p>b</p>',
  wrap: '<table data-wrap="right" data-wrap-gap="24" style="width:200px"><tr><td>a</td></tr></table><p>beside</p>',
  exactBorders:
    '<table style="border:1px solid #000;border-collapse:collapse"><tr><td style="border:3px dotted red">a</td><td style="border-width:2px">b</td></tr><tr><td>c</td><td>d</td></tr></table>',
  rowStyles:
    '<table><tr style="font-size:1.5em;font-weight:bold;background-color:#eee;height:40px"><td>a</td><td>b</td></tr></table>',
  nested:
    '<table style="table-layout:fixed;width:400px"><tr><td><table><tr><td>a</td><td>b</td></tr></table></td><td>c</td></tr></table>',
};

const lists = {
  checklist:
    '<ul data-checklist="true"><li data-checked="true" data-strike="true">done</li><li><p>todo</p><p>more</p><ul><li>plain</li></ul></li></ul>',
  checklistInRtl: '<ul data-checklist="true" style="font-size:20px"><li>a</li></ul>',
  outline:
    '<ol data-numbering="outline" data-start="3"><li>a<ol><li>b<ol style="list-style-type:lower-alpha"><li>c</li></ol></li></ol></li><li>d</li></ol>',
  suffix:
    '<ol data-suffix=")" style="list-style-type:lower-alpha"><li>a</li></ol><ol data-suffix=")"><li>b</li></ol>',
  leadingZero: '<ol style="list-style-type:decimal-leading-zero"><li>a</li></ol>',
  bullets:
    '<ul data-bullet="❖"><li>a</li></ul><ul data-bullet="●"><li>b</li></ul><ul data-bullet="no"><li>c</li></ul><ul style="list-style-type:square"><li>d</li></ul>',
  continuation: '<ul><li><p>a</p><p>b</p><ol><li>c</li></ol>d</li></ul>',
};

const documents = {
  sections: {
    html: `<div data-docx-section="0"><p>One</p><table><tr><td>a</td></tr></table></div><div data-docx-section="1"><p><img src="${WIDE_PICTURE}"></p></div><p>Last</p>`,
    header: '<p>Running</p>',
    footer: '<p>Foot</p>',
    options: {
      ...BL,
      ...BANDS,
      pageNumber: true,
      lineNumber: true,
      sections: [
        { orientation: 'landscape', margins: { left: '1in', top: 0 }, headerHTML: '<p>Own</p>' },
        {
          pageSize: { width: '21cm', height: '29.7cm' },
          footerHTML: `<p><img src="${PICTURE}"></p>`,
        },
      ],
    },
  },
  sectionsWithoutBrowserLayout: {
    html: '<div data-docx-section="0"><p>One</p></div><p>Last</p>',
    options: { sections: [{ orientation: 'landscape' }] },
  },
  firstPage: {
    html: '<p>Body</p>',
    header: '<p>Running</p>',
    footer: '<p>Foot</p>',
    options: {
      ...BL,
      ...BANDS,
      firstPage: { headerHTML: `<p>Cover <img src="${PICTURE}"></p>`, footerHTML: '' },
    },
  },
  firstPageWithSections: {
    html: '<div data-docx-section="0"><p>One</p></div><p>Last</p>',
    header: '<p>Running</p>',
    options: {
      header: true,
      skipFirstHeaderFooter: true,
      firstPage: { headerHTML: '<p>Cover</p>' },
      sections: [{ headerHTML: '<p>Own</p>' }],
    },
  },
  skipFirstHeaderFooter: {
    html: '<p>Body</p>',
    header: '<p>Running</p>',
    options: { header: true, skipFirstHeaderFooter: true, lineNumber: true },
  },
  lineNumbers: {
    html: '<p>Body</p>',
    options: {
      lineNumber: true,
      lineNumberOptions: { countBy: 5, start: 2, restart: 'newPage' },
    },
  },
  headerAndFooterTypes: {
    html: '<p>Body</p>',
    header: '<p>Running</p>',
    footer: '<p>Foot</p>',
    options: { ...BANDS, headerType: 'even', footerType: 'first', pageNumber: true },
  },
  properties: {
    html: '<p>Body</p>',
    options: {
      title: 'Title',
      subject: 'Subject',
      creator: 'Author',
      keywords: ['one', 'two'],
      description: 'Description',
      lastModifiedBy: 'Editor',
      revision: 7,
    },
  },
  language: {
    html: '<p>שלום</p><ul><li>א</li></ul>',
    options: { lang: 'he-IL', direction: 'rtl', complexScriptFontSize: 30 },
  },
  decodedEntities: {
    html: '<p>&amp;eacute;</p>',
    header: '<p>&amp;eacute;</p>',
    options: { header: true, decodeUnicode: true },
  },
  unminified: {
    html: '<table>\n  <tr>\n    <td>a</td>\n  </tr>\n</table>\n<p>  two  spaces  </p>',
    options: { ...BL, preprocessing: { skipHTMLMinify: true } },
  },
  cellHeadings: {
    html: '<table><tr><td><h2>a</h2></td><td>b</td></tr></table>',
    options: { table: { cellHeadings: true, addSpacingAfter: false } },
  },
  tableDefaults: {
    html: '<table><tr><td>a</td><td>b</td></tr></table>',
    options: {
      table: {
        row: { cantSplit: true },
        borderOptions: { size: 4, stroke: 'double', color: 'FF0000' },
      },
    },
  },
  listIndents: {
    html: '<ul><li><p>a</p><p>b</p><ol><li>c</li></ol></li></ul>',
    options: { numbering: { levelIndent: 675, hangingIndent: 375 } },
  },
  listDefaultStyle: {
    html: '<ol><li>a</li></ol>',
    options: { numbering: { defaultOrderedListStyleType: 'upperRoman' } },
  },
  symbolFonts: {
    html: '<ul data-checklist="true"><li>a</li></ul><ul data-bullet="➔"><li>b</li></ul>',
    options: { ...BL, symbolFont: { checkbox: 'Noto Sans Symbols', glyph: 'Noto Sans Symbols 2' } },
  },
  nativeSvg: {
    html: `<p>a</p>${SVG}`,
    options: { imageProcessing: { svgHandling: 'native' } },
  },
};

const browserLayoutProbes = Object.entries({
  ...markers,
  ...pictures,
  ...text,
  ...tables,
  ...lists,
}).map(([name, html]) => ({ name: `browserLayout: ${name}`, html, options: BL }));

const documentProbes = Object.entries(documents).map(([name, probe]) => ({
  name: `options: ${name}`,
  html: probe.html,
  headerHTML: probe.header,
  footerHTML: probe.footer,
  options: probe.options,
}));

const probes = [...browserLayoutProbes, ...documentProbes];

export default probes;
