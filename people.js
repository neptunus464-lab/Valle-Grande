// Gente del valle: caminan, levantan las manos si los apuntás, se les puede asaltar, matar (ragdoll) y cargar.
import * as THREE from 'three';
import { GB } from './geo.js';

const damp = (a, b, l, dt) => b + (a - b) * Math.exp(-l * dt);
let _mat = null;
const mat = () => (_mat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }));
function meshFrom(geos) {
  const g = new THREE.Group();
  for (const key of Object.keys(geos)) { const m = new THREE.Mesh(geos[key], mat()); m.castShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}
const SKINS = [0xd9b79c, 0xcfae96, 0xb98a66, 0x9a6a47, 0x7a4f35, 0xe3c4a8];
const COATS = [0x2d2824, 0x5a3a28, 0x3f4a3a, 0x4a3f5a, 0x6b5a3a, 0x7a2f28, 0x2f3f5a, 0x8a7a5a, 0x4a4a48];
const PANTS = [0x3a3128, 0x2a2f3a, 0x4a3d2a, 0x23262c, 0x5a4a35];
const HATS = [0x1b1713, 0x4a3a28, 0x6b5a3a, 0x2a2a2a, null];
const HAIRS = [0x1a1210, 0x3a2418, 0x6b4a2a, 0x8a7a5a, 0xb0b0a8, 0x2a1a10];

export function makeLook(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  return { skin: pick(SKINS), coat: pick(COATS), pants: pick(PANTS), hat: pick(HATS), hair: pick(HAIRS), female: r() < 0.42, vest: r() < 0.3, h: 0.94 + r() * 0.12 };
}
const gcache = {};
// aspectos de los personajes del valle oscuro
export function makeFoeLook(kind, r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const base = makeLook(r);
  if (kind === 'cultist') return { ...base, female: r() < 0.4, hat: null, robe: pick([0x1d1416, 0x2a1214, 0x241a2a]), robeTrim: 0x8a1812, coat: 0x1d1416, hood: pick([0x1d1416, 0x2a1214]), mask: null, vest: false, h: 0.96 + r() * 0.08 };
  if (kind === 'priest') return { ...base, female: false, hat: null, robe: 0x6a1410, robeTrim: 0xd8b04a, coat: 0x6a1410, hood: 0x6a1410, mask: 0x1a1210, vest: false, h: 1.06 };
  if (kind === 'assassin') return { ...base, female: false, hat: null, coat: 0x161618, pants: 0x121214, hood: 0x161618, mask: 0x1c1c1e, vest: true, h: 1.0 + r() * 0.05 };
  if (kind === 'bandit') return { ...base, female: false, hat: pick([0x2a2218, 0x3a2e20, 0x1b1713]), coat: pick([0x5a3a28, 0x6b5a3a, 0x3a3a34]), vest: true, mask: null, h: 0.97 + r() * 0.1 };
  return base;
}
export function humanGeometry(look) {
  const ck = [look.skin, look.coat, look.pants, look.hat, look.hair, look.female, look.vest, look.robe, look.hood, look.mask, look.bound, look.apron].join('/');
  if (gcache[ck]) return gcache[ck];
  const k = 'p', b = new GB(), head = new GB(), arm = new GB(), leg = new GB();
  const { skin, coat, pants, hat, hair, female } = look;
  // tronco (origen en el suelo; la pelvis está a ~0.95 m)
  b.box(k, 0.46, 0.6, 0.26, 0, 1.22, 0, coat);
  b.box(k, 0.44, 0.34, 0.27, 0, 0.88, 0, female ? coat : pants);
  if (look.vest) b.box(k, 0.47, 0.5, 0.275, 0, 1.2, 0, 0x6b4a2a);
  if (female) { b.cone(k, 0.34, 0.62, 10, 0, 0.62, 0, coat); b.cyl(k, 0.18, 0.2, 0.06, 8, 0, 0.95, 0, 0x2a1a10); }
  else b.box(k, 0.46, 0.05, 0.27, 0, 0.99, 0, 0x3a2a1a);
  if (look.robe) { b.cone(k, 0.41, 1.02, 10, 0, 0.5, 0, look.robe); b.box(k, 0.1, 0.9, 0.02, 0, 0.55, 0.26, look.robeTrim || 0x7a1410); b.box(k, 0.5, 0.06, 0.3, 0, 1.02, 0, 0x2a1a10); }
  if (look.apron) { b.box(k, 0.4, 0.62, 0.02, 0, 0.98, 0.145, look.apron); b.box(k, 0.06, 0.3, 0.02, 0.12, 1.4, 0.14, look.apron); b.box(k, 0.06, 0.3, 0.02, -0.12, 1.4, 0.14, look.apron); }
  if (look.bound) { b.box(k, 0.5, 0.07, 0.32, 0, 1.12, 0, 0x7a6244); b.box(k, 0.5, 0.07, 0.32, 0, 1.3, 0, 0x7a6244); }
  b.box(k, 0.12, 0.1, 0.12, 0, 1.55, 0, skin);
  // cabeza (pivote en el cuello, y = 1.55)
  head.sphere(k, 0.125, 0, 0.17, 0, skin, { sy: 1.15, ws: 9, hs: 7 });
  head.sphere(k, 0.03, 0.11, 0.17, 0.0, skin, { ws: 4, hs: 3 }); head.sphere(k, 0.03, -0.11, 0.17, 0, skin, { ws: 4, hs: 3 });
  head.box(k, 0.05, 0.04, 0.03, 0, 0.16, 0.125, skin);
  head.box(k, 0.04, 0.02, 0.01, 0.045, 0.2, 0.12, 0x1a1210); head.box(k, 0.04, 0.02, 0.01, -0.045, 0.2, 0.12, 0x1a1210);
  if (female) { head.sphere(k, 0.135, 0, 0.2, -0.03, hair, { sy: 1.05, ws: 8, hs: 6 }); head.box(k, 0.22, 0.34, 0.08, 0, 0.0, -0.1, hair); }
  else if (!hat && !look.hood) head.sphere(k, 0.13, 0, 0.22, -0.01, hair, { sy: 0.7, ws: 8, hs: 5 });
  if (look.hood) {
    head.sphere(k, 0.165, 0, 0.19, -0.025, look.hood, { sy: 1.12, ws: 9, hs: 7 });
    head.cone(k, 0.15, 0.2, 8, 0, 0.36, -0.07, look.hood, { rx: -0.5 });
    head.box(k, 0.13, 0.15, 0.04, 0, 0.17, 0.115, 0x0b0808);
    if (look.mask) head.box(k, 0.16, 0.09, 0.05, 0, 0.1, 0.135, look.mask);
    head.box(k, 0.026, 0.016, 0.012, 0.035, 0.2, 0.142, 0xe6e0c8); head.box(k, 0.026, 0.016, 0.012, -0.035, 0.2, 0.142, 0xe6e0c8);
  }
  if (look.bound) head.box(k, 0.15, 0.045, 0.05, 0, 0.1, 0.12, 0xcfc7b0);
  if (hat) { head.cyl(k, 0.14, 0.15, 0.1, 10, 0, 0.3, 0, hat); head.cyl(k, 0.25, 0.25, 0.02, 12, 0, 0.25, 0, hat); }
  if (!female && !hat && !look.hood && look.skin) head.box(k, 0.14, 0.05, 0.03, 0, 0.09, 0.115, hair);
  // brazo (pivote en el hombro)
  arm.box(k, 0.11, 0.3, 0.12, 0, -0.16, 0, coat); arm.box(k, 0.09, 0.28, 0.1, 0, -0.45, 0, coat); arm.box(k, 0.08, 0.1, 0.06, 0, -0.64, 0, skin);
  // pierna (pivote en la cadera)
  leg.box(k, 0.17, 0.42, 0.18, 0, -0.22, 0, female ? skin : pants); leg.box(k, 0.15, 0.42, 0.16, 0, -0.62, 0, female ? skin : pants); leg.box(k, 0.17, 0.08, 0.28, 0, -0.88, 0.05, 0x17120e);
  const out = { body: b.build(), head: head.build(), arm: arm.build(), leg: leg.build() };
  gcache[ck] = out;
  return out;
}

// medidas del esqueleto (m)
const PELVIS_Y = 0.95, SH = [0.23, 0.55], NECK_Y = 0.62, HEAD_Y = 0.85, ARM_L = 0.7, LEG_L = 0.88;
const _d = new THREE.Vector3(), _o = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _qi = new THREE.Quaternion(), _fv = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0), _up = new THREE.Vector3(0, 1, 0);

