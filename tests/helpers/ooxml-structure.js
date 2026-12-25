import JSZip from 'jszip';
import { SaxesParser } from 'saxes';
import { PREFIXES } from './canonical-docx';

/**
 * Structural checks on a DOCX package: what Word needs to open it without a repair prompt and what
 * it silently drops otherwise. Parsed with saxes, not xmlbuilder2: xmlbuilder2 writes these parts and
 * reads back a bare `&` or an undeclared prefix without complaint.
 *
 * - every XML part is well formed, with every prefix declared;
 * - children come in the order ECMA-376 gives them, none unexpected, none repeated;
 * - run content (`w:t`, `w:br`, `w:drawing`...) only inside `w:r`;
 * - one `w:tblGrid` per table, every cell ending in a paragraph;
 * - ids, measures, colours and keywords hold values of their type;
 * - drawing ids are unique in a part, relationships resolve, every part has a content type.
 *
 * Each violation is `{ rule, detail }`. The rule (`order w:tblPr > w:jc`) is stable, so a known
 * violation can be declared by it (see ../fixtures/production-guard/known-violations.js).
 */

const W_BORDER_SIDES = ['top', 'left', 'start', 'bottom', 'right', 'end', 'insideH', 'insideV'];
const words = (text) => text.trim().split(/\s+/);
const prefixed = ({ prefix, names }) =>
  names
    .map((name) => (name.includes('|') ? name.split('|') : [name]))
    .map((slot) => slot.map((name) => (name.includes(':') ? name : `${prefix}:${name}`)));

// Element name to its children in schema order. `a|b` share one slot; a slot ending in `*` repeats.
const SEQUENCES = Object.fromEntries(
  Object.entries({
    'w:document': 'body',
    'w:body': 'p|tbl* sectPr',
    'w:hdr': 'p|tbl*',
    'w:ftr': 'p|tbl*',
    'w:tbl': 'tblPr tblGrid tr*',
    'w:tr': 'trPr tc*',
    'w:tc': 'tcPr p|tbl*',
    'w:p': 'pPr r|hyperlink|fldSimple|m:oMath|m:oMathPara*',
    'w:hyperlink': 'r|m:oMath|m:oMathPara*',
    'w:fldSimple': 'r*',
    'w:r': 'rPr t|br|tab|drawing|fldChar|instrText*',
    'w:rPr': `rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint
      noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr
      shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath`,
    'w:pPr': `pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers
      pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE
      autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents
      suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr
      sectPr pPrChange`,
    'w:numPr': 'ilvl numId',
    'w:tabs': 'tab*',
    'w:pBdr': 'top left bottom right between bar',
    'w:tblPr': `tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc
      tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook`,
    'w:tblGrid': 'gridCol*',
    'w:tblBorders': 'top left|start bottom right|end insideH insideV',
    'w:tblCellMar': 'top left|start bottom right|end',
    'w:trPr': 'trHeight|cantSplit|tblHeader*',
    'w:tcPr': `cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText
      vAlign hideMark`,
    'w:tcBorders': 'top left|start bottom right|end insideH insideV tl2br tr2bl',
    'w:tcMar': 'top left|start bottom right|end',
    'w:sectPr': `headerReference|footerReference* footnotePr endnotePr type pgSz pgMar paperSrc
      pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter
      docGrid`,
    'w:numbering': 'abstractNum* num*',
    'w:abstractNum': 'nsid multiLevelType tmpl name styleLink numStyleLink lvl*',
    'w:lvl':
      'start numFmt lvlRestart pStyle isLgl suff lvlText lvlPicBulletId legacy lvlJc pPr rPr',
    'w:num': 'abstractNumId lvlOverride*',
    'w:styles': 'docDefaults latentStyles style*',
    'w:style': `name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed
      qFormat locked personal personalCompose personalReply rsid pPr rPr tblPr trPr tcPr tblStylePr*`,
    'w:fonts': 'font*',
    'w:font': 'altName panose1 charset family notTrueType pitch sig',
    'w:drawing': 'wp:inline|wp:anchor',
    'wp:inline': 'extent effectExtent docPr cNvGraphicFramePr a:graphic',
    'wp:anchor': `simplePos positionH positionV extent effectExtent
      wrapNone|wrapSquare|wrapTight|wrapThrough|wrapTopAndBottom docPr cNvGraphicFramePr a:graphic`,
    'a:graphic': 'graphicData',
    'a:graphicData': 'pic:pic|wps:wsp',
    'pic:pic': 'nvPicPr blipFill spPr',
    'pic:nvPicPr': 'cNvPr cNvPicPr',
    'pic:blipFill': 'a:blip a:srcRect a:stretch',
    'pic:spPr': 'a:xfrm a:prstGeom a:noFill|a:solidFill a:ln',
    'wps:wsp': 'cNvPr cNvSpPr spPr style txbx bodyPr',
    'wps:spPr': 'a:xfrm a:prstGeom a:noFill|a:solidFill a:ln',
    'a:xfrm': 'off ext',
    'a:ln':
      'noFill|solidFill|gradFill|pattFill prstDash|custDash round|bevel|miter headEnd tailEnd',
  }).map(([element, children]) => {
    const names = words(children);
    return [
      element,
      {
        slots: prefixed({
          prefix: element.split(':')[0],
          names: names.map((name) => name.replace(/\*$/, '')),
        }),
        repeats: names.map((name) => name.endsWith('*')),
      },
    ];
  })
);

