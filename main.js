// Valle Grande: bucle principal, jugador en primera persona, armas, HUD
import * as THREE from 'three';
import { createWorld, HALF, CH, NCH, SIZE } from './world.js';
import { createTextures, signTexture } from './textures.js';
import * as G from './geo.js';
import { Body } from './body.js';
import { ITEMS, ITEM_ORDER, IDLE_U, buildItemModel, useEvents, evalUse } from './items.js';
import { ICONS } from './icons.js';
import { Horse } from './horses.js';
import { Animal, Lobizon } from './animals.js';
import { Person, Foe, makeLook, makeFoeLook } from './people.js';
import { HUNT, LOOT, MATS } from './species.js';
import { clamp, lerp, damp, smoothstep, mulberry32 } from './util.js';

const $ = (id) => document.getElementById(id);
const ui = {
  app: $('app'), loading: $('loading'), bar: $('barfill'), loadlbl: $('loadlbl'), start: $('start'), startbtn: $('startbtn'),
  pause: $('pause'), prompt: $('prompt'), compass: $('compass'), place: $('place'), stance: $('stance'), ammo: $('ammo'), wname: $('wname'),
  mini: $('mini'), bigmap: $('bigmap'), help: $('help'), hint: $('hint'), crosshair: $('cross'), err: $('err'), hit: $('hitflash'), vitals: $('vitals'), hotbar: $('hotbar'),
};
const setProgress = (p, label) => { ui.bar.style.width = Math.round(p * 100) + '%'; if (label) ui.loadlbl.textContent = label; };
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

// ------------------------------------------------------------------ ajustes del jugador
const QNAMES = ['baja', 'media', 'alta'];
const settings = { sens: 1, quality: 2, vol: 70 };
try {
  const saved = JSON.parse(localStorage.getItem('valleGrande.settings') || 'null');
  if (saved && typeof saved === 'object') Object.assign(settings, saved);
} catch (e) { /* sin almacenamiento */ }
settings.sens = clamp(Number(settings.sens) || 1, 0.3, 2.5);
settings.quality = [0, 1, 2].includes(Number(settings.quality)) ? Number(settings.quality) : 2;
settings.vol = clamp(Number.isFinite(Number(settings.vol)) ? Number(settings.vol) : 70, 0, 100);
function saveSettings() { try { localStorage.setItem('valleGrande.settings', JSON.stringify(settings)); } catch (e) { /* nada */ } }

let renderer, scene, camera, W, T, M, inst, body, terrainMat, grass, sky, water, clouds, sun, hemi, lampLight, flashLight, housesBatch;
let quality = settings.quality;
const timeU = { value: 0 };

// ------------------------------------------------------------------ armas
// `where`: dónde aparece (las tres armas nuevas son únicas: una sola unidad en todo el valle).
// `zoom`: grados que cierra el FOV al apuntar. `adsDist`: distancia base del agarre a la cámara al apuntar (ver adsFor).
const WEAPONS = {
  pistol: {
    name: 'Pistola 9 mm', scale: 0.06, basis: [0, 1, 0, 0, 0, 1, 1, 0, 0], gripRaw: [2.35, -0.88, -0.55], muzzleRaw: [-0.87, -0.88, 0.95], handLRaw: [2.1, -0.88, -1.0],
    mag: 15, reserve: 45, rate: 0.17, auto: false, anchor: [0.15, -0.21, -0.46], kick: 0.035, reload: 1.5, pitchKick: 0.014, spread: 0.004,
    adsDist: 0.40, dmg: 24, zoom: 12, flash: 0.28, shot: 'pistol', twoHands: false, where: 'Casas del cazador de cada pueblo',
  },
  rifle: {
    name: 'Winchester', scale: 0.21, basis: [0, -1, 0, 0, 0, 1, -1, 0, 0], gripRaw: [-0.6, 0, -0.17], muzzleRaw: [3.09, 0, 0.1], handLRaw: [0.95, 0, -0.12],
    mag: 10, reserve: 30, rate: 0.7, auto: false, anchor: [0.15, -0.26, -0.5], kick: 0.06, reload: 2.4, pitchKick: 0.03, spread: 0.002,
    adsDist: 0.42, dmg: 75, zoom: 26, flash: 0.4, shot: 'rifle', twoHands: true, lever: true, where: 'Casas del cazador de cada pueblo',
  },
  revolver: {
    name: 'Revólver .38 Special', short: 'Revólver .38', scale: 0.0011, basis: [0, 0, 1, -1, 0, 0, 0, -1, 0], gripRaw: [48, -55, 0], muzzleRaw: [-19.7, 136.2, 0], handLRaw: null,
    mag: 6, reserve: 24, rate: 0.34, auto: false, anchor: [0.15, -0.215, -0.46], kick: 0.055, reload: 2.0, pitchKick: 0.028, spread: 0.0035,
    adsDist: 0.40, dmg: 48, zoom: 18, flash: 0.32, shot: 'revolver', twoHands: false, where: 'Entre las ruinas de un viejo fortín de piedra (única)',
  },
  shotgun: {
    name: 'Escopeta', short: 'Escopeta', scale: 0.34, basis: [1, 0, 0, 0, 1, 0, 0, 0, 1], gripRaw: [0, -0.05, 0.30], muzzleRaw: [0, 0.19, -2.264], handLRaw: [0, 0.07, -0.82],
    mag: 4, reserve: 16, rate: 0.95, auto: false, anchor: [0.14, -0.255, -0.42], kick: 0.11, reload: 2.7, pitchKick: 0.06, spread: 0.022,
    adsDist: 0.42, dmg: 14, pellets: 8, zoom: 20, flash: 0.5, shot: 'shotgun', twoHands: true, lever: true, where: 'Dentro de la cabaña de un leñador en el monte (única)',
  },
  highpower: {
    name: 'Pistola de alta potencia', short: 'Alta potencia', scale: 1.0, basis: [1, 0, 0, 0, 1, 0, 0, 0, 1], gripRaw: [0, -0.040, 0.050], muzzleRaw: [0, 0.0625, -0.154], handLRaw: null,
    mag: 13, reserve: 39, rate: 0.15, auto: true, anchor: [0.15, -0.20, -0.44], kick: 0.04, reload: 1.7, pitchKick: 0.017, spread: 0.005,
    adsDist: 0.40, dmg: 30, zoom: 15, flash: 0.3, shot: 'highpower', twoHands: false, where: 'Al pie de una torre de vigilancia sobre una loma (única)',
  },
  pm9: {
    name: 'Pistola semiautomática 9 mm', short: 'Semiauto 9 mm', scale: 0.08, basis: [0, 0, -1, 0, 1, 0, 1, 0, 0], gripRaw: [0.8, -0.15, 0], muzzleRaw: [-1.2, 0.62, 0], handLRaw: null,
    mag: 12, reserve: 48, rate: 0.16, auto: false, anchor: [0.15, -0.21, -0.46], kick: 0.035, reload: 1.6, pitchKick: 0.015, spread: 0.004,
    adsDist: 0.40, dmg: 26, zoom: 12, flash: 0.28, shot: 'pistol', twoHands: false, where: 'Dentro de un refugio de cazadores escondido en el bosque (única)',
  },
  ar77: {
    name: 'Fusil de asalto AR-77 A3', short: 'AR-77 A3', scale: 0.9, basis: [-1, 0, 0, 0, 1, 0, 0, 0, -1], gripRaw: [0, -0.07, -0.03], muzzleRaw: [0, 0.04, 0.594], handLRaw: [0, -0.03, 0.22],
    mag: 30, reserve: 90, rate: 0.09, auto: true, anchor: [0.15, -0.25, -0.5], kick: 0.022, reload: 2.3, pitchKick: 0.012, spread: 0.007,
    adsDist: 0.42, dmg: 21, zoom: 16, flash: 0.36, shot: 'rifle', twoHands: true, where: 'Búnker militar en lo alto de las montañas (única, automática)',
  },
  axe: {
    name: 'Hacha de leñador', short: 'Hacha', melee: true, axe: true, scale: 0.085, basis: [0, 0, -1, -0.819, 0.574, 0, 0.574, 0.819, 0], gripRaw: [2.2, 0.1, 0], muzzleRaw: [-4.3, -0.4, 0], handLRaw: null,
    mag: 0, reserve: 0, rate: 0.62, auto: false, anchor: [0.2, -0.24, -0.44], kick: 0, reload: 1, pitchKick: 0, spread: 0,
    adsDist: 0.4, dmg: 20, reach: 2.0, zoom: 0, flash: 0, shot: 'pistol', twoHands: false, where: 'Clavada en la pared de una casa de Villa Real (única)',
  },
  kn_makeshift: {
    name: 'Cuchillo improvisado', short: 'Cuchillo improv.', melee: true, scale: 0.00072, basis: [0, 0, 1, -1, 0, 0, 0, -1, 0], gripRaw: [-4, -40, 0], muzzleRaw: [-4, 280, 0], handLRaw: null,
    mag: 0, reserve: 0, rate: 0.45, auto: false, anchor: [0.17, -0.2, -0.42], kick: 0, reload: 1, pitchKick: 0, spread: 0,
    adsDist: 0.4, dmg: 14, reach: 1.7, zoom: 0, flash: 0, shot: 'pistol', twoHands: false, skinTime: 2.8, yieldK: 0.7, trophy: false, where: 'Escondido en un campamento abandonado del bosque (único)',
  },
  kn_hunting: {
    name: 'Cuchillo de caza', short: 'Cuchillo de caza', melee: true, scale: 0.0118, basis: [0, 1, 0, 0, 0, -1, -1, 0, 0], gripRaw: [-5, 0.3, 3.6], muzzleRaw: [11.7, 0.3, 3.6], handLRaw: null,
    mag: 0, reserve: 0, rate: 0.4, auto: false, anchor: [0.17, -0.2, -0.42], kick: 0, reload: 1, pitchKick: 0, spread: 0,
    adsDist: 0.4, dmg: 22, reach: 1.8, zoom: 0, flash: 0, shot: 'pistol', twoHands: false, skinTime: 1.9, yieldK: 1, trophy: true, where: 'En lo alto de una torre de vigilancia (único)',
  },
  kn_combat: {
    name: 'Cuchillo de combate', short: 'Cuchillo combate', melee: true, scale: 0.13, basis: [0, 0, 1, -1, 0, 0, 0, -1, 0], gripRaw: [0, -0.6, 0], muzzleRaw: [0, 1, 0], handLRaw: null,
    mag: 0, reserve: 0, rate: 0.34, auto: false, anchor: [0.17, -0.2, -0.42], kick: 0, reload: 1, pitchKick: 0, spread: 0,
    adsDist: 0.4, dmg: 32, reach: 1.9, zoom: 0, flash: 0, shot: 'pistol', twoHands: false, skinTime: 1.2, yieldK: 1.35, trophy: true, where: 'Búnker militar abandonado en la nieve (único)',
  },
};
const KNIVES = ['kn_combat', 'kn_hunting', 'kn_makeshift'];   // de mejor a peor
const mats = {};
const bestKnife = () => KNIVES.find((k) => inv[k]) || null;
const WEAPON_ORDER = ['pistol', 'rifle', 'revolver', 'shotgun', 'highpower', 'pm9', 'ar77', 'axe', 'kn_makeshift', 'kn_hunting', 'kn_combat'];
const models = {};
const inv = { pistol: null, rifle: null, revolver: null, shotgun: null, highpower: null, pm9: null, ar77: null, axe: null, kn_makeshift: null, kn_hunting: null, kn_combat: null };
let cur = null; // arma equipada
let aimHeld = false, aimK = 0; // apuntar (clic derecho): mantenido / mezcla 0..1
const vm = new THREE.Group(); // visor del arma, hijo de la cámara
// ADS-BEGIN
// Apuntar (clic derecho). La pose se calcula con la caja real de cada modelo en vez de números fijos por arma:
//  · la mira queda en la línea de visión (el borde superior del arma, a la altura del ojo) y centrada;
//  · al cerrar el FOV todo se agranda, y las manos (cajas de ~8 cm) acababan tapando la pantalla. Por eso el
//    arma y las manos se achican en la misma proporción (ads.s) y se alejan apenas.
function adsFor(w, ud) {
  if (!ud.adsPose) {
    const bb = ud.bb;
    const k = Math.tan((78 / 2) * Math.PI / 180) / Math.tan(((78 - (w.zoom || 0)) / 2) * Math.PI / 180); // magnificación del zoom
    const sc = Math.pow(k, -0.8);
    const drop = 0.006;
    let z = -(w.adsDist || 0.4);
    z = Math.min(z, -(bb.max.z * sc + 0.14)); // la parte trasera (culata, martillo) no puede entrar en el plano cercano
    ud.adsPose = { x: -((bb.min.x + bb.max.x) / 2) * sc, y: -(bb.max.y * sc + drop), z, s: sc };
  }
  return ud.adsPose;
}
// ADS-END

const weaponHolders = {};
const hq = new THREE.Quaternion();
const QRX90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const QRZ90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
let flashMesh = null;

function basisQuat(b) {
  const m = new THREE.Matrix4().set(b[0], b[1], b[2], 0, b[3], b[4], b[5], 0, b[6], b[7], b[8], 0, 0, 0, 0, 1);
  return { q: new THREE.Quaternion().setFromRotationMatrix(m), m };
}

function fallbackModel(name) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.5, metalness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 });
  if (name === 'pistol') {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.2), mat); a.position.set(0, 0.04, -0.08);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), mat); b.position.set(0, -0.02, 0.0); b.rotation.x = 0.2;
    g.add(a, b);
  } else {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.8), mat); a.position.set(0, 0.03, -0.35);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.35), wood); b.position.set(0, -0.02, 0.28);
    g.add(a, b);
  }
  return g;
}

function prepareWeapon(name, scene3) {
  const w = WEAPONS[name];
  const { q, m } = basisQuat(w.basis);
  const inner = scene3.clone(true);
  // el GLB trae matrices de nodo (p. ej. escala x100): se anulan para trabajar en el espacio crudo de los vértices
  inner.traverse((o) => { if (o !== inner && !o.isMesh) { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); o.updateMatrix(); } });
  inner.quaternion.copy(q);
  inner.scale.setScalar(w.scale);
  const gp = new THREE.Vector3(...w.gripRaw).applyMatrix4(m).multiplyScalar(w.scale);
  inner.position.copy(gp).negate();
  const holder = new THREE.Group();
  holder.add(inner);
  const rel = (raw) => new THREE.Vector3(raw[0] - w.gripRaw[0], raw[1] - w.gripRaw[1], raw[2] - w.gripRaw[2]).applyMatrix4(m).multiplyScalar(w.scale);
  // caja del arma en el espacio del soporte (para apoyarla bien sobre una mesa)
  inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(inner);
  holder.userData = { muzzle: rel(w.muzzleRaw), gripL: w.handLRaw ? rel(w.handLRaw) : null, bb };
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return holder;
}

async function loadWeapons() {
  let GLTFLoader = null, RoomEnvironment = null;
  try { ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')); } catch (e) { console.warn('GLTFLoader no disponible', e); }
  try { ({ RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js')); } catch (e) { console.warn('RoomEnvironment no disponible', e); }
  let envTex = null;
  try {
    if (RoomEnvironment) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; }
  } catch (e) { console.warn('env', e); }
  let data = null;
  try {
    if (window.__WEAPONS) data = window.__WEAPONS;
    else if (GLTFLoader) { const res = await fetch('weapons.json'); data = await res.json(); }
  } catch (e) { console.warn('weapons.json', e); }
  for (const name of Object.keys(WEAPONS)) {
    let sc = null;
    try {
      if (data) {
        const imgs = {};
        await Promise.all(Object.entries(data.textures).filter(([k]) => k.startsWith(name)).map(([k, uri]) => new Promise((r) => { const im = new Image(); im.onload = r; im.onerror = r; im.src = uri; imgs[k] = im; })));
        const loader = new GLTFLoader();
        const bin = Uint8Array.from(atob(data[name].glb), (c) => c.charCodeAt(0));
        const gltf = await new Promise((res, rej) => loader.parse(bin.buffer, '', res, rej));
        const cache = {};
        const tex = (k, srgb) => {
          const id = k + srgb;
          if (!cache[id]) {
            const t = new THREE.Texture(imgs[k]);
            t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            t.needsUpdate = true; cache[id] = t;
          }
          return cache[id];
        };
        gltf.scene.traverse((o) => {
          if (!o.isMesh) return;
          const mat = o.material, mp = data[name].materials[mat.name];
          if (mp) {
            if (mp.map && imgs[mp.map]) mat.map = tex(mp.map, true);
            if (mp.mr && imgs[mp.mr]) { mat.roughnessMap = tex(mp.mr, false); mat.metalnessMap = tex(mp.mr, false); }
            if (mp.normal && imgs[mp.normal]) mat.normalMap = tex(mp.normal, false);
          }
          if (envTex) { mat.envMap = envTex; mat.envMapIntensity = 1.0; }
          mat.side = THREE.FrontSide;
          mat.needsUpdate = true;
        });
        sc = gltf.scene;
      }
    } catch (e) { console.warn('arma', name, e); }
    models[name] = prepareWeapon(name, sc || fallbackModel(name));
  }
}

// ------------------------------------------------------------------ audio
let actx = null, master = null, noiseBuf = null;
function initAudio() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = (settings.vol / 100) * 0.8; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 1.5, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // viento ambiente
    const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const g = actx.createGain(); g.gain.value = 0.05;
    const lfo = actx.createOscillator(); lfo.frequency.value = 0.12;
    const lg = actx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(g.gain); src.connect(lp); lp.connect(g); g.connect(master); src.start(); lfo.start();
  } catch (e) { actx = null; }
}
function noiseBurst(dur, freq, q, gain, type = 'lowpass', when = 0) {
  if (!actx) return;
  const t = actx.currentTime + when;
  const s = actx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5, dur + 0.05);
}
function tone(f0, f1, dur, gain, type = 'sine') {
  if (!actx) return;
  const t = actx.currentTime;
  const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  shot: (kind) => {
    if (kind === 'shotgun') { noiseBurst(0.75, 1100, 0.5, 1.0); noiseBurst(0.95, 320, 0.7, 0.38, 'lowpass', 0.04); tone(95, 32, 0.4, 1.0); }
    else if (kind === 'revolver') { noiseBurst(0.42, 2100, 0.7, 0.95); tone(140, 45, 0.28, 0.85); noiseBurst(0.8, 450, 0.5, 0.16, 'lowpass', 0.05); }
    else if (kind === 'rifle') { noiseBurst(0.5, 1800, 0.6, 0.9); tone(120, 40, 0.25, 0.8); noiseBurst(0.9, 500, 0.5, 0.18, 'lowpass', 0.05); }
    else if (kind === 'highpower') { noiseBurst(0.28, 3200, 0.55, 0.98); tone(200, 46, 0.18, 0.85); noiseBurst(0.75, 460, 0.5, 0.16, 'lowpass', 0.04); }
    else { noiseBurst(0.3, 2600, 0.6, 0.85); tone(160, 42, 0.22, 0.78); noiseBurst(0.7, 480, 0.5, 0.14, 'lowpass', 0.05); }
  },
  step: (v, surf) => noiseBurst(0.09, surf === 'floor' ? 900 : 520, 1.2, 0.18 * v),
  door: () => { tone(140, 90, 0.35, 0.12, 'sawtooth'); noiseBurst(0.25, 300, 0.8, 0.12); },
  click: () => tone(1800, 1200, 0.04, 0.15, 'square'),
  pick: () => { tone(520, 780, 0.12, 0.15, 'triangle'); },
  reload: () => { noiseBurst(0.06, 2400, 2, 0.2); noiseBurst(0.07, 1800, 2, 0.2, 'bandpass', 0.5); },
  bite: () => { noiseBurst(0.05, 3200, 1.5, 0.35, 'bandpass'); noiseBurst(0.09, 1400, 1, 0.25, 'lowpass', 0.03); },
  gulp: () => { tone(260, 130, 0.14, 0.16, 'sine'); noiseBurst(0.1, 900, 2, 0.06, 'bandpass'); },
  pop: () => { tone(1500, 700, 0.07, 0.14, 'square'); noiseBurst(0.18, 4200, 1, 0.12, 'highpass', 0.04); },
  rustle: () => { noiseBurst(0.16, 5200, 0.7, 0.14, 'highpass'); noiseBurst(0.12, 3000, 0.8, 0.08, 'bandpass', 0.07); },
  zip: () => { noiseBurst(0.22, 3600, 3, 0.16, 'bandpass'); tone(900, 1500, 0.1, 0.04, 'triangle'); },
  whoosh: () => noiseBurst(0.14, 700, 0.8, 0.22, 'bandpass'),
  thud: () => { tone(110, 45, 0.14, 0.4, 'sine'); noiseBurst(0.09, 420, 0.8, 0.3); },
  heal: () => { tone(520, 880, 0.28, 0.09, 'triangle'); tone(780, 1170, 0.3, 0.05, 'sine'); },
  hurt: () => { tone(160, 70, 0.22, 0.35, 'sawtooth'); noiseBurst(0.12, 500, 0.8, 0.25); },
  lever: () => { noiseBurst(0.08, 1500, 2, 0.2); noiseBurst(0.08, 2000, 2, 0.2, 'bandpass', 0.18); },
  glass: () => {
    noiseBurst(0.2, 5200, 0.8, 0.5, 'highpass');
    noiseBurst(0.36, 2600, 1.1, 0.24, 'bandpass', 0.03);
    for (let i = 0; i < 5; i++) noiseBurst(0.045, 3600 + i * 900, 4, 0.16, 'bandpass', 0.06 + i * 0.04 + Math.random() * 0.02);
    tone(2300, 900, 0.13, 0.09, 'triangle');
  },
  scream: () => {
    tone(650, 1900, 0.9, 0.55, 'sawtooth'); tone(1250, 2700, 0.85, 0.35, 'square'); tone(90, 38, 0.9, 0.95, 'sawtooth');
    noiseBurst(1.1, 3400, 0.6, 0.9, 'highpass'); noiseBurst(0.6, 220, 0.5, 0.9, 'lowpass');
  },
  howl: () => { tone(280, 640, 1.5, 0.28, 'sine'); tone(300, 660, 1.5, 0.12, 'triangle'); setTimeout(() => { tone(640, 330, 1.9, 0.24, 'sine'); }, 1400); },
  growl: () => { tone(78, 52, 0.7, 0.4, 'sawtooth'); noiseBurst(0.6, 380, 1.2, 0.3, 'lowpass'); },
  glassStep: () => { for (let i = 0; i < 3; i++) noiseBurst(0.04, 4200 + i * 700, 5, 0.09, 'bandpass', i * 0.03); },
};

