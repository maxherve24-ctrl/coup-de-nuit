// ===============================================================
//  IA : habitants, gardes, policiers, caméras de sécurité, cailloux
// ===============================================================
import * as THREE from 'three';
import { CALL_TIME, STUN_BAT, SLEEP_TAZER, TIED_TIME, NOISE } from './config.js';
import { resolveCircle, sightBlocked, angleDiff } from './utils.js';
import { bgeo, mats, openDoor } from './world.js';

// ---------- Icônes au-dessus des têtes ----------
const iconCache = {};
export function iconTexture(txt, color = '#fff', bg = 'rgba(0,0,0,0.55)') {
  const key = txt + color + bg;
  if (iconCache[key]) return iconCache[key];
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 46px sans-serif';
  const w = Math.min(250, g.measureText(txt).width + 30);
  g.fillStyle = bg;
  g.beginPath(); g.roundRect((256 - w) / 2, 12, w, 70, 20); g.fill();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, 128, 48);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  iconCache[key] = t;
  return t;
}

export function makeLabel(txt, color, bg) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(txt, color, bg), depthTest: false, transparent: true }));
  s.scale.set(1.4, 0.52, 1);
  s.renderOrder = 10;
  return s;
}

const SHIRTS = [0x7a3e3e, 0x3e5f7a, 0x5e7a3e, 0x7a6a3e, 0x5a3e7a, 0x3e7a72];
const SKIN = [0xe0b48f, 0xc58c63, 0x8d5a3b, 0xf1c9a5];

function personMesh(type) {
  const m = mats();
  const g = new THREE.Group();
  let shirt, pants, cap = null;
  if (type === 'police') { shirt = new THREE.MeshLambertMaterial({ color: 0x1d2c5a }); pants = m.police; cap = new THREE.MeshLambertMaterial({ color: 0x111a33 }); }
  else if (type === 'guard') { shirt = new THREE.MeshLambertMaterial({ color: 0x222222 }); pants = m.black; cap = new THREE.MeshLambertMaterial({ color: 0x111111 }); }
  else { shirt = new THREE.MeshLambertMaterial({ color: SHIRTS[Math.floor(Math.random() * SHIRTS.length)] }); pants = new THREE.MeshLambertMaterial({ color: 0x2b2b3a }); }
  const skin = new THREE.MeshLambertMaterial({ color: SKIN[Math.floor(Math.random() * SKIN.length)] });
  const legs = new THREE.Mesh(bgeo(0.42, 0.85, 0.26), pants); legs.position.y = 0.425; g.add(legs);
  const body = new THREE.Mesh(bgeo(0.52, 0.65, 0.3), shirt); body.position.y = 1.18; g.add(body);
  const head = new THREE.Mesh(bgeo(0.3, 0.32, 0.3), skin); head.position.y = 1.67; g.add(head);
  const eyes = new THREE.Mesh(bgeo(0.2, 0.05, 0.02), m.black); eyes.position.set(0, 1.7, 0.155); g.add(eyes);
  if (cap) { const c = new THREE.Mesh(bgeo(0.34, 0.1, 0.38), cap); c.position.set(0, 1.86, 0.03); g.add(c); }
  if (type === 'police') { const b = new THREE.Mesh(bgeo(0.12, 0.12, 0.02), m.gold); b.position.set(0.13, 1.3, 0.16); g.add(b); }
  const armL = new THREE.Mesh(bgeo(0.14, 0.6, 0.16), shirt); armL.position.set(-0.34, 1.15, 0); g.add(armL);
  const armR = new THREE.Mesh(bgeo(0.14, 0.6, 0.16), shirt); armR.position.set(0.34, 1.15, 0); g.add(armR);
  g.userData.parts = { body, head, legs };
  return g;
}

