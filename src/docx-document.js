import { create, fragment } from 'xmlbuilder2';
import { nanoid } from 'nanoid';
import { parseDataUrl, isSVG, convertSVGtoPNG, parseSVGDimensions } from './utils/image';
import { escapeXml, removeNotAllowedInXML } from './utils/xml-escape';

// Track if we've already warned about missing sharp (show once per process)
let sharpMissingWarningShown = false;

import {
  generateCoreXML,
  generateStylesXML,
  generateNumberingXMLTemplate,
  generateThemeXML,
  documentRelsXML as documentRelsXMLString,
  generateSettingsTemplate,
  webSettingsXML as webSettingsXMLString,
  contentTypesXML as contentTypesXMLString,
  fontTableXML as fontTableXMLString,
  genericRelsXML as genericRelsXMLString,
  generateDocumentTemplate,
  generateSectionTemplate,
} from './schemas';
import { convertVTreeToXML } from './helpers';
import namespaces from './namespaces';
import {
  footerType as footerFileType,
  headerType as headerFileType,
  themeType as themeFileType,
  landscapeMargins,
  portraitMargins,
  defaultOrientation,
  landscapeWidth,
  landscapeHeight,
  applicationName,
  defaultFont,
  defaultFontSize,
  defaultLang,
  hyperlinkType,
  documentFileName,
  imageType,
  defaultDocumentOptions,
  defaultSymbolFont,
  symbolFontAlternative,
} from './constants';
import ListStyleBuilder from './utils/list';
import { fontFamilyToTableObject } from './utils/font-family-conversion';

function generateContentTypesFragments(contentTypesXML, type, objects) {
  if (objects && Array.isArray(objects)) {
    objects.forEach((object) => {
      const contentTypesFragment = fragment({ defaultNamespace: { ele: namespaces.contentTypes } })
        .ele('Override')
        .att('PartName', `/word/${type}${object[`${type}Id`]}.xml`)
        .att(
          'ContentType',
          `application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml`
        )
        .up();

      contentTypesXML.root().import(contentTypesFragment);
    });
  }
}

// The page types a band is named for. Once a section says that its first page differs, or the
// document that its even pages do, Word leaves those pages blank unless they have a band of their
// own, so one that is meant for every page is named for them as well.
const pageTypes = ({ type, isFirstPageOther, isEvenPageOther }) =>
  type === 'default'
    ? [type, ...(isFirstPageOther ? ['first'] : []), ...(isEvenPageOther ? ['even'] : [])]
    : [type];

function generateSectionReferenceXML({
  documentXML,
  documentSectionType,
  objects,
  isEnabled,
  omitType,
  isFirstPageOther,
  isEvenPageOther,
}) {
  if (isEnabled && objects && Array.isArray(objects) && objects.length) {
    const xmlFragment = fragment();
    // A section's own part is named by that section's break, not here.
    objects
      .filter(({ type }) => type !== 'sectionOnly' && type !== omitType)
      .flatMap(({ relationshipId, type }) =>
        pageTypes({ type, isFirstPageOther, isEvenPageOther }).map((pageType) => ({
          relationshipId,
          type: pageType,
        }))
      )
      .forEach(({ relationshipId, type }) => {
        const objectFragment = fragment({ namespaceAlias: { w: namespaces.w, r: namespaces.r } })
          .ele('@w', `${documentSectionType}Reference`)
          .att('@r', 'id', `rId${relationshipId}`)
          .att('@w', 'type', type)
          .up();
        xmlFragment.import(objectFragment);
      });

    documentXML.root().first().first().import(xmlFragment);
  }
}

function generateXMLString(xmlString, direction) {
  const xmlDocumentString = create({ encoding: 'UTF-8', standalone: true }, xmlString);

  // RTL condition xml styles addition
  if (direction === 'rtl') {
    const rtlStyle = fragment({ namespaceAlias: { w: namespaces.w } })
      .ele('@w', 'style')
      .att('@w', 'type', 'paragraph')
      .att('@w', 'styleId', 'RTLDefault')
      .ele('@w', 'name')
      .att('@w', 'val', 'RTL Default')
      .up()
      .ele('@w', 'pPr')
      .ele('@w', 'jc')
      .att('@w', 'val', 'right')
      .up()
      .ele('@w', 'bidi')
      .up()
      .up()
      .up();

    xmlDocumentString.root().import(rtlStyle);
  }

  // xmlbuilder2 does not decode the entities of the XML it parses, and escapes their `&` again.
  return xmlDocumentString
    .toString({ prettyPrint: true })
    .replaceAll(/&amp;(?:(amp|lt|gt|quot)|apos);/g, (_, name) => (name ? `&${name};` : "'"));
}

