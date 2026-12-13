// ===============================================================
//  COUP DE NUIT — boucle de jeu principale
// ===============================================================
import * as THREE from 'three';
import {
  TOOLS, SUPPLIES, ITEMS, DIFFICULTIES, INVENTORY_SLOTS, DEPOT_CAPACITY, CENTRE_VILLE_LEVEL,
  POLICE_DELAY, POLICE_SEARCH, DOWNED_TIME, NOISE, XP_PER_DOLLAR, xpForNext, DISRUPTOR_CHARGES,
} from './config.js';
import { loadProfile, saveProfile, addXp, resetProfile } from './save.js';
import { buildHub, buildMission, openDoor, openWindow, spawnLoot, mats } from './world.js';
import { NPC, updateSecurityCameras, updateProjectiles, throwRock, destroyCamera, policeCar, makeLabel } from './ai.js';
import { Net, netConfigured } from './net.js';
import { resolveCircle, clamp, money, mulberry32 } from './utils.js';
import * as UI from './ui.js';
import { sfx } from './sfx.js';

// ---------------- Rendu ----------------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.25 : 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 400);
camera.rotation.order = 'YXZ';
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});
if (isTouch) document.body.classList.add('touch');

// lampe torche du joueur
const flash = new THREE.SpotLight(0xfff4dd, 0, 26, 0.45, 0.5, 1.2);
flash.position.set(0.2, -0.15, 0);
const flashTarget = new THREE.Object3D();
flashTarget.position.set(0, 0, -5);
camera.add(flash); camera.add(flashTarget); flash.target = flashTarget;

// ---------------- État ----------------
const profile = loadProfile();
const G = {
  scene: new THREE.Scene(), camera, profile,
  diff: DIFFICULTIES[profile.difficulty] || DIFFICULTIES.moyen, lootMul: 1,
  npcs: [], projectiles: [], police: { phase: 'none' }, policeSearchTime: POLICE_SEARCH,
  net: null, mode: 'menu', mapType: null, seed: 0, remote: {}, sfx,
};
G.lowQ = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const player = {
  x: 0, z: 0, yaw: 0, pitch: 0, crouch: false, sprint: false, hp: 100, inv: [], inMission: false,
  downed: false, downTimer: 0, local: true, eyeH: 1.6, stepT: 0, lastHit: 0, rocks: 0, sel: 'mains', light: false, bob: 0,
};
G.player = player;
let sens = parseFloat(localStorage.getItem('cdn_sens') || '1');
let mapSel = 'ville';
let pcApp = 'desktop';
let pcMsg = '';
let useCd = 0;
let hold = null;
let paused = false;
let netError = '';

function save() { saveProfile(profile); }

// ---------------- Messages ----------------
const toastsEl = document.getElementById('toasts');
function toast(msg, type = '') {
  const d = document.createElement('div');
  d.className = 'toast ' + type;
  d.textContent = msg;
  toastsEl.appendChild(d);
  while (toastsEl.children.length > 4) toastsEl.firstChild.remove();
  setTimeout(() => d.remove(), 3500);
}
G.toast = toast;
G.houseAt = (x, z) => {
  for (const h of G.houses) { const b = h.bounds; if (b && x > b.minX - 0.4 && x < b.maxX + 0.4 && z > b.minZ - 0.4 && z < b.maxZ + 0.4) return h; }
  return null;
};

// ===============================================================
//  SCÈNES
// ===============================================================
function newScene() {
  // on libère l'ancienne scène
  G.scene.traverse((o) => { if (o.isPointLight || o.isSpotLight) o.dispose && o.dispose(); });
  G.scene = new THREE.Scene();
  G.scene.add(camera);
  G.npcs = []; G.projectiles = []; G.police = { phase: 'none' };
  sfx.siren(false);
  for (const id in G.remote) delete G.remote[id];
  hold = null;
}

function placePlayer() {
  player.x = G.spawn.x; player.z = G.spawn.z; player.yaw = G.spawn.yaw; player.pitch = 0;
  player.hp = 100; player.downed = false; player.crouch = false;
}

function enterHub() {
  newScene();
  G.mode = 'hub'; G.mapType = null; G.seed = 0;
  if (G.net) G.net.seed = 0;
  player.inMission = false;
  player.rocks = 0;
  buildHub(G);
  placePlayer();
  showHud();
}

function startMission(mapType, seed, difficulty) {
  newScene();
  G.mode = 'mission'; G.mapType = mapType; G.seed = seed;
  G.diff = DIFFICULTIES[difficulty] || G.diff;
  G.lootMul = G.diff.lootMul * (mapType === 'centre' ? 1.3 : 1);
  if (G.net) G.net.seed = seed;
  buildMission(G, mapType, seed, G.diff);
  for (const s of G.npcSpawns) G.npcs.push(new NPC(G, s));
  placePlayer();
  player.inMission = true;
  player.rocks = 0;
  profile.stats.missions++;
  save();
  showHud();
  toast(mapType === 'centre' ? '🌃 Centre-ville — attention aux caméras et aux gardes' : '🌙 Ville — sors du camion et trouve une maison', 'gold');
}

function returnHome() {
  const n = player.inv.length;
  if (G.net && G.net.isHost) G.net.endMission();
  enterHub();
  toast(n ? `🏠 De retour à la maison avec ${n} objet(s). Dépose-les dans la boîte !` : '🏠 De retour à la maison', 'ok');
}

function fail(reason) {
  const lost = player.inv.length;
  player.inv = [];
  player.inMission = false;
  exitLock();
  UI.failScreen(reason, lost, { onOk: () => { UI.hide(); enterHub(); } });
}