// ------------------------------------------------------------------ estado del jugador
const keys = {};
const P = {
  x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, stance: 'stand', grounded: true, sprint: false,
  dive: -1, diveVx: 0, diveVz: 0, pitchKick: 0, roll: 0, started: false,
  hp: 70, food: 62, energy: 100, buff: 0, sprintLock: false, dead: false, money: 0,
};
const R = { radius: 0.32 };
let locked = false, dragLook = false, paused = false, mouseDX = 0, mouseDY = 0, fireHeld = false;
let bigMapOpen = false, escExitAt = 0;
const doors = [];
const pickups = [];
const winList = []; // ventanas rompibles
const shards = []; // fragmentos de vidrio activos
const invItems = { apple: 1, bread: 0, beans: 0, bandage: 1, medkit: 0, energy: 1, choco: 0, meat: 0 };
const itemVM = {};
let bandMesh = null;
let heldItem = null, prevWeapon = null;
const WHEEL_PAGES = ['Armas', 'Alimentos y curación'];
const wheel = { open: false, page: 0, idx: 0, vx: 0, vy: 0, entries: [], el: null, nodes: [], center: null };
let act = null; // acción en curso: use | reach | punch | bash
let punchSide = 1, punchCd = 0;
const QRX90b = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const _eu = new THREE.Euler(0, 0, 0, 'YXZ');
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();

// ------------------------------------------------------------------ terreno por chunks
const terrain = { chunks: new Map() };
function updateTerrain(px, pz, budget) {
  const cx0 = Math.floor((px + HALF) / CH), cz0 = Math.floor((pz + HALF) / CH);
  const R2 = 8, wanted = [];
  for (let dz = -R2; dz <= R2; dz++) for (let dx = -R2; dx <= R2; dx++) {
    const cx = cx0 + dx, cz = cz0 + dz;
    if (cx < 0 || cz < 0 || cx >= NCH || cz >= NCH) continue;
    const mx = -HALF + (cx + 0.5) * CH, mz = -HALF + (cz + 0.5) * CH;
    const d = Math.hypot(mx - px, mz - pz);
    if (d > 800) continue;
    const key = cz * NCH + cx, ex = terrain.chunks.get(key);
    let lod = d < 170 ? 0 : d < 400 ? 1 : 2;
    if (ex) { // histéresis
      if (ex.lod === 0 && d < 200) lod = 0;
      else if (ex.lod === 1 && d > 140 && d < 440) lod = 1;
      else if (ex.lod === 2 && d > 360) lod = 2;
      if (ex.lod === lod) continue;
    }
    wanted.push({ cx, cz, key, lod, d });
  }
  wanted.sort((a, b) => a.d - b.d);
  let n = 0;
  for (const w of wanted) {
    if (n >= budget) break;
    const geo = G.buildTerrainGeometry(W, w.cx, w.cz, w.lod);
    const ex = terrain.chunks.get(w.key);
    if (ex) { ex.mesh.geometry.dispose(); ex.mesh.geometry = geo; ex.lod = w.lod; }
    else {
      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      terrain.chunks.set(w.key, { mesh, lod: w.lod });
    }
    n++;
  }
  // descartar lejanos
  for (const [k, c] of terrain.chunks) {
    const cx = k % NCH, cz = Math.floor(k / NCH);
    const d = Math.hypot(-HALF + (cx + 0.5) * CH - px, -HALF + (cz + 0.5) * CH - pz);
    if (d > 880) { scene.remove(c.mesh); c.mesh.geometry.dispose(); terrain.chunks.delete(k); }
  }
  return wanted.length - n;
}

// ------------------------------------------------------------------ mapa
let mapCanvas = null;
function buildMapImage() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const hs = new Float32Array((S + 2) * (S + 2));
  const step = SIZE / S;
  for (let j = 0; j < S + 2; j++) for (let i = 0; i < S + 2; i++) hs[j * (S + 2) + i] = W.heightAt(-HALF + (i - 1 + 0.5) * step, -HALF + (j - 1 + 0.5) * step);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const h = hs[(j + 1) * (S + 2) + i + 1];
    const dx = hs[(j + 1) * (S + 2) + i + 2] - hs[(j + 1) * (S + 2) + i], dz = hs[(j + 2) * (S + 2) + i + 1] - hs[j * (S + 2) + i + 1];
    const shade = clamp(1 + (-dx * 0.5 + -dz * 0.5) * 0.08, 0.6, 1.4);
    let r, gg, b;
    if (h < 0) { const k = clamp(1 + h / 25, 0.35, 1); r = 40 * k; gg = 100 * k; b = 150 * k; }
    else if (h < 1.6) { r = 196; gg = 182; b = 140; }
    else {
      const f = smoothstep(2, 80, h), fo = W.forestDensity(-HALF + i * step, -HALF + j * step, h);
      r = lerp(112, 150, f) * (1 - fo * 0.3); gg = lerp(148, 140, f) * (1 - fo * 0.18); b = lerp(84, 120, f) * (1 - fo * 0.3);
      if (h > 70) { const s = smoothstep(70, 110, h); r = lerp(r, 205, s); gg = lerp(gg, 205, s); b = lerp(b, 210, s); }
    }
    const o = (j * S + i) * 4;
    d[o] = clamp(r * shade, 0, 255); d[o + 1] = clamp(gg * shade, 0, 255); d[o + 2] = clamp(b * shade, 0, 255); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const k = S / SIZE;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const rd of W.roads) {
    g.strokeStyle = rd.kind === 'street' ? 'rgba(120,90,60,0.9)' : 'rgba(150,118,80,0.95)'; g.lineWidth = rd.kind === 'street' ? 1.2 : 1.6;
    g.beginPath();
    rd.pts.forEach((p, n) => { const x = (p[0] + HALF) * k, y = (p[1] + HALF) * k; n ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  }
  g.fillStyle = '#6b3a24';
  for (const h of W.houses) g.fillRect((h.x + HALF) * k - 1, (h.z + HALF) * k - 1, 2.4, 2.4);
  mapCanvas = c;
}

function drawMini(t) {
  const c = ui.mini, g = c.getContext('2d'), s = c.width;
  g.clearRect(0, 0, s, s);
  g.save();
  g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.clip();
  g.fillStyle = '#1b2a33'; g.fillRect(0, 0, s, s);
  const k = 512 / SIZE, sc = (s / 520) / k;
  g.translate(s / 2, s / 2); g.rotate(P.yaw); g.scale(sc, sc);
  g.imageSmoothingEnabled = true;
  g.drawImage(mapCanvas, -(P.x + HALF) * k, -(P.z + HALF) * k);
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(s / 2, s / 2 - 8); g.lineTo(s / 2 + 5.5, s / 2 + 6); g.lineTo(s / 2, s / 2 + 3); g.lineTo(s / 2 - 5.5, s / 2 + 6); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = 'bold 11px system-ui'; g.textAlign = 'center';
  g.save(); g.translate(s / 2, s / 2); g.rotate(P.yaw); g.fillText('N', 0, -(s / 2 - 8)); g.restore();
}
function drawBig() { drawBigCanvas(ui.bigmap); }
function drawBigCanvas(c) {
  if (!c) return;
  const g = c.getContext('2d'), s = c.width;
  g.fillStyle = '#101820'; g.fillRect(0, 0, s, s);
  g.imageSmoothingEnabled = true;
  g.drawImage(mapCanvas, 0, 0, s, s);
  const k = s / SIZE;
  g.font = 'bold 13px system-ui'; g.textAlign = 'center';
  for (const st of W.sites) {
    const x = (st.x + HALF) * k, y = (st.z + HALF) * k;
    g.fillStyle = st.kind === 'village' ? '#fff' : '#f2d58a';
    g.beginPath(); g.arc(x, y, st.city ? 7 : st.kind === 'village' ? 4 : 2.5, 0, 7); g.fill();
    if (st.city) { g.strokeStyle = '#e9b949'; g.lineWidth = 2; g.stroke(); }
    if (st.kind === 'village') { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(st.name, x + 1, y - 7); g.fillStyle = '#fff'; g.fillText(st.name, x, y - 8); }
  }
  // manadas salvajes de caballos
  g.textAlign = 'center';
  for (const hd of W.herds || []) {
    const x = (hd.x + HALF) * k, y = (hd.z + HALF) * k;
    g.fillStyle = '#c8913a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.fillText('H', x, y + 3);
  }
  g.font = 'bold 13px system-ui';
  const px = (P.x + HALF) * k, pz = (P.z + HALF) * k;
  g.save(); g.translate(px, pz); g.rotate(-P.yaw);
  g.fillStyle = '#ff4d4d'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ entrada
// Sin teclas numéricas de acceso rápido: las armas y los objetos se eligen con la rueda (Tab).
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyZ', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyM', 'KeyH', 'KeyG', 'KeyV', 'KeyX', 'Tab']);
function onKeyDown(e) {
  if (!GAME_KEYS.has(e.code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (!P.started || paused) return;
  keys[e.code] = true;
  if (insp.on) { if (e.code === 'KeyF') closeInspect(); return; }
  if (e.code === 'KeyC') toggleCrouch();
  else if (e.code === 'KeyZ') goProne();
  else if (e.code === 'Space') jumpOrRise();
  else if (e.code === 'Tab') openWheel();
  else if (e.code === 'KeyE') { if (wheel.open) wheelPage(1); else interact(); }
  else if (e.code === 'KeyQ') { if (wheel.open) wheelPage(-1); }
  else if (e.code === 'KeyR') reload();
  else if (e.code === 'KeyM') { bigMapOpen = !bigMapOpen; ui.bigmap.parentElement.hidden = !bigMapOpen; if (bigMapOpen) { resetLook(); drawBig(); } }
  else if (e.code === 'KeyH') ui.help.hidden = !ui.help.hidden;
  else if (e.code === 'KeyG') cycleQuality();
  else if (e.code === 'KeyX') carryAction();
  else if (e.code === 'KeyF') primary();
  else if (e.code === 'KeyV') { if (cur) startBash(); else startPunch(); }
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && P.stance === 'crouch') P.stance = 'stand';
}
function onKeyUp(e) { keys[e.code] = false; if (e.code === 'Tab') { e.preventDefault(); closeWheel(true); } }

// --- ratón: evita los saltos bruscos de cámara ("se va para otro lado")
// En Windows/Chrome, movementX/Y suele devolver picos enormes al bloquear el puntero,
// al cambiar de ventana o al perder el foco. Se descartan los valores imposibles y se
// limita lo acumulado por cuadro; además nunca se acumula movimiento mientras no se mira.
const MOUSE_SPIKE = 480; // px: un solo evento por encima de esto es un pico espurio
const MOUSE_EVENT_MAX = 220;
const MOUSE_FRAME_MAX = 340;
let lastMouseX = 0, lastMouseY = 0, lastMouseValid = false;
function resetLook() { mouseDX = 0; mouseDY = 0; lastMouseValid = false; }
function addLook(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  if (Math.abs(dx) > MOUSE_SPIKE || Math.abs(dy) > MOUSE_SPIKE) return; // pico espurio: se ignora
  mouseDX += clamp(dx, -MOUSE_EVENT_MAX, MOUSE_EVENT_MAX);
  mouseDY += clamp(dy, -MOUSE_EVENT_MAX, MOUSE_EVENT_MAX);
}
function onMouseMove(e) {
  if (!P.started || insp.on || paused) return;
  if (bigMapOpen) return;
  if (wheel.open) {
    const wx = Number.isFinite(e.movementX) ? e.movementX : 0, wy = Number.isFinite(e.movementY) ? e.movementY : 0;
    wheelMouse(clamp(wx, -90, 90), clamp(wy, -90, 90));
    return;
  }
  const canLook = locked || (dragLook && (e.buttons & 1));
  if (!canLook) { lastMouseValid = false; return; }
  let dx = e.movementX, dy = e.movementY;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    // navegadores sin movementX: usar la diferencia de posición del cursor
    dx = lastMouseValid ? e.clientX - lastMouseX : 0;
    dy = lastMouseValid ? e.clientY - lastMouseY : 0;
  }
  lastMouseX = e.clientX; lastMouseY = e.clientY; lastMouseValid = true;
  addLook(dx, dy);
}
let fallbackTimer = 0, lockTry = 0;
function requestLock() {
  resetLook();
  clearTimeout(fallbackTimer);
  lockTry = 0;
  if (!renderer.domElement.requestPointerLock) { enableDrag(); return; }
  tryLock();
}
// Pide la captura del mouse; si el navegador la rechaza (p. ej. justo después de salir con Esc),
// reintenta unas veces antes de pasarse al modo de arrastre.
function tryLock() {
  const el = renderer.domElement;
  if (!P.started || paused || dragLook || insp.on || locked) return;
  const retry = () => {
    if (lockTry++ < 3) {
      clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => { if (P.started && !paused && !locked && !dragLook && !insp.on) tryLock(); }, 450);
    } else enableDrag();
  };
  clearTimeout(fallbackTimer);
  try {
    const p = el.requestPointerLock();
    if (p && p.catch) p.catch(retry);
  } catch (e) { retry(); return; }
  fallbackTimer = setTimeout(() => { if (!locked && !dragLook && P.started && !paused) retry(); }, 800);
}
function enableDrag() {
  if (dragLook) return;
  dragLook = true; paused = false; ui.pause.hidden = true; resetLook();
  showHint('Mantené el clic izquierdo y arrastrá para mirar. Disparar: F · Apuntar: clic derecho', 7000);
}
function onLockChange() {
  const was = locked;
  locked = document.pointerLockElement === renderer.domElement;
  resetLook();
  if (locked) {
    dragLook = false; paused = false; ui.pause.hidden = true; clearTimeout(fallbackTimer); lockTry = 0;
  } else if (P.started && !dragLook && !shopOpen) {
    escExitAt = performance.now();
    showPause();
  } else if (was && P.started) {
    keys && Object.keys(keys).forEach((k) => (keys[k] = false));
  }
}

// ------------------------------------------------------------------ acciones del jugador
function toggleCrouch() {
  if (P.mount) return;
  P.stance = P.stance === 'crouch' ? 'stand' : 'crouch'; }
function goProne() {
  if (P.mount) return;
  if (P.dive >= 0) return;
  if (P.stance === 'prone') { P.stance = 'stand'; return; }
  const sp = Math.hypot(P.vx, P.vz);
  if (sp > 4.4 && P.grounded) { // zambullida al piso
    P.dive = 0; P.stance = 'prone';
    const l = Math.hypot(P.vx, P.vz) || 1;
    P.diveVx = (P.vx / l) * 7.2; P.diveVz = (P.vz / l) * 7.2;
    sfx.step(1.4, 'dirt');
  } else P.stance = 'prone';
}
function jumpOrRise() {
  if (P.mount) return;
  if (P.dive >= 0) return;
  if (P.stance !== 'stand') { P.stance = 'stand'; return; }
  if (P.grounded) { P.vy = 5.4; P.grounded = false; }
}

function equip(name) {
  if (act && !isVmAct(act)) return;
  if (name && !inv[name]) return;
  if (heldItem) { itemVM[heldItem].visible = false; heldItem = null; refreshSlots(); }
  else if (cur === name) return;
  cur = name;
  drawT = 0; reloadT = -1; aimHeld = false;
  for (const k of Object.keys(weaponHolders)) weaponHolders[k].visible = k === cur;
  updateAmmoUI();
}
let drawT = 1, reloadT = -1, cooldown = 0, recoil = 0, flashT = 0, sprintK = 0, swayX = 0, swayY = 0;
function updateAmmoUI() {
  if (heldItem) { ui.wname.textContent = ITEMS[heldItem].name; ui.ammo.textContent = '×' + invItems[heldItem]; ui.crosshair.classList.remove('armed'); return; }
  if (!cur) { ui.wname.textContent = 'Sin arma'; ui.ammo.textContent = ''; ui.crosshair.classList.remove('armed'); return; }
  const it = inv[cur];
  ui.wname.textContent = WEAPONS[cur].name;
  ui.ammo.textContent = WEAPONS[cur].melee ? 'Cuchillo' : it.ammo + ' / ' + it.reserve;
  ui.crosshair.classList.add('armed');
}
function reload() {
  if (!cur || WEAPONS[cur].melee || reloadT >= 0 || act) return;
  const it = inv[cur], w = WEAPONS[cur];
  if (it.ammo >= w.mag || it.reserve <= 0) return;
  reloadT = 0;
  w.lever ? sfx.lever() : sfx.reload();
}
// ------------------------------------------------------------------ caza
const _pd = new THREE.Vector3();
let hmT = 0;
function hitMarker(kill) {
  const c = ui.crosshair; if (!c) return;
  c.classList.add(kill ? 'kill' : 'hitm');
  clearTimeout(hmT); hmT = setTimeout(() => c.classList.remove('hitm', 'kill'), kill ? 280 : 140);
}
function rayAnimal(o, dir, maxT) {
  let best = null;
  for (const a of animals) {
    if (a.dead || a.gone || !a.root.visible) continue;
    const r = a.rayHit(o, dir, maxT);
    if (r && (!best || r.t < best.t)) best = { a, t: r.t, head: r.head };
  }
  return best;
}
function rayHorse(o, dir, maxT) {
  let best = null;
  for (const h of horses) {
    if (h === P.mount || h.dead || !h.root.visible) continue;
    const r = h.rayHit(o, dir, maxT);
    if (r && (!best || r.t < best.t)) best = { h, t: r.t, head: r.head };
  }
  return best;
}
function hurtHorse(hh, dmg, o, dir) {
  const h = hh.h, far = Math.min(1, hh.t / 120);
  const n = dmg * (hh.head ? 2 : 1) * (1 - 0.5 * far);
  spawnPuff(o.x + dir.x * hh.t, o.y + dir.y * hh.t, o.z + dir.z * hh.t, 0x8f1a14);
  sfx.thud();
  const dead = h.hurt(n, o.x, o.z);
  if (dead) say('Mataste al caballo: ' + h.breed.name, 2800);
  return dead;
}
// Aplica el daño de un impacto (cabeza = doble, y pierde fuerza con la distancia). Devuelve true si mató.
function hurtAnimal(h, dmg, o, dir) {
  const a = h.a, far = Math.min(1, h.t / 120);
  const n = dmg * (h.head ? 2 : 1) * (1 - 0.5 * far);
  spawnPuff(o.x + dir.x * h.t, o.y + dir.y * h.t, o.z + dir.z * h.t, 0x8f1a14);
  sfx.thud();
  const dead = a.hit(n, o.x, o.z);
  if (dead) say('Abatido: ' + a.name() + '  ·  acercate y apretá E para faenarlo', 3400);
  return dead;
}
function nearestCarcass() {
  let best = null, bd = 1e9;
  for (const a of animals) {
    if (!a.dead || a.looted || a.gone || a.fall < 0.85) continue;
    const d = Math.hypot(a.x - P.x, a.z - P.z), r = 1.9 + a.sp.len * 0.35 * (a.rec.scale || 1);
    if (d < r && d < bd) { bd = d; best = a; }
  }
  return best;
}
// Faenar: hace falta un cuchillo. Cuanto mejor, más rápido y más botín. El cuerpo queda despellejado en el suelo.
function harvest(a) {
  const kn = bestKnife();
  if (!kn) { say('Necesitás un cuchillo para faenar. Hay tres escondidos en el valle: bosque, lomas y nieve.', 4200); return; }
  if (P.stance === 'prone') P.stance = 'crouch';
  if (cur !== kn) { prevWeapon = cur; equip(kn); }
  drawT = 1;
  const w = WEAPONS[kn];
  act = { kind: 'skin', t: 0, dur: w.skinTime, a, knife: kn, cut1: false, cut2: false, done: false };
}
function finishSkin(a, kn) {
  if (a.looted) return;
  a.looted = true;
  const w = WEAPONS[kn], hu = HUNT[a.sp.id] || {};
  const q = (n) => Math.max(1, Math.round(n * w.yieldK));
  const meat = q(hu.meat || 1);
  invItems.meat += meat;
  const got = ['+ ' + meat + ' × Carne fresca'];
  for (const [id, n0] of LOOT[a.sp.id] || []) {
    if (id.startsWith('tr_')) { if (!w.trophy) continue; mats[id] = (mats[id] || 0) + 1; got.push('+ 1 × ' + MATS[id]); continue; }
    const n = q(n0);
    mats[id] = (mats[id] || 0) + n; got.push('+ ' + n + ' × ' + MATS[id]);
  }
  a.skin();
  updateHotbar(); sfx.pick();
  spawnPuff(a.x, a.y + 0.3, a.z, 0x8f1a14);
  say(a.name() + ' faenado  ·  ' + got.join('   '), 5200);
}
Animal.onBite = (a, n) => { damage(n); P.pitchKick += 0.05; };

function tryFire() {
  if (cur && WEAPONS[cur].melee) { startBash(); return; }
  if (!cur || act || reloadT >= 0 || cooldown > 0 || drawT < 0.8 || P.dive >= 0) return;
  const it = inv[cur], w = WEAPONS[cur];
  if (it.ammo <= 0) { sfx.click(); cooldown = 0.3; reload(); return; }
  it.ammo--;
  cooldown = w.rate; recoil = 1; flashT = 0.06; P.pitchKick += w.pitchKick * (1 - 0.45 * aimK);
  sfx.shot(w.shot || 'pistol');
  scarePeople(P.x, P.z, 40, 12);
  updateAmmoUI();
  // rayo de la bala (las ventanas intactas se rompen primero); apuntar reduce la dispersión
  camera.getWorldDirection(tmpV);
  const sp = w.spread * (1 - 0.72 * aimK);
  tmpV.x += (Math.random() - 0.5) * sp; tmpV.y += (Math.random() - 0.5) * sp; tmpV.z += (Math.random() - 0.5) * sp;
  tmpV.normalize();
  const o = camera.getWorldPosition(tmpV2);
  const p = tmpV3.copy(o);
  let hitD = 300;
  for (let d = 0; d < 300; d += 0.5) {
    p.addScaledVector(tmpV, 0.5);
    if (p.y < W.groundAt(p.x, p.z) || W.solidAt(p.x, p.y, p.z)) { hitD = d + 0.5; break; }
  }
  const wh = rayWindow(o, tmpV, hitD + 0.4);
  // caza: cada perdigón (o la única bala) puede alcanzar a un animal antes que el terreno o una pared
  const reachD = wh ? wh.t : hitD, pel = w.pellets || 1;
  let hits = 0, killed = false;
  for (let i = 0; i < pel; i++) {
    let dir = tmpV;
    if (pel > 1) {
      const ps = 0.045 * (1 - 0.3 * aimK);
      dir = _pd.copy(tmpV);
      dir.x += (Math.random() - 0.5) * ps * 2; dir.y += (Math.random() - 0.5) * ps * 2; dir.z += (Math.random() - 0.5) * ps * 2;
      dir.normalize();
    }
    let ah = rayAnimal(o, dir, reachD);
    const hz = rayHorse(o, dir, ah ? Math.min(reachD, ah.t) : reachD);
    if (hz) ah = null;
    const ph = rayPerson(o, dir, hz ? Math.min(hz.t, reachD) : ah ? Math.min(reachD, ah.t) : reachD);
    if (ph) { hits++; if (hurtPerson(ph, w.dmg, o, dir)) killed = true; }
    else if (hz) { hits++; if (hurtHorse(hz, w.dmg, o, dir)) killed = true; }
    else if (ah) { hits++; if (hurtAnimal(ah, w.dmg, o, dir)) killed = true; }
  }
  if (hits) hitMarker(killed);
  else if (wh) {
    breakWindow(wh.w, wh.hx, wh.hy, wh.hz, tmpV);
  } else {
    spawnPuff(o.x + tmpV.x * hitD, o.y + tmpV.y * hitD, o.z + tmpV.z * hitD);
  }
  if (w.lever) setTimeout(() => sfx.lever(), 320);
}