async function generateSectionXML(vTree, type = 'header') {
  // From a template that declares the prefixes, as document.xml is: see
  // section.template.js for what an undeclared root did to the band's markup.
  const sectionXML = create({ encoding: 'UTF-8', standalone: true }, generateSectionTemplate(type));

  const XMLFragment = fragment();
  await convertVTreeToXML(this, vTree, XMLFragment);
  if (type === 'footer' && XMLFragment.first().node.tagName === 'p' && this.pageNumber) {
    XMLFragment.first().import(
      fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'fldSimple')
        .att('@w', 'instr', 'PAGE')
        .ele('@w', 'r')
        .up()
        .up()
    );
  }
  sectionXML.root().import(XMLFragment);

  const referenceName = type === 'header' ? 'Header' : 'Footer';
  this[`last${referenceName}Id`] += 1;

  return { [`${type}Id`]: this[`last${referenceName}Id`], [`${type}XML`]: sectionXML };
}

/**
 * One section's page, resolved the way the document's own is: the sheet turned
 * for landscape, and whatever margin it does not set taken from the document.
 */
function resolveSection({
  sectionOptions,
  documentPageSize,
  documentMargins,
  documentOrientation,
}) {
  // An entry that is not an object is an empty section, so later indices hold.
  const section =
    typeof sectionOptions === 'object' && sectionOptions !== null ? sectionOptions : {};
  // A side the section leaves out is the document's, not a default.
  const pageSize = { ...documentPageSize, ...section.pageSize };
  const isPortraitOrientation = (section.orientation || documentOrientation) === defaultOrientation;
  const height = pageSize.height ? pageSize.height : landscapeHeight;
  const width = pageSize.width ? pageSize.width : landscapeWidth;
  const sectionWidth = isPortraitOrientation ? width : height;
  const sectionHeight = isPortraitOrientation ? height : width;
  const margins = { ...documentMargins, ...(section.margins || {}) };

  return {
    orientation: isPortraitOrientation ? 'portrait' : 'landscape',
    width: sectionWidth,
    height: sectionHeight,
    margins,
    availableDocumentSpace: sectionWidth - margins.left - margins.right,
    availableDocumentHeight: sectionHeight - margins.top - margins.bottom,
    headerHTML: section.headerHTML || null,
    footerHTML: section.footerHTML || null,
    headerRelationshipId: null,
    footerRelationshipId: null,
  };
}

// Whether the document's first page has bands of its own.
const hasFirstPage = (document) =>
  Boolean(document.firstPageHeaderRelationshipId || document.firstPageFooterRelationshipId);

// Whether page 1 shows the document's own header or footer because its type is 'first'. One that
// firstPage supplies takes its place, and so does one of the section that holds page 1.
const hasFirstTypeBand = ({ document, section = {} }) =>
  !hasFirstPage(document) &&
  !document.skipsFirstHeaderFooter() &&
  Boolean(
    (document.header && document.headerType === 'first' && !section.headerRelationshipId) ||
      (document.footer && document.footerType === 'first' && !section.footerRelationshipId)
  );

/**
 * The header and footer a section's break names: its own, when it brought one,
 * or else the document's. Written into each break once every part exists —
 * the body is converted before the headers are.
 */
function sectionReferencesXML({ section, document, isFirstSection }) {
  const isFirstPageOther = isFirstSection && hasFirstTypeBand({ document, section });
  const isEvenPageOther = document.hasEvenTypeBand();
  const reference = ({ type, ownId, objects, isEnabled, firstPageId }) => {
    // The first-page band, when firstPage supplies one, is only ever named by
    // the first section's break, so no break takes it as the document's own.
    const documentOwn = objects.find(
      (object) => object.type !== 'sectionOnly' && !(firstPageId && object.type === 'first')
    );
    const id = ownId || (isEnabled && documentOwn ? documentOwn.relationshipId : null);
    // The document's own part keeps the type the document gave it (headerType /
    // footerType); a section's own part is its default.
    const partType = !ownId && documentOwn && documentOwn.type ? documentOwn.type : 'default';
    return id
      ? pageTypes({ type: partType, isFirstPageOther, isEvenPageOther })
          .map(
            (pageType) => `<w:${type}Reference r:id="rId${id}" w:type="${escapeXml(pageType)}"/>`
          )
          .join('')
      : '';
  };
  return (
    reference({
      type: 'header',
      ownId: section.headerRelationshipId,
      objects: document.headerObjects,
      isEnabled: document.header,
      firstPageId: document.firstPageHeaderRelationshipId,
    }) +
    reference({
      type: 'footer',
      ownId: section.footerRelationshipId,
      objects: document.footerObjects,
      isEnabled: document.footer,
      firstPageId: document.firstPageFooterRelationshipId,
    }) +
    (isFirstSection ? firstPageReferencesXML(document) : '')
  );
}

