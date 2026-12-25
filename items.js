// Objetos de supervivencia: comida, curación y energía. Modelos procedurales y animaciones de uso.
import * as THREE from 'three';
import { GB } from './geo.js';
import { clamp } from './util.js';

export const ITEM_ORDER = ['apple', 'bread', 'beans', 'bandage', 'medkit', 'energy', 'choco', 'meat'];
export const ITEM_KEYS = { Digit4: 'apple', Digit5: 'bread', Digit6: 'beans', Digit7: 'bandage', Digit8: 'medkit', Digit9: 'energy', Digit0: 'choco' };

// cat: color del acceso rápido. size: caja del modelo tendido. hold: giro del modelo dentro de la mano.
export const ITEMS = {
  apple:   { name: 'Manzana',            key: '4', cat: 'food',   kind: 'eat',     dur: 3.4, bites: 3, food: 14, hp: 3,  energy: 0,  size: [0.076, 0.086, 0.076] },
  bread:   { name: 'Pan',                key: '5', cat: 'food',   kind: 'eat',     dur: 4.6, bites: 4, food: 34, hp: 3,  energy: 6,  size: [0.11, 0.075, 0.11] },
  beans:   { name: 'Lata de frijoles',   key: '6', cat: 'food',   kind: 'can',     dur: 5.0, food: 48, hp: 4,  energy: 8,  size: [0.085, 0.116, 0.085] },
  bandage: { name: 'Venda',              key: '7', cat: 'heal',   kind: 'bandage', dur: 3.6, hp: 25, size: [0.07, 0.052, 0.07] },
  medkit:  { name: 'Botiquín',           key: '8', cat: 'heal',   kind: 'medkit',  dur: 5.4, hp: 75, size: [0.24, 0.09, 0.16] },
  energy:  { name: 'Bebida energética',  key: '9', cat: 'energy', kind: 'drink',   dur: 3.4, energy: 55, buff: 30, size: [0.066, 0.14, 0.066] },
  choco:   { name: 'Barra de chocolate', key: '0', cat: 'energy', kind: 'eat',     dur: 3.6, bites: 3, food: 12, hp: 2, energy: 28, size: [0.16, 0.014, 0.07], hold: Math.PI / 2, shrinkX: true },
  meat:    { name: 'Carne fresca',       key: '',  cat: 'food',   kind: 'eat',     dur: 4.8, bites: 4, food: 40, hp: 4,  energy: 5,  size: [0.07, 0.19, 0.07] },
};

// ------------------------------------------------------------------ modelos
function addBuilt(group, gb, M) {
  const g = gb.build();
  for (const k of Object.keys(g)) {
    const mesh = new THREE.Mesh(g[k], M[k] || M.cloth);
    mesh.castShadow = false; mesh.receiveShadow = false;
    group.add(mesh);
  }
}