// ===============================================================
//  POLICE
// ===============================================================
G.policeCall = (caller) => {
  const at = caller.lastSeen || caller.pos || { x: player.x, z: player.z };
  if (G.police.phase !== 'none') {
    G.police.lastKnown = { x: at.x, z: at.z };
    if (G.police.phase === 'search') G.police.timer = G.policeSearchTime;
    return;
  }
  if (profile.tools.perturbateur && profile.disruptorCharges > 0) {
    profile.disruptorCharges--;
    if (profile.disruptorCharges <= 0) { delete profile.tools.perturbateur; toast('📡 Appel bloqué ! Ton perturbateur est maintenant cassé.', 'gold'); }
    else toast(`📡 Appel à la police bloqué par le perturbateur (${profile.disruptorCharges} restant${profile.disruptorCharges > 1 ? 's' : ''})`, 'gold');
    save();
    return;
  }
  startPolice(at.x, at.z);
  if (G.net) G.net.event('police', { x: at.x, z: at.z });
};

function startPolice(x, z) {
  if (G.mode !== 'mission') return;
  if (G.police.phase !== 'none') { G.police.lastKnown = { x, z }; if (G.police.phase === 'search') G.police.timer = G.policeSearchTime; return; }
  G.police = { phase: 'coming', timer: POLICE_DELAY, lastKnown: { x, z }, units: [], car: null };
  sfx.siren(true);
  toast('🚨 La police a été appelée ! Elle arrive dans 5 secondes', 'danger');
}

function updatePolice(dt) {
  const P = G.police;
  if (P.phase === 'none') return;
  if (P.car) {
    P.car.t += dt;
    const on = Math.floor(P.car.t * 6) % 2;
    P.car.light.color.setHex(on ? 0xff2020 : 0x2050ff);
  }
  if (P.phase === 'coming') {
    P.timer -= dt;
    if (P.timer <= 0) {
      const lk = P.lastKnown;
      const side = lk.x > 0 ? -1 : 1;
      const cx = clamp(lk.x + side * 20, -120, 120), cz = lk.z >= 0 ? 2.8 : -2.8;
      P.car = policeCar(G, cx, cz);
      for (let i = 0; i < G.diff.policeCount; i++) {
        const u = new NPC(G, { type: 'police', id: 'p' + i, x: cx + (i - 1) * 1.2, z: cz + (cz > 0 ? 2 : -2) });
        u.path = [{ x: lk.x + (Math.random() - 0.5) * 6, z: lk.z + (Math.random() - 0.5) * 6 }];
        G.npcs.push(u); P.units.push(u);
      }
      P.phase = 'search'; P.timer = G.policeSearchTime;
      toast('🚓 La police est là ! Cache-toi pendant 30 secondes', 'danger');
    }
  } else if (P.phase === 'search') {
    const chasing = P.units.some((u) => u.active && u.state === 'chase' && u.seen);
    if (!chasing) P.timer -= dt;
    if (P.units.every((u) => !u.active)) P.timer -= dt * 2; // tous neutralisés
    if (P.timer <= 0) {
      P.phase = 'leaving'; P.timer = 5;
      for (const u of P.units) if (u.active) { u.state = 'leave'; u.path = [{ x: P.car.group.position.x, z: P.car.group.position.z }]; u.setIcon(''); }
    }
  } else if (P.phase === 'leaving') {
    P.timer -= dt;
    if (P.timer <= 0) {
      for (const u of P.units) { u.remove(); }
      G.npcs = G.npcs.filter((n) => n.type !== 'police');
      G.scene.remove(P.car.group);
      G.police = { phase: 'none' };
      sfx.siren(false);
      for (const n of G.npcs) if (n.type === 'guard' && n.state === 'chase') { n.state = 'patrol'; n.sawPlayer = false; n.suspicion = 0; }
      toast('😮‍💨 La police est partie', 'ok');
    }
  }
}

// ===============================================================
//  JOUEUR : dégâts, bruit
// ===============================================================
const dmgEl = document.getElementById('damage');
G.damagePlayer = (amount, src) => {
  if (player.downed || !player.inMission) return;
  player.hp -= amount;
  if (performance.now() - player.lastHit > 400) sfx.hurt();
  player.lastHit = performance.now();
  dmgEl.style.opacity = '1';
  clearTimeout(dmgEl._t); dmgEl._t = setTimeout(() => dmgEl.style.opacity = '0', 180);
  if (player.hp <= 0) {
    player.hp = 0;
    const friendAlive = G.net && Object.values(G.net.players).some((p) => p.inMission && p.seed === G.seed && !p.downed);
    if (friendAlive) {
      player.downed = true; player.downTimer = DOWNED_TIME; player.crouch = false;
      toast('🩸 Tu es à terre ! Un ami doit te réanimer avec un kit médical', 'danger');
    } else fail(src === 'garde' ? 'Le garde t\'a mis K.O.' : 'La police t\'a eu…');
  }
};

G.noise = (x, z, r, silentLocal, fromNet) => {
  for (const n of G.npcs) n.hear(x, z, r);
  if (!fromNet && G.net && r >= 8) G.net.event('noise', { x, z, r });
};

function makeNoise(r) { G.noise(player.x, player.z, r); noiseFlash = 0.4; }
let noiseFlash = 0;

// ===============================================================
//  ENTRÉES (clavier / souris)
// ===============================================================
const keys = {};
let ePressed = false;
let usePressed = false;
let useHeld = false;

function lockPointer() { if (!isTouch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); }
function exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