/** Page 1's own header and footer, as the first section names them. */
function firstPageReferencesXML(document) {
  const reference = ({ type, id }) =>
    id ? `<w:${type}Reference r:id="rId${id}" w:type="first"/>` : '';
  return (
    reference({ type: 'header', id: document.firstPageHeaderRelationshipId }) +
    reference({ type: 'footer', id: document.firstPageFooterRelationshipId })
  );
}

// A list indent in twips: the value given, zero included, when it is a number of 0 or more.
const indentOrDefault = ({ value, fallback }) => {
  const indent = value === null || value === undefined || value === '' ? Number.NaN : Number(value);
  // Whole twips: ST_TwipsMeasure takes no fractions.
  return Number.isFinite(indent) && indent >= 0 ? Math.round(indent) : fallback;
};

class DocxDocument {
  constructor(properties) {
    this.zip = properties.zip;
    this.htmlString = properties.htmlString;
    this.orientation = properties.orientation;
    this.pageSize = properties.pageSize || defaultDocumentOptions.pageSize;
    this.deterministicIds = properties.deterministicIds || false;

    const isPortraitOrientation = this.orientation === defaultOrientation;
    const height = this.pageSize.height ? this.pageSize.height : landscapeHeight;
    const width = this.pageSize.width ? this.pageSize.width : landscapeWidth;

    this.width = isPortraitOrientation ? width : height;
    this.height = isPortraitOrientation ? height : width;

    const defaultMargins = isPortraitOrientation ? portraitMargins : landscapeMargins;
    const marginsObject = properties.margins || {};

    this.margins = {
      top: marginsObject.top !== undefined ? marginsObject.top : defaultMargins.top,
      right: marginsObject.right !== undefined ? marginsObject.right : defaultMargins.right,
      bottom: marginsObject.bottom !== undefined ? marginsObject.bottom : defaultMargins.bottom,
      left: marginsObject.left !== undefined ? marginsObject.left : defaultMargins.left,
      header: marginsObject.header !== undefined ? marginsObject.header : defaultMargins.header,
      footer: marginsObject.footer !== undefined ? marginsObject.footer : defaultMargins.footer,
      gutter: marginsObject.gutter !== undefined ? marginsObject.gutter : defaultMargins.gutter,
    };

    this.availableDocumentSpace = this.width - this.margins.left - this.margins.right;
    // The text area's height, the tallest an image is drawn (computeImageDimensions).
    this.availableDocumentHeight = this.height - this.margins.top - this.margins.bottom;
    // Every section but the last, set up as its own options say; the last is
    // the document's own (page sections — a landscape page in a portrait
    // document, a page with its own margins or colour).
    this.sections = (properties.sections || []).map((section) =>
      resolveSection({
        sectionOptions: section,
        documentPageSize: this.pageSize,
        documentMargins: this.margins,
        documentOrientation: this.orientation,
      })
    );
    this.title = properties.title || '';
    this.subject = properties.subject || '';
    this.creator = properties.creator || applicationName;
    this.keywords = properties.keywords || [applicationName];
    this.description = properties.description || '';
    this.lastModifiedBy = properties.lastModifiedBy || applicationName;
    this.revision = properties.revision || 1;
    this.createdAt = properties.createdAt || new Date();
    this.modifiedAt = properties.modifiedAt || new Date();
    this.headerType = properties.headerType || 'default';
    this.header = properties.header || false;
    this.footerType = properties.footerType || 'default';
    this.footer = properties.footer || false;
    this.font = properties.font || defaultFont;
    this.fontSize = properties.fontSize || defaultFontSize;
    this.complexScriptFontSize = properties.complexScriptFontSize || defaultFontSize;
    this.lang = properties.lang || defaultLang;
    this.direction = properties.direction || 'ltr';
    this.tableRowCantSplit =
      (properties.table && properties.table.row && properties.table.row.cantSplit) || false;
    // A heading in a table cell built as a Word heading — its HeadingN style —
    // rather than a plain paragraph; off unless asked for (table.cellHeadings).
    this.tableCellHeadings = Boolean(properties.table && properties.table.cellHeadings);
    // The document editor's layout rules (image caps, exact px borders, cell boxes); stock output when off.
    this.browserLayout = Boolean(properties.browserLayout);
    this.parserOptions = { css: properties.css, browserLayout: this.browserLayout };
    // The fonts of the checklist checkboxes and of the symbol bullets (browserLayout only).
    this.symbolFont = {
      checkbox:
        (properties.symbolFont && properties.symbolFont.checkbox) || defaultSymbolFont.checkbox,
      glyph: (properties.symbolFont && properties.symbolFont.glyph) || defaultSymbolFont.glyph,
    };
    // A list level's indent and its marker's hanging, in twips: Word's 720 and
    // 360 unless the document names its own (the document editor's 45px level
    // and 25px marker column).
    this.listLevelIndent = indentOrDefault({
      value: properties.numbering && properties.numbering.levelIndent,
      fallback: 720,
    });
    // Whether the document named a level indent at all: a list item's
    // continuation paragraph then lines up with the item's text.
    this.listLevelIndentIsSet =
      indentOrDefault({
        value: properties.numbering && properties.numbering.levelIndent,
        fallback: null,
      }) !== null;
    this.listHangingIndent = indentOrDefault({
      value: properties.numbering && properties.numbering.hangingIndent,
      fallback: 360,
    });
    this.tableBorders =
      (properties.table && properties.table.borderOptions) ||
      defaultDocumentOptions.table.borderOptions;
    this.pageNumber = properties.pageNumber || false;
    this.skipFirstHeaderFooter = properties.skipFirstHeaderFooter || false;
    this.lineNumber = properties.lineNumber ? properties.lineNumberOptions : null;
    this.addSpacingAfterTable =
      properties.table && properties.table.addSpacingAfter !== undefined
        ? properties.table.addSpacingAfter
        : defaultDocumentOptions.table.addSpacingAfter;
    this.heading = properties.heading || defaultDocumentOptions.heading;
    this.imageProcessing = properties.imageProcessing || defaultDocumentOptions.imageProcessing;
    this.math = properties.math || {};
    this.lastNumberingId = 0;
    this.lastMediaId = 0;
    this.lastHeaderId = 0;
    this.lastFooterId = 0;
    this.stylesObjects = [];
    this.numberingObjects = [];
    this.fontTableObjects = [];
    this.relationshipFilename = documentFileName;
    this.relationships = [{ fileName: documentFileName, lastRelsId: 5, rels: [] }];
    this.mediaFiles = [];
    this.headerObjects = [];
    this.footerObjects = [];
    this.documentXML = null;

    this.generateContentTypesXML = this.generateContentTypesXML.bind(this);
    this.generateDocumentXML = this.generateDocumentXML.bind(this);
    this.generateCoreXML = this.generateCoreXML.bind(this);
    this.generateSettingsXML = this.generateSettingsXML.bind(this);
    this.generateWebSettingsXML = this.generateWebSettingsXML.bind(this);
    this.generateStylesXML = this.generateStylesXML.bind(this);
    this.generateFontTableXML = this.generateFontTableXML.bind(this);
    this.generateThemeXML = this.generateThemeXML.bind(this);
    this.generateNumberingXML = this.generateNumberingXML.bind(this);
    this.generateRelsXML = this.generateRelsXML.bind(this);
    this.createMediaFile = this.createMediaFile.bind(this);
    this.createDocumentRelationships = this.createDocumentRelationships.bind(this);
    this.generateHeaderXML = this.generateHeaderXML.bind(this);
    this.generateFooterXML = this.generateFooterXML.bind(this);
    this.generateSectionXML = generateSectionXML.bind(this);

    // The list options merge over the defaults: a document that names only
    // its indents keeps the default ordered-list style.
    this.ListStyleBuilder = new ListStyleBuilder(
      { ...defaultDocumentOptions.numbering, ...(properties.numbering || {}) },
      { browserLayout: this.browserLayout, symbolBulletFont: this.symbolFont.glyph }
    );
  }

