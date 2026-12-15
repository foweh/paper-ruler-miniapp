'use strict';

const AdmZip = require('adm-zip');
const { XMLParser } = require('fast-xml-parser');

const TWIPS_PER_CM = 567;
const EMU_PER_TWIP = 635;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false,
  isArray: (name) => ['p', 'r', 't', 'style', 'sectPr'].includes(name),
});

function asArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function attr(node, name) {
  if (!node || typeof node !== 'object') return undefined;
  const value = node[`@_${name}`];
  return value === undefined ? undefined : String(value);
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function twipsToCm(value) {
  const n = num(value);
  return n === null ? null : round(n / TWIPS_PER_CM, 2);
}

function halfPointsToPt(value) {
  const n = num(value);
  return n === null ? null : round(n / 2, 1);
}

function textOf(node) {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node !== 'object') return '';
  let out = '';
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('@_')) continue;
    if (key === 't') out += textOf(value);
    else if (key === 'tab') out += '\t';
    else if (key === 'br' || key === 'cr') out += '\n';
    else out += textOf(value);
  }
  return out;
}

function firstChild(node, key) {
  if (!node || typeof node !== 'object') return null;
  const value = node[key];
  return Array.isArray(value) ? value[0] || null : value || null;
}

function styleIdOf(style) {
  return attr(style, 'styleId') || attr(style, 'id') || null;
}

function styleNameOf(style) {
  return textOf(firstChild(style, 'name')).trim();
}

function fontFromRPr(rPr) {
  const fonts = firstChild(rPr, 'rFonts');
  if (!fonts) return null;
  return normalizeFontName(attr(fonts, 'eastAsia') || attr(fonts, 'ascii') || attr(fonts, 'hAnsi'));
}

function normalizeFontName(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  for (const name of ['黑体', '宋体', '楷体', '仿宋', '微软雅黑']) {
    if (raw.includes(name)) return name;
  }
  if (/times\s*new\s*roman/i.test(raw)) return 'Times New Roman';
  return raw
    .replace(/(初号|小初|一号|小一|二号|小二|三号|小三|四号|小四|五号|小五|六号|[小]?\d\s*号?)/g, '')
    .replace(/加粗/g, '')
    .replace(/[;；]/g, ' ')
    .trim();
}

function sizeFromRPr(rPr) {
  const sizes = asArray(rPr && rPr.sz);
  for (const item of sizes) {
    const value = attr(item, 'val') ?? (typeof item === 'string' ? item : null);
    const size = halfPointsToPt(value);
    if (size) return size;
  }
  return null;
}

function lineFromSpacing(spacing) {
  if (!spacing) return null;
  const line = num(attr(spacing, 'line'));
  if (!line) return null;
  const rule = attr(spacing, 'lineRule') || 'auto';
  if (rule === 'auto') return { type: 'multiple', value: round(line / 240, 2) };
  return { type: 'fixed', value: round(line / 20, 1) };
}

function indentFromPPr(pPr) {
  const ind = firstChild(pPr, 'ind');
  if (!ind) return null;
  const chars = num(attr(ind, 'firstLineChars'));
  if (chars !== null) return { type: 'chars', value: round(chars / 100, 2) };
  const twips = num(attr(ind, 'firstLine'));
  if (twips !== null) return { type: 'pt', value: round(twips / 20, 1) };
  return null;
}

function boldFromRPr(rPr) {
  const bold = firstChild(rPr, 'b');
  if (!bold) return null;
  const value = attr(bold, 'val');
  if (value === undefined) return true;
  return !['0', 'false', 'off'].includes(String(value).toLowerCase());
}

