/* eslint-disable no-await-in-loop */
/* eslint-disable no-case-declarations */
import { fragment } from 'xmlbuilder2';
import * as lruCache from 'lru-cache';
import { cloneDeep } from 'lodash';

import createHTMLToVDOM from './html-parser';
import { VNode, isVNode, isVText } from '../vdom/index';
import * as xmlBuilder from './xml-builder';
import namespaces from '../namespaces';
import { defaultDocumentOptions, documentFileName } from '../constants';
import { buildImage } from '../utils/image';
import { vNodeHasChildren } from '../utils/vnode';
import { buildSVGElement } from '../utils/svg';
import { pickInheritedStyles } from '../utils/style';
import { isEquation } from '../utils/math';

const LRUCache = lruCache.default || lruCache.LRUCache || lruCache; // Support both ESM and CommonJS imports

const convertHTML = createHTMLToVDOM();

// Helper function to add lineRule attribute for image consistency.
// Targets <w:spacing> by name: <w:pPr> may start with another element (e.g.
// <w:jc> for centered images), where lineRule is not a valid attribute.
const addLineRuleToImageFragment = (imageFragment) => {
  const spacing = imageFragment.first().find((child) => child.node.localName === 'spacing');
  if (spacing) {
    spacing.att(namespaces.w, 'lineRule', 'auto');
  }
};

// Function to clear the image cache (useful for testing or memory management)
// Now requires docxDocumentInstance parameter for per-document isolation
export const clearImageCache = (docxDocumentInstance) => {
  if (!docxDocumentInstance || !docxDocumentInstance._imageCache) {
    return 0;
  }
  const cacheSize = docxDocumentInstance._imageCache.size;
  docxDocumentInstance._imageCache.clear();
  // Reset retry stats
  docxDocumentInstance._retryStats = {
    totalAttempts: 0,
    successAfterRetry: 0,
    finalFailures: 0,
  };
  return cacheSize;
};

// Function to get cache statistics
// Now requires docxDocumentInstance parameter for per-document isolation
export const getImageCacheStats = (docxDocumentInstance) => {
  if (!docxDocumentInstance || !docxDocumentInstance._imageCache) {
    return {
      size: 0,
      urls: [],
      successCount: 0,
      failureCount: 0,
      retryStats: { totalAttempts: 0, successAfterRetry: 0, finalFailures: 0 },
    };
  }

  // Calculate statistics in a single pass to avoid race conditions
  const cacheValues = Array.from(docxDocumentInstance._imageCache.values());
  let successCount = 0;
  let failureCount = 0;

  cacheValues.forEach((value) => {
    if (value === 'FAILED' || value === null) {
      failureCount += 1;
    } else {
      successCount += 1;
    }
  });

  return {
    size: docxDocumentInstance._imageCache.size,
    urls: Array.from(docxDocumentInstance._imageCache.keys()),
    successCount,
    failureCount,
    retryStats: docxDocumentInstance._retryStats,
  };
};

// Block-level tags whose children inside an <li> should each become their
// own paragraph in the DOCX (issue #145).
// Block-level (NOT phrasing content) per the HTML content-model spec. <code>
// is intentionally excluded because it is phrasing content — the block form
// is <pre><code>...</code></pre>, which is captured by <pre>.
const LIST_ITEM_BLOCK_TAGS = [
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'hr',
  'table',
  'dl',
];

// Style properties of a <ul>/<ol> that describe the list box as a whole. They
// are not copied onto each item when the list's style is merged into its
// items (items only honour them when declared on the <li> itself).
const LIST_CONTAINER_STYLE_KEYS = [
  'margin-top',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
];

const withoutListContainerStyles = (style) => {
  if (!style) {
    return style;
  }
  const itemStyle = { ...style };
  LIST_CONTAINER_STYLE_KEYS.forEach((key) => {
    delete itemStyle[key];
  });
  return itemStyle;
};

const listAttribute = ({ listNode, name }) =>
  listNode && listNode.properties && listNode.properties.attributes
    ? listNode.properties.attributes[name]
    : undefined;

const isTrueAttribute = (value) =>
  typeof value === 'string' && value.trim().toLowerCase() === 'true';

// <ul data-checklist="true">: items get a checkbox glyph instead of numbering.
const isChecklist = (listNode) =>
  isVNode(listNode) &&
  listNode.tagName === 'ul' &&
  isTrueAttribute(listAttribute({ listNode, name: 'data-checklist' }));

// <li data-checked data-strike> state of a checklist item. Text is struck
// only when the item is both checked and marked data-strike="true".
const getChecklistItemState = (liNode) => {
  const checked = isTrueAttribute(listAttribute({ listNode: liNode, name: 'data-checked' }));
  return {
    checked,
    strike: checked && isTrueAttribute(listAttribute({ listNode: liNode, name: 'data-strike' })),
  };
};

// <ol data-numbering="outline">: multilevel legal-style numbering (1., 1.1., 1.1.1.).
const isOutlineList = (listNode) =>
  isVNode(listNode) &&
  listNode.tagName === 'ol' &&
  listAttribute({ listNode, name: 'data-numbering' }) === 'outline';

