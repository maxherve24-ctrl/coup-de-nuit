// ===============================================================
//  CONSTRUCTION DU MONDE : base (maison), camion, ville, centre-ville
// ===============================================================
import * as THREE from 'three';
import { ITEMS, LOOT_TABLES } from './config.js';
import { mulberry32, pick, rand } from './utils.js';

let M = null;
const geoCache = new Map();
export function bgeo(w, h, d) {
  const k = w.toFixed(3) + '_' + h.toFixed(3) + '_' + d.toFixed(3);
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}

export function mats() {
  if (M) return M;
  const L = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  M = {
    grass: L(0x1f3d22), road: L(0x26262b), line: L(0xbbbb88), sidewalk: L(0x55555c), asphalt: L(0x303036),
    wall: L(0xd9cdb2), wallB: L(0xc9d6e0), wallC: L(0xe3c4a8), wallRich: L(0xf0f0ee), wallInt: L(0xcfc6b0),
    roof: L(0x7a3b2e, { side: THREE.DoubleSide }), roofB: L(0x3e4a5c, { side: THREE.DoubleSide }),
    roofRich: L(0x2b2f38, { side: THREE.DoubleSide }),
    wood: L(0x8b5a2b), woodDark: L(0x5c3a1e), fence: L(0x9c7444), metal: L(0x3c4046), metalLight: L(0x6b7078),
    glass: new THREE.MeshLambertMaterial({ color: 0xffe2a0, emissive: 0x4a3510, transparent: true, opacity: 0.35, depthWrite: false }),
    floor: L(0x7d5b3c), floorRich: L(0xb9b2a5), carpet: L(0x5b2a3a),
    black: L(0x151515), white: L(0xeeeeee), gold: L(0xd4af37, { emissive: 0x3a2a00 }), silver: L(0xc0c4c8),
    lampPost: L(0x2a2a2a), bulb: new THREE.MeshBasicMaterial({ color: 0xfff0c0 }),
    truck: L(0xd6d6d6), truckIn: L(0x9a9a9a), truckCab: L(0x2a5d9c), tire: L(0x111111),
    red: L(0xcc2222), redGlow: new THREE.MeshBasicMaterial({ color: 0xff2020 }), blueGlow: new THREE.MeshBasicMaterial({ color: 0x2050ff }),
    rock: L(0x9a9a9a), safe: L(0x3d4248), sofa: L(0x6b2f2f), bed: L(0x34557a), sheet: L(0xdddddd), table: L(0x6d4c2e),
    screen: new THREE.MeshBasicMaterial({ color: 0x1d6fd6 }), tv: L(0x0b0b0b), leaf: L(0x1d4a1f), trunk: L(0x4a3320),
    depot: L(0x2e5d3a), depotLid: L(0x244a2e), stone: L(0x77706a), hedge: L(0x1a3a1c), building: L(0x3a3d45),
    windowFar: new THREE.MeshBasicMaterial({ color: 0xffd98a }), police: L(0x1a1f3a), policeWhite: L(0xf2f2f2),
    painting: L(0x355e3b), frame: L(0x8a6a1f), vase: L(0x2f6db5), cash: L(0x4f8f4f), diamond: new THREE.MeshLambertMaterial({ color: 0xbff3ff, emissive: 0x2a5560 }),
  };
  return M;
}

// -------- Clôtures (texture à trous : planches ou barreaux) --------
const fenceTex = {};
const fenceMats = new Map();
function fenceTexture(type) {
  if (fenceTex[type]) return fenceTex[type];
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  if (type === 'metal') {
    g.fillStyle = '#2b2f35';
    g.fillRect(26, 0, 10, 128);
    g.fillRect(0, 6, 64, 8); g.fillRect(0, 112, 64, 8);
    g.fillStyle = '#4a5058'; g.fillRect(28, 0, 3, 128);
  } else {
    g.fillStyle = '#9c7444';
    g.beginPath(); g.moveTo(4, 128); g.lineTo(4, 18); g.lineTo(30, 2); g.lineTo(56, 18); g.lineTo(56, 128); g.fill();
    g.fillStyle = '#7d5a33'; g.fillRect(4, 40, 56, 3); g.fillRect(0, 34, 64, 12); g.fillRect(0, 96, 64, 12);
    g.fillStyle = '#b08550'; g.fillRect(8, 20, 4, 108);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  fenceTex[type] = t;
  return t;
}
export function fenceMat(type, len) {
  const key = type + Math.round(len * 10);
  if (fenceMats.has(key)) return fenceMats.get(key);
  const t = fenceTexture(type).clone();
  t.needsUpdate = true;
  t.repeat.set(Math.max(1, Math.round(len / (type === 'metal' ? 0.18 : 0.3))), 1);
  const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide });
  fenceMats.set(key, m);
  return m;
}