  generateContentTypesXML() {
    const contentTypesXML = create({ encoding: 'UTF-8', standalone: true }, contentTypesXMLString);

    generateContentTypesFragments(contentTypesXML, 'header', this.headerObjects);
    generateContentTypesFragments(contentTypesXML, 'footer', this.footerObjects);

    return contentTypesXML.toString({ prettyPrint: true });
  }

  generateDocumentXML() {
    const documentXML = create(
      { encoding: 'UTF-8', standalone: true },
      generateDocumentTemplate(this.width, this.height, this.orientation, this.margins)
    );
    documentXML.root().first().import(this.documentXML);

    // Page 1 belongs to the first section break written, whatever its index (a
    // section div that is missing, or dropped inside a cell or list item,
    // writes none): when no break was written, the body's properties carry the
    // first page, as without sections.
    const bodyCarriesFirstPage =
      this.sections.length === 0 || this.firstSectionBreakIndex() === null;
    const isFirstPageOther = bodyCarriesFirstPage && hasFirstTypeBand({ document: this });
    const isEvenPageOther = this.hasEvenTypeBand();

    // A band that firstPage supplies for page 1 is that side's only 'first'
    // reference (at most one per type), so the document's own is left out.
    generateSectionReferenceXML({
      documentXML,
      documentSectionType: 'header',
      objects: this.headerObjects,
      isEnabled: this.header,
      omitType: this.firstPageHeaderRelationshipId ? 'first' : undefined,
      isFirstPageOther,
      isEvenPageOther,
    });
    generateSectionReferenceXML({
      documentXML,
      documentSectionType: 'footer',
      objects: this.footerObjects,
      isEnabled: this.footer,
      omitType: this.firstPageFooterRelationshipId ? 'first' : undefined,
      isFirstPageOther,
      isEvenPageOther,
    });

    // Page 1's own bands, in a document of one section: its first page is the
    // document's. With several, the first section's break names them instead.
    if (bodyCarriesFirstPage && hasFirstPage(this)) {
      documentXML
        .root()
        .first()
        .first()
        .import(fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tdxFirstPage'));
    }

    // With sections, the first break carries it (tdxSectionTitlePage):
    // the body's properties are the last section's.
    if (
      bodyCarriesFirstPage &&
      (this.header || this.footer) &&
      this.skipFirstHeaderFooter &&
      !hasFirstPage(this)
    ) {
      documentXML
        .root()
        .first()
        .first()
        .import(fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'titlePg'));
    }
    if (this.lineNumber) {
      const { countBy, start, restart } = this.lineNumber;
      documentXML
        .root()
        .first()
        .first()
        .import(
          fragment({ namespaceAlias: { w: namespaces.w } })
            .ele('@w', 'lnNumType')
            .att('@w', 'countBy', countBy)
            .att('@w', 'start', start)
            .att('@w', 'restart', restart)
        );
    }
    // After lnNumType, as CT_SectPr has it.
    if (isFirstPageOther || (bodyCarriesFirstPage && hasFirstPage(this))) {
      documentXML
        .root()
        .first()
        .first()
        .import(fragment({ namespaceAlias: { w: namespaces.w } }).ele('@w', 'tdxFirstPageTitle'));
    }

    // The body's own section properties go last, as the schema has them
    // (CT_Body): the template opens the body with them, and with one section
    // that never mattered — with several, the last section is the one after
    // every break.
    const body = documentXML.root().first();
    const bodySectionProperties = body.first();
    body.import(bodySectionProperties);
    bodySectionProperties.remove();

    // Each section break names its header and footer, which exist by now;
    // the first break in the document — page 1's section, or the only one —
    // whether its first page differs. Only that one carries them, so they are
    // never written twice.
    let referencesSeen = false;
    let titleSeen = false;
    const isFirstPageDifferent = (section) =>
      hasFirstPage(this) ||
      this.skipsFirstHeaderFooter() ||
      hasFirstTypeBand({ document: this, section });
    return removeNotAllowedInXML(documentXML.toString({ prettyPrint: true }))
      .replace(/<w:tdxSectionReferences w:val="(\d+)"\/>/g, (_match, index) => {
        const section = this.sections[Number(index)];
        if (!section) return '';
        const isFirstSection = !referencesSeen;
        referencesSeen = true;
        return sectionReferencesXML({ section, document: this, isFirstSection });
      })
      .replace(/<w:tdxSectionTitlePage w:val="(\d+)"\/>/g, (_match, index) => {
        if (titleSeen) return '';
        titleSeen = true;
        return isFirstPageDifferent(this.sections[Number(index)]) ? '<w:titlePg/>' : '';
      })
      .replace(/<w:tdxFirstPage\/>/g, () => firstPageReferencesXML(this))
      .replaceAll('<w:tdxFirstPageTitle/>', '<w:titlePg/>');
  }