// ===============================================================
export class NPC {
  constructor(G, spec) {
    this.G = G;
    this.type = spec.type;
    this.id = spec.id;
    this.house = spec.house || null;
    this.pos = { x: spec.x, z: spec.z };
    this.home = { x: spec.x, z: spec.z };
    this.yaw = Math.random() * Math.PI * 2;
    this.state = spec.type === 'guard' ? 'patrol' : spec.type === 'police' ? 'search' : 'idle';
    this.timer = 1 + Math.random() * 3;
    this.path = [];
    this.suspicion = 0;
    this.calling = false;
    this.callTimer = 0;
    this.incap = 0;
    this.incapType = null;
    this.dead = false;
    this.sawPlayer = false;
    this.patrol = spec.patrol || null;
    this.pi = spec.patrolIndex || 0;
    this.speed = spec.type === 'police' ? 3.9 : spec.type === 'guard' ? 2.0 : 1.3;
    this.runSpeed = spec.type === 'police' ? 5.2 : spec.type === 'guard' ? 4.6 : 2.6;
    this.attackCd = 0;
    this.seen = null;
    this.lastSeen = null;
    this.visTimer = Math.random() * 0.12;
    this.stuck = 0;
    this.lookTimer = 0;
    this.shootFlash = 0;
    this.mesh = personMesh(this.type);
    this.mesh.position.set(this.pos.x, 0, this.pos.z);
    G.scene.add(this.mesh);
    this.mesh.traverse((c) => { if (c.isMesh) { c.userData.inter = this; G.rayMeshes.push(c); } });
    this.kind = 'npc';
    this.icon = makeLabel('?', '#fff');
    this.icon.position.y = 2.3;
    this.icon.visible = false;
    this.mesh.add(this.icon);
    this.iconTxt = '';
    const R = this.type === 'police' ? 0.32 : 0.3;
    this.radius = R;
  }

  get alive() { return !this.dead; }
  get active() { return !this.dead && this.incap <= 0; }

  setIcon(txt, color = '#fff', bg) {
    if (this.iconTxt === txt + color) return;
    this.iconTxt = txt + color;
    if (!txt) { this.icon.visible = false; return; }
    this.icon.material.map = iconTexture(txt, color, bg);
    this.icon.material.needsUpdate = true;
    this.icon.visible = true;
  }

  insideHouse(p = this.pos) {
    const b = this.house && this.house.bounds;
    return !!b && p.x > b.minX - 0.3 && p.x < b.maxX + 0.3 && p.z > b.minZ - 0.3 && p.z < b.maxZ + 0.3;
  }

  // ---------- Réactions ----------
  applyHit(kind, fromNet) {
    if (this.dead) return false;
    if (kind === 'gun') {
      this.dead = true; this.calling = false; this.state = 'dead';
      this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = 0.15;
      this.setIcon('');
    } else if (kind === 'tie') {
      if (this.incapType === 'tied' && this.incap > 0) return false;
      this.incap = TIED_TIME; this.incapType = 'tied'; this.calling = false;
      this.mesh.rotation.x = 0; this.mesh.scale.set(1, 0.62, 1); this.mesh.position.y = 0;
    } else {
      const t = kind === 'bat' ? STUN_BAT : kind === 'taser' ? SLEEP_TAZER : kind === 'punch' ? 3 : kind;
      if (this.incapType === 'tied' && this.incap > 0) return false;
      this.incap = Math.max(this.incap, t); this.incapType = kind === 'taser' ? 'asleep' : 'stunned';
      this.calling = false;
      this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = 0.15;
    }
    if (!fromNet && this.G.net) this.G.net.event('npc', { id: this.id, k: kind });
    return true;
  }

  wake() {
    this.incap = 0; this.incapType = null;
    this.mesh.rotation.x = 0; this.mesh.scale.set(1, 1, 1); this.mesh.position.y = 0;
    if (this.sawPlayer && this.type !== 'police') {
      if (this.type === 'occupant') { this.startCall(); this.state = 'calling'; }
      else { this.startCall(); this.state = 'chase'; }
    } else if (this.type === 'occupant') { this.investigate(this.pos.x + 0.5, this.pos.z + 0.5); }
    else if (this.type === 'guard') { this.state = 'patrol'; }
    else { this.state = 'search'; }
  }