// ------------------------------------------------------------------ ventanas rompibles
// Intersección rayo-ventana analítica: devuelve la ventana intacta más cercana dentro de maxT.
const _rw = { w: null, t: 0, hx: 0, hy: 0, hz: 0 };
function rayWindow(o, dir, maxT) {
  let best = null, bestT = maxT;
  for (let i = 0; i < winList.length; i++) {
    const w = winList[i];
    if (w.broken) continue;
    const dx = w.x - o.x, dy = w.y - o.y, dz = w.z - o.z;
    if (Math.abs(dx) > 95 || Math.abs(dz) > 95) continue;
    const denom = dir.x * w.nx + dir.y * w.ny + dir.z * w.nz;
    if (denom > -1e-4 && denom < 1e-4) continue;
    const t = (dx * w.nx + dy * w.ny + dz * w.nz) / denom;
    if (t <= 0.2 || t >= bestT) continue;
    const px = o.x + dir.x * t - w.x, py = o.y + dir.y * t - w.y, pz = o.z + dir.z * t - w.z;
    const su = px * w.tx + py * w.ty + pz * w.tz;
    const sv = px * w.ux + py * w.uy + pz * w.uz;
    if (Math.abs(su) <= w.w * 0.5 && Math.abs(sv) <= w.h * 0.5) {
      bestT = t;
      _rw.w = w; _rw.t = t;
      _rw.hx = o.x + dir.x * t; _rw.hy = o.y + dir.y * t; _rw.hz = o.z + dir.z * t;
      best = _rw;
    }
  }
  return best ? { w: best.w, t: best.t, hx: best.hx, hy: best.hy, hz: best.hz } : null;
}
function rimGeometry(w, h) {
  const v = [], z = 0.018;
  const tri = (a, b, c) => v.push(a[0], a[1], z, b[0], b[1], z, c[0], c[1], z);
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  const cw = Math.min(0.24, w * 0.3), ch = Math.min(0.26, h * 0.32);
  tri([x0, y0], [x0 + cw, y0], [x0, y0 + ch * 0.85]);
  tri([x1, y0], [x1 - cw, y0], [x1, y0 + ch]);
  tri([x0, y1], [x0 + cw * 0.9, y1], [x0, y1 - ch]);
  tri([x1, y1], [x1 - cw, y1], [x1, y1 - ch * 0.8]);
  for (let i = 0; i < 3; i++) {
    const t0 = x0 + ((i + 0.28) / 3) * w, t1 = t0 + w * 0.08;
    tri([t0, y1], [t1, y1], [(t0 + t1) / 2, y1 - h * (0.07 + 0.045 * i)]);
    const b0 = x0 + ((i + 0.55) / 3) * w;
    tri([b0, y0], [b0 + w * 0.075, y0], [b0 + w * 0.035, y0 + h * 0.08]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}
let shardGeo = null;
function breakWindow(win, hx, hy, hz, dir) {
  if (!win || win.broken) return false;
  win.broken = true;
  if (win.spec) win.spec.broken = true;
  win.mesh.visible = false;
  win.rim.visible = true;
  if (!shardGeo) {
    shardGeo = new THREE.BufferGeometry();
    shardGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.055, -0.04, 0, 0.07, -0.02, 0.012, 0.008, 0.065, -0.01]), 3));
    shardGeo.computeVertexNormals();
  }
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(shardGeo, M.glassRim);
    const u = (Math.random() - 0.5) * win.w * 0.92, v = (Math.random() - 0.5) * win.h * 0.92;
    m.position.set(win.x + win.tx * u + win.ux * v, win.y + win.uy * v, win.z + win.tz * u);
    m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    const sc = 0.55 + Math.random() * 1.1; m.scale.setScalar(sc);
    m.userData = {
      vx: win.nx * (0.6 + Math.random() * 1.5) + dir.x * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.4,
      vy: 0.6 + Math.random() * 2.3 + dir.y * 0.8,
      vz: win.nz * (0.6 + Math.random() * 1.5) + dir.z * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.4,
      rx: (Math.random() - 0.5) * 16, ry: (Math.random() - 0.5) * 16, rz: (Math.random() - 0.5) * 16,
      life: 0, max: 1.5 + Math.random() * 0.9, sc,
    };
    scene.add(m); shards.push(m);
  }
  spawnPuff(hx, hy, hz);
  sfx.glass();
  return true;
}
function updateShards(dt) {
  for (let i = shards.length - 1; i >= 0; i--) {
    const m = shards[i], u = m.userData; u.life += dt;
    u.vy -= 9.2 * dt;
    m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt;
    m.rotation.x += u.rx * dt; m.rotation.y += u.ry * dt; m.rotation.z += u.rz * dt;
    const g = W.groundAt(m.position.x, m.position.z) + 0.025;
    if (m.position.y < g) { m.position.y = g; u.vx *= 0.55; u.vz *= 0.55; u.vy = Math.abs(u.vy) * 0.28; u.rx *= 0.35; u.ry *= 0.35; u.rz *= 0.35; }
    if (u.life > u.max) { scene.remove(m); shards.splice(i, 1); }
    else { const k = u.life / u.max; m.scale.setScalar(u.sc * (k > 0.65 ? Math.max(0.05, (1 - k) / 0.35) : 1)); }
  }
}
function updateWindows() {
  const R2 = 92 * 92;
  for (let i = 0; i < winList.length; i++) {
    const w = winList[i], dx = w.x - P.x, dz = w.z - P.z;
    const near = dx * dx + dz * dz < R2;
    const gv = near && !w.broken, rv = near && w.broken;
    if (w.mesh.visible !== gv) w.mesh.visible = gv;
    if (w.rim.visible !== rv) w.rim.visible = rv;
  }
}
// Crea un panel de vidrio individual (rompible) por cada ventana de cada casa.
function buildWindows() {
  const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  const paneGeo = new THREE.PlaneGeometry(1, 1);
  const addWin = (h, w, ww, wh, lx, ly, lz, nx, nz, spec) => {
    const [wx, wz] = W.l2w(h, lx, lz);
    const n = new THREE.Vector3(nx, 0, nz).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(Z, n);
    const tx = X.clone().applyQuaternion(q), uy = Y.clone().applyQuaternion(q), tz = Z.clone().applyQuaternion(q);
    const px = wx + tz.x * 0.014, py = h.floorY + ly, pz = wz + tz.z * 0.014;
    const mesh = new THREE.Mesh(paneGeo, M.glassPane);
    mesh.position.set(px, py, pz); mesh.quaternion.copy(q); mesh.scale.set(ww - 0.02, wh - 0.02, 1);
    mesh.renderOrder = 2; mesh.visible = false;
    scene.add(mesh);
    const rim = new THREE.Mesh(rimGeometry(ww - 0.02, wh - 0.02), M.glassRim);
    rim.position.set(px, py, pz); rim.quaternion.copy(q); rim.renderOrder = 3; rim.visible = false;
    scene.add(rim);
    const rec = {
      house: h, spec, w: ww, h: wh, x: px, y: py, z: pz,
      nx: tz.x, ny: tz.y, nz: tz.z, tx: tx.x, ty: tx.y, tz: tx.z, ux: uy.x, uy: uy.y, uz: uy.z,
      mesh, rim, broken: false,
    };
    winList.push(rec);
  };
  for (const h of W.houses) {
    const s = h.spec, zf = s.D / 2 - s.T / 2, xr = s.W / 2 - s.T / 2;
    for (const side of ['front', 'back', 'left', 'right']) for (const w of s.windows[side] || []) {
      if (w.broken) continue;
      const ym = w.y + w.h / 2;
      if (side === 'front') addWin(h, w, w.w, w.h, w.u, ym, zf, h.s, h.c, w);
      else if (side === 'back') addWin(h, w, w.w, w.h, w.u, ym, -zf, -h.s, -h.c, w);
      else if (side === 'left') addWin(h, w, w.w, w.h, -xr, ym, w.u, -h.c, h.s, w);
      else addWin(h, w, w.w, w.h, xr, ym, w.u, h.c, -h.s, w);
    }
    if (s.gable && !s.gable.broken) addWin(h, s.gable, s.gable.w, s.gable.h, 0, s.gable.y + s.gable.h / 2, zf + 0.07, h.s, h.c, s.gable);
  }
}
const puffs = [];
function spawnPuff(x, y, z, col) {
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.dust, color: col === undefined ? 0xffffff : col, transparent: true, opacity: 0.8, depthWrite: false }));
    s.position.set(x + (Math.random() - 0.5) * 0.2, y + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.2);
    s.scale.setScalar(0.25);
    s.userData = { life: 0, vx: (Math.random() - 0.5) * 0.8, vy: 0.4 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.8 };
    scene.add(s); puffs.push(s);
  }
}
function updatePuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const s = puffs[i], u = s.userData;
    u.life += dt;
    s.position.x += u.vx * dt; s.position.y += u.vy * dt; s.position.z += u.vz * dt;
    s.scale.setScalar(0.25 + u.life * 1.2); s.material.opacity = Math.max(0, 0.8 - u.life * 1.3);
    if (u.life > 0.65) { scene.remove(s); s.material.dispose(); puffs.splice(i, 1); }
  }
}

function nearestDoor() {
  camera.getWorldDirection(tmpV);
  const eye = camera.getWorldPosition(tmpV2);
  let best = null, bd = 1e9;
  W.houseH.query(P.x, P.z, 4, (h) => {
    const d = h.doorObj;
    if (!d) return;
    const dx = d.cx - eye.x, dy = d.cy - eye.y, dz = d.cz - eye.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 3.0) return;
    const dot = (dx * tmpV.x + dy * tmpV.y + dz * tmpV.z) / dist;
    if (dot > 0.55 && dist < bd) { bd = dist; best = d; }
  });
  return best;
}
const horses = [];
const animals = [];
let lobizon = null;
function canSeeP(x, y, z) {
  const eye = camera.getWorldPosition(tmpV2); camera.getWorldDirection(tmpV);
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.hypot(dx, dy, dz) || 1;
  const dot = (dx * tmpV.x + dy * tmpV.y + dz * tmpV.z) / d;
  const halfH = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  if (Math.acos(Math.max(-1, Math.min(1, dot))) > halfH + 0.12) return false;
  for (let t = 0.1; t < 0.95; t += 0.05) if (W.solidAt(eye.x + dx * t, eye.y + dy * t, eye.z + dz * t)) return false;
  return true;
}
function triggerScare() {
  const el = document.getElementById('scare');
  if (el) { el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); setTimeout(() => { el.hidden = true; }, 1600); }
  try { sfx.scream(); } catch (e) { /* sin audio */ }
  P.pitchKick += 0.3;
  damage(35);
}
function updateAnimals(dt) {
  const run = P.sprint && P.moving;
  for (const a of animals) {
    if (a.gone) continue;
    const dx = a.x - P.x, dz = a.z - P.z;
    if (Math.abs(dx) > 220 || Math.abs(dz) > 220) { if (a.root.visible) a.root.visible = false; continue; }
    const d = Math.hypot(dx, dz), vis = d < (a.sp.view || 150);
    if (a.root.visible !== vis) a.root.visible = vis;
    if (d < 120) a.update(dt, P.x, P.z, run);
  }
  if (lobizon) lobizon.update(dt, P.x, P.y + 1.6, P.z);
}
// nieve: copos que caen cerca de la cámara, niebla más cerrada y frío
let snowPts = null, snowK = 0, coldMsg = false;
const FLAKES = 900;
function initSnow() {
  const g = new THREE.BufferGeometry(), arr = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) { arr[i * 3] = (Math.random() - 0.5) * 36; arr[i * 3 + 1] = Math.random() * 16; arr[i * 3 + 2] = (Math.random() - 0.5) * 36; }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  snowPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.1, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
  snowPts.frustumCulled = false; snowPts.visible = false; scene.add(snowPts);
}
const _fogA = new THREE.Color(0xc2d6e8), _fogB = new THREE.Color(0xdde4ec);
function updateWeather(dt) {
  snowK = damp(snowK, W.snowAt(P.x, P.z), 1.5, dt);
  scene.fog.color.copy(_fogA).lerp(_fogB, snowK);
  scene.background.copy(scene.fog.color);
  scene.fog.near = 90 - 45 * snowK; scene.fog.far = 720 - 300 * snowK;
  if (snowPts) {
    snowPts.visible = snowK > 0.12;
    if (snowPts.visible) {
      snowPts.position.set(P.x, P.y, P.z);
      const a = snowPts.geometry.attributes.position.array, t = performance.now() * 0.0004;
      for (let i = 0; i < FLAKES; i++) {
        a[i * 3 + 1] -= dt * (1.4 + (i % 7) * 0.12);
        a[i * 3] += Math.sin(t * 3 + i) * dt * 0.5;
        if (a[i * 3 + 1] < -1.5) { a[i * 3 + 1] = 15; a[i * 3] = (Math.random() - 0.5) * 36; a[i * 3 + 2] = (Math.random() - 0.5) * 36; }
      }
      snowPts.geometry.attributes.position.needsUpdate = true;
      snowPts.material.opacity = 0.85 * Math.min(1, snowK * 1.5);
    }
  }
  if (snowK > 0.6 && !coldMsg) { coldMsg = true; say('Hace mucho frío. En la nieve la energía baja más rápido y se oyen lobos.', 5200); }
  if (snowK > 0.4 && !P.dead) P.energy = Math.max(0, P.energy - dt * 0.3 * snowK);
}
const _hc = [0, 0, 0, 0, 0];
function mountHorse(h) {
  if (P.mount || act) return;
  if (carry) { say('Cargás un cuerpo: subilo al caballo con X antes de montar.', 2600); return; }
  h.rec.tied = false; h.ridden = true; h.mode = 'ridden'; h.calm = 0;
  P.yaw = h.yaw + Math.PI; P.pitch = 0;
  P.mount = h; P.stance = 'stand'; P.vx = P.vz = 0; P.sprint = false;
  h.root.visible = true;
  say('Montaste un ' + h.breed.name + ' (' + h.breed.coat + ') · galope ' + Math.round(h.vGallop * 3.6) + ' km/h, aguante ' + (h.maxStam > 16 ? 'alto' : h.maxStam > 11 ? 'medio' : 'bajo') + '.  W avanzar · Shift galope · A/D girar · E bajar', 5600);
}
function dismount() {
  const h = P.mount; if (!h) return;
  const c = Math.cos(h.yaw), s2 = Math.sin(h.yaw);
  const pos = { x: h.x + c * 1.5, z: h.z - s2 * 1.5 };
  W.resolve(pos, R.radius);
  P.x = pos.x; P.z = pos.z; P.y = W.groundAt(P.x, P.z); P.vy = 0; P.grounded = true; P.vx = P.vz = 0;
  h.ridden = false; h.mode = 'idle'; h.timer = 4; h.calm = 6; h.speed = 0;
  P.mount = null; P.gallop = false;
}
function rideStep(dt) {
  const h = P.mount;
  if (P.dead) { dismount(); return; }
  const turn = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0);
  P.yaw += turn * 1.5 * dt;
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const gallop = fwd > 0 && (keys.ShiftLeft || keys.ShiftRight);
  // aguante: al galope se cansa según el caballo; cansado sólo puede trotar hasta recuperarse
  h.hp = Math.min(100, (h.hp ?? 100) + dt * 0.6);
  if (h.hp <= 0) { h.hp = 15; say('El caballo está herido y te tiró. Dejalo recuperarse.', 3200); dismount(); h.calm = 10; return; }
  const wantG = gallop && !h.tired;
  if (wantG && Math.abs(h.speed) > 4) h.stam = Math.max(0, h.stam - dt / h.maxStam); else h.stam = Math.min(1, h.stam + dt / (h.maxStam * 1.5));
  if (h.stam <= 0 && !h.tired) { h.tired = true; say('El caballo se cansó: sólo puede trotar hasta que recupere el aliento.', 2800); }
  if (h.tired && h.stam > 0.3) h.tired = false;
  const target = fwd > 0 ? (wantG ? h.vGallop : h.vTrot * (gallop ? 1.1 : 0.9)) : fwd < 0 ? -1.4 : 0;
  h.dustT = (h.dustT || 0) - dt;
  if (Math.abs(h.speed) > 5 && h.dustT <= 0) { h.dustT = 0.16; const c = Math.cos(h.yaw), s2 = Math.sin(h.yaw); spawnPuff(h.x - s2 * 1.1 + c * (Math.random() - 0.5) * 0.8, h.y + 0.12, h.z - c * 1.1 - s2 * (Math.random() - 0.5) * 0.8, W.snowAt(h.x, h.z) > 0.5 ? 0xf2f6fa : 0xa88f6a); }
  h.rideUpdate(dt, target, P.yaw + Math.PI);
  P.x = h.x; P.z = h.z; P.y = h.y + 0.72 * h.breed.size * (h.rec.scale || 1);
  P.vx = P.vz = 0; P.vy = 0; P.grounded = true; P.stance = 'stand'; P.sprint = false;
  P.moving = Math.abs(h.speed) > 0.3;
  P.gallop = wantG && P.moving;
}
function updateHorses(dt) {
  const run = P.sprint && P.moving;
  for (const h of horses) {
    if (h === P.mount) continue;
    const d = Math.hypot(h.x - P.x, h.z - P.z);
    const vis = d < 260;
    if (h.root.visible !== vis) h.root.visible = vis;
    if (d < 180) h.update(dt, P.x, P.z, run);
  }
}
function nearestHorse(maxD = 2.9) {
  camera.getWorldDirection(tmpV);
  const eye = camera.getWorldPosition(tmpV2);
  let best = null, bd = 1e9;
  for (const h of horses) {
    if (h.dead || Math.abs(h.x - eye.x) > 4 || Math.abs(h.z - eye.z) > 4) continue;
    const dx = h.x - eye.x, dy = h.y + 1.0 - eye.y, dz = h.z - eye.z, d = Math.hypot(dx, dy, dz);
    if (d > maxD) continue;
    if ((dx * tmpV.x + dy * tmpV.y + dz * tmpV.z) / d > 0.5 && d < bd) { bd = d; best = h; }
  }
  return best;
}
function nearestPickup() {
  camera.getWorldDirection(tmpV);
  const eye = camera.getWorldPosition(tmpV2);
  let best = null, bestDot = 0.6, bestDist = 1e9;
  for (const p of pickups) {
    if (p.taken) continue;
    if (Math.abs(p.x - eye.x) > 3 || Math.abs(p.z - eye.z) > 3) continue;
    const dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 2.6) continue;
    const dot = (dx * tmpV.x + dy * tmpV.y + dz * tmpV.z) / dist;
    if (dot <= 0.6) continue;
    // manda lo que está más centrado en la mira; la distancia sólo desempata
    if (dot > bestDot + 0.004 || (Math.abs(dot - bestDot) <= 0.004 && dist < bestDist)) {
      bestDot = Math.max(dot, bestDot); bestDist = dist; best = p;
    }
  }
  return best;
}
function interact() {
  if (P.mount) { dismount(); return; }
  if (act || P.dead) return;
  const pk = nearestPickup();
  if (pk) {
    startReach(tmpV.set(pk.x, pk.y, pk.z).clone(), 0.62, () => {
      pk.taken = true; pk.carry = true; sfx.pick();
      if (pk.item) { invItems[pk.item]++; updateHotbar(); say('+ ' + ITEMS[pk.item].name + '  ·  elegilo en la rueda (Tab)'); }
      else {
        const w = WEAPONS[pk.type];
        if (!inv[pk.type]) inv[pk.type] = { ammo: w.mag, reserve: w.reserve };
        else inv[pk.type].reserve += w.mag;
        if (pk.camp && !w.melee) say('Encontraste: ' + w.name, 3600);
        if (pk.type === 'axe') say('Sacaste el hacha de la pared  ·  clic sobre un árbol para talarlo y juntar madera', 4600);
        else if (w.melee) say('Encontraste el ' + w.name + '  ·  ahora podés faenar animales (E sobre el cadáver)', 4200);
      }
    }, pk, () => { pk.carry = false; pk.mesh.visible = false; if (!pk.item) equip(pk.type); });
    return;
  }
  const sh = shopNear();
  if (sh) { openShop(sh); return; }
  const pe = nearestPerson();
  if (pe) { if (pe.captive) freeCaptive(pe); else robPerson(pe); return; }
  const bd = nearestBody(2.4);
  if (bd && !bd.looted && bd.money > 0) { lootBody(bd); return; }
  const ca = nearestCarcass();
  if (ca) { harvest(ca); return; }
  const hs = nearestHorse();
  if (hs && !nearestDoor() && P.stance === 'stand' && P.dive < 0) { mountHorse(hs); return; }
  const d = nearestDoor();
  if (d) startReach(tmpV.set(d.cx, d.cy, d.cz).clone(), 0.5, () => { d.target = d.target ? 0 : 1; d.box.open = d.target === 1; sfx.door(); }, null, null);
}