  /**
   * The index of the first section break in the body, in document order: the
   * section that holds page 1. Null when no break was written.
   * @returns {number|null} The section index.
   */
  firstSectionBreakIndex() {
    const matched = /<(?:\w+:)?tdxSectionTitlePage\b[^>]*?\bval="(\d+)"/.exec(
      this.documentXML.toString()
    );
    return matched ? Number(matched[1]) : null;
  }

  // Whether the first page shows no running header or footer (skipFirstHeaderFooter).
  skipsFirstHeaderFooter() {
    return Boolean((this.header || this.footer) && this.skipFirstHeaderFooter);
  }

  // Whether the even pages have a header or footer that the others do not.
  hasEvenTypeBand() {
    return Boolean(
      (this.header && this.headerType === 'even') || (this.footer && this.footerType === 'even')
    );
  }

  generateCoreXML() {
    // Already serialized XML, so it needs no generateXMLString.
    return generateCoreXML(
      this.title,
      this.subject,
      this.creator,
      this.keywords,
      this.description,
      this.lastModifiedBy,
      this.revision,
      this.createdAt,
      this.modifiedAt
    );
  }

  generateSettingsXML() {
    return generateXMLString(
      generateSettingsTemplate({ evenAndOddHeaders: this.hasEvenTypeBand() })
    );
  }

  // eslint-disable-next-line class-methods-use-this
  generateWebSettingsXML() {
    return generateXMLString(webSettingsXMLString);
  }

  generateStylesXML() {
    return generateXMLString(
      generateStylesXML(
        this.font,
        this.fontSize,
        this.complexScriptFontSize,
        this.lang,
        this.heading
      ),
      this.direction
    );
  }

