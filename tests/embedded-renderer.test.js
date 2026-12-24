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
