// Boot + event wiring for Zawaya HQ.
import {S, $, $$, esc, on, emit, setStatus, readKey, keyFromText, loadAll, loadCache, poll, flush, pending, write, toast, hydrateBlobs,
  tasks, entities, ent, uid, nowISO, todayISO, addDays, PEOPLE, COLS, colOf, stageOf, calm, fmtTime} from './core.js';
import {initFx, measureBeams, burst, setLinks} from './fx.js';
import {initStage, intro, renderKpis, pose, say, poke, gag, busy} from './stage.js';
import {UI, renderAll, renderTasks, renderCalendar, renderCRM, renderMap, renderNow, renderLog, drawPins, drawPaths, mapGo, setDone, initDrag, autoAssign} from './views.js';
import {openTask, openEnt, openPlan, openEvent, openDay, closeDrawer, refreshDrawer, drawerOpen, newTask, newPlan, delTask, stepToTask, exportICS, uploadImage, lightbox, palette} from './drawer.js';
import {mountNotes, openNote, newNote} from './notes.js';
import * as pwa from './pwa.js';
import {initSettings, openSettings, applyTheme, renderSettingsIfOpen} from './settings.js';

const LS = (k, v) => v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v);

/* ---------------- boot ---------------- */
// Motion libraries load in the background: data never waits for them on a slow network.
const vendor = (() => {
  const load = n => new Promise((ok, no) => {const s = document.createElement('script'); s.src = 'js/vendor/' + n + '.min.js'; s.onload = ok; s.onerror = no; document.head.append(s);});
  return load('gsap').then(() => Promise.all(['ScrollTrigger', 'Draggable', 'Flip'].map(load))).catch(() => {});
})();

async function boot() {
  await Promise.race([vendor, new Promise(r => setTimeout(r, 1500))]);
  if (LS('zhq.calm') === '2') LS('zhq.calm', '0'); // v2 «هادئة» level retired: the trio always moves & talks unless motion is fully off
  localStorage.removeItem('zhq.gags');
  if (LS('zhq.calm') === '1') document.documentElement.classList.add('calm');
  const go0 = goFrom(location.hash);
  initFx(); initStage(); initDrag(); wire(); syncMeUI(); initSettings({syncMeUI, toggleCalm, mapEdit}); syncThemeChip();
  try {pwa.initPWA(); pwa.onChange(renderSettingsIfOpen);} catch (e) {console.warn('pwa', e);}
  if (go0) pendingGo = go0;
  S.key = readKey();
  if (S.key && location.hash) history.replaceState(null, '', location.pathname + location.search); // keep the key out of the address bar & history
  if (!S.key) return showGate();
  const cached = loadCache();
  if (cached) {try {renderEverything(); hideLoading(); intro(); runPendingGo();} catch (e) {console.error('cached render', e);}}
  setStatus('saving');
  try {
    await loadAll();
    setStatus('live');
    try {renderEverything(); intro(); runPendingGo();} catch (e) {console.error('render', e);}
    hideLoading();
    if (pending()) flush();
  } catch (e) {
    if (e.status === 403 || e.status === 404) {LS('zhq.k', ''); localStorage.removeItem('zhq.cache'); S.key = null; return showGate('الرابط غير صالح أو انتهت صلاحيته — اطلب الرابط الجديد من سند');}
    setStatus('offline');
    if (!cached) {hideLoading(); showGate('تعذّر الاتصال — تأكد من الإنترنت ثم أعد المحاولة');}
    else toast('أعمل بدون اتصال — سأحفظ تعديلاتكم وأرفعها لاحقاً', 'robot-2');
  }
  setInterval(poll, 15000);
  document.addEventListener('visibilitychange', () => {if (!document.hidden) poll();});
  addEventListener('online', () => {flush(); poll();});
}
function hideLoading() {$('#loading')?.classList.add('off');}
function showGate(msg = '') {
  hideLoading();
  const g = $('#gate'); g.hidden = false;
  $('#gate .err').textContent = msg;
  if (window.gsap && !calm()) gsap.from('.gate__trio img', {y: 40, opacity: 0, stagger: .12, duration: .6, ease: 'back.out(1.8)'});
  $('#gate form').onsubmit = ev => {
    ev.preventDefault();
    const k = keyFromText($('#gate input').value.trim());
    if (!k) {$('#gate .err').textContent = 'الصق رابط المقر الكامل كما أرسله سند'; return;}
    LS('zhq.k', k); location.hash = ''; location.reload();
  };
}

