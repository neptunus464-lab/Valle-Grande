// Cuerpo en primera persona: esqueleto procedural con IK de piernas y brazos
// Animaciones: reposo, caminar, correr, agacharse, caminar agachado, tirarse al piso (zambullida), reptar, saltar
import * as THREE from 'three';
import { clamp, lerp, damp, smoothstep } from './util.js';

export const DIM = { thigh: 0.43, shin: 0.43, ankle: 0.08, upper: 0.34, fore: 0.31, hipH: 0.92, hipX: 0.095, shX: 0.21, shY: 0.26 };

const DOWN = new THREE.Vector3(0, -1, 0);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _qd = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _e = new THREE.Euler();

// IK de dos huesos en el espacio del padre de "upper". Devuelve (en qOut) la orientación del hueso inferior en ese espacio
const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3(), _s3 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _s5 = new THREE.Vector3();
function solveTwoBone(upper, lower, S, T, pole, l1, l2, qOut) {
  const d = _s1.copy(T).sub(S);
  let dist = d.length();
  if (dist < 1e-5) { d.set(0, -1, 0); dist = 1e-5; } else d.divideScalar(dist);
  const maxR = l1 + l2 - 1e-3, minR = Math.abs(l1 - l2) + 1e-3;
  const dc = clamp(dist, minR, maxR);
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const hgt = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const pv = _s2.copy(pole);
  pv.addScaledVector(d, -pv.dot(d));
  if (pv.lengthSq() < 1e-6) pv.set(1, 0, 0).addScaledVector(d, -d.x);
  pv.normalize();
  const E = _s3.copy(S).addScaledVector(d, a).addScaledVector(pv, hgt);
  const Tc = _s4.copy(S).addScaledVector(d, dc);
  const u = _s5.copy(E).sub(S).normalize();
  upper.quaternion.setFromUnitVectors(DOWN, u);
  const w = _s2.copy(Tc).sub(E).normalize();
  qOut.setFromUnitVectors(DOWN, w);
  lower.quaternion.copy(upper.quaternion).invert().multiply(qOut);
}

