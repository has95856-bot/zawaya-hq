/* Zawaya HQ — PWA layer: service worker, install button/sheets, update flow,
 * Web Push subscription (VAPID) stored as devices.{id} in the board doc,
 * presence ping (sys/presence) and app badge.
 * No secrets here: VAPID_PUBLIC is public by design; the board key stays in localStorage. */
import {S, write, toast, on, pending, flush, nowISO, todayISO} from './core.js';
import {FIRE} from './config.js';

export const APP_V = '2.1.0';
export const VAPID_PUBLIC = 'BPCvMFwLMz9vtpVNlmiNFy73kbLd3SVtV_SdhwEulo7T8USw-0zFPjrFbPJv-AJHo4J_N479lxpfO90Nvaq_c_w';

const BASE = `https://firestore.googleapis.com/v1/projects/${FIRE.projectId}/databases/(default)/documents`;
const DEF_PREFS = {brief: true, brief_at: '08:00', events: true, lead: 60, due: true, changes: true, assigned: true,
  quiet: {from: '22:00', to: '07:00'}, events_in_quiet: false};
const NAMES = {hassan: 'حسن', yaqeen: 'يقين', sanad: 'سند'};

let reg = null, deferred = null, subscribed = false, inited = false, reloading = false;
const subs = new Set();
const notify = () => {const s = state(); subs.forEach(fn => {try {fn(s);} catch (e) {console.error(e);}});};
export const onChange = fn => {subs.add(fn); return () => subs.delete(fn);};

/* ---------- device identity ---------- */
function devId() {
  let id = localStorage.getItem('zhq.dev');
  if (!/^d[a-z0-9]{10}$/.test(id || '')) {
    const a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(10));
    id = 'd' + [...r].map(x => a[x % 36]).join('');
    localStorage.setItem('zhq.dev', id);
  }
  return id;
}
function prefs() {
  try {return {...DEF_PREFS, ...JSON.parse(localStorage.getItem('zhq.prefs') || '{}')};} catch {return {...DEF_PREFS};}
}
const ua = navigator.userAgent || '';
function platform() {
  if (/WhatsApp|Telegram|Instagram|FBAN|FBAV|Line\/|Snapchat|; wv\)/i.test(ua)) return 'inapp';
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}
const uaLabel = () => ({ios: 'iOS', android: 'Android'}[platform()] || 'Desktop');
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const myDevice = () => S.state?.devices?.[devId()] || null;

export function state() {
  const plat = platform(), standalone = isStandalone();
  return {
    standalone, canPrompt: !!deferred, platform: plat, update: !!(reg && reg.waiting), version: APP_V,
    push: {
      supported: pushSupported(),
      permission: 'Notification' in window ? Notification.permission : 'unsupported',
      subscribed: subscribed && !!myDevice(),
      needsInstall: plat === 'ios' && !standalone,
    },
    prefs: prefs(),
  };
}