// -------- Ajout d'une boîte dans le monde --------
export function addBox(G, w, h, d, x, y, z, m, opt) {
  const mesh = new THREE.Mesh(bgeo(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  G.scene.add(mesh);
  if (opt && opt.col) {
    const c = {
      minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      solid: opt.solid !== false, sight: opt.sight !== false, kind: opt.kind || 'wall', active: true, ref: opt.ref || null,
    };
    G.colliders.push(c);
    mesh.userData.col = c;
    G.rayMeshes.push(mesh);
  }
  if (opt && opt.inter) { mesh.userData.inter = opt.inter; G.rayMeshes.push(mesh); }
  if (!(opt && opt.dynamic)) { mesh.updateMatrix(); mesh.matrixAutoUpdate = false; }
  return mesh;
}

// Contexte de construction en coordonnées locales (maison retournée, camion tourné...)
class Ctx {
  constructor(G, tf, swap) { this.G = G; this.tf = tf; this.swap = swap; }
  box(w, h, d, lx, y, lz, m, opt) {
    const [x, z] = this.tf(lx, lz);
    return addBox(this.G, this.swap ? d : w, h, this.swap ? w : d, x, y, z, m, opt);
  }
  dir(lx, lz) { const [a, b] = this.tf(0, 0); const [c, d] = this.tf(lx, lz); return [c - a, d - b]; }
}

function nid(G, p) { return p + (G.nextId++); }

// -------- Murs avec ouvertures (portes / fenêtres) --------
function wall(ctx, axis, fixed, a0, a1, h, t, m, openings, opt) {
  const kind = (opt && opt.kind) || 'wall';
  const sight = !(opt && opt.sight === false);
  const piece = (from, to, y0, y1, col) => {
    const len = to - from;
    if (len <= 0.01 || y1 - y0 <= 0.01) return;
    const mid = (from + to) / 2;
    const o = col ? { col: true, kind, sight } : null;
    const mm = opt && opt.fence ? fenceMat(opt.fence, len) : m;
    if (axis === 'x') ctx.box(len, y1 - y0, t, mid, y0, fixed, mm, o);
    else ctx.box(t, y1 - y0, len, fixed, y0, mid, mm, o);
  };
  const ops = (openings || []).slice().sort((p, q) => p.c - q.c);
  let cur = a0;
  for (const o of ops) {
    const a = o.c - o.w / 2, b = o.c + o.w / 2;
    piece(cur, a, 0, h, true);
    if (o.top < h) piece(a, b, o.top, h, false);
    if (o.type === 'window') piece(a, b, 0, o.bottom, false);
    cur = b;
  }
  piece(cur, a1, 0, h, true);
}

function worldRect(ctx, x0, z0, x1, z1) {
  const [ax, az] = ctx.tf(x0, z0), [bx, bz] = ctx.tf(x1, z1);
  return { minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) };
}

// -------- Porte ou portail --------
function makeDoor(ctx, axis, fixed, o, opt) {
  const G = ctx.G, m = mats();
  const h = opt.h || 2.1;
  const a = o.c - o.w / 2;
  const [hx, hz] = axis === 'x' ? ctx.tf(a, fixed) : ctx.tf(fixed, a);
  const [ex, ez] = axis === 'x' ? ctx.tf(a + 1, fixed) : ctx.tf(fixed, a + 1);
  const dx = ex - hx, dz = ez - hz;
  const along = Math.abs(dx) > 0.5 ? 'x' : 'z';
  const pivot = new THREE.Group();
  pivot.position.set(hx, 0, hz);
  G.scene.add(pivot);
  const T = opt.kind === 'gate' ? 0.08 : 0.09;
  const mat = opt.kind === 'gate' ? fenceMat(opt.material === 'metal' ? 'metal' : 'wood', o.w) : (opt.material === 'metal' ? m.metal : m.woodDark);
  const mesh = new THREE.Mesh(along === 'x' ? bgeo(o.w, h, T) : bgeo(T, h, o.w), mat);
  mesh.position.set(dx * o.w / 2, h / 2, dz * o.w / 2);
  pivot.add(mesh);
  // poignée
  const knob = new THREE.Mesh(bgeo(0.08, 0.08, 0.08), m.gold);
  knob.position.set(dx * o.w * 0.85, 1.0 > h ? h * 0.6 : 1.0, dz * o.w * 0.85);
  pivot.add(knob);
  const cx = hx + dx * o.w / 2, cz = hz + dz * o.w / 2, th = 0.2;
  const col = along === 'x'
    ? { minX: cx - o.w / 2, maxX: cx + o.w / 2, minZ: cz - th, maxZ: cz + th }
    : { minX: cx - th, maxX: cx + th, minZ: cz - o.w / 2, maxZ: cz + o.w / 2 };
  Object.assign(col, { solid: true, sight: opt.kind !== 'gate', kind: opt.kind, active: true });
  G.colliders.push(col);
  const s = opt.insideSign;
  const [ix, iz] = axis === 'x' ? ctx.tf(o.c, fixed + s * 1.3) : ctx.tf(fixed + s * 1.3, o.c);
  const [ox, oz] = axis === 'x' ? ctx.tf(o.c, fixed - s * 1.3) : ctx.tf(fixed - s * 1.3, o.c);
  // sens d'ouverture : vers l'intérieur
  const nx = ix - cx, nz = iz - cz;
  const openAngle = (dz * nx + -dx * nz) > 0 ? Math.PI / 2 : -Math.PI / 2;
  const door = {
    id: nid(G, opt.kind === 'gate' ? 'g' : 'd'), kind: opt.kind, material: opt.material || 'wood',
    locked: opt.locked !== false, open: false, broken: false, hits: 0,
    hitsToBreak: opt.material === 'metal' ? Infinity : (opt.kind === 'gate' ? 5 : 8),
    pickTime: opt.pickTime || (opt.kind === 'gate' ? 1.5 : 2.5),
    pivot, mesh, col, openAngle, pos: { x: cx, z: cz }, inside: { x: ix, z: iz }, outside: { x: ox, z: oz }, house: opt.house,
  };
  col.ref = door;
  mesh.userData.inter = door;
  G.rayMeshes.push(mesh);
  G.doors.push(door);
  G.byId[door.id] = door;
  return door;
}

export function openDoor(door, broken) {
  if (door.open) return;
  door.open = true; door.locked = false;
  door.col.active = false;
  door.pivot.rotation.y = door.openAngle;
  if (broken) {
    door.broken = true;
    door.pivot.rotation.y = door.openAngle * 0.6;
    door.mesh.rotation.z = 0.25;
  }
}

// -------- Fenêtre --------
function makeWindow(ctx, axis, fixed, o, house) {
  const G = ctx.G, m = mats();
  const h = o.top - o.bottom;
  const [x, z] = axis === 'x' ? ctx.tf(o.c, fixed) : ctx.tf(fixed, o.c);
  const alongX = (axis === 'x') !== ctx.swap;
  const mesh = new THREE.Mesh(alongX ? bgeo(o.w, h, 0.04) : bgeo(0.04, h, o.w), m.glass);
  mesh.position.set(x, o.bottom + h / 2, z);
  mesh.renderOrder = 2;
  G.scene.add(mesh);
  const th = 0.25;
  const col = alongX
    ? { minX: x - o.w / 2, maxX: x + o.w / 2, minZ: z - th, maxZ: z + th }
    : { minX: x - th, maxX: x + th, minZ: z - o.w / 2, maxZ: z + o.w / 2 };
  Object.assign(col, { solid: true, sight: false, kind: 'window', active: true });
  G.colliders.push(col);
  const win = { id: nid(G, 'w'), kind: 'window', state: 'intact', mesh, col, pos: { x, z }, house };
  col.ref = win;
  mesh.userData.inter = win;
  G.rayMeshes.push(mesh);
  G.windows.push(win);
  G.byId[win.id] = win;
  return win;
}

export function openWindow(win, broken) {
  if (win.state !== 'intact') return;
  win.state = broken ? 'broken' : 'cut';
  win.col.active = false;
  win.mesh.visible = false;
}

// -------- Objets à voler --------
function lootMesh(type) {
  const m = mats();
  const g = new THREE.Group();
  const add = (w, h, d, mat, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(bgeo(w, h, d), mat); k.position.set(x, y + h / 2, z); g.add(k); return k; };
  switch (type) {
    case 'telephone': add(0.09, 0.02, 0.17, m.black); add(0.08, 0.005, 0.15, m.screen, 0, 0.02, 0); break;
    case 'enceinte': add(0.25, 0.4, 0.25, m.black); add(0.15, 0.15, 0.01, m.metalLight, 0, 0.15, 0.13); break;
    case 'tablette': add(0.3, 0.02, 0.22, m.black); add(0.27, 0.005, 0.19, m.screen, 0, 0.02, 0); break;
    case 'console': add(0.35, 0.08, 0.28, m.white); add(0.06, 0.02, 0.04, m.black, 0.1, 0.08, 0.1); break;
    case 'bijoux': add(0.22, 0.1, 0.16, m.red); add(0.08, 0.04, 0.08, m.gold, 0, 0.1, 0); break;
    case 'tele': add(1.2, 0.7, 0.06, m.tv, 0, 0.12, 0); add(0.3, 0.12, 0.2, m.black); break;
    case 'ordinateur': add(0.36, 0.02, 0.25, m.metalLight); { const s = add(0.36, 0.24, 0.015, m.metalLight, 0, 0.02, -0.12); s.rotation.x = -0.25; } break;
    case 'vase': { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.45, 8), m.vase); v.position.y = 0.225; g.add(v); } break;
    case 'montre': add(0.14, 0.08, 0.1, m.black); add(0.06, 0.03, 0.06, m.gold, 0, 0.08, 0); break;
    case 'tableau': add(1.0, 0.75, 0.05, m.frame); add(0.88, 0.63, 0.02, m.painting, 0, 0.06, 0.03); break;
    case 'liasse': add(0.18, 0.08, 0.09, m.cash); add(0.18, 0.08, 0.09, m.cash, 0.05, 0.08, 0.02); break;
    case 'lingot': add(0.22, 0.07, 0.1, m.gold); add(0.22, 0.07, 0.1, m.gold, 0.03, 0.07, 0.02); break;
    case 'diamants': add(0.18, 0.06, 0.18, m.black); add(0.05, 0.05, 0.05, m.diamond, -0.03, 0.06, 0); add(0.05, 0.05, 0.05, m.diamond, 0.04, 0.06, 0.03); break;
    default: add(0.2, 0.2, 0.2, m.gold);
  }
  return g;
}