const UNSIGNED = /^\d+$/;
const POSITIVE = /^[1-9]\d*$/;
const INTEGER = /^-?\d+$/;
const HEX_COLOR = /^(auto|[0-9A-Fa-f]{6})$/;
const RELATIONSHIP_ID = /^rId[1-9]\d*$/;
const oneOf = (text) => new RegExp(`^(${words(text).join('|')})$`);
const BORDER_STYLE =
  oneOf(`nil none single thick double dotted dashed dotDash dotDotDash triple wave
  doubleWave dashSmallGap threeDEmboss threeDEngrave outset inset`);

// `element@attribute` to what its value must look like.
const VALUES = {
  'w:sz@w:val': POSITIVE,
  'w:szCs@w:val': POSITIVE,
  'w:gridCol@w:w': UNSIGNED,
  'w:tblW@w:w': UNSIGNED,
  'w:tcW@w:w': UNSIGNED,
  'w:tblInd@w:w': INTEGER,
  'w:tblCellSpacing@w:w': UNSIGNED,
  'w:gridSpan@w:val': POSITIVE,
  'w:trHeight@w:val': UNSIGNED,
  'w:ind@w:left': INTEGER,
  'w:ind@w:right': INTEGER,
  'w:ind@w:hanging': UNSIGNED,
  'w:spacing@w:before': UNSIGNED,
  'w:spacing@w:after': UNSIGNED,
  'w:spacing@w:line': INTEGER,
  'w:spacing@w:lineRule': oneOf('auto exact atLeast'),
  'w:pgSz@w:w': POSITIVE,
  'w:pgSz@w:h': POSITIVE,
  'w:pgSz@w:orient': oneOf('portrait landscape'),
  'w:pgMar@w:top': INTEGER,
  'w:pgMar@w:bottom': INTEGER,
  'w:pgMar@w:left': UNSIGNED,
  'w:pgMar@w:right': UNSIGNED,
  'w:pgMar@w:header': UNSIGNED,
  'w:pgMar@w:footer': UNSIGNED,
  'w:pgMar@w:gutter': UNSIGNED,
  'w:lnNumType@w:countBy': UNSIGNED,
  'w:lnNumType@w:start': UNSIGNED,
  'w:lnNumType@w:restart': oneOf('newPage newSection continuous'),
  'w:ilvl@w:val': /^[0-8]$/,
  'w:numId@w:val': UNSIGNED,
  'w:abstractNumId@w:val': UNSIGNED,
  'w:start@w:val': UNSIGNED,
  'w:tab@w:pos': INTEGER,
  'w:outlineLvl@w:val': /^\d$/,
  'w:numFmt@w:val': oneOf(
    'decimal decimalZero upperRoman lowerRoman upperLetter lowerLetter bullet none'
  ),
  'w:color@w:val': HEX_COLOR,
  'w:shd@w:fill': HEX_COLOR,
  'w:u@w:color': HEX_COLOR,
  'w:u@w:val': oneOf('single words double thick dotted dash dotDash dotDotDash wave none'),
  'w:highlight@w:val': oneOf(`black blue cyan green magenta red yellow white darkBlue darkCyan
    darkGreen darkMagenta darkRed darkYellow darkGray lightGray none`),
  'w:vertAlign@w:val': oneOf('baseline superscript subscript'),
  'w:jc@w:val': oneOf('left center right both start end distribute'),
  'w:vAlign@w:val': oneOf('top center both bottom'),
  'w:vMerge@w:val': oneOf('restart continue'),
  'w:br@w:type': oneOf('page column textWrapping'),
  'w:headerReference@r:id': RELATIONSHIP_ID,
  'w:footerReference@r:id': RELATIONSHIP_ID,
  'w:headerReference@w:type': oneOf('default first even'),
  'w:footerReference@w:type': oneOf('default first even'),
  'w:hyperlink@r:id': RELATIONSHIP_ID,
  'a:blip@r:embed': RELATIONSHIP_ID,
  'wp:extent@cx': UNSIGNED,
  'wp:extent@cy': UNSIGNED,
  'wp:docPr@id': POSITIVE,
  'pic:cNvPr@id': POSITIVE,
  'a:ext@cx': UNSIGNED,
  'a:ext@cy': UNSIGNED,
  'a:srgbClr@val': /^[0-9A-Fa-f]{6}$/,
  'a:ln@w': UNSIGNED,
};
const BORDER_VALUES = {
  'w:val': BORDER_STYLE,
  'w:sz': UNSIGNED,
  'w:space': UNSIGNED,
  'w:color': HEX_COLOR,
};
const BORDER_PARENTS = new Set(['w:pBdr', 'w:tblBorders', 'w:tcBorders']);
const BORDER_NAMES = new Set(W_BORDER_SIDES.map((side) => `w:${side}`));

