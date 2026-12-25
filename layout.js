// Diseño procedural de casas: cada casa recibe su propio plano, ventanas, tejado,
// palette, mobiliario y objetos. Los datos son puros (sin THREE) para compartirlos
// entre el mundo (colisiones), la geometría y el bucle principal.
import { mulberry32 } from './util.js';

export const FURN = {
  stove:    { w: 0.7, d: 0.7, h: 1.0, col: true },
  table:    { w: 1.3, d: 0.8, h: 0.75, col: true },
  stool:    { w: 0.4, d: 0.4, h: 0.45, col: true },
  bed:      { w: 1.0, d: 2.0, h: 0.55, col: true },
  wardrobe: { w: 1.0, d: 0.55, h: 1.9, col: true },
  chest:    { w: 0.8, d: 0.5, h: 0.5, col: true },
  shelf:    { w: 1.4, d: 0.3, h: 1.7, col: true },
  rug:      { w: 2.4, d: 1.6, h: 0.02, col: false },
  bearrug:  { w: 2.6, d: 1.8, h: 0.03, col: false },
  gtable:   { w: 1.9, d: 0.8, h: 0.85, col: true },
  armchair: { w: 0.9, d: 0.9, h: 0.95, col: true },
  crate:    { w: 0.9, d: 0.9, h: 0.9, col: true },
  barrel:   { w: 0.7, d: 0.7, h: 0.95, col: true },
  rack:     { w: 1.9, d: 0.2, h: 0.5, col: false },
};

export const STYLE_NAMES = { A: 'Cabaña de madera', B: 'Casa de campo', C: 'Casa de piedra' };

const DIMS = {
  A: { w: [6.2, 8.4], d: [5.0, 6.6], h: [2.55, 2.95], porch: [1.2, 1.95], rise: [1.35, 1.95], T: 0.2, dw: [0.96, 1.12], dh: [2.05, 2.2] },
  B: { w: [8.2, 10.6], d: [6.2, 8.1], h: [2.75, 3.15], porch: [1.65, 2.5], rise: [1.85, 2.6], T: 0.22, dw: [1.0, 1.2], dh: [2.1, 2.25] },
  C: { w: [7.0, 9.2], d: [5.6, 7.4], h: [2.65, 3.05], porch: [1.35, 2.15], rise: [1.55, 2.25], T: 0.24, dw: [0.98, 1.15], dh: [2.05, 2.2] },
};