export class Body {
  constructor() {
    const mk = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    this.mat = { skin: mk(0xc99a76, 0.65), shirt: mk(0x56613f, 0.95), pants: mk(0x3a4256, 0.9), boots: mk(0x2b2119, 0.7), belt: mk(0x1b1b1b, 0.6), cuff: mk(0x46502f, 0.95) };
    this.mat.hidden = mk(0xc99a76, 0.65);
    this.mat.hidden.colorWrite = false; this.mat.hidden.depthWrite = false;

    this.root = new THREE.Group();
    const pelvis = this.pelvis = new THREE.Group();
    this.root.add(pelvis);
    const part = (parent, geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      parent.add(m); return m;
    };
    // cadera y torso
    part(pelvis, new THREE.BoxGeometry(0.34, 0.2, 0.21), this.mat.pants, 0, 0, 0);
    part(pelvis, new THREE.BoxGeometry(0.35, 0.05, 0.22), this.mat.belt, 0, 0.1, 0);
    const spine = this.spine = new THREE.Group(); spine.position.set(0, 0.1, 0); pelvis.add(spine);
    part(spine, new THREE.BoxGeometry(0.33, 0.28, 0.2), this.mat.shirt, 0, 0.12, 0);
    const chest = this.chest = new THREE.Group(); chest.position.set(0, 0.24, 0); spine.add(chest);
    part(chest, new THREE.BoxGeometry(0.4, 0.32, 0.23), this.mat.shirt, 0, 0.14, 0);
    part(chest, new THREE.BoxGeometry(0.44, 0.07, 0.2), this.mat.shirt, 0, 0.29, 0);
    const neck = this.neck = new THREE.Group(); neck.position.set(0, 0.3, 0); chest.add(neck);
    part(neck, new THREE.CylinderGeometry(0.048, 0.055, 0.12, 8), this.mat.skin, 0, 0.04, 0);
    part(neck, new THREE.BoxGeometry(0.15, 0.04, 0.13), this.mat.shirt, 0, -0.01, 0.01);
    const head = this.head = new THREE.Group(); head.position.set(0, 0.1, 0); neck.add(head);
    part(head, new THREE.SphereGeometry(0.105, 12, 10), this.mat.hidden, 0, 0.08, 0.0);
    // piernas
    const hip = (side) => {
      const thigh = new THREE.Group(); thigh.position.set(side * DIM.hipX, -0.02, 0); pelvis.add(thigh);
      part(thigh, new THREE.CapsuleGeometry(0.085, DIM.thigh - 0.17, 3, 8), this.mat.pants, 0, -DIM.thigh / 2, 0);
      const shin = new THREE.Group(); shin.position.set(0, -DIM.thigh, 0); thigh.add(shin);
      part(shin, new THREE.CapsuleGeometry(0.065, DIM.shin - 0.13, 3, 8), this.mat.pants, 0, -DIM.shin / 2, 0);
      const foot = new THREE.Group(); foot.position.set(0, -DIM.shin, 0); shin.add(foot);
      part(foot, new THREE.BoxGeometry(0.105, 0.09, 0.28), this.mat.boots, 0, -0.04, -0.07);
      part(foot, new THREE.BoxGeometry(0.11, 0.04, 0.29), this.mat.belt, 0, -0.085, -0.07);
      part(foot, new THREE.BoxGeometry(0.1, 0.14, 0.1), this.mat.boots, 0, 0.03, 0.03);
      return { thigh, shin, foot };
    };
    this.legL = hip(-1); this.legR = hip(1);
    // brazos
    const arm = (side) => {
      const upper = new THREE.Group(); upper.position.set(side * DIM.shX, DIM.shY, 0); chest.add(upper);
      part(upper, new THREE.SphereGeometry(0.065, 8, 6), this.mat.shirt, 0, 0, 0);
      part(upper, new THREE.CapsuleGeometry(0.05, DIM.upper - 0.1, 3, 8), this.mat.shirt, 0, -DIM.upper / 2, 0);
      const fore = new THREE.Group(); fore.position.set(0, -DIM.upper, 0); upper.add(fore);
      // manga arremangada: la tela llega hasta la mitad del antebrazo y el resto es piel con vello y tendones
      const sl = DIM.fore * 0.5;
      part(fore, new THREE.CapsuleGeometry(0.044, sl - 0.06, 3, 10), this.mat.shirt, 0, -sl / 2 + 0.02, 0);
      const roll = part(fore, new THREE.TorusGeometry(0.046, 0.012, 6, 14), this.mat.cuff, 0, -sl + 0.015, 0); roll.rotation.x = Math.PI / 2;
      const bare = DIM.fore - sl - 0.02;
      const sk = part(fore, new THREE.CapsuleGeometry(0.034, bare - 0.05, 3, 10), this.mat.skin, 0, -sl - bare / 2 + 0.01, 0); sk.scale.set(1, 1, 0.9);
      part(fore, new THREE.CylinderGeometry(0.03, 0.026, 0.04, 8), this.mat.skin, 0, -DIM.fore + 0.025, 0);
      const hand = new THREE.Group(); hand.position.set(0, -DIM.fore, 0); fore.add(hand);
      const inw = -side;
      // palma y dorso de la mano (elipsoides), nudillos, dedos de dos falanges y pulgar
      const palm = part(hand, new THREE.SphereGeometry(0.04, 10, 8), this.mat.skin, 0, -0.05, 0); palm.scale.set(0.8, 1.05, 1.1);
      const back = part(hand, new THREE.SphereGeometry(0.036, 8, 6), this.mat.skin, inw * -0.008, -0.045, 0); back.scale.set(0.7, 1, 1.15);
      for (let i = 0; i < 4; i++) {
        const z = -0.034 + i * 0.023, len = i === 0 ? 0.9 : i === 3 ? 0.8 : 1;
        part(hand, new THREE.SphereGeometry(0.0125, 6, 5), this.mat.skin, inw * 0.026, -0.082, z);
        const f1 = part(hand, new THREE.CapsuleGeometry(0.0115, 0.026 * len, 3, 6), this.mat.skin, inw * 0.047, -0.092, z); f1.rotation.z = inw * -0.45;
        const f2 = part(hand, new THREE.CapsuleGeometry(0.0105, 0.022 * len, 3, 6), this.mat.skin, inw * 0.056, -0.112, z); f2.rotation.z = inw * -1.1;
      }
      const th = part(hand, new THREE.CapsuleGeometry(0.0135, 0.032, 3, 6), this.mat.skin, inw * 0.026, -0.05, -0.05); th.rotation.set(0.5, 0, inw * -0.5);
      part(hand, new THREE.SphereGeometry(0.014, 6, 5), this.mat.skin, inw * 0.036, -0.07, -0.066);
      return { upper, fore, hand };
    };
    this.armL = arm(-1); this.armR = arm(1);

    // estado de animación
    this.crouchT = 0; this.proneT = 0; this.runK = 0; this.moveAmt = 0; this.phase = 0; this.airT = 0; this.weaponK = 0; this.wk = [0, 0]; this.lastP = [new THREE.Vector3(), new THREE.Vector3()]; this.lastQ = [new THREE.Quaternion(), new THREE.Quaternion()];
    this.land = 0; this.time = 0; this.dirX = 0; this.dirZ = -1; this.sprintArm = 0;
    this.freeT = [new THREE.Vector3(), new THREE.Vector3()];
    this.eye = new THREE.Vector3();
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  }

