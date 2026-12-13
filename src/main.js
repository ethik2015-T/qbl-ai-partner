import { CONFIG } from './config.js';
import { checkKey, streamReply, friendlyError, isAbort } from './api.js';
import { buildSystem, buildMessages } from './prompt.js';
import { renderAssistant, detectStep } from './render.js';
import { extractText, RefError } from './refs.js';
import { findStep7, makeDocx, firstTitle, safeFileName } from './word.js';
import {
  loadState, saveState, emptyState, backupFile, parseBackup, keepPrevious,
  getKey, setKey, clearKey, loadSettings, saveSettings, download,
} from './store.js';

const MOCK = new URLSearchParams(location.search).has('mock');
const STEP_COLORS = ['#2e5496', '#3a6fb0', '#2f7d7a', '#2f7d4f', '#6a8d2f', '#b07a1f', '#c45a00', '#a2452f', '#7a3f8f'];

const $ = (id) => document.getElementById(id);
let state = loadState();
let settings = loadSettings();
let busy = false;
let controller = null;
let failed = false; // 마지막 요청이 실패해 다시 보내기를 기다리는 중

// ───────────── 시작 화면 ─────────────
function showSetup() {
  $('app').hidden = true;
  $('setup').hidden = false;
  const hasKey = MOCK || !!getKey();
  $('keyBlock').hidden = hasKey;
  $('levelBlock').hidden = !hasKey;
  $('keyRemember').checked = settings.remember;
  if (!hasKey) $('keyInput').focus();
}

function showApp() {
  $('setup').hidden = true;
  $('app').hidden = false;
  $('mockChip').hidden = !MOCK;
  renderAll();
  $('input').focus();
}

function route() {
  if ((!MOCK && !getKey()) || !state.level) showSetup();
  else showApp();
}

$('consoleLink').href = CONFIG.consoleKeyUrl;

$('keyCheck').addEventListener('click', async () => {
  const key = $('keyInput').value.trim();
  const msg = $('keyMsg');
  if (!key) return setMsg(msg, 'API 키를 붙여 넣어 주세요.', 'err');
  if (!/^sk-ant-/.test(key)) return setMsg(msg, 'Anthropic API 키는 보통 sk-ant- 로 시작합니다. 다시 확인해 주세요.', 'err');
  $('keyCheck').disabled = true;
  setMsg(msg, '키를 확인하는 중입니다…');
  try {
    await checkKey(key);
    settings.remember = $('keyRemember').checked;
    saveSettings(settings);
    setKey(key, settings.remember);
    $('keyInput').value = '';
    setMsg(msg, '키가 확인되었습니다.', 'ok');
    route();
  } catch (e) {
    const text = e?.status === 401 ? '키가 맞지 않습니다. 콘솔에서 복사한 키 전체를 빠짐없이 다시 붙여 넣어 주세요.' : friendlyError(e);
    setMsg(msg, text, 'err');
  } finally {
    $('keyCheck').disabled = false;
  }
});
$('keyInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('keyCheck').click();
});

for (const b of document.querySelectorAll('.btn.level')) {
  b.addEventListener('click', () => {
    state.level = b.dataset.level;
    persist();
    route();
  });
}

// ───────────── 설정 ─────────────
for (const m of CONFIG.models) {
  const o = document.createElement('option');
  o.value = m.id;
  o.textContent = m.label;
  $('modelSelect').append(o);
}
$('modelSelect').value = settings.model;
$('modelSelect').addEventListener('change', () => {
  settings.model = $('modelSelect').value;
  settings.modelChosen = true;
  saveSettings(settings);
});
$('settingsBtn').addEventListener('click', () => {
  const open = $('settings').hidden;
  $('settings').hidden = !open;
  $('settingsBtn').setAttribute('aria-expanded', String(open));
});
$('clearKey').addEventListener('click', () => {
  clearKey();
  $('settings').hidden = true;
  route();
});