export class Person {
  constructor(rec, W) {
    this.rec = rec; this.W = W; this.look = rec.look;
    const geo = humanoidGeo(this.look);
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.root.scale.setScalar(this.look.h);
    this.root.add(meshFrom(geo.body));
    this.head = meshFrom(geo.head); this.head.position.set(0, 1.55, 0); this.root.add(this.head);
    this.arms = []; this.legs = [];
    for (const sx of [-1, 1]) {
      const a = meshFrom(geo.arm); a.position.set(sx * 0.27, 1.5, 0); this.root.add(a); this.arms.push(a);
      const l = meshFrom(geo.leg); l.position.set(sx * 0.1, 0.9, 0); this.root.add(l); this.legs.push(l);
    }
    this.x = rec.x; this.z = rec.z; this.yaw = rec.yaw || 0; this.y = 0;
    this.hp = 60; this.dead = false; this.money = rec.money; this.robbed = false; this.looted = false; this.rd = null;
    this.mode = 'idle'; this.timer = 1 + Math.random() * 5; this.phase = Math.random() * 6; this.speed = 0; this.tx = this.x; this.tz = this.z;
    this.hands = 0; this.fleeT = 0; this.carried = false; this.onHorse = null; this.frozenPose = false;
    this.root.visible = false;
    this.place();
  }
  name() { if (this.vendor) return 'Armero'; if (this.captive) return 'Persona secuestrada'; return (this.look.female ? 'Vecina' : 'Vecino') + (this.rec.tag ? ' · ' + this.rec.tag : ''); }
  place() {
    this.y = this.W.groundAt(this.x, this.z);
    this.root.position.set(this.x, this.y + Math.abs(Math.sin(this.phase)) * 0.025 * Math.min(1, this.speed), this.z);
    this.root.rotation.set(0, this.yaw, 0);
  }
  update(dt, px, pz, armedLook) {
    if (this.dead) { this.updateDead(dt); return; }
    const W = this.W, rec = this.rec;
    const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
    this.fleeT = Math.max(0, this.fleeT - dt);
    // las manos arriba: si el jugador lo apunta de cerca con un arma, se rinde
    const wantHands = armedLook && d < 7 && !this.robbed && this.fleeT <= 0;
    this.hands = damp(this.hands, wantHands ? 1 : 0, wantHands ? 9 : 5, dt);
    let want = 0, turnTo = null;
    if (wantHands) { turnTo = Math.atan2(dx, dz); this.mode = 'hands'; }
    else if (this.fleeT > 0) {
      this.mode = 'flee'; turnTo = this.fleeYaw ?? this.yaw; want = 3.6;
    } else {
      if (this.mode === 'hands' || this.mode === 'flee') { this.mode = 'idle'; this.timer = 2; }
      this.timer -= dt;
      if (this.mode === 'walk') {
        const ex = this.tx - this.x, ez = this.tz - this.z, ed = Math.hypot(ex, ez);
        turnTo = Math.atan2(ex, ez); want = 1.25;
        if (ed < 0.6 || this.timer <= 0) { this.mode = 'idle'; this.timer = 3 + Math.random() * 8; }
      } else if (this.timer <= 0) {
        const a = Math.random() * 6.283, r = 3 + Math.random() * rec.rad;
        const nx = rec.hx + Math.cos(a) * r, nz = rec.hz + Math.sin(a) * r;
        if (W.groundAt(nx, nz) > 0.8 && !W.houseAt(nx, nz)) { this.tx = nx; this.tz = nz; this.mode = 'walk'; this.timer = 30; } else this.timer = 1;
      }
    }
    if (turnTo !== null) {
      let da = turnTo - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.yaw += Math.max(-1, Math.min(1, da * 4)) * dt * (this.mode === 'flee' ? 6 : 3);
    }
    const aligned = turnTo === null ? 1 : Math.max(0, Math.cos(turnTo - this.yaw));
    this.speed += (want * aligned - this.speed) * Math.min(1, dt * 5);
    if (this.speed > 0.05) {
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      if (W.groundAt(nx, nz) > 0.8) {
        const pos = { x: nx, z: nz };
        W.resolve(pos, 0.35);
        if (Math.hypot(pos.x - nx, pos.z - nz) > 0.06 && this.mode === 'walk') { this.mode = 'idle'; this.timer = 1.5; this.speed = 0; }
        this.x = pos.x; this.z = pos.z;
      } else { this.speed = 0; this.mode = 'idle'; this.timer = 1; }
    }
    this.animate(dt);
  }
  animate(dt) {
    this.phase += dt * this.speed * (this.mode === 'flee' ? 3.1 : 4.2);
    const sw = Math.min(1, this.speed / 1.4) * (this.mode === 'flee' ? 0.95 : 0.55);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + i * Math.PI) * sw; l.rotation.z = 0; });
    const raise = this.hands;
    this.arms.forEach((a, i) => {
      const side = i === 0 ? -1 : 1;
      const swing = -Math.sin(this.phase + i * Math.PI) * sw * 0.8 + Math.sin(performance.now() * 0.0013 + i) * 0.02;
      a.rotation.x = damp(a.rotation.x, swing * (1 - raise) + (-3.0) * raise, 14, dt);
      a.rotation.z = side * 0.12 * (1 - raise) + side * 0.35 * raise;
    });
    this.head.rotation.x = damp(this.head.rotation.x, -0.25 * this.hands, 6, dt);
    this.place();
  }
  // ---------------------------------------------------------------- daño y ragdoll
  hit(dmg, fx, fz) {
    if (this.dead) return false;
    this.hp -= dmg;
    if (this.hp <= 0) { this.die(fx, fz); return true; }
    this.fleeT = 14; this.fleeYaw = Math.atan2(this.x - fx, this.z - fz) + (Math.random() - 0.5) * 0.6; this.hands = 0;
    return false;
  }
  scare(fx, fz, secs) { if (this.dead || this.carried) return; this.fleeT = Math.max(this.fleeT, secs); this.fleeYaw = Math.atan2(this.x - fx, this.z - fz) + (Math.random() - 0.5) * 0.8; }
  die(fx, fz) {
    this.dead = true; this.mode = 'dead';
    this.startRagdoll(fx, fz, 1);
  }
  rdPoints() { return [[0, 0, 0, 0.12], [SH[0], SH[1], 0, 0.1], [-SH[0], SH[1], 0, 0.1]]; }
  startRagdoll(fx, fz, push) {
    this.root.updateMatrixWorld(true);
    const sc = this.look.h, L = (x, y, z) => this.root.localToWorld(new THREE.Vector3(x, y, z));
    const rd = this.rd = { P: [], Q: [], rad: [], frozen: false, t: 0, sleepT: 0, acc: 0, sc };
    const add = (v, r) => { rd.P.push(v); rd.Q.push(v.clone()); rd.rad.push(r); };
    add(L(0, PELVIS_Y, 0), 0.13 * sc); add(L(SH[0], PELVIS_Y + SH[1], 0), 0.1 * sc); add(L(-SH[0], PELVIS_Y + SH[1], 0), 0.1 * sc);
    add(L(0, PELVIS_Y + HEAD_Y, 0), 0.12 * sc);
    for (const sx of [-1, 1]) add(L(sx * SH[0], PELVIS_Y + SH[1] - ARM_L, 0), 0.05);
    for (const sx of [-1, 1]) add(L(sx * 0.1, PELVIS_Y - 0.05 - LEG_L, 0), 0.05);
    rd.d = [Math.hypot(SH[0], SH[1]) * sc, SH[0] * 2 * sc];
    let dx = this.x - (fx ?? this.x - Math.sin(this.yaw)), dz = this.z - (fz ?? this.z - Math.cos(this.yaw));
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const dt0 = 1 / 60, vx = dx * 2.6 * push + Math.sin(this.yaw) * this.speed * 0.7, vz = dz * 2.6 * push + Math.cos(this.yaw) * this.speed * 0.7, vy = push ? 1.6 : 0;
    const side = Math.random() < 0.5 ? -1 : 1;
    rd.P.forEach((p, i) => {
      const j = () => (Math.random() - 0.5) * 0.9 * push;
      const lat = i === 1 ? 1.2 * push * side : i === 2 ? -0.5 * push * side : 0;
      rd.Q[i].set(p.x - (vx - dz * lat + (i >= 3 ? j() : 0)) * dt0, p.y - (vy + (i >= 3 ? Math.random() * 0.6 * push : 0)) * dt0, p.z - (vz + dx * lat + (i >= 3 ? j() : 0)) * dt0);
    });
    this.speed = 0; this.hands = 0;
    this.applyRagdoll();
  }
  _frame() {
    const rd = this.rd, P0 = rd.P[0], R = rd.P[1], Lq = rd.P[2];
    const u = rd.u ||= new THREE.Vector3(), r = rd.r ||= new THREE.Vector3(), f = rd.f ||= new THREE.Vector3(), m = rd.m ||= new THREE.Vector3();
    m.addVectors(R, Lq).multiplyScalar(0.5); u.subVectors(m, P0).normalize();
    r.subVectors(R, Lq); r.addScaledVector(u, -r.dot(u)).normalize();
    f.crossVectors(r, u);
    return rd;
  }
  _pair(a, b, d) {
    const P = this.rd.P, pa = P[a], pb = P[b];
    const dx = pb.x - pa.x, dy = pb.y - pa.y, dz = pb.z - pa.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - d) / l * 0.5;
    pa.x += dx * k; pa.y += dy * k; pa.z += dz * k; pb.x -= dx * k; pb.y -= dy * k; pb.z -= dz * k;
  }
  _joint(rd, idx, rel, len, d0, cosMax) {
    const P = rd.P, sc = rd.sc;
    _o.set(0, 0, 0).addScaledVector(rd.r, rel[0] * sc).addScaledVector(rd.u, rel[1] * sc).addScaledVector(rd.f, rel[2] * sc).add(rd.P[0]);
    const p = P[idx]; _d.subVectors(p, _o);
    const l = _d.length() || 1e-6; _d.multiplyScalar(1 / l);
    let lx = _d.dot(rd.r), ly = _d.dot(rd.u), lz = _d.dot(rd.f);
    const dt2 = lx * d0.x + ly * d0.y + lz * d0.z;
    if (dt2 < cosMax) {
      const px = lx - d0.x * dt2, py = ly - d0.y * dt2, pz = lz - d0.z * dt2, pl = Math.hypot(px, py, pz) || 1e-6, sn = Math.sqrt(1 - cosMax * cosMax);
      lx = d0.x * cosMax + px / pl * sn; ly = d0.y * cosMax + py / pl * sn; lz = d0.z * cosMax + pz / pl * sn;
      _d.set(0, 0, 0).addScaledVector(rd.r, lx).addScaledVector(rd.u, ly).addScaledVector(rd.f, lz);
    }
    p.copy(_o).addScaledVector(_d, len * sc);
  }
  _limbs() {
    const rd = this._frame();
    // el origen de las articulaciones se mide desde la pelvis
    this._joint(rd, 3, [0, NECK_Y, 0], HEAD_Y - NECK_Y + 0.0001, _up, 0.0);
    this._joint(rd, 4, [-SH[0], SH[1], 0], ARM_L, _down, -0.55);
    this._joint(rd, 5, [SH[0], SH[1], 0], ARM_L, _down, -0.55);
    this._joint(rd, 6, [-0.1, -0.05, 0], LEG_L, _down, 0.1);
    this._joint(rd, 7, [0.1, -0.05, 0], LEG_L, _down, 0.1);
  }
  stepRagdoll(dt) {
    const rd = this.rd, W = this.W, P = rd.P, Qp = rd.Q, n = P.length, step = 1 / 60;
    rd.acc += dt;
    while (rd.acc >= step && !rd.frozen) {
      rd.acc -= step; rd.t += step;
      let e = 0;
      for (let i = 0; i < n; i++) {
        const p = P[i], q = Qp[i];
        const vx = (p.x - q.x) * 0.99, vy = (p.y - q.y) * 0.99, vz = (p.z - q.z) * 0.99;
        q.copy(p); p.x += vx; p.y += vy - 9.8 * step * step; p.z += vz;
        if (i < 3) e += vx * vx + vy * vy + vz * vz;
      }
      for (let it = 0; it < 6; it++) {
        this._pair(0, 1, rd.d[0]); this._pair(0, 2, rd.d[0]); this._pair(1, 2, rd.d[1]);
        this._limbs();
        for (let i = 0; i < n; i++) {
          const p = P[i], q = Qp[i], gy = W.groundAt(p.x, p.z) + rd.rad[i];
          if (p.y < gy) { p.y = gy; const k = i < 3 ? 0.5 : 0.35; q.x = p.x - (p.x - q.x) * k; q.z = p.z - (p.z - q.z) * k; q.y = p.y; }
        }
      }
      rd.sleepT = e / 3 < 0.0000045 ? rd.sleepT + step : 0;
      if (rd.sleepT > 0.6 || rd.t > 7) rd.frozen = true;
    }
    this.applyRagdoll();
  }
  updateDead(dt) {
    if (this.carried || this.onHorse || !this.rd || this.rd.frozen) return;
    this.stepRagdoll(Math.min(dt, 0.05));
  }
  applyRagdoll() {
    const rd = this._frame(), sc = rd.sc, P = rd.P;
    _m4.makeBasis(rd.r, rd.u, rd.f);
    this.root.quaternion.setFromRotationMatrix(_m4);
    _o.set(0, PELVIS_Y * sc, 0).applyQuaternion(this.root.quaternion);
    this.root.position.copy(rd.P[0]).sub(_o);
    this.x = rd.P[0].x; this.z = rd.P[0].z; this.y = rd.P[0].y;
    const inv = _qi.copy(this.root.quaternion).invert();
    const jp = (rel) => _o.set(0, 0, 0).addScaledVector(rd.r, rel[0] * sc).addScaledVector(rd.u, rel[1] * sc).addScaledVector(rd.f, rel[2] * sc).add(P[0]);
    const lim = (idx, rel, d0, obj) => { jp(rel); _fv.subVectors(P[idx], _o).applyQuaternion(inv).normalize(); obj.quaternion.setFromUnitVectors(d0, _fv); };
    lim(3, [0, NECK_Y, 0], _up, this.head);
    lim(4, [-SH[0], SH[1], 0], _down, this.arms[0]); lim(5, [SH[0], SH[1], 0], _down, this.arms[1]);
    lim(6, [-0.1, -0.05, 0], _down, this.legs[0]); lim(7, [0.1, -0.05, 0], _down, this.legs[1]);
    this.root.updateMatrixWorld(true);
  }
  // Rayo contra el cuerpo (cápsula aproximada con tres esferas) y la cabeza. -> { t, head } o null
  rayHit(o, d, maxT) {
    if (this.dead || this.carried || !this.root.visible) return null;
    const sc = this.look.h;
    let best = null;
    const test = (cy, r, head) => {
      const cx = this.x - o.x, cyy = this.y + cy * sc - o.y, cz = this.z - o.z;
      const t0 = cx * d.x + cyy * d.y + cz * d.z;
      if (t0 < 0 || t0 > maxT + r) return;
      const q2 = cx * cx + cyy * cyy + cz * cz - t0 * t0;
      if (q2 > r * r) return;
      const t = t0 - Math.sqrt(r * r - q2);
      if (!best || t < best.t) best = { t: Math.max(0, t), head };
    };
    test(1.72, 0.14 * sc, true); test(1.3, 0.3 * sc, false); test(0.85, 0.3 * sc, false); test(0.4, 0.22 * sc, false);
    return best;
  }
  // maniatado y sentado en el suelo (secuestrados)
  captivePose(dt) {
    this.place();
    const k = this.look.h;
    this.root.position.y -= 0.74 * k;
    this.legs.forEach((l, i) => { l.rotation.set(-1.42, 0, (i ? 1 : -1) * 0.14); });
    this.arms.forEach((a, i) => { a.rotation.set(0.7, 0, (i ? 1 : -1) * 0.1); });
    this.head.rotation.x = damp(this.head.rotation.x, 0.42 + Math.sin(performance.now() * 0.0011) * 0.04, 3, dt || 0.016);
    this.head.rotation.y = Math.sin(performance.now() * 0.0004 + this.phase) * 0.35;
  }
  // le saca las ataduras (cambia las mallas por las del aspecto sin cuerdas)
  unbind() {
    this.look = { ...this.look, bound: false };
    const geo = humanoidGeo(this.look);
    const swap = (g, geos) => { const ks = Object.keys(geos); g.children.forEach((m, i) => { if (ks[i]) m.geometry = geos[ks[i]]; }); };
    swap(this.root.children[0], geo.body); swap(this.head, geo.head); this.arms.forEach((a) => swap(a, geo.arm)); this.legs.forEach((l) => swap(l, geo.leg));
  }
  // el vendedor: quieto detrás del mostrador, te mira y levanta las manos si lo apuntás
  standUpdate(dt, px, pz, armedLook) {
    if (this.dead) { this.updateDead(dt); return; }
    const dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz);
    const want = armedLook && d < 8 && !this.robbed;
    this.hands = damp(this.hands, want ? 1 : 0, want ? 9 : 5, dt);
    const ty = d < 9 ? Math.atan2(dx, dz) : (this.rec.yaw || 0);
    let da = ty - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += Math.max(-1, Math.min(1, da * 3)) * dt * 2.4;
    this.speed = 0; this.mode = want ? 'hands' : 'idle';
    this.animate(dt);
  }
  // postura inerte colgando (para cargarlo)
  limp() {
    this.arms.forEach((a, i) => { a.rotation.set(0.25, 0, (i ? 1 : -1) * 0.12); a.quaternion.setFromEuler(a.rotation); });
    this.legs.forEach((l, i) => { l.rotation.set(-0.1, 0, (i ? 1 : -1) * 0.06); l.quaternion.setFromEuler(l.rotation); });
    this.head.rotation.set(0.7, 0, 0); this.head.quaternion.setFromEuler(this.head.rotation);
  }
}
function humanoidGeo(look) { return humanGeometry(look); }


