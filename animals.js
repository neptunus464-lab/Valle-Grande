// Animales procedurales (granja, bosque y nieve), el hombre y el lobizón.
import * as THREE from 'three';
import { GB, furShade } from './geo.js';
import { SPECIES_BY_ID, LOBIZON, HUNT } from './species.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const damp = (a, b, l, dt) => b + (a - b) * Math.exp(-l * dt);
const K = 'a';
const _c = new THREE.Vector3(), _inv = new THREE.Matrix4(), _lo = new THREE.Vector3(), _ld = new THREE.Vector3();
const ease01 = (x) => x * x * (3 - 2 * x);
const _lm = { o: new THREE.Vector3(), fr: new THREE.Vector3() }, _down = new THREE.Vector3(0, -1, 0), _mq = new THREE.Matrix4(), _qi = new THREE.Quaternion(), _fv = new THREE.Vector3();
let _mat = null;
const mat = () => (_mat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
function meshFrom(geos) {
  const g = new THREE.Group();
  for (const key of Object.keys(geos)) { const m = new THREE.Mesh(geos[key], mat()); m.castShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}
const surf = (cx, cy, cz, rx, ry, rz, th, ph) => [cx + rx * Math.sin(ph) * Math.cos(th), cy + ry * Math.cos(ph), cz + rz * Math.sin(ph) * Math.sin(th)];

const cache = {};
export function animalGeometry(sp, br) {
  const ck = sp.id + '/' + br.id;
  if (cache[ck]) return cache[ck];
  const R = rng(ck.length * 131 + ck.charCodeAt(0) * 17 + ck.charCodeAt(ck.length - 1));
  const L = sp.len, BH = sp.bh, BW = sp.bw, LG = sp.leg;
  const by = LG + BH * 0.5, hipY = LG + BH * 0.3;
  const body = new GB(), head = new GB(), leg = new GB();
  const bc = br.body, dk = br.dark, belly = br.belly;
  const two = sp.legs === 2;
  // ---- tronco ----
  if (sp.wool) {
    for (let i = 0; i < 16; i++) {
      const th = R() * 6.283, ph = 0.3 + R() * 2.4, zz = (R() - 0.5) * L * 0.8;
      const [x, y, z] = surf(0, by, zz, BW * 0.34, BH * 0.34, 0.01, th, ph);
      body.sphere(K, BH * 0.34, x, y, z, i % 3 ? bc : dk, { ws: 7, hs: 5 });
    }
    body.sphere(K, 1, 0, by, 0, bc, { sx: BW * 0.5, sy: BH * 0.5, sz: L * 0.5, ws: 10, hs: 8 });
  } else {
    body.sphere(K, 1, 0, by, 0, bc, { sx: BW * 0.5, sy: BH * 0.5, sz: L * 0.46, ws: 12, hs: 9 });
    body.sphere(K, 1, 0, by + BH * 0.04, L * 0.27, bc, { sx: BW * 0.52, sy: BH * 0.54, sz: L * 0.22, ws: 10, hs: 8 });
    body.sphere(K, 1, 0, by + BH * 0.02, -L * 0.27, bc, { sx: BW * 0.5, sy: BH * 0.52, sz: L * 0.22, ws: 10, hs: 8 });
    if (belly) body.sphere(K, 1, 0, by - BH * 0.3, 0, belly, { sx: BW * 0.47, sy: BH * 0.2, sz: L * 0.4, ws: 9, hs: 6 });
  }
  if (sp.hump || br.hump) body.sphere(K, 1, 0, by + BH * 0.4, L * 0.16, bc, { sx: BW * 0.36, sy: BH * 0.28, sz: L * 0.2, ws: 8, hs: 6 });
  if (sp.udder) body.sphere(K, 1, 0, by - BH * 0.55, -L * 0.2, 0xe8b4a6, { sx: 0.12, sy: 0.1, sz: 0.14, ws: 7, hs: 5 });
  // ---- dibujo ----
  const pat = br.pattern;
  if (pat === 'patches') for (let i = 0; i < 7; i++) {
    const [x, y, z] = surf(0, by, (R() - 0.5) * L * 0.7, BW * 0.5, BH * 0.5, 0.01, R() * 6.283, 0.5 + R() * 1.6);
    body.sphere(K, BH * (0.2 + R() * 0.12), x, y, z, dk, { ws: 8, hs: 6 });
  }
  if (pat === 'spots') for (let i = 0; i < 20; i++) {
    const [x, y, z] = surf(0, by, (R() - 0.5) * L * 0.8, BW * 0.5, BH * 0.5, 0.01, R() * 6.283, 0.5 + R() * 1.4);
    body.sphere(K, 0.035, x, y, z, dk, { ws: 5, hs: 4 });
  }
  if (pat === 'dorsal') body.box(K, 0.05, 0.03, L * 0.75, 0, by + BH * 0.5, 0, dk);
  if (pat === 'saddle') body.sphere(K, 1, 0, by + BH * 0.3, 0, dk, { sx: BW * 0.38, sy: BH * 0.26, sz: L * 0.3, ws: 8, hs: 6 });
  // ---- patas ----
  const lt = Math.max(0.017, BW * 0.1);
  const hooved = ['vaca', 'oveja', 'cabra', 'cerdo', 'ciervo', 'jabali', 'alce'].includes(sp.id);
  const legC = br.legs ?? (pat === 'saddle' ? bc : bc);
  if (two) {
    leg.cyl(K, lt, lt * 0.8, hipY, 6, 0, -hipY / 2, 0, 0xd8a63a);
    leg.box(K, lt * 3, 0.012, lt * 4, 0, -hipY + 0.006, lt * 1.2, 0xd8a63a);
  } else {
    leg.cyl(K, lt * 1.35, lt, hipY * 0.5, 7, 0, -hipY * 0.25, 0, legC);
    leg.cyl(K, lt, lt * 0.8, hipY * 0.45, 7, 0, -hipY * 0.72, 0, hooved ? (br.legs ?? legC) : legC);
    leg.cyl(K, lt * 0.95, lt * 1.05, hipY * 0.07, 7, 0, -hipY + hipY * 0.035, 0, hooved ? 0x1d1816 : legC);
  }
  // ---- cuello y cabeza (pivote en la base del cuello) ----
  const up = sp.neck * 0.55, fw = sp.neck * 0.8 + 0.02, hw = sp.hw, hl = sp.hl;
  const headC = pat === 'whiteface' || pat === 'redhead' ? dk : br.face ?? (pat === 'neck' ? dk : bc);
  const nlen = Math.hypot(up, fw);
  if (sp.neck > 0.1) head.cyl(K, hw * 0.85, BW * 0.27 + 0.02, nlen, 8, 0, up / 2, fw / 2, pat === 'whiteface' ? dk : pat === 'neck' ? dk : bc, { rx: Math.atan2(fw, up) });
  const hy = up - hw * 0.1, hz = fw + hl * 0.35;
  head.box(K, hw * 2, hw * 1.7, hl, 0, hy, hz, headC, { rx: 0.15 });
  if (sp.snout) head.box(K, hw * 1.1, hw * 0.9, sp.snout * 1.6, 0, hy - hw * 0.25, hz + hl * 0.5 + sp.snout * 0.5, sp.id === 'cerdo' ? 0xe0958a : headC, { rx: 0.1 });
  const noseC = ['cerdo'].includes(sp.id) ? 0xc9786f : 0x1a1514;
  head.sphere(K, hw * 0.28, 0, hy - hw * 0.2, hz + hl * 0.5 + (sp.snout || 0) * 1.3 + 0.01, noseC, { ws: 6, hs: 5 });
  for (const sx of [-1, 1]) {
    head.sphere(K, sp.eyes ? hw * 0.3 : hw * 0.2, sx * hw * 0.98, hy + hw * 0.25, hz + hl * 0.12, sp.eyes || 0x120e0c, { ws: 6, hs: 5 });
    const ex = sx * hw * 0.8, ey = hy + hw * 0.85, ez = hz - hl * 0.25;
    switch (sp.ears) {
      case 'point': head.cone(K, hw * 0.42, hw * 1.3, 4, ex, ey + hw * 0.3, ez, dk === bc ? bc : bc, { rz: -sx * 0.15 }); break;
      case 'big': head.cone(K, hw * 0.55, hw * 1.6, 5, sx * hw * 1.1, ey, ez, bc, { rz: -sx * 1.0 }); break;
      case 'long': head.box(K, hw * 0.45, hw * 3.2, hw * 0.3, sx * hw * 0.55, ey + hw * 1.2, ez, bc, { rz: -sx * 0.12 }); break;
      case 'side': head.box(K, hw * 1.4, hw * 0.2, hw * 0.6, sx * hw * 1.55, ey - hw * 0.3, ez, headC, { rz: sx * 0.25 }); break;
      case 'floppy': head.box(K, hw * 0.3, hw * 1.2, hw * 1.0, sx * hw * 0.95, ey - hw * 0.4, ez + hw * 0.1, bc, { rz: -sx * 0.2 }); break;
      case 'round': head.sphere(K, hw * 0.4, ex, ey, ez, bc, { ws: 6, hs: 5 }); break;
      case 'small': head.cone(K, hw * 0.3, hw * 0.7, 4, ex, ey, ez, dk, { rz: -sx * 0.15 }); break;
      default: break;
    }
    const hn = br.horns === undefined ? sp.horns : br.horns;
    if (hn === 'cow') head.cone(K, hw * 0.22, hw * 1.6, 5, sx * hw * 1.0, ey + hw * 0.2, ez, 0xe8dcc0, { rz: -sx * 0.9 });
    if (hn === 'goat') head.cone(K, hw * 0.28, hw * 2.6, 5, sx * hw * 0.55, ey + hw * 0.6, ez - hw * 0.5, 0x6b5a46, { rx: -0.8, rz: -sx * 0.2 });
    if (hn === 'tusk') head.cone(K, hw * 0.13, hw * 0.85, 5, sx * hw * 0.7, hy - hw * 0.45, hz + hl * 0.52, 0xf2ecd9, { rz: -sx * 0.1 });
    if (hn === 'antler') {
      head.cyl(K, hw * 0.1, hw * 0.14, hw * 3.4, 5, sx * hw * 0.6, ey + hw * 1.5, ez - hw * 0.5, 0xd6c6a2, { rx: -0.35, rz: -sx * 0.35 });
      for (let t = 0; t < 3; t++) head.cyl(K, hw * 0.06, hw * 0.09, hw * 1.2, 4, sx * (hw * 0.8 + t * hw * 0.28), ey + hw * (1.0 + t * 0.85), ez - hw * (0.5 + t * 0.55), 0xd6c6a2, { rx: 0.2, rz: -sx * 0.5 });
    }
    if (hn === 'palm') {
      head.box(K, hw * 2.8, hw * 0.12, hw * 2.2, sx * hw * 2.2, ey + hw * 0.9, ez, 0xc9b890, { rz: -sx * 0.25 });
      for (let t = 0; t < 4; t++) head.cone(K, hw * 0.12, hw * 1.1, 4, sx * (hw * 1.3 + t * hw * 0.55), ey + hw * 1.15, ez + (t - 1.5) * hw * 0.5, 0xc9b890);
    }
  }
  if (sp.beard) head.box(K, hw * 0.4, hw * 1.0, hw * 0.3, 0, hy - hw * 1.1, hz + hl * 0.35, 0xe8e2d4);
  if (sp.comb) { head.box(K, 0.015, 0.05, 0.08, 0, hy + hw * 1.0, hz, 0xc42a22); head.sphere(K, 0.022, 0, hy - hw * 1.1, hz + hl * 0.5, 0xc42a22, { ws: 5, hs: 4 }); head.cone(K, 0.02, 0.05, 4, 0, hy - 0.01, hz + hl * 0.6, 0xe0a030, { rx: Math.PI / 2 }); }
  // ---- cola (en el cuerpo) ----
  const ty = by + BH * 0.3, tz = -L * 0.5 + 0.03;
  const tc = br.tip ?? dk;
  switch (sp.tail) {
    case 'tuft': body.cyl(K, 0.02, 0.025, BH * 1.0, 5, 0, ty - BH * 0.5, tz - 0.03, bc, { rx: 0.1 }); body.sphere(K, 0.06, 0, ty - BH, tz - 0.08, dk, { sy: 1.5, ws: 6, hs: 5 }); break;
    case 'bushy': {
      const len = L * 0.5, th = 1.05;
      body.cyl(K, BH * 0.18, BH * 0.1, len, 7, 0, ty - Math.cos(th) * len / 2, tz - Math.sin(th) * len / 2, bc, { rx: th });
      body.sphere(K, BH * 0.14, 0, ty - Math.cos(th) * len, tz - Math.sin(th) * len, tc, { ws: 6, hs: 5 });
      break;
    }
    case 'curl': body.sphere(K, 0.045, 0, ty + 0.02, tz - 0.04, dk, { ws: 6, hs: 5 }); body.sphere(K, 0.03, 0, ty + 0.07, tz - 0.07, dk, { ws: 6, hs: 5 }); break;
    case 'puff': body.sphere(K, BH * 0.28, 0, by + BH * 0.1, -L * 0.5, 0xf6f3ec, { ws: 7, hs: 6 }); break;
    case 'short': body.cone(K, 0.04, 0.12, 5, 0, ty, tz - 0.03, dk === bc ? bc : bc, { rx: 1.8 }); break;
    case 'stub': body.sphere(K, 0.07, 0, ty, tz, bc, { ws: 6, hs: 5 }); break;
    case 'feather': for (let i = -1; i <= 1; i++) body.box(K, 0.025, 0.18, 0.03, i * 0.03, by + BH * 0.55, -L * 0.5, i === 0 ? bc : dk, { rx: -0.5, rz: i * 0.3 }); break;
    default: break;
  }
  if (sp.id === 'gallina') { body.box(K, 0.25 * BW * 2, 0.02, 0.2, 0, by + BH * 0.1, -0.02, dk, { rz: 0 }); }
  const out = { body: body.build(), head: head.build(), leg: leg.build(), hipY, hipZ: L * 0.3, hipX: BW * 0.32, pivot: [0, by + BH * 0.25, L * 0.4], graze: Math.min(1.1, Math.max(0.35, sp.neck * 1.5)) };
  const sh = (set, y0, y1, a, n) => { for (const k of Object.keys(set)) furShade(set[k], y0, y1, a, n); };
  if (!sp.legs || sp.legs === 4) { sh(out.body, LG * 0.9, LG + BH * 1.05, 0.28, sp.wool ? 0.16 : 0.1); sh(out.leg, -hipY, 0, 0.2, 0.08); } else { sh(out.body, LG * 0.9, LG + BH * 1.05, 0.2, 0.08); }
  sh(out.head, -0.1, sp.neck * 0.55 + sp.hw * 1.8, 0.15, 0.08);
  cache[ck] = out;
  return out;
}

export class Animal {
  constructor(rec, W) {
    this.rec = rec; this.W = W;
    this.sp = rec.sp === 'lobizon' ? LOBIZON : SPECIES_BY_ID[rec.sp];
    this.br = this.sp.breeds.find((b) => b.id === rec.br) || this.sp.breeds[0];
    const geo = animalGeometry(this.sp, this.br);
    this.geo = geo;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.root.scale.setScalar(rec.scale || 1);
    this.root.add(meshFrom(geo.body));
    this.head = meshFrom(geo.head); this.head.position.set(...geo.pivot); this.root.add(this.head);
    this.legs = [];
    const lp = this.sp.legs === 2 ? [[0.0, 1, 0], [0, -1, 0]] : [[geo.hipZ, -1, 0], [geo.hipZ, 1, 0], [-geo.hipZ, -1, 1], [-geo.hipZ, 1, 1]];
    for (const [z, sx, hind] of lp) {
      const l = meshFrom(geo.leg);
      l.position.set(this.sp.legs === 2 ? sx * this.sp.bw * 0.25 : sx * geo.hipX, geo.hipY, z);
      l.userData.hind = hind; l.userData.sx = sx; this.root.add(l); this.legs.push(l);
    }
    this.x = rec.x; this.z = rec.z; this.yaw = rec.yaw || 0; this.y = 0; this.pitch = 0;
    this.mode = 'idle'; this.timer = 1 + Math.random() * 4; this.phase = Math.random() * 6; this.headA = 0; this.speed = 0;
    this.tx = this.x; this.tz = this.z; this.calm = 0;
    this.small = this.sp.len < 0.8;
    // caza
    this.maxHp = (HUNT[this.sp.id] || { hp: 50 }).hp; this.hp = this.maxHp;
    this.dead = false; this.gone = false; this.looted = false; this.fall = 0; this.rd = null; this.skinned = false;
    this.aggro = false; this.biteCd = 0; this.panic = 0; this.legPose = [];
    this.root.visible = false;
    this.place(0.016);
  }
  name() { return this.sp.name + (this.br.name && this.br.name !== this.sp.name ? ' · ' + this.br.name : ''); }
  place(dt) {
    const W = this.W, c = Math.cos(this.yaw), s = Math.sin(this.yaw), hl = this.sp.len * 0.35;
    this.y = W.groundAt(this.x, this.z);
    const hf = W.groundAt(this.x + s * hl, this.z + c * hl), hb = W.groundAt(this.x - s * hl, this.z - c * hl);
    this.pitch = damp(this.pitch, -Math.atan2(hf - hb, hl * 2), 6, dt);
    if (this.dead) return;   // el cadáver lo posiciona el ragdoll
    const hop = this.small && this.speed > 0.4 ? Math.abs(Math.sin(this.phase * 1.4)) * 0.12 : 0;
    this.root.position.set(this.x, this.y + hop + Math.abs(Math.sin(this.phase * 2)) * 0.015 * this.speed, this.z);
    this.root.rotation.set(this.pitch, this.yaw, 0);
  }
  update(dt, px, pz, playerRun) {
    if (this.dead || this.gone) { this.updateDead(dt); return; }
    const W = this.W, rec = this.rec, sp = this.sp;
    const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
    this.calm = Math.max(0, this.calm - dt);
    let want = 0, turnTo = null;
    this.panic = Math.max(0, this.panic - dt);
    if (this.aggro) {
      if (d > 70) { this.aggro = false; this.mode = 'idle'; this.timer = 3; }
      else {
        this.mode = 'chase'; turnTo = Math.atan2(dx, dz);
        const reach = sp.len * 0.5 * (rec.scale || 1) + 1.0;
        if (d > reach) want = sp.speed * 1.1;
        else { this.biteCd -= dt; if (this.biteCd <= 0) { this.biteCd = 1.1; Animal.onBite && Animal.onBite(this, (HUNT[sp.id] || {}).bite || 8); } }
      }
    }
    const fd = sp.flee * (playerRun ? 1.5 : 1);
    if (!sp.fearless && this.calm <= 0 && d < fd) {
      if (this.mode !== 'flee') { this.mode = 'flee'; this.timer = 2 + Math.random() * 2; }
      this.fleeYaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.7;
    }
    this.timer -= dt;
    if (this.mode === 'chase') { /* lo resuelve el bloque de ataque */ } else if (this.mode === 'flee') {
      turnTo = this.fleeYaw ?? this.yaw; want = sp.speed * (this.panic > 0 ? 1.3 : 1);
      if (this.timer <= 0 && d > fd + 4) { this.mode = 'idle'; this.timer = 2 + Math.random() * 3; }
    } else if (this.mode === 'walk') {
      const ex = this.tx - this.x, ez = this.tz - this.z, ed = Math.hypot(ex, ez);
      turnTo = Math.atan2(ex, ez); want = this.small ? 0.7 : 1.1;
      if (ed < 0.6 || this.timer <= 0) { this.mode = 'graze'; this.timer = 3 + Math.random() * 8; }
    } else if (this.timer <= 0) {
      if (Math.random() < 0.5 && rec.rad > 0) {
        const a = Math.random() * 6.283, r = Math.random() * rec.rad;
        const nx = rec.hx + Math.cos(a) * r, nz = rec.hz + Math.sin(a) * r;
        if (W.groundAt(nx, nz) > 0.5) { this.tx = nx; this.tz = nz; this.mode = 'walk'; this.timer = 25; } else this.timer = 1;
      } else { this.mode = this.mode === 'graze' ? 'idle' : 'graze'; this.timer = 3 + Math.random() * 7; }
    }
    if (turnTo !== null) {
      let da = turnTo - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.yaw += Math.max(-1, Math.min(1, da * 3)) * dt * (this.mode === 'flee' || this.mode === 'chase' ? 4 : 2);
    }
    const aligned = turnTo === null ? 1 : Math.max(0, Math.cos(turnTo - this.yaw));
    this.speed += (want * aligned - this.speed) * Math.min(1, dt * 4);
    if (this.speed > 0.05) {
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      if (W.groundAt(nx, nz) > 0.35) {
        const pos = { x: nx, z: nz };
        W.resolve(pos, Math.max(0.2, sp.bw * 0.6));
        if (Math.hypot(pos.x - nx, pos.z - nz) > 0.08 && this.mode !== 'flee' && this.mode !== 'chase') { this.mode = 'idle'; this.timer = 1.5; this.speed = 0; }
        this.x = pos.x; this.z = pos.z;
      } else { this.speed = 0; this.mode = 'idle'; this.timer = 1; }
    }
    this.animate(dt);
  }

  // ---------------------------------------------------------------- caza
  // Devuelve true si el disparo mató al animal.
  hit(dmg, fx, fz) {
    if (this.dead) return false;
    this.hp -= dmg; this.panic = 6;
    if (this.hp <= 0) { this.die(fx, fz); return true; }
    if (this.sp.fearless) { this.aggro = true; this.mode = 'chase'; this.biteCd = 0.6; }
    else { this.mode = 'flee'; this.timer = 6 + Math.random() * 3; this.calm = 0; this.fleeYaw = Math.atan2(this.x - fx, this.z - fz) + (Math.random() - 0.5) * 0.6; }
    return false;
  }
  die(fx, fz) {
    this.dead = true; this.aggro = false; this.mode = 'dead'; this.fall = 0;
    this.startRagdoll(fx, fz);
  }
  updateDead(dt) {
    if (this.gone || !this.rd || this.rd.frozen) return;
    this.stepRagdoll(Math.min(dt, 0.05));
  }
  // ---------------------------------------------------------------- ragdoll de trapo (Verlet)
  // Partículas: grupa, pecho y lomo (triángulo rígido que da el marco del cuerpo), punta de la cabeza y las patas.
  // Cabeza y patas cuelgan de su articulación (varilla de largo fijo + cono de giro limitado) y arrastran el cuerpo al caer.
  startRagdoll(fx, fz) {
    const sp = this.sp, g = this.geo, sc = this.root.scale.x, by = sp.leg + sp.bh * 0.5;
    this.root.updateMatrixWorld(true);
    const hl = sp.len * 0.38, th = sp.bh * 0.5;
    const L = (x, y, z) => this.root.localToWorld(new THREE.Vector3(x, y, z));
    const rd = this.rd = { P: [], Q: [], rad: [], frozen: false, t: 0, sleepT: 0, hips: [], legs: [], by, sc };
    const add = (v, r) => { rd.P.push(v); rd.Q.push(v.clone()); rd.rad.push(r); };
    const rb = Math.max(0.05, Math.min(sp.bw, sp.bh) * 0.5 * sc);
    add(L(0, by, -hl), rb); add(L(0, by, hl), rb); add(L(0, by + th, 0), rb * 0.8);
    rd.pivot = [g.pivot[0], g.pivot[1] - by, g.pivot[2]];               // articulación del cuello (relativa al centro del cuerpo)
    const upn = sp.neck * 0.55, fw = sp.neck * 0.8 + 0.02;
    rd.d0 = new THREE.Vector3(0, upn, fw + sp.hl * 0.55);
    rd.hl = rd.d0.length() * sc; rd.d0n = rd.d0.clone().normalize();
    add(L(g.pivot[0] + rd.d0.x, g.pivot[1] + rd.d0.y, g.pivot[2] + rd.d0.z), Math.max(0.04, sp.hw * sc * 0.8));
    this.legs.forEach((l, i) => {
      const hip = l.position;
      rd.hips.push([hip.x, hip.y - by, hip.z]);
      rd.legs.push(g.hipY * sc);
      add(L(hip.x, hip.y - g.hipY, hip.z), 0.03);
    });
    rd.d = [2 * hl * sc, Math.hypot(hl, th) * sc];
    // empujón del disparo (y la inercia de la carrera)
    let dx = this.x - (fx ?? this.x - Math.sin(this.yaw)), dz = this.z - (fz ?? this.z - Math.cos(this.yaw));
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const mass = 1 / (1 + sp.len * 0.45);
    const vx = (dx * 3.2 + Math.sin(this.yaw) * this.speed * 0.8) * mass, vz = (dz * 3.2 + Math.cos(this.yaw) * this.speed * 0.8) * mass, vy = 2.4 * mass + 0.8;
    const side = Math.random() < 0.5 ? -1 : 1, sx = -dz * side, sz = dx * side;
    const dt0 = 1 / 60;
    rd.P.forEach((p, i) => {
      const k = i === 2 ? 1 : 1, j = () => (Math.random() - 0.5) * 1.1;
      const lat = i === 2 ? 1.6 * mass : (i >= 3 ? 0.4 : 0);
      rd.Q[i].set(p.x - (vx * k + sx * lat + (i >= 3 ? j() : 0)) * dt0, p.y - (vy + (i >= 3 ? Math.random() * 0.8 : 0)) * dt0, p.z - (vz * k + sz * lat + (i >= 3 ? j() : 0)) * dt0);
    });
    this.speed = 0;
    this.applyRagdoll();
  }
  _frame() {
    const rd = this.rd, R = rd.P[0], C = rd.P[1], T = rd.P[2];
    const f = rd.f ||= new THREE.Vector3(), u = rd.u ||= new THREE.Vector3(), x = rd.x ||= new THREE.Vector3(), m = rd.m ||= new THREE.Vector3(), t = rd.tt ||= new THREE.Vector3();
    f.subVectors(C, R).normalize(); m.addVectors(R, C).multiplyScalar(0.5);
    t.subVectors(T, m); u.copy(t).addScaledVector(f, -t.dot(f)).normalize();
    x.crossVectors(u, f);
    return rd;
  }
  stepRagdoll(dt) {
    const rd = this.rd, W = this.W, P = rd.P, Qp = rd.Q, n = P.length;
    const step = 1 / 60;
    rd.acc = (rd.acc || 0) + dt;
    while (rd.acc >= step && !rd.frozen) {
      rd.acc -= step; rd.t += step;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const p = P[i], q = Qp[i];
        const vx = (p.x - q.x) * 0.992, vy = (p.y - q.y) * 0.992, vz = (p.z - q.z) * 0.992;
        q.copy(p);
        p.x += vx; p.y += vy - 9.8 * step * step; p.z += vz;
        if (i < 3) e += vx * vx + vy * vy + vz * vz;
      }
      for (let it = 0; it < 6; it++) {
        // triángulo rígido
        this._pair(0, 1, rd.d[0]); this._pair(0, 2, rd.d[1]); this._pair(1, 2, rd.d[1]);
        this._limbs();
        for (let i = 0; i < n; i++) {
          const p = P[i], q = Qp[i], gy = W.groundAt(p.x, p.z) + rd.rad[i];
          if (p.y < gy) {
            p.y = gy;
            const k = i < 3 ? 0.5 : 0.35;                 // fricción con el suelo
            q.x = p.x - (p.x - q.x) * k; q.z = p.z - (p.z - q.z) * k; q.y = p.y + (p.y - q.y) * 0;
          }
        }
      }
      rd.sleepT = e / 3 < 0.0000045 ? rd.sleepT + step : 0;     // ~0.12 m/s
      if (rd.sleepT > 0.6 || rd.t > 7) { rd.frozen = true; }
    }
    this.applyRagdoll();
    if (rd.frozen) this.fall = 1;
  }
  _pair(a, b, d) {
    const P = this.rd.P, pa = P[a], pb = P[b];
    const dx = pb.x - pa.x, dy = pb.y - pa.y, dz = pb.z - pa.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - d) / l * 0.5;
    pa.x += dx * k; pa.y += dy * k; pa.z += dz * k; pb.x -= dx * k; pb.y -= dy * k; pb.z -= dz * k;
  }
  _limbs() {
    const rd = this._frame(), P = rd.P, sc = rd.sc;
    const o = _lm.o, fr = _lm.fr;
    const joint = (idx, rel, len, d0n, cosMax) => {
      // articulación en el mundo = centro + marco * rel * sc
      o.set(0, 0, 0).addScaledVector(rd.x, rel[0] * sc).addScaledVector(rd.u, rel[1] * sc).addScaledVector(rd.f, rel[2] * sc).add(rd.m);
      const p = P[idx];
      fr.subVectors(p, o);
      let l = fr.length() || 1e-6; fr.multiplyScalar(1 / l);
      // dirección en el marco local del cuerpo
      let lx = fr.dot(rd.x), ly = fr.dot(rd.u), lz = fr.dot(rd.f);
      const dt2 = lx * d0n.x + ly * d0n.y + lz * d0n.z;
      if (dt2 < cosMax) {
        let px = lx - d0n.x * dt2, py = ly - d0n.y * dt2, pz = lz - d0n.z * dt2;
        const pl = Math.hypot(px, py, pz) || 1e-6, sn = Math.sqrt(1 - cosMax * cosMax);
        lx = d0n.x * cosMax + px / pl * sn; ly = d0n.y * cosMax + py / pl * sn; lz = d0n.z * cosMax + pz / pl * sn;
        fr.set(0, 0, 0).addScaledVector(rd.x, lx).addScaledVector(rd.u, ly).addScaledVector(rd.f, lz);
      }
      p.copy(o).addScaledVector(fr, len);
    };
    joint(3, rd.pivot, rd.hl, rd.d0n, 0.2);
    for (let i = 0; i < rd.hips.length; i++) joint(4 + i, rd.hips[i], rd.legs[i], _down, -0.25);
  }
  applyRagdoll() {
    const rd = this._frame(), sc = rd.sc, P = rd.P;
    _mq.makeBasis(rd.x, rd.u, rd.f);
    this.root.quaternion.setFromRotationMatrix(_mq);
    _c.set(0, rd.by * sc, 0).applyQuaternion(this.root.quaternion);
    this.root.position.copy(rd.m).sub(_c);
    this.x = rd.m.x; this.z = rd.m.z; this.y = rd.m.y;
    const inv = _qi.copy(this.root.quaternion).invert();
    // cabeza
    _fv.subVectors(P[3], _lm.o.set(0, 0, 0).addScaledVector(rd.x, rd.pivot[0] * sc).addScaledVector(rd.u, rd.pivot[1] * sc).addScaledVector(rd.f, rd.pivot[2] * sc).add(rd.m)).applyQuaternion(inv).normalize();
    this.head.quaternion.setFromUnitVectors(rd.d0n, _fv);
    for (let i = 0; i < this.legs.length; i++) {
      _lm.o.set(0, 0, 0).addScaledVector(rd.x, rd.hips[i][0] * sc).addScaledVector(rd.u, rd.hips[i][1] * sc).addScaledVector(rd.f, rd.hips[i][2] * sc).add(rd.m);
      _fv.subVectors(P[4 + i], _lm.o).applyQuaternion(inv).normalize();
      this.legs[i].quaternion.setFromUnitVectors(_down, _fv);
    }
    this.root.updateMatrixWorld(true);
  }
  // Cuero a la vista: reemplaza la geometría por la versión despellejada (sin lana, pelo, plumas ni cuernos si se llevó el trofeo).
  skin() {
    if (this.skinned) return;
    this.skinned = true;
    const sp = { ...this.sp, wool: false, beard: false };
    if (['cow', 'goat', 'antler', 'palm', 'tusk'].includes(this.br.horns === undefined ? this.sp.horns : this.br.horns)) sp.horns = null;
    const br = { id: this.br.id + '_piel', name: this.br.name, body: 0xa8392f, dark: 0x7d2a24, belly: 0xc9695c, legs: 0xb04a40, tip: 0x8a2f28, face: 0xa8392f, pattern: 'none', horns: null };
    const geo = animalGeometry(sp, br);
    const swap = (grp, geos) => { Object.keys(geos).forEach((k, i) => { if (grp.children[i]) grp.children[i].geometry = geos[k]; }); };
    swap(this.root.children[0], geo.body);
    swap(this.head, geo.head);
    for (const l of this.legs) swap(l, geo.leg);
  }
  // Rayo contra el cuerpo y contra cuello+cabeza. o: origen, d: dirección unitaria. -> { t, head } o null
  rayHit(o, d, maxT) {
    if (this.dead || this.gone || !this.root.visible) return null;
    const sp = this.sp, sc = this.root.scale.x;
    const cx = this.x - o.x, cy = this.y + (sp.leg + sp.bh * 0.5) * sc - o.y, cz = this.z - o.z;
    const t0 = cx * d.x + cy * d.y + cz * d.z, R = (sp.len * 0.6 + sp.neck + sp.hl + 0.3) * sc;
    if (t0 < -R || t0 > maxT + R || cx * cx + cy * cy + cz * cz - t0 * t0 > R * R) return null;
    this.root.updateMatrixWorld(true);
    const up = sp.neck * 0.55, fw = sp.neck * 0.8 + 0.02;
    let best = null;
    const test = (obj, mn, mx, isHead) => {
      _inv.copy(obj.matrixWorld).invert();
      _lo.copy(o).applyMatrix4(_inv);
      _ld.copy(o).add(d).applyMatrix4(_inv).sub(_lo);
      const lo = [_lo.x, _lo.y, _lo.z], ld = [_ld.x, _ld.y, _ld.z];
      let tn = 0, tf = maxT;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(ld[i]) < 1e-9) { if (lo[i] < mn[i] || lo[i] > mx[i]) return; continue; }
        let a = (mn[i] - lo[i]) / ld[i], b = (mx[i] - lo[i]) / ld[i];
        if (a > b) { const x = a; a = b; b = x; }
        if (a > tn) tn = a;
        if (b < tf) tf = b;
        if (tn > tf) return;
      }
      if (!best || tn < best.t) best = { t: tn, head: isHead && lo[2] + ld[2] * tn > fw * 0.55 };
    };
    test(this.root, [-(sp.bw * 0.5 + 0.05), sp.leg * 0.5, -sp.len * 0.5 - 0.05], [sp.bw * 0.5 + 0.05, sp.leg + sp.bh + 0.06, sp.len * 0.5 + 0.05], false);
    test(this.head, [-(sp.hw + 0.05), -0.06, -0.06], [sp.hw + 0.05, up + sp.hw * 1.1 + 0.04, fw + sp.hl + 0.05], true);
    return best;
  }
  animate(dt, gallop) {
    const sp = this.sp, sc = Math.max(0.35, sp.leg + sp.bh);
    this.phase += dt * this.speed * (this.mode === 'flee' || this.mode === 'chase' || gallop ? 2.6 : 3.6) / Math.sqrt(sc);
    const sw = Math.min(1, this.speed / 1.0) * (this.mode === 'flee' || this.mode === 'chase' || gallop ? 0.85 : 0.5);
    for (const l of this.legs) {
      const ph = this.phase + ((l.userData.hind ? 1 : 0) + (l.userData.sx > 0 ? 1 : 0)) * Math.PI;
      l.rotation.x = Math.sin(ph) * sw;
    }
    const gt = this.mode === 'graze' && this.speed < 0.3 ? this.geo.graze : this.mode === 'flee' || this.mode === 'chase' || gallop ? -0.1 : 0.05;
    this.headA += (gt - this.headA) * Math.min(1, dt * 3);
    this.head.rotation.x = this.headA;
    this.place(dt);
  }
}