/* ---------- small DOM helpers (styles injected; CSP allows inline styles) ---------- */
function injectCSS() {
  if (document.getElementById('pwa-css')) return;
  const st = document.createElement('style'); st.id = 'pwa-css';
  st.textContent = `
.pwa-sheet{position:fixed;inset:0;z-index:9000;display:grid;align-items:end;background:rgba(5,8,18,.55);animation:pwaIn .2s ease}
@media(min-width:768px){.pwa-sheet{align-items:center;justify-items:center}}
.pwa-card{background:var(--surface,#141B30);color:var(--ink,#EEF1F8);width:min(100%,460px);border-radius:22px 22px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.35);border:1px solid var(--line,rgba(255,255,255,.08));font-family:inherit;direction:rtl}
@media(min-width:768px){.pwa-card{border-radius:22px}}
.pwa-card h3{margin:0 0 6px;font-size:20px;font-weight:800}
.pwa-card p{margin:0 0 14px;opacity:.8;line-height:1.7;font-size:15px}
.pwa-steps{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:10px}
.pwa-steps li{display:flex;gap:12px;align-items:center;background:var(--surface-2,rgba(255,255,255,.05));border-radius:14px;padding:12px 14px;font-size:15px;line-height:1.5}
.pwa-steps b.n{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--gold,#F5B841);color:#1b1404;font-weight:800}
.pwa-steps .ic{flex:none;font-size:22px;margin-inline-start:auto}
.pwa-row{display:flex;gap:10px;flex-wrap:wrap}
.pwa-btn{min-height:48px;border-radius:14px;border:0;padding:0 18px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;flex:1;background:var(--surface-2,rgba(255,255,255,.08));color:inherit}
.pwa-btn--gold{background:var(--gold,#F5B841);color:#1b1404}
@keyframes pwaIn{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.pwa-sheet{animation:none}}`;
  document.head.append(st);
}
// html/title passed here are static strings authored in this module (no user data) — safe for innerHTML.
function sheet(title, html, actions = []) {
  injectCSS();
  document.querySelector('.pwa-sheet')?.remove();
  const wrap = document.createElement('div'); wrap.className = 'pwa-sheet'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
  const card = document.createElement('div'); card.className = 'pwa-card';
  card.innerHTML = `<h3>${title}</h3>${html}<div class="pwa-row"></div>`;
  const row = card.querySelector('.pwa-row');
  for (const a of [...actions, {label: 'تمام', close: true}]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pwa-btn' + (a.gold ? ' pwa-btn--gold' : ''); b.textContent = a.label;
    b.onclick = async () => {if (a.fn) await a.fn(); if (a.close !== false) wrap.remove();};
    row.append(b);
  }
  wrap.onclick = e => {if (e.target === wrap) wrap.remove();};
  wrap.addEventListener('keydown', e => {if (e.key === 'Escape') wrap.remove();});
  wrap.append(card); document.body.append(wrap);
  row.querySelector('button')?.focus();
  return wrap;
}
const steps = list => `<ol class="pwa-steps">${list.map(([t, ic], i) => `<li><b class="n">${i + 1}</b><span>${t}</span><span class="ic" aria-hidden="true">${ic || ''}</span></li>`).join('')}</ol>`;

/* ---------- install ---------- */
export async function install() {
  if (isStandalone()) {toast('المقر مثبّت على هذا الجهاز ✔', 'robot-1'); return {ok: true, reason: 'installed'};}
  if (deferred) {
    const ev = deferred; deferred = null; notify();
    try {ev.prompt(); const c = await ev.userChoice; return {ok: c.outcome === 'accepted', reason: c.outcome};}
    catch {return {ok: false, reason: 'error'};}
  }
  const plat = platform();
  if (plat === 'ios') {
    sheet('ثبّت المقر على آيفون', `<p>من متصفح <b>Safari</b>:</p>${steps([
      ['اضغط زر المشاركة في الأسفل', '⬆️'], ['اختر «إضافة إلى الشاشة الرئيسية»', '➕'], ['اضغط «إضافة» — وافتح المقر من أيقونته', '✅']])}
      <p>داخل التطبيق المثبّت الصق الرابط الخاص مرة واحدة، وبعدها فعّل التنبيهات من الإعدادات.</p>`);
  } else if (plat === 'inapp') {
    sheet('افتح الصفحة في Chrome أولاً', `<p>المتصفح الداخلي (واتساب/تيليجرام) لا يدعم التثبيت.</p>${steps([
      ['اضغط ⋮ ثم «فتح في المتصفح»', '🌐'], ['أو انسخ رابط المقر والصقه في Chrome', '📋'], ['من Chrome اضغط «ثبّت التطبيق»', '📲']])}`,
    [{label: 'نسخ الرابط', gold: true, close: false, fn: async () => {
      try {await navigator.clipboard.writeText(location.origin + location.pathname); toast('نُسخ الرابط (بدون المفتاح)', 'robot-1');} catch {toast('تعذّر النسخ', 'robot-2');}
    }}]);
  } else if (plat === 'android') {
    sheet('ثبّت المقر على هاتفك', `<p>من متصفح <b>Chrome</b>:</p>${steps([
      ['اضغط ⋮ أعلى الشاشة', '⋮'], ['اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»', '📲'], ['افتح المقر من أيقونته الذهبية', '✅']])}`);
  } else {
    sheet('ثبّت المقر على الكمبيوتر', `<p>من <b>Chrome</b> أو <b>Edge</b>:</p>${steps([
      ['اضغط أيقونة التثبيت في شريط العنوان', '⊕'], ['أو من القائمة ⋮ ← «تثبيت مقر الزوايا»', '⋮']])}
      <p>المتصفحات الأخرى (Firefox/Safari للكمبيوتر) لا تدعم التثبيت.</p>`);
  }
  return {ok: false, reason: 'instructions'};
}