let rT;
function renderEverything() {
  document.title = `${S.state.meta?.name || 'Zawaya HQ'} · مقر الزوايا`;
  renderAll(); renderKpis(); syncPill();
  if (!notesMounted && $('#notes-body')) {notesMounted = true; try {mountNotes($('#notes-body'));} catch (e) {console.warn('notes', e);}}
  renderSettingsIfOpen();
  requestAnimationFrame(() => {measureBeams(); if (UI.view === 'path') drawPaths();});
  hydrateBlobs();
}
on(w => {
  if (w.status) return syncPill();
  clearTimeout(rT);
  rT = setTimeout(() => {
    if (S.dragging) return;
    renderEverything();
    refreshDrawer();
    if (w.remote) {pose('robot', 2, 2200); say('robot', 'وصل تحديث جديد ✨', 2200);}
  }, w.local ? 0 : 60);
});

/* ---------------- header pills ---------------- */
function syncPill() {
  const p = $('#sync'); if (!p) return;
  const st = S.readonly ? 'offline' : S.status;
  p.dataset.s = st;
  const txt = {live: 'متزامن', saving: 'يحفظ…', syncing: 'يزامن…', offline: 'بدون اتصال', denied: 'الرابط غير صالح', idle: '…'}[st] || st;
  p.querySelector('.lbl').textContent = txt + (pending() ? ` · ${pending()}` : '');
  p.title = S.lastSync ? `آخر مزامنة ${fmtTime(new Date(S.lastSync))}` : '';
}
function syncMeUI() {$$('.me button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.me === S.me)));}

/* ---------------- writes from fields ---------------- */
function fieldWrite(el) {
  const parts = el.dataset.p.split('|');
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.num) v = Number(v) || 0;
  if (v === '' && el.tagName === 'SELECT') v = null;
  if (v === '' && el.type === 'date') v = null;
  const [coll, id, field] = parts;
  const old = S.state[coll]?.[id]?.[field];
  if (old === v) return;
  const sets = [[parts, v], [[coll, id, 'updated_at'], nowISO()], [[coll, id, 'updated_by'], S.me]];
  if (coll === 'events') sets.splice(1, 2, [[coll, id, 'updated_at'], nowISO()]);
  let log = null;
  if (coll === 'tasks' && field === 'column') {
    sets.push([['tasks', id, 'status'], colOf(v).st]);
    if (v === 'done') {sets.push([['tasks', id, 'done_at'], nowISO()]); log = `أنجز ✔ «${S.state.tasks[id].title}»`;}
    else log = `نقل «${S.state.tasks[id].title}» إلى ${colOf(v).t}`;
  }
  if (coll === 'tasks' && field === 'due' && v) sets.push([['tasks', id, 'due_label'], null]);
  if (coll === 'entities' && field === 'stage') {
    const tid = 't' + Date.now().toString(36);
    const st = stageOf(v).t;
    sets.push([['entities', id, 'timeline', tid], {at: nowISO(), by: S.me, text: `المرحلة ← ${st}`}]);
    log = `${S.state.entities[id].name}: ${st}`;
    if (v === 'won') {gag('gagB-2'); burst(innerWidth / 2, innerHeight / 2);}
    else if (v === 'meeting') {pose('hassan', 1, 2200); say('hassan', 'موعد؟ ممتاز! 🤝', 2000);}
  }
  if (coll === 'plans' && field === 'status') log = `خطة «${S.state.plans[id].title}»: ${v}`;
  write(sets, [], log, field === 'column' ? 'move' : 'edit');
}

/* ---------------- Sanad requests (inbox) ---------------- */
const REQ = {
  board_review: () => 'راجع لوحة الأفكار وحدّث المقر بآخر نسخة',
  research: () => 'ابحث عن جهات جديدة محتملة تناسب خططنا مع أرقامها وإيميلاتها من مصادر عامة',
  entity: id => `حدّث بيانات «${ent(id)?.name}»: أخبار، تواصل، أفكار`,
  image: id => `ولّد صورة مثال لعمل يناسب «${ent(id)?.name}»`,
  plan: id => `طوّر خطة «${S.state.plans[id]?.title}» بخطوات وجهات وتواريخ مقترحة`,
  'image-plan': id => `ولّد صورة تصوّرية لخطة «${S.state.plans[id]?.title}»`,
};
function request(kind, id) {
  const text = REQ[kind]?.(id); if (!text) return;
  const iid = uid('in');
  write([[['inbox', iid], {kind: 'request', req: kind, ref: id || null, text, by: S.me, at: nowISO(), status: 'open'}]], [], `طلب من سند: ${text}`, 'request');
  busy(true); say('robot', 'تمام! سجلت الطلب 📝', 2400); setTimeout(() => busy(false), 2600);
  toast('سُجّل الطلب في «الوارد». قولوا لسند في الجروب: «راجع طلبات المقر»', 'robot-3', {label: 'نسخ', fn: () => copy('@سند راجع طلبات المقر')});
}
function copy(text) {
  (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast('نُسخ ✔', 'yaqeen-1')).catch(() => {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); toast('نُسخ ✔', 'yaqeen-1');
  });
}

