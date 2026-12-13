// AI 답변 표시 규칙 (명세 §7): 마크다운 → marked → DOMPurify, STEP 배지, 선생님 차례 상자, 확인 필요 강조.
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export const STEP_RE = /\[\s*STEP\s*([1-9])\s*\/\s*9/i;
export const TURN_RE = /(?:^|\n)[ \t>#*_]*\[선생님 차례\][ \t*_:]*(?:\n|$)/;
const NEED_RE = /\[(?:확인 필요|미확정)[^\]\n]*\]/g;
const NEED_TEST = /\[(?:확인 필요|미확정)[^\]\n]*\]/;
const STEP_LINE_RE = /^\s*[>#*_ \t]*\[\s*STEP\s*[1-9]\s*\/\s*9[^\]\n]*\][ \t*_]*(?:\n|$)/i;

export function detectStep(text) {
  const m = String(text).slice(0, 200).match(STEP_RE);
  return m ? Number(m[1]) : 0;
}

// 첫 줄의 [STEP n/9 · 단계명] 을 떼어 배지로 쓴다.
export function splitStepLine(text) {
  const m = String(text).match(STEP_LINE_RE);
  if (!m) return { label: '', rest: text };
  return { label: m[0].replace(/^[\s>#*_]+|[\s*_]+$/g, '').replace(/^\[|\]$/g, ''), rest: text.slice(m[0].length) };
}

export function splitTurn(text) {
  const m = String(text).match(TURN_RE);
  if (!m) return { body: text, turn: null };
  return { body: text.slice(0, m.index), turn: text.slice(m.index + m[0].length) };
}

marked.setOptions({ gfm: true, breaks: true });

function highlightNeeds(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (NEED_TEST.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    let last = 0;
    const s = node.nodeValue;
    s.replace(NEED_RE, (match, idx) => {
      frag.append(s.slice(last, idx));
      const span = document.createElement('strong');
      span.className = 'need';
      span.textContent = match;
      frag.append(span);
      last = idx + match.length;
      return match;
    });
    frag.append(s.slice(last));
    node.replaceWith(frag);
  }
}

export function mdToFragment(md) {
  const html = DOMPurify.sanitize(marked.parse(md || ''), { USE_PROFILES: { html: true } });
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const root = tpl.content;
  for (const t of root.querySelectorAll('table')) {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    t.replaceWith(wrap);
    wrap.append(t);
  }
  for (const a of root.querySelectorAll('a')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  highlightNeeds(root);
  return root;
}

// AI 말풍선 안을 그린다.
export function renderAssistant(el, text) {
  const { label, rest } = splitStepLine(text);
  const { body, turn } = splitTurn(rest);
  el.replaceChildren();
  if (label) {
    const badge = document.createElement('div');
    badge.className = 'bubble-step';
    badge.textContent = label;
    el.append(badge);
  }
  const main = document.createElement('div');
  main.className = 'md';
  main.append(mdToFragment(body));
  el.append(main);
  if (turn !== null) {
    const box = document.createElement('div');
    box.className = 'turn-box';
    const tag = document.createElement('div');
    tag.className = 'turn-label';
    tag.textContent = '선생님 차례';
    const md = document.createElement('div');
    md.className = 'md';
    md.append(mdToFragment(turn));
    box.append(tag, md);
    el.append(box);
  }
}
