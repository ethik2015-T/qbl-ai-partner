// 참고 자료(지식 파일) 글자 추출 (명세 §8). 파일은 브라우저 안에서만 읽는다.
import JSZip from 'jszip';

export class RefError extends Error {}

const OK_EXT = ['pdf', 'docx', 'hwpx', 'txt', 'md'];

function extOf(name) {
  const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

// ── XML(Word·한글) 공통: 문단과 표를 글로 바꾼다 ──
function kids(node) {
  return Array.from(node.children || []);
}

function paraText(p) {
  let text = '';
  const tables = [];
  (function rec(n) {
    for (const c of kids(n)) {
      const ln = c.localName;
      if (ln === 'tbl') tables.push(c);
      else if (ln === 't') text += c.textContent;
      else if (ln === 'tab') text += '\t';
      else if (ln === 'br' || ln === 'lineBreak' || ln === 'cr') text += '\n';
      else if (ln === 'delText' || ln === 'instrText') continue;
      else rec(c);
    }
  })(p);
  return { text, tables };
}

function rowsOf(tbl) {
  const rows = [];
  (function rec(n) {
    for (const c of kids(n)) {
      if (c.localName === 'tr') rows.push(c);
      else if (c.localName !== 'tbl') rec(c);
    }
  })(tbl);
  return rows;
}

function cellsOf(tr) {
  const cells = [];
  (function rec(n) {
    for (const c of kids(n)) {
      if (c.localName === 'tc') cells.push(c);
      else if (c.localName !== 'tbl' && c.localName !== 'tr') rec(c);
    }
  })(tr);
  return cells;
}

function tableLines(tbl) {
  return rowsOf(tbl).map((tr) =>
    cellsOf(tr)
      .map((tc) => blockLines(tc).join(' ').replace(/\s+/g, ' ').trim())
      .join(' | '),
  );
}

function blockLines(node) {
  const out = [];
  for (const c of kids(node)) {
    if (c.localName === 'tbl') out.push(...tableLines(c));
    else if (c.localName === 'p') {
      const { text, tables } = paraText(c);
      if (text.trim()) out.push(text);
      for (const t of tables) out.push(...tableLines(t));
    } else out.push(...blockLines(c));
  }
  return out;
}

function xmlToText(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new RefError('파일 안의 글을 읽지 못했습니다. PDF로 바꿔 올려 주세요.');
  return blockLines(doc.documentElement).join('\n');
}

async function docxText(buf) {
  const zip = await JSZip.loadAsync(buf);
  const f = zip.file('word/document.xml');
  if (!f) throw new RefError('Word 파일 형식이 아닙니다. PDF로 바꿔 올려 주세요.');
  return xmlToText(await f.async('string'));
}

async function hwpxText(buf) {
  const zip = await JSZip.loadAsync(buf);
  const sections = Object.keys(zip.files)
    .filter((n) => /^Contents\/section\d+\.xml$/i.test(n))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/i)[1]) - Number(b.match(/(\d+)\.xml$/i)[1]));
  if (!sections.length) throw new RefError('한글(hwpx) 파일 안에서 본문을 찾지 못했습니다. PDF로 바꿔 올려 주세요.');
  const parts = [];
  for (const n of sections) parts.push(xmlToText(await zip.file(n).async('string')));
  return parts.join('\n');
}

async function pdfText(buf) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let s = '';
    for (const it of tc.items) {
      if (typeof it.str !== 'string') continue;
      s += it.str + (it.hasEOL ? '\n' : '');
    }
    pages.push(s.trim());
  }
  await task.destroy();
  return pages.join('\n\n');
}

// 파일 하나를 글로. 실패하면 RefError(선생님께 보여 줄 문장).
export async function extractText(file) {
  const ext = extOf(file.name);
  if (ext === 'hwp') throw new RefError('한글(.hwp) 파일은 읽을 수 없습니다. 한글에서 PDF로 저장해 올려 주세요.');
  if (!OK_EXT.includes(ext)) throw new RefError('PDF, Word(.docx), 한글(.hwpx), TXT, MD 파일만 올릴 수 있습니다.');
  const buf = await file.arrayBuffer();
  let text;
  try {
    if (ext === 'pdf') text = await pdfText(buf);
    else if (ext === 'docx') text = await docxText(buf);
    else if (ext === 'hwpx') text = await hwpxText(buf);
    else text = new TextDecoder('utf-8').decode(buf);
  } catch (e) {
    if (e instanceof RefError) throw e;
    console.warn('참고 자료 읽기 실패:', file.name, e);
    throw new RefError('파일을 읽지 못했습니다. 파일이 깨졌거나 암호가 걸려 있을 수 있습니다. PDF로 바꿔 올려 주세요.');
  }
  text = text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (ext === 'pdf' && text.replace(/\s/g, '').length < 20) {
    throw new RefError('스캔 이미지 PDF라 글자를 읽지 못했습니다. 글자를 복사할 수 있는 PDF를 올리거나, 필요한 부분을 「붙여 넣기」 칸에 넣어 주세요.');
  }
  if (!text) throw new RefError('파일에서 글자를 찾지 못했습니다.');
  return text;
}