function headingLevelOf(style, text) {
  const name = `${styleIdOf(style) || ''} ${styleNameOf(style)}`;
  const styleMatch = name.match(/heading\s*([1-3])|标题\s*([1-3])/i);
  if (styleMatch) return Number(styleMatch[1] || styleMatch[2]);
  const textMatch = String(text || '').match(/^\s*(\d+(?:\.\d+){0,2})[、.．\s]/);
  if (!textMatch) return null;
  const level = textMatch[1].split('.').length;
  return level >= 1 && level <= 3 ? level : null;
}

function modeOf(values) {
  const counts = new Map();
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const key = typeof value === 'object' ? JSON.stringify(value) : String(value);
    const current = counts.get(key) || { value, count: 0 };
    current.count += 1;
    counts.set(key, current);
  }
  let best = null;
  for (const item of counts.values()) {
    if (!best || item.count > best.count) best = item;
  }
  return best ? best.value : null;
}

function readStyles(zip) {
  const entry = zip.getEntry('word/styles.xml');
  if (!entry) return { byId: new Map(), defaultStyle: null, defaults: {} };
  const root = parser.parse(zip.readAsText(entry)).styles || {};
  const list = asArray(root.style);
  const byId = new Map();
  for (const style of list) {
    const id = styleIdOf(style);
    if (id) byId.set(id, style);
  }
  let defaultStyle = null;
  for (const style of list) {
    if (attr(style, 'default') === '1' || attr(style, 'default') === 'true') {
      defaultStyle = style;
      break;
    }
  }
  if (!defaultStyle) defaultStyle = byId.get('Normal') || null;
  const defaultsRPr = firstChild(firstChild(root.docDefaults, 'rPrDefault'), 'rPr');
  return {
    byId,
    defaultStyle,
    defaults: {
      font: fontFromRPr(defaultsRPr),
      size: sizeFromRPr(defaultsRPr),
    },
  };
}

function styleFormat(style, styles) {
  const rPr = firstChild(style, 'rPr');
  const pPr = firstChild(style, 'pPr');
  return {
    font: fontFromRPr(rPr) || styles.defaults.font,
    size: sizeFromRPr(rPr) || styles.defaults.size,
    line: lineFromSpacing(firstChild(pPr, 'spacing')),
    firstLine: indentFromPPr(pPr),
    bold: boldFromRPr(rPr),
  };
}

function paragraphFormat(paragraph, styles) {
  const pPr = firstChild(paragraph, 'pPr');
  const styleId = attr(firstChild(pPr, 'pStyle'), 'val') || attr(firstChild(pPr, 'pStyle'), 'id');
  const style = styleId ? styles.byId.get(styleId) : styles.defaultStyle;
  const styleFmt = styleFormat(style, styles);
  const spacing = firstChild(pPr, 'spacing');
  const runs = asArray(paragraph.r);
  const runFormats = runs
    .map((run) => {
      const rPr = firstChild(run, 'rPr');
      const text = textOf(run);
      return {
        text,
        font: fontFromRPr(rPr),
        size: sizeFromRPr(rPr),
        bold: boldFromRPr(rPr),
      };
    })
    .filter((item) => item.text.trim());

  const font = modeOf(runFormats.map((item) => item.font)) || styleFmt.font;
  const size = modeOf(runFormats.map((item) => item.size)) || styleFmt.size;
  const bold = modeOf(runFormats.map((item) => item.bold));
  return {
    styleId,
    styleName: styleNameOf(style),
    text: textOf(paragraph).trim(),
    font,
    size,
    bold: bold === null ? styleFmt.bold : bold,
    line: lineFromSpacing(spacing) || styleFmt.line,
    firstLine: indentFromPPr(pPr) || styleFmt.firstLine,
    headingLevel: headingLevelOf(style, textOf(paragraph).trim()),
  };
}

