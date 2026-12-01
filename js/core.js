// Zawaya HQ core — state, Firestore REST sync, blobs, helpers. Built by Sanad.
import {FIRE} from './config.js';

const BASE = `https://firestore.googleapis.com/v1/projects/${FIRE.projectId}/databases/(default)/documents`;
const KEY_RE = /^[A-Za-z0-9_-]{24,}$/;

/* ---------------- helpers ---------------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const uid = (p = 'x') => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const clone = o => JSON.parse(JSON.stringify(o ?? null));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
// motion level: '0' كاملة · '2' هادئة (no gags / idle sway) · '1' بدون (html.calm). OS reduced-motion forces at least هادئة.
export const quiet = () => calm() || localStorage.getItem('zhq.calm') === '2';
export const noGags = () => quiet() || localStorage.getItem('zhq.gags') === '0';

export const TZ = 'Asia/Muscat';
const fmtISO = new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'});
export const todayISO = () => fmtISO.format(new Date());
export const isoOf = d => fmtISO.format(d);
export const nowISO = () => {
  const d = new Date(Date.now() + 4 * 3600e3);
  return d.toISOString().replace(/\.\d+Z$/, '+04:00');
};
export const addDays = (iso, n) => {const d = new Date(iso + 'T12:00:00+04:00'); d.setUTCDate(d.getUTCDate() + n); return isoOf(d);};
export const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
const fDay = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, weekday: 'long'});
const fDM = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, day: 'numeric', month: 'long'});
const fMonthY = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: 'UTC', month: 'long', year: 'numeric'});
const fShortDay = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, weekday: 'short'});
let fHij; try {fHij = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric'});} catch {fHij = null;}
const at12 = iso => new Date(iso + 'T12:00:00+04:00');
export const dayName = iso => fDay.format(at12(iso));
export const shortDay = iso => fShortDay.format(at12(iso));
export const dayMonth = iso => fDM.format(at12(iso));
export const monthYear = (y, m) => fMonthY.format(new Date(Date.UTC(y, m, 15)));
export const hijri = d => fHij ? fHij.format(d) : '';
export function relDay(iso) {
  if (!iso) return '';
  const n = dayDiff(todayISO(), iso);
  if (n === 0) return 'اليوم';
  if (n === 1) return 'غداً';
  if (n === -1) return 'أمس';
  if (n > 1 && n < 7) return dayName(iso);
  if (n < 0) return `متأخر ${-n} يوم`;
  return dayMonth(iso);
}
/* 12-hour time (Latin digits, hand-mapped ص/م). Storage stays "HH:MM" 24h. */
const f12 = new Intl.DateTimeFormat('en-US', {timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true});
export function t12(x) { // x: Date | ISO string | "HH:MM"
  let h, m;
  if (typeof x === 'string' && /^\d{1,2}:\d{2}$/.test(x)) [h, m] = x.split(':').map(Number);
  else {
    const d = x instanceof Date ? x : new Date(x);
    if (isNaN(d)) return {h: '', m: '', ap: ''};
    const p = f12.formatToParts(d);
    m = +p.find(q => q.type === 'minute').value;
    h = +p.find(q => q.type === 'hour').value % 12 + (/p/i.test(p.find(q => q.type === 'dayPeriod')?.value || '') ? 12 : 0);
  }
  return {h: (h % 12) || 12, m: String(m).padStart(2, '0'), ap: h < 12 ? 'ص' : 'م'};
}
export const fmtTime = x => {if (x == null || x === '') return ''; const t = t12(x); return t.ap ? `${t.h}:${t.m} ${t.ap}` : '';};
export const fmtRange = (a, b) => `${fmtTime(a)} — ${fmtTime(b)}`;
export const fmtStamp = iso => iso ? `${relDay(isoOf(new Date(iso)))} ${fmtTime(iso)}` : '';
export const clockHTML = x => {const t = t12(x); return `<bdi class="clk"><span class="clk__t num">${t.h}:${t.m}</span><span class="clk__ap">${t.ap}</span></bdi>`;};
export function ago(ts) {
  if (!ts) return '';
  const s = (Date.now() - Date.parse(ts)) / 1000;
  if (s < 60) return 'الآن';
  if (s < 3600) return `قبل ${Math.round(s / 60)} د`;
  if (s < 86400) return `قبل ${Math.round(s / 3600)} س`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'أمس' : `قبل ${d} يوم`;
}