window.addEventListener('keydown', (e) => {
  if (UI.isOpen()) {
    if (UI.current === 'name' || UI.current === 'fail') return;
    if (e.code === 'Escape' || (e.code === 'KeyE' && ['map', 'pc', 'depot'].includes(UI.current))) { closeWindow(); }
    return;
  }
  if (G.mode === 'menu') return;
  keys[e.code] = true;
  if (e.code === 'KeyE' && !e.repeat) ePressed = true;
  if (e.code === 'KeyC' || e.code === 'ControlLeft') player.crouch = !player.crouch;
  if (e.code === 'KeyF') player.light = !player.light;
  if (e.code === 'KeyG' && !e.repeat) { if (player.rocks > 0) doThrow(); else toast('Pas de caillou. Ramasse-en dans les jardins.'); }
  if (e.code.startsWith('Digit')) {
    const i = parseInt(e.code.slice(5)) - 1;
    const list = hotbarItems();
    if (list[i]) player.sel = list[i].id;
  }
  if (e.code === 'Escape') openPause();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

canvas.addEventListener('mousedown', (e) => {
  if (UI.isOpen() || G.mode === 'menu') return;
  sfx.unlock();
  if (document.pointerLockElement !== canvas && !isTouch) { lockPointer(); return; }
  if (e.button === 0) { usePressed = true; useHeld = true; }
  if (e.button === 2) { if (player.rocks > 0) doThrow(); }
});
window.addEventListener('mouseup', () => { useHeld = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || player.downed) return;
  player.yaw -= e.movementX * 0.0022 * sens;
  player.pitch = clamp(player.pitch - e.movementY * 0.0022 * sens, -1.45, 1.45);
});
window.addEventListener('wheel', (e) => {
  if (UI.isOpen() || G.mode === 'menu') return;
  const list = hotbarItems();
  let i = list.findIndex((x) => x.id === player.sel);
  i = (i + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length;
  player.sel = list[i].id;
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && !UI.isOpen() && (G.mode === 'hub' || G.mode === 'mission') && !isTouch) openPause();
});

// ---------------- Tactile ----------------
const touchEl = document.getElementById('touch');
const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
let lookId = null, lookLast = null;
function setupTouch() {
  const joyEl = document.getElementById('joy'), knob = document.getElementById('joyKnob'), look = document.getElementById('lookZone');
  joyEl.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0]; const r = joyEl.getBoundingClientRect();
    joy.id = t.identifier; joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; e.preventDefault();
  }, { passive: false });
  const moveJoy = (t) => {
    let dx = t.clientX - joy.cx, dy = t.clientY - joy.cy; const d = Math.hypot(dx, dy), max = 55;
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    joy.x = dx / max; joy.y = dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  window.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joy.id) moveJoy(t);
      if (t.identifier === lookId && lookLast) {
        player.yaw -= (t.clientX - lookLast.x) * 0.006 * sens;
        player.pitch = clamp(player.pitch - (t.clientY - lookLast.y) * 0.006 * sens, -1.45, 1.45);
        lookLast = { x: t.clientX, y: t.clientY };
      }
    }
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; }
      if (t.identifier === lookId) { lookId = null; lookLast = null; }
    }
  };
  window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
  look.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; lookId = t.identifier; lookLast = { x: t.clientX, y: t.clientY }; e.preventDefault(); }, { passive: false });
  const btn = (id, down, up) => {
    const b = document.getElementById(id);
    b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); down(b); }, { passive: false });
    b.addEventListener('touchend', (e) => { e.preventDefault(); up && up(b); }, { passive: false });
  };
  window.addEventListener('touchstart', () => sfx.unlock(), { once: true });
  btn('tE', () => { keys.KeyE = true; ePressed = true; }, () => { keys.KeyE = false; });
  btn('tUse', () => { usePressed = true; useHeld = true; }, () => { useHeld = false; });
  btn('tCrouch', (b) => { player.crouch = !player.crouch; });
  btn('tRun', (b) => { player.sprint = !player.sprint; });
  btn('tLight', () => { player.light = !player.light; });
  btn('tPause', () => openPause());
}
if (isTouch) setupTouch();

// ===============================================================
//  HOTBAR / OBJETS
// ===============================================================
function hotbarItems() {
  const l = [{ id: 'mains', icon: '✋', name: 'Mains' }];
  for (const k of ['batte', 'tazer', 'hache', 'pistolet']) if (profile.tools[k]) l.push({ id: k, icon: TOOLS[k].icon, name: k === 'pistolet' ? `${profile.supplies.ammo} balles` : TOOLS[k].name.split(' ')[0] });
  if (player.rocks > 0) l.push({ id: 'caillou', icon: '🪨', name: `x${player.rocks}` });
  if (profile.supplies.zipties > 0) l.push({ id: 'serre', icon: '➰', name: `x${profile.supplies.zipties}` });
  if (profile.supplies.medkit > 0) l.push({ id: 'medkit', icon: '🩹', name: `x${profile.supplies.medkit}` });
  return l;
}

// ===============================================================
//  VISÉE / INTERACTIONS
// ===============================================================
const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);
function visible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function aim(maxDist) {
  raycaster.setFromCamera(center, camera);
  raycaster.far = maxDist;
  const hits = raycaster.intersectObjects(G.rayMeshes, false);
  for (const h of hits) {
    const inter = h.object.userData.inter;
    if (inter) {
      if (inter.taken || inter.removed) continue;
      if (inter.kind === 'npc' && !G.npcs.includes(inter)) continue;
      if (!visible(h.object)) continue;
      return { inter, dist: h.distance, point: h.point };
    }
    if (h.object.userData.col && h.object.userData.col.active && h.object.userData.col.kind !== 'furn') return null;
  }
  return null;
}

function takeLoot(l, fromNet) {
  if (l.taken) return;
  l.taken = true;
  G.scene.remove(l.mesh);
  if (!fromNet) {
    player.inv.push({ item: l.item, value: l.value });
    profile.stats.stolen++;
    toast(`+ ${ITEMS[l.item].name} (${money(l.value)})`, 'gold');
    sfx.pick();
    if (G.net) G.net.event('loot', { id: l.id });
  }
}

function openSafe(safe, fromNet) {
  if (safe.open) return;
  safe.open = true;
  safe.mesh.material = mats().metalLight;
  let h = 0; for (const c of safe.id) h = (h * 31 + c.charCodeAt(0)) | 0;
  const rng = mulberry32(G.seed ^ h);
  const n = 2 + Math.floor(rng() * 2);
  const tbl = ['liasse', 'lingot', 'diamants', 'montre', 'liasse'];
  for (let k = 0; k < n; k++) {
    spawnLoot(G, tbl[Math.floor(rng() * tbl.length)], safe.pos.x + (k - 1) * 0.28, 1.1, safe.pos.z, rng, 0, safe.id + '_' + k);
  }
  if (!fromNet) { toast('🔓 Coffre-fort ouvert !', 'gold'); sfx.unlocked(); if (G.net) G.net.event('safe', { id: safe.id }); }
}