// A nested <ol> inside an outline list continues that outline when it asks for
// outline numbering, or when it declares no numbering of its own (no
// data-numbering and no list-style-type other than decimal).
const joinsOutlineList = (listNode) => {
  if (!isVNode(listNode) || listNode.tagName !== 'ol') {
    return false;
  }
  const dataNumbering = listAttribute({ listNode, name: 'data-numbering' });
  if (dataNumbering !== undefined) {
    return dataNumbering === 'outline';
  }
  const listStyleType =
    listNode.properties && listNode.properties.style
      ? listNode.properties.style['list-style-type']
      : undefined;
  return !listStyleType || listStyleType.trim().toLowerCase() === 'decimal';
};

/**
 * Picks the numbering definition for a <ul>/<ol> rendered at `level`.
 *
 * Every list normally gets its own definition. Outline lists are the
 * exception: nested outline lists reuse the definition of the outline they
 * belong to, because "%1.%2." only reads the parent counter when both levels
 * share one numbering instance.
 *
 * Checklists use no numbering definition at all.
 *
 * Returns the queue fields for the list: numberingId, `outline` (the outline
 * the list's items belong to, or null) and `checklist`.
 */
const allocateListNumbering = ({ docxDocumentInstance, listNode, level, parentOutline }) => {
  // Checklists and outline numbering are browserLayout features: without it every list gets
  // its own definition, as in 1.23.3.
  if (!docxDocumentInstance.browserLayout) {
    return {
      numberingId: docxDocumentInstance.createNumbering(listNode.tagName, listNode.properties),
      outline: null,
    };
  }
  if (isChecklist(listNode)) {
    return { numberingId: null, outline: null, checklist: true };
  }
  if (parentOutline && joinsOutlineList(listNode)) {
    return { numberingId: parentOutline.numberingId, outline: parentOutline };
  }
  if (isOutlineList(listNode)) {
    const numberingId = docxDocumentInstance.createNumbering('ol', listNode.properties, {
      outline: true,
      baseLevel: level,
    });
    return { numberingId, outline: { numberingId } };
  }
  return {
    numberingId: docxDocumentInstance.createNumbering(listNode.tagName, listNode.properties),
    outline: null,
  };
};

/**
 * Walk an <li>'s children in document order and tag each one with the role
 * it should play in the rendered DOCX. Returns an ordered list, not buckets —
 * the original source order must be preserved so a structure like
 *   <li>Black tea<ol>...</ol></li>
 * renders "Black tea" before the nested list, not after.
 *
 * Roles:
 *   'block'   — an element from LIST_ITEM_BLOCK_TAGS. Each becomes a
 *               separate paragraph; the first gets the bullet/number marker
 *               and subsequent ones are continuation paragraphs (indented,
 *               no marker), matching Microsoft Word's behavior.
 *   'sublist' — a nested <ul>/<ol>. Pushed onto the queue at level+1 with
 *               a fresh numberingId allocated from the sublist's own props.
 *   'inline'  — anything else (text nodes, <span>, <strong>, <em>, etc.).
 *               Adjacent inline items are folded into a single wrapper
 *               paragraph by the caller so loose text + inline formatting
 *               renders as one run-bearing paragraph rather than several.
 *
 * Divs are recursed into so structures like
 *   <li><div><p>A</p><p>B</p></div></li>
 * still surface both <p>s. The wrapping div itself contributes no role.
 */
const classifyListItemChildren = (liNode) => {
  if (!isVNode(liNode) || !Array.isArray(liNode.children)) {
    return [];
  }

  const ordered = [];

  const processNode = (node) => {
    if (!isVNode(node)) {
      if (node && node.text) {
        ordered.push({ kind: 'inline', node });
      }
      return;
    }
    const tagName = node.tagName.toLowerCase();
    if (LIST_ITEM_BLOCK_TAGS.includes(tagName)) {
      ordered.push({ kind: 'block', node });
    } else if (['ul', 'ol'].includes(tagName)) {
      ordered.push({ kind: 'sublist', node });
    } else if (tagName === 'div') {
      if (Array.isArray(node.children)) {
        node.children.forEach(processNode);
      }
    } else {
      ordered.push({ kind: 'inline', node });
    }
  };

  liNode.children.forEach(processNode);
  return ordered;
};

// classifyListItemChildren() takes the <div>s of an item apart, so what is in one takes its text
// styles first. `styledVNode` is the nearest element around `vNode` that has any.
const cascadeThroughDivs = ({
  vNode,
  styledVNode = vNode,
  itemNode = vNode,
  docxDocumentInstance,
}) => {
  if (!vNodeHasChildren(vNode)) return;
  vNode.children
    .filter((childVNode) => isVNode(childVNode) && childVNode.tagName === 'div')
    .forEach((divVNode) => {
      const isStyled = Boolean(pickInheritedStyles(divVNode.properties?.style));
      if (isStyled && vNodeHasChildren(divVNode)) {
        xmlBuilder.cascadeStyles({
          parentVNode: styledVNode,
          childVNodes: [divVNode],
          docxDocumentInstance,
        });
        divVNode.children = divVNode.children.map((childVNode) =>
          isVText(childVNode) && childVNode.text.trim()
            ? new VNode('span', { style: {} }, [childVNode])
            : childVNode
        );
        const plainBlocks = divVNode.children.filter(
          (childVNode) =>
            LIST_ITEM_BLOCK_TAGS.includes(childVNode.tagName) && !childVNode.properties?.style
        );
        xmlBuilder.cascadeStyles({
          parentVNode: divVNode,
          childVNodes: divVNode.children,
          docxDocumentInstance,
        });
        // A block's own style replaces the item's in buildList. A style it only inherited must not.
        plainBlocks.forEach((blockVNode) => {
          blockVNode.properties.style = {
            ...itemNode.properties?.style,
            ...blockVNode.properties.style,
          };
        });
      }
      cascadeThroughDivs({
        vNode: divVNode,
        styledVNode: isStyled ? divVNode : styledVNode,
        itemNode,
        docxDocumentInstance,
      });
    });
};

