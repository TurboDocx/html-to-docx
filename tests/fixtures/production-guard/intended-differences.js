/*
 * Output changes since the release in production that are meant. Without an entry here, any change
 * fails tests/production/same-documents.test.js.
 *
 * Each entry says what becomes what, so the rest of the part is still compared:
 *
 *   {
 *     reason: 'A line break is in a run (#275)',
 *     cases: ['browserLayout: lineBreaksInline'], // or a RegExp, for a change many documents show
 *     part: 'word/document.xml',
 *     from: '<w:jc w:val="left">',
 *     to: '<w:jc w:val="start">',
 *   }
 *
 * `from` is text or a RegExp with the g flag, matched against the release's part in canonical form
 * (one node per line, children indented two spaces, attributes sorted; see
 * ../../helpers/canonical-docx.js); every match is replaced with `to`, text or a function as for
 * String.replaceAll. The result must then equal
 * this branch's part exactly.
 *
 * Once a release carries a change, its entry changes nothing any more, and
 * tests/production/stale-differences.test.js asks for it to be deleted.
 */

// With browserLayout, and in the runs only: the paragraph mark keeps the two attributes it had.
const eastAsianFonts = {
  reason: 'A font of the text is the font of its East Asian characters too (#281)',
  cases: /browserLayout|every option/,
  from: /(?<=<w:r>\n *<w:rPr>\n *(?:<w:rStyle [^>]*>\n *)?)<w:rFonts w:ascii="([^"]+)" w:hAnsi="\1">/g,
  to: '<w:rFonts w:ascii="$1" w:eastAsia="$1" w:hAnsi="$1">',
};

const lineBreak = '        <w:br w:type="textWrapping">\n        <w:t xml:space="preserve">\n';

const preformattedExamples = {
  reason: 'With browserLayout, a newline in <pre> is a line break (#274)',
  cases: /^example\/example(?:-node)?\.js#0 \((?:browserLayout|every option)\)$/,
  part: 'word/document.xml',
};

const containerStyles = {
  reason: 'With browserLayout, text takes the text styles of the elements around it (#276)',
  part: 'word/document.xml',
};

const inBothLayouts = (document) => [`${document} (browserLayout)`, `${document} (every option)`];

const horizontalRules = {
  reason: 'With browserLayout, an <hr> is a line (#102)',
  part: 'word/document.xml',
};
const horizontalRule = (indentation = '') =>
  [
    '    <w:p>',
    '      <w:pPr>',
    '        <w:pBdr>',
    '          <w:bottom w:color="808080" w:space="0" w:sz="6" w:val="single">',
    '          <w:between w:color="808080" w:space="0" w:sz="6" w:val="single">',
    '        <w:spacing w:after="110" w:before="110" w:lineRule="auto">',
    `${indentation}        <w:rPr>`,
    '          <w:sz w:val="2">',
    '      <w:r>',
    '        <w:rPr>',
    '          <w:sz w:val="2">',
    '',
  ].join('\n');

const keptText = {
  reason: 'HTML that the minifier rejects keeps its text, instead of a blank document (#286)',
  part: 'word/document.xml',
};

// The blank document had one section. Its text brings back the first of the two, with the first page's bands.
const firstSection = [
  '    <w:p>',
  '      <w:pPr>',
  '        <w:spacing w:after="0" w:before="0" w:line="20" w:lineRule="exact">',
  '        <w:rPr>',
  '          <w:sz w:val="2">',
  '        <w:sectPr>',
  '          <w:headerReference r:id="rId10" w:type="default">',
  '          <w:footerReference r:id="rId7" w:type="default">',
  '          <w:headerReference r:id="rId8" w:type="first">',
  '          <w:footerReference r:id="rId9" w:type="first">',
  '          <w:type w:val="nextPage">',
  '          <w:pgSz w:h="12240" w:orient="landscape" w:w="15840">',
  '          <w:pgMar w:bottom="1440" w:footer="720" w:gutter="0" w:header="720" w:left="1440" w:right="1800" w:top="1440">',
  '          <w:lnNumType w:countBy="1" w:restart="continuous" w:start="0">',
  '          <w:titlePg>',
  '',
].join('\n');
const lastSection = [
  '    <w:p>',
  '      <w:pPr>',
  '        <w:spacing w:lineRule="auto">',
  '      <w:r>',
  '        <w:rPr>',
  '        <w:t xml:space="preserve">',
  '          "Last section"',
  '',
].join('\n');
const inTwoSections = ({ text, after = '' }) => ({
  from: /(?<=^ {8}<w:t xml:space="preserve">\n) {4}<w:sectPr>\n[\s\S]*/gm,
  to: (section) => {
    const last = section.replaceAll(
      /^ {6}<w:(?:(?:header|footer)Reference .* w:type="first"|titlePg)>\n?/gm,
      ''
    );
    return `          ${text}\n${firstSection}${after}${last}`;
  },
});