// ------------------------------------------------------------------ acciones con las manos: agarrar, usar objetos, golpear
let hintT = 0;
function showHint(msg, ms = 2600) { ui.hint.textContent = msg; ui.hint.hidden = false; clearTimeout(hintT); hintT = setTimeout(() => (ui.hint.hidden = true), ms); }
function say(msg, ms = 2600) { showHint(msg, ms); }
function flash(kind) {
  const el = ui.hit; if (!el) return;
  el.className = kind; el.style.opacity = '1';
  requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = '0'; }));
}
function damage(n, silent) {
  if (P.dead || n <= 0) return;
  P.hp -= n;
  if (P.mount) P.mount.hp = Math.max(0, (P.mount.hp ?? 100) - n * 0.8);
  if (!silent) { flash('hurt'); sfx.hurt(); P.pitchKick += 0.03; }
  if (P.hp <= 0) die();
}
function die() {
  P.hp = 0; P.dead = true; act = null;
  for (const k of Object.keys(itemVM)) itemVM[k].visible = false;
  if (bandMesh) bandMesh.visible = false;
  say('Te desmayaste. Despertás cerca del punto de partida…', 3200);
  setTimeout(() => {
    P.x = W.start.x; P.z = W.start.z; P.yaw = W.start.yaw; P.vx = P.vz = P.vy = 0; P.y = W.groundAt(P.x, P.z);
    P.stance = 'stand'; P.dive = -1; P.grounded = true;
    P.hp = 45; P.food = Math.max(P.food, 45); P.energy = 60; P.buff = 0; P.sprintLock = false; P.dead = false;
  }, 3000);
}
function updateVitals(dt) {
  if (P.dead || !P.started) return;
  P.food = Math.max(0, P.food - dt * 0.09);
  if (P.food <= 0) damage(dt * 1.6, true);
  else if (P.food > 45 && P.hp < 100) P.hp = Math.min(100, P.hp + dt * 0.6);
  P.buff = Math.max(0, P.buff - dt);
  const running = P.sprint && P.moving;
  if (running && P.buff <= 0) P.energy = Math.max(0, P.energy - dt * 11);
  else if (!running) P.energy = Math.min(100, P.energy + dt * (P.moving ? 7 : 13) * (P.food > 20 ? 1 : 0.4));
  if (P.energy <= 0.5 && !P.sprintLock) { P.sprintLock = true; say('Sin energía: no podés correr. Comé algo o tomá una bebida energética.', 2600); }
  else if (P.energy >= 22) P.sprintLock = false;
}

// ------------------------------------------------------------------ dial de armas y objetos (Tab)
function wheelEntries() {
  return [
    { k: 'hands', name: 'Manos libres', cat: 'hands', has: () => true, info: () => '' },
    ...WEAPON_ORDER.map((k) => {
      const w = WEAPONS[k];
      return { k, name: w.name, cat: 'weapon', has: () => !!inv[k], info: () => (inv[k] ? (w.melee ? 'Cuchillo' : inv[k].ammo + ' / ' + inv[k].reserve) : '') };
    }),
    ...ITEM_ORDER.map((id) => ({ k: id, name: ITEMS[id].name, cat: ITEMS[id].cat, item: true, has: () => invItems[id] > 0, info: () => '×' + invItems[id] })),
  ];
}
function buildWheel() {
  wheel.el = $('wheel'); wheel.entries = wheelEntries();
  wheel.nodes = wheel.entries.map((e) => {
    const n = document.createElement('div'); n.className = 'wi ' + e.cat;
    n.innerHTML = ICONS[e.k] + '<span class="wn">' + (e.item ? e.name : (e.k === 'hands' ? e.name : (WEAPONS[e.k].short || e.name))) + '</span><b></b>';
    wheel.el.appendChild(n); return n;
  });
  wheel.center = document.createElement('div'); wheel.center.className = 'wc';
  wheel.el.appendChild(wheel.center);
  const hint = document.createElement('div'); hint.className = 'wh'; hint.textContent = 'Movés el mouse para elegir · Q / E cambian de página · clic de la ruedita inspecciona · soltá Tab para equipar';
  wheel.el.appendChild(hint);
}
// ------------------------------------------------------------------ inspección de objetos
const insp = { on: false, el: null, k: null, item: false, yaw: 0, pitch: 0 };
function openInspect() {
  if (!wheel.open || insp.on) return;
  const e = wheel.entries[wheel.idx];
  if (!e.has()) { say('No tenés ese objeto.'); return; }
  if (e.k === 'hands') { say('Las manos libres no se pueden inspeccionar.'); return; }
  if (act) return;
  if (!insp.el) {
    insp.el = document.createElement('div');
    insp.el.style.cssText = 'position:fixed;left:0;right:0;bottom:12%;text-align:center;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;z-index:50;font:16px system-ui,sans-serif';
    document.body.appendChild(insp.el);
  }
  insp.on = true; insp.k = e.k; insp.item = !!e.item; insp.yaw = 0; insp.pitch = 0;
  fireHeld = false; P.sprint = false; closeWheel(false);
  insp.el.innerHTML = '<strong>' + e.name + '</strong><br>W A S D girar · F volver';
  insp.el.hidden = false;
}
function closeInspect() {
  if (!insp.on) return;
  insp.on = false; insp.el.hidden = true;
  for (const k of Object.keys(weaponHolders)) weaponHolders[k].visible = k === cur;
  for (const k of Object.keys(itemVM)) itemVM[k].visible = k === heldItem;
  if (keys.Tab) openWheel();
}
// el personaje sostiene el objeto frente a la cámara; las manos giran junto con él
function inspectTargets(dt) {
  const v = 1.6 * dt;
  insp.yaw = clamp(insp.yaw + ((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0)) * v, -1.1, 1.1);
  insp.pitch = clamp(insp.pitch + ((keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0)) * v, -0.7, 0.7);
  for (const k of Object.keys(weaponHolders)) weaponHolders[k].visible = !insp.item && k === insp.k;
  for (const k of Object.keys(itemVM)) itemVM[k].visible = false;
  flashLight.intensity = 0; flashMesh.visible = false;
  camera.updateMatrixWorld(true);
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(insp.pitch, insp.yaw, 0, 'XYZ'));
  if (!insp.item) {
    const h = weaponHolders[insp.k], two = !!WEAPONS[insp.k].twoHands;
    vm.visible = true;
    vm.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.9, 0.15)));
    vm.position.set(0.08, -0.13, two ? -0.5 : -0.4);
    vm.updateWorldMatrix(true, true);
    h.getWorldQuaternion(hq);
    return {
      R: h.localToWorld(new THREE.Vector3(0.035, 0, 0.06)),
      qR: hq.clone().multiply(QRX90),
      L: h.localToWorld(two ? h.userData.gripL.clone().add(new THREE.Vector3(-0.06, -0.035, 0)) : new THREE.Vector3(-0.035, -0.045, 0.06)),
      qL: hq.clone().multiply(two ? QRZ90 : QRX90),
    };
  }
  vm.visible = false;
  const o = evalUse(insp.k, IDLE_U[insp.k]);
  const out = poseItem(insp.k, o, true), w = itemVM[insp.k];
  // mueve objeto y manos como un solo bloque hacia el centro de la vista y los gira
  const from = w.position.clone(), to = new THREE.Vector3(0, -0.09, -0.36);
  const block = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
    .multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
  const world = camera.matrixWorld.clone().multiply(block).multiply(camera.matrixWorld.clone().invert());
  const camQ = camera.getWorldQuaternion(new THREE.Quaternion());
  const worldTurn = camQ.clone().multiply(turn).multiply(camQ.clone().invert());
  w.position.copy(to); w.quaternion.premultiply(turn); w.visible = true;
  for (const side of ['R', 'L']) {
    if (!out[side]) continue;
    out[side] = out[side].clone().applyMatrix4(world);
    out['q' + side] = worldTurn.clone().multiply(out['q' + side]);
  }
  return out;
}

function wheelCurrent() {
  const k = heldItem || cur || 'hands';
  return Math.max(0, wheel.entries.findIndex((e) => e.k === k));
}
// página 0: armas y manos libres; página 1: comida, bebida y curación
function pageOf(e) { return e.item ? 1 : 0; }
function pageEntries() { return wheel.entries.map((e, i) => i).filter((i) => { const e = wheel.entries[i]; return pageOf(e) === wheel.page && (e.item || e.k === 'hands' || e.has()); }); }
function renderWheel() {
  const list = pageEntries(), N = list.length, R = Math.min(200, window.innerHeight * 0.32), cur0 = wheelCurrent();
  wheel.entries.forEach((e, i) => {
    const n = wheel.nodes[i], pos = list.indexOf(i);
    n.hidden = pos < 0;
    n.style.display = pos < 0 ? 'none' : '';
    if (pos < 0) return;
    const a = (pos / N) * Math.PI * 2 - Math.PI / 2;
    n.style.transform = 'translate(-50%,-50%) translate(' + Math.cos(a) * R * 1.12 + 'px,' + Math.sin(a) * R + 'px)';
    n.classList.toggle('on', i === wheel.idx);
    n.classList.toggle('empty', !e.has());
    n.classList.toggle('now', i === cur0);
    n.lastElementChild.textContent = e.info();
  });
  const e = wheel.entries[wheel.idx];
  wheel.center.innerHTML = '<small>' + WHEEL_PAGES[wheel.page] + ' · ' + (wheel.page + 1) + '/' + WHEEL_PAGES.length + '</small><strong>' + e.name + '</strong><small>' + (e.has() ? e.info() : 'No tenés') + '</small>';
}
function openWheel() {
  if (wheel.open || !P.started || P.dead || !wheel.el) return;
  aimHeld = false; fireHeld = false;
  wheel.open = true; wheel.idx = wheelCurrent(); wheel.page = pageOf(wheel.entries[wheel.idx]); wheel.vx = wheel.vy = 0;
  wheel.el.hidden = false; renderWheel();
}
function closeWheel(confirm) {
  if (!wheel.open) return;
  wheel.open = false; wheel.el.hidden = true;
  if (!confirm) return;
  const e = wheel.entries[wheel.idx];
  if (!e || !e.has()) return;
  if (e.item) selectItem(e.k);
  else if (e.k === 'hands') equip(null);
  else equip(e.k);
}
function wheelPage(dir) {
  const P2 = WHEEL_PAGES.length;
  wheel.page = (wheel.page + dir + P2) % P2;
  const list = pageEntries(), now = wheelCurrent();
  const first = list.find((i) => wheel.entries[i].has());
  wheel.idx = list.includes(now) ? now : first !== undefined ? first : list[0];
  wheel.vx = wheel.vy = 0;
  sfx.click(); renderWheel();
}
function wheelMouse(dx, dy) {
  wheel.vx += dx; wheel.vy += dy;
  const L = Math.hypot(wheel.vx, wheel.vy);
  if (L > 110) { wheel.vx *= 110 / L; wheel.vy *= 110 / L; }
  if (L < 45) return;
  const list = pageEntries(), N = list.length;
  let ang = Math.atan2(wheel.vy, wheel.vx) + Math.PI / 2;
  ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const j = list[Math.round(ang / ((Math.PI * 2) / N)) % N];
  if (j !== wheel.idx && wheel.entries[j].has()) { wheel.idx = j; renderWheel(); }
}
const vbars = {};
function ringArc(a0, a1, r, cx, rev) {
  const f = (a) => { const t = a * Math.PI / 180; return [(cx + r * Math.cos(t)).toFixed(2), (cx + r * Math.sin(t)).toFixed(2)]; };
  const [x0, y0] = f(rev ? a1 : a0), [x1, y1] = f(rev ? a0 : a1);
  return 'M' + x0 + ' ' + y0 + ' A' + r + ' ' + r + ' 0 0 ' + (rev ? 0 : 1) + ' ' + x1 + ' ' + y1;
}
const RING_DEF = [
  ['hp', 'Vida', 184, 238, false, '#e0524a', 'V'], ['food', 'Comida', 243, 297, false, '#e69a3a', 'C'], ['energy', 'Energía', 302, 356, false, '#4aa3e0', 'E'],
  ['hhp', 'Salud del caballo', 8, 86, true, '#d9534f', 'S'], ['hst', 'Resistencia del caballo', 94, 172, true, '#7fcf6a', 'R'],
];
function buildRings() {
  const box = $('minibox'); if (!box || box.querySelector('svg')) return;
  const C = 118, R = 99;
  let g = '';
  for (const [k, nm, a0, a1, rev, col, ch] of RING_DEF) {
    const d = ringArc(a0, a1, R, C, rev), am = (a0 + a1) / 2 * Math.PI / 180;
    const lx = (C + 111 * Math.cos(am)).toFixed(1), ly = (C + 111 * Math.sin(am) + 3.4).toFixed(1);
    g += '<g class="rg ' + k + '"' + (rev ? ' data-horse="1"' : '') + '><title>' + nm + '</title><path class="tr" d="' + d + '" pathLength="100"/><path class="fl" d="' + d + '" pathLength="100" stroke="' + col + '" stroke-dasharray="0 100"/><text x="' + lx + '" y="' + ly + '" fill="' + col + '">' + ch + '</text></g>';
  }
  box.insertAdjacentHTML('afterbegin', '<svg id="rings" viewBox="0 0 236 236" aria-hidden="true">' + g + '</svg>');
  for (const [k] of RING_DEF) { const el = box.querySelector('.rg.' + k); vbars[k] = { g: el, fl: el.querySelector('.fl'), last: -1 }; }
}
function updateBars() {
  const set = (k, v, col) => {
    const b = vbars[k]; if (!b || !b.g) return; const r = Math.round(clamp(v, 0, 100) * 2) / 2;
    if (b.last !== r) { b.last = r; b.fl.setAttribute('stroke-dasharray', r + ' 100'); b.g.classList.toggle('low', v < 25); }
    if (col && b.col !== col) { b.col = col; b.fl.setAttribute('stroke', col); }
  };
  set('hp', P.hp); set('food', P.food); set('energy', P.energy, P.buff > 0 ? '#ffd24a' : '#4aa3e0');
  const h = P.mount, box = vbars.hhp && vbars.hhp.g;
  if (box) {
    const on = !!h; if (vbars.hhp.on !== on) { vbars.hhp.on = on; for (const k of ['hhp', 'hst']) vbars[k].g.classList.toggle('on', on); }
    if (h) { set('hhp', h.hp); set('hst', h.stam * 100, h.tired ? '#e0824a' : '#7fcf6a'); }
  }
}
function buildHud() {
  buildRings();
  for (const id of ITEM_ORDER) {
    const it = ITEMS[id];
    const el = document.createElement('div'); el.className = 'slot ' + it.cat; el.id = 'slot-' + id;
    el.innerHTML = ICONS[id] + '<div class="nm">' + it.name + '</div><b>0</b>';
    ui.hotbar.appendChild(el);
  }
  updateHotbar();
  buildWheel();
}
function updateHotbar() {
  for (const id of ITEM_ORDER) {
    const el = document.getElementById('slot-' + id); if (!el) continue;
    el.classList.toggle('empty', !invItems[id]);
    el.lastElementChild.textContent = invItems[id];
  }
}
function applyEffect(id) {
  const it = ITEMS[id], parts = [];
  if (it.hp) { P.hp = Math.min(100, P.hp + it.hp); if (it.hp >= 10) parts.push('+' + it.hp + ' vida'); }
  if (it.food) { P.food = Math.min(100, P.food + it.food); parts.push('+' + it.food + ' comida'); }
  if (it.energy) { P.energy = Math.min(100, P.energy + it.energy); P.sprintLock = P.energy < 22 && P.sprintLock; parts.push('+' + it.energy + ' energía'); }
  if (it.buff) { P.buff = it.buff; parts.push('sin cansancio ' + it.buff + ' s'); }
  sfx.heal(); flash('heal'); say(parts.join('   '), 2400);
}
function primary() {
  if (wheel.open) { closeWheel(true); return; }
  if (heldItem) useItem(heldItem);
  else if (cur) tryFire();
  else startPunch();
}
function refreshSlots() {
  for (const id of ITEM_ORDER) { const el = document.getElementById('slot-' + id); if (el) el.classList.toggle('sel', heldItem === id); }
}
function selectItem(id) {
  if (act || P.dead) return;
  if (!invItems[id]) { say('No tenés ' + ITEMS[id].name.toLowerCase() + '. Buscá en las casas.'); return; }
  if (heldItem === id) return;
  if (heldItem) itemVM[heldItem].visible = false;
  if (cur) { prevWeapon = cur; cur = null; for (const k of Object.keys(weaponHolders)) weaponHolders[k].visible = false; }
  heldItem = id; drawT = 0; reloadT = -1;
  refreshSlots(); updateAmmoUI();
  sfx.rustle();
}
function useItem(id) {
  if (act || P.dead || !P.started) return;
  const it = ITEMS[id];
  if (!invItems[id]) { say('No tenés ' + it.name.toLowerCase() + '. Buscá en las casas.'); return; }
  if (it.cat === 'heal' && P.hp >= 99) { say('Tenés la vida completa.'); return; }
  if (it.cat === 'food' && P.food >= 96 && P.hp >= 99) { say('No tenés hambre.'); return; }
  if (it.cat === 'energy' && P.energy >= 96 && P.buff <= 0 && P.food >= 96) { say('Estás con toda la energía.'); return; }
  if (P.stance === 'prone' || P.dive >= 0) { say('Levantate para usar objetos (Espacio).'); return; }
  invItems[id]--; updateHotbar(); if (heldItem === id) updateAmmoUI();
  const u0 = IDLE_U[id], evl = useEvents(id);
  act = { kind: 'use', id, t: u0, dur: it.dur, ev: evl, evi: evl.findIndex((x) => x.u >= u0) };
  if (act.evi < 0) act.evi = evl.length;
  itemVM[id].visible = true;
  const m = itemVM[id].userData.model; m.scale.set(1, 1, 1); itemVM[id].scale.set(1, 1, 1);
}
const isVmAct = (a) => !!a && (a.kind === 'bash' || a.kind === 'skin');
function startReach(target, dur, onGrab, pk, onEnd) {
  act = { kind: 'reach', t: 0, dur, target, onGrab, pk, onEnd, grabbed: false };
  if (P.stance === 'prone') P.stance = 'crouch';
}
function startPunch() {
  if (act || P.dead || P.dive >= 0 || punchCd > 0) return;
  act = { kind: 'punch', side: punchSide, t: 0, dur: 0.44, hit: false, whoosh: false };
  punchSide = -punchSide; punchCd = 0.5;
}
function startBash() {
  if (act || P.dead || !cur || P.dive >= 0 || drawT < 0.6) return;
  const w = WEAPONS[cur];
  act = w.melee ? { kind: 'bash', t: 0, dur: w.rate + 0.12, hit: false, dmg: w.dmg, reach: w.reach, slash: true } : { kind: 'bash', t: 0, dur: 0.5, hit: false, dmg: 16, reach: 2.1 };
}
function meleeHit(reachLen, dmg = 8) {
  camera.getWorldDirection(tmpV);
  const o = camera.getWorldPosition(tmpV2);
  const p = tmpV3.copy(o);
  let hitD = reachLen + 1, hit = false;
  for (let d = 0; d < reachLen; d += 0.1) {
    p.addScaledVector(tmpV, 0.1);
    if (p.y < W.groundAt(p.x, p.z) || W.solidAt(p.x, p.y, p.z)) { hitD = d + 0.1; hit = true; break; }
  }
  const phm = rayPerson(o, tmpV, Math.min(hitD, reachLen) + 0.2);
  if (phm) { const k = hurtPerson(phm, dmg, o, tmpV); hitMarker(k); P.pitchKick += 0.02; return true; }
  const hzm = rayHorse(o, tmpV, Math.min(hitD, reachLen) + 0.2), ah0 = rayAnimal(o, tmpV, Math.min(hitD, reachLen) + 0.2);
  if (hzm && (!ah0 || hzm.t < ah0.t)) { const k = hurtHorse(hzm, dmg, o, tmpV); hitMarker(k); P.pitchKick += 0.02; return true; }
  const ah = ah0;
  if (ah) { const k = hurtAnimal(ah, dmg, o, tmpV); hitMarker(k); P.pitchKick += 0.02; return true; }
  if (cur && WEAPONS[cur].axe) { const tr = treeAlongRay(o, tmpV, reachLen); if (tr) { chopTree(tr); P.pitchKick += 0.03; return true; } }
  const wh = rayWindow(o, tmpV, hitD + 0.45);
  if (wh) {
    breakWindow(wh.w, wh.hx, wh.hy, wh.hz, tmpV);
    sfx.thud(); P.pitchKick += 0.02;
    return true;
  }
  if (hit) { spawnPuff(p.x, p.y, p.z); sfx.thud(); P.pitchKick += 0.02; return true; }
  return false;
}
// posición (en el espacio de la cámara) de la palma -> muñeca y orientación de la mano, en el mundo
const _ht = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
const _qh = new THREE.Quaternion(), _off = new THREE.Vector3();
function handTarget(side, pos, rot) {
  _eu.set(rot[0], rot[1], rot[2], 'YXZ');
  _qh.setFromEuler(_eu).multiply(QRX90b);
  _off.set(-side * 0.035, -0.06, 0).applyQuaternion(_qh);
  const p = new THREE.Vector3(pos[0] - _off.x, pos[1] - _off.y, pos[2] - _off.z);
  camera.localToWorld(p);
  const q = camera.quaternion.clone().multiply(_qh);
  return { p, q };
}
const _sh = new THREE.Vector3();
function stepAct(dt) {
  act.t += dt / act.dur;
  const u = Math.min(1, act.t);
  if (act.kind === 'use') {
    while (act.evi < act.ev.length && act.ev[act.evi].u <= u) {
      const n = act.ev[act.evi++].name;
      if (n === 'apply') applyEffect(act.id); else if (sfx[n]) sfx[n]();
    }
  } else if (act.kind === 'reach') {
    if (!act.grabbed && u >= 0.45) { act.grabbed = true; act.onGrab && act.onGrab(); }
  } else if (act.kind === 'punch') {
    if (!act.whoosh && u > 0.14) { act.whoosh = true; sfx.whoosh(); }
    if (!act.hit && u >= 0.38) { act.hit = true; meleeHit(1.9, 7); }
  } else if (act.kind === 'bash') {
    if (!act.hit && u >= 0.4) { act.hit = true; sfx.whoosh(); meleeHit(act.reach, act.dmg); }
  } else if (act.kind === 'skin') {
    if (!act.cut1 && u >= 0.3) { act.cut1 = true; sfx.whoosh(); spawnPuff(act.a.x, act.a.y + 0.3, act.a.z, 0x8f1a14); }
    if (!act.cut2 && u >= 0.62) { act.cut2 = true; sfx.whoosh(); spawnPuff(act.a.x, act.a.y + 0.3, act.a.z, 0x8f1a14); }
    if (!act.done && u >= 0.95) { act.done = true; finishSkin(act.a, act.knife); }
  }
  if (act.t >= 1) {
    const a = act; act = null;
    if (a.kind === 'use') {
      itemVM[a.id].visible = false; if (bandMesh) bandMesh.visible = false;
      if (heldItem === a.id && invItems[a.id] <= 0) { heldItem = null; refreshSlots(); if (prevWeapon && inv[prevWeapon]) equip(prevWeapon); else updateAmmoUI(); }
      else if (heldItem === a.id) { updateAmmoUI(); drawT = 0; }
    }
    else if (a.kind === 'reach') { a.onEnd && a.onEnd(); if (cur) drawT = 0; }
  }
}
function poseItem(id, o, idle) {
  const out = {}, w = itemVM[id], it = ITEMS[id];
  _eu.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ');
  w.position.set(o.pos[0], o.pos[1], o.pos[2]); w.quaternion.setFromEuler(_eu);
  if (it.shrinkX) w.userData.model.scale.set(o.scale[0], 1, 1); else w.scale.set(o.scale[0], o.scale[1], o.scale[2]);
  w.visible = o.vis;
  if (w.userData.lid) w.userData.lid.rotation.x = o.lid;
  if (bandMesh) {
    bandMesh.visible = !idle && !!o.band;
    if (bandMesh.visible) { bandMesh.position.set(-0.15, -0.215, o.band.z); bandMesh.scale.set(1, 1, o.band.len); }
  }
  if (!(idle && it.kind === 'medkit')) { const r = handTarget(1, o.R.pos, o.R.rot); out.R = r.p; out.qR = r.q; }
  if (o.L) { const l = handTarget(-1, o.L.pos, o.L.rot); out.L = l.p; out.qL = l.q; }
  return out;
}
function heldTargets(t) {
  camera.updateMatrixWorld(true);
  const o = evalUse(heldItem, IDLE_U[heldItem]);
  const mv = body.moveAmt;
  const dy = Math.sin(t * 1.7) * 0.003 + Math.sin(body.phase * 2) * 0.006 * mv - sprintK * 0.12;
  const dx = Math.cos(body.phase) * 0.004 * mv;
  const sh = (p) => [p[0] + dx, p[1] + dy, p[2]];
  o.pos = sh(o.pos); o.R = { pos: sh(o.R.pos), rot: o.R.rot };
  if (o.L) o.L = { pos: sh(o.L.pos), rot: o.L.rot };
  return poseItem(heldItem, o, true);
}
function actTargets() {
  const out = {};
  const u = Math.min(1, act.t);
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  camera.updateMatrixWorld(true);
  if (act.kind === 'use') {
    Object.assign(out, poseItem(act.id, evalUse(act.id, u), false));
  } else if (act.kind === 'reach') {
    // brazo derecho hacia el objeto, lo toma y vuelve
    body.armR.upper.getWorldPosition(_sh); camera.worldToLocal(_sh);
    const tgt = camera.worldToLocal(act.target.clone());
    const v = tgt.clone().sub(_sh), L = v.length(), maxL = 0.66;
    if (L > maxL) tgt.copy(_sh).addScaledVector(v, maxL / L);
    const rest = [0.25, -0.5, -0.3];
    const ext = ease(u / 0.45) * (1 - ease((u - 0.45) / 0.55));
    const pos = [rest[0] + (tgt.x - rest[0]) * ext, rest[1] + (tgt.y - rest[1]) * ext, rest[2] + (tgt.z - rest[2]) * ext];
    const rt = handTarget(1, pos, [0, 0, 0]); out.R = rt.p; out.qR = rt.q;
    if (act.pk && act.pk.carry) {
      const pw = camera.localToWorld(new THREE.Vector3(pos[0], pos[1], pos[2]));
      act.pk.mesh.position.copy(pw); act.pk.mesh.visible = true;
    }
  } else if (act.kind === 'punch') {
    const s = act.side;
    const G = [0.2 * s, -0.3, -0.32], Wd = [0.22 * s, -0.34, -0.2], X = [0.1 * s, -0.13, -0.58];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    let pos;
    if (u < 0.18) pos = mix(G, Wd, ease(u / 0.18));
    else if (u < 0.38) pos = mix(Wd, X, ease((u - 0.18) / 0.2));
    else pos = mix(X, G, ease((u - 0.38) / 0.62));
    const a = handTarget(s, pos, [0, 0, -s * 0.5 * ease((u - 0.18) / 0.2) * (1 - ease((u - 0.4) / 0.3))]);
    const b = handTarget(-s, [-0.2 * s, -0.3, -0.34 + 0.03 * Math.sin(u * 6)], [0, 0, 0]);
    if (s > 0) { out.R = a.p; out.qR = a.q; out.L = b.p; out.qL = b.q; } else { out.L = a.p; out.qL = a.q; out.R = b.p; out.qR = b.q; }
  }
  return out;
}

