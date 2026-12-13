// ===============================================================
//  INTERFACE : menus, carte, ordinateur, boîte de dépôt
// ===============================================================
import { TOOLS, SUPPLIES, ITEMS, DIFFICULTIES, CENTRE_VILLE_LEVEL, DEPOT_CAPACITY, GAME_NAME, xpForNext, DISRUPTOR_CHARGES } from './config.js';
import { money } from './utils.js';

const ov = document.getElementById('overlay');
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };

export let current = null; // nom de la fenêtre ouverte
export function show(name, html) { current = name; ov.innerHTML = html; ov.classList.remove('hidden'); }
export function hide() { current = null; ov.classList.add('hidden'); ov.innerHTML = ''; }
export function isOpen() { return current !== null; }

// ---------- Surnom ----------
export function nameScreen(cur, onDone, canCancel) {
  show('name', `<div class="panel">
    <h1>${GAME_NAME}</h1>
    <p class="sub">${cur ? 'Change ton surnom' : 'Première partie ! Choisis ton surnom de cambrioleur.'}</p>
    <input id="nm" class="txt" maxlength="16" placeholder="Ton surnom" value="${esc(cur || '')}" />
    <div class="err" id="nmErr"></div>
    <div class="row">${canCancel ? '<button class="btn" id="nmCancel">Annuler</button>' : ''}<button class="btn primary" id="nmOk">Valider</button></div>
  </div>`);
  const input = $('nm');
  setTimeout(() => input.focus(), 50);
  const ok = () => {
    const v = input.value.trim();
    if (v.length < 2) { $('nmErr').textContent = 'Au moins 2 caractères'; return; }
    onDone(v);
  };
  on('nmOk', ok);
  on('nmCancel', () => onDone(null));
  input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); };
}

// ---------- Menu principal ----------
export function mainMenu(p, netInfo, h) {
  const diffs = Object.entries(DIFFICULTIES).map(([k, d]) => `<button class="btn ${p.difficulty === k ? 'sel' : ''}" data-diff="${k}">${d.label}</button>`).join('');
  const room = netInfo.code ? `<div class="card"><b>👥 Salon ${esc(netInfo.code)}</b> — ${netInfo.isHost ? 'tu es l\'hôte' : 'hôte : ' + esc(netInfo.hostName || '?')}<br><span class="muted">${netInfo.names.map(esc).join(', ')}</span></div>` : '';
  show('menu', `<div class="panel">
    <h1>${GAME_NAME}</h1>
    <p class="sub">Jeu de cambriolage — reste discret, la nuit t'appartient.</p>
    <div class="card profile">
      <div>Surnom<b>${esc(p.name)}</b></div>
      <div>Niveau<b>${p.level}</b></div>
      <div>Argent<b>${money(p.money)}</b></div>
    </div>
    <p class="muted" style="text-align:center;margin-top:12px">Difficulté</p>
    <div class="row">${diffs}</div>
    ${room}
    <div class="row"><button class="btn primary" id="mPlay">${h.inGame ? 'REPRENDRE' : 'JOUER'}</button></div>
    <div class="row">
      <button class="btn" id="mFriends">👥 Jouer avec des amis</button>
      <button class="btn" id="mName">✏️ Surnom</button>
    </div>
    <div class="row muted" style="align-items:center">Sensibilité <input type="range" id="mSens" min="0.3" max="3" step="0.1" value="${h.sens}" /></div>
    <div class="row"><button class="btn small" id="mReset">Réinitialiser la sauvegarde</button></div>
  </div>`);
  ov.querySelectorAll('[data-diff]').forEach((b) => b.onclick = () => h.onDiff(b.dataset.diff));
  on('mPlay', h.onPlay);
  on('mFriends', h.onFriends);
  on('mName', h.onRename);
  on('mReset', () => { if (confirm('Effacer toute ta progression ?')) h.onReset(); });
  $('mSens').oninput = (e) => h.onSens(parseFloat(e.target.value));
}