export function spawnLoot(G, type, x, y, z, rng, yaw = 0, fixedId = null) {
  const it = ITEMS[type];
  const value = Math.round(it.value * (0.85 + rng() * 0.3) * G.lootMul);
  const g = lootMesh(type);
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  G.scene.add(g);
  const loot = { id: fixedId || nid(G, 'l'), kind: 'loot', item: type, value, mesh: g, taken: false, pos: { x, z } };
  g.traverse((c) => { if (c.isMesh) { c.userData.inter = loot; G.rayMeshes.push(c); } });
  G.loot.push(loot);
  G.byId[loot.id] = loot;
  return loot;
}

function placeRock(G, x, z) {
  const m = mats();
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), m.rock);
  mesh.position.set(x, 0.1, z);
  G.scene.add(mesh);
  const rock = { id: nid(G, 'r'), kind: 'rock', mesh, taken: false };
  mesh.userData.inter = rock;
  G.rayMeshes.push(mesh);
  G.rocks.push(rock);
  G.byId[rock.id] = rock;
}

function tree(G, x, z, s = 1) {
  const m = mats();
  addBox(G, 0.35 * s, 2.2 * s, 0.35 * s, x, 0, z, m.trunk, { col: true, kind: 'tree', sight: false });
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 * s, 0), m.leaf);
  leaves.position.set(x, 2.8 * s, z);
  G.scene.add(leaves);
}

function lamp(G, x, z, withLight) {
  const m = mats();
  addBox(G, 0.15, 4.5, 0.15, x, 0, z, m.lampPost, { col: true, kind: 'lamp', sight: false });
  addBox(G, 0.5, 0.12, 0.3, x, 4.5, z, m.lampPost);
  addBox(G, 0.36, 0.06, 0.2, x, 4.44, z, m.bulb);
  if (withLight) {
    const l = new THREE.PointLight(0xffd48a, 22, 22, 1.6);
    l.position.set(x, 4.3, z);
    G.scene.add(l);
  }
}

