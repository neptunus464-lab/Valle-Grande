// Geometría procedural: casas, muebles, props, árboles, rocas, terreno, cielo, agua, pasto
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOUSE, FURN } from './layout.js';
import { mulberry32, clamp, smoothstep } from './util.js';
import { CH, NCH, HALF } from './world.js';

const TILE = { wallA: 2.4, wallB: 3, wood: 1.5, floor: 2, roofA: 1.6, roofB: 1.6, stone: 2, rock: 2 };

// ------------------------------------------------------------------ constructor de geometrías
// Pelaje más real: oscurece el vientre y las patas, aclara el lomo y agrega manchas de pelo (variación por vértice, determinista)
export function furShade(geo, y0, y1, amt = 0.3, noise = 0.12) {
  const pos = geo.attributes.position, col = geo.attributes.color;
  if (!pos || !col) return geo;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y - y0) / ((y1 - y0) || 1)));
    const h = Math.sin(x * 91.7 + y * 47.3 + z * 63.1) * 43758.5453; const n = h - Math.floor(h) - 0.5;
    const l = Math.sin(x * 3.1 + z * 5.3) * 0.5 + 0.5;
    const f = (1 - amt) + amt * t * 1.15 + n * noise + (l - 0.5) * noise * 0.8;
    col.setXYZ(i, Math.min(1.2, col.getX(i) * f), Math.min(1.2, col.getY(i) * f), Math.min(1.2, col.getZ(i) * f));
  }
  col.needsUpdate = true;
  return geo;
}

export class GB {
  constructor() { this.p = {}; }
  push(key, g) {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
    (this.p[key] ||= []).push(g);
  }
  _col(g, color) {
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  _xf(g, x, y, z, o) {
    if (o.rx) g.rotateX(o.rx);
    if (o.ry) g.rotateY(o.ry);
    if (o.rz) g.rotateZ(o.rz);
    g.translate(x, y, z);
  }
  box(key, w, h, d, x, y, z, color = 0xffffff, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const tile = o.tile || TILE[key] || 1;
    const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
    this._xf(g, x, y, z, o);
    this._col(g, color);
    this.push(key, g);
  }
  cyl(key, rt, rb, h, seg, x, y, z, color = 0xffffff, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open);
    this._xf(g, x, y, z, o);
    this._col(g, color);
    this.push(key, g);
  }
  cone(key, r, h, seg, x, y, z, color, o = {}) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, true);
    this._xf(g, x, y, z, o);
    this._col(g, color);
    this.push(key, g);
  }
  sphere(key, r, x, y, z, color, o = {}) {
    const g = new THREE.SphereGeometry(r, o.ws || 8, o.hs || 6);
    if (o.sx || o.sy || o.sz) g.scale(o.sx || 1, o.sy || 1, o.sz || 1);
    this._xf(g, x, y, z, o);
    this._col(g, color);
    this.push(key, g);
  }
  // blob facetado (follaje / arbustos): shade(yNorm) -> multiplicador de color
  blob(key, r, detail, x, y, z, color, seed, o = {}) {
    let g = new THREE.IcosahedronGeometry(r, detail);
    if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position, n = p.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
    const amp = o.amp ?? 0.16;
    for (let i = 0; i < n; i++) {
      let px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const k = 1 + amp * Math.sin(px * 3.1 / r + seed) * Math.cos(pz * 2.7 / r + seed * 1.7) + amp * 0.6 * Math.sin(py * 4.3 / r + seed * 0.7);
      px *= k; py *= k; pz *= k;
      p.setXYZ(i, px * (o.sx || 1), py * (o.sy || 1), pz * (o.sz || 1));
    }
    g.computeVertexNormals();
    const lo = o.lo ?? 0.7, hi = o.hi ?? 1.15;
    for (let i = 0; i < n; i++) {
      const yn = clamp((p.getY(i) / r + 1) / 2, 0, 1);
      const f = o.facet ? 1 + (Math.sin((i / 3 | 0) * 12.9898 + seed) * 43758.5453 % 1) * 0.12 - 0.06 : 1;
      const s = (lo + (hi - lo) * yn) * f;
      col[i * 3] = c.r * s; col[i * 3 + 1] = c.g * s; col[i * 3 + 2] = c.b * s;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (o.ry) g.rotateY(o.ry);
    g.translate(x, y, z);
    this.push(key, g);
  }
  tri(key, a, b, c, color, tile, axis) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const nn = ab.cross(ac).normalize();
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([nn.x, nn.y, nn.z, nn.x, nn.y, nn.z, nn.x, nn.y, nn.z]), 3));
    const u = (p) => (axis === 'x' ? p[0] : p[2]) / tile;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u(a), a[1] / tile, u(b), b[1] / tile, u(c), c[1] / tile]), 2));
    this._col(g, color);
    this.push(key, g);
  }
  build() {
    const out = {};
    for (const k of Object.keys(this.p)) out[k] = mergeGeometries(this.p[k], false);
    return out;
  }
}

// ------------------------------------------------------------------ materiales
const PATCHED = [];
export function disablePatches() {
  for (const m of PATCHED) { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => 'plain'; m.needsUpdate = true; }
}

function addSway(mat, timeU, amp) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeU;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float swPh = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17;
#else
  float swPh = 0.0;
#endif
  float swB = max(position.y, 0.0) * ${amp.toFixed(4)};
  transformed.x += sin(uTime * 1.7 + swPh) * swB;
  transformed.z += cos(uTime * 1.3 + swPh * 1.3) * swB * 0.8;`);
  };
  mat.customProgramCacheKey = () => 'sway' + amp;
  PATCHED.push(mat);
}

export function createMaterials(T, timeU) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {};
  const DS = THREE.DoubleSide;
  M.wallA = std({ map: T.planks, vertexColors: true, roughness: 0.92, side: DS });
  M.wallB = std({ map: T.plaster, vertexColors: true, roughness: 0.95, side: DS });
  M.wood = std({ map: T.wood, vertexColors: true, roughness: 0.8 });
  M.floor = std({ map: T.wood, vertexColors: true, roughness: 0.78 });
  M.roofA = std({ map: T.shingle, vertexColors: true, roughness: 0.95, side: DS });
  M.roofB = std({ map: T.tile, vertexColors: true, roughness: 0.85, side: DS });
  M.stone = std({ map: T.stone, vertexColors: true, roughness: 0.95 });
  M.cloth = std({ vertexColors: true, roughness: 1 });
  M.metal = std({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0xaed4e6, vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, depthWrite: false });
  // vidrios individuales (rompibles): panel y restos filosos que quedan en el marco
  M.glassPane = new THREE.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.36, roughness: 0.04, metalness: 0.15, depthWrite: false, side: DS });
  M.glassRim = new THREE.MeshStandardMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.66, roughness: 0.1, metalness: 0.1, depthWrite: false, side: DS });
  M.emit = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.foliage = std({ vertexColors: true, roughness: 0.92, side: DS });
  addSway(M.foliage, timeU, 0.012);
  M.rock = std({ map: T.rock, vertexColors: true, roughness: 1 });
  M.grass = new THREE.MeshLambertMaterial({ map: T.blade, vertexColors: true, alphaTest: 0.45, side: DS });
  addSway(M.grass, timeU, 0.22);
  return M;
}

export function createTerrainMaterial(T) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrass = { value: T.grass };
    shader.uniforms.uDirt = { value: T.dirt };
    shader.uniforms.uRock = { value: T.rock };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRoad;\nattribute float aSnow;\nvarying float vSnow;\nvarying float vRoad;\nvarying vec3 vWPos;\nvarying vec3 vNrmW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vSnow = aSnow; vWPos = position; vNrmW = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrass;\nuniform sampler2D uDirt;\nuniform sampler2D uRock;\nvarying float vSnow;\nvarying float vRoad;\nvarying vec3 vWPos;\nvarying vec3 vNrmW;')
      .replace('#include <map_fragment>', `
  vec2 wp = vWPos.xz;
  vec3 gA = texture2D(uGrass, wp * 0.21).rgb;
  vec3 gB = texture2D(uGrass, wp * 0.037 + vec2(0.31, 0.17)).rgb;
  vec3 grassC = gA * (0.55 + 1.1 * gB.g);
  vec3 gC = texture2D(uGrass, wp * 1.9 + 7.3).rgb;
  float wet = 1.0 - smoothstep(0.9, 2.6, vWPos.y);
  grassC *= (0.82 + 0.42 * gC.g) * (1.0 - 0.25 * wet);
  vec3 dirtD = texture2D(uDirt, wp * 1.35 + 3.1).rgb;
  vec3 dirtC = texture2D(uDirt, wp * 0.25).rgb * (0.8 + 0.5 * gB.g) * (0.78 + 0.5 * dirtD.g) * (1.0 - 0.3 * wet);
  vec3 rockC = texture2D(uRock, wp * 0.11).rgb * texture2D(uRock, wp * 0.37).rgb * 2.2;
  float slope = 1.0 - normalize(vNrmW).y;
  float rockM = smoothstep(0.18, 0.32, slope + (gB.r - 0.4) * 0.06);
  float road = 1.0 - smoothstep(1.9, 3.1, vRoad);
  float edgeM = (1.0 - smoothstep(2.6, 5.5, vRoad)) * smoothstep(0.35, 0.8, gB.g) * 0.6;
  float dirtM = clamp(max(road, edgeM), 0.0, 1.0);
  float sandM = 1.0 - smoothstep(0.7, 2.0, vWPos.y);
  vec3 baseC = mix(grassC, dirtC, dirtM);
  baseC = mix(baseC, rockC, rockM * (1.0 - road));
  baseC = mix(baseC, vec3(0.62, 0.54, 0.38) * (0.6 + gB.g * 0.7), sandM * (1.0 - road));
  float snowM = clamp(vSnow * (0.75 + 0.5 * gB.g) , 0.0, 1.0) * smoothstep(0.1, 0.5, vWPos.y) * (1.0 - 0.55 * road) * (1.0 - 0.45 * rockM);
  vec3 snowC = vec3(0.93, 0.96, 1.0) * (0.92 + 0.12 * gA.g) / max(vColor, vec3(0.6));
  baseC = mix(baseC, snowC, snowM);
  diffuseColor.rgb *= baseC;