// Que peut-on faire avec la chose visée ?
function interaction(hit) {
  if (!hit) return null;
  const o = hit.inter, T = profile.tools;
  const far = hit.dist > 2.6;
  switch (o.kind) {
    case 'loot':
      if (far) return null;
      if (player.inv.length >= INVENTORY_SLOTS) return { text: `Sac plein (${INVENTORY_SLOTS}/${INVENTORY_SLOTS}) — retourne au camion et rentre à la maison` };
      return { text: `[E] Voler : ${ITEMS[o.item].name} — ${money(o.value)}`, act: () => takeLoot(o) };
    case 'rock':
      if (far) return null;
      return { text: '[E] Ramasser un caillou', act: () => { o.taken = true; G.scene.remove(o.mesh); player.rocks++; player.sel = 'caillou'; if (G.net) G.net.event('rock', { id: o.id }); } };
    case 'door': case 'gate': {
      if (far || o.open) return null;
      const name = o.kind === 'gate' ? 'portail' : 'porte';
      if (T.crochet) return { text: `[E maintenir] Crocheter le ${name} (silencieux)`, hold: o.pickTime, act: () => { openDoor(o); sfx.unlocked(); toast('🔓 Ouvert sans bruit', 'ok'); if (G.net) G.net.event('door', { id: o.id }); } };
      if (o.material === 'metal') return { text: `Portail en métal : il faut une pince à crochet (ordinateur du camion)` };
      return { text: `Verrouillé — clic pour frapper et casser (BRUYANT) ${o.hits}/${o.hitsToBreak}` };
    }
    case 'window':
      if (far || o.state !== 'intact') return null;
      if (T.coupeVerre) return { text: '[E maintenir] Découper la vitre (silencieux)', hold: 2, act: () => { openWindow(o); sfx.unlocked(); toast('🔷 Vitre découpée', 'ok'); if (G.net) G.net.event('window', { id: o.id }); } };
      return { text: 'Fenêtre — clic pour casser la vitre (TRÈS BRUYANT) ou achète un coupe-verre' };
    case 'safe':
      if (far || o.open) return null;
      if (T.torche) return { text: '[E maintenir] Ouvrir le coffre-fort à la torche', hold: 6, noisy: true, act: () => openSafe(o) };
      return { text: 'Coffre-fort : il faut une torche à souder (niveau 9)' };
    case 'map': if (far) return null; return { text: '[E] Ouvrir la carte', act: openMap };
    case 'computer': if (far) return null; return { text: "[E] Utiliser l'ordinateur", act: openPc };
    case 'depot': if (far) return null; return { text: '[E] Ouvrir la boîte de dépôt', act: openDepot };
    case 'camera': return { text: o.active ? '📹 Caméra — lance un caillou dessus (G / clic droit)' : 'Caméra détruite' };
    case 'npc':
      if (far || o.dead) return null;
      if (o.incapType === 'tied' && o.incap > 0) return { text: 'Attaché·e (' + Math.ceil(o.incap) + ' s)' };
      if (profile.supplies.zipties > 0) return { text: `[E] Attacher avec un serre-câble (${profile.supplies.zipties})`, act: () => tieNpc(o) };
      return null;
    case 'remote':
      if (far) return null;
      if (!o.downed) return null;
      if (profile.supplies.medkit > 0) return { text: `[E maintenir] Réanimer ${o.name} (kit médical)`, hold: 3, act: () => { profile.supplies.medkit--; save(); G.net.event('revive', { target: o.id }); toast(`🩹 ${o.name} est réanimé !`, 'ok'); } };
      return { text: `${o.name} est à terre — il faut un kit médical` };
  }
  return null;
}

function tieNpc(n) {
  if (profile.supplies.zipties <= 0) return;
  if (n.applyHit('tie')) { profile.supplies.zipties--; save(); toast('➰ Personne attachée pour 3 minutes', 'ok'); }
}

// ---------------- Utiliser l'objet en main (clic) ----------------
function hitBreakable(o, power, isAxe) {
  if (o.kind === 'window' && o.state === 'intact') {
    openWindow(o, true);
    sfx.glass();
    makeNoise(NOISE.breakGlass);
    toast('💥 Vitre cassée ! Ça a fait beaucoup de bruit', 'danger');
    if (G.net) G.net.event('window', { id: o.id, broken: 1 });
    return true;
  }
  if ((o.kind === 'door' || o.kind === 'gate') && !o.open) {
    if (o.material === 'metal') { toast('Trop solide : il faut une pince à crochet'); return true; }
    o.hits += power;
    o.pivot.rotation.y = (Math.random() - 0.5) * 0.06;
    makeNoise(isAxe ? NOISE.axe : NOISE.hit);
    sfx.hit();
    if (o.hits >= o.hitsToBreak) {
      openDoor(o, true);
      sfx.breakWood();
      makeNoise(NOISE.breakWood);
      toast('💥 ' + (o.kind === 'gate' ? 'Portail' : 'Porte') + ' cassé(e) !', 'danger');
      if (G.net) G.net.event('door', { id: o.id, broken: 1 });
    }
    return true;
  }
  return false;
}

function doThrow() {
  if (player.rocks <= 0) return;
  player.rocks--;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.y += 0.12; dir.normalize();
  const from = camera.position.clone().addScaledVector(dir, 0.4);
  throwRock(G, from, dir);
  if (player.rocks <= 0 && player.sel === 'caillou') player.sel = 'mains';
}