// The text of `tests/nested-tables.test.js#50`, a table in a <div> in a cell, whose paragraph was empty.
const tableInCell = (width) =>
  [
    '          <w:p>',
    '            <w:pPr>',
    '              <w:spacing w:after="0" w:before="0" w:line="20" w:lineRule="exact">',
    '          <w:tbl>',
    '            <w:tblPr>',
    '              <w:tblBorders>',
    '                <w:top w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                <w:bottom w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                <w:left w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                <w:right w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '              <w:tblCellMar>',
    '                <w:top w:type="dxa" w:w="80">',
    '                <w:bottom w:type="dxa" w:w="80">',
    '                <w:left w:type="dxa" w:w="160">',
    '                <w:right w:type="dxa" w:w="160">',
    '              <w:jc w:val="center">',
    '            <w:tblGrid>',
    `              <w:gridCol w:w="${width}">`,
    '            <w:tr>',
    '              <w:trPr>',
    '              <w:tc>',
    '                <w:tcPr>',
    '                  <w:tcBorders>',
    '                    <w:top w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                    <w:bottom w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                    <w:left w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                    <w:right w:color="000000" w:space="0" w:sz="1" w:val="single">',
    '                <w:p>',
    '                  <w:pPr>',
    '                    <w:spacing w:lineRule="auto">',
    '                  <w:r>',
    '                    <w:rPr>',
    '                    <w:t xml:space="preserve">',
    '                      "inside div in td"',
    '          <w:p>',
    '            <w:pPr>',
    '              <w:spacing w:after="0" w:before="0" w:line="20" w:lineRule="exact">',
    '',
  ].join('\n');

