/* Caffè Sole concept: one live 3D lever espresso machine, posed by scroll.
   Every part is built in code (no downloaded models). The page scroll value s (0..8)
   picks the scene; between scenes every object eases from one pose to the next. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V2 = (x, y) => new THREE.Vector2(x, y);
const PI = Math.PI;

function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const R = rng(11);

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const spacing = (g, px) => { try { g.letterSpacing = px + 'px'; } catch (e) { /* older browsers */ } };

/* ------------------------------------------------------------------ textures */
function woodTexture() {
  const t = tex(512, 1024, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#74301a'); base.addColorStop(.35, '#a24d27'); base.addColorStop(.6, '#8f4020'); base.addColorStop(1, '#74301a');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      const x0 = R() * w, amp = 3 + R() * 16, fr = .0016 + R() * .005, ph = R() * 6.28;
      g.beginPath();
      for (let y = 0; y <= h; y += 6) {
        const x = x0 + Math.sin(y * fr + ph) * amp + Math.sin(y * fr * 3.3 + ph * 2) * amp * .22;
        y === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      const dark = R() < .62;
      g.strokeStyle = dark ? `rgba(58,18,6,${.12 + R() * .36})` : `rgba(222,138,80,${.06 + R() * .22})`;
      g.lineWidth = .7 + R() * 3.4; g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function groundTexture() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = '#2c170c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = R() < .5 ? `rgba(84,48,26,${R() * .8})` : `rgba(10,5,2,${R() * .8})`;
      g.fillRect(R() * w, R() * h, 1 + R() * 1.7, 1 + R() * 1.7);
    }
    const rg = g.createRadialGradient(128, 128, 80, 128, 128, 128);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
}

function gaugeTexture() {
  return tex(1024, 1024, g => {
    const c = 512;
    g.fillStyle = '#F4ECDC'; g.beginPath(); g.arc(c, c, 512, 0, PI * 2); g.fill();
    const sh = g.createRadialGradient(c, c - 80, 160, c, c, 512);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(120,80,40,.24)');
    g.fillStyle = sh; g.fill();
    const A = v => (135 + v * 22.5) * PI / 180;
    g.strokeStyle = '#C8271C'; g.lineWidth = 24;
    g.beginPath(); g.arc(c, c, 436, A(9), A(12)); g.stroke();
    g.strokeStyle = '#2B1A12';
    for (let v = 0; v <= 12.001; v += .5) {
      const major = Math.abs(v - Math.round(v)) < .01, a = A(v);
      const r1 = 452, r0 = major ? 388 : 418;
      g.lineWidth = major ? 9 : 4;
      g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke();
    }
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, 464, 0, PI * 2); g.stroke();
    g.fillStyle = '#22150E'; g.font = '600 66px Geist, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let v = 0; v <= 12; v++) { const a = A(v); g.fillText(String(v), c + Math.cos(a) * 326, c + Math.sin(a) * 326); }
    g.fillStyle = '#6b5a4c'; g.font = '500 36px Geist, sans-serif'; g.fillText('bar', c, c - 150);
    g.fillStyle = '#C3261B'; g.font = '900 92px Coustard, serif'; g.fillText('SOLE', c, c + 168);
    g.fillStyle = '#7a685a'; g.font = '600 22px Geist, sans-serif'; spacing(g, 7); g.fillText('PRESSIONE', c, c + 240);
  });
}

function badgeTexture() {
  return tex(512, 512, g => {
    const c = 256;
    g.fillStyle = '#17110D'; g.beginPath(); g.arc(c, c, 256, 0, PI * 2); g.fill();
    g.strokeStyle = '#C99A45'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, 236, 0, PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, 206, 0, PI * 2); g.stroke();
    g.fillStyle = '#DDB262'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 128px Coustard, serif'; g.fillText('SOLE', c, c + 8);
    g.font = '600 26px Geist, sans-serif'; spacing(g, 10);
    g.fillText('CAFFÈ', c + 5, c - 96); g.fillText('ESPRESSO', c + 5, c + 104);
  });
}

function plateTexture() {
  return tex(512, 160, (g, w, h) => {
    g.fillStyle = '#141010'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#C99A45'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#DDB262'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 96px Coustard, serif'; g.fillText('SOLE', w / 2, h / 2 + 6);
  });
}

function capTexture() {
  return tex(256, 256, g => {
    g.fillStyle = '#17110D'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#C99A45'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 112, 0, PI * 2); g.stroke();
    g.fillStyle = '#DDB262'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 132px Coustard, serif'; g.fillText('S', 128, 138);
  });
}

function cupTexture() {
  // u runs around the cup (front of the cup = middle of the canvas), v runs up the wall
  return tex(2048, 512, (g, w, h) => {
    g.fillStyle = '#FBF8F2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#C4281C'; g.fillRect(0, 34, w, 26); g.fillRect(0, 74, w, 7);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '900 200px Coustard, serif'; g.fillText('SOLE', w / 2, 330);
    g.font = '600 46px Geist, sans-serif'; spacing(g, 16); g.fillText('CAFFÈ', w / 2 + 8, 420);
  });
}

function cremaTexture() {
  return tex(512, 512, g => {
    const c = 256;
    const rg = g.createRadialGradient(c, c, 0, c, c, 256);
    rg.addColorStop(0, '#C98A4C'); rg.addColorStop(.6, '#A9632C'); rg.addColorStop(.9, '#7E4119'); rg.addColorStop(1, '#5b2c10');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      const a = R() * PI * 2, r = Math.sqrt(R()) * 250;
      g.fillStyle = R() < .5 ? `rgba(230,170,110,${R() * .35})` : `rgba(70,32,12,${R() * .35})`;
      g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 1.5 + R() * 2.5, 1.5 + R() * 2.5);
    }
  });
}

function latteTexture() {
  return tex(1024, 1024, g => {
    const c = 512;
    const rg = g.createRadialGradient(c, c, 0, c, c, 512);
    rg.addColorStop(0, '#D99A5C'); rg.addColorStop(.55, '#BE7232'); rg.addColorStop(.84, '#985420'); rg.addColorStop(1, '#6E3714');
    g.fillStyle = rg; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 90; i++) {
      const light = R() < .55;
      g.strokeStyle = light ? `rgba(244,206,160,${.08 + R() * .2})` : `rgba(110,52,18,${.08 + R() * .2})`;
      g.lineWidth = 2 + R() * 12;
      const r = 70 + R() * 430, a0 = R() * PI * 2;
      g.beginPath(); g.arc(c + (R() - .5) * 30, c + (R() - .5) * 30, r, a0, a0 + .5 + R() * 2.2); g.stroke();
    }
    for (let i = 0; i < 6000; i++) {
      const a = R() * PI * 2, r = Math.sqrt(R()) * 500;
      g.fillStyle = R() < .5 ? `rgba(245,205,150,${R() * .25})` : `rgba(80,36,12,${R() * .25})`;
      g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + R() * 3, 2 + R() * 3);
    }
    const heart = (s, dy) => {
      g.beginPath();
      g.moveTo(c, c + 236 * s + dy);
      g.bezierCurveTo(c - 70 * s, c + 150 * s + dy, c - 300 * s, c + 30 * s + dy, c - 276 * s, c - 140 * s + dy);
      g.bezierCurveTo(c - 250 * s, c - 300 * s + dy, c - 64 * s, c - 300 * s + dy, c, c - 168 * s + dy);
      g.bezierCurveTo(c + 64 * s, c - 300 * s + dy, c + 250 * s, c - 300 * s + dy, c + 276 * s, c - 140 * s + dy);
      g.bezierCurveTo(c + 300 * s, c + 30 * s + dy, c + 70 * s, c + 150 * s + dy, c, c + 236 * s + dy);
      g.closePath();
    };
    g.save();
    g.shadowColor = 'rgba(255,238,214,.7)'; g.shadowBlur = 26;
    g.fillStyle = '#F6ECDD'; heart(1.12, -22); g.fill();
    g.restore();
    g.lineCap = 'round';
    for (const [k, a] of [[.94, .55], [.76, .5], [.58, .44], [.4, .36]]) {
      g.strokeStyle = `rgba(190,132,84,${a})`; g.lineWidth = 9; heart(k, -22 + 40 * (1.12 - k)); g.stroke();
    }
    g.strokeStyle = 'rgba(247,238,224,.96)'; g.lineWidth = 15;
    g.beginPath(); g.moveTo(c, c - 205); g.quadraticCurveTo(c + 6, c + 40, c, c + 300); g.stroke();
  });
}