function useItem() {
  if (useCd > 0 || player.downed) return;
  const sel = player.sel;
  if (sel === 'caillou') { doThrow(); useCd = 0.4; return; }
  if (sel === 'pistolet') {
    if (profile.supplies.ammo <= 0) { toast('Plus de balles ! Achète une boîte de balles à l\'ordinateur.'); useCd = 0.4; return; }
    profile.supplies.ammo--; save();
    useCd = 0.35;
    makeNoise(NOISE.gun);
    sfx.gun();
    muzzle = 0.06;
    const h = aim(70);
    if (h && h.inter.kind === 'npc') h.inter.applyHit('gun');
    else if (h) hitBreakable(h.inter, 1, false);
    return;
  }
  if (sel === 'tazer') {
    useCd = 1.5;
    zap = 0.12;
    sfx.zap();
    const h = aim(7);
    if (h && h.inter.kind === 'npc') { if (h.inter.applyHit('taser')) toast('⚡ Endormi pour 1 minute', 'ok'); }
    else toast('Tazer : raté');
    return;
  }
  if (sel === 'serre') {
    useCd = 0.3;
    const h = aim(2.6);
    if (h && h.inter.kind === 'npc' && !h.inter.dead) tieNpc(h.inter); else toast('Vise une personne de près');
    return;
  }
  if (sel === 'medkit') {
    useCd = 0.3;
    const h = aim(2.6);
    if (!(h && h.inter.kind === 'remote' && h.inter.downed)) toast('Le kit médical sert à réanimer un ami à terre (maintiens E sur lui)');
    return;
  }
  // corps à corps : mains, batte, hache
  const h = aim(2.6);
  swing = 0.25;
  sfx.swing();
  useCd = sel === 'mains' ? 0.45 : sel === 'batte' ? 0.7 : 0.9;
  if (!h) return;
  const o = h.inter;
  if (['map', 'computer', 'depot'].includes(o.kind)) { const it = interaction(h); it && it.act && it.act(); return; }
  if (o.kind === 'npc') {
    if (sel === 'batte' || sel === 'hache') { if (o.applyHit('bat')) toast('🏏 Assommé pour 15 secondes', 'ok'); }
    else { o.applyHit('punch'); toast('👊 Coup de poing : sonné 3 secondes'); }
    makeNoise(NOISE.hit * 0.6);
    return;
  }
  if (o.kind === 'door' || o.kind === 'gate') {
    if (sel === 'hache') hitBreakable(o, 4, true);
    else hitBreakable(o, sel === 'batte' ? 2 : 1, false);
    return;
  }
  if (o.kind === 'window') hitBreakable(o, 1, false);
}
let swing = 0, muzzle = 0, zap = 0;

// ===============================================================
//  FENÊTRES (carte, ordinateur, dépôt, pause, menu)
// ===============================================================
function closeWindow() {
  UI.hide();
  if (G.mode === 'menu') { openMenu(); return; }
  paused = false;
  lockPointer();
}

function openMap() {
  exitLock();
  if (mapSel === 'centre' && profile.level < CENTRE_VILLE_LEVEL) mapSel = 'ville';
  const room = G.net && G.net.room;
  UI.mapScreen({
    inMission: G.mode === 'mission', mapType: G.mapType, invCount: player.inv.length, level: profile.level, sel: mapSel,
    difficulty: profile.difficulty, inRoom: !!(G.net && G.net.code), isHost: !G.net || !G.net.code || G.net.isHost,
    roomMission: room && room.phase === 'mission',
  }, {
    onSelect: (z) => { mapSel = z; openMap(); },
    onPlay: () => {
      const seed = (Math.random() * 1e9) | 0;
      UI.hide();
      if (G.net && G.net.code) G.net.startMission(mapSel, seed, profile.difficulty);
      startMission(mapSel, seed, profile.difficulty);
      lockPointer();
    },
    onJoin: () => { const r = G.net.room; UI.hide(); startMission(r.map, r.seed, r.difficulty); lockPointer(); },
    onHome: () => { UI.hide(); returnHome(); lockPointer(); },
    onClose: closeWindow,
  });
}

function openPc() {
  exitLock();
  UI.pcScreen({ profile, app: pcApp, msg: pcMsg }, {
    onApp: (a) => { pcApp = a; pcMsg = ''; openPc(); },
    onClose: () => { pcApp = 'desktop'; pcMsg = ''; closeWindow(); },
    onBuyTool: (k) => {
      const t = TOOLS[k];
      if (profile.tools[k] || profile.level < t.level || profile.money < t.price) return;
      profile.money -= t.price; profile.tools[k] = true;
      if (k === 'perturbateur') profile.disruptorCharges = DISRUPTOR_CHARGES;
      pcMsg = `<span style="color:#7dff9a">✔ ${t.name} acheté(e) !</span>`;
      save(); openPc();
    },
    onBuySupply: (k) => {
      const s = SUPPLIES[k];
      if (profile.level < s.level || profile.money < s.price) return;
      profile.money -= s.price; profile.supplies[s.key] = (profile.supplies[s.key] || 0) + s.amount;
      pcMsg = `<span style="color:#7dff9a">✔ ${s.name} acheté(e) !</span>`;
      save(); openPc();
    },
  });
}

function openDepot() {
  exitLock();
  UI.depotScreen({ profile, inv: player.inv }, {
    onPut: () => {
      let n = 0;
      while (player.inv.length && profile.depot.length < DEPOT_CAPACITY) { profile.depot.push(player.inv.shift()); n++; }
      if (player.inv.length) toast('La boîte est pleine (50 objets) : vends d\'abord !', 'danger');
      save(); openDepot();
    },
    onSell: () => {
      const total = profile.depot.reduce((a, b) => a + b.value, 0);
      if (!total) return;
      profile.money += total;
      profile.stats.earned += total;
      const before = profile.level;
      const lv = addXp(profile, total * XP_PER_DOLLAR);
      profile.depot = [];
      save();
      toast(`💰 Vendu pour ${money(total)} !`, 'gold');
      sfx.cash();
      if (lv) levelUpMsg(before, profile.level);
      openDepot();
    },
    onClose: closeWindow,
  });
}

