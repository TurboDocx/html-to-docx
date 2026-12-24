/* oxlint-disable node/no-top-level-await, no-await-in-loop, import/no-dynamic-require, func-name-matching, no-console, eslint-js/no-restricted-syntax -- a script, run one case at a time */
// The private-network check depends on how the package is bundled (see rollup.config.js), and so does
// running without Node's globals. The Jest tests, running the sources in Node, see neither. Run after
// a build, on the files users load.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import vm from 'node:vm';

import JSZip from 'jszip';

const require = createRequire(import.meta.url);
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const requests = [];
const server = http.createServer((request, response) => {
  requests.push(request.headers.host.split(':')[0]);
  const to = new URL(request.url, 'http://localhost').searchParams.get('to');
  response.writeHead(to ? 302 : 200, to ? { location: to } : {});
  response.end(to ? undefined : PNG);
});
await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});
const { port } = server.address();

// Stands in for the internet: these hosts are public, and this server answers for them.
const { createConnection } = http.Agent.prototype;
http.Agent.prototype.createConnection = function connect(options, ...rest) {
  return options.host.endsWith('.example')
    ? net.connect(port, '127.0.0.1')
    : createConnection.call(this, options, ...rest);
};

const CASES = [
  { src: 'http://public.example/a.png', loads: true, reaches: ['public.example'] },
  {
    src: 'http://public.example/a.png?to=http://other.example/b.png',
    loads: true,
    reaches: ['public.example', 'other.example'],
  },
  {
    src: `http://public.example/a.png?to=http://127.0.0.1:${port}/b.png`,
    loads: false,
    reaches: ['public.example'],
  },
  {
    src: `http://public.example/a.png?to=http://localhost:${port}/b.png`,
    loads: false,
    reaches: ['public.example'],
  },
  { src: `http://localhost:${port}/a.png`, loads: false, reaches: [] },
  { src: `http://127.0.0.1:${port}/a.png`, loads: false, reaches: [] },
  {
    src: `http://localhost:${port}/a.png`,
    allowPrivateNetwork: true,
    loads: true,
    reaches: ['localhost'],
  },
  ...[false, true].map((allowPrivateNetwork) => ({
    src: `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>`,
    allowPrivateNetwork,
    // Bold text: a paragraph of its own takes base64 pictures only.
    wrap: 'b',
    loads: true,
    reaches: [],
  })),
];

const { error, warn } = console;
console.error = () => {};
console.warn = () => {};
for (const file of ['html-to-docx.umd.js', 'html-to-docx.esm.js']) {
  const path = `../dist/${file}`;
  const loaded = file.includes('esm') ? await import(path) : require(path);
  const HTMLtoDOCX = loaded.default ?? loaded;
  for (const { src, allowPrivateNetwork, wrap = 'span', loads, reaches } of CASES) {
    requests.length = 0;
    const docx = await HTMLtoDOCX(`<p><${wrap}>text<img src="${src}"></${wrap}></p>`, null, {
      imageProcessing: { maxRetries: 1, allowPrivateNetwork },
    });
    const zip = await JSZip.loadAsync(docx);
    const xml = await zip.file('word/document.xml').async('string');
    assert.deepEqual(requests, reaches, `${file}: requests made for ${src}`);
    assert.equal(xml.includes('<w:drawing'), loads, `${file}: image from ${src}`);
  }
}
Object.assign(console, { error, warn });
server.close();
server.closeAllConnections();
console.log('Built package: private addresses are refused, public ones load.');

// A page has none of Node's globals, and not every bundler adds them: Vite does not.
const page = vm.createContext({
  Blob,
  TextDecoder,
  TextEncoder,
  URL,
  clearTimeout,
  console,
  crypto: webcrypto,
  location: new URL('http://localhost/'),
  setTimeout,
});
vm.runInContext(
  `var window = globalThis, self = globalThis;
  function XMLHttpRequest() {}
  XMLHttpRequest.prototype.open = () => {};`,
  page
);
vm.runInContext(
  await readFile(new URL('../dist/html-to-docx.browser.js', import.meta.url), 'utf8'),
  page
);
page.html = `<p>text</p><p><img src="data:image/png;base64,${PNG.toString('base64')}"></p>`;
const blob = await vm.runInContext('HTMLToDOCX(html)', page);
assert.ok(blob instanceof Blob, 'html-to-docx.browser.js: gives a Blob');
const pageZip = await JSZip.loadAsync(await blob.arrayBuffer());
const pageXml = await pageZip.file('word/document.xml').async('string');
assert.ok(pageXml.includes('>text</w:t>'), 'html-to-docx.browser.js: writes the text');
assert.ok(pageXml.includes('<w:drawing'), 'html-to-docx.browser.js: writes the picture');
console.log('Built package: the browser build runs without the globals of Node.');