export const agoStamp = ts => !ts ? '' : (Date.now() - Date.parse(ts)) < 864e5 ? ago(ts) : fmtStamp(ts);

/* ---------------- domain ---------------- */
export const PEOPLE = {
  hassan: {name: 'حسن', av: 'assets/avatars/hassan.webp', c: 'var(--gold)'},
  yaqeen: {name: 'يقين', av: 'assets/avatars/yaqeen.webp', c: 'var(--learn)'},
  sanad: {name: 'سند', av: 'assets/avatars/sanad.webp', c: 'var(--plan)'},
};
export const COLS = [
  {id: 'today', t: 'اليوم / غداً', c: 'var(--task)', st: 'now'},
  {id: 'phase', t: 'هذه المرحلة', c: 'var(--gold)', st: 'now'},
  {id: 'next_week', t: 'الأسبوع القادم', c: 'var(--learn)', st: 'deferred'},
  {id: 'backlog', t: 'المتبقية · أفكار', c: 'var(--idea)', st: 'idea'},
  {id: 'done', t: 'تم ✔', c: 'var(--done)', st: 'done'},
];
export const STAGES = [
  {id: 'research', t: 'بحث', c: '#4FC3FF'},
  {id: 'ready', t: 'جاهز للتواصل', c: '#F5B841'},
  {id: 'contacted', t: 'تم التواصل', c: '#22D3C5'},
  {id: 'meeting', t: 'اجتماع', c: '#A77BFF'},
  {id: 'proposal', t: 'عرض مرسل', c: '#FF9F43'},
  {id: 'negotiation', t: 'تفاوض', c: '#FF6FB5'},
  {id: 'won', t: 'فوز 🏆', c: '#3DDC84'},
  {id: 'paused', t: 'مؤجل', c: '#7C86A8'},
];
export const stageOf = id => STAGES.find(s => s.id === id) || STAGES[0];
export const PLAN_ST = {
  active: {t: 'نشطة', c: 'var(--plan)'}, waiting: {t: 'بانتظار رد', c: 'var(--gold)'}, idea: {t: 'فكرة', c: 'var(--idea)'},
  explore: {t: 'استكشاف', c: '#4FC3FF'}, learning: {t: 'تعلّم', c: 'var(--learn)'}, radar: {t: 'رادار', c: '#FF6FB5'},
  done: {t: 'منجزة', c: 'var(--done)'}, paused: {t: 'مؤجلة', c: 'var(--deferred)'},
};
export const COUNTRY = {OM: 'عُمان', AE: 'الإمارات', SA: 'السعودية', QA: 'قطر', BH: 'البحرين', KW: 'الكويت', YE: 'اليمن', IR: 'إيران', IQ: 'العراق', JO: 'الأردن', EG: 'مصر'};
export const CITY_PRESET = {
  'مسقط': ['OM', 23.588, 58.408], 'مطرح': ['OM', 23.626, 58.567], 'السيب': ['OM', 23.67, 58.19], 'صحار': ['OM', 24.347, 56.709], 'نزوى': ['OM', 22.933, 57.533],
  'صور': ['OM', 22.566, 59.529], 'صلالة': ['OM', 17.02, 54.11], 'الدقم': ['OM', 19.65, 57.7], 'إبراء': ['OM', 22.73, 58.54], 'البريمي': ['OM', 24.25, 55.79], 'خصب': ['OM', 26.18, 56.25],
  'دبي': ['AE', 25.204, 55.27], 'أبوظبي': ['AE', 24.453, 54.377], 'الشارقة': ['AE', 25.346, 55.42], 'العين': ['AE', 24.207, 55.744],
  'الرياض': ['SA', 24.713, 46.675], 'جدة': ['SA', 21.485, 39.192], 'الدمام': ['SA', 26.42, 50.088], 'العلا': ['SA', 26.61, 37.92],
  'الدوحة': ['QA', 25.285, 51.531], 'المنامة': ['BH', 26.228, 50.586], 'الكويت': ['KW', 29.375, 47.977],
};