/* ---------------- wiring ---------------- */
function wire() {
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    // map pins
    const pin = e.target.closest('.pin');
    if (pin && !a) {
      if (pin.dataset.ent) return openEnt(pin.dataset.ent);
      if (pin.dataset.cluster) {const ids = pin.dataset.cluster.split(','); if (UI.mapView !== 'muscat' && ids.every(i => ent(i)?.country === 'OM')) mapGo(UI.mapView === 'gcc' ? 'oman' : 'muscat'); else clusterTip(pin, ids); return;}
    }
    const land = e.target.closest('.land.is-edit');
    if (land && !a) {
      const cyc = {'': 'later', later: 'near', near: 'focus', focus: ''};
      const cc = land.dataset.cc, nv = cyc[S.state.meta?.regions?.[cc] || ''];
      write([[['meta', 'regions', cc], nv || null]], [], `خريطة التوسع: ${cc} ← ${nv || 'خارج الخطة'}`, 'edit'); return;
    }
    const card = e.target.closest('.kb .card');
    if (card && !a && !S.dragging) return openTask(card.dataset.id);
    if (!a) return;
    const {act, id} = a.dataset;
    switch (act) {
      case 'close': closeDrawer(); break;
      case 'task': openTask(id); break;
      case 'ent': openEnt(id); break;
      case 'plan': openPlan(id); break;
      case 'event': openEvent(id); break;
      case 'day': openDay(a.dataset.date); break;
      case 'done': {
        e.stopPropagation();
        const on = a.getAttribute('aria-checked') !== 'true', r = a.getBoundingClientRect();
        a.setAttribute('aria-checked', String(on));
        setDone(id, on, {x: r.left + r.width / 2, y: r.top + r.height / 2}); break;
      }
      case 'done-d': {const t = S.state.tasks[id]; const r = a.getBoundingClientRect(); setDone(id, t.status !== 'done', {x: r.left + r.width / 2, y: r.top}); break;}
      case 'task-new': {const tid = newTask(a.dataset.col || 'today'); if (a.dataset.date) write([[['tasks', tid, 'due'], a.dataset.date]]); break;}
      case 'task-del': if (confirm('حذف هذه المهمة؟')) delTask(id); break;
      case 'ck': {const ck = [...(S.state.tasks[id].checklist || [])]; ck[+a.dataset.i] = {...ck[+a.dataset.i], done: !ck[+a.dataset.i].done}; write([[['tasks', id, 'checklist'], ck]]); break;}
      case 'ck-del': {const ck = [...(S.state.tasks[id].checklist || [])]; ck.splice(+a.dataset.i, 1); write([[['tasks', id, 'checklist'], ck]]); break;}
      case 'focus': {const f = S.state.meta.weekly_focus[id]; write([[['meta', 'weekly_focus', id, 'done'], !f.done]], [], f.done ? null : `تركيز الأسبوع ✔ ${f.text}`, 'done'); if (!f.done) {const r = a.getBoundingClientRect(); burst(r.left, r.top);} break;}
      case 'focus-add': {const k = 'f' + Date.now().toString(36); write([[['meta', 'weekly_focus', k], {text: 'تركيز جديد', done: false}]]); setTimeout(() => $(`[data-focus="${k}"]`)?.select(), 80); break;}
      case 'step': {
        const p = S.state.plans[id], ph = JSON.parse(JSON.stringify(p.phases)); const s = ph[+a.dataset.pi].steps[+a.dataset.si]; s.done = !s.done;
        write([[['plans', id, 'phases'], ph]], [], s.done ? `خطوة ✔ ${s.text}` : null, 'done');
        if (s.done) {const r = a.getBoundingClientRect(); burst(r.left, r.top); pose('yaqeen', 4, 1600);}
        if (s.task && S.state.tasks[s.task] && (S.state.tasks[s.task].status === 'done') !== s.done) setDone(s.task, s.done);
        break;
      }
      case 'step-task': stepToTask(id, +a.dataset.pi, +a.dataset.si); break;
      case 'plan-new': newPlan(); break;
      case 'plan-del': if (confirm('حذف هذه الخطة؟')) {const p = JSON.parse(JSON.stringify(S.state.plans[id])); write([], [['plans', id]], `حذف خطة «${p.title}»`, 'delete'); closeDrawer(); toast('حُذفت الخطة', 'hassan-4', {label: 'تراجع', fn: () => write([[['plans', id], p]], [], 'استرجاع خطة', 'restore')});} break;
      case 'ent-task': {const en = ent(id); newTask('today', {title: `متابعة ${en.name}`, entity: id, note: en.first_step || ''}); break;}
      case 'event-new': openEvent(null, {date: a.dataset.date, entity: a.dataset.ent}); break;
      case 'event-del': if (confirm('حذف الموعد؟')) {write([], [['events', id]], 'حذف موعد', 'delete'); closeDrawer();} break;
      case 'ics-one': e.stopPropagation(); exportICS([id]); break;
      case 'ics-all': exportICS(); break;
      case 'ics-task': {const t = S.state.tasks[id]; import('./views.js').then(m => m.download('zawaya-task.ics', m.icsFor([{id, title: t.title, date: t.due, entity: t.entity, note: t.note}])));} break;
      case 'cal-prev': case 'cal-next': {const d = act === 'cal-prev' ? -1 : 1; let {y, m} = UI.cal; m += d; if (m < 0) {m = 11; y--;} if (m > 11) {m = 0; y++;} UI.cal = {y, m}; renderCalendar(); break;}
      case 'cal-today': UI.cal = null; renderCalendar(); break;
      case 'copy': copy(a.dataset.from ? $(a.dataset.from).textContent : a.dataset.text); break;
      case 'c-ok': {const cs = JSON.parse(JSON.stringify(ent(id).contacts)); cs[+a.dataset.i].state = 'sourced'; cs[+a.dataset.i].checked_by = S.me; write([[['entities', id, 'contacts'], cs]], [], `أكّد ${cs[+a.dataset.i].value}`, 'edit'); break;}
      case 'req': request(a.dataset.req, id); break;
      case 'inbox-done': write([[['inbox', id, 'status'], 'done']]); break;
      case 'inbox-task': {const it = S.state.inbox[id]; newTask('backlog', {title: it.text}); write([[['inbox', id, 'status'], 'done']]); break;}
      case 'lb-blob': {const im = S.state.images[id]; lightbox(im.blob, im.caption); break;}
      case 'lb-blob-raw': lightbox(a.dataset.blob, a.dataset.cap); break;
      case 'lb-src': lightbox(a.dataset.src, a.dataset.cap); break;
      case 'map-edit': UI.mapEdit = !UI.mapEdit; renderMap(); if (UI.mapEdit) toast('اضغط على دولة: لاحقاً ← طموح ← تركيز', 'robot-2'); break;
      case 'auto': autoAssign(); break;
      case 'calm': toggleCalm(); break;
      case 'theme': {const th = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; LS('zhq.theme', th); applyTheme(); syncThemeChip(); renderSettingsIfOpen(); toast(th === 'light' ? 'الوضع النهاري ☀️' : 'الوضع الليلي 🌙', th === 'light' ? 'hassan-1' : 'robot-1'); break;}
      case 'settings': openSettings(); break;
      case 'pal': palette(); break;
      case 'gag': gag(); break;
    }
  });
  // segmented controls
  document.addEventListener('click', e => {
    const v = e.target.closest('[data-view]'); if (v) {UI.view = v.dataset.view; LS('zhq.view', UI.view); renderTasks(); if (UI.view === 'path') requestAnimationFrame(drawPaths);}
    const o = e.target.closest('[data-owner]'); if (o) {UI.owner = o.dataset.owner; renderTasks();}
    const s = e.target.closest('[data-stage]'); if (s) {UI.stage = s.dataset.stage; renderCRM();}
    const mv = e.target.closest('[data-mapview]'); if (mv) mapGo(mv.dataset.mapview);
    const me = e.target.closest('.me button'); if (me) {S.me = me.dataset.me; LS('zhq.me', S.me); syncMeUI(); const w = S.me === 'yaqeen' ? 'yaqeen' : 'hassan'; pose(w, w === 'yaqeen' ? 2 : 1, 2000); say(w, w === 'yaqeen' ? 'أنا هنا 😄' : 'حاضر! 👋', 1800);}
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.p) return fieldWrite(el);
    if (el.dataset.due) return write([[['tasks', el.dataset.due, 'due'], el.value || null], [['tasks', el.dataset.due, 'due_label'], null]], [], `حدّد موعد «${S.state.tasks[el.dataset.due].title}»`, 'edit');
    if (el.dataset.focus) return write([[['meta', 'weekly_focus', el.dataset.focus, 'text'], el.value]]);
    if (el.dataset.up) return uploadImage(el);
    if (el.id === 'crm-country') {UI.country = el.value; renderCRM();}
    if (el.id === 'crm-sector') {UI.sector = el.value; renderCRM();}
  });
  let qT;
  document.addEventListener('input', e => {
    if (e.target.id === 'crm-q') {clearTimeout(qT); qT = setTimeout(() => {UI.q = e.target.value; const pos = e.target.selectionStart; renderCRM(); const q = $('#crm-q'); q.focus(); q.setSelectionRange(pos, pos);}, 180);}
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('input'), v = inp.value.trim(); if (!v) return;
    const {form, id} = f.dataset;
    if (form === 'capture') {write([[['inbox', uid('in')], {kind: 'note', text: v, by: S.me, at: nowISO(), status: 'open'}]], [], `التقط: ${v}`, 'capture'); pose('robot', 3, 1500); say('robot', 'التقطتها! 📥', 1600);}
    else if (form === 'ck') write([[['tasks', id, 'checklist'], [...(S.state.tasks[id].checklist || []), {text: v, done: false}]]]);
    else if (form === 'step') {const ph = JSON.parse(JSON.stringify(S.state.plans[id].phases)); ph[+f.dataset.pi].steps.push({id: 's' + Date.now().toString(36), text: v, owner: null, due: null, done: false}); write([[['plans', id, 'phases'], ph]], [], `خطوة جديدة: ${v}`, 'add');}
    else if (form === 'phase') {const ph = JSON.parse(JSON.stringify(S.state.plans[id].phases || [])); ph.push({id: 'p' + Date.now().toString(36), title: v, steps: []}); write([[['plans', id, 'phases'], ph]]);}
    else if (form === 'ent-note') write([[['entities', id, 'timeline', 't' + Date.now().toString(36)], {at: nowISO(), by: S.me, text: v}]], [], `${ent(id).name}: ${v}`, 'note');
    else if (form === 'contact') {
      const type = /@/.test(v) ? 'email' : /^[+\d\s()-]{6,}$/.test(v) ? 'phone' : /^https?:/.test(v) ? 'social' : null;
      if (!type) return toast('اكتب رقماً أو إيميلاً أو رابطاً', 'yaqeen-3');
      write([[['entities', id, 'contacts'], [...(ent(id).contacts || []), {type, value: v, label: 'أضيف يدوياً', source: '', state: 'needs_check', by: S.me}]]], [], `أضاف تواصل لـ ${ent(id).name}`, 'edit');
    }
    inp.value = '';
  });
  // keyboard
  document.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {e.preventDefault(); palette(); return;}
    if (e.key === 'Escape') {if (closeDrawer()) e.preventDefault(); return;}
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'n' || e.key === 'ى') {e.preventDefault(); $('#cap')?.focus(); $('#log')?.scrollIntoView({behavior: calm() ? 'auto' : 'smooth', block: 'center'});}
    if (e.key === '/') {e.preventDefault(); palette();}
    if (e.key === 'Enter' && document.activeElement?.matches('.kb .card')) openTask(document.activeElement.dataset.id);
    if (e.key === 'Enter' && document.activeElement?.matches('.pin')) document.activeElement.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  });
  $('#scrim').addEventListener('click', closeDrawer);
  // map hover tooltip + link beams
  document.addEventListener('pointerover', e => {
    const pin = e.target.closest?.('.pin[data-ent]');
    const tip = $('#maptip');
    if (pin && tip) {
      const en = ent(pin.dataset.ent), r = pin.getBoundingClientRect(), w = $('.mapwrap').getBoundingClientRect();
      tip.innerHTML = `<b>${esc(en.name)}</b><br><small>${esc(en.sector || '')} · ${esc(en.city || '')}</small>`;
      tip.style.left = (r.left - w.left + r.width / 2) + 'px'; tip.style.top = (r.top - w.top) + 'px'; tip.classList.add('on');
      const card = $(`.ent[data-ent="${CSS.escape(pin.dataset.ent)}"]`); if (card) setLinks(pin, [card]);
    } else if (tip && e.target.closest?.('.mapwrap') && !pin) tip.classList.remove('on');
    const crd = e.target.closest?.('.kb .card[data-task]');
    if (crd && !S.dragging && !drawerOpen()) {
      const t = S.state.tasks[crd.dataset.task];
      const tg = [t?.entity && $(`.ent[data-ent="${CSS.escape(t.entity)}"]`), t?.plan && $(`.plan[data-plan="${CSS.escape(t.plan)}"]`)].filter(Boolean);
      setLinks(tg.length ? crd : null, tg);
    }
  });
  document.addEventListener('pointerout', e => {if (e.target.closest?.('.kb .card') && !drawerOpen()) setLinks(null, []);});
  // dock highlight
  const io = new IntersectionObserver(es => {for (const en of es) if (en.isIntersecting) $$('.dock a, .tabbar a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));}, {rootMargin: '-45% 0px -50% 0px'});
  $$('.deck > section').forEach(s => io.observe(s));
  let rz; addEventListener('resize', () => {clearTimeout(rz); rz = setTimeout(() => {drawPins(); if (UI.view === 'path') drawPaths(); measureBeams();}, 150);});
  // section reveal
  if (window.gsap && window.ScrollTrigger && !calm()) {
    gsap.registerPlugin(ScrollTrigger);
    $$('.deck > section').forEach(s => gsap.from(s, {y: 36, opacity: 0, duration: .7, ease: 'power3.out', scrollTrigger: {trigger: s, start: 'top 92%', once: true}}));
  }
}
function clusterTip(pin, ids) {
  const tip = $('#maptip'), r = pin.getBoundingClientRect(), w = $('.mapwrap').getBoundingClientRect();
  tip.innerHTML = ids.map(i => `<button class="mini" style="--c:var(--gold);width:100%;margin:2px 0" data-act="ent" data-id="${esc(i)}"><span class="dot"></span><span>${esc(ent(i)?.name)}</span></button>`).join('');
  tip.style.left = (r.left - w.left + r.width / 2) + 'px'; tip.style.top = (r.top - w.top) + 'px'; tip.classList.add('on', 'is-list');
}
function toggleCalm() {
  const on = !document.documentElement.classList.contains('calm');
  document.documentElement.classList.toggle('calm', on); LS('zhq.calm', on ? '1' : '0');
  $('[data-act="calm"]')?.setAttribute('aria-pressed', String(on));
  toast(on ? 'أوقفت الحركة 😴' : 'رجعت الحركة 🎬', on ? 'robot-2' : 'robot-1');
  if (!on) location.reload();
}


/* ---------------- deep links: #go=kind:id (notifications · notes links · SW clicks) ---------------- */
let pendingGo = null, notesMounted = false;
function goFrom(h) {const x = /(?:^#|[&#])go=([^&]+)/.exec(h || ''); if (!x) return null; try {return decodeURIComponent(x[1]);} catch {return x[1];}}
function runPendingGo() {if (pendingGo && S.state) {const g = pendingGo; pendingGo = null; setTimeout(() => runGo(g), 250);}}
function scrollToSec(sel) {$(sel)?.scrollIntoView({block: 'start', behavior: calm() ? 'auto' : 'smooth'});}
function runGo(g) {
  if (!g) return;
  if (!S.state) {pendingGo = g; return;}
  const i = g.indexOf(':'), k = i < 0 ? g : g.slice(0, i), id = i < 0 ? '' : g.slice(i + 1);
  const has = c => !!(id && S.state[c]?.[id]);
  switch (k) {
    case 'today': scrollToSec('#now'); break;
    case 'log': scrollToSec('#log'); break;
    case 'task': has('tasks') ? openTask(id) : scrollToSec('#tasks'); break;
    case 'task-new': newTask('today'); break;
    case 'event': has('events') ? openEvent(id) : scrollToSec('#calendar'); break;
    case 'event-new': openEvent(null, {}); break;
    case 'plan': has('plans') ? openPlan(id) : scrollToSec('#plans'); break;
    case 'ent': has('entities') ? openEnt(id) : scrollToSec('#crm'); break;
    case 'note': closeDrawer(); scrollToSec('#notes'); if (has('notes')) setTimeout(() => openNote(id), 450); break;
    case 'note-new': closeDrawer(); scrollToSec('#notes'); setTimeout(() => newNote(), 450); break;
    case 'settings': openSettings(id || null); break;
    default: scrollToSec('#now');
  }
}
addEventListener('hashchange', () => {
  const g = goFrom(location.hash); if (!g) return;
  history.replaceState(null, '', location.pathname + location.search);
  runGo(g);
});
addEventListener('zhq:go', e => runGo(String(e.detail || '')));
function syncThemeChip() {
  const c = $('#theme-chip'); if (!c) return;
  const light = document.documentElement.dataset.theme === 'light';
  c.textContent = light ? '🌙' : '☀️';
  c.setAttribute('aria-label', light ? 'الوضع الليلي' : 'الوضع النهاري');
}
addEventListener('zhq:theme', syncThemeChip);
function mapEdit() {
  closeDrawer(); UI.mapEdit = true; renderMap(); scrollToSec('#map');
  toast('اضغط على دولة: لاحقاً ← طموح ← تركيز', 'robot-2');
}

boot();