// ---------- Amis ----------
export function friendsScreen(info, h) {
  let body;
  if (!info.configured) {
    body = `<div class="card">Le mode amis utilise <b>Firebase</b> (gratuit).<br><br>
      Remplis le fichier <code>js/firebase-config.js</code> avec la config de ton projet Firebase (voir le README), puis remets le jeu en ligne.
      Ensuite : un joueur crée un salon, les autres tapent le code.</div>`;
  } else if (!info.code) {
    body = `<div class="row"><button class="btn green" id="fCreate">Créer un salon</button></div>
      <p class="sub" style="margin:14px 0 6px">ou rejoindre avec un code</p>
      <input id="fCode" class="txt" maxlength="5" placeholder="CODE" style="text-transform:uppercase" />
      <div class="row"><button class="btn" id="fJoin">Rejoindre</button></div>`;
  } else {
    body = `<div class="card" style="text-align:center">Code du salon<br><b style="font-size:42px;letter-spacing:8px;color:#f4d35e">${esc(info.code)}</b><br><span class="muted">Donne ce code à tes amis</span></div>
      <div class="card"><b>Joueurs</b><br>${info.names.map(esc).join('<br>')}</div>
      <p class="muted">L'hôte choisit la ville sur la carte du camion et appuie sur JOUER : tout le monde arrive dans la même ville.</p>
      <div class="row"><button class="btn" id="fLeave">Quitter le salon</button></div>`;
  }
  show('friends', `<div class="panel"><h2>👥 Jouer avec des amis</h2>${body}<div class="err" id="fErr">${esc(info.error || '')}</div>
    <div class="row"><button class="btn" id="fBack">Retour</button></div></div>`);
  on('fCreate', h.onCreate);
  on('fJoin', () => h.onJoin($('fCode').value));
  on('fLeave', h.onLeave);
  on('fBack', h.onBack);
  const c = $('fCode'); if (c) c.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') h.onJoin(c.value); };
}

// ---------- Carte du camion ----------
export function mapScreen(s, h) {
  let body;
  if (s.inMission) {
    body = `<div class="card" style="text-align:center;font-size:18px">Mission en cours : <b>${s.mapType === 'centre' ? 'Centre-ville' : 'Ville'}</b><br>
      <span class="muted">Sac : ${s.invCount}/5 objets — reviens à la maison pour les vendre dans la boîte.</span></div>
      <div class="row"><button class="btn primary" id="mpHome">🏠 Revenir à la maison</button></div>`;
  } else {
    const lockC = s.level < CENTRE_VILLE_LEVEL;
    const zone = (id, title, icons, desc, locked) => `<div class="zone ${id} ${s.sel === id ? 'sel' : ''} ${locked ? 'locked' : ''}" data-zone="${id}">
        <div class="houses">${icons}</div><h3>${title}</h3><div class="muted">${desc}</div>
        ${locked ? `<div style="color:#ff7675;font-weight:700">🔒 Niveau ${CENTRE_VILLE_LEVEL} requis</div>` : ''}</div>`;
    let play;
    if (s.inRoom && !s.isHost) {
      play = s.roomMission ? `<button class="btn primary" id="mpJoin">Rejoindre la mission de l'hôte</button>` : `<button class="btn" disabled>Seul l'hôte lance la mission</button>`;
    } else play = `<button class="btn primary" id="mpPlay" ${s.sel ? '' : 'disabled'}>JOUER</button>`;
    body = `<div class="citymap">
        ${zone('ville', 'Ville', '🏠🏠🏡🏠🏠', 'Petites maisons, peu de sécurité. Quelques maisons riches.', false)}
        ${zone('centre', 'Centre-ville', '🏛️🏰🏛️📹💂', 'Grosses maisons, caméras, gardes, coffres-forts. Butin x1,3.', lockC)}
      </div>
      <p class="muted" style="text-align:center;margin-top:10px">Difficulté : <b>${DIFFICULTIES[s.difficulty].label}</b> (à changer dans le menu, touche Échap)</p>
      <div class="row">${play}</div>`;
  }
  show('map', `<div class="panel"><h2>🗺️ Carte</h2>${body}<div class="row"><button class="btn" id="mpClose">Fermer</button></div></div>`);
  ov.querySelectorAll('[data-zone]').forEach((z) => z.onclick = () => { if (!z.classList.contains('locked')) h.onSelect(z.dataset.zone); });
  on('mpPlay', h.onPlay);
  on('mpJoin', h.onJoin);
  on('mpHome', h.onHome);
  on('mpClose', h.onClose);
}