// ------------------------------------------------------------------ física del jugador
function updatePlayer(dt) {
  // mirada (acotada por cuadro para que ningún pico del mouse gire la cámara de golpe); apuntar la vuelve más fina
  const sens = 0.0021 * settings.sens * (1 - 0.4 * aimK);
  const mdx = clamp(mouseDX, -MOUSE_FRAME_MAX, MOUSE_FRAME_MAX), mdy = clamp(mouseDY, -MOUSE_FRAME_MAX, MOUSE_FRAME_MAX);
  mouseDX = mouseDY = 0;
  P.yaw -= mdx * sens;
  P.pitch = clamp(P.pitch - mdy * sens, P.stance === 'prone' ? -0.95 : -1.45, P.stance === 'prone' ? 0.8 : 1.45);
  if (P.yaw > Math.PI * 4 || P.yaw < -Math.PI * 4) P.yaw = P.yaw % (Math.PI * 2);
  if (keys.ArrowLeft) P.yaw += 1.8 * dt;
  if (keys.ArrowRight) P.yaw -= 1.8 * dt;
  P.pitchKick = damp(P.pitchKick, 0, 9, dt);
  if (P.mount) { rideStep(dt); return; }

  const sinY = Math.sin(P.yaw), cosY = Math.cos(P.yaw);
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const str = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  P.sprint = !!((keys.ShiftLeft || keys.ShiftRight) && fwd > 0 && P.stance === 'stand' && reloadT < 0 && !P.sprintLock && !aimHeld && !(act && act.kind === 'use'));
  let wishX = -sinY * fwd + cosY * str, wishZ = -cosY * fwd - sinY * str;
  const wl = Math.hypot(wishX, wishZ);
  if (wl > 0) { wishX /= wl; wishZ /= wl; }
  let speed = P.stance === 'prone' ? 1.0 : P.stance === 'crouch' ? 2.0 : P.sprint ? 6.9 : 3.5;
  if (carry) speed *= 0.62;
  if (fwd < 0) speed *= 0.65; else if (fwd === 0 && str !== 0) speed *= 0.85;
  const gAt = W.heightAt(P.x, P.z);
  if (gAt < 0.2) speed *= 0.6; // vadeando
  let nvx, nvz;
  if (P.dive >= 0) {
    P.dive += dt / 0.8;
    P.diveVx = damp(P.diveVx, 0, 2.6, dt); P.diveVz = damp(P.diveVz, 0, 2.6, dt);
    nvx = P.diveVx; nvz = P.diveVz;
    if (P.dive >= 1) P.dive = -1;
  } else {
    const acc = P.grounded ? (wl > 0 ? 30 : 24) : 5;
    P.vx = damp(P.vx, wishX * speed, acc / Math.max(speed, 1) * 1.5, dt);
    P.vz = damp(P.vz, wishZ * speed, acc / Math.max(speed, 1) * 1.5, dt);
    nvx = P.vx; nvz = P.vz;
  }
  if (P.dive >= 0) { P.vx = nvx; P.vz = nvz; }
  // movimiento con colisión
  const ox = P.x, oz = P.z, curFloor = W.floorAt(P.x, P.z) !== null;
  const pos = { x: P.x + nvx * dt, z: P.z + nvz * dt };
  W.resolve(pos, R.radius);
  for (const h of horses) {
    if (h === P.mount || Math.abs(h.x - pos.x) > 3 || Math.abs(h.z - pos.z) > 3) continue;
    h.circles(_hc);
    for (let q = 0; q < 2; q++) {
      const cx = _hc[q * 2], cz = _hc[q * 2 + 1], rr = _hc[4] + R.radius;
      const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-4; pos.x = cx + (dx / d) * rr; pos.z = cz + (dz / d) * rr; }
    }
  }
  pos.x = clamp(pos.x, -HALF + 15, HALF - 15); pos.z = clamp(pos.z, -HALF + 15, HALF - 15);
  const fl = W.floorAt(pos.x, pos.z), g2 = fl !== null ? fl : W.heightAt(pos.x, pos.z);
  const dist = Math.hypot(pos.x - ox, pos.z - oz);
  let ok = true;
  if (P.grounded && dist > 1e-4) {
    const rise = g2 - P.y;
    if (fl !== null || curFloor) { if (rise > 0.7) ok = false; }
    else if (rise > 0.1 && rise / dist > 1.15) ok = false;
    if (g2 < -1.3 && fl === null) ok = false; // agua profunda
  }
  if (ok) { P.x = pos.x; P.z = pos.z; } else {
    // deslizar por cada eje
    const tx = { x: pos.x, z: oz }, tz = { x: ox, z: pos.z };
    for (const t of [tx, tz]) {
      const f2 = W.floorAt(t.x, t.z), gg = f2 !== null ? f2 : W.heightAt(t.x, t.z), dd = Math.hypot(t.x - ox, t.z - oz);
      if (dd < 1e-5) continue;
      const rr = gg - P.y;
      if (!(rr > 0.1 && rr / dd > 1.15) && !(gg < -1.3 && f2 === null)) { P.x = t.x; P.z = t.z; break; }
    }
    P.vx *= 0.5; P.vz *= 0.5;
  }
  // vertical
  const ground = W.groundAt(P.x, P.z);
  if (P.grounded) {
    if (P.y - ground > 0.55) { P.grounded = false; P.vy = 0; }
    else P.y = damp(P.y, ground, 22, dt);
  }
  if (!P.grounded) {
    P.vy -= 15 * dt; P.y += P.vy * dt;
    if (P.y <= ground) { if (-P.vy > 10.5) damage((-P.vy - 10.5) * 9); body.onLand(-P.vy); if (-P.vy > 3) sfx.step(1.2, 'dirt'); P.y = ground; P.vy = 0; P.grounded = true; }
  }
  P.moving = Math.hypot(P.vx, P.vz) > 0.3;
}

// pasos
let lastStepIdx = 0;
function updateSteps() {
  if (P.mount) return;
  if (!P.grounded || !P.moving) return;
  const idx = Math.floor(body.phase / Math.PI);
  if (idx !== lastStepIdx) {
    lastStepIdx = idx;
    const v = P.stance === 'prone' ? 0.3 : P.stance === 'crouch' ? 0.35 : P.sprint ? 1.0 : 0.65;
    sfx.step(v, W.floorAt(P.x, P.z) !== null ? 'floor' : 'dirt');
    if (P.sprint && W.floorAt(P.x, P.z) === null) {   // polvo o nieve levantada al correr
      const sn = W.snowAt(P.x, P.z) > 0.5, road = W.roadDist && W.roadDist(P.x, P.z, 4) < 2.8;
      if (sn || road) spawnPuff(P.x - Math.sin(P.yaw) * -0.3 + (Math.random() - 0.5) * 0.3, P.y + 0.06, P.z - Math.cos(P.yaw) * -0.3 + (Math.random() - 0.5) * 0.3, sn ? 0xf2f6fa : 0xa88f6a);
    }
  }
}