const nameOf = ({ uri, local }) => {
  if (!uri) return local;
  const prefix = PREFIXES[uri];
  return prefix ? `${prefix}:${local}` : `{${uri}}${local}`;
};

/**
 * An XML document as plain nodes: `{ name, attributes, children, text }`, names under their usual
 * prefix whatever the document called it.
 * @param {string} xml The document.
 * @returns {object} The root node.
 * @throws {Error} When the document is not well formed or uses an undeclared prefix.
 */
export const parseStrict = (xml) => {
  const top = { name: '', attributes: {}, children: [], text: '' };
  const open = [top];
  const parser = new SaxesParser({ xmlns: true });
  parser.on('error', (error) => {
    throw error;
  });
  parser.on('opentag', (tag) => {
    const node = {
      name: nameOf(tag),
      attributes: Object.fromEntries(
        Object.values(tag.attributes)
          .filter(({ prefix, name }) => prefix !== 'xmlns' && name !== 'xmlns')
          .map((attribute) => [nameOf(attribute), attribute.value])
      ),
      children: [],
      text: '',
    };
    open.at(-1).children.push(node);
    open.push(node);
  });
  parser.on('text', (text) => {
    open.at(-1).text += text;
  });
  parser.on('closetag', () => {
    open.pop();
  });
  parser.write(xml).close();
  return top.children[0];
};

/**
 * Every descendant of a node with a given name, in document order.
 * @param {object} node Where to look.
 * @param {string} name The name, such as `w:tbl`.
 * @returns {object[]} The nodes.
 */
export const descendants = (node, name) =>
  node.children.flatMap((child) => [
    ...(child.name === name ? [child] : []),
    ...descendants(child, name),
  ]);

const orderViolations = (node) => {
  const sequence = SEQUENCES[node.name];
  if (!sequence) return [];
  let last = -1;
  return node.children.flatMap((child) => {
    const slot = sequence.slots.findIndex((names) => names.includes(child.name));
    if (slot === -1) return [`unexpected ${node.name} > ${child.name}`];
    if (slot < last) return [`order ${node.name} > ${child.name}`];
    if (slot === last && !sequence.repeats[slot]) return [`repeated ${node.name} > ${child.name}`];
    last = slot;
    return [];
  });
};

const valueRulesOf = (node, parent) => {
  if (BORDER_PARENTS.has(parent) && BORDER_NAMES.has(node.name)) return BORDER_VALUES;
  return Object.fromEntries(
    Object.keys(node.attributes)
      .map((attribute) => [attribute, VALUES[`${node.name}@${attribute}`]])
      .filter(([, pattern]) => pattern)
  );
};

const valueViolations = (node, parent) =>
  Object.entries(valueRulesOf(node, parent))
    .filter(([attribute, pattern]) => !pattern.test(node.attributes[attribute] ?? 'missing'))
    .map(([attribute]) => ({
      rule: `value ${BORDER_NAMES.has(node.name) ? parent : node.name}@${attribute}`,
      found: node.attributes[attribute],
    }));

const contentViolations = (node) => {
  if (node.name === 'w:tbl' && !node.children.some(({ name }) => name === 'w:tblGrid')) {
    return ['missing w:tbl > w:tblGrid'];
  }
  if (node.name === 'w:tbl' && !node.children.some(({ name }) => name === 'w:tr')) {
    return ['missing w:tbl > w:tr'];
  }
  if (node.name === 'w:tr' && !node.children.some(({ name }) => name === 'w:tc')) {
    return ['missing w:tr > w:tc'];
  }
  if (node.name === 'w:tc' && node.children.at(-1)?.name !== 'w:p') {
    return ['w:tc does not end in w:p'];
  }
  return [];
};

const nodeViolations = ({ node, parent, path }) => {
  const here = `${path}/${node.name}`;
  return [
    ...[...orderViolations(node), ...contentViolations(node)].map((rule) => ({
      rule,
      detail: here,
    })),
    ...valueViolations(node, parent).map(({ rule, found }) => ({
      rule,
      detail: `${here}: ${JSON.stringify(found)}`,
    })),
    ...node.children.flatMap((child) =>
      nodeViolations({ node: child, parent: node.name, path: here })
    ),
  ];
};