`);
  };
  mat.customProgramCacheKey = () => 'terrain2';
  PATCHED.push(mat);
  return mat;
}

// ------------------------------------------------------------------ casas
function wallPieces(L, H, list) {
  const ops = list.slice().sort((a, b) => a.u0 - b.u0);
  const out = [];
  let cur = -L / 2;
  for (const o of ops) {
    if (o.u0 > cur + 1e-4) out.push({ u0: cur, u1: o.u0, y0: 0, y1: H });
    if (o.y0 > 1e-4) out.push({ u0: o.u0, u1: o.u1, y0: 0, y1: o.y0 });
    if (o.y1 < H - 1e-4) out.push({ u0: o.u0, u1: o.u1, y0: o.y1, y1: H });
    cur = o.u1;
  }
  if (cur < L / 2 - 1e-4) out.push({ u0: cur, u1: L / 2, y0: 0, y1: H });
  return out;
}

function furnBuild(gb, f, s, rnd) {
  const { k, x, z } = f;
  const wd = 0x9c7648, wdk = 0x6b4a2e;
  const accent = (s.colors && s.colors.accent) || 0x7a2e2e;
  const acc2 = new THREE.Color(accent).multiplyScalar(0.72).getHex();
  switch (k) {
    case 'stove':
      gb.box('metal', 0.7, 0.85, 0.6, x, 0.425, z, 0x2b2b2e);
      gb.box('metal', 0.76, 0.05, 0.66, x, 0.875, z, 0x1c1c1e);
      gb.box('emit', 0.02, 0.16, 0.26, x + 0.355, 0.36, z, 0xff7a1a);
      gb.cyl('metal', 0.06, 0.06, s.H - 0.9, 8, x - 0.1, (0.9 + s.H) / 2, z, 0x222224);
      break;
    case 'table': case 'gtable': {
      const w = FURN[k].w, d = FURN[k].d, th = k === 'gtable' ? 0.08 : 0.06;
      gb.box('wood', w, th, d, x, FURN[k].h - th / 2, z, wd);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.08, FURN[k].h - th, 0.08, x + sx * (w / 2 - 0.1), (FURN[k].h - th) / 2, z + sz * (d / 2 - 0.1), wdk);
      if (k === 'table') {
        gb.cyl('emit', 0.07, 0.09, 0.14, 8, x + 0.35, FURN[k].h + 0.07, z - 0.1, 0xffd592);
        gb.cyl('cloth', 0.12, 0.12, 0.03, 10, x - 0.3, FURN[k].h + 0.015, z + 0.1, 0xd8d2c4);
      } else {
        gb.box('cloth', 0.32, 0.13, 0.22, x + 0.55, FURN[k].h + 0.065, z + 0.05, 0x4b5a32);
        gb.cyl('emit', 0.07, 0.09, 0.16, 8, x - 0.75, FURN[k].h + 0.08, z - 0.1, 0xffd592);
      }
      break;
    }
    case 'stool':
      gb.box('wood', 0.4, 0.05, 0.4, x, 0.43, z, wd);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.05, 0.4, 0.05, x + sx * 0.15, 0.2, z + sz * 0.15, wdk);
      break;
    case 'bed': {
      const blanket = rnd() < 0.5 ? accent : acc2;
      gb.box('wood', 1.0, 0.28, 2.0, x, 0.14, z, 0x6e4b2f);
      gb.box('wood', 1.04, 0.8, 0.08, x, 0.55, z - 0.98, 0x5a3c25);
      gb.box('cloth', 0.92, 0.16, 1.86, x, 0.36, z + 0.02, 0xe8e0cc);
      gb.box('cloth', 0.6, 0.13, 0.35, x, 0.5, z - 0.7, 0xf4f1e8);
      gb.box('cloth', 0.95, 0.09, 1.15, x, 0.47, z + 0.28, blanket);
      break;
    }
    case 'wardrobe':
      gb.box('wood', 1.0, 1.9, 0.55, x, 0.95, z, 0x7a5532);
      gb.box('wood', 1.06, 0.06, 0.6, x, 1.93, z, 0x5a3c25);
      gb.box('wood', 0.02, 1.7, 0.02, x, 0.95, z + 0.28, 0x3a2615);
      gb.box('metal', 0.03, 0.14, 0.03, x - 0.08, 0.95, z + 0.3, 0x999999);
      gb.box('metal', 0.03, 0.14, 0.03, x + 0.08, 0.95, z + 0.3, 0x999999);
      break;
    case 'chest':
      gb.box('wood', 0.8, 0.38, 0.5, x, 0.19, z, 0x7a5532);
      gb.box('wood', 0.82, 0.12, 0.52, x, 0.44, z, 0x6b4a2e);
      for (const sx of [-1, 1]) gb.box('metal', 0.04, 0.5, 0.53, x + sx * 0.25, 0.25, z, 0x303030);
      break;
    case 'shelf': {
      for (const y of [0.6, 1.1, 1.6]) {
        gb.box('wood', 1.4, 0.04, 0.3, x, y, z, 0x8a6a40);
        for (let i = 0; i < 4; i++) {
          const c = [0x8a3b2e, 0x3b6a4a, 0xc9a24a, 0x5b5f8a][Math.floor(rnd() * 4)];
          gb.cyl('cloth', 0.055, 0.055, 0.14 + rnd() * 0.08, 8, x - 0.5 + i * 0.3 + rnd() * 0.1, y + 0.1, z, c);
        }
      }
      for (const sx of [-1, 1]) gb.box('wood', 0.04, 1.7, 0.3, x + sx * 0.68, 0.85, z, 0x6b4a2e);
      break;
    }
    case 'rug':
      gb.box('cloth', 2.4, 0.02, 1.6, x, 0.011, z, accent);
      gb.box('cloth', 2.0, 0.024, 1.2, x, 0.012, z, 0xc29a4a);
      gb.box('cloth', 1.7, 0.026, 0.9, x, 0.013, z, acc2);
      break;
    case 'bearrug':
      gb.box('cloth', 2.2, 0.03, 1.5, x, 0.016, z, 0x3d2b20);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('cloth', 0.55, 0.034, 0.42, x + sx * 1.1, 0.017, z + sz * 0.68, 0x35261c);
      gb.box('cloth', 0.6, 0.09, 0.5, x + 1.45, 0.045, z, 0x3d2b20);
      break;
    case 'armchair':
      gb.box('cloth', 0.9, 0.42, 0.85, x, 0.21, z, 0x35553a);
      gb.box('cloth', 0.7, 0.12, 0.65, x, 0.48, z - 0.05, 0x3f6644);
      gb.box('cloth', 0.9, 0.62, 0.18, x, 0.72, z + 0.33, 0x35553a);
      for (const sx of [-1, 1]) gb.box('cloth', 0.14, 0.32, 0.85, x + sx * 0.38, 0.56, z, 0x2e4a33);
      break;
    case 'crate':
      gb.box('wood', 0.9, 0.9, 0.9, x, 0.45, z, 0x8a6a40);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.09, 0.92, 0.09, x + sx * 0.41, 0.46, z + sz * 0.41, 0x5a3c25);
      gb.box('wood', 0.94, 0.07, 0.94, x, 0.9, z, 0x5a3c25);
      break;
    case 'barrel':
      gb.cyl('wood', 0.33, 0.33, 0.95, 10, x, 0.475, z, 0x7a5230);
      gb.cyl('metal', 0.345, 0.345, 0.05, 10, x, 0.2, z, 0x2a2a2a);
      gb.cyl('metal', 0.345, 0.345, 0.05, 10, x, 0.75, z, 0x2a2a2a);
      break;
    case 'rack': {
      gb.box('wood', 1.9, 0.35, 0.04, x, 1.42, z - 0.08, 0x5a3d25);
      for (const px of [-0.7, 0.7]) gb.box('wood', 0.05, 0.05, 0.14, x + px, 1.4, z, 0x3a2615);
      gb.box('wood', 0.32, 0.42, 0.05, x + 0.1, 2.15, z - 0.1, 0x4a3320);
      gb.box('cloth', 0.18, 0.22, 0.09, x + 0.1, 2.12, z - 0.04, 0xe5dcc4);
      for (const sx of [-1, 1]) for (const a of [0.5, 1.0]) {
        gb.box('cloth', 0.04, 0.4, 0.04, x + 0.1 + sx * (0.2 + a * 0.18), 2.3 + a * 0.12, z - 0.05, 0xe5dcc4, { rz: -sx * a });
      }
      break;
    }
  }
}

const dark = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

export function buildHouse(spec) {
  const s = typeof spec === 'string' ? HOUSE[spec] : spec;
  const gb = new GB(), rnd = mulberry32(((s.seed | 0) ^ 0x2545f491) >>> 0);
  const { W, D, H, T } = s, col = s.colors, ft = s.features;
  const zf = D / 2 - T / 2, xr = W / 2 - T / 2;
  const wallKey = ft.wallKey, roofKey = ft.roofKey, trim = col.trim, stoneD = dark(col.stone, 0.78);

  // cimientos y plinto
  gb.box('stone', W + 0.1, 1.5, D + 0.1, 0, -0.87, 0, stoneD);
  const pl = 0.14;
  gb.box('stone', W + 0.2 + pl, 0.55, pl, 0, -0.1, D / 2 + 0.1 + pl / 2 - 0.02, col.stone);
  gb.box('stone', W + 0.2 + pl, 0.55, pl, 0, -0.1, -D / 2 - 0.1 - pl / 2 + 0.02, col.stone);
  gb.box('stone', pl, 0.55, D + 0.2, W / 2 + 0.1 + pl / 2 - 0.02, -0.1, 0, col.stone);
  gb.box('stone', pl, 0.55, D + 0.2, -W / 2 - 0.1 - pl / 2 + 0.02, -0.1, 0, col.stone);
  // piso y cielorraso
  gb.box('floor', W, 0.12, D, 0, -0.06, 0, col.floor);
  gb.box('wood', W - 2 * T, 0.08, D - 2 * T, 0, H - 0.04, 0, col.ceiling);

  // paredes con aberturas
  const ops = { front: [], back: [], left: [], right: [] };
  for (const side of ['front', 'back', 'left', 'right']) for (const w of s.windows[side] || []) ops[side].push({ u0: w.u - w.w / 2, u1: w.u + w.w / 2, y0: w.y, y1: w.y + w.h });
  ops.front.push({ u0: s.door.x - s.door.w / 2, u1: s.door.x + s.door.w / 2, y0: 0, y1: s.door.h });
  const sides = [
    { n: 'front', len: W, ax: 'x', fixed: zf },
    { n: 'back', len: W, ax: 'x', fixed: -zf },
    { n: 'left', len: D - 2 * T, ax: 'z', fixed: -xr },
    { n: 'right', len: D - 2 * T, ax: 'z', fixed: xr },
  ];
  for (const sd of sides) for (const p of wallPieces(sd.len, H, ops[sd.n])) {
    const w = p.u1 - p.u0, h = p.y1 - p.y0, c = (p.u0 + p.u1) / 2, yc = (p.y0 + p.y1) / 2;
    if (sd.ax === 'x') gb.box(wallKey, w, h, T, c, yc, sd.fixed, col.wall);
    else gb.box(wallKey, T, h, w, sd.fixed, yc, c, col.wall);
  }
  // helper de cajas sobre una pared (n = distancia hacia afuera del plano medio)
  const wb = (key, side, u, yc, w, h, t, n, color) => {
    if (side === 'front') gb.box(key, w, h, t, u, yc, zf + n, color);
    else if (side === 'back') gb.box(key, w, h, t, u, yc, -zf - n, color);
    else if (side === 'left') gb.box(key, t, h, w, -xr - n, yc, u, color);
    else gb.box(key, t, h, w, xr + n, yc, u, color);
  };
  // ventanas: marcos, crucetas, contraventanas y macetas (el vidrio va aparte para poder romperlo)
  for (const side of ['front', 'back', 'left', 'right']) for (const w of s.windows[side] || []) {
    const ym = w.y + w.h / 2;
    wb('wood', side, w.u, ym, 0.045, w.h, 0.045, 0, trim);
    wb('wood', side, w.u, ym, w.w, 0.045, 0.045, 0, trim);
    wb('wood', side, w.u, w.y + w.h + 0.04, w.w + 0.22, 0.085, 0.09, T / 2 + 0.03, trim);
    wb('wood', side, w.u, w.y - 0.04, w.w + 0.34, 0.085, 0.2, T / 2 + 0.07, trim);
    wb('wood', side, w.u - w.w / 2 - 0.045, ym, 0.09, w.h, 0.09, T / 2 + 0.03, trim);
    wb('wood', side, w.u + w.w / 2 + 0.045, ym, 0.09, w.h, 0.09, T / 2 + 0.03, trim);
    wb('wood', side, w.u, w.y - 0.035, w.w + 0.26, 0.06, 0.12, -(T / 2 + 0.05), trim);
    if (w.shutter) {
      const sw = Math.min(0.44, Math.max(0.3, w.w * 0.42));
      for (const sx of [-1, 1]) {
        const su = w.u + sx * (w.w / 2 + 0.1 + sw / 2), sh = col.shutter;
        wb('wood', side, su, ym, sw, w.h + 0.12, 0.045, T / 2 + 0.07, sh);
        for (const dy of [-0.32, 0, 0.32]) wb('wood', side, su, ym + dy * w.h, sw * 0.8, 0.04, 0.022, T / 2 + 0.1, dark(sh, 0.7));
      }
    }
    if (w.flower) {
      wb('wood', side, w.u, w.y - 0.2, w.w * 0.94, 0.2, 0.26, T / 2 + 0.18, col.post);
      const fc = [0xd94a5a, 0xe8b33a, 0xd97ab0, 0xe86a3a][Math.floor(rnd() * 4)];
      for (let i = 0; i < 5; i++) {
        const fu = w.u - w.w * 0.36 + (i / 4) * w.w * 0.72;
        wb('cloth', side, fu, w.y - 0.075 + (i % 2) * 0.03, 0.15, 0.15, 0.24, T / 2 + 0.19, i % 2 ? fc : 0x4f7a3a);
      }
    }
  }
  // ventanuco del gablete (solo marco; el vidrio es una malla rompible)
  if (s.gable) {
    const g = s.gable, ym = g.y + g.h / 2, zg = zf + 0.06;
    gb.box('wood', 0.05, g.h, 0.05, 0, ym, zg, trim);
    gb.box('wood', g.w, 0.05, 0.05, 0, ym, zg, trim);
    gb.box('wood', g.w + 0.22, 0.08, 0.1, 0, g.y + g.h + 0.04, zg, trim);
    gb.box('wood', g.w + 0.26, 0.08, 0.14, 0, g.y - 0.04, zg + 0.01, trim);
    gb.box('wood', 0.08, g.h, 0.1, -g.w / 2 - 0.04, ym, zg, trim);
    gb.box('wood', 0.08, g.h, 0.1, g.w / 2 + 0.04, ym, zg, trim);
  }
  // marco de la puerta
  const dd = s.door;
  wb('wood', 'front', dd.x - dd.w / 2 - 0.06, dd.h / 2, 0.12, dd.h, 0.1, T / 2 + 0.02, trim);
  wb('wood', 'front', dd.x + dd.w / 2 + 0.06, dd.h / 2, 0.12, dd.h, 0.1, T / 2 + 0.02, trim);
  wb('wood', 'front', dd.x, dd.h + 0.07, dd.w + 0.3, 0.14, 0.1, T / 2 + 0.02, trim);

  // porche
  const pz = D / 2 + s.porch / 2;
  gb.box('floor', W, 0.35, s.porch, 0, -0.175, pz, col.porch);
  gb.box('stone', dd.w + 1.0, 0.18, 0.5, dd.x, -0.26, D / 2 + s.porch + 0.25, stoneD);
  const lean = ft.leanPorch, postH = lean ? Math.min(2.35, H - 0.25) : H;
  for (const [px, pzz] of s.posts) gb.box('wood', 0.2, postH, 0.2, px, postH / 2, pzz, col.post);
  if (lean) {
    // techo del porche (a un agua) y viga
    const L = s.porch + 0.4, a = Math.atan2(0.3, L);
    gb.box(roofKey, W + 0.5, 0.1, L / Math.cos(a), 0, postH + 0.16, D / 2 + L / 2 - 0.05, col.roof, { rx: a });
    gb.box('wood', W + 0.2, 0.14, 0.16, 0, postH - 0.02, D / 2 + s.porch - 0.2, trim);
  } else {
    const railZ = D / 2 + s.porch - 0.2;
    gb.box('wood', W - 0.4, 0.18, 0.2, 0, H - 0.1, railZ, trim);
    // barandas frontales con hueco para la escalera
    const gx0 = dd.x - dd.w / 2 - 0.35, gx1 = dd.x + dd.w / 2 + 0.35;
    for (const [a0, a1] of [[-W / 2 + 0.3, gx0], [gx1, W / 2 - 0.3]]) {
      if (a1 - a0 < 0.6) continue;
      const mid = (a0 + a1) / 2, len = a1 - a0, nb = Math.max(2, Math.round(len / 0.45));
      gb.box('wood', len, 0.08, 0.09, mid, 0.95, railZ, trim);
      gb.box('wood', len, 0.06, 0.07, mid, 0.55, railZ, trim);
      for (let i = 0; i <= nb; i++) gb.box('wood', 0.06, 0.9, 0.06, a0 + (i / nb) * len, 0.45, railZ, col.post);
    }
    // barandas laterales
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.14), z0 = D / 2 + 0.08, z1 = railZ, len = z1 - z0, mid = (z0 + z1) / 2;
      if (len < 0.6) continue;
      const nb = Math.max(2, Math.round(len / 0.45));
      gb.box('wood', 0.09, 0.08, len, x, 0.95, mid, trim);
      gb.box('wood', 0.07, 0.06, len, x, 0.55, mid, trim);
      for (let i = 0; i <= nb; i++) gb.box('wood', 0.06, 0.9, 0.06, x, 0.45, z0 + (i / nb) * len, col.post);
    }
  }

  // entramado de madera o tablas esquineras
  if (ft.framing) {
    const fr = trim;
    for (const side of ['front', 'back']) {
      for (const u of [-W / 2 + 0.09, W / 2 - 0.09]) wb('wood', side, u, H / 2, 0.18, H, 0.09, T / 2 + 0.02, fr);
      wb('wood', side, 0, H - 0.1, W, 0.2, 0.09, T / 2 + 0.02, fr);
      wb('wood', side, 0, 0.17, W, 0.3, 0.1, T / 2 + 0.022, dark(col.stone, 0.9));
    }
    for (const side of ['left', 'right']) {
      for (const u of [-(D / 2) + 0.09, (D / 2) - 0.09]) wb('wood', side, u, H / 2, 0.18, H, 0.09, T / 2 + 0.02, fr);
      wb('wood', side, 0, H - 0.1, D, 0.2, 0.09, T / 2 + 0.02, fr);
    }
  } else if (ft.cornerBoards) {
    for (const side of ['front', 'back']) for (const u of [-W / 2 + 0.07, W / 2 - 0.07]) wb('wood', side, u, H / 2, 0.15, H, 0.07, T / 2 + 0.015, trim);
    for (const side of ['left', 'right']) for (const u of [-(D / 2) + 0.07, (D / 2) - 0.07]) wb('wood', side, u, H / 2, 0.15, H, 0.07, T / 2 + 0.015, trim);
  }

  // techo a dos aguas
  {
    const along = s.ridge === 'x';
    const span = along ? D : W, len = along ? W : D;
    const half = span / 2, rise = s.rise, tan = rise / half, ang = Math.atan(tan), cs = Math.cos(ang);
    const ovS = 0.5, ovE = 0.45, extra = along ? 0 : s.porch + 0.15;
    const e = half + ovS, slabW = e / cs + 0.06, t = 0.14;
    const rc = col.roof;
    for (const sg of [-1, 1]) {
      const ac = (sg * e) / 2, yc = H + rise - (e / 2) * tan + t / 2 / cs;
      if (along) gb.box(roofKey, len + 2 * ovE, t, slabW, 0, yc, ac, rc, { rx: sg * ang });
      else gb.box(roofKey, slabW, t, len + 2 * ovE + extra, ac, yc, extra / 2, rc, { rz: -sg * ang });
    }
    // cumbrera
    const ridgeC = dark(trim, 0.85);
    if (along) gb.box('wood', len + 2 * ovE + 0.1, 0.16, 0.26, 0, H + rise + 0.05, 0, ridgeC, { rx: Math.PI / 4 });
    else gb.box('wood', 0.26, 0.16, len + 2 * ovE + extra + 0.1, 0, H + rise + 0.05, extra / 2, ridgeC, { rz: Math.PI / 4 });
    // gabletes
    const tile = TILE[wallKey];
    if (along) {
      for (const sg of [-1, 1]) gb.tri(wallKey, [sg * xr, H, -D / 2], [sg * xr, H, D / 2], [sg * xr, H + rise, 0], col.wall, tile, 'z');
    } else {
      for (const sg of [-1, 1]) {
        const zz = sg * zf;
        gb.tri(wallKey, [-W / 2, H, zz], [W / 2, H, zz], [0, H + rise, zz], col.wall, tile, 'x');
      }
      // viga vertical en el gablete frontal
      gb.box('wood', 0.16, rise, 0.1, 0, H + rise / 2, zf + 0.06, ridgeC);
    }
  }
  // chimenea de piedra
  if (s.chimney) {
    const cx = s.chimney.side * (W / 2 + 0.35), cz = s.chimney.z, chH = H + s.rise + 1.2;
    gb.box('stone', 0.9, chH, 1.1, cx, chH / 2 - 0.5, cz, col.stone);
    gb.box('stone', 1.06, 0.14, 1.26, cx, chH - 0.55, cz, stoneD);
    gb.cyl('stone', 0.17, 0.22, 0.34, 8, cx, chH - 0.3, cz, dark(col.stone, 0.82));
  }
  // tabique interior
  if (s.partition) {
    const p = s.partition;
    gb.box('wallB', p.t, H, p.gap0 + D / 2, p.x, H / 2, (p.gap0 - D / 2) / 2, 0xe6dccb);
    gb.box('wallB', p.t, H, D / 2 - p.gap1, p.x, H / 2, (D / 2 + p.gap1) / 2, 0xe6dccb);
    gb.box('wood', p.t + 0.06, 0.5, p.gap1 - p.gap0 + 0.2, p.x, H - 0.55, (p.gap0 + p.gap1) / 2, trim);
  }
  for (const f of s.furn) furnBuild(gb, f, s, rnd);
  // lámpara colgante
  const [lx, ly, lz] = s.lamp;
  gb.box('wood', 0.015, H - ly, 0.015, lx, (H + ly) / 2, lz, 0x222222);
  gb.box('emit', 0.18, 0.22, 0.18, lx, ly - 0.1, lz, 0xffd592);
  gb.box('metal', 0.26, 0.04, 0.26, lx, ly + 0.03, lz, 0x222222);

  const geos = gb.build();
  return Object.keys(geos).filter((k) => k !== 'glass').map((k) => ({ key: k, geo: geos[k] }));
}

// geometría de la puerta: bisagra en x=0, la hoja se extiende hacia +x
export function buildDoor(spec) {
  const s = typeof spec === 'string' ? HOUSE[spec] : spec, gb = new GB(), col = s.colors;
  const w = s.door.w - 0.04, h = s.door.h - 0.02;
  gb.box('wood', w, h, 0.06, w / 2, h / 2, 0, col.door);
  for (const y of [0.35, h - 0.35]) gb.box('wood', w, 0.1, 0.075, w / 2, y, 0, dark(col.door, 0.62));
  for (const sy of [h * 0.3, h * 0.7]) gb.box('wood', w * 0.64, h * 0.24, 0.075, w / 2, sy, 0, dark(col.door, 0.84));
  gb.box('metal', 0.04, 0.04, 0.12, w - 0.12, h * 0.48, 0, 0xb0a070);
  return mergeParts(gb);
}
function mergeParts(gb) {
  const all = [];
  for (const k of Object.keys(gb.p)) all.push(...gb.p[k]);
  return mergeGeometries(all, false);
}

// ------------------------------------------------------------------ props
export const PROPS = {
  // ---- edificios de la ciudad (no se entra, fachada hacia +z) ----
  church: (gb) => {
    const W2 = 3.6, L2 = 7, H = 5.2, RISE = 2.1;
    const body = 0xe3d8c0;
    gb.box('stone', W2 * 2 + 0.4, 0.5, L2 * 2 + 0.4, 0, 0.25, 0, 0xb8b2a4);
    gb.box('wallB', W2 * 2, H, L2 * 2, 0, 0.5 + H / 2, 0, body);
    const ang = Math.atan2(RISE, W2), sl = Math.hypot(W2, RISE) + 0.35;
    for (const sg of [-1, 1]) gb.box('roofA', sl, 0.12, L2 * 2 + 0.8, sg * (W2 / 2 + 0.05), 0.5 + H + RISE / 2 + 0.1, 0, 0xffffff, { rz: -sg * ang });
    for (const zz of [-L2, L2]) gb.tri('wallB', [-W2, 0.5 + H, zz], [W2, 0.5 + H, zz], [0, 0.5 + H + RISE, zz], body, 3, 'x');
    // torre del campanario
    gb.box('wallB', 4.2, 11, 4.2, 0, 0.5 + 5.5, L2 + 2.1, body);
    gb.box('stone', 4.5, 0.4, 4.5, 0, 0.7, L2 + 2.1, 0xb8b2a4);
    gb.cone('roofA', 3.2, 5.2, 4, 0, 11.5 + 2.6, L2 + 2.1, 0xffffff, { ry: Math.PI / 4 });
    gb.box('metal', 0.1, 1.3, 0.1, 0, 11.5 + 5.8, L2 + 2.1, 0x2a2a2a);
    gb.box('metal', 0.6, 0.1, 0.1, 0, 11.5 + 5.7, L2 + 2.1, 0x2a2a2a);
    for (const [dx, dz, w, d] of [[0, 1, 1.3, 0.12], [0, -1, 1.3, 0.12], [1, 0, 0.12, 1.3], [-1, 0, 0.12, 1.3]]) {
      gb.box('cloth', w, 2, d, dx * 2.12, 9.8, L2 + 2.1 + dz * 2.12, 0x2a1f18);
    }
    gb.sphere('metal', 0.38, 0, 9.4, L2 + 2.1, 0x8a6a2a, { sy: 1.2 });
    // portal
    gb.box('wood', 2.0, 3.2, 0.18, 0, 0.5 + 1.6, L2 + 4.22, 0x4a2f1c);
    gb.box('stone', 2.6, 0.3, 0.3, 0, 0.5 + 3.35, L2 + 4.22, 0xb8b2a4);
    for (let i = 0; i < 3; i++) gb.box('stone', 3.2 + i * 0.5, 0.18, 0.5, 0, 0.09 + i * 0.18, L2 + 4.7 + (2 - i) * 0.1, 0xa8a294);
    gb.cyl('cloth', 0.95, 0.95, 0.12, 14, 0, 0.5 + 6.6, L2 + 4.22, 0x2a3a4a, { rx: Math.PI / 2 });
    // ventanas altas de la nave
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
      const zz = -L2 + 2.2 + i * 3.1;
      gb.box('cloth', 0.1, 2.6, 1.0, sx * (W2 + 0.04), 0.5 + 3.1, zz, 0x34506a);
      gb.box('stone', 0.14, 0.18, 1.3, sx * (W2 + 0.05), 0.5 + 4.5, zz, 0xb8b2a4);
    }
  },
  townhall: (gb) => {
    const W2 = 6.2, D2 = 3.8, H = 7.2, body = 0xd9cba6;
    gb.box('stone', W2 * 2 + 0.5, 0.6, D2 * 2 + 0.5, 0, 0.3, 0, 0xa8a294);
    gb.box('wallB', W2 * 2, H, D2 * 2, 0, 0.6 + H / 2, 0, body);
    gb.box('stone', W2 * 2 + 0.4, 0.3, D2 * 2 + 0.4, 0, 0.6 + H / 2, 0, 0xb8b2a4);
    // techo a cuatro aguas
    for (const sg of [-1, 1]) {
      gb.box('roofB', W2 * 2 + 1.2, 0.12, 4.3, 0, 0.6 + H + 1.0, sg * 2.0, 0xffffff, { rx: sg * 0.48 });
      gb.box('roofB', 4.3, 0.12, D2 * 2 + 1.0, sg * (W2 - 2.2), 0.6 + H + 0.9, 0, 0xffffff, { rz: -sg * 0.42 });
    }
    // torre del reloj
    gb.box('wallB', 2.6, 3.6, 2.6, 0, 0.6 + H + 2.6, 0, body);
    gb.cone('roofB', 2.2, 2.6, 4, 0, 0.6 + H + 5.9, 0, 0xffffff, { ry: Math.PI / 4 });
    for (const [dx, dz] of [[0, 1], [0, -1]]) {
      gb.cyl('emit', 0.8, 0.8, 0.1, 16, dx * 1.33, 0.6 + H + 2.9, dz * 1.33, 0xf2ead2, { rx: Math.PI / 2 });
      gb.box('metal', 0.06, 0.55, 0.04, 0, 0.6 + H + 3.05, dz * 1.4, 0x222222);
      gb.box('metal', 0.4, 0.06, 0.04, 0.12, 0.6 + H + 2.9, dz * 1.4, 0x222222);
    }
    // pórtico con columnas
    gb.box('wood', W2 * 0.9, 0.2, 2.2, 0, 4.0, D2 + 1.1, 0x6b4a2e);
    for (let i = 0; i < 4; i++) gb.cyl('wallB', 0.22, 0.26, 3.5, 10, -W2 * 0.4 + i * (W2 * 0.8 / 3), 2.3, D2 + 2.0, 0xece4d0);
    gb.box('wood', 2.0, 2.8, 0.15, 0, 0.6 + 1.4, D2 + 0.08, 0x4a2f1c);
    for (let i = 0; i < 6; i++) gb.box('stone', 4 + i * 0.01, 0.18, 1.1, 0, 0.09 + i * 0.03, D2 + 2.6 + (5 - i) * 0.1, 0xa8a294);
    // ventanas
    for (const zz of [-1, 1]) for (let i = 0; i < 5; i++) {
      if (zz === 1 && i === 2) continue;
      const xx = -W2 + 2.0 + i * 2.05;
      gb.box('cloth', 0.9, 1.5, 0.1, xx, 0.6 + 2.0, zz * (D2 + 0.04), 0x34506a);
      gb.box('cloth', 0.9, 1.5, 0.1, xx, 0.6 + 5.0, zz * (D2 + 0.04), 0x34506a);
    }
  },
  saloon: (gb) => {
    const W2 = 4.6, D2 = 4.2;
    gb.box('wood', W2 * 2 + 0.3, 0.4, D2 * 2 + 0.3, 0, 0.2, 0, 0x5a3c25);
    gb.box('wallA', W2 * 2, 6.2, D2 * 2, 0, 0.4 + 3.1, 0, 0xb58a58);
    gb.box('wallA', W2 * 2 + 0.2, 2.6, 0.25, 0, 0.4 + 6.2 + 1.3, D2 - 0.05, 0xc29a64); // frente falso
    gb.box('wood', W2 * 1.6, 0.9, 0.12, 0, 0.4 + 6.2 + 1.1, D2 + 0.12, 0x3a2a1a); // cartel
    gb.box('cloth', W2 * 1.4, 0.55, 0.06, 0, 0.4 + 6.2 + 1.1, D2 + 0.2, 0xe8d8a8);
    gb.box('roofA', W2 * 2 + 0.6, 0.12, D2 * 2 + 0.6, 0, 0.4 + 6.2 + 0.1, 0, 0xffffff);
    // porche con techo y balcón
    gb.box('wood', W2 * 2 + 0.4, 0.14, 2.4, 0, 3.4, D2 + 1.2, 0x6b4a2e);
    gb.box('wood', W2 * 2 + 0.4, 0.2, 2.4, 0, 0.5, D2 + 1.2, 0x7a5532);
    for (let i = 0; i < 5; i++) gb.box('wood', 0.14, 3.0, 0.14, -W2 + i * (W2 / 2), 2.0, D2 + 2.3, 0x5a3c25);
    for (let i = 0; i < 9; i++) gb.box('wood', 0.05, 0.8, 0.05, -W2 + i * (W2 / 4), 3.9, D2 + 2.3, 0x5a3c25);
    gb.box('wood', W2 * 2, 0.06, 0.06, 0, 4.3, D2 + 2.3, 0x5a3c25);
    // puertas batientes y ventanas
    for (const sx of [-1, 1]) gb.box('wood', 0.75, 1.3, 0.06, sx * 0.4, 1.3, D2 + 0.03, 0x4a3524);
    for (const sx of [-1, 1]) {
      gb.box('cloth', 1.3, 1.5, 0.08, sx * 2.8, 1.8, D2 + 0.04, 0x34506a);
      gb.box('cloth', 1.0, 1.4, 0.08, sx * 2.6, 4.9, D2 + 0.04, 0x34506a);
    }
    gb.box('cloth', 0.9, 1.9, 0.08, 0, 4.7, D2 + 0.04, 0x34506a);
  },
  trough: (gb) => {
    gb.box('wood', 2.2, 0.5, 0.6, 0, 0.45, 0, 0x6b4a2e);
    gb.box('cloth', 2.0, 0.02, 0.4, 0, 0.7, 0, 0x2a4a5e);
    for (const sx of [-1, 1]) gb.box('wood', 0.12, 0.45, 0.5, sx * 0.95, 0.22, 0, 0x4a3524);
  },
  hitchrail: (gb) => {
    for (const sx of [-1, 1]) gb.cyl('wood', 0.07, 0.08, 1.4, 7, sx * 1.1, 0.7, 0, 0x4a3524);
    gb.box('wood', 2.4, 0.1, 0.1, 0, 1.2, 0, 0x5a3c25);
    gb.box('wood', 2.4, 0.08, 0.08, 0, 0.8, 0, 0x5a3c25);
  },
  fountain: (gb) => {
    gb.cyl('stone', 2.3, 2.45, 0.7, 18, 0, 0.35, 0, 0xffffff);
    gb.cyl('cloth', 2.0, 2.0, 0.02, 18, 0, 0.66, 0, 0x2a4a5e);
    gb.cyl('stone', 0.35, 0.45, 1.6, 10, 0, 1.4, 0, 0xffffff);
    gb.cyl('stone', 1.0, 0.5, 0.25, 12, 0, 2.15, 0, 0xffffff);
    gb.cyl('cloth', 0.85, 0.85, 0.02, 12, 0, 2.26, 0, 0x2a4a5e);
    gb.cyl('stone', 0.14, 0.2, 0.9, 8, 0, 2.7, 0, 0xffffff);
    gb.sphere('stone', 0.22, 0, 3.2, 0, 0xffffff);
  },
  // ---- lugares especiales (donde se esconden las armas únicas) ----
  hut: (gb) => {   // cabaña abierta al frente (+z)
    gb.box('wood', 4.4, 2.5, 0.22, 0, 1.25, -1.7, 0x6b4a2e);
    for (const sx of [-1, 1]) gb.box('wood', 0.22, 2.5, 3.6, sx * 2.1, 1.25, 0, 0x5a3c25);
    gb.box('wood', 4.9, 0.16, 4.3, 0, 2.62, 0.1, 0x4a3524, { rx: 0.1 });
    gb.box('roofA', 5.0, 0.1, 4.4, 0, 2.74, 0.12, 0xffffff, { rx: 0.1 });
    gb.box('wood', 4.2, 0.06, 3.4, 0, 0.03, 0, 0x7a5a3a);
    for (const sx of [-1, 1]) gb.box('wood', 0.2, 2.6, 0.2, sx * 2.1, 1.3, 1.8, 0x4a3524);
    gb.box('cloth', 0.9, 0.04, 0.6, -1.2, 0.08, -1.2, 0x7a2a22);
    gb.cyl('wood', 0.2, 0.2, 0.5, 8, 1.4, 0.25, -1.2, 0x7a5230);
  },
  tower: (gb) => {   // torre de vigilancia
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.3, 7.2, 0.3, sx * 1.5, 3.6, sz * 1.5, 0x5a3c25);
    for (const y of [1.8, 3.8]) for (const sx of [-1, 1]) {
      gb.box('wood', 0.12, 0.12, 3.2, sx * 1.5, y, 0, 0x4a3524);
      gb.box('wood', 3.2, 0.12, 0.12, 0, y + 0.2, sx * 1.5, 0x4a3524);
    }
    gb.box('wood', 3.8, 0.2, 3.8, 0, 5.4, 0, 0x6b4a2e);
    for (const sx of [-1, 1]) { gb.box('wood', 3.8, 0.9, 0.1, 0, 6.0, sx * 1.85, 0x5a3c25); gb.box('wood', 0.1, 0.9, 3.6, sx * 1.85, 6.0, 0, 0x5a3c25); }
    gb.cone('roofA', 3.2, 1.8, 4, 0, 8.1, 0, 0xffffff, { ry: Math.PI / 4 });
    for (let i = 0; i < 9; i++) gb.box('wood', 0.9, 0.08, 0.12, 0, 0.5 + i * 0.58, 1.62, 0x4a3524, { rx: -0.18 });
    gb.box('wood', 0.1, 5.2, 0.1, -0.45, 2.7, 1.66, 0x4a3524); gb.box('wood', 0.1, 5.2, 0.1, 0.45, 2.7, 1.66, 0x4a3524);
  },
  ruin: (gb) => {   // ruinas de piedra de un viejo fortín
    const seg = [[-3, 0, 2.6, 1.4], [-1.6, -2.9, 2.2, 2.2], [1.0, -3.0, 2.8, 1.0], [3.0, -0.6, 2.6, 2.0], [2.6, 2.4, 1.6, 0.9], [-2.7, 2.6, 1.8, 1.6]];
    seg.forEach(([x, z, l, h], i) => gb.box('stone', i % 2 ? l : 0.7, h, i % 2 ? 0.7 : l, x, h / 2, z, 0xffffff, { ry: i * 0.12 }));
    gb.cyl('stone', 0.45, 0.5, 3.2, 8, -3, 1.6, -2.9, 0xffffff);
    gb.cyl('stone', 0.45, 0.5, 1.6, 8, 3.1, 0.8, 2.9, 0xffffff);
    for (let i = 0; i < 6; i++) gb.box('stone', 0.5, 0.3, 0.4, -1 + i * 0.6, 0.15, 1.6 + (i % 2) * 0.4, 0xffffff, { ry: i });
  },
  bunker: (gb) => {   // puesto militar: contenedor, sacos de arena y mástil
    gb.box('metal', 6, 2.6, 2.5, 0, 1.3, -2.2, 0x4a5a44);
    gb.box('metal', 6.2, 0.15, 2.7, 0, 2.65, -2.2, 0x3a4636);
    gb.box('metal', 1.2, 2.0, 0.1, -1.4, 1.0, -0.92, 0x2a2f28);
    for (let i = 0; i < 9; i++) { const a = -0.95 + i * 0.24; gb.box('cloth', 0.9, 0.38, 0.5, Math.sin(a) * 3.6, 0.19, 1.2 - Math.cos(a) * 1.2 + 0.6, 0x8a7d5a, { ry: -a }); gb.box('cloth', 0.9, 0.38, 0.5, Math.sin(a) * 3.6, 0.57, 1.2 - Math.cos(a) * 1.2 + 0.6, 0x7e7250, { ry: -a + 0.15 }); }
    gb.box('metal', 0.12, 7.5, 0.12, 3.6, 3.75, -2.4, 0x3a3a3a);
    gb.box('cloth', 1.3, 0.8, 0.04, 4.25, 7.0, -2.4, 0x7a2a22);
    gb.cyl('metal', 0.5, 0.5, 1.0, 10, -2.6, 0.5, 0.1, 0x3a4636); gb.cyl('metal', 0.5, 0.5, 1.0, 10, -3.3, 0.5, 0.7, 0x4a5a44);
  },
  // ---- armería (fachada hacia +z, mostrador al frente, el armero queda en z = -0.3) ----
  gunshop: (gb) => {
    const wall = 0xcdb98e, dark = 0x3a2a1c;
    gb.box('wood', 7.2, 0.14, 6.6, 0, 0.07, -0.2, 0x6b4a2e);
    gb.box('wallB', 7.0, 3.0, 0.22, 0, 1.64, -3.4, wall);
    for (const sx of [-1, 1]) gb.box('wallB', 0.22, 3.0, 4.7, sx * 3.4, 1.64, -1.05, wall);
    gb.box('wood', 7.7, 0.16, 7.2, 0, 3.3, -0.1, 0x4a3524);
    gb.box('roofA', 7.8, 0.1, 7.3, 0, 3.42, -0.1, 0xffffff);
    gb.box('wallB', 7.2, 1.7, 0.2, 0, 4.2, 1.3, wall);
    gb.box('wood', 7.4, 0.12, 0.3, 0, 5.1, 1.3, dark);
    gb.box('wood', 5.6, 1.05, 0.08, 0, 4.0, 1.44, 0xe0cfa0);
    gb.box('wood', 5.8, 0.08, 0.1, 0, 4.55, 1.45, dark); gb.box('wood', 5.8, 0.08, 0.1, 0, 3.47, 1.45, dark);
    // silueta de pistola pintada en el cartel
    gb.box('metal', 1.6, 0.2, 0.05, 0, 4.15, 1.5, 0x1f1a16);
    gb.box('metal', 0.5, 0.5, 0.05, -0.55, 3.82, 1.5, 0x1f1a16, { rz: 0.25 });
    gb.box('metal', 0.5, 0.1, 0.05, 0, 3.98, 1.5, 0x1f1a16);
    for (const sx of [-1, 1]) gb.box('wood', 0.2, 3.3, 0.2, sx * 3.35, 1.65, 2.75, 0x4a3524);
    gb.box('wood', 7.2, 0.14, 0.26, 0, 3.22, 2.75, 0x3a2a1c);
    // mostrador
    gb.box('wood', 6.8, 1.02, 0.62, 0, 0.65, 1.05, 0x6b4a2e);
    gb.box('wood', 7.0, 0.09, 0.9, 0, 1.2, 1.05, 0x3a2a1c);
    for (let i = -3; i <= 3; i++) gb.box('wood', 0.08, 0.86, 0.04, i * 0.95, 0.66, 1.37, 0x4a3524);
    // estantes y armas en la pared del fondo
    for (const y of [1.25, 2.15]) gb.box('wood', 6.4, 0.07, 0.5, 0, y, -3.1, 0x5a3c25);
    for (let i = 0; i < 5; i++) {
      const x = -2.7 + i * 0.62;
      gb.box('metal', 0.045, 1.2, 0.05, x, 2.75, -3.27, 0x1d1d20);
      gb.box('wood', 0.07, 0.4, 0.07, x, 2.25, -3.27, 0x6b4426);
    }
    for (let i = 0; i < 4; i++) gb.box('metal', 0.34, 0.2, 0.16, 0.2 + i * 0.7, 1.37, -3.05, [0x4a5a3a, 0x8a3a2a, 0x4a5a3a, 0x7a6a3a][i]);
    for (let i = 0; i < 4; i++) gb.box('wood', 0.3, 0.14, 0.2, -2.6 + i * 0.5, 2.3, -3.05, 0x8a6a40);
    gb.box('wood', 1.1, 0.8, 0.8, 2.6, 0.5, -2.8, 0x8a6a40); gb.box('wood', 0.9, 0.7, 0.7, 2.7, 1.25, -2.8, 0x7a5a30);
    gb.cyl('wood', 0.3, 0.3, 0.9, 10, -2.7, 0.55, -2.7, 0x7a5230);
    // farol sobre el mostrador
    gb.cyl('metal', 0.1, 0.1, 0.24, 8, 2.3, 1.36, 1.05, 0x2a2a2a); gb.sphere('cloth', 0.09, 2.3, 1.52, 1.05, 0xf0c060);
    // escalones
    gb.box('stone', 7.0, 0.12, 0.7, 0, 0.06, 3.3, 0xa8a294);
  },
  // ---- el círculo de la secta: piedras, altar y pentagrama ----
  cultcircle: (gb) => {
    gb.cyl('cloth', 6.6, 6.6, 0.05, 28, 0, 0.025, 0, 0x2a1c18);
    for (let i = 0; i < 5; i++) {
      const a0 = (i * 2 / 5) * Math.PI * 2 - Math.PI / 2, a1 = (((i * 2 + 2) % 5) / 5) * Math.PI * 2 - Math.PI / 2, R = 4.4;
      const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R;
      gb.box('cloth', Math.hypot(x1 - x0, z1 - z0), 0.03, 0.16, (x0 + x1) / 2, 0.07, (z0 + z1) / 2, 0x8a1812, { ry: -Math.atan2(z1 - z0, x1 - x0) });
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, h = 2.2 + (i % 3) * 0.5;
      gb.box('stone', 0.85, h, 0.5, Math.cos(a) * 6.4, h / 2, Math.sin(a) * 6.4, 0xffffff, { ry: -a + Math.PI / 2 + 0.1 * (i % 2) });
      gb.box('cloth', 0.34, 0.34, 0.02, Math.cos(a) * 6.14, h * 0.62, Math.sin(a) * 6.14, 0x8a1812, { ry: -a + Math.PI / 2 });
    }
    gb.box('stone', 2.2, 0.8, 1.1, 0, 0.4, 0, 0xffffff);
    gb.box('stone', 2.4, 0.12, 1.3, 0, 0.86, 0, 0xffffff);
    gb.box('cloth', 0.7, 0.03, 1.31, 0, 0.93, 0, 0x7a1410);
    for (const [cx, cz] of [[-0.9, 0.3], [0.9, -0.3], [-0.5, -0.4], [0.4, 0.4]]) { gb.cyl('cloth', 0.05, 0.05, 0.26, 6, cx, 1.06, cz, 0xe8dfc4); gb.sphere('cloth', 0.04, cx, 1.22, cz, 0xffb040, { sy: 1.4 }); }
    gb.sphere('cloth', 0.13, 0.1, 1.04, -0.1, 0xd8d2c0, { sy: 1.1 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 3.0, z = Math.sin(a) * 3.0;
      gb.cyl('metal', 0.07, 0.1, 1.25, 6, x, 0.62, z, 0x2a2a2a);
      gb.cyl('metal', 0.36, 0.2, 0.2, 10, x, 1.3, z, 0x2a2a2a);
      gb.sphere('cloth', 0.26, x, 1.38, z, 0xd8501c, { sy: 0.55 });
    }
  },
  // ---- guarida de asesinos: tiendas negras, fogata apagada y estandarte ----
  lair: (gb) => {
    for (const [x, z, r] of [[-3.2, -0.5, 2.0], [3.1, -1.0, 1.8]]) {
      gb.cone('cloth', r, 2.4, 4, x, 1.2, z, 0x1c1b1d, { ry: Math.PI / 4 });
      gb.box('cloth', 0.9, 1.5, 0.05, x, 0.75, z + r * 0.62, 0x0d0c0e);
    }
    gb.cyl('stone', 0.9, 0.95, 0.22, 10, 0, 0.11, 1.3, 0x6a6a66);
    gb.cyl('cloth', 0.62, 0.62, 0.05, 10, 0, 0.24, 1.3, 0x151313);
    gb.box('wood', 1.0, 0.12, 0.12, 0, 0.3, 1.3, 0x1c1410, { ry: 0.6 }); gb.box('wood', 1.0, 0.12, 0.12, 0, 0.3, 1.3, 0x1c1410, { ry: -0.6 });
    gb.box('wood', 0.12, 4.2, 0.12, 0, 2.1, -3.2, 0x2a2018);
    gb.box('cloth', 1.3, 0.9, 0.04, 0.7, 3.7, -3.2, 0x151214);
    gb.sphere('cloth', 0.14, 0.7, 3.78, -3.17, 0xd8d2c0, { sy: 1.1 });
    gb.box('wood', 1.6, 1.0, 0.1, -1.0, 0.55, -2.6, 0x2a2018);
    for (let i = 0; i < 4; i++) gb.box('metal', 0.04, 1.1, 0.04, -1.5 + i * 0.3, 0.75, -2.5, 0x3a3a3c, { rz: 0.15 });
    gb.box('wood', 0.8, 0.8, 0.8, 4.6, 0.4, 1.2, 0x3a2c1c); gb.box('wood', 0.8, 0.8, 0.8, -4.7, 0.4, 1.0, 0x3a2c1c);
  },
  // ---- jaula de madera con barrotes (secuestrados) ----
  cage: (gb) => {
    const c = 0x5a3c25;
    gb.box('wood', 2.0, 0.12, 2.0, 0, 0.06, 0, 0x4a3524);
    gb.box('wood', 2.2, 0.12, 2.2, 0, 2.2, 0, 0x4a3524);
    for (let i = -4; i <= 4; i++) for (const [x, z, rx] of [[i * 0.24, -1.0, 0], [i * 0.24, 1.0, 0], [-1.0, i * 0.24, 1], [1.0, i * 0.24, 1]]) gb.box('wood', 0.06, 2.1, 0.06, x, 1.14, z, c);
    for (const y of [0.5, 1.2, 1.9]) { gb.box('wood', 2.06, 0.07, 0.07, 0, y, 1.0, 0x3a2a1c); gb.box('wood', 2.06, 0.07, 0.07, 0, y, -1.0, 0x3a2a1c); gb.box('wood', 0.07, 0.07, 2.06, 1.0, y, 0, 0x3a2a1c); gb.box('wood', 0.07, 0.07, 2.06, -1.0, y, 0, 0x3a2a1c); }
    gb.box('metal', 0.3, 0.22, 0.1, 0.5, 1.1, 1.08, 0x2a2a2a);
  },
  crate: (gb) => {
    gb.box('wood', 0.8, 0.8, 0.8, 0, 0.4, 0, 0x8a6a40);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.08, 0.82, 0.08, sx * 0.36, 0.41, sz * 0.36, 0x5a3c25);
    gb.box('wood', 0.84, 0.06, 0.84, 0, 0.8, 0, 0x5a3c25);
  },
  barrel: (gb) => {
    gb.cyl('wood', 0.33, 0.33, 0.95, 10, 0, 0.475, 0, 0x7a5230);
    gb.cyl('metal', 0.345, 0.345, 0.05, 10, 0, 0.2, 0, 0x2a2a2a);
    gb.cyl('metal', 0.345, 0.345, 0.05, 10, 0, 0.75, 0, 0x2a2a2a);
    gb.cyl('cloth', 0.28, 0.28, 0.02, 10, 0, 0.955, 0, 0x3a2a1a);
  },
  haystack: (gb) => {
    gb.cyl('cloth', 1.05, 1.1, 0.5, 10, 0, 0.25, 0, 0xb99a43);
    gb.cyl('cloth', 0.25, 1.05, 1.3, 10, 0, 1.15, 0, 0xc9a84e);
    gb.sphere('cloth', 0.35, 0, 1.8, 0, 0xb99a43, { sy: 0.7 });
  },
  well: (gb) => {
    gb.cyl('stone', 1.0, 1.05, 0.95, 12, 0, 0.475, 0, 0xffffff);
    gb.cyl('cloth', 0.78, 0.78, 0.02, 12, 0, 0.93, 0, 0x0b1620);
    for (const sx of [-1, 1]) gb.box('wood', 0.14, 2.0, 0.14, sx * 0.95, 1.5, 0, 0x5a3c25);
    gb.box('wood', 2.2, 0.12, 0.12, 0, 2.45, 0, 0x4a3524);
    for (const sg of [-1, 1]) gb.box('roofA', 1.5, 0.08, 1.5, 0, 2.85, sg * 0.55, 0xffffff, { rx: sg * 0.62 });
    gb.cyl('wood', 0.07, 0.07, 1.9, 6, 0, 2.2, 0, 0x4a3524, { rz: Math.PI / 2 });
    gb.cyl('wood', 0.16, 0.14, 0.26, 8, 0.4, 1.35, 0, 0x6b4a2e);
    gb.box('cloth', 0.02, 1.0, 0.02, 0.4, 1.85, 0, 0xb59b6a);
  },
  lamp: (gb) => {
    gb.cyl('metal', 0.05, 0.075, 3.2, 8, 0, 1.6, 0, 0x2a2a2a);
    gb.box('metal', 0.5, 0.05, 0.05, 0.18, 3.18, 0, 0x2a2a2a);
    gb.box('emit', 0.2, 0.26, 0.2, 0.4, 3.0, 0, 0xffdb99);
    gb.box('metal', 0.28, 0.05, 0.28, 0.4, 3.17, 0, 0x222222);
    gb.box('metal', 0.26, 0.04, 0.26, 0.4, 2.86, 0, 0x222222);
  },
  bench: (gb) => {
    gb.box('wood', 1.6, 0.06, 0.45, 0, 0.46, 0, 0x8a6a40);
    gb.box('wood', 1.6, 0.4, 0.05, 0, 0.78, -0.2, 0x8a6a40, { rx: -0.15 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.07, 0.46, 0.07, sx * 0.7, 0.23, sz * 0.17, 0x4a3524);
  },
  fence: (gb) => {
    for (const sx of [-1, 1]) gb.box('wood', 0.1, 1.1, 0.1, sx * 1.15, 0.55, 0, 0x7a5c3a);
    for (const y of [0.45, 0.85]) gb.box('wood', 2.4, 0.08, 0.04, 0, y, 0.02, 0x8a6c47);
    gb.box('wood', 0.07, 1.0, 0.04, 0, 0.5, 0.02, 0x7a5c3a);
  },
  stump: (gb) => {
    gb.cyl('wood', 0.33, 0.42, 0.5, 9, 0, 0.25, 0, 0x6b4a2e);
    gb.cyl('cloth', 0.31, 0.31, 0.01, 9, 0, 0.505, 0, 0xc8a36e);
    gb.box('wood', 0.9, 0.2, 0.2, 0.9, 0.1, 0.1, 0x6b4a2e, { ry: 0.4 });
  },
  woodpile: (gb) => {
    const cols = [0x7a5230, 0x8a6240, 0x6b4a2e];
    const rows = [6, 5, 4];
    rows.forEach((n, r) => {
      for (let i = 0; i < n; i++) gb.cyl('wood', 0.12, 0.12, 1.6, 7, -((n - 1) * 0.26) / 2 + i * 0.26, 0.13 + r * 0.23, 0, cols[(i + r) % 3], { rx: Math.PI / 2 });
    });
  },
  stall: (gb) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) gb.box('wood', 0.09, 2.3, 0.09, sx * 1.1, 1.15, sz * 0.7, 0x5a3c25);
    gb.box('wood', 2.2, 0.9, 0.7, 0, 0.45, 0.35, 0x8a6a40);
    gb.box('wood', 2.3, 0.06, 0.8, 0, 0.93, 0.35, 0xa88050);
    for (let i = 0; i < 8; i++) gb.box('cloth', 0.3, 0.05, 1.8, -1.05 + i * 0.3, 2.35 - (i % 1) * 0, 0, i % 2 ? 0xc94a3a : 0xece4d0, { rx: 0.12 });
    for (let i = 0; i < 6; i++) gb.sphere('cloth', 0.09, -0.8 + i * 0.3, 1.02, 0.35, [0xc0392b, 0xe0a030, 0x6a9a3a][i % 3]);
  },
  cart: (gb) => {
    gb.box('wood', 1.8, 0.12, 1.0, 0, 0.75, 0, 0x7a5532);
    for (const sz of [-1, 1]) gb.box('wood', 1.8, 0.38, 0.06, 0, 0.99, sz * 0.5, 0x6b4a2e);
    gb.box('wood', 0.06, 0.38, 1.0, -0.9, 0.99, 0, 0x6b4a2e);
    for (const sz of [-1, 1]) gb.cyl('wood', 0.45, 0.45, 0.08, 12, -0.1, 0.45, sz * 0.62, 0x4a3524, { rx: Math.PI / 2 });
    gb.box('wood', 1.4, 0.06, 0.06, 1.4, 0.55, 0.3, 0x5a3c25);
    gb.box('wood', 1.4, 0.06, 0.06, 1.4, 0.55, -0.3, 0x5a3c25);
    for (let i = 0; i < 4; i++) gb.sphere('cloth', 0.2, -0.5 + i * 0.35, 1.0, (i % 2) * 0.2 - 0.1, 0xc9a84e, { sy: 0.8 });
  },
  scarecrow: (gb) => {
    gb.box('wood', 0.09, 2.1, 0.09, 0, 1.05, 0, 0x5a3c25);
    gb.box('wood', 1.3, 0.07, 0.07, 0, 1.65, 0, 0x5a3c25);
    gb.box('cloth', 0.5, 0.65, 0.26, 0, 1.4, 0, 0x6b5a3a);
    gb.sphere('cloth', 0.16, 0, 1.95, 0, 0xd9c49a);
    gb.cyl('cloth', 0.26, 0.26, 0.03, 10, 0, 2.08, 0, 0x3a2e22);
    gb.cyl('cloth', 0.15, 0.15, 0.16, 10, 0, 2.16, 0, 0x3a2e22);
    for (const sx of [-1, 1]) gb.box('cloth', 0.05, 0.4, 0.05, sx * 0.7, 1.4, 0, 0xc9a84e);
  },
};

// ------------------------------------------------------------------ árboles, arbustos y rocas
export function buildTree(kind) {
  const gb = new GB(), seed = kind * 7.7 + 1;
  if (kind === 0) { // pino
    gb.cyl('foliage', 0.1, 0.26, 7.2, 6, 0, 3.6, 0, 0x5b4128);
    const radii = [2.4, 2.0, 1.6, 1.2, 0.75], hs = [2.7, 2.5, 2.3, 2.1, 1.9], ys = [1.5, 2.8, 4.1, 5.3, 6.4];
    for (let i = 0; i < 5; i++) {
      const sh = 0.78 + i * 0.07;
      const c = new THREE.Color(0x2f5a35).multiplyScalar(sh);
      gb.cone('foliage', radii[i], hs[i], 8, 0, ys[i] + hs[i] / 2, 0, c, { ry: i * 0.5 });
    }
  } else if (kind === 1) { // roble
    gb.cyl('foliage', 0.2, 0.34, 3.8, 7, 0, 1.9, 0, 0x5a4630);
    gb.box('foliage', 0.14, 1.6, 0.14, 0.7, 3.5, 0.1, 0x5a4630, { rz: -0.9 });
    gb.box('foliage', 0.14, 1.5, 0.14, -0.7, 3.4, -0.2, 0x5a4630, { rz: 0.9 });
    const bl = [[0, 5.0, 0, 2.1, 1], [1.5, 4.2, 0.5, 1.6, 1], [-1.4, 4.3, -0.5, 1.7, 1], [0.2, 6.0, 0.3, 1.5, 0], [-0.5, 3.8, 1.5, 1.3, 0], [0.6, 4.0, -1.5, 1.4, 0]];
    bl.forEach((b, i) => gb.blob('foliage', b[3], b[4], b[0], b[1], b[2], i % 2 ? 0x4f8a3c : 0x467a35, seed + i, { amp: 0.14, lo: 0.62, hi: 1.2, facet: true }));
  } else { // abedul
    gb.cyl('foliage', 0.1, 0.17, 4.8, 6, 0, 2.4, 0, 0xddd8ca);
    for (const y of [0.8, 1.6, 2.5, 3.3]) gb.cyl('foliage', 0.105 + (4 - y) * 0.003, 0.105 + (4 - y) * 0.003, 0.08, 6, 0, y, 0, 0x2b2824);
    const bl = [[0, 5.3, 0, 1.5, 1], [0.8, 4.4, 0.4, 1.1, 0], [-0.8, 4.6, -0.3, 1.2, 0], [0.1, 6.2, 0.1, 1.0, 0]];
    bl.forEach((b, i) => gb.blob('foliage', b[3], b[4], b[0], b[1], b[2], 0x86b04a, seed + i, { amp: 0.14, lo: 0.7, hi: 1.2, facet: true }));
  }
  const g = gb.build();
  return [{ key: 'foliage', geo: g.foliage, cast: true }];
}

export function buildBush(kind) {
  const gb = new GB();
  const col = kind === 0 ? 0x3d6b30 : 0x587a3a;
  gb.blob('foliage', 0.62, 1, 0, 0.45, 0, col, 3 + kind, { amp: 0.2, lo: 0.6, hi: 1.2, sy: 0.8, facet: true });
  gb.blob('foliage', 0.45, 0, 0.5, 0.32, 0.2, col, 5 + kind, { amp: 0.2, lo: 0.6, hi: 1.2, facet: true });
  gb.blob('foliage', 0.4, 0, -0.45, 0.3, -0.2, col, 8 + kind, { amp: 0.2, lo: 0.6, hi: 1.2, facet: true });
  return [{ key: 'foliage', geo: gb.build().foliage, cast: false }];
}

export function buildRock(kind) {
  let g = new THREE.IcosahedronGeometry(1, kind === 2 ? 2 : 1);
  if (g.index) g = g.toNonIndexed();
  const p = g.attributes.position, n = p.count, rnd = mulberry32(900 + kind);
  const sc = [[1.25, 0.8, 1.0], [1.0, 1.0, 0.9], [1.5, 0.65, 1.1]][kind];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.28 * Math.sin(x * 3.7 + kind) * Math.cos(z * 3.1 + kind * 2) + 0.18 * Math.sin(y * 5.3 + kind * 3);
    p.setXYZ(i, x * k * sc[0], Math.max(y * k * sc[1], -0.35), z * k * sc[2]);
  }
  g.computeVertexNormals();
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const f = 0.8 + rnd() * 0.3;
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = f; col[(i + k) * 3 + 1] = f * 0.97; col[(i + k) * 3 + 2] = f * 0.93; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(0, 0.28, 0);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return [{ key: 'rock', geo: g, cast: false }];
}

// ------------------------------------------------------------------ instanciado por chunk
export class Instancer {
  constructor(scene, M) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.M = M;
    this.kinds = {};
    this.items = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._sph = new THREE.Sphere(); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4();
    this.tick = 0;
  }
  defineKind(name, parts, viewDist, shadowDist) { this.kinds[name] = { parts, viewDist, shadowDist, buckets: new Map() }; }
  place(name, x, y, z, yaw, sx, sy = sx, tint = 1) {
    const k = this.kinds[name];
    const cx = clamp(Math.floor((x + HALF) / CH), 0, NCH - 1), cz = clamp(Math.floor((z + HALF) / CH), 0, NCH - 1);
    const key = cz * NCH + cx;
    let b = k.buckets.get(key);
    if (!b) { b = { cx, cz, mats: [], tints: [], count: 0 }; k.buckets.set(key, b); }
    this._q.setFromAxisAngle(this._up, yaw);
    this._p.set(x, y, z); this._s.set(sx, sy, sx);
    this._m.compose(this._p, this._q, this._s);
    for (let i = 0; i < 16; i++) b.mats.push(this._m.elements[i]);
    b.tints.push(tint); b.count++;
    return { name, key, idx: b.count - 1 };
  }
  // oculta una instancia ya construida (árbol talado)
  hide(h) {
    if (!h) return;
    const ms = this.kinds[h.name].meshes && this.kinds[h.name].meshes.get(h.key);
    if (!ms) return;
    this._m.makeScale(0, 0, 0);
    for (const m of ms) { m.setMatrixAt(h.idx, this._m); m.instanceMatrix.needsUpdate = true; }
  }
  finalize() {
    const c = new THREE.Color();
    for (const [name, k] of Object.entries(this.kinds)) {
      k.meshes = new Map();
      for (const [bkey, b] of k.buckets) {
        const bm = []; k.meshes.set(bkey, bm);
        for (const part of k.parts) {
          const mat = this.M[part.key];
          const mesh = new THREE.InstancedMesh(part.geo, mat, b.count);
          mesh.instanceMatrix.array.set(b.mats);
          mesh.instanceMatrix.needsUpdate = true;
          let varied = false;
          for (let i = 0; i < b.count; i++) if (Math.abs(b.tints[i] - 1) > 0.01) { varied = true; break; }
          if (varied) for (let i = 0; i < b.count; i++) { c.setRGB(b.tints[i], b.tints[i], b.tints[i]); mesh.setColorAt(i, c); }
          mesh.frustumCulled = false;
          mesh.matrixAutoUpdate = false;
          mesh.castShadow = false;
          mesh.receiveShadow = part.key !== 'glass' && part.key !== 'emit';
          mesh.visible = false;
          this.root.add(mesh); bm.push(mesh);
          this.items.push({ mesh, cast: part.cast !== false && part.key !== 'glass' && part.key !== 'emit' && part.key !== 'cloth', cx: -HALF + (b.cx + 0.5) * CH, cz: -HALF + (b.cz + 0.5) * CH, view: k.viewDist, shadow: k.shadowDist });
        }
      }
      k.buckets.clear();
    }
  }
  update(camera, px, pz) {
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._fr.setFromProjectionMatrix(this._pm);
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const d = Math.hypot(it.cx - px, it.cz - pz) - 72;
      let vis = d < it.view;
      if (vis && d > 40) { this._sph.center.set(it.cx, 30, it.cz); this._sph.radius = 95; vis = this._fr.intersectsSphere(this._sph); }
      it.mesh.visible = vis;
      it.mesh.castShadow = vis && it.cast && d < it.shadow;
    }
  }
}

// Lotes estáticos: fusiona las partes de varias casas únicas por zona y material.
// Así cada casa puede tener su propia geometría sin multiplicar las llamadas de dibujo.
export class StaticBatcher {
  constructor(scene, M) {
    this.scene = scene; this.M = M;
    this.buckets = new Map();
    this.items = [];
    this._sph = new THREE.Sphere(); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4();
  }
  addParts(id, parts, matrix, opts = {}) {
    let b = this.buckets.get(id);
    if (!b) { b = { map: new Map(), view: opts.view || 760, shadow: opts.shadow || 125 }; this.buckets.set(id, b); }
    for (const p of parts) {
      if (p.key === 'glass') continue;
      const arr = b.map.get(p.key) || [];
      const g = p.geo.clone();
      g.applyMatrix4(matrix);
      arr.push(g);
      b.map.set(p.key, arr);
    }
  }
  finalize() {
    for (const b of this.buckets.values()) {
      for (const [key, arr] of b.map) {
        const mat = this.M[key]; if (!mat) continue;
        const geo = arr.length === 1 ? arr[0] : mergeGeometries(arr, false);
        if (!geo) continue;
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = true;
        mesh.receiveShadow = key !== 'emit' && key !== 'cloth';
        mesh.castShadow = false;
        mesh.visible = false;
        this.scene.add(mesh);
        this.items.push({ mesh, sphere: geo.boundingSphere, view: b.view, shadow: b.shadow, cast: key !== 'emit' && key !== 'cloth' });
      }
    }
    this.buckets.clear();
  }
  update(camera, px, pz) {
    this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._fr.setFromProjectionMatrix(this._pm);
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i], sp = it.sphere, r = sp.radius;
      const d = Math.hypot(sp.center.x - px, sp.center.z - pz) - r;
      const vis = d < it.view && this._fr.intersectsSphere(sp);
      it.mesh.visible = vis;
      it.mesh.castShadow = vis && it.cast && d < it.shadow;
    }
  }
}

// ------------------------------------------------------------------ terreno por chunks
const LODS = [64, 32, 16];
export function buildTerrainGeometry(W, cx, cz, lod) {
  const n = LODS[lod], size = CH, step = size / n;
  const x0 = -HALF + cx * CH, z0 = -HALF + cz * CH;
  const m = n + 3, hs = new Float32Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) hs[j * m + i] = W.heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step);
  const g1 = n + 1, nv = g1 * g1, sk = 4 * g1, total = nv + sk;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), road = new Float32Array(total), snow = new Float32Array(total);
  const noise = W.noise;
  const skirt = [2.2, 5, 12][lod];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const v = j * g1 + i, x = x0 + i * step, z = z0 + j * step;
    const h = hs[(j + 1) * m + (i + 1)];
    pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z;
    const hl = hs[(j + 1) * m + i], hr = hs[(j + 1) * m + i + 2], hd = hs[j * m + i + 1], hu = hs[(j + 2) * m + i + 1];
    let nx = (hl - hr) / (2 * step), nz = (hd - hu) / (2 * step);
    const il = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
    nor[v * 3] = nx * il; nor[v * 3 + 1] = il; nor[v * 3 + 2] = nz * il;
    const dry = smoothstep(-0.1, 0.3, noise.fbm(x * 0.006 + 40, z * 0.006 - 70, 2));
    const fo = W.forestDensity(x, z, h);
    const k = 1 - 0.3 * fo;
    col[v * 3] = (1.15 + 0.4 * dry) * k; col[v * 3 + 1] = (1.25 + 0.1 * dry) * k; col[v * 3 + 2] = (1.0 - 0.15 * dry) * k;
    road[v] = W.roadDist(x, z, 12);
    snow[v] = W.snowAt ? W.snowAt(x, z) : 0;
  }
  const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * g1 + i, b = a + 1, c = a + g1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // faldones para tapar grietas entre niveles de detalle
  const edges = [
    (t) => t, // z0 edge: j=0, i=t
    (t) => n * g1 + t, // z1 edge
    (t) => t * g1, // x0 edge
    (t) => t * g1 + n, // x1 edge
  ];
  for (let e = 0; e < 4; e++) {
    const base = nv + e * g1;
    for (let t = 0; t <= n; t++) {
      const src = edges[e](t), dst = base + t;
      pos[dst * 3] = pos[src * 3]; pos[dst * 3 + 1] = pos[src * 3 + 1] - skirt; pos[dst * 3 + 2] = pos[src * 3 + 2];
      nor[dst * 3] = nor[src * 3]; nor[dst * 3 + 1] = nor[src * 3 + 1]; nor[dst * 3 + 2] = nor[src * 3 + 2];
      col[dst * 3] = col[src * 3]; col[dst * 3 + 1] = col[src * 3 + 1]; col[dst * 3 + 2] = col[src * 3 + 2];
      road[dst] = road[src]; snow[dst] = snow[src];
    }
    for (let t = 0; t < n; t++) {
      const s0 = edges[e](t), s1 = edges[e](t + 1), d0 = base + t, d1 = base + t + 1;
      idx.push(s0, d0, s1, s1, d0, d1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(road, 1));
  g.setAttribute('aSnow', new THREE.BufferAttribute(snow, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------------ cielo, agua, nubes
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x3f7bd0) }, uHor: { value: new THREE.Color(0xc4d8ea) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.3).normalize() }, uSunCol: { value: new THREE.Color(0xffe2a8) },
    },
    vertexShader: 'varying vec3 vDir;\nvoid main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHor, uTop, pow(h, 0.5));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 900.0) * 3.0 + pow(sd, 28.0) * 0.22 + pow(sd, 5.0) * 0.07);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

export function createWater(T) {
  T.water.repeat.set(300, 300);
  const mat = new THREE.MeshStandardMaterial({ map: T.water, color: 0xffffff, transparent: true, opacity: 0.82, roughness: 0.12, metalness: 0.0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.renderOrder = 1;
  return mesh;
}

export function createClouds(T) {
  const g = new THREE.Group();
  const rnd = mulberry32(555);
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.SpriteMaterial({ map: T.cloud, transparent: true, opacity: 0.8 + rnd() * 0.2, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    const a = rnd() * Math.PI * 2, d = 500 + rnd() * 900;
    s.position.set(Math.cos(a) * d, 280 + rnd() * 160, Math.sin(a) * d);
    const w = 420 + rnd() * 420;
    s.scale.set(w, w * 0.45, 1);
    g.add(s);
  }
  return g;
}

// cartel con nombre
export function createSign(tex) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3c25, roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), wood);
    p.position.set(sx * 1.2, 1.3, 0); p.castShadow = true; g.add(p);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 0.08), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  board.position.set(0, 2.05, 0); board.castShadow = true; g.add(board);
  return g;
}

// ------------------------------------------------------------------ pasto cercano
export class GrassSystem {
  constructor(scene, M, W) {
    this.scene = scene; this.W = W; this.M = M;
    this.cells = new Map();
    this.cell = 24;
    this.R = 3;
    // mechón: 3 planos cruzados
    const gb = new GB();
    const planes = [];
    for (let k = 0; k < 3; k++) {
      const g = new THREE.PlaneGeometry(1.0, 0.75);
      g.translate(0, 0.375, 0);
      g.rotateY((k * Math.PI) / 3);
      const n = g.attributes.position.count, c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const y = g.attributes.position.getY(i) / 0.75, s = 0.55 + 0.6 * y;
        c[i * 3] = s; c[i * 3 + 1] = s; c[i * 3 + 2] = s * 0.9;
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      planes.push(g);
    }
    this.geo = mergeGeometries(planes, false);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.last = { i: 1e9, j: 1e9 };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    this._up = new THREE.Vector3(0, 1, 0);
  }
  buildCell(i, j) {
    const W = this.W, C = this.cell;
    const rnd = mulberry32(i * 73856093 ^ j * 19349663 ^ 7);
    const count = 760;
    const mats = [], cols = [];
    for (let n = 0; n < count; n++) {
      const x = (i + rnd()) * C, z = (j + rnd()) * C;
      const h = W.heightAt(x, z);
      if (h < 0.9) continue;
      const hx = W.heightAt(x + 1, z);
      if (Math.abs(hx - h) > 0.7) continue;
      if (W.roadDist(x, z, 4) < 2.8) continue;
      if (W.floorAt(x, z) !== null) continue;
      if (W.snowAt && W.snowAt(x, z) > 0.4) continue;
      const dens = 1 - W.forestDensity(x, z, h) * 0.55;
      if (rnd() > dens) continue;
      const s = 0.7 + rnd() * 0.8;
      this._q.setFromAxisAngle(this._up, rnd() * 6.28);
      this._p.set(x, h - 0.03, z); this._s.set(s, s * (0.8 + rnd() * 0.6), s);
      this._m.compose(this._p, this._q, this._s);
      for (let k = 0; k < 16; k++) mats.push(this._m.elements[k]);
      const b = 0.75 + rnd() * 0.5, dry = Math.max(0, Math.sin(x * 0.021 + z * 0.017) + Math.sin(x * 0.043 - z * 0.05) * 0.6 - 0.5) * 0.7;   // manchones de pasto seco
      cols.push(b * (1.1 + rnd() * 0.3 + dry * 0.55), b * (1.1 + rnd() * 0.2 + dry * 0.12), b * (0.9 - dry * 0.3));
    }
    const cnt = mats.length / 16;
    if (!cnt) return { mesh: null };
    const mesh = new THREE.InstancedMesh(this.geo, this.M.grass, cnt);
    mesh.instanceMatrix.array.set(mats);
    for (let k = 0; k < cnt; k++) { this._c.setRGB(cols[k * 3], cols[k * 3 + 1], cols[k * 3 + 2]); mesh.setColorAt(k, this._c); }
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return { mesh };
  }
  update(px, pz, budget = 2) {
    const ci = Math.floor(px / this.cell), cj = Math.floor(pz / this.cell);
    // eliminar lejanas
    for (const [k, c] of this.cells) {
      const [i, j] = k.split(',').map(Number);
      if (Math.abs(i - ci) > this.R + 1 || Math.abs(j - cj) > this.R + 1) {
        if (c.mesh) { this.group.remove(c.mesh); c.mesh.dispose(); }
        this.cells.delete(k);
      }
    }
    let built = 0;
    for (let r = 0; r <= this.R && built < budget; r++) for (let dj = -r; dj <= r && built < budget; dj++) for (let di = -r; di <= r && built < budget; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj, k = i + ',' + j;
      if (this.cells.has(k)) continue;
      this.cells.set(k, this.buildCell(i, j));
      built++;
    }
  }
}