  startCall() {
    if (this.calling) return;
    if (this.G.police.phase !== 'none') { // la police est déjà là
      this.G.policeCall(this, true);
      return;
    }
    this.calling = true;
    this.callTimer = CALL_TIME;
    const pl = this.G.player;
    if (this.G.sfx && Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z) < 30) this.G.sfx.ring();
  }

  hear(x, z, r) {
    if (!this.active) return;
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    let rr = r * this.G.diff.hearMul;
    if (this.type === 'occupant' && this.insideHouse() !== this.insideHouse({ x, z })) rr *= 0.75;
    if (d > rr) return;
    if (this.type === 'police') { if (this.state !== 'chase') { this.state = 'search'; this.path = [{ x, z }]; } return; }
    if (this.state === 'calling' || this.state === 'chase') return;
    this.investigate(x, z);
  }

  investigate(x, z) {
    this.state = 'investigate';
    this.setIcon('?', '#ffd23f');
    this.lookTimer = 6;
    if (this.type === 'occupant' && this.house) {
      const door = this.house.door;
      const inNow = this.insideHouse(), inTarget = this.insideHouse({ x, z });
      if (inNow && !inTarget) this.path = [door.inside, door.outside, { x, z }];
      else if (!inNow && inTarget) this.path = [door.outside, door.inside, { x, z }];
      else this.path = [{ x, z }];
    } else this.path = [{ x, z }];
  }

  goHome() {
    this.state = 'return';
    this.setIcon('');
    if (this.type === 'occupant' && this.house) {
      const door = this.house.door;
      if (!this.insideHouse()) this.path = [door.outside, door.inside, { ...this.home }];
      else this.path = [{ ...this.home }];
    } else this.path = [{ ...this.home }];
  }

  // ---------- Vision ----------
  canSee(p) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const diff = this.G.diff;
    let range = diff.vision * (this.type === 'police' ? 1.35 : this.type === 'guard' ? 1.1 : 1);
    if (p.crouch) range *= 0.55;
    if (p.light) range *= 1.3;
    if (d > range) return false;
    const near = d < (p.crouch ? 1.1 : 2.8);
    if (!near) {
      let fov = this.type === 'police' ? 1.3 : this.type === 'guard' ? 1.05 : 0.95;
      if (d < 6 && !p.crouch) fov += 0.35; // vision périphérique de près
      const a = Math.atan2(dx, dz);
      if (Math.abs(angleDiff(a, this.yaw)) > fov) return false;
    }
    return !sightBlocked(this.G.colliders, this.pos.x, this.pos.z, p.x, p.z);
  }

  // ---------- Déplacement ----------
  moveTo(t, speed, dt) {
    const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.35) return true;
    const want = Math.atan2(dx, dz);
    this.yaw += angleDiff(want, this.yaw) * Math.min(1, dt * 8);
    const step = Math.min(d, speed * dt);
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step;
    resolveCircle(this.pos, this.radius, this.G.colliders, NPC_FILTER);
    const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
    if (moved < step * 0.25) { this.stuck += dt; } else this.stuck = Math.max(0, this.stuck - dt);
    // ouvre la porte en passant
    if (this.house && this.house.door && !this.house.door.open && (this.state === 'investigate' || this.state === 'return')) {
      const dd = this.house.door;
      if (Math.hypot(dd.pos.x - this.pos.x, dd.pos.z - this.pos.z) < 1.2) openDoor(dd, false);
    }
    if (this.stuck > 1.2) { this.stuck = 0; return true; } // abandonne ce point
    return false;
  }

  followPath(speed, dt) {
    if (!this.path.length) return true;
    if (this.moveTo(this.path[0], speed, dt)) this.path.shift();
    return this.path.length === 0;
  }

  // ---------- Mise à jour ----------
  update(dt, players) {
    if (this.dead) return;
    const G = this.G;
    if (this.incap > 0) {
      this.incap -= dt;
      this.setIcon(this.incapType === 'tied' ? '➰ ' + Math.ceil(this.incap) : this.incapType === 'asleep' ? 'Zzz ' + Math.ceil(this.incap) : '💫 ' + Math.ceil(this.incap), '#9fd3ff');
      if (this.incap <= 0) this.wake();
      return;
    }
    this.attackCd -= dt;
    this.shootFlash -= dt;

    // vision (10 fois par seconde)
    this.visTimer -= dt;
    if (this.visTimer <= 0) {
      this.visTimer = 0.1;
      this.seen = null;
      let best = Infinity;
      for (const p of players) {
        if (p.downed || !p.inMission) continue;
        const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
        if (d < best && this.canSee(p)) { best = d; this.seen = p; }
      }
      if (this.seen) {
        this.lastSeen = { x: this.seen.x, z: this.seen.z };
        const notice = G.diff.notice * (this.type === 'police' ? 0.5 : 1);
        this.suspicion = Math.min(1.2, this.suspicion + 0.1 / notice);
      } else { this.suspicion = Math.max(0, this.suspicion - 0.03); this.aimTime = 0; }
      if (this.seen && this.suspicion >= 1) this.react();
    }

    // appel à la police
    if (this.calling) {
      this.callTimer -= dt;
      if (this.callTimer <= 0) {
        this.calling = false;
        G.policeCall(this);
      }
    }

    switch (this.state) {
      case 'idle':
        this.timer -= dt;
        this.yaw += Math.sin(performance.now() * 0.0006 + this.pos.x) * dt * 0.9; // regarde autour
        if (this.timer <= 0) {
          const b = this.house && this.house.bounds;
          if (b) this.path = [{ x: b.minX + Math.random() * (b.maxX - b.minX), z: b.minZ + Math.random() * (b.maxZ - b.minZ) }];
          this.state = 'wander';
        }
        break;
      case 'wander':
        if (this.followPath(this.speed, dt)) { this.state = 'idle'; this.timer = 2 + Math.random() * 5; }
        break;
      case 'patrol':
        if (this.moveTo(this.patrol[this.pi], this.speed, dt)) this.pi = (this.pi + 1) % this.patrol.length;
        this.setIcon('');
        break;
      case 'investigate':
        if (this.followPath(this.speed * 1.3, dt)) {
          this.lookTimer -= dt;
          this.yaw += dt * 1.4;
          if (this.lookTimer <= 0) { this.goHome(); if (this.type === 'guard') this.state = 'patrol'; }
        }
        break;
      case 'return':
        if (this.followPath(this.speed, dt)) { this.state = 'idle'; this.timer = 2; }
        break;
      case 'calling':
        this.setIcon('📞 ' + Math.max(0, this.callTimer).toFixed(1), '#ff5a5a');
        if (this.lastSeen) this.yaw += angleDiff(Math.atan2(this.lastSeen.x - this.pos.x, this.lastSeen.z - this.pos.z), this.yaw) * Math.min(1, dt * 5);
        if (!this.calling) { this.state = 'scared'; this.timer = 25; }
        break;
      case 'scared':
        this.setIcon('😱', '#fff');
        this.timer -= dt;
        if (this.timer <= 0) { this.suspicion = 0; this.sawPlayer = false; this.goHome(); }
        break;
      case 'chase': {
        const target = this.seen || this.lastSeen;
        this.setIcon(this.calling ? '📻 ' + this.callTimer.toFixed(1) : '❗', '#ff5a5a');
        if (!target) { this.state = this.type === 'guard' ? 'patrol' : 'search'; break; }
        const d = Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
        if (this.type === 'police' && this.seen && d < 20) {
          // tire sur le joueur
          this.yaw += angleDiff(Math.atan2(target.x - this.pos.x, target.z - this.pos.z), this.yaw) * Math.min(1, dt * 10);
          if (d > 7) this.moveTo(target, this.runSpeed * 0.6, dt);
          this.aimTime = (this.aimTime || 0) + dt;
          if (this.aimTime > 0.7) { // vise avant de tirer
            if (this.seen.local) G.damagePlayer(G.diff.policeDps * 0.4 * dt, 'police');
            this.shootFlash = 0.08;
          }
        } else if (this.type === 'guard' && this.seen && d < 1.5) {
          this.yaw = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
          if (this.attackCd <= 0) { this.attackCd = 1.0; if (this.seen.local) G.damagePlayer(14, 'garde'); }
        } else {
          if (this.moveTo(this.routeTo(target), this.runSpeed, dt) && !this.seen && Math.hypot(target.x - this.pos.x, target.z - this.pos.z) < 1) {
            this.lastSeen = null;
            if (this.type === 'police') { this.state = 'search'; this.path = []; }
            else this.investigate(target.x, target.z);
          }
        }
        break;
      }
      case 'search': {
        this.setIcon('🔦', '#9fd3ff');
        if (this.followPath(this.speed, dt)) {
          const c = G.police.lastKnown || this.pos;
          this.path = [{ x: c.x + (Math.random() - 0.5) * 24, z: c.z + (Math.random() - 0.5) * 24 }];
        }
        break;
      }
      case 'leave':
        this.followPath(this.runSpeed, dt);
        break;
    }

    this.mesh.position.x = this.pos.x;
    this.mesh.position.z = this.pos.z;
    this.mesh.rotation.y = this.yaw;
    // petite animation de marche
    const moving = ['wander', 'patrol', 'investigate', 'return', 'chase', 'search', 'leave'].includes(this.state);
    const parts = this.mesh.userData.parts;
    parts.body.position.y = 1.18 + (moving ? Math.abs(Math.sin(performance.now() * 0.012)) * 0.04 : 0);
  }

  // passe par la porte si la cible est dans une maison (et pas nous), ou l'inverse
  routeTo(target) {
    const th = this.G.houseAt(target.x, target.z), mh = this.G.houseAt(this.pos.x, this.pos.z);
    if (th === mh) { this.wentOut = null; this.leaving = null; return target; }
    const near = (p) => Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.9;
    if (th) { const d = th.door; if (!d.open) openDoorNear(this, d); return near(d.outside) || this.wentOut === th ? (this.wentOut = th, d.inside) : d.outside; }
    const d = mh.door; this.wentOut = null;
    if (near(d.inside)) this.leaving = mh;
    return this.leaving === mh ? d.outside : d.inside;
  }

  react() {
    this.sawPlayer = true;
    if (this.type === 'occupant') {
      if (this.state !== 'calling' && this.state !== 'scared') { this.state = 'calling'; this.startCall(); }
    } else if (this.type === 'guard') {
      if (this.state !== 'chase') { this.state = 'chase'; this.startCall(); }
    } else {
      this.state = 'chase';
      this.G.police.timer = this.G.policeSearchTime;
      if (this.seen) this.G.police.lastKnown = { x: this.seen.x, z: this.seen.z };
    }
  }

  remove() {
    this.G.scene.remove(this.mesh);
    this.dead = true;
  }
}

