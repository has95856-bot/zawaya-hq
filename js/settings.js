// ⚙️ Settings drawer for Zawaya HQ v2.1 — theme · text size · who am I · motion · notifications · app · sync · project · about.
// Lives in the existing side drawer, so the approved v1 layout stays untouched.
import {S, $, $$, esc, toast, write, pending, flush, poll, setStatus, fmtTime, PEOPLE, calm} from './core.js';
import {CHANGELOG, VERSION} from './config.js';
import {openDrawer, drawerOpen} from './drawer.js';
import * as pwaM from './pwa.js';
import {pose, say} from './stage.js';

const WHY = {denied: 'التنبيهات محظورة من المتصفح — اسمح بها من إعدادات الموقع', unsupported: 'هذا المتصفح لا يدعم التنبيهات', nokey: 'افتح المقر من رابطك الخاص أولاً', readonly: 'المقر في وضع القراءة فقط الآن', 'ios-install': 'ثبّت المقر على الشاشة الرئيسية أولاً'};
const why = r => WHY[r] || r || 'تعذّر تفعيل التنبيهات';

const LS = (k, v) => v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v);
let hooks = {syncMeUI: () => {}, toggleCalm: () => {}, mapEdit: () => {}};
let devList = null, devBusy = false, wired = false;

/* ---------- theme ---------- */
const mqDark = matchMedia('(prefers-color-scheme: dark)');
export function applyTheme() {
  const pref = LS('zhq.theme') || 'dark';
  const th = pref === 'auto' ? (mqDark.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = th;
  $('meta[name="theme-color"]')?.setAttribute('content', th === 'light' ? '#F6F1E7' : '#070B1E');
  document.documentElement.classList.toggle('fs-lg', LS('zhq.fs') === 'lg');
  dispatchEvent(new Event('zhq:theme'));
}
mqDark.addEventListener?.('change', () => {if (LS('zhq.theme') === 'auto') applyTheme();});

/* ---------- markup helpers ---------- */
const acc = (id, emo, title, sub, body) => `<details class="acc" id="acc-${id}" data-acc="${id}"><summary><span class="acc__e" aria-hidden="true">${emo}</span>
  <span class="acc__t"><b>${title}</b><small>${sub}</small></span><svg class="acc__chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></summary><div class="acc__b">${body}</div></details>`;
const seg = (name, cur, opts) => `<div class="segc" role="radiogroup">${opts.map(([v, t]) => `<button role="radio" data-set="${name}" data-v="${v}" aria-checked="${v === cur}">${t}</button>`).join('')}</div>`;
const sw = (name, on, label, dis = false) => `<label class="row row--sw"><span>${label}</span><input type="checkbox" class="sw" data-set="${name}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;
const PLAT = {android: 'Android', ios: 'iPhone', inapp: 'متصفح داخل تطبيق', desktop: 'كمبيوتر'};
const pst = () => {try {return pwaM.state?.() || null;} catch {return null;}};

export function openSettings(section = null) {
  openDrawer({title: '⚙️ الإعدادات', sub: 'المظهر · التنبيهات · التطبيق · المزامنة', body: '<div id="settings-body" class="settings"></div>', c: 'var(--gold)', kind: 'settings', id: null});
  renderSettings(false);
  const open = section || 'theme';
  const d = $('#acc-' + open); if (d) {d.open = true; if (section) requestAnimationFrame(() => d.scrollIntoView({block: 'start', behavior: calm() ? 'auto' : 'smooth'}));}
}
export function renderSettingsIfOpen() {
  if (drawerOpen()?.kind !== 'settings') return;
  const a = document.activeElement, root = $('#settings-body');
  if (a && root?.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox') return; // never clobber typing
  renderSettings();
}

export function renderSettings(keepOpen = true) {
  const root = $('#settings-body'); if (!root) return;
  const open = new Set(keepOpen ? $$('.acc[open]', root).map(d => d.dataset.acc) : []);
  const th = LS('zhq.theme') || 'dark', fs = LS('zhq.fs') || 'md', mv = LS('zhq.calm') === '1' ? '1' : '0';
  const s = pst(), p = s?.push, pr = s?.prefs || {};
  const thName = {dark: '🌙 ليلي', light: '☀️ نهاري', auto: '🌓 تلقائي'}[th];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mvName = (mv === '1' ? 'متوقفة' : 'كاملة — الشخصيات تتحرك وتتكلم') + (reduced && mv === '0' ? ' (النظام يطلب تقليل الحركة)' : '');
  const syncTxt = {live: 'متزامن', saving: 'يحفظ…', syncing: 'يزامن…', offline: 'بدون اتصال', denied: 'الرابط غير صالح', idle: '…'}[S.readonly ? 'offline' : S.status] || '';
  const last = S.lastSync ? ` · آخر مزامنة ${fmtTime(new Date(S.lastSync))}` : '';
  const m = S.state?.meta || {};

  let notif;
  if (!s) notif = `<p class="muted">غير متاح الآن — أعد فتح الصفحة.</p>`;
  else if (!p?.supported && !p?.needsInstall) notif = `<p class="muted">هذا المتصفح لا يدعم التنبيهات. جرّب Chrome على أندرويد أو ثبّت المقر على iPhone.</p>`;
  else if (p.needsInstall) notif = `<p class="muted">على iPhone تعمل التنبيهات بعد تثبيت المقر على الشاشة الرئيسية (iOS 16.4+).</p><button class="btn btn--gold btn--wide" data-sact="install">📲 ثبّت التطبيق أولاً</button>`;
  else {
    const on = p.subscribed;
    notif = `${on ? sw('push', true, '<b>تنبيهات هذا الجهاز</b> <small class="ok">مفعّلة ✔</small>') : `<button class="btn btn--gold btn--wide" data-sact="push-on" ${p.permission === 'denied' ? 'disabled' : ''}>🔔 فعّل التنبيهات على هذا الجهاز</button>`}
    ${p.permission === 'denied' ? '<p class="warn">التنبيهات محظورة من إعدادات المتصفح — افتح إعدادات الموقع واسمح بها.</p>' : ''}
    <fieldset class="grp"${on ? '' : ' disabled'}><legend>أنواع التنبيه</legend>
      ${sw('p.brief', pr.brief, 'ملخص الصباح')}
      <label class="row"><span>وقت ملخص الصباح <small class="t12echo num">${esc(fmtTime(pr.brief_at))}</small></span><input type="time" data-set="p.brief_at" value="${esc(pr.brief_at || '07:30')}"></label>
      ${sw('p.events', pr.events, 'قبل المواعيد')}
      <label class="row"><span>قبلها بـ</span><select data-set="p.lead">${[15, 30, 60, 120].map(n => `<option value="${n}" ${+pr.lead === n ? 'selected' : ''}>${n} دقيقة</option>`).join('')}</select></label>
      ${sw('p.due', pr.due, 'مهام اليوم والمتأخرة')}
      ${sw('p.changes', pr.changes, 'تحديثات الشريك وسند')}
      ${sw('p.assigned', pr.assigned, 'مهمة أُسندت لي')}
    </fieldset>
    <fieldset class="grp"${on ? '' : ' disabled'}><legend>وقت الهدوء</legend>
      <label class="row"><span>من <small class="t12echo num">${esc(fmtTime(pr.quiet?.from || '22:00'))}</small></span><input type="time" data-set="p.quiet.from" value="${esc(pr.quiet?.from || '22:00')}"></label>
      <label class="row"><span>إلى <small class="t12echo num">${esc(fmtTime(pr.quiet?.to || '07:00'))}</small></span><input type="time" data-set="p.quiet.to" value="${esc(pr.quiet?.to || '07:00')}"></label>
      ${sw('p.events_in_quiet', !!pr.events_in_quiet, 'اسمح بتنبيه المواعيد وقت الهدوء')}
    </fieldset>
    <div class="row"><button class="btn" data-sact="test" ${on ? '' : 'disabled'}>🔔 جرّب تنبيه</button><button class="btn btn--ghost" data-sact="devices">📱 أجهزتنا</button></div>
    <ul class="devs">${devList ? (devList.length ? devList.map(d => `<li><span><b>${esc(d.label || PEOPLE[d.who]?.name || '')}</b>${d.me ? ' <em>(هذا الجهاز)</em>' : ''}<small>${esc(PEOPLE[d.who]?.name || d.who || '')} · ${esc(d.ua || '')}${d.at ? ' · ' + esc(fmtTime(d.at)) : ''}</small></span><button class="btn btn--sm btn--ghost" data-sact="rmdev" data-id="${esc(d.id)}">إزالة</button></li>`).join('') : '<li class="muted">لا أجهزة مسجّلة بعد</li>') : ''}</ul>`;
  }
  const notifSub = !s ? 'غير متاح' : p?.subscribed ? 'مفعّلة على هذا الجهاز' : 'غير مفعّلة';

  let app;
  if (!s) app = `<p class="muted">غير متاح الآن.</p>`;
  else app = `<div class="row"><span>الحالة</span><b>${s.standalone ? 'مثبّت ✔' : 'غير مثبّت'}</b></div>
    ${s.standalone ? '' : `<button class="btn btn--gold btn--wide" data-sact="install">📲 ثبّت التطبيق</button>
    <p class="muted">${s.platform === 'ios' ? 'على iPhone: زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية».' : s.platform === 'inapp' ? 'افتح الرابط في Chrome أو Safari أولاً ثم ثبّته.' : s.canPrompt ? 'يُضاف كأيقونة ويفتح بملء الشاشة.' : 'من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'}</p>`}
    <div class="row">${s.update ? '<button class="btn btn--gold" data-sact="apply">✨ نسخة جديدة — حدّث</button>' : '<button class="btn" data-sact="check">🔄 تحقّق من تحديث</button>'}<span class="muted num">v${esc(s.version || VERSION)} · ${esc(PLAT[s.platform] || '')}</span></div>`;
  const appSub = !s ? 'غير متاح' : s.standalone ? 'مثبّت ✔' : 'غير مثبّت';

  // all dynamic values below pass through esc(); labels are static strings
  root.innerHTML = [
    acc('theme', '🎨', 'المظهر', `${thName} · الخط ${fs === 'lg' ? 'كبير' : 'عادي'}`, `<div class="row row--col"><span>الألوان</span>${seg('theme', th, [['dark', '🌙 ليلي'], ['light', '☀️ نهاري'], ['auto', '🌓 تلقائي']])}</div>
      <div class="row row--col"><span>حجم الخط</span>${seg('fs', fs, [['md', 'عادي'], ['lg', 'كبير']])}</div>`),
    acc('me', '🙋', 'أنا مين؟', PEOPLE[S.me]?.name || '', `<div class="whoami">${['hassan', 'yaqeen'].map(w => `<button class="who" data-set="me" data-v="${w}" aria-pressed="${S.me === w}"><img src="${PEOPLE[w].av}" alt="" width="88" height="88"><b>${PEOPLE[w].name}</b></button>`).join('')}</div>
      <p class="muted">يحدد اسمك في السجل، مهامي اليوم، لون أوراقك، والتنبيهات التي تصلك.</p>`),
    acc('motion', '🎬', 'الحركة', mvName, `${seg('motion', mv, [['0', '🎬 كاملة'], ['1', '⏸ بدون']])}
      <p class="muted">«كاملة»: حسن ويقين وسند يتحركون ويتكلمون وحدهم. «بدون» يوقف كل الحركة.</p>`),
    acc('notify', '🔔', 'التنبيهات', notifSub, notif),
    acc('app', '📲', 'التطبيق', appSub, app),
    acc('sync', '🔄', 'المزامنة', syncTxt + last, `<div class="row"><span>تعديلات بانتظار الرفع</span><b class="num">${pending()}</b></div>
      <button class="btn btn--wide" data-sact="sync">⟳ زامِن الآن</button>
      <button class="btn btn--ghost btn--wide" data-sact="clear">🧹 امسح النسخة المخزّنة وأعد التحميل</button>
      <button class="btn btn--danger btn--wide" data-sact="logout">⎋ اخرج من هذا الجهاز</button>`),
    acc('project', '🧭', 'المشروع', esc(m.name || 'مختبر الزوايا'), `<label class="row row--col"><span>اسم المشروع</span><input type="text" data-set="pname" value="${esc(m.name || '')}" maxlength="80"></label>
      <div class="btnlist">
        <button class="btn" data-sact="mapedit">🗺 تعديل خريطة التوسع</button>
        <button class="btn" data-act="req" data-req="board_review">🤖 اطلب من سند مراجعة اللوحة</button>
        <button class="btn" data-act="req" data-req="research">🔎 ابحث عن جهات جديدة</button>
        <button class="btn" data-act="ics-all">⤓ تصدير الكلندر ‎.ics</button>
      </div>`),
    acc('about', 'ℹ️', 'عن المقر', `v${VERSION}`, `<p><b>مقر الزوايا</b> <span class="num">v${VERSION}</span> — بناه سند 🤖 لحسن ويقين.</p>
      <dl class="keys"><dt><kbd>⌘K</kbd> أو <kbd>/</kbd></dt><dd>بحث وأوامر</dd><dt><kbd>N</kbd></dt><dd>التقاط فكرة</dd><dt><kbd>⇧N</kbd></dt><dd>ورقة جديدة في «أوراقنا»</dd><dt><kbd>Esc</kbd></dt><dd>إغلاق</dd></dl>
      <h3 class="acc__h">آخر التغييرات</h3><ul class="chlog">${CHANGELOG.slice(0, 6).map(c => `<li>${esc(c)}</li>`).join('')}</ul>`),
  ].join('');
  open.forEach(id => {const d = $('#acc-' + id); if (d) d.open = true;});
}

function prefPatch(path, val) {
  const s = pst(); if (!s || !pwaM.setPrefs) return;
  const parts = path.split('.').slice(1);
  if (parts[0] === 'quiet') pwaM.setPrefs({quiet: {...(s.prefs?.quiet || {}), [parts[1]]: val}});
  else pwaM.setPrefs({[parts[0]]: val});
}
function setMe(who) {
  if (!PEOPLE[who] || who === 'sanad' || S.me === who) return;
  S.me = who; LS('zhq.me', who); hooks.syncMeUI();
  const w = who === 'yaqeen' ? 'yaqeen' : 'hassan';
  try {pose(w, w === 'yaqeen' ? 2 : 1, 2000); say(w, `أهلاً ${PEOPLE[w].name} 👋`, 2000);} catch {}
}
const inSettings = e => e.target.closest?.('#settings-body');

export function initSettings(h = {}) {
  hooks = {...hooks, ...h};
  if (wired) return; wired = true;
  const dr = $('#drawer'); if (!dr) return;
  dr.addEventListener('click', async e => {
    if (!inSettings(e)) return;
    const b = e.target.closest('[data-set][data-v]');
    if (b) {
      const {set, v} = b.dataset;
      if (set === 'theme') {LS('zhq.theme', v); applyTheme();}
      else if (set === 'fs') {LS('zhq.fs', v); applyTheme();}
      else if (set === 'me') setMe(v);
      else if (set === 'motion') {const cur = LS('zhq.calm') === '1' ? '1' : '0'; if (cur !== v) hooks.toggleCalm();}
      return renderSettings();
    }
    const a = e.target.closest('[data-sact]'); if (!a) return;
    switch (a.dataset.sact) {
      case 'install': pwaM.install?.(); break;
      case 'check': await pwaM.checkUpdate?.(); toast(pst()?.update ? 'نسخة جديدة جاهزة ✨' : 'عندك آخر نسخة ✔', 'robot-1'); renderSettings(); break;
      case 'apply': pwaM.applyUpdate?.(); break;
      case 'test': pwaM.testNotify?.(); break;
      case 'push-on': {a.disabled = true; const r = await pwaM.enablePush?.().catch(x => ({ok: false, reason: String(x)})); toast(r?.ok ? 'تم تفعيل التنبيهات 🔔' : why(r?.reason), r?.ok ? 'robot-1' : 'yaqeen-3'); renderSettings(); break;}
      case 'devices': if (devBusy) break; devBusy = true; try {devList = await pwaM.devices();} catch {devList = [];} devBusy = false; renderSettings(); break;
      case 'rmdev': if (confirm('إزالة هذا الجهاز من التنبيهات؟')) {await pwaM.removeDevice?.(a.dataset.id); devList = (devList || []).filter(d => d.id !== a.dataset.id); renderSettings();} break;
      case 'sync': setStatus('syncing'); try {await flush(); await poll();} catch {} toast('تمت المزامنة', 'robot-1'); renderSettings(); break;
      case 'clear':
        if (!confirm('مسح النسخة المخزّنة وإعادة التحميل؟ (يبقى الرابط والتعديلات غير المرفوعة)')) break;
        localStorage.removeItem('zhq.cache');
        try {for (const k of await caches.keys()) await caches.delete(k);} catch {}
        setTimeout(() => location.reload(), 150); break;
      case 'logout':
        if (!confirm('الخروج من هذا الجهاز؟ ستحتاج رابط المقر من سند للدخول مرة أخرى.')) break;
        try {await pwaM.disablePush?.();} catch {}
        ['zhq.k', 'zhq.cache', 'zhq.q'].forEach(k => localStorage.removeItem(k));
        location.hash = ''; location.reload(); break;
      case 'mapedit': hooks.mapEdit(); break;
    }
  });
  dr.addEventListener('change', async e => {
    if (!inSettings(e)) return;
    const el = e.target, k = el.dataset.set; if (!k) return;
    if (k === 'pname') {const v = el.value.trim(); if (v && v !== S.state?.meta?.name) write([[['meta', 'name'], v]], [], `اسم المشروع: ${v}`, 'edit'); return;}
    if (k === 'push') {
      el.disabled = true;
      if (el.checked) {const r = await pwaM.enablePush?.().catch(x => ({ok: false, reason: String(x)})); toast(r?.ok ? 'تم تفعيل التنبيهات 🔔' : why(r?.reason), r?.ok ? 'robot-1' : 'yaqeen-3');}
      else await pwaM.disablePush?.();
      return renderSettings();
    }
    if (k.startsWith('p.')) {const v = el.type === 'checkbox' ? el.checked : k === 'p.lead' ? +el.value : el.value; prefPatch(k, v); renderSettings();}
  });
}