/* ---------------- Firestore value codec ---------------- */
export function toV(v) {
  if (v === null || v === undefined) return {nullValue: null};
  if (typeof v === 'boolean') return {booleanValue: v};
  if (typeof v === 'number') return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if (typeof v === 'string') return {stringValue: v};
  if (Array.isArray(v)) return {arrayValue: {values: v.map(toV)}};
  const fields = {};
  for (const [k, x] of Object.entries(v)) if (x !== undefined) fields[k] = toV(x);
  return {mapValue: {fields}};
}
export function fromV(v) {
  if (!v) return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromV);
  if ('mapValue' in v) {const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = fromV(x); return o;}
  return null;
}
const seg = s => /^[A-Za-z_][A-Za-z_0-9]*$/.test(s) ? s : '`' + String(s).replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
const qpath = parts => parts.map(seg).join('.');

/* ---------------- store ---------------- */
export const S = {
  key: null, state: null, rev: 0, me: localStorage.getItem('zhq.me') || 'hassan',
  status: 'idle', lastSync: null, listeners: new Set(), dragging: false, pendingRemote: null,
};
export const on = fn => S.listeners.add(fn);
export const emit = (what) => S.listeners.forEach(fn => {try {fn(what);} catch (e) {console.error(e);}});
export function setStatus(st) {S.status = st; emit({status: st});}

export function readKey() {
  const h = new URLSearchParams(location.hash.slice(1));
  let k = h.get('k') || h.get('key');
  if (k && KEY_RE.test(k)) {localStorage.setItem('zhq.k', k); return k;}
  k = localStorage.getItem('zhq.k');
  return k && KEY_RE.test(k) ? k : null;
}
export function keyFromText(t) {
  const m = String(t || '').match(/[#&?]k=([A-Za-z0-9_-]{24,})/) || String(t || '').match(/^([A-Za-z0-9_-]{24,})$/);
  return m ? m[1] : null;
}
const docUrl = (extra = '') => `${BASE}/boards/${S.key}${extra}?key=${encodeURIComponent(FIRE.apiKey)}`;

async function req(method, url, body, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {method, headers: body ? {'Content-Type': 'application/json'} : {}, body: body ? JSON.stringify(body) : undefined, referrerPolicy: 'no-referrer', cache: 'no-store'});
      if (r.status === 404) return null;
      if (!r.ok) {
        last = new Error(`HTTP ${r.status}`); last.status = r.status;
        if (r.status === 400 || r.status === 403) throw last;
      } else return await r.json();
    } catch (e) {last = e; if (e.status === 400 || e.status === 403) throw e;}
    await sleep(700 * (i + 1));
  }
  throw last;
}

// A Firestore write to a dotted index path (e.g. plans.X.phases.0.steps.1.text) turns an array into a
// map keyed "0","1"… — the page then crashes on `for…of`. Turn such maps back into arrays inside items.
const isIdxMap = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length && Object.keys(v).every(k => /^\d+$/.test(k));
function unIdx(v) {
  if (Array.isArray(v)) return v.map(unIdx);
  if (!v || typeof v !== 'object') return v;
  if (isIdxMap(v)) return Object.keys(v).sort((a, b) => a - b).map(k => unIdx(v[k]));
  for (const k of Object.keys(v)) v[k] = unIdx(v[k]);
  return v;
}
export function fixShape(st) {
  for (const k of ['tasks', 'plans', 'entities', 'events', 'images', 'clients', 'projects', 'inbox', 'notes']) {
    const col = st[k]; if (!col || typeof col !== 'object') continue;
    for (const id of Object.keys(col)) if (col[id] && typeof col[id] === 'object') for (const f of Object.keys(col[id])) col[id][f] = unIdx(col[id][f]);
  }
  return st;
}

