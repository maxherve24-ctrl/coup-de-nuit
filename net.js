// ===============================================================
//  MULTIJOUEUR (Firebase Realtime Database)
//  Salons avec un code à 5 lettres. L'hôte lance la mission,
//  les amis du salon arrivent automatiquement dans la même ville.
// ===============================================================
import { firebaseConfig } from './firebase-config.js';
import { makeCode } from './utils.js';

const V = '10.12.2';
let fb = null; // { db, ref, set, update, push, onValue, onChildAdded, onDisconnect, remove, get, query, orderByChild, startAt }

export function netConfigured() {
  return firebaseConfig.apiKey && firebaseConfig.apiKey !== 'A_REMPLIR';
}

async function loadFirebase() {
  if (fb) return fb;
  const app = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const dbm = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`);
  const a = app.initializeApp(firebaseConfig);
  fb = { db: dbm.getDatabase(a), ...dbm };
  return fb;
}

export class Net {
  constructor(profile, handlers) {
    this.profile = profile;
    this.me = profile.id;
    this.h = handlers;      // { onPlayers, onEvent, onRoom, onError }
    this.code = null;
    this.room = null;
    this.players = {};
    this.unsubs = [];
    this.lastSend = 0;
  }

  get isHost() { return this.room && this.room.host === this.me; }

  async create() {
    const f = await loadFirebase();
    let code = makeCode();
    for (let i = 0; i < 5; i++) {
      const snap = await f.get(f.ref(f.db, 'rooms/' + code + '/meta'));
      if (!snap.exists()) break;
      code = makeCode();
    }
    await f.set(f.ref(f.db, 'rooms/' + code + '/meta'), { host: this.me, phase: 'hub', created: Date.now() });
    await this.join(code);
    return code;
  }

  async join(code) {
    const f = await loadFirebase();
    code = code.trim().toUpperCase();
    const snap = await f.get(f.ref(f.db, 'rooms/' + code + '/meta'));
    if (!snap.exists()) throw new Error('Salon introuvable');
    this.code = code;
    this.joinTime = Date.now();
    const meRef = f.ref(f.db, `rooms/${code}/players/${this.me}`);
    await f.set(meRef, { name: this.profile.name, level: this.profile.level, t: Date.now() });
    f.onDisconnect(meRef).remove();
    this.unsubs.push(f.onValue(f.ref(f.db, `rooms/${code}/meta`), (s) => {
      this.room = s.val();
      if (!this.room) return;
      // si l'hôte part, le premier joueur restant devient l'hôte
      this.h.onRoom && this.h.onRoom(this.room);
    }));
    this.unsubs.push(f.onValue(f.ref(f.db, `rooms/${code}/players`), (s) => {
      const all = s.val() || {};
      this.players = {};
      for (const [id, p] of Object.entries(all)) if (id !== this.me) this.players[id] = p;
      if (this.room && !all[this.room.host]) {
        const ids = Object.keys(all).sort();
        if (ids[0] === this.me) f.update(f.ref(f.db, `rooms/${code}/meta`), { host: this.me });
      }
      this.h.onPlayers && this.h.onPlayers(this.players, all);
    }));
    const q = f.query(f.ref(f.db, `rooms/${code}/events`), f.orderByChild('t'), f.startAt(this.joinTime));
    this.unsubs.push(f.onChildAdded(q, (s) => {
      const e = s.val();
      if (!e || e.from === this.me) return;
      this.h.onEvent && this.h.onEvent(e);
    }));
    return code;
  }

  sendState(state, now) {
    if (!this.code || !fb) return;
    if (now - this.lastSend < 100) return;
    this.lastSend = now;
    fb.update(fb.ref(fb.db, `rooms/${this.code}/players/${this.me}`), { ...state, name: this.profile.name, level: this.profile.level, t: Date.now() });
  }

  event(type, data) {
    if (!this.code || !fb) return;
    fb.push(fb.ref(fb.db, `rooms/${this.code}/events`), { type, data: data || {}, from: this.me, seed: this.seed || 0, t: Date.now() });
  }

  startMission(map, seed, difficulty) {
    if (!this.code || !fb || !this.isHost) return;
    fb.update(fb.ref(fb.db, `rooms/${this.code}/meta`), { phase: 'mission', map, seed, difficulty, startedAt: Date.now() });
  }

  endMission() {
    if (!this.code || !fb || !this.isHost) return;
    fb.update(fb.ref(fb.db, `rooms/${this.code}/meta`), { phase: 'hub' });
  }

  async leave() {
    if (!this.code || !fb) return;
    this.unsubs.forEach((u) => { try { u(); } catch (e) {} });
    this.unsubs = [];
    await fb.remove(fb.ref(fb.db, `rooms/${this.code}/players/${this.me}`));
    this.code = null; this.room = null; this.players = {};
  }
}
