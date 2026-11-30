// Canvas layers (v2, flat): hover connectors between related cards + done-bursts.
// The v1 hex field, sparks and stage beams are gone — the loop only runs while something is drawing.
import {calm, $} from './core.js';

const DPR = () => Math.min(2, window.devicePixelRatio || 1);
let W = 0, H = 0;
const lk = $('#links-fx'), bu = $('#burst-fx');
const lx = lk?.getContext('2d'), ux = bu?.getContext('2d');
let linkPairs = [], bursts = [], raf = 0, tLast = 0;

function resize() {
  W = innerWidth; H = innerHeight; const d = DPR();
  for (const [c, x] of [[lk, lx], [bu, ux]]) {if (!c) continue; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);}
}
// kept for API compatibility (v1 drew stage beams here)
export function measureBeams() {}

/* ---- hover connectors: card -> related cards ---- */
export function setLinks(fromEl, toEls) {
  linkPairs = (fromEl ? toEls || [] : []).filter(Boolean).map(el => ({from: fromEl, to: el, t: 0}));
  if (!linkPairs.length && lx) lx.clearRect(0, 0, W, H);
  kick();
}
function drawLinks(dt) {
  lx.clearRect(0, 0, W, H);
  const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold-ink').trim() || '#F5B841';
  for (const L of linkPairs) {
    if (!L.from.isConnected || !L.to.isConnected) continue;
    const a = L.from.getBoundingClientRect(), b = L.to.getBoundingClientRect();
    if (!a.width || !b.width || b.bottom < 0 || b.top > H || a.bottom < 0 || a.top > H) continue;
    const p0 = {x: a.left + a.width / 2, y: a.top + a.height / 2}, p1 = {x: b.left + b.width / 2, y: b.top + b.height / 2};
    const c = {x: (p0.x + p1.x) / 2, y: Math.min(p0.y, p1.y) - 80};
    L.t = Math.min(1, L.t + dt * .005);
    lx.save(); lx.globalAlpha = .9 * L.t;
    lx.setLineDash([7, 7]); lx.lineDashOffset = calm() ? 0 : -performance.now() / 40;
    lx.strokeStyle = gold; lx.lineWidth = 2;
    lx.beginPath(); lx.moveTo(p0.x, p0.y); lx.quadraticCurveTo(c.x, c.y, p1.x, p1.y); lx.stroke();
    lx.setLineDash([]); lx.fillStyle = gold;
    for (const p of [p0, p1]) {lx.beginPath(); lx.arc(p.x, p.y, 4.5, 0, 6.283); lx.fill();}
    lx.strokeRect(b.left - 3, b.top - 3, b.width + 6, b.height + 6);
    lx.restore();
  }
}

/* ---- bursts ---- */
export function burst(x, y, colors = ['#3DDC84', '#FFD978', '#22D3C5', '#F5B841']) {
  if (calm() || !ux) return;
  const parts = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.283, s = Math.random() * 5 + 2.5;
    parts.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.5, r: Math.random() * 3 + 2, c: colors[i % colors.length], rot: Math.random() * 6, life: 1, sq: Math.random() < .5});
  }
  bursts.push({parts, ring: {x, y, r: 4, a: 1}});
  kick();
}
function drawBursts(dt) {
  ux.clearRect(0, 0, W, H);
  const k = dt / 16.7;
  bursts = bursts.filter(b => {
    let alive = false;
    if (b.ring.a > 0) {
      b.ring.r += 4.2 * k; b.ring.a -= .035 * k;
      ux.strokeStyle = `rgba(61,220,132,${Math.max(0, b.ring.a)})`; ux.lineWidth = 3;
      ux.beginPath(); ux.arc(b.ring.x, b.ring.y, b.ring.r, 0, 6.283); ux.stroke(); alive = true;
    }
    for (const p of b.parts) {
      if (p.life <= 0) continue;
      p.vy += .18 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= .016 * k; p.rot += .2 * k; alive = true;
      ux.save(); ux.globalAlpha = Math.max(0, p.life); ux.fillStyle = p.c; ux.translate(p.x, p.y); ux.rotate(p.rot);
      if (p.sq) ux.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else {ux.beginPath(); ux.arc(0, 0, p.r, 0, 6.283); ux.fill();}
      ux.restore();
    }
    return alive;
  });
  if (!bursts.length) ux.clearRect(0, 0, W, H);
}

function loop(t) {
  raf = 0;
  const dt = Math.min(50, t - (tLast || t)); tLast = t;
  if (linkPairs.length && lx) drawLinks(dt);
  if (bursts.length) drawBursts(dt);
  if ((linkPairs.length || bursts.length) && !document.hidden) raf = requestAnimationFrame(loop);
  else tLast = 0;
}
function kick() {if (!raf) raf = requestAnimationFrame(loop);}

export function initFx() {
  resize();
  let rt; addEventListener('resize', () => {clearTimeout(rt); rt = setTimeout(resize, 120);});
  document.addEventListener('visibilitychange', () => {if (!document.hidden) kick();});
}