// ---------------------------------------------------------------- hombre (forma humana del lobizón)
export class Man {
  constructor() {
    const k = 'm', b = new GB(), arm = new GB(), leg = new GB();
    const coat = 0x2d2824, pants = 0x3a3128, skin = 0xcfae96, hat = 0x1b1713;
    b.box(k, 0.5, 0.66, 0.28, 0, 1.2, 0, coat);
    b.box(k, 0.56, 0.42, 0.32, 0, 0.82, 0, coat);
    b.box(k, 0.14, 0.12, 0.14, 0, 1.58, 0.0, skin);
    b.sphere(k, 0.13, 0, 1.74, 0, skin, { sy: 1.15, ws: 8, hs: 7 });
    b.cyl(k, 0.17, 0.2, 0.06, 10, 0, 1.84, 0, hat); b.cyl(k, 0.3, 0.3, 0.025, 12, 0, 1.82, 0, hat);
    b.box(k, 0.2, 0.05, 0.02, 0, 1.76, 0.12, 0x1a1210);
    arm.box(k, 0.13, 0.62, 0.14, 0, -0.3, 0, coat); arm.sphere(k, 0.075, 0, -0.64, 0, skin, { ws: 6, hs: 5 });
    leg.box(k, 0.19, 0.84, 0.2, 0, -0.42, 0, pants); leg.box(k, 0.2, 0.09, 0.3, 0, -0.8, 0.05, 0x17120e);
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.root.add(meshFrom(b.build()));
    this.arms = []; this.legs = [];
    for (const sx of [-1, 1]) {
      const a = meshFrom(arm.build()); a.position.set(sx * 0.34, 1.5, 0); this.root.add(a); this.arms.push(a);
      const l = meshFrom(leg.build()); l.position.set(sx * 0.12, 0.84, 0); this.root.add(l); this.legs.push(l);
    }
    this.phase = 0;
  }
  animate(dt, speed, t) {
    this.phase += dt * speed * 4;
    const sw = Math.min(1, speed) * 0.5;
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + i * Math.PI) * sw; });
    this.arms.forEach((a, i) => { a.rotation.x = -Math.sin(this.phase + i * Math.PI) * sw * 0.7 + Math.sin(t * 1.3 + i) * 0.02; });
  }
}