export async function loadAll() {
  const doc = await req('GET', docUrl());
  if (!doc) throw Object.assign(new Error('missing'), {status: 404});
  const st = {};
  for (const [k, v] of Object.entries(doc.fields || {})) st[k] = fromV(v);
  for (const k of ['tasks', 'plans', 'entities', 'events', 'images', 'clients', 'projects', 'inbox', 'log', 'notes']) st[k] = st[k] || {};
  st.meta = st.meta || {};
  fixShape(st);
  S.state = st; S.rev = st.meta.rev || 0; S.lastSync = Date.now();
  try {localStorage.setItem('zhq.cache', JSON.stringify(st));} catch {}
  return st;
}
export function loadCache() {
  try {const c = JSON.parse(localStorage.getItem('zhq.cache') || 'null'); if (c && c.meta) {c.notes = c.notes || {}; fixShape(c); S.state = c; S.rev = c.meta.rev || 0; return c;}} catch {}
  return null;
}
export async function peekRev() {
  const doc = await req('GET', docUrl() + '&mask.fieldPaths=meta.rev', null, 1);
  return doc ? fromV(doc.fields?.meta)?.rev ?? 0 : 0;
}

/* ---- local apply ---- */
function getIn(o, parts) {return parts.reduce((a, p) => (a == null ? undefined : a[p]), o);}
function setIn(o, parts, v) {
  let a = o;
  for (let i = 0; i < parts.length - 1; i++) {if (a[parts[i]] == null || typeof a[parts[i]] !== 'object') a[parts[i]] = {}; a = a[parts[i]];}
  a[parts.at(-1)] = clone(v);
}
function delIn(o, parts) {const p = getIn(o, parts.slice(0, -1)); if (p && typeof p === 'object') delete p[parts.at(-1)];}
export const get = parts => getIn(S.state, parts);

/* ---- queue + commit ---- */
let queue = JSON.parse(localStorage.getItem('zhq.q') || '[]');
let flushing = false, flushTimer = null;
const saveQ = () => {try {localStorage.setItem('zhq.q', JSON.stringify(queue));} catch {}};

/**
 * write(sets, deletes, logText)
 *   sets: [[pathParts, value], ...]  deletes: [pathParts, ...]
 * Applies locally at once (optimistic), then commits a masked atomic write
 * that bumps meta.rev + meta.server_at on the server.
 */
