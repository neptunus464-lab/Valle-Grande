// Generación del mundo (datos puros, sin THREE): terreno, pueblos, caminos, casas, árboles, props y colisiones
import { Noise, mulberry32, clamp, lerp, smoothstep, MinHeap } from './util.js';
import { BREEDS } from './breeds.js';
import { SPECIES } from './species.js';
import { makeHouseSpec, houseBoxes, footprint, styleFor, spreadOf, addWeaponPickup } from './layout.js';

export const SIZE = 2400;
export const HALF = SIZE / 2;
export const CH = 100; // tamaño de chunk
export const NCH = SIZE / CH;
export const ROAD_HALF = 2.3;

const NAMES = ['San Ignacio', 'Villa Alba', 'Los Cedros', 'El Mirador', 'Puerto Seco', 'La Aguada', 'Monte Bravo', 'Arroyo Claro', 'Santa Elena', 'Piedra Blanca', 'Rincón del Sol', 'Las Tres Cruces'];
const tick = () => new Promise((r) => setTimeout(r, 0));

export class Hash {
  constructor(cell) { this.cell = cell; this.m = new Map(); this.stamp = 0; }
  key(i, j) { return (i + 2048) * 4096 + (j + 2048); }
  add(o, x0, z0, x1, z1) {
    const c = this.cell;
    const i0 = Math.floor(x0 / c), i1 = Math.floor(x1 / c), j0 = Math.floor(z0 / c), j1 = Math.floor(z1 / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j);
      let a = this.m.get(k);
      if (!a) { a = []; this.m.set(k, a); }
      a.push(o);
    }
  }
  // llama fn(o) una sola vez por objeto en las celdas que cubre el cuadrado [x±r, z±r]
  query(x, z, r, fn) {
    const c = this.cell, st = ++this.stamp;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.m.get(this.key(i, j));
      if (!a) continue;
      for (let n = 0; n < a.length; n++) {
        const o = a[n];
        if (o._q === st) continue;
        o._q = st;
        fn(o);
      }
    }
  }
}