  onLand(speed) { this.land = clamp(speed / 9, 0.2, 1); }

  // in: {yaw, pitch, vx, vz, grounded, stance:'stand'|'crouch'|'prone', sprint, dive(0..1 o -1), aim}
  updatePose(dt, inp) {
    this.time += dt;
    const { pelvis, spine, chest, neck, head } = this;
    const sy = Math.sin(inp.yaw), cy = Math.cos(inp.yaw);
    const lx = inp.vx * cy - inp.vz * sy, lz = inp.vx * sy + inp.vz * cy; // velocidad en ejes del cuerpo (+z = atrás)
    const sp = Math.hypot(inp.vx, inp.vz);
    const diving = inp.dive >= 0;

    this.crouchT = damp(this.crouchT, inp.stance === 'crouch' ? 1 : 0, 9, dt);
    this.proneT = damp(this.proneT, inp.stance === 'prone' ? 1 : 0, diving ? 16 : 7, dt);
    this.airT = damp(this.airT, inp.grounded ? 0 : 1, inp.grounded ? 12 : 16, dt);
    const moving = sp > 0.2 && inp.grounded;
    this.moveAmt = damp(this.moveAmt, moving ? 1 : 0, moving ? 10 : 7, dt);
    this.runK = damp(this.runK, smoothstep(3.6, 6.0, sp) * (inp.stance === 'stand' ? 1 : 0), 7, dt);
    this.land = damp(this.land, 0, 6, dt);
    if (moving) { this.dirX = damp(this.dirX, lx / sp, 14, dt); this.dirZ = damp(this.dirZ, lz / sp, 14, dt); const l = Math.hypot(this.dirX, this.dirZ) || 1; this.dirX /= l; this.dirZ /= l; }
    const f = lerp(1.5, 2.95, clamp((sp - 1) / 5.8, 0, 1)) * lerp(1, 0.8, this.crouchT) * lerp(1, 0.72, this.proneT);
    if (moving) this.phase += f * Math.PI * 2 * dt;
    const crouchT = this.crouchT, proneT = this.proneT, runK = this.runK, mv = this.moveAmt, air = this.airT;
    const hop = diving ? Math.sin(Math.PI * clamp(inp.dive, 0, 1)) * 0.55 : 0;

    // ---- pelvis
    const bob = 0.03 * runK * mv * Math.cos(this.phase * 2) + 0.012 * (1 - runK) * mv * Math.cos(this.phase * 2);
    let pY = DIM.hipH - 0.47 * crouchT + bob - 0.09 * this.land;
    pY = lerp(pY, 0.17, proneT) + hop + air * 0.04;
    const pZ = 0.13 * crouchT + 0.52 * proneT;
    pelvis.position.set(0, pY, pZ);
    pelvis.rotation.set(-Math.PI / 2 * proneT + 0.1 * air * (1 - proneT), 0, -0.05 * lx / 6 * (1 - proneT), 'XYZ');

    // ---- columna y cabeza: la suma de inclinaciones en X iguala la mirada
    const pit = clamp(inp.pitch, -1.25, 1.2);
    const leanSp = -0.13 * runK - 0.32 * crouchT + 0.58 * proneT;
    spine.rotation.set(leanSp + 0.25 * pit + 0.012 * Math.sin(this.time * 1.7), Math.sin(this.phase) * 0.07 * runK * mv, 0);
    chest.rotation.set(0.2 * pit, 0, 0);
    neck.rotation.set(0.15 * pit, 0, 0);
    head.rotation.set(pit - (pelvis.rotation.x + spine.rotation.x + chest.rotation.x + neck.rotation.x), 0, 0);

    // ---- piernas (IK)
    const ankleH = DIM.ankle;
    for (const side of [-1, 1]) {
      const leg = side < 0 ? this.legL : this.legR;
      const ph = this.phase + (side > 0 ? Math.PI : 0);
      const cs = Math.cos(ph), sn = Math.sin(ph);
      const S = lerp(0.27, 0.5, runK) * lerp(1, 0.55, crouchT) * mv;
      const fwd = S * cs;
      const lift = lerp(0.1, 0.27, runK) * lerp(1, 0.55, crouchT) * Math.max(0, -sn) * mv;
      const tgt = _v1.set(side * DIM.hipX + this.dirX * fwd, -pY + ankleH + lift + 0.28 * air, this.dirZ * fwd - 0.14 * crouchT - 0.18 * air);
      // pose boca abajo: pierna estirada hacia atrás, alternando una rodilla flexionada al reptar
      const alt = 0.5 + 0.5 * sn, crawl = Math.min(1, mv + (inp.dive >= 0 ? 0 : 0));
      const pr = _v2.set(side * (0.1 + 0.07 * alt * crawl), -0.8 + 0.3 * alt * crawl, -0.05 * alt * crawl);
      tgt.lerp(pr, proneT);
      const S0 = _v3.set(side * DIM.hipX, -0.02, 0);
      const pole = _v4.set(side * 0.25, 0.1 * proneT, -1).normalize();
      solveTwoBone(leg.thigh, leg.shin, S0, tgt, pole, DIM.thigh, DIM.shin, _qa);
      // pie: plano respecto al suelo, con despegue de la punta
      const toe = -0.5 * clamp(lift / 0.2, 0, 1) + 0.15 * Math.max(0, cs) * mv - 0.5 * proneT + 0.4 * air;
      _qb.setFromEuler(_e.set(toe, 0, 0));
      leg.foot.quaternion.copy(_qa).invert().multiply(_qb);
    }

    // ---- objetivos de manos libres (espacio del torso)
    const walkK = clamp(mv * (1 - runK), 0, 1);
    for (const side of [-1, 1]) {
      const ph = this.phase + (side > 0 ? 0 : Math.PI);
      const sw = Math.cos(ph);
      const T = this.freeT[side < 0 ? 0 : 1];
      const Sx = side * DIM.shX, Sy = DIM.shY;
      // reposo / caminar
      const hang = _v1.set(Sx + side * 0.07, Sy - 0.5 + 0.02 * Math.sin(this.time * 1.7 + side), -0.04 - 0.2 * sw * walkK);
      // correr: antebrazos flexionados en ángulo recto
      const run = _v2.set(Sx + side * 0.06 - side * 0.02, Sy - 0.02 + 0.08 * Math.max(0, sw), -0.5 - 0.15 * sw);
      const w = clamp(runK, 0, 1);
      T.copy(hang).lerp(run, w);
      // agachado: manos adelante, a la altura del pecho
      const cr = _v3.set(Sx + side * 0.05, Sy - 0.05, -0.5 - 0.06 * sw * mv);
      T.lerp(cr, crouchT * 0.6);
      // boca abajo: brazos hacia adelante apoyados
      const pr = _v4.set(Sx + side * 0.1, Sy + 0.42 + 0.14 * sw * mv, -0.55);
      T.lerp(pr, proneT);
    }
  }