function blobTexture() {
  return tex(256, 256, g => {
    const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.45, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  }, false);
}

/* ------------------------------------------------------------- scene setup */
// machine layout (local units, base sits on y = 0)
const BX = -.2, BZ = -.08, BR = .22, BY0 = .125, BY1 = .865; // boiler
const GX = .2, GZ = .08, GY = .49;                           // group head axis, bottom
const PG = .32;                                             // gauge angle round the boiler (0 = front)
const ENV_I = +(new URLSearchParams(location.search).get('ei') || .8), ENV_ROT = +(new URLSearchParams(location.search).get('er') || 2.2);
const FOCUS_C = [.02, .6, .05], FOCUS_G = [BX + Math.sin(PG) * (BR + .03), .675, BZ + Math.cos(PG) * (BR + .03)], FOCUS_S = [GX, .3, GZ];

// colour per scene
const N = 9;
const ROSSO = new THREE.Color('#B81E22'), VERDE = new THREE.Color('#2C4E3B'), CREMA = new THREE.Color('#EBDABC');
const FIN = [ROSSO, ROSSO, ROSSO, ROSSO, ROSSO, ROSSO, VERDE, CREMA, ROSSO];
const BG = ['#F4E2C9', '#A3523C', '#E2B58B', '#3D5E4C', '#983729', '#F2D0A8', '#C4D0B3', '#9E2E1F', '#F4E2C9'].map(c => new THREE.Color(c));
const rgb = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const FLA = ['#F0DCC3', '#F0DCC3', '#F0DCC3', '#F0DCC3', '#F0DCC3', '#C2CCB0', '#C2CCB0', '#A9311F', '#F0DCC3'].map(rgb);
const FLB = ['#E6BB9C', '#E6BB9C', '#E6BB9C', '#E6BB9C', '#E6BB9C', '#A0B192', '#A0B192', '#8C2416', '#E6BB9C'].map(rgb);

// poses: f = focus point in object space, fx/fy = where it sits on screen (-1..1), s = scale, r = rotation
const P = (f, fx, fy, s, rx, ry, rz, m) => ({ f, fx, fy, s, rx, ry, rz, m });
const MACH = [
  P(FOCUS_C, .12, .06, 1.86, .32, -.5, 0, { fx: 0, fy: .02, s: 1.02 }),
  P(FOCUS_C, 2.5, .55, 2.6, .75, -.9, -.3, { fx: 5.6, fy: .8, s: 2.2 }),
  P(FOCUS_C, -2.3, 2.5, 3, .5, -.2, .2, { fx: -5.6, fy: 2.4, s: 2.4 }),
  P(FOCUS_G, .42, .02, 7.6, .04, -.27, 0, { fx: .58, fy: -.3, s: 2.3, nk: true }),
  P(FOCUS_S, .2, -.04, 4.4, .18, -.3, 0, { fx: 0, fy: .26, s: 2.6, nk: true }),
  P(FOCUS_C, 2.5, 1.3, 3.2, .6, -1.4, -.2, { fx: 5.6, fy: 1.6, s: 2 }),
  P(FOCUS_C, .2, .08, 1.72, .4, -2.55, 0, { fx: 0, fy: .02, s: 1.02 }),
  P(FOCUS_C, .2, .08, 1.72, .4, -2.38, 0, { fx: 0, fy: .02, s: 1.02 }),
  P(FOCUS_C, .12, .06, 1.86, .32, -.5, 0, { fx: 0, fy: .02, s: 1.02 }),
];
// zoom out in the middle of a move (pressure -> pull shows the whole machine), per transition i -> i+1
const DIPM = [0, 0, 0, .66, .45, 0, 0, 0], DIPC = [0, 0, 0, 0, .55, 0, 0, 0];
const PF_FOCUS = [0, -.03, 0];
const PFREE = [
  null,
  P(PF_FOCUS, .26, -.04, 6, .95, -.15, -.42, { fx: -.2, fy: .06, s: 2.3 }),
  P(PF_FOCUS, .15, -.27, 5, .42, -.62, 0, { fx: -.18, fy: -.04, s: 2.3 }),
  null, null, null, null, null, null,
];
const PF_ATTACH = [1, 0, 0, 1, 1, 1, 1, 1, 1];
const CUP_FOCUS = [0, .06, 0];
const CFREE = [null, null, null, null, null,
  P(CUP_FOCUS, .24, .06, 8.8, 1.5, 0, 0, { fx: 0, fy: .1, s: 4.4 }),
  null, null, null];
const CUP_ATTACH = [1, 1, 1, 1, 1, 0, 1, 1, 1];
const LIFT = [3, 3, .07, 3, 3, 3, 3, 3, 3];