const PALETTES = {
  A: {
    wall:   [0xffffff, 0xfff0dc, 0xf6dfc2, 0xead8c0, 0xf2e2cc, 0xe9c9a0, 0xd9d2c4, 0xf2d8b4, 0xdfe6d5, 0xe8d3c9],
    roof:   [0xffffff, 0xe6d2c0, 0xcfc4b4, 0xc6cfc4, 0xdccab0, 0xb8bcc4, 0x9e9a94, 0xc9a892, 0xa9b6bd],
    trim:   [0x4a3524, 0x3a2a1e, 0x5a3c25, 0x6b3f2a, 0x3f3a33, 0x54382a, 0x2f3d33],
    stone:  [0xffffff, 0xe2d8c8, 0xcfc8ba, 0xd8d4cc, 0xc8beae, 0xbdb5a6],
    floor:  [0xffffff, 0xf0e0c8, 0xe8d4b8, 0xdcc8ac, 0xf4e6d2, 0xe6d6c2],
    porch:  [0xe0c9a0, 0xd8be92, 0xe8d6b4, 0xcfb488, 0xe3cda6, 0xd4b890],
    post:   [0x5a3c25, 0x4a3524, 0x6b4a2e, 0x3f3026, 0x5f4630, 0x3d4a3e],
    door:   [0xb48a58, 0x9a7044, 0x7a5532, 0x8a5a36, 0x4a6b5a, 0x7a3b2e, 0x3f5f7a, 0xb04a2e],
    shutter:[0x4d6b53, 0x54788a, 0x7a4a36, 0x69604f, 0x86763c, 0x3e5b66, 0x8a4a3a, 0x5a4a6b],
    ceiling:[0xd8b98c, 0xceb082, 0xe0c396, 0xc8a87c, 0xdcc4a0],
    accent: [0x7a2e2e, 0x2e4a7a, 0x3f6644, 0x8a6a2a, 0x5a3f6b, 0x2f6668, 0x7a3f2a, 0x9a5a2e],
    box:    [0x6b4a2e, 0x5a3c25, 0x4d6b53, 0x7a5532],
  },
  B: {
    wall:   [0xffffff, 0xf4ead8, 0xeadcc6, 0xe6d4be, 0xdde5dc, 0xf2e0d4, 0xe8d6c0, 0xdcdccc, 0xf3ead9, 0xe4d8cc, 0xf0d9b8, 0xd6e0e4, 0xf0d6cc],
    roof:   [0xffffff, 0xe8d2c2, 0xd8bca8, 0xc8b8ac, 0xb8b4b0, 0xe0c0a4, 0xd4a894, 0xa8a8ac, 0xb0c2b4, 0xc8b090],
    trim:   [0x3a2a1e, 0x4a3524, 0x453a30, 0x5a3c25, 0x3b3530, 0x34453c],
    stone:  [0xffffff, 0xe0d8cc, 0xcfc8be, 0xd8d0c4, 0xc4bcb0],
    floor:  [0xffffff, 0xf2e2cc, 0xe6d2b8, 0xdcc6aa, 0xefe0ca],
    porch:  [0xe0c9a0, 0xd8be92, 0xe8d6b4, 0xd0b88e, 0xe3cda6],
    post:   [0x3a2a1e, 0x4a3524, 0x5a3c25, 0x40362e, 0x5f4630, 0x3d4a3e],
    door:   [0x7a5532, 0x8a5a36, 0x4a6b5a, 0x3f5f7a, 0x7a3b2e, 0x5a4a3a, 0x6b4a2e, 0x2f4a5a],
    shutter:[0x4d6b53, 0x54788a, 0x7a4a36, 0x69604f, 0x86763c, 0x3e5b66, 0x8a4a3a, 0x2f4a6a],
    ceiling:[0xe4d6bc, 0xeadcc4, 0xdccdb2, 0xe6d2b6],
    accent: [0x7a2e2e, 0x2e4a7a, 0x3f6644, 0x8a6a2a, 0x35556b, 0x6b3a4a, 0x8a5230, 0x2f6a6a],
    box:    [0x6b4a2e, 0x5a3c25, 0x4d6b53, 0x7a5532],
  },
  C: {
    wall:   [0xffffff, 0xf0e8da, 0xe2dacc, 0xd6d8dc, 0xf2e0ca, 0xd2cabd, 0xe8dcc8, 0xc8c6c0],
    roof:   [0xffffff, 0xe6d2c2, 0xd8c4b2, 0xc8c4bc, 0xd4b8a4, 0xb8bcc0, 0xdcc0a0, 0xa8b4b0],
    trim:   [0x4a3524, 0x3a2a1e, 0x5a3c25, 0x3f3a33, 0x4f3a2c, 0x35423a],
    stone:  [0xffffff, 0xece4d6, 0xe0d8ca, 0xd8d6d0, 0xd0c8ba, 0xc6beb0, 0xdcd2c0],
    floor:  [0xffffff, 0xf0e0c8, 0xe6d2b8, 0xddc8ae, 0xeadac4],
    porch:  [0xd8c8a8, 0xd0bc98, 0xe0d0b0, 0xc8b48c, 0xdccbaa],
    post:   [0x4a3524, 0x5a3c25, 0x3f3026, 0x5f4630, 0x4f3a2c, 0x3a4a40],
    door:   [0x7a5532, 0x8a5a36, 0x7a3b2e, 0x3f5f7a, 0x4a6b5a, 0x9a7044, 0x5a4a3a, 0x2f4a6a],
    shutter:[0x4d6b53, 0x54788a, 0x7a4a36, 0x69604f, 0x86763c, 0x3e5b66, 0x8a4a3a, 0x4f4a6b],
    ceiling:[0xdfd2bc, 0xd6c6ae, 0xe6d8c0, 0xd0bea4],
    accent: [0x7a2e2e, 0x2e4a7a, 0x3f6644, 0x8a6a2a, 0x5a3f6b, 0x35556b, 0x7a5230],
    box:    [0x6b4a2e, 0x5a3c25, 0x4d6b53, 0x7a5532],
  },
};

const rrange = (rng, a, b) => a + (b - a) * rng();
const r2 = (v) => Math.round(v * 20) / 20;
const pick = (rng, arr) => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
const overlap = (a0, a1, b0, b1, m = 0) => a0 < b1 + m && a1 > b0 - m;
const boxOverlap = (a, b, m = 0) => overlap(a.x0, a.x1, b.x0, b.x1, m) && overlap(a.z0, a.z1, b.z0, b.z1, m);
const itemPick = (rng) => pick(rng, ['apple', 'bread', 'beans', 'energy', 'apple', 'bread', 'bandage', 'choco', 'medkit', 'beans']);

