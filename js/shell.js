// Zawaya HQ v2 — app shell: tabs, segments, hash router, #go= deep links, theme/me/motion,
// FAB, install entry points and the Settings tab. Data writes still go through core.write().
import {S, $, $$, esc, on, toast, write, pending, flush, poll, setStatus, fmtTime, PEOPLE, calm, quiet} from './core.js';
import {CHANGELOG, VERSION} from './config.js';

const LS = (k, v) => v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v);

/* ---------------- tabs & segments ---------------- */
export const TABS = {
  today: {t: 'اليوم', segs: [['today', 'اليوم'], ['log', 'سجل سند والوارد']]},
  work: {t: 'الشغل', segs: [['tasks', 'المهام'], ['path', 'المسار'], ['calendar', 'الكلندر'], ['plans', 'الخطط']]},
  board: {t: 'اللوحة', segs: [['notes', 'أوراقنا'], ['ideas', 'لوحة الأفكار']]},
  clients: {t: 'الجهات', segs: [['list', 'الجهات'], ['map', 'الخريطة'], ['gallery', 'أمثلة مرئية'], ['portfolio', 'العملاء والمشاريع']]},
  settings: {t: 'الإعدادات', segs: []},
};
const FAB_TABS = {today: 'note', work: 'task', board: 'note'};
export const R = {tab: 'today', seg: 'today'};
let hooks = {onShow: () => {}, cmd: () => {}, open: {}};
let ready = false, pendingGo = null;

// data-wide="seg@minWidth …": a section joins another segment on wide screens (plan §3.2)
function visibleFor(el, tab, seg) {
  if (el.dataset.tab !== tab) return false;
  const segs = (el.dataset.seg || '').split(' ');
  if (segs.includes('all') || segs.includes(seg)) return true;
  for (const w of (el.dataset.wide || '').split(' ').filter(Boolean)) {
    const [s, min] = w.split('@');
    if (s === seg && innerWidth >= +min) return true;
  }
  return false;
}