// ---------- Ordinateur ----------
export function pcScreen(s, h) {
  const p = s.profile;
  const bar = `<div class="pcbar"><span>💻 ${s.app === 'desktop' ? 'Bureau' : s.app === 'outils' ? 'Outils' : 'Fournitures'}</span>
    <span style="color:#7dff9a">${money(p.money)} · Niv. ${p.level}</span>
    <span>${s.app !== 'desktop' ? '<button class="btn small" id="pcBack">◀ Bureau</button> ' : ''}<button class="btn small" id="pcClose">✕ Fermer</button></span></div>`;
  let body = '';
  if (s.app === 'desktop') {
    body = `<div class="apps">
      <div class="app" id="appTools"><div class="ico" style="background:#f4d35e">🧰</div>Outils</div>
      <div class="app" id="appSup"><div class="ico" style="background:#ee964b">📦</div>Fournitures</div></div>`;
  } else if (s.app === 'outils') {
    body = '<div class="shop">' + Object.entries(TOOLS).map(([k, t]) => {
      const owned = !!p.tools[k];
      const locked = p.level < t.level;
      let status = owned ? `<span class="own">✔ Possédé${k === 'perturbateur' ? ` (${p.disruptorCharges}/${DISRUPTOR_CHARGES} appels)` : ''}</span>` : locked ? `<span class="lock">🔒 Niveau ${t.level}</span>` : '';
      const btn = owned ? '' : `<button class="btn small green" data-buy="${k}" ${locked || p.money < t.price ? 'disabled' : ''}>Acheter</button>`;
      return `<div class="item"><div class="t">${t.icon} ${t.name}</div><div class="muted">${t.desc}</div><div class="p">${money(t.price)}</div>${status}${btn}</div>`;
    }).join('') + '</div>';
  } else {
    body = '<div class="shop">' + Object.entries(SUPPLIES).map(([k, t]) => {
      const locked = p.level < t.level;
      const have = p.supplies[t.key] || 0;
      return `<div class="item"><div class="t">${t.icon} ${t.name}</div><div class="muted">${t.desc}</div><div class="p">${money(t.price)}</div>
        <span class="own">Tu en as : ${have}${t.key === 'ammo' ? ' balles' : ''}</span>${locked ? `<span class="lock">🔒 Niveau ${t.level}</span>` : ''}
        <button class="btn small green" data-sup="${k}" ${locked || p.money < t.price ? 'disabled' : ''}>Acheter</button></div>`;
    }).join('') + '</div>';
  }
  show('pc', `<div class="pc">${bar}${body}<div class="err" id="pcMsg">${s.msg || ''}</div></div>`);
  on('pcClose', h.onClose);
  on('pcBack', () => h.onApp('desktop'));
  on('appTools', () => h.onApp('outils'));
  on('appSup', () => h.onApp('fournitures'));
  ov.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => h.onBuyTool(b.dataset.buy));
  ov.querySelectorAll('[data-sup]').forEach((b) => b.onclick = () => h.onBuySupply(b.dataset.sup));
}

// ---------- Boîte de dépôt ----------
export function depotScreen(s, h) {
  const p = s.profile;
  const total = p.depot.reduce((a, b) => a + b.value, 0);
  const list = p.depot.length ? p.depot.map((o) => `<div>${esc(ITEMS[o.item].name)}<br><b style="color:#7dff9a">${money(o.value)}</b></div>`).join('') : '<span class="muted">La boîte est vide.</span>';
  const inv = s.inv.length ? s.inv.map((o) => esc(ITEMS[o.item].name)).join(', ') : 'rien';
  show('depot', `<div class="panel"><h2>📦 Boîte de dépôt (${p.depot.length}/${DEPOT_CAPACITY})</h2>
    <div class="card">Dans ton sac : <b>${inv}</b></div>
    <div class="row"><button class="btn" id="dpPut" ${s.inv.length && p.depot.length < DEPOT_CAPACITY ? '' : 'disabled'}>⬇️ Déposer mes objets</button></div>
    <div class="loot-list">${list}</div>
    <div class="card" style="text-align:center">Valeur totale : <b style="color:#7dff9a;font-size:22px">${money(total)}</b> · XP gagnée : ${Math.round(total / 5)}</div>
    <div class="row"><button class="btn green primary" id="dpSell" ${p.depot.length ? '' : 'disabled'}>💰 Tout vendre</button></div>
    <div class="row"><button class="btn" id="dpClose">Fermer</button></div></div>`);
  on('dpPut', h.onPut);
  on('dpSell', h.onSell);
  on('dpClose', h.onClose);
}

// ---------- Pause / échec ----------
export function pauseScreen(h) {
  show('pause', `<div class="panel" style="width:min(420px,94vw)"><h2 style="text-align:center">⏸️ Pause</h2>
    <div class="row"><button class="btn primary" id="psResume">Reprendre</button></div>
    <div class="row"><button class="btn" id="psMenu">Menu (difficulté, amis…)</button></div></div>`);
  on('psResume', h.onResume);
  on('psMenu', h.onMenu);
}

export function failScreen(reason, lost, h) {
  show('fail', `<div class="panel" style="width:min(460px,94vw);text-align:center"><h2>🚓 ${esc(reason)}</h2>
    <p class="sub">${lost ? `Tu as perdu les ${lost} objets de ton sac.` : 'Tu n\'avais rien dans ton sac.'}</p>
    <div class="row"><button class="btn primary" id="flOk">Retour à la maison</button></div></div>`);
  on('flOk', h.onOk);
}
