# Tests

A change here must not change the documents callers already get, unless it says so. Four layers check
that:

| Layer            | What it catches                                                                  | Where                               |
| ---------------- | -------------------------------------------------------------------------------- | ----------------------------------- |
| Production guard | Any difference from npm's latest release, in any part of the package             | `production/same-documents.test.js` |
| Older callers    | A caller of 1.23.3 who passes none of the newer options getting another document | `zero-regression.test.js`           |
| Structure        | Markup Word repairs or drops, in every document any suite converts               | `helpers/check-every-document.js`   |
| Behaviour        | What one element, style or option becomes                                        | every other suite                   |

Coverage of `index.js` and `src/` cannot go down: `jest.config.js` holds the thresholds, and
`npm run test:all`, which CI runs on every pull request, fails under them.

## Running

```bash
npm run test:unit                         # every suite but the production guard
npm run test:unit:coverage                # the same, with coverage and its thresholds
npx jest tests/content.test.js            # one suite
npm run test:production                   # the comparison with npm's latest release
npm run test:production:stale             # intended differences that release already has
RENDER_TESTS=1 npx jest libreoffice       # needs LibreOffice and Ghostscript; CI has a job for it
npm run test:all                          # the unit suites with coverage, then the examples
```

`npx jest --coverage <one suite>` always fails the thresholds: they are for the whole run.

## Adding a test

- **A new option, attribute or element**: a probe in `fixtures/production-guard/probes.js` (the next
  release has to keep it), and tests of its output in a suite named after it.
- **A bug fix**: a test that fails without the fix, in the suite for that feature.
- **A CSS length, colour or page size**: `lengths.test.js` or `page-options.test.js`.
- **What an element, list, figure or cell becomes**: `content.test.js`.
- **A picture, a download or an inline SVG**: `images.test.js` or `inline-svg.test.js`.
- **Table borders**: `table-border-matrix.test.js` crosses every property, side, place and layout.

Write the expected markup out by hand. A test that only checks that nothing threw, or that computes
its expectation with the code under test, cannot fail when the document is wrong. `helpers/render.js`
converts and reads the result back:

```javascript
import { briefs, render } from './helpers/render';

it('writes bold text', async () => {
  const { body } = await render({ html: '<p><b>a</b></p>' });
  expect(briefs(body, 'w:r')).toStrictEqual(['r{rPr{b} t"a"}']);
});
```

No test may use the network: mock `axios`, or serve the file from the test as
`production/same-documents.test.js` does.

## The production guard

It compares with the release npm's `latest` tag names when it runs, and prints that version. Nothing
in this repository names it, so a release needs no commit here. `production/latest-release.js` installs
it under `node_modules/.cache`, without its install scripts. If npm cannot be reached, the run fails,
in CI and on your machine: a guard that skips would look like one that passed.

Comparing with 1.23.3 is another promise, that callers who use none of the newer options keep their
documents, so `zero-regression.test.js` stays on that version.

## When the output is meant to change

The guard fails and prints the lines that differ. If that is the point of the change, declare it in
`fixtures/production-guard/intended-differences.js`: the cases, the part, the text the release writes,
the text this branch writes and the reason. Declare the narrowest text that covers it: everything else
in that part is still compared.

Once a release has the change, its entry is stale. `production/stale-differences.test.js` then fails
and names each entry, or each case of one, to delete. It has a CI job of its own, "Stale intended
differences", because a new release turns it red on every open pull request at once. Clean up the list
in one pull request; the others can merge meanwhile, since a stale entry does not weaken or fail the
guard. Do not make that job a required check.

Cases in `open-pull-requests.test.js` record what a named open pull request changes. The pull request
updates or deletes its own case.

## When the structure check fails

The message names the rule and the element. Fix the markup. `known-violations.js`, beside the intended
differences, lists the faults the converter already had when the check was added. Each entry holds a
document that shows its fault, so fixing the fault fails the entry until it is deleted. Do not add to
the list for new code.

---

## Testing Framework (`helpers/`)

The `helpers/` directory contains a high-performance testing framework for validating DOCX output.

### Architecture Overview

The framework uses a **parse-once, lazy-load** architecture:

1. **Parse once per test** - DOCX is unzipped and parsed once, then reused across assertions
2. **Lazy parsing** - Paragraph properties only parsed when accessed (~50% faster for text-only tests)
3. **Compiled regexes** - Patterns compiled once at module load (~5-10% improvement)
4. **Shared validation** - Common validation logic extracted to helpers

### Files

