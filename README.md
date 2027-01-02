[![TurboDocx HTML to DOCX](./banner.png)](https://www.turbodocx.com)

@turbodocx/html-to-docx
====================
[![NPM Version][npm-image]][npm-url]
[![CodeQL](https://github.com/TurboDocx/html-to-docx/workflows/CodeQL/badge.svg)](https://github.com/TurboDocx/html-to-docx/actions/workflows/codeql.yml)
[![GitHub Stars](https://img.shields.io/github/stars/turbodocx/html-to-docx?style=social)](https://github.com/turbodocx/html-to-docx)
[![Type Script](https://shields.io/badge/TypeScript-3178C6?logo=TypeScript&logoColor=FFF&style=flat-square)](https://typescript.org)
[![Discord](https://img.shields.io/badge/Discord-Join%20Us-7289DA?logo=discord)](https://discord.gg/NYKwz4BcpX)
[![npm](https://img.shields.io/npm/dm/@turbodocx/html-to-docx)](https://www.npmjs.com/package/@turbodocx/html-to-docx)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-agentskills.io-8A2BE2)](https://agentskills.io)
[![Quickstart Skill](https://skills.sh/b/TurboDocx/quickstart)](https://github.com/TurboDocx/quickstart)
[![X](https://img.shields.io/badge/X-@TurboDocx-1DA1F2?logo=x&logoColor=white)](https://twitter.com/TurboDocx)
[![Embed TurboDocx in Your App in Minutes](https://img.shields.io/badge/Embed%20TurboDocx%20in%20Your%20App%20in%20Minutes-8A2BE2)](https://www.turbodocx.com/use-cases/embedded-api?utm_source=github&utm_medium=repo&utm_campaign=open_source)

Convert HTML to Word, Google Docs, and DOCX files with the fastest, most reliable JavaScript library available. Built for modern applications that demand speed and precision—from AI-powered document generation to enterprise reporting systems.

Based on the original work and assisted by the original contributors of [privateOmega/html-to-docx](https://github.com/privateOmega/html-to-docx), this library is now actively maintained and enhanced by TurboDocx, ensuring continuous improvements and long-term support for production environments.

## 🌐 Explore the TurboDocx Ecosystem

| Package | Links | Description |
|---------|-------|-------------|
| API & SDK | [![Website](https://img.shields.io/badge/Website-TurboDocx-8A2BE2)](https://www.turbodocx.com/products/api-and-sdk) | Production-ready SDK for e-signature, document generation, template processing, and more |
| TurboSign | [![Website](https://img.shields.io/badge/Website-TurboDocx-8A2BE2)](https://www.turbodocx.com/products/api-and-sdk) | Digital signature API for seamless e-signature workflows |
| sdk | [![GitHub](https://img.shields.io/github/stars/turbodocx/sdk?style=social)](https://github.com/TurboDocx/sdk) | Official TurboDocx SDK for seamless API integration |
| html-to-docx for Blood | [![GitHub](https://img.shields.io/github/stars/turbodocx/html-to-docx-blood?style=social)](https://github.com/TurboDocx/html-to-docx-blood) | This library in the [Blood](https://github.com/anomalyco/blood) language: the same output, about 3x faster. Also for Python and, as WebAssembly, for the browser |
| next-plugin-llms | [![GitHub](https://img.shields.io/github/stars/turbodocx/next-plugin-llms?style=social)](https://github.com/TurboDocx/next-plugin-llms) | Next.js plugin for automatic llms.txt generation |
| n8n-nodes-turbodocx | [![npm](https://img.shields.io/npm/v/@turbodocx/n8n-nodes-turbodocx?logo=npm&logoColor=white&label=npm)](https://www.npmjs.com/package/@turbodocx/n8n-nodes-turbodocx) [![GitHub](https://img.shields.io/github/stars/turbodocx/n8n-nodes-turbodocx?style=social)](https://github.com/turbodocx/n8n-nodes-turbodocx) | n8n community node for TurboDocx API & TurboSign |
| TurboQuote | [![Website](https://img.shields.io/badge/Website-TurboDocx-8A2BE2)](https://www.turbodocx.com) | Sales quotes, proposals, and CPQ workflows with built-in e-signature |
<!-- | turbodocx | [![npm](https://img.shields.io/npm/v/turbodocx?logo=npm&logoColor=white&label=npm)](https://www.npmjs.com/package/turbodocx) | TurboDocx Node.js SDK | -->
<!-- | turbodocx-python | [![PyPI](https://img.shields.io/pypi/v/turbodocx?logo=python&logoColor=white&label=pypi)](https://pypi.org/project/turbodocx/) | TurboDocx Python SDK | -->
<!-- | turbodocx-ruby | [![Gem](https://img.shields.io/gem/v/turbodocx?logo=ruby&logoColor=white&label=gem)](https://rubygems.org/gems/turbodocx) | TurboDocx Ruby SDK | -->

## Why @turbodocx/html-to-docx?

🚀 **Lightning Fast Performance** - Pure JavaScript implementation with no dependencies on headless browsers or external binaries. Perfect for AI applications that need rapid document generation.

🔄 **Active Maintenance & Support** - Backed by TurboDocx with regular updates, bug fixes, and feature enhancements. Not another abandoned open-source project.

🤖 **AI-Ready Architecture** - Designed for modern AI workflows where speed matters. Generate thousands of documents without the overhead of browser automation.

⚡ **Zero External Dependencies** - No need for Puppeteer, Chrome, or LibreOffice. Pure Node.js implementation that works in any environment.

🎯 **Production Battle-Tested** - Used in production environments processing thousands of documents. Reliable, stable, and performant at scale.

🛠️ **Developer Experience** - Full TypeScript support, comprehensive documentation, and extensive examples to get you up and running in minutes.

## ⚡ Skip the boilerplate — let an agent scaffold it for you

Have an AI coding agent (Claude Code, Cursor, Copilot, Codex, Gemini CLI, OpenCode) install `@turbodocx/html-to-docx`, generate a helper module, and write a working framework-appropriate route handler in one step:

```bash
npx skills add TurboDocx/quickstart
```

Then run `/turbodocx-html-to-docx` inside your agent. The skill will:

1. Install `@turbodocx/html-to-docx` and any required peer dependencies
2. Detect your project structure (Express, Next.js, Fastify, NestJS, plain Node.js, etc.)
3. Generate a helper module and a framework-appropriate route/handler that returns a `.docx` response
4. Add example usage matching your existing code patterns

Source: [github.com/TurboDocx/quickstart](https://github.com/TurboDocx/quickstart).

## Need it faster, or in Python, .NET or another language?

Try our [Blood port](https://github.com/TurboDocx/html-to-docx-blood). It is **about 3x faster** on average ([1.9x to 3.9x, depending on the document](https://github.com/TurboDocx/html-to-docx-blood#speed)), takes the same HTML and options, and writes the same documents. Its packages do not download linked images, so embed those as `data:` URLs.

| For | How |
|-----|-----|
| Python | [Package](https://github.com/TurboDocx/html-to-docx-blood/tree/main/packages/python) |
| .NET | [Package](https://github.com/TurboDocx/html-to-docx-blood/tree/main/packages/dotnet) |
| The command line | [Program](https://github.com/TurboDocx/html-to-docx-blood/tree/main/cli) |
| Browsers, React and Node.js, as WebAssembly | [Package](https://github.com/TurboDocx/html-to-docx-blood/tree/main/packages/npm) and [example](https://github.com/TurboDocx/html-to-docx-blood/tree/main/examples/react) |
| [Blood](https://github.com/anomalyco/blood) | [How to use it](https://github.com/TurboDocx/html-to-docx-blood#use) |
| Go, Rust, Java, Ruby, PHP and others that can call C or run WebAssembly | [What to load](https://github.com/TurboDocx/html-to-docx-blood/tree/main/binding) |

## Installation

Use the npm to install the project.

```bash
npm install @turbodocx/html-to-docx
```

### TypeScript Support

This package includes TypeScript typings. No additional installation is required to use it with TypeScript projects.

### TypeScript Example

```typescript
import HtmlToDocx from "@turbodocx/html-to-docx";

const htmlString = `<!DOCTYPE html>
    <html lang="en">
        <head>
            <meta charset="UTF-8" />
            <title>Document</title>
        </head>
        <body>
            <h1>Hello world</h1>
        </body>
    </html>`;

// Basic usage
async function basicExample() {
  const docx = await HtmlToDocx(htmlString);
  // docx is ArrayBuffer in Node.js or Blob in browser environments
}

// With header
async function withHeader() {
  const headerHtml = "<p>Document Header</p>";
  const docx = await HtmlToDocx(htmlString, headerHtml);
}

// With document options
async function withOptions() {
  const docx = await HtmlToDocx(htmlString, null, {
    orientation: "landscape",
    title: "TypeScript Example",
    creator: "TurboDocx",
    table: {
      row: {
        cantSplit: true,
      },
      borderOptions: {
        size: 1,
        color: "000000"
      }
    },
    pageNumber: true,
    footer: true
  });
}

// With image processing options
async function withImageOptions() {
  const htmlWithImages = `<div>
    <img src="https://example.com/image.jpg" alt="Example">
  </div>`;
  
  const docx = await HtmlToDocx(htmlWithImages, null, {
    imageProcessing: {
      maxRetries: 3,          // Retry failed image downloads up to 3 times
      verboseLogging: true,   // Enable detailed logging for debugging
      downloadTimeout: 10000, // 10 second timeout per download attempt
      maxImageSize: 5242880   // 5MB max image size
    }
  });
}

// With all parameters
async function complete() {
  const headerHtml = "<p>Document Header</p>";
  const footerHtml = "<p>Page Footer</p>";
  
  const docx = await HtmlToDocx(
    htmlString,
    headerHtml,
    {
      orientation: "landscape",
      pageSize: {
        width: 12240,
        height: 15840
      },
      margins: {
        top: 1440,
        right: 1800,
        bottom: 1440,
        left: 1800
      },
      title: "Complete Example",
      creator: "TurboDocx",
    },
    footerHtml
  );
}
```

For more comprehensive TypeScript examples, check out the following files in the `example/typescript` directory:

- `typescript-example.ts` - A complete example showing how to generate and save DOCX files using TypeScript
- `type-test.ts` - Demonstrates the type checking capabilities provided by the TypeScript definitions

### Running the TypeScript Examples

To run the TypeScript examples:

```bash
# Navigate to the example directory
cd example/typescript

# Install ts-node globally (if not already installed)
npm install -g ts-node typescript

# Ensure @turbodocx/html-to-docx is built and accessible
# From the root directory of the project:
# npm install
# npm run build

# Run the TypeScript example directly
ts-node typescript-example.ts
```

This will generate two DOCX files in the `example/typescript` directory:
- `basic-example.docx` - A simple document with minimal configuration
- `advanced-example.docx` - A document with headers, footers, and advanced formatting options

## Browser Standalone Build

The library provides a standalone browser build that bundles all dependencies into a single file. This allows you to use the library directly in HTML pages without any build tools or module bundlers.

### Build Outputs

When you run `npm run build`, four distribution files are generated:

| File | Format | Size | Dependencies | Use Case |
|------|--------|------|--------------|----------|
| `dist/html-to-docx.esm.js` | ES Module | ~1.6 MB | External | Node.js ESM, server-side bundling |
| `dist/html-to-docx.umd.js` | UMD | ~1.6 MB | External | Node.js `require`, AMD |
| `dist/html-to-docx.browser.esm.js` | ES Module | ~1.6 MB | **All bundled** | Browser bundlers (Next.js, Vite, webpack) |
| `dist/html-to-docx.browser.js` | IIFE | ~1.6 MB | **All bundled** | Direct browser usage via `<script>`, CDN |

The package `exports` map points each environment at the right file
automatically, so consumers don't choose manually:

- **Browser bundlers** (Next.js/Turbopack, Vite, webpack) resolve the `browser`
  condition to `html-to-docx.browser.esm.js` — a self-contained ESM build with
  Node polyfills bundled in. `import HTMLtoDOCX from "@turbodocx/html-to-docx"`
  works with **no extra configuration**. See
  [`example/nextjs-example`](example/nextjs-example) for a complete app.
- **Node.js** resolves `import` → `esm.js` and `require` → `umd.js`.
- **`<script>` tags / CDNs** use `html-to-docx.browser.js` (IIFE) directly by URL.

### Build Commands

```bash
# Build all versions (ESM + UMD + Browser)
npm run build

# Build only the browser standalone version (development)
npm run build:browser

# Build only the browser standalone version (production, minified)
npm run build:browser:prod
```

### Browser Usage

Include the standalone browser build directly in your HTML. Versions up to 1.24.0 also need the globals `global`, `process` and `Buffer` to be defined before the script loads; see the README of your version.

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>HTML to DOCX Demo</title>
</head>
<body>
  <!-- Include the standalone browser build -->
  <script src="path/to/html-to-docx.browser.js"></script>
  
  <script>
    async function generateDocument() {
      const htmlContent = `
        <h1>Hello World</h1>
        <p>This is a <strong>test document</strong> generated in the browser.</p>
      `;
      
      try {
        const result = await HTMLToDOCX(htmlContent, null, {
          title: 'My Document',
          creator: 'Browser App'
        });
        
        // Convert result to Blob for download
        let blob;
        if (result instanceof Blob) {
          blob = result;
        } else if (result instanceof ArrayBuffer || result instanceof Uint8Array) {
          blob = new Blob([result], { 
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
          });
        }
        
        // Trigger download
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'document.docx';
        a.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        console.error('Error generating DOCX:', error);
      }
    }
  </script>
  
  <button onclick="generateDocument()">Generate DOCX</button>
</body>
</html>
```

### Testing the Browser Build

A test page is included to verify the browser build works correctly:

```bash
# Build and start the test server
npm run test:browser
```

Then open http://localhost:8080/tests/test_browser.html in your browser.

The test page allows you to:
- Edit HTML content in a textarea
- Click "Generate DOCX" to create and download a Word document
- See status messages for success or errors

### CDN Usage

You can also host the browser build on a CDN for easy inclusion:

```html
<!-- Example: Self-hosted or CDN -->
<script src="https://your-cdn.com/html-to-docx/1.18.1/html-to-docx.browser.js"></script>
```

### Limitations in Browser Environment

- **Sharp (SVG conversion)**: The `sharp` image processing library is not available in browsers. SVG images will be embedded natively (requires Office 2019+).
- **File System**: No direct file system access. Documents are returned as Blob/ArrayBuffer for download.
- **Image URLs**: Remote images must be CORS-enabled or converted to base64 data URLs.

## Usage

```js
await HTMLtoDOCX(htmlString, headerHTMLString, documentOptions, footerHTMLString)
```

Full examples can be found under `example/`, including a complete
[Next.js app](example/nextjs-example) that generates a `.docx` in the browser.

### Parameters

- `htmlString` <[String]> clean html string equivalent of document content.
- `headerHTMLString` <[String]> clean html string equivalent of header. Defaults to `<p></p>` if header flag is `true`.
- `documentOptions` <?[Object]>
  - `orientation` <"portrait"|"landscape"> defines the general orientation of the document. Defaults to portrait.
  - `pageSize` <?[Object]> Defaults to U.S. letter portrait orientation.
    - `width` <[Number]> width of the page for all pages in this section in [TWIP]. Defaults to 12240. Maximum 31680. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `height` <[Number]> height of the page for all pages in this section in [TWIP]. Defaults to 15840. Maximum 31680. Supports equivalent measurement in [pixel], [cm] or [inch].
  - `margins` <?[Object]>
    - `top` <[Number]> distance between the top of the text margins for the main document and the top of the page for all pages in this section in [TWIP]. Defaults to 1440. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `right` <[Number]> distance between the right edge of the page and the right edge of the text extents for this document in [TWIP]. Defaults to 1800. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `bottom` <[Number]> distance between the bottom of text margins for the document and the bottom of the page in [TWIP]. Defaults to 1440. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `left` <[Number]> distance between the left edge of the page and the left edge of the text extents for this document in [TWIP]. Defaults to 1800. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `header` <[Number]> distance from the top edge of the page to the top edge of the header in [TWIP]. Defaults to 720. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `footer` <[Number]> distance from the bottom edge of the page to the bottom edge of the footer in [TWIP]. Defaults to 720. Supports equivalent measurement in [pixel], [cm] or [inch].
    - `gutter` <[Number]> amount of extra space added to the specified margin, above any existing margin values. This setting is typically used when a document is being created for binding in [TWIP]. Defaults to 0. Supports equivalent measurement in [pixel], [cm] or [inch].
  - `title` <?[String]> title of the document.
  - `subject` <?[String]> subject of the document.
  - `creator` <?[String]> creator of the document. Defaults to `html-to-docx`
  - `keywords` <?[Array]<[String]>> keywords associated with the document. Defaults to ['html-to-docx'].
  - `description` <?[String]> description of the document.
  - `lastModifiedBy` <?[String]> last modifier of the document. Defaults to `html-to-docx`.
  - `revision` <?[Number]> revision of the document. Defaults to `1`.
  - `createdAt` <?[Date]> time of creation of the document. Defaults to current time.
  - `modifiedAt` <?[Date]> time of last modification of the document. Defaults to current time.
  - `headerType` <"default"|"first"|"even"> type of header. Defaults to `default`.
  - `header` <?[Boolean]> flag to enable header. Defaults to `false`.
  - `footerType` <"default"|"first"|"even"> type of footer. Defaults to `default`.
  - `footer` <?[Boolean]> flag to enable footer. Defaults to `false`.
  - `font` <?[String]> font name to be used. Defaults to `Times New Roman`.
  - `fontSize` <?[Number]> size of font in HIP(Half of point). Defaults to `22`. Supports equivalent measure in [pt].
  - `complexScriptFontSize` <?[Number]> size of complex script font in HIP(Half of point). Defaults to `22`. Supports equivalent measure in [pt].
  - `table` <?[Object]>
    - `row` <?[Object]>
      - `cantSplit` <?[Boolean]> flag to allow table row to split across pages. Defaults to `false`.
    - `cellHeadings` <?[Boolean]> write a heading (`<h1>`-`<h6>`) inside a table cell as a Word heading (its HeadingN style) rather than a plain paragraph. Defaults to `false`.
    - `borderOptions` <?[Object]>
      - `size` <?[Number]> denotes the border size. Defaults to `0`.
      - `stroke` <?[String]> denotes the style of the borderStrike. Defaults to `nil`.
      - `color` <?[String]> determines the border color. Defaults to `000000`.
    - `addSpacingAfter` <?[Boolean]> flag to add an empty paragraph after tables for spacing. Defaults to `true`.
  - `pageNumber` <?[Boolean]> flag to enable page number in footer. Defaults to `false`. Page number works only if footer flag is set as `true`.
  - `skipFirstHeaderFooter` <?[Boolean]> flag to skip first page header and footer. Defaults to `false`.
  - `firstPage` <?[Object]> Word's "Different first page": page 1's own header and footer.
    - `headerHTML` <?[String]> html string of the first page's header. An empty one leaves the band blank.
    - `footerHTML` <?[String]> html string of the first page's footer. An empty one leaves the band blank.
  - `sections` <?[Array]<[Object]>> the page sections before the last, which is the document's own. Wrap each section's HTML in `<div data-docx-section="i">` and describe it here with `orientation`, `pageSize`, `margins`, `headerHTML` and `footerHTML`.
  - `browserLayout` <?[Boolean]> lay the document out the way a browser renders the HTML: CSS line height, `em`/`rem` sizes, margins, padding, paragraph borders, repeating table header rows, fixed table layout, floating tables and pictures, checklists, outline numbering, symbol bullets, and the `data-*` markers described under [Browser layout](#browser-layout). Off by default, which keeps 1.23.3's output.
  - `symbolFont` <?[Object]> with `browserLayout`, the fonts of the glyphs no common text font has.
    - `checkbox` <?[String]> font of the checklist boxes (☐ ☑). Defaults to `Segoe UI Symbol`, with `DejaVu Sans` as its font table alternative.
    - `glyph` <?[String]> font of `data-bullet` characters outside Arial's set (❖ ➢ ➔ ❏ ◆ ★ …). Defaults to `DejaVu Sans`, with `Segoe UI Symbol` as its alternative.
  - `lineNumber` <?[Boolean]> flag to enable line numbering. Defaults to `false`.
  - `lineNumberOptions` <?[Object]>
    - `start` <[Number]> start of the numbering - 1. Defaults to `0`.
    - `countBy` <[Number]> skip numbering in how many lines in between + 1. Defaults to `1`.
    - `restart` <"continuous"|"newPage"|"newSection"> numbering restart strategy. Defaults to `continuous`.
  - `numbering` <?[Object]>
    - `defaultOrderedListStyleType` <?[String]> default ordered list style type. Defaults to `decimal`.
    - `levelIndent` <?[Number]> each list level's indent, in twips. Defaults to `720` (0.5in).
    - `hangingIndent` <?[Number]> how far a list marker or checkbox hangs before its text, in twips. Defaults to `360`.
  - `heading` <?[Object]> custom heading styles configuration
  - `heading1`-`heading6` <?[Object]> heading style configuration
    - `font` <?[String]> font family
    - `fontSize` <?[Number]> font size in half-points
    - `bold` <?[Boolean]> whether text is bold. Defaults to `true`
    - `spacing` <?[Object]> paragraph spacing configuration
      - `before` <?[Number]> spacing before heading in twips
      - `after` <?[Number]> spacing after heading in twips
    - `keepLines` <?[Boolean]> keep lines together. Defaults to `true`
    - `keepNext` <?[Boolean]> keep with next paragraph. Defaults to `true`
    - `outlineLevel` <?[Number]> outline level (0-5)
  - `decodeUnicode` <?[Boolean]> flag to enable unicode decoding of header, body and footer. Defaults to `false`.
  - `css` <?[String]> a CSS stylesheet applied to the content, header, and footer HTML. Selectors (type, class, id, descendant, grouped, etc.) are resolved by specificity and folded into each element's style; an element's own inline `style` wins over all but `!important`. Embedded `<style>` tags in the HTML are honored too once this option is given; `css: ''` turns on just those. A stylesheet that costs too much to apply is left out. See [CSS Stylesheet Support](#css-stylesheet-support). Defaults to `null`.
  - `lang` <?[String]> language localization code for spell checker to work properly. Defaults to `en-US`.
  - `direction` <?[String]> text direction for RTL (right-to-left) languages. Set to `'rtl'` for Arabic, Hebrew, etc. Defaults to `'ltr'`.
  - `preProcessing` <?[Object]>
    - `skipHTMLMinify` <?[Boolean]> flag to skip minification of HTML. Defaults to `false`.
  - `imageProcessing` <?[Object]>
    - `maxRetries` <?[Number]> maximum number of retry attempts for failed image downloads. Defaults to `2`.
    - `verboseLogging` <?[Boolean]> flag to enable detailed logging of image processing operations. Defaults to `false`.
    - `downloadTimeout` <?[Number]> timeout in milliseconds for each image download attempt. Defaults to `5000` (5 seconds).
    - `maxImageSize` <?[Number]> maximum allowed image size in bytes. Defaults to `10485760` (10MB).
    - `retryDelayBase` <?[Number]> base delay in milliseconds for exponential backoff between retries. Defaults to `500` (500ms).
    - `minTimeout` <?[Number]> minimum timeout in milliseconds. Defaults to `1000` (1 second).
    - `maxTimeout` <?[Number]> maximum timeout in milliseconds. Defaults to `30000` (30 seconds).
    - `minImageSize` <?[Number]> minimum image size in bytes. Defaults to `1024` (1KB).
    - `maxCacheSize` <?[Number]> maximum total cache size in bytes (LRU cache limit to prevent OOM). Defaults to `20971520` (20MB).
    - `allowPrivateNetwork` <?[Boolean]> allow image URLs on this machine and private networks (localhost, `10.x`, `192.168.x`, cloud metadata services). Defaults to `false`: such images are left out. Set it only for HTML you trust. Browsers ignore it.
    - `maxCacheEntries` <?[Number]> maximum number of unique images in cache (LRU eviction). Defaults to `100`.
    - `svgHandling` <?[String]> strategy for handling SVG images. Defaults to `'convert'`. Options:
      - `'convert'` - Converts SVG to PNG for maximum compatibility with all Word versions (requires `sharp` package)
      - `'native'` - Embeds SVG natively for Office 2019+ (preserves vector quality)
  - `math` <?[Object]>
    - `converter` <?[Function]> `(mathml: string, context: { display: boolean }) => string | Promise<string>` converts one MathML equation to OMML (must return markup starting with `<m:oMath>` or `<m:oMathPara>`). MathML support is off without it. See [Math (MathML) Support](#math-mathml-support).
- `footerHTMLString` <[String]> clean html string equivalent of footer. Defaults to `<p></p>` if footer flag is `true`.

### Returns

<[Promise]<[Buffer]|[Blob]>>

## CSS Stylesheet Support

Instead of putting a `style="..."` attribute on every element, you can attach a
CSS stylesheet via the `css` document option. Selectors are matched against your
HTML and resolved into the document, so you can style by tag, class, or id and
keep your markup clean.

```js
const HTMLtoDOCX = require('@turbodocx/html-to-docx');

const html = `
  <h1 class="title">Quarterly Report</h1>
  <p class="lead">Styled entirely from the stylesheet.</p>
  <p>A regular paragraph.</p>
  <p class="lead" style="color: #006600;">Inline color wins here.</p>
`;

const css = `
  h1, h2        { text-align: center; }
  .title        { color: #1a3c7a; font-size: 28pt; }
  p             { color: #222222; font-size: 12pt; }
  .lead         { color: #1a73e8; font-size: 14pt; }
`;

const buffer = await HTMLtoDOCX(html, null, { css });
```

How it resolves:

- **Selectors:** type (`p`), class (`.lead`), id (`#intro`), descendant
  (`div span`), and grouped (`h1, h2`) selectors are supported.
- **Specificity & cascade:** rules are applied by specificity
  (id > class/attribute > type), with source order breaking ties. What is inside
  `:not()` or `:is()` does not count.
- **Inline wins:** an element's own inline `style` attribute overrides a
  matching stylesheet rule, so existing inline styles keep working unchanged.
  Only a stylesheet declaration marked `!important` beats it, and beats more
  specific rules.
- **Shorthands:** a later `margin`, `padding`, `border`, `background` or
  `text-decoration` replaces the earlier longhands it covers, so `margin: 0`
  undoes an earlier `margin-left`, whether it comes from a later rule or from
  the inline style. Inside one inline style the order still does not matter, as
  before.
- **Values that cannot be read:** a stylesheet declaration is ignored, as a
  browser ignores what it does not know, when its value uses `var()`, `calc()`,
  `min()`, `max()`, `clamp()` or `env()`, is `inherit`, `initial`, `unset` or
  `revert`, or is a `color`, `background-color` or `background` this library
  cannot read as a colour (`currentColor`, `url(...)`, a gradient). An earlier
  readable declaration then stays in effect. `background: none` removes the
  background set by an earlier rule. Custom properties (`--name`) are ignored.
  Inline styles are read as before.
- **Colors** can be a name, hex, `rgb()` or `hsl()`, also with an alpha. A
  document has no transparency, so a color with an alpha is mixed with white. Of
  a `background`, only the color is used.
- **Text stays readable:** a text color is chosen for the background behind it,
  but this library does not write every background: not one it cannot read, nor
  that of a `<div>`, `<section>` or `<table>`. Where text could not be read
  without it, such as white text on white paper, its color is left out, or
  replaced by black or white. Text that the stylesheet itself hides, such as
  white text without a background, stays hidden.
- **`:root`** is the `<html>` element; in a fragment without one it matches
  nothing.
- **Embedded `<style>` tags:** with the `css` option, `<style>` blocks inside
  your HTML are honored and removed from the output (those for another medium,
  such as `media="print"`, are only removed). Pass `css: ''` to use just those.
  Without the option their text is written into the document as before.
- **Inheritance:** a rule on a container reaches the paragraphs inside it only
  with `browserLayout: true`, as for inline styles.
- **Applies everywhere:** the stylesheet is applied to the content, header, and
  footer HTML.
- **Supported properties:** any CSS property this library already understands
  from inline styles (color, `text-align`, `font-size`, `font-family`,
  width/height, borders, background, text-decoration, and so on). Properties the
  library does not consume are ignored.

Not supported in this version: at-rules such as `@media` and `@font-face`,
pseudo-elements, `:contains()` (it is not CSS), and external
`<link rel="stylesheet">` files (pass the CSS text via the `css` option
instead).

**Limits:** a stylesheet that costs too much to apply is left out as a whole and
the document is converted without it, so CSS you did not write cannot hold up a
conversion.

- Looking for matches: 20,000 steps for each node (element, text or comment) of
  the HTML, and 50 million in all. A step is one element looked at; a selector
  that names a tag, class or id the HTML does not contain costs nothing.
  Bootstrap 5 on a page built with its classes takes about 200 steps per node.
- Declarations written: 500 characters for each node, with 100,000 as the least
  and 5 million as the most.
- Hundreds of syntax errors in a large stylesheet.

What can reach a limit: a selector that walks many siblings, such as `h2 ~ p` or
`p:nth-of-type(2n)`, once one parent holds more than about 5,000 elements; chains
of several `~`; and a stylesheet with one rule per element for more than about
4,000 elements.

A runnable example lives in [`example/example-css-stylesheet.mjs`](example/example-css-stylesheet.mjs).

## Browser layout

By default the converter writes what 1.23.3 wrote. Pass `browserLayout: true` to lay the document out the way a browser renders the HTML instead, which is what you want when the HTML comes from an editor or a page whose look must survive the export. With it on:

- paragraph `margin-top` / `margin-bottom`, CSS `line-height`, `em` / `rem` font sizes, `font-weight` below 600 as not bold, `font-style: italic`, paragraph borders, tab characters (see below) and line breaks inside `<pre>`;
- `<hr>` as a horizontal line (see below);
- table cell `padding`, table `margin-left` indent, `table-layout: fixed`, `<thead>` rows repeated at the top of every page, and `data-no-spacing-after`;
- floating tables and pictures, picture crop, border and transparency, and alt text on the drawing itself (see below);
- text styles (`color`, `font-*`, `line-height`, `text-align`, `text-shadow`, `text-transform`) set on a container such as `<div>`, `<section>` or `<table>` are inherited by its content, also in lists, quotes and the cells of a table. A `color` is left out where it could hardly be read, such as white text in a dark `<div>`: the background of a container is not written, so its content is on white paper;
- `decimal-leading-zero`, `data-suffix`, `data-numbering="outline"`, `data-bullet`, Arial bullets for `disc` / `circle` / `square`, and checklists (`<ul data-checklist="true">`);
- a CSS `font-family` also sets the font of Chinese, Japanese and Korean text (without it that text keeps the document font);
- a link's own `style`, on its text: `text-decoration: none` (no underline), `color`, `background-color`, `font-weight`, `font-style` and a `font-size` in `pt` or `px`. In a line of text, any other value, such as `inherit`, an `em` size or one with `!important`, changes nothing. A link with a light color and no dark background that is written too also stays as it was, so that its text can be read;
- `data-shape` and `data-field` markers;
- each paragraph's mark carrying its own run properties, so a line is as tall in Word as in the browser.

Without `browserLayout`, all of these are ignored or handled as in 1.23.3. The options `firstPage`, `sections`, `table.cellHeadings` and `numbering.levelIndent` / `hangingIndent` do not depend on it.

### Tables and pictures

With `browserLayout: true`:

- `<thead>` rows become header rows that repeat on every page.
- `table-layout: fixed` keeps the columns as given instead of letting Word re-fit them to their content.
- `data-wrap="left"` or `"right"` on a `<table>` floats it at that edge of the margins with the text running beside it, `data-wrap-gap` px away (default 12, at most 48).
- On an `<img>`, `data-wrap` is `left`, `right`, `behind` or `front`, with `data-wrap-gap`, `data-position="text"` or `"page"`, and `data-x` / `data-y` px from the column and its line, or from the page. A picture without `data-wrap` stays in line.
- `data-crop-top`, `data-crop-right`, `data-crop-bottom` and `data-crop-left` crop a picture (each a fraction of it, from 0 up to but not including 1), `data-border-width` (px) and `data-border-color` draw a line around it, and `data-transparency` (0 to 100) makes it translucent.
- The `alt` text is also written on the drawing, so it shows in Word's Alt Text pane.

```html
<table data-wrap="right" data-wrap-gap="16" style="table-layout: fixed">…</table>
<img src="logo.png" data-wrap="left" data-border-width="2" data-border-color="#1f4e79" />
```

## Notes

Page breaks can be added using CSS `page-break-before: always` or `page-break-after` on any block element (`<p>`, `<h1>`–`<h6>`, `<div>`, etc.):
```html
<p style="page-break-before: always;">This paragraph starts on a new page</p>
<p style="page-break-after: always;">A page break follows this paragraph</p>
<div style="page-break-before: always;"><p>Content on new page</p></div>
```
`page-break-before` only triggers on the value `always`. `page-break-after` triggers on any value for backward compatibility.
The legacy `<div class="page-break"></div>` pattern is still supported for backward compatibility (contents inside are ignored).


CSS list-style-type for `<ol>` element are now supported. Just do something like this in the HTML:
```
  <ol style="list-style-type:lower-alpha;">
    <li>List item</li>
    ...
  </ol>
```
List of supported list-style-types (`decimal-leading-zero` needs `browserLayout: true`; without it that list is numbered with the default style):
- upper-alpha, will result in `A. List item`
- lower-alpha, will result in `a. List item`
- upper-roman, will result in `I. List item`
- lower-roman, will result in `i. List item`
- lower-alpha-bracket-end, will result in `a) List item`
- decimal-bracket-end, will result in `1) List item`
- decimal-bracket, will result in `(1) List item`
- decimal-leading-zero, will result in `01. List item`
- decimal, **(the default)** will result in `1. List item`

With `browserLayout: true`, add `data-suffix=")"` to close the count with a bracket in any of those formats: `<ol data-suffix=")" style="list-style-type: lower-roman">` numbers `i)`, `ii)`. Each nested `<ol>` uses the format it declares, so a list can count `1.` / `a.` / `i.` level by level.

Also you could add attribute `data-start="n"` to start the numbering from the n-th.

`<ol data-start="2">` will start the numbering from ( B. b. II. ii. 2. )

With `browserLayout: true`, multilevel outline numbering (`1.`, `1.1.`, `1.1.1.`) is available with `data-numbering="outline"`. Nested `<ol>`s that also declare `data-numbering="outline"` (or declare no numbering of their own) continue the same outline, so items under `2.` are numbered `2.1.`, `2.2.`:
```html
<ol data-numbering="outline">
  <li>Scope
    <ol data-numbering="outline">
      <li>In scope</li>
      <li>Out of scope</li>
    </ol>
  </li>
</ol>
```

With `browserLayout: true`, `list-style-type` on `<ul>` selects the bullet for every level of that list: `disc` (•), `circle` (◦) or `square` (▪). These are Unicode glyphs in Arial, so they render without the Symbol or Wingdings fonts. A `<ul>` without a `list-style-type` keeps the default Symbol-font bullet. Nested lists use the `list-style-type` they declare.

With `browserLayout: true`, `data-bullet` on `<ul>` names the bullet glyph itself, and wins over `list-style-type`: `<ul data-bullet="❖">`. It must be a single character. ● ○ ■ and the three keyword glyphs are drawn in Arial; any other glyph (❖ ➢ ➔ ❏ ◆ ★ …) in DejaVu Sans by default, which covers the Dingbats and Miscellaneous Symbols blocks. The `symbolFont.glyph` option names another font. Give each nested `<ul>` its own `data-bullet` for a glyph per level:
```html
<ul data-bullet="❖">
  <li>Level one
    <ul data-bullet="➢"><li>Level two</li></ul>
  </li>
</ul>
```

With `browserLayout: true`, checklists are written as a `<ul data-checklist="true">`. Each item starts with a checkbox (☐, or ☑ when `data-checked="true"`) in the "Segoe UI Symbol" font (the `symbolFont.checkbox` option names another) instead of a bullet, and is indented like a list item. The text of a checked item is struck through when it also has `data-strike="true"`:
```html
<ul data-checklist="true">
  <li data-checked="true" data-strike="true">Send the proposal</li>
  <li data-checked="false">Book the kickoff call</li>
</ul>
```

### Paragraph spacing, line height and borders

With `browserLayout: true`, on paragraph-level elements (`<p>`, `<h1>`–`<h6>`, `<li>`):
- `margin-top` and `margin-bottom` set the space before and after the paragraph (px, pt, cm or in). A `margin-top` on a `<ul>`/`<ol>` is not applied to each of its items.
- `line-height` without a unit (or in %) is a multiple of a single line. In px, pt, cm or in it is a minimum line height (`1px` = 15 twips, `1pt` = 20 twips).
- A multiple is written as `w:line` in 240ths of a line with `w:lineRule="auto"`, so it stays the same multiple at every font size — `line-height: 1.5` (or `150%`) is `w:line="360"` whether the text is 8px or 30px, while an absolute value such as `20px` becomes `w:lineRule="atLeast"`. As in CSS, content that inherits a `%` or `em` line height from a container or a table cell gets the length it comes to there, and content that inherits a number gets the number.
- `font-style: italic` (or `oblique`) makes the run italic and `font-style: normal` switches italic off, as `font-weight` does for bold.
- `font-weight: normal`, or a numeric weight below 600, switches bold OFF (`<w:b w:val="0"/>`) rather than simply leaving it unset, so it removes the bold a heading carries from its style — a `<strong>` nested inside that heading still comes out bold.
- `text-indent` indents the first line of a `<p>` or `<h1>`–`<h6>`, and a negative value hangs the other lines (px, pt, cm, in, em or rem). Set on a `<div>` or `<section>` it is inherited, but not through a table. It is not read on list items, whose first line holds the bullet or number, nor in %. A hanging indent needs a `margin-left` in px, pt, cm or in on the same paragraph, and goes no further than that; an indent wider than the page is left out.
- `border`, `border-top`, `border-right`, `border-bottom` and `border-left` become paragraph borders. `solid`, `dashed`, `dotted` and `double` are supported (other visible styles render as a single line), widths are clamped to Word's 1/4pt–12pt range, and the border sits 1pt from the text. Word joins identical borders on consecutive paragraphs into one box.

```html
<h2 style="margin-top: 24px; margin-bottom: 8px; border-bottom: 1px solid #1f4e79">Summary</h2>
<p style="line-height: 22.5px; margin-bottom: 12px">Body text</p>
```

An `<hr>` becomes an empty paragraph with a border: a gray line of 1px, as in a browser. Its `border` (or `border-top` / `border-bottom`), `color`, `margin` and page breaks are read, and so are `height` with a `background-color` for a solid bar. The line always spans the text width: `width` is not read. Without `browserLayout`, an `<hr>` draws nothing.

```html
<hr style="border: 0; border-top: 2px dashed #1f4e79; margin: 20px 0">
```

### Text

With `browserLayout: true`:

- Tab characters in text (a literal tab or `&#9;`) become Word tab characters.
- `font-size` in `em` and the keywords `smaller`/`larger` scale the inherited size; `rem` and the keywords `xx-small` to `xxx-large` scale the document `fontSize`. Values that cannot be resolved keep the inherited size.

### Table cell padding

With `browserLayout: true`, `padding` and `padding-top` / `padding-right` / `padding-bottom` / `padding-left` on a `<td>` or `<th>` become `<w:tcMar>`, the per-cell override of the table's cell margins. The shorthand takes one to four values and fills the sides the CSS way (all / vertical-horizontal / top-horizontal-bottom / clockwise from the top).

```html
<td style="padding: 12px">even on all four sides</td>
<td style="padding: 4px 8px">4px above and below, 8px left and right</td>
<td style="padding: 8px; padding-left: 0">flush left, padded elsewhere</td>
```

- Lengths are `px`, `pt`, `cm` or `in`, plus a bare `0`. `1px` = 15 twips.
- Only the sides you declare are written, and a side you leave out keeps the table default (80 twips top/bottom, 160 twips left/right). `padding: 0` writes four explicit zeros, which is how you cancel that default.
- Percentages, negative lengths, relative units (`em`, `rem`) and keywords are ignored, as is a shorthand with more than four values or one unreadable part — the whole declaration is dropped rather than half-applied.
- Padding is only read on cells. Elsewhere it is ignored, as it always was. Without `browserLayout` it is ignored on cells too.

### Table indent and spacing

With `browserLayout: true`, `margin-left` on a `<table>` becomes `<w:tblInd>`, the distance from the text margin to the table's leading edge:

```html
<table style="margin-left: 36px">…</table>
```

- Lengths are `px`, `pt`, `cm`, `in` or a bare `0`. Negative values, percentages and `auto` are ignored, because Word stores this as an absolute non-negative distance.
- `<table align="left|right|center">` sets `<w:jc>`; without it a table is centred.

Every top-level table is normally followed by an empty paragraph, so that two adjacent tables do not merge into one in Word. With `browserLayout: true`, a table that should sit flush against what follows can turn that off for itself:

```html
<table data-no-spacing-after="true">…</table>
```

Any value other than `"false"` suppresses it. The document-wide `table.addSpacingAfter` option is unaffected: this only ever removes the paragraph, never adds one.

### Page number fields

With `browserLayout: true`, an inline `<span data-field="page">` or `<span data-field="numpages">` becomes a real Word field — the current page number, or the page count — rather than literal text. It works anywhere a run can go: body, header, footer or table cell.

```html
<p style="text-align: right">Page <span data-field="page">1</span> of <span data-field="numpages">1</span></p>
```

- The element's own text is kept as the field's cached result, which is what a reader sees until the fields are updated (Word does this on print and on <kbd>Ctrl</kbd>+<kbd>A</kbd>, <kbd>F9</kbd>). An empty marker caches `1`.
- Every run of the field carries the formatting the span would have had as text, inherited from enclosing `<span>`/`<strong>`/`<em>`/`<u>` elements and from the span's own `style`, so the number is set in the surrounding type.
- An unrecognised `data-field` value is left alone and renders as ordinary text.
- The older `pageNumber: true` option, which appends a page number to the first paragraph of the footer, still works and is unchanged.

### Background shapes

With `browserLayout: true`, an empty inline marker draws a shape at a fixed spot on the page, behind the text. This is for page furniture — header bands, rules, colour blocks — that has no place in the text flow.

```html
<span data-shape="rect" data-left="0" data-top="0" data-width="816" data-height="96" data-fill="#EEF2FF"></span>
<span data-shape="line" data-left="96" data-top="95" data-width="624" data-stroke="#DEE2E6" data-stroke-width="2" data-stroke-style="dashed"></span>
```

| Attribute | Applies to | Meaning |
| --- | --- | --- |
| `data-shape` | both | `rect` or `line` |
| `data-left`, `data-top` | both | position of the top-left corner, in CSS px from the top-left corner of the **page**. For a line, `data-top` is the centre of the rule. |
| `data-width` | both | width in px |
| `data-height` | rect | height in px |
| `data-fill` | rect | fill colour, `#RGB` or `#RRGGBB` |
| `data-stroke` | line | line colour, `#RGB` or `#RRGGBB` |
| `data-stroke-width` | line | line thickness in px, default `1` |
| `data-stroke-style` | line | `solid` (default), `dashed` or `dotted` |

- The marker produces no text and adds no height to its paragraph: the shape is anchored to the page, wraps nothing and paints behind the text. Put it inside a paragraph that already exists rather than giving it one of its own.
- Markers paint in source order, so a later one covers an earlier one.
- Shapes work in the body, in `headerHTMLString` and in `footerHTMLString`.
- A marker with a missing or unreadable number or colour is dropped silently — one bad attribute in a template never costs you the document.
- Rectangles have no outline and lines have no fill; there is no border, corner radius or rotation. Shapes are written as DrawingML (`wps`), which Word 2010 and later and current LibreOffice render; there is no VML fallback for Word 2007.

## SVG Image Support

The library provides comprehensive SVG image support with two strategies to fit your needs:

### Installation & Package Size

The library supports SVG images with [`sharp`](https://sharp.pixelplumbing.com/) as an optional peer dependency for high-quality SVG→PNG conversion.

**Basic Installation** (Lightweight):
```bash
npm install @turbodocx/html-to-docx
```
- **Package size**: ~2.8MB (sharp not included)
- **Compatibility**: SVGs embedded natively - requires Office 2019+ or Microsoft 365
- **Best for**: Modern-only environments or size-constrained deployments (Lambda, Edge)
- **Auto-fallback**: Library automatically uses native SVG mode when sharp is unavailable

**Full Installation** (Maximum Compatibility - Recommended):
```bash
npm install @turbodocx/html-to-docx sharp
```
- **Base package**: ~2.8MB
- **With sharp**: Additional ~34MB (platform-specific native binaries)
- **Compatibility**: Converts SVGs to PNG - works with all Word versions (2007+)
- **Best for**: Production applications requiring broad compatibility

#### Why is sharp optional?

Sharp is a native Node.js module that provides the best SVG to PNG conversion quality, but adds ~34MB of platform-specific native binaries to your `node_modules`. We've made it an optional peer dependency so you can choose:

| Configuration | Install Command | Size | SVG Handling | Word Compatibility | Use Case |
|--------------|-----------------|------|--------------|-------------------|----------|
| **Without sharp** (default) | `npm install @turbodocx/html-to-docx` | 2.8MB | Native SVG | Office 2019+ only | Modern environments, Lambda/edge functions |
| **With sharp** (recommended) | `npm install @turbodocx/html-to-docx sharp` | 2.8MB + 34MB binaries | PNG conversion | All versions (2007+) | Production apps, broad compatibility |

The library **gracefully handles both scenarios** - if sharp is unavailable, SVGs are automatically embedded in native format.

### 1. Convert to PNG (Default - Maximum Compatibility)

By default, SVG images are automatically converted to PNG format for maximum compatibility with all Word versions (requires `sharp`):

```javascript
const htmlWithSVG = `
  <div>
    <img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48Y2lyY2xlIGN4PSI1MCIgY3k9IjUwIiByPSI0MCIgZmlsbD0iIzM0OThkYiIvPjwvc3ZnPg==" alt="Circle">
  </div>
`;

// Default behavior - SVG converted to PNG
const docx = await HTMLtoDOCX(htmlWithSVG);

// Or explicitly set to convert
const docx = await HTMLtoDOCX(htmlWithSVG, null, {
  imageProcessing: {
    svgHandling: 'convert'  // Converts SVG to PNG (default)
  }
});
```

**Benefits:**
- ✅ Works with all Word versions (2007+)
- ✅ Compatible with Word Online, Google Docs, LibreOffice
- ✅ No compatibility warnings or errors

### 2. Native SVG (Office 2019+ Only)

For modern Office environments, you can embed SVG images natively to preserve vector quality:

```javascript
const htmlWithSVG = `
  <div>
    <img src="data:image/svg+xml;base64,..." alt="Vector Graphic">
  </div>
`;

const docx = await HTMLtoDOCX(htmlWithSVG, null, {
  imageProcessing: {
    svgHandling: 'native'  // Embed SVG natively (Office 2019+)
  }
});
```

**Benefits:**
- ✅ Perfect vector quality at any zoom level
- ✅ Smaller file sizes for complex graphics
- ✅ Editable in modern Office applications

**Requirements:**
- Microsoft Office 2019 or later
- Microsoft 365
- Word for Mac 2019+

**Note:** Older Word versions will show an "unreadable content" error with native SVG. Use `'convert'` mode for backwards compatibility.

### Handling SVG Without Sharp

If `sharp` is not installed (e.g., using `--no-optional`), the library automatically falls back to native SVG embedding:

```javascript
// Even with svgHandling: 'convert', if sharp unavailable → uses native SVG
const docx = await HTMLtoDOCX(htmlWithSVG, null, {
  imageProcessing: {
    svgHandling: 'convert',         // Tries to convert, falls back to native
    suppressSharpWarning: false,    // Set to true to suppress warning when sharp is missing
    verboseLogging: true            // Shows: "Sharp not available, using native SVG"
  }
});
```

**No crashes, no errors** - the library detects sharp availability at runtime and adjusts automatically:

```bash
# With sharp installed
✅ SVG → PNG conversion → Works in Word 2007+

# Without sharp (--no-optional)
ℹ️  SVG → Native embedding → Works in Office 2019+ only

# Suppress the warning (if intentionally using native SVG mode)
imageProcessing: { suppressSharpWarning: true }
```

**Pro tip**: For serverless/Lambda deployments with size constraints, install without sharp and set `suppressSharpWarning: true` to avoid console warnings. Document that generated files require Office 2019+.

## RTL (Right-to-Left) Language Support

The library also supports RTL languages like Arabic and Hebrew. Use the `direction` option to enable RTL text flow:

```javascript
const htmlString = `
  <h1>مرحبا بالعالم</h1>
  <p>هذا نص تجريبي باللغة العربية ليظهر من اليمين إلى اليسار</p>
`;

const docx = await HTMLtoDOCX(htmlString, null, {
  direction: 'rtl',        // Enable RTL text direction
  lang: 'ar-SA',          // Arabic locale (or 'he-IL' for Hebrew)
  font: 'Arial',          // Use a font that supports RTL characters
});
```

For more RTL examples, check `example/react-example/src/example-rtl.js`.

## Math (MathML) Support

With a `math.converter`, `<math>` elements are exported as **native Word equations** (OMML), editable in Word's equation editor. Without one, MathML is not supported and the output does not change. Inline equations stay in the flow of their paragraph; `display="block"` equations become centered equation paragraphs (`<m:oMathPara>`). Equations work inside paragraphs, inline formatting (`<strong>`, `<span>`, `<a>`…), lists, table cells and right-to-left text.

Word does not read MathML, so each equation has to be converted to OMML. No converter is bundled with this package: you choose one and pass it as `math.converter`. For example with [`mathml2omml`](https://www.npmjs.com/package/mathml2omml):

```bash
npm install mathml2omml
```

```javascript
import HTMLtoDOCX from '@turbodocx/html-to-docx';
import { mml2omml } from 'mathml2omml';

const htmlString = `
  <p>The roots of <math xmlns="http://www.w3.org/1998/Math/MathML"><mi>a</mi><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mi>b</mi><mi>x</mi><mo>+</mo><mi>c</mi></math> are:</p>
  <math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
    <mi>x</mi><mo>=</mo>
    <mfrac>
      <mrow><mo>-</mo><mi>b</mi><mo>±</mo><msqrt><msup><mi>b</mi><mn>2</mn></msup><mo>-</mo><mn>4</mn><mi>a</mi><mi>c</mi></msqrt></mrow>
      <mrow><mn>2</mn><mi>a</mi></mrow>
    </mfrac>
  </math>
`;

const docx = await HTMLtoDOCX(htmlString, null, {
  math: {
    converter: (mathml) => mml2omml(mathml),
  },
});
```

How the converter is called:

- It receives one `<math>` element serialized as XML, with the MathML namespace, entities decoded and HTML-only attributes (`class`, `style`, `data-*`…) removed, plus `{ display }` (`true` for `display="block"`).
- It may return a string or a Promise. The output is normalized: missing namespace declarations are added, raw `<`/`>`/`&` inside `<m:t>` are escaped, and inline output is wrapped in `<m:oMathPara>` for display equations.
- If it throws, or returns something that is not well-formed OMML, the equation falls back to its plain text content and a warning is logged.
- KaTeX writes each equation twice by default, as MathML and as HTML. Render with `output: 'mathml'` so that it appears once.

> **Note:** the license of the converter you pick applies to your application. `mathml2omml` is LGPL-3.0, which is why it is not a dependency of this package.

## Font Compatibility

Font family doesnt work consistently for all word processor softwares

- Word Desktop work as intended
- LibreOffice ignores the fontTable.xml file, and finds a font by itself
- Word Online ignores the fontTable.xml file, and finds closest font in their font library

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to open one.

## Support
**Proudly Sponsored by TurboDocx** 
[!["Proudly Sponsored by TurboDocx"](https://image.typedream.com/cdn-cgi/image/width=1920,format=auto,fit=scale-down,quality=100/https://api.typedream.com/v0/document/public/de39171b-a5c9-49c5-bd9c-c2dfd5d632a2/2PZxyx12UwC5HrIA3p6lo16fCms_Group_16_1_.png)](https://www.TurboDocx.com)

## License

MIT

[npm-image]: https://img.shields.io/npm/v/@turbodocx/html-to-docx.svg
[npm-url]: https://npmjs.org/package/@turbodocx/html-to-docx
[html-docx-js]: https://github.com/evidenceprime/html-docx-js "html-docx-js"
[altchunks]: https://docs.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.altchunk?view=openxml-2.8.1 "altchunks"
[libtidy]: https://github.com/jure/node-libtidy "libtidy"
[String]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Data_structures#String_type "String"
[Object]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object "Object"
[Number]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Data_structures#Number_type "Number"
[TWIP]: https://en.wikipedia.org/wiki/Twip "TWIP"
[Array]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array "Array"
[Date]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date "Date"
[Boolean]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Data_structures#Boolean_type "Boolean"
[Promise]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise "Promise"
[Buffer]: https://nodejs.org/api/buffer.html#buffer_buffer "Buffer"
[Blob]: https://developer.mozilla.org/en-US/docs/Web/API/Blob "Blob"
[pixel]: https://en.wikipedia.org/wiki/Pixel#:~:text=Pixels%2C%20abbreviated%20as%20%22px%22,what%20screen%20resolution%20views%20it. "pixel"
[cm]: https://en.wikipedia.org/wiki/Centimetre "cm"
[inch]: https://en.wikipedia.org/wiki/Inch "inch"
[pt]: https://en.wikipedia.org/wiki/Point_(typography) "pt"

## Contributors

<a href="https://github.com/TurboDocx/html-to-docx/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=turbodocx/html-to-docx" />
</a>

Made with [contrib.rocks](https://contrib.rocks).

---

<div align="center">

[![TurboDocx](./footer.png)](https://www.turbodocx.com)

</div>
