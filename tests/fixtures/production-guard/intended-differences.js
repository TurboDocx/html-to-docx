/*
 * Output changes since 1.24.0 that are meant. Without an entry here, any change fails
 * tests/production-guard.test.js.
 *
 * Each entry says what becomes what, so the rest of the part is still compared:
 *
 *   {
 *     reason: 'Run fonts name w:eastAsia too (#281)',
 *     cases: ['browserLayout: fontSizes'], // or 'all', for a change every document can show
 *     part: 'word/document.xml',
 *     from: '<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia">',
 *     to: '<w:rFonts w:ascii="Georgia" w:eastAsia="Georgia" w:hAnsi="Georgia">',
 *   }
 *
 * `from` is text or a RegExp with the g flag, matched against 1.24.0's part in canonical form (one
 * node per line, children indented two spaces, attributes sorted; see ../../helpers/canonical-docx.js);
 * every match is replaced with `to`. The result must then equal this branch's part exactly.
 *
 * An entry that no longer changes anything fails the suite: delete it, which is also what to do with
 * all of them when `h2d-prod` in package.json moves to a release that carries the changes.
 */
const intendedDifferences = [
  {
    reason:
      'A line break in <strong>, <pre> and the like is in a run, the only place it is valid (#275)',
    cases: ['browserLayout: lineBreaksInline'],
    part: 'word/document.xml',
    from: /^( {6})(<w:br w:type="textWrapping">)$/gm,
    to: '$1<w:r>\n$1  $2',
  },
];

export default intendedDifferences;
