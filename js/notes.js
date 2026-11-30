// Zawaya HQ v2 — «أوراقنا» notes board: a magnet board with a hanging gold line («الحبل»),
// face magnets, a task tray («صينية المهام») and per-field synced writes. Built by Sanad.
// Safety: every dynamic string goes through esc() before it reaches markup.
// Data: notes.{id} = {text, items, color, by, pinned, order, link, archived, created_at, updated_at, updated_by}
import * as core from './core.js';

const {S, write, on, esc} = core;

/* ---------------- constants ---------------- */
const COLORS = [['lemon', 'ليموني'], ['peach', 'خوخي'], ['rose', 'وردي'], ['mint', 'نعناعي'], ['sky', 'سماوي'], ['lilac', 'خزامى']];
const CNAME = Object.fromEntries(COLORS);
const WHO = ['hassan', 'yaqeen', 'sanad'];
const WHO_NAME = {hassan: 'حسن', yaqeen: 'يقين', sanad: 'سند'};
const DEF_COLOR = {hassan: 'lemon', yaqeen: 'lilac', sanad: 'mint'};
const TILTS = [-1.6, -0.8, 0.9, 1.5];
const MAX_PIN = 3, MAX_ACTIVE = 80, MAX_TEXT = 1200, MAX_ITEMS = 20, PRUNE_DAYS = 60, LONG = 280;
const MSG_FULL = 'الحبل ممتلئ — أنزل ورقة أولاً';
const MSG_CAP = `اللوحة ممتلئة (${MAX_ACTIVE} ورقة) — أرشِفوا بعض الأوراق أولاً`;
const KIND = {
  task: {t: 'مهمة', go: 'task'}, plan: {t: 'خطة', go: 'plan'},
  entity: {t: 'جهة', go: 'ent'}, event: {t: 'موعد', go: 'event'},
};

