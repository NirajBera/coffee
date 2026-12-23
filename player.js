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
  const st = { px: 0, py: 0, last: '', s: 0, ps: 0, vel: 0, da: -1, db: -1 };
  const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), sa = new THREE.Vector3(), sb = new THREE.Vector3();
  const ma = new THREE.Matrix4(), mb = new THREE.Matrix4();
  const MOB = () => vw / vh < 1;

  /* ---- frames: kept compressed in memory, and only the few around the reader are unpacked.
     Drawing an image the browser has not unpacked yet costs 20 to 30 ms on the main thread, which
     is what made scrolling stutter. createImageBitmap unpacks off the main thread, ahead of the
     scroll, and an unpacked frame draws in under 1 ms. */
  const HAS_BM = typeof createImageBitmap === 'function';
  let bmResize = true;
  const unpack = (blob, w, h) => {
    if (!HAS_BM) return new Promise((res, rej) => { const im = new Image(); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im)); im.onerror = rej; im.src = URL.createObjectURL(blob); });
    if (bmResize) return createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).catch(() => { bmResize = false; return createImageBitmap(blob); });
    return createImageBitmap(blob);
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
      ]).then(([a, b]) => { if (a) { S.blob[k] = a; S.sblob[k] = b; S.got[k] = 1; S.dirty = true; } });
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

  // unpacked size = what the screen shows (never more than the file), and how many fit the memory budget
  function sizeFor(S) {
    const tw = Math.min(S.iw, Math.round(vh * (S.meta.ia || S.meta.aspect) * dpr)), th = Math.min(S.ih, Math.round(vh * dpr));
    // small changes (a phone's address bar sliding away) keep the unpacked frames: they are just drawn a little bigger
    if (S.dw && Math.abs(tw - S.dw) / S.dw < .25 && Math.abs(th - S.dh) / S.dh < .25) return;
    S.gen++; for (const e of S.cache.values()) { drop(e.a); drop(e.b); } S.cache.clear(); S.pend.clear();
    S.dw = tw; S.dh = th;
    const budget = (S.name === 'mobile' ? 150 : 260) * 1048576;
    S.cap = clamp(Math.floor(budget / (tw * th * 4 * 1.25)), 10, 80);
    S.dirty = true;
  }

  // unpack frame k (and its floor shadow); resolves when it is ready to draw
  function want(S, k, _d, wait) {
    if (k < 0 || k >= S.n || S.cache.has(k) || S.pend.has(k) || !S.got[k]) return Promise.resolve();
    const gen = S.gen; S.pend.add(k);
    const p = Promise.all([
      unpack(S.blob[k], S.dw, S.dh),
      S.sblob[k] ? unpack(S.sblob[k], Math.max(1, S.dw >> 1), Math.max(1, S.dh >> 1)) : null,
    ]).then(([a, b]) => {
      if (gen !== S.gen) { drop(a); drop(b); return; }
      S.pend.delete(k); S.cache.set(k, { a, b }); S.dirty = true;
    }, () => { S.pend.delete(k); });
    return wait ? p : Promise.resolve();
  }

  // keep the frames around the reader unpacked: more ahead in the scroll direction, a few behind,
  // spaced out when the scroll is fast (there is no time to show every frame then)
  function schedule(S, k) {
    const dir = st.vel < 0 ? -1 : 1, speed = Math.abs(st.vel);
    const stride = clamp(Math.round(speed / 40), 1, 6);
    const ahead = Math.ceil(S.cap * .7), behind = S.cap - ahead;
    const keep = new Set();
    const add = j => { if (j >= 0 && j < S.n) keep.add(j); };
    add(k); add(k + 1);
    if (S === set) { add(st.da); add(st.db); }   // never drop what is on screen before its replacement is ready
    for (let d = 1; keep.size < S.cap && d <= ahead + behind; d++) {
      add(dir > 0 ? k + 1 + d * stride : k - d * stride);
      if (d % 3 === 0) add(dir > 0 ? k - d / 3 : k + 1 + d / 3);
    }
    for (const [j, e] of S.cache) if (!keep.has(j)) { drop(e.a); drop(e.b); S.cache.delete(j); }
    let busy = S.pend.size;
    for (const j of keep) { if (busy >= 4) break; if (!S.cache.has(j) && !S.pend.has(j) && S.got[j]) { want(S, j); busy++; } }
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
      if (vf > .01 && (EA.b || EB.b)) {
        if (shc.width !== ow || shc.height !== oh) { shc.width = ow; shc.height = oh; }
        sctx.globalCompositeOperation = 'source-over'; sctx.clearRect(0, 0, ow, oh);
        sctx.globalCompositeOperation = 'lighter';
        if (EA.b) { sctx.globalAlpha = 1 - w; sctx.drawImage(EA.b, 0, 0, ow, oh); }
        if (w > 0 && EB.b) { sctx.globalAlpha = w; sctx.drawImage(EB.b, 0, 0, ow, oh); }
        // same screen-height fade as the floor, so no shadow floats over the words
        sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'destination-in';
        const mob = MOB(), y0 = mob ? .26 : .18, y1 = mob ? .42 : .45, g = sctx.createLinearGradient(0, 0, 0, oh);
        for (let j = 0; j <= 10; j++) { const u = j / 10, sy = lerp(y1, y0, u); g.addColorStop(1 - sy, `rgba(0,0,0,${(1 - sstep(y0, y1, sy)).toFixed(3)})`); }
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
        sctx.fillStyle = g; sctx.fillRect(0, 0, ow, oh);
        if (ox > 0) sideFade(sctx, ow, oh);
        sctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = vf * .85; ctx.drawImage(shc, ox, 0); ctx.globalAlpha = 1;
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

    // floor follows the machine's pose of the frames on screen
    if (renderer) {
      ma.fromArray(M.mach[a]); mb.fromArray(M.mach[b]);
      ma.decompose(pa, qa, sa); mb.decompose(pb, qb, sb);
      pa.lerp(pb, w); qa.slerp(qb, w); sa.lerp(sb, w);
      floor.matrix.compose(pa, qa, sa).multiply(rot); floor.matrixWorldNeedsUpdate = true;
      const i0 = Math.min(7, Math.floor(s)), e = ease(clamp((s - i0 - .18) / .64));
      floorMat.uniforms.uA.value.set(...FLA[i0].map((c, j) => lerp(c, FLA[i0 + 1][j], e)));
      floorMat.uniforms.uB.value.set(...FLB[i0].map((c, j) => lerp(c, FLB[i0 + 1][j], e)));
      floorMat.uniforms.uOp.value = vf;
      floor.visible = vf > .002;
    }

    const P = (pt, qt) => ({ x: rect.x + lerp(pt[0], qt[0], w) * rect.w + +tx, y: lerp(pt[1], qt[1], w) * rect.h + +ty });
    return { pf: P(M.pf[a], M.pf[b]), cup: P(M.cup[a], M.cup[b]) };
  }

  resize(innerWidth, innerHeight);
  await sets[MOB() ? 'mobile' : 'desktop'].ready;
  return { update, resize, render: () => { if (renderer) renderer.render(scene, camera); } };
}
