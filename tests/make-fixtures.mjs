// 시험용 참고 자료 파일을 만든다: node tests/make-fixtures.mjs
import JSZip from 'jszip';
import fs from 'fs';
const dir = new URL('./fixtures/', import.meta.url);

// 1) hwpx: 문단 + 표(문단 안의 run 안에 표가 들어가는 실제 구조를 흉내)
const HP = 'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section"';
const cell = (t) => `<hp:tc><hp:subList><hp:p><hp:run><hp:t>${t}</hp:t></hp:run></hp:p></hp:subList></hp:tc>`;
const sec = (body) => `<?xml version="1.0" encoding="UTF-8"?><hs:sec ${HP}>${body}</hs:sec>`;
const hz = new JSZip();
hz.file('mimetype', 'application/hwp+zip');
hz.file('Contents/section0.xml', sec(`<hp:p><hp:run><hp:t>제1장 성적관리 시험 문단</hp:t></hp:run></hp:p><hp:p><hp:run><hp:tbl><hp:tr>${cell('구분')}${cell('내용')}</hp:tr><hp:tr>${cell('기본점수')}${cell('영역 만점의 20%')}</hp:tr></hp:tbl></hp:run></hp:p>`));
hz.file('Contents/section1.xml', sec(`<hp:p><hp:run><hp:t>제2장 두 번째 구역</hp:t></hp:run></hp:p>`));
fs.writeFileSync(new URL('test.hwpx', dir), await hz.generateAsync({ type: 'nodebuffer' }));

// 2) 글자가 있는 PDF / 글자가 없는(스캔 흉내) PDF
function pdf(stream) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return out;
}
fs.writeFileSync(new URL('text.pdf', dir), pdf('BT /F1 14 Tf 72 760 Td (Achievement standard test line one for PDF extraction) Tj 0 -20 Td (Second line of the test PDF) Tj ET'));
fs.writeFileSync(new URL('scan.pdf', dir), pdf('0 0 1 rg 72 600 200 100 re f'));

// 3) txt, 4) hwp(거절 확인용 가짜)
fs.writeFileSync(new URL('notes.txt', dir), '붙임 자료 텍스트 시험\n둘째 줄');
fs.writeFileSync(new URL('old.hwp', dir), 'not really hwp');
// 5) 상한 시험용 큰 텍스트(5만 자)
fs.writeFileSync(new URL('big.txt', dir), '가'.repeat(50000));
const sample = new URL('../docs/참고_Word출력예시.docx', import.meta.url);
if (fs.existsSync(sample)) fs.copyFileSync(sample, new URL('sample.docx', dir)); // 예시 파일은 저장소에 없다(로컬 전용)
console.log(fs.readdirSync(dir));
