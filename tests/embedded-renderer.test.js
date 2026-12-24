import { VNode } from '../src/vdom/index';
import createHTMLtoVDOM from '../src/helpers/html-parser';
import { renderDocumentFile } from '../src/helpers';

// Code that embeds the renderer passes its own document object, which can lack newer settings.
describe('rendering with a document object that has no parserOptions', () => {
  test('renders the HTML', async () => {
    const xml = await renderDocumentFile({
      htmlString: '<p>kept</p><p>also kept</p>',
      availableDocumentSpace: 9360,
    });
    expect(xml.toString()).toContain('also kept');
  });

  test.each([undefined, null, {}])('parses HTML with options %s', (options) => {
    expect(createHTMLtoVDOM()(options, '<p>kept</p>')).toBeInstanceOf(VNode);
  });
});

describe('rendering many values with one document object', () => {
  test('each value keeps its row spans, however many came before', async () => {
    const htmlString = `<table><tr>${'<td rowspan="50">o</td>'.repeat(
      63
    )}<td>a</td></tr>${'<tr><td>a</td></tr>'.repeat(49)}</table>`;
    const documentObject = {
      htmlString,
      availableDocumentSpace: 9360,
      tableBorders: { size: 0, stroke: 'single', color: '000000' },
    };
    const rendered = [];
    for (let index = 0; index < 12; index += 1) {
      // eslint-disable-next-line no-await-in-loop -- one after the other, as such code does
      const xml = await renderDocumentFile(documentObject);
      rendered.push(xml.toString());
    }
    expect(new Set(rendered).size).toBe(1);
  }, 60_000);
});