export async function createWorld(seed = 20241214, progress = () => {}) {
  const noise = new Noise(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const W = { SIZE, HALF, CH, NCH, seed };

  // ---------- terreno base ----------
  function baseHeight(x, z) {
    const e = Math.max(Math.abs(x), Math.abs(z)) / HALF;
    const macro = noise.fbm(x * 0.0009 + 11.3, z * 0.0009 + 7.7, 4);
    const hills = noise.fbm(x * 0.004 - 3.1, z * 0.004 + 9.2, 3);
    const det = noise.noise(x * 0.03, z * 0.03);
    let h = 8 + macro * 26 + hills * 6 + det * 0.45;
    const lake = noise.fbm(x * 0.0017 + 90, z * 0.0017 - 40, 3);
    h -= smoothstep(0.1, 0.42, lake) * 20;
    const m = smoothstep(0.7, 1.0, e);
    h += m * m * 120 + m * (noise.fbm(x * 0.006 + 5, z * 0.006 + 1, 3) + 0.6) * 45;
    return h;
  }
  const flats = [];
  function heightAt(x, z) {
    let h = baseHeight(x, z);
    for (let i = 0; i < flats.length; i++) {
      const f = flats[i];
      const dx = x - f.x, dz = z - f.z;
      const R = f.rf + f.bl;
      const d2 = dx * dx + dz * dz;
      if (d2 < R * R) {
        const w = 1 - smoothstep(f.rf, R, Math.sqrt(d2));
        h += (f.ph - h) * w;
      }
    }
    return h;
  }
  W.baseHeight = baseHeight;
  W.heightAt = heightAt;
  // zona nevada al norte del mapa, con borde irregular
  const SNOW_Z = -800;
  W.snowAt = (x, z) => { const e = SNOW_Z + noise.fbm(x * 0.004 + 11, z * 0.004 - 5, 2) * 140; return smoothstep(e + 25, e - 55, z); };

  // ---------- sitios (pueblos y granjas) ----------
  function siteOK(x, z, minH, maxH, probe, tol) {
    const h0 = baseHeight(x, z);
    if (h0 < minH || h0 > maxH) return -1;
    let sum = h0, n = 1;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const h = baseHeight(x + Math.cos(a) * probe, z + Math.sin(a) * probe);
      if (h < minH - 1.5 || Math.abs(h - h0) > tol) return -1;
      sum += h; n++;
    }
    return sum / n;
  }
  const sites = [];
  const names = NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const cellSz = (1.5 * HALF) / 3;
  for (let pass = 0; pass < 2; pass++) {
    for (let cj = 0; cj < 3; cj++) for (let ci = 0; ci < 3; ci++) {
      const key = ci + cj * 3;
      if (sites.some((s) => s.cell === key)) continue;
      const x0 = -0.75 * HALF + ci * cellSz, z0 = -0.75 * HALF + cj * cellSz;
      for (let a = 0; a < 500; a++) {
        const x = x0 + rng() * cellSz, z = z0 + rng() * cellSz;
        const ph = siteOK(x, z, 5, 32, 80, pass === 0 ? 9 : 16);
        if (ph < 0) continue;
        if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 380)) continue;
        sites.push({ id: sites.length, kind: 'village', cell: key, name: names[sites.length % names.length], x, z, ph: Math.max(ph, 4), R: 52 + rng() * 28, houses: [] });
        break;
      }
    }
  }
  // granjas aisladas
  const nVill = sites.length;
  for (let a = 0; a < 900 && sites.length < nVill + 11; a++) {
    const x = (rng() * 2 - 1) * 0.8 * HALF, z = (rng() * 2 - 1) * 0.8 * HALF;
    const ph = siteOK(x, z, 4.5, 40, 34, 6);
    if (ph < 0) continue;
    if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < (s.kind === 'village' ? 220 : 170))) continue;
    sites.push({ id: sites.length, kind: 'farm', name: 'Granja', x, z, ph: Math.max(ph, 4), R: 22, houses: [] });
  }
  // más granjas, repartidas por todo el valle
  {
    const fr = mulberry32(seed * 53 + 17), want = sites.length + 16;
    for (let a = 0; a < 5000 && sites.length < want; a++) {
      const x = (fr() * 2 - 1) * 0.85 * HALF, z = (fr() * 2 - 1) * 0.85 * HALF;
      const ph = siteOK(x, z, 4.5, 40, 34, 6);
      if (ph < 0) continue;
      if (sites.some((q) => Math.hypot(q.x - x, q.z - z) < (q.kind === 'village' ? 200 : 130))) continue;
      sites.push({ id: sites.length, kind: 'farm', name: 'Granja', x, z, ph: Math.max(ph, 4), R: 22, houses: [] });
    }
  }
  // el pueblo inicial es el más cercano al centro del mapa
  const startSite = sites.slice(0, nVill).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  // la ciudad: el segundo pueblo más cercano al inicio crece (es pequeña y antigua: plaza, iglesia, municipalidad y saloon)
  const cityCand = sites.slice(0, nVill).filter((q) => q !== startSite).sort((a, b) => Math.hypot(a.x - startSite.x, a.z - startSite.z) - Math.hypot(b.x - startSite.x, b.z - startSite.z));
  const citySite = cityCand[1] || cityCand[0] || null;
  if (citySite) { citySite.city = true; citySite.R = 112; citySite.name = 'Villa Real'; }
  for (const s of sites) {
    s.rf = s.kind === 'village' ? s.R * 1.35 + 24 : 40;
    s.bl = s.kind === 'village' ? 50 : 30;
    flats.push({ x: s.x, z: s.z, ph: s.ph, rf: s.rf, bl: s.bl });
  }
  W.sites = sites;
  progress(0.1, 'Trazando pueblos');
  await tick();

  // ---------- caminos (A*) ----------
  const GS = 24, GN = Math.floor(SIZE / GS);
  const gh = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) gh[j * GN + i] = heightAt(-HALF + (i + 0.5) * GS, -HALF + (j + 0.5) * GS);
  const nodeOf = (x, z) => [clamp(Math.floor((x + HALF) / GS), 0, GN - 1), clamp(Math.floor((z + HALF) / GS), 0, GN - 1)];
  const gcost = new Float32Array(GN * GN), came = new Int32Array(GN * GN);
  function astar(a, b) {
    const [si, sj] = nodeOf(a.x, a.z), [ti, tj] = nodeOf(b.x, b.z);
    gcost.fill(Infinity); came.fill(-1);
    const heap = new MinHeap();
    const s = sj * GN + si, t = tj * GN + ti;
    gcost[s] = 0; heap.push(0, s);
    while (heap.size) {
      const cur = heap.pop();
      if (cur === t) break;
      const ci = cur % GN, cj = (cur - ci) / GN;
      const g0 = gcost[cur];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 1 || nj < 1 || ni >= GN - 1 || nj >= GN - 1) continue;
        const n = nj * GN + ni;
        const d = di && dj ? GS * 1.4142 : GS;
        const dh = Math.abs(gh[n] - gh[cur]) / d;
        const wx = -HALF + (ni + 0.5) * GS, wz = -HALF + (nj + 0.5) * GS;
        const e = Math.max(Math.abs(wx), Math.abs(wz)) / HALF;
        let c = d * (1 + 14 * dh * dh + (gh[n] < 1.2 ? 80 : 0) + (e > 0.82 ? 6 : 0));
        const g = g0 + c;
        if (g < gcost[n]) {
          gcost[n] = g; came[n] = cur;
          const hx = (ti - ni) * GS, hz = (tj - nj) * GS;
          heap.push(g + Math.hypot(hx, hz), n);
        }
      }
    }
    const pts = [];
    let c = t;
    if (came[c] < 0 && c !== s) return [[a.x, a.z], [b.x, b.z]];
    while (c >= 0) {
      const ci = c % GN, cj = (c - ci) / GN;
      pts.push([-HALF + (ci + 0.5) * GS, -HALF + (cj + 0.5) * GS]);
      c = came[c];
    }
    pts.reverse();
    pts[0] = [a.x, a.z];
    pts[pts.length - 1] = [b.x, b.z];
    // suavizado Chaikin
    let P = pts;
    for (let it = 0; it < 3; it++) {
      const Q = [P[0]];
      for (let k = 0; k < P.length - 1; k++) {
        const p0 = P[k], p1 = P[k + 1];
        Q.push([p0[0] * 0.75 + p1[0] * 0.25, p0[1] * 0.75 + p1[1] * 0.25]);
        Q.push([p0[0] * 0.25 + p1[0] * 0.75, p0[1] * 0.25 + p1[1] * 0.75]);
      }
      Q.push(P[P.length - 1]);
      P = Q;
    }
    return P;
  }

  const roadH = new Hash(32);
  const disks = []; // plazas
  const roads = [];
  function addSeg(x0, z0, x1, z1) {
    const m = 16;
    roadH.add([x0, z0, x1, z1], Math.min(x0, x1) - m, Math.min(z0, z1) - m, Math.max(x0, x1) + m, Math.max(z0, z1) + m);
  }
  function addRoad(pts, kind) {
    roads.push({ pts, kind });
    for (let k = 0; k < pts.length - 1; k++) addSeg(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]);
  }
  function roadDist(x, z, maxd = 14) {
    let best = maxd;
    roadH.query(x, z, 0, (s) => {
      const dx = s[2] - s[0], dz = s[3] - s[1];
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - s[0]) * dx + (z - s[1]) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = s[0] + dx * t - x, pz = s[1] + dz * t - z;
      const d = Math.sqrt(px * px + pz * pz);
      if (d < best) best = d;
    });
    for (let i = 0; i < disks.length; i++) {
      const q = disks[i];
      const d = Math.max(0, Math.hypot(x - q.x, z - q.z) - q.r);
      if (d < best) best = d;
    }
    return best;
  }
  W.roadDist = roadDist;

  // MST entre pueblos + algunas conexiones extra
  const vil = sites.filter((s) => s.kind === 'village');
  const edges = [];
  {
    const inT = new Set([vil[0].id]);
    while (inT.size < vil.length) {
      let best = null;
      for (const a of vil) if (inT.has(a.id)) for (const b of vil) if (!inT.has(b.id)) {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (!best || d < best.d) best = { a, b, d };
      }
      edges.push(best); inT.add(best.b.id);
    }
    const extra = [];
    for (let i = 0; i < vil.length; i++) for (let j = i + 1; j < vil.length; j++) {
      const d = Math.hypot(vil[i].x - vil[j].x, vil[i].z - vil[j].z);
      if (d < 800 && !edges.some((e) => (e.a === vil[i] && e.b === vil[j]) || (e.a === vil[j] && e.b === vil[i]))) extra.push({ a: vil[i], b: vil[j], d });
    }
    extra.sort((p, q) => p.d - q.d);
    for (let k = 0; k < Math.min(3, extra.length); k++) edges.push(extra[k]);
  }
  for (const s of sites) if (s.kind === 'farm') {
    let best = null;
    for (const v of vil) { const d = Math.hypot(v.x - s.x, v.z - s.z); if (!best || d < best.d) best = { a: s, b: v, d }; }
    edges.push(best);
  }
  for (const e of edges) addRoad(astar(e.a, e.b), 'main');
  progress(0.25, 'Abriendo caminos');
  await tick();

  // ---------- pueblos: calles y casas ----------
  const houses = [];
  const groupsH = new Hash(12); // colisiones
  const houseH = new Hash(16); // casas (para suelo / interiores)
  const occH = new Hash(12); // espacio ocupado (no plantar árboles)
  const props = []; // {t,x,z,yaw,s}
  const signs = [];
  W.houses = houses; W.props = props; W.signs = signs; W.roads = roads;

  const circles = [];
  function addCircle(x, z, r) {
    const c = { t: 0, x, z, r };
    groupsH.add(c, x - r, z - r, x + r, z + r);
    return c;
  }
  function addOcc(x, z, r) { occH.add({ x, z, r }, x - r, z - r, x + r, z + r); }
  function isOcc(x, z, margin) {
    let hit = false;
    occH.query(x, z, margin, (o) => { if (!hit && Math.hypot(o.x - x, o.z - z) < o.r + margin) hit = true; });
    return hit;
  }

  // Semilla propia de cada casa: mezcla del mundo, el pueblo, la posición y el estilo.
  function houseSeed(site, x, z, type) {
    let h = (seed ^ Math.imul(site.id + 1, 0x45d9f3b) ^ Math.imul(Math.round(x * 7), 0x27d4eb2d) ^ Math.imul(Math.round(z * 7), 0x165667b1)) >>> 0;
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15;
    return (h ^ Math.imul(type.charCodeAt(0), 0x9e3779b1)) >>> 0;
  }
  function placeHouse(site, x, z, fx, fz, type, weapons = []) {
    const sp = makeHouseSpec(houseSeed(site, x, z, type), type, weapons);
    const yaw = Math.atan2(fx, fz);
    // centro de la huella (casa + porche) para evitar solapes
    const cx = x + (fx * sp.porch) / 2, cz = z + (fz * sp.porch) / 2;
    const rad = Math.hypot(sp.W, sp.D + sp.porch) / 2 + 0.6;
    let clash = false;
    occH.query(cx, cz, rad, (o) => { if (!clash && Math.hypot(o.x - cx, o.z - cz) < o.r + rad - 1.5) clash = true; });
    if (clash) return null;
    const hgt = heightAt(x, z);
    if (hgt < 1.5) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const h = {
      id: houses.length, type, seed: sp.seed, spec: sp, x, z, yaw, c, s, site: site.id,
      floorY: heightAt(x, z) + 0.35, fx, fz, rad,
      boxes: houseBoxes(sp).map((b) => ({ ...b, open: false })),
      fp: footprint(sp), R: rad + 1,
    };
    h.t = 1;
    h.extra = [];
    houses.push(h); site.houses.push(h);
    addOcc(cx, cz, rad);
    return h;
  }
  // local -> mundo
  const l2w = (h, lx, lz) => [h.x + lx * h.c + lz * h.s, h.z - lx * h.s + lz * h.c];

  function dressHouse(h, r) {
    const sp = h.spec;
    const addProp = (t, lx, lz, ry, s = 1) => {
      const [wx, wz] = l2w(h, lx, lz);
      props.push({ t, x: wx, z: wz, yaw: h.yaw + ry, s });
      return [wx, wz];
    };
    const col = (t, lx, lz, ry, s = 1) => {
      const [wx, wz] = addProp(t, lx, lz, ry, s);
      return [wx, wz];
    };
    const W2 = sp.W / 2, D2 = sp.D / 2;
    if (r() < 0.8) { // barriles y cajas junto al porche
      const side = r() < 0.5 ? 1 : -1;
      const [wx, wz] = col(r() < 0.5 ? 'barrel' : 'crate', side * (W2 + 0.55), D2 + 0.7, r() * 3);
      addCircle(wx, wz, 0.45);
    }
    if (r() < 0.65) { // pila de leña en un costado
      const side = r() < 0.5 ? 1 : -1;
      const lz = -0.6 + r() * 1.5;
      const [wx, wz] = addProp('woodpile', side * (W2 + 0.75), lz, side > 0 ? Math.PI / 2 : -Math.PI / 2);
      h.extra.push({ x0: side * (W2 + 0.75) - 0.35, x1: side * (W2 + 0.75) + 0.35, z0: lz - 0.9, z1: lz + 0.9 });
    }
    if (r() < 0.5) { // cerco al frente con hueco en la puerta
      const zf = D2 + sp.porch + 1.7;
      const gx0 = sp.door.x - 1.5, gx1 = sp.door.x + 1.5;
      for (let x = -W2 - 2.4; x <= W2 + 2.4; x += 2.4) {
        if (x + 1.2 > gx0 && x - 1.2 < gx1) continue;
        addProp('fence', x, zf, 0);
        h.extra.push({ x0: x - 1.2, x1: x + 1.2, z0: zf - 0.08, z1: zf + 0.08 });
      }
    }
    if (h.type === 'A' && r() < 0.3) addProp('haystack', -W2 - 3.2, -D2 - 0.5, r() * 6, 0.9);
    if (r() < 0.35) { // tronco partido y tocón
      const [wx, wz] = addProp('stump', W2 + 2.2 + r() * 2, -D2 + r() * 3, r() * 6);
      addCircle(wx, wz, 0.4);
    }
  }

  // ---------- armas nuevas: una sola unidad de cada una en todo el valle ----------
  // Revólver: primera casa de piedra del pueblo inicial.
  // Escopeta: primera casa de la granja más cercana al pueblo inicial.
  // Pistola de alta potencia: primera casa del cazador del pueblo vecino más cercano.
  const distToStart = (s) => Math.hypot(s.x - startSite.x, s.z - startSite.z);
  const farmSite = sites.filter((s) => s.kind === 'farm').sort((a, b) => distToStart(a) - distToStart(b))[0] || null;
  const nearSites = sites.filter((s) => s.kind === 'village' && s !== startSite).sort((a, b) => distToStart(a) - distToStart(b));
  const neighborSite = nearSites[0] || null;
  const uniq = {
    revolver: { site: startSite, type: 'C' },
    shotgun: { site: farmSite, type: null },
    highpower: { site: neighborSite, type: 'B' },
  };
  const uniqAt = { revolver: null, shotgun: null, highpower: null };
  function tryHouse(site, x, z, fx, fz, type) {
    const ws = [];
    for (const k of ['revolver', 'shotgun', 'highpower']) {
      const u = uniq[k];
      if (u && !uniqAt[k] && u.site === site && (!u.type || u.type === type)) ws.push(k);
    }
    const h = placeHouse(site, x, z, fx, fz, type, ws);
    if (h) for (const k of ws) uniqAt[k] = { house: h, site };
    return h;
  }

  const horses = [];
  W.horses = horses;
  const cityLines = [];
  const spawnCandidates = [];
  for (const site of sites) {
    const r = mulberry32(seed * 31 + site.id * 977 + 5);
    if (site.kind === 'village') {
      const R = site.R, th = r() * Math.PI;
      const dir = [Math.cos(th), Math.sin(th)], nrm = [-dir[1], dir[0]];
      site.dir = dir;
      const L = R, L2 = R * 0.62;
      const A = [site.x - dir[0] * (L + 14), site.z - dir[1] * (L + 14)], B = [site.x + dir[0] * (L + 14), site.z + dir[1] * (L + 14)];
      addRoad([A, [site.x, site.z], B], 'street');
      const cOff = site.city ? 27 : L2 + 10;
      const C = [site.x - nrm[0] * cOff, site.z - nrm[1] * cOff], D = [site.x + nrm[0] * cOff, site.z + nrm[1] * cOff];
      addRoad([C, [site.x, site.z], D], 'street');
      disks.push({ x: site.x, z: site.z, r: 7.5 });
      addOcc(site.x, site.z, 9);
      // casas a lo largo de las calles
      let needB = true;
      if (site.city) {
        const PC = (a, b) => [site.x + dir[0] * a + nrm[0] * b, site.z + dir[1] * a + nrm[1] * b];
        const l2w2 = (ox, oz, yaw, lx, lz) => [ox + lx * Math.cos(yaw) + lz * Math.sin(yaw), oz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
        // edificio macizo: círculos de colisión sobre su planta local
        const solid = (t, a, b, yaw, lx0, lx1, lz0, lz1, rr) => {
          const [ox, oz] = PC(a, b);
          props.push({ t, x: ox, z: oz, yaw, s: 1 });
          for (let lx = lx0 + rr * 0.6; lx <= lx1 - rr * 0.6 + 0.01; lx += rr * 1.1) for (let lz = lz0 + rr * 0.6; lz <= lz1 - rr * 0.6 + 0.01; lz += rr * 1.1) {
            const [wx, wz] = l2w2(ox, oz, yaw, lx, lz); addCircle(wx, wz, rr);
          }
          for (let lz = lz0; lz <= lz1; lz += 4) { const [wx, wz] = l2w2(ox, oz, yaw, (lx0 + lx1) / 2, lz); addOcc(wx, wz, Math.max((lx1 - lx0) / 2, 4) + 3); }
          return [ox, oz];
        };
        const toC = Math.atan2(nrm[0], nrm[1]);
        solid('church', 0, -40.5, toC, -3.9, 3.9, -7.4, 11.9, 2.3);
        solid('townhall', 0, 36, toC + Math.PI, -6.5, 6.5, -4.1, 4.1, 2.4);
        solid('saloon', -30, 16, toC + Math.PI, -4.8, 4.8, -4.4, 4.4, 2.4);
        const [fx0, fz0] = PC(0, 0); props.push({ t: 'fountain', x: fx0, z: fz0, yaw: 0, s: 1 }); addCircle(fx0, fz0, 2.5); addOcc(fx0, fz0, 6);
        const hitchYaw = Math.atan2(-dir[1], dir[0]);
        const tiedAt = (ra, rb, breed1, breed2) => {
          const [rx, rz] = PC(ra, rb); props.push({ t: 'hitchrail', x: rx, z: rz, yaw: hitchYaw, s: 1 }); addCircle(rx, rz, 0.5); addOcc(rx, rz, 2.5);
          const [tx2, tz2] = PC(ra + 4.4, rb); props.push({ t: 'trough', x: tx2, z: tz2, yaw: hitchYaw, s: 1 }); addCircle(tx2, tz2, 0.8);
          horses.push({ breed: breed1, x: PC(ra - 0.55, rb - 1.5)[0], z: PC(ra - 0.55, rb - 1.5)[1], yaw: toC, tied: true });
          horses.push({ breed: breed2, x: PC(ra + 0.7, rb - 1.5)[0], z: PC(ra + 0.7, rb - 1.5)[1], yaw: toC, tied: true });
        };
        tiedAt(-30, 6.2, 'criollo', 'pinto');
        tiedAt(14, 26.5, 'purasangre', 'palomino');
        // calles paralelas con casas (cuadras)
        for (const sgn of [-1, 1]) {
          const ox = site.x + dir[0] * 36 * sgn, oz = site.z + dir[1] * 36 * sgn;
          addRoad([[ox - nrm[0] * 62, oz - nrm[1] * 62], [ox + nrm[0] * 62, oz + nrm[1] * 62]], 'street');
          cityLines.push([62, nrm[0], nrm[1], dir[0], dir[1], ox, oz]);
        }
        // puestos del mercado y faroles a lo largo de la calle principal
        for (const [a, b] of [[14, 11], [18, 11], [22, 11], [14, -11], [18, -11], [22, -11]]) {
          const [qx, qz] = PC(a, b); props.push({ t: 'stall', x: qx, z: qz, yaw: toC + (b > 0 ? Math.PI : 0), s: 1 }); addCircle(qx, qz, 1.5); addOcc(qx, qz, 2.6);
        }
      }
      const line = (len, ax, ay, bx, by, ox = site.x, oz = site.z) => {
        for (let side = -1; side <= 1; side += 2) {
          let t = -len + 9 + r() * 4;
          const step = site.city ? 12 : 17;
          while (t < len - 8) {
            if (Math.abs(t) > 13) {
              const type = needB ? 'B' : styleFor(r());
              const off = spreadOf(type) + 3.7 + r() * 1.2;
              const x = ox + ax * t + bx * side * off + (r() - 0.5) * 1.2;
              const z = oz + ay * t + by * side * off + (r() - 0.5) * 1.2;
              let fx = -bx * side, fz = -by * side;
              const jy = (r() - 0.5) * 0.12;
              const cj = Math.cos(jy), sj = Math.sin(jy);
              [fx, fz] = [fx * cj - fz * sj, fx * sj + fz * cj];
              const h = tryHouse(site, x, z, fx, fz, type);
              if (h) { if (type === 'B') needB = false; dressHouse(h, r); }
            }
            t += step + r() * 5;
          }
        }
      };
      line(L, dir[0], dir[1], nrm[0], nrm[1]);
      line(site.city ? 24 : L2, nrm[0], nrm[1], dir[0], dir[1]);
      for (const cl of cityLines.splice(0)) line(...cl);
      // casas sueltas en las afueras
      const nOut = 3 + Math.floor(r() * 3);
      for (let k = 0; k < nOut; k++) {
        const a = r() * Math.PI * 2, d = R * (0.95 + r() * 0.5);
        const x = site.x + Math.cos(a) * d, z = site.z + Math.sin(a) * d;
        const fa = Math.atan2(site.x - x, site.z - z) + (r() - 0.5) * 1.2;
        const h = tryHouse(site, x, z, Math.sin(fa), Math.cos(fa), styleFor(r()));
        if (h) dressHouse(h, r);
      }
      // plaza: pozo, bancos, faroles y puestos
      const P = (a, b) => [site.x + dir[0] * a + nrm[0] * b, site.z + dir[1] * a + nrm[1] * b];
      let [wx, wz] = P(5.5, 5.5);
      if (!site.city) { props.push({ t: 'well', x: wx, z: wz, yaw: 0, s: 1 }); addCircle(wx, wz, 1.5); }
      [wx, wz] = P(-5.5, 5.5); props.push({ t: 'bench', x: wx, z: wz, yaw: Math.atan2(5.5, -5.5) + Math.PI, s: 1 }); addCircle(wx, wz, 0.9);
      [wx, wz] = P(5.5, -5.5); props.push({ t: 'bench', x: wx, z: wz, yaw: Math.atan2(-5.5, 5.5) + Math.PI, s: 1 }); addCircle(wx, wz, 0.9);
      [wx, wz] = P(-6.5, -6.5); props.push({ t: 'stall', x: wx, z: wz, yaw: th + 0.8, s: 1 }); addCircle(wx, wz, 1.7);
      for (const [a, b] of [[7, 7], [-7, 7], [7, -7], [-7, -7]]) { [wx, wz] = P(a, b); props.push({ t: 'lamp', x: wx, z: wz, yaw: 0, s: 1 }); addCircle(wx, wz, 0.2); }
      // faroles a lo largo de la calle principal
      for (let t = -L + 6; t < L; t += 26) {
        if (Math.abs(t) < 14) continue;
        const [lx, lz] = P(t, 3.4);
        props.push({ t: 'lamp', x: lx, z: lz, yaw: 0, s: 1 }); addCircle(lx, lz, 0.2);
      }
      // carteles en las entradas
      for (const sgn of [-1, 1]) {
        const [sx, sz] = P(sgn * (L + 10), 4.5);
        signs.push({ x: sx, z: sz, yaw: Math.atan2(dir[0] * sgn, dir[1] * sgn) + Math.PI, text: site.name });
        addCircle(sx, sz, 0.5);
      }
    } else {
      // granja: 2-3 casas en círculo alrededor de un patio
      const nH = 2 + (r() < 0.45 ? 1 : 0);
      const a0 = r() * Math.PI * 2;
      for (let k = 0; k < nH; k++) {
        const a = a0 + (k * Math.PI * 2) / nH + (r() - 0.5) * 0.5;
        const d = 13 + r() * 3;
        const x = site.x + Math.cos(a) * d, z = site.z + Math.sin(a) * d;
        const type = k === 0 ? (r() < 0.55 ? 'B' : (r() < 0.55 ? 'C' : 'A')) : styleFor(r());
        const h = tryHouse(site, x, z, -Math.cos(a) + (r() - 0.5) * 0.3, -Math.sin(a) + (r() - 0.5) * 0.3, type);
        if (h) {
          // normalizar frente
          const l = Math.hypot(h.fx, h.fz); h.fx /= l; h.fz /= l;
          dressHouse(h, r);
        }
      }
      for (let k = 0; k < 3; k++) {
        const a = r() * Math.PI * 2, d = 5 + r() * 6;
        const x = site.x + Math.cos(a) * d, z = site.z + Math.sin(a) * d;
        if (isOcc(x, z, 3)) continue;
        const t = ['haystack', 'cart', 'scarecrow', 'haystack'][Math.floor(r() * 4)];
        props.push({ t, x, z, yaw: r() * 6.28, s: 1 }); addCircle(x, z, t === 'cart' ? 1.5 : 1.1); addOcc(x, z, 2.5);
      }
      disks.push({ x: site.x, z: site.z, r: 3 });
    }
    if (site === startSite) {
      const hb = site.houses.find((h) => h.type === 'B') || site.houses[0];
      if (hb) spawnCandidates.push(hb);
    }
  }
  // imprevisto: si alguna casa objetivo no se construyó, el arma pasa a otra casa equivalente
  if (!uniqAt.revolver) {
    const h = startSite.houses.find((x) => x.type === 'C' && !(x.spec.pickups || []).length) || startSite.houses.find((x) => x.type === 'C');
    if (h) { addWeaponPickup(h.spec, 'revolver'); uniqAt.revolver = { house: h, site: startSite }; }
  }
  if (!uniqAt.shotgun) {
    const fh = sites.filter((s) => s.kind === 'farm').sort((a, b) => distToStart(a) - distToStart(b)).find((s) => s.houses.length);
    if (fh) { addWeaponPickup(fh.houses[0].spec, 'shotgun'); uniqAt.shotgun = { house: fh.houses[0], site: fh }; }
  }
  if (!uniqAt.highpower) {
    for (const s of sites.filter((q) => q.kind === 'village').sort((a, b) => distToStart(a) - distToStart(b))) {
      const h = s.houses.find((x) => x.type === 'B');
      if (h) { addWeaponPickup(h.spec, 'highpower'); uniqAt.highpower = { house: h, site: s }; break; }
    }
  }
  W.uniqueWeapons = {};
  for (const k of ['revolver', 'shotgun', 'highpower']) {
    const u = uniqAt[k];
    W.uniqueWeapons[k] = u ? { house: u.house.id, site: u.site.id, siteName: u.site.name || (u.site.kind === 'farm' ? 'Granja' : '') } : null;
  }
  // ---------- caballos de distintas razas ----------
  {
    const hr = mulberry32(seed * 17 + 8081);
    const ids = BREEDS.map((b) => b.id);
    const pickBreed = () => ids[Math.floor(hr() * ids.length)];
    const slopeAt = (x, z) => Math.max(Math.abs(heightAt(x + 3, z) - heightAt(x - 3, z)), Math.abs(heightAt(x, z + 3) - heightAt(x, z - 3))) / 6;
    // corrales y patios de las granjas
    for (const site of sites) {
      if (site.kind !== 'farm' || hr() > 0.7) continue;
      const n = 1 + Math.floor(hr() * 3), b0 = pickBreed();
      let placed = 0;
      for (let a = 0; a < 40 && placed < n; a++) {
        const ang = hr() * 6.283, d = 6 + hr() * 14;
        const x = site.x + Math.cos(ang) * d, z = site.z + Math.sin(ang) * d;
        if (isOcc(x, z, 3.5) || heightAt(x, z) < 1) continue;
        horses.push({ breed: hr() < 0.7 ? b0 : pickBreed(), x, z, yaw: hr() * 6.283, hx: site.x, hz: site.z, rad: 16, scale: 0.97 + hr() * 0.07 });
        placed++;
      }
    }
    // unos caballos cerca del inicio, para encontrarlos enseguida
    {
      const near = ['criollo', 'appaloosa', 'palomino'];
      let placed = 0;
      for (let a = 0; a < 200 && placed < near.length; a++) {
        const ang = hr() * 6.283, d = 22 + hr() * 30;
        const x = startSite.x + Math.cos(ang) * d, z = startSite.z + Math.sin(ang) * d;
        if (isOcc(x, z, 4) || heightAt(x, z) < 1) continue;
        horses.push({ breed: near[placed], x, z, yaw: hr() * 6.283, hx: startSite.x, hz: startSite.z, rad: 18, scale: 1 });
        placed++;
      }
    }
    // manadas salvajes: cada raza tiene al menos una
    const wild = [];
    for (let k = 0; k < ids.length + 2; k++) {
      const breed = ids[k % ids.length];
      let best = null;
      for (let a = 0; a < 2500; a++) {
        const x = (hr() * 2 - 1) * (HALF - 150), z = (hr() * 2 - 1) * (HALF - 150);
        const h = heightAt(x, z);
        if (h < 3 || h > 45 || slopeAt(x, z) > 0.12) continue;
        if (sites.some((q) => Math.hypot(q.x - x, q.z - z) < 150) || wild.some((q) => Math.hypot(q.x - x, q.z - z) < 260)) continue;
        if (roadDist(x, z, 30) < 22 || isOcc(x, z, 10)) continue;
        best = { x, z }; break;
      }
      if (!best) continue;
      wild.push(best);
      const n = 3 + Math.floor(hr() * 4);
      for (let i = 0; i < n; i++) {
        const ang = hr() * 6.283, d = 2 + hr() * 9;
        const x = best.x + Math.cos(ang) * d, z = best.z + Math.sin(ang) * d;
        if (heightAt(x, z) < 1.2) continue;
        horses.push({ breed: hr() < 0.78 ? breed : pickBreed(), x, z, yaw: hr() * 6.283, hx: best.x, hz: best.z, rad: 34, scale: 0.96 + hr() * 0.08 });
      }
    }
    for (const h of horses) { if (h.hx === undefined) { h.hx = h.x; h.hz = h.z; h.rad = 0; } }
    W.herds = wild;
  }

  const forestDensityEarly = (x, z, h) => { const n = noise.fbm(x * 0.0042 + 300, z * 0.0042 - 120, 3); let d = 0.035 + 0.9 * smoothstep(-0.04, 0.24, n); d *= smoothstep(1.0, 2.8, h) * (1 - smoothstep(75, 105, h)); return d; };
  // ---------- animales por zonas: granja, bosque y nieve ----------
  const animals = [];
  W.animals = animals;
  {
    const ar = mulberry32(seed * 29 + 5150);
    const spOf = (id) => SPECIES.find((q) => q.id === id);
    const slopeA = (x, z) => Math.max(Math.abs(heightAt(x + 3, z) - heightAt(x - 3, z)), Math.abs(heightAt(x, z + 3) - heightAt(x, z - 3))) / 6;
    const group = (spId, cx, cz, rad, spread, n) => {
      const sp = spOf(spId), brs = sp.breeds;
      const br = brs[Math.floor(ar() * brs.length)];
      const cnt = n || sp.group[0] + Math.floor(ar() * (sp.group[1] - sp.group[0] + 1));
      let placed = 0;
      for (let a = 0; a < cnt * 8 && placed < cnt; a++) {
        const ang = ar() * 6.283, d = ar() * spread;
        const x = cx + Math.cos(ang) * d, z = cz + Math.sin(ang) * d;
        if (heightAt(x, z) < 0.9 || isOcc(x, z, 1.6)) continue;
        animals.push({ sp: spId, br: (ar() < 0.85 ? br : brs[Math.floor(ar() * brs.length)]).id, x, z, yaw: ar() * 6.283, hx: cx, hz: cz, rad, scale: 0.94 + ar() * 0.12 });
        placed++;
      }
    };
    const spot = (test, tries = 3000, avoid = []) => {
      for (let a = 0; a < tries; a++) {
        const x = (ar() * 2 - 1) * (HALF - 100), z = (ar() * 2 - 1) * (HALF - 100);
        if (test(x, z) && !avoid.some((q) => Math.hypot(q.x - x, q.z - z) < 120)) return { x, z };
      }
      return null;
    };
    const FARM = ['vaca', 'oveja', 'cabra', 'cerdo', 'gallina'];
    // granjas y pueblos
    for (const site of sites) {
      if (site.kind === 'farm') {
        for (let k = 0; k < 2; k++) { const a = ar() * 6.283, d = 18 + ar() * 22; group(FARM[Math.floor(ar() * 5)], site.x + Math.cos(a) * d, site.z + Math.sin(a) * d, 12, 9); }
        group('gallina', site.x + 8, site.z - 8, 8, 6);
      } else if (site.kind === 'village') {
        const a = ar() * 6.283, d = site.R * 0.55;
        group('gallina', site.x + Math.cos(a) * d, site.z + Math.sin(a) * d, 9, 7);
        group(ar() < 0.5 ? 'cerdo' : 'cabra', site.x + Math.cos(a + 2) * (d + 12), site.z + Math.sin(a + 2) * (d + 12), 10, 8);
      }
    }
    const used = [];
    // praderas abiertas
    for (let k = 0; k < 12; k++) {
      const p = spot((x, z) => { const h = heightAt(x, z); return W.snowAt(x, z) < 0.05 && h > 2 && h < 40 && slopeA(x, z) < 0.1 && forestDensityEarly(x, z, h) < 0.25 && !isOcc(x, z, 6) && roadDist(x, z, 30) > 14; }, 3000, used);
      if (!p) continue; used.push(p);
      group(['vaca', 'oveja', 'cabra', 'vaca', 'oveja', 'cerdo'][k % 6], p.x, p.z, 26, 12);
    }
    // bosques
    const forestList = ['ciervo', 'jabali', 'zorro', 'conejo', 'ciervo', 'conejo', 'jabali', 'conejo'];
    for (let k = 0; k < 26; k++) {
      const p = spot((x, z) => { const h = heightAt(x, z); return W.snowAt(x, z) < 0.05 && h > 2 && h < 90 && forestDensityEarly(x, z, h) > 0.45 && slopeA(x, z) < 0.25 && !isOcc(x, z, 5); }, 3000, used);
      if (!p) continue; used.push(p);
      group(forestList[k % forestList.length], p.x, p.z, 30, 12);
    }
    // nieve
    const snowList = ['lobo', 'zorroartico', 'alce', 'oso', 'liebre', 'lobo', 'liebre', 'alce', 'lobo', 'oso', 'zorroartico', 'liebre', 'lobo', 'alce', 'liebre', 'oso'];
    for (let k = 0; k < snowList.length; k++) {
      const p = spot((x, z) => W.snowAt(x, z) > 0.85 && heightAt(x, z) > 1.5 && slopeA(x, z) < 0.3 && !isOcc(x, z, 6) && sites.every((q) => Math.hypot(q.x - x, q.z - z) > 90), 4000, used);
      if (!p) continue; used.push(p);
      group(snowList[k], p.x, p.z, 30, 12);
    }
    // el hombre misterioso (lobizón): al borde de un camino, lejos de todo
    const lp = spot((x, z) => { const h = heightAt(x, z); const d0 = Math.hypot(x - startSite.x, z - startSite.z); return W.snowAt(x, z) < 0.02 && h > 2 && h < 30 && slopeA(x, z) < 0.1 && roadDist(x, z, 20) < 5 && d0 > 380 && d0 < 760 && sites.every((q) => Math.hypot(q.x - x, q.z - z) > 110) && !isOcc(x, z, 4); }, 12000);
    W.lobizon = lp ? { x: lp.x, z: lp.z, yaw: ar() * 6.283 } : null;

    // ---- tres cuchillos únicos, cada uno en un campamento propio (sobre una caja) ----
    const kr = mulberry32(seed * 37 + 9091);
    const stx = startSite.x, stz = startSite.z;
    const farFrom = (x, z, d) => sites.every((q) => Math.hypot(q.x - x, q.z - z) > d);
    const find = (tests) => {
      for (const test of tests) {
        for (let a = 0; a < 20000; a++) {
          const x = (kr() * 2 - 1) * (HALF - 120), z = (kr() * 2 - 1) * (HALF - 120);
          if (test(x, z)) return { x, z };
        }
      }
      return null;
    };
    const flat = (x, z, s) => slopeA(x, z) < s && !isOcc(x, z, 7);
    const dStart = (x, z) => Math.hypot(x - stx, z - stz);
    const KS = [
      { type: 'kn_makeshift', label: 'Campamento abandonado en el bosque', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 3 && h < 60 && d > 220 && d < 520 && flat(x, z, 0.12) && forestDensityEarly(x, z, h) > 0.3 && farFrom(x, z, 70); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 2 && d > 150 && d < 800 && flat(x, z, 0.15) && farFrom(x, z, 60); },
      ] },
      { type: 'kn_hunting', struct: 'tower', label: 'Puesto de cazador en lo alto de una loma', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 48 && d > 450 && d < 1100 && flat(x, z, 0.16) && farFrom(x, z, 90); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 22 && d > 350 && d < 1000 && flat(x, z, 0.2) && farFrom(x, z, 80); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 30 && d > 350 && d < 1400 && flat(x, z, 0.2) && farFrom(x, z, 80); },
        (x, z) => { const h = heightAt(x, z); return W.snowAt(x, z) < 0.02 && h > 15 && dStart(x, z) > 300 && flat(x, z, 0.25) && farFrom(x, z, 60); },
      ] },
      { type: 'kn_combat', struct: 'bunker', label: 'Puesto militar abandonado en la nieve', tests: [
        (x, z) => W.snowAt(x, z) > 0.9 && heightAt(x, z) > 2 && dStart(x, z) > 900 && flat(x, z, 0.12) && farFrom(x, z, 120),
        (x, z) => W.snowAt(x, z) > 0.7 && heightAt(x, z) > 1.5 && flat(x, z, 0.2) && farFrom(x, z, 80),
      ] },
      { type: 'pm9', struct: 'hut', label: 'Refugio escondido en el bosque', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 3 && h < 70 && d > 500 && d < 1100 && flat(x, z, 0.12) && forestDensityEarly(x, z, h) > 0.3 && farFrom(x, z, 80); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 2 && d > 350 && d < 1300 && flat(x, z, 0.15) && farFrom(x, z, 70); },
      ] },
      { type: 'ar77', struct: 'bunker', label: 'Puesto militar en las montañas', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.3 && h > 55 && d > 600 && d < 1500 && flat(x, z, 0.18) && farFrom(x, z, 90); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.5 && h > 35 && d > 500 && flat(x, z, 0.22) && farFrom(x, z, 80); },
        (x, z) => { const h = heightAt(x, z); return h > 20 && dStart(x, z) > 400 && flat(x, z, 0.25) && farFrom(x, z, 70); },
      ] },
      { type: 'revolver', struct: 'ruin', label: 'Ruinas de un viejo fortín de piedra', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 3 && h < 60 && d > 350 && d < 800 && flat(x, z, 0.1) && farFrom(x, z, 80); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 2 && d > 250 && d < 1200 && flat(x, z, 0.14) && farFrom(x, z, 70); },
      ] },
      { type: 'shotgun', struct: 'hut', label: 'Cabaña del leñador en el monte', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 3 && h < 70 && d > 250 && d < 700 && flat(x, z, 0.1) && forestDensityEarly(x, z, h) > 0.3 && farFrom(x, z, 70); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 2 && d > 200 && d < 1000 && flat(x, z, 0.14) && farFrom(x, z, 60); },
      ] },
      { type: 'highpower', struct: 'tower', label: 'Torre de vigilancia sobre la loma', tests: [
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 28 && d > 500 && d < 1300 && flat(x, z, 0.14) && farFrom(x, z, 90); },
        (x, z) => { const h = heightAt(x, z); return W.snowAt(x, z) < 0.05 && h > 14 && dStart(x, z) > 350 && flat(x, z, 0.2) && farFrom(x, z, 70); },
      ] },
    ];
    const STRUCT = {
      hut: { crate: [0, -0.7], occ: 8, circ: [[-1.7, -1.7, 0.85], [0, -1.7, 0.85], [1.7, -1.7, 0.85], [-2.1, -0.4, 0.6], [-2.1, 0.9, 0.6], [2.1, -0.4, 0.6], [2.1, 0.9, 0.6]] },
      tower: { crate: [0.1, 0], occ: 8, circ: [[-1.5, -1.5, 0.4], [1.5, -1.5, 0.4], [-1.5, 1.5, 0.4], [1.5, 1.5, 0.4]] },
      ruin: { crate: [0.2, 0.2], occ: 9, circ: [[-3, 0, 1.0], [-1.6, -2.9, 1.1], [1, -3, 1.2], [3, -0.6, 1.1], [2.6, 2.4, 0.9], [-2.7, 2.6, 0.9]] },
      bunker: { crate: [0, -0.2], occ: 9, circ: [[-2, -2.2, 1.3], [0, -2.2, 1.3], [2, -2.2, 1.3], [3.6, -2.4, 0.25]] },
    };
    W.knives = [];
    for (const k of KS) {
      const p = find(k.tests.map((t) => (x, z) => t(x, z) && W.knives.every((q) => Math.hypot(q.x - x, q.z - z) > 150)));
      if (!p) continue;
      const yaw = kr() * 6.283, st = STRUCT[k.struct];
      const lw = (lx, lz) => [p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
      let cx = p.x, cz = p.z;
      if (st) {
        props.push({ t: k.struct, x: p.x, z: p.z, yaw, s: 1 });
        for (const [a, b2, r] of st.circ) { const [wx, wz] = lw(a, b2); addCircle(wx, wz, r); }
        [cx, cz] = lw(st.crate[0], st.crate[1]);
        props.push({ t: 'crate', x: cx, z: cz, yaw, s: 1 }); addCircle(cx, cz, 0.55);
        addOcc(p.x, p.z, st.occ);
      } else {
        props.push({ t: 'crate', x: p.x, z: p.z, yaw, s: 1 }); addCircle(p.x, p.z, 0.62);
        const put = (t, a, d, rc, s = 1) => {
          const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
          props.push({ t, x, z, yaw: kr() * 6.283, s }); if (rc) addCircle(x, z, rc);
        };
        put('barrel', yaw + 0.9, 1.7, 0.45); put('barrel', yaw + 1.3, 1.9, 0.45);
        put('woodpile', yaw + 3.4, 3.0, 0.9); put('crate', yaw - 1.2, 2.2, 0.5);
        addOcc(p.x, p.z, 7);
      }
      const gy = heightAt(cx, cz);
      W.knives.push({ type: k.type, x: cx, z: cz, y: gy + 0.83, yaw, label: k.label });
    }

    // ---- armerías, secta, guarida de asesinos y campamentos de secuestradores ----
    const sr = mulberry32(seed * 71 + 1303);
    const mkL = (p, yaw) => (lx, lz) => [p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    W.shops = [];
    const shopSites = [citySite, startSite, ...sites.slice(0, nVill).filter((q) => q !== citySite && q !== startSite).sort((a, b) => distToStart(a) - distToStart(b)).slice(0, 3)].filter(Boolean);
    const SHOPC = [[-3.4, -3.3, 0.9], [-1.7, -3.3, 0.9], [0, -3.3, 0.9], [1.7, -3.3, 0.9], [3.4, -3.3, 0.9], [-3.4, -1.9, 0.8], [-3.4, -0.4, 0.8], [3.4, -1.9, 0.8], [3.4, -0.4, 0.8],
      [-3.1, 1.05, 0.6], [-2.1, 1.05, 0.6], [-1.1, 1.05, 0.6], [-0.1, 1.05, 0.6], [0.9, 1.05, 0.6], [1.9, 1.05, 0.6], [2.9, 1.05, 0.6]];
    for (const st of shopSites) {
      for (let a = 0; a < 900; a++) {
        const ang = sr() * 6.283, dd = st.R * (0.3 + 0.62 * sr());
        const x = st.x + Math.cos(ang) * dd, z = st.z + Math.sin(ang) * dd;
        if (heightAt(x, z) < 1.5 || slopeA(x, z) > 0.07 || isOcc(x, z, 10) || roadDist(x, z, 20) < 8) continue;
        const yaw = Math.atan2(st.x - x, st.z - z), L = mkL({ x, z }, yaw);
        props.push({ t: 'gunshop', x, z, yaw, s: 1 });
        for (const [lx, lz, r] of SHOPC) { const [wx, wz] = L(lx, lz); addCircle(wx, wz, r); }
        addOcc(x, z, 8);
        const [sx, sz] = L(-4.9, 3.2); signs.push({ x: sx, z: sz, yaw, text: 'Armería' }); addCircle(sx, sz, 0.5);
        const [vx, vz] = L(0, -0.3);
        W.shops.push({ id: W.shops.length, x, z, yaw, vx, vz, site: st.name || 'Granja' });
        break;
      }
    }
    const SEC = { cult: null, lair: null, camps: [] };
    const used2 = () => [...W.knives, ...W.shops, ...[SEC.cult, SEC.lair, ...SEC.camps].filter(Boolean)];
    const place2 = (tests) => find(tests.map((t) => (x, z) => t(x, z) && used2().every((q) => Math.hypot(q.x - x, q.z - z) > 140)));
    {
      const p = place2([
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.02 && h > 3 && h < 70 && d > 420 && d < 1300 && flat(x, z, 0.09) && forestDensityEarly(x, z, h) > 0.3 && farFrom(x, z, 130); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.05 && h > 2 && d > 300 && flat(x, z, 0.12) && farFrom(x, z, 110); },
      ]);
      if (p) {
        const yaw = sr() * 6.283, L = mkL(p, yaw);
        props.push({ t: 'cultcircle', x: p.x, z: p.z, yaw, s: 1 });
        for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2 + 0.2; const [wx, wz] = L(Math.cos(an) * 6.4, Math.sin(an) * 6.4); addCircle(wx, wz, 0.55); }
        addCircle(p.x, p.z, 1.3);
        for (let i = 0; i < 4; i++) { const an = (i / 4) * Math.PI * 2 + Math.PI / 4; const [wx, wz] = L(Math.cos(an) * 3.0, Math.sin(an) * 3.0); addCircle(wx, wz, 0.32); }
        addOcc(p.x, p.z, 10);
        const foes = [], cl = (lx, lz, kind) => { const [wx, wz] = L(lx, lz); foes.push({ kind, x: wx, z: wz }); };
        for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + 0.5; cl(Math.cos(an) * 4.2, Math.sin(an) * 4.2, 'cultist'); }
        cl(0, -1.6, 'priest');
        const [cx2, cz2] = L(2.2, 2.0);
        SEC.cult = { x: p.x, z: p.z, yaw, foes, captive: { x: cx2, z: cz2 } };
      }
    }
    {
      const p = place2([
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.3 && h > 8 && h < 90 && d > 450 && d < 1500 && flat(x, z, 0.12) && forestDensityEarly(x, z, h) > 0.25 && farFrom(x, z, 120); },
        (x, z) => { const h = heightAt(x, z); return h > 3 && dStart(x, z) > 350 && flat(x, z, 0.16) && farFrom(x, z, 100); },
      ]);
      if (p) {
        const yaw = sr() * 6.283, L = mkL(p, yaw);
        props.push({ t: 'lair', x: p.x, z: p.z, yaw, s: 1 });
        for (const [lx, lz, r] of [[-3.2, -0.5, 1.6], [3.1, -1.0, 1.5], [0, 1.3, 0.9], [0, -3.2, 0.25], [-1.0, -2.6, 0.9], [4.6, 1.2, 0.55], [-4.7, 1.0, 0.55]]) { const [wx, wz] = L(lx, lz); addCircle(wx, wz, r); }
        addOcc(p.x, p.z, 9);
        const foes = [[-1.6, 2.6], [1.7, 2.8], [0, 3.8]].map(([lx, lz]) => { const [wx, wz] = L(lx, lz); return { kind: 'assassin', x: wx, z: wz }; });
        SEC.lair = { x: p.x, z: p.z, yaw, foes };
      }
    }
    const CAMPD = [[240, 650], [520, 1050], [700, 1500]];
    for (let ci = 0; ci < 3; ci++) {
      const [d0, d1] = CAMPD[ci];
      const p = place2([
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.05 && h > 3 && h < 80 && d > d0 && d < d1 && flat(x, z, 0.1) && forestDensityEarly(x, z, h) > 0.2 && farFrom(x, z, 100); },
        (x, z) => { const h = heightAt(x, z); const d = dStart(x, z); return W.snowAt(x, z) < 0.1 && h > 2 && d > d0 * 0.7 && flat(x, z, 0.14) && farFrom(x, z, 90); },
      ]);
      if (!p) continue;
      const yaw = sr() * 6.283, L = mkL(p, yaw);
      props.push({ t: 'hut', x: p.x, z: p.z, yaw, s: 1 });
      for (const [lx, lz, r] of STRUCT.hut.circ) { const [wx, wz] = L(lx, lz); addCircle(wx, wz, r); }
      const [gx, gz] = L(5.2, 1.4); props.push({ t: 'cage', x: gx, z: gz, yaw, s: 1 }); addCircle(gx, gz, 1.45);
      for (const [t, lx, lz, r, ay] of [['barrel', -3.4, 1.8, 0.45, 0], ['barrel', -3.8, 2.4, 0.45, 1], ['woodpile', -1.2, 4.6, 0.9, 2], ['crate', 2.0, 3.6, 0.5, 3]]) { const [wx, wz] = L(lx, lz); props.push({ t, x: wx, z: wz, yaw: yaw + ay, s: 1 }); addCircle(wx, wz, r); }
      addOcc(p.x, p.z, 10);
      const foes = [[-0.4, 3.6], [2.4, 4.8], [4.2, 3.6]].map(([lx, lz]) => { const [wx, wz] = L(lx, lz); return { kind: 'bandit', x: wx, z: wz }; });
      SEC.camps.push({ x: p.x, z: p.z, yaw, foes, captive: { x: gx, z: gz } });
    }
    W.secrets = SEC;
  }

  // registrar cajas extra (cercos, leña) de cada casa y colisión de cada casa
  for (const h of houses) {
    for (const e of h.extra) h.boxes.push({ ...e, open: false });
    let R = h.rad;
    for (const b of h.boxes) for (const [cx, cz] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) R = Math.max(R, Math.hypot(cx, cz) + 0.5);
    h.R = R;
    groupsH.add(h, h.x - R, h.z - R, h.x + R, h.z + R);
    houseH.add(h, h.x - R, h.z - R, h.x + R, h.z + R);
  }
  progress(0.4, 'Construyendo casas');
  await tick();

  // ---------- suelo, colisiones, rayos ----------
  function floorAt(x, z) {
    let f = null;
    houseH.query(x, z, 0, (h) => {
      const dx = x - h.x, dz = z - h.z;
      const lx = dx * h.c - dz * h.s, lz = dx * h.s + dz * h.c;
      const fp = h.fp;
      if (lx >= fp.x0 && lx <= fp.x1 && lz >= fp.z0 && lz <= fp.z1) f = h.floorY;
    });
    return f;
  }
  function groundAt(x, z) {
    const f = floorAt(x, z);
    return f !== null ? f : heightAt(x, z);
  }
  function houseAt(x, z) {
    let r = null;
    houseH.query(x, z, 0, (h) => {
      const dx = x - h.x, dz = z - h.z;
      const lx = dx * h.c - dz * h.s, lz = dx * h.s + dz * h.c;
      const s = h.spec;
      if (lx >= -s.W / 2 && lx <= s.W / 2 && lz >= -s.D / 2 && lz <= s.D / 2) r = h;
    });
    return r;
  }
  // empuja el círculo (pos.x,pos.z,r) fuera de los obstáculos; devuelve true si hubo contacto
  function resolve(pos, r) {
    let hit = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      groupsH.query(pos.x, pos.z, r + 1, (o) => {
        if (o.t === 0) {
          const dx = pos.x - o.x, dz = pos.z - o.z;
          const rr = r + o.r, d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 1e-4;
            const push = (rr - d) / d;
            pos.x += dx * push; pos.z += dz * push; moved = true;
          }
        } else {
          const dx = pos.x - o.x, dz = pos.z - o.z;
          if (dx * dx + dz * dz > (o.R + r) * (o.R + r)) return;
          let lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
          let ch = false;
          const bx = o.boxes;
          for (let i = 0; i < bx.length; i++) {
            const b = bx[i];
            if (b.open) continue;
            const cx = lx < b.x0 ? b.x0 : lx > b.x1 ? b.x1 : lx;
            const cz = lz < b.z0 ? b.z0 : lz > b.z1 ? b.z1 : lz;
            const ex = lx - cx, ez = lz - cz;
            const d2 = ex * ex + ez * ez;
            if (d2 < r * r) {
              if (d2 > 1e-8) {
                const d = Math.sqrt(d2), k = (r - d) / d;
                lx += ex * k; lz += ez * k;
              } else {
                const pl = lx - b.x0, pr = b.x1 - lx, pt = lz - b.z0, pb = b.z1 - lz;
                const m = Math.min(pl, pr, pt, pb);
                if (m === pl) lx = b.x0 - r; else if (m === pr) lx = b.x1 + r; else if (m === pt) lz = b.z0 - r; else lz = b.z1 + r;
              }
              ch = true;
            }
          }
          if (ch) {
            pos.x = o.x + lx * o.c + lz * o.s;
            pos.z = o.z - lx * o.s + lz * o.c;
            moved = true;
          }
        }
      });
      if (!moved) break;
      hit = true;
    }
    return hit;
  }
  // ¿el punto cae dentro de un ventanal ya roto? (las balas pueden cruzar el hueco)
  function openWindowAt(h, side, lx, ly, lz) {
    const ws = h.spec.windows[side];
    if (!ws) return false;
    const u = (side === 'front' || side === 'back') ? lx : lz;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (w.broken && Math.abs(u - w.u) <= w.w * 0.5 && ly >= w.y && ly <= w.y + w.h) return true;
    }
    return false;
  }
  // ¿hay un obstáculo sólido en este punto (para balas)? y = altura
  function solidAt(x, y, z) {
    let hit = false;
    groupsH.query(x, z, 0.2, (o) => {
      if (hit) return;
      if (o.t === 0) {
        if (Math.hypot(x - o.x, z - o.z) < o.r && y < (o.tall || 5)) hit = true;
      } else {
        const dx = x - o.x, dz = z - o.z;
        const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
        const ly = y - o.floorY;
        for (const b of o.boxes) {
          if (b.open) continue;
          if (lx > b.x0 && lx < b.x1 && lz > b.z0 && lz < b.z1 && ly < (b.h ?? 2.7) && ly > -1) {
            if (b.side && openWindowAt(o, b.side, lx, ly, lz)) continue;
            hit = true; break;
          }
        }
      }
    });
    return hit;
  }
  W.floorAt = floorAt; W.groundAt = groundAt; W.houseAt = houseAt; W.resolve = resolve; W.solidAt = solidAt;
  W.houseH = houseH; W.noise = noise; W.isOcc = isOcc;
  W.l2w = l2w;

  // ---------- bosques, rocas, arbustos ----------
  const trees = [], rocks = [], bushes = [];
  W.trees = trees; W.rocks = rocks; W.bushes = bushes;
  function siteInfluence(x, z) {
    let m = 1;
    for (const s of sites) {
      const d = Math.hypot(x - s.x, z - s.z);
      const a = s.rf + 10;
      if (d < a + 30) m = Math.min(m, 0.1 + 0.9 * smoothstep(a, a + 30, d));
    }
    return m;
  }
  function forestDensity(x, z, h) {
    const n = noise.fbm(x * 0.0042 + 300, z * 0.0042 - 120, 3);
    let d = 0.035 + 0.9 * smoothstep(-0.04, 0.24, n);
    d *= smoothstep(1.0, 2.8, h) * (1 - smoothstep(75, 105, h));
    return d;
  }
  W.forestDensity = forestDensity;
  const STEP = 6.5;
  let tcount = 0, rowN = 0;
  for (let gz = -HALF + 4; gz < HALF - 4; gz += STEP) {
    rowN++;
    for (let gx = -HALF + 4; gx < HALF - 4; gx += STEP) {
      const x = gx + (rng() - 0.5) * STEP * 0.95, z = gz + (rng() - 0.5) * STEP * 0.95;
      const dRaw = forestDensity(x, z, 20);
      if (rng() > dRaw) continue;
      const h = heightAt(x, z);
      const dens = forestDensity(x, z, h) * siteInfluence(x, z);
      if (rng() > dens / Math.max(dRaw, 1e-3)) continue;
      if (h < 1.2) continue;
      const sl = Math.abs(heightAt(x + 1.5, z) - h) / 1.5;
      if (sl > 0.75) continue;
      if (roadDist(x, z, 6) < 4.2) continue;
      if (isOcc(x, z, 2.5)) continue;
      const sel = noise.noise(x * 0.012 + 50, z * 0.012 + 20);
      let kind = 1;
      if (h > 30 || sel < -0.25) kind = 0; else if (sel > 0.3) kind = 2;
      const s = 0.8 + rng() * 0.65;
      trees.push({ k: kind, x, y: h, z, s, r: rng() * 6.283, tint: 0.85 + rng() * 0.3 });
      const c = addCircle(x, z, 0.32 * s); c.tall = 12; trees[trees.length - 1].col = c;
      tcount++;
    }
    if (rowN % 40 === 0) { progress(0.4 + 0.3 * ((gz + HALF) / SIZE), 'Plantando bosques'); await tick(); }
  }
  // arbustos
  for (let gz = -HALF + 6; gz < HALF - 6; gz += 13) for (let gx = -HALF + 6; gx < HALF - 6; gx += 13) {
    const x = gx + (rng() - 0.5) * 12, z = gz + (rng() - 0.5) * 12;
    const h = heightAt(x, z);
    if (h < 1.2 || h > 90) continue;
    const d = forestDensity(x, z, h);
    if (rng() > 0.18 + d * 0.55) continue;
    if (roadDist(x, z, 6) < 3.2 || isOcc(x, z, 1.5)) continue;
    bushes.push({ k: rng() < 0.5 ? 0 : 1, x, y: h, z, s: 0.7 + rng() * 0.8, r: rng() * 6.28 });
  }
  // rocas
  // rocas: todas son sólidas (también las chicas y las vecinas)
  const ROCK_COL = [1.22, 1.08, 1.55]; // radio de choque por tipo, relativo a la escala
  for (let gz = -HALF + 10; gz < HALF - 10; gz += 36) for (let gx = -HALF + 10; gx < HALF - 10; gx += 36) {
    const x = gx + (rng() - 0.5) * 34, z = gz + (rng() - 0.5) * 34;
    const h = heightAt(x, z);
    const sl = Math.abs(heightAt(x + 2, z) - h) / 2 + Math.abs(heightAt(x, z + 2) - h) / 2;
    const p = 0.22 + sl * 0.9 + smoothstep(40, 90, h) * 0.4;
    if (rng() > p || h < 0.6) continue;
    if (roadDist(x, z, 8) < 5 || isOcc(x, z, 3)) continue;
    const s = 0.7 + rng() * rng() * 3.2;
    const k = Math.floor(rng() * 3), r0 = rng() * 6.28;
    rocks.push({ k, x, y: h, z, s, r: r0 });
    const rc = addCircle(x, z, ROCK_COL[k] * s); rc.tall = h + 1.6 * s + 0.3;
    if (rng() < 0.4) { // roca vecina
      const s2 = s * (0.4 + rng() * 0.3), a = rng() * 6.28, k2 = Math.floor(rng() * 3), r2g = rng() * 6.28;
      const nx = x + Math.cos(a) * s * 1.2, nz = z + Math.sin(a) * s * 1.2;
      if (roadDist(nx, nz, 8) < 3.8 || isOcc(nx, nz, 0.8 + s2)) continue;
      rocks.push({ k: k2, x: nx, y: heightAt(nx, nz), z: nz, s: s2, r: r2g });
      const rc2 = addCircle(nx, nz, ROCK_COL[k2] * s2); rc2.tall = heightAt(nx, nz) + 1.6 * s2 + 0.3;
    }
  }
  // árboles de jardín cerca de las casas
  for (const h of houses) {
    const r = mulberry32(seed + h.id * 13);
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, d = 10 + r() * 7;
      const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      const y = heightAt(x, z);
      if (y < 1.5 || roadDist(x, z, 6) < 4.5 || isOcc(x, z, 2.2)) continue;
      const s = 0.8 + r() * 0.4;
      trees.push({ k: r() < 0.7 ? 1 : 2, x, y, z, s, r: r() * 6.28, tint: 0.9 + r() * 0.2 });
      const c = addCircle(x, z, 0.32 * s); c.tall = 12; trees[trees.length - 1].col = c;
      addOcc(x, z, 2);
    }
  }
  // props de pueblo restantes en grupos de colisión de casas (cercos) ya están en h.boxes
  progress(0.78, 'Esparciendo rocas y arbustos');
  await tick();

  // ---------- punto de inicio ----------
  const hb = spawnCandidates[0];
  if (hb) {
    const sx = hb.x + hb.fx * 8.5, sz = hb.z + hb.fz * 8.5;
    W.start = { x: sx, z: sz, yaw: Math.atan2(hb.fx, hb.fz) };
  } else {
    W.start = { x: startSite.x + 8, z: startSite.z + 8, yaw: 0 };
  }
  W.startSite = startSite;
  W.stats = { trees: trees.length, rocks: rocks.length, bushes: bushes.length, houses: houses.length, props: props.length, sites: sites.length, roads: roads.length };
  progress(0.85, 'Mundo listo');
  return W;
}