// ------------------------------------------------------------------ enemigos: sectarios, asesinos y bandidos
const SOLID_STEP = 2.5;
export class Foe extends Person {
  constructor(rec, W, ai) {
    super(rec, W);
    this.foe = true; this.kind = rec.kind; this.ai = ai;
    this.hp = rec.hp || 70; this.aggro = !!rec.aggro; this.atkT = 0.4; this.swing = 0; this.stagger = 0; this.shotT = 1 + Math.random() * 1.5;
    this.money = rec.money;
    if (rec.kind === 'cultist' || rec.kind === 'priest') { this.hands = 0; this.chant = true; }
    // arma en la mano derecha (apunta hacia abajo; al levantar el brazo apunta al frente)
    const gun = rec.kind === 'bandit';
    const wm = new THREE.MeshStandardMaterial({ color: gun ? 0x2a2a2e : 0xb9bdc2, roughness: 0.5, metalness: 0.7 });
    const w = new THREE.Group();
    if (gun) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.05), wm); bar.position.set(0, -0.76, 0.0); w.add(bar);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.06), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 })); grip.position.set(0, -0.67, -0.07); grip.rotation.x = -0.4; w.add(grip);
    } else {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.012), wm); bl.position.set(0, -0.82, 0.0); w.add(bl);
      const hd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.04), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.9 })); hd.position.set(0, -0.68, 0); w.add(hd);
    }
    w.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    this.arms[1].add(w); this.weaponMesh = w;
  }
  name() { return { cultist: 'Sectario', priest: 'Sumo sacerdote', assassin: 'Asesino', bandit: 'Bandido' }[this.kind] || 'Desconocido'; }
  provoke() { if (this.aggro || this.dead) return; this.aggro = true; if (this.ai.alert) this.ai.alert(this); }
  scare() {}
  hit(dmg, fx, fz) {
    if (this.dead) return false;
    this.hp -= dmg;
    if (this.hp <= 0) { this.die(fx, fz); return true; }
    this.provoke(); this.stagger = 0.28; this.speed *= 0.2;
    return false;
  }
  update(dt) {
    if (this.dead) { this.updateDead(dt); return; }
    const W = this.W, rec = this.rec, pl = this.ai.player();
    const dx = pl.x - this.x, dz = pl.z - this.z, d = Math.hypot(dx, dz) + 1e-6;
    this.atkT = Math.max(0, this.atkT - dt); this.swing = Math.max(0, this.swing - dt * 2.6); this.stagger = Math.max(0, this.stagger - dt);
    if (pl.dead && this.aggro) { this.aggro = false; this.timer = 4; }
    if (!this.aggro && !pl.dead) {
      const det = (rec.detect || 14) * pl.stealth;
      if (d < det && (d < 5 || this.ai.los(this, pl))) this.provoke();
    }
    let want = 0, turnTo = null, handsT = 0;
    if (this.stagger > 0) { want = 0; }
    else if (this.aggro) {
      turnTo = Math.atan2(dx, dz);
      if (this.kind === 'bandit') {
        want = d > 22 ? 2.8 : d < 8 ? -1.6 : 0;
        this.shotT -= dt;
        if (this.shotT <= 0 && d < 60 && this.ai.los(this, pl)) { this.shotT = 1.5 + Math.random() * 1.3; this.swing = 1; this.ai.shoot(this, d); }
      } else {
        const stalkF = this.kind === 'assassin' && d > 7 && pl.facing(this.x, this.z) > 0.84;
        want = stalkF ? 0 : d > 8 ? (this.kind === 'assassin' ? 3.2 : 3.4) : 5.6;
        if (d < 1.75) {
          want = 0;
          if (this.atkT <= 0) { this.atkT = 0.95; this.swing = 1; this.ai.hurtPlayer(rec.dmg || 14, this); }
        }
      }
    } else if (this.chant) {
      const cx = rec.cx ?? this.x, cz = rec.cz ?? this.z;
      turnTo = Math.atan2(cx - this.x, cz - this.z); handsT = 1;
    } else {
      this.timer -= dt;
      if (this.mode === 'walk') {
        const ex = this.tx - this.x, ez = this.tz - this.z, ed = Math.hypot(ex, ez);
        turnTo = Math.atan2(ex, ez); want = 1.1;
        if (ed < 0.6 || this.timer <= 0) { this.mode = 'idle'; this.timer = 4 + Math.random() * 8; }
      } else if (this.timer <= 0) {
        const a = Math.random() * 6.283, r = 1.5 + Math.random() * (rec.rad || 6);
        const nx = rec.hx + Math.cos(a) * r, nz = rec.hz + Math.sin(a) * r;
        if (W.groundAt(nx, nz) > 0.8 && !W.houseAt(nx, nz)) { this.tx = nx; this.tz = nz; this.mode = 'walk'; this.timer = 20; } else this.timer = 1;
      }
    }
    this.hands = damp(this.hands, handsT, 4, dt);
    if (turnTo !== null) {
      let da = turnTo - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      this.yaw += Math.max(-1, Math.min(1, da * 4)) * dt * (this.aggro ? 5 : 2.6);
    }
    const aligned = turnTo === null ? 1 : Math.max(0, Math.cos(turnTo - this.yaw));
    this.speed += (want * (want < 0 ? 1 : aligned) - this.speed) * Math.min(1, dt * 5);
    if (Math.abs(this.speed) > 0.05) {
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      if (W.groundAt(nx, nz) > 0.8) {
        const pos = { x: nx, z: nz };
        W.resolve(pos, 0.38);
        if (Math.hypot(pos.x - nx, pos.z - nz) > 0.06 && this.mode === 'walk') { this.mode = 'idle'; this.timer = 1.5; this.speed = 0; }
        this.x = pos.x; this.z = pos.z;
      } else { this.speed = 0; if (this.mode === 'walk') { this.mode = 'idle'; this.timer = 1; } }
    }
    this.animate(dt);
  }
  animate(dt) {
    const sp = Math.abs(this.speed);
    this.phase += dt * sp * (sp > 4 ? 3.0 : 4.2);
    const sw = Math.min(1, sp / 1.4) * (sp > 4 ? 0.95 : 0.55);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + i * Math.PI) * sw; l.rotation.z = 0; });
    const raise = this.hands, t = performance.now() * 0.001;
    this.arms.forEach((a, i) => {
      const side = i === 0 ? -1 : 1;
      let tx = -Math.sin(this.phase + i * Math.PI) * sw * 0.8 * (1 - raise) + (-2.7 + Math.sin(t * 1.6 + i) * 0.12) * raise;
      let tz = side * 0.12 * (1 - raise) + side * 0.5 * raise;
      if (this.aggro && this.dead === false) {
        if (this.kind === 'bandit' && i === 1) { tx = -1.5 + this.swing * 0.12; tz = 0; }
        else if (this.kind !== 'bandit' && i === 1) { tx = -0.5 - (this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) * 2.0 : 0) - 0.4; tz = 0; }
        else if (this.kind === 'bandit' && i === 0) { tx = -1.1; tz = -0.3; }
      }
      a.rotation.x = damp(a.rotation.x, tx, 16, dt); a.rotation.z = damp(a.rotation.z, tz, 12, dt);
    });
    this.head.rotation.x = damp(this.head.rotation.x, this.chant && !this.aggro ? -0.3 + Math.sin(t * 0.9) * 0.08 : 0, 6, dt);
    this.place();
  }
}
