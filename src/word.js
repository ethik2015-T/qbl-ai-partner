// STEP 7 최종 통합 문서 → Word(.docx) (명세 §9-3). AI를 다시 부르지 않는다.
import JSZip from 'jszip';
import { marked } from 'marked';
import { splitStepLine, splitTurn } from './render.js';

const STEP7_START = /^\s*[>#*_ \t]*\[\s*STEP\s*7\s*\/\s*9/i;
const NEED_RE = /(\[(?:확인 필요|미확정)[^\]\n]*\])/;
const RED = 'A2452F';
const FONT = '맑은 고딕';
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1134;
const TEXT_W = PAGE_W - MARGIN * 2;

function isStep7(m) {
  return m && m.role === 'assistant' && STEP7_START.test(m.content);
}

function isContinue(m) {
  return m && m.role === 'user' && m.content.trim().length <= 40 && /이어|계속/.test(m.content);
}

// 가장 마지막 STEP 7 답변을 찾고, 나눠 출력된 앞부분을 이어 붙인다. 없으면 null.
export function findStep7(msgs) {
  let i = msgs.length - 1;
  while (i >= 0 && !isStep7(msgs[i])) i--;
  if (i < 0) return null;
  const parts = [msgs[i].content];
  while (i - 2 >= 0 && isContinue(msgs[i - 1]) && isStep7(msgs[i - 2])) {
    parts.unshift(msgs[i - 2].content);
    i -= 2;
  }
  return parts.map((p) => splitTurn(splitStepLine(p).rest).body.trim()).join('\n\n');
}

// ── WordprocessingML 조각 ──
function esc(s) {
  return String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function decodeEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function run(text, f = {}) {
  const props = [
    `<w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/>`,
    f.bold ? '<w:b/><w:bCs/>' : '',
    f.italic ? '<w:i/><w:iCs/>' : '',
    f.strike ? '<w:strike/>' : '',
    f.color ? `<w:color w:val="${f.color}"/>` : '',
    f.size ? `<w:sz w:val="${f.size}"/><w:szCs w:val="${f.size}"/>` : '',
  ].join('');
  // 줄바꿈은 w:br, 나머지는 w:t
  return String(text)
    .split('\n')
    .map((line, i) => (i ? '<w:r><w:br/></w:r>' : '') + (line ? `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${esc(line)}</w:t></w:r>` : ''))
    .join('');
}

// 글자에 섞인 [확인 필요]·[미확정]은 굵은 빨강
function textRuns(text, f) {
  return String(text)
    .split(NEED_RE)
    .map((seg, i) => (i % 2 ? run(seg, { ...f, bold: true, color: RED }) : seg ? run(seg, f) : ''))
    .join('');
}

function inline(tokens, f = {}) {
  let out = '';
  for (const t of tokens || []) {
    switch (t.type) {
      case 'strong':
        out += inline(t.tokens, { ...f, bold: true });
        break;
      case 'em':
        out += inline(t.tokens, { ...f, italic: true });
        break;
      case 'del':
        out += inline(t.tokens, { ...f, strike: true });
        break;
      case 'br':
        out += '<w:r><w:br/></w:r>';
        break;
      case 'codespan':
        out += textRuns(decodeEntities(t.text), f);
        break;
      case 'link':
        out += inline(t.tokens, f);
        break;
      case 'text':
        out += t.tokens ? inline(t.tokens, f) : textRuns(decodeEntities(t.text), f);
        break;
      case 'html':
        out += textRuns(t.text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''), f);
        break;
      default:
        out += textRuns(decodeEntities(t.raw || t.text || ''), f);
    }
  }
  return out;
}

function para(content, { style, align, indent, left, spaceAfter = 120, keepNext } = {}) {
  const ppr = [
    style ? `<w:pStyle w:val="${style}"/>` : '',
    keepNext ? '<w:keepNext/>' : '',
    `<w:spacing w:after="${spaceAfter}" w:line="300" w:lineRule="auto"/>`,
    indent ? `<w:ind w:left="${indent}" w:hanging="300"/>` : left ? `<w:ind w:left="${left}"/>` : '',
    align ? `<w:jc w:val="${align}"/>` : '',
  ].join('');
  return `<w:p><w:pPr>${ppr}</w:pPr>${content}</w:p>`;
}

const HEADING = { 1: { style: 'Heading1', size: 32 }, 2: { style: 'Heading2', size: 28 }, 3: { style: 'Heading3', size: 24 } };