function openDoorNear(npc, d) {
  if (Math.hypot(d.pos.x - npc.pos.x, d.pos.z - npc.pos.z) < 1.6) openDoor(d, npc.type === 'police');
}

export const NPC_FILTER = (c) => c.kind !== 'fence' && c.kind !== 'gate' && c.kind !== 'door' && c.kind !== 'lamp' && c.kind !== 'tree';

// ===============================================================
//  Caméras de sécurité
// ===============================================================
export function updateSecurityCameras(G, dt, players) {
  for (const cam of G.secCams) {
    if (!cam.active) continue;
    cam.t += dt;
    cam.yaw = cam.baseYaw + Math.sin(cam.t * 0.55) * 0.75;
    cam.mesh.rotation.y = cam.yaw;
    let sees = null;
    for (const p of players) {
      if (p.downed || !p.inMission) continue;
      const dx = p.x - cam.pos.x, dz = p.z - cam.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > cam.range * (p.crouch ? 0.8 : 1)) continue;
      if (Math.abs(angleDiff(Math.atan2(dx, dz), cam.yaw)) > cam.fov / 2 + 0.15) continue;
      if (sightBlocked(G.colliders, cam.pos.x, cam.pos.z, p.x, p.z)) continue;
      sees = p; break;
    }
    if (sees) {
      cam.seeTime += dt;
      cam.lens.material = (Math.floor(cam.t * 8) % 2) ? mats().redGlow : mats().white;
      if (cam.seeTime > 0.8 && !cam.triggered) {
        cam.triggered = true;
        cam.cooldown = 20;
        G.policeCall({ pos: { x: sees.x, z: sees.z }, lastSeen: { x: sees.x, z: sees.z }, type: 'camera' });
        G.toast('📹 Une caméra t\'a filmé ! Alarme déclenchée', 'danger');
        if (G.sfx) G.sfx.alarm();
      }
    } else {
      cam.seeTime = Math.max(0, cam.seeTime - dt);
      cam.lens.material = mats().redGlow;
    }
    if (cam.triggered) { cam.cooldown -= dt; if (cam.cooldown <= 0) cam.triggered = false; }
  }
}

