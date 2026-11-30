// Drawers (task · entity · plan · event · day), lightbox with pan/zoom, command palette.
// Safety: every dynamic string is passed through esc() before it is placed in markup; URLs are restricted to http(s).
import {S, $, $$, esc, write, tasks, entities, plans, events, ent, PEOPLE, COLS, STAGES, stageOf, PLAN_ST, COUNTRY,
  todayISO, dayMonth, dayName, relDay, ago, fmtTime, agoStamp, uid, nowISO, toast, hydrateBlobs, putBlob, imageToWebp, blobURL, colOf, personChip, planProgress, scoreSum, calm} from './core.js';
import {I, setDone, icsFor, download} from './views.js';
import {setLinks} from './fx.js';
import {pose, say} from './stage.js';

const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const host = u => {try {return new URL(u).hostname.replace(/^www\./, '');} catch {return '';}};
const P = (...parts) => parts.map(p => String(p).replace(/\|/g, '')).join('|');
const ownerOpts = v => `<option value="">— غير مسند —</option>${Object.entries(PEOPLE).map(([k, p]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${p.name}</option>`).join('')}`;
const ro = () => S.readonly ? 'disabled' : '';
const list = v => Array.isArray(v) ? v : v ? [v] : [];
let lastFocus = null, current = null;

/* ---------- shell ---------- */
export function openDrawer({title, sub = '', body, foot = '', c = 'var(--gold)', kind, id}) {
  const d = $('#drawer');
  lastFocus = document.activeElement;
  current = {kind, id};
  d.style.setProperty('--c', c);
  d.innerHTML = `<div class="drawer__grab" aria-hidden="true"><i></i></div><div class="drawer__h"><h2>${title}${sub ? `<small>${sub}</small>` : ''}</h2><button class="drawer__x" data-act="close" aria-label="إغلاق">✕</button></div>
    <div class="drawer__b">${body}</div>${foot ? `<div class="drawer__f">${foot}</div>` : ''}`;
  d.classList.add('on'); d.setAttribute('aria-hidden', 'false');
  $('#scrim').classList.add('on');
  document.body.style.overflow = 'hidden';
  hydrateBlobs(d);
  if (window.gsap && !calm()) gsap.from($$('.drawer__b > *', d), {y: 10, opacity: 0, stagger: .03, duration: .28, ease: 'power2.out', clearProps: 'all'});
  sheetSwipe(d);
  setTimeout(() => d.querySelector('.drawer__x')?.focus(), 60);
}
// bottom-sheet: drag the handle/header down to dismiss (phones)
function sheetSwipe(d) {
  if (d._sw) return; d._sw = true;
  let y0 = null, dy = 0;
  d.addEventListener('pointerdown', e => {
    if (innerWidth >= 768 || !e.target.closest('.drawer__grab,.drawer__h') || e.target.closest('button')) return;
    y0 = e.clientY; dy = 0; d.setPointerCapture?.(e.pointerId); d.style.transition = 'none';
  });
  d.addEventListener('pointermove', e => {if (y0 == null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`;});
  const end = () => {if (y0 == null) return; y0 = null; d.style.transition = ''; d.style.transform = ''; if (dy > 90) closeDrawer();};
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
}
export function closeDrawer() {
  const d = $('#drawer'); if (!d.classList.contains('on')) return false;
  d.classList.remove('on'); d.setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on');
  document.body.style.overflow = ''; current = null; setLinks(null, []);
  lastFocus?.focus?.();
  return true;
}
export const drawerOpen = () => current;
export function refreshDrawer() {
  if (!current) return;
  const a = document.activeElement;
  if (a && $('#drawer').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; // don't clobber typing
  const sc = $('#drawer .drawer__b')?.scrollTop || 0;
  ({task: openTask, ent: openEnt, plan: openPlan, event: openEvent, day: openDay}[current.kind])?.(current.id, {keep: true});
  const b = $('#drawer .drawer__b'); if (b) b.scrollTop = sc;
}

/* ---------- TASK ---------- */
export function newTask(col = 'today', extra = {}) {
  const id = 'T-' + Date.now().toString(36).toUpperCase();
  const t = {title: extra.title || 'مهمة جديدة', column: col, rank: 0, owner: extra.owner ?? (S.me === 'sanad' ? null : S.me), branch: extra.branch || 'task', status: colOf(col).st,
    entity: extra.entity || null, plan: extra.plan || null, due: extra.due || null, due_label: null, note: extra.note || '', checklist: [], done_at: null,
    source: 'hq', off_board: true, updated_at: nowISO(), updated_by: S.me};
  write([[['tasks', id], t]], [], `أضاف مهمة «${t.title}»`, 'add');
  openTask(id);
  setTimeout(() => {const i = $('#drawer [data-p$="|title"]'); i?.focus(); i?.select();}, 120);
  return id;
}
export function openTask(id) {
  const t = S.state.tasks[id]; if (!t) return closeDrawer();
  const e = t.entity && ent(t.entity), p = t.plan && S.state.plans[t.plan];
  const ck = t.checklist || [];
  const body = `
  <label class="field full">العنوان<input data-p="${P('tasks', id, 'title')}" value="${esc(t.title)}" ${ro()}></label>
  <div class="fields" style="margin-top:8px">
    <label class="field">العمود<select data-p="${P('tasks', id, 'column')}" ${ro()}>${COLS.map(c => `<option value="${c.id}" ${t.column === c.id ? 'selected' : ''}>${c.t}</option>`).join('')}</select></label>
    <label class="field">المسؤول<select data-p="${P('tasks', id, 'owner')}" ${ro()}>${ownerOpts(t.owner)}</select></label>
    <label class="field">التاريخ<input type="date" data-p="${P('tasks', id, 'due')}" value="${esc(t.due || '')}" ${ro()}></label>
    <label class="field">ملاحظة التوقيت<input data-p="${P('tasks', id, 'due_label')}" value="${esc(t.due_label || '')}" placeholder="مثلاً: بعد رد الجهة" ${ro()}></label>
    <label class="field">الجهة<select data-p="${P('tasks', id, 'entity')}" ${ro()}><option value="">—</option>${entities().map(x => `<option value="${esc(x.id)}" ${t.entity === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label class="field">الخطة<select data-p="${P('tasks', id, 'plan')}" ${ro()}><option value="">—</option>${plans().map(x => `<option value="${esc(x.id)}" ${t.plan === x.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>
    <label class="field full">ملاحظات<textarea data-p="${P('tasks', id, 'note')}" ${ro()}>${esc(t.note || '')}</textarea></label>
  </div>
  <div class="sec"><h4>☑ قائمة التحقق <span class="tag" style="--c:var(--done)">${ck.filter(c => c.done).length}/${ck.length}</span></h4>
    ${ck.map((c, i) => `<div class="srow${c.done ? ' is-done' : ''}"><button class="chk" role="checkbox" aria-checked="${!!c.done}" data-act="ck" data-id="${esc(id)}" data-i="${i}" aria-label="تم"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button><span>${esc(c.text)}</span><button class="qbtn" data-act="ck-del" data-id="${esc(id)}" data-i="${i}" aria-label="حذف">✕</button></div>`).join('')}
    <form class="capture" data-form="ck" data-id="${esc(id)}" style="margin-top:6px"><input placeholder="＋ بند جديد" aria-label="بند جديد" ${ro()}><button class="btn btn--sm" type="submit">${I.plus}</button></form></div>
  ${e ? `<div class="sec"><h4>🏛 الجهة</h4><button class="mini" style="--c:${stageOf(e.stage).c};width:100%" data-act="ent" data-id="${esc(t.entity)}"><span class="dot"></span><span>${esc(e.name)}</span><span class="tag" style="--c:${stageOf(e.stage).c}">${stageOf(e.stage).t}</span></button>
     ${e.first_step ? `<p style="margin-top:8px;font-size:13.5px;color:var(--text-2)"><b style="color:var(--gold-hi)">الخطوة الأولى:</b> ${esc(e.first_step)}</p>` : ''}</div>` : ''}
  ${p ? `<div class="sec"><h4>🧭 ضمن خطة</h4><button class="mini" style="--c:var(--plan);width:100%" data-act="plan" data-id="${esc(t.plan)}"><span class="dot"></span><span>${esc(p.title)}</span><span class="tag" style="--c:var(--plan)">${planProgress(p).pct}%</span></button></div>` : ''}
  <p style="font-size:11.5px;color:var(--text-3);margin-top:16px">المصدر: ${t.off_board ? 'أضيفت من المقر' : esc(t.source || '')} · آخر تعديل ${esc(PEOPLE[t.updated_by]?.name || t.updated_by || '')} ${esc(agoStamp(t.updated_at))}</p>`;
  const foot = `<button class="btn ${t.status === 'done' ? '' : 'btn--gold'}" data-act="done-d" data-id="${esc(id)}" ${ro()}>${t.status === 'done' ? '↺ إعادة فتح' : '✔ تم'}</button>
    ${t.due ? `<button class="btn" data-act="ics-task" data-id="${esc(id)}">${I.cal} للتقويم</button>` : ''}
    <button class="btn btn--ghost" data-act="task-del" data-id="${esc(id)}" style="margin-inline-start:auto;color:var(--task)" ${ro()}>حذف</button>`;
  openDrawer({title: esc(t.title), sub: `${esc(id)} · ${colOf(t.column).t}`, body, foot, c: colOf(t.column).c, kind: 'task', id});
  const card = document.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
  if (card && t.entity) setLinks(card, [document.querySelector(`.ent[data-ent="${CSS.escape(t.entity)}"]`)]);
}
export function delTask(id) {
  const t = S.state.tasks[id]; if (!t) return;
  const copy = JSON.parse(JSON.stringify(t));
  write([], [['tasks', id]], `حذف مهمة «${t.title}»`, 'delete');
  closeDrawer();
  toast(`حُذفت «${t.title}»`, 'hassan-4', {label: 'تراجع', fn: () => write([[['tasks', id], copy]], [], `استرجع «${t.title}»`, 'restore')});
}

/* ---------- ENTITY ---------- */
function msgDraft(e) {
  const me = S.me === 'yaqeen' ? 'يقين' : 'حسن البلوشي';
  const idea = list(e.example_ideas)[0];
  return `السلام عليكم ورحمة الله،

تحية طيبة من فريق «الزوايا الذهبية» للإنتاج الإبداعي والتقنيات الغامرة في مسقط.
${e.offer ? `\nنقترح على ${e.name}: ${String(e.offer).split(/[.؛]/)[0]}.\n` : ''}${idea ? `ومن الأفكار التي جهزناها لكم: ${String(idea).replace(/^«|»/g, '')}.\n` : ''}
نتشرف بموعد قصير (15 دقيقة) لعرض نماذج من أعمالنا مع جهات مثل تنمية نفط عُمان وجامعة السلطان قابوس، ومناقشة ما يناسبكم.

مع خالص التحية،
${me} — الزوايا الذهبية`;
}
export function openEnt(id) {
  const e = S.state.entities[id]; if (!e) return closeDrawer();
  const st = stageOf(e.stage), img = list(e.images)[0], sc = e.score || {};
  const C = list(e.contacts);
  const icon = {phone: I.phone, email: I.mail, social: '🌐', form: '📝', whatsapp: '💬'};
  const href = c => c.type === 'phone' ? `tel:${c.value.replace(/[^\d+]/g, '')}` : c.type === 'email' ? `mailto:${c.value}` : safeUrl(c.value);
  const myT = tasks().filter(t => t.entity === id), myP = plans().filter(p => list(p.entities).includes(id) || list(e.plans).includes(p.id));
  const tl = Object.values(e.timeline || {}).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const body = `
  ${img ? `<div class="drawer__hero skel"><img data-blob="${esc(S.state.images[img]?.blob || img)}" alt="${esc(S.state.images[img]?.caption || '')}">${S.state.images[img]?.generated ? '<span class="tag tsv">تصوّر</span>' : ''}</div>` : ''}
  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
    <span class="tag" style="--c:${st.c}">${st.t}</span><span class="tag" style="--c:var(--plan)">${esc(e.sector || '')}</span>
    <span class="tag" style="--c:var(--deferred)">${esc(e.city || COUNTRY[e.country] || '')}</span>
    ${e.confidence ? `<span class="tag" style="--c:${e.confidence === 'high' ? 'var(--done)' : 'var(--gold)'}">ثقة البيانات: ${e.confidence === 'high' ? 'عالية' : e.confidence === 'medium' ? 'متوسطة' : 'منخفضة'}</span>` : ''}
    ${e.draft ? '<span class="tag draft">جهّزها سند</span>' : ''}</div>
  <div class="fields" style="margin-top:12px">
    <label class="field">مرحلة التواصل<select data-p="${P('entities', id, 'stage')}" data-log="stage" ${ro()}>${STAGES.map(s => `<option value="${s.id}" ${e.stage === s.id ? 'selected' : ''}>${s.t}</option>`).join('')}</select></label>
    <label class="field">المسؤول<select data-p="${P('entities', id, 'owner')}" ${ro()}>${ownerOpts(e.owner)}</select></label>
    <label class="field">المتابعة القادمة<input type="date" data-p="${P('entities', id, 'next_touch')}" value="${esc(e.next_touch || '')}" ${ro()}></label>
    <div class="field">الملاءمة <span class="num" style="font-size:15px;color:var(--text)">${scoreSum(sc)}/12</span><span style="font-size:11px">ملاءمة ${sc.fit || 0} · وصول ${sc.access || 0} · قيمة ${sc.value || 0} · توقيت ${sc.timing || 0}</span></div>
  </div>
  ${e.about ? `<div class="sec"><h4>📌 نبذة</h4><p>${esc(e.about)}</p></div>` : ''}
  <div class="sec"><h4>${I.phone} التواصل ${C.some(c => c.state === 'needs_check') ? '<span class="tag" style="--c:var(--gold)">⚠ بعضها يحتاج تأكيد</span>' : ''}</h4>
    ${C.map((c, i) => `<div class="contact st-${esc(c.state || 'sourced')}"><span>${icon[c.type] || '•'}</span>
      <div><div class="v">${esc(c.value)}</div><div class="l">${esc(c.label || c.type)}${c.state === 'needs_check' ? ' · <b style="color:var(--gold)">يحتاج تأكيد</b>' : ' · ✔ من مصدر عام'}${safeUrl(c.source) ? ` · <a href="${esc(safeUrl(c.source))}" target="_blank" rel="noopener noreferrer">${esc(host(c.source))}</a>` : ''}</div></div>
      <div class="acts">${href(c) ? `<a class="qbtn" href="${esc(href(c))}" ${c.type === 'social' || c.type === 'form' ? 'target="_blank" rel="noopener noreferrer"' : ''} aria-label="فتح">${c.type === 'phone' ? I.phone : c.type === 'email' ? I.mail : I.ext}</a>` : ''}
        <button class="qbtn" data-act="copy" data-text="${esc(c.value)}" aria-label="نسخ">⧉</button>${c.state === 'needs_check' ? `<button class="qbtn" data-act="c-ok" data-id="${esc(id)}" data-i="${i}" title="أكّدناه" aria-label="تأكيد">✔</button>` : ''}</div></div>`).join('') || '<p class="empty">لا بيانات تواصل بعد — اطلب من سند البحث</p>'}
    ${safeUrl(e.website?.value) ? `<a class="btn btn--sm btn--ghost" href="${esc(safeUrl(e.website.value))}" target="_blank" rel="noopener noreferrer">${I.ext} ${esc(host(e.website.value))}</a>` : ''}
    <form class="capture" data-form="contact" data-id="${esc(id)}" style="margin-top:8px"><input placeholder="＋ رقم أو إيميل جديد" aria-label="تواصل جديد" ${ro()}><button class="btn btn--sm" type="submit">${I.plus}</button></form></div>
  ${list(e.likely_need).length ? `<div class="sec"><h4>🎯 ماذا نتوقع يحتاجون</h4><ul class="b">${list(e.likely_need).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  ${e.offer ? `<div class="sec"><h4>💡 ما الذي نعرضه</h4><p>${esc(e.offer)}</p></div>` : ''}
  ${list(e.example_ideas).length ? `<div class="sec"><h4>✨ أفكار أعمال تناسبهم</h4><ul class="b">${list(e.example_ideas).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  <div class="sec"><h4>🖼 أمثلة مرئية</h4><div class="imgs">${list(e.images).map(im => {const m = S.state.images[im]; return m ? `<figure data-act="lb-blob" data-id="${esc(im)}" class="skel"><img data-blob="${esc(m.blob)}" alt="">${m.generated ? '<span class="tag tsv">تصوّر</span>' : ''}<figcaption>${esc(m.caption || '')}</figcaption></figure>` : '';}).join('')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><label class="btn btn--sm" ${S.readonly ? 'aria-disabled="true"' : ''}>⤒ رفع صورة<input type="file" accept="image/*" data-up="entities|${esc(id)}" hidden ${ro()}></label>
    <button class="btn btn--sm" data-act="req" data-req="image" data-id="${esc(id)}">${I.wand} اطلب من سند صورة مثال</button></div></div>
  ${e.decision_hint ? `<div class="sec"><h4>👤 صاحب القرار المتوقع</h4><p>${esc(e.decision_hint)}</p></div>` : ''}
  ${e.first_step ? `<div class="sec"><h4>👣 الخطوة الأولى</h4><p>${esc(e.first_step)}</p></div>` : ''}
  ${e.tips ? `<div class="sec"><h4>🧠 نصائح للتواصل</h4><p>${esc(list(e.tips).join(' · '))}</p></div>` : ''}
  <div class="sec"><h4>✉️ مسودة رسالة تعريف</h4><div class="msg" id="msg-draft">${esc(msgDraft(e))}</div>
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button class="btn btn--sm" data-act="copy" data-from="#msg-draft">⧉ نسخ الرسالة</button>
    ${C.find(c => c.type === 'email') ? `<a class="btn btn--sm" href="mailto:${esc(C.find(c => c.type === 'email').value)}?subject=${encodeURIComponent('الزوايا الذهبية — ' + e.name)}&body=${encodeURIComponent(msgDraft(e))}">${I.mail} افتح في البريد</a>` : ''}</div>
    <p style="font-size:11.5px;color:var(--text-3);margin-top:6px">لا يُرسل شيء تلقائياً — أنتم تراجعون وترسلون.</p></div>
  ${list(e.news).length ? `<div class="sec"><h4>📰 آخر أخبارهم</h4><ul class="b">${list(e.news).map(n => `<li>${safeUrl(n.url) ? `<a href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>` : esc(n.title || n)}${n.date ? ` <small style="color:var(--text-3)">${esc(n.date)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
  ${list(e.missing).length ? `<div class="sec"><h4>🔎 ناقص</h4><p style="color:var(--text-2)">${esc(list(e.missing).map(m => ({contact_form: 'نموذج تواصل', email: 'إيميل', phone: 'هاتف', decision_maker: 'اسم صاحب القرار'}[m] || m)).join(' · '))}</p></div>` : ''}
  ${myT.length || myP.length ? `<div class="sec"><h4>🔗 مرتبط بها</h4><div style="display:grid;gap:6px">${myT.map(t => `<button class="mini" style="--c:${colOf(t.column).c}" data-act="task" data-id="${esc(t.id)}"><span class="dot"></span><span>${esc(t.title)}</span><span class="tag" style="--c:${colOf(t.column).c}">${colOf(t.column).t}</span></button>`).join('')}
    ${myP.map(p => `<button class="mini" style="--c:var(--plan)" data-act="plan" data-id="${esc(p.id)}"><span class="dot"></span><span>${esc(p.title)}</span><span class="tag" style="--c:var(--plan)">خطة</span></button>`).join('')}</div></div>` : ''}
  <div class="sec"><h4>🕓 السجل</h4>
    <form class="capture" data-form="ent-note" data-id="${esc(id)}"><input placeholder="＋ ملاحظة: اتصلنا، ردّوا، موعد…" aria-label="ملاحظة" ${ro()}><button class="btn btn--sm" type="submit">${I.plus}</button></form>
    <ul class="tl" style="margin-top:8px">${tl.map(x => `<li>${esc(x.text)}<small>${esc(PEOPLE[x.by]?.name || x.by || '')} · ${esc(agoStamp(x.at))}</small></li>`).join('')}</ul></div>
  ${e.coord_note ? `<p style="font-size:11px;color:var(--text-3);margin-top:12px">📍 ${esc(e.coord_note)}</p>` : ''}`;
  const foot = `<button class="btn btn--gold" data-act="ent-task" data-id="${esc(id)}" ${ro()}>${I.plus} مهمة متابعة</button>
    <button class="btn" data-act="event-new" data-ent="${esc(id)}" ${ro()}>${I.cal} موعد</button>
    <button class="btn btn--ghost" data-act="req" data-req="entity" data-id="${esc(id)}">${I.robot} حدّثها يا سند</button>`;
  openDrawer({title: esc(e.name), sub: `<span class="ltr">${esc(e.name_en || '')}</span>`, body, foot, c: st.c, kind: 'ent', id});
}

/* ---------- PLAN ---------- */
export function newPlan() {
  const id = 'P-' + Date.now().toString(36).toUpperCase();
  write([[['plans', id], {title: 'خطة جديدة', status: 'idea', branch: 'plan', goal: '', phases: [{id: 'p1', title: 'البداية', steps: []}], entities: [], images: [], tasks: [], services: [], draft: false, source: 'hq', off_board: true, updated_at: nowISO(), updated_by: S.me}]], [], 'أضاف خطة جديدة', 'add');
  openPlan(id);
}
export function openPlan(id) {
  const p = S.state.plans[id]; if (!p) return closeDrawer();
  const st = PLAN_ST[p.status] || PLAN_ST.idea, pr = planProgress(p);
  const E = list(p.entities).map(x => [x, ent(x)]).filter(([, x]) => x);
  const body = `
  ${list(p.images)[0] && S.state.images[list(p.images)[0]] ? `<div class="drawer__hero skel"><img data-blob="${esc(S.state.images[list(p.images)[0]].blob)}" alt="">${S.state.images[list(p.images)[0]].generated ? '<span class="tag tsv">تصوّر</span>' : ''}</div>` : ''}
  <label class="field full">اسم الخطة<input data-p="${P('plans', id, 'title')}" value="${esc(p.title)}" ${ro()}></label>
  <div class="fields" style="margin-top:8px">
    <label class="field">الحالة<select data-p="${P('plans', id, 'status')}" ${ro()}>${Object.entries(PLAN_ST).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v.t}</option>`).join('')}</select></label>
    <div class="field">التقدم<div class="bar" style="margin-top:8px"><i style="width:${pr.pct}%"></i></div><span class="num">${pr.d}/${pr.n} · ${pr.pct}%</span></div>
    <label class="field full">الهدف<textarea data-p="${P('plans', id, 'goal')}" ${ro()}>${esc(p.goal || '')}</textarea></label>
  </div>
  <div class="sec"><h4>🧭 المراحل والخطوات</h4>
  ${(p.phases || []).map((ph, pi) => `<div class="phasebox"><h5><span class="num" style="color:var(--plan)">${pi + 1}</span> ${esc(ph.title)}</h5>
    ${(ph.steps || []).map((s, si) => `<div class="srow${s.done ? ' is-done' : ''}">
      <button class="chk" role="checkbox" aria-checked="${!!s.done}" data-act="step" data-id="${esc(id)}" data-pi="${pi}" data-si="${si}" aria-label="تم"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>
      <span>${esc(s.text)}</span>${s.owner ? personChip(s.owner) : ''}${s.due ? `<span class="tag due">${esc(relDay(s.due))}</span>` : ''}
      ${s.task ? `<button class="qbtn" data-act="task" data-id="${esc(s.task)}" title="فتح المهمة" aria-label="فتح المهمة">↗</button>` : `<button class="qbtn" data-act="step-task" data-id="${esc(id)}" data-pi="${pi}" data-si="${si}" title="حوّل الخطوة لمهمة" aria-label="حوّل لمهمة" ${ro()}>→</button>`}</div>`).join('')}
    <form class="capture" data-form="step" data-id="${esc(id)}" data-pi="${pi}" style="margin-top:6px"><input placeholder="＋ خطوة" aria-label="خطوة جديدة" ${ro()}><button class="btn btn--sm" type="submit">${I.plus}</button></form></div>`).join('')}
  <form class="capture" data-form="phase" data-id="${esc(id)}"><input placeholder="＋ مرحلة جديدة" aria-label="مرحلة جديدة" ${ro()}><button class="btn btn--sm" type="submit">${I.plus}</button></form></div>
  ${E.length ? `<div class="sec"><h4>🏛 الجهات المستهدفة</h4><div style="display:grid;gap:6px">${E.map(([eid, x]) => `<button class="mini" style="--c:${stageOf(x.stage).c}" data-act="ent" data-id="${esc(eid)}"><span class="dot"></span><span>${esc(x.name)}</span><span class="tag" style="--c:${stageOf(x.stage).c}">${stageOf(x.stage).t}</span></button>`).join('')}</div></div>` : ''}
  ${list(p.services).length ? `<div class="sec"><h4>🛠 خدماتنا المرتبطة</h4><div style="display:flex;gap:6px;flex-wrap:wrap">${list(p.services).map(s => `<span class="tag" style="--c:var(--plan)">${esc({'video-360': 'فيديو 360°', vr: 'واقع افتراضي VR', ar: 'واقع معزز AR', mr: 'واقع مختلط', '3d-print': 'طباعة 3D', film: 'أفلام', photo: 'تصوير', design: 'تصميم', 'virtual-tour': 'جولات افتراضية', game: 'ألعاب'}[s] || s)}</span>`).join('')}</div></div>` : ''}
  <div class="sec"><h4>🖼 صور الخطة</h4><div class="imgs">${list(p.images).map(im => {const m = S.state.images[im]; return m ? `<figure data-act="lb-blob" data-id="${esc(im)}" class="skel"><img data-blob="${esc(m.blob)}" alt="">${m.generated ? '<span class="tag tsv">تصوّر</span>' : ''}<figcaption>${esc(m.caption || '')}</figcaption></figure>` : '';}).join('')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><label class="btn btn--sm">⤒ رفع صورة<input type="file" accept="image/*" data-up="plans|${esc(id)}" hidden ${ro()}></label>
    <button class="btn btn--sm" data-act="req" data-req="image-plan" data-id="${esc(id)}">${I.wand} اطلب من سند صورة</button></div></div>`;
  const foot = `<button class="btn btn--ghost" data-act="req" data-req="plan" data-id="${esc(id)}">${I.robot} طوّرها يا سند</button>
    <button class="btn btn--ghost" data-act="plan-del" data-id="${esc(id)}" style="margin-inline-start:auto;color:var(--task)" ${ro()}>حذف</button>`;
  openDrawer({title: esc(p.title), sub: `${st.t}${p.draft ? ' · مسودة سند' : ''}`, body, foot, c: p.branch === 'learn' ? 'var(--learn)' : st.c, kind: 'plan', id});
}
export function stepToTask(pid, pi, si) {
  const p = S.state.plans[pid], s = p?.phases?.[pi]?.steps?.[si]; if (!s) return;
  const tid = 'T-' + Date.now().toString(36).toUpperCase();
  const phases = JSON.parse(JSON.stringify(p.phases)); phases[pi].steps[si].task = tid;
  write([[['tasks', tid], {title: s.text, column: 'phase', rank: 0, owner: s.owner || null, branch: 'plan', status: 'now', entity: list(p.entities)[0] || null, plan: pid,
    due: s.due || null, due_label: null, note: `من خطة «${p.title}» · ${p.phases[pi].title}`, checklist: [], done_at: null, source: 'plan', off_board: true, updated_at: nowISO(), updated_by: S.me}],
    [['plans', pid, 'phases'], phases]], [], `حوّل خطوة «${s.text}» إلى مهمة`, 'add');
  toast('صارت مهمة في «هذه المرحلة» ✔', 'robot-1', {label: 'افتح', fn: () => openTask(tid)});
}

/* ---------- EVENT / DAY ---------- */
export function openEvent(id, opts = {}) {
  let e = id && S.state.events[id];
  if (!e) {
    if (S.readonly) return;
    id = uid('ev');
    e = {title: opts.title || (opts.entity ? `اجتماع — ${ent(opts.entity)?.name || ''}` : 'موعد جديد'), date: opts.date || todayISO(), time: '10:00', dur: 60, kind: 'meeting', entity: opts.entity || null, place: '', note: '', by: S.me, updated_at: nowISO()};
    write([[['events', id], e]], [], `أضاف موعد «${e.title}»`, 'add');
    pose('yaqeen', 1, 1800); say('yaqeen', 'سجّلته في الكلندر 📅', 2000);
  }
  const body = `
  <label class="field full">العنوان<input data-p="${P('events', id, 'title')}" value="${esc(e.title)}" ${ro()}></label>
  <div class="fields" style="margin-top:8px">
    <label class="field">التاريخ<input type="date" data-p="${P('events', id, 'date')}" value="${esc(e.date)}" ${ro()}></label>
    <label class="field">الوقت <small class="t12echo num">${esc(fmtTime(e.time || ''))}</small><input type="time" data-p="${P('events', id, 'time')}" value="${esc(e.time || '')}" ${ro()}></label>
    <label class="field">المدة (دقيقة)<input type="number" min="15" step="15" data-p="${P('events', id, 'dur')}" data-num="1" value="${esc(e.dur || 60)}" ${ro()}></label>
    <label class="field">النوع<select data-p="${P('events', id, 'kind')}" ${ro()}>${[['meeting', 'اجتماع'], ['call', 'اتصال'], ['visit', 'زيارة / تصوير'], ['deadline', 'موعد تسليم']].map(([k, t]) => `<option value="${k}" ${e.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field">الجهة<select data-p="${P('events', id, 'entity')}" ${ro()}><option value="">—</option>${entities().map(x => `<option value="${esc(x.id)}" ${e.entity === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    <label class="field">المكان<input data-p="${P('events', id, 'place')}" value="${esc(e.place || '')}" ${ro()}></label>
    <label class="field full">ملاحظات<textarea data-p="${P('events', id, 'note')}" ${ro()}>${esc(e.note || '')}</textarea></label></div>`;
  const foot = `<button class="btn btn--gold" data-act="ics-one" data-id="${esc(id)}">${I.dl} أضف لتقويم الهاتف</button>
    <button class="btn btn--ghost" data-act="event-del" data-id="${esc(id)}" style="margin-inline-start:auto;color:var(--task)" ${ro()}>حذف</button>`;
  openDrawer({title: esc(e.title), sub: `${dayName(e.date)} · ${dayMonth(e.date)}${e.time ? ` · <span class="num">${esc(fmtTime(e.time))}</span>` : ''}`, body, foot, c: 'var(--plan)', kind: 'event', id});
}
export function openDay(date) {
  const ev = events().filter(e => e.date === date), tk = tasks().filter(t => t.due === date);
  const body = `${ev.map(e => `<button class="mini" style="--c:var(--plan);width:100%;margin-bottom:6px" data-act="event" data-id="${esc(e.id)}"><span class="dot"></span><span>${e.time ? `<span class="num">${esc(fmtTime(e.time))}</span> · ` : ''}${esc(e.title)}</span></button>`).join('')}
  ${tk.map(t => `<button class="mini" style="--c:var(--task);width:100%;margin-bottom:6px" data-act="task" data-id="${esc(t.id)}"><span class="dot"></span><span>${esc(t.title)}</span><span class="tag" style="--c:var(--task)">مهمة</span></button>`).join('')}
  ${!ev.length && !tk.length ? '<p class="empty">لا شيء في هذا اليوم</p>' : ''}`;
  openDrawer({title: `${dayName(date)} ${dayMonth(date)}`, sub: relDay(date), body, foot: `<button class="btn btn--gold" data-act="event-new" data-date="${esc(date)}" ${ro()}>${I.plus} موعد في هذا اليوم</button><button class="btn" data-act="task-new" data-col="today" data-date="${esc(date)}" ${ro()}>${I.plus} مهمة</button>`, c: 'var(--plan)', kind: 'day', id: date});
}
export function exportICS(ids) {
  const list = (ids ? ids.map(i => ({id: i, ...S.state.events[i]})) : events()).filter(e => e.date);
  const tk = ids ? [] : tasks().filter(t => t.due && t.status !== 'done').map(t => ({id: t.id, title: t.title, date: t.due, entity: t.entity, note: t.note}));
  if (!list.length && !tk.length) return toast('لا مواعيد بتاريخ محدد بعد', 'yaqeen-3');
  download(ids ? 'zawaya-event.ics' : 'zawaya-hq.ics', icsFor([...list, ...tk]));
}

/* ---------- uploads ---------- */
export async function uploadImage(input) {
  const f = input.files?.[0]; if (!f || S.readonly) return;
  const [coll, id] = input.dataset.up.split('|');
  const lbl = input.closest('label'); if (lbl) lbl.setAttribute('aria-busy', 'true');
  toast('أرفع الصورة…', 'robot-3');
  try {
    const {blob, w, h} = await imageToWebp(f, 1600);
    if (blob.size > 2.6e6) throw new Error('big');
    const imgId = uid('up');
    await putBlob(imgId, blob);
    const cur = list(S.state[coll]?.[id]?.images);
    write([[['images', imgId], {blob: imgId, caption: f.name.replace(/\.[^.]+$/, ''), kind: 'upload', generated: false, w, h, size: blob.size, updated_at: nowISO(), updated_by: S.me}],
      [[coll, id, 'images'], [...cur, imgId]]], [], 'رفع صورة', 'image');
    toast('تمت إضافة الصورة ✔', 'yaqeen-4');
  } catch (e) {console.warn(e); toast('تعذّر رفع الصورة', 'hassan-4');}
  finally {lbl?.removeAttribute('aria-busy'); input.value = '';}
}

/* ---------- lightbox (pan + zoom) ---------- */
export async function lightbox(src, cap = '') {
  const dlg = $('#lb');
  dlg.innerHTML = `<div class="lb"><div class="lb__stage"><img alt="${esc(cap)}"></div>
   <div class="lb__bar"><button class="btn btn--sm" data-z="in" aria-label="تكبير">＋</button><button class="btn btn--sm" data-z="out" aria-label="تصغير">－</button><button class="btn btn--sm" data-z="fit">ملء</button>
   <a class="btn btn--sm" download="zawaya.webp" aria-label="تنزيل">${I.dl}</a><button class="btn btn--sm" data-z="x" style="margin-inline-start:auto" aria-label="إغلاق">✕</button></div>
   ${cap ? `<div class="lb__cap">${esc(cap)}</div>` : ''}</div>`;
  dlg.showModal();
  const img = dlg.querySelector('img'), stage = dlg.querySelector('.lb__stage');
  const url = src.startsWith('blob:') || src.startsWith('assets/') ? src : await blobURL(src);
  if (!url) {dlg.close(); return toast('الصورة غير متاحة', 'hassan-4');}
  img.src = url; dlg.querySelector('a[download]').href = url;
  await img.decode().catch(() => {});
  let s = 1, x = 0, y = 0;
  const W = () => stage.clientWidth, H = () => stage.clientHeight;
  const fit = () => {s = Math.min(W() / img.naturalWidth, H() / img.naturalHeight) * .94; x = (W() - img.naturalWidth * s) / 2; y = (H() - img.naturalHeight * s) / 2; ap();};
  const ap = () => {img.style.transform = `translate(${x}px,${y}px) scale(${s})`; img.style.top = '0'; img.style.left = '0';};
  const zoomAt = (k, cx, cy) => {const ns = Math.max(.1, Math.min(6, s * k)); x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; ap();};
  fit();
  stage.addEventListener('wheel', e => {e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);}, {passive: false});
  const pts = new Map(); let last = null;
  stage.addEventListener('pointerdown', e => {stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = null;});
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) {x += e.clientX - prev[0]; y += e.clientY - prev[1]; ap();}
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = stage.getBoundingClientRect();
      if (last) zoomAt(d / last, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      last = d;
    }
  });
  const up = e => {pts.delete(e.pointerId); last = null;};
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('dblclick', e => {const r = stage.getBoundingClientRect(); zoomAt(2, e.clientX - r.left, e.clientY - r.top);});
  dlg.querySelector('.lb__bar').addEventListener('click', e => {
    const z = e.target.closest('[data-z]')?.dataset.z;
    if (z === 'in') zoomAt(1.4, W() / 2, H() / 2); else if (z === 'out') zoomAt(1 / 1.4, W() / 2, H() / 2); else if (z === 'fit') fit(); else if (z === 'x') dlg.close();
  });
}

/* ---------- command palette ---------- */
export function palette() {
  const dlg = $('#pal');
  dlg.innerHTML = `<div class="pal"><input placeholder="ابحث: مهمة، جهة، خطة… أو اكتب أمراً" aria-label="بحث"><ul role="listbox"></ul></div>`;
  dlg.showModal();
  const inp = dlg.querySelector('input'), ul = dlg.querySelector('ul');
  const cmds = [
    {t: '＋ مهمة جديدة', s: 'أمر', fn: () => newTask('today')}, {t: '＋ موعد جديد', s: 'أمر', fn: () => openEvent(null, {})},
    {t: '＋ خطة جديدة', s: 'أمر', fn: () => newPlan()}, {t: '⤓ تصدير كل المواعيد (.ics)', s: 'أمر', fn: () => exportICS()},
    {t: '🤖 اطلب من سند مراجعة لوحة الأفكار', s: 'أمر', fn: () => dispatchEvent(new CustomEvent('zhq:cmd', {detail: 'req:board_review'}))},
    {t: '📝 ورقة جديدة', s: 'أمر', fn: () => dispatchEvent(new CustomEvent('zhq:go', {detail: 'note-new'}))},
    {t: '🙋 بدّل: أنا حسن / أنا يقين', s: 'أمر', fn: () => dispatchEvent(new CustomEvent('zhq:cmd', {detail: 'me-toggle'}))},
    {t: '🎬 الحركة: تشغيل / إيقاف', s: 'أمر', fn: () => dispatchEvent(new CustomEvent('zhq:cmd', {detail: 'calm-toggle'}))},
    {t: '🎨 بدّل المظهر: ليلي / نهاري', s: 'أمر', fn: () => dispatchEvent(new CustomEvent('zhq:cmd', {detail: 'theme-toggle'}))},
    ...[['today', 'اليوم'], ['today/log', 'سجل سند والوارد'], ['work/tasks', 'المهام'], ['work/path', 'المسار'], ['work/calendar', 'الكلندر'], ['work/plans', 'الخطط'],
      ['board/notes', 'أوراقنا'], ['board/ideas', 'لوحة الأفكار'], ['clients/list', 'الجهات'], ['clients/map', 'الخريطة'], ['clients/gallery', 'أمثلة مرئية'],
      ['clients/portfolio', 'العملاء والمشاريع'], ['settings', 'الإعدادات']].map(([h, t]) => ({t: `↗ ${t}`, s: 'انتقال', fn: () => {location.hash = '#/' + h;}})),
  ];
  let sel = 0, items = [];
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    const m = s => !q || String(s).toLowerCase().includes(q);
    items = [
      ...cmds.filter(c => m(c.t)),
      ...tasks().filter(t => m(t.title) || m(t.id)).map(t => ({t: t.title, s: `مهمة · ${colOf(t.column).t}`, fn: () => openTask(t.id)})),
      ...entities().filter(e => m(e.name) || m(e.name_en) || m(e.sector)).map(e => ({t: e.name, s: `جهة · ${stageOf(e.stage).t}`, fn: () => openEnt(e.id)})),
      ...plans().filter(p => m(p.title)).map(p => ({t: p.title, s: 'خطة', fn: () => openPlan(p.id)})),
      ...events().filter(e => m(e.title)).map(e => ({t: e.title, s: `موعد · ${relDay(e.date)}`, fn: () => openEvent(e.id)})),
      ...Object.entries(S.state?.notes || {}).filter(([, n]) => !n.archived && m(n.text || n.title || '')).map(([id, n]) => ({t: String(n.title || n.text || '').slice(0, 60), s: 'ورقة', fn: () => dispatchEvent(new CustomEvent('zhq:go', {detail: 'note:' + id}))})),
    ].slice(0, 14);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    ul.innerHTML = items.map((it, i) => `<li><button role="option" aria-selected="${i === sel}" data-i="${i}">${esc(it.t)}<small>${esc(it.s)}</small></button></li>`).join('') || '<li class="empty" style="padding:14px">لا نتائج</li>';
  };
  const go = i => {const it = items[i]; dlg.close(); it?.fn();};
  inp.addEventListener('input', () => {sel = 0; draw();});
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') {sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault();}
    else if (e.key === 'ArrowUp') {sel = Math.max(0, sel - 1); draw(); e.preventDefault();}
    else if (e.key === 'Enter') {go(sel); e.preventDefault();}
  });
  ul.addEventListener('click', e => {const b = e.target.closest('[data-i]'); if (b) go(+b.dataset.i);});
  dlg.addEventListener('click', e => {if (e.target === dlg) dlg.close();}, {once: true});
  draw(); inp.focus();
}
