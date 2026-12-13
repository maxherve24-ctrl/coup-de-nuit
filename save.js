// Sauvegarde du profil dans le navigateur (localStorage)
import { START_MONEY, xpForNext } from './config.js';

const KEY = 'coupdenuit_profil_v1';

function fresh() {
  return {
    name: '',
    id: 'p' + Math.random().toString(36).slice(2, 10),
    money: START_MONEY,
    level: 1,
    xp: 0,
    tools: {},                 // { crochet: true, ... }
    disruptorCharges: 0,
    supplies: { ammo: 0, medkit: 0, zipties: 0 },
    depot: [],                 // objets dans la boîte : [{item, value}]
    difficulty: 'moyen',
    stats: { missions: 0, stolen: 0, earned: 0 },
  };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const p = Object.assign(fresh(), JSON.parse(raw));
    p.supplies = Object.assign({ ammo: 0, medkit: 0, zipties: 0 }, p.supplies);
    return p;
  } catch (e) {
    return fresh();
  }
}

export function saveProfile(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* navigation privée */ }
}

export function resetProfile() {
  try { localStorage.removeItem(KEY); } catch (e) {}
}

// Ajoute de l'XP, renvoie le nombre de niveaux gagnés
export function addXp(p, amount) {
  p.xp += Math.round(amount);
  let gained = 0;
  while (p.xp >= xpForNext(p.level)) {
    p.xp -= xpForNext(p.level);
    p.level++;
    gained++;
  }
  return gained;
}
