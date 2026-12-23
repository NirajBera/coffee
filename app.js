/* Caffè Sole concept: scroll tour driver. One screen of scroll per scene, gentle snap,
   prev/next, play tour, colours that blend between scenes, and the 3D scene on top. */
import { createScene as createLive } from './scene.js';
import { createScene as createFrames } from './player.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BAKE = new URLSearchParams(location.search).get('bake'); // build tool only: export frames for the Blender render

// per-scene colours: page, text, button, button text
const SC = [
  { bg: '#F4E2C9', ink: '#8E2015', btn: '#A3241A', bink: '#F8E8D2', nav: 0 },
  { bg: '#A3523C', ink: '#F8E6CC', btn: '#F5E2C6', bink: '#6E2A18', nav: 1 },
  { bg: '#E2B58B', ink: '#3E1D10', btn: '#47200F', bink: '#F3DDBF', nav: 1 },
  { bg: '#3D5E4C', ink: '#F3E6CD', btn: '#F3E6CD', bink: '#243F31', nav: 1 },
  { bg: '#983729', ink: '#F8E7D2', btn: '#F6E3CB', bink: '#7E2618', nav: 2 },
  { bg: '#F2D0A8', ink: '#3E1D10', btn: '#47200F', bink: '#F3DDBF', nav: 2 },
  { bg: '#C4D0B3', ink: '#243F2F', btn: '#284434', bink: '#E4ECDA', nav: 3 },
  { bg: '#9E2E1F', ink: '#F7E3CB', btn: '#F5E0C4', bink: '#8A2416', nav: 3 },
  { bg: '#F4E2C9', ink: '#8E2015', btn: '#A3241A', bink: '#F8E8D2', nav: 3 },
];
const N = SC.length;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const SCX = SC.map(c => ({ bg: hex(c.bg), ink: hex(c.ink), btn: hex(c.btn), bink: hex(c.bink) }));
const mix = (a, b, t) => `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;

const root = document.documentElement;
const track = $('#track');
// scroll per scene: the same on every screen (about 21 wheel notches), a little more on very tall screens
const perScene = h => Math.round(Math.max(1150, h * 1.15));
let vh = innerHeight, unit = perScene(vh);
const sizeTrack = () => { vh = innerHeight; unit = perScene(vh); track.style.height = ((N - 1) * unit + vh) + 'px'; };
sizeTrack();

/* ---- smooth scroll ---- */
let lenis = null;
if (window.Lenis && !reduce) lenis = new Lenis({ lerp: .06, wheelMultiplier: .55, touchMultiplier: 1 });
const scrollPos = () => lenis ? lenis.animatedScroll : scrollY;

// the reader's own scrolling always wins over a glide from the arrows, nav or tour
let snapping = false, snapUntil = 0;
const userInput = () => { snapping = false; stopTour(); };
addEventListener('wheel', userInput, { passive: true });
addEventListener('touchstart', userInput, { passive: true });

const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function go(i, dur = 1.9) {
  i = clamp(Math.round(i), 0, N - 1);
  const y = i * unit;
  if (!lenis) { scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }); return; }
  if (Math.abs(y - lenis.animatedScroll) < 1) { snapping = false; return; }
  snapping = true; snapUntil = performance.now() + dur * 1000 + 400;
  lenis.scrollTo(y, { duration: dur, easing: inOut, force: true, onComplete: () => { snapping = false; } });
}
const curScene = () => Math.round(clamp(scrollPos() / unit, 0, N - 1));
window.__go = go;

$$('[data-go]').forEach(el => el.addEventListener('click', e => {
  e.preventDefault(); stopTour();
  const v = el.dataset.go;
  if (v === 'next') go(curScene() + 1);
  else go(+v, Math.abs(+v - curScene()) > 2 ? 2 : 1.35);
}));
$('#prev').addEventListener('click', () => { stopTour(); go(curScene() - 1); });
$('#next').addEventListener('click', () => { stopTour(); go(curScene() + 1); });

addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  const onBtn = e.target.closest('button,a');
  const k = e.key;
  let d = 0;
  if (k === 'ArrowDown' || k === 'PageDown' || k === 'ArrowRight' || (k === ' ' && !onBtn && !e.shiftKey)) d = 1;
  else if (k === 'ArrowUp' || k === 'PageUp' || k === 'ArrowLeft' || (k === ' ' && !onBtn && e.shiftKey)) d = -1;
  else if (k === 'Home') { e.preventDefault(); stopTour(); go(0, 2); return; }
  else if (k === 'End') { e.preventDefault(); stopTour(); go(N - 1, 2); return; }
  if (!d) return;
  e.preventDefault(); stopTour(); go(curScene() + d);
});

/* ---- play tour ---- */
const tourBtn = $('#tour');
let playing = false, nextAt = 0;
function startTour() {
  playing = true; tourBtn.classList.add('on'); tourBtn.setAttribute('aria-pressed', 'true');
  $('.tour-t', tourBtn).textContent = 'Pause tour';
  if (curScene() >= N - 1) { go(0, 2.2); nextAt = performance.now() + 4800; }
  else nextAt = performance.now() + 900;
}
function stopTour() {
  if (!playing) return;
  playing = false; tourBtn.classList.remove('on'); tourBtn.setAttribute('aria-pressed', 'false');
  $('.tour-t', tourBtn).textContent = 'Play tour';
}
tourBtn.addEventListener('click', e => { e.stopPropagation(); playing ? stopTour() : startTour(); });

/* ---- elements driven by the scroll value ---- */
const layers = $$('[data-i]').map(el => ({ el, ids: el.dataset.i.split(',').map(Number), kind: el.dataset.k || 'fade', last: -1, ink: el.matches('.sc, .sw') }));
const navLinks = $$('.nav a');
const cnt = $('#cnt'), sun = $('.prog .sun'), progLine = $('.prog i'), prog = $('.prog');
const rings = $('#rings'), stamp = $('.stamp svg');
{
  let d = '';
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * Math.PI * 2, r0 = i % 8 === 0 ? 458 : 468, r1 = 480;
    d += `M${(Math.cos(a) * r0).toFixed(1)} ${(Math.sin(a) * r0).toFixed(1)}L${(Math.cos(a) * r1).toFixed(1)} ${(Math.sin(a) * r1).toFixed(1)}`;
  }
  $('#ticks').setAttribute('d', d);
}
const swatches = $$('.sw button');
let lastNav = -1, lastIdx = -1, lastBg = '', lastInk = '', inkNow = [];
// The scene colours are set only on the elements that show them, and only while they are on
// screen. Setting them on the root, as before, made the browser restyle the whole page every
// frame: about 6 ms a frame on a laptop and far more on a phone.
const bgEls = [root, document.body, $('.stage')];            // the page colour
const bgVarEls = $$('.tour, .arr');                           // text or hover colour taken from the page colour
const inkEls = $$('.hd, .bar');                               // always on screen
const inkOf = el => { el._ink = lastInk; const st = el.style; st.setProperty('--ink', inkNow[0]); st.setProperty('--btn', inkNow[1]); st.setProperty('--bink', inkNow[2]); };
const stampLayer = $('.stamp');
// width of the progress line, measured only when it changes (reading it every frame forces a layout)
let pw = prog.clientWidth;
if (window.ResizeObserver) new ResizeObserver(() => { pw = prog.clientWidth; }).observe(prog);

function tvis(s, i) { return 1 - sstep(.1, .34, Math.abs(s - i)); }

function ui(s, time, info) {
  const i0 = Math.min(N - 2, Math.floor(s)), t = s - i0, e = ease(clamp((t - .18) / .64));
  const A = SCX[i0], Bc = SCX[i0 + 1];
  // the page colour glides; the header text and buttons switch quickly in the middle,
  // so they never fade into a background of the same in-between tone
  const k = sstep(.38, .62, e);
  const bg = mix(A.bg, Bc.bg, e);
  if (bg !== lastBg) {
    lastBg = bg;
    for (const el of bgEls) el.style.backgroundColor = bg;
    for (const el of bgVarEls) el.style.setProperty('--bg', bg);
  }
  inkNow = [mix(A.ink, Bc.ink, k), mix(A.btn, Bc.btn, k), mix(A.bink, Bc.bink, k)];
  const inks = inkNow.join();
  if (inks !== lastInk) { lastInk = inks; for (const el of inkEls) inkOf(el); }

  for (const L of layers) {
    let v = 0, near = L.ids[0];
    for (const id of L.ids) { const w = tvis(s, id); if (w > v) { v = w; near = id; } }
    const q = Math.round(v * 1000) / 1000;
    if (q > 0 && L.ink && L.el._ink !== lastInk) inkOf(L.el);   // scene text and swatches: only while they show
    if (q === L.last && L.kind !== 'stamp') continue;
    L.last = q;
    const el = L.el, dir = s < near ? 1 : -1, off = 1 - q;
    el.style.opacity = q;
    if (L.kind === 'word') el.style.transform = `translate3d(0,${(off * 55 * dir).toFixed(1)}px,0) scale(${(1 + off * .06).toFixed(4)})`;
    else if (L.kind === 'num') el.style.transform = `translate3d(0,${(off * 95 * dir).toFixed(1)}px,0)`;
    else if (L.kind !== 'stamp') el.style.transform = `translate3d(0,${(off * 130 * dir).toFixed(1)}px,0)`;
    const on = q > .55;
    if (el.classList.contains('on') !== on) {
      el.classList.toggle('on', on);
      if (el.matches('.sc')) el.toggleAttribute('inert', !on);
    }
    el.style.visibility = q > 0 ? 'visible' : 'hidden';
  }

  const idx = Math.round(s);
  if (idx !== lastIdx) {
    lastIdx = idx;
    cnt.textContent = String(idx + 1).padStart(2, '0');
    swatches.forEach(b => b.classList.toggle('on', +b.dataset.go === idx));
    $('#prev').disabled = idx === 0; $('#next').disabled = idx === N - 1;
  }
  const nv = SC[idx].nav;
  if (nv !== lastNav) { lastNav = nv; navLinks.forEach((a, j) => a.classList.toggle('on', j === nv)); }

  const p = s / (N - 1);
  sun.style.transform = `translate3d(${(p * pw).toFixed(1)}px,0,0) rotate(${(s * 60).toFixed(1)}deg)`;
  progLine.style.width = (p * 100).toFixed(2) + '%';

  if (stampLayer.style.visibility === 'visible') stamp.style.transform = `rotate(${(time * 9 + s * 140).toFixed(2)}deg)`;

  // rings follow the tamper (scene 3) or the cup (scene 6)
  const rt = tvis(s, 2), rc = tvis(s, 5), ro = Math.max(rt, rc);
  if (ro > 0 && info) {
    const c = rt >= rc ? info.pf : info.cup;
    if (rings._ink !== lastInk) inkOf(rings);
    rings.style.opacity = ro.toFixed(3);
    rings.style.transform = `translate3d(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${(time * 6).toFixed(2)}deg) scale(${(1.08 - ro * .08).toFixed(4)})`;
    rings.style.visibility = 'visible';
  } else rings.style.visibility = 'hidden';
}

/* ---- pointer ---- */
const ptr = { x: 0, y: 0 };
if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', e => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

/* ---- 3D ---- */
let world = null;
const loader = $('#loader');
async function boot() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('900 100px Coustard'), document.fonts.load('600 40px Geist'), document.fonts.load('italic 60px "Instrument Serif"')]),
      new Promise(r => setTimeout(r, 3500)),
    ]);
  } catch (e) { /* fonts are optional for the 3D labels */ }
  // free band for the machine on portrait screens: from just under the big word's centre line to the copy
  const band = () => {
    const w = $('.w'), sc = $('.sc'), copy = $('.copy');
    return { top: w.offsetTop + w.offsetHeight * .1, bottom: copy.getBoundingClientRect().top - sc.offsetHeight - 18 };
  };
  // the site plays the Blender frames; ?live=1 (and the bake tool) use the real-time scene
  const live = BAKE || new URLSearchParams(location.search).has('live');
  try { world = live ? await createLive($('#gl'), { band, bake: !!BAKE || new URLSearchParams(location.search).has('bk') }) : await createFrames($('#gl')); }
  catch (err) { console.warn('3D scene unavailable', err); document.body.classList.add('no-gl'); }
  requestAnimationFrame(() => requestAnimationFrame(() => loader.classList.add('done')));
  if (BAKE && world) (await import('./_bake.js')).run(world, BAKE);
}
boot();

let rz;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    // keep the reader exactly where they were (never jump to a scene): only moves if the scroll per scene changed
    const keep = scrollPos() / unit;
    sizeTrack();
    if (world) world.resize(innerWidth, innerHeight);
    const y = keep * unit;
    if (Math.abs(y - scrollPos()) > 1) lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
  }, 120);
});

/* ---- main loop ---- */
let last = performance.now();
function frame(now) {
  if (lenis) lenis.raf(now);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const s = window.__forceS ?? clamp(scrollPos() / unit, 0, N - 1); // __forceS: test hook

  // no auto snap: the page only moves when the reader scrolls (arrows, nav and the tour still glide)
  if (snapping && now > snapUntil) snapping = false;
  if (playing && !snapping && now > nextAt) {
    const i = curScene();
    if (i >= N - 1) stopTour();
    else { go(i + 1, 2.2); nextAt = now + 2200 + 2700; }
  }

  let info = null;
  if (world && !BAKE) { info = world.update(s, now / 1000, dt, ptr); world.render(); }
  ui(s, now / 1000, info);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