function applyRoute() {
  const {tab, seg} = R;
  const app = $('#app'); app.dataset.tab = tab; app.dataset.seg = seg;
  document.body.dataset.tab = tab;
  $$('[data-tab]').forEach(el => {if (el !== app && el !== document.body) el.hidden = !visibleFor(el, tab, seg);});
  // install card / pinned strip carry their own extra conditions
  syncInstall(); syncPinned();
  $$('[data-nav]').forEach(a => {const on = a.dataset.nav === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');});
  const segs = TABS[tab].segs;
  $('#segs').innerHTML = segs.length > 1 ? `<div class="segs__in" role="tablist">${segs.map(([k, t]) =>
    `<a role="tab" href="#/${tab}/${k}" aria-selected="${k === seg}" class="seg${k === seg ? ' on' : ''}">${t}</a>`).join('')}</div>` : '';
  $('#segs').hidden = segs.length < 2;
  $('#fab').hidden = !FAB_TABS[tab];
  closeDial();
  hooks.onShow(tab, seg);
}

export function go(tab, seg, {replace = false, scroll = true} = {}) {
  if (!TABS[tab]) tab = 'today';
  const segs = TABS[tab].segs.map(s => s[0]);
  if (!segs.length) seg = seg || 'all';
  // remember the last segment per tab — except «اليوم», which always opens on the main view
  else if (!segs.includes(seg)) seg = tab === 'today' ? 'today' : (JSON.parse(LS('zhq.tab') || '{}').segs || {})[tab] || segs[0];
  if (segs.length && !segs.includes(seg)) seg = segs[0];
  const changed = tab !== R.tab || seg !== R.seg;
  R.tab = tab; R.seg = seg;
  const st = JSON.parse(LS('zhq.tab') || '{}'); st.tab = tab; st.segs = {...st.segs, [tab]: seg}; LS('zhq.tab', JSON.stringify(st));
  const h = `#/${tab}${segs.length ? '/' + seg : ''}`;
  if (location.hash !== h) history[replace ? 'replaceState' : 'pushState'](null, '', h);
  applyRoute();
  if (changed && scroll) scrollTo({top: 0, behavior: 'instant'});
}

function parseHash() {
  const h = location.hash;
  if (h.startsWith('#go=')) {const g = decodeURIComponent(h.slice(4)); history.replaceState(null, '', '#/' + R.tab); deepLink(g); return;}
  const m = h.match(/^#\/([a-z]+)(?:\/([a-z]+))?/);
  if (m) {
    const [, tab, sub] = m;
    if (tab === 'settings' && sub) {go('settings', 'all', {replace: true}); openAcc(sub); return;}
    go(tab, sub, {replace: true}); return;
  }
  // legacy v1 anchors (#tasks, #calendar …) keep working
  const legacy = {now: 'today/today', log: 'today/log', tasks: 'work/tasks', calendar: 'work/calendar', plans: 'work/plans', crm: 'clients/list',
    map: 'clients/map', gallery: 'clients/gallery', portfolio: 'clients/portfolio', board: 'board/ideas', notes: 'board/notes', settings: 'settings'}[h.slice(1)];
  if (legacy) {const [t, s] = legacy.split('/'); go(t, s, {replace: true});}
}

/* ---------------- deep links: #go=… and window 'zhq:go' ---------------- */
export function deepLink(str) {
  str = String(str || '').trim(); if (!str) return;
  if (!ready) {pendingGo = str; return;}
  const [kind, ...rest] = str.split(':'); const id = rest.join(':');
  const O = hooks.open;
  switch (kind) {
    case 'today': go('today', 'today'); break;
    case 'log': go('today', 'log'); break;
    case 'task': go('work', 'tasks'); if (id) O.task?.(id); break;
    case 'task-new': go('work', 'tasks'); O.taskNew?.(); break;
    case 'event': go('work', 'calendar'); if (id) O.event?.(id); break;
    case 'plan': go('work', 'plans'); if (id) O.plan?.(id); break;
    case 'ent': go('clients', 'list'); if (id) O.ent?.(id); break;
    case 'note': go('board', 'notes'); notes(m => id ? m.openNote(id) : null); break;
    case 'note-new': go('board', 'notes'); notes(m => m.newNote({})); break;
    case 'settings': go('settings', 'all'); if (id) openAcc(id); break;
    default: if (TABS[kind]) go(kind, id || undefined);
  }
}

/* ---------------- notes module (owned by another builder; tolerant) ---------------- */
let notesP = null;
export function notes(fn) {
  if (!notesP) notesP = import('./notes.js').then(m => {
    try {m.mountNotes(document.getElementById('notes-body'));} catch (e) {console.warn('notes', e);}
    window.__notes = m; syncPinned(); return m;
  }).catch(() => null);
  return notesP.then(m => {if (m && fn) try {fn(m);} catch (e) {console.warn('notes', e);} return m;});
}
function syncPinned() {
  const sec = $('#today-pinned-sec'); if (!sec) return;
  const m = window.__notes;
  let n = 0; try {n = m?.noteCount?.().pinned || 0;} catch {}
  const show = !!m && n > 0 && R.tab === 'today' && R.seg === 'today';
  sec.hidden = !show;
  if (show) try {m.renderPinned($('#today-pinned'));} catch (e) {console.warn('pinned', e);}
}

/* ---------------- pwa module (coordinator; tolerant) ---------------- */
let pwaP = null, pwaM = null;
export function pwa() {
  if (!pwaP) pwaP = import('./pwa.js').then(m => {pwaM = m; try {m.initPWA?.();} catch (e) {console.warn('pwa', e);}
    m.onChange?.(() => {syncInstall(); if (R.tab === 'settings') renderSettings(true);}); syncInstall(); return m;}).catch(() => null);
  return pwaP;
}
const pst = () => {try {return pwaM?.state?.() || null;} catch {return null;}};
function syncInstall() {
  const s = pst();
  const can = !!s && !s.standalone && (s.canPrompt || s.platform === 'ios');
  const chip = $('#inst-chip'); if (chip) chip.hidden = !can;
  const card = $('#inst-card');
  // Today card: any non-installed device (install() shows the right instruction sheet itself)
  if (card) card.hidden = !(!!s && !s.standalone && LS('zhq.inst.dismiss') !== '1' && R.tab === 'today' && R.seg === 'today');
}
function install() {
  if (!pwaM?.install) return toast('التثبيت غير متاح بعد — حدّث الصفحة بعد قليل', 'robot-2');
  pwaM.install();
}

/* ---------------- theme · text size · me · motion ---------------- */
const mqDark = matchMedia('(prefers-color-scheme: dark)');
export function applyTheme() {
  const pref = LS('zhq.theme') || 'dark';
  const th = pref === 'auto' ? (mqDark.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = th;
  $('meta[name="theme-color"]')?.setAttribute('content', th === 'light' ? '#F6F1E7' : '#0B1020');
  document.documentElement.classList.toggle('fs-lg', LS('zhq.fs') === 'lg');
}
mqDark.addEventListener?.('change', () => {if (LS('zhq.theme') === 'auto') applyTheme();});
applyTheme();

export function setMe(who) {
  if (!PEOPLE[who] || who === 'sanad') return;
  S.me = who; LS('zhq.me', who); syncMe();
  hooks.cmd('me-changed', who);
}
export function syncMe() {
  const c = $('#me-chip'); if (!c) return;
  const p = PEOPLE[S.me] || PEOPLE.hassan;
  c.querySelector('img').src = p.av; c.querySelector('span').textContent = p.name;
}
// zhq.calm: '0' كاملة · '2' هادئة · '1' بدون
export function setMotion(lv) {
  const was = LS('zhq.calm') || '0';
  LS('zhq.calm', lv);
  document.documentElement.classList.toggle('calm', lv === '1');
  document.documentElement.classList.toggle('quiet', lv === '2');
  if (was === '1' && lv !== '1') location.reload(); // GSAP timelines were skipped at boot
}

/* ---------------- FAB + speed dial ---------------- */
const FAB_ITEMS = {note: ['📝 ورقة جديدة', 'note-new'], task: ['✅ مهمة جديدة', 'task-new'], event: ['📅 موعد جديد', 'event-new']};
function openDial() {
  const prim = FAB_TABS[R.tab]; if (!prim) return;
  const others = ['note', 'task', 'event'].filter(k => k !== prim);
  const d = $('#fab-dial');
  d.innerHTML = [prim, ...others].map((k, i) => `<button class="fab__i${i ? '' : ' fab__i--p'}" data-fab="${k}">${FAB_ITEMS[k][0]}</button>`).join('');
  d.hidden = false; $('#fab-b').setAttribute('aria-expanded', 'true'); $('#fab').classList.add('open');
}
function closeDial() {const d = $('#fab-dial'); if (!d) return; d.hidden = true; $('#fab-b')?.setAttribute('aria-expanded', 'false'); $('#fab')?.classList.remove('open');}
function fabDo(k) {
  closeDial();
  if (k === 'note') {if (R.tab !== 'board') go('board', 'notes'); notes(m => m.newNote({}));}
  else if (k === 'task') hooks.open.taskNew?.();
  else if (k === 'event') hooks.open.eventNew?.();
}
function wireFab() {
  const b = $('#fab-b'); let lp = null, long = false;
  // tap = primary action, long-press = speed dial (plan §2.4)
  b.addEventListener('pointerdown', () => {long = false; lp = setTimeout(() => {long = true; openDial();}, 420);});
  b.addEventListener('pointerup', () => clearTimeout(lp));
  b.addEventListener('pointerleave', () => clearTimeout(lp));
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', () => {
    if (long) return;
    if ($('#fab').classList.contains('open')) return closeDial();
    openDial();
  });
  $('#fab-dial').addEventListener('click', e => {const x = e.target.closest('[data-fab]'); if (x) fabDo(x.dataset.fab);});
  document.addEventListener('pointerdown', e => {if (!e.target.closest('#fab')) closeDial();});
}

/* ---------------- Settings ---------------- */
// all interpolated data below goes through esc(); labels are static strings
const acc = (id, emo, title, sub, body) => `<details class="acc" id="acc-${id}" data-acc="${id}"><summary><span class="acc__e" aria-hidden="true">${emo}</span>
  <span class="acc__t"><b>${title}</b><small>${sub}</small></span><svg class="acc__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></summary><div class="acc__b">${body}</div></details>`;
const seg3 = (name, cur, opts) => `<div class="segc" role="radiogroup">${opts.map(([v, t]) => `<button role="radio" data-set="${name}" data-v="${v}" aria-checked="${v === cur}">${t}</button>`).join('')}</div>`;
const sw = (name, on, label, dis = false) => `<label class="row row--sw"><span>${label}</span><input type="checkbox" class="sw" data-set="${name}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;
const PLAT = {android: 'Android', ios: 'iPhone', inapp: 'متصفح داخل تطبيق', desktop: 'كمبيوتر'};
let devList = null, devBusy = false;

export function openAcc(id) {
  renderSettings();
  const d = $('#acc-' + id); if (!d) return;
  d.open = true; requestAnimationFrame(() => d.scrollIntoView({block: 'start', behavior: calm() ? 'auto' : 'smooth'}));
}

export function renderSettings(keepOpen = true) {
  const root = $('#settings-body'); if (!root) return;
  if (R.tab !== 'settings' && root.childElementCount) return;
  const open = new Set(keepOpen ? $$('.acc[open]', root).map(d => d.dataset.acc) : []);
  const th = LS('zhq.theme') || 'dark', fs = LS('zhq.fs') || 'md', mv = LS('zhq.calm') || '0', gags = LS('zhq.gags') !== '0';
  const s = pst(), p = s?.push, pr = s?.prefs;
  const thName = {dark: 'ليلي', light: 'نهاري', auto: 'تلقائي'}[th];
  const mvName = {0: 'كاملة', 2: 'هادئة', 1: 'بدون'}[mv] + (matchMedia('(prefers-reduced-motion: reduce)').matches && mv === '0' ? ' (النظام يطلب الهدوء)' : '');
  const syncTxt = {live: 'متزامن', saving: 'يحفظ…', syncing: 'يزامن…', offline: 'بدون اتصال', denied: 'الرابط غير صالح', idle: '…'}[S.readonly ? 'offline' : S.status] || '';
  const last = S.lastSync ? ` · آخر مزامنة ${fmtTime(new Date(S.lastSync))}` : '';
  const m = S.state?.meta || {};

  let notif;
  if (!pwaM) notif = `<p class="muted">غير متاح بعد — يُفعَّل مع نسخة التطبيق القادمة.</p>`;
  else if (!p?.supported && !p?.needsInstall) notif = `<p class="muted">هذا المتصفح لا يدعم التنبيهات. جرّب Chrome على أندرويد أو ثبّت المقر على iPhone.</p>`;
  else if (p.needsInstall) notif = `<p class="muted">على iPhone تعمل التنبيهات بعد تثبيت المقر على الشاشة الرئيسية (iOS 16.4+).</p><button class="btn btn--gold btn--wide" data-sact="install">📲 ثبّت التطبيق أولاً</button>`;
  else {
    const on = p.subscribed;
    notif = `${on ? sw('push', true, '<b>تنبيهات هذا الجهاز</b> <small class="ok">مفعّلة ✔</small>') : `<button class="btn btn--gold btn--wide" data-sact="push-on" ${p.permission === 'denied' ? 'disabled' : ''}>🔔 فعّل التنبيهات على هذا الجهاز</button>`}
    ${p.permission === 'denied' ? '<p class="warn">التنبيهات محظورة من إعدادات المتصفح — افتح إعدادات الموقع واسمح بها.</p>' : ''}
    <fieldset class="grp"${on ? '' : ' disabled'}><legend>أنواع التنبيه</legend>
      ${sw('p.brief', pr.brief, 'ملخص الصباح')}
      <label class="row"><span>وقت ملخص الصباح <small class="t12echo num">${esc(fmtTime(pr.brief_at))}</small></span><input type="time" data-set="p.brief_at" value="${esc(pr.brief_at)}"></label>
      ${sw('p.events', pr.events, 'قبل المواعيد')}
      <label class="row"><span>قبلها بـ</span><select data-set="p.lead">${[15, 30, 60, 120].map(n => `<option value="${n}" ${+pr.lead === n ? 'selected' : ''}>${n} دقيقة</option>`).join('')}</select></label>
      ${sw('p.due', pr.due, 'مهام اليوم والمتأخرة')}
      ${sw('p.changes', pr.changes, 'تحديثات الشريك وسند')}
      ${sw('p.assigned', pr.assigned, 'مهمة أُسندت لي')}
    </fieldset>
    <fieldset class="grp"${on ? '' : ' disabled'}><legend>وقت الهدوء</legend>
      <label class="row"><span>من <small class="t12echo num">${esc(fmtTime(pr.quiet?.from))}</small></span><input type="time" data-set="p.quiet.from" value="${esc(pr.quiet?.from || '22:00')}"></label>
      <label class="row"><span>إلى <small class="t12echo num">${esc(fmtTime(pr.quiet?.to))}</small></span><input type="time" data-set="p.quiet.to" value="${esc(pr.quiet?.to || '07:00')}"></label>
      ${sw('p.events_in_quiet', !!pr.events_in_quiet, 'اسمح بتنبيه المواعيد وقت الهدوء')}
    </fieldset>
    <div class="row"><button class="btn" data-sact="test" ${on ? '' : 'disabled'}>🔔 جرّب تنبيه</button><button class="btn btn--ghost" data-sact="devices">📱 أجهزتنا</button></div>
    <ul class="devs">${devList ? (devList.length ? devList.map(d => `<li><span><b>${esc(d.label || PEOPLE[d.who]?.name || '')}</b>${d.me ? ' <em>(هذا الجهاز)</em>' : ''}<small>${esc(PEOPLE[d.who]?.name || d.who || '')} · ${esc(d.ua || '')}${d.at ? ' · ' + esc(fmtTime(d.at)) : ''}</small></span><button class="btn btn--sm btn--ghost" data-sact="rmdev" data-id="${esc(d.id)}">إزالة</button></li>`).join('') : '<li class="muted">لا أجهزة مسجّلة بعد</li>') : ''}</ul>`;
  }
  const notifSub = !pwaM ? 'غير متاح بعد' : p?.subscribed ? 'مفعّلة على هذا الجهاز' : 'غير مفعّلة';

  let app;
  if (!pwaM) app = `<p class="muted">غير متاح بعد.</p><button class="btn btn--gold btn--wide" data-sact="install">📲 ثبّت التطبيق</button>`;
  else app = `<div class="row"><span>الحالة</span><b>${s.standalone ? 'مثبّت ✔' : 'غير مثبّت'}</b></div>
    ${s.standalone ? '' : `<button class="btn btn--gold btn--wide" data-sact="install">📲 ثبّت التطبيق</button>
    <p class="muted">${s.platform === 'ios' ? 'على iPhone: زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية».' : s.platform === 'inapp' ? 'افتح الرابط في Chrome أو Safari أولاً ثم ثبّته.' : s.canPrompt ? 'يُضاف كأيقونة ويفتح بملء الشاشة.' : 'من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'}</p>`}
    <div class="row">${s.update ? '<button class="btn btn--gold" data-sact="apply">✨ نسخة جديدة — حدّث</button>' : '<button class="btn" data-sact="check">🔄 تحقّق من تحديث</button>'}<span class="muted num">v${esc(s.version || VERSION)} · ${esc(PLAT[s.platform] || '')}</span></div>`;
  const appSub = !pwaM ? 'غير متاح بعد' : s.standalone ? 'مثبّت ✔' : 'غير مثبّت';

  root.innerHTML = [
    acc('theme', '🎨', 'المظهر', thName, `<div class="row row--col"><span>الألوان</span>${seg3('theme', th, [['dark', '🌙 ليلي'], ['light', '☀️ نهاري'], ['auto', '🌓 تلقائي']])}</div>
      <div class="row row--col"><span>حجم الخط</span>${seg3('fs', fs, [['md', 'عادي'], ['lg', 'كبير']])}</div>`),
    acc('me', '🙋', 'أنا مين؟', PEOPLE[S.me]?.name || '', `<div class="whoami">${['hassan', 'yaqeen'].map(w => `<button class="who" data-set="me" data-v="${w}" aria-pressed="${S.me === w}"><img src="${PEOPLE[w].av}" alt="" width="88" height="88"><b>${PEOPLE[w].name}</b></button>`).join('')}</div>
      <p class="muted">يحدد اسمك في السجل، مهامي اليوم، لون أوراقك، والتنبيهات التي تصلك.</p>`),
    acc('motion', '🎬', 'الحركة', mvName, `${seg3('motion', mv, [['0', 'كاملة'], ['2', 'هادئة'], ['1', 'بدون']])}
      ${sw('gags', gags, 'نكت الشخصيات', mv !== '0')}<p class="muted">«هادئة» بدون نكت ولا تمايل؛ «بدون» يوقف كل الحركة.</p>`),
    acc('notify', '🔔', 'التنبيهات', notifSub, notif),
    acc('app', '📲', 'التطبيق', appSub, app),
    acc('sync', '🔄', 'المزامنة', syncTxt + last, `<div class="row"><span>تعديلات بانتظار الرفع</span><b class="num">${pending()}</b></div>
      <button class="btn btn--wide" data-sact="sync">⟳ زامِن الآن</button>
      <button class="btn btn--ghost btn--wide" data-sact="clear">🧹 امسح النسخة المخزّنة وأعد التحميل</button>
      <button class="btn btn--danger btn--wide" data-sact="logout">⎋ اخرج من هذا الجهاز</button>`),
    acc('project', '🧭', 'المشروع', esc(m.name || 'مختبر الزوايا'), `<label class="row row--col"><span>اسم المشروع</span><input type="text" data-set="pname" value="${esc(m.name || '')}" maxlength="80"></label>
      <div class="btnlist">
        <a class="btn" href="#/today/today" data-sact="focus">🎯 تركيز الأسبوع</a>
        <button class="btn" data-sact="mapedit">🗺 تعديل خريطة التوسع</button>
        <button class="btn" data-act="req" data-req="board_review">🤖 اطلب من سند مراجعة اللوحة</button>
        <button class="btn" data-act="req" data-req="research">🔎 ابحث عن جهات جديدة</button>
        <button class="btn" data-act="ics-all">⤓ تصدير الكلندر ‎.ics</button>
      </div>`),
    acc('about', 'ℹ️', 'عن المقر', `v${VERSION}`, `<p><b>مقر الزوايا</b> <span class="num">v${VERSION}</span> — بناه سند 🤖 لحسن ويقين.</p>
      <dl class="keys"><dt><kbd>⌘K</kbd> أو <kbd>/</kbd></dt><dd>بحث وأوامر</dd><dt><kbd>N</kbd></dt><dd>التقاط فكرة</dd><dt><kbd>Esc</kbd></dt><dd>إغلاق</dd></dl>
      <h3 class="acc__h">آخر التغييرات</h3><ul class="chlog">${CHANGELOG.slice(0, 5).map(c => `<li>${esc(c)}</li>`).join('')}</ul>`),
  ].join('');
  open.forEach(id => {const d = $('#acc-' + id); if (d) d.open = true;});
}

function prefPatch(path, val) {
  const s = pst(); if (!s || !pwaM?.setPrefs) return;
  const parts = path.split('.').slice(1);
  if (parts[0] === 'quiet') pwaM.setPrefs({quiet: {...s.prefs.quiet, [parts[1]]: val}});
  else pwaM.setPrefs({[parts[0]]: val});
}
function wireSettings() {
  const root = $('#settings-body');
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-set][data-v]');
    if (b) {
      const {set, v} = b.dataset;
      if (set === 'theme') {LS('zhq.theme', v); applyTheme();}
      else if (set === 'fs') {LS('zhq.fs', v); applyTheme();}
      else if (set === 'me') setMe(v);
      else if (set === 'motion') setMotion(v);
      return renderSettings();
    }
    const a = e.target.closest('[data-sact]'); if (!a) return;
    switch (a.dataset.sact) {
      case 'install': install(); break;
      case 'check': await pwaM?.checkUpdate?.(); toast(pst()?.update ? 'نسخة جديدة جاهزة ✨' : 'عندك آخر نسخة ✔', 'robot-1'); renderSettings(); break;
      case 'apply': pwaM?.applyUpdate?.(); break;
      case 'test': pwaM?.testNotify?.(); break;
      case 'push-on': {a.disabled = true; const r = await pwaM?.enablePush?.().catch(x => ({ok: false, reason: String(x)})); toast(r?.ok ? 'تم تفعيل التنبيهات 🔔' : (r?.reason || 'تعذّر تفعيل التنبيهات'), r?.ok ? 'robot-1' : 'yaqeen-3'); renderSettings(); break;}
      case 'devices': if (devBusy) break; devBusy = true; try {devList = await pwaM.devices();} catch {devList = [];} devBusy = false; renderSettings(); break;
      case 'rmdev': if (confirm('إزالة هذا الجهاز من التنبيهات؟')) {await pwaM?.removeDevice?.(a.dataset.id); devList = (devList || []).filter(d => d.id !== a.dataset.id); renderSettings();} break;
      case 'sync': setStatus('syncing'); try {await flush(); await poll();} catch {} toast('تمت المزامنة', 'robot-1'); renderSettings(); break;
      case 'clear':
        if (!confirm('مسح النسخة المخزّنة وإعادة التحميل؟ (يبقى الرابط والتعديلات غير المرفوعة)')) break;
        localStorage.removeItem('zhq.cache');
        try {for (const k of await caches.keys()) await caches.delete(k);} catch {}
        try {indexedDB.databases?.().then(ds => ds.forEach(d => /zhq|blob/i.test(d.name || '') && indexedDB.deleteDatabase(d.name)));} catch {}
        setTimeout(() => location.reload(), 150); break;
      case 'logout':
        if (!confirm('الخروج من هذا الجهاز؟ ستحتاج رابط المقر من سند للدخول مرة أخرى.')) break;
        try {await pwaM?.disablePush?.();} catch {}
        ['zhq.k', 'zhq.cache', 'zhq.q'].forEach(k => localStorage.removeItem(k));
        location.hash = ''; location.reload(); break;
      case 'mapedit': hooks.cmd('mapedit'); break;
      case 'focus': e.preventDefault(); go('today', 'today'); requestAnimationFrame(() => $('#now')?.scrollIntoView({block: 'start'})); break;
    }
  });
  root.addEventListener('change', async e => {
    const el = e.target, k = el.dataset.set; if (!k) return;
    if (k === 'pname') {const v = el.value.trim(); if (v && v !== S.state?.meta?.name) write([[['meta', 'name'], v]], [], `اسم المشروع: ${v}`, 'edit'); return;}
    if (k === 'gags') {LS('zhq.gags', el.checked ? '1' : '0'); return renderSettings();}
    if (k === 'push') {
      el.disabled = true;
      if (el.checked) {const r = await pwaM?.enablePush?.().catch(x => ({ok: false, reason: String(x)})); if (!r?.ok) toast(r?.reason || 'تعذّر تفعيل التنبيهات', 'yaqeen-3'); else toast('تم تفعيل التنبيهات 🔔', 'robot-1');}
      else await pwaM?.disablePush?.();
      return renderSettings();
    }
    if (k.startsWith('p.')) {const v = el.type === 'checkbox' ? el.checked : k === 'p.lead' ? +el.value : el.value; prefPatch(k, v); renderSettings();}
  });
}

/* ---------------- init ---------------- */
export function initShell(h) {
  hooks = {...hooks, ...h};
  addEventListener('hashchange', parseHash);
  addEventListener('popstate', parseHash);
  addEventListener('zhq:go', e => deepLink(e.detail));
  addEventListener('zhq:cmd', e => {
    const c = String(e.detail || '');
    if (c === 'me-toggle') setMe(S.me === 'hassan' ? 'yaqeen' : 'hassan');
    else if (c === 'calm-toggle') setMotion((LS('zhq.calm') || '0') === '1' ? '0' : '1');
    else if (c === 'theme-toggle') {LS('zhq.theme', document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'); applyTheme();}
    else hooks.cmd(c);
    if (R.tab === 'settings') renderSettings();
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act="install"]'); if (a) {e.preventDefault(); install(); return;}
    const d = e.target.closest('[data-act="inst-dismiss"]'); if (d) {LS('zhq.inst.dismiss', '1'); syncInstall();}
  });
  // keep data-wide pairings honest across breakpoints
  let rz; addEventListener('resize', () => {clearTimeout(rz); rz = setTimeout(applyRoute, 160);});
  const lv = LS('zhq.calm') || '0';
  document.documentElement.classList.toggle('quiet', lv === '2');
  wireFab(); wireSettings(); syncMe();
  // initial route: hash wins, then last tab on this device, then Today
  const h0 = location.hash;
  if (/^#\/[a-z]/.test(h0) || h0.startsWith('#go=') || /^#[a-z]+$/.test(h0)) parseHash();
  else {const st = JSON.parse(LS('zhq.tab') || '{}'); go(st.tab || 'today', st.segs?.[st.tab], {replace: true, scroll: false});}
  on(w => {if (w.status && R.tab === 'settings') renderSettings();});
}
// called once the first data render is on screen
export function shellReady() {
  if (ready) return; ready = true;
  notes(); pwa();
  if (R.tab === 'settings') renderSettings();
  if (pendingGo) {const g = pendingGo; pendingGo = null; deepLink(g);}
}
export {syncPinned, syncInstall};