// ------------------------------------------------------------------ cámara, cuerpo y arma
const camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
function updateView(dt, t) {
  body.root.position.set(P.x, P.y, P.z);
  body.root.rotation.set(0, P.yaw, 0);
  body.updatePose(dt, {
    yaw: P.yaw, pitch: P.pitch, vx: P.vx, vz: P.vz, grounded: P.grounded, stance: P.stance, sprint: P.sprint, dive: P.dive,
  });
  const eye = body.computeEye();
  const strafe = insp.on ? 0 : (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  P.roll = damp(P.roll, -strafe * 0.025 * (P.stance === 'prone' ? 0 : 1), 8, dt);
  // apuntar: el clic derecho sostenido acerca el arma al centro de la vista y cierra un poco el campo visual
  const aiming = !!(cur && !WEAPONS[cur].melee && !heldItem && !insp.on && (locked || dragLook) && !paused && aimHeld && !act && reloadT < 0 && cooldown < 0.2 && drawT >= 0.8 && P.dive < 0);
  aimK = damp(aimK, aiming ? 1 : 0, 14, dt);
  if (!aiming && aimK < 0.004) aimK = 0;
  ui.crosshair.classList.toggle('aim', aimK > 0.55);
  const sprintFov = (P.sprint && P.moving) || P.gallop ? 6 : 0;
  const zoom = cur ? (WEAPONS[cur].zoom || 0) : 0;
  camera.fov = damp(camera.fov, 78 + sprintFov - zoom * aimK, 9, dt);
  camera.updateProjectionMatrix();
  camera.position.copy(eye);
  camera.position.y -= body.land * 0.12;
  camEuler.set(P.pitch + P.pitchKick, P.yaw, P.roll);
  camera.quaternion.setFromEuler(camEuler);
  camera.updateMatrixWorld(true);

  // visor del arma
  sprintK = damp(sprintK, P.sprint && P.moving && P.grounded ? 1 : 0, 8, dt);
  cooldown = Math.max(0, cooldown - dt);
  if (fireHeld && cur && WEAPONS[cur].auto && !WEAPONS[cur].melee && (locked || dragLook) && !paused && !wheel.open && !act) tryFire();
  recoil = damp(recoil, 0, 14, dt);
  drawT = Math.min(1, drawT + dt / 0.4);
  swayX = damp(swayX, 0, 6, dt); swayY = damp(swayY, 0, 6, dt);
  let targets = null;
  punchCd = Math.max(0, punchCd - dt);
  if (act) stepAct(dt);
  if (insp.on) targets = inspectTargets(dt);
  else if (act && !isVmAct(act)) { vm.visible = false; flashLight.intensity = 0; if (heldItem && act.kind !== 'use') itemVM[heldItem].visible = false; targets = actTargets(); }
  else if (heldItem) { vm.visible = false; flashLight.intensity = 0; targets = heldTargets(t); }
  else if (cur && weaponHolders[cur]) {
    const w = WEAPONS[cur], h = weaponHolders[cur];
    const mv = body.moveAmt, ph = body.phase;
    let rl = 0;
    if (reloadT >= 0) {
      reloadT += dt / w.reload;
      rl = Math.sin(clamp(reloadT, 0, 1) * Math.PI);
      if (reloadT >= 1) {
        reloadT = -1;
        const it = inv[cur], need = w.mag - it.ammo, take = Math.min(need, it.reserve);
        it.ammo += take; it.reserve -= take; updateAmmoUI();
      }
    }
    const lower = (1 - drawT) * 0.35;
    const bobX = Math.cos(ph) * 0.004 * mv + Math.sin(t * 1.3) * 0.0012 - sprintK * 0.08 + swayX * 0.01 - rl * 0.05;
    const bobY = Math.sin(ph * 2) * 0.006 * mv * (1 + sprintK) + Math.sin(t * 1.9) * 0.0016 - lower - sprintK * 0.07 - rl * 0.16 + swayY * 0.01;
    const bobZ = recoil * w.kick + sprintK * 0.04;
    // VM-BEGIN
    const ad = adsFor(w, h.userData);
    vm.scale.setScalar(lerp(1, ad.s, aimK));
    vm.position.set(
      lerp(w.anchor[0] + bobX, ad.x, aimK),
      lerp(w.anchor[1] + bobY, ad.y, aimK),
      lerp(w.anchor[2] + bobZ, ad.z + recoil * w.kick * 0.5, aimK)
    );
    const bk = act && act.kind === 'bash' ? Math.sin(Math.PI * clamp(act.t, 0, 1)) : act && act.kind === 'skin' ? Math.abs(Math.sin(Math.PI * 3 * clamp(act.t, 0, 1))) * 0.8 : 0;
    vm.position.z -= 0.3 * bk; vm.position.y += 0.04 * bk;
    const calm = 1 - 0.7 * aimK;
    vm.rotation.set(bk * 0.35 + recoil * 0.1 * (1 - 0.35 * aimK) - sprintK * 0.5 * calm + rl * 0.6 + swayY * 0.02 * calm, (sprintK * 0.55 + swayX * 0.02) * calm, -sprintK * 0.2 * calm + rl * 0.25);
    vm.visible = true;
    vm.updateWorldMatrix(true, true);
    const ud = h.userData;
    const hs = lerp(1, ad.s, aimK);
    body.armL.hand.scale.setScalar(hs); body.armR.hand.scale.setScalar(hs);
    // manos: el origen de la mano (muñeca) se coloca para que la palma abrace el agarre, y se orienta con el arma
    h.getWorldQuaternion(hq);
    const rx = !!w.twoHands;
    targets = {
      R: h.localToWorld(tmpV.set(0.035, -0.025 * aimK, 0.06)).clone(),
      qR: hq.clone().multiply(QRX90),
      L: (rx ? h.localToWorld(tmpV2.copy(ud.gripL).add(tmpV3.set(-0.06, -0.035 - 0.02 * aimK, 0))) : h.localToWorld(tmpV2.set(-0.035, -0.045 - 0.02 * aimK, 0.06))).clone(),
      qL: hq.clone().multiply(rx ? QRZ90 : QRX90),
    };
    if (w.melee) targets.L = undefined;
    // VM-END
    // fogonazo
    if (flashT > 0) {
      flashT -= dt;
      flashMesh.visible = true;
      flashMesh.position.copy(ud.muzzle); flashMesh.material.rotation = Math.random() * 6.28;
      flashMesh.scale.setScalar(w.flash || (rx ? 0.4 : 0.28));
      h.add(flashMesh);
      flashLight.position.copy(h.localToWorld(tmpV.copy(ud.muzzle)));
      flashLight.intensity = 25;
    } else { flashMesh.visible = false; flashLight.intensity = 0; }
  } else { vm.visible = false; flashLight.intensity = 0; }
  if (!(cur && weaponHolders[cur] && !insp.on && !heldItem && !(act && !isVmAct(act)))) { vm.scale.setScalar(1); body.armL.hand.scale.setScalar(1); body.armR.hand.scale.setScalar(1); }
  body.solveArms(dt, targets);
}

// ------------------------------------------------------------------ interiores y puertas
function updateDoors(dt) {
  for (const d of doors) {
    const near = Math.hypot(d.cx - P.x, d.cz - P.z) < 160;
    d.mesh.visible = near;
    if (!near) continue;
    const to = d.target;
    if (Math.abs(d.open - to) > 0.001) {
      d.open += Math.sign(to - d.open) * Math.min(Math.abs(to - d.open), dt * 2.2);
      d.mesh.rotation.y = d.h.yaw + d.open * 1.7;
    }
  }
}
let lampK = 0;
function updateLamp(dt) {
  const h = W.houseAt(P.x, P.z);
  let tgt = 0;
  if (h) {
    const s = h.spec;
    const [lx, lz] = W.l2w(h, s.lamp[0], s.lamp[2]);
    lampLight.position.set(lx, h.floorY + s.lamp[1] - 0.2, lz);
    tgt = 1;
    lampLight.userData.h = h;
  }
  lampK = damp(lampK, tgt, 6, dt);
  lampLight.intensity = lampK * 22;
}

// ------------------------------------------------------------------ HUD
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
function updateHUD(t) {
  const heading = (((-P.yaw) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const deg = Math.round((heading * 180) / Math.PI) % 360;
  ui.compass.textContent = DIRS[Math.round(heading / (Math.PI / 4)) % 8] + '  ' + String(deg).padStart(3, '0') + '°';
  ui.stance.textContent = P.dive >= 0 ? 'Zambullida' : P.stance === 'prone' ? (P.moving ? 'Reptando' : 'Tendido') : P.stance === 'crouch' ? 'Agachado' : P.sprint && P.moving ? 'Corriendo' : P.moving ? 'Caminando' : 'De pie';
  let near = null, nd = 1e9;
  for (const s of W.sites) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < nd) { nd = d; near = s; } }
  ui.place.textContent = near && nd < near.R + 60 ? near.name : near && near.kind === 'farm' && nd < 60 ? 'Granja' : 'Campo abierto';
  // aviso de interacción
  const pk = nearestPickup();
  let msg = '';
  if (P.mount) msg = 'E · Bajar del caballo' + (P.mount.cargo ? '  ·  X · Bajar el cuerpo' : carry ? '  ·  X · Cargar el cuerpo al caballo' : nearestBody(3.4) ? '  ·  X · Subir el cuerpo al caballo' : '');
  else if (act) msg = '';
  else if (carry) msg = nearestHorseWithin(3.6) ? 'X · Subir el cuerpo al caballo' : 'X · Soltar el cuerpo';
  else if (shopNear()) msg = 'E · Armería · comprar y vender';
  else if (nearestPerson()) { const np = nearestPerson(); msg = np.captive ? 'E · Liberar · ' + np.name() : cur && !heldItem ? 'E · Asaltar · ' + np.name() : np.name(); }
  else if (nearestBody(2.4)) { const b = nearestBody(2.4); msg = (!b.looted && b.money > 0 ? 'E · Saquear · ' : '') + 'X · Cargar el cuerpo'; }
  else if (pk) msg = 'E · Recoger ' + (pk.item ? ITEMS[pk.item].name : WEAPONS[pk.type].name);
  else { const ca = nearestCarcass(); const d = ca ? null : nearestDoor(); if (ca) msg = bestKnife() ? 'E · Faenar · ' + ca.name() : ca.name() + ' · necesitás un cuchillo para faenar'; else if (d) msg = d.target ? 'E · Cerrar puerta' : 'E · Abrir puerta'; else { const hs = nearestHorse(); if (hs) msg = 'E · Montar · ' + hs.breed.name + ' ' + hs.breed.coat; } }
  if (msg !== ui.prompt.textContent) { ui.prompt.textContent = msg; ui.prompt.hidden = !msg; }
}

// ------------------------------------------------------------------ calidad y ajustes
function applyQuality() {
  if (!renderer) return;
  const pr = (quality === 0 ? 1 : Math.min(window.devicePixelRatio || 1, quality === 1 ? 1.25 : 1.75)) * resScale;
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  sun.castShadow = quality > 0;
  if (quality > 0) { const sz = quality === 1 ? 1024 : 2048; if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } }
  if (grass) grass.group.visible = quality > 0;
}
function syncSettings() {
  document.querySelectorAll('[data-sens]').forEach((el) => { if (Number(el.value) !== settings.sens) el.value = settings.sens; });
  document.querySelectorAll('[data-sensval]').forEach((el) => { el.textContent = settings.sens.toFixed(2) + '×'; });
  document.querySelectorAll('[data-vol]').forEach((el) => { if (Number(el.value) !== settings.vol) el.value = settings.vol; });
  document.querySelectorAll('[data-volval]').forEach((el) => { el.textContent = settings.vol + '%'; });
  document.querySelectorAll('[data-quality]').forEach((el) => {
    const on = Number(el.dataset.quality) === quality;
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-qualityval]').forEach((el) => { el.textContent = QNAMES[quality].charAt(0).toUpperCase() + QNAMES[quality].slice(1); });
}
function setQuality(q, silent) {
  quality = clamp(Math.round(Number(q) || 0), 0, 2);
  settings.quality = quality;
  if (renderer) applyQuality();
  syncSettings(); saveSettings();
  if (!silent && P.started) showHint('Calidad gráfica: ' + QNAMES[quality], 1600);
}
function cycleQuality() {
  setQuality((quality + 1) % 3, true);
  showHint('Calidad gráfica: ' + QNAMES[quality], 1800);
}
function setSens(v) { settings.sens = clamp(Number(v) || 1, 0.3, 2.5); syncSettings(); saveSettings(); }
function setVol(v) { settings.vol = clamp(Math.round(Number(v) || 0), 0, 100); if (master && actx) master.gain.value = (settings.vol / 100) * 0.8; syncSettings(); saveSettings(); }



// ------------------------------------------------------------------ gente: asaltar, matar y cargar cuerpos
const people = [];
let carry = null;           // cuerpo que llevás al hombro
function spawnPeople() {
  const pr = mulberry32(60217);
  for (const s of W.sites) {
    const n = s.city ? 16 : s.kind === 'village' ? 4 : 1 + (pr() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 40; tries++) {
        const a = pr() * 6.283, d = s.city ? 8 + pr() * s.R * 0.8 : 5 + pr() * s.R * 0.7;
        const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, gy = W.groundAt(x, z);
        if (gy < 1.2 || W.houseAt(x, z) || W.solidAt(x, gy + 1, z)) continue;
        const rec = { x, z, yaw: pr() * 6.283, hx: x, hz: z, rad: s.city ? 40 : 16, look: makeLook(pr), money: 4 + Math.floor(pr() * pr() * 96), tag: s.name, site: s };
        const pe = new Person(rec, W); scene.add(pe.root); people.push(pe);
        break;
      }
    }
  }
}
// ------------------------------------------------------------------ secretos del valle: secta, asesinos, secuestrados, armerías
let STATIC_PEOPLE = 0, heat = 0, hunterT = 30, civT = 0, shopOpen = false, shopSel = null, shopTab = 'buy';
const _pl = { x: 0, z: 0, y: 0, dead: false, stealth: 1, facing: null };
_pl.facing = (x, z) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1; return (-dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw)) / d; };
function foeLos(foe, pl) {
  const ex = P.x, ey = P.y + 1.5, ez = P.z, fx = foe.x, fy = foe.y + 1.5, fz = foe.z;
  const dx = ex - fx, dy = ey - fy, dz = ez - fz, d = Math.hypot(dx, dy, dz), n = Math.min(26, Math.ceil(d / 2.5));
  for (let i = 1; i < n; i++) { const t = i / n, x = fx + dx * t, y = fy + dy * t, z = fz + dz * t; if (y < W.groundAt(x, z) + 0.1 || W.solidAt(x, y, z)) return false; }
  return true;
}
let foeWarned = false;
const foeAI = {
  player: () => { _pl.x = P.x; _pl.z = P.z; _pl.y = P.y; _pl.dead = P.dead; _pl.stealth = (P.stance === 'prone' ? 0.45 : P.stance === 'crouch' ? 0.65 : 1) * (P.sprint && P.moving ? 1.5 : 1) * (P.mount ? 1.3 : 1); return _pl; },
  los: foeLos,
  hurtPlayer: (dmg, foe) => { damage(dmg * (0.85 + Math.random() * 0.3)); if (!foeWarned) { foeWarned = true; say('¡Te atacan! Disparales o huí.', 2800); } },
  shoot: (foe, d) => {
    sfx.shot('pistol');
    spawnPuff(foe.x + Math.sin(foe.yaw) * 0.6, foe.y + 1.3, foe.z + Math.cos(foe.yaw) * 0.6, 0xffe0a0);
    const p = clamp(0.62 - d / 80, 0.14, 0.5) * (P.stance === 'crouch' ? 0.7 : P.stance === 'prone' ? 0.5 : 1) * (P.sprint && P.moving ? 0.7 : 1);
    if (Math.random() < p) damage(8 + Math.random() * 7);
    else spawnPuff(P.x + (Math.random() - 0.5) * 1.6, P.y + 0.3, P.z + (Math.random() - 0.5) * 1.6, 0xb09070);
  },
  alert: (foe) => { for (const q of people) if (q.foe && !q.dead && !q.aggro && q.grp === foe.grp && Math.hypot(q.x - foe.x, q.z - foe.z) < 40) q.provoke(); },
};
const FOEP = { cultist: { detect: 13, dmg: 13, hp: 55, m: [20, 60] }, priest: { detect: 16, dmg: 22, hp: 130, m: [150, 280] }, assassin: { detect: 18, dmg: 16, hp: 75, m: [90, 220] }, bandit: { detect: 34, dmg: 10, hp: 70, m: [30, 120] } };
function spawnSecrets() {
  const S = W.secrets, fr = mulberry32(88123);
  const mkFoe = (f, grp, cx, cz) => {
    const q = FOEP[f.kind];
    const rec = { x: f.x, z: f.z, yaw: cx !== undefined ? Math.atan2(cx - f.x, cz - f.z) : fr() * 6.283, hx: f.x, hz: f.z, rad: 5, kind: f.kind, look: makeFoeLook(f.kind, fr), money: q.m[0] + Math.floor(fr() * (q.m[1] - q.m[0])), detect: q.detect, dmg: q.dmg, hp: q.hp, cx, cz };
    const pe = new Foe(rec, W, foeAI); pe.grp = grp; scene.add(pe.root); people.push(pe);
  };
  const mkCap = (pos) => {
    const look = { ...makeLook(fr), bound: true, hat: null };
    const rec = { x: pos.x, z: pos.z, yaw: fr() * 6.283, hx: pos.x, hz: pos.z, rad: 10, look, money: 0, tag: 'secuestrado' };
    const pe = new Person(rec, W); pe.captive = true; pe.reward = 120 + Math.floor(fr() * 180);
    scene.add(pe.root); people.push(pe);
  };
  if (S) {
    if (S.cult) { S.cult.foes.forEach((f) => mkFoe(f, 'cult', S.cult.x, S.cult.z)); mkCap(S.cult.captive); }
    if (S.lair) S.lair.foes.forEach((f) => mkFoe(f, 'lair'));
    S.camps.forEach((c, i) => { c.foes.forEach((f) => mkFoe(f, 'camp' + i)); mkCap(c.captive); });
  }
  const pr = mulberry32(3301);
  for (const sh of W.shops || []) {
    const look = { ...makeLook(pr), female: false, hat: 0x3a2a1c, apron: 0xd8cfb4, vest: false };
    const rec = { x: sh.vx, z: sh.vz, yaw: sh.yaw, hx: sh.vx, hz: sh.vz, rad: 0, look, money: 220 + Math.floor(pr() * 260), tag: 'Armero' };
    const pe = new Person(rec, W); pe.vendor = sh; sh.pe = pe; scene.add(pe.root); people.push(pe);
  }
  STATIC_PEOPLE = people.length;
}
function addHeat(n) { heat = Math.min(6, heat + n); }
function vanish(pe) { pe.gone = true; pe.root.visible = false; scene.remove(pe.root); }
function respawnCivilian(i) {
  const old = people[i], s = old.rec.site;
  if (!s) { old.respT = 1e9; return; }
  for (let tries = 0; tries < 40; tries++) {
    const a = Math.random() * 6.283, d = s.city ? 8 + Math.random() * s.R * 0.8 : 5 + Math.random() * s.R * 0.7;
    const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, gy = W.groundAt(x, z);
    if (gy < 1.2 || W.houseAt(x, z) || W.solidAt(x, gy + 1, z) || Math.hypot(x - P.x, z - P.z) < 100) continue;
    const rec = { x, z, yaw: Math.random() * 6.283, hx: x, hz: z, rad: s.city ? 40 : 16, look: makeLook(Math.random), money: 4 + Math.floor(Math.random() * Math.random() * 96), tag: s.name, site: s };
    const pe = new Person(rec, W); scene.add(pe.root); people[i] = pe; return;
  }
  old.respT = 20;
}
function spawnHunter() {
  if (people.filter((q) => q.hunter && !q.dead && !q.gone).length >= 2) return false;
  for (let t = 0; t < 30; t++) {
    const a = Math.random() * 6.283, d = 42 + Math.random() * 16, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, gy = W.groundAt(x, z);
    if (gy < 1.2 || W.houseAt(x, z) || W.solidAt(x, gy + 1, z)) continue;
    const rec = { x, z, yaw: 0, hx: x, hz: z, rad: 5, kind: 'assassin', look: makeFoeLook('assassin', Math.random), money: 120 + Math.floor(Math.random() * 180), detect: 300, dmg: 18, hp: 75, aggro: true };
    const pe = new Foe(rec, W, foeAI); pe.hunter = true; pe.grp = 'hunt'; scene.add(pe.root); pe.root.visible = true;
    let slot = -1; for (let i = STATIC_PEOPLE; i < people.length; i++) if (people[i].gone) { slot = i; break; }
    if (slot >= 0) people[slot] = pe; else people.push(pe);
    return true;
  }
  return false;
}
function updateSecrets(dt) {
  if (!P.started) return;
  heat = Math.max(0, heat - dt / 90);
  if (heat >= 1.5 && !P.dead) {
    hunterT -= dt;
    if (hunterT <= 0) { if (spawnHunter()) { hunterT = 70 + Math.random() * 50; say('Alguien puso precio a tu cabeza: un sicario te sigue. Mirá a tu alrededor.', 4600); } else hunterT = 8; }
  } else hunterT = Math.max(hunterT, 20);
  civT += dt;
  if (civT < 1) return;
  const step = civT; civT = 0;
  for (let i = STATIC_PEOPLE; i < people.length; i++) { const pe = people[i]; if (pe && !pe.gone && pe.hunter && !pe.carried && !pe.onHorse) { const d = Math.hypot(pe.x - P.x, pe.z - P.z); if ((pe.dead && d > 60) || d > 190) vanish(pe); } }
  for (let i = 0; i < STATIC_PEOPLE; i++) {
    const pe = people[i];
    if (!pe || pe.foe || pe.vendor || pe.captive || pe.carried || pe.onHorse || pe === carry) continue;
    const d = Math.hypot(pe.x - P.x, pe.z - P.z);
    if (pe.gone) { pe.respT -= step; if (pe.respT <= 0 && d > 130) respawnCivilian(i); continue; }
    if (pe.freed && !pe.home && d > 140) { pe.home = true; pe.x = pe.rec.hx + 6 + Math.random() * 6; pe.z = pe.rec.hz + 6 + Math.random() * 6; pe.fleeT = 0; pe.mode = 'idle'; pe.place(); continue; }
    if (pe.dead) { pe.deadT = (pe.deadT || 0) + step; if (d > 85 && pe.deadT > 6) { vanish(pe); pe.respT = 45 + Math.random() * 70; } }
    else if (pe.robbed) { pe.robT = (pe.robT || 0) + step; if (d > 150 && pe.robT > 240) { vanish(pe); pe.respT = 8; } }
  }
}
function freeCaptive(pe, silent) {
  const done = () => {
    pe.captive = false; pe.freed = true; pe.unbind();
    let best = null, bd = 1e9;
    for (const s of W.sites) { const d = Math.hypot(s.x - pe.x, s.z - pe.z); if (d < bd) { bd = d; best = s; } }
    pe.rec.hx = best.x; pe.rec.hz = best.z; pe.rec.rad = Math.min(30, best.R * 0.5); pe.rec.tag = best.name;
    if (silent) { pe.home = true; pe.x = best.x + 7; pe.z = best.z + 7; pe.place(); return; }
    pe.fleeT = 7; pe.fleeYaw = Math.atan2(best.x - pe.x, best.z - pe.z);
  };
  if (silent) { done(); return; }
  startReach(tmpV.set(pe.x, pe.y + 0.8, pe.z).clone(), 1.5, () => {
    if (!pe.captive || pe.dead) return;
    sfx.pick(); done();
    const r = pe.reward || 150; setMoney(P.money + r); invItems.bandage++; updateHotbar();
    say('¡Gracias por salvarme! + $' + r + ' y una venda  ·  se va hacia ' + pe.rec.tag, 4600);
  }, null, null);
}
// ---- armería: comprar y vender
const SHOP_GUNS = [['pistol', 220], ['rifle', 480]];
const AMMO_PRICE = { pistol: 16, rifle: 28, revolver: 24, shotgun: 22, highpower: 32, pm9: 16, ar77: 36 };
const SHOP_FOOD = [['apple', 4], ['bread', 7], ['beans', 10], ['bandage', 18], ['medkit', 60], ['energy', 15], ['choco', 8]];
const SELL_PRICE = { madera: 2, cuero: 9, piel: 12, lana: 6, plumas: 3, hueso: 3, grasa: 4, tr_cuernos: 45, tr_astas: 60, tr_colmillos: 50, tr_garras: 70 };
function shopNear() {
  if (P.mount || carry || P.dead) return null;
  for (const sh of W.shops || []) {
    if (sh.closed || !sh.pe || sh.pe.dead || sh.pe.gone) continue;
    const dx = P.x - sh.vx, dz = P.z - sh.vz, d = Math.hypot(dx, dz);
    if (d > 4.6 || dx * Math.sin(sh.yaw) + dz * Math.cos(sh.yaw) < 1.0) continue;
    if (aimHeld && cur && !heldItem) continue;
    return sh;
  }
  return null;
}
function openShop(sh) {
  shopOpen = true; shopSel = sh; shopTab = 'buy';
  paused = true; aimHeld = false; fireHeld = false; resetLook();
  for (const k in keys) keys[k] = false;
  if (wheel.open) closeWheel(false);
  if (document.pointerLockElement) document.exitPointerLock();
  $('shopsite').textContent = sh.site;
  $('shop').hidden = false; renderShop(); sfx.door();
}
function closeShop() {
  if (!shopOpen) return;
  shopOpen = false; $('shop').hidden = true;
  paused = false; resetLook(); aimHeld = false; fireHeld = false;
  for (const k in keys) keys[k] = false;
  if (!dragLook) requestLock();
}
function shopRow(name, desc, price, btns) {
  return '<div class="sh-row"><div class="sh-nm"><b>' + name + '</b><small>' + desc + '</small></div><div class="sh-pr">' + (price !== null ? '$' + price : '') + '</div><div class="sh-bt">' + btns + '</div></div>';
}
function renderShop() {
  $('shopmoney').textContent = P.money;
  document.querySelectorAll('#shop [data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === shopTab));
  let h = '';
  if (shopTab === 'buy') {
    h += '<h4>Armas</h4>';
    for (const [k, price] of SHOP_GUNS) {
      const w = WEAPONS[k];
      h += shopRow(w.name, inv[k] ? 'Ya la tenés' : 'Cargador de ' + w.mag + ' balas · daño ' + w.dmg, inv[k] ? null : price, inv[k] ? '<button disabled>Comprada</button>' : '<button data-a="gun:' + k + '"' + (P.money < price ? ' disabled' : '') + '>Comprar</button>');
    }
    h += '<h4>Munición</h4>';
    let any = false;
    for (const k of Object.keys(AMMO_PRICE)) {
      const w = WEAPONS[k]; if (!w || w.melee || !inv[k]) continue; any = true;
      const n = w.mag * 2, price = AMMO_PRICE[k], full = inv[k].reserve >= w.reserve * 3;
      h += shopRow('Balas · ' + w.name, 'Caja de ' + n + ' · tenés ' + inv[k].reserve + ' de reserva', price, '<button data-a="ammo:' + k + '"' + (P.money < price || full ? ' disabled' : '') + '>' + (full ? 'Lleno' : 'Comprar') + '</button>');
    }
    if (!any) h += '<div class="sh-empty">Conseguí un arma de fuego para comprar munición.</div>';
    h += '<h4>Provisiones y curación</h4>';
    for (const [id, price] of SHOP_FOOD) {
      const it = ITEMS[id];
      const d = (it.hp ? '+' + it.hp + ' vida ' : '') + (it.food ? '+' + it.food + ' comida ' : '') + (it.energy ? '+' + it.energy + ' energía' : '');
      h += shopRow(it.name, d.trim() + ' · tenés ' + invItems[id], price, '<button data-a="item:' + id + '"' + (P.money < price ? ' disabled' : '') + '>Comprar</button>');
    }
    h += '<div class="sh-note">Las armas únicas del valle no se venden: hay que encontrarlas.</div>';
  } else {
    h += '<h4>Lo que cazaste y juntaste</h4>';
    let any = false;
    for (const k of Object.keys(SELL_PRICE)) {
      if (!mats[k]) continue; any = true;
      h += shopRow(MATS[k], '×' + mats[k], SELL_PRICE[k], '<button data-a="sell1:' + k + '">Vender 1</button><button data-a="sell:' + k + '">Todo ($' + SELL_PRICE[k] * mats[k] + ')</button>');
    }
    if (invItems.meat > 0) { any = true; h += shopRow('Carne fresca', '×' + invItems.meat, 8, '<button data-a="sell1:meat">Vender 1</button><button data-a="sell:meat">Todo ($' + 8 * invItems.meat + ')</button>'); }
    if (!any) h += '<div class="sh-empty">No tenés nada para vender. Faená animales con un cuchillo o talá árboles con el hacha.</div>';
  }
  $('shoplist').innerHTML = h;
}
function shopAct(a) {
  const [kind, k] = a.split(':');
  const pay = (n) => { if (P.money < n) { say('No te alcanza el dinero.', 1800); return false; } setMoney(P.money - n); return true; };
  if (kind === 'gun') { const w = WEAPONS[k], price = SHOP_GUNS.find((q) => q[0] === k)[1]; if (!inv[k] && pay(price)) { inv[k] = { ammo: w.mag, reserve: w.reserve }; sfx.pick(); say('Compraste: ' + w.name, 2600); updateHotbar(); } }
  else if (kind === 'ammo') { const w = WEAPONS[k]; if (inv[k] && inv[k].reserve < w.reserve * 3 && pay(AMMO_PRICE[k])) { inv[k].reserve += w.mag * 2; sfx.pick(); updateAmmoUI(); } }
  else if (kind === 'item') { const price = SHOP_FOOD.find((q) => q[0] === k)[1]; if (pay(price)) { invItems[k]++; sfx.pick(); updateHotbar(); } }
  else if (kind === 'sell1' || kind === 'sell') {
    const have = k === 'meat' ? invItems.meat : mats[k] || 0, n = kind === 'sell' ? have : Math.min(1, have), unit = k === 'meat' ? 8 : SELL_PRICE[k];
    if (n > 0) { if (k === 'meat') invItems.meat -= n; else mats[k] -= n; setMoney(P.money + n * unit); sfx.pick(); updateHotbar(); }
  }
  renderShop();
}
function weaponDrawn() { return !!(cur && !heldItem); }
function updatePeople(dt) {
  camera.getWorldDirection(tmpV);
  const armed = weaponDrawn() && !act;
  for (const pe of people) {
    if (pe.gone) continue;
    if (pe.carried || pe.onHorse) { if (pe.onHorse) updateCargo(pe, dt); continue; }
    const dx = pe.x - P.x, dz = pe.z - P.z;
    const cull = pe.hunter ? 300 : 200;
    if (Math.abs(dx) > cull || Math.abs(dz) > cull) { if (pe.root.visible) pe.root.visible = false; continue; }
    const d = Math.hypot(dx, dz), vis = d < 170;
    if (pe.root.visible !== vis) pe.root.visible = vis;
    if (pe.dead) { if (vis) pe.updateDead(dt); continue; }
    if (d < (pe.hunter ? 190 : 120)) {
      const facing = armed && d > 0.1 && (-dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw)) / d > 0.86 && Math.abs(tmpV.y) < 0.6;
      if (pe.captive) pe.captivePose(dt);
      else if (pe.vendor) pe.standUpdate(dt, P.x, P.z, facing);
      else if (pe.foe) pe.update(dt);
      else pe.update(dt, P.x, P.z, facing);
    }
  }
  if (carry) {
    const c = Math.cos(P.yaw), s2 = Math.sin(P.yaw), r = carry.root;
    r.position.set(P.x + c * 0.85, P.y + 1.5, P.z - s2 * 0.85);
    r.rotation.set(0, P.yaw, Math.PI / 2);
    carry.x = P.x; carry.z = P.z; carry.y = P.y;
  }
}
function scarePeople(x, z, r, secs) { for (const pe of people) if (!pe.dead && Math.hypot(pe.x - x, pe.z - z) < r) pe.scare(x, z, secs); }
function rayPerson(o, d, maxT) {
  let best = null;
  for (const pe of people) {
    if (pe.dead || pe.carried || !pe.root.visible) continue;
    const r = pe.rayHit(o, d, maxT);
    if (r && (!best || r.t < best.t)) best = { pe, t: r.t, head: r.head };
  }
  return best;
}
function hurtPerson(h, dmg, o, dir) {
  const pe = h.pe, far = Math.min(1, h.t / 120);
  const n = dmg * (h.head ? 2.5 : 1) * (1 - 0.4 * far);
  spawnPuff(o.x + dir.x * h.t, o.y + dir.y * h.t, o.z + dir.z * h.t, 0x8f1a14);
  sfx.thud();
  const dead = pe.hit(n, o.x, o.z);
  scarePeople(pe.x, pe.z, 35, 18);
  if (dead) {
    if (!pe.foe) addHeat(pe.vendor ? 2 : pe.captive ? 0.3 : 1);
    else if (pe.hunter) heat = Math.max(0, heat - 1.3);
    say('Mataste a ' + pe.name().toLowerCase() + '  ·  E saquear · X cargar el cuerpo', 3800);
  } else if (pe.foe) pe.provoke();
  return dead;
}
function nearestPerson() {
  camera.getWorldDirection(tmpV);
  let best = null, bd = 1e9;
  for (const pe of people) {
    if (pe.dead || pe.carried || pe.gone || pe.foe || !pe.root.visible) continue;
    if (pe.vendor && !(aimHeld && cur && !heldItem)) continue;
    const dx = pe.x - P.x, dz = pe.z - P.z, d = Math.hypot(dx, dz);
    if (d > 2.6) continue;
    const dot = (dx * tmpV.x + dz * tmpV.z) / (d * Math.hypot(tmpV.x, tmpV.z) + 1e-6);
    if (dot > 0.55 && d < bd) { bd = d; best = pe; }
  }
  return best;
}
function nearestBody(r = 2.4) {
  let best = null, bd = 1e9;
  for (const pe of people) {
    if (!pe.dead || pe.carried || pe.onHorse || !pe.root.visible) continue;
    const d = Math.hypot(pe.x - P.x, pe.z - P.z);
    if (d < r && d < bd) { bd = d; best = pe; }
  }
  return best;
}
const tmpMoney = () => '$' + P.money;
function setMoney(n) { P.money = n; const el = $('money'); if (el) el.textContent = '$ ' + P.money; }
function robPerson(pe) {
  if (!cur || heldItem) { say('Sacá un arma para asaltarlo (Tab).', 2400); return; }
  if (pe.robbed) { say('Ya lo asaltaste.', 1800); return; }
  if (pe.foe) return;
  pe.hands = 1; pe.mode = 'hands';
  startReach(tmpV.set(pe.x, pe.y + 1.2, pe.z).clone(), 0.9, () => {
    if (pe.dead || pe.robbed) return;
    pe.robbed = true;
    const m = pe.money; pe.money = 0;
    sfx.pick();
    if (pe.vendor) { pe.vendor.closed = true; addHeat(1.2); say('El armero cierra el local con llave. Se acabó la tienda.', 3600); } else addHeat(0.5);
    if (m > 0) { setMoney(P.money + m); say('Lo asaltaste: + $' + m + '  ·  tenés ' + tmpMoney(), 3200); }
    else say('No lleva nada encima.', 2200);
    pe.scare(P.x, P.z, 25); pe.hands = 0;
    scarePeople(pe.x, pe.z, 14, 10);
  }, null, null);
}
function lootBody(pe) {
  startReach(tmpV.set(pe.x, pe.y + 0.3, pe.z).clone(), 0.9, () => {
    if (pe.looted) return;
    pe.looted = true; const m = pe.money; pe.money = 0; sfx.pick();
    if (m > 0) { setMoney(P.money + m); say('Saqueaste el cuerpo: + $' + m, 3000); } else say('No tiene nada.', 1800);
  }, null, null);
}
function nearestHorseWithin(r) {
  let best = null, bd = r;
  for (const h of horses) { const d = Math.hypot(h.x - P.x, h.z - P.z); if (d < bd) { bd = d; best = h; } }
  return best;
}
function resetPose(pe) {
  for (const a of pe.arms) a.quaternion.identity(); for (const l of pe.legs) l.quaternion.identity(); pe.head.quaternion.identity();
}
function liftBody(pe) {
  startReach(tmpV.set(pe.x, pe.y + 0.25, pe.z).clone(), 0.9, () => {
    pe.carried = true; carry = pe; pe.limp(); sfx.pick();
    say('Cargás el cuerpo  ·  X cerca de un caballo lo sube a la montura, X lejos lo suelta', 4200);
  }, null, null);
}
function dropBody(pe, x, z, y) {
  pe.carried = false; if (carry === pe) carry = null;
  resetPose(pe);
  pe.root.scale.setScalar(pe.look.h);
  pe.root.position.set(x, y, z); pe.root.rotation.set(0, P.yaw, Math.PI / 2);
  pe.startRagdoll(P.x, P.z, 0.15);
}
function loadOnHorse(pe, h) {
  const fromCarry = carry === pe;
  startReach(tmpV.set(h.x, h.y + 1.2, h.z).clone(), 0.9, () => {
    scene.remove(pe.root);
    pe.root.updateMatrixWorld(true);
    const sp = pe.root.getWorldPosition(new THREE.Vector3()), sq = pe.root.getWorldQuaternion(new THREE.Quaternion());
    pe.carried = false; if (carry === pe) carry = null;
    h.root.updateMatrixWorld(true);
    h.root.add(pe.root);
    pe.root.scale.setScalar(pe.look.h / h.root.scale.x);
    const lp = h.root.worldToLocal(sp.clone());
    const hq = h.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    pe.cargoFrom = { p: lp, q: hq.clone().multiply(sq) };
    pe.cargoTo = { p: new THREE.Vector3(0.9, 1.22, -0.5), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0, Math.PI / 2, 'YXZ')) };
    pe.cargoT = 0; pe.onHorse = h; h.cargo = pe; resetPose(pe); pe.limp();
    sfx.thud();
    say('Cuerpo sobre el caballo  ·  X desde el caballo lo baja', 3200);
  }, null, null);
}
function updateCargo(pe, dt) {
  const f = pe.cargoFrom, t = pe.cargoTo;
  if (pe.cargoT < 1) {
    pe.cargoT = Math.min(1, pe.cargoT + dt / 0.7);
    const k = pe.cargoT * pe.cargoT * (3 - 2 * pe.cargoT);
    pe.root.position.lerpVectors(f.p, t.p, k); pe.root.position.y += Math.sin(Math.PI * k) * 0.55;
    pe.root.quaternion.slerpQuaternions(f.q, t.q, k);
  } else { pe.root.position.copy(t.p); pe.root.quaternion.copy(t.q); }
}
function unloadHorse(h) {
  const pe = h.cargo; if (!pe) return;
  pe.root.updateMatrixWorld(true);
  const wp = pe.root.getWorldPosition(new THREE.Vector3());
  h.root.remove(pe.root); scene.add(pe.root);
  h.cargo = null; pe.onHorse = null;
  const c = Math.cos(h.yaw), s2 = Math.sin(h.yaw);
  const x = h.x + c * 1.4, z = h.z - s2 * 1.4;
  dropBody(pe, x, z, Math.max(W.groundAt(x, z) + 0.4, wp.y - 0.6));
  say('Bajaste el cuerpo.', 1800);
}
function carryAction() {
  if (act || P.dead) return;
  if (P.mount) {
    const h = P.mount;
    if (h.cargo) { unloadHorse(h); return; }
    if (carry) { loadOnHorse(carry, h); return; }
    const bd = nearestBody(3.4);
    if (bd) { loadOnHorse(bd, h); return; }
    say('No hay ningún cuerpo cerca.', 1800); return;
  }
  if (carry) {
    const h = nearestHorseWithin(3.6);
    if (h && !h.cargo) { loadOnHorse(carry, h); return; }
    const x = P.x - Math.sin(P.yaw) * 0.9, z = P.z - Math.cos(P.yaw) * 0.9;
    dropBody(carry, x, z, Math.max(W.groundAt(x, z) + 0.45, P.y + 0.6)); say('Soltaste el cuerpo.', 1500); return;
  }
  const hh = nearestHorseWithin(3.0);
  if (hh && hh.cargo) { say('Montá para bajarlo, o X desde la montura.', 2200); return; }
  const bd = nearestBody(2.4);
  if (bd) liftBody(bd); else say('Acercate a un cuerpo para cargarlo.', 1600);
}
// ------------------------------------------------------------------ tala de árboles (hacha)
const treeGrid = new Map();
const TG = 8;
function buildTreeGrid() {
  treeGrid.clear();
  W.trees.forEach((t, i) => { t.i = i; const k = Math.floor(t.x / TG) + ',' + Math.floor(t.z / TG); let a = treeGrid.get(k); if (!a) treeGrid.set(k, a = []); a.push(t); });
}
function treeNear(x, y, z) {
  const cx = Math.floor(x / TG), cz = Math.floor(z / TG);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const a = treeGrid.get((cx + dx) + ',' + (cz + dz)); if (!a) continue;
    for (const t of a) {
      if (t.fell) continue;
      const r = 0.34 * t.s + 0.12;
      if ((t.x - x) ** 2 + (t.z - z) ** 2 < r * r && y > t.y - 0.2 && y < t.y + 7 * t.s) return t;
    }
  }
  return null;
}
function treeAlongRay(o, d, reach) {
  for (let s = 0.3; s <= reach; s += 0.2) { const t = treeNear(o.x + d.x * s, o.y + d.y * s, o.z + d.z * s); if (t) return t; }
  return null;
}
const fallingTrees = [];
function chopTree(t) {
  t.hp = (t.hp ?? Math.round(4 + t.s * 3)) - 1;
  spawnPuff(P.x - Math.sin(P.yaw) * 1.2, t.y + 1.2, P.z - Math.cos(P.yaw) * 1.2, 0xc99a62);
  sfx.thud();
  t.shake = 0.35;
  if (t.hp <= 0) fellTree(t, false);
  else if (t.hp === 2) say('El árbol cruje…', 1400);
}
function fellTree(t, quiet) {
  if (t.fell) return;
  t.fell = true;
  if (t.col) t.col.r = 0.01;
  inst.hide(t.h);
  // tocón
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * t.s, 0.34 * t.s, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.95 }));
  stump.position.set(t.x, t.y + 0.15, t.z); scene.add(stump);
  if (quiet) return;
  // el árbol cae hacia donde mira el jugador
  const dx = t.x - P.x, dz = t.z - P.z, dl = Math.hypot(dx, dz) || 1;
  const g = new THREE.Group();
  for (const part of inst.kinds['tree' + t.k].parts) { const m = new THREE.Mesh(part.geo, M[part.key]); m.frustumCulled = false; g.add(m); }
  g.position.set(t.x, t.y - 0.1, t.z); g.rotation.order = 'YXZ'; g.rotation.y = t.r; g.scale.set(t.s, t.s, t.s);
  scene.add(g);
  fallingTrees.push({ g, t, ax: dz / dl, az: -dx / dl, a: 0, v: 0.1, done: false });
  sfx.whoosh();
}
const _qf = new THREE.Quaternion(), _axf = new THREE.Vector3(), _q0 = new THREE.Quaternion();
function updateFalling(dt) {
  for (let i = fallingTrees.length - 1; i >= 0; i--) {
    const f = fallingTrees[i];
    f.v += dt * (0.5 + f.a * 3.2); f.a = Math.min(1.5, f.a + f.v * dt);
    _axf.set(f.ax, 0, f.az); _qf.setFromAxisAngle(_axf, -f.a);
    _q0.setFromAxisAngle(_up0, f.t.r);
    f.g.quaternion.copy(_qf).multiply(_q0);
    if (f.a >= 1.5 && !f.done) {
      f.done = true; f.wait = 1.8;
      sfx.thud(); spawnPuff(f.t.x + f.ax * 3, f.t.y + 0.5, f.t.z + f.az * 3, 0xa89a7a);
      const n = Math.round(3 + f.t.s * 3);
      mats.madera = (mats.madera || 0) + n;
      say('+ ' + n + ' × Madera  ·  la ves en Pausa > Armas y provisiones', 3200);
    }
    if (f.done) { f.wait -= dt; if (f.wait <= 0) { scene.remove(f.g); fallingTrees.splice(i, 1); } }
  }
  for (const t of shaking) { /* reservado */ }
}
const _up0 = new THREE.Vector3(0, 1, 0), shaking = [];
// ------------------------------------------------------------------ guardado de partida
const SAVE_KEY = 'valleGrande.save.v1';
let lastSaveT = 0, saveAcc = 0;
function readSave() { try { const r = localStorage.getItem(SAVE_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function collectSave() {
  const sv = { v: 1, t: Date.now(), seed: W.seed || 0 };
  sv.P = { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch, hp: P.hp, food: P.food, energy: P.energy };
  sv.inv = {}; for (const k of Object.keys(inv)) sv.inv[k] = inv[k] ? { ammo: inv[k].ammo, reserve: inv[k].reserve } : null;
  sv.cur = cur || prevWeapon || null;
  sv.items = { ...invItems }; sv.mats = { ...mats };
  sv.taken = []; pickups.forEach((p, i) => { if (p.taken) sv.taken.push(i); });
  sv.win = []; winList.forEach((w, i) => { if (w.broken) sv.win.push(i); });
  sv.felled = []; for (const t of W.trees) if (t.fell) sv.felled.push(t.i);
  sv.money = P.money; sv.pd = []; people.forEach((pe, i) => { if (i < STATIC_PEOPLE && (pe.dead || pe.robbed) && !pe.gone) sv.pd.push([i, pe.dead ? 1 : 0, pe.looted ? 1 : 0, pe.robbed ? 1 : 0, pe.money]); });
  sv.heat = heat; sv.cp = []; people.forEach((pe, i) => { if (pe.freed && i < STATIC_PEOPLE) sv.cp.push(i); }); sv.sc = (W.shops || []).filter((q) => q.closed).map((q) => q.id);
  sv.hd = []; horses.forEach((h, i) => { if (h.dead) sv.hd.push(i); });
  sv.dead = []; animals.forEach((a, i) => { if (a.dead) sv.dead.push([i, a.looted ? 1 : 0]); });
  return sv;
}
function describeSave(sv) {
  if (!sv) return 'Todavía no hay partida guardada';
  const d = new Date(sv.t), p2 = (n) => String(n).padStart(2, '0');
  return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' · posición ' + Math.round(sv.P.x) + ' · ' + Math.round(sv.P.z) + ' · vida ' + Math.round(sv.P.hp);
}
function refreshSaveUI() {
  const sv = readSave();
  const a = $('saveinfo'); if (a) a.textContent = describeSave(sv);
  const b = $('savesub'); if (b) b.textContent = sv ? 'Último: ' + new Date(sv.t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : 'Retomás donde estabas';
}
function writeSave(manual) {
  if (!P.started || P.dead || P.hp <= 0) { if (manual) say('No se puede guardar ahora.'); return false; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(collectSave())); lastSaveT = Date.now(); refreshSaveUI(); if (manual) { say('Partida guardada', 2200); sfx.pick(); } return true; }
  catch (e) { if (manual) say('No se pudo guardar en este navegador.', 3200); return false; }
}
function applySave(sv) {
  if (!sv || sv.v !== 1) return false;
  P.x = sv.P.x; P.z = sv.P.z; P.yaw = sv.P.yaw; P.pitch = sv.P.pitch;
  P.y = Math.max(sv.P.y, W.groundAt(P.x, P.z)); P.vx = P.vz = P.vy = 0; P.grounded = true; P.stance = 'stand';
  P.hp = Math.max(25, sv.P.hp); P.food = sv.P.food; P.energy = sv.P.energy;
  for (const k of Object.keys(inv)) inv[k] = sv.inv && sv.inv[k] ? { ammo: sv.inv[k].ammo, reserve: sv.inv[k].reserve } : null;
  for (const k of Object.keys(invItems)) invItems[k] = (sv.items && sv.items[k]) || 0;
  for (const k of Object.keys(mats)) delete mats[k];
  Object.assign(mats, sv.mats || {});
  for (const i of sv.taken || []) { const p = pickups[i]; if (p) { p.taken = true; p.carry = false; p.mesh.visible = false; } }
  for (const i of sv.win || []) { const w = winList[i]; if (w && !w.broken) { w.broken = true; if (w.spec) w.spec.broken = true; w.mesh.visible = false; if (w.rim) w.rim.visible = true; } }
  setMoney(sv.money || 0);
  for (const i of sv.hd || []) { const h = horses[i]; if (h && !h.dead) { h.hp = 0; h.dead = true; h.fall = 1; h.rec.tied = false; } }
  heat = sv.heat || 0;
  for (const id of sv.sc || []) { const q = (W.shops || [])[id]; if (q) q.closed = true; }
  for (const i of sv.cp || []) { const pe = people[i]; if (pe && pe.captive) freeCaptive(pe, true); }
  for (const [i, dead, looted, robbed, money] of sv.pd || []) {
    const pe = people[i]; if (!pe) continue;
    pe.robbed = !!robbed; pe.looted = !!looted; pe.money = money;
    if (dead && !pe.dead) { pe.hp = 0; pe.die(pe.x + 1, pe.z); for (let n = 0; n < 240 && pe.rd && !pe.rd.frozen; n++) pe.stepRagdoll(0.05); }
  }
  for (const i of sv.felled || []) { const t = W.trees[i]; if (t && !t.fell) fellTree(t, true); }
  for (const [i, looted] of sv.dead || []) {
    const a = animals[i]; if (!a || a.dead) continue;
    a.hp = 0; a.die(a.x + 1, a.z);
    for (let n = 0; n < 240 && a.rd && !a.rd.frozen; n++) a.stepRagdoll(0.05);
    if (looted) { a.looted = true; a.skin(); }
  }
  cur = null; for (const k of Object.keys(weaponHolders)) weaponHolders[k].visible = false;
  if (sv.cur && inv[sv.cur]) equip(sv.cur); else updateAmmoUI();
  updateHotbar();
  return true;
}
// ------------------------------------------------------------------ pausa estilo western (RDR)
let pauseSel = 0;
const pauseTabEls = () => Array.from(document.querySelectorAll('#pause [data-ptab]'));
function setPauseTab(idx, focus) {
  const tabs = pauseTabEls();
  if (!tabs.length) return;
  pauseSel = ((idx % tabs.length) + tabs.length) % tabs.length;
  const key = tabs[pauseSel].dataset.ptab;
  tabs.forEach((b, i) => {
    const on = i === pauseSel;
    b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'true' : 'false');
    if (on && focus) b.focus({ preventScroll: true });
  });
  document.querySelectorAll('#pause [data-ppanel]').forEach((p) => { p.hidden = p.dataset.ppanel !== key; });
  const c = document.querySelector('#pause .rdr-content'); if (c) c.scrollTop = 0;
}
function pauseMove(d) { setPauseTab(pauseSel + d, false); sfx.click(); }
function pauseActivate() {
  const t = pauseTabEls()[pauseSel];
  if (!t) return;
  if (t.dataset.act === 'resume') { resumeGame(); return; }
  setPauseTab(pauseSel, true); sfx.click();
}
function refreshPause() {
  refreshSaveUI();
  const place = ui.place && ui.place.textContent ? ui.place.textContent : 'Valle Grande';
  const pl = $('pauseplace'); if (pl) pl.textContent = place;
  const ps = $('pausepos'); if (ps) ps.textContent = Math.round(P.x) + ' · ' + Math.round(P.z);
  const pv = $('pausevitals');
  if (pv) pv.innerHTML = '<span class="pv hp"><i>Vida</i><b>' + Math.max(0, Math.round(P.hp)) + '</b></span><span class="pv food"><i>Comida</i><b>' + Math.round(P.food) + '</b></span><span class="pv energy"><i>Energía</i><b>' + Math.round(P.energy) + '</b></span>';
  const pw = $('pauseweapon');
  if (pw) {
    if (heldItem) pw.textContent = ITEMS[heldItem].name + ' · ×' + invItems[heldItem];
    else if (cur && inv[cur]) { const w = WEAPONS[cur], it = inv[cur]; pw.textContent = w.melee ? w.name : w.name + ' · ' + it.ammo + ' / ' + it.reserve; }
    else pw.textContent = 'Manos libres';
  }
  const ar = $('pauseArsenal');
  if (ar) {
    let h = '<div class="ar-col"><h3>Armas</h3>';
    for (const k of WEAPON_ORDER) {
      const w = WEAPONS[k], it = inv[k];
      h += '<div class="ar-row' + (it ? ' has' : '') + (cur === k ? ' cur' : '') + '"><div class="ar-top"><span class="an">' + w.name + '</span><span class="as">' + (it ? (w.melee ? 'En tu poder' : it.ammo + ' / ' + it.reserve) : 'Sin encontrar') + '</span></div><small>' + w.where + '</small></div>';
    }
    h += '</div><div class="ar-col"><h3>Provisiones</h3>';
    for (const id of ITEM_ORDER) {
      const it = ITEMS[id];
      h += '<div class="ar-row' + (invItems[id] ? ' has' : '') + '"><div class="ar-top"><span class="an">' + it.name + '</span><span class="as">×' + (invItems[id] || 0) + '</span></div></div>';
    }
    h += '<h3 style="margin-top:14px">Botín</h3>';
    const mk = Object.keys(MATS).filter((k) => mats[k]);
    h += mk.length ? mk.map((k) => '<div class="ar-row has"><div class="ar-top"><span class="an">' + MATS[k] + '</span><span class="as">×' + mats[k] + '</span></div></div>').join('') : '<div class="ar-row"><small>Faená animales con un cuchillo para juntar cuero, huesos, grasa y trofeos.</small></div>';
    h += '</div>';
    ar.innerHTML = h;
  }
  const pm = $('pausemap');
  if (pm && mapCanvas) drawBigCanvas(pm);
}
function showPause() {
  paused = true; aimHeld = false; fireHeld = false; resetLook();
  for (const k in keys) keys[k] = false;
  if (wheel.open) closeWheel(false);
  if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
  ui.pause.hidden = false;
  syncSettings(); refreshPause(); setPauseTab(0, false);
}
function resumeGame() {
  if (!P.started) return;
  paused = false; ui.pause.hidden = true; resetLook(); aimHeld = false; fireHeld = false;
  keys && Object.keys(keys).forEach((k) => (keys[k] = false));
  if (dragLook) return; // el navegador no da captura de mouse: se sigue mirando con arrastre
  requestLock();
}
function initMenu() {
  document.querySelectorAll('[data-sens]').forEach((el) => el.addEventListener('input', () => setSens(el.value)));
  document.querySelectorAll('[data-vol]').forEach((el) => el.addEventListener('input', () => setVol(el.value)));
  document.querySelectorAll('[data-quality]').forEach((el) => el.addEventListener('click', () => setQuality(Number(el.dataset.quality))));
  const shopEl = $('shop');
  if (shopEl) {
    shopEl.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'shopclose') { closeShop(); return; }
      if (t.dataset.st) { shopTab = t.dataset.st; renderShop(); return; }
      if (t.dataset.a && !t.disabled) shopAct(t.dataset.a);
    });
  }
  const pr = $('pauseresume'); if (pr) pr.addEventListener('click', (e) => { e.stopPropagation(); resumeGame(); });
  document.querySelectorAll('#pause [data-ptab]').forEach((b, i) => {
    b.addEventListener('click', () => { if (b.dataset.act === 'resume') { resumeGame(); return; } setPauseTab(i, false); });
  });
  window.addEventListener('keydown', (e) => {
    if (!P.started) return;
    if (paused && shopOpen) {
      if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) closeShop(); }
      return;
    }
    if (paused) {
      const a = document.activeElement;
      const inField = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
      if (e.code === 'Escape') {
        // si la pausa viene de que el navegador soltó el mouse con Esc, ignorar ese mismo Esc
        if (performance.now() - escExitAt < 350) return;
        e.preventDefault(); resumeGame();
      } else if ((e.code === 'ArrowDown' || e.code === 'ArrowUp') && !inField) {
        e.preventDefault(); if (!e.repeat) pauseMove(e.code === 'ArrowDown' ? 1 : -1);
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        if (a && (a.tagName === 'BUTTON' || a.tagName === 'INPUT')) return; // el botón enfocado actúa solo
        e.preventDefault(); if (!e.repeat) pauseActivate();
      } else if (e.code === 'Tab') {
        // deja que el focus recorra los controles del menú (sliders, botones)
      }
      return;
    }
    if (e.code === 'Escape' && !insp.on) { aimHeld = false; paused = true; showPause(); resetLook(); }
  });
  syncSettings();
}

