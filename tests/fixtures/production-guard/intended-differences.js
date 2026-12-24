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
    reason: 'With browserLayout, a text decoration ends with its element (#288)',
    cases: preformattedExamples.cases,
    part: 'word/document.xml',
    from: /^ {10}<w:strike w:val="true">\n {10}<w:u w:color="ff0000" w:val="single">\n(?= {8}<w:t xml:space="preserve">\n {10}"oustide every tag"\n)/gm,
    to: '          <w:u w:color="ffa500" w:val="single">\n',
  },
];

export default intendedDifferences;