const intendedDifferences = [
  { ...eastAsianFonts, part: 'word/document.xml' },
  { ...eastAsianFonts, part: 'word/header1.xml' },
  {
    reason:
      'A line break in <strong>, <pre> and the like is in a run, the only place it is valid (#275)',
    cases: ['browserLayout: lineBreaksInline'],
    part: 'word/document.xml',
    from: /^( {6})(<w:br w:type="textWrapping">)$/gm,
    to: '$1<w:r>\n$1  $2',
  },
  {
    reason: 'With browserLayout, a newline in <pre> is a line break (#274)',
    cases: ['browserLayout: preformatted'],
    part: 'word/document.xml',
    from: '          "a\\n  b"\n',
    to: `          "a"\n${lineBreak}          "  b"\n`,
  },
  {
    ...preformattedExamples,
    // The first newline is dropped. White space alone, here before the picture, is not in this form.
    from: /^ {10}"\\n( +Inside [Pp]re tag)\\n +"\n/gm,
    to: `          "$1"\n${lineBreak}`,
  },
  {
    ...preformattedExamples,
    // The newline between the picture and </pre>.
    from: /(?<=<w:rFonts w:ascii="Courier" [^>]*>\n {8}<w:t xml:space="preserve">\n)(?= {4}<w:p>\n)/g,
    to: lineBreak,
  },
  {
    ...horizontalRules,
    cases: inBothLayouts('tests/list-multiple-paragraphs.test.js#48'),
    from: /(?<=^ {2}<w:body>\n)(?! {4}<w:p>\n {6}<w:pPr>\n {8}<w:pBdr>)/gm,
    to: horizontalRule(),
  },
  {
    ...horizontalRules,
    // In a list item it was an empty paragraph.
    cases: inBothLayouts('tests/list-multiple-paragraphs.test.js#49'),
    from: / {4}<w:p>\n {6}<w:pPr>\n {8}<w:spacing w:lineRule="auto">\n( {8}<w:ind [^>]*>\n) {6}<w:r>\n {8}<w:rPr>\n(?= {4}<w:p>\n)/g,
    to: (_, indentation) => horizontalRule(indentation),
  },
  {
    reason: 'The rows of a <tfoot> are written, below the others (#208)',
    cases: [
      'tests/nested-tables.test.js#51 (as given)',
      'tests/nested-tables.test.js#51 (browserLayout)',
      'tests/nested-tables.test.js#51 (every option)',
    ],
    part: 'word/document.xml',
    // The row of the body, and after it one like it for the footer.
    from: /^( {12})<w:tr>\n(?:\1 .*\n)*?\1 .*"bodyCol"\n(?! {12}<w:tr>)/gm,
    to: (row) => row + row.replace('bodyCol', 'footerCol'),
  },
  {
    ...containerStyles,
    cases: [
      ...inBothLayouts('tests/html-parser.test.js#21'),
      ...inBothLayouts('tests/html-parser.test.js#22'),
    ],
    from: /^( {6}<w:r>\n {8}<w:rPr>\n)(?= {8}<w:t xml:space="preserve">\n {10}"Styled"\n)/gm,
    to: [
      '        <w:rPr>',
      '          <w:color w:val="ff0000">',
      '          <w:sz w:val="24">',
      '$1          <w:color w:val="ff0000">',
      '          <w:sz w:val="24">',
      '',
    ].join('\n'),
  },
  {
    ...containerStyles,
    cases: inBothLayouts('tests/vtree-iteration.test.js#2'),
    from: /(?<=^ {8}<w:rPr>\n)(?= {8}<w:t xml:space="preserve">\n {10}"Paragraph \d"\n)/gm,
    to: '          <w:color w:val="ff0000">\n',
  },
  {
    ...containerStyles,
    cases: inBothLayouts('tests/vtree-iteration.test.js#8'),
    from: /^( {6}<w:r>\n {8}<w:rPr>\n)(?= {8}<w:t xml:space="preserve">\n {10}"Child \d"\n)/gm,
    to: [
      '        <w:rPr>',
      '          <w:rFonts w:ascii="Arial" w:hAnsi="Arial">',
      '$1          <w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial">',
      '',
    ].join('\n'),
  },
  {
    ...containerStyles,
    // An item takes the font of the list item its list is in.
    cases: preformattedExamples.cases,
    from: /^( {10}<w:sz w:val="24">\n {6}<w:r>\n {8}<w:rPr>\n)(?= {10}<w:sz w:val="24">\n {8}<w:t xml:space="preserve">\n {10}"Sub bullet 6"\n)/gm,
    to: [
      '          <w:rFonts w:ascii="arial" w:hAnsi="arial">',
      '$1          <w:rFonts w:ascii="arial" w:eastAsia="arial" w:hAnsi="arial">',
      '',
    ].join('\n'),
  },
  {
    ...keptText,
    cases: [
      'tests/html-parser.test.js#30 (as given)',
      'tests/html-parser.test.js#30 (browserLayout)',
    ],
    from: /(?<=^ {8}<w:t xml:space="preserve">\n)(?= {4}<w:sectPr>)/gm,
    to: '          "&lt;&gt;&amp;\\""\n',
  },
  {
    ...keptText,
    cases: ['tests/html-parser.test.js#30 (every option)'],
    ...inTwoSections({ text: String.raw`"&lt;&gt;&amp;\""`, after: lastSection }),
  },
  {
    ...keptText,
    // An unclosed <script>: everything after it is its text.
    cases: [
      'tests/heading-integration.test.js#6 (every option)',
      'tests/xml-escape.test.js#1 (every option)',
    ],
    ...inTwoSections({ text: '"&lt;/div&gt;&lt;p&gt;Last section&lt;/p&gt;"' }),
  },
  {
    reason: 'With browserLayout, text-indent indents the first line of a paragraph (#140)',
    cases: ['browserLayout: textIndents'],
    part: 'word/document.xml',
    from: /(?<=<w:spacing [^>]*>\n)(?=(?: {8}<w:rPr>\n(?: {10}<.*\n)*)? {6}<w:r>\n(?: {8,}<.*\n)* {10}"([acd])"\n)/g,
    to: (_, text) => {
      const indent = {
        a: 'w:firstLine="600"',
        c: 'w:firstLine="400"',
        d: 'w:firstLine="400"',
      }[text];
      return `        <w:ind ${indent}>\n`;
    },
  },
  ...[
    { variant: 'as given', width: 8640 },
    { variant: 'browserLayout', width: 8320 },
    { variant: 'every option', width: 12280 },
  ].map(({ variant, width }) => ({
    reason: 'A block in a <div> in a table cell keeps its text (#301)',
    cases: [`tests/nested-tables.test.js#50 (${variant})`],
    part: 'word/document.xml',
    from: [
      '          <w:p>',
      '            <w:pPr>',
      '              <w:spacing w:lineRule="auto">',
      '            <w:r>',
      '              <w:rPr>',
      '',
    ].join('\n'),
    to: tableInCell(width),
  })),
];

export default intendedDifferences;