// ------------------------------------------------------------------ arranque
async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    ui.loading.hidden = true; ui.err.hidden = false; ui.err.textContent = 'Este navegador no puede iniciar WebGL, necesario para el juego.'; return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.debug.onShaderError = (gl, program, vs, fs) => { console.warn('Shader fallido, uso materiales simples'); G.disablePatches(); };
  ui.app.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); try { writeSave(false); } catch (err) { /* nada */ } });
  renderer.domElement.addEventListener('webglcontextrestored', () => { location.reload(); });

  scene = new THREE.Scene();
  const FOG = 0xc2d6e8;
  scene.fog = new THREE.Fog(FOG, 90, 720);
  scene.background = new THREE.Color(FOG);
  camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.04, 2200);
  scene.add(camera);
  camera.add(vm);

  hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5b4d36, 1.05);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff0d8, 2.8);
  const sunDir = new THREE.Vector3(0.55, 0.62, 0.38).normalize();
  sun.userData.dir = sunDir;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 10; sc.far = 330;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.045;
  scene.add(sun); scene.add(sun.target);
  lampLight = new THREE.PointLight(0xffc98a, 0, 13, 2); scene.add(lampLight);
  flashLight = new THREE.PointLight(0xffd9a0, 0, 16, 2); scene.add(flashLight);

  setProgress(0.02, 'Creando texturas');
  await nextFrame();
  T = createTextures();
  const maxA = renderer.capabilities.getMaxAnisotropy();
  for (const t of Object.values(T)) t.anisotropy = Math.min(8, maxA);
  M = G.createMaterials(T, timeU);
  terrainMat = G.createTerrainMaterial(T);

  setProgress(0.05, 'Generando el mundo');
  W = await createWorld(20241214, (p, l) => setProgress(0.05 + p * 0.45, l));
  window.__world = W;
  await nextFrame();

  setProgress(0.52, 'Modelando casas y árboles');
  await nextFrame();
  inst = new G.Instancer(scene, M);
  // Cada casa tiene su propio plano: se modela una vez por vivienda y se fusiona por zona y material
  housesBatch = new G.StaticBatcher(scene, M);
  {
    const partsByKey = new Map();
    for (const h of W.houses) if (!partsByKey.has(h.spec.key)) partsByKey.set(h.spec.key, G.buildHouse(h.spec));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), YA = new THREE.Vector3(0, 1, 0);
    for (const h of W.houses) {
      q.setFromAxisAngle(YA, h.yaw); v3.set(h.x, h.floorY, h.z);
      m4.compose(v3, q, one);
      housesBatch.addParts('z' + Math.floor(h.x / 90) + '_' + Math.floor(h.z / 90), partsByKey.get(h.spec.key), m4, { view: 900, shadow: 135 });
    }
    housesBatch.finalize();
  }
  const BIG_PROPS = new Set(['church', 'townhall', 'saloon', 'fountain', 'tower', 'bunker', 'ruin', 'hut', 'gunshop', 'cultcircle', 'lair']);
  for (let k = 0; k < 3; k++) inst.defineKind('tree' + k, G.buildTree(k), 420, 85);
  for (let k = 0; k < 2; k++) inst.defineKind('bush' + k, G.buildBush(k), 170, 0);
  for (let k = 0; k < 3; k++) inst.defineKind('rock' + k, G.buildRock(k), 460, 0);
  for (const name of Object.keys(G.PROPS)) {
    const gb = new G.GB(); G.PROPS[name](gb);
    const geos = gb.build();
    inst.defineKind(name, Object.keys(geos).map((k) => ({ key: k, geo: geos[k], cast: true })), BIG_PROPS.has(name) ? 650 : 230, BIG_PROPS.has(name) ? 140 : 60);
  }
  for (const t of W.trees) t.h = inst.place('tree' + t.k, t.x, t.y - 0.1, t.z, t.r, t.s, t.s * (0.92 + (t.tint - 0.85)), W.snowAt(t.x, t.z) > 0.5 ? 2.6 : t.tint);
  for (const b of W.bushes) inst.place('bush' + b.k, b.x, b.y - 0.05, b.z, b.r, b.s, b.s, W.snowAt(b.x, b.z) > 0.5 ? 2.4 : 1);
  for (const r of W.rocks) inst.place('rock' + r.k, r.x, r.y - 0.08, r.z, r.r, r.s, r.s * 0.9, 0.85 + (r.s % 0.3));
  for (const p of W.props) inst.place(p.t, p.x, W.heightAt(p.x, p.z), p.z, p.yaw, p.s, p.s, 1);
  inst.finalize();
  buildTreeGrid();
  // caballos
  for (const rec of W.horses || []) { const hz = new Horse(rec, W); scene.add(hz.root); horses.push(hz); }
  for (const rec of W.animals || []) { const an = new Animal(rec, W); scene.add(an.root); animals.push(an); }
  spawnPeople();
  spawnSecrets();
  if (W.lobizon) {
    lobizon = new Lobizon(W, W.lobizon, { canSee: canSeeP, scare: triggerScare, howl: () => sfx.howl(), growl: () => sfx.growl(), playerDead: () => P.dead });
    scene.add(lobizon.root);
  }
  initSnow();
  setProgress(0.66, 'Colocando puertas y carteles');
  await nextFrame();

  // puertas (geometría propia por casa, con el color de su paleta)
  const doorGeos = new Map();
  for (const h of W.houses) {
    const s = h.spec;
    let dg = doorGeos.get(s.key);
    if (!dg) { dg = G.buildDoor(s); doorGeos.set(s.key, dg); }
    const mesh = new THREE.Mesh(dg, M.wood);
    const [hx, hz] = W.l2w(h, s.door.x - s.door.w / 2 + 0.02, s.D / 2 - s.T / 2);
    mesh.position.set(hx, h.floorY, hz);
    mesh.rotation.y = h.yaw;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = true;
    scene.add(mesh);
    const [cx, cz] = W.l2w(h, s.door.x, s.D / 2 - s.T / 2);
    const d = { h, mesh, open: 0, target: 0, cx, cz, cy: h.floorY + 1.0, box: h.boxes.find((b) => b.door) };
    h.doorObj = d; doors.push(d);
  }
  // ventanas rompibles
  buildWindows();
  for (const sg of W.signs) {
    const m = G.createSign(signTexture(sg.text));
    m.position.set(sg.x, W.heightAt(sg.x, sg.z), sg.z); m.rotation.y = sg.yaw;
    scene.add(m);
  }

  // cielo, agua, nubes
  sky = G.createSky(); scene.add(sky);
  sky.material.uniforms.uSunDir.value.copy(sunDir);
  water = G.createWater(T); scene.add(water);
  clouds = G.createClouds(T); scene.add(clouds);
  grass = new G.GrassSystem(scene, M, W);
  body = new Body();
  scene.add(body.root);
  // objetos de supervivencia: modelos en mano y en el mundo
  const AXZ = new THREE.Vector3(0, 0, 1);
  for (const id of ITEM_ORDER) {
    const it = ITEMS[id];
    const model = buildItemModel(id, M);
    const hold = new THREE.Quaternion().setFromAxisAngle(AXZ, it.hold || 0);
    model.quaternion.copy(hold);
    model.position.set(0, it.size[1] / 2, 0).applyQuaternion(hold).negate();
    model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    const wrap = new THREE.Group();
    wrap.add(model); wrap.visible = false;
    wrap.userData = { model, lid: model.userData.lid || null };
    camera.add(wrap); itemVM[id] = wrap;
  }
  {
    const bg = new THREE.CylinderGeometry(0.06, 0.06, 0.14, 16, 1, true); bg.rotateX(Math.PI / 2);
    const col = new Float32Array(bg.attributes.position.count * 3).fill(0.95); bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    bandMesh = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
    bandMesh.visible = false; bandMesh.frustumCulled = false; camera.add(bandMesh);
  }

  // fogonazo
  flashMesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.flash, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  flashMesh.visible = false;

  setProgress(0.72, 'Cargando armas');
  await nextFrame();
  await loadWeapons();
  for (const name of Object.keys(WEAPONS)) {
    const h = models[name];
    h.visible = false; weaponHolders[name] = h; vm.add(h);
  }
  // armas sobre las mesas: las del cazador y las tres piezas únicas del valle
  const pv = new THREE.Vector3();
  function posedBox(bb, q) {
    const b = new THREE.Box3();
    for (let i = 0; i < 8; i++) {
      pv.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyQuaternion(q);
      b.expandByPoint(pv);
    }
    return b;
  }
  for (const h of W.houses) {
    for (const sp of h.spec.pickups || []) {
      if (sp.type === 'revolver' || sp.type === 'shotgun' || sp.type === 'highpower') continue;   // ahora están en lugares especiales
      const mesh = prepareWeaponClone(sp.type);
      if (sp.rest) {
        // arma nueva: apoyada de costado, centrada en el punto (sp.x, sp.z) y con la base sobre la mesa
        mesh.rotation.order = 'YXZ';
        mesh.rotation.set(0, sp.ry || 0, sp.roll == null ? Math.PI / 2 : sp.roll);
        const bb = posedBox(mesh.userData.bb, new THREE.Quaternion().setFromEuler(mesh.rotation));
        const [wx, wz] = W.l2w(h, sp.x - (bb.min.x + bb.max.x) / 2, sp.z - (bb.min.z + bb.max.z) / 2);
        mesh.position.set(wx, h.floorY + sp.y - bb.min.y + 0.004, wz);
        mesh.rotation.y = h.yaw + (sp.ry || 0);
        mesh.visible = false;
        scene.add(mesh);
        pickups.push({ type: sp.type, x: wx, y: mesh.position.y + 0.06, z: wz, mesh, taken: false });
        continue;
      }
      const [wx, wz] = W.l2w(h, sp.x, sp.z);
      mesh.position.set(wx, h.floorY + sp.y, wz);
      mesh.rotation.y = h.yaw + (sp.type === 'rifle' ? Math.PI / 2 : 0) + sp.ry;
      if (sp.type === 'pistol') mesh.rotation.z = Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      pickups.push({ type: sp.type, x: wx, y: h.floorY + sp.y + 0.05, z: wz, mesh, taken: false });
    }
  }

  // cuchillos únicos: cada uno sobre una caja de su campamento
  for (const k of W.knives || []) {
    const mesh = prepareWeaponClone(k.type);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(0, k.yaw, Math.PI / 2);
    const bb = posedBox(mesh.userData.bb, new THREE.Quaternion().setFromEuler(mesh.rotation));
    mesh.position.set(k.x - (bb.min.x + bb.max.x) / 2, k.y - bb.min.y + 0.004, k.z - (bb.min.z + bb.max.z) / 2);
    mesh.visible = false;
    scene.add(mesh);
    pickups.push({ type: k.type, x: k.x, y: k.y + 0.08, z: k.z, mesh, taken: false, camp: true });
  }

  // hacha clavada en la pared de una casa de Villa Real
  {
    const city = W.sites.find((q) => q.city);
    if (city) {
      const hs = W.houses.filter((h) => h.site === city.id).sort((a, b) => Math.hypot(a.x - city.x, a.z - city.z) - Math.hypot(b.x - city.x, b.z - city.z));
      const h = hs.find((q) => Math.hypot(q.x - city.x, q.z - city.z) > 14) || hs[hs.length - 1];
      if (h) {
        const sp = h.spec, [qx, qz] = W.l2w(h, sp.W / 2, 0.4);
        const nx = h.c, nz = -h.s;                                   // normal exterior de la pared lateral
        const mesh = prepareWeaponClone('axe');
        const hd = new THREE.Vector3(0, -0.819, 0.574), cd = new THREE.Vector3(0, -0.574, -0.819);   // manejo y filo en la pose de mano
        const sd = new THREE.Matrix4().makeBasis(hd, cd, new THREE.Vector3().crossVectors(hd, cd));
        const d = new THREE.Vector3(nx * 0.28, -0.96, nz * 0.28).normalize(), c2 = new THREE.Vector3(-nx, 0, -nz);
        d.addScaledVector(c2, -d.dot(c2)).normalize();
        const td = new THREE.Matrix4().makeBasis(d, c2, new THREE.Vector3().crossVectors(d, c2));
        const q = new THREE.Quaternion().setFromRotationMatrix(td).multiply(new THREE.Quaternion().setFromRotationMatrix(sd).invert());
        mesh.quaternion.copy(q);
        const hp = mesh.userData.muzzle.clone().applyQuaternion(q);
        const wy = h.floorY + 1.55;
        mesh.position.set(qx + nx * 0.03 - hp.x, wy - hp.y, qz + nz * 0.03 - hp.z);
        mesh.visible = false; scene.add(mesh);
        pickups.push({ type: 'axe', x: qx + nx * 0.25, y: wy - 0.25, z: qz + nz * 0.25, mesh, taken: false, camp: true });
        W.axeAt = { x: qx, z: qz, house: h.id };
      }
    }
  }

  // comida, vendas y botiquines dentro de las casas
  {
    const start = W.start;
    for (let hi = 0; hi < W.houses.length; hi++) {
      const h = W.houses[hi], rnd = mulberry32(hi * 7919 + 13);
      const [cx, cz] = W.l2w(h, 0, 0);
      const sure = Math.hypot(cx - start.x, cz - start.z) < 30;
      for (const sp of h.spec.items || []) {
        if (!sure && rnd() > 0.76) continue;
        const mesh = itemWorld(sp.type);
        const [wx, wz] = W.l2w(h, sp.x, sp.z);
        mesh.position.set(wx, h.floorY + sp.y, wz);
        mesh.rotation.y = h.yaw + (sp.ry || 0);
        mesh.visible = false;
        scene.add(mesh);
        pickups.push({ type: null, item: sp.type, x: wx, y: h.floorY + sp.y + 0.06, z: wz, mesh, taken: false, carry: false });
      }
    }
  }
  buildHud();

  setProgress(0.82, 'Dibujando el mapa');
  await nextFrame();
  buildMapImage();

  // posición inicial
  P.x = W.start.x; P.z = W.start.z; P.yaw = W.start.yaw; P.pitch = -0.05;
  P.y = W.groundAt(P.x, P.z);
  setProgress(0.9, 'Preparando el terreno');
  await nextFrame();
  while (updateTerrain(P.x, P.z, 6) > 0) { await nextFrame(); }
  inst.update(camera, P.x, P.z);
  setProgress(1, 'Listo');

  applyQuality();
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', onLockChange);
  window.addEventListener('blur', () => { resetLook(); for (const k in keys) keys[k] = false; fireHeld = false; aimHeld = false; });
  document.addEventListener('visibilitychange', () => { resetLook(); if (document.hidden) { for (const k in keys) keys[k] = false; fireHeld = false; aimHeld = false; } });
  window.addEventListener('mousedown', (e) => { if (e.button === 1 && P.started) { e.preventDefault(); openInspect(); } });
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (!P.started || insp.on || paused) return;
    if (e.button === 0) { fireHeld = true; if (locked) primary(); }
    else if (e.button === 2) {
      e.preventDefault();
      if (wheel.open) closeWheel(false);
      else if (locked || dragLook) aimHeld = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) fireHeld = false;
    else if (e.button === 2) aimHeld = false;
  });
  ui.startbtn.addEventListener('click', () => startGame(false));
  { const cb = $('contbtn'); const sv = readSave(); if (cb && sv) { cb.hidden = false; $('continfo').textContent = describeSave(sv); ui.startbtn.style.marginTop = '10px'; ui.startbtn.firstElementChild.textContent = 'Partida nueva'; cb.addEventListener('click', () => startGame(true)); } }
  { const sn = $('savenow'), sd = $('savedel'); if (sn) sn.addEventListener('click', (e) => { e.stopPropagation(); writeSave(true); }); if (sd) sd.addEventListener('click', (e) => { e.stopPropagation(); try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* nada */ } refreshSaveUI(); say('Partida borrada', 2000); }); window.addEventListener('pagehide', () => writeSave(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(false); }); }
  initMenu();
  window.__g = { people, foeAI, openShop, closeShop, shopAct, freeCaptive, spawnHunter, addHeat, get heat() { return heat; }, get STATIC() { return STATIC_PEOPLE; }, shopNear, robPerson, carryAction, mountHorse, dismount, writeSave, applySave, readSave, wheel, mats, harvest, finishSkin, bestKnife, horses, animals, get lobizon() { return lobizon; }, get snowK() { return snowK; }, P, act: () => act, invItems, useItem, startPunch, startBash, itemVM, keys, pickups, doors, inv, equip, interact, tryFire, reload, get cur() { return cur; }, get body() { return body; }, get camera() { return camera; }, get W() { return W; }, get renderer() { return renderer; }, get quality() { return quality; }, terrain, get dbg() { return { reloadT, cooldown, drawT, recoil, sprintK, flashT }; }, vm, windows: winList, breakWindow, rayWindow, settings, setSens, setQuality, setVol, get housesBatch() { return housesBatch; }, get paused() { return paused; }, get locked() { return locked; }, get dragLook() { return dragLook; }, resetLook, get look() { return { mouseDX, mouseDY }; }, get aim() { return { held: aimHeld, k: aimK, fov: camera ? camera.fov : 0 }; }, setPauseTab, get pauseSel() { return pauseSel; }, get pauseOpen() { return !ui.pause.hidden; }, get uniqueWeapons() { return W.uniqueWeapons; } };
  ui.loading.hidden = true; ui.start.hidden = false;
  requestAnimationFrame(loop);
}