// buildList copies a list's styles onto its items' text; this carries them on to the lists inside.
const cascadeToSublists = ({ listNode, docxDocumentInstance }) => {
  const cascade = (parentVNode, childVNodes) =>
    xmlBuilder.cascadeStyles({ parentVNode, childVNodes, docxDocumentInstance });

  const items = listNode.children.filter((childVNode) => childVNode.tagName === 'li');
  const plainItems = items.filter((itemNode) => !itemNode.properties?.style);
  cascade(listNode, listNode.children);
  // An item's own style replaces the list's in buildList. A style it only inherited must not.
  plainItems
    .filter((itemNode) => itemNode.properties?.style)
    .forEach((itemNode) => {
      itemNode.properties.style = {
        ...withoutListContainerStyles(listNode.properties.style),
        ...itemNode.properties.style,
      };
    });
  items.forEach((itemNode) => {
    if (docxDocumentInstance.browserLayout) {
      cascadeThroughDivs({ vNode: itemNode, docxDocumentInstance });
    }
    const sublists = classifyListItemChildren(itemNode).filter(({ kind }) => kind === 'sublist');
    cascade(
      itemNode,
      sublists.map(({ node }) => node)
    );
  });
};

export const buildList = async ({ vNode, docxDocumentInstance, xmlFragment, tableDepth = 0 }) => {
  const listElements = [];

  let vNodeObjects = [
    {
      node: vNode,
      level: 0,
      type: vNode.tagName,
      ...allocateListNumbering({
        docxDocumentInstance,
        listNode: vNode,
        level: 0,
        parentOutline: null,
      }),
    },
  ];
  while (vNodeObjects.length) {
    const tempVNodeObject = vNodeObjects.shift();

    // Lazy numbering allocation. Sublists are pushed with numberingId: null
    // so createNumbering() is called here, when the sublist is actually
    // processed — preserving depth-first allocation order. Eager allocation
    // at push time caused sibling lis' direct sublists to consume numIds
    // before their parent descended into deeper sublists.
    if (
      tempVNodeObject.numberingId === null &&
      isVNode(tempVNodeObject.node) &&
      ['ul', 'ol'].includes(tempVNodeObject.node.tagName)
    ) {
      Object.assign(
        tempVNodeObject,
        allocateListNumbering({
          docxDocumentInstance,
          listNode: tempVNodeObject.node,
          level: tempVNodeObject.level,
          parentOutline: tempVNodeObject.parentOutline,
        })
      );
    }

    const parentVNodeProperties = tempVNodeObject.node.properties;
    const parentIsList =
      isVNode(tempVNodeObject.node) && ['ul', 'ol'].includes(tempVNodeObject.node.tagName);
    if (parentIsList) {
      cascadeToSublists({ listNode: tempVNodeObject.node, docxDocumentInstance });
    }
    const inheritedStyle = parentIsList
      ? withoutListContainerStyles(parentVNodeProperties?.style)
      : parentVNodeProperties?.style;

    // Issue #198 — a <table> inside an <li> has to be routed through
    // buildTable. classifyListItemChildren() buckets it as a block, which sent
    // the vNode into buildParagraph(); that has no way to translate a table
    // into a paragraph, so it emitted nothing and the table was silently
    // dropped from the document.
    //
    // Word has no concept of a table carrying a bullet or number marker, so the
    // table renders between the list item's paragraphs. Options mirror the
    // top-level <table> branch of findXMLEquivalent() so a table renders the
    // same way whether or not it sits inside a list.
    if (isVNode(tempVNodeObject.node) && tempVNodeObject.node.tagName.toLowerCase() === 'table') {
      const listTableFragment = await xmlBuilder.buildTable(
        tempVNodeObject.node,
        {
          maximumWidth: docxDocumentInstance.availableDocumentSpace,
          rowCantSplit: docxDocumentInstance.tableRowCantSplit,
          tableDepth,
        },
        docxDocumentInstance
      );
      xmlFragment.import(listTableFragment);
      // Adding empty paragraph for space after table only if the option is enabled
      if (docxDocumentInstance.addSpacingAfterTable) {
        const emptyParagraphFragment = await xmlBuilder.buildParagraph(null, {});
        xmlFragment.import(emptyParagraphFragment);
      }
      // eslint-disable-next-line no-continue
      continue;
    }

    if (
      isVText(tempVNodeObject.node) ||
      (isVNode(tempVNodeObject.node) && !['ul', 'ol', 'li'].includes(tempVNodeObject.node.tagName))
    ) {
      // `isContinuation` tells buildParagraph whether to draw the bullet/number
      // marker. The first paragraph inside an <li> gets the numbering element;
      // any subsequent block elements in that same <li> (issue #145) are
      // continuation paragraphs — same indentation, no marker. `indentLevel`
      // carries the nesting depth so the continuation lines up under the bullet
      // rather than sliding back to the margin.
      const itemMarkerAttributes = tempVNodeObject.checklist
        ? {
            checklist: {
              level: tempVNodeObject.level,
              ...(tempVNodeObject.checklistItem || { checked: false, strike: false }),
            },
          }
        : {
            numbering: {
              levelId: tempVNodeObject.level,
              numberingId: tempVNodeObject.numberingId,
            },
          };
      const paragraphFragment = await xmlBuilder.buildParagraph(
        tempVNodeObject.node,
        {
          ...itemMarkerAttributes,
          isContinuation: tempVNodeObject.isContinuation || false,
          indentLevel: tempVNodeObject.indentLevel,
        },
        docxDocumentInstance
      );

      xmlFragment.import(paragraphFragment);
    }

    if (
      tempVNodeObject.node.children &&
      tempVNodeObject.node.children.length &&
      ['ul', 'ol', 'li'].includes(tempVNodeObject.node.tagName)
    ) {
      const tempVNodeObjects = tempVNodeObject.node.children.reduce((accumulator, childVNode) => {
        if (['ul', 'ol'].includes(childVNode.tagName)) {
          accumulator.push({
            node: childVNode,
            level: tempVNodeObject.level + 1,
            type: childVNode.tagName,
            ...allocateListNumbering({
              docxDocumentInstance,
              listNode: childVNode,
              level: tempVNodeObject.level + 1,
              parentOutline: tempVNodeObject.outline,
            }),
          });
        } else {
          // eslint-disable-next-line no-lonely-if
          if (
            accumulator.length > 0 &&
            isVNode(accumulator[accumulator.length - 1].node) &&
            accumulator[accumulator.length - 1].node.tagName.toLowerCase() === 'p' &&
            // Don't merge list items - they need to be processed independently (issue #145)
            !(isVNode(childVNode) && childVNode.tagName.toLowerCase() === 'li')
          ) {
            accumulator[accumulator.length - 1].node.children.push(childVNode);
          } else {
            const properties = {
              attributes: {
                ...(parentVNodeProperties?.attributes || {}),
                ...(childVNode?.properties?.attributes || {}),
              },
              style: {
                ...(inheritedStyle || {}),
                ...(childVNode?.properties?.style || {}),
              },
            };

            // Issue #145 — multi-paragraph list items, with document order preserved.
            //
            // We walk the <li>'s children once via classifyListItemChildren()
            // and emit accumulator entries in the SAME source order:
            //   - The first piece of renderable content (block or inline run)
            //     carries the bullet/number; everything after it is a
            //     continuation paragraph (indented, no marker).
            //   - Nested <ul>/<ol> get queued at level+1 with a fresh numberingId.
            //   - Loose text / inline elements are folded into a single
            //     wrapper paragraph so adjacent inline runs stay together.
            //
            // Preserving the original order matters because:
            //   * a structure like <li>Black tea<ol>...</ol></li> must render
            //     "Black tea" BEFORE the nested list items;
            //   * createNumbering() is order-sensitive — running it for
            //     sublists at the wrong point reshuffles numId values and
            //     can drop styling on the surrounding list.
            if (isVNode(childVNode) && childVNode.tagName.toLowerCase() === 'li') {
              const items = classifyListItemChildren(childVNode);
              const checklistFields = tempVNodeObject.checklist
                ? { checklist: true, checklistItem: getChecklistItemState(childVNode) }
                : {};

              let firstContentEmitted = false;
              let inlineShell = null;
              const flushInlineShell = () => {
                if (inlineShell) {
                  accumulator.push({
                    node: inlineShell,
                    level: tempVNodeObject.level,
                    type: tempVNodeObject.type,
                    numberingId: firstContentEmitted ? null : tempVNodeObject.numberingId,
                    isContinuation: firstContentEmitted,
                    indentLevel: tempVNodeObject.level,
                    ...checklistFields,
                  });
                  firstContentEmitted = true;
                  inlineShell = null;
                }
              };

              items.forEach((item) => {
                if (item.kind === 'block') {
                  flushInlineShell();
                  const blockNode = item.node;
                  blockNode.properties = {
                    attributes: {
                      ...properties.attributes,
                      ...(blockNode?.properties?.attributes || {}),
                    },
                    style: {
                      ...properties.style,
                      ...(blockNode?.properties?.style || {}),
                    },
                    ...blockNode.properties,
                  };
                  accumulator.push({
                    node: blockNode,
                    level: tempVNodeObject.level,
                    type: tempVNodeObject.type,
                    numberingId: firstContentEmitted ? null : tempVNodeObject.numberingId,
                    isContinuation: firstContentEmitted,
                    indentLevel: tempVNodeObject.level,
                    ...checklistFields,
                  });
                  firstContentEmitted = true;
                } else if (item.kind === 'sublist') {
                  flushInlineShell();
                  // numberingId is left null so createNumbering() fires when
                  // the sublist is popped (see lazy-allocate branch at top of
                  // the loop). Allocating eagerly here broke depth-first
                  // ordering — sibling lis' direct sublists would consume
                  // numIds before any descended into nested lists.
                  accumulator.push({
                    node: item.node,
                    level: tempVNodeObject.level + 1,
                    type: item.node.tagName,
                    numberingId: null,
                    parentOutline: tempVNodeObject.outline,
                  });
                } else {
                  // inline / text — accumulate into a shared wrapper paragraph.
                  // Shallow clone of the <li>: only tagName + a fresh empty
                  // children array are kept; properties are rebuilt below.
                  // cloneDeep here was walking the entire li subtree just to
                  // throw the cloned descendants away.
                  if (!inlineShell) {
                    inlineShell = {
                      ...childVNode,
                      children: [],
                      properties: { ...properties, ...childVNode.properties },
                    };
                  }
                  inlineShell.children.push(item.node);
                }
              });

              flushInlineShell();
            } else {
              // Not an <li> tag: use original processing logic
              const paragraphVNode = new VNode(
                'p',
                // The first child's styles are not for those after it, which are added below. 1.23.3
                // gave them to the whole item.
                docxDocumentInstance.browserLayout && tempVNodeObject.node.children.length > 1
                  ? { ...properties, style: { ...inheritedStyle } }
                  : properties,
                isVText(childVNode) || isVNode(childVNode) ? [childVNode] : []
              );

              childVNode.properties = { ...cloneDeep(properties), ...childVNode.properties };

              const generatedNode = isVNode(childVNode)
                ? childVNode.tagName.toLowerCase() !== 'p'
                  ? paragraphVNode
                  : childVNode
                : paragraphVNode;

              // Carry the list-item context of the wrapper (e.g. an inline run
              // that follows a block inside the same <li> is a continuation).
              accumulator.push({
                node: generatedNode,
                level: tempVNodeObject.level,
                type: tempVNodeObject.type,
                numberingId: tempVNodeObject.numberingId,
                isContinuation: tempVNodeObject.isContinuation || false,
                indentLevel: tempVNodeObject.indentLevel,
                checklist: tempVNodeObject.checklist,
                checklistItem: tempVNodeObject.checklistItem,
              });
            }
          }
        }

        return accumulator;
      }, []);
      vNodeObjects = tempVNodeObjects.concat(vNodeObjects);
    }
  }

  return listElements;
};