/* ---------- service worker + updates ---------- */
export async function checkUpdate() {
  if (!reg) return false;
  try {await reg.update();} catch {}
  notify();
  return !!reg.waiting;
}
export async function applyUpdate() {
  if (!reg || !reg.waiting) {location.reload(); return;}
  if (pending()) {try {await flush();} catch {} if (pending()) {toast('ننتظر حفظ تعديلاتك أولاً…', 'robot-2'); return;}}
  reg.waiting.postMessage({type: 'SKIP_WAITING'});
}
function watchWorker(w) {
  if (!w) return;
  w.addEventListener('statechange', () => {
    if (w.state === 'installed' && navigator.serviceWorker.controller) {
      notify();
      toast('نسخة جديدة من المقر جاهزة', 'robot-1', {label: 'حدّث', fn: applyUpdate});
    }
  });
}
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return;
  try {
    reg = await navigator.serviceWorker.register('sw.js', {scope: './', updateViaCache: 'none'});
  } catch (e) {console.warn('sw register failed', e); return;}
  watchWorker(reg.installing);
  reg.addEventListener('updatefound', () => watchWorker(reg.installing));
  navigator.serviceWorker.addEventListener('controllerchange', () => {if (!reloading) {reloading = true; location.reload();}});
  navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data || {};
    if (d.type === 'go' && d.go) window.dispatchEvent(new CustomEvent('zhq:go', {detail: String(d.go)}));
  });
  // fresh open with an already-waiting version and nothing unsaved → switch silently
  if (reg.waiting && navigator.serviceWorker.controller && !pending() && performance.now() < 15000) reg.waiting.postMessage({type: 'SKIP_WAITING'});
  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > 30 * 60e3) {lastCheck = Date.now(); checkUpdate();}
  });
  try {subscribed = !!(await reg.pushManager?.getSubscription());} catch {}
  notify();
}

/* ---------- push ---------- */
function keyBytes(b64) {
  const s = (b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, r) => setTimeout(() => r(new Error('sw-timeout')), 12000))]);
function deviceRecord(sub) {
  const j = sub.toJSON(), at = nowISO(), old = myDevice();
  return {who: S.me, label: `${uaLabel() === 'Desktop' ? 'كمبيوتر' : 'هاتف'} ${NAMES[S.me] || ''}`.trim(), ua: uaLabel(),
    sub: {endpoint: j.endpoint, keys: {p256dh: j.keys.p256dh, auth: j.keys.auth}},
    prefs: prefs(), created_at: old?.created_at || at, updated_at: at};
}
export async function enablePush() {
  const st = state();
  if (st.push.needsInstall) {install(); return {ok: false, reason: 'ios-install'};}
  if (!st.push.supported) return {ok: false, reason: 'unsupported'};
  if (!S.key || !S.state) return {ok: false, reason: 'nokey'};
  if (S.readonly) return {ok: false, reason: 'readonly'};
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') {notify(); return {ok: false, reason: 'denied'};}
  try {
    const r = reg || await ready();
    let sub = await r.pushManager.getSubscription();
    if (!sub) sub = await r.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC)});
    write([[['devices', devId()], deviceRecord(sub)]], [], null);
    subscribed = true; localStorage.setItem('zhq.push', '1');
    presence(true);
    notify();
    return {ok: true};
  } catch (e) {
    console.warn('push subscribe failed', e);
    notify();
    return {ok: false, reason: e.message === 'sw-timeout' ? 'sw' : 'subscribe'};
  }
}
export async function disablePush() {
  localStorage.removeItem('zhq.push');
  try {const r = reg || await ready(); const sub = await r.pushManager.getSubscription(); if (sub) await sub.unsubscribe();} catch {}
  subscribed = false;
  if (myDevice() && S.state && !S.readonly) write([], [['devices', devId()]], null);
  notify();
  return {ok: true};
}
export function setPrefs(partial = {}) {
  const p = {...prefs(), ...partial};
  if (partial.quiet) p.quiet = {...prefs().quiet, ...partial.quiet};
  localStorage.setItem('zhq.prefs', JSON.stringify(p));
  if (myDevice() && S.state && !S.readonly) write([[['devices', devId(), 'prefs'], p], [['devices', devId(), 'updated_at'], nowISO()]], [], null);
  notify();
  return p;
}
export async function testNotify() {
  if (!('Notification' in window)) {toast('هذا المتصفح لا يدعم التنبيهات', 'robot-2'); return false;}
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') {toast('التنبيهات غير مسموحة لهذا الموقع', 'robot-2'); notify(); return false;}
  const opts = {body: 'هكذا ستصلك تنبيهات المقر', tag: 'test', icon: 'assets/icons/icon-192.png', badge: 'assets/icons/mono-96.png', dir: 'rtl', lang: 'ar', data: {go: 'today'}};
  try {const r = reg || await ready(); await r.showNotification('تنبيه تجريبي ✔', opts);}
  catch {try {new Notification('تنبيه تجريبي ✔', opts);} catch {return false;}}
  return true;
}
export async function devices() {
  const me = devId();
  return Object.entries(S.state?.devices || {}).map(([id, d]) => ({id, who: d.who, label: d.label || 'جهاز', ua: d.ua || '', at: d.updated_at || d.created_at || '', me: id === me}))
    .sort((a, b) => (b.me - a.me) || String(b.at).localeCompare(String(a.at)));
}
export async function removeDevice(id) {
  if (!S.state || S.readonly) return false;
  if (id === devId()) return (await disablePush()).ok;
  write([], [['devices', id]], null);
  notify();
  return true;
}

