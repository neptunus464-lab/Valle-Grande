// Caballos: modelo procedural por raza y comportamiento sencillo (pastar, caminar, huir).
import * as THREE from 'three';
import { GB, furShade } from './geo.js';
import { BREEDS } from './breeds.js';

const BYID = Object.fromEntries(BREEDS.map((b) => [b.id, b]));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const HIP_F = [0.17, 1.03, 0.62], HIP_H = [0.19, 1.05, -0.64];
const NECK_PIVOT = [0, 1.3, 0.76];

// Devuelve geometrías compartidas por raza: cuerpo, cabeza+cuello (pivote en la cruz) y pata (pivote en la cadera)
const cache = {};
export function breedGeometry(id) {
  if (cache[id]) return cache[id];
  const B = BYID[id], b = B.bulk, k = 'horse';
  const R = rng(id.length * 977 + id.charCodeAt(0) * 31);
  const body = new GB(), head = new GB(), leg = new GB();
  const white = 0xf2eee4;
  // tronco
  body.sphere(k, 1, 0, 1.13, 0.0, B.body, { sx: 0.34 * b, sy: 0.37 * b, sz: 0.86, ws: 12, hs: 9 });
  body.sphere(k, 1, 0, 1.16, 0.6, B.body, { sx: 0.35 * b, sy: 0.4 * b, sz: 0.4, ws: 10, hs: 8 });
  body.sphere(k, 1, 0, 1.17, -0.62, B.body, { sx: 0.37 * b, sy: 0.4 * b, sz: 0.42, ws: 10, hs: 8 });
  // cola
  const tl = B.longMane ? 1.15 : 0.9;
  body.cyl(k, 0.05, 0.12, tl, 7, 0, 1.45 - tl / 2 + 0.0, -1.1, B.mane, { rx: 0.22 });
  body.sphere(k, 0.1, 0, 1.45 - tl, -1.1 - 0.12, B.mane, { sy: 1.6 });
  // dibujo del pelaje
  const surf = (cx, cy, cz, rx, ry, rz, th, ph) => [cx + rx * Math.sin(ph) * Math.cos(th), cy + ry * Math.cos(ph), cz + rz * Math.sin(ph) * Math.sin(th)];
  if (B.pattern === 'dorsal') body.box(k, 0.05, 0.03, 1.7, 0, 1.5 * b + (1 - b) * 0.12 + 0.0, 0.0, B.dark);
  if (B.pattern === 'appaloosa') {
    for (let i = 0; i < 22; i++) {
      const th = R() * Math.PI * 2, ph = 0.25 + R() * 1.1;
      const [x, y, z] = surf(0, 1.17, -0.62, 0.37 * b * 0.99, 0.4 * b * 0.99, 0.42 * 0.99, th, ph);
      if (z > -0.3) continue;
      body.sphere(k, 0.06 + R() * 0.04, x, y, z, B.dark, { ws: 6, hs: 4 });
    }
  }
  if (B.pattern === 'pinto') {
    const P = [[0.9, 0.2, 1.4], [2.4, -0.1, 1.2], [4.0, 0.3, 1.5], [5.4, -0.2, 1.3], [1.6, 0.7, 1.1]];
    for (const [th, zz, ph] of P) {
      const [x, y, z] = surf(0, 1.13, zz * 0.5, 0.34 * b * 0.98, 0.37 * b * 0.98, 0.86 * 0.9, th, ph);
      body.sphere(k, 0.2 + R() * 0.08, x, y, z, 0xf0ebe0, { ws: 8, hs: 6 });
    }
  }
  if (B.pattern === 'dapple') {
    for (let i = 0; i < 30; i++) {
      const th = R() * Math.PI * 2, ph = 0.5 + R() * 1.4, zz = (R() - 0.5) * 1.6;
      const [x, y, z] = surf(0, 1.13, zz, 0.34 * b * 0.99, 0.37 * b * 0.99, 0.01, th, ph);
      body.sphere(k, 0.07 + R() * 0.03, x, y, z, B.dark, { ws: 6, hs: 4 });
    }
  }
  // cuello, cabeza, orejas y crin (pivote en la cruz)
  const px = NECK_PIVOT, up = 0.5 + B.neck, fw = 0.52 - B.neck * 0.6;
  const nl = Math.hypot(up, fw), na = Math.atan2(fw, up);
  head.cyl(k, 0.12 * b + 0.02, 0.2 * b + 0.03, nl, 9, 0, up / 2, fw / 2, B.body, { rx: na });
  const hy = up + 0.04, hz = fw + 0.1;
  head.box(k, 0.2, 0.5, 0.26, 0, hy + 0.04, hz + 0.0, B.body, { rx: 0.9 });
  head.box(k, 0.14, 0.2, 0.2, 0, hy - 0.2, hz + 0.27, B.pattern === 'pinto' ? 0xe9d6c4 : B.dark, { rx: 0.9 });
  if (B.blaze) head.box(k, 0.06, 0.4, 0.02, 0, hy + 0.06, hz + 0.1, white, { rx: 0.9 });
  for (const sx of [-1, 1]) {
    head.cone(k, 0.045, 0.17, 5, sx * 0.075, hy + 0.34, hz - 0.12, B.body, { rx: -0.25 });
    head.sphere(k, 0.028, sx * 0.105, hy + 0.1, hz + 0.01, 0x151210, { ws: 5, hs: 4 });
  }
  const nm = B.longMane ? 11 : 8;
  for (let i = 0; i < nm; i++) {
    const t = i / (nm - 1);
    const mh = B.longMane ? 0.32 : 0.2;
    head.box(k, B.longMane ? 0.09 : 0.05, mh, 0.1, 0, up * t * 0.92 + 0.14 + (1 - t) * 0.02, fw * t * 0.92 - 0.1, B.mane, { rx: na * 0.0 });
  }
  head.box(k, 0.05, 0.22, 0.12, 0, hy + 0.3, hz - 0.2, B.mane); // tupé
  // pata
  const lh = (HIP_F[1]) * (B.longLegs || 1);
  const sock = !!B.socks;
  leg.cyl(k, 0.092 * b + 0.01, 0.066, 0.46, 8, 0, -0.23, 0, B.legs);
  leg.sphere(k, 0.06, 0, -0.47, 0, B.legs, { ws: 6, hs: 5 }); // rodilla
  leg.cyl(k, 0.046, 0.05, 0.42, 8, 0, -0.7, 0.0, sock ? white : (B.pattern === 'dorsal' ? B.dark : B.legs));
  leg.sphere(k, 0.06, 0, -0.93, 0, sock ? white : B.legs, { sy: 0.8, ws: 6, hs: 5 });
  leg.cyl(k, 0.062, 0.072, 0.1, 8, 0, -0.99, 0, 0x1b1815);
  if (B.feather) {
    const fl = B.feather === 2 ? 0.34 : 0.2;
    leg.box(k, 0.16, fl, 0.2, 0, -0.9 + fl * 0.2, -0.02, B.mane);
  }
  void lh;
  const out = { body: body.build(), head: head.build(), leg: leg.build() };
  for (const k of Object.keys(out.body)) furShade(out.body[k], 0.5, 1.6, 0.26, 0.1);
  for (const k of Object.keys(out.leg)) furShade(out.leg[k], -0.95, 0, 0.18, 0.08);
  for (const k of Object.keys(out.head)) furShade(out.head[k], -0.2, 0.5, 0.12, 0.07);
  cache[id] = out;
  return out;
}