export function buildItemModel(id, M) {
  const group = new THREE.Group();
  const gb = new GB();
  let lid = null;
  switch (id) {
    case 'apple':
      gb.sphere('cloth', 0.038, 0, 0.038, 0, 0xb5281f, { sy: 0.92, ws: 12, hs: 9 });
      gb.sphere('cloth', 0.021, 0.018, 0.045, 0.024, 0xd4a13a, { sy: 0.8, ws: 8, hs: 6 });
      gb.cyl('wood', 0.003, 0.004, 0.022, 5, 0, 0.084, 0, 0x4a3320);
      gb.box('cloth', 0.024, 0.002, 0.012, 0.014, 0.082, 0, 0x3f7a2a, { rz: 0.5 });
      break;
    case 'bread':
      gb.sphere('cloth', 0.056, 0, 0.034, 0, 0xc88a3e, { sy: 0.62, ws: 14, hs: 9 });
      gb.sphere('cloth', 0.052, 0, 0.042, 0, 0xb8732f, { sy: 0.5, ws: 14, hs: 9 });
      for (const dx of [-0.026, 0, 0.026]) gb.box('cloth', 0.006, 0.004, 0.058, dx, 0.071, 0, 0xe9d3a3, { ry: 0.5 });
      break;
    case 'beans':
      gb.cyl('metal', 0.04, 0.04, 0.11, 16, 0, 0.058, 0, 0xb9bcc0);
      gb.cyl('cloth', 0.0405, 0.0405, 0.072, 16, 0, 0.058, 0, 0xb23a26);
      gb.cyl('cloth', 0.0408, 0.0408, 0.014, 16, 0, 0.074, 0, 0xf0e4c0);
      gb.cyl('cloth', 0.0409, 0.0409, 0.006, 16, 0, 0.044, 0, 0xe0b33a);
      gb.cyl('metal', 0.0425, 0.0425, 0.006, 16, 0, 0.112, 0, 0x9ea1a6);
      gb.cyl('metal', 0.0425, 0.0425, 0.006, 16, 0, 0.003, 0, 0x9ea1a6);
      gb.box('metal', 0.016, 0.002, 0.026, 0.008, 0.116, 0, 0x8d9096);
      break;
    case 'bandage':
      gb.cyl('cloth', 0.034, 0.034, 0.05, 16, 0, 0.026, 0, 0xf2efe6);
      gb.cyl('cloth', 0.014, 0.014, 0.052, 10, 0, 0.026, 0, 0xc9b48a);
      gb.cyl('cloth', 0.0343, 0.0343, 0.006, 16, 0, 0.012, 0, 0xc23a3a);
      gb.box('cloth', 0.05, 0.002, 0.014, 0.05, 0.002, 0.02, 0xf2efe6, { ry: 0.3 });
      break;
    case 'energy':
      gb.cyl('metal', 0.032, 0.032, 0.135, 16, 0, 0.0685, 0, 0x17508f);
      gb.cyl('metal', 0.0322, 0.0322, 0.03, 16, 0, 0.016, 0, 0xc9ced3);
      gb.cyl('metal', 0.0322, 0.0322, 0.024, 16, 0, 0.123, 0, 0xc9ced3);
      gb.cyl('metal', 0.027, 0.0315, 0.008, 16, 0, 0.139, 0, 0xaeb3b8);
      gb.cyl('cloth', 0.0324, 0.0324, 0.012, 16, 0, 0.045, 0, 0x7cd13b);
      gb.box('cloth', 0.011, 0.034, 0.002, 0.004, 0.086, 0.0328, 0xf3d21b, { rz: 0.5 });
      gb.box('cloth', 0.011, 0.034, 0.002, -0.002, 0.066, 0.0328, 0xf3d21b, { rz: 0.5 });
      gb.box('metal', 0.014, 0.002, 0.02, 0.005, 0.143, 0, 0x8d9096);
      break;
    case 'choco':
      gb.box('cloth', 0.16, 0.012, 0.07, 0, 0.006, 0, 0x8a1f1f);
      gb.box('cloth', 0.03, 0.0125, 0.0715, -0.02, 0.006, 0, 0xd9b44a);
      gb.box('cloth', 0.05, 0.0126, 0.072, -0.065, 0.006, 0, 0xd9b44a);
      gb.box('cloth', 0.05, 0.011, 0.066, 0.065, 0.007, 0, 0x4a2a18);
      for (const dx of [0.047, 0.065, 0.083]) gb.box('cloth', 0.002, 0.0115, 0.067, dx, 0.0072, 0, 0x2f170b);
      gb.box('cloth', 0.05, 0.0026, 0.068, 0.04, 0.0122, 0, 0xa8a49a, { rz: -0.12 });
      break;
    case 'meat':
      gb.sphere('cloth', 0.05, 0, 0.05, 0, 0x9c2e25, { sy: 0.95, ws: 12, hs: 9 });
      gb.sphere('cloth', 0.036, 0.012, 0.062, 0.022, 0xc9574a, { sy: 0.7, ws: 9, hs: 6 });
      gb.sphere('cloth', 0.022, -0.02, 0.03, 0.03, 0xe3b8a8, { sy: 0.5, ws: 7, hs: 5 });
      gb.cyl('cloth', 0.011, 0.015, 0.1, 8, 0, 0.13, 0, 0xefe6cf);
      gb.sphere('cloth', 0.016, 0.009, 0.185, 0, 0xefe6cf, { ws: 7, hs: 5 });
      gb.sphere('cloth', 0.016, -0.009, 0.185, 0, 0xefe6cf, { ws: 7, hs: 5 });
      break;
    case 'medkit': {
      gb.box('cloth', 0.24, 0.06, 0.16, 0, 0.03, 0, 0xe6e8e2);
      gb.box('cloth', 0.222, 0.012, 0.142, 0, 0.062, 0, 0xcfc8b4);
      gb.box('cloth', 0.07, 0.03, 0.12, -0.07, 0.074, 0, 0xf2efe6);
      gb.cyl('cloth', 0.018, 0.018, 0.04, 10, 0.03, 0.08, 0.0, 0x9b6a2c);
      gb.cyl('cloth', 0.016, 0.016, 0.05, 10, 0.07, 0.083, 0.03, 0xf2efe6);
      gb.box('cloth', 0.05, 0.03, 0.04, 0.085, 0.074, -0.04, 0xc23a3a);
      gb.box('metal', 0.03, 0.026, 0.01, 0, 0.044, 0.08, 0x777b80);
      gb.box('cloth', 0.044, 0.002, 0.012, 0, 0.0605, 0.081, 0xc4251f);
      addBuilt(group, gb, M);
      lid = new THREE.Group();
      lid.position.set(0, 0.06, -0.08);
      const gl = new GB();
      gl.box('cloth', 0.24, 0.03, 0.16, 0, 0.015, 0.08, 0xe6e8e2);
      gl.box('cloth', 0.1, 0.0022, 0.032, 0, 0.0306, 0.08, 0xc4251f);
      gl.box('cloth', 0.032, 0.0022, 0.1, 0, 0.0306, 0.08, 0xc4251f);
      gl.box('metal', 0.03, 0.008, 0.012, 0, 0.01, 0.16, 0x777b80);
      addBuilt(lid, gl, M);
      group.add(lid);
      group.userData.lid = lid;
      return group;
    }
    default: break;
  }
  addBuilt(group, gb, M);
  return group;
}

