import { create } from 'xmlbuilder2';
import { decode } from 'html-entities';
import createHTMLToVDOM from './helpers/html-parser';

import { relsXML } from './schemas';
import DocxDocument from './docx-document';
import { renderDocumentFile } from './helpers';
import { removeNotAllowedInXML } from './utils/xml-escape';
import {
  defaultHTMLString,
  relsFolderName,
  themeFileName,
  documentFileName,
  headerType,
  footerType,
  internalRelationship,
  wordFolder,
  themeFolder,
  themeType,
} from './constants';

const convertHTML = createHTMLToVDOM();

/**
 * The name the next header or footer part is written under — `header2` for the
 * second — and so the name its relationships file goes under. Every part has
 * its own: a picture in page 1's header, or in a later section's, names its
 * image there, where Word and LibreOffice look for it. (They all went into
 * `header1` before, so only the first part's pictures were drawn.)
 */
function nextPartName({ docxDocument, type }) {
  return type === 'header'
    ? `${headerType}${docxDocument.lastHeaderId + 1}`
    : `${footerType}${docxDocument.lastFooterId + 1}`;
}

// JSZip encodes a string in blocks and breaks an emoji on the edge of one, so it gets bytes: in
// this realm's Uint8Array, as it takes no other, and jsdom has the TextEncoder of another.
const utf8 = (xml) => new Uint8Array(new TextEncoder().encode(xml));

/**
 * A header or footer part of a section's own, written as the document's own
 * are, and returning the relationship its section's break names. It is laid
 * out on its section's page, as the section's body is: a full-width table in
 * a portrait section's header is as wide as the portrait page, not the
 * document's last one.
 */
async function addSectionPart({ docxDocument, zip, type, htmlString, section }) {
  const vTree = convertHTML(docxDocument.parserOptions, htmlString);
  const isHeader = type === 'header';

  const { availableDocumentSpace, availableDocumentHeight } = docxDocument;
  // Its own relationships — its pictures' — go with its own part, which is
  // named once it is written: the next header or footer number.
  // eslint-disable-next-line no-param-reassign
  docxDocument.relationshipFilename = nextPartName({ docxDocument, type });
  // eslint-disable-next-line no-param-reassign
  docxDocument.availableDocumentSpace = section.availableDocumentSpace;
  // eslint-disable-next-line no-param-reassign
  docxDocument.availableDocumentHeight = section.availableDocumentHeight;
  let generated;
  try {
    generated = isHeader
      ? await docxDocument.generateHeaderXML(vTree)
      : await docxDocument.generateFooterXML(vTree);
  } finally {
    // eslint-disable-next-line no-param-reassign
    docxDocument.availableDocumentSpace = availableDocumentSpace;
    // eslint-disable-next-line no-param-reassign
    docxDocument.availableDocumentHeight = availableDocumentHeight;
  }
  // eslint-disable-next-line no-param-reassign
  docxDocument.relationshipFilename = documentFileName;
  const partId = isHeader ? generated.headerId : generated.footerId;
  const partXML = isHeader ? generated.headerXML : generated.footerXML;
  const partType = isHeader ? headerType : footerType;
  const fileNameWithExt = `${partType}${partId}.xml`;

  const relationshipId = docxDocument.createDocumentRelationships(
    docxDocument.relationshipFilename,
    partType,
    fileNameWithExt,
    internalRelationship
  );

  const xml = removeNotAllowedInXML(partXML.toString({ prettyPrint: true }));
  zip.folder(wordFolder).file(fileNameWithExt, utf8(xml), { createFolders: false });

  // Listed with the document's own so its content type is declared — but not
  // as a reference of the document's last section, which names only the first.
  const objects = isHeader ? docxDocument.headerObjects : docxDocument.footerObjects;
  objects.push(
    isHeader
      ? { headerId: partId, relationshipId, type: 'sectionOnly' }
      : { footerId: partId, relationshipId, type: 'sectionOnly' }
  );
  return relationshipId;
}