/* ---------------- tiny helpers ---------------- */
const TZ = 'Asia/Muscat';
const fT = new Intl.DateTimeFormat('en-US', {timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true});
const fD = new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'});
const fWd = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, weekday: 'long'});
const fDm = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, day: 'numeric', month: 'long'});
/** 12-hour Muscat time: «6:08 م» (suffix mapped by hand, Latin digits). */
export function fmt12(x) {
  const d = x instanceof Date ? x : new Date(x);
  if (isNaN(d)) return '';
  const p = fT.formatToParts(d), g = t => p.find(q => q.type === t)?.value || '';
  return `${Number(g('hour')) || 12}:${g('minute')} ${/p/i.test(g('dayPeriod')) ? 'م' : 'ص'}`;
}
function stamp(iso) {
  const d = new Date(iso); if (!iso || isNaN(d)) return '';
  const diff = Math.round((Date.parse(fD.format(new Date())) - Date.parse(fD.format(d))) / 864e5);
  const day = diff === 0 ? 'اليوم' : diff === 1 ? 'أمس' : diff > 1 && diff < 7 ? fWd.format(d) : fDm.format(d);
  return `${day} ${fmt12(d)}`;
}
const nowISO = () => (core.nowISO ? core.nowISO() : new Date(Date.now() + 4 * 3600e3).toISOString().replace(/\.\d+Z$/, '+04:00'));
const newId = () => (core.uid ? core.uid('n') : `n-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);
const calm = () => (core.calm ? core.calm() : matchMedia('(prefers-reduced-motion: reduce)').matches);
const toast = (t, pose = 'robot-1', action) => {try {core.toast?.(t, pose, action);} catch (e) {console.warn(e);}};
const num = v => (Number.isFinite(+v) ? +v : 0);
const excerpt = (s, n = 40) => {const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t || 'ورقة';};
const hash = s => {let h = 2166136261; for (const c of String(s)) {h ^= c.charCodeAt(0); h = Math.imul(h, 16777619);} return h >>> 0;};
const tilt = id => TILTS[hash(id) % TILTS.length];
const whoOf = n => (WHO.includes(n?.by) ? n.by : 'sanad');
const colorOf = n => (CNAME[n?.color] ? n.color : DEF_COLOR[whoOf(n)]);
const avOf = w => {const a = core.PEOPLE?.[w]?.av; return typeof a === 'string' && a ? a : `assets/trio/${w === 'sanad' ? 'robot' : w}-1.webp`;};
const nameOf = w => core.PEOPLE?.[w]?.name || WHO_NAME[w] || '';
const visible = el => !!el && el.isConnected && el.getClientRects().length > 0 && !el.closest('[hidden]');
const finePointer = () => matchMedia('(pointer: fine)').matches;
const editable = el => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);

const ic = (d, cls = '') => `<svg class="nb-i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const I = {
  plus: ic('M12 5v14M5 12h14'),
  pin: ic('M9 3.5h6l-1 6.5 3 3H7l3-3zM12 13v7.5'),
  link: ic('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  task: ic('M4.5 4.5h15v15h-15zM8.5 12l2.5 2.5 4.5-5'),
  archive: ic('M4 7.5h16M5.5 7.5l1 12h11l1-12M9 4h6M10 12h4'),
  restore: ic('M4.5 12a7.5 7.5 0 1 0 2.6-5.7M4.5 4v4.5H9'),
  trash: ic('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),
  up: ic('M12 19V5M6.5 10.5 12 5l5.5 5.5'),
  down: ic('M12 5v14M6.5 13.5 12 19l5.5-5.5'),
  edit: ic('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),
  dots: ic('M6 12h.01M12 12h.01M18 12h.01', 'nb-i--dots'),
  close: ic('M6 6l12 12M18 6 6 18'),
  tray: ic('M3 13h5l1.2 3h5.6l1.2-3h5M5 13l2-8h10l2 8v6.5H5z'),
  plan: ic('M4 6.5 9 4.5l6 2 5-2v13l-5 2-6-2-5 2zM9 4.5v13M15 6.5v13'),
  entity: ic('M4 20h16M6 20V9.5l6-4.5 6 4.5V20M10 20v-5h4v5'),
  event: ic('M5 6h14v14H5zM5 10.5h14M9 3.5v4M15 3.5v4'),
  check: ic('M5 12.5 9.5 17 19 7.5'),
  search: ic('M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13zM15.5 15.5 20 20'),
};
const KIND_ICON = {task: I.task, plan: I.plan, entity: I.entity, event: I.event};

/* ---------------- state accessors ---------------- */
const notesMap = () => (S.state && S.state.notes && typeof S.state.notes === 'object' ? S.state.notes : {});
const allNotes = () => Object.entries(notesMap()).filter(([, n]) => n && typeof n === 'object').map(([id, n]) => ({...n, id}));
const byOrder = (a, b) => (num(a.order) - num(b.order)) || String(b.created_at || '').localeCompare(String(a.created_at || '')) || a.id.localeCompare(b.id);
const activeNotes = () => allNotes().filter(n => !n.archived).sort(byOrder);
const archivedNotes = () => allNotes().filter(n => n.archived).sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
const pinnedNotes = () => activeNotes().filter(n => n.pinned);
const getNote = id => (id && notesMap()[id]) || null;
const minOrder = () => {const a = allNotes(); return a.length ? Math.min(...a.map(n => num(n.order))) : 0;};

export function noteCount() {
  const a = activeNotes();
  return {active: a.length, pinned: a.filter(n => n.pinned).length};
}

function linkTarget(link) {
  if (!link || !KIND[link.kind]) return null;
  const st = S.state || {};
  const src = {task: st.tasks, plan: st.plans, entity: st.entities, event: st.events}[link.kind] || {};
  const x = src[link.id];
  return {kind: link.kind, id: link.id, ok: !!x, name: x ? (x.title || x.name || link.id) : 'عنصر محذوف'};
}

function splitText(n) {
  const text = String(n.text || '').trim();
  const items = Array.isArray(n.items) ? n.items : [];
  if (!text) return {title: '', rest: ''};
  const lines = text.split('\n');
  if (lines.length > 1 && lines[0].trim()) return {title: lines[0].trim(), rest: lines.slice(1).join('\n').trim()};
  if (items.length && text.length <= 80) return {title: text, rest: ''};
  return {title: '', rest: text};
}
/** checklist <-> textarea: «- بند» / «[] بند» are open, «[x] بند» is done */
const composeText = n => {
  const items = Array.isArray(n.items) ? n.items : [];
  return String(n.text || '') + (items.length ? (n.text ? '\n' : '') + items.map(i => (i.done ? '[x] ' : '- ') + i.t).join('\n') : '');
};
function parseText(raw) {
  const items = [], keep = [];
  for (const l of String(raw || '').replace(/\r/g, '').split('\n')) {
    const m = l.match(/^\s*(?:[-–•*]|\[\s?\]|\[([xX✓✔])\])\s+(.+)$/);
    if (m && items.length < MAX_ITEMS) items.push({t: m[2].trim().slice(0, 200), done: !!m[1]});
    else keep.push(l);
  }
  return {text: keep.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXT), items};
}
const sameItems = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

/* ---------------- UI state ---------------- */
const U = {
  root: null, f: 'all', edit: null, draft: null, archOpen: false, dirty: false, swayed: false,
  pendingOpen: null, pendingNew: false, fresh: null, flash: null, confirmDel: null, lastDragEnd: 0, downInEditor: 0,
};
const strips = new Set();
const bound = new WeakSet();
let globalBound = false;

/* ---------------- render: board ---------------- */
export function mountNotes(root) {
  if (!root) return;
  if (U.root !== root) {U.root = root; U.swayed = false;}
  bindRoot(root);
  bindGlobal();
  if (U.edit && root.querySelector('.note.is-editing')) {U.dirty = true; return;}
  render();
  if (U.pendingOpen) {const id = U.pendingOpen; U.pendingOpen = null; openNote(id);}
}
export function renderNotes() {render();}

function render() {
  const root = U.root; if (!root) return;
  U.dirty = false;
  if (!S.state) {root.innerHTML = '<div class="nb nb--loading" aria-busy="true"><div class="nb-board"><p class="nb-loading">جارٍ تحميل الأوراق…</p></div></div>'; return;}
  const focus = focusKey(root);
  const list = activeNotes();
  const hung = list.filter(n => n.pinned).slice(0, MAX_PIN);
  const hungIds = new Set(hung.map(n => n.id));
  let field = list.filter(n => !hungIds.has(n.id));
  const counts = {all: field.length};
  for (const w of WHO) counts[w] = field.filter(n => whoOf(n) === w).length;
  if (U.f !== 'all') field = field.filter(n => whoOf(n) === U.f);
  if (U.draft) field = [U.draft, ...field];
  const arch = archivedNotes();
  const sway = !U.swayed && !calm(); U.swayed = true;

  const chips = [['all', 'الكل'], ...WHO.map(w => [w, nameOf(w)])].map(([k, t]) =>
    `<button type="button" class="nb-chip${U.f === k ? ' is-on' : ''}" data-act="filter" data-f="${k}" aria-pressed="${U.f === k}">${k === 'all' ? '' : `<span class="nb-face nb-face--${k}" aria-hidden="true"><img src="${esc(avOf(k))}" alt="" loading="lazy" decoding="async"></span>`}<span>${t}</span><b class="nb-chip__n">${counts[k]}</b></button>`).join('');

  const n = hung.length;
  const hungHTML = hung.map((x, i) => {
    const t = (i + 0.5) / n, dy = n > 1 ? Math.round(9 * (1 - (2 * t - 1) ** 2)) : 9;
    return noteHTML(x, 'line', i, dy, sway);
  }).join('');
  const empty = !list.length && !U.draft;
  const fieldEmpty = !field.length && !empty;

  root.innerHTML = `<div class="nb" data-nb>
    <div class="nb-head">
      <div class="nb-title"><h2 class="nb-h">أوراقنا</h2><p class="nb-sub">${list.length ? `${list.length} ورقة على اللوحة · ${hung.length}/${MAX_PIN} على الحبل` : 'لوحة مشتركة لحسن ويقين وسند'}</p></div>
      <div class="nb-chips" role="group" aria-label="من علّق الورقة">${chips}</div>
    </div>
    <div class="nb-board">
      <div class="nb-line${n >= MAX_PIN ? ' is-full' : ''}" data-zone="line" aria-label="الحبل — الأوراق المثبّتة">
        <svg class="nb-rope" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M1 5 Q50 22 99 5"/></svg>
        <span class="nb-hook nb-hook--a" aria-hidden="true"></span><span class="nb-hook nb-hook--b" aria-hidden="true"></span>
        <div class="nb-line__row" data-zone="line">${hungHTML || `<p class="nb-line__empty">الحبل فاضي — علّقوا عليه أهم ${MAX_PIN} أوراق ${I.pin}</p>`}</div>
        <p class="nb-line__full" aria-hidden="true">${MSG_FULL}</p>
      </div>
      <div class="nb-field" data-zone="field">
        <button type="button" class="nb-add" data-act="new" aria-label="ورقة جديدة (اختصار N)">${I.plus}<span>ورقة جديدة</span></button>
        ${field.map((x, i) => noteHTML(x, 'field', i)).join('')}
        ${empty ? `<div class="nb-empty"><img class="nb-empty__bot" src="${esc(avOf('sanad'))}" alt="سند" decoding="async"><p class="nb-bubble">علّقوا أول ورقة! فكرة، رقم، تذكير…</p></div>` : ''}
        ${fieldEmpty ? `<p class="nb-none">${U.f === 'all' ? 'كل الأوراق على الحبل الآن.' : `لا أوراق من ${nameOf(U.f)} بعد.`}</p>` : ''}
      </div>
      <div class="nb-tray" data-zone="tray">${I.tray}<span><b>صينية المهام</b> <span class="nb-tray__fine">${finePointer() ? 'اسحب ورقة هنا لتصير مهمة' : 'اسحب ورقة هنا (ضغطة مطوّلة) أو اختر «حوّلها مهمة» من قائمتها'}</span></span></div>
    </div>
    <details class="nb-arch"${U.archOpen ? ' open' : ''}>
      <summary class="nb-chip nb-arch__sum">${I.archive}<span>الأرشيف (${arch.length})</span></summary>
      <div class="nb-arch__list">${arch.length ? arch.map(archHTML).join('') : '<p class="nb-none">الأرشيف فاضي.</p>'}</div>
    </details>
  </div>`;
  if (U.edit) {
    const ta = root.querySelector('.note.is-editing textarea');
    if (ta) autosize(ta);
  }
  if (U.fresh) {noteEl(U.fresh)?.classList.add('is-new'); U.fresh = null;}
  if (U.flash) {const el = noteEl(U.flash) || root.querySelector(`.nb-arow[data-id="${CSS.escape(U.flash)}"]`); if (el) {el.classList.add('is-flash'); setTimeout(() => el.classList.remove('is-flash'), 1800);} U.flash = null;}
  restoreFocus(root, focus);
  renderStrips();
}

function noteHTML(n, where, i, dy, sway) {
  const c = colorOf(n), who = whoOf(n);
  const editing = U.edit?.id === n.id;
  const color = editing ? U.edit.color : c;
  const items = Array.isArray(n.items) ? n.items : [];
  const len = String(n.text || '').length + items.reduce((a, x) => a + String(x.t).length + 8, 0);
  const cls = ['note', `note--${color}`, where === 'line' ? 'note--hung' : 'note--field', where === 'field' && i % 2 ? 'nb-alt' : '',
    editing ? 'is-editing' : '', n.link ? 'is-linked' : '', len > LONG && !editing ? 'note--long' : '', sway ? 'nb-sway' : ''].filter(Boolean).join(' ');
  const lt = linkTarget(n.link);
  const label = `ورقة من ${nameOf(who)}${n.pinned ? '، على الحبل' : ''}: ${excerpt(n.text || items[0]?.t, 80)}`;
  const fast = where === 'line'
    ? `<span class="note__pin" aria-hidden="true"></span>`
    : `<span class="note__mag nb-face nb-face--${who}" aria-hidden="true"><img src="${esc(avOf(who))}" alt="" loading="lazy" decoding="async"></span>`;
  return `<article class="${cls}" data-id="${esc(n.id)}" data-where="${where}" style="--tilt:${tilt(n.id)}deg${dy != null ? `;--dy:${dy}px` : ''}"
    tabindex="0" aria-label="${esc(label)}"${editing ? '' : ' aria-describedby="nb-help"'}>
    ${fast}${lt ? '<span class="note__tape" aria-hidden="true"></span>' : ''}
    ${editing ? editorHTML(n) : bodyHTML(n, who, lt, where)}
  </article>`;
}

function bodyHTML(n, who, lt, where) {
  const {title, rest} = splitText(n);
  const items = Array.isArray(n.items) ? n.items : [];
  const done = items.filter(x => x.done).length;
  return `<div class="note__body">
      ${title ? `<p class="note__t">${esc(title)}</p>` : ''}
      ${rest ? `<p class="note__x">${esc(rest)}</p>` : ''}
      ${!title && !rest && !items.length ? '<p class="note__x note__x--empty">ورقة فاضية — اضغط للكتابة</p>' : ''}
      ${items.length ? `<ul class="note__list" aria-label="قائمة ${done}/${items.length}">${items.map((it, k) =>
        `<li><button type="button" class="note__ck${it.done ? ' is-done' : ''}" role="checkbox" aria-checked="${!!it.done}" data-act="tick" data-i="${k}"><span class="note__box" aria-hidden="true">${I.check}</span><span class="note__it">${esc(it.t)}</span></button></li>`).join('')}</ul>` : ''}
    </div>
    <footer class="note__foot">
      ${where === 'line' ? `<span class="nb-face nb-face--${who} nb-face--sm" aria-hidden="true"><img src="${esc(avOf(who))}" alt="" loading="lazy"></span>` : ''}
      <span class="note__meta">${esc(nameOf(who))} · <bdi>${esc(stamp(n.updated_at || n.created_at))}</bdi>${items.length ? ` · <span class="note__prog">${done}/${items.length}</span>` : ''}</span>
      ${lt ? `<button type="button" class="note__link${lt.ok ? '' : ' is-gone'}" data-act="go-link" title="افتح ${KIND[lt.kind].t}: ${esc(lt.name)}" aria-label="افتح ال${KIND[lt.kind].t} المرتبطة: ${esc(lt.name)}">${KIND_ICON[lt.kind]}<span>${esc(excerpt(lt.name, 22))}</span></button>` : ''}
      <button type="button" class="note__more" data-act="menu" aria-haspopup="menu" aria-label="خيارات الورقة">${I.dots}</button>
    </footer>`;
}

function editorHTML(n) {
  const e = U.edit, id = esc(n.id);
  return `<div class="note__edit">
    <label class="nb-sr" for="nb-ta-${id}">نص الورقة</label>
    <textarea id="nb-ta-${id}" class="note__ta" maxlength="${MAX_TEXT + 400}" rows="4" dir="auto" enterkeyhint="enter"
      placeholder="اكتب هنا… السطر الأول يصير عنواناً، وسطر يبدأ بـ «- » يصير بنداً">${esc(composeText(n))}</textarea>
    <div class="note__sw" role="radiogroup" aria-label="لون الورقة">
      ${COLORS.map(([k, t]) => `<button type="button" class="nb-sw note--${k}" role="radio" aria-checked="${k === e.color}" data-act="color" data-c="${k}" aria-label="${t}" title="${t}"></button>`).join('')}
    </div>
    <p class="note__hint">اللون: <b data-cname>${CNAME[e.color]}</b> · <span>سطر يبدأ بـ «- » يصير بنداً</span></p>
    <div class="note__tools">
      <button type="button" class="nb-tbtn${e.pinned ? ' is-on' : ''}" data-act="pin-edit" aria-pressed="${e.pinned}">${I.pin}<span>${e.pinned ? 'أنزلها' : 'علّقها على الحبل'}</span></button>
      <button type="button" class="nb-tbtn" data-act="add-item">${I.check}<span>بند</span></button>
      <span class="nb-grow"></span>
      <button type="button" class="nb-tbtn" data-act="cancel">إلغاء</button>
      <button type="button" class="nb-tbtn nb-tbtn--gold" data-act="save">تم</button>
    </div>
  </div>`;
}

function archHTML(n) {
  const who = whoOf(n), c = colorOf(n);
  const confirm = U.confirmDel === n.id;
  return `<div class="nb-arow note--${c}" data-id="${esc(n.id)}">
    <span class="nb-face nb-face--${who} nb-face--sm" aria-hidden="true"><img src="${esc(avOf(who))}" alt="" loading="lazy"></span>
    <span class="nb-arow__t"><b>${esc(excerpt(n.text || n.items?.[0]?.t, 70))}</b><small>${esc(nameOf(who))} · ${esc(stamp(n.updated_at || n.created_at))}${n.link?.kind === 'task' ? ' · صارت مهمة' : ''}</small></span>
    <button type="button" class="nb-tbtn" data-act="restore">${I.restore}<span>استرجاع</span></button>
    <button type="button" class="nb-tbtn nb-tbtn--danger${confirm ? ' is-on' : ''}" data-act="purge">${I.trash}<span>${confirm ? 'تأكيد الحذف' : 'حذف نهائي'}</span></button>
  </div>`;
}

const noteEl = id => (U.root && id ? U.root.querySelector(`.note[data-id="${CSS.escape(id)}"]`) : null);
function focusKey(root) {
  const a = document.activeElement; if (!a || !root.contains(a)) return null;
  const host = a.closest('[data-id]');
  return {id: host?.dataset.id || null, act: a.dataset.act || null, i: a.dataset.i ?? null, f: a.dataset.f ?? null, note: a.classList.contains('note')};
}
function restoreFocus(root, k) {
  if (!k) return;
  let el = null;
  const host = k.id ? root.querySelector(`[data-id="${CSS.escape(k.id)}"]`) : root;
  if (host && k.note) el = host;
  else if (host && k.act) el = host.querySelector(`[data-act="${k.act}"]${k.i != null ? `[data-i="${k.i}"]` : ''}${k.f != null ? `[data-f="${k.f}"]` : ''}`) || (k.id ? host : null);
  el?.focus({preventScroll: true});
}
function autosize(ta) {ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, innerHeight * 0.6) + 'px';}

/* ---------------- render: Today strip ---------------- */
export function renderPinned(root) {
  if (!root) return;
  strips.add(root);
  if (!bound.has(root)) {
    bound.add(root);
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-go]'); if (!b) return;
      location.hash = b.dataset.go;
    });
  }
  const hung = S.state ? pinnedNotes().slice(0, MAX_PIN) : [];
  root.innerHTML = `<div class="nb-strip">
    <svg class="nb-rope nb-rope--strip" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M1 4 Q50 16 99 4"/></svg>
    ${hung.length ? `<div class="nb-strip__row" role="list" aria-label="أوراق على الحبل">${hung.map(n => {
      const who = whoOf(n), {title, rest} = splitText(n);
      const items = Array.isArray(n.items) ? n.items : [];
      return `<button type="button" role="listitem" class="nb-mini note--${colorOf(n)}" style="--tilt:${tilt(n.id)}deg" data-go="#go=note:${esc(n.id)}" aria-label="افتح ورقة ${esc(nameOf(who))}: ${esc(excerpt(n.text || items[0]?.t, 60))}">
        <span class="note__pin" aria-hidden="true"></span>
        <span class="nb-mini__t">${esc(excerpt(title || rest || items[0]?.t || 'ورقة فاضية', 90))}</span>
        <span class="nb-mini__f"><span class="nb-face nb-face--${who} nb-face--sm" aria-hidden="true"><img src="${esc(avOf(who))}" alt="" loading="lazy"></span>${esc(nameOf(who))}${items.length ? ` · ${items.filter(x => x.done).length}/${items.length}` : ''}</span>
      </button>`;
    }).join('')}</div>`
    : `<div class="nb-strip__empty"><span>الحبل فاضي — علّق أهم ورقة من اللوحة لتظهر هنا.</span><button type="button" class="nb-tbtn nb-tbtn--gold" data-go="#go=note-new">${I.plus}<span>ورقة جديدة</span></button></div>`}
  </div>`;
}
function renderStrips() {for (const r of strips) {if (!r.isConnected) strips.delete(r); else renderPinned(r);}}