function levelUpMsg(from, to) {
  toast(`⭐ NIVEAU ${to} !`, 'gold');
  setTimeout(() => sfx.level(), 400);
  for (const [k, t] of Object.entries(TOOLS)) if (t.level > from && t.level <= to) toast(`🔓 Débloqué : ${t.name}`, 'ok');
  for (const [k, t] of Object.entries(SUPPLIES)) if (t.level > from && t.level <= to) toast(`🔓 Débloqué : ${t.name}`, 'ok');
  if (from < CENTRE_VILLE_LEVEL && to >= CENTRE_VILLE_LEVEL) toast('🔓 Débloqué : le Centre-ville !', 'ok');
}

function openPause() {
  if (UI.isOpen() || G.mode === 'menu') return;
  paused = true;
  exitLock();
  UI.pauseScreen({ onResume: () => { UI.hide(); paused = false; lockPointer(); }, onMenu: () => openMenu(true) });
}

function netInfo() {
  const n = G.net;
  if (!n || !n.code) return { code: null, names: [] };
  const all = [profile.name, ...Object.values(n.players).map((p) => p.name)];
  const host = n.room && (n.room.host === profile.id ? profile.name : (n.players[n.room.host] || {}).name);
  return { code: n.code, isHost: n.isHost, hostName: host, names: all };
}

function openMenu(inGame) {
  exitLock();
  const wasGame = inGame || G.mode !== 'menu';
  UI.mainMenu(profile, netInfo(), {
    inGame: wasGame, sens,
    onPlay: () => { UI.hide(); paused = false; if (G.mode === 'menu') enterHub(); lockPointer(); },
    onDiff: (d) => { profile.difficulty = d; if (G.mode !== 'mission') G.diff = DIFFICULTIES[d]; save(); openMenu(wasGame); },
    onFriends: () => openFriends(wasGame),
    onRename: () => UI.nameScreen(profile.name, (v) => { if (v) { profile.name = v; save(); } openMenu(wasGame); }, true),
    onReset: () => { resetProfile(); location.reload(); },
    onSens: (v) => { sens = v; localStorage.setItem('cdn_sens', String(v)); },
  });
}

function openFriends(wasGame) {
  const info = { ...netInfo(), configured: netConfigured(), error: netError };
  UI.friendsScreen(info, {
    onCreate: async () => {
      try { ensureNet(); netError = ''; await G.net.create(); } catch (e) { netError = 'Erreur : ' + e.message; }
      openFriends(wasGame);
    },
    onJoin: async (code) => {
      try { ensureNet(); netError = ''; await G.net.join(code); } catch (e) { netError = e.message === 'Salon introuvable' ? 'Code introuvable' : 'Erreur : ' + e.message; }
      openFriends(wasGame);
    },
    onLeave: async () => { await G.net.leave(); openFriends(wasGame); },
    onBack: () => openMenu(wasGame),
  });
}

// ===============================================================
//  MULTIJOUEUR
// ===============================================================
function ensureNet() {
  if (G.net) return;
  G.net = new Net(profile, {
    onRoom: (room) => {
      if (room.phase === 'mission' && room.seed && room.seed !== G.seed && G.mode === 'hub' && !G.net.isHost) {
        UI.hide();
        toast("👥 L'hôte a lancé la mission, c'est parti !", 'gold');
        startMission(room.map, room.seed, room.difficulty);
      }
      if (UI.current === 'friends' || UI.current === 'menu') refreshCurrent();
    },
    onPlayers: () => { if (UI.current === 'friends') refreshCurrent(); },
    onEvent: onNetEvent,
  });
}
function refreshCurrent() {
  if (UI.current === 'friends') openFriends(G.mode !== 'menu');
}

function onNetEvent(e) {
  const d = e.data || {};
  if (e.type !== 'revive' && e.seed !== G.seed) return;
  if (G.mode !== 'mission' && e.type !== 'revive') return;
  const o = G.byId[d.id];
  switch (e.type) {
    case 'loot': if (o) takeLoot(o, true); break;
    case 'rock': if (o && !o.taken) { o.taken = true; G.scene.remove(o.mesh); } break;
    case 'door': if (o) openDoor(o, !!d.broken); break;
    case 'window': if (o) openWindow(o, !!d.broken); break;
    case 'safe': if (o) openSafe(o, true); break;
    case 'cam': if (o) destroyCamera(G, o, true); break;
    case 'npc': { const n = G.npcs.find((x) => x.id === d.id); if (n) n.applyHit(d.k, true); break; }
    case 'police': startPolice(d.x, d.z); break;
    case 'noise': G.noise(d.x, d.z, d.r, false, true); break;
    case 'revive':
      if (d.target === profile.id && player.downed) { player.downed = false; player.hp = 40; toast('🩹 Un ami t\'a réanimé !', 'ok'); }
      break;
  }
}

function updateRemotes(dt) {
  if (!G.net || !G.net.code) return [];
  const list = [];
  const seen = new Set();
  for (const [id, p] of Object.entries(G.net.players)) {
    const here = G.mode === 'mission' && p.inMission && p.seed === G.seed && typeof p.x === 'number';
    if (!here) continue;
    seen.add(id);
    let r = G.remote[id];
    if (!r) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 10), new THREE.MeshLambertMaterial({ color: 0x2ecc71 }));
      body.position.y = 0.8; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }));
      head.position.y = 1.62; g.add(head);
      const label = makeLabel(p.name || 'Ami', '#7dff9a');
      label.position.y = 2.25; g.add(label);
      G.scene.add(g);
      r = G.remote[id] = { group: g, body, x: p.x, z: p.z, kind: 'remote', id, name: p.name };
      body.userData.inter = r; head.userData.inter = r;
      G.rayMeshes.push(body, head);
    }
    r.name = p.name; r.downed = !!p.downed;
    r.x += (p.x - r.x) * Math.min(1, dt * 10);
    r.z += (p.z - r.z) * Math.min(1, dt * 10);
    r.group.position.set(r.x, 0, r.z);
    r.group.rotation.y = p.yaw || 0;
    r.group.rotation.x = p.downed ? -Math.PI / 2 : 0;
    r.group.position.y = p.downed ? 0.3 : 0;
    r.group.scale.y = p.crouch ? 0.7 : 1;
    list.push({ x: r.x, z: r.z, crouch: !!p.crouch, downed: !!p.downed, inMission: true, light: !!p.light, local: false });
  }
  for (const id of Object.keys(G.remote)) if (!seen.has(id)) { G.scene.remove(G.remote[id].group); G.remote[id].removed = true; delete G.remote[id]; }
  return list;
}