let horseMat = null;
function mat() { return (horseMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })); }
function meshFrom(geos) {
  const g = new THREE.Group();
  for (const key of Object.keys(geos)) { const m = new THREE.Mesh(geos[key], mat()); m.castShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}

export class Horse {
  constructor(rec, W) {
    this.rec = rec; this.W = W;
    this.breed = BYID[rec.breed];
    const geo = breedGeometry(rec.breed);
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    const sc = this.breed.size * (rec.scale || 1);
    this.root.scale.setScalar(sc);
    this.body = meshFrom(geo.body); this.root.add(this.body);
    this.head = meshFrom(geo.head); this.head.position.set(...NECK_PIVOT); this.root.add(this.head);
    this.legs = [];
    const lh = this.breed.longLegs || 1;
    for (const [hip, sx, hind] of [[HIP_F, -1, 0], [HIP_F, 1, 0], [HIP_H, -1, 1], [HIP_H, 1, 1]]) {
      const l = meshFrom(geo.leg); l.position.set(sx * hip[0] * this.breed.bulk, hip[1] * (lh > 1 ? 1.03 : 1), hip[2]); l.userData.hind = hind; l.userData.sx = sx;
      this.root.add(l); this.legs.push(l);
    }
    this.x = rec.x; this.z = rec.z; this.yaw = rec.yaw; this.y = 0;
    this.mode = 'idle'; this.timer = 1 + Math.random() * 4; this.phase = Math.random() * 6; this.headA = 0.0; this.speed = 0; this.tx = this.x; this.tz = this.z; this.calm = 0;
    this.pitch = 0;
    // carácter propio: cada caballo tiene su velocidad y su aguante dentro del rango de su raza
    const hr = (k) => { const v = Math.sin(rec.x * 12.9898 + rec.z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
    this.spd = 0.9 + hr(1) * 0.2;
    this.vTrot = this.breed.trot * this.spd; this.vGallop = this.breed.gallop * this.spd;
    this.maxStam = this.breed.stam * (0.8 + hr(2) * 0.4); this.stam = 1; this.tired = false; this.hp = 100;
    this.root.visible = false;
    this.place();
  }
  name() { return this.breed.name; }
  place() {
    const W = this.W, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.y = W.groundAt(this.x, this.z);
    const hf = W.groundAt(this.x + s * 0.8, this.z + c * 0.8), hb = W.groundAt(this.x - s * 0.8, this.z - c * 0.8);
    this.pitch = damp(this.pitch, -Math.atan2(hf - hb, 1.6), 6, 0.016);
    this.root.position.set(this.x, this.y + Math.abs(Math.sin(this.phase * 2)) * 0.02 * this.speed, this.z);
    this.root.rotation.set(this.pitch, this.yaw, 0);
  }
  update(dt, px, pz, playerRun) {
    if (this.dead) {
      this.fall = Math.min(1, (this.fall || 0) + dt * 1.4);
      this.speed *= Math.max(0, 1 - dt * 4);
      this.place();
      const k = this.fall * this.fall * (3 - 2 * this.fall);
      this.root.rotation.z = k * 1.5;
      this.root.position.y = this.y - k * 0.05;
      for (const l of this.legs) l.rotation.x = 0.35 * k * (l.userData.hind ? -1 : 1);
      this.head.rotation.x = 0.4 * k;
      return;
    }
    if (this.hurtT > 0) this.hurtT -= dt;
    const W = this.W, rec = this.rec;
    const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
    this.calm = Math.max(0, this.calm - dt);
    let want = 0, turnTo = null;
    if (!rec.tied && this.calm <= 0 && (d < 4.5 || (d < 11 && playerRun))) {
      if (this.mode !== 'flee') { this.mode = 'flee'; this.timer = 2.5 + Math.random() * 2; }
      turnTo = Math.atan2(-dx, -dz);
      this.fleeYaw = turnTo + (Math.random() - 0.5) * 0.8;
    }
    this.timer -= dt;
    if (this.mode === 'flee') {
      turnTo = this.fleeYaw ?? this.yaw; want = this.hurtT > 0 ? 7.5 : 3.6;
      if (this.timer <= 0 && d > 14) { this.mode = 'idle'; this.timer = 2 + Math.random() * 3; }
    } else if (this.mode === 'walk') {
      const ex = this.tx - this.x, ez = this.tz - this.z, ed = Math.hypot(ex, ez);
      turnTo = Math.atan2(ex, ez); want = 1.2;
      if (ed < 0.8 || this.timer <= 0) { this.mode = 'graze'; this.timer = 4 + Math.random() * 8; }
    } else if (this.timer <= 0) {
      if (rec.tied) { this.mode = this.mode === 'graze' ? 'idle' : 'graze'; this.timer = 4 + Math.random() * 7; }
      else if (Math.random() < 0.55) {
        const a = Math.random() * 6.283, r = Math.random() * rec.rad;
        const nx = rec.hx + Math.cos(a) * r, nz = rec.hz + Math.sin(a) * r;
        if (W.groundAt(nx, nz) > 0.5) { this.tx = nx; this.tz = nz; this.mode = 'walk'; this.timer = 25; }
        else this.timer = 1;
      } else { this.mode = this.mode === 'graze' ? 'idle' : 'graze'; this.timer = 3 + Math.random() * 7; }
    }
    // giro y avance
    if (turnTo !== null) {
      let da = turnTo - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.yaw += Math.max(-1, Math.min(1, da * 3)) * dt * (this.mode === 'flee' ? 3 : 1.8);
    }
    const aligned = turnTo === null ? 1 : Math.max(0, Math.cos(turnTo - this.yaw));
    this.speed += (want * aligned - this.speed) * Math.min(1, dt * 4);
    if (this.speed > 0.05) {
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      if (W.groundAt(nx, nz) > 0.35) {
        const pos = { x: nx, z: nz };
        W.resolve(pos, 0.7);
        if (Math.hypot(pos.x - nx, pos.z - nz) > 0.08 && this.mode !== 'flee') { this.mode = 'idle'; this.timer = 1.5; this.speed = 0; }
        this.x = pos.x; this.z = pos.z;
      } else { this.speed = 0; this.mode = 'idle'; this.timer = 1; }
    }
    this.phase += dt * this.speed * (this.mode === 'flee' ? 3.1 : 4.2);
    // animación
    const sw = Math.min(1, this.speed / 1.2) * (this.mode === 'flee' ? 0.8 : 0.5);
    for (const l of this.legs) {
      const ph = this.phase + ((l.userData.hind ? 1 : 0) + (l.userData.sx > 0 ? 1 : 0)) * Math.PI;
      l.rotation.x = Math.sin(ph) * sw;
    }
    const grazeT = this.mode === 'graze' && this.speed < 0.3 ? 0.95 : this.mode === 'flee' ? -0.12 : 0.08 + Math.sin(this.phase * 0.5 + this.timer) * 0.04;
    this.headA += (grazeT - this.headA) * Math.min(1, dt * 3);
    this.head.rotation.x = this.headA;
    this.place();
  }
  // montado: el jugador manda la velocidad y la dirección
  rideUpdate(dt, targetSpeed, yawTarget) {
    const W = this.W;
    let da = yawTarget - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += da * Math.min(1, dt * 3.2);
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (Math.abs(targetSpeed) > Math.abs(this.speed) ? 1.6 : 3));
    if (Math.abs(this.speed) > 0.05) {
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      if (W.groundAt(nx, nz) > 0.3) {
        const pos = { x: nx, z: nz };
        W.resolve(pos, 0.75);
        if (Math.hypot(pos.x - nx, pos.z - nz) > 0.05) this.speed *= 0.5;
        this.x = pos.x; this.z = pos.z;
      } else this.speed = 0;
    }
    const a = Math.abs(this.speed);
    this.phase += dt * a * (a > 6 ? 2.6 : 4.2);
    const sw = Math.min(1, a / 1.2) * (a > 6 ? 0.85 : 0.5);
    for (const l of this.legs) {
      const ph = this.phase + ((l.userData.hind ? 1 : 0) + (l.userData.sx > 0 ? 1 : 0)) * Math.PI;
      l.rotation.x = Math.sin(ph) * sw;
    }
    this.headA += ((a > 6 ? -0.15 : 0.05) - this.headA) * Math.min(1, dt * 3);
    this.head.rotation.x = this.headA;
    this.place();
  }
  // impacto de bala o golpe: esferas sobre el cuerpo, el cuello y la cabeza (la cabeza hace el doble de daño)
  rayHit(o, d, maxT) {
    const sc = this.breed.size * (this.rec.scale || 1), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const dx = this.x - o.x, dz = this.z - o.z;
    if (dx * dx + dz * dz > (maxT + 3) * (maxT + 3)) return null;
    let best = null, head = false;
    const test = (f, y, r, hd) => {
      const cx = this.x + sn * f * sc - o.x, cy = this.y + y * sc - o.y, cz = this.z + cs * f * sc - o.z;
      const tc = cx * d.x + cy * d.y + cz * d.z; if (tc < 0) return;
      const d2 = cx * cx + cy * cy + cz * cz - tc * tc, rr = r * sc;
      if (d2 > rr * rr) return;
      const t = tc - Math.sqrt(rr * rr - d2);
      if (t <= maxT && (best === null || t < best)) { best = t; head = hd; }
    };
    for (let f = -0.8; f <= 0.81; f += 0.27) test(f, 1.15, 0.44, false);
    test(1.0, 1.35, 0.3, false); test(1.25, 1.45, 0.24, false); test(1.5, 1.52, 0.24, true);
    for (const [fx, sx] of [[0.62, -1], [0.62, 1], [-0.64, -1], [-0.64, 1]]) test(fx, 0.45, 0.14, false);
    return best === null ? null : { t: best, head };
  }
  hurt(n, fx, fz) {
    if (this.dead) return true;
    this.hp = Math.max(0, (this.hp ?? 100) - n);
    this.hurtT = 6;
    if (this.hp <= 0) { this.dead = true; this.fall = 0; this.ridden = false; this.speed = 0; this.mode = 'idle'; return true; }
    this.rec.tied = false; this.calm = 0; this.mode = 'flee'; this.timer = 7 + Math.random() * 3;
    this.fleeYaw = Math.atan2(this.x - fx, this.z - fz) + (Math.random() - 0.5) * 0.5;
    this.panic = 1;
    return false;
  }
  // posición del cuerpo para colisión con el jugador (dos círculos)
  circles(out) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sc = this.breed.size;
    out[0] = this.x + s * 0.55 * sc; out[1] = this.z + c * 0.55 * sc;
    out[2] = this.x - s * 0.5 * sc; out[3] = this.z - c * 0.5 * sc;
    out[4] = 0.5 * sc * this.breed.bulk + 0.1;
  }
}
function damp(a, b, l, dt) { return b + (a - b) * Math.exp(-l * dt); }
