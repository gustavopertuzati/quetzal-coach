// Données Pokédex (pokemondb.net/pokedex/all) : stats de base, types, total.
// Sert à calculer les vitesses et à vérifier les comparisons d'équipe.
const fs = require('fs');
const path = require('path');

let DATA = {};
try {
  DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'pokedex.json'), 'utf8'));
} catch (e) {
  DATA = {};
}

function norm(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const ALIASES = {
  mausholdthree: 'mausholdfamilyofthree',
  mausholdfour: 'mausholdfamilyoffour',
  rotomwash: 'washrotom',
  rotomheat: 'heatrotom',
  rotomfrost: 'frostrotom',
  rotomfan: 'fanrotom',
  rotommow: 'mowrotom',
};

function get(name) {
  const k = norm(name);
  return DATA[k] || DATA[ALIASES[k]] || null;
}

function baseStats(name) {
  const e = get(name);
  if (!e) return null;
  return { hp: e.hp, atk: e.atk, def: e.def, spa: e.spa, spd: e.spd, spe: e.spe };
}

// Vitesse estimée d'un Pokémon sauvage/dresseur : 31 IV, 0 EV, nature neutre
// par défaut. Les stats des Pokémon du joueur viennent de la sauvegarde.
function speedAt(name, level, { iv = 31, ev = 0, nature = 1 } = {}) {
  const e = get(name);
  if (!e) return null;
  const raw = Math.floor((2 * e.spe + iv + Math.floor(ev / 4)) * Number(level) / 100) + 5;
  return Math.floor(raw * nature);
}

module.exports = { data: DATA, norm, get, baseStats, speedAt };