// ===============================================================
//  HUD
// ===============================================================
const $ = (id) => document.getElementById(id);
const hud = $('hud');
function showHud() {
  hud.classList.remove('hidden');
  if (isTouch) touchEl.classList.remove('hidden');
}
function hideHud() { hud.classList.add('hidden'); touchEl.classList.add('hidden'); }

let hudT = 0;
function updateHud(it) {
  $('prompt').textContent = it ? it.text : '';
  $('crosshair').className = it && (it.act || it.hold) ? 'target' : '';
  const hb = $('holdBar');
  if (hold && hold.need) { hb.style.display = 'block'; $('holdFill').style.width = (hold.t / hold.need * 100) + '%'; } else hb.style.display = 'none';
  $('hpfill').style.width = player.hp + '%';
  $('hptxt').textContent = Math.ceil(player.hp) + ' PV';
  hudT -= 1;
  if (hudT > 0) return;
  hudT = 6; // le reste toutes les 6 images
  $('hudName').textContent = profile.name;
  $('hudMoney').textContent = money(profile.money);
  $('lvl').textContent = `Niveau ${profile.level} — ${profile.xp}/${xpForNext(profile.level)} XP`;
  $('xpfill').style.width = (profile.xp / xpForNext(profile.level) * 100) + '%';
  const tools = [];
  if (profile.tools.crochet) tools.push('🗝️'); if (profile.tools.coupeVerre) tools.push('🔷'); if (profile.tools.torche) tools.push('🔥');
  if (profile.tools.perturbateur) tools.push(`📡${profile.disruptorCharges}`);
  if (profile.supplies.medkit) tools.push(`🩹${profile.supplies.medkit}`);
  $('hudTools').textContent = tools.join('  ');
  // sac
  let inv = '';
  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    const o = player.inv[i];
    inv += `<div class="slot ${o ? 'full' : ''}">${o ? ITEMS[o.item].name : ''}</div>`;
  }
  $('inv').innerHTML = inv;
  $('stance').textContent = (player.crouch ? '🧎 Accroupi (silencieux)' : player.sprint || keys.ShiftLeft ? '🏃 Course (bruyant)' : '🚶 Debout') + (player.light ? ' · 🔦' : '') + (noiseFlash > 0 ? ' · 🔊 BRUIT' : '');
  // hotbar
  const list = hotbarItems();
  if (!list.find((x) => x.id === player.sel)) player.sel = 'mains';
  $('hotbar').innerHTML = list.map((x, i) => `<div class="hb ${x.id === player.sel ? 'sel' : ''}" data-sel="${x.id}"><i>${i + 1}</i>${x.icon}<small>${x.name}</small></div>`).join('');
  // alertes
  const al = $('alertBox');
  const callers = G.npcs.filter((n) => n.calling && n.active);
  if (G.police.phase === 'coming') { al.className = ''; al.textContent = `🚨 Police dans ${Math.ceil(G.police.timer)} s`; }
  else if (G.police.phase === 'search') { al.className = ''; al.textContent = `🚓 La police te cherche : ${Math.ceil(G.police.timer)} s`; }
  else if (callers.length) { al.className = ''; al.textContent = `📞 Quelqu'un appelle la police ! ${Math.max(0, Math.min(...callers.map((c) => c.callTimer))).toFixed(1)} s`; }
  else al.textContent = '';
  $('missionLabel').textContent = G.mode === 'mission' ? `${G.mapType === 'centre' ? '🌃 Centre-ville' : '🌙 Ville'} · ${G.diff.label}` : '🏠 À la maison';
  // amis
  const fb = $('friendsBox');
  if (G.net && G.net.code) {
    fb.innerHTML = `👥 ${G.net.code}<br>` + Object.values(G.net.players).map((p) => `${p.downed ? '🩸' : p.inMission ? '🟢' : '🏠'} ${String(p.name || '?').replace(/</g, '')}`).join('<br>');
  } else fb.textContent = '';
  const dn = $('downed');
  if (player.downed) { dn.classList.remove('hidden'); dn.innerHTML = `🩸 À TERRE<br><span style="font-size:16px">Un ami doit te réanimer avec un kit médical — ${Math.ceil(player.downTimer)} s</span>`; }
  else dn.classList.add('hidden');
}
$('hotbar').addEventListener('click', (e) => { const el = e.target.closest('[data-sel]'); if (el) player.sel = el.dataset.sel; });
$('hotbar').addEventListener('touchstart', (e) => { const el = e.target.closest('[data-sel]'); if (el) { player.sel = el.dataset.sel; e.preventDefault(); } }, { passive: false });

// ===============================================================
//  BOUCLE
// ===============================================================
let last = performance.now();
const tmpDir = new THREE.Vector3();

