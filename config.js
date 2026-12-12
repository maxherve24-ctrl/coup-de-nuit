// ===============================================================
//  CONFIG DU JEU — tu peux modifier les prix, niveaux, valeurs ici
// ===============================================================

export const GAME_NAME = 'COUP DE NUIT';

export const START_MONEY = 250;
export const INVENTORY_SLOTS = 5;   // objets volés qu'on peut porter
export const DEPOT_CAPACITY = 50;   // objets max dans la boîte de dépôt

// --- Outils (achetés une fois, restent à toi) ---
export const TOOLS = {
  crochet:      { name: 'Pince à crochet',       price: 150,   level: 1,  icon: '🗝️', desc: 'Ouvre les portes et portails sans bruit (maintenir E).' },
  coupeVerre:   { name: 'Coupe-verre',           price: 400,   level: 2,  icon: '🔷', desc: 'Découpe les fenêtres sans bruit pour entrer (maintenir E).' },
  batte:        { name: 'Batte de baseball',     price: 100,   level: 1,  icon: '🏏', desc: 'Assomme une personne pendant 15 secondes.', weapon: true },
  tazer:        { name: 'Tazer',                 price: 500,   level: 1,  icon: '⚡', desc: 'Endort une personne pendant 1 minute.', weapon: true },
  torche:       { name: 'Torche à souder',       price: 1200,  level: 9,  icon: '🔥', desc: 'Ouvre les coffres-forts (maintenir E).' },
  hache:        { name: 'Hache',                 price: 2500,  level: 10, icon: '🪓', desc: 'Casse tout ce qui est en bois (portes, portails).', weapon: true },
  pistolet:     { name: 'Pistolet',              price: 25000, level: 10, icon: '🔫', desc: 'Neutralise définitivement. Il faut des balles.', weapon: true },
  perturbateur: { name: 'Perturbateur de réseau', price: 6000, level: 20, icon: '📡', desc: 'Bloque les appels à la police. Marche pour 3 appels puis casse.' },
};

// --- Fournitures (consommables, ne prennent pas de place) ---
export const SUPPLIES = {
  balles:     { name: 'Boîte de 30 balles', price: 3000, level: 10, icon: '📦', amount: 30, key: 'ammo',    desc: '30 balles pour le pistolet.' },
  kitMedical: { name: 'Kit médical',        price: 200,  level: 1,  icon: '🩹', amount: 1,  key: 'medkit',  desc: 'Réanime un ami mis à terre par la police.' },
  serreCable: { name: 'Serre-câble',        price: 300,  level: 1,  icon: '➰', amount: 1,  key: 'zipties', desc: 'Attache une personne 3 minutes : elle ne peut plus appeler.' },
};

export const DISRUPTOR_CHARGES = 3;

// --- Objets volables (valeur de base en $) ---
export const ITEMS = {
  telephone:  { name: 'Téléphone',        value: 75 },
  enceinte:   { name: 'Enceinte',         value: 90 },
  tablette:   { name: 'Tablette',         value: 180 },
  console:    { name: 'Console de jeu',   value: 250 },
  bijoux:     { name: 'Bijoux',           value: 220 },
  tele:       { name: 'Télévision',       value: 320 },
  ordinateur: { name: 'Ordinateur port.', value: 450 },
  vase:       { name: 'Vase ancien',      value: 380 },
  montre:     { name: 'Montre de luxe',   value: 1500 },
  tableau:    { name: 'Tableau de maître',value: 2200 },
  liasse:     { name: 'Liasse de billets',value: 1200 },
  lingot:     { name: "Lingot d'or",      value: 2500 },
  diamants:   { name: 'Diamants',         value: 3500 },
};

// Ce qu'on trouve selon le type de maison
export const LOOT_TABLES = {
  petite:  ['telephone','telephone','enceinte','tablette','console','bijoux','tele','ordinateur'],
  riche:   ['ordinateur','tele','console','bijoux','vase','montre','tableau','tablette','telephone'],
  manoir:  ['vase','montre','tableau','tableau','bijoux','ordinateur','montre'],
  coffre:  ['liasse','lingot','diamants','montre','liasse'],
};

// --- Niveaux ---
// XP gagnée = valeur vendue / 5. XP pour passer du niveau n à n+1 :
export function xpForNext(level) { return 150 + level * 100; }
export const XP_PER_DOLLAR = 1 / 5;
export const CENTRE_VILLE_LEVEL = 10;

// --- Difficultés ---
export const DIFFICULTIES = {
  facile:    { label: 'Facile',    vision: 10, notice: 1.2,  policeDps: 6,  policeCount: 2, guards: 0.6, lootMul: 1.0,  hearMul: 0.8 },
  moyen:     { label: 'Moyen',     vision: 14, notice: 0.7,  policeDps: 10, policeCount: 3, guards: 1.0, lootMul: 1.25, hearMul: 1.0 },
  difficile: { label: 'Difficile', vision: 18, notice: 0.35, policeDps: 16, policeCount: 4, guards: 1.6, lootMul: 1.6,  hearMul: 1.3 },
};

// --- Règles police / habitants (demandées) ---
export const CALL_TIME = 5;          // secondes pour appeler la police
export const POLICE_DELAY = 5;       // secondes avant que la police arrive
export const POLICE_SEARCH = 30;     // secondes de recherche
export const STUN_BAT = 15;          // batte
export const SLEEP_TAZER = 60;       // tazer
export const TIED_TIME = 180;        // serre-câble (3 min)
export const DOWNED_TIME = 60;       // temps pour réanimer un ami avant qu'il soit éliminé

// --- Bruit (rayon en mètres) ---
export const NOISE = {
  walk: 4.5, sprint: 10, hit: 20, breakWood: 26, breakGlass: 28, gun: 50, rock: 9, axe: 22, torch: 6,
};