// Ref: https://en.wikipedia.org/wiki/Office_Open_XML_file_formats
// http://officeopenxml.com/anatomyofOOXML.php
async function addFilesToContainer(
  zip,
  htmlString,
  documentOptions,
  headerHTMLString,
  footerHTMLString
) {
  if (documentOptions.header && !headerHTMLString) {
    // eslint-disable-next-line no-param-reassign
    headerHTMLString = defaultHTMLString;
  }
  if (documentOptions.footer && !footerHTMLString) {
    // eslint-disable-next-line no-param-reassign
    footerHTMLString = defaultHTMLString;
  }
  if (documentOptions.decodeUnicode) {
    headerHTMLString = decode(headerHTMLString); // eslint-disable-line no-param-reassign
    htmlString = decode(htmlString); // eslint-disable-line no-param-reassign
    footerHTMLString = decode(footerHTMLString); // eslint-disable-line no-param-reassign
  }

  const docxDocument = new DocxDocument({ zip, htmlString, ...documentOptions });
  // Conversion to Word XML happens here
  docxDocument.documentXML = await renderDocumentFile(docxDocument);

  zip
    .folder(relsFolderName)
    .file(
      '.rels',
      utf8(
        create({ encoding: 'UTF-8', standalone: true }, relsXML).toString({ prettyPrint: true })
      ),
      { createFolders: false }
    );

  zip.folder('docProps').file('core.xml', utf8(docxDocument.generateCoreXML()), {
    createFolders: false,
  });

  if (docxDocument.header && headerHTMLString) {
    const vTree = convertHTML(docxDocument.parserOptions, headerHTMLString);

    docxDocument.relationshipFilename = nextPartName({ docxDocument, type: 'header' });
    const { headerId, headerXML } = await docxDocument.generateHeaderXML(vTree);
    docxDocument.relationshipFilename = documentFileName;
    const fileNameWithExt = `${headerType}${headerId}.xml`;

    const relationshipId = docxDocument.createDocumentRelationships(
      docxDocument.relationshipFilename,
      headerType,
      fileNameWithExt,
      internalRelationship
    );

    const xml = removeNotAllowedInXML(headerXML.toString({ prettyPrint: true }));
    zip.folder(wordFolder).file(fileNameWithExt, utf8(xml), { createFolders: false });

    docxDocument.headerObjects.push({ headerId, relationshipId, type: docxDocument.headerType });
  }
  if (docxDocument.footer && footerHTMLString) {
    const vTree = convertHTML(docxDocument.parserOptions, footerHTMLString);

    docxDocument.relationshipFilename = nextPartName({ docxDocument, type: 'footer' });
    const { footerId, footerXML } = await docxDocument.generateFooterXML(vTree);
    docxDocument.relationshipFilename = documentFileName;
    const fileNameWithExt = `${footerType}${footerId}.xml`;

    const relationshipId = docxDocument.createDocumentRelationships(
      docxDocument.relationshipFilename,
      footerType,
      fileNameWithExt,
      internalRelationship
    );

    const xml = removeNotAllowedInXML(footerXML.toString({ prettyPrint: true }));
    zip.folder(wordFolder).file(fileNameWithExt, utf8(xml), { createFolders: false });

    docxDocument.footerObjects.push({ footerId, relationshipId, type: docxDocument.footerType });
  }
  // Page 1's own header and footer (Word's "Different first page"): parts of
  // their own, laid out on page 1's section, which names them
  // as its first page's (DocxDocument.generateDocumentXML). An empty one is
  // still a part, so page 1 shows nothing rather than the running band.
  const { firstPage } = documentOptions;
  if (firstPage) {
    // Laid out on the page of the section that holds page 1: the first break
    // in the body, known now that the body is converted (its index may not be
    // 0), or the document's own page when there is none.
    const firstSection =
      docxDocument.sections[docxDocument.firstSectionBreakIndex()] || docxDocument;
    const firstPart = (partHTML) => {
      const html = partHTML || defaultHTMLString;
      return documentOptions.decodeUnicode ? decode(html) : html;
    };
    if (docxDocument.header) {
      docxDocument.firstPageHeaderRelationshipId = await addSectionPart({
        docxDocument,
        zip,
        type: 'header',
        htmlString: firstPart(firstPage.headerHTML),
        section: firstSection,
      });
    }
    if (docxDocument.footer) {
      docxDocument.firstPageFooterRelationshipId = await addSectionPart({
        docxDocument,
        zip,
        type: 'footer',
        htmlString: firstPart(firstPage.footerHTML),
        section: firstSection,
      });
    }
  }
  // A section that brought its own header or footer gets parts of its own,
  // which its break names (DocxDocument.generateDocumentXML).
  // eslint-disable-next-line no-restricted-syntax
  for (const section of docxDocument.sections) {
    if (docxDocument.header && section.headerHTML) {
      // eslint-disable-next-line no-await-in-loop
      section.headerRelationshipId = await addSectionPart({
        docxDocument,
        zip,
        type: 'header',
        htmlString: documentOptions.decodeUnicode ? decode(section.headerHTML) : section.headerHTML,
        section,
      });
    }
    if (docxDocument.footer && section.footerHTML) {
      // eslint-disable-next-line no-await-in-loop
      section.footerRelationshipId = await addSectionPart({
        docxDocument,
        zip,
        type: 'footer',
        htmlString: documentOptions.decodeUnicode ? decode(section.footerHTML) : section.footerHTML,
        section,
      });
    }
  }
  const themeFileNameWithExt = `${themeFileName}.xml`;
  docxDocument.createDocumentRelationships(
    docxDocument.relationshipFilename,
    themeType,
    `${themeFolder}/${themeFileNameWithExt}`,
    internalRelationship
  );
  zip
    .folder(wordFolder)
    .folder(themeFolder)
    .file(themeFileNameWithExt, utf8(docxDocument.generateThemeXML()), {
      createFolders: false,
    });

  zip
    .folder(wordFolder)
    .file('document.xml', utf8(docxDocument.generateDocumentXML()), { createFolders: false })
    .file('fontTable.xml', utf8(docxDocument.generateFontTableXML()), { createFolders: false })
    .file('styles.xml', utf8(docxDocument.generateStylesXML()), { createFolders: false })
    .file('numbering.xml', utf8(docxDocument.generateNumberingXML()), { createFolders: false })
    .file('settings.xml', utf8(docxDocument.generateSettingsXML()), { createFolders: false })
    .file('webSettings.xml', utf8(docxDocument.generateWebSettingsXML()), { createFolders: false });

  const relationshipXMLs = docxDocument.generateRelsXML();
  if (relationshipXMLs && Array.isArray(relationshipXMLs)) {
    relationshipXMLs.forEach(({ fileName, xmlString }) => {
      zip.folder(wordFolder).folder(relsFolderName).file(`${fileName}.xml.rels`, utf8(xmlString), {
        createFolders: false,
      });
    });
  }

  zip.file('[Content_Types].xml', utf8(docxDocument.generateContentTypesXML()), {
    createFolders: false,
  });

  return zip;
}

export default addFilesToContainer;