// A container's children, with its inheritable styles cascaded onto them (issue #268). Bare text
// has no style of its own, so it is wrapped in a <p> that carries the inherited ones.
const inheritContainerStyles = ({ vNode, docxDocumentInstance }) => {
  if (
    !docxDocumentInstance.browserLayout ||
    !pickInheritedStyles(vNode.properties && vNode.properties.style)
  ) {
    return vNode.children;
  }
  const children = vNode.children.map((child) =>
    isVText(child) ? new VNode('p', { style: {} }, [child]) : child
  );
  xmlBuilder.cascadeStyles({ parentVNode: vNode, childVNodes: children, docxDocumentInstance });
  return children;
};

// A table normally gets a blank paragraph after it, because two tables in a
// row otherwise merge into one in Word. A layout table — a header band, a
// signature block — wants to sit flush against what follows, so it can turn
// that paragraph off for itself without the caller having to switch it off for
// every table in the document.
const tableSuppressesSpacingAfter = ({ vNode, docxDocumentInstance }) => {
  // A browserLayout feature: 1.23.3 put the paragraph after every table.
  if (!(docxDocumentInstance && docxDocumentInstance.browserLayout)) return false;
  const tableAttributes = (vNode && vNode.properties && vNode.properties.attributes) || {};
  const suppress = tableAttributes['data-no-spacing-after'];

  return suppress !== undefined && String(suppress).trim().toLowerCase() !== 'false';
};