// ------------------------------------------------------------------ animaciones de uso
// Todas las posiciones están en el espacio de la cámara (-z = adelante).
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const seg = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const REST = [0.25, -0.58, -0.3];
const HOLD = [0.08, -0.17, -0.37];
const MOUTH = [0.02, -0.105, -0.21];

// instante de la animación en que el objeto queda sostenido en la mano (antes de usarlo)
export const IDLE_U = { apple: 0.18, bread: 0.18, choco: 0.18, energy: 0.2, beans: 0.13, bandage: 0.1499, medkit: 0.15, meat: 0.18 };

export function useEvents(id) {
  const it = ITEMS[id], ev = [];
  if (it.kind === 'eat') {
    for (let k = 0; k < it.bites; k++) ev.push({ u: 0.2 + (0.7 * (k + 0.5)) / it.bites, name: 'bite' });
    ev.push({ u: 0.93, name: 'apply' });
  } else if (it.kind === 'drink') {
    ev.push({ u: 0.07, name: 'pop' }, { u: 0.46, name: 'gulp' }, { u: 0.56, name: 'gulp' }, { u: 0.66, name: 'gulp' }, { u: 0.9, name: 'apply' });
  } else if (it.kind === 'can') {
    ev.push({ u: 0.25, name: 'pop' }, { u: 0.55, name: 'gulp' }, { u: 0.65, name: 'gulp' }, { u: 0.75, name: 'gulp' }, { u: 0.92, name: 'apply' });
  } else if (it.kind === 'bandage') {
    ev.push({ u: 0.22, name: 'rustle' }, { u: 0.4, name: 'rustle' }, { u: 0.58, name: 'rustle' }, { u: 0.75, name: 'rustle' }, { u: 0.9, name: 'apply' });
  } else if (it.kind === 'medkit') {
    ev.push({ u: 0.17, name: 'zip' }, { u: 0.58, name: 'rustle' }, { u: 0.67, name: 'rustle' }, { u: 0.76, name: 'rustle' }, { u: 0.88, name: 'apply' }, { u: 0.91, name: 'zip' });
  }
  return ev;
}

function drinkPose(uu, o) {
  let pos, tilt = 0;
  if (uu < 0.2) pos = mix(REST, HOLD, ease(uu / 0.2));
  else if (uu < 0.38) pos = mix(HOLD, MOUTH, ease(seg(uu, 0.2, 0.38)));
  else if (uu < 0.75) { pos = MOUTH.slice(); }
  else if (uu < 0.88) pos = mix(MOUTH, HOLD, ease(seg(uu, 0.75, 0.88)));
  else pos = mix(HOLD, REST, ease(seg(uu, 0.88, 1)));
  tilt = 1.25 * ease(seg(uu, 0.38, 0.55)) - 1.25 * ease(seg(uu, 0.72, 0.86));
  pos[1] += 0.03 * Math.max(0, tilt) / 1.25;
  o.pos = pos; o.rot = [tilt, -0.15 * (1 - Math.min(1, tilt)), 0];
  o.scale = [1, 1, 1];
  o.vis = uu < 0.985;
}