export function makeHouseSpec(seed, style = 'A', extraWeapons = []) {
  style = DIMS[style] ? style : 'A';
  seed = seed | 0;
  const rng = mulberry32((seed ^ 0x51ed270b) >>> 0);
  const b = DIMS[style], pal = PALETTES[style];
  const W = r2(rrange(rng, b.w[0], b.w[1]));
  const D = r2(rrange(rng, b.d[0], b.d[1]));
  const H = r2(rrange(rng, b.h[0], b.h[1]));
  const T = b.T;
  const porch = r2(rrange(rng, b.porch[0], b.porch[1]));
  const rise = r2(rrange(rng, b.rise[0], b.rise[1]));
  const ridge = rng() < 0.5 ? 'x' : 'z';
  const doorW = r2(rrange(rng, b.dw[0], b.dw[1]));
  const doorH = r2(Math.min(rrange(rng, b.dh[0], b.dh[1]), H - 0.45));
  const doorX = r2(rrange(rng, -W / 2 + 1.15, W / 2 - 1.15));
  const door = { x: doorX, w: doorW, h: doorH };

  const features = {
    wallKey: style === 'A' ? 'wallA' : style === 'B' ? 'wallB' : 'stone',
    roofKey: style === 'B' ? 'roofB' : (rng() < (style === 'C' ? 0.45 : 0.2) ? 'roofB' : 'roofA'),
    shutters: style === 'A' ? rng() < 0.85 : rng() < 0.7,
    framing: style === 'B' ? rng() < 0.85 : style === 'C' ? rng() < 0.5 : rng() < 0.3,
    leanPorch: style === 'A' ? rng() < 0.9 : style === 'C' ? rng() < 0.55 : rng() < 0.25,
    flowerBoxes: rng() < 0.55,
    gableWindow: style === 'B' || (style === 'C' && rng() < 0.55),
    cornerBoards: true,
  };
  features.useShutters = features.shutters;
  // ventanuco del gablete frontal (solo si la cumbrera corre de adelante hacia atrás)
  const gable = features.gableWindow && ridge === 'z' ? { y: r2(H + rise * 0.38), w: 0.9, h: 0.34 } : null;

  const colors = {
    wall: pick(rng, pal.wall), roof: pick(rng, pal.roof), trim: pick(rng, pal.trim),
    stone: pick(rng, pal.stone), floor: pick(rng, pal.floor), porch: pick(rng, pal.porch),
    post: pick(rng, pal.post), door: pick(rng, pal.door), shutter: pick(rng, pal.shutter),
    ceiling: pick(rng, pal.ceiling), accent: pick(rng, pal.accent), box: pick(rng, pal.box),
  };

  // ---------- ventanas: se reparten sin tapar la puerta ni salirse de la pared
  function placeSideWindows(count, len, avoid, margin = 0.58) {
    const half = len / 2 - margin;
    const out = [];
    if (count <= 0) return out;
    for (let tries = 0; tries < count * 26 && out.length < count; tries++) {
      const ww = r2(rrange(rng, 0.82, 1.38));
      const lo = -half + ww / 2, hi = half - ww / 2;
      if (hi <= lo) continue;
      const u = r2(rrange(rng, lo, hi));
      const a0 = u - ww / 2, a1 = u + ww / 2;
      if (avoid.some((v) => overlap(a0, a1, v[0], v[1], 0.42))) continue;
      if (out.some((o) => overlap(a0, a1, o.u - o.w / 2, o.u + o.w / 2, 0.42))) continue;
      const y = r2(rrange(rng, 0.82, 1.05));
      const maxH = H - y - 0.42;
      const wh = r2(Math.min(rrange(rng, 0.92, 1.3), maxH));
      if (wh < 0.74) continue;
      out.push({ u, w: ww, y, h: wh, flower: features.flowerBoxes && rng() < 0.55, shutter: features.shutters && rng() < 0.88 });
    }
    return out;
  }
  const sideLen = D - 2 * T;
  const frontCount = style === 'B' ? (rng() < 0.55 ? 3 : 2) : (rng() < 0.58 ? 2 : 1);
  const backCount = style === 'B' ? 2 : (rng() < 0.62 ? 2 : 1);
  const sideMax = Math.max(0, Math.min(2, Math.floor((sideLen - 0.6) / 2.05)));
  const leftCount = Math.min(sideMax, rng() < 0.42 ? 2 : (rng() < 0.85 ? 1 : 0));
  const rightCount = Math.min(sideMax, rng() < 0.42 ? 2 : (rng() < 0.85 ? 1 : 0));
  const windows = {
    front: placeSideWindows(frontCount, W, [[doorX - doorW / 2, doorX + doorW / 2]]),
    back: placeSideWindows(backCount, W, []),
    left: placeSideWindows(leftCount, sideLen, [], 0.5),
    right: placeSideWindows(rightCount, sideLen, [], 0.5),
  };
  if (!windows.front.length) { // garantía: al menos una ventana al frente
    for (let t = 0; t < 40 && !windows.front.length; t++) {
      const ww = r2(rrange(rng, 0.82, 1.2)), u = r2(rrange(rng, -W / 2 + 0.6 + ww / 2, W / 2 - 0.6 - ww / 2));
      if (overlap(u - ww / 2, u + ww / 2, doorX - doorW / 2, doorX + doorW / 2, 0.36)) continue;
      windows.front.push({ u, w: ww, y: 0.92, h: Math.min(1.1, H - 1.38), flower: features.flowerBoxes, shutter: features.shutters });
    }
  }

  // ---------- tabique interior (opcional)
  let partition = null;
  const partChance = style === 'B' ? 0.72 : style === 'C' ? 0.55 : 0.32;
  if (W > 6.8 && rng() < partChance) {
    const side = rng() < 0.5 ? -1 : 1;
    const strip = rrange(rng, 2.25, Math.min(2.85, W / 2 - 1.6));
    const px = r2(side * (W / 2 - T - strip));
    const g0 = r2(rrange(rng, -0.8, -0.15));
    const g1 = r2(g0 + rrange(rng, 1.05, 1.35));
    partition = { x: px, t: 0.14, gap0: g0, gap1: g1, side };
  }

  // ---------- mobiliario: colocación por rechazo, sin bloquear puerta, tabique ni pasillos
  const inner = { x0: -W / 2 + T + 0.36, x1: W / 2 - T - 0.36, z0: -D / 2 + T + 0.36, z1: D / 2 - T - 0.36 };
  const furn = [];
  const placed = [];
  const doorZone = { x0: doorX - doorW / 2 - 0.78, x1: doorX + doorW / 2 + 0.78, z0: D / 2 - 2.05, z1: D / 2 };
  const pStrip = partition ? { x0: partition.x - partition.t / 2 - 0.48, x1: partition.x + partition.t / 2 + 0.48, z0: -D / 2, z1: D / 2 } : null;
  const pGap = partition ? { x0: partition.x - 0.95, x1: partition.x + 0.95, z0: partition.gap0 - 0.35, z1: partition.gap1 + 0.35 } : null;

  function furnBoxAt(k, x, z) {
    const d = FURN[k];
    return { x0: x - d.w / 2, x1: x + d.w / 2, z0: z - d.d / 2, z1: z + d.d / 2 };
  }
  function tryPlace(k, opts = {}) {
    const d = FURN[k];
    const zone = opts.zone || inner;
    const xmin = zone.x0 + d.w / 2, xmax = zone.x1 - d.w / 2;
    const zmin = zone.z0 + d.d / 2, zmax = zone.z1 - d.d / 2;
    if (xmax <= xmin || zmax <= zmin) return null;
    const margin = opts.margin ?? 0.3, attempts = opts.attempts || 160;
    for (let i = 0; i < attempts; i++) {
      const x = r2(rrange(rng, xmin, xmax)), z = r2(rrange(rng, zmin, zmax));
      const bx = furnBoxAt(k, x, z);
      if (d.col) {
        if (bx.x0 < inner.x0 - 0.01 || bx.x1 > inner.x1 + 0.01 || bx.z0 < inner.z0 - 0.01 || bx.z1 > inner.z1 + 0.01) continue;
        if (boxOverlap(bx, doorZone, 0.05)) continue;
        if (pStrip && boxOverlap(bx, pStrip, 0.02)) continue;
        if (pGap && boxOverlap(bx, pGap, 0.02)) continue;
        let clash = false;
        for (const p of placed) if (boxOverlap(bx, p, margin)) { clash = true; break; }
        if (clash) continue;
      }
      const f = { k, x, z, r: 0, ...(opts.extra || {}) };
      furn.push(f);
      if (d.col) placed.push(bx);
      return f;
    }
    return null;
  }

  // alfombra decorativa (no colisiona)
  const mainX = partition ? (partition.side > 0 ? (-W / 2 + partition.x) / 2 : (partition.x + W / 2) / 2) : 0;
  const rugKind = (style === 'B' && rng() < 0.38) ? 'bearrug' : 'rug';
  {
    const rd = FURN[rugKind];
    const rx = r2(Math.max(inner.x0 + rd.w / 2, Math.min(inner.x1 - rd.w / 2, mainX + rrange(rng, -0.35, 0.35))));
    const rz = r2(Math.max(inner.z0 + rd.d / 2, Math.min(inner.z1 - rd.d / 2, rrange(rng, -0.75, 0.15))));
    furn.push({ k: rugKind, x: rx, z: rz, r: 0 });
  }

  // habitación secundaria (si hay tabique) para la cama
  let bedZone = inner;
  if (partition) {
    const gapOut = 0.34;
    if (partition.side > 0) bedZone = { x0: partition.x + partition.t / 2 + gapOut + 0.3, x1: inner.x1, z0: inner.z0, z1: inner.z1 };
    else bedZone = { x0: inner.x0, x1: partition.x - partition.t / 2 - gapOut - 0.3, z0: inner.z0, z1: inner.z1 };
  }
  const bed = tryPlace('bed', { zone: bedZone, attempts: 260, margin: 0.28 }) || tryPlace('bed', { attempts: 260, margin: 0.28 });
  const tableKind = style === 'B' ? 'gtable' : 'table';
  const table = tryPlace(tableKind, { attempts: 300, margin: 0.34 });
  if (table && style !== 'B') {
    const stools = rng() < 0.55 ? 2 : 1;
    for (let i = 0; i < stools; i++) tryPlace('stool', { attempts: 80, margin: 0.16 });
  }
  if (table && style === 'B') tryPlace('armchair', { attempts: 160, margin: 0.3 });
  if (style !== 'B' && rng() < 0.45) tryPlace('armchair', { attempts: 120, margin: 0.3 });
  tryPlace('stove', { attempts: 200, margin: 0.3 });
  if (rng() < 0.82) tryPlace('wardrobe', { attempts: 160, margin: 0.26 });
  if (rng() < 0.74) tryPlace('shelf', { attempts: 160, margin: 0.26 });
  if (rng() < 0.9) tryPlace('chest', { attempts: 140, margin: 0.22 });
  const crates = style === 'B' ? 1 + (rng() < 0.45 ? 1 : 0) : (rng() < 0.45 ? 1 : 0);
  for (let i = 0; i < crates; i++) tryPlace('crate', { attempts: 100, margin: 0.24 });
  if (rng() < 0.38) tryPlace('barrel', { attempts: 100, margin: 0.24 });

  // ---------- objetos sobre mesas, arcón, estantería y armas.
  // Las armas se colocan primero para reservar su sitio en la mesa.
  const items = [], pickups = [];
  const spotsTaken = [];
  // zonas de la mesa ocupadas por un arma larga (la comida no se pone encima)
  const blockedZones = [];
  const blockedAt = (x, z, m = 0.08) => blockedZones.some((b) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  const tableTop = table ? FURN[table.k].h : 0.85;
  function addPickup(type, lx, lz, y, ry) {
    pickups.push({ type, x: r2(lx), y: r2(y), z: r2(lz), ry: r2(ry) });
    spotsTaken.push({ x: lx, z: lz, r: 0.34 });
  }
  const extra = extraWeapons.filter((t) => t === 'revolver' || t === 'shotgun' || t === 'highpower');
  if (table) {
    if (style === 'B') {
      const off = table.k === 'gtable' ? 0.48 : 0.3;
      // si la casa recibe además un arma única, pistola y rifle se corren al fondo de la mesa
      const back = extra.length ? -0.15 : 0;
      addPickup('pistol', table.x - off, table.z + 0.02 + back, tableTop + 0.025, rrange(rng, -0.25, 0.25));
      addPickup('rifle', table.x + off, table.z - 0.02 + back, tableTop + 0.035, rrange(rng, -0.18, 0.18));
    } else if (style === 'C' && rng() < 0.24) {
      addPickup('pistol', table.x - (table.k === 'gtable' ? 0.5 : 0.3), table.z, tableTop + 0.025, rrange(rng, -0.25, 0.25));
    }
  }
  // ---------- armas únicas nuevas: de costado sobre la mesa, en un hueco libre
  for (const wt of extra) {
    const long = wt === 'shotgun';
    let placed = null;
    if (table) {
      const dim = FURN[table.k], big = table.k === 'gtable';
      if (long) {
        // escopeta: cruza la mesa en diagonal (largo ~1,1 m)
        // el cañón apunta a -Z: con giro ry la longitud (1,1 m) cae sobre el eje X
        for (const [dx, dz, ry] of [[0, 0.02, 1.36], [0, 0.02, 1.78], [0, 0.03, -1.36], [0, 0.03, -1.78]]) {
          const hx = Math.abs(Math.sin(ry)) * 0.56 + Math.abs(Math.cos(ry)) * 0.07, hz = Math.abs(Math.cos(ry)) * 0.56 + Math.abs(Math.sin(ry)) * 0.07;
          const bx = { x0: table.x + dx - hx, x1: table.x + dx + hx, z0: table.z + dz - hz, z1: table.z + dz + hz };
          if (bx.x0 < table.x - dim.w / 2 + 0.02 || bx.x1 > table.x + dim.w / 2 - 0.02 || bx.z0 < table.z - dim.d / 2 + 0.02 || bx.z1 > table.z + dim.d / 2 - 0.02) continue;
          if (spotsTaken.some((p) => p.x > bx.x0 - 0.2 && p.x < bx.x1 + 0.2 && p.z > bx.z0 - 0.2 && p.z < bx.z1 + 0.2)) continue;
          placed = { dx, dz, ry, box: bx, top: FURN[table.k].h };
          break;
        }
      } else {
        const cands = big
          ? [[0, 0.24, 0.22], [0, -0.25, -0.22], [-0.3, 0.24, -0.25], [0.3, 0.24, 0.25], [-0.62, 0.22, 0.4], [0.62, 0.22, -0.4]]
          : [[0, 0.23, 0.22], [0, -0.24, -0.22], [-0.3, 0.23, 0.32], [0.3, 0.23, -0.32], [-0.3, -0.24, -0.3], [0.3, -0.24, 0.3]];
        let best = null;
        for (const [dx, dz, ry] of cands) {
          const px = table.x + dx, pz = table.z + dz;
          if (px < table.x - dim.w / 2 + 0.17 || px > table.x + dim.w / 2 - 0.17 || pz < table.z - dim.d / 2 + 0.16 || pz > table.z + dim.d / 2 - 0.16) continue;
          let clear = 1e9;
          for (const s of spotsTaken) clear = Math.min(clear, Math.hypot(s.x - px, s.z - pz) - s.r);
          if (!best || clear > best.clear) best = { dx, dz, ry, clear, top: FURN[table.k].h };
        }
        if (best && best.clear >= -0.005) placed = best;
      }
    }
    if (placed) {
      const px = r2(table.x + placed.dx), pz = r2(table.z + placed.dz);
      pickups.push({ type: wt, x: px, y: r2(placed.top), z: pz, ry: r2(placed.ry), roll: Math.PI / 2, rest: 1 });
      spotsTaken.push({ x: px, z: pz, r: long ? 0.34 : 0.2 });
      if (placed.box) blockedZones.push(placed.box);
    } else {
      // sin hueco en la mesa: en el piso, junto a la pared del fondo
      pickups.push({ type: wt, x: r2(rrange(rng, -W / 4, W / 4)), y: 0.012, z: r2(-D / 2 + T + 0.55), ry: r2(rrange(rng, -0.35, 0.35)), roll: Math.PI / 2, rest: 1 });
    }
  }
  const candSpots = {
    table: [[-0.42, -0.18], [0.0, -0.19], [0.42, 0.17], [-0.1, 0.18], [-0.43, 0.16], [0.42, -0.17]],
    gtable: [[-0.74, -0.17], [-0.3, 0.17], [0.28, -0.17], [0.74, 0.17], [-0.08, 0.18], [0.52, 0.18], [-0.68, 0.15]],
  };
  function placeOnTable(f, count) {
    if (!f) return;
    const top = FURN[f.k].h;
    const spots = candSpots[f.k] || candSpots.table;
    const order = spots.map((s, i) => i).sort(() => rng() - 0.5);
    let done = 0;
    for (const si of order) {
      if (done >= count) break;
      const px = f.x + spots[si][0], pz = f.z + spots[si][1];
      if (blockedAt(px, pz)) continue;
      if (spotsTaken.some((p) => Math.hypot(p.x - px, p.z - pz) < p.r)) continue;
      const type = itemPick(rng);
      items.push({ type, x: r2(px), y: r2(top + 0.014), z: r2(pz), ry: r2(rng() * 6.28) });
      spotsTaken.push({ x: px, z: pz, r: 0.16 });
      done++;
    }
  }
  placeOnTable(table, 2 + (rng() < 0.55 ? 1 : 0));
  const chest = furn.find((f) => f.k === 'chest');
  if (chest) {
    const type = itemPick(rng);
    items.push({ type, x: r2(chest.x + rrange(rng, -0.18, 0.18)), y: 0.508, z: r2(chest.z + rrange(rng, -0.06, 0.06)), ry: r2(rng() * 6.28) });
  }
  const shelf = furn.find((f) => f.k === 'shelf');
  if (shelf) {
    const levels = [0.62, 1.12, 1.62];
    const n = 2 + (rng() < 0.45 ? 1 : 0);
    const used = [];
    for (let k = 0, tries = 0; k < n && tries < 20; tries++) {
      const lv = Math.floor(rng() * levels.length), dx = rrange(rng, -0.5, 0.5);
      const key = lv + ':' + dx.toFixed(1);
      if (used.some((u) => u.lv === lv && Math.abs(u.dx - dx) < 0.28)) continue;
      used.push({ lv, dx });
      items.push({ type: itemPick(rng), x: r2(shelf.x + dx), y: r2(levels[lv] + 0.012), z: r2(shelf.z + rrange(rng, -0.03, 0.08)), ry: r2(rng() * 6.28) });
      k++;
    }
  }
  if (bed && items.length < 4) {
    items.push({ type: 'apple', x: r2(bed.x + 0.18), y: 0.555, z: r2(bed.z - 0.42), ry: rng() * 6.28 });
  }

  // ---------- chimenea exterior (sin tapar ventanas laterales)
  let chimney = null;
  const chSide = rng() < 0.5 ? -1 : 1;
  const sideName = chSide < 0 ? 'left' : 'right';
  if (rng() < 0.78) {
    for (let t = 0; t < 14; t++) {
      const cz = r2(rrange(rng, -D / 2 + 1.25, D / 2 - 1.35));
      const hitWin = windows[sideName].some((w) => overlap(cz - 0.62, cz + 0.62, w.u - w.w / 2, w.u + w.w / 2, 0.18));
      if (!hitWin) { chimney = { side: chSide, z: cz }; break; }
    }
  }

  const posts = [[r2(-W / 2 + 0.35), r2(D / 2 + porch - 0.3)], [r2(W / 2 - 0.35), r2(D / 2 + porch - 0.3)]];
  const lampX = partition ? r2(mainX * 0.85) : r2(rrange(rng, -0.25, 0.25));
  const lampZ = r2(rrange(rng, -0.15, 0.25));
  const lamp = [lampX, r2(H - 0.42), lampZ];

  return {
    key: style + '-' + (seed >>> 0).toString(36), seed, style, name: STYLE_NAMES[style],
    W, D, H, T, porch, rise, ridge, door, windows, gable,
    partition, furn, posts, lamp, items, pickups, colors, features, chimney,
  };
}

// Reserva por si una casa objetivo no llegó a construirse: agrega el arma única a un spec ya hecho.
export function addWeaponPickup(spec, type) {
  const T = spec.T, Wd = spec.W, Dd = spec.D;
  const tbl = spec.furn.find((f) => f.k === 'table' || f.k === 'gtable');
  if (tbl) {
    const top = FURN[tbl.k].h;
    // el arma única va al frente de la mesa y, si hace falta, se corre lo que ya hubiera
    const sp = { type, x: r2(tbl.x), y: r2(top), z: r2(Math.min(tbl.z + 0.24, tbl.z + FURN[tbl.k].d / 2 - 0.16)), ry: 0.22, roll: Math.PI / 2, rest: 1 };
    spec.pickups.push(sp);
    return sp;
  }
  const sp = { type, x: 0, y: 0.012, z: r2(-Dd / 2 + T + 0.55), ry: 0, roll: Math.PI / 2, rest: 1 };
  spec.pickups.push(sp);
  return sp;
}

// Crea una casa concreta a partir de una semilla. El estilo se deduce de la semilla
// si no se indica; así cada parcela del mundo recibe una vivienda distinta.
export function specFromSeed(seed, style) {
  return makeHouseSpec(seed, style);
}

// Elección de estilo para una casa nueva del mundo (B = casa del cazador, con armas).
export function styleFor(r) { return r < 0.24 ? 'B' : r < 0.64 ? 'A' : 'C'; }
// Separación media frente-calle según el estilo (para ubicar la casa antes de generarla).
export function spreadOf(style) {
  const b = DIMS[style] || DIMS.A;
  return (b.d[0] + b.d[1]) / 4 + (b.porch[0] + b.porch[1]) / 2;
}

// Compatibilidad: dos casas de ejemplo (no se usan para todas las casas del mundo).
export const HOUSE = {
  A: makeHouseSpec(0x1a2b3c, 'A'),
  B: makeHouseSpec(0x2b3c4d, 'B'),
  C: makeHouseSpec(0x3c4d5e, 'C'),
};

export function furnBox(f) {
  const d = FURN[f.k];
  const w = f.r ? d.d : d.w, dd = f.r ? d.w : d.d;
  return { x0: f.x - w / 2, x1: f.x + w / 2, z0: f.z - dd / 2, z1: f.z + dd / 2 };
}

// huella (suelo + porche) en coordenadas locales; acepta un spec o un estilo antiguo
export function footprint(spec) {
  const s = typeof spec === 'string' ? HOUSE[spec] : spec;
  return { x0: -s.W / 2 - 0.15, x1: s.W / 2 + 0.15, z0: -s.D / 2 - 0.15, z1: s.D / 2 + s.porch + 0.05 };
}

// cajas de colisión locales: {x0,z0,x1,z1, door?}
export function houseBoxes(spec) {
  const s = typeof spec === 'string' ? HOUSE[spec] : spec;
  const W = s.W, D = s.D, T = s.T;
  const b = [];
  const dx0 = s.door.x - s.door.w / 2, dx1 = s.door.x + s.door.w / 2;
  b.push({ x0: -W / 2, x1: dx0, z0: D / 2 - T, z1: D / 2, side: 'front' });
  b.push({ x0: dx1, x1: W / 2, z0: D / 2 - T, z1: D / 2, side: 'front' });
  b.push({ x0: -W / 2, x1: W / 2, z0: -D / 2, z1: -D / 2 + T, side: 'back' });
  b.push({ x0: -W / 2, x1: -W / 2 + T, z0: -D / 2, z1: D / 2, side: 'left' });
  b.push({ x0: W / 2 - T, x1: W / 2, z0: -D / 2, z1: D / 2, side: 'right' });
  b.push({ x0: dx0, x1: dx1, z0: D / 2 - T / 2 - 0.05, z1: D / 2 - T / 2 + 0.05, door: true });
  if (s.partition) {
    const p = s.partition;
    b.push({ x0: p.x - p.t / 2, x1: p.x + p.t / 2, z0: -D / 2, z1: p.gap0 });
    b.push({ x0: p.x - p.t / 2, x1: p.x + p.t / 2, z0: p.gap1, z1: D / 2 });
  }
  for (const f of s.furn) if (FURN[f.k].col) b.push(furnBox(f));
  if (s.chimney) {
    const cx = s.chimney.side * (W / 2 + 0.35), cz = s.chimney.z;
    b.push({ x0: cx - 0.5, x1: cx + 0.5, z0: cz - 0.57, z1: cz + 0.57 });
  }
  for (const [px, pz] of s.posts) b.push({ x0: px - 0.13, x1: px + 0.13, z0: pz - 0.13, z1: pz + 0.13 });
  // barandas del porche cerrado (dejan libre el hueco de la escalera)
  if (!s.features.leanPorch && s.features) {
    const railZ = D / 2 + s.porch - 0.2;
    const gx0 = s.door.x - s.door.w / 2 - 0.35, gx1 = s.door.x + s.door.w / 2 + 0.35;
    for (const [a0, a1] of [[-W / 2 + 0.3, gx0], [gx1, W / 2 - 0.3]]) if (a1 - a0 >= 0.6) b.push({ x0: a0, x1: a1, z0: railZ - 0.07, z1: railZ + 0.07, h: 1.05 });
    for (const sx of [-1, 1]) { const x = sx * (W / 2 - 0.14); b.push({ x0: x - 0.07, x1: x + 0.07, z0: D / 2 + 0.08, z1: railZ, h: 1.05 }); }
  }
  return b;
}
