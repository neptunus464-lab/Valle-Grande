// Texturas procedurales (canvas) para terreno, casas y efectos
import * as THREE from 'three';
import { mulberry32, clamp, smoothstep } from './util.js';

const N = 512;

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// campo de ruido periódico (se repite sin costuras). Devuelve Float32Array [0,1]
function field(size, px, py, oct, seed) {
  const rnd = mulberry32(seed);
  const out = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const PX = px << o, PY = py << o;
    const lat = new Float32Array(PX * PY);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * PY, y0 = Math.floor(fy);
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      const ya = (y0 % PY) * PX, yb = ((y0 + 1) % PY) * PX;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * PX, x0 = Math.floor(fx);
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const xa = x0 % PX, xb = (x0 + 1) % PX;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * tx;
        const b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * tx;
        out[y * size + x] += (a + (b - a) * ty) * amp;
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function paint(size, fn) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = (y * size + x) * 4;
    const col = fn(x, y, o);
    d[o] = clamp(col[0], 0, 255); d[o + 1] = clamp(col[1], 0, 255); d[o + 2] = clamp(col[2], 0, 255); d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function toTex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function createTextures() {
  const T = {};
  const S = N;

  // --- césped
  {
    const n1 = field(S, 16, 16, 4, 11), n2 = field(S, 4, 4, 3, 12), sp = field(S, 128, 128, 1, 13);
    T.grass = toTex(paint(S, (x, y) => {
      const i = y * S + x;
      const v = 0.62 + n1[i] * 0.7 + (sp[i] - 0.5) * 0.35;
      const t = n2[i];
      return [56 * v + 18 * t, 98 * v + 8 * t, 40 * v];
    }));
  }
  // --- tierra / camino
  {
    const n1 = field(S, 12, 12, 4, 21), sp = field(S, 160, 160, 1, 22), n2 = field(S, 3, 3, 2, 23);
    T.dirt = toTex(paint(S, (x, y) => {
      const i = y * S + x;
      const v = 0.7 + n1[i] * 0.6 + (sp[i] - 0.5) * 0.4;
      const p = sp[i] > 0.93 ? 1.35 : 1;
      return [126 * v * p, 100 * v * p, 72 * v * p + 6 * n2[i]];
    }));
  }
  // --- roca
  {
    const n1 = field(S, 8, 8, 5, 31), n2 = field(S, 20, 20, 3, 32);
    T.rock = toTex(paint(S, (x, y) => {
      const i = y * S + x;
      const crack = Math.abs(n2[i] - 0.5) < 0.018 ? 0.55 : 1;
      const v = (0.55 + n1[i] * 0.9) * crack;
      return [122 * v, 116 * v, 108 * v];
    }));
  }
  // --- tablones verticales (paredes de cabaña)
  {
    const gr = field(S, 24, 3, 3, 41), nn = field(S, 6, 6, 3, 42);
    const rnd = mulberry32(43), pv = Array.from({ length: 16 }, () => 0.72 + rnd() * 0.5);
    T.planks = toTex(paint(S, (x, y) => {
      const i = y * S + x, p = Math.floor(x / 32), lx = x % 32;
      const gap = lx < 1.5 || lx > 30.5 ? 0.38 : 1;
      const v = pv[p] * (0.82 + gr[i] * 0.4) * gap * (0.9 + nn[i] * 0.2);
      return [150 * v, 114 * v, 78 * v];
    }));
  }
  // --- revoque
  {
    const n1 = field(S, 8, 8, 5, 51), n2 = field(S, 3, 3, 3, 52);
    T.plaster = toTex(paint(S, (x, y) => {
      const i = y * S + x;
      const stain = n2[i] > 0.66 ? 0.9 : 1;
      const v = (0.88 + n1[i] * 0.2) * stain;
      return [228 * v, 220 * v, 200 * v];
    }));
  }
  // --- tejas de madera
  {
    const nn = field(S, 10, 10, 3, 61);
    const rnd = mulberry32(62), rv = new Float32Array(16 * 16).map(() => 0.6 + rnd() * 0.6);
    T.shingle = toTex(paint(S, (x, y) => {
      const r = Math.floor(y / 32), v0 = (y % 32) / 32;
      const sw = 64, c = Math.floor((x + (r % 2) * 32) / sw) & 7, lx = (x + (r % 2) * 32) % sw;
      const k = rv[(r & 15) * 16 + c];
      const edge = lx < 2 ? 0.45 : 1;
      const shade = v0 > 0.82 ? 0.55 + (1 - v0) * 1.6 : 1;
      const v = k * edge * shade * (0.85 + nn[y * S + x] * 0.3);
      return [92 * v, 84 * v, 76 * v];
    }));
  }
  // --- tejas de barro
  {
    const nn = field(S, 10, 10, 3, 71);
    const rnd = mulberry32(72), rv = new Float32Array(64).map(() => 0.8 + rnd() * 0.35);
    T.tile = toTex(paint(S, (x, y) => {
      const r = Math.floor(y / 42.67), v0 = ((y % 42.67) / 42.67);
      const cx = Math.floor(x / 32), lx = (x % 32) / 32;
      const bar = 0.78 + 0.22 * Math.cos((lx - 0.5) * Math.PI);
      const edge = v0 > 0.86 ? 0.5 + (1 - v0) * 3 : 1;
      const v = rv[(cx + r * 3) & 63] * bar * edge * (0.9 + nn[y * S + x] * 0.2);
      return [182 * v, 82 * v, 52 * v];
    }));
  }
  // --- piedra (bloques)
  {
    const nn = field(S, 12, 12, 4, 81);
    const cells = 7, pts = [];
    const rnd = mulberry32(82);
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.2 + rnd() * 0.6) / cells, (j + 0.2 + rnd() * 0.6) / cells, 0.65 + rnd() * 0.5]);
    T.stone = toTex(paint(S, (x, y) => {
      const u = x / S, v = y / S;
      let d1 = 9, d2 = 9, id = 0;
      const ci = Math.floor(u * cells), cj = Math.floor(v * cells);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = (ci + di + cells) % cells, jj = (cj + dj + cells) % cells;
        const p = pts[jj * cells + ii];
        const px = p[0] + (ci + di < 0 ? -1 : ci + di >= cells ? 1 : 0), py = p[1] + (cj + dj < 0 ? -1 : cj + dj >= cells ? 1 : 0);
        const d = Math.hypot((u - px) * 1.0, (v - py) * 1.0);
        if (d < d1) { d2 = d1; d1 = d; id = jj * cells + ii; } else if (d < d2) d2 = d;
      }
      const mortar = d2 - d1 < 0.012 ? 0.45 : 1;
      const k = pts[id][2] * mortar * (0.85 + nn[y * S + x] * 0.3);
      return [128 * k, 124 * k, 116 * k];
    }));
  }
  // --- tablas de madera horizontales (piso, muebles)
  {
    const gr = field(S, 3, 40, 3, 91), nn = field(S, 5, 5, 3, 92);
    const rnd = mulberry32(93), bv = Array.from({ length: 8 }, () => 0.7 + rnd() * 0.5);
    T.wood = toTex(paint(S, (x, y) => {
      const i = y * S + x, b = Math.floor(y / 64), ly = y % 64;
      const gap = ly < 1.5 ? 0.4 : 1;
      const v = bv[b] * (0.8 + gr[i] * 0.45) * gap * (0.92 + nn[i] * 0.16);
      return [158 * v, 118 * v, 80 * v];
    }));
  }
  // --- agua
  {
    const n1 = field(256, 8, 8, 4, 101), n2 = field(256, 16, 16, 3, 102);
    const c = paint(256, (x, y) => {
      const i = y * 256 + x;
      const v = 0.75 + n1[i] * 0.35 + (n2[i] > 0.62 ? 0.18 : 0);
      return [60 * v, 112 * v, 132 * v];
    });
    T.water = toTex(c);
  }
  // --- mechón de pasto (alfa)
  {
    const c = canvas(128, 128), g = c.getContext('2d');
    const rnd = mulberry32(111);
    for (let k = 0; k < 11; k++) {
      const x0 = 14 + rnd() * 100, h = 70 + rnd() * 52, lean = (rnd() - 0.5) * 46, w = 5 + rnd() * 4;
      const grd = g.createLinearGradient(0, 128, 0, 128 - h);
      grd.addColorStop(0, '#2f5a22'); grd.addColorStop(1, rnd() < 0.5 ? '#9cc560' : '#7fb04a');
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(x0 - w, 128);
      g.quadraticCurveTo(x0 - w * 0.4 + lean * 0.3, 128 - h * 0.55, x0 + lean, 128 - h);
      g.quadraticCurveTo(x0 + w * 0.4 + lean * 0.3, 128 - h * 0.55, x0 + w, 128);
      g.closePath(); g.fill();
    }
    T.blade = toTex(c, true, false);
  }
  // --- nube
  {
    const c = canvas(256, 128), g = c.getContext('2d');
    const rnd = mulberry32(121);
    for (let k = 0; k < 26; k++) {
      const x = 40 + rnd() * 176, y = 40 + rnd() * 48, r = 20 + rnd() * 30;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
    }
    T.cloud = toTex(c, true, false);
  }
  // --- fogonazo y polvo
  {
    const c = canvas(64), g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,250,210,1)'); grd.addColorStop(0.25, 'rgba(255,200,90,0.85)'); grd.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    T.flash = toTex(c, true, false);
    const c2 = canvas(64), g2 = c2.getContext('2d');
    const gr2 = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr2.addColorStop(0, 'rgba(160,140,110,0.7)'); gr2.addColorStop(1, 'rgba(160,140,110,0)');
    g2.fillStyle = gr2; g2.fillRect(0, 0, 64, 64);
    T.dust = toTex(c2, true, false);
  }
  return T;
}

// cartel de madera con el nombre del pueblo
export function signTexture(text) {
  const c = canvas(512, 128), g = c.getContext('2d');
  g.fillStyle = '#6d4a2b'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 128; i += 16) { g.fillStyle = i % 32 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.05)'; g.fillRect(0, i, 512, 8); }
  g.strokeStyle = '#3b2814'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 120);
  g.fillStyle = '#f2e3c4'; g.font = 'bold 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