// Devuelve {vis, pos, rot, scale, lid, R:{pos,rot}, L:{pos,rot}|null, band}
export function evalUse(id, u) {
  const it = ITEMS[id];
  const o = { vis: true, pos: REST, rot: [0, 0, 0], scale: [1, 1, 1], lid: 0, L: null, band: null };
  if (it.kind === 'eat') {
    const n = it.bites;
    let pos = mix(REST, HOLD, ease(seg(u, 0, 0.18))), rot = [0.15 * ease(seg(u, 0, 0.18)), -0.4 * ease(seg(u, 0, 0.18)), 0], eaten = 0;
    if (u >= 0.18 && u < 0.9) {
      const bu = ((u - 0.18) / 0.72) * n, k = Math.min(n - 1, Math.floor(bu)), s = bu - k;
      const m = s < 0.4 ? ease(s / 0.4) : s < 0.55 ? 1 : 1 - ease((s - 0.55) / 0.45);
      pos = mix(HOLD, MOUTH, m); rot = [0.15 + 0.5 * m, -0.4 * (1 - m), 0];
      eaten = k + (s > 0.5 ? 1 : 0);
    } else if (u >= 0.9) {
      const a = ease(seg(u, 0.9, 1));
      pos = mix(HOLD, REST, a); eaten = n;
    }
    const r = 1 - (eaten / (n + 0.3)) * 0.92;
    o.scale = it.shrinkX ? [r, 1, 1] : [Math.sqrt(r), Math.sqrt(r), Math.sqrt(r)];
    o.pos = pos; o.rot = rot; o.vis = u < 0.97;
  } else if (it.kind === 'drink') {
    drinkPose(u, o);
  } else if (it.kind === 'can') {
    const pre = 0.3;
    if (u < pre) {
      const a = ease(u / (pre * 0.45));
      o.pos = mix(REST, HOLD, a);
      o.rot = [0.1, -0.2, (u > pre * 0.45 ? Math.sin(u * 70) * 0.06 : 0)];
      if (u > 0.2 && u < 0.27) o.pos = [o.pos[0], o.pos[1] + 0.02 * Math.sin(((u - 0.2) / 0.07) * Math.PI), o.pos[2]];
    } else drinkPose(0.2 + (0.8 * (u - pre)) / (1 - pre), o);
  } else if (it.kind === 'bandage') {
    const rise = ease(seg(u, 0, 0.15));
    const LL = [-0.13, -0.2, -0.4];
    o.L = { pos: mix([-0.25, -0.58, -0.3], LL, rise), rot: [0, 0, 0] };
    const s = seg(u, 0.15, 0.8);
    const a = s * Math.PI * 2 * 2.5;
    const C = [-0.15, -0.21, -0.2 - 0.09 * s];
    let pos;
    if (u < 0.15) pos = mix(REST, [0.07, -0.3, -0.32], rise);
    else if (u < 0.8) pos = [C[0] + Math.cos(a) * 0.062, C[1] + Math.sin(a) * 0.062 + 0.0, C[2]];
    else if (u < 0.92) pos = mix([C[0] + 0.062, C[1], C[2]], [0.07, -0.3, -0.32], ease(seg(u, 0.8, 0.92)));
    else pos = mix([0.07, -0.3, -0.32], REST, ease(seg(u, 0.92, 1)));
    if (u >= 0.92) o.L.pos = mix(LL, [-0.25, -0.58, -0.3], ease(seg(u, 0.92, 1)));
    o.pos = pos; o.rot = [0, 0, u >= 0.15 && u < 0.8 ? a : 0];
    o.vis = u < 0.97;
    if (u > 0.18 && u < 0.97) o.band = { len: Math.max(0.01, s), z: -0.2 - 0.045 * s, fade: u > 0.92 ? 1 - seg(u, 0.92, 0.97) : 1 };
  } else if (it.kind === 'medkit') {
    const K = [-0.02, -0.25, -0.42];
    const rise = ease(seg(u, 0, 0.15)), drop = ease(seg(u, 0.93, 1));
    const kp = mix(mix(REST, K, rise), [-0.25, -0.62, -0.3], drop);
    o.pos = kp; o.rot = [0.55, 0, 0]; o.vis = u < 0.985;
    o.lid = -1.85 * ease(seg(u, 0.15, 0.3)) + 1.85 * ease(seg(u, 0.88, 0.95));
    o.L = { pos: [kp[0] - 0.12, kp[1] - 0.05, kp[2]], rot: [0.55, 0, 0] };
    // mano derecha: entra al botiquín, saca una gasa y la apoya en el antebrazo izquierdo
    const RS = [0.22, -0.5, -0.3], IN = [kp[0] + 0.03, kp[1] + 0.03, kp[2] + 0.01], DAB = [-0.17, -0.25, -0.24];
    let rp;
    if (u < 0.25) rp = mix(REST, RS, ease(u / 0.25));
    else if (u < 0.38) rp = mix(RS, IN, ease(seg(u, 0.25, 0.38)));
    else if (u < 0.5) rp = mix(IN, DAB, ease(seg(u, 0.38, 0.5)));
    else if (u < 0.8) { const s = seg(u, 0.5, 0.8); rp = [DAB[0], DAB[1] - 0.045 * Math.abs(Math.sin(s * Math.PI * 3)), DAB[2] - 0.02 * s]; }
    else if (u < 0.9) rp = mix(DAB, RS, ease(seg(u, 0.8, 0.9)));
    else rp = mix(RS, REST, ease(seg(u, 0.9, 1)));
    o.R = { pos: rp, rot: [0.1, 0, 0] };
    return o;
  }
  o.R = { pos: o.pos, rot: o.rot };
  return o;
}