function table(t) {
  const cols = t.header.length || 1;
  // 칸 너비는 내용 길이에 비례(너무 좁거나 넓지 않게)
  const len = (c) => (c?.text || '').length;
  const weight = Array.from({ length: cols }, (_, i) =>
    Math.min(40, Math.max(7, len(t.header[i]), ...t.rows.map((r) => len(r[i])))),
  );
  const sum = weight.reduce((a, b) => a + b, 0);
  const widths = weight.map((x) => Math.floor((TEXT_W * x) / sum));
  const border = (k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>`;
  const cell = (c, header, i) => {
    const shade = header ? '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>' : '';
    const content = inline(c.tokens, { size: 18, bold: header });
    return `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${shade}</w:tcPr>${para(content, { spaceAfter: 0, align: header ? 'center' : undefined })}</w:tc>`;
  };
  const row = (cells, header) =>
    `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((c, i) => cell(c, header, i)).join('')}</w:tr>`;
  const grid = `<w:tblGrid>${widths.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>`;
  const tblPr = `<w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
  // 행마다 칸 수를 머리 행에 맞춘다(모자라면 빈 칸)
  const norm = (cells) => Array.from({ length: cols }, (_, i) => cells[i] || { tokens: [] });
  return `<w:tbl>${tblPr}${grid}${row(norm(t.header), true)}${t.rows.map((r) => row(norm(r), false)).join('')}</w:tbl>${para('', { spaceAfter: 60 })}`;
}

function list(t, depth = 0) {
  let out = '';
  const start = typeof t.start === 'number' ? t.start : 1;
  t.items.forEach((item, i) => {
    const mark = t.ordered ? `${start + i}. ` : depth ? '◦ ' : '• ';
    const inlineTokens = [];
    const nested = [];
    for (const c of item.tokens) {
      if (c.type === 'list') nested.push(c);
      else if (c.type === 'text' || c.type === 'paragraph') {
        if (inlineTokens.length) inlineTokens.push({ type: 'br' });
        inlineTokens.push(...(c.tokens || [{ type: 'text', text: c.text }]));
      }
    }
    out += para(run(mark) + inline(inlineTokens), { indent: 400 + depth * 400, spaceAfter: 60 });
    for (const n of nested) out += list(n, depth + 1);
  });
  return out;
}

function blocks(tokens, quote = 0) {
  const q = quote ? { left: 400 * quote } : {};
  let out = '';
  for (const t of tokens) {
    switch (t.type) {
      case 'heading': {
        const h = HEADING[t.depth] || { style: 'Heading3', size: 22 };
        out += para(inline(t.tokens, { bold: true, size: h.size, color: t.depth === 1 ? '1F3864' : '2E5496' }), { style: h.style, keepNext: true, spaceAfter: 160, align: t.depth === 1 ? 'center' : undefined });
        break;
      }
      case 'paragraph':
        out += para(inline(t.tokens), q);
        break;
      case 'list':
        out += list(t);
        break;
      case 'table':
        out += table(t);
        break;
      case 'blockquote':
        out += blocks(t.tokens, quote + 1);
        break;
      case 'code':
        out += para(run(t.text, { size: 18 }));
        break;
      case 'hr':
        out += para('', { spaceAfter: 120 }).replace('<w:pPr>', '<w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="A6A6A6"/></w:pBdr>');
        break;
      case 'html':
        out += para(textRuns(t.text.replace(/<[^>]+>/g, '').trim()));
        break;
      case 'space':
        break;
      default:
        if (t.text) out += para(textRuns(t.text));
    }
  }
  return out;
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function stylesXml() {
  const h = (id, name, size) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${Number(id.slice(-1)) - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:eastAsia="${FONT}" w:cs="${FONT}"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${h('Heading1', 'heading 1', 32)}${h('Heading2', 'heading 2', 28)}${h('Heading3', 'heading 3', 24)}<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
}

export function firstTitle(md) {
  const m = md.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m);
  return m ? m[1].replace(/[*_`[\]]/g, '').trim() : '';
}

export function safeFileName(s) {
  return (s || '최종통합문서').replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '최종통합문서';
}

export async function makeDocx(md) {
  const body = blocks(marked.lexer(md, { gfm: true, breaks: true }));
  const sect = `<w:sectPr><w:pgSz w:w="${PAGE_W}" w:h="${PAGE_H}"/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file('word/styles.xml', stylesXml());
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