/**
 * The paragraph that ends a section: a 1pt mark carrying the section's page —
 * its size, orientation and margins — starting the next section on a new
 * page. Its header and footer are written in once they exist
 * (DocxDocument.generateDocumentXML).
 */
const buildSectionBreak = ({ section, index, lineNumber }) => {
  const { width, height, orientation, margins } = section;
  const paragraph = fragment({ namespaceAlias: { w: namespaces.w } });
  const paragraphProperties = paragraph.ele('@w', 'p').ele('@w', 'pPr');
  paragraphProperties
    .ele('@w', 'spacing')
    .att('@w', 'before', '0')
    .att('@w', 'after', '0')
    .att('@w', 'line', '20')
    .att('@w', 'lineRule', 'exact');
  paragraphProperties.ele('@w', 'rPr').ele('@w', 'sz').att('@w', 'val', '2');
  const sectionProperties = paragraphProperties.ele('@w', 'sectPr');
  sectionProperties.ele('@w', 'tdxSectionReferences').att('@w', 'val', String(index));
  sectionProperties.ele('@w', 'type').att('@w', 'val', 'nextPage');
  sectionProperties
    .ele('@w', 'pgSz')
    .att('@w', 'w', String(Math.round(width)))
    .att('@w', 'h', String(Math.round(height)))
    .att('@w', 'orient', orientation);
  const pageMargins = sectionProperties.ele('@w', 'pgMar');
  ['top', 'right', 'bottom', 'left', 'header', 'footer', 'gutter'].forEach((side) => {
    pageMargins.att('@w', side, String(Math.round(margins[side] || 0)));
  });
  // Line numbering runs through the document, so each break carries it as the body does.
  if (lineNumber) {
    sectionProperties
      .ele('@w', 'lnNumType')
      .att('@w', 'countBy', lineNumber.countBy)
      .att('@w', 'start', lineNumber.start)
      .att('@w', 'restart', lineNumber.restart);
  }
  // Whether its first page differs (titlePg), which follows the page's setup.
  sectionProperties.ele('@w', 'tdxSectionTitlePage').att('@w', 'val', String(index));
  return paragraph;
};