function readSections(document, styles) {
  const body = document.document || {};
  const bodyNode = body.body || {};
  const paragraphs = asArray(bodyNode.p);
  const directSections = asArray(bodyNode.sectPr);
  const paragraphSections = paragraphs
    .map((p) => firstChild(firstChild(p, 'pPr'), 'sectPr'))
    .filter(Boolean);
  const sections = [...directSections, ...paragraphSections];
  return sections.map((section, index) => {
    const pgMar = firstChild(section, 'pgMar') || {};
    const pgSz = firstChild(section, 'pgSz') || {};
    return {
      index,
      margins: {
        top: twipsToCm(attr(pgMar, 'top')),
        bottom: twipsToCm(attr(pgMar, 'bottom')),
        left: twipsToCm(attr(pgMar, 'left')),
        right: twipsToCm(attr(pgMar, 'right')),
        header: twipsToCm(attr(pgMar, 'header')),
        footer: twipsToCm(attr(pgMar, 'footer')),
        gutter: twipsToCm(attr(pgMar, 'gutter')),
      },
      pageSize: {
        width: twipsToCm(attr(pgSz, 'w')),
        height: twipsToCm(attr(pgSz, 'h')),
        orientation: attr(pgSz, 'orient') || 'portrait',
      },
    };
  });
}

function countImages(node) {
  if (!node || typeof node !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'drawing' || key === 'pict' || key === 'blip') count += asArray(value).length;
    else count += countImages(value);
  }
  return count;
}

function parseDocx(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    throw new DocxError('EMPTY_FILE', '文件为空或无法读取');
  }
  if (buffer.subarray(0, 2).toString('ascii') !== 'PK') {
    throw new DocxError('NOT_DOCX', '不是有效的 .docx 文件（ZIP 头不正确）');
  }
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch (error) {
    throw new DocxError('BROKEN_DOCX', 'docx 压缩包已损坏，无法解包');
  }
  const documentEntry = zip.getEntry('word/document.xml');
  if (!documentEntry) {
    throw new DocxError('NOT_DOCX', '文件里没有 word/document.xml，可能不是 Word 文档');
  }
  let document;
  try {
    document = parser.parse(zip.readAsText(documentEntry));
  } catch (error) {
    throw new DocxError('BROKEN_XML', '文档 XML 解析失败，可能已损坏');
  }
  const styles = readStyles(zip);
  const sections = readSections(document, styles);
  const bodyNode = document.document && document.document.body ? document.document.body : {};
  const paragraphs = asArray(bodyNode.p).map((p) => paragraphFormat(p, styles));
  const nonEmpty = paragraphs.filter((p) => p.text);
  const bodyParagraphs = nonEmpty.filter((p) => {
    if (p.headingLevel) return false;
    if (p.text.length < 8) return false;
    if (/[.…]{3,}/.test(p.text)) return false;
    return true;
  });
  const headings = { h1: [], h2: [], h3: [] };
  for (const paragraph of nonEmpty) {
    if (paragraph.headingLevel && headings[`h${paragraph.headingLevel}`]) {
      headings[`h${paragraph.headingLevel}`].push(paragraph);
    }
  }
  const first = sections[0] || { margins: {}, pageSize: {} };
  const normal = styleFormat(styles.defaultStyle, styles);
  const title = nonEmpty.find((p) => p.text.length >= 2 && !/[.…]{3,}/.test(p.text)) || null;
  return {
    title: title ? title.text.slice(0, 80) : '',
    sections,
    sectionCount: sections.length,
    margins: first.margins,
    pageSize: first.pageSize,
    paragraphCount: nonEmpty.length,
    tableCount: asArray(bodyNode.tbl).length,
    imageCount: countImages(bodyNode),
    body: {
      font: modeOf(bodyParagraphs.map((p) => p.font)) || normal.font,
      size: modeOf(bodyParagraphs.map((p) => p.size)) || normal.size,
      line: modeOf(bodyParagraphs.map((p) => p.line)) || normal.line,
      firstLine: modeOf(bodyParagraphs.map((p) => p.firstLine)) || normal.firstLine,
      sampleCount: bodyParagraphs.length,
    },
    headings: Object.fromEntries(
      Object.entries(headings).map(([level, list]) => [
        level,
        {
          count: list.length,
          font: modeOf(list.map((p) => p.font)),
          size: modeOf(list.map((p) => p.size)),
          bold: modeOf(list.map((p) => p.bold)),
        },
      ]),
    ),
    normal: {
      font: normal.font,
      size: normal.size,
      line: normal.line,
    },
  };
}