function updatePlayer(dt) {
  if (player.downed) {
    player.downTimer -= dt;
    if (player.downTimer <= 0) { player.downed = false; fail('Tu n\'as pas été réanimé à temps'); }
    player.eyeH += (0.35 - player.eyeH) * Math.min(1, dt * 6);
    return;
  }
  let mx = 0, mz = 0;
  if (keys.KeyW || keys.ArrowUp) mz += 1;
  if (keys.KeyS || keys.ArrowDown) mz -= 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.id !== null) { mx += joy.x; mz -= joy.y; }
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const sprint = (keys.ShiftLeft || keys.ShiftRight || player.sprint) && !player.crouch;
  const speed = player.crouch ? 1.8 : sprint ? 6.2 : 3.8;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const vx = (fx * mz + rx * mx) * speed, vz = (fz * mz + rz * mx) * speed;
  player.x += vx * dt; player.z += vz * dt;
  resolveCircle(player, 0.33, G.colliders);
  const moving = len > 0.1;
  if (moving) {
    player.bob += dt * (sprint ? 13 : player.crouch ? 6 : 9);
    player.stepT += dt;
    const iv = sprint ? 0.32 : 0.5;
    if (player.stepT > iv) {
      player.stepT = 0;
      if (!player.crouch && G.mode === 'mission') G.noise(player.x, player.z, sprint ? NOISE.sprint : NOISE.walk);
    }
  }
  player.eyeH += ((player.crouch ? 1.0 : 1.62) - player.eyeH) * Math.min(1, dt * 10);
  // regain de santé
  if (player.hp < 100 && performance.now() - player.lastHit > 6000) player.hp = Math.min(100, player.hp + dt * 4);
}

function updateCamera() {
  camera.position.set(player.x, player.eyeH + Math.sin(player.bob) * 0.04, player.z);
  camera.rotation.set(player.downed ? 0.3 : player.pitch, player.yaw, player.downed ? 0.6 : 0);
  flash.intensity = player.light ? 40 : 0;
}

// petit visuel de l'objet en main
const handGroup = new THREE.Group();
camera.add(handGroup);
handGroup.position.set(0.3, -0.28, -0.6);
let handFor = null;
function updateHand(dt) {
  if (handFor !== player.sel) {
    handFor = player.sel;
    handGroup.clear();
    const m = mats();
    const add = (w, h, d, mat, x = 0, y = 0, z = 0, rx = 0) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); k.position.set(x, y, z); k.rotation.x = rx; handGroup.add(k); };
    switch (player.sel) {
      case 'batte': add(0.06, 0.06, 0.7, m.wood, 0, 0.05, -0.25, 0.5); break;
      case 'hache': add(0.05, 0.05, 0.6, m.wood, 0, 0, -0.2, 0.5); add(0.03, 0.2, 0.15, m.metalLight, 0, 0.16, -0.46, 0.5); break;
      case 'tazer': add(0.08, 0.1, 0.22, m.black); add(0.05, 0.03, 0.03, new THREE.MeshBasicMaterial({ color: 0xffee00 }), 0, 0.02, -0.12); break;
      case 'pistolet': add(0.06, 0.08, 0.26, m.black, 0, 0.02, -0.05); add(0.05, 0.14, 0.06, m.black, 0, -0.07, 0.05); break;
      case 'caillou': { const k = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07, 0), m.rock); handGroup.add(k); break; }
      case 'serre': add(0.12, 0.01, 0.12, m.white); break;
      case 'medkit': add(0.2, 0.14, 0.08, m.white); add(0.1, 0.03, 0.09, m.red); add(0.03, 0.1, 0.09, m.red); break;
      default: break; // mains nues : rien à afficher
    }
  }
  swing = Math.max(0, swing - dt);
  muzzle = Math.max(0, muzzle - dt);
  zap = Math.max(0, zap - dt);
  handGroup.rotation.x = swing > 0 ? -Math.sin(swing / 0.25 * Math.PI) * 0.9 : 0;
  handGroup.position.z = -0.6 + (muzzle > 0 ? 0.05 : 0);
  handGroup.visible = !player.downed && !UI.isOpen();
}

function tick(dt, now) {
  const frozen = (paused || UI.isOpen()) && !(G.net && G.net.code); // en multijoueur le monde continue
  if (frozen) return;
  useCd -= dt;
  noiseFlash -= dt;
  if (!UI.isOpen()) updatePlayer(dt);
  const remotes = updateRemotes(dt);
  if (G.mode === 'mission') {
    const players = [player, ...remotes];
    for (const n of G.npcs) n.update(dt, players);
    updateSecurityCameras(G, dt, players);
    updateProjectiles(G, dt);
    updatePolice(dt);
  }
  // interactions
  let it = null;
  if (!UI.isOpen() && !player.downed) {
    updateCamera();
    camera.updateMatrixWorld();
    const hit = aim(8);
    it = interaction(hit);
    if (it && it.hold) {
      if (keys.KeyE) {
        if (!hold || hold.target !== hit.inter) hold = { target: hit.inter, t: 0, need: it.hold, nt: 0 };
        hold.t += dt;
        if (it.noisy) { hold.nt += dt; if (hold.nt > 1) { hold.nt = 0; makeNoise(NOISE.torch); } }
        if (hold.t >= hold.need) { hold = null; it.act(); }
      } else hold = null;
    } else {
      hold = null;
      if (ePressed && it && it.act) it.act();
    }
    if (usePressed) useItem();
  }
  ePressed = false; usePressed = false;
  updateHud(it);
  if (G.net && G.net.code) G.net.sendState({ x: +player.x.toFixed(2), z: +player.z.toFixed(2), yaw: +player.yaw.toFixed(2), crouch: player.crouch, downed: player.downed, inMission: player.inMission, seed: G.seed, light: player.light }, now);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.mode !== 'menu') tick(dt, now);
  if (G.mode !== 'menu') updateCamera();
  updateHand(dt);
  renderer.render(G.scene, camera);
}

// ===============================================================
//  DÉMARRAGE
// ===============================================================
function boot() {
  document.getElementById('loading').remove();
  // scène de fond du menu
  buildHub(G);
  G.scene.add(camera);
  camera.position.set(7, 3, 12);
  camera.lookAt(0, 1, 0);
  player.x = 7; player.z = 12; player.eyeH = 3;
  player.yaw = Math.atan2(7, 12); player.pitch = -0.15;
  G.mode = 'menu';
  hideHud();
  if (!profile.name) UI.nameScreen('', (v) => { profile.name = v; save(); openMenu(false); }, false);
  else openMenu(false);
  requestAnimationFrame(frame);
}

boot();