/* keep the device record honest: owner switch, endpoint rotation, re-adding after a wipe */
let syncing = false;
async function reconcile() {
  if (syncing || !reg || !S.state || !S.key || S.readonly) return;
  syncing = true;
  try {
    const sub = await reg.pushManager?.getSubscription();
    subscribed = !!sub;
    const dev = myDevice();
    if (sub && localStorage.getItem('zhq.push') === '1' && Notification.permission === 'granted') {
      if (!dev || dev.sub?.endpoint !== sub.toJSON().endpoint) write([[['devices', devId()], deviceRecord(sub)]], [], null);
      else if (dev.who !== S.me) write([[['devices', devId(), 'who'], S.me], [['devices', devId(), 'label'], deviceRecord(sub).label], [['devices', devId(), 'updated_at'], nowISO()]], [], null);
    }
  } catch {} finally {syncing = false;}
}

/* ---------- presence (side doc; never bumps meta.rev) ---------- */
let lastPresence = 0;
async function presence(force = false) {
  if (!S.key || document.hidden || !navigator.onLine) return;
  if (!force && Date.now() - lastPresence < 5 * 60e3) return;
  if (localStorage.getItem('zhq.push') !== '1') return;
  lastPresence = Date.now();
  const id = devId();
  const body = {fields: {[id]: {mapValue: {fields: {who: {stringValue: S.me}, at: {stringValue: nowISO()}}}}}};
  try {
    await fetch(`${BASE}/boards/${S.key}/sys/presence?updateMask.fieldPaths=${id}&key=${encodeURIComponent(FIRE.apiKey)}`,
      {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), referrerPolicy: 'no-referrer', cache: 'no-store'});
  } catch {}
}

/* ---------- app badge: my open tasks due today or earlier ---------- */
function badge() {
  if (!('setAppBadge' in navigator) || !S.state) return;
  const today = todayISO();
  const n = Object.values(S.state.tasks || {}).filter(t => t && t.status !== 'done' && t.due && t.due <= today && (!t.owner || t.owner === S.me)).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* ---------- init ---------- */
export function initPWA() {
  if (inited) return; inited = true;
  window.addEventListener('beforeinstallprompt', e => {e.preventDefault(); deferred = e; notify();});
  window.addEventListener('appinstalled', () => {
    deferred = null; notify();
    toast('تم التثبيت 🎉 افتحوا المقر من الشاشة الرئيسية', 'robot-1', pushSupported() ? {label: 'فعّل التنبيهات', fn: () => enablePush()} : undefined);
  });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', notify);
  let t = null;
  on(() => {clearTimeout(t); t = setTimeout(() => {reconcile(); badge();}, 600);});
  document.addEventListener('visibilitychange', () => {if (!document.hidden) {presence(); badge();}});
  setInterval(() => presence(), 5 * 60e3 + 3e3);
  registerSW().then(() => {reconcile(); presence(true); badge();});
}