// ---------------------------------------------------------------- el lobizón
export class Lobizon {
  constructor(W, rec, ctx) {
    this.W = W; this.rec = rec; this.ctx = ctx;
    this.man = new Man();
    this.wolf = new Animal({ sp: 'lobizon', br: 'bestia', x: rec.x, z: rec.z, yaw: 0, scale: 1.25, rad: 0, hx: rec.x, hz: rec.z }, W);
    this.root = new THREE.Group(); this.root.add(this.man.root); this.root.add(this.wolf.root);
    this.reset();
  }
  reset() {
    this.state = 'man'; this.x = this.rec.x; this.z = this.rec.z; this.yaw = this.rec.yaw; this.seen = 0; this.unseen = 0; this.t = 0; this.cool = 0; this.speed = 0;
    this.man.root.visible = true; this.wolf.root.visible = false; this.root.visible = true; this.y = this.W.groundAt(this.x, this.z);
    this.pace = 0;
  }
  get eyeY() { return this.y + (this.state === 'man' ? 1.6 : 1.2); }
  update(dt, px, py, pz) {
    const W = this.W, ctx = this.ctx;
    this.t += dt;
    const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
    if (this.state === 'gone') { this.cool -= dt; this.root.visible = false; if (this.cool <= 0 && d > 120) this.reset(); return; }
    this.y = W.groundAt(this.x, this.z);
    const near = d < 220;
    this.root.visible = near;
    if (!near) return;
    const vis = ctx.canSee(this.x, this.y + (this.state === 'man' ? 1.4 : 1.0), this.z);
    if (this.state === 'man') {
      // quieto, mirándote; se mueve apenas
      const want = Math.atan2(dx, dz);
      let da = want - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.yaw += da * Math.min(1, dt * (vis ? 0.6 : 1.5));
      this.man.root.position.set(this.x, this.y, this.z); this.man.root.rotation.set(0, this.yaw, 0);
      this.man.animate(dt, 0, this.t);
      if (vis && d < 75) { this.seen += dt; this.unseen = 0; }
      else if (this.seen > 3.5) this.unseen += dt;
      if (this.seen > 3.5 && this.unseen > 0.8 && d > 12 && d < 90) this.transform();
    } else if (this.state === 'turn') {
      this.t2 -= dt;
      this.wolf.x = this.x; this.wolf.z = this.z; this.wolf.speed = 0; this.wolf.mode = 'idle';
      this.wolf.yaw = Math.atan2(dx, dz); this.wolf.animate(dt, false);
      if (this.t2 <= 0) { this.state = 'charge'; this.chargeT = 0; ctx.growl(); }
    } else if (this.state === 'charge') {
      this.chargeT += dt;
      const w = this.wolf;
      let da = Math.atan2(dx, dz) - w.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      w.yaw += Math.max(-1, Math.min(1, da * 6)) * dt * 5;
      w.speed += (13.5 - w.speed) * Math.min(1, dt * 3.5);
      const nx = w.x + Math.sin(w.yaw) * w.speed * dt, nz = w.z + Math.cos(w.yaw) * w.speed * dt;
      const pos = { x: nx, z: nz }; W.resolve(pos, 0.7);
      if (W.groundAt(pos.x, pos.z) > 0.2) { w.x = pos.x; w.z = pos.z; }
      w.mode = 'flee'; w.animate(dt, true);
      this.x = w.x; this.z = w.z;
      if (d < 2.0) { this.state = 'flee'; this.fleeT = 6; this.fleeYaw = Math.atan2(-dx, -dz); w.speed = 8; ctx.scare(); }
      else if (this.chargeT > 45 || ctx.playerDead()) { this.vanish(); }
    } else if (this.state === 'flee') {
      const w = this.wolf; this.fleeT -= dt;
      w.yaw += (Math.atan2(Math.sin(this.fleeYaw - w.yaw), Math.cos(this.fleeYaw - w.yaw))) * Math.min(1, dt * 4);
      const nx = w.x + Math.sin(w.yaw) * w.speed * dt, nz = w.z + Math.cos(w.yaw) * w.speed * dt;
      const pos = { x: nx, z: nz }; W.resolve(pos, 0.7); w.x = pos.x; w.z = pos.z;
      w.mode = 'flee'; w.animate(dt, true); this.x = w.x; this.z = w.z;
      if (this.fleeT <= 0) this.vanish();
    }
  }
  transform() {
    this.state = 'turn'; this.t2 = 1.4;
    this.man.root.visible = false;
    this.wolf.root.visible = true; this.wolf.x = this.x; this.wolf.z = this.z; this.wolf.yaw = this.yaw; this.wolf.speed = 0;
    this.ctx.howl();
  }
  vanish() { this.state = 'gone'; this.cool = 150; this.root.visible = false; this.wolf.root.visible = false; }
}