async function findXMLEquivalent(docxDocumentInstance, vNode, xmlFragment, imageOptions = null) {
  // A <math> outside of any paragraph (typically display="block") gets its own paragraph.
  if (isEquation(vNode, docxDocumentInstance)) {
    xmlFragment.import(await xmlBuilder.buildParagraph(vNode, {}, docxDocumentInstance));
    return;
  }

  // Use default options if not provided
  if (!imageOptions) {
    imageOptions = docxDocumentInstance.imageProcessing || defaultDocumentOptions.imageProcessing;
  }
  if (vNode.tagName === 'div') {
    const divAttributes = vNode.properties.attributes || {};

    // One of the document's sections (options.sections): its content laid out
    // in its own text box, then the break that sets its pages up.
    // Only the body has sections: in a header or footer part the div is a plain div.
    const sectionIndex = divAttributes['data-docx-section'];
    const renderingBody = docxDocumentInstance.relationshipFilename === documentFileName;
    const section =
      renderingBody && sectionIndex !== undefined && Array.isArray(docxDocumentInstance.sections)
        ? docxDocumentInstance.sections[Number(sectionIndex)]
        : undefined;
    if (section) {
      const { availableDocumentSpace, availableDocumentHeight } = docxDocumentInstance;
      // eslint-disable-next-line no-param-reassign
      docxDocumentInstance.availableDocumentSpace = section.availableDocumentSpace;
      // eslint-disable-next-line no-param-reassign
      docxDocumentInstance.availableDocumentHeight = section.availableDocumentHeight;
      try {
        if (vNodeHasChildren(vNode)) {
          const children = inheritContainerStyles({ vNode, docxDocumentInstance });
          // eslint-disable-next-line no-plusplus
          for (let index = 0; index < children.length; index++) {
            // eslint-disable-next-line no-use-before-define
            await convertVTreeToXML(
              docxDocumentInstance,
              children[index],
              xmlFragment,
              imageOptions
            );
          }
        }
      } finally {
        // eslint-disable-next-line no-param-reassign
        docxDocumentInstance.availableDocumentSpace = availableDocumentSpace;
        // eslint-disable-next-line no-param-reassign
        docxDocumentInstance.availableDocumentHeight = availableDocumentHeight;
      }
      xmlFragment.import(
        buildSectionBreak({
          section,
          index: Number(sectionIndex),
          lineNumber: docxDocumentInstance.lineNumber,
        })
      );
      return;
    }

    // Legacy backward compat: <div class="page-break"> — keep existing behavior exactly
    if (divAttributes.class === 'page-break') {
      const paragraphFragment = fragment({ namespaceAlias: { w: namespaces.w } })
        .ele('@w', 'p')
        .ele('@w', 'r')
        .ele('@w', 'br')
        .att('@w', 'type', 'page')
        .up()
        .up()
        .up();
      xmlFragment.import(paragraphFragment);
      return;
    }

    const style = vNode.properties.style || {};
    const hasBreakBefore = style['page-break-before'] === 'always';
    // Accept any truthy value for backward compatibility
    const hasBreakAfter = !!style['page-break-after'];

    if (hasBreakBefore || hasBreakAfter) {
      // page-break-before: insert empty paragraph with <w:pageBreakBefore/>
      if (hasBreakBefore) {
        const pbFragment = fragment({ namespaceAlias: { w: namespaces.w } })
          .ele('@w', 'p')
          .ele('@w', 'pPr')
          .ele('@w', 'pageBreakBefore')
          .up()
          .up()
          .up();
        xmlFragment.import(pbFragment);
      }

      // Process children normally (no content loss)
      if (vNodeHasChildren(vNode)) {
        const children = inheritContainerStyles({ vNode, docxDocumentInstance });
        // eslint-disable-next-line no-plusplus
        for (let index = 0; index < children.length; index++) {
          const childVNode = children[index];
          // eslint-disable-next-line no-use-before-define
          await convertVTreeToXML(docxDocumentInstance, childVNode, xmlFragment, imageOptions);
        }
      }

      // page-break-after: append empty paragraph with break run
      if (hasBreakAfter) {
        const paFragment = fragment({ namespaceAlias: { w: namespaces.w } })
          .ele('@w', 'p')
          .ele('@w', 'r')
          .ele('@w', 'br')
          .att('@w', 'type', 'page')
          .up()
          .up()
          .up();
        xmlFragment.import(paFragment);
      }

      return;
    }
  }

  switch (vNode.tagName) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      const headingFragment = await xmlBuilder.buildParagraph(
        vNode,
        {
          paragraphStyle: `Heading${vNode.tagName[1]}`,
        },
        docxDocumentInstance
      );
      xmlFragment.import(headingFragment);
      return;
    case 'span':
    case 'strong':
    case 'b':
    case 'em':
    case 'i':
    case 'u':
    case 'ins':
    case 'strike':
    case 'del':
    case 's':
    case 'sub':
    case 'sup':
    case 'mark':
    case 'p':
    case 'a':
    case 'blockquote':
    case 'code':
    case 'pre':
      const paragraphFragment = await xmlBuilder.buildParagraph(vNode, {}, docxDocumentInstance);
      xmlFragment.import(paragraphFragment);
      return;
    case 'figure':
      if (vNodeHasChildren(vNode)) {
        const children = inheritContainerStyles({ vNode, docxDocumentInstance });
        // eslint-disable-next-line no-plusplus
        for (let index = 0; index < children.length; index++) {
          const childVNode = children[index];
          if (isEquation(childVNode, docxDocumentInstance)) {
            await findXMLEquivalent(docxDocumentInstance, childVNode, xmlFragment, imageOptions);
          } else if (childVNode.tagName === 'table') {
            const tableFragment = await xmlBuilder.buildTable(
              childVNode,
              {
                maximumWidth: docxDocumentInstance.availableDocumentSpace,
                rowCantSplit: docxDocumentInstance.tableRowCantSplit,
              },
              docxDocumentInstance
            );
            xmlFragment.import(tableFragment);
            // Adding empty paragraph for space after table only if the option is enabled
            if (
              docxDocumentInstance.addSpacingAfterTable &&
              !tableSuppressesSpacingAfter({ vNode: childVNode, docxDocumentInstance })
            ) {
              const emptyParagraphFragment = await xmlBuilder.buildParagraph(null, {});
              xmlFragment.import(emptyParagraphFragment);
            }
          } else if (childVNode.tagName === 'img') {
            const imageFragment = await buildImage(
              docxDocumentInstance,
              childVNode,
              null,
              imageOptions
            );
            if (imageFragment) {
              // Add lineRule attribute for consistency
              // Direct image processing includes this attribute, but HTML image processing was missing it
              // This ensures both processing paths generate identical XML structure
              addLineRuleToImageFragment(imageFragment);
              xmlFragment.import(imageFragment);
            } else {
              // eslint-disable-next-line no-console
              console.log(
                `[DEBUG] findXMLEquivalent: buildImage returned null/undefined in figure`
              );
            }
          }
        }
      }
      return;
    case 'table':
      const tableFragment = await xmlBuilder.buildTable(
        vNode,
        {
          maximumWidth: docxDocumentInstance.availableDocumentSpace,
          rowCantSplit: docxDocumentInstance.tableRowCantSplit,
        },
        docxDocumentInstance
      );
      xmlFragment.import(tableFragment);
      // Adding empty paragraph for space after table only if the option is enabled
      if (
        docxDocumentInstance.addSpacingAfterTable &&
        !tableSuppressesSpacingAfter({ vNode, docxDocumentInstance })
      ) {
        const emptyParagraphFragment = await xmlBuilder.buildParagraph(null, {});
        xmlFragment.import(emptyParagraphFragment);
      }
      return;
    case 'ol':
    case 'ul':
      await buildList({ vNode, docxDocumentInstance, xmlFragment });
      return;
    case 'img':
      const imageFragment = await buildImage(docxDocumentInstance, vNode, null, imageOptions);
      if (imageFragment) {
        // Add lineRule attribute for consistency
        // Direct image processing includes this attribute, but HTML image processing was missing it
        // This ensures both processing paths generate identical XML structure
        addLineRuleToImageFragment(imageFragment);
        xmlFragment.import(imageFragment);
      } else {
        // eslint-disable-next-line no-console
        console.log(`[DEBUG] findXMLEquivalent: buildImage returned null/undefined`);
      }
      return;
    case 'svg':
      const svgFragment = await buildSVGElement(docxDocumentInstance, vNode, null, imageOptions);
      if (svgFragment) {
        // Add lineRule attribute for consistency
        addLineRuleToImageFragment(svgFragment);
        xmlFragment.import(svgFragment);
      } else {
        // eslint-disable-next-line no-console
        console.log(`[DEBUG] findXMLEquivalent: buildSVGElement returned null/undefined`);
      }
      return;
    case 'br':
      const linebreakFragment = await xmlBuilder.buildParagraph(null, {});
      xmlFragment.import(linebreakFragment);
      return;
    case 'hr': {
      // Without browserLayout an <hr> draws nothing, as in 1.23.3.
      if (docxDocumentInstance.browserLayout && vNode.properties?.style?.display !== 'none') {
        xmlFragment.import(await xmlBuilder.buildParagraph(vNode, {}, docxDocumentInstance));
      }
      return;
    }
    case 'head':
      return;
  }
  if (vNodeHasChildren(vNode)) {
    const children = inheritContainerStyles({ vNode, docxDocumentInstance });
    // eslint-disable-next-line no-plusplus
    for (let index = 0; index < children.length; index++) {
      const childVNode = children[index];
      // eslint-disable-next-line no-use-before-define
      await convertVTreeToXML(docxDocumentInstance, childVNode, xmlFragment, imageOptions);
    }
  }
}