class DocxError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DocxError';
    this.code = code;
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function setTagAttributes(tag, attrs) {
  let out = tag;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    const pattern = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}="[^"]*"`);
    const replacement = `${name}="${escapeXml(value)}"`;
    if (pattern.test(out)) out = out.replace(pattern, replacement);
    else out = out.replace(/\s*\/>$/, ` ${replacement}/>`);
  }
  return out;
}

function setMarginsInDocumentXml(xml, margins) {
  const mapping = {
    'w:top': margins.top,
    'w:bottom': margins.bottom,
    'w:left': margins.left,
    'w:right': margins.right,
    'w:header': margins.header,
    'w:footer': margins.footer,
    'w:gutter': margins.gutter,
  };
  const attrs = {};
  for (const [key, value] of Object.entries(mapping)) {
    if (value !== null && value !== undefined) attrs[key] = String(Math.round(value * TWIPS_PER_CM));
  }
  if (!Object.keys(attrs).length) return { xml, changed: false };
  let changed = false;
  let out = xml.replace(/<w:pgMar\b[^>]*\/>/g, (tag) => {
    changed = true;
    return setTagAttributes(tag, attrs);
  });
  if (!changed) {
    out = out.replace(/<w:sectPr\b[^>]*>/, (tag) => {
      changed = true;
      const inner = Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ');
      return `${tag}<w:pgMar ${inner}/>`;
    });
  }
  return { xml: out, changed };
}

function styleBlock(xml) {
  const match = xml.match(/<w:style\b[^>]*w:styleId="Normal"[^>]*>[\s\S]*?<\/w:style>/);
  return match ? match[0] : null;
}

function insertIntoRPr(block, tag) {
  if (/<w:rPr\b[^>]*\/>/.test(block)) {
    return block.replace(/<w:rPr\b[^>]*\/>/, `<w:rPr>${tag}</w:rPr>`);
  }
  if (/<w:rPr\b[^>]*>/.test(block)) {
    return block.replace(/<w:rPr\b[^>]*>/, (open) => `${open}${tag}`);
  }
  return block.replace(/<\/w:style>/, `<w:rPr>${tag}</w:rPr></w:style>`);
}

function insertIntoPPr(block, tag) {
  if (/<w:pPr\b[^>]*\/>/.test(block)) {
    return block.replace(/<w:pPr\b[^>]*\/>/, `<w:pPr>${tag}</w:pPr>`);
  }
  if (/<w:pPr\b[^>]*>/.test(block)) {
    return block.replace(/<w:pPr\b[^>]*>/, (open) => `${open}${tag}`);
  }
  return block.replace(/<\/w:style>/, `<w:pPr>${tag}</w:pPr></w:style>`);
}