/* ---------------- data ops ---------------- */
function guard() {
  if (!S.state) return false;
  if (S.readonly) {toast('وضع العرض فقط — افتح رابط التعديل الخاص', 'robot-2'); return false;}
  return true;
}
const stampSets = id => [[['notes', id, 'updated_at'], nowISO()], [['notes', id, 'updated_by'], S.me]];
function pruneDeletes() {
  const cut = Date.now() - PRUNE_DAYS * 864e5;
  return allNotes().filter(n => n.archived && Date.parse(n.updated_at || n.created_at || 0) < cut).map(n => ['notes', n.id]);
}

function createNote({id = newId(), text = '', items = [], color, by, pinned = false, link = null}) {
  const at = nowISO();
  if (pinned && pinnedNotes().length >= MAX_PIN) {toast(MSG_FULL, 'robot-2'); pinned = false;}
  const note = {text, items: items.length ? items : null, color, by, pinned: !!pinned, order: minOrder() - 1, link: link || null,
    archived: false, created_at: at, updated_at: at, updated_by: S.me};
  write([[['notes', id], note]], pruneDeletes(), `علّق ورقة: «${excerpt(text || items[0]?.t)}»`, 'note');
  return id;
}

export function newNote(opts = {}) {
  if (!guard()) return null;
  if (activeNotes().length >= MAX_ACTIVE) {toast(MSG_CAP, 'robot-2'); return null;}
  const by = WHO.includes(opts.by) ? opts.by : (WHO.includes(S.me) ? S.me : 'hassan');
  const color = CNAME[opts.color] ? opts.color : DEF_COLOR[by];
  const link = opts.link && KIND[opts.link.kind] && opts.link.id ? {kind: opts.link.kind, id: String(opts.link.id)} : null;
  if (opts.edit === false && (opts.text || opts.items?.length)) {
    const p = parseText(opts.text || '');
    const id = createNote({text: p.text, items: [...p.items, ...(opts.items || [])].slice(0, MAX_ITEMS), color, by, link, pinned: !!opts.pinned});
    U.fresh = id;
    return id;
  }
  if (U.edit) saveEdit({quiet: true});
  const id = newId();
  U.draft = {id, text: String(opts.text || '').slice(0, MAX_TEXT), items: null, color, by, pinned: false, link, order: -Infinity, created_at: nowISO(), updated_at: nowISO()};
  U.edit = {id, draft: true, color, pinned: false};
  if (U.f !== 'all' && U.f !== by) U.f = 'all';
  if (U.root && visible(U.root)) showEditor(id, true);
  else U.pendingNew = true;
  return id;
}