export function write(sets = [], deletes = [], logText = null, op = 'edit') {
  if (!S.state) return;
  if (S.readonly) {toast('وضع العرض فقط — افتح رابط التعديل الخاص', 'robot-2'); return;}
  const at = nowISO();
  sets = sets.map(([p, v]) => [p, v]);
  if (logText) {
    const lid = `l-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    sets.push([['log', lid], {at, by: S.me, op, text: logText}]);
    const logs = Object.entries(S.state.log || {}).sort((a, b) => String(a[1].at).localeCompare(String(b[1].at)));
    if (logs.length > 160) logs.slice(0, logs.length - 160).forEach(([id]) => deletes.push(['log', id]));
  }
  sets.push([['meta', 'updated_at'], at], [['meta', 'updated_by'], S.me]);
  for (const [p, v] of sets) setIn(S.state, p, v);
  for (const p of deletes) delIn(S.state, p);
  queue.push({sets, deletes});
  saveQ();
  try {localStorage.setItem('zhq.cache', JSON.stringify(S.state));} catch {}
  emit({local: true});
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 350);
}

function buildWrite(batch) {
  const mask = [], fields = {};
  const merged = {};
  const seen = new Set();
  for (const {sets, deletes} of batch) {
    for (const [p, v] of sets) {
      const q = qpath(p);
      // a later write to a parent path supersedes earlier child writes
      for (const m of [...seen]) if (m.startsWith(q + '.')) seen.delete(m);
      seen.add(q); setIn(merged, p, v);
    }
    for (const p of deletes) {seen.add(qpath(p)); delIn(merged, p);}
  }
  // drop children whose ancestor is also in the mask
  const list = [...seen].filter(m => ![...seen].some(o => o !== m && m.startsWith(o + '.')));
  mask.push(...list);
  for (const [k, v] of Object.entries(merged)) fields[k] = toV(v);
  return {
    update: {name: `projects/${FIRE.projectId}/databases/(default)/documents/boards/${S.key}`, fields},
    updateMask: {fieldPaths: mask},
    updateTransforms: [
      {fieldPath: 'meta.rev', increment: {integerValue: '1'}},
      {fieldPath: 'meta.server_at', setToServerValue: 'REQUEST_TIME'},
    ],
    currentDocument: {exists: true},
  };
}

export async function flush() {
  if (flushing || !queue.length || !S.key) return;
  flushing = true; setStatus('saving');
  const batch = queue.slice(0, 40);
  try {
    const res = await req('POST', `${BASE}:commit?key=${encodeURIComponent(FIRE.apiKey)}`, {writes: [buildWrite(batch)]}, 2);
    const tr = res?.writeResults?.[0]?.transformResults;
    if (tr && tr[0]) {S.rev = Number(tr[0].integerValue || S.rev + 1); S.state.meta.rev = S.rev;}
    queue = queue.slice(batch.length); saveQ();
    S.lastSync = Date.now();
    setStatus('live');
  } catch (e) {
    console.warn('commit failed', e);
    setStatus(e.status === 403 ? 'denied' : 'offline');
    if (e.status === 400) {queue = queue.slice(batch.length); saveQ(); toast('تعذّر حفظ تعديل (بيانات غير صالحة) — أعد المحاولة', 'hassan-4');}
  } finally {
    flushing = false;
    if (queue.length && S.status === 'live') setTimeout(flush, 200);
  }
}
export const pending = () => queue.length;

/* ---- polling ---- */
export async function poll() {
  if (!S.key || document.hidden) return;
  if (queue.length) {await flush(); if (queue.length) return;}
  try {
    const rev = await peekRev();
    if (S.status !== 'saving') setStatus('live');
    if (rev > S.rev) {
      if (S.dragging) {S.pendingRemote = true; return;}
      await loadAll();
      emit({remote: true});
    }
    S.lastSync = Date.now();
  } catch (e) {setStatus(e.status === 403 ? 'denied' : 'offline');}
}

/* ---------------- blobs (images stored privately in Firestore) ---------------- */
let idb;
function db() {
  if (idb) return idb;
  idb = new Promise((res, rej) => {
    const r = indexedDB.open('zhq', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blobs');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return idb;
}
async function idbGet(k) {try {const d = await db(); return await new Promise(r => {const t = d.transaction('blobs').objectStore('blobs').get(k); t.onsuccess = () => r(t.result || null); t.onerror = () => r(null);});} catch {return null;}}
async function idbPut(k, v) {try {const d = await db(); d.transaction('blobs', 'readwrite').objectStore('blobs').put(v, k);} catch {}}
const urlCache = new Map();
const b64ToBlob = (b64, mime) => {const bin = atob(b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], {type: mime});};

export function blobURL(id) {
  if (!id) return Promise.resolve(null);
  if (urlCache.has(id)) return urlCache.get(id);
  const p = (async () => {
    const cached = await idbGet(id);
    if (cached) return URL.createObjectURL(cached);
    if (!S.key) return null;
    const first = await req('GET', docUrl(`/blobs/${encodeURIComponent(id)}`));
    if (!first) return null;
    const f = fromV({mapValue: first});
    let data = f.data || '';
    for (let i = 1; i < Number(f.parts || 1); i++) {
      const d = await req('GET', docUrl(`/blobs/${encodeURIComponent(id + '~' + i)}`));
      data += fromV(d.fields.data);
    }
    const blob = b64ToBlob(data, f.mime || 'image/webp');
    idbPut(id, blob);
    return URL.createObjectURL(blob);
  })().catch(e => {console.warn('blob', id, e); urlCache.delete(id); return null;});
  urlCache.set(id, p);
  return p;
}

export async function putBlob(id, blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  const b64 = btoa(bin);
  const size = 700000, parts = [];
  for (let i = 0; i < b64.length; i += size) parts.push(b64.slice(i, i + size));
  for (let i = 0; i < parts.length; i++) {
    const docId = i === 0 ? id : `${id}~${i}`;
    await req('PATCH', docUrl(`/blobs/${encodeURIComponent(docId)}`), {fields: {mime: toV(blob.type || 'image/webp'), parts: toV(parts.length), data: toV(parts[i])}});
  }
  idbPut(id, blob);
  urlCache.set(id, Promise.resolve(URL.createObjectURL(blob)));
  return parts.length;
}

export async function imageToWebp(file, max = 1600) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(r => c.toBlob(r, 'image/webp', .84));
  return {blob, w, h};
}

/** lazy-hydrate <img data-blob="id"> */
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) {io.unobserve(e.target); hydrate(e.target);}
}, {rootMargin: '400px'}) : null;
async function hydrate(img) {
  const u = await blobURL(img.dataset.blob);
  if (u) {img.src = u; img.closest('.skel')?.classList.remove('skel');}
  else img.closest('.skel')?.classList.remove('skel');
}
let warmT = 0;
/* images inside horizontal strips never intersect the viewport until scrolled,
   so after the first paint we quietly warm every pending image, two at a time. */
function warm() {
  clearTimeout(warmT);
  warmT = setTimeout(async () => {
    const q = $$('img[data-blob]').filter(i => !(i.getAttribute('src') || '').startsWith('blob:'));
    const run = async () => {for (let img; (img = q.shift());) {if (io) io.unobserve(img); await hydrate(img);}};
    await Promise.all([run(), run()]);
  }, 2500);
}
export function hydrateBlobs(root = document) {
  for (const img of $$('img[data-blob]:not([data-h])', root)) {
    img.dataset.h = '1';
    if (io) io.observe(img); else hydrate(img);
  }
  warm();
}

/* ---------------- toast ---------------- */
export function toast(text, pose = 'robot-1', action) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<img src="assets/avatars/${/^robot/.test(pose) ? 'sanad' : String(pose).split('-')[0]}.webp" alt=""><span>${esc(text)}</span>`;
  if (action) {
    const b = document.createElement('button'); b.className = 'btn btn--sm'; b.textContent = action.label;
    b.onclick = () => {action.fn(); el.remove();}; el.append(b);
  }
  box.append(el);
  if (window.gsap && !calm()) gsap.from(el, {y: 20, opacity: 0, duration: .35, ease: 'back.out(2)'});
  setTimeout(() => {if (window.gsap) gsap.to(el, {opacity: 0, y: 10, duration: .3, onComplete: () => el.remove()}); else el.remove();}, action ? 6500 : 3600);
}

/* ---------------- domain getters ---------------- */
export const tasks = () => Object.entries(S.state?.tasks || {}).map(([id, t]) => ({id, ...t}));
export const entities = () => Object.entries(S.state?.entities || {}).map(([id, e]) => ({id, ...e}));
export const plans = () => Object.entries(S.state?.plans || {}).map(([id, p]) => ({id, ...p}));
export const events = () => Object.entries(S.state?.events || {}).map(([id, e]) => ({id, ...e}));
export const inbox = () => Object.entries(S.state?.inbox || {}).map(([id, e]) => ({id, ...e}));
export const logs = () => Object.entries(S.state?.log || {}).map(([id, e]) => ({id, ...e})).sort((a, b) => String(b.at).localeCompare(String(a.at)));
export const notes = () => Object.entries(S.state?.notes || {}).map(([id, n]) => ({id, ...n}));
export const ent = id => S.state?.entities?.[id];
export const scoreSum = sc => sc ? (sc.fit || 0) + (sc.access || 0) + (sc.value || 0) + (sc.timing || 0) : 0;
export function planProgress(p) {
  let n = 0, d = 0;
  for (const ph of p.phases || []) for (const s of ph.steps || []) {n++; if (s.done) d++;}
  return {n, d, pct: n ? Math.round(d / n * 100) : (p.status === 'done' ? 100 : 0)};
}
export const colOf = id => COLS.find(c => c.id === id) || COLS[3];
export function personChip(o) {
  const p = PEOPLE[o];
  if (!p) return `<span class="owner" data-o=""><span class="av">؟</span>غير مسند</span>`;
  return `<span class="owner" data-o="${o}"><img src="${p.av}" alt="">${p.name}</span>`;
}