function securityCamera(G, x, y, z, yaw) {
  const m = mats();
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  const body = new THREE.Mesh(bgeo(0.22, 0.18, 0.4), m.white);
  body.position.z = 0.15;
  grp.add(body);
  const lens = new THREE.Mesh(bgeo(0.08, 0.08, 0.04), m.redGlow);
  lens.position.set(0, 0, 0.36);
  grp.add(lens);
  grp.rotation.y = yaw;
  G.scene.add(grp);
  const cam = { id: nid(G, 'c'), kind: 'camera', pos: { x, y, z }, baseYaw: yaw, yaw, t: Math.random() * 6, mesh: grp, body, lens, active: true, seeTime: 0, range: 15, fov: 0.85 };
  body.userData.inter = cam; lens.userData.inter = cam;
  G.rayMeshes.push(body, lens);
  G.secCams.push(cam);
  G.byId[cam.id] = cam;
  return cam;
}

// =================================================================
//  MAISONS
// =================================================================
function fenceRing(ctx, w, depth, gateW, material, house, h) {
  const m = mats();
  const fm = material === 'metal' ? m.metal : m.fence;
  const hw = w / 2;
  const opt = { kind: 'fence', sight: false, fence: material === 'metal' ? 'metal' : 'wood' };
  wall(ctx, 'x', 0.5, -hw, hw, h, 0.12, fm, [{ c: 0, w: gateW, top: h + 1, type: 'door' }], opt);
  wall(ctx, 'z', -hw, 0.5, depth, h, 0.12, fm, [], opt);
  wall(ctx, 'z', hw, 0.5, depth, h, 0.12, fm, [], opt);
  wall(ctx, 'x', depth, -hw, hw, h, 0.12, fm, [], opt);
  return makeDoor(ctx, 'x', 0.5, { c: 0, w: gateW }, { kind: 'gate', material, insideSign: 1, h, house, pickTime: material === 'metal' ? 2.5 : 1.5 });
}

function houseShell(ctx, rng, hw, z0, z1, h, wallMat, roofMat, floorMat, house, opts) {
  const G = ctx.G, m = mats();
  const t = 0.2;
  ctx.box(hw * 2, 0.06, z1 - z0, 0, 0, (z0 + z1) / 2, floorMat);
  const doorO = { c: 0, w: 1.2, top: 2.15, type: 'door' };
  const W = (c) => ({ c, w: 1.4, bottom: 0.9, top: 2.05, type: 'window' });
  const fw = opts.frontWindows.map(W), bw = opts.backWindows.map(W), sw = opts.sideWindows.map(W);
  wall(ctx, 'x', z0, -hw, hw, h, t, wallMat, [doorO, ...fw]);
  wall(ctx, 'x', z1, -hw, hw, h, t, wallMat, bw);
  wall(ctx, 'z', -hw, z0, z1, h, t, wallMat, sw);
  wall(ctx, 'z', hw, z0, z1, h, t, wallMat, sw);
  fw.forEach((o) => makeWindow(ctx, 'x', z0, o, house));
  bw.forEach((o) => makeWindow(ctx, 'x', z1, o, house));
  sw.forEach((o) => { makeWindow(ctx, 'z', -hw, o, house); makeWindow(ctx, 'z', hw, o, house); });
  const door = makeDoor(ctx, 'x', z0, doorO, { kind: 'door', material: 'wood', insideSign: 1, house, pickTime: opts.pickTime || 2.5 });
  // toit (pyramide)
  const [cx, cz] = ctx.tf(0, (z0 + z1) / 2);
  const W2 = hw * 2 + 1, D2 = z1 - z0 + 1;
  const rh = opts.roofH || 2.2;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2 * Math.max(W2, D2), rh, 4, 1, true), roofMat);
  roof.rotation.y = Math.PI / 4;
  const sx = ctx.swap ? D2 : W2, sz = ctx.swap ? W2 : D2;
  roof.scale.set(sx / Math.max(W2, D2), 1, sz / Math.max(W2, D2));
  roof.position.set(cx, h + rh / 2, cz);
  G.scene.add(roof);
  // plafond
  ctx.box(hw * 2, 0.05, z1 - z0, 0, h - 0.05, (z0 + z1) / 2, m.wallInt);
  // lumière intérieure
  const [lx, lz] = ctx.tf(0, (z0 + z1) / 2);
  const light = new THREE.PointLight(0xffc77a, opts.lightI || 14, opts.lightD || 16, 1.4);
  light.position.set(lx, h - 0.5, lz);
  G.scene.add(light);
  return door;
}

function furniture(ctx, w, h, d, lx, lz, mat) {
  return ctx.box(w, h, d, lx, 0, lz, mat, { col: true, kind: 'furn', sight: false });
}

function lootAt(ctx, rng, table, lx, y, lz, yawLocal = 0) {
  const [x, z] = ctx.tf(lx, lz);
  const type = Array.isArray(table) ? pick(rng, table) : table;
  return spawnLoot(ctx.G, type, x, y, z, rng, yawLocal);
}

function occupant(ctx, house, lx, lz) {
  const [x, z] = ctx.tf(lx, lz);
  ctx.G.npcSpawns.push({ type: 'occupant', id: nid(ctx.G, 'n'), x, z, house });
}