export function destroyCamera(G, cam, fromNet) {
  if (!cam.active) return;
  cam.active = false;
  cam.lens.material = mats().black;
  cam.body.rotation.x = 0.7;
  if (!fromNet) {
    G.toast('📹 Caméra détruite', 'ok');
    if (G.net) G.net.event('cam', { id: cam.id });
  }
}

// ===============================================================
//  Cailloux lancés
// ===============================================================
export function throwRock(G, from, dir) {
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), mats().rock);
  mesh.position.copy(from);
  G.scene.add(mesh);
  G.projectiles.push({ mesh, pos: from.clone(), vel: dir.clone().multiplyScalar(17), life: 4 });
}

export function updateProjectiles(G, dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    p.life -= dt;
    p.vel.y -= 9.8 * dt;
    const steps = 3;
    let landed = false;
    for (let s = 0; s < steps && !landed; s++) {
      p.pos.addScaledVector(p.vel, dt / steps);
      for (const cam of G.secCams) {
        if (!cam.active) continue;
        const d = Math.hypot(p.pos.x - cam.pos.x, p.pos.y - cam.pos.y, p.pos.z - cam.pos.z);
        if (d < 0.75) { destroyCamera(G, cam); landed = true; break; }
      }
      if (landed) break;
      if (p.pos.y <= 0.08) { landed = true; break; }
      for (const c of G.colliders) {
        if (!c.active || !c.solid || c.kind === 'bound') continue;
        if (p.pos.x > c.minX && p.pos.x < c.maxX && p.pos.z > c.minZ && p.pos.z < c.maxZ && p.pos.y < (c.kind === 'fence' || c.kind === 'gate' ? 1.8 : 3.4)) { landed = true; break; }
      }
    }
    p.mesh.position.copy(p.pos);
    if (landed || p.life <= 0) {
      G.noise(p.pos.x, p.pos.z, NOISE.rock, true);
      if (G.sfx && Math.hypot(p.pos.x - G.player.x, p.pos.z - G.player.z) < 25) G.sfx.rock();
      G.scene.remove(p.mesh);
      G.projectiles.splice(i, 1);
    }
  }
}