// ───────────── 저장 ─────────────
function persist() {
  const ok = saveState(state);
  const el = $('saveStatus');
  if (ok) {
    const t = new Date(state.updatedAt);
    el.textContent = `이 브라우저에만 저장됨 · ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    el.classList.remove('err');
  } else {
    el.textContent = '브라우저 저장 공간이 가득 찼어요 — 백업 파일을 저장해 주세요';
    el.classList.add('err');
  }
}

function setMsg(el, text, kind) {
  el.textContent = text || '';
  el.className = 'msg' + (kind ? ' ' + kind : '');
}

// ───────────── 그리기 ─────────────
function renderAll() {
  $('levelChip').textContent = state.level === '고' ? '고등학교판' : '중학교판';
  renderLog();
  renderStep();
  renderFiles();
  $('refsPaste').value = state.refs;
  updateButtons();
}

function bubble(cls) {
  const el = document.createElement('div');
  el.className = 'bubble ' + cls;
  $('log').append(el);
  return el;
}

function renderLog() {
  $('log').replaceChildren();
  const g = bubble('ai greet');
  g.textContent = CONFIG.greeting; // 화면에만 보이고 대화 기록에는 넣지 않는다
  for (const m of state.msgs) {
    if (m.role === 'user') bubble('me').textContent = m.content;
    else renderAssistant(bubble('ai'), m.content);
  }
  if (failed) showErrorBox(lastError);
  scrollDown(true);
  checkLong();
}

function scrollDown(force) {
  const log = $('log');
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
  if (force || near) log.scrollTop = log.scrollHeight;
}

function renderStep() {
  const n = state.step;
  const name = n ? CONFIG.steps[n - 1] : '시작 전';
  const badge = $('stepBadge');
  badge.textContent = `STEP ${n}/9 · ${name}`;
  badge.style.setProperty('--step-color', n ? STEP_COLORS[n - 1] : '#8a94a6');
  const ol = $('steps');
  ol.replaceChildren();
  CONFIG.steps.forEach((label, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', STEP_COLORS[i]);
    if (i + 1 < n) li.className = 'done';
    if (i + 1 === n) li.className = 'now';
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = i + 1 < n ? '✓' : String(i + 1);
    li.append(num, document.createTextNode(label));
    ol.append(li);
  });
}

function updateButtons() {
  $('send').hidden = busy;
  $('stop').hidden = !busy;
  for (const b of $('quick').children) b.disabled = busy;
  $('newChat').disabled = busy;
  $('backupLoad').disabled = busy;
}

function checkLong() {
  const total = state.msgs.reduce((s, m) => s + m.content.length, 0);
  $('longTip').hidden = total < CONFIG.longConversationChars;
}

for (const q of CONFIG.quickReplies) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = q;
  b.addEventListener('click', () => send(q));
  $('quick').append(b);
}

// ───────────── 대화 ─────────────
let lastError = '';

function showErrorBox(text) {
  const box = document.createElement('div');
  box.className = 'err-box';
  box.id = 'errBox';
  const span = document.createElement('span');
  span.textContent = text;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn';
  retry.textContent = '다시 보내기';
  retry.addEventListener('click', () => request());
  box.append(span, retry);
  $('log').append(box);
}

function clearErrorBox() {
  $('errBox')?.remove();
  failed = false;
  lastError = '';
}

function noteLine(text) {
  const el = document.createElement('div');
  el.className = 'note-line';
  el.textContent = text;
  $('log').append(el);
}

async function send(text) {
  text = String(text || '').trim();
  if (!text || busy) return;
  if (!MOCK && !getKey()) return route();
  clearErrorBox();
  state.msgs.push({ role: 'user', content: text });
  persist();
  bubble('me').textContent = text;
  scrollDown(true);
  $('input').value = '';
  await request();
}

async function request() {
  if (busy) return;
  // 보낼 질문이 없으면(마지막이 AI 답변이면) 요청하지 않는다: 요청은 늘 선생님 메시지로 끝나야 한다
  if (state.msgs.at(-1)?.role !== 'user') {
    clearErrorBox();
    noteLine('보낼 질문이 없습니다. 메시지를 입력하거나 빠른 답변을 눌러 주세요.');
    return;
  }
  clearErrorBox();
  busy = true;
  updateButtons();
  controller = new AbortController();

  const el = bubble('ai');
  const wait = document.createElement('div');
  wait.className = 'thinking';
  wait.textContent = 'Claude가 생각하는 중';
  el.append(wait);
  scrollDown(true);

  let text = '';
  let frame = 0;
  const paint = () => {
    frame = 0;
    renderAssistant(el, text);
    scrollDown(false);
  };

  try {
    const { stopReason } = await streamReply({
      apiKey: getKey(),
      model: settings.model,
      system: buildSystem(state.level, state.files, state.refs),
      messages: buildMessages(state.msgs),
      signal: controller.signal,
      mock: MOCK,
      onText: (t) => {
        text += t;
        if (!frame) frame = requestAnimationFrame(paint);
      },
    });
    if (frame) cancelAnimationFrame(frame);
    if (stopReason === 'refusal' && !text.trim()) {
      el.remove();
      failed = true;
      lastError = 'Claude가 이 요청에 답하지 않았습니다. 표현을 조금 바꿔 다시 보내 주세요.';
      showErrorBox(lastError);
    } else {
      renderAssistant(el, text);
      finishReply(text);
      if (stopReason === 'max_tokens') noteLine('답변이 길어 중간에 끊겼어요. 「이어서」를 눌러 주세요.');
    }
  } catch (e) {
    if (frame) cancelAnimationFrame(frame);
    if (isAbort(e)) {
      if (text.trim()) {
        renderAssistant(el, text);
        finishReply(text);
        noteLine('답변을 멈췄습니다.');
      } else {
        el.remove();
        noteLine('답변을 멈췄습니다. 메시지를 고쳐 다시 보내거나 「다시 보내기」를 눌러 주세요.');
        failed = true;
        lastError = '보낸 메시지에 아직 답을 받지 못했습니다.';
        showErrorBox(lastError);
      }
    } else {
      // 일부만 받은 답변은 화면에만 남기고 기록에는 넣지 않는다 → 「다시 보내기」가 같은 질문을 다시 보낸다
      if (text.trim()) {
        renderAssistant(el, text);
        el.classList.add('partial');
        const tag = document.createElement('div');
        tag.className = 'partial-label';
        tag.textContent = '오류로 끊긴 답변 (대화 기록에는 남지 않습니다)';
        el.prepend(tag);
      } else el.remove();
      failed = true;
      lastError = friendlyError(e);
      showErrorBox(lastError);
    }
  } finally {
    busy = false;
    controller = null;
    updateButtons();
    scrollDown(false);
  }
}

function finishReply(text) {
  state.msgs.push({ role: 'assistant', content: text });
  const n = detectStep(text);
  if (n && n !== state.step) {
    const up = n > state.step;
    state.step = n;
    renderStep();
    if (up) {
      const tip = $('backupTip');
      tip.textContent = `STEP ${n}(으)로 넘어왔습니다. 지금 백업 파일을 저장해 두면 안전합니다.`;
      tip.hidden = false;
    }
  }
  persist();
  checkLong();
}

$('send').addEventListener('click', () => send($('input').value));
$('stop').addEventListener('click', () => controller?.abort());
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send($('input').value);
  }
});

// 새 대화: 두 번 눌러야 지워진다
let armTimer = 0;
$('newChat').addEventListener('click', () => {
  const b = $('newChat');
  if (!b.classList.contains('armed')) {
    b.classList.add('armed', 'danger');
    b.textContent = '한 번 더 누르면 지워져요 (먼저 백업 권장)';
    armTimer = setTimeout(disarm, 5000);
    return;
  }
  disarm();
  const keep = { refs: state.refs, files: state.files };
  state = { ...emptyState(), ...keep };
  clearErrorBox();
  $('backupTip').hidden = true;
  persist();
  route(); // 학교급을 다시 고른다
});
function disarm() {
  clearTimeout(armTimer);
  const b = $('newChat');
  b.classList.remove('armed', 'danger');
  b.textContent = '새 대화';
}

// ───────────── 참고 자료 ─────────────
function fileChars() {
  return state.files.reduce((s, f) => s + f.chars, 0);
}

function renderFiles() {
  const ul = $('fileList');
  ul.replaceChildren();
  state.files.forEach((f, i) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = f.name;
    name.title = f.name;
    const info = document.createElement('span');
    info.textContent = `${f.chars.toLocaleString()}자`;
    li.append(name, info);
    if (f.truncated) {
      const w = document.createElement('span');
      w.className = 'warn';
      w.textContent = '일부만 넣었습니다';
      li.append(w);
    }
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '삭제';
    del.setAttribute('aria-label', `${f.name} 삭제`);
    del.addEventListener('click', () => {
      state.files.splice(i, 1);
      persist();
      renderFiles();
    });
    li.append(del);
    ul.append(li);
  });
  const total = fileChars() + state.refs.length;
  $('refTotal').textContent = `합계 ${total.toLocaleString()} / ${CONFIG.refsCharLimit.toLocaleString()}자`;
}

async function addFiles(list) {
  const msg = $('refMsg');
  const notes = [];
  for (const file of list) {
    setMsg(msg, `${file.name} 읽는 중…`);
    try {
      let text = await extractText(file);
      const room = CONFIG.refsCharLimit - fileChars() - state.refs.length;
      if (room <= 0) {
        notes.push(`${file.name}: 참고 자료 상한(${CONFIG.refsCharLimit.toLocaleString()}자)에 닿아 넣지 못했습니다. 다른 파일을 지운 뒤 다시 올려 주세요.`);
        continue;
      }
      let truncated = false;
      if (text.length > room) {
        text = text.slice(0, room);
        truncated = true;
      }
      state.files.push({ name: file.name, text, chars: text.length, truncated });
      notes.push(truncated ? `${file.name}: 너무 길어 앞부분 ${text.length.toLocaleString()}자만 넣었습니다.` : `${file.name}: ${text.length.toLocaleString()}자를 읽었습니다.`);
    } catch (e) {
      notes.push(`${file.name}: ${e instanceof RefError ? e.message : '파일을 읽지 못했습니다.'}`);
    }
  }
  persist();
  renderFiles();
  setMsg(msg, notes.join(' '), notes.some((n) => /못|없습니다|읽을 수|만 올릴/.test(n)) ? 'err' : 'ok');
}

$('fileInput').addEventListener('change', (e) => {
  addFiles(Array.from(e.target.files || []));
  e.target.value = '';
});
const drop = $('drop');
drop.addEventListener('dragover', (e) => {
  e.preventDefault();
  drop.classList.add('over');
});
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('over');
  addFiles(Array.from(e.dataTransfer?.files || []));
});

let pasteTimer = 0;
$('refsPaste').addEventListener('input', () => {
  const ta = $('refsPaste');
  const room = CONFIG.refsCharLimit - fileChars();
  if (ta.value.length > room) {
    ta.value = ta.value.slice(0, Math.max(0, room));
    setMsg($('refMsg'), `붙여 넣은 글이 상한을 넘어 ${Math.max(0, room).toLocaleString()}자까지만 넣었습니다.`, 'err');
  }
  clearTimeout(pasteTimer);
  pasteTimer = setTimeout(() => {
    state.refs = ta.value;
    persist();
    renderFiles();
  }, 400);
});

// ───────────── 백업 ─────────────
$('backupSave').addEventListener('click', () => {
  const { name, blob } = backupFile(state);
  download(name, blob);
  setMsg($('backupMsg'), `${name} 파일을 내려받았습니다.`, 'ok');
  $('backupTip').hidden = true;
});

$('backupLoad').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const next = parseBackup(await file.text());
  if (!next) return setMsg($('backupMsg'), '이 앱에서 저장한 백업 파일이 아닙니다.', 'err');
  keepPrevious();
  state = next;
  clearErrorBox();
  persist();
  setMsg($('backupMsg'), `백업을 불러왔습니다. (STEP ${state.step}, 메시지 ${state.msgs.length}개) 이어서 대화하세요.`, 'ok');
  route();
});

// ───────────── Word · 패들렛 ─────────────
$('wordSave').addEventListener('click', async () => {
  const md = findStep7(state.msgs);
  if (!md) return setMsg($('wordMsg'), '아직 STEP 7 최종 통합 문서가 없습니다. STEP 7까지 진행한 뒤 눌러 주세요.', 'err');
  try {
    const blob = await makeDocx(md);
    const name = `질문기반수업_${safeFileName(firstTitle(md))}.docx`;
    download(name, blob);
    setMsg($('wordMsg'), `${name} 파일을 내려받았습니다. 아래 패들렛에 올려 주세요.`, 'ok');
  } catch {
    setMsg($('wordMsg'), 'Word 파일을 만들지 못했습니다. 백업 파일을 저장해 두고 다시 시도해 주세요.', 'err');
  }
});
$('padletLink').href = CONFIG.padletUrl;
$('padletLink').textContent = CONFIG.padletLabel;

window.addEventListener('beforeunload', (e) => {
  if (busy) e.preventDefault();
});

route();