```
helpers/
├── render.js               # Convert, and read any part back as nodes or one-line notation
├── ooxml-structure.js      # Structural rules for a whole package, with a strict XML parser
├── check-every-document.js # Applies them to every document any suite converts
├── canonical-docx.js       # Canonical form of a package, for comparing two releases
├── images.js               # Pictures of any size, without files
├── constants.js            # Compiled regex patterns with documentation
├── docx-validator.js       # Core parsing utilities (unzip, extract, parse)
└── docx-assertions.js      # High-level assertion helpers
```

### Basic Usage

```javascript
import { parseDOCX, assertParagraphCount, assertParagraphText } from './helpers/docx-assertions.js';

test('should create document with correct content', async () => {
  const docx = await HTMLtoDOCX('<p>Hello</p><p>World</p>');

  // Parse DOCX once
  const parsed = await parseDOCX(docx);

  // Run multiple assertions on parsed result (no re-parsing)
  assertParagraphCount(parsed, 2);
  assertParagraphText(parsed, 0, 'Hello');
  assertParagraphText(parsed, 1, 'World');
});
```

### Performance Characteristics

**Lazy Parsing:**

- Properties parsed on-demand (only when accessed)
- Cached after first access
- ~50% faster for tests that only check text content
- Same speed for tests that check all properties

**Example:**

```javascript
const parsed = await parseDOCX(docx);

// Only text is parsed (fast)
console.log(parsed.paragraphs[0].text);

// Properties parsed on first access, then cached
console.log(parsed.paragraphs[0].properties.alignment);

// Cached value returned (no re-parsing)
console.log(parsed.paragraphs[0].properties.alignment);
```

### Available Assertions

#### Paragraph Assertions

- `assertParagraphCount(parsed, count)` - Verify number of paragraphs
- `assertParagraphText(parsed, index, expectedText)` - Verify paragraph text
- `assertParagraphAlignment(parsed, index, alignment)` - Verify alignment (left, center, right, both)
- `assertParagraphProperty(parsed, index, propertyName, value)` - Generic property assertion
- `assertAllParagraphsHaveProperty(parsed, propertyName, value)` - Assert all paragraphs have property

#### Run (Text Formatting) Assertions

- `assertRunColor(parsed, paraIndex, hexColor)` - Verify text color
- `assertRunFont(parsed, paraIndex, fontName)` - Verify font family

#### Advanced Usage

```javascript
// Direct access to parsed structure
const parsed = await parseDOCX(docx);

// Access paragraph properties
const para = parsed.paragraphs[0];
console.log(para.text); // Text content
console.log(para.properties.alignment); // Alignment
console.log(para.properties.spacingBefore); // Spacing before (TWIPs)
console.log(para.properties.spacingAfter); // Spacing after (TWIPs)

// Access run (formatting) properties
const run = para.runs[0];
console.log(run.text); // Text content
console.log(run.font); // Font family
console.log(run.color); // Color (hex)
console.log(run.fontSize); // Font size (half-points: 24 = 12pt)
console.log(run.bold); // Bold flag
console.log(run.italic); // Italic flag
```

### What's Supported

✅ **Supported:**

- Paragraph text extraction
- Paragraph properties (alignment, spacing)
- Text run properties (font, color, size, bold, italic)
- Multiple paragraphs
- Complex nested HTML structures

❌ **Not Currently Supported:**

- Headers/footers (word/header1.xml)
- Styles.xml parsing
- Table validation
- Image data validation
- Hyperlinks
- Comments/track changes

### Implementation Details

**Regex vs XML Parser:**

- Uses regex for performance (10x faster than xmlbuilder2)
- Trade-off: Less robust for malformed XML
- Acceptable: Test DOCX files are always well-formed

**Lazy Parsing Implementation:**

```javascript
class LazyParagraph {
  get text() {
    if (this._text === null) {
      this._text = extractText(this.xml); // Parse on first access
    }
    return this._text; // Return cached value
  }
}
```

**Regex Constants:**

- Defined in `constants.js` to avoid recompilation
- Performance: 10 paragraphs = 1 regex compilation instead of 10

### Limitations

1. **Regex-based parsing** - May fail on complex/malformed XML
2. **document.xml only** - Doesn't parse other DOCX parts
3. **No style validation** - Doesn't check styles.xml consistency

### Future Enhancements

**Not implemented (document for future):**

- Test-level caching for identical HTML inputs
- More assertion helpers (tables, images, hyperlinks)
- Debugging utilities (`dumpParagraph()`, `dumpStructure()`)
- Header/footer parsing
- TypeScript definitions for better intellisense

### Examples

See `vtree-iteration.test.js` for comprehensive usage examples.