// eslint-disable-next-line eslint-js/consistent-return
export async function convertVTreeToXML(
  docxDocumentInstance,
  vTree,
  xmlFragment,
  imageOptions = null
) {
  // Use default options if not provided
  if (!imageOptions) {
    imageOptions = docxDocumentInstance.imageProcessing || defaultDocumentOptions.imageProcessing;
  }
  if (!vTree) {
    // eslint-disable-next-line no-useless-return
    return '';
  }
  if (Array.isArray(vTree) && vTree.length) {
    // eslint-disable-next-line no-plusplus
    for (let index = 0; index < vTree.length; index++) {
      const vNode = vTree[index];
      await convertVTreeToXML(docxDocumentInstance, vNode, xmlFragment, imageOptions);
    }
  } else if (isVNode(vTree)) {
    await findXMLEquivalent(docxDocumentInstance, vTree, xmlFragment, imageOptions);
  } else if (isVText(vTree)) {
    const paragraphFragment = await xmlBuilder.buildParagraph(vTree, {}, docxDocumentInstance);
    xmlFragment.import(paragraphFragment);
  }
  return xmlFragment;
}

/**
 * Renders a DOCX document by converting HTML to XML and applying inherited properties
 * @param {Object} docxDocumentInstance - The document instance containing HTML string and metadata
 * @param {Object} properties - Style properties to inherit from parent elements (e.g., text-align, color, etc.)
 *                              These properties are applied to all child elements but can be overridden by explicit styles
 * @returns {Promise<Object>} XML fragment representing the rendered document content
 */