function buildSmallHouse(G, rng, ox, oz, s, variant) {
  const m = mats();
  const ctx = new Ctx(G, (lx, lz) => [ox + s * lx, oz + s * lz], false);
  const house = { id: nid(G, 'h'), type: 'petite' };
  G.houses.push(house);
  const wallMat = [m.wall, m.wallB, m.wallC][variant % 3];
  const roofMat = variant % 2 ? m.roof : m.roofB;
  // allée
  ctx.box(1.4, 0.03, 9.4, 0, 0, 5.3, m.stone);
  house.gate = fenceRing(ctx, 31, 33.5, 1.8, 'wood', house, 1.2);
  house.door = houseShell(ctx, rng, 6, 10, 20, 3, wallMat, roofMat, m.floor, house, {
    frontWindows: [-3.5, 3.5], backWindows: [-3, 3], sideWindows: [13, 17.2],
  });
  house.bounds = worldRect(ctx, -5.6, 10.4, 5.6, 19.6);
  house.lot = worldRect(ctx, -15.5, 0.5, 15.5, 33.5);
  // meubles
  furniture(ctx, 1.6, 0.75, 1.0, 2.6, 13.6, m.table);
  furniture(ctx, 2.2, 0.5, 2.6, 3.9, 18.1, m.bed);
  ctx.box(2.0, 0.08, 2.4, 3.9, 0.5, 18.1, m.sheet);
  furniture(ctx, 2.6, 0.7, 0.9, -3.4, 15.8, m.sofa);
  furniture(ctx, 2.0, 0.55, 0.5, -3.4, 19.35, m.woodDark);
  furniture(ctx, 0.5, 1.0, 1.6, -5.45, 12.4, m.wood);
  furniture(ctx, 0.5, 0.9, 1.0, 5.45, 11.6, m.wood);
  // butin
  const T = LOOT_TABLES.petite;
  lootAt(ctx, rng, 'tele', -3.4, 0.55, 19.35, s > 0 ? Math.PI : 0);
  lootAt(ctx, rng, T, 2.25, 0.75, 13.6);
  if (rng() < 0.8) lootAt(ctx, rng, T, 2.95, 0.75, 13.6);
  lootAt(ctx, rng, T, -5.45, 1.0, 12.4);
  if (rng() < 0.7) lootAt(ctx, rng, T, 5.45, 0.9, 11.6);
  if (rng() < 0.6) lootAt(ctx, rng, ['telephone', 'tablette', 'bijoux'], 3.9, 0.58, 18.6);
  if (rng() < 0.5) lootAt(ctx, rng, ['telephone', 'console', 'tablette'], -3.2, 0.7, 15.8);
  // habitants
  const n = 1 + Math.floor(rng() * 2.6);
  const spots = [[-1.5, 14], [1.5, 16.5], [-2, 17.5], [0, 12.5]];
  for (let i = 0; i < n; i++) occupant(ctx, house, spots[i][0], spots[i][1]);
  // jardin : arbres + cailloux
  if (rng() < 0.7) { const [tx, tz] = ctx.tf(-10 + rng() * 3, 5 + rng() * 3); tree(G, tx, tz, 0.9 + rng() * 0.4); }
  if (rng() < 0.7) { const [tx, tz] = ctx.tf(9 + rng() * 3, 26 + rng() * 4); tree(G, tx, tz, 0.9 + rng() * 0.4); }
  const nr = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < nr; i++) {
    const back = rng() < 0.4;
    const [rx, rz] = ctx.tf(rand(rng, -13, 13) * (Math.abs(rng()) > 0.1 ? 1 : 0.5), back ? rand(rng, 22, 31) : rand(rng, 2.5, 8.5));
    if (Math.abs(rx - ctx.tf(0, 0)[0]) < 1.2) continue;
    placeRock(G, rx, rz);
  }
  return house;
}