function showEditor(id, focus) {
  render();
  const el = noteEl(id); if (!el) return;
  el.scrollIntoView({block: 'center', behavior: calm() ? 'auto' : 'smooth'});
  const ta = el.querySelector('textarea');
  if (ta && focus) {ta.focus({preventScroll: true}); const L = ta.value.length; ta.setSelectionRange(L, L);}
}

function startEdit(id, focus = true) {
  const n = getNote(id); if (!n || !guard()) return;
  if (U.edit && U.edit.id !== id) saveEdit({quiet: true});
  if (U.edit?.id === id) return;
  U.edit = {id, draft: false, color: colorOf(n), pinned: !!n.pinned};
  showEditor(id, focus);
}

function saveEdit({quiet = false} = {}) {
  const e = U.edit; if (!e) return;
  const ta = noteEl(e.id)?.querySelector('textarea');
  const raw = ta ? ta.value : composeText(e.draft ? U.draft : getNote(e.id) || {});
  const {text, items} = parseText(raw);
  U.edit = null;
  if (e.draft) {
    const d = U.draft; U.draft = null;
    if (text || items.length) {
      if (activeNotes().length >= MAX_ACTIVE) toast(MSG_CAP, 'robot-2');
      else {createNote({id: e.id, text, items, color: e.color, by: d.by, pinned: e.pinned, link: d.link}); U.fresh = e.id;}
    }
  } else {
    const n = getNote(e.id);
    if (n) {
      if (!text && !items.length) {archive(e.id, 'الورقة فاضية — أرشفتها'); return;}
      const id = e.id, sets = [];
      let log = null;
      if (text !== String(n.text || '')) sets.push([['notes', id, 'text'], text]);
      if (!sameItems(items, n.items)) sets.push([['notes', id, 'items'], items.length ? items : null]);
      if (e.color !== n.color) sets.push([['notes', id, 'color'], e.color]);
      if (e.pinned !== !!n.pinned) {
        if (e.pinned && pinnedNotes().length >= MAX_PIN) toast(MSG_FULL, 'robot-2');
        else {sets.push([['notes', id, 'pinned'], e.pinned]); log = e.pinned ? `علّق ورقة على الحبل: «${excerpt(text)}»` : `أنزل ورقة من الحبل: «${excerpt(text)}»`;}
      }
      if (sets.length) write([...sets, ...stampSets(id)], [], log, 'note');
    }
  }
  const id = e.id;
  render();
  if (!quiet) noteEl(id)?.focus({preventScroll: true});
}
function cancelEdit() {
  const e = U.edit; if (!e) return;
  U.edit = null; if (e.draft) U.draft = null;
  render();
  if (!e.draft) noteEl(e.id)?.focus({preventScroll: true});
  else U.root?.querySelector('.nb-add')?.focus({preventScroll: true});
}