async function renderDocumentFile(docxDocumentInstance, properties = {}) {
  // Get image processing options from document instance with centralized defaults
  const imageOptions =
    docxDocumentInstance.imageProcessing || defaultDocumentOptions.imageProcessing;

  // Initialize per-document LRU image cache and retry stats for isolation
  // LRU cache prevents OOM by limiting total memory usage and evicting least recently used items
  if (!docxDocumentInstance._imageCache) {
    const maxCacheSize =
      imageOptions.maxCacheSize || defaultDocumentOptions.imageProcessing.maxCacheSize;
    const maxCacheEntries =
      imageOptions.maxCacheEntries || defaultDocumentOptions.imageProcessing.maxCacheEntries;

    docxDocumentInstance._imageCache = new LRUCache({
      max: maxCacheEntries, // Max number of unique images
      maxSize: maxCacheSize, // Max total size in bytes
      sizeCalculation: (value) => {
        if (!value || value === 'FAILED') return 1; // Minimum size for failed entries
        // Calculate approximate byte size of base64 string
        // Base64 encoding is ~4/3 of original size, so decoded size is ~3/4
        return Math.ceil((value.length * 3) / 4);
      },
    });

    docxDocumentInstance._retryStats = {
      totalAttempts: 0,
      successAfterRetry: 0,
      finalFailures: 0,
    };

    if (imageOptions.verboseLogging) {
      // eslint-disable-next-line no-console
      console.log(
        `[CACHE] Initialized LRU cache: ${maxCacheEntries} entries, ${Math.round(
          maxCacheSize / 1024 / 1024
        )}MB max`
      );
    }
  }

  xmlBuilder.resetSpanAllowance(docxDocumentInstance);
  const vTree = convertHTML(docxDocumentInstance.parserOptions, docxDocumentInstance.htmlString);

  if (!vTree) {
    throw new Error('Failed to convert HTML to VDOM tree. No VTree generated.');
  }

  if (Array.isArray(vTree)) {
    // Apply inherited properties from parent elements to child elements
    // Properties object contains CSS-style properties that should be inherited (e.g., alignment, fonts)
    // This enables proper formatting when content is injected into existing document structure
    vTree.forEach((child) => {
      // Validate properties object and ensure child.properties.style exists
      if (properties && typeof properties === 'object' && child.properties) {
        // Initialize style object if it doesn't exist
        if (!child.properties.style) {
          child.properties.style = {};
        }
        // Merge inherited properties with explicit child properties (child properties take precedence)
        child.properties.style = { ...properties, ...child.properties.style };
      }
    });
  } else if (properties && typeof properties === 'object' && vTree.properties) {
    // Handle single VTree node (not an array)
    if (!vTree.properties.style) {
      vTree.properties.style = {};
    }
    vTree.properties.style = { ...properties, ...vTree.properties.style };
  }

  const xmlFragment = fragment({ namespaceAlias: { w: namespaces.w } });

  const populatedXmlFragment = await convertVTreeToXML(
    docxDocumentInstance,
    vTree,
    xmlFragment,
    imageOptions
  );

  // Log cache statistics at the end of document generation
  const cacheStats = getImageCacheStats(docxDocumentInstance);
  if (
    (cacheStats.size > 0 || cacheStats.retryStats.totalAttempts > 0) &&
    imageOptions.verboseLogging
  ) {
    // eslint-disable-next-line no-console
    console.log(`[CACHE] Image processing statistics:`, {
      totalImages: cacheStats.size,
      successful: cacheStats.successCount,
      failed: cacheStats.failureCount,
      cacheHitRatio:
        cacheStats.size > 1 ? 'Cache prevented duplicate downloads' : 'No duplicates found',
      retries: {
        totalAttempts: cacheStats.retryStats.totalAttempts,
        successAfterRetry: cacheStats.retryStats.successAfterRetry,
        finalFailures: cacheStats.retryStats.finalFailures,
      },
    });
  }

  return populatedXmlFragment;
}

export default renderDocumentFile;
