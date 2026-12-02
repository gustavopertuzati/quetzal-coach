// Conseiller de capacités pour un Pokémon Quetzal.
// Sources : learnsets lues dans la ROM Quetzal (niveau + Move Tutor) et
// détails des attaques via @pkmn/dex. Les CT/CS ne sont pas dans le guide.
const fs = require('fs');
const path = require('path');
const { Dex } = require('@pkmn/dex');
const pokedex = require('./pokedex');

const dex = Dex.forGen(9);
const moveById = new Map();
for (const m of dex.moves.all()) {
  if (m.num > 0 && !moveById.has(m.num)) moveById.set(m.num, m);
}

let LEARN = {};
try {
  LEARN = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'learnsets.json'), 'utf8'));
} catch (e) {
  LEARN = {};
}
let QMOVES = {};
try {
  QMOVES = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'quetzal-moves.json'), 'utf8'));
} catch (e) {
  QMOVES = {};
}

function norm(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findLearn(name) {
  let entry = LEARN[norm(name)];
  if (entry) return entry;
  const raw = String(name || '');
  const base = raw.replace(/\s*\(.*$/, '').replace(/-.*$/, '').trim();
  entry = LEARN[norm(base)];
  if (entry) return entry;
  const sp = dex.species.get(raw);
  if (sp && sp.exists) entry = LEARN[norm(sp.baseSpecies || sp.name)];
  return entry || null;
}

const STATUS_FR = {
  slp: 'endort', par: 'paralyse', brn: 'brûle', psn: 'empoisonne', tox: 'empoisonne gravement',
  frz: 'gèle', fnt: 'K.O.',
};

const UTILITY = {
  'Spore': 5.0, 'Sleep Powder': 4.6, 'Lovely Kiss': 4.2, 'Hypnosis': 3.6, 'Yawn': 3.0,
  'Thunder Wave': 3.6, 'Stun Spore': 3.2, 'Glare': 3.2, 'Nuzzle': 2.6,
  'Will-O-Wisp': 3.3, 'Toxic': 3.0, 'Toxic Spikes': 3.0, 'Poison Powder': 2.0,
  'Stealth Rock': 3.5, 'Spikes': 3.0, 'Sticky Web': 3.2,
  'Recover': 2.9, 'Roost': 2.9, 'Slack Off': 2.9, 'Synthesis': 2.6, 'Morning Sun': 2.6,
  'Moonlight': 2.6, 'Soft-Boiled': 2.9, 'Milk Drink': 2.9, 'Shore Up': 2.9, 'Strength Sap': 3.4,
  'Leech Seed': 2.8,
  'Swords Dance': 3.3, 'Nasty Plot': 3.6, 'Calm Mind': 3.3, 'Dragon Dance': 3.6,
  'Quiver Dance': 4.0, 'Bulk Up': 3.0, 'Shell Smash': 4.0, 'Agility': 2.5, 'Tail Glow': 3.6,
  'U-turn': 2.8, 'Volt Switch': 2.8, 'Flip Turn': 2.8, 'Parting Shot': 2.8,
  'Protect': 1.4, 'Substitute': 2.0, 'Detect': 1.4,
  'Knock Off': 2.5, 'Taunt': 2.0, 'Encore': 2.2, 'Destiny Bond': 2.5, 'Trick': 1.8,
  'Reflect': 2.2, 'Light Screen': 2.2, 'Aurora Veil': 2.8,
  'Aromatherapy': 1.8, 'Heal Bell': 1.8, 'Wish': 2.0,
  'Rapid Spin': 2.0, 'Defog': 1.8,
  'Rain Dance': 1.2, 'Sunny Day': 1.2,
};

function moveInfo(id) {
  const q = QMOVES[Number(id)];
  if (!q) return null;
  const fm = dex.moves.get(q.name);
  return {
    id: Number(id),
    name: q.name,
    type: q.type,
    category: q.category,
    bp: q.bp || 0,
    acc: q.acc == null ? 100 : q.acc,
    pp: q.pp || 0,
    priority: fm && fm.exists ? fm.priority || 0 : 0,
    drain: fm && fm.exists ? fm.drain || 0 : 0,
    recoil: fm && fm.exists ? fm.recoil || 0 : 0,
    status: fm && fm.exists ? fm.status || '' : '',
    boosts: fm && fm.exists ? fm.boosts || null : null,
    heal: fm && fm.exists ? fm.heal || 0 : 0,
    sideCondition: fm && fm.exists ? fm.sideCondition || '' : '',
    desc: fm && fm.exists ? fm.shortDesc || '' : '',
  };
}

function bpFor(mv) {
  if (mv.bp > 0) return mv.bp;
  if (['Grass Knot', 'Low Kick', 'Heavy Slam', 'Heat Crash', 'Gyro Ball', 'Electro Ball', 'Power Trip', 'Stored Power'].includes(mv.name)) return 65;
  return 0;
}

const PENALTY = {
  'Solar Beam': -100, 'Petal Dance': -80, 'Hyper Beam': -80, 'Giga Impact': -80,
  'Sky Attack': -80, 'Razor Wind': -60, 'Fly': -30, 'Dig': -30,
  'Meteor Assault': -80, 'Steel Beam': -60, 'Frenzy Plant': -60,
  'Blast Burn': -60, 'Hydro Cannon': -60, 'Rock Wrecker': -80,
  'Roar of Time': -80, 'Prismatic Laser': -80, 'Eternabeam': -80,
  'Leaf Storm': -90, 'Overheat': -70, 'Draco Meteor': -70, 'Psycho Boost': -70,
  'Fleur Cannon': -70, 'Superpower': -8, 'Close Combat': -8, 'Headlong Rush': -10,
  'Wave Crash': -10, 'Flare Blitz': -10, 'Brave Bird': -8, 'Double-Edge': -6,
  'Volt Tackle': -6, 'Wood Hammer': -6,
};

function scoreMove(mv, types, stats) {
  const ut = UTILITY[mv.name] || 0;
  let score = 0;
  const bp = bpFor(mv);
  if (bp > 0) {
    const stab = types.includes(mv.type) ? 1.5 : 1;
    const physical = (stats.atk || 0) >= (stats.spa || 0);
    const fit = mv.category === 'Physical' ? (physical ? 1.15 : 0.75)
      : mv.category === 'Special' ? (physical ? 0.75 : 1.15)
        : 1;
    score = bp * stab * fit * ((mv.acc || 100) / 100);
    if (mv.priority > 0) score += 18;
    if (mv.drain) score += 10;
    if (mv.recoil) score -= 8;
  }
  score += (PENALTY[mv.name] || 0);
  score += ut * 22;
  return Math.round(score);
}

function reasonFor(mv, types, stats, utOverride) {
  const bits = [];
  if (types.includes(mv.type) && bpFor(mv) > 0) bits.push('STAB ' + mv.type);
  if (bpFor(mv) > 0) bits.push(bpFor(mv) + ' BP');
  if (mv.category === 'Physical' || mv.category === 'Special') {
    bits.push(mv.category === 'Physical' ? 'physique' : 'spécial');
  }
  if (mv.drain) bits.push('soigne');
  if (mv.recoil) bits.push('contrecoup');
  if (mv.priority > 0) bits.push('priorité +' + mv.priority);
  if (mv.status && STATUS_FR[mv.status]) bits.push(STATUS_FR[mv.status]);
  if (mv.boosts) bits.push('boost');
  if (mv.heal) bits.push('soin');
  if (mv.sideCondition) bits.push('piège');
  return bits.slice(0, 4).join(' · ');
}

function statsFromPokedex(name) {
  const e = pokedex.get(name);
  if (!e) return null;
  return { hp: e.hp, atk: e.atk, def: e.def, spa: e.spa, spd: e.spd, spe: e.spe };
}

function buildMoveAdvice({ species, level, stats, currentMoves, badges, tutorGuide }) {
  const learn = findLearn(species);
  if (!learn) {
    return { error: 'Aucun learnset Quetzal pour ' + species, species };
  }
  const name = learn.name || species;
  const pd = pokedex.get(name) || pokedex.get(species);
  const sp = dex.species.get(name);
  const types = (pd && pd.types) || (sp && sp.exists ? sp.types : []);
  const baseStats = statsFromPokedex(name) || (sp && sp.exists ? sp.baseStats : null);
  const lvl = Number(level) > 0 ? Number(level) : 50;
  const myStats = stats && typeof stats === 'object' ? stats : (baseStats ? {
    hp: baseStats.hp, atk: baseStats.atk, def: baseStats.def,
    spa: baseStats.spa, spd: baseStats.spd, spe: baseStats.spe,
  } : { atk: 1, spa: 1 });
  const known = new Set((currentMoves || []).map(x => norm(x && x.name ? x.name : x)));

  const candidates = new Map();
  for (const [lv, id] of learn.lvl || []) {
    const mv = moveInfo(id);
    if (!mv) continue;
    const e = candidates.get(id) || { id };
    e.level = Number(lv);
    candidates.set(id, e);
  }
  for (const id of learn.tut || []) {
    const mv = moveInfo(id);
    if (!mv) continue;
    const e = candidates.get(id) || { id };
    e.tutor = true;
    candidates.set(id, e);
  }

  const tutorAvailable = Number(badges) >= 1;
  const options = [];
  for (const e of candidates.values()) {
    const mv = moveInfo(e.id);
    if (!mv) continue;
    const score = scoreMove(mv, types, myStats);
    if (score < 8) continue;
    const source = e.level && e.tutor
      ? 'Niveau ' + e.level + ' / Move Tutor'
      : e.level ? 'Niveau ' + e.level : 'Move Tutor';
    options.push({
      ...mv,
      score,
      known: known.has(norm(mv.name)),
      source,
      level: e.level || null,
      tutor: !!e.tutor,
      future: !!(e.level && !e.tutor && e.level > lvl),
      reason: reasonFor(mv, types, myStats),
    });
  }
  options.sort((a, b) => b.score - a.score);

  const current = [];
  for (const raw of currentMoves || []) {
    let info = null;
    if (raw && typeof raw === 'object' && raw.id && QMOVES[raw.id]) {
      info = moveInfo(raw.id);
    }
    if (!info && raw && typeof raw === 'object' && raw.name) {
      const dexM = dex.moves.get(raw.name);
      if (dexM && dexM.exists) info = moveInfo(dexM.num);
    }
    if (!info && raw && typeof raw === 'object' && raw.name) {
      info = {
        id: null,
        name: raw.name,
        type: raw.type || '',
        category: raw.category || 'Status',
        bp: raw.bp || 0,
        acc: raw.acc == null ? 100 : raw.acc,
        pp: raw.pp || 0,
        priority: 0, drain: 0, recoil: 0, status: '', boosts: null, heal: 0, sideCondition: '',
      };
    }
    if (!info) continue;
    current.push({
      ...info,
      score: scoreMove(info, types, myStats),
      reason: reasonFor(info, types, myStats),
    });
  }

  const attacks = options.filter(x => x.bp > 0);
  const utilities = options.filter(x => x.bp === 0 && UTILITY[x.name]);
  const recommended = [];
  for (const x of attacks.slice(0, 3)) recommended.push(x);
  const bestUtility = utilities[0];
  if (bestUtility && bestUtility.score >= 55) recommended.push(bestUtility);
  for (const x of attacks) {
    if (recommended.length >= 4) break;
    if (!recommended.includes(x)) recommended.push(x);
  }
  recommended.sort((a, b) => b.score - a.score);
  const recommendedSet = new Set(recommended);
  const alternatives = options.filter(x => !recommendedSet.has(x)).slice(0, 14);
  return {
    species: name,
    types,
    baseStats,
    level: lvl,
    stats: myStats,
    current,
    recommended,
    alternatives,
    tutorAvailable,
    tutorGuide: tutorGuide || '',
    note: 'Move Tutor : menu Équipe → Nouvelle capacité, après le Badge 1 ; d’autres moves se débloquent avec les badges. Les attaques de niveau peuvent être réapprises gratuitement via le tuteur.',
  };
}

module.exports = { buildMoveAdvice };