export function openNote(id) {
  const n = getNote(id);
  if (!n) {toast('الورقة غير موجودة — ربما حُذفت', 'robot-2'); return false;}
  if (!U.root || !visible(U.root)) {U.pendingOpen = id; return false;}
  if (U.edit && U.edit.id !== id) saveEdit({quiet: true});
  if (n.archived) {U.archOpen = true; U.flash = id; render(); U.root.querySelector(`.nb-arow[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({block: 'center'}); return true;}
  if (U.f !== 'all' && whoOf(n) !== U.f) U.f = 'all';
  U.flash = id;
  if (S.readonly) {render(); noteEl(id)?.scrollIntoView({block: 'center'}); return true;}
  U.edit = {id, draft: false, color: colorOf(n), pinned: !!n.pinned};
  showEditor(id, finePointer());
  return true;
}

function setPinned(id, on) {
  const n = getNote(id); if (!n || !guard()) return false;
  if (on && !n.pinned && pinnedNotes().length >= MAX_PIN) {toast(MSG_FULL, 'robot-2'); flashLine(); return false;}
  write([[['notes', id, 'pinned'], !!on], ...stampSets(id)], [], on ? `علّق ورقة على الحبل: «${excerpt(n.text || n.items?.[0]?.t)}»` : `أنزل ورقة من الحبل: «${excerpt(n.text || n.items?.[0]?.t)}»`, 'note');
  return true;
}
function flashLine() {const l = U.root?.querySelector('.nb-line'); if (l) {l.classList.remove('is-deny'); void l.offsetWidth; l.classList.add('is-deny');}}

function tick(id, k) {
  const n = getNote(id); if (!n || !guard()) return;
  const items = (Array.isArray(n.items) ? n.items : []).map(x => ({t: x.t, done: !!x.done}));
  if (!items[k]) return;
  items[k].done = !items[k].done;
  write([[['notes', id, 'items'], items], ...stampSets(id)]);
}

function archive(id, msg) {
  const n = getNote(id); if (!n || !guard()) return;
  const wasPinned = !!n.pinned;
  write([[['notes', id, 'archived'], true], [['notes', id, 'pinned'], false], ...stampSets(id)], [], `أرشف ورقة: «${excerpt(n.text || n.items?.[0]?.t)}»`, 'note');
  if (U.edit?.id === id) U.edit = null;
  render();
  toast(msg || 'أُرشفت الورقة', 'robot-1', {label: 'تراجع', fn: () => {
    const pin = wasPinned && pinnedNotes().length < MAX_PIN;
    write([[['notes', id, 'archived'], false], [['notes', id, 'pinned'], pin], ...stampSets(id)], [], `استرجع ورقة: «${excerpt(n.text)}»`, 'note');
  }});
}
function restore(id) {
  const n = getNote(id); if (!n || !guard()) return;
  if (activeNotes().length >= MAX_ACTIVE) {toast(MSG_CAP, 'robot-2'); return;}
  write([[['notes', id, 'archived'], false], [['notes', id, 'pinned'], false], [['notes', id, 'order'], minOrder() - 1], ...stampSets(id)], [], `استرجع ورقة: «${excerpt(n.text || n.items?.[0]?.t)}»`, 'note');
  U.fresh = id;
  toast('رجعت الورقة إلى اللوحة', 'robot-1');
}
function purge(id) {
  const n = getNote(id); if (!n || !guard()) return;
  if (U.confirmDel !== id) {
    U.confirmDel = id; render();
    clearTimeout(purge.t); purge.t = setTimeout(() => {if (U.confirmDel === id) {U.confirmDel = null; if (!U.edit) render();}}, 4000);
    return;
  }
  U.confirmDel = null;
  write([], [['notes', id]], `حذف ورقة نهائياً: «${excerpt(n.text || n.items?.[0]?.t)}»`, 'delete');
  toast('حُذفت الورقة نهائياً', 'hassan-4');
}

/** note → task (same schema as drawer.js newTask), then archive + link the note. Undo restores both. */
function toTask(id) {
  const n = getNote(id); if (!n || !guard()) return null;
  const {title, rest} = splitText(n);
  const items = Array.isArray(n.items) ? n.items : [];
  const ttl = excerpt(title || rest.split('\n')[0] || items[0]?.t || 'مهمة من ورقة', 120);
  const note = title ? rest : (rest.length > ttl.length ? rest : '');
  const tid = 'T-' + Date.now().toString(36).toUpperCase();
  const at = nowISO();
  const colSt = (core.COLS || []).find(c => c.id === 'today')?.st || 'now';
  const lk = n.link || null;
  const task = {title: ttl, column: 'today', rank: 0, owner: S.me === 'sanad' ? null : S.me, branch: 'task', status: colSt,
    entity: lk?.kind === 'entity' ? lk.id : null, plan: lk?.kind === 'plan' ? lk.id : null, due: null, due_label: null, note,
    checklist: items.map(x => ({text: x.t, done: !!x.done})), done_at: null,
    source: 'hq', off_board: true, updated_at: at, updated_by: S.me};
  const prev = {link: lk, pinned: !!n.pinned};
  const go = () => {
    write([[['tasks', tid], task], [['notes', id, 'archived'], true], [['notes', id, 'pinned'], false], [['notes', id, 'link'], {kind: 'task', id: tid}], ...stampSets(id)],
      [], `حوّل ورقة إلى مهمة: «${ttl}»`, 'note');
    if (U.edit?.id === id) U.edit = null;
    render();
    toast(`صارت مهمة في «اليوم» ✔ ${ttl}`, 'yaqeen-2', {label: 'تراجع', fn: () => {
      const pin = prev.pinned && pinnedNotes().length < MAX_PIN;
      write([[['notes', id, 'archived'], false], [['notes', id, 'pinned'], pin], [['notes', id, 'link'], prev.link], ...stampSets(id)], [['tasks', tid]], `تراجع عن تحويل ورقة: «${ttl}»`, 'note');
    }});
  };
  const el = noteEl(id);
  if (el && !calm()) {el.classList.add('is-leaving'); setTimeout(go, 260);} else go();
  return tid;
}

function setLink(id, link) {
  const n = getNote(id); if (!n || !guard()) return;
  write([[['notes', id, 'link'], link], ...stampSets(id)], [], link ? `ربط ورقة بـ${KIND[link.kind].t}: «${excerpt(linkTarget(link)?.name)}»` : null, 'note');
}

/** reorder inside a zone (line or field) */
function zoneList(n) {
  const all = activeNotes();
  if (n.pinned) return all.filter(x => x.pinned).slice(0, MAX_PIN);
  const hung = new Set(all.filter(x => x.pinned).slice(0, MAX_PIN).map(x => x.id));
  return all.filter(x => !hung.has(x.id) && (U.f === 'all' || whoOf(x) === U.f));
}
function between(a, b) {
  if (a && b) {const m = (num(a.order) + num(b.order)) / 2; return m > num(a.order) && m < num(b.order) ? m : null;}
  if (a) return num(a.order) + 1;
  if (b) return num(b.order) - 1;
  return 0;
}
/** write order for `id` placed between neighbours; renormalise the whole zone if the gap is exhausted */
function placeOrder(id, seq, extraSets = [], log = null) {
  const i = seq.findIndex(x => x.id === id);
  const o = between(seq[i - 1], seq[i + 1]);
  if (o != null) {write([[['notes', id, 'order'], o], ...extraSets], [], log, 'note'); return;}
  const base = Math.floor(minOrder()) - seq.length - 1;
  write([...seq.map((x, k) => [['notes', x.id, 'order'], base + k]), ...extraSets], [], log, 'note');
}
function move(id, dir) {
  const n = getNote(id); if (!n || !guard()) return;
  const seq = zoneList({...n, id});
  const i = seq.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= seq.length) {toast(dir < 0 ? 'هي الأولى أصلاً' : 'هي الأخيرة أصلاً', 'robot-1'); return;}
  const s = seq.slice(); s.splice(i, 1); s.splice(j, 0, seq[i]);
  placeOrder(id, s);
  requestAnimationFrame(() => noteEl(id)?.focus({preventScroll: false}));
}

/* ---------------- menu + link picker (body-level, light paper UI) ---------------- */
let pop = null;
function closePop(refocus = true) {
  if (!pop) return;
  const {el, scrim, back} = pop; pop = null;
  el.remove(); scrim?.remove();
  if (refocus) back?.focus?.({preventScroll: true});
  if (U.dirty && !U.edit) render();
}
function openPop(html, {anchor, cls = '', label = '', modal = false}) {
  closePop(false);
  const scrim = document.createElement('div'); scrim.className = 'nb-scrim';
  const el = document.createElement('div');
  el.className = `nb-pop ${cls}`; el.setAttribute('role', modal ? 'dialog' : 'menu');
  if (modal) el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', label); el.dir = 'rtl';
  el.innerHTML = html;
  document.body.append(scrim, el);
  const sheet = innerWidth < 600 || modal;
  el.classList.toggle('is-sheet', sheet);
  if (!sheet && anchor) {
    const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    let left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    let top = r.bottom + 6; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    el.style.left = left + 'px'; el.style.top = top + 'px';
  }
  pop = {el, scrim, back: anchor || document.activeElement};
  scrim.addEventListener('click', () => closePop());
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') {e.preventDefault(); e.stopPropagation(); closePop();}
    if (!modal && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const bs = [...el.querySelectorAll('button')]; const i = bs.indexOf(document.activeElement);
      bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); e.preventDefault();
    }
    if (e.key === 'Tab') { // keep focus inside
      const bs = [...el.querySelectorAll('button,input')]; if (!bs.length) return;
      if (e.shiftKey && document.activeElement === bs[0]) {e.preventDefault(); bs.at(-1).focus();}
      else if (!e.shiftKey && document.activeElement === bs.at(-1)) {e.preventDefault(); bs[0].focus();}
    }
  });
  return el;
}

function openMenu(id, anchor) {
  const n = getNote(id); if (!n) return;
  const z = zoneList({...n, id}), i = z.findIndex(x => x.id === id);
  const full = !n.pinned && pinnedNotes().length >= MAX_PIN;
  const items = [
    ['edit', I.edit, 'تعديل'],
    ['pin', I.pin, n.pinned ? 'أنزلها من الحبل' : 'علّقها على الحبل', full ? 'الحبل ممتلئ' : ''],
    ['link', I.link, n.link ? 'غيّر الربط…' : 'اربطها بـ…'],
    ['task', I.task, 'حوّلها مهمة', 'تنزل في «اليوم»'],
    ['up', I.up, 'قدّم', i <= 0 ? 'الأولى' : ''],
    ['down', I.down, 'أخّر', i >= z.length - 1 ? 'الأخيرة' : ''],
    ['archive', I.archive, 'أرشِفها'],
  ];
  const el = openPop(`<p class="nb-pop__h">${esc(excerpt(n.text || n.items?.[0]?.t, 50))}</p>
    ${items.map(([a, ic, t, s]) => `<button type="button" role="menuitem" class="nb-pop__i${a === 'archive' ? ' is-danger' : ''}" data-m="${a}">${ic}<span>${t}</span>${s ? `<small>${s}</small>` : ''}</button>`).join('')}`,
  {anchor, cls: 'nb-menu', label: 'خيارات الورقة'});
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const a = b.dataset.m;
    closePop(a !== 'edit' && a !== 'link');
    ({edit: () => startEdit(id, true), pin: () => setPinned(id, !n.pinned), link: () => openPicker(id, anchor), task: () => toTask(id),
      up: () => move(id, -1), down: () => move(id, 1), archive: () => archive(id)})[a]?.();
  });
  el.querySelector('button')?.focus();
}

function openPicker(id, back) {
  const n = getNote(id); if (!n || !guard()) return;
  const st = S.state;
  const rows = [
    ...Object.entries(st.tasks || {}).filter(([, t]) => t && t.status !== 'done').map(([k, t]) => ({kind: 'task', id: k, t: t.title || k, s: 'مهمة'})),
    ...Object.entries(st.plans || {}).filter(([, p]) => p).map(([k, p]) => ({kind: 'plan', id: k, t: p.title || k, s: 'خطة'})),
    ...Object.entries(st.entities || {}).filter(([, x]) => x).map(([k, x]) => ({kind: 'entity', id: k, t: x.name || k, s: 'جهة'})),
    ...Object.entries(st.events || {}).filter(([, x]) => x).map(([k, x]) => ({kind: 'event', id: k, t: x.title || k, s: `موعد${x.date ? ' · ' + x.date : ''}`})),
  ];
  const cur = n.link ? `${n.link.kind}:${n.link.id}` : '';
  const el = openPop(`<div class="nb-pop__bar"><h3 class="nb-pop__title">${I.link} اربط الورقة بـ…</h3><button type="button" class="nb-pop__x" data-x aria-label="إغلاق">${I.close}</button></div>
    <label class="nb-search">${I.search}<span class="nb-sr">ابحث</span><input type="search" placeholder="ابحث في المهام والخطط والجهات…" autocomplete="off" enterkeyhint="search"></label>
    ${n.link ? `<button type="button" class="nb-pop__i is-danger" data-unlink>${I.close}<span>إزالة الربط الحالي</span><small>${esc(excerpt(linkTarget(n.link)?.name, 30))}</small></button>` : ''}
    <div class="nb-pick" role="listbox" aria-label="العناصر"></div>`, {anchor: back, cls: 'nb-picker', label: 'اربط الورقة', modal: true});
  const box = el.querySelector('.nb-pick'), q = el.querySelector('input');
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const list = rows.filter(r => !s || String(r.t).toLowerCase().includes(s)).slice(0, 80);
    box.innerHTML = list.length ? list.map(r => `<button type="button" role="option" aria-selected="${cur === r.kind + ':' + r.id}" class="nb-pop__i${cur === r.kind + ':' + r.id ? ' is-on' : ''}" data-k="${esc(r.kind)}" data-v="${esc(r.id)}">${KIND_ICON[r.kind]}<span>${esc(r.t)}</span><small>${esc(r.s)}</small></button>`).join('')
      : '<p class="nb-none">لا نتائج.</p>';
  };
  draw();
  q.addEventListener('input', draw);
  el.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closePop();
    if (e.target.closest('[data-unlink]')) {closePop(); setLink(id, null); return;}
    const b = e.target.closest('[data-k]'); if (!b) return;
    closePop(); setLink(id, {kind: b.dataset.k, id: b.dataset.v});
    U.flash = id; render();
  });
  if (finePointer()) q.focus(); else el.querySelector('[data-x]')?.focus();
}

/* ---------------- events ---------------- */
function bindRoot(root) {
  if (bound.has(root)) return;
  bound.add(root);
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKey);
  root.addEventListener('input', e => {if (e.target.matches('.note__ta')) autosize(e.target);});
  root.addEventListener('focusout', e => {
    if (!U.edit || !e.target.matches?.('.note__ta')) return;
    setTimeout(() => {
      if (!U.edit || pop) return;
      const el = noteEl(U.edit.id);
      if (!el || el.contains(document.activeElement) || Date.now() - U.downInEditor < 600) return;
      saveEdit({quiet: true});
    }, 160);
  });
  root.addEventListener('toggle', e => {if (e.target.matches?.('.nb-arch')) U.archOpen = e.target.open;}, true);
  root.addEventListener('contextmenu', e => {if (e.target.closest('.note:not(.is-editing)') && !finePointer()) e.preventDefault();});
  root.addEventListener('error', e => {if (e.target.tagName === 'IMG' && e.target.closest('.nb-face')) e.target.closest('.nb-face').classList.add('is-noimg');}, true);
}

function onClick(e) {
  const t = e.target;
  const actEl = t.closest('[data-act]');
  const note = t.closest('.note');
  const id = note?.dataset.id || t.closest('[data-id]')?.dataset.id;
  const act = actEl?.dataset.act;
  if (Date.now() - U.lastDragEnd < 350) {e.preventDefault(); return;}
  switch (act) {
    case 'new': newNote(); return;
    case 'filter': if (U.edit) saveEdit({quiet: true}); U.f = actEl.dataset.f; render(); return;
    case 'tick': tick(id, +actEl.dataset.i); return;
    case 'menu': openMenu(id, actEl); return;
    case 'go-link': {const n = getNote(id); if (n?.link && KIND[n.link.kind]) location.hash = `#go=${KIND[n.link.kind].go}:${n.link.id}`; return;}
    case 'save': saveEdit(); return;
    case 'cancel': cancelEdit(); return;
    case 'color': {
      if (!U.edit) return;
      const c = actEl.dataset.c; U.edit.color = c;
      const el = noteEl(U.edit.id);
      if (el) {
        COLORS.forEach(([k]) => el.classList.toggle(`note--${k}`, k === c));
        el.querySelectorAll('.nb-sw').forEach(b => b.setAttribute('aria-checked', String(b.dataset.c === c)));
        const nm = el.querySelector('[data-cname]'); if (nm) nm.textContent = CNAME[c];
      }
      return;
    }
    case 'pin-edit': {
      if (!U.edit) return;
      const want = !U.edit.pinned;
      const n = getNote(U.edit.id);
      if (want && !n?.pinned && pinnedNotes().length >= MAX_PIN) {toast(MSG_FULL, 'robot-2'); flashLine(); return;}
      U.edit.pinned = want;
      actEl.classList.toggle('is-on', want); actEl.setAttribute('aria-pressed', String(want));
      actEl.querySelector('span').textContent = want ? 'أنزلها' : 'علّقها على الحبل';
      return;
    }
    case 'add-item': {
      const ta = noteEl(U.edit?.id)?.querySelector('textarea'); if (!ta) return;
      ta.value = ta.value.replace(/\s*$/, '') + (ta.value.trim() ? '\n' : '') + '- ';
      autosize(ta); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      return;
    }
    case 'restore': restore(id); return;
    case 'purge': purge(id); return;
  }
  if (note && !note.classList.contains('is-editing') && !t.closest('button,a,input,textarea,select,summary')) startEdit(note.dataset.id, true);
}

function onKey(e) {
  const t = e.target;
  if (t.matches?.('.note__ta')) {
    if (e.key === 'Escape') {e.preventDefault(); cancelEdit();}
    else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {e.preventDefault(); saveEdit();}
    return;
  }
  if (!t.classList?.contains('note') || t.classList.contains('is-editing')) return;
  const id = t.dataset.id;
  if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); startEdit(id, true);}
  else if (e.key === 'Delete' || e.key === 'Backspace') {e.preventDefault(); archive(id);}
  else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowRight')) {e.preventDefault(); move(id, -1);}
  else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowLeft')) {e.preventDefault(); move(id, 1);}
  else if (e.code === 'KeyP' && !e.metaKey && !e.ctrlKey && !e.altKey) {e.preventDefault(); const n = getNote(id); if (n) setPinned(id, !n.pinned);}
  else if ((e.code === 'KeyM' || e.key === 'ContextMenu') && !e.metaKey && !e.ctrlKey) {e.preventDefault(); openMenu(id, t.querySelector('[data-act="menu"]') || t);}
}