  // targets: null o {R, L, qR, qL} (posición de la muñeca y orientación de la mano en el mundo). Cada mano es opcional.
  solveArms(dt, targets) {
    this.root.updateMatrixWorld(true);
    for (const side of [-1, 1]) {
      const i = side < 0 ? 0 : 1;
      const arm = side < 0 ? this.armL : this.armR;
      const wt = targets ? (side < 0 ? targets.L : targets.R) : null;
      const wq = wt ? (side < 0 ? targets.qL : targets.qR) : null;
      this.wk[i] = damp(this.wk[i], wt ? 1 : 0, wt ? 14 : 9, dt);
      const wk = this.wk[i];
      const T = _v1.copy(this.freeT[i]);
      if (wt) { this.lastP[i].copy(wt); this.chest.worldToLocal(this.lastP[i]); if (wq) this.lastQ[i].copy(wq); }
      if (wk > 0.001) T.lerp(this.lastP[i], wk);
      const S = _v3.set(side * DIM.shX, DIM.shY, 0);
      const pole = _v4.set(side * lerp(0.6, 0.8, wk), lerp(-0.1, -0.7, wk), lerp(0.8, 0.4, wk) + 0.5 * this.proneT).normalize();
      solveTwoBone(arm.upper, arm.fore, S, T, pole, DIM.upper, DIM.fore, _qc);
      if (wk > 0.001) {
        this.chest.getWorldQuaternion(_qd);
        _qd.multiply(_qc).invert().multiply(this.lastQ[i]);
        arm.hand.quaternion.identity().slerp(_qd, wk);
      } else arm.hand.quaternion.identity();
    }
    this.weaponK = Math.max(this.wk[0], this.wk[1]);
  }

  // actualiza matrices y devuelve posición de los ojos
  computeEye() {
    this.root.updateMatrixWorld(true);
    this.head.localToWorld(this.eye.set(0, 0.1, -0.085));
    return this.eye;
  }
}
