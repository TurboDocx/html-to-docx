/**
 * HTML from an untrusted author: it must not make the converter hang, throw, reach a private
 * address, or carry script into the file.
 */
/* oxlint-disable promise/prefer-await-to-callbacks, node/no-process-env, jest/no-conditional-in-test -- a stub server, proxy and lookup */
import dns from 'node:dns';
import http from 'node:http';

import JSZip from 'jszip';

import HTMLtoDOCX from '../index';
import { downloadImageToBase64 } from '../src/utils/image';
import { isPrivateAddress } from '../src/utils/private-network';
import { isValidUrl } from '../src/utils/url';
import { PNG_FIXTURE } from './fixtures/index';

const PNG = `data:image/png;base64,${PNG_FIXTURE.toString('base64')}`;

const convert = async (html, options = {}) => {
  const zip = await JSZip.loadAsync(await HTMLtoDOCX(html, null, options));
  const xml = await zip.file('word/document.xml').async('string');
  return { zip, xml };
};

const textOf = (xml) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map(([, text]) => text);
const countOf = (xml, tagName) => xml.split(`<${tagName}`).length - 1;

describe('untrusted HTML', () => {
  beforeEach(() => {
    ['warn', 'error'].forEach((method) => {
      jest.spyOn(console, method).mockImplementation(() => {});
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sizes that are not lengths', () => {
    const values = ['auto', '2em', '0', '50%', 'x', '-5px'];
    const places = {
      'a row height': (value) => `<table><tr style="height:${value}"><td>cell</td></tr></table>`,
      'a first cell height': (value) =>
        `<table><tr><td style="height:${value}">cell</td></tr></table>`,
      'a cell width': (value) => `<table><tr><td style="width:${value}">cell</td></tr></table>`,
      'a table height': (value) => `<table style="height:${value}"><tr><td>cell</td></tr></table>`,
      'a table width': (value) => `<table style="width:${value}"><tr><td>cell</td></tr></table>`,
    };

    test.each(
      Object.keys(places).flatMap((place) =>
        values.flatMap((value) => [
          [place, value, false],
          [place, value, true],
        ])
      )
    )('%s of %s keeps the document (browserLayout: %s)', async (place, value, browserLayout) => {
      const { xml } = await convert(`<p>before</p>${places[place](value)}<p>after</p>`, {
        browserLayout,
      });
      expect(textOf(xml)).toStrictEqual(['before', 'cell', 'after']);
      expect(xml).not.toMatch(/undefined|NaN/);
    });

    test('a real row height and cell width are still written', async () => {
      const { xml } = await convert(
        '<table><tr style="height:30px"><td style="width:100px">cell</td></tr></table>'
      );
      expect(xml).toContain('<w:trHeight w:val="450" w:hRule="atLeast"/>');
      expect(xml).toContain('<w:tcW w:w="1500" w:type="dxa"/>');
    });
  });

  describe('images that cannot be read', () => {
    const images = {
      'no src': '<img>',
      'an empty src': '<img src="">',
      'a relative src': '<img src="a.png">',
      'a cid src': '<img src="cid:logo">',
      'a malformed escape': '<img src="data:image/png;base64,%E0%A4%A">',
      'a stray percent sign': `<img src="${PNG}%">`,
      'a data URL without base64': '<img src="data:,x">',
      'data that is not an image': '<img src="data:image/png;base64,AAAA">',
    };
    const places = {
      'a body': (image) => `text${image}`,
      'a paragraph': (image) => `<p>text${image}</p>`,
      'a span': (image) => `<p><span>text${image}</span></p>`,
      'bold text': (image) => `<p><b>text${image}</b></p>`,
      'a link': (image) => `<p><a href="https://example.com">text${image}</a></p>`,
      'italic text': (image) => `<p><em>text${image}</em></p>`,
      'a list item': (image) => `<ul><li>text${image}</li></ul>`,
      'a table cell': (image) => `<table><tr><td>text${image}</td></tr></table>`,
    };

    test.each(
      Object.keys(places).flatMap((place) => Object.keys(images).map((image) => [image, place]))
    )('with %s in %s are left out and the text stays', async (image, place) => {
      const { xml } = await convert(`<p>before</p>${places[place](images[image])}<p>after</p>`);
      expect(textOf(xml)).toStrictEqual(['before', 'text', 'after']);
      expect(xml).not.toContain('<w:drawing');
    });

    test('a readable image beside an unreadable one is kept', async () => {
      const { xml } = await convert(`<p><b>text<img src="cid:x"><img src="${PNG}"></b></p>`);
      expect(countOf(xml, 'w:drawing>')).toBe(1);
    });
  });

  describe('column spans', () => {
    const spansOf = (xml) =>
      [...xml.matchAll(/<w:gridSpan w:val="([^"]*)"/g)].map(([, span]) => span);
    const row = (count) => `<tr>${'<td>x</td>'.repeat(count)}</tr>`;

    test.each(['-1', '0', 'x', '-999999'])('colspan="%s" counts as one column', async (span) => {
      const { xml } = await convert(
        `<table><tr><td colspan="${span}">a</td><td>b</td></tr>${row(2)}</table>`
      );
      expect(spansOf(xml)).toStrictEqual(['1']);
      expect(countOf(xml, 'w:gridCol ')).toBe(2);
      expect(textOf(xml)).toStrictEqual(['a', 'b', 'x', 'x']);
    });

    test('the column-span style is held to the same limits', async () => {
      const { xml } = await convert(
        '<table><tr><td style="column-span: all">a</td><td style="column-span: 999999">b</td></tr></table>'
      );
      expect(spansOf(xml)).toStrictEqual(['1', '999']);
    });

    test('a span and a row stop at the 1000 columns HTML allows', async () => {
      const { xml } = await convert(
        `<table><tr>${'<td colspan="999999">a</td>'.repeat(20)}</tr></table>`
      );
      const total = spansOf(xml).reduce((sum, span) => sum + Number(span), 0);
      expect(total).toBe(1000);
      expect(countOf(xml, 'w:gridCol ')).toBe(1000);
    });

    test('every section of the table is limited', async () => {
      const wide = '<tr><td colspan="999999">a</td></tr>';
      const { xml } = await convert(
        `<table><thead>${wide}</thead><tbody>${wide}</tbody><tfoot>${wide}</tfoot></table>`
      );
      expect(spansOf(xml)).toStrictEqual(['1000', '1000', '1000']);
    });

    // Word refuses a row that reaches far past the columns the first row set up.
    test('a later row stops at 63 columns when the first row has fewer', async () => {
      const { xml } = await convert(`<table>${row(5)}<tr><td colspan="100">a</td></tr></table>`);
      expect(spansOf(xml)).toStrictEqual(['63']);
    });

    test('a layout on a grid of 100 columns keeps its proportions', async () => {
      const { xml } = await convert(
        '<table><tr><td colspan="50">a</td><td colspan="50">b</td></tr><tr><td colspan="30">c</td><td colspan="70">d</td></tr></table>'
      );
      expect(spansOf(xml)).toStrictEqual(['50', '50', '30', '70']);
      expect(countOf(xml, 'w:gridCol ')).toBe(100);
    });

    test('a heading of 80 columns keeps the cells it merges over two rows', async () => {
      const { xml } = await convert(
        `<table><tr>${'<td rowspan="2">a</td>'.repeat(
          80
        )}<td>b</td></tr><tr><td>c</td></tr></table>`
      );
      expect(countOf(xml, 'w:vMerge w:val="restart"')).toBe(80);
      expect(countOf(xml, 'w:vMerge w:val="continue"')).toBe(80);
    });

    test('a table with more than 63 real columns keeps the spans that cover them', async () => {
      const { xml } = await convert(
        `<table><tr><td colspan="50">a</td><td colspan="50">b</td></tr>${row(100)}</table>`
      );
      expect(spansOf(xml)).toStrictEqual(['50', '50']);
      expect(countOf(xml, 'w:gridCol ')).toBe(100);
    });

    test('row spans that pile up stop at the same limit', async () => {
      const { xml } = await convert(
        `<table>${'<tr><td rowspan="999999">a</td><td>b</td></tr><tr></tr>'.repeat(80)}</table>`
      );
      const rows = xml.split('<w:tr>').slice(1);
      const cells = rows.map((tableRow) => countOf(tableRow, 'w:tc>'));
      expect(rows).toHaveLength(80);
      expect(Math.max(...cells)).toBeLessThanOrEqual(63 + 2);
      expect(textOf(xml)).toHaveLength(160);
    });

    test('row spans within the limit are kept', async () => {
      const { xml } = await convert(
        `<table><tr>${'<td rowspan="2">a</td>'.repeat(
          40
        )}<td>b</td></tr><tr><td>c</td></tr></table>`
      );
      expect(countOf(xml, 'w:vMerge w:val="restart"')).toBe(40);
      expect(countOf(xml, 'w:vMerge w:val="continue"')).toBe(40);
    });

    test('row spans that have ended make room for others', async () => {
      const pair = `<tr>${'<td rowspan="2">a</td>'.repeat(40)}</tr><tr><td>b</td></tr>`;
      const { xml } = await convert(`<table>${pair.repeat(3)}</table>`);
      expect(countOf(xml, 'w:vMerge w:val="restart"')).toBe(120);
    });

    test.each(['0', '-5', '2.5', '999999'])(
      'rowspan="%s", which runs to the last row, counts towards the limit',
      async (span) => {
        const rows = `<tr>${`<td rowspan="${span}">a</td>`.repeat(
          100
        )}</tr>${'<tr><td>b</td></tr>'.repeat(10)}`;
        const { xml } = await convert(`<table>${rows}${'<tr></tr>'.repeat(500)}</table>`);
        expect(countOf(xml, 'w:tc>')).toBe(100 + 10 * (63 + 1));
      }
    );

    test('a few cells cannot fill a long table', async () => {
      const { xml } = await convert(
        `<table><tr>${'<td rowspan="65535">a</td>'.repeat(63)}</tr>${'<tr><td>b</td></tr>'.repeat(
          500
        )}</table>`
      );
      const written = 63 + 500;
      expect(countOf(xml, 'w:tc>')).toBeLessThanOrEqual(written + 20_000 + 8 * written);
      expect(textOf(xml)).toHaveLength(written);
    }, 60_000);

    test('many tables share one allowance', async () => {
      const count = 100;
      const { xml } = await convert(
        '<table><tr><td colspan="1000">a</td></tr></table>'.repeat(count)
      );
      expect(countOf(xml, 'w:gridCol ')).toBeLessThanOrEqual(50_000 + (8 + 63) * count);
      expect(spansOf(xml)[0]).toBe('1000');
      expect(textOf(xml)).toHaveLength(count);
    });

    test('an export that merges 15 order columns beside one line column keeps them all', async () => {
      const order = `<tr>${'<td rowspan="50">o</td>'.repeat(
        15
      )}<td>line</td></tr>${'<tr><td>line</td></tr>'.repeat(49)}`;
      const { xml } = await convert(`<table>${order.repeat(10)}</table>`);
      const rows = xml.split('<w:tr>').slice(1);
      expect(new Set(rows.map((tableRow) => countOf(tableRow, 'w:tc>')))).toStrictEqual(
        new Set([16])
      );
      expect(countOf(xml, 'w:vMerge w:val="restart"')).toBe(150);
    });

    test.each([
      ['in cells', '', ''],
      ['in lists in cells', '<ul><li>', '</li></ul>'],
    ])(
      'deep nesting %s, where each cell costs more, leaves less to fill',
      async (_, open, close) => {
        const depth = 40;
        const inner = `<table><tr>${'<td rowspan="999">a</td>'.repeat(
          62
        )}</tr>${'<tr><td>b</td></tr>'.repeat(100)}</table>`;
        const { xml } = await convert(
          `${`<table><tr><td>${open}`.repeat(depth)}${inner}${`${close}</td></tr></table>`.repeat(
            depth
          )}`
        );
        expect(countOf(xml, 'w:vMerge w:val="continue"')).toBeLessThan(3500);
        expect(textOf(xml)).toHaveLength(162);
      },
      60_000
    );

    test('a table in a layout table keeps its row spans', async () => {
      const inner = `<table><tr>${'<td rowspan="100">a</td>'.repeat(
        60
      )}<td>b</td></tr>${'<tr><td>b</td></tr>'.repeat(99)}</table>`;
      const { xml } = await convert(`<table><tr><td>${inner}</td></tr></table>`);
      expect(countOf(xml, 'w:vMerge w:val="continue"')).toBe(60 * 99);
    }, 60_000);

    test('a chart of a year with one task keeps its days', async () => {
      const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const { xml } = await convert(
        `<table><tr>${months
          .map((days) => `<th colspan="${days}">m</th>`)
          .join('')}</tr><tr><td colspan="200">a</td><td colspan="165">b</td></tr></table>`
      );
      expect(spansOf(xml)).toStrictEqual([...months, 200, 165].map(String));
    });

    test('a long table grouped by several columns keeps every row span', async () => {
      const group = `<tr>${'<td rowspan="50">g</td>'.repeat(
        6
      )}<td>a</td></tr>${'<tr><td>a</td></tr>'.repeat(49)}`;
      const { xml } = await convert(`<table>${group.repeat(6)}</table>`);
      expect(countOf(xml, 'w:vMerge w:val="restart"')).toBe(36);
      expect(countOf(xml, 'w:tc>')).toBe(300 * 7);
    });

    test('a style cannot set how far a cell reaches', async () => {
      const { xml } = await convert(
        `<table><tr><td rowspan="2" style="rowSpan: 9; colSpan: 9; border: 1px solid red">a</td><td>b</td></tr>${'<tr><td>c</td></tr>'.repeat(
          5
        )}</table>`
      );
      expect(countOf(xml, 'w:vMerge w:val="continue"')).toBe(1);
      expect(spansOf(xml)).toStrictEqual(['0']);
    });

    test('a limited span and a rowspan agree on their columns', async () => {
      const { xml } = await convert(
        `<table><tr><td colspan="999999" rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr></table>`
      );
      expect(spansOf(xml)).toStrictEqual(['999', '999']);
      expect(textOf(xml)).toStrictEqual(['a', 'b', 'c']);
    });
  });

  describe('script in an inline <svg>', () => {
    const svgOf = async (markup) => {
      const { zip } = await convert(
        `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${markup}</svg>`,
        { imageProcessing: { svgHandling: 'native' }, preprocessing: { skipHTMLMinify: true } }
      );
      const [file] = zip.file(/\.svg$/);
      return file.async('string');
    };

    test('a style cannot close its attribute', async () => {
      const svg = await svgOf(`<rect width="5" height="5" style='fill:red" onload="x'/>`);
      expect(svg).toContain('style="fill:red&quot; onload=&quot;x"');
    });

    test('a style cannot open a tag', async () => {
      const svg = await svgOf(
        `<rect width="5" height="5" style='fill:red"/><script>x</script><g a="'/>`
      );
      expect(svg).not.toContain('<script');
    });

    test('a style that needs no escaping is unchanged', async () => {
      const svg = await svgOf('<rect width="5" height="5" style="fill:red;stroke:#fff"/>');
      expect(svg).toContain('style="fill:red;stroke:#fff"');
    });

    test('attributes whose name is not a name are dropped', async () => {
      const svg = await svgOf(`<rect width="5" height="5" data-a"b="1" data-ok="2"/>`);
      expect(svg).toContain('data-ok="2"');
      expect(svg).not.toContain('data-a');
    });

    // eslint-disable-next-line no-script-url
    test.each(['java\nscript:x', 'java\tscript:x', '\u0001javascript:x', 'JaVaScRiPt:x'])(
      'the link %j is dropped',
      async (href) => {
        const svg = await svgOf(`<a xlink:href="${href}"><rect width="5" height="5"/></a>`);
        expect(svg).not.toContain('href');
      }
    );

    test.each(['https://example.com/a', '#part', '/a b'])('the link %j is kept', async (href) => {
      const svg = await svgOf(`<a xlink:href="${href}"><rect width="5" height="5"/></a>`);
      expect(svg).toContain(`xlink:href="${href}"`);
    });
  });

  describe('image addresses', () => {
    const PRIVATE = [
      '0.0.0.0',
      '10.1.2.3',
      '100.100.100.200',
      '127.0.0.1',
      '168.63.129.16',
      '169.254.169.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '198.18.0.1',
      '224.0.0.1',
      '255.255.255.255',
      '::',
      '::1',
      '::ffff:127.0.0.1',
      '::ffff:a00:1',
      '64:ff9b::a9fe:a9fe',
      '2002:7f00:1::',
      '2001:0:1::',
      'fc00::1',
      'fd00:ec2::254',
      'fe80::1',
      'fe80::1%eth0',
      'ff02::1',
      'not-an-address',
    ];
    const PUBLIC = [
      '1.1.1.1',
      '172.15.0.1',
      '172.32.0.1',
      '192.167.1.1',
      '2606:4700:4700::1111',
      '::ffff:8.8.8.8',
      '64:ff9b::808:808',
    ];

    test.each(PRIVATE)('%s is private', (address) => {
      expect(isPrivateAddress(address)).toBe(true);
    });

    test.each(PUBLIC)('%s is public', (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    });

    describe('against a server', () => {
      let server;
      let port;
      let requests;
      let redirects;

      beforeEach(async () => {
        requests = [];
        redirects = {};
        server = http.createServer((request, response) => {
          requests.push(request.url);
          if (request.url in redirects) {
            response.writeHead(302, { location: redirects[request.url] });
            response.end();
            return;
          }
          response.end(PNG_FIXTURE);
        });
        await new Promise((resolve) => {
          server.listen(0, '127.0.0.1', resolve);
        });
        ({ port } = server.address());
      });

      afterEach(async () => {
        delete process.env.http_proxy;
        await new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        });
      });

      test.each([
        '127.0.0.1',
        '2130706433',
        '0x7f.1',
        '0177.0.0.1',
        '[::ffff:127.0.0.1]',
        'localhost',
      ])('http://%s is refused without a request', async (host) => {
        await expect(downloadImageToBase64(`http://${host}:${port}/a.png`)).rejects.toThrow(
          'private network'
        );
        expect(requests).toStrictEqual([]);
      });

      test('a connection the application already has open is not reused', async () => {
        const url = `http://localhost:${port}/`;
        await new Promise((resolve, reject) => {
          http
            .get(url, (response) => {
              response.resume();
              response.on('end', resolve);
            })
            .on('error', reject);
        });
        await expect(downloadImageToBase64(`${url}a.png`)).rejects.toThrow('private network');
        expect(requests).toStrictEqual(['/']);
      });

      test('a name that resolves to a private address is refused', async () => {
        const lookup = jest
          .spyOn(dns, 'lookup')
          .mockImplementation((_host, options, callback) =>
            callback(null, options.all ? [{ address: '127.0.0.1', family: 4 }] : '127.0.0.1', 4)
          );
        await expect(downloadImageToBase64(`http://images.example:${port}/a.png`)).rejects.toThrow(
          'private network'
        );
        expect(lookup).toHaveBeenCalledTimes(1);
        expect(requests).toStrictEqual([]);
      });

      test('a name with one public and one private address is refused', async () => {
        jest.spyOn(dns, 'lookup').mockImplementation((_host, _options, callback) =>
          callback(null, [
            { address: '1.1.1.1', family: 4 },
            { address: '127.0.0.1', family: 4 },
          ])
        );
        await expect(downloadImageToBase64(`http://images.example:${port}/a.png`)).rejects.toThrow(
          'private network'
        );
      });

      test.each(['localhost', 'LOCALHOST.', 'app.localhost'])(
        'an image on %s is refused before a proxy is asked',
        async (host) => {
          process.env.http_proxy = `http://localhost:${port}`;
          await expect(downloadImageToBase64(`http://${host}/a.png`)).rejects.toThrow(
            'private network'
          );
          expect(requests).toStrictEqual([]);
        }
      );

      test('a redirect to a private address is not followed', async () => {
        // Through a proxy, so that the first, public, address needs no network.
        process.env.http_proxy = `http://localhost:${port}`;
        const first = 'http://redirect.example/a.png';
        redirects[first] = 'http://169.254.169.254/latest/meta.data';
        await expect(downloadImageToBase64(first)).rejects.toThrow('private network');
        expect(requests).toStrictEqual([first]);
      });

      test('a redirect to a public address is followed, through the configured proxy', async () => {
        process.env.http_proxy = `http://localhost:${port}`;
        const first = 'http://redirect.example/a.png';
        redirects[first] = 'http://images.example/b.png';
        await expect(downloadImageToBase64(first)).resolves.toBe(PNG_FIXTURE.toString('base64'));
        expect(requests).toStrictEqual([first, 'http://images.example/b.png']);
      });

      test('text that only contains a link is not resolved against this machine', async () => {
        await expect(downloadImageToBase64('a.png?u=http://images.example')).rejects.toThrow(
          'Invalid image URL'
        );
      });

      test('a refused image is tried once, left out, and explained', async () => {
        const { xml } = await convert(
          `<p>text<img src="http://127.0.0.1:${port}/a.png"></p><img src="http://localhost:${port}/b.png">`,
          { imageProcessing: { maxRetries: 3, retryDelayBase: 60_000 } }
        );
        expect(requests).toStrictEqual([]);
        expect(textOf(xml)).toStrictEqual(['text']);
        expect(xml).not.toContain('<w:drawing');
        // eslint-disable-next-line no-console
        const messages = console.error.mock.calls.map(([message]) => message);
        expect(messages).toHaveLength(2);
        messages.forEach((message) => {
          expect(message).toContain('allowPrivateNetwork');
          expect(message).toContain('after 1 attempts');
        });
      });

      test.each([false, true])(
        'a picture written out as text needs no network (allowPrivateNetwork: %s)',
        async (allowPrivateNetwork) => {
          const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>`;
          await expect(
            downloadImageToBase64(
              `data:image/svg+xml;utf8,${svg}`,
              5000,
              10_000,
              allowPrivateNetwork
            )
          ).resolves.toBe(Buffer.from(svg).toString('base64'));
        }
      );

      test.each([
        ['a block image', (image) => image],
        ['a paragraph image', (image) => `<p>${image}</p>`],
        ['an inline image', (image) => `<p><b>${image}</b></p>`],
      ])('allowPrivateNetwork loads %s', async (_name, html) => {
        const { xml } = await convert(html(`<img src="http://127.0.0.1:${port}/a.png">`), {
          imageProcessing: { allowPrivateNetwork: true },
        });
        expect(requests).toStrictEqual(['/a.png']);
        expect(xml).toContain('<w:drawing');
      });
    });
  });

  describe('recognising a link', () => {
    test.each([
      'http://example.com',
      'https://example.com/a.png?b=c#d',
      'HTTPS://EXAMPLE.COM',
      'http://user:pw@example.com:8080/a',
      'http://localhost:3000/logo.png',
      'http://a http://example.com',
      `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>`,
    ])('accepts %s', (url) => {
      expect(isValidUrl(url)).toBe(true);
    });

    test.each([
      '',
      'a.png',
      'cid:x',
      'http://',
      'http://localhost',
      'http://a. b',
      'ftp://a.b',
      PNG,
    ])('refuses %s', (url) => {
      expect(isValidUrl(url)).toBe(false);
    });

    test.each([undefined, null, 5, {}])('refuses %p', (url) => {
      expect(isValidUrl(url)).toBe(false);
    });

    test('takes time in proportion to the length', () => {
      const start = performance.now();
      isValidUrl(`http://${'a'.repeat(1_000_000)}`);
      isValidUrl('http://'.repeat(120_000));
      // The old pattern needed several minutes for these.
      expect(performance.now() - start).toBeLessThan(2000);
    });
  });
});