function onChange(what) {
  if (what && 'status' in what && Object.keys(what).length === 1) return; // sync status only
  renderStrips();
  if (!U.root) return;
  if (!visible(U.root) || U.edit || S.dragging || pop || D) {U.dirty = true; return;}
  render();
}

function bindGlobal() {
  if (globalBound) return;
  globalBound = true;
  on(onChange);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pop) {closePop(); return;}
    // Shift+N = ورقة جديدة (plain N is the HQ «capture idea» shortcut)
    if (e.code !== 'KeyN' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || pop || editable(document.activeElement)) return;
    if (!U.root || !visible(U.root) || U.edit) return;
    e.preventDefault(); newNote();
  });
  // a tap outside the open editor saves it; a tap inside (swatches, tools) must not blur-save it
  document.addEventListener('pointerdown', e => {
    if (!U.edit) return;
    const el = noteEl(U.edit.id);
    if (el && el.contains(e.target)) {U.downInEditor = Date.now(); return;}
    if (e.target.closest?.('.nb-pop,.nb-scrim,.toast,.toasts')) return;
    if (el) setTimeout(() => {if (U.edit && !noteEl(U.edit.id)?.contains(document.activeElement)) saveEdit({quiet: true});}, 0);
  }, true);
  document.addEventListener('visibilitychange', () => {if (!document.hidden && U.dirty && U.root && visible(U.root) && !U.edit) render();});
  initDrag();
}