  generateFontTableXML() {
    const fontTableXML = create({ encoding: 'UTF-8', standalone: true }, fontTableXMLString);
    const fontNames = [
      'Arial',
      'Calibri',
      'Calibri Light',
      'Courier New',
      'Symbol',
      'Times New Roman',
    ];
    this.fontTableObjects.forEach(({ fontName, genericFontName, altName }) => {
      if (!fontNames.includes(fontName)) {
        fontNames.push(fontName);
        const fontFragment = fragment({
          namespaceAlias: { w: namespaces.w },
        })
          .ele('@w', 'font')
          .att('@w', 'name', fontName);

        switch (genericFontName) {
          case 'serif':
            fontFragment.ele('@w', 'altName').att('@w', 'val', 'Times New Roman');
            fontFragment.ele('@w', 'family').att('@w', 'val', 'roman');
            fontFragment.ele('@w', 'pitch').att('@w', 'val', 'variable');
            break;
          case 'sans-serif':
            fontFragment.ele('@w', 'altName').att('@w', 'val', altName || 'Arial');
            fontFragment.ele('@w', 'family').att('@w', 'val', 'swiss');
            fontFragment.ele('@w', 'pitch').att('@w', 'val', 'variable');
            break;
          case 'monospace':
            fontFragment.ele('@w', 'altName').att('@w', 'val', 'Courier New');
            fontFragment.ele('@w', 'family').att('@w', 'val', 'modern');
            fontFragment.ele('@w', 'pitch').att('@w', 'val', 'fixed');
            break;
          default:
            break;
        }

        fontTableXML.root().import(fontFragment);
      }
    });

    return removeNotAllowedInXML(fontTableXML.toString({ prettyPrint: true }));
  }

  generateThemeXML() {
    return generateXMLString(generateThemeXML(this.font));
  }

  generateNumberingXML() {
    const numberingXML = create(
      { encoding: 'UTF-8', standalone: true },
      generateNumberingXMLTemplate()
    );

    const abstractNumberingFragments = fragment();
    const numberingFragments = fragment();

    // The way we generate the numbering Objects is a bit different from the original implementation
    // If there are nested lists in original document or html, instead of providing the start value for the lists
    // we generate a new list for each ul or ol tag we encounter.
    // FIXME: This is not the best way to handle nested lists, we should find a better way to handle this
    // The current implementation is a quick fix to handle nested lists
    // For every ul or ol encountered, all levels have the same startValue
    // This helps in handling the indentation for that particular level in the transformation
    this.numberingObjects.forEach(({ numberingId, type, properties, outline, baseLevel }) => {
      const abstractNumberingFragment = fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'abstractNum')
        .att('@w', 'abstractNumId', String(numberingId));

      let startValue = 1;
      if (properties.attributes && properties.attributes['data-start']) {
        startValue = properties.attributes['data-start'];
      } else if (properties.start) {
        startValue = properties.start;
      }
      [...Array(9).keys()].forEach((level) => {
        let levelStart = type === 'ol' ? startValue : '1';
        let numberFormat =
          type === 'ol'
            ? this.ListStyleBuilder.getListStyleType(
                properties.style && properties.style['list-style-type']
              )
            : 'bullet';
        let levelText =
          type === 'ol'
            ? this.ListStyleBuilder.getListPrefixSuffix(
                properties.style,
                level,
                properties.attributes
              )
            : this.ListStyleBuilder.getUnorderedListPrefixSuffix(
                properties.style,
                properties.attributes
              );
        // "01." is as wide as an outline "1.1.": hang it as far so it clears its text.
        const baseHanging = this.listHangingIndent;
        let hangingIndent =
          this.browserLayout && numberFormat === 'decimalZero' ? baseHanging + 180 : baseHanging;
        if (type === 'ol' && outline) {
          // Outline levels are all decimal; only the list's own first level
          // honours its start value, deeper levels restart at 1 under their parent.
          levelStart = level === baseLevel ? startValue : '1';
          numberFormat = 'decimal';
          levelText = this.ListStyleBuilder.getOutlineListLevelText({ level, baseLevel });
          // "1.1.1." is wider than "1.": give each deeper level 180 more twips.
          hangingIndent = baseHanging + 180 * Math.max(0, level - baseLevel);
        }

        const levelFragment = fragment({ namespaceAlias: { w: namespaces.w } })
          .ele('@w', 'lvl')
          .att('@w', 'ilvl', level)
          .ele('@w', 'start')
          .att('@w', 'val', levelStart)
          .up()
          .ele('@w', 'numFmt')
          .att('@w', 'val', numberFormat)
          .up()
          .ele('@w', 'lvlText')
          .att('@w', 'val', levelText)
          .up()
          .ele('@w', 'lvlJc')
          .att('@w', 'val', 'left')
          .up()
          .ele('@w', 'pPr')
          .ele('@w', 'tabs')
          .ele('@w', 'tab')
          .att('@w', 'val', 'num')
          .att('@w', 'pos', (level + 1) * this.listLevelIndent)
          .up()
          .up()
          .ele('@w', 'ind')
          .att('@w', 'left', (level + 1) * this.listLevelIndent)
          .att('@w', 'hanging', hangingIndent)
          .up()
          .up()
          .up();

        if (type === 'ul') {
          const bulletFont = this.ListStyleBuilder.getUnorderedListFont({
            style: properties.style,
            attributes: properties.attributes,
          });
          const bulletRunPropertiesFragment = fragment({ namespaceAlias: { w: namespaces.w } });
          const bulletFontsElement = bulletRunPropertiesFragment
            .ele('@w', 'rPr')
            .ele('@w', 'rFonts')
            .att('@w', 'ascii', bulletFont)
            .att('@w', 'hAnsi', bulletFont);
          if (bulletFont !== 'Symbol') {
            // Pin every script slot so Word never picks another font for the glyph.
            bulletFontsElement.att('@w', 'eastAsia', bulletFont).att('@w', 'cs', bulletFont);
          }

          bulletFontsElement.att('@w', 'hint', 'default');
          levelFragment.last().import(bulletRunPropertiesFragment);
        }
        abstractNumberingFragment.import(levelFragment);
      });
      abstractNumberingFragment.up();
      abstractNumberingFragments.import(abstractNumberingFragment);

      numberingFragments.import(
        fragment({ namespaceAlias: { w: namespaces.w } })
          .ele('@w', 'num')
          .att('@w', 'numId', String(numberingId))
          .ele('@w', 'abstractNumId')
          .att('@w', 'val', String(numberingId))
          .up()
          .up()
      );
    });