function buildRichHouse(G, rng, ox, oz, s, big, diff) {
  const m = mats();
  const ctx = new Ctx(G, (lx, lz) => [ox + s * lx, oz + s * lz], false);
  const house = { id: nid(G, 'h'), type: big ? 'manoir' : 'riche' };
  G.houses.push(house);
  const hw = big ? 11 : 9, z0 = 8, z1 = big ? 27 : 24, h = big ? 4 : 3.5, mid = (z0 + z1) / 2;
  ctx.box(1.8, 0.03, 7.4, 0, 0, 4.3, m.stone);
  house.gate = fenceRing(ctx, 31, 33.5, 2.2, 'metal', house, 1.8);
  house.door = houseShell(ctx, rng, hw, z0, z1, h, m.wallRich, m.roofRich, m.floorRich, house, {
    frontWindows: big ? [-7.5, -3.5, 3.5, 7.5] : [-5, 5],
    backWindows: big ? [-7, 0, 7] : [-5, 0, 5],
    sideWindows: big ? [11.5, 17, 23] : [11.5, 20.5],
    pickTime: 3.5, roofH: 2.6, lightI: 26, lightD: 24,
  });
  // mur intérieur avec 2 passages
  wall(ctx, 'x', mid, -hw, hw, h, 0.18, m.wallInt, [{ c: -hw / 2, w: 1.5, top: 2.2, type: 'arch' }, { c: hw / 2, w: 1.5, top: 2.2, type: 'arch' }]);
  house.bounds = worldRect(ctx, -hw + 0.5, z0 + 0.5, hw - 0.5, z1 - 0.5);
  house.lot = worldRect(ctx, -15.5, 0.5, 15.5, 33.5);
  // tapis + meubles pièce avant
  ctx.box(5, 0.02, 3.5, -hw / 2, 0.06, z0 + 3.5, m.carpet);
  furniture(ctx, 3.2, 0.7, 1.0, -hw / 2, z0 + 5.6, m.sofa);
  furniture(ctx, 1.4, 0.45, 0.8, -hw / 2, z0 + 3.3, m.table);
  furniture(ctx, 2.6, 0.55, 0.5, -hw / 2, z0 + 0.6, m.woodDark);
  furniture(ctx, 2.0, 0.8, 1.0, hw / 2, z0 + 3.5, m.table);
  furniture(ctx, 0.5, 1.1, 2.0, hw - 0.6, z0 + 6, m.wood);
  // pièce arrière : chambre + coffre
  furniture(ctx, 2.6, 0.55, 3.0, -hw / 2, z1 - 2.2, m.bed);
  furniture(ctx, 0.5, 1.0, 1.6, -hw + 0.6, z1 - 5, m.wood);
  furniture(ctx, 1.8, 0.8, 0.9, 1.5, z1 - 1.0, m.table);
  const T = LOOT_TABLES[house.type];
  lootAt(ctx, rng, 'tele', -hw / 2, 0.55, z0 + 0.6, s > 0 ? 0 : Math.PI);
  lootAt(ctx, rng, T, -hw / 2 - 0.3, 0.45, z0 + 3.3);
  lootAt(ctx, rng, T, hw / 2 - 0.5, 0.8, z0 + 3.5);
  lootAt(ctx, rng, T, hw / 2 + 0.5, 0.8, z0 + 3.5);
  lootAt(ctx, rng, T, hw - 0.6, 1.1, z0 + 6);
  lootAt(ctx, rng, ['montre', 'bijoux', 'telephone'], -hw + 0.6, 1.0, z1 - 5);
  lootAt(ctx, rng, ['ordinateur', 'tablette', 'vase'], 1.5, 0.8, z1 - 1.0);
  // tableaux aux murs
  const [px, pz] = ctx.tf(3, z1 - 0.15);
  spawnLoot(G, 'tableau', px, 1.3, pz, rng, s > 0 ? Math.PI : 0);
  if (big) { const [qx, qz] = ctx.tf(-2.5, mid + 0.15); spawnLoot(G, 'tableau', qx, 1.3, qz, rng, s > 0 ? 0 : Math.PI); }
  // coffre(s)-fort(s)
  const safes = big ? [[hw - 1.0, z1 - 1.0], [-hw + 1.0, mid + 1.2]] : [[hw - 1.0, z1 - 1.0]];
  for (const [sx, sz] of safes) {
    const mesh = furniture(ctx, 0.9, 1.1, 0.9, sx, sz, m.safe);
    const [wx, wz] = ctx.tf(sx, sz);
    const safe = { id: nid(G, 's'), kind: 'safe', open: false, mesh, pos: { x: wx, z: wz } };
    mesh.userData.inter = safe;
    G.rayMeshes.push(mesh);
    G.safes.push(safe);
    G.byId[safe.id] = safe;
  }
  // habitants
  const n = 1 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) occupant(ctx, house, rand(rng, -hw + 2, hw - 2), rand(rng, z0 + 2, z1 - 2));
  // caméras
  const cy = h - 0.4;
  const camPts = [[-hw - 0.15, z0 - 0.15, -0.6], [hw + 0.15, z0 - 0.15, 0.6], [hw + 0.15, z1 + 0.15, 2.4]];
  if (big) camPts.push([-hw - 0.15, z1 + 0.15, -2.4]);
  for (const [lx, lz, a] of camPts) {
    const [x, z] = ctx.tf(lx, lz);
    // direction locale (sin a, -cos a) -> monde
    const [dx, dz] = ctx.dir(Math.sin(a), -Math.cos(a));
    securityCamera(G, x, cy, z, Math.atan2(dx, dz));
  }
  // gardes
  const ng = Math.max(1, Math.round((big ? 2 : 1) * diff.guards));
  const loop = [[-13, 4], [13, 4], [13, 31], [-13, 31]].map(([a, b]) => { const [x, z] = ctx.tf(a, b); return { x, z }; });
  for (let i = 0; i < ng; i++) {
    const start = loop[(i * 2) % 4];
    G.npcSpawns.push({ type: 'guard', id: nid(G, 'n'), x: start.x, z: start.z, house, patrol: loop, patrolIndex: (i * 2 + 1) % 4 });
  }
  // cailloux dans le jardin
  for (let i = 0; i < 3; i++) {
    const [rx, rz] = ctx.tf(rand(rng, -13, 13), rand(rng, 2, 6.5));
    if (Math.abs(rx - ox) < 1.5) continue;
    placeRock(G, rx, rz);
  }
  // haies décoratives
  ctx.box(4, 1.0, 0.8, -9, 0, 2.5, m.hedge);
  ctx.box(4, 1.0, 0.8, 9, 0, 2.5, m.hedge);
  return house;
}

// =================================================================
//  CAMION (même modèle à la base et en mission)
// =================================================================
let mapTexture = null;
function getMapTexture() {
  if (mapTexture) return mapTexture;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#e8dcb5'; g.fillRect(0, 0, 512, 320);
  g.fillStyle = '#6b8f5a'; g.fillRect(20, 30, 220, 260);
  g.fillStyle = '#5a5f6b'; g.fillRect(272, 30, 220, 260);
  g.strokeStyle = '#333'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(20, 160); g.lineTo(240, 160); g.moveTo(272, 160); g.lineTo(492, 160); g.stroke();
  g.fillStyle = '#c0392b';
  for (let i = 0; i < 5; i++) { g.fillRect(35 + i * 42, 120, 24, 24); g.fillRect(35 + i * 42, 176, 24, 24); }
  g.fillStyle = '#ddd';
  for (let i = 0; i < 5; i++) { g.fillRect(285 + i * 42, 100, 30, 40); g.fillRect(285 + i * 42, 176, 30, 40); }
  g.fillStyle = '#111'; g.font = 'bold 26px sans-serif';
  g.fillText('VILLE', 85, 75); g.fillText('CENTRE', 330, 75);
  g.font = 'bold 18px sans-serif'; g.fillText('Clique pour ouvrir la carte', 140, 305);
  mapTexture = new THREE.CanvasTexture(c);
  mapTexture.colorSpace = THREE.SRGBColorSpace;
  return mapTexture;
}