const repeatedValues = (values) => values.filter((value, index) => values.indexOf(value) !== index);

const referenceViolations = (root) =>
  descendants(root, 'w:sectPr').flatMap((section) =>
    repeatedValues(
      section.children
        .filter(({ name }) => /^w:(header|footer)Reference$/.test(name))
        .map((reference) => `${reference.name} ${reference.attributes['w:type']}`)
    ).map((found) => ({ rule: 'repeated w:sectPr reference', detail: found }))
  );

const relationshipIdsUsed = (node) => [
  ...Object.entries(node.attributes)
    .filter(([name]) => name.startsWith('r:'))
    .map(([, value]) => value),
  ...node.children.flatMap((child) => relationshipIdsUsed(child)),
];

const partViolations = ({ name, root, relationships }) => {
  const known = new Set(relationships.map(({ attributes }) => attributes.Id));
  return [
    ...nodeViolations({ node: root, parent: '', path: name }),
    ...referenceViolations(root),
    ...repeatedValues(descendants(root, 'wp:docPr').map(({ attributes }) => attributes.id)).map(
      (id) => ({ rule: 'repeated wp:docPr@id', detail: `${name}: ${id}` })
    ),
    ...relationshipIdsUsed(root)
      .filter((id) => !known.has(id))
      .map((id) => ({ rule: 'unresolved relationship', detail: `${name}: ${id}` })),
  ];
};

const relationshipsPartOf = (name) => name.replace(/([^/]+)$/, '_rels/$1.rels');

const relationshipViolations = ({ name, root, names }) => {
  const folder = name.replace(/_rels\/[^/]+$/, '');
  return [
    ...repeatedValues(root.children.map(({ attributes }) => attributes.Id)).map((id) => ({
      rule: 'repeated relationship id',
      detail: `${name}: ${id}`,
    })),
    ...root.children
      .filter(({ attributes }) => attributes.TargetMode !== 'External')
      .filter(({ attributes }) => !names.has(`${folder}${attributes.Target}`))
      .map(({ attributes }) => ({
        rule: 'relationship to a missing part',
        detail: `${name}: ${attributes.Target}`,
      })),
  ];
};

const contentTypeViolations = ({ root, names }) => {
  const extensions = new Set(
    descendants(root, 'ct:Default').map(({ attributes }) => attributes.Extension.toLowerCase())
  );
  const overrides = descendants(root, 'ct:Override').map(({ attributes }) => attributes.PartName);
  const typed = (name) =>
    overrides.includes(`/${name}`) || extensions.has(name.split('.').at(-1).toLowerCase());
  return [
    ...[...names]
      .filter((name) => !typed(name))
      .map((name) => ({
        rule: `no content type for .${name.split('.').at(-1)}`,
        detail: name,
      })),
    ...overrides
      .filter((partName) => !names.has(partName.slice(1)))
      .map((partName) => ({ rule: 'content type for a missing part', detail: partName })),
  ];
};

const parsePart = async ({ name, file }) => {
  try {
    return { name, root: parseStrict(await file.async('string')) };
  } catch (error) {
    return { name, error: error.message };
  }
};

const CONTENT_TYPES = '[Content_Types].xml';

/**
 * Everything structurally wrong with a DOCX package.
 * @param {Buffer|Blob} buffer The package.
 * @returns {Promise<{rule: string, detail: string}[]>} The violations; empty when it is sound.
 */
export const structuralViolations = async (buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const names = new Set(Object.keys(zip.files).filter((name) => !zip.files[name].dir));
  const parts = await Promise.all(
    [...names]
      .filter((name) => /\.(xml|rels)$/.test(name))
      .map((name) => parsePart({ name, file: zip.files[name] }))
  );
  const malformed = parts.filter(({ error }) => error);
  const roots = Object.fromEntries(
    parts.filter(({ root }) => root).map(({ name, root }) => [name, root])
  );
  return [
    ...malformed.map(({ name, error }) => ({
      rule: 'not well-formed XML',
      detail: `${name}: ${error}`,
    })),
    ...Object.entries(roots).flatMap(([name, root]) => {
      if (name === CONTENT_TYPES) {
        return contentTypeViolations({
          root,
          names: new Set([...names].filter((other) => other !== CONTENT_TYPES)),
        });
      }
      if (name.endsWith('.rels')) return relationshipViolations({ name, root, names });
      return partViolations({
        name,
        root,
        relationships: roots[relationshipsPartOf(name)]?.children ?? [],
      });
    }),
  ];
};
