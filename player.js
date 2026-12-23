/* Caffè Sole concept: the machine is rendered in Blender (path traced) as a frame per step of the
   scroll; this plays those frames back by scroll position. Only the checker floor is drawn live,
   with the exact camera of the render, so it can reach the screen edges at any width. */
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const FLA = ['#F0DCC3', '#F0DCC3', '#F0DCC3', '#F0DCC3', '#F0DCC3', '#C2CCB0', '#C2CCB0', '#A9311F', '#F0DCC3'].map(rgb);
const FLB = ['#E6BB9C', '#E6BB9C', '#E6BB9C', '#E6BB9C', '#E6BB9C', '#A0B192', '#A0B192', '#8C2416', '#E6BB9C'].map(rgb);
const FL = [1, 0, 0, 0, 0, 0, 1, 1, 1];   // scenes standing on the checker floor
// floor fades on the same eased beat as the page colour, so the scene changes at once and never sits half faded
const floorVis = s => { const i = Math.min(7, Math.floor(s)); return lerp(FL[i], FL[i + 1], ease(clamp((s - i - .18) / .64))); };

export async function createScene(glCanvas, opts = {}) {
  /* ---- floor: the same checker as the render's floor, drawn with the render's camera */
  let renderer = null, scene, camera, floor, floorMat;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(0, 0);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, .1, 80); camera.position.set(0, 0, 6);
    floorMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uOp: { value: 1 }, uTile: { value: 2.9 }, uRes: { value: new THREE.Vector2(1, 1) }, uY0: { value: .2 }, uY1: { value: .44 } },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uA, uB; uniform float uOp, uTile, uY0, uY1; uniform vec2 uRes; varying vec2 vP;
        float checker(vec2 p){ vec2 w = fwidth(p) + 1e-4; vec2 i = 2. * (abs(fract((p - .5 * w) * .5) - .5) - abs(fract((p + .5 * w) * .5) - .5)) / w; return .5 - .5 * i.x * i.y; }
        void main(){
          vec3 col = mix(uA, uB, checker(vP * uTile));
          float a = (1. - smoothstep(uY0, uY1, gl_FragCoord.y / uRes.y)) * (1. - smoothstep(2.6, 4.4, length(vP))) * uOp;
          gl_FragColor = vec4(col, a);
        }`,
    });
    floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
    floor.matrixAutoUpdate = false; scene.add(floor);
  } catch (e) { renderer = null; }

  /* ---- frames canvas, above the floor */
  const fr = document.createElement('canvas'); fr.id = 'fr'; fr.setAttribute('aria-hidden', 'true');
  glCanvas.after(fr);
  const ctx = fr.getContext('2d');
  const off = document.createElement('canvas'), octx = off.getContext('2d');
  const shc = document.createElement('canvas'), sctx = shc.getContext('2d');

  let set = null, vw = innerWidth, vh = innerHeight, dpr = 1, rect = { x: 0, w: 1, h: 1 }, ir = rect;
  const sets = {};
  const st = { px: 0, py: 0, last: '', s: 0, ps: 0, vel: 0, da: -1, db: -1, fk: '' };
  let glDirty = true;
  const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), sa = new THREE.Vector3(), sb = new THREE.Vector3();
  const ma = new THREE.Matrix4(), mb = new THREE.Matrix4();
  const MOB = () => vw / vh < 1;

  /* ---- frames: kept compressed in memory, and only the few around the reader are unpacked.
     Unpacking runs in a few workers, at the file's own size: the page itself never waits for it.
     (Asking createImageBitmap to resize, as before, does the resize on the main thread: about 27 ms
     a frame, which is what made scrolling stutter.) The canvas scales the picture when it draws it. */
  const HAS_BM = typeof createImageBitmap === 'function';
  const unpackHere = blob => HAS_BM ? createImageBitmap(blob) : new Promise((res, rej) => { const im = new Image(); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im)); im.onerror = rej; im.src = URL.createObjectURL(blob); });
  const cores = navigator.hardwareConcurrency || 4;
  const MAXQ = clamp(Math.floor(cores / 2), 2, 6);   // unpacks in flight at once
  let pool = [], jid = 0, rr = 0, wfail = 0;
  const jobs = new Map();
  if (HAS_BM && typeof Worker === 'function') {
    try {
      const src = 'onmessage=e=>{const{id,blob}=e.data;if(typeof createImageBitmap!=="function"){postMessage({id,bm:null,no:1});return;}createImageBitmap(blob).then(bm=>postMessage({id,bm},[bm]),()=>postMessage({id,bm:null}))};';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      for (let i = 0; i < Math.min(MAXQ, 3); i++) {
        const w = new Worker(url);
        // a browser that cannot unpack in a worker unpacks here instead, as before
        w.onmessage = e => { const j = jobs.get(e.data.id); if (!j) return; jobs.delete(e.data.id); if (e.data.bm) j.res(e.data.bm); else { if (e.data.no || ++wfail > 2) pool = []; j.here(); } };
        w.onerror = () => { pool = []; for (const j of jobs.values()) j.here(); jobs.clear(); };
        pool.push(w);
      }
    } catch (e) { pool = []; }
  }
  const unpack = blob => {
    if (!pool.length) return unpackHere(blob);
    return new Promise((res, rej) => {
      const id = ++jid;
      jobs.set(id, { res, rej, here: () => unpackHere(blob).then(res, rej) });
      pool[rr++ % pool.length].postMessage({ id, blob });
    });
  };
  const drop = b => { if (b && b.close) b.close(); };

  function loadSet(name) {
    if (sets[name]) return sets[name].ready;
    const S = sets[name] = { name, cache: new Map(), pend: new Set(), gen: 0, dw: 0, dh: 0, cap: 24, dirty: true };
    // the small json is always checked for a newer version; the frames it points to are cached by their version
    S.ready = fetch(`frames/${name}.json`, { cache: 'no-cache' }).then(r => r.json()).then(meta => {
      S.meta = meta; const n = S.n = meta.s.length, ext = meta.ext || 'webp', ver = meta.v ? `?v=${meta.v}` : '';
      S.iw = meta.iw || Math.round((meta.ia || meta.aspect) * 960); S.ih = meta.ih || 960;
      S.blob = new Array(n).fill(null); S.sblob = new Array(n).fill(null); S.got = new Uint8Array(n);
      // download order: resting frames first, then coarse to fine, always nearest to where the reader is
      const level = new Uint8Array(n).fill(255); let lv = 1;
      meta.s.forEach((s, k) => { if (Math.abs(s - Math.round(s)) < 1e-6) level[k] = 0; });
      for (let step = 64; step >= 1; step >>= 1, lv++) for (let k = 0; k < n; k += step) if (level[k] === 255) level[k] = lv;
      const taken = new Uint8Array(n);
      const next = () => {
        let best = -1, bs = 1e9;
        for (let k = 0; k < n; k++) if (!taken[k]) { const c = Math.abs(meta.s[k] - st.s) * (S === set ? 1 : 0) + level[k] * .1; if (c < bs) { bs = c; best = k; } }
        if (best >= 0) taken[best] = 1;
        return best;
      };
      const get = url => fetch(url).then(r => r.ok ? r.blob() : null).catch(() => null);
      const one = k => Promise.all([
        get(`frames/${name}/f${String(k).padStart(4, '0')}.${ext}${ver}`),
        meta.sh[k] ? get(`frames/${name}/s${String(k).padStart(4, '0')}.${ext}${ver}`) : null,
      ]).then(([a, b]) => { if (a) { S.blob[k] = a; S.sblob[k] = b; S.got[k] = 1; } });
      const first = next();
      return one(first).then(() => {
        const worker = () => { const k = next(); return k < 0 ? null : one(k).then(worker); };
        for (let w = 0; w < 6; w++) worker();
        sizeFor(S);
        return want(S, first, 1, true);
      });
    });
    return S.ready;
  }

  // frames are unpacked at the file's size; how many fit the memory budget
  function sizeFor(S) {
    if (S.dw) return;
    S.dw = S.iw; S.dh = S.ih;
    const budget = (S.name === 'mobile' ? 170 : 320) * 1048576;
    S.cap = clamp(Math.floor(budget / (S.iw * S.ih * 4 * 1.25)), 10, 80);
    S.dirty = true;
  }

  // unpack frame k (and its floor shadow); resolves when it is ready to draw
  function want(S, k, _d, wait) {
    if (k < 0 || k >= S.n || S.cache.has(k) || S.pend.has(k) || !S.got[k]) return Promise.resolve();
    const gen = S.gen; S.pend.add(k);
    const t0 = performance.now();
    const p = Promise.all([
      unpack(S.blob[k]),
      S.sblob[k] ? unpack(S.sblob[k]) : null,
    ]).then(([a, b]) => {
      if (gen !== S.gen) { drop(a); drop(b); return; }
      S.pend.delete(k); S.cache.set(k, { a, b });
      // how long an unpack takes here, to look far enough ahead when the reader moves fast
      S.lat = S.lat ? S.lat * .8 + (performance.now() - t0) * .2 : performance.now() - t0;
    }, () => { S.pend.delete(k); });
    return wait ? p : Promise.resolve();
  }

  // keep the frames around the reader unpacked: more ahead in the scroll direction, a few behind.
  // When the scroll is fast there is no time to unpack every frame, so the ones ahead are spaced
  // out evenly, starting where the reader will be by the time they are ready.
  function schedule(S, k) {
    const dir = st.vel < 0 ? -1 : 1, speed = Math.abs(st.vel);
    const stride = clamp(Math.round(speed / 40), 1, 6);
    const lead = clamp(Math.round(speed * (S.lat || 60) / 1000 * .6), 0, 40);
    const ahead = Math.ceil(S.cap * .7);
    const list = [];
    const add = j => { if (j >= 0 && j < S.n) list.push(j); };
    add(k); add(k + dir);
    for (let d = 0; list.length < S.cap && d <= ahead; d++) {
      add(k + dir * (1 + lead + d * stride));
      if (d % 3 === 2) add(k - dir * (1 + d / 3));
    }
    // drop unpacked frames only when the cache is full, farthest from the reader first
    // (never the frame on screen, until its replacement is drawn)
    if (S.cache.size > S.cap) {
      const far = [...S.cache.keys()].filter(j => !(S === set && j === st.da)).sort((x, y) => Math.abs(y - k) - Math.abs(x - k));
      for (const j of far) { if (S.cache.size <= S.cap) break; const e = S.cache.get(j); drop(e.a); drop(e.b); S.cache.delete(j); }
    }
    let busy = S.pend.size;
    for (const j of list) {
      if (busy >= MAXQ) break;
      if (!S.cache.has(j) && !S.pend.has(j) && S.got[j]) {
        // room for it: only by dropping a frame farther away than this one
        if (S.cache.size + S.pend.size >= S.cap) {
          let fj = -1, fd = Math.abs(j - k);
          for (const c of S.cache.keys()) if (Math.abs(c - k) > fd && !(S === set && c === st.da)) { fd = Math.abs(c - k); fj = c; }
          if (fj < 0) break;
          const e = S.cache.get(fj); drop(e.a); drop(e.b); S.cache.delete(fj);
        }
        want(S, j); busy++;
      }
    }
  }

  // the unpacked frame closest to k, when k itself is not ready yet
  const closest = (S, k) => { for (let d = 1; d < S.n; d++) { if (S.cache.has(k - d)) return k - d; if (S.cache.has(k + d)) return k + d; } return -1; };

  function choose() {
    const name = MOB() ? 'mobile' : 'desktop';
    if (!set || set.name !== name) {
      const p = loadSet(name); const prev = set;
      set = sets[name].meta && sets[name].cache.size ? sets[name] : (prev && prev.meta ? prev : sets[name]); // keep showing the old set until the new one is in
      p.then(() => {
        if (set && set !== sets[name]) { for (const e of set.cache.values()) { drop(e.a); drop(e.b); } set.cache.clear(); set.gen++; }
        set = sets[name]; set.dirty = true;
      });
    }
  }

  function resize(w, h) {
    vw = w; vh = h; dpr = Math.min(devicePixelRatio || 1, 2);
    fr.width = Math.round(w * dpr); fr.height = Math.round(h * dpr);
    if (renderer) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      floorMat.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
      const mob = w / h < 1;
      floorMat.uniforms.uY0.value = mob ? .26 : .18; floorMat.uniforms.uY1.value = mob ? .42 : .45;
      st.fk = ''; glDirty = true;   // setSize cleared the canvas
    }
    choose();
    for (const S of Object.values(sets)) if (S.meta) sizeFor(S);
    if (set) set.dirty = true;
  }

  // fade the left and right 7% of the picture, so nothing is cut by a hard edge
  const sideFade = (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.07, 'rgba(0,0,0,1)'); g.addColorStop(.93, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  };
  const find = (arr, s) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= s) lo = m; else hi = m; } return lo; };

  function update(s, time, dt, ptr) {
    st.px = damp(st.px, ptr.x, 3, dt); st.py = damp(st.py, ptr.y, 3, dt); st.s = s;
    const S = set && set.meta ? set : null;
    if (!S) return null;
    const M = S.meta, A = M.aspect;
    rect = { w: vh * A, h: vh, x: (vw - vh * A) / 2 };   // the baked view, which the ring points are measured in
    const IA = M.ia || A; ir = { w: vh * IA, h: vh, x: (vw - vh * IA) / 2 };   // the picture is rendered wider than that, for wide windows

    let k = find(M.s, s), k2 = Math.min(k + 1, S.n - 1);
    // frames per second the reader is moving through, for the look-ahead
    const fk = k + (k2 > k ? clamp((s - M.s[k]) / (M.s[k2] - M.s[k])) : 0);
    st.vel = damp(st.vel, dt > 0 ? (fk - st.ps) / dt : 0, 8, dt); st.ps = fk;
    schedule(S, k);

    // always exactly one sharp frame on screen, the nearest one: no blending, so never a see-through double image
    const f = k2 > k ? clamp((s - M.s[k]) / (M.s[k2] - M.s[k])) : 0;
    let n = f < .5 ? k : k2;
    if (!S.cache.has(n)) { const o = n === k ? k2 : k; n = S.cache.has(o) ? o : closest(S, n); if (n < 0) return null; }
    const a = n, b = n, w = 0;
    st.da = st.db = n;

    // pointer: the render and its floor drift a little; scroll parallax: the render floats up while it moves
    const lift = -Math.sin(Math.PI * (s - Math.floor(s))) * vh * .035;
    const tx = (st.px * -9).toFixed(2), ty = (st.py * -6 + lift).toFixed(2), tyF = (st.py * -6).toFixed(2);
    fr.style.transform = `translate3d(${tx}px,${ty}px,0)`; glCanvas.style.transform = `translate3d(${tx}px,${tyF}px,0)`;

    const vf = floorVis(s);
    const key = `${a}|${b}|${w}|${vf.toFixed(2)}|${fr.width}|${fr.height}`;
    if (key !== st.last || S.dirty) {
      st.last = key; S.dirty = false;
      const ow = Math.round(ir.w * dpr), oh = Math.round(ir.h * dpr), ox = Math.round(ir.x * dpr);
      if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
      ctx.clearRect(0, 0, fr.width, fr.height);
      const EA = S.cache.get(a), EB = S.cache.get(b);
      // soft floor shadow, only where the floor is
      if (vf > .01 && EA.b) {
        // same screen-height fade as the floor, so no shadow floats over the words; the fade is
        // made once per size, and applied while the shadow is the only thing on the canvas
        const mob = MOB(), mk = `${ow}|${oh}|${ox > 0}|${mob}`;
        if (shc.key !== mk) {
          shc.key = mk; shc.width = ow; shc.height = oh;
          const y0 = mob ? .26 : .18, y1 = mob ? .42 : .45, g = sctx.createLinearGradient(0, 0, 0, oh);
          for (let j = 0; j <= 10; j++) { const u = j / 10, sy = lerp(y1, y0, u); g.addColorStop(1 - sy, `rgba(0,0,0,${(1 - sstep(y0, y1, sy)).toFixed(3)})`); }
          g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
          sctx.fillStyle = g; sctx.fillRect(0, 0, ow, oh);
          if (ox > 0) { sctx.globalCompositeOperation = 'destination-in'; sideFade(sctx, ow, oh); sctx.globalCompositeOperation = 'source-over'; }
        }
        ctx.globalAlpha = vf * .85; ctx.drawImage(EA.b, ox, 0, ow, oh); ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(shc, ox, 0); ctx.globalCompositeOperation = 'source-over';
      }
      if (w === 0 && ox <= 0) ctx.drawImage(EA.a, ox, 0, ow, oh);          // the common case: one frame, straight to the screen
      else {
        // exact blend of two frames (additive on premultiplied pixels), then the soft side edges
        octx.clearRect(0, 0, ow, oh);
        octx.globalCompositeOperation = 'lighter';
        octx.globalAlpha = 1 - w; octx.drawImage(EA.a, 0, 0, ow, oh);
        if (w > 0) { octx.globalAlpha = w; octx.drawImage(EB.a, 0, 0, ow, oh); }
        octx.globalAlpha = 1;
        if (ox > 0) { octx.globalCompositeOperation = 'destination-in'; sideFade(octx, ow, oh); }
        octx.globalCompositeOperation = 'source-over';
        ctx.drawImage(off, ox, 0);
      }
    }

    // floor follows the machine's pose of the frames on screen; it is drawn again only when it changes
    if (renderer) {
      const i0 = Math.min(7, Math.floor(s)), e = ease(clamp((s - i0 - .18) / .64));
      const fk = vf > .002 ? `${a}|${i0}|${e.toFixed(4)}|${vf.toFixed(4)}` : 'off';
      if (fk !== st.fk) {
        st.fk = fk; glDirty = true;
        ma.fromArray(M.mach[a]); mb.fromArray(M.mach[b]);
        ma.decompose(pa, qa, sa); mb.decompose(pb, qb, sb);
        pa.lerp(pb, w); qa.slerp(qb, w); sa.lerp(sb, w);
        floor.matrix.compose(pa, qa, sa).multiply(rot); floor.matrixWorldNeedsUpdate = true;
        floorMat.uniforms.uA.value.set(...FLA[i0].map((c, j) => lerp(c, FLA[i0 + 1][j], e)));
        floorMat.uniforms.uB.value.set(...FLB[i0].map((c, j) => lerp(c, FLB[i0 + 1][j], e)));
        floorMat.uniforms.uOp.value = vf;
        floor.visible = vf > .002;
      }
    }

    const P = (pt, qt) => ({ x: rect.x + lerp(pt[0], qt[0], w) * rect.w + +tx, y: lerp(pt[1], qt[1], w) * rect.h + +ty });
    return { pf: P(M.pf[a], M.pf[b]), cup: P(M.cup[a], M.cup[b]) };
  }

  resize(innerWidth, innerHeight);
  await sets[MOB() ? 'mobile' : 'desktop'].ready;
  return { update, resize, render: () => { if (renderer && glDirty) { glDirty = false; renderer.render(scene, camera); } } };
}