let pcTexture = null;
function getPcTexture() {
  if (pcTexture) return pcTexture;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 160); gr.addColorStop(0, '#0d3b66'); gr.addColorStop(1, '#3a0d66');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#f4d35e'; g.fillRect(40, 50, 60, 60); g.fillStyle = '#ee964b'; g.fillRect(150, 50, 60, 60);
  g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText('OUTILS', 44, 128); g.fillText('FOURNIT.', 148, 128);
  pcTexture = new THREE.CanvasTexture(c);
  pcTexture.colorSpace = THREE.SRGBColorSpace;
  return pcTexture;
}

function buildTruck(G, tx, tz, rot) {
  const m = mats();
  const tf = rot === 0 ? (lx, lz) => [tx + lx, tz + lz] : (lx, lz) => [tx + lz, tz - lx];
  const ctx = new Ctx(G, tf, rot !== 0);
  const H = 2.7;
  ctx.box(2.8, 0.05, 6.2, 0, 0, 0, m.truckIn);
  wall(ctx, 'z', -1.4, -3.1, 3.1, H, 0.12, m.truck, []);
  wall(ctx, 'z', 1.4, -3.1, 3.1, H, 0.12, m.truck, []);
  wall(ctx, 'x', -3.1, -1.4, 1.4, H, 0.12, m.truck, []);
  ctx.box(2.92, 0.1, 6.3, 0, H, 0, m.truck);
  // portes arrière ouvertes
  ctx.box(1.3, 2.5, 0.06, -1.4 - 0.65, 0.1, 3.12, m.truck);
  ctx.box(1.3, 2.5, 0.06, 1.4 + 0.65, 0.1, 3.12, m.truck);
  // cabine
  ctx.box(2.8, 2.2, 2.2, 0, 0.3, -4.25, m.truckCab, { col: true, kind: 'truck' });
  ctx.box(2.4, 0.7, 0.05, 0, 1.6, -5.36, m.glass);
  // roues
  for (const [a, b] of [[-1.45, -4.2], [1.45, -4.2], [-1.45, 1.8], [1.45, 1.8], [-1.45, 0.6], [1.45, 0.6]]) ctx.box(0.25, 0.8, 0.8, a, 0, b, m.tire);
  // lumière intérieure
  const [lx, lz] = tf(0, 0);
  const light = new THREE.PointLight(0xffffff, 6, 7, 1.2);
  light.position.set(lx, 2.4, lz);
  G.scene.add(light);
  addBox(G, 0.4, 0.05, 0.4, lx, 2.6, lz, m.bulb);
  // carte au fond du camion
  const [mx, mz] = tf(0, -3.0);
  const [nx, nz] = ctx.dir(0, 1);
  const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.12), new THREE.MeshBasicMaterial({ map: getMapTexture() }));
  mapMesh.position.set(mx, 1.45, mz);
  mapMesh.rotation.y = Math.atan2(nx, nz);
  G.scene.add(mapMesh);
  mapMesh.userData.inter = { kind: 'map' };
  G.rayMeshes.push(mapMesh);
  // bureau + ordinateur
  furniture(ctx, 0.8, 0.8, 1.3, 0.95, -0.6, m.woodDark);
  const [sx, sz] = tf(0.98, -0.6);
  const [px, pz] = ctx.dir(-1, 0);
  const pc = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.47), new THREE.MeshBasicMaterial({ map: getPcTexture() }));
  pc.position.set(sx, 1.15, sz);
  pc.rotation.y = Math.atan2(px, pz);
  G.scene.add(pc);
  const [bx, bz] = tf(1.05, -0.6);
  addBox(G, rot ? 0.8 : 0.06, 0.52, rot ? 0.06 : 0.8, bx, 0.9, bz, m.black);
  pc.userData.inter = { kind: 'computer' };
  G.rayMeshes.push(pc);
  const [ix, iz] = tf(-0.3, -1.3);
  const [ex, ez] = tf(0, 4.8);
  const fwd = ctx.dir(0, 1);
  G.truck = {
    inside: { x: ix, z: iz, yaw: Math.atan2(-fwd[0], -fwd[1]) },
    outside: { x: ex, z: ez },
    bounds: worldRect(ctx, -1.4, -3.1, 1.4, 3.1),
  };
}

// =================================================================
//  SCÈNES
// =================================================================
function resetG(G) {
  G.colliders = []; G.rayMeshes = []; G.doors = []; G.windows = []; G.loot = []; G.safes = [];
  G.rocks = []; G.secCams = []; G.npcSpawns = []; G.houses = []; G.byId = {}; G.nextId = 1;
  G.depot = null;
}

function bounds(G, minX, maxX, minZ, maxZ) {
  const mk = (a, b, c, d) => G.colliders.push({ minX: a, maxX: b, minZ: c, maxZ: d, solid: true, sight: false, kind: 'bound', active: true });
  mk(minX - 2, minX, minZ, maxZ); mk(maxX, maxX + 2, minZ, maxZ); mk(minX, maxX, minZ - 2, minZ); mk(minX, maxX, maxZ, maxZ + 2);
}