    numberingXML.root().import(abstractNumberingFragments);
    numberingXML.root().import(numberingFragments);

    return removeNotAllowedInXML(numberingXML.toString({ prettyPrint: true }));
  }

  // eslint-disable-next-line class-methods-use-this
  appendRelationships(xmlFragment, relationships) {
    relationships.forEach(({ relationshipId, type, target, targetMode }) => {
      xmlFragment.import(
        fragment({ defaultNamespace: { ele: namespaces.relationship } })
          .ele('Relationship')
          .att('Id', `rId${relationshipId}`)
          .att('Type', type)
          .att('Target', target)
          .att('TargetMode', targetMode)
          .up()
      );
    });
  }

  generateRelsXML() {
    const relationshipXMLStrings = this.relationships.map(({ fileName, rels }) => {
      const xmlFragment = create(
        { encoding: 'UTF-8', standalone: true },
        fileName === documentFileName ? documentRelsXMLString : genericRelsXMLString
      );
      this.appendRelationships(xmlFragment.root(), rels);

      return {
        fileName,
        xmlString: removeNotAllowedInXML(xmlFragment.toString({ prettyPrint: true })),
      };
    });

    return relationshipXMLStrings;
  }

  // options.outline: multilevel "1. / 1.1. / 1.1.1." numbering whose first
  // rendered level is options.baseLevel (the list's nesting depth).
  createNumbering(type, properties, options = {}) {
    // A list drawn in the symbol font lists it in the font table, which is
    // written before the numbering is (see generateFontTableXML).
    if (
      type === 'ul' &&
      this.ListStyleBuilder.getUnorderedListFont({
        style: properties && properties.style,
        attributes: properties && properties.attributes,
      }) === this.symbolFont.glyph
    ) {
      this.registerSymbolFont({ kind: 'glyph' });
    }
    this.lastNumberingId += 1;
    this.numberingObjects.push({
      numberingId: this.lastNumberingId,
      type,
      properties,
      outline: Boolean(options.outline),
      baseLevel: options.baseLevel || 0,
    });

    return this.lastNumberingId;
  }

  // Every <wp:docPr> in a part needs an id no other drawing uses, or Word
  // reports the ids as duplicated and renumbers them on save. Pictures take
  // theirs from the media counter, so shapes draw from the same counter rather
  // than starting a second sequence that would collide with it. The number
  // also rises with source order, which is what the shape anchors use as their
  // z-order so a later shape paints over an earlier one.
  createDrawingId() {
    this.lastMediaId += 1;
    return this.lastMediaId;
  }

  createFont(fontFamily) {
    const fontTableObject = fontFamilyToTableObject(fontFamily, this.font);
    // Each run holds the name. Those of real fonts are far shorter.
    fontTableObject.fontName = fontTableObject.fontName.slice(0, 100);
    this.fontTableObjects.push(fontTableObject);
    return fontTableObject.fontName;
  }

  // Adds a font table entry for a font the converter itself uses (rather than
  // one parsed from a CSS font-family list), with an optional alternative name.
  // Lists a symbol font (kind: 'checkbox' | 'glyph') with the other kind's default as its
  // alternative, or the first default when they would be the same font.
  registerSymbolFont({ kind }) {
    const fontName = this.symbolFont[kind];
    const alternative = symbolFontAlternative[kind];
    return this.registerFont({
      fontName,
      genericFontName: 'sans-serif',
      altName: alternative === fontName ? symbolFontAlternative.glyph : alternative,
    });
  }

  registerFont({ fontName, genericFontName, altName }) {
    if (!this.fontTableObjects.some((fontTableObject) => fontTableObject.fontName === fontName)) {
      this.fontTableObjects.push({ fontName, genericFontName, altName });
    }
    return fontName;
  }

  async createMediaFile(base64String) {
    const parsed = parseDataUrl(base64String);
    if (!parsed) {
      throw new Error('Invalid base64 string');
    }

    let base64FileContent = parsed.base64;
    let mimeType = parsed.mimeType;

    // Extract file extension from MIME type (e.g., image/jpeg -> jpeg)
    const mimeTypePart = mimeType.match(/\/(.*?)$/);
    let fileExtension =
      !mimeTypePart || mimeTypePart[1] === 'octet-stream' ? 'png' : mimeTypePart[1];

    // Handle SVG images based on svgHandling option
    const svgHandling =
      this.imageProcessing?.svgHandling || defaultDocumentOptions.imageProcessing.svgHandling;

    if (isSVG(mimeType) && svgHandling === 'convert') {
      try {
        // Convert SVG to PNG for backward compatibility with older Word versions
        // Decode base64 to get SVG string for dimension extraction
        const svgString = Buffer.from(base64FileContent, 'base64').toString('utf-8');

        // Extract dimensions from SVG using improved parser that handles:
        // - Decimal values (100.5)
        // - Units (100px, 10cm, 5in, etc.)
        // - ViewBox as fallback
        const { width, height } = parseSVGDimensions(svgString);

        const pngBuffer = await convertSVGtoPNG(base64FileContent, { width, height });
        base64FileContent = pngBuffer.toString('base64');
        fileExtension = 'png';
        mimeType = 'image/png';
      } catch (error) {
        // Sharp not available - fall back to native SVG mode
        if (error.message.includes('Sharp is not installed')) {
          // Only show the warning once per process to avoid spam (unless suppressed)
          const suppressWarning =
            this.imageProcessing?.suppressSharpWarning ||
            defaultDocumentOptions.imageProcessing.suppressSharpWarning;

          if (!sharpMissingWarningShown && !suppressWarning) {
            // eslint-disable-next-line no-console
            console.warn(
              '\n[INFO] Sharp not installed - SVG images will be embedded natively (requires Office 2019+ or Microsoft 365).\n' +
                'For maximum compatibility with all Word versions, install sharp: npm install sharp\n' +
                'Learn more: https://github.com/TurboDocx/html-to-docx#svg-image-support\n'
            );
            sharpMissingWarningShown = true;
          }
        } else {
          // eslint-disable-next-line no-console
          console.error(`[ERROR] Failed to convert SVG to PNG: ${error.message}`);
        }
        // Fall back to using SVG directly if conversion fails
        fileExtension = 'svg';
      }
    } else if (isSVG(mimeType)) {
      // Use SVG natively (Office 2019+ support)
      fileExtension = 'svg';
    }

    // Use deterministic IDs when deterministicIds option is enabled (for CI diff testing)
    const imageId = this.deterministicIds ? this.lastMediaId.toString() : nanoid();
    const fileNameWithExtension = `image-${imageId}.${fileExtension}`;

    this.lastMediaId += 1;

    return {
      id: this.lastMediaId,
      fileContent: base64FileContent,
      fileNameWithExtension,
      isSVG: fileExtension === 'svg',
    };
  }

  createDocumentRelationships(fileName = 'document', type, target, targetMode = 'External') {
    let relationshipObject = this.relationships.find(
      (relationship) => relationship.fileName === fileName
    );
    let lastRelsId = 1;
    if (relationshipObject) {
      lastRelsId = relationshipObject.lastRelsId + 1;
      relationshipObject.lastRelsId = lastRelsId;
    } else {
      relationshipObject = { fileName, lastRelsId, rels: [] };
      this.relationships.push(relationshipObject);
    }
    let relationshipType;
    switch (type) {
      case hyperlinkType:
        relationshipType = namespaces.hyperlinks;
        break;
      case imageType:
        relationshipType = namespaces.images;
        break;
      case headerFileType:
        relationshipType = namespaces.headers;
        break;
      case footerFileType:
        relationshipType = namespaces.footers;
        break;
      case themeFileType:
        relationshipType = namespaces.themes;
        break;
    }

    relationshipObject.rels.push({
      relationshipId: lastRelsId,
      type: relationshipType,
      target,
      targetMode,
    });

    return lastRelsId;
  }

  generateHeaderXML(vTree) {
    return this.generateSectionXML(vTree, 'header');
  }

  generateFooterXML(vTree) {
    return this.generateSectionXML(vTree, 'footer');
  }
}

export default DocxDocument;