export async function createScene(canvas, opts = {}) {
  const BAKE = !!opts.bake; // bake: every animation follows the scroll value, for pre-rendered frames
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = .95;
  const envName = new URLSearchParams(location.search).get('env') || 'studio_small_09';
  const envReady = new Promise(res => {
    new RGBELoader().load(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${envName}_1k.hdr`, hdr => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const old = scene.environment;
      scene.environment = pmrem.fromEquirectangular(hdr).texture;
      scene.environmentIntensity = ENV_I; scene.environmentRotation.set(0, ENV_ROT, 0);
      hdr.dispose(); old && old.dispose(); res(true);
    }, undefined, () => res(false));
    setTimeout(() => res(false), 6000);
  });

  const FOV = 30, CZ = 6;
  const HH = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CZ;
  const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, .1, 80);
  camera.position.set(0, 0, CZ);

  // lights: fixed to the camera view so highlights stay where a product shot would put them
  const key = new THREE.DirectionalLight(0xfff3e6, 2.05);
  key.position.set(-3.4, 6, 5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: .5, far: 22 });
  key.shadow.bias = -.0004; key.shadow.normalBias = .018;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffe8d4, .55); fill.position.set(4, 1.2, 3); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(1.5, 3, -5); scene.add(rim);
  const hemi = new THREE.HemisphereLight(0xfff4e8, 0x5a3a2c, .35); scene.add(hemi);

  /* materials */
  const woodTex = woodTexture();
  const M = {
    enamel: new THREE.MeshPhysicalMaterial({ color: ROSSO.clone(), roughness: .3, metalness: 0, clearcoat: 1, clearcoatRoughness: .06 }),
    chrome: new THREE.MeshPhysicalMaterial({ color: 0xf3f3f3, metalness: 1, roughness: .1 }),
    chromeD: new THREE.MeshPhysicalMaterial({ color: 0xf0f0f0, metalness: 1, roughness: .12, side: THREE.DoubleSide }),
    brushed: new THREE.MeshPhysicalMaterial({ color: 0xd6d6d6, metalness: 1, roughness: .3 }),
    grate: new THREE.MeshPhysicalMaterial({ color: 0x8d8a88, metalness: 1, roughness: .34 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .02, transparent: true, opacity: .12, clearcoat: 1, depthWrite: false }),
    lid: new THREE.MeshPhysicalMaterial({ color: 0xdedbd6, metalness: .55, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 }),
    gold: new THREE.MeshPhysicalMaterial({ color: 0xd3a24a, metalness: 1, roughness: .24 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8e6e2, roughness: .04, transparent: true, opacity: .5, clearcoat: 1 }),
    wood: new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: .4, clearcoat: .85, clearcoatRoughness: .2 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x16110e, roughness: .36, clearcoat: .6, clearcoatRoughness: .2 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1c1816, roughness: .78 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xfbf8f3, roughness: .16, clearcoat: 1, clearcoatRoughness: .06 }),
    ceramicIn: new THREE.MeshPhysicalMaterial({ color: 0xf8f4ee, roughness: .2, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide }),
    cupOut: new THREE.MeshPhysicalMaterial({ map: cupTexture(), roughness: .16, clearcoat: 1, clearcoatRoughness: .06 }),
    needle: new THREE.MeshStandardMaterial({ color: 0xc21e14, roughness: .45 }),
    face: new THREE.MeshPhysicalMaterial({ map: gaugeTexture(), roughness: .55, clearcoat: 1, clearcoatRoughness: .04 }),
    badge: new THREE.MeshPhysicalMaterial({ map: badgeTexture(), roughness: .35, metalness: .15, clearcoat: .8 }),
    plate: new THREE.MeshPhysicalMaterial({ map: plateTexture(), roughness: .35, metalness: .15, clearcoat: .8 }),
    cap: new THREE.MeshPhysicalMaterial({ map: capTexture(), roughness: .35, metalness: .15, clearcoat: .8 }),
    ground: new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: .92 }),
    crema: new THREE.MeshPhysicalMaterial({ map: cremaTexture(), roughness: .34, clearcoat: .35, clearcoatRoughness: .3 }),
    latte: new THREE.MeshPhysicalMaterial({ map: latteTexture(), roughness: .42, clearcoat: .4, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    bean: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, clearcoat: .7, clearcoatRoughness: .28, sheen: .4, sheenColor: new THREE.Color(0x7a4a2a) }),
    shot: new THREE.MeshPhysicalMaterial({ color: 0x5e290d, roughness: .08, clearcoat: .5, sheen: .4, sheenColor: 0xc07a3a }),
    milk: new THREE.MeshPhysicalMaterial({ color: 0xfaf5ec, roughness: .16, clearcoat: .25, clearcoatRoughness: .2, sheen: .3, sheenColor: 0xffffff }),
  };
  M.milkIn = M.milk.clone();   // the milk in the jug (the render lifts it a little: the chrome around it bounces light in)
  for (const k in M) M[k].name = k;

  const add = (parent, geo, mat, p, r, o = {}) => {
    const m = new THREE.Mesh(geo, mat);
    if (p) m.position.set(p[0], p[1], p[2]);
    if (r) m.rotation.set(r[0], r[1], r[2]);
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const lathe = (pts, seg = 72, ps = 0, pl = PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg, ps, pl);

  /* ------------------------------------------------------------- machine */
  const mach = new THREE.Group(); scene.add(mach);

  // floor: flat checker that fades into the page colour (drawn without lighting so it matches the CSS colours)
  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uA: { value: new THREE.Vector3(...FLA[0]) }, uB: { value: new THREE.Vector3(...FLB[0]) },
      uOp: { value: 1 }, uTile: { value: 2.9 }, uRes: { value: new THREE.Vector2(1, 1) },
      uY0: { value: .2 }, uY1: { value: .44 },
    },
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      uniform vec3 uA, uB; uniform float uOp, uTile, uY0, uY1; uniform vec2 uRes; varying vec2 vP;
      float checker(vec2 p){ vec2 w = fwidth(p) + 1e-4; vec2 i = 2. * (abs(fract((p - .5 * w) * .5) - .5) - abs(fract((p + .5 * w) * .5) - .5)) / w; return .5 - .5 * i.x * i.y; }
      void main(){
        float c = checker(vP * uTile);
        vec3 col = mix(uA, uB, c);
        float sy = gl_FragCoord.y / uRes.y;
        float a = (1. - smoothstep(uY0, uY1, sy)) * (1. - smoothstep(2.6, 4.4, length(vP))) * uOp;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -PI / 2; floor.renderOrder = -3; floor.userData.noFit = true; mach.add(floor);

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.22), new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x4a1a0e, transparent: true, opacity: .4, depthWrite: false, toneMapped: false }));
  blob.rotation.x = -PI / 2; blob.position.set(.015, .002, .07); blob.renderOrder = -2; blob.userData.noFit = true; mach.add(blob);

  const shadowMat = new THREE.ShadowMaterial({ color: 0x3a160c, opacity: .26, depthWrite: false });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), shadowMat);
  shadowPlane.rotation.x = -PI / 2; shadowPlane.position.y = .003; shadowPlane.receiveShadow = true; shadowPlane.renderOrder = -1; shadowPlane.userData.noFit = true;
  mach.add(shadowPlane);

  // base and feet
  add(mach, new RoundedBoxGeometry(1.02, .095, .8, 6, .042), M.enamel, [.01, .0775, .05]);
  for (const [x, z] of [[-.42, -.27], [.44, -.27], [-.42, .37], [.44, .37]]) add(mach, new THREE.CylinderGeometry(.035, .042, .032, 24), M.black, [x, .016, z]);

  // boiler
  const bh = BY1 - BY0;
  add(mach, new THREE.CylinderGeometry(BR, BR, bh, 96, 1, true), M.enamel, [BX, BY0 + bh / 2, BZ]);
  add(mach, new THREE.CylinderGeometry(BR + .012, BR + .018, .05, 96), M.chrome, [BX, BY0 + .025, BZ]);
  add(mach, new THREE.TorusGeometry(BR + .003, .0065, 12, 128), M.chrome, [BX, BY0 + .074, BZ], [PI / 2, 0, 0]);
  const stripe = new THREE.TorusGeometry(BR + .0015, .0024, 8, 128);
  for (const y of [.236, .25, .772, .786]) add(mach, stripe, M.gold, [BX, y, BZ], [PI / 2, 0, 0], { cast: false });
  add(mach, new THREE.CylinderGeometry(BR + .017, BR + .012, .08, 96), M.chrome, [BX, BY1 + .04, BZ]);
  const rimY = BY1 + .08;
  add(mach, new THREE.TorusGeometry(BR + .014, .012, 16, 128), M.chrome, [BX, rimY, BZ], [PI / 2, 0, 0]);
  const dome = add(mach, new THREE.SphereGeometry(BR + .008, 96, 24, 0, PI * 2, 0, PI / 2), M.lid, [BX, rimY, BZ]);
  dome.scale.y = .16;
  const domeTop = rimY + (BR + .008) * .16;
  add(mach, new THREE.TorusGeometry(.105, .0055, 12, 96), M.chrome, [BX, rimY + (BR + .008) * .16 * Math.sqrt(1 - (.105 / (BR + .008)) ** 2), BZ], [PI / 2, 0, 0]);
  add(mach, new THREE.CylinderGeometry(.016, .026, .04, 32), M.chrome, [BX, domeTop + .018, BZ]);
  const knob = add(mach, new THREE.SphereGeometry(.043, 32, 20), M.wood, [BX, domeTop + .062, BZ]);
  knob.scale.set(1, .8, 1);

  // pressure gauge on the boiler front
  const gauge = new THREE.Group(); gauge.position.set(BX + Math.sin(PG) * BR, .675, BZ + Math.cos(PG) * BR); gauge.rotation.y = PG; mach.add(gauge);
  add(gauge, new THREE.CylinderGeometry(.128, .128, .1, 64), M.chrome, [0, 0, -.025], [PI / 2, 0, 0]);
  add(gauge, new THREE.TorusGeometry(.116, .018, 24, 128), M.chrome, [0, 0, .03]);
  add(gauge, new THREE.CircleGeometry(.112, 96), M.face, [0, 0, .026], null, { cast: false });
  const needle = new THREE.Group(); needle.position.z = .032; gauge.add(needle);
  add(needle, new THREE.BoxGeometry(.0075, .1, .003), M.needle, [0, .034, 0], null, { cast: false });
  add(needle, new THREE.BoxGeometry(.012, .03, .003), M.needle, [0, -.012, 0], null, { cast: false });
  add(gauge, new THREE.CylinderGeometry(.013, .013, .01, 24), M.chrome, [0, 0, .037], [PI / 2, 0, 0], { cast: false });
  { const lens = add(gauge, new THREE.SphereGeometry(.3, 48, 12, 0, PI * 2, 0, .378), M.lens, [0, 0, .0435 - .3], [PI / 2, 0, 0], { cast: false }); lens.renderOrder = 2; }

  // round name badges, front and back
  const badge = (phi, y) => {
    const b = new THREE.Group();
    b.position.set(BX + Math.sin(phi) * (BR - .01), y, BZ + Math.cos(phi) * (BR - .01)); b.rotation.y = phi; mach.add(b);
    add(b, new THREE.CylinderGeometry(.072, .072, .03, 64), M.black, [0, 0, 0], [PI / 2, 0, 0]);
    add(b, new THREE.CircleGeometry(.066, 64), M.badge, [0, 0, .0155], null, { cast: false });
    add(b, new THREE.TorusGeometry(.069, .006, 12, 96), M.gold, [0, 0, .016]);
  };
  badge(-.5, .37); badge(PI + .1, .42);

  // steam valve and wand on the left
  const sv = new THREE.Group(); const phs = -.86;
  sv.position.set(BX + Math.sin(phs) * BR, .53, BZ + Math.cos(phs) * BR); sv.rotation.y = phs; mach.add(sv);
  add(sv, new THREE.CylinderGeometry(.046, .052, .014, 40), M.chrome, [0, 0, .004], [PI / 2, 0, 0]);
  add(sv, lathe([[0, 0], [.03, 0], [.034, .018], [.029, .048], [.032, .072], [.025, .084], [0, .085]], 40), M.chrome, null, [PI / 2, 0, 0]);
  add(sv, lathe([[0, 0], [.038, 0], [.053, .005], [.058, .018], [.057, .034], [.048, .043], [0, .045]], 48), M.black, [0, 0, .083], [PI / 2, 0, 0]);
  add(sv, new THREE.CylinderGeometry(.017, .017, .006, 24), M.chrome, [0, 0, .129], [PI / 2, 0, 0]);
  const wand = new THREE.CatmullRomCurve3([V(0, -.008, .05), V(0, -.06, .07), V(0, -.15, .08), V(0, -.25, .084), V(0, -.31, .098), V(0, -.336, .122)]);
  add(sv, new THREE.TubeGeometry(wand, 72, .011, 16), M.chrome);
  add(sv, new THREE.SphereGeometry(.015, 20, 14), M.chrome, [0, -.008, .05]);
  add(sv, new THREE.CylinderGeometry(.0165, .0165, .07, 24), M.black, [0, -.112, .0765], [-.09, 0, 0]);
  add(sv, new THREE.CylinderGeometry(.009, .0065, .026, 16), M.chrome, [0, -.345, .134], [.95, 0, 0]);

  // water level glass on the back left
  const sg = new THREE.Group(); const phg = PI + .62;
  sg.position.set(BX + Math.sin(phg) * BR, 0, BZ + Math.cos(phg) * BR); sg.rotation.y = phg; mach.add(sg);
  for (const y of [.3, .75]) {
    add(sg, new THREE.CylinderGeometry(.012, .014, .05, 20), M.chrome, [0, y, .022], [PI / 2, 0, 0]);
    add(sg, new THREE.CylinderGeometry(.021, .021, .045, 24), M.chrome, [0, y, .05]);
  }
  add(sg, new THREE.CylinderGeometry(.0105, .0105, .41, 20), M.glass, [0, .525, .05], null, { cast: false });
  for (const dx of [-.017, .017]) add(sg, new THREE.CylinderGeometry(.0042, .0042, .41, 10), M.chrome, [dx, .525, .05]);

  // group head, neck, label plate, lever housing
  const NA = Math.atan2(GX - BX, GZ - BZ), ND = Math.hypot(GX - BX, GZ - BZ), RB = .136;
  const neck = new THREE.Group(); neck.position.set(BX, .625, BZ); neck.rotation.y = NA; mach.add(neck); // +Z runs boiler to group
  add(neck, new THREE.CylinderGeometry(.064, .064, ND - BR - RB + .06, 48), M.chrome, [0, 0, (BR + ND - RB) / 2], [PI / 2, 0, 0]);
  add(neck, new THREE.CylinderGeometry(.084, .09, .022, 48), M.chrome, [0, 0, BR + .007], [PI / 2, 0, 0]);
  add(neck, new THREE.TorusGeometry(.071, .01, 12, 48), M.chrome, [0, 0, BR + .024]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .3; add(neck, new THREE.CylinderGeometry(.0085, .0085, .012, 6), M.chrome, [Math.cos(a) * .078, Math.sin(a) * .078, BR + .02], [PI / 2, 0, 0]); }
  add(mach, lathe([[0, GY], [.104, GY], [.113, GY + .005], [.115, GY + .03], [.107, GY + .04], [.104, GY + .07],
    [.116, GY + .078], [RB, GY + .088], [RB + .006, GY + .096], [RB + .004, GY + .106], [RB, GY + .112],
    [RB, GY + .208], [RB + .004, GY + .214], [RB + .006, GY + .224], [RB, GY + .232],
    [.1, GY + .248], [.055, GY + .258], [0, GY + .26]], 96), M.chrome, [GX, 0, GZ]);
  add(mach, new THREE.CylinderGeometry(.1168, .1168, .017, 72, 1, true), M.black, [GX, GY + .0175, GZ]);
  { const PL = .5, LW = .17; add(mach, new THREE.CylinderGeometry(RB + .0035, RB + .0035, .05, 32, 1, true, PL - LW / RB / 2, LW / RB), M.plate, [GX, GY + .16, GZ], null, { cast: false }); }
  add(mach, new THREE.CylinderGeometry(.052, .058, .06, 48), M.chrome, [GX, GY + .285, GZ]);
  add(mach, new THREE.CylinderGeometry(.034, .034, .07, 40), M.chrome, [GX, GY + .345, GZ]);
  const PY = .865;
  for (const dz of [-.047, .047]) {
    add(mach, new THREE.CylinderGeometry(.056, .056, .014, 48), M.chrome, [GX, PY, GZ + dz], [PI / 2, 0, 0]);
    add(mach, new RoundedBoxGeometry(.062, .07, .014, 2, .006), M.chrome, [GX, PY - .045, GZ + dz]);
  }
  add(mach, new THREE.CylinderGeometry(.014, .014, .13, 24), M.chrome, [GX, PY, GZ], [PI / 2, 0, 0]);
  for (const dz of [-.068, .068]) add(mach, new THREE.CylinderGeometry(.02, .02, .012, 6), M.chrome, [GX, PY, GZ + dz], [PI / 2, 0, 0]);
  const lever = new THREE.Group(); lever.position.set(GX, PY, GZ); mach.add(lever);
  add(lever, new THREE.CylinderGeometry(.036, .036, .076, 40), M.chrome, [0, 0, 0], [PI / 2, 0, 0]);
  add(lever, new THREE.CylinderGeometry(.021, .029, .19, 32), M.chrome, [0, .125, 0]);
  add(lever, new THREE.CylinderGeometry(.031, .031, .02, 32), M.gold, [0, .225, 0]);
  add(lever, lathe([[0, 0], [.027, 0], [.034, .03], [.039, .1], [.04, .165], [.035, .205], [.018, .224], [0, .228]], 56), M.wood, [0, .235, 0]);

  // drip tray with grate
  const TX = .26, TZ = .17;
  add(mach, new RoundedBoxGeometry(.44, .032, .5, 3, .012), M.chrome, [TX, .141, TZ]);
  add(mach, new THREE.BoxGeometry(.408, .004, .468), M.black, [TX, .158, TZ], null, { cast: false });
  const bars = new THREE.InstancedMesh(new RoundedBoxGeometry(.0245, .01, .462, 2, .003), M.grate, 11);
  { const m4 = new THREE.Matrix4(); for (let i = 0; i < 11; i++) { m4.makeTranslation(TX - .1825 + i * .0365, .167, TZ); bars.setMatrixAt(i, m4); } }
  bars.castShadow = true; bars.receiveShadow = true; mach.add(bars);

  const PF_LOCAL = new THREE.Matrix4().compose(V(GX, GY, GZ), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -.35), V(1.13, 1.13, 1.13));
  const CUP_LOCAL = new THREE.Matrix4().compose(V(GX, .172, GZ), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), .12), V(1.4, 1.4, 1.4));

  /* ------------------------------------------------------------- portafilter (+ tamper) */
  const pf = new THREE.Group(); scene.add(pf);
  add(pf, lathe([[0, -.062], [.054, -.062], [.066, -.056], [.074, -.042], [.078, -.018], [.079, -.006], [.087, -.004], [.089, .004], [.084, .008], [.074, .006], [.071, -.004], [.069, -.04], [.06, -.05], [0, -.051]]), M.chromeD);
  add(pf, new THREE.CircleGeometry(.0695, 64), M.ground, [0, -.014, 0], [-PI / 2, 0, 0], { cast: false });
  for (const z of [-.092, .092]) add(pf, new RoundedBoxGeometry(.03, .01, .022, 2, .003), M.chrome, [0, 0, z]);
  add(pf, new THREE.CylinderGeometry(.032, .026, .03, 32), M.chrome, [0, -.077, 0]);
  for (const x of [-.02, .02]) add(pf, new THREE.CylinderGeometry(.0075, .0095, .028, 16), M.chrome, [x, -.1, 0]);
  const hg = new THREE.Group(); hg.position.set(.084, -.03, 0); hg.rotation.z = -.12; pf.add(hg);
  add(hg, new THREE.CylinderGeometry(.017, .02, .08, 24), M.chrome, [.04, 0, 0], [0, 0, -PI / 2]);
  add(hg, new THREE.CylinderGeometry(.025, .025, .014, 32), M.gold, [.085, 0, 0], [0, 0, -PI / 2]);
  add(hg, lathe([[0, 0], [.021, 0], [.024, .03], [.027, .1], [.0285, .16], [.026, .2], [.017, .218], [0, .222]], 48), M.wood, [.092, 0, 0], [0, 0, -PI / 2]);

  const tamper = new THREE.Group(); pf.add(tamper);
  add(tamper, lathe([[0, 0], [.066, 0], [.069, .003], [.07, .012], [.069, .026], [.062, .031], [.03, .033], [0, .033]]), M.chrome);
  add(tamper, new THREE.CylinderGeometry(.024, .026, .03, 32), M.chrome, [0, .047, 0]);
  add(tamper, new THREE.CylinderGeometry(.027, .027, .007, 32), M.gold, [0, .064, 0]);
  add(tamper, lathe([[0, 0], [.03, 0], [.036, .01], [.028, .04], [.024, .056], [.034, .08], [.046, .108], [.049, .13], [.044, .15], [.034, .157], [.031, .158], [0, .158]], 64), M.wood, [0, .067, 0]);
  add(tamper, new THREE.CircleGeometry(.03, 48), M.cap, [0, .067 + .1586, 0], [-PI / 2, 0, 0], { cast: false });

  /* ------------------------------------------------------------- cup (+ jug) */
  const cup = new THREE.Group(); scene.add(cup);
  const CW = 1.25; // width factor
  const outerR = y => CW * (.05 + .03 * Math.pow(clamp((y - .006) / .112), .62));
  const innerR = y => CW * (.03 + .0445 * Math.pow(clamp((y - .02) / .098), .5));
  add(cup, lathe([[0, 0], [.043 * CW, 0], [.048 * CW, .002], [.05 * CW, .006]], 64), M.ceramic);
  const op = []; for (let k = 0; k <= 16; k++) { const y = .006 + k * (.112 / 16); op.push([outerR(y), y]); }
  add(cup, lathe(op, 96, PI, PI * 2), M.cupOut);
  const ip = [[0, .019]]; for (let k = 0; k <= 12; k++) { const y = .02 + k * (.098 / 12); ip.push([innerR(y), y]); }
  add(cup, lathe(ip, 96), M.ceramicIn, null, null, { cast: false });
  add(cup, new THREE.TorusGeometry(.07725 * CW, .0029, 12, 96), M.ceramic, [0, .118, 0], [PI / 2, 0, 0]);
  { // handle: a closed ear that enters the wall at both ends
    const hc = new THREE.CatmullRomCurve3([V(outerR(.101) - .003, .101, 0), V(.116, .106, 0), V(.14, .097, 0), V(.15, .076, 0), V(.142, .054, 0), V(.118, .04, 0), V(outerR(.037) - .003, .037, 0)]);
    const hm = add(cup, new THREE.TubeGeometry(hc, 56, .0085, 18), M.ceramic); hm.scale.z = 1.3;
  }
  const surf = add(cup, new THREE.CircleGeometry(1, 64), M.crema, [0, .1, 0], [-PI / 2, 0, 0], { cast: false });
  const latte = add(cup, new THREE.CircleGeometry(1, 64), M.latte, [0, .1006, 0], [-PI / 2, 0, 0], { cast: false });

  const jug = new THREE.Group(); cup.add(jug);
  // a milk pitcher: the rim is drawn out into a spout on the -x side, where it pours
  const spout = (h, c) => { const t = clamp((h - .09) / .049), w = Math.pow(Math.max(0, c), 6); return [.014 * t * t * w, .004 * t * t * w]; };
  {
    const g = lathe([[0, 0], [.05, 0], [.054, .004], [.056, .03], [.055, .07], [.05, .1], [.046, .122], [.047, .132], [.05, .138], [.046, .139], [.043, .128], [.042, .12], [.046, .1], [.05, .07], [.05, .03], [0, .006]], 96);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-6) continue;
      const [d, up] = spout(y, -x / r);
      P.setXYZ(i, x + x / r * d, y + up, z + z / r * d);
    }
    g.computeVertexNormals();
    // the lathe seam has two copies of each vertex: give both the same normal so no line shows
    const N = g.attributes.normal, np = 16, seg = 96, tn = V();
    for (let j = 0; j < np; j++) { const a = j, b = seg * np + j; tn.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, tn.x, tn.y, tn.z); N.setXYZ(b, tn.x, tn.y, tn.z); }
    add(jug, g, M.chromeD);
  }
  add(jug, new THREE.TorusGeometry(.036, .0075, 12, 32, PI), M.chrome, [-.054, .076, 0], [0, 0, PI / 2]);
  const JUG_R = new THREE.Euler(-.25, .2, 1.2);      // the jug's pose while it pours (see update)
  const MILK_R = .0049;                                // the milk stream's radius where it leaves the spout (cup units)
  const lipEnd = V();                                  // where the milk, having run over the spout, starts to fall (jug space)
  let lipFlow;
  { // the milk in the jug: level (horizontal in the cup's space), a hair under the tip of the spout, cut to the inside of the jug
    const ri = h => { const p = [[.03, .05], [.07, .05], [.1, .046], [.12, .042], [.128, .043], [.139, .046]]; if (h <= p[0][0]) return p[0][1]; for (let k = 1; k < p.length; k++) if (h <= p[k][0]) { const [h0, r0] = p[k - 1], [h1, r1] = p[k]; return r0 + (r1 - r0) * (h - h0) / (h1 - h0); } return p[p.length - 1][1]; };
    const inside = q => {
      const r = Math.hypot(q.x, q.z), c = r > 1e-6 ? -q.x / r : 0, [d, up] = spout(q.y, c);
      return q.y < .139 + up - .0004 && q.y > .006 + .024 * r / .05 + .0005 && r < ri(q.y) + d - .0005;
    };
    const n = V(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromEuler(JUG_R).invert());
    const [d0, up0] = spout(.139, 1), Tin = V(-(.046 + d0), .139 + up0, 0);   // the inner edge of the spout at its tip: the lowest point of the rim
    const P0 = V().copy(Tin).addScaledVector(n, -.0012);
    const onPlane = q => q.sub(tv.copy(n).multiplyScalar(n.dot(tv2.subVectors(q, P0))));
    const tv = V(), tv2 = V(), u = V(1, 0, 0).cross(n).normalize(), w = V().crossVectors(n, u);
    const ring = C => { const out = []; for (let k = 0; k < 96; k++) { const a = k / 96 * PI * 2, d = V().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a)); let t0 = 0, t1 = .002; while (t1 < .3 && inside(V().copy(C).addScaledVector(d, t1))) { t0 = t1; t1 += .002; } for (let i = 0; i < 14; i++) { const tm = (t0 + t1) / 2; if (inside(V().copy(C).addScaledVector(d, tm))) t0 = tm; else t1 = tm; } out.push(V().copy(C).addScaledVector(d, t0)); } return out; };
    // a point well inside: the middle of all the grid points of the plane that are inside the jug
    let C = V(), cn = 0;
    for (let x = -.07; x <= .07; x += .003) for (let z = -.07; z <= .07; z += .003) {
      const q = V(x, (n.dot(P0) - n.x * x - n.z * z) / n.y, z); if (inside(q)) { C.add(q); cn++; }
    }
    C.multiplyScalar(1 / cn); let B = ring(C);
    C = B.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / B.length); B = ring(C);
    const pos = [C.x, C.y, C.z], nor = [n.x, n.y, n.z], idx = [];
    B.forEach((b, k) => { pos.push(b.x, b.y, b.z); nor.push(n.x, n.y, n.z); idx.push(0, 1 + k, 1 + (k + 1) % B.length); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    if (n.dot(V().crossVectors(V().subVectors(B[0], C), V().subVectors(B[1], C))) < 0) idx.reverse(), g.setIndex(idx);
    add(jug, g, M.milkIn, null, null, { cast: false });

    // the milk running over the spout: a low, wide tongue that starts on the milk, rises over the lip, rounds and turns down
    // into the falling stream (which starts at lipEnd with the same round section, so there is no edge between them)
    const RS = MILK_R / .7;   // the stream's radius where it starts, in jug units
    const F = V(-1, 0, 0).addScaledVector(n, n.x).normalize();   // level, out of the spout
    const at = (f, u) => V().copy(Tin).addScaledVector(F, f).addScaledVector(n, u);
    // it lies on the milk behind the tip, rolls over the tip and bends smoothly down into the stream
    // a thin sheet as wide as the spout, narrowing into the round stream as it turns down
    const Cs = [at(-.011, -.0005), at(-.0065, 0), at(-.0025, .001), at(.0015, .0014), at(.0052, -.0006), at(.0078, -.0052), at(.009, -.0125)];
    const As = [.0038, .0068, .0084, .0088, .0080, RS * 1.04, RS], Bs = [.0006, .0011, .0018, .0024, .0036, RS * .92, RS];
    lipEnd.copy(Cs[Cs.length - 1]);
    const K = 24, pos2 = [], idx2 = [], T = V(), Uu = V(), S = V(), q = V();
    const curve = new THREE.CatmullRomCurve3(Cs, false, 'centripetal'), NS = 40;
    const lerpArr = (arr, u) => { const f = u * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f)), t = f - i, e = t * t * (3 - 2 * t); return arr[i] + (arr[i + 1] - arr[i]) * e; };
    for (let i = 0; i <= NS; i++) {
      const u = i / NS, c = curve.getPointAt(u); curve.getTangentAt(u, T);
      Uu.copy(n).addScaledVector(T, -n.dot(T)).normalize(); S.crossVectors(T, Uu);
      const a = lerpArr(As, u), b = lerpArr(Bs, u);
      for (let k = 0; k < K; k++) { const t = k / K * PI * 2; q.copy(c).addScaledVector(S, Math.cos(t) * a).addScaledVector(Uu, Math.sin(t) * b); pos2.push(q.x, q.y, q.z); }
    }
    for (let i = 0; i < NS; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K; idx2.push(a, a + K, b, b, a + K, b + K); }
    const c0 = curve.getPointAt(0), c1 = curve.getPointAt(1), i0 = pos2.length / 3; pos2.push(c0.x, c0.y, c0.z, c1.x, c1.y, c1.z);
    for (let k = 0; k < K; k++) { idx2.push(i0, k, (k + 1) % K); idx2.push(i0 + 1, NS * K + (k + 1) % K, NS * K + k); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); g2.setIndex(idx2); g2.computeVertexNormals();
    lipFlow = add(jug, g2, M.milk, null, null, { cast: false }); lipFlow.visible = false;
  }
  
  /* ------------------------------------------------------------- beans */
  const beanGeo = (() => {
    const g = new THREE.SphereGeometry(.5, 48, 24); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
      const groove = Math.exp(-(x * x) / .018) * Math.max(0, y);
      y -= .78 * groove; y = y > 0 ? y * .72 : y;
      x *= .66; y *= .5; y -= .06 * z * z;
      p.setXYZ(i, x * .5, y * .5, z * .5);
    }
    g.computeVertexNormals(); return g;
  })();
  const NB = 48;
  const beans = new THREE.InstancedMesh(beanGeo, M.bean, NB);
  beans.castShadow = false; beans.receiveShadow = true; beans.frustumCulled = false; scene.add(beans);
  const B = [];
  const floatSpot = () => {
    for (let k = 0; k < 200; k++) {
      const a = R() * PI * 2, r = .52 + R() * .6;
      const x = .02 + Math.cos(a) * r * 1.2, z = .05 + Math.sin(a) * r * .7, y = .2 + R() * 1.12;
      if (Math.hypot(x - BX, z - BZ) < .38 && y < 1.15) continue;
      if (x > -.1 && x < .66 && z > -.32 && z < .52 && y < 1.02) continue;
      if (Math.hypot(x - .36, y - 1.04) < .26 && Math.abs(z - GZ) < .3) continue; // lever
      if (z > .5 && y < .7) continue; // keep the front clear
      return V(x, y, z);
    }
    return V(.9, .9, -.3);
  };
  const floorSpot = () => {
    for (let k = 0; k < 200; k++) {
      const x = .02 + (R() * 2 - 1) * 1.05, z = .05 + (R() * 2 - 1) * .75;
      if (Math.abs(x - .015) < .6 && Math.abs(z - .05) < .48) continue;
      return V(x, .011, z);
    }
    return V(.9, .011, .5);
  };
  const bc = new THREE.Color();
  for (let i = 0; i < NB; i++) {
    const onFloor = i % 8 === 2;
    B.push({
      f: onFloor ? floorSpot() : floatSpot(), floor: onFloor,
      e: new THREE.Euler(R() * 6.28, R() * 6.28, R() * 6.28),
      spin: V(R() - .5, R() - .5, R() - .5).multiplyScalar(1.4),
      ph: R() * 6.28, sz: .82 + R() * .4, off: R(),
      scatter: i % 3 === 0,
      sc: V(R() * 2 - 1, R() * 1.7 - .85, R() * 1.8 - 1.1),
      jx: R() * 2 - 1, jz: R() * 2 - 1,
    });
    if (onFloor) B[i].e.set(0, R() * 6.28, 0);
    bc.setHSL(.045 + R() * .02, .5 + R() * .15, .075 + R() * .045);
    beans.setColorAt(i, bc);
  }
  beans.instanceColor.needsUpdate = true;

  /* ------------------------------------------------------------- streams */
  // a falling liquid: a smooth closed stream down -y (length 1, radius 1: aimStream scales it), rounded at both ends,
  // its radius along the way rad(t), and never quite straight: a slow, slight sway (sx, sz in units of its radius)
  const streamOf = (rad, sx, sz, ph) => {
    const pts = [], E = .05;
    for (let k = 60; k >= 0; k--) {
      const t = k / 60, cap = t < E ? Math.sqrt(1 - (1 - t / E) ** 2) : t > 1 - E ? Math.sqrt(1 - (1 - (1 - t) / E) ** 2) : 1;
      pts.push([rad(t) * cap, -t]);
    }
    const g = lathe(pts, 40), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const t = -P.getY(i); P.setX(i, P.getX(i) + sx * Math.sin(t * 5.3 + .6 + ph) * Math.min(1, t * 6)); P.setZ(i, P.getZ(i) + sz * Math.sin(t * 3.9 + 2.1 + ph) * Math.min(1, t * 6)); }
    g.computeVertexNormals();
    const N = g.attributes.normal, n = V();   // the seam has two copies of each vertex: one normal for both, so no line shows
    for (let j = 0; j < pts.length; j++) { const a = j, b = 40 * pts.length + j; n.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
    return g;
  };
  // espresso leaves each spout as wide as its hole and thins fast as it falls, like warm honey; the two are not twins
  const shotGeo = [0, 1].map(k => streamOf(t => (.52 + .48 * Math.exp(-t / .09)) * (1 + .025 * Math.sin(t * 11 + k * 2)), .12, .09, 1.3 + k * 2.4));
  const shots = [0, 1].map(k => { const m = new THREE.Mesh(shotGeo[k], M.shot); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
  // the milk: wide where it leaves the spout, a little thinner as it falls (it speeds up)
  const milkGeo = streamOf(t => (1 - .18 * t) * (1 + .03 * Math.sin(t * 7.1 + 1)), .22, .14, 0);
  const milk = new THREE.Mesh(milkGeo, M.milk); milk.frustumCulled = false; milk.visible = false; scene.add(milk);

  const DOWN = V(0, -1, 0);
  const aimStream = (mesh, from, to, r) => {
    const d = tv.subVectors(to, from); const len = d.length();
    if (len < 1e-4) { mesh.visible = false; return; }
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(DOWN, d.multiplyScalar(1 / len));
    mesh.scale.set(r, len, r); mesh.visible = true;
  };

  /* ------------------------------------------------------------- pose helpers */
  let aspect = innerWidth / innerHeight, MR, PR, CR;
  const eu = new THREE.Euler(0, 0, 0, 'XYZ');
  const resolve = (list, mobile, k) => {
    const out = list.map(p => {
      if (!p) return null;
      const m = mobile && p.m ? p.m : {};
      const q = new THREE.Quaternion().setFromEuler(eu.set(m.rx ?? p.rx, m.ry ?? p.ry, m.rz ?? p.rz));
      return { f: V(...(m.f || p.f)), fx: m.fx ?? p.fx, fy: m.fy ?? p.fy, s: (m.s ?? p.s) * (m.nk ? 1 : k), q };
    });
    for (let i = 0; i < out.length; i++) if (!out[i]) {
      let j = 1; while (!out[i - j] && !out[i + j]) j++;
      out[i] = out[i + j] || out[i - j];
    }
    return out;
  };
  // portrait screens: size the whole machine to the free band between the big word and the copy
  const FIT = [0, 6, 7, 8], fitBoxes = new Map(), fitBox = new THREE.Box3(), PF_TIP = V(.576, .41, .217);
  const machBox = pose => {
    const z0 = lever.rotation.z; lever.rotation.z = -.62;
    mach.quaternion.copy(pose.q); mach.scale.setScalar(1);
    mach.position.copy(pose.f).applyQuaternion(pose.q).negate();
    mach.updateMatrixWorld(true);
    fitBox.makeEmpty();
    mach.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.noFit) fitBox.expandByObject(o, true); });
    fitBox.expandByPoint(PF_TIP.clone().applyMatrix4(mach.matrixWorld));
    lever.rotation.z = z0;
    return fitBox.clone();
  };
  const fitPortrait = () => {
    const b = opts.band && opts.band();
    if (!b || !(b.bottom > b.top)) return;
    const H2 = innerHeight / 2, toW = y => (H2 - y) / H2 * HH;
    const yT = toW(b.top), yB = toW(b.bottom), hW = yT - yB, wW = 2 * HH * aspect * .88, kp = 1.06;
    for (const i of FIT) {
      let bx = fitBoxes.get(i); if (!bx) { bx = machBox(MR[i]); fitBoxes.set(i, bx); }
      const Hb = (bx.max.y - bx.min.y) * kp, Wb = (bx.max.x - bx.min.x) * kp;
      const sz = Math.min(hW / Hb, wW / Wb, 1.6);
      const yc = yB + sz * Hb / 2 + Math.max(0, hW - sz * Hb) * .3;
      MR[i].s = sz;
      MR[i].fy = (yc - sz * (bx.min.y + bx.max.y) / 2) / HH;
      MR[i].fx = -sz * (bx.min.x + bx.max.x) / 2 / (HH * aspect);
    }
  };
  const setAspect = () => {
    const mobile = aspect < 1;
    const k = mobile ? clamp(aspect / .46, 1, 1.4) : clamp(aspect / 1.6, .72, 1);
    MR = resolve(MACH, mobile, k); PR = resolve(PFREE, mobile, k); CR = resolve(CFREE, mobile, k);
    if (mobile) fitPortrait();
    floorMat.uniforms.uY0.value = mobile ? .26 : .18;
    floorMat.uniforms.uY1.value = mobile ? .42 : .45;
  };
  setAspect();

  const cur = { f: V(), fx: 0, fy: 0, s: 1, q: new THREE.Quaternion() };
  const blend = (A, Bp, e, out) => {
    out.f.lerpVectors(A.f, Bp.f, e); out.fx = lerp(A.fx, Bp.fx, e); out.fy = lerp(A.fy, Bp.fy, e);
    out.s = lerp(A.s, Bp.s, e); out.q.slerpQuaternions(A.q, Bp.q, e); return out;
  };
  const tv = V(), tv2 = V(), tv3 = V(), tv4 = V();
  const toWorld = (pose, outP, outQ) => {
    outQ.copy(pose.q);
    tv.copy(pose.f).multiplyScalar(pose.s).applyQuaternion(outQ);
    outP.set(pose.fx * HH * aspect, pose.fy * HH, 0).sub(tv);
    return pose.s;
  };

  /* ------------------------------------------------------------- state */
  const st = { zoom: 0, px: 0, py: 0, needle: 1.2, press: 0, tampT: 0, pour: 0, level: 0, milk: 0, milkT: 0, latte: 0 };
  const qPtr = new THREE.Quaternion(), qSway = new THREE.Quaternion();
  const Y = V(0, 1, 0), Zax = V(0, 0, 1), qSpin = new THREE.Quaternion();
  const mA = new THREE.Matrix4(), pa = V(), qa = new THREE.Quaternion(), sa = V();
  const fp = { f: V(), fx: 0, fy: 0, s: 1, q: new THREE.Quaternion() };
  const pfP = V(), pfQ = new THREE.Quaternion(), cP = V(), cQ = new THREE.Quaternion();
  const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), bp = V(), bpd = V(), bs = V(), be = new THREE.Euler();
  const cA = new THREE.Vector3(), cB = new THREE.Vector3(), rimCol = new THREE.Color();
  const proj = V();
  const screenOf = (p) => { proj.copy(p).project(camera); return { x: (proj.x + 1) / 2 * innerWidth, y: (1 - proj.y) / 2 * innerHeight }; };

  function update(s, time, dt, ptr) {
    const i0 = Math.min(N - 2, Math.max(0, Math.floor(s))), i1 = i0 + 1;
    const t = s - i0, e = ease(clamp((t - .18) / .64));
    const W = i => sstep(0, 1, 1 - Math.abs(s - i) * 1.4);
    const vf = Math.min(1, W(0) + W(6) + W(7) + W(8)), vd = W(1);

    st.px = damp(st.px, ptr.x, 3, dt); st.py = damp(st.py, ptr.y, 3, dt);
    qPtr.setFromEuler(eu.set(st.py * .05, st.px * .12, 0));

    // machine
    blend(MR[i0], MR[i1], e, cur);
    cur.s *= 1 - DIPM[i0] * Math.sin(PI * e);
    st.zoom = BAKE ? 1 - sstep(.02, .2, Math.abs(s - 4)) : damp(st.zoom, Math.abs(s - 4) < .22 ? 1 : 0, .75, dt);
    const zw = st.zoom * W(4);
    cur.s *= 1 + (aspect < 1 ? .14 : .5) * zw; cur.f.y -= .02 * zw; cur.fx -= .02 * zw;
    qSway.setFromAxisAngle(Y, BAKE ? 0 : Math.sin(time * .45) * .04 * vf);
    cur.q.premultiply(qSway).premultiply(qPtr);
    const swap = i0 === 1 && e > .02 && e < .98;
    mach.visible = !swap;
    const ms = toWorld(cur, mach.position, mach.quaternion);
    mach.scale.setScalar(ms);
    mach.updateMatrixWorld(true);

    // colour finish and floor
    M.enamel.color.copy(FIN[i0]).lerp(FIN[i1], e);
    cA.fromArray(FLA[i0]).lerp(cB.fromArray(FLA[i1]), e); floorMat.uniforms.uA.value.copy(cA);
    cA.fromArray(FLB[i0]).lerp(cB.fromArray(FLB[i1]), e); floorMat.uniforms.uB.value.copy(cA);
    floorMat.uniforms.uOp.value = vf;
    blob.material.opacity = .4 * vf; shadowMat.opacity = .26 * vf;
    floor.visible = blob.visible = shadowPlane.visible = vf > .002;
    rimCol.copy(BG[i0]).lerp(BG[i1], e); rim.color.copy(rimCol); hemi.groundColor.copy(rimCol).multiplyScalar(.5);

    // portafilter: free pose or locked in the group head
    blend(PR[i0], PR[i1], e, fp);
    if (i0 === 0) { const u = 1 - e; fp.fx -= .62 * u; fp.fy += .1 * u; fp.s *= 1 - .62 * u; fp.q.multiply(qSpin.setFromAxisAngle(Y, 2.7 * u)); }
    if (!BAKE) fp.fy += Math.sin(time * 1.1) * .012;
    fp.q.premultiply(qPtr);
    const pfs = toWorld(fp, pfP, pfQ);
    mA.multiplyMatrices(mach.matrixWorld, PF_LOCAL); mA.decompose(pa, qa, sa);
    const ap = i0 === 0 ? 1 - sstep(.04, .5, e) : i0 === 2 ? sstep(.45, 1, e) : lerp(PF_ATTACH[i0], PF_ATTACH[i1], e);
    pf.position.lerpVectors(pfP, pa, ap); pf.quaternion.slerpQuaternions(pfQ, qa, ap); pf.scale.setScalar(lerp(pfs, sa.x, ap));
    pf.updateMatrixWorld(true);

    // tamper: hovers, then presses with a small twist
    if (BAKE) st.press = sstep(1.8, 1.96, s) * (1 - sstep(2.04, 2.2, s));
    else {
      const tampOn = Math.abs(s - 2) < .2;
      st.tampT = tampOn ? st.tampT + dt : 0;
      st.press = damp(st.press, st.tampT > .5 ? 1 : 0, 5, dt);
    }
    const lift = lerp(LIFT[i0], LIFT[i1], e);
    tamper.position.y = lift < .12 ? lerp(lift, -.006, st.press) : lift;
    tamper.rotation.y = st.press * .9;
    tamper.visible = lift < 2.4;

    // cup: on the drip tray, or lifted for the top-down macchiato view
    blend(CR[i0], CR[i1], e, fp); fp.s *= 1 - DIPC[i0] * Math.sin(PI * e); fp.q.premultiply(qPtr);
    const cs = toWorld(fp, cP, cQ);
    mA.multiplyMatrices(mach.matrixWorld, CUP_LOCAL); mA.decompose(pa, qa, sa);
    const ac = i0 === 4 ? 1 - sstep(.03, .42, e) : i0 === 5 ? sstep(.5, 1, e) : lerp(CUP_ATTACH[i0], CUP_ATTACH[i1], e);
    cup.position.lerpVectors(cP, pa, ac); cup.quaternion.slerpQuaternions(cQ, qa, ac); cup.scale.setScalar(lerp(cs, sa.x, ac));
    cup.visible = !swap;

    // gauge needle climbs to 9 bar in the pressure scene
    const hot = s > 2.6 && s < 4.6;
    if (BAKE) st.needle = s < 3.6 ? lerp(1.2, 9, sstep(2.6, 2.97, s)) : lerp(9, 1.2, sstep(4.5, 4.85, s));
    else st.needle = damp(st.needle, hot ? 9 : 1.2, hot ? 1.8 : 3, dt);
    const nv = st.needle + (hot && !BAKE ? Math.sin(time * 13) * .05 + Math.sin(time * 7.3) * .05 : 0);
    needle.rotation.z = -(225 + 22.5 * nv) * PI / 180;
    // lever dips while moving from pressure to the pull
    lever.rotation.z = -.62 - .95 * (i0 === 3 ? Math.sin(PI * e) : 0);

    // espresso pour and cup level
    let pGrow = 0, pStop = 0;
    if (BAKE) {
      pGrow = sstep(3.84, 3.93, s); pStop = sstep(4.05, 4.16, s);
      st.pour = pGrow * (1 - pStop);
      st.level = .62 * sstep(3.88, 4, s) + .38 * sstep(4, 4.2, s);
    } else {
      const pullOn = Math.abs(s - 4) < .22;
      st.pour = damp(st.pour, pullOn ? 1 : 0, pullOn ? 2.2 : 5, dt);
      if (s < 3.5) st.level = damp(st.level, 0, 4, dt);
      else if (s < 4.55) { if (st.pour > .6) st.level = Math.min(1, st.level + dt * .32); }
      else st.level = damp(st.level, 1, 3, dt);
    }
    const ly = lerp(.024, .1, st.level);
    surf.position.y = ly; surf.scale.setScalar(innerR(ly) - .0008); surf.visible = st.level > .02;

    // milk and latte art
    let mGrow = 0, mStop = 0;
    if (BAKE) {
      mGrow = sstep(4.84, 4.9, s); mStop = sstep(5, 5.14, s);
      st.milk = mGrow * (1 - mStop); st.latte = sstep(4.86, 5, s);
    } else {
      const macOn = Math.abs(s - 5) < .22;
      st.milkT = macOn ? st.milkT + dt : 0;
      const pouring = macOn && st.milkT > .35 && st.milkT < 2.9;
      st.milk = damp(st.milk, pouring ? 1 : 0, 5, dt);
      if (s < 4.5) st.latte = damp(st.latte, 0, 6, dt);
      else if (s > 5.5) st.latte = damp(st.latte, 1, 4, dt);
      else if (pouring) st.latte = Math.min(1, st.latte + dt * .55);
    }
    M.latte.opacity = clamp(st.latte * 1.6);
    latte.position.y = ly + .0006;
    latte.scale.setScalar((innerR(ly) - .0008) * lerp(.35, 1, ease(clamp(st.latte))));
    latte.visible = st.latte > .01 && surf.visible;

    const jIn = W(5);
    jug.position.set(.145 + (1 - jIn) * .5, .14 + (1 - jIn) * .22, -.044);   // low over the cup, as a barista pours latte art
    jug.rotation.set(JUG_R.x, JUG_R.y, JUG_R.z + (1 - jIn) * .4);
    jug.scale.setScalar(.7);
    jug.visible = jIn > .01;
    cup.updateMatrixWorld(true);

    // streams
    const shotOk = ap > .98 && ac > .98 && (BAKE ? pGrow > .02 && pStop < .98 : st.pour > .02);
    for (let k = 0; k < 2; k++) {
      if (!shotOk) { shots[k].visible = false; continue; }
      const from = pf.localToWorld(tv2.set(k ? .02 : -.02, -.111, 0));   // just inside the spout, so it comes out of it with no gap
      const to = cup.localToWorld(tv3.set(k ? .016 : -.016, ly, 0));
      to.add(tv.subVectors(to, from).multiplyScalar(.06));   // a little past the coffee: its end is under the surface
      if (BAKE) { tv4.lerpVectors(from, to, pStop); to.lerpVectors(from, to, pGrow); aimStream(shots[k], tv4, to, .0056 * pf.scale.x); }
      else { to.lerpVectors(from, to, st.pour); aimStream(shots[k], from, to, .0056 * pf.scale.x * (1 + Math.sin(time * 23 + k * 2) * .06)); }
    }
    lipFlow.visible = jug.visible && (BAKE ? mGrow > .02 && mStop < .02 : st.milk > .3);
    if ((BAKE ? mGrow > .02 && mStop < .98 : st.milk > .02) && jug.visible) {
      const from = jug.localToWorld(tv2.copy(lipEnd));   // the end of the milk running over the spout
      // it falls almost straight down, carried a little forward by the pour
      cup.worldToLocal(tv3.copy(from)); tv3.x -= .011; tv3.z += .001; tv3.y = ly;
      const to = cup.localToWorld(tv3);
      to.add(tv.subVectors(to, from).multiplyScalar(.08));   // a little past the coffee, so its end is under the surface
      if (BAKE) { tv4.lerpVectors(from, to, mStop); to.lerpVectors(from, to, mGrow); aimStream(milk, tv4, to, MILK_R * cup.scale.x); }
      else { to.lerpVectors(from, to, st.milk); aimStream(milk, from, to, MILK_R * cup.scale.x * (1 + Math.sin(time * 19) * .04)); }
    } else milk.visible = false;

    // beans: float around the machine, or rain into the basket in the dose scene
    const k = vd / (vf + vd + 1e-6), vis = clamp(vf + vd);
    const hw = HH * aspect;
    for (let i = 0; i < NB; i++) {
      const b = B[i];
      bp.copy(b.f); if (!b.floor) bp.y += Math.sin(time * .9 + b.ph) * .025;
      bp.applyMatrix4(mach.matrixWorld);
      const sF = (i % 2 === 0 ? .068 : 0) * b.sz * ms;
      let sD, fade = 1;
      if (b.scatter) {
        bpd.set(b.sc.x * hw, b.sc.y * HH + Math.sin(time * .6 + b.ph) * .06, b.sc.z);
        sD = .14 * b.sz;
      } else {
        const u = (time / 1.9 + b.off) % 1;
        const sc = pf.scale.x;
        tv2.set(b.jx * .45, 2.5 + b.jz * .35, b.jz * .3).add(pf.position);
        tv3.set(b.jx * .03 * sc, 0, b.jz * .03 * sc).add(pf.position);
        bpd.lerpVectors(tv2, tv3, u * u);
        sD = .042 * b.sz * sc * .78;
        fade = 1 - sstep(.86, 1, u);
      }
      bp.lerp(bpd, k);
      const size = lerp(sF, sD, k) * vis * lerp(1, fade, k);
      if (b.floor) be.copy(b.e);
      else be.set(b.e.x + time * b.spin.x, b.e.y + time * b.spin.y, b.e.z + time * b.spin.z);
      bq.setFromEuler(be);
      bm.compose(bp, bq, bs.setScalar(Math.max(size, 1e-5)));
      beans.setMatrixAt(i, bm);
    }
    beans.instanceMatrix.needsUpdate = true;

    return { pf: screenOf(pf.position), cup: screenOf(cup.position) };
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    floorMat.uniforms.uRes.value.set(w * pr, h * pr);
    setAspect();
  }
  resize(innerWidth, innerHeight);

  // compile everything once so the first scroll does not stutter
  renderer.compile(scene, camera);

  await envReady;
  renderer.compile(scene, camera);
  return {
    update, resize, render: () => renderer.render(scene, camera),
    bake: BAKE ? { scene, camera, mach, pf, cup, beans, bars, M, HH, aspect: () => aspect, FLA, FLB } : null,
  };
}