function skyAndLights(G, night) {
  G.scene.background = new THREE.Color(night ? 0x070b18 : 0x1b2440);
  G.scene.fog = new THREE.Fog(night ? 0x070b18 : 0x1b2440, 25, night ? 110 : 140);
  G.scene.add(new THREE.HemisphereLight(0x5a6a9a, 0x1a1a22, night ? 0.9 : 1.6));
  const moon = new THREE.DirectionalLight(0x8899cc, night ? 0.5 : 0.9);
  moon.position.set(-30, 50, 20);
  G.scene.add(moon);
  // étoiles
  const pts = [];
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1, r = 300;
    pts.push(Math.cos(a) * r * Math.cos(e), Math.sin(e) * r, Math.sin(a) * r * Math.cos(e));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, fog: false }));
  G.scene.add(stars);
}

export function buildHub(G) {
  resetG(G);
  const m = mats();
  skyAndLights(G, false);
  addBox(G, 80, 0.1, 80, 0, -0.1, 0, m.grass);
  addBox(G, 30, 0.02, 34, 0, 0, 2, m.asphalt);
  // garage / maison de la base
  addBox(G, 24, 6, 8, 0, 0, -16, m.wallC, { col: true });
  addBox(G, 8, 4, 0.1, 0, 0, -11.95, m.metalLight);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(17, 3, 4, 1, true), m.roof);
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 8.6 / 24 * 1.0 + 0.1); roof.position.set(0, 7.5, -16);
  G.scene.add(roof);
  for (const x of [-8, 8]) addBox(G, 1.6, 1.3, 0.05, x, 2.8, -11.95, m.windowFar);
  // clôture
  const hedge = (w, d, x, z) => addBox(G, w, 1.4, d, x, 0, z, m.hedge, { col: true, kind: 'fence', sight: false });
  hedge(36, 0.8, 0, 19); hedge(0.8, 38, -18, 0); hedge(0.8, 38, 18, 0);
  tree(G, -14, 14); tree(G, 14, 15, 1.2); tree(G, -14, -6, 1.1);
  lamp(G, -9, 6, true); lamp(G, 9, 6, true); lamp(G, 0, 16, true);
  buildTruck(G, 0, 0, 0);
  // boîte de dépôt
  const depot = addBox(G, 1.8, 1.0, 1.3, 4.6, 0, 5.2, m.depot, { col: true, kind: 'depot', sight: false });
  addBox(G, 1.9, 0.12, 1.4, 4.6, 1.0, 5.2, m.depotLid);
  const dep = { kind: 'depot' };
  depot.userData.inter = dep;
  G.depot = dep;
  // panneau
  addBox(G, 0.1, 1.2, 0.1, 6.2, 0, 5.2, m.lampPost);
  bounds(G, -17.5, 17.5, -11.9, 18.5);
  G.spawn = { x: 0, z: 8.5, yaw: 0 };
  G.policeSpawns = [];
}

export function buildMission(G, mapType, seed, diff) {
  resetG(G);
  const m = mats();
  const rng = mulberry32(seed);
  const centre = mapType === 'centre';
  skyAndLights(G, true);
  const L = 132;
  addBox(G, L * 2 + 40, 0.1, 130, 0, -0.1, 0, centre ? m.asphalt : m.grass);
  addBox(G, L * 2, 0.02, 12, 0, 0, 0, m.road);
  addBox(G, L * 2, 0.08, 3, 0, 0, 7.5, m.sidewalk);
  addBox(G, L * 2, 0.08, 3, 0, 0, -7.5, m.sidewalk);
  for (let x = -L + 4; x < L; x += 8) addBox(G, 3, 0.03, 0.2, x, 0.01, 0, m.line);
  // lampadaires
  let i = 0;
  for (let x = -108; x <= 108; x += 24, i++) {
    const step = G.lowQ ? 4 : 2; // moins de lumières sur téléphone / tablette
    lamp(G, x, 7.2, i % step === 0);
    lamp(G, x + 12, -7.2, i % step === step / 2);
  }
  // maisons
  const n = 5;
  const xs = []; for (let k = 0; k < n; k++) xs.push(-((n - 1) / 2) * 34 + k * 34);
  const plan = [];
  for (const s of [1, -1]) for (const x of xs) plan.push({ s, x });
  // mélange des types selon la carte
  let types;
  if (centre) types = ['petite', 'riche', 'manoir', 'riche', 'petite', 'riche', 'manoir', 'riche', 'riche', 'petite'];
  else types = ['petite', 'petite', 'riche', 'petite', 'petite', 'petite', 'petite', 'petite', 'riche', 'petite'];
  // petit mélange déterministe
  for (let k = types.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [types[k], types[j]] = [types[j], types[k]]; }
  plan.forEach((p, k) => {
    const oz = p.s > 0 ? 9 : -9;
    const t = types[k];
    if (t === 'petite') buildSmallHouse(G, rng, p.x, oz, p.s, k);
    else buildRichHouse(G, rng, p.x, oz, p.s, t === 'manoir', diff);
  });
  // décor lointain (immeubles en centre-ville, arbres en ville)
  for (let x = -130; x <= 130; x += 14) {
    for (const s of [1, -1]) {
      if (centre) {
        const h = 10 + rng() * 25;
        addBox(G, 11, h, 8, x, 0, s * 52, m.building);
        for (let y = 3; y < h - 2; y += 4) if (rng() < 0.5) addBox(G, 2, 1.4, 0.1, x + rand(rng, -3, 3), y, s * 47.95, m.windowFar);
      } else if (rng() < 0.8) tree(G, x + rand(rng, -3, 3), s * rand(rng, 46, 54), 1 + rng() * 0.6);
    }
  }
  bounds(G, -L, L, -44.5, 44.5);
  buildTruck(G, -112, 0, 1);
  G.spawn = { x: G.truck.inside.x, z: G.truck.inside.z, yaw: G.truck.inside.yaw };
  G.policeSpawns = [{ x: 125, z: 2 }, { x: -125, z: -2 }, { x: 0, z: 3 }];
}