// ===============================================================
//  Voiture de police
// ===============================================================
export function policeCar(G, x, z) {
  const m = mats();
  const g = new THREE.Group();
  const body = new THREE.Mesh(bgeo(4.4, 0.9, 1.9), m.policeWhite); body.position.y = 0.75; g.add(body);
  const top = new THREE.Mesh(bgeo(2.2, 0.6, 1.7), m.police); top.position.set(-0.2, 1.5, 0); g.add(top);
  const r = new THREE.Mesh(bgeo(0.3, 0.15, 0.5), m.redGlow); r.position.set(-0.2, 1.88, -0.3); g.add(r);
  const b = new THREE.Mesh(bgeo(0.3, 0.15, 0.5), m.blueGlow); b.position.set(-0.2, 1.88, 0.3); g.add(b);
  for (const [a, c] of [[-1.4, -0.95], [1.4, -0.95], [-1.4, 0.95], [1.4, 0.95]]) {
    const w = new THREE.Mesh(bgeo(0.7, 0.7, 0.25), m.tire); w.position.set(a, 0.35, c); g.add(w);
  }
  const light = new THREE.PointLight(0xff2020, 30, 18, 1.5);
  light.position.set(-0.2, 2.4, 0);
  g.add(light);
  g.position.set(x, 0, z);
  G.scene.add(g);
  return { group: g, light, t: 0 };
}