const itemSrc = {};
function itemWorld(id) { return (itemSrc[id] ||= buildItemModel(id, M)).clone(true); }
function prepareWeaponClone(type) {
  const src = models[type];
  const c = src.clone(true);
  c.userData = src.userData;   // clone() copia userData como JSON y rompe los Vector3
  return c;
}

function startGame(cont) {
  if (!$('money')) { const m = document.createElement('div'); m.id = 'money'; m.style.cssText = 'position:fixed;right:18px;bottom:86px;z-index:5;font:700 20px Georgia,serif;color:#e9d9a8;text-shadow:0 2px 6px #000;letter-spacing:.04em;pointer-events:none'; m.textContent = '$ 0'; ui.app.appendChild(m); }
  startedAt = performance.now();
  initAudio();
  P.started = true;
  if (cont === true) { const sv = readSave(); if (sv && applySave(sv)) setTimeout(() => say('Partida retomada  ·  ' + describeSave(sv), 4200), 400); }
  ui.start.hidden = true;
  ui.hint.textContent = 'La casa del cazador de enfrente tiene pistola y rifle. Tab abre la rueda de armas y objetos · clic derecho apunta · clic izquierdo dispara · E abre puertas y agarra · V golpea y rompe ventanas · Esc abre el menú de pausa.';
  ui.hint.hidden = false; setTimeout(() => (ui.hint.hidden = true), 9000);
  requestLock();
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

// ------------------------------------------------------------------ bucle
let resScale = 1, startedAt = performance.now(), lastFrameT = performance.now(), last = performance.now(), tAcc = 0, frame = 0, fpsAcc = 0, fpsN = 0, lowCount = 0, miniT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tAcc += dt; timeU.value = tAcc; frame++;
  if (insp.on && P.dead) closeInspect();
  const active = P.started && (locked || dragLook) && !insp.on;
  if (active && !P.dead) {
    updatePlayer(dt);
    updateSteps();
  } else if (P.started) { P.vx = damp(P.vx, 0, 10, dt); P.vz = damp(P.vz, 0, 10, dt); }
  updateVitals(dt); updateBars();
  updateView(dt, tAcc);
  updateDoors(dt);
  updateHorses(dt);
  updateAnimals(dt);
  updateFalling(dt);
  updatePeople(dt);
  updateSecrets(dt);
  saveAcc += dt; if (saveAcc > 20 && P.started) { saveAcc = 0; if (!paused) writeSave(false); }
  updateWeather(dt);
  updateLamp(dt);
  updatePuffs(dt);
  updateShards(dt);

  // chunks, pasto, instancias
  updateTerrain(P.x, P.z, 1);
  grass.update(P.x, P.z, 2);
  if (frame % 2 === 0) inst.update(camera, P.x, P.z);
  if (frame % 2 === 0) updateWindows();
  housesBatch.update(camera, P.x, P.z);
  for (const p of pickups) { if (p.carry) continue; const v = !p.taken && Math.hypot(p.x - P.x, p.z - P.z) < 50; if (p.mesh.visible !== v) p.mesh.visible = v; }

  // luz del sol y fondo siguen al jugador
  const sd = sun.userData.dir;
  const sx = Math.round(P.x), sz = Math.round(P.z);
  sun.target.position.set(sx, P.y, sz);
  sun.position.set(sx + sd.x * 150, P.y + sd.y * 150, sz + sd.z * 150);
  sky.position.copy(camera.position);
  clouds.position.set(camera.position.x, 0, camera.position.z);
  clouds.rotation.y = tAcc * 0.004;
  water.position.x = Math.round(camera.position.x / 12) * 12; water.position.z = Math.round(camera.position.z / 12) * 12;
  T.water.offset.set(tAcc * 0.004, tAcc * 0.0025);

  miniT += dt;
  if (miniT > 0.1) { miniT = 0; drawMini(tAcc); updateHUD(tAcc); if (bigMapOpen) drawBig(); }

  renderer.render(scene, camera);

  // calidad adaptativa: sólo baja la resolución interna (nunca toca las sombras: reconstruirlas deja la pantalla negra un instante)
  // y únicamente si el juego va lento de forma sostenida; no cuenta pausas, pestaña oculta ni tirones sueltos.
  if (document.hidden || paused || !P.started || now - startedAt < 25000) { fpsAcc = 0; fpsN = 0; lowCount = 0; }
  else {
    const rdt = Math.min(0.5, (now - lastFrameT) / 1000);
    if (rdt < 0.25) { fpsAcc += rdt; fpsN++; }
    if (fpsAcc > 5) {
      const fps = fpsN / fpsAcc;
      lowCount = fps < 20 ? lowCount + 1 : 0;
      if (lowCount >= 3 && resScale > 0.7) { resScale = Math.max(0.7, resScale - 0.15); lowCount = 0; applyQuality(); showHint('Resolución ajustada para ir más fluido (Ajustes > Calidad)', 2600); }
      fpsAcc = 0; fpsN = 0;
    }
  }
  lastFrameT = now;
}

boot().catch((e) => {
  console.error(e);
  ui.loading.hidden = true; ui.err.hidden = false; ui.err.textContent = 'Error al iniciar: ' + (e && e.message ? e.message : e);
});
