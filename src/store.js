// 브라우저 저장과 백업 파일 (명세 §9-1, §9-2). API 키는 상태·백업에 절대 넣지 않는다.
import { CONFIG } from './config.js';

const V = 2;

export function emptyState() {
  return { v: V, updatedAt: null, level: null, step: 0, msgs: [], refs: '', files: [] };
}

function validMsgs(msgs) {
  return Array.isArray(msgs) && msgs.every((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string');
}

function normalize(s) {
  const base = emptyState();
  if (!s || typeof s !== 'object' || !validMsgs(s.msgs)) return null;
  return {
    v: V,
    updatedAt: s.updatedAt || null,
    level: s.level === '중' || s.level === '고' ? s.level : null,
    step: Number.isInteger(s.step) && s.step >= 0 && s.step <= 9 ? s.step : 0,
    msgs: s.msgs.map((m) => ({ role: m.role, content: m.content })),
    refs: typeof s.refs === 'string' ? s.refs : base.refs,
    files: Array.isArray(s.files)
      ? s.files
          .filter((f) => f && typeof f.name === 'string' && typeof f.text === 'string')
          .map((f) => ({ name: f.name, text: f.text, chars: f.text.length, truncated: !!f.truncated }))
      : [],
  };
}

export function loadState() {
  try {
    return normalize(JSON.parse(localStorage.getItem(CONFIG.storageKey))) || emptyState();
  } catch {
    return emptyState();
  }
}

// 성공하면 true. 저장 공간이 차면 false.
export function saveState(state) {
  state.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export function backupFile(state) {
  const { v, updatedAt, level, step, msgs, refs, files } = state; // 필요한 항목만 골라 담는다
  const body = JSON.stringify(
    { kind: 'qbl-ai-partner-backup', v: V, savedAt: new Date().toISOString(), state: { v, updatedAt, level, step, msgs, refs, files } },
    null,
    2,
  );
  return { name: `질문기반수업_대화백업_STEP${step || 0}_${stamp()}.json`, blob: new Blob([body], { type: 'application/json' }) };
}

// 형식이 맞으면 새 상태를, 아니면 null.
export function parseBackup(text) {
  try {
    const j = JSON.parse(text);
    if (!j || j.kind !== 'qbl-ai-partner-backup') return null;
    return normalize(j.state);
  } catch {
    return null;
  }
}

export function keepPrevious() {
  const cur = localStorage.getItem(CONFIG.storageKey);
  if (cur) {
    try {
      localStorage.setItem(CONFIG.storageKey + '-prev', cur);
    } catch {
      /* 공간 부족이면 건너뛴다 */
    }
  }
}

// ── API 키: 기억하기를 켜면 localStorage, 끄면 이 탭(sessionStorage)에만 ──
export function getKey() {
  return localStorage.getItem(CONFIG.apiKeyStorageKey) || sessionStorage.getItem(CONFIG.apiKeyStorageKey) || '';
}
export function setKey(key, remember) {
  clearKey();
  (remember ? localStorage : sessionStorage).setItem(CONFIG.apiKeyStorageKey, key);
}
export function clearKey() {
  localStorage.removeItem(CONFIG.apiKeyStorageKey);
  sessionStorage.removeItem(CONFIG.apiKeyStorageKey);
}

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(CONFIG.settingsKey)) || {};
    const chosen = CONFIG.models.some((m) => m.id === s.model);
    return { model: chosen ? s.model : CONFIG.defaultModel, modelChosen: chosen, remember: s.remember !== false };
  } catch {
    return { model: CONFIG.defaultModel, modelChosen: false, remember: true };
  }
}
export function saveSettings(s) {
  // 모델은 선생님이 직접 고른 경우에만 저장한다(고르지 않았으면 늘 현재 기본 모델을 쓴다)
  localStorage.setItem(CONFIG.settingsKey, JSON.stringify({ model: s.modelChosen ? s.model : undefined, remember: s.remember }));
}

export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