/* ---------------- drag: reorder · pin to the line · drop on the tray ---------------- */
let D = null;
function initDrag() {
  document.addEventListener('pointerdown', e => {
    const note = e.target.closest?.('.nb .note');
    if (!note || note.classList.contains('is-editing') || e.target.closest('button,a,input,textarea,select') || S.readonly) return;
    if (e.button && e.button !== 0) return;
    if (U.edit) return;
    D = {note, id: note.dataset.id, x0: e.clientX, y0: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse', active: false,
      t: null, from: note.parentElement, next: note.nextElementSibling};
    if (D.touch) D.t = setTimeout(() => {if (D && !D.active) start(D.x0, D.y0);}, 350);
  });
  document.addEventListener('pointermove', e => {
    if (!D || e.pointerId !== D.pid) return;
    if (!D.active) {
      const dist = Math.hypot(e.clientX - D.x0, e.clientY - D.y0);
      if (D.touch) {if (dist > 10) {clearTimeout(D.t); D = null;} return;}
      if (dist > 6) start(e.clientX, e.clientY); else return;
    }
    e.preventDefault();
    moveTo(e.clientX, e.clientY);
  }, {passive: false});
  document.addEventListener('pointerup', () => {if (!D) return; clearTimeout(D.t); if (D.active) drop(); else D = null;});
  document.addEventListener('pointercancel', () => {if (!D) return; clearTimeout(D.t); if (D.active) cancelDrag(); else D = null;});
  document.addEventListener('keydown', e => {if (e.key === 'Escape' && D?.active) cancelDrag();});
  document.addEventListener('touchmove', e => {if (D?.active) e.preventDefault();}, {passive: false});
}
function start(x, y) {
  const r = D.note.getBoundingClientRect();
  D.active = true; S.dragging = true;
  D.ox = D.x0 - r.left; D.oy = D.y0 - r.top;
  D.ghost = D.note.cloneNode(true);
  D.ghost.classList.add('nb-ghost'); D.ghost.removeAttribute('tabindex'); D.ghost.setAttribute('aria-hidden', 'true');
  D.ghost.style.width = r.width + 'px'; D.ghost.style.height = r.height + 'px';
  document.body.append(D.ghost);
  D.note.classList.add('is-placeholder');
  U.root.querySelector('.nb')?.classList.add('is-dragging');
  if (navigator.vibrate) navigator.vibrate(12);
  moveTo(x, y);
}
function zoneAt(x, y) {
  const under = document.elementFromPoint(x, y);
  if (!under || !U.root.contains(under)) return {};
  if (under.closest('.nb-tray')) return {zone: 'tray'};
  const line = under.closest('.nb-line');
  if (line) return {zone: 'line', row: line.querySelector('.nb-line__row'), target: under.closest('.note:not(.is-placeholder)')};
  const field = under.closest('.nb-field');
  if (field) return {zone: 'field', row: field, target: under.closest('.note:not(.is-placeholder)'), add: under.closest('.nb-add')};
  return {};
}
function moveTo(x, y) {
  D.ghost.style.left = (x - D.ox) + 'px'; D.ghost.style.top = (y - D.oy) + 'px';
  const z = zoneAt(x, y);
  D.zone = z.zone || null;
  const root = U.root;
  root.querySelector('.nb-tray')?.classList.toggle('is-over', z.zone === 'tray');
  const line = root.querySelector('.nb-line');
  const lineCount = [...line.querySelectorAll('.nb-line__row > .note')].filter(n => n !== D.note).length;
  const full = lineCount >= MAX_PIN && D.note.dataset.where !== 'line';
  line.classList.toggle('is-over', z.zone === 'line');
  line.classList.toggle('is-deny', z.zone === 'line' && full);
  if ((z.zone === 'line' && !full) || z.zone === 'field') {
    const row = z.row;
    row.querySelector('.nb-line__empty')?.setAttribute('hidden', '');
    if (z.add) {if (z.add.nextElementSibling !== D.note) z.add.after(D.note);}
    else if (z.target && z.target !== D.note && !z.target.classList.contains('is-editing')) {
      const b = z.target.getBoundingClientRect();
      const oneCol = z.zone === 'field' && getComputedStyle(row).gridTemplateColumns.split(' ').length < 2;
      const before = oneCol ? y < b.top + b.height / 2 : x > b.left + b.width / 2; // RTL: the right half comes first
      const ref = before ? z.target : z.target.nextElementSibling;
      if (ref !== D.note && D.note.nextElementSibling !== ref) row.insertBefore(D.note, ref);
    } else if (z.zone === 'line' && D.note.parentElement !== row) row.append(D.note);
  }
  if (y > innerHeight - 70) scrollBy(0, 14); else if (y < 70) scrollBy(0, -14);
}
function cleanupDrag() {
  D.ghost?.remove();
  D.note.classList.remove('is-placeholder');
  const root = U.root;
  root.querySelector('.nb')?.classList.remove('is-dragging');
  root.querySelector('.nb-tray')?.classList.remove('is-over');
  root.querySelector('.nb-line')?.classList.remove('is-over', 'is-deny');
  S.dragging = false; U.lastDragEnd = Date.now();
  if (S.pendingRemote) {S.pendingRemote = false; core.loadAll?.().then(() => core.emit?.({remote: true})).catch(() => {});}
}
function cancelDrag() {cleanupDrag(); D = null; render();}
function drop() {
  const d = D; cleanupDrag(); D = null;
  const id = d.id, n = getNote(id);
  if (!n) {render(); return;}
  if (d.zone === 'tray') {render(); toTask(id); return;}
  const row = d.note.parentElement;
  const toLine = !!row?.classList.contains('nb-line__row');
  const sameSpot = row === d.from && d.note.nextElementSibling === d.next;
  if (!row || sameSpot || (d.zone === 'line' && !toLine)) {render(); if (d.zone === 'line' && !toLine) {toast(MSG_FULL, 'robot-2'); flashLine();} return;}
  const ids = [...row.querySelectorAll(':scope > .note')].map(x => x.dataset.id).filter(x => getNote(x));
  const seq = ids.map(x => ({...getNote(x), id: x}));
  const extra = [];
  let log = null;
  if (toLine !== !!n.pinned) {
    if (toLine && pinnedNotes().length >= MAX_PIN) {render(); toast(MSG_FULL, 'robot-2'); flashLine(); return;}
    extra.push([['notes', id, 'pinned'], toLine], ...stampSets(id));
    log = toLine ? `علّق ورقة على الحبل: «${excerpt(n.text || n.items?.[0]?.t)}»` : `أنزل ورقة من الحبل: «${excerpt(n.text || n.items?.[0]?.t)}»`;
  }
  placeOrder(id, seq, extra, log);
  U.flash = id;
  render();
}

/* help text for screen readers (shared by every note) */
if (!document.getElementById('nb-help')) {
  const p = document.createElement('p');
  p.id = 'nb-help'; p.className = 'nb-sr';
  p.textContent = 'Enter للتعديل · M للقائمة · P للتعليق على الحبل · Alt مع الأسهم للترتيب · Delete للأرشفة';
  (document.body || document.documentElement).append(p);
}