function setStylesInStylesXml(xml, body) {
  let block = styleBlock(xml);
  if (!block) return { xml, changed: false };
  const original = block;

  if (body.size) {
    const value = String(Math.round(body.size * 2));
    if (/<w:sz\b[^>]*\/>/.test(block)) {
      block = block.replace(/<w:sz\b[^>]*\/>/g, (tag) => setTagAttributes(tag, { 'w:val': value }));
    } else {
      block = insertIntoRPr(block, `<w:sz w:val="${value}"/>`);
    }
    if (/<w:szCs\b[^>]*\/>/.test(block)) {
      block = block.replace(/<w:szCs\b[^>]*\/>/g, (tag) => setTagAttributes(tag, { 'w:val': value }));
    }
  }

  if (body.font) {
    const fontAttrs = {
      'w:eastAsia': body.font,
      'w:ascii': body.font,
      'w:hAnsi': body.font,
    };
    if (/<w:rFonts\b[^>]*\/>/.test(block)) {
      block = block.replace(/<w:rFonts\b[^>]*\/>/g, (tag) => setTagAttributes(tag, fontAttrs));
    } else {
      block = insertIntoRPr(
        block,
        `<w:rFonts w:eastAsia="${escapeXml(body.font)}" w:ascii="${escapeXml(body.font)}" w:hAnsi="${escapeXml(body.font)}"/>`,
      );
    }
  }

  if (body.line) {
    const attrs =
      body.line.type === 'fixed'
        ? { 'w:line': String(Math.round(body.line.value * 20)), 'w:lineRule': 'exact' }
        : { 'w:line': String(Math.round(body.line.value * 240)), 'w:lineRule': 'auto' };
    if (/<w:spacing\b[^>]*\/>/.test(block)) {
      block = block.replace(/<w:spacing\b[^>]*\/>/g, (tag) => setTagAttributes(tag, attrs));
    } else {
      block = insertIntoPPr(block, `<w:spacing w:line="${attrs['w:line']}" w:lineRule="${attrs['w:lineRule']}"/>`);
    }
  }

  if (block === original) return { xml, changed: false };
  return { xml: xml.replace(original, block), changed: true };
}

function setPageSizeInDocumentXml(xml, size) {
  if (String(size || '').toUpperCase() !== 'A4') return { xml, changed: false };
  const attrs = { 'w:w': '11906', 'w:h': '16838', 'w:orient': 'portrait' };
  let changed = false;
  let out = xml.replace(/<w:pgSz\b[^>]*\/>/g, (tag) => {
    changed = true;
    return setTagAttributes(tag, attrs);
  });
  if (!changed) {
    out = out.replace(/<w:sectPr\b[^>]*>/, (tag) => {
      changed = true;
      return `${tag}<w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>`;
    });
  }
  return { xml: out, changed };
}

function fixDocx(buffer, school) {
  const zip = new AdmZip(buffer);
  const documentEntry = zip.getEntry('word/document.xml');
  if (!documentEntry) throw new DocxError('NOT_DOCX', '文件里没有 word/document.xml');
  const changed = [];
  const margins = {
    top: school.page.top,
    bottom: school.page.bottom,
    left: school.page.left,
    right: school.page.right,
    header: school.page.header,
    footer: school.page.footer,
    gutter: school.page.gutter,
  };
  const documentXml = zip.readAsText(documentEntry);
  const marginResult = setMarginsInDocumentXml(documentXml, margins);
  if (marginResult.changed) {
    zip.updateFile('word/document.xml', Buffer.from(marginResult.xml, 'utf8'));
    changed.push('页面边距');
  }
  const currentDocumentXml = zip.readAsText(documentEntry);
  const pageResult = setPageSizeInDocumentXml(currentDocumentXml, school.page.size);
  if (pageResult.changed) {
    zip.updateFile('word/document.xml', Buffer.from(pageResult.xml, 'utf8'));
    changed.push('纸张大小');
  }
  const stylesEntry = zip.getEntry('word/styles.xml');
  if (stylesEntry) {
    const stylesXml = zip.readAsText(stylesEntry);
    const styleResult = setStylesInStylesXml(stylesXml, school.body);
    if (styleResult.changed) {
      zip.updateFile('word/styles.xml', Buffer.from(styleResult.xml, 'utf8'));
      changed.push('正文样式');
    }
  }
  return { buffer: zip.toBuffer(), changed };
}

module.exports = {
  DocxError,
  parseDocx,
  fixDocx,
  twipsToCm,
  _internal: {
    textOf,
    modeOf,
    lineFromSpacing,
    headingLevelOf,
    setTagAttributes,
    setMarginsInDocumentXml,
    setStylesInStylesXml,
  },
};