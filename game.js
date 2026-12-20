'use strict';
/* =====================================================================
   game.js — Motor de Kanto Rebirth · FASE 5
   ---------------------------------------------------------------------
   Módulos (en este orden):
     1. Utilidades y estado global
     2. Sfx      → sonido retro sintetizado con Web Audio API
     3. Mon      → Pokémon: estadísticas, variantes, estrellas, vitaminas y EXP
     4. Team     → equipo (máx. 6), Caja del PC y Pokédex (151)
     5. Save     → localStorage, migración Fase 1/2/3 → Fase 4, exportar / importar
     6. Modal    → hoja inferior genérica
     7. UI       → render, animaciones y "game juice"
     8. AI       → elección de movimiento del rival
     9. Battle   → motor de combate (salvajes, gimnasios, Liga e incursiones)
    10. Capture  → fórmula y animación de captura
    11. Items    → uso de objetos (curación, caramelos, piedras, suero, cebos…)
    12. Progress → EXP, niveles, movimientos y evolución
    13. Gym      → gimnasios y medallas
    14. League   → Alto Mando + Campeón (sin Centro entre combates)
    15. Cave     → Cueva Celeste con pisos de dificultad
    16. Ascension → Ascensión 💎 (rompe el techo de nivel)
    17. Gacha    → huevos del Casino
    18. Rebirth  → Guardería de Renacimiento (Prestigio ★)
    19. Menus    → Mochila, Tienda, Equipo/PC, Mapa, Guardería, Pokédex y Ciudad
    20. Game     → controlador principal
   (dungeon.js: Pkdex = Pokémon Gen 2-5 desde PokéAPI · Dungeon = mazmorras)
   ===================================================================== */

/* =====================================================================
   1. UTILIDADES Y ESTADO GLOBAL
   ===================================================================== */
const SAVE_KEY = 'pokerpg_kanto_save_v1';   // misma clave desde la Fase 1 → compatibilidad total
const SAVE_VERSION = 5;
const C = DATA.CONFIG;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (p) => Math.random() * 100 < p;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Math.floor(n).toLocaleString('es-ES')}₽`;
const pct = (x) => `${Math.round(x * 100)}%`;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const itemSprite = (id) => C.itemSpriteBase + DATA.ITEMS[id].sprite + '.png';

const State = {
  save: null,      // datos persistentes
  battle: null,    // combate en curso (no se guarda)
  league: null,    // recorrido de la Liga en curso (no se guarda)
  busy: false      // bloquea la entrada durante animaciones
};

const speed = () => (State.save ? State.save.settings.speed : 1);
/* Espera escalada por la velocidad de combate (x1, x2, x4) */
const wait = (ms) => sleep(ms / speed());

function pickWeighted(list, weightOf = (x) => x.weight) {
  const total = list.reduce((sum, x) => sum + Math.max(0, weightOf(x)), 0);
  let r = Math.random() * total;
  for (const item of list) {
    r -= Math.max(0, weightOf(item));
    if (r <= 0) return item;
  }
  return list[list.length - 1];
}

/* Color de texto legible sobre un color de tipo */
function textOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 170 ? '#1b1b1b' : '#ffffff';
}

/* Vibración del móvil (si está disponible y activada) */
function buzz(pattern) {
  if (!State.save || !State.save.settings.vibration) return;
  if (typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(pattern); } catch (e) { /* algunos navegadores lo bloquean */ }
  }
}

/* =====================================================================
   2. SFX — Sonido retro sintetizado (sin archivos externos)
   ===================================================================== */
const Sfx = {
  ctx: null,
  out: null,

  get muted() { return State.save ? State.save.settings.muted : false; },

  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.16;
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, o = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    const vol = o.vol !== undefined ? o.vol : 0.8;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  },

  noise(dur, o = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = o.freq || 1800;
    const g = this.ctx.createGain();
    g.gain.value = o.vol !== undefined ? o.vol : 0.9;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.out);
    src.start(t0);
  },

  seq(notes, step, o = {}) {
    notes.forEach((n, i) => {
      if (n) this.tone(n, step * (o.len || 0.9), { ...o, delay: (o.delay || 0) + i * step });
    });
  },

  menu()      { this.tone(1046, 0.045, { vol: 0.45 }); },
  confirm()   { this.seq([784, 1175], 0.06, { vol: 0.45 }); },
  error()     { this.seq([220, 175], 0.08, { vol: 0.5, type: 'triangle' }); },
  hit()       { this.noise(0.12, { freq: 1400 }); this.tone(220, 0.1, { to: 90, vol: 0.5 }); },
  weak()      { this.noise(0.08, { freq: 700, vol: 0.6 }); this.tone(160, 0.08, { to: 100, vol: 0.4, type: 'triangle' }); },
  superHit()  { this.noise(0.2, { freq: 2600 }); this.tone(440, 0.18, { to: 110, vol: 0.6, type: 'sawtooth' }); },
  crit()      { this.noise(0.24, { freq: 3600 }); this.tone(1250, 0.22, { to: 140, vol: 0.6, type: 'sawtooth' }); this.tone(1900, 0.08, { delay: 0.03, vol: 0.4 }); },
  miss()      { this.tone(520, 0.18, { to: 240, type: 'triangle', vol: 0.6 }); },
  statUp()    { this.seq([523, 659, 784, 1046], 0.045, { vol: 0.4 }); },
  statDown()  { this.seq([1046, 784, 659, 523], 0.045, { vol: 0.4 }); },
  status()    { this.seq([330, 262, 330, 262], 0.05, { vol: 0.4, type: 'triangle' }); },
  freeze()    { this.seq([2093, 1760, 2349, 1568], 0.05, { vol: 0.3, type: 'sine' }); this.noise(0.2, { freq: 6000, vol: 0.3 }); },
  confused()  { this.seq([600, 450, 700, 400], 0.06, { vol: 0.35, type: 'sine' }); },
  charge()    { this.tone(300, 0.35, { to: 900, vol: 0.4, type: 'triangle' }); },
  beam()      { this.tone(180, 0.5, { to: 1600, vol: 0.45, type: 'sawtooth' }); this.noise(0.4, { freq: 3000, vol: 0.5, delay: 0.1 }); },
  boom()      { this.noise(0.6, { freq: 900, vol: 1 }); this.tone(90, 0.6, { to: 30, vol: 0.7, type: 'sawtooth' }); },
  faint()     { this.tone(720, 0.6, { to: 60, vol: 0.6 }); },
  encounter() { this.seq([392, 523, 659, 784, 1046], 0.05, { vol: 0.45 }); },
  legend()    { this.seq([196, 0, 233, 0, 262, 0, 311, 294, 262, 0, 392], 0.12, { vol: 0.45, type: 'sawtooth' }); this.tone(65, 1.4, { vol: 0.5, type: 'square' }); },
  run()       { this.seq([660, 520, 400], 0.05, { vol: 0.4, type: 'triangle' }); },
  levelUp()   { this.seq([523, 659, 784, 1046, 0, 1046, 1318], 0.08, { vol: 0.5 }); },
  learn()     { this.seq([659, 784, 988, 1318], 0.07, { vol: 0.45 }); },
  heal()      { this.seq([1046, 0, 1046, 0, 1046, 784, 1046, 1318], 0.11, { vol: 0.42 }); },
  potion()    { this.seq([784, 988, 1175, 1568], 0.06, { vol: 0.4, type: 'triangle' }); },
  coin()      { this.seq([988, 1319], 0.065, { vol: 0.42 }); },
  coins()     { this.seq([988, 1319, 0, 1175, 1568, 0, 1319, 1760], 0.05, { vol: 0.35 }); },
  swap()      { this.seq([523, 392], 0.07, { vol: 0.4, type: 'triangle' }); },
  tick()      { this.tone(1400, 0.025, { vol: 0.25 }); },
  evolveTick(i) { this.tone(380 + i * 22, 0.05, { vol: 0.28 }); },
  evolve() {
    this.seq([523, 523, 523, 659, 784, 0, 659, 784, 1046], 0.11, { vol: 0.5 });
    this.seq([262, 0, 330, 0, 392, 0, 523, 0, 523], 0.11, { vol: 0.25, type: 'triangle' });
  },
  shiny() {
    this.seq([1568, 2093, 2637, 3136, 4186], 0.055, { vol: 0.32, type: 'sine', len: 2.4 });
    this.seq([2637, 0, 3136, 0, 3951, 0, 4699], 0.06, { vol: 0.16, type: 'triangle', delay: 0.32, len: 1.8 });
  },
  alpha() {
    this.tone(120, 0.9, { to: 38, vol: 0.7, type: 'sawtooth' });
    this.tone(58, 1.0, { vol: 0.55, type: 'square' });
    this.noise(0.8, { freq: 240, vol: 1 });
  },
  epic() {      // Suero Alfa y jefes de incursión
    this.alpha();
    this.seq([131, 0, 156, 0, 175, 0, 196, 233, 262], 0.12, { vol: 0.4, type: 'sawtooth', delay: 0.5 });
  },
  throwBall() { this.tone(300, 0.4, { to: 1200, vol: 0.35, type: 'triangle' }); },
  absorb()    { this.tone(1500, 0.32, { to: 180, vol: 0.4, type: 'sine' }); this.noise(0.15, { freq: 4200, vol: 0.3 }); },
  drop()      { this.tone(180, 0.06, { vol: 0.45 }); this.tone(150, 0.05, { vol: 0.3, delay: 0.12 }); },
  wobble(i) {
    const f = [523, 698, 932][i] || 1046;
    this.noise(0.05, { freq: 900, vol: 0.5 });
    this.tone(f, 0.12, { vol: 0.45 });
    this.tone(f * 1.5, 0.1, { vol: 0.25, delay: 0.08 });
  },
  click()     { this.tone(1800, 0.04, { vol: 0.5 }); this.tone(900, 0.07, { vol: 0.4, delay: 0.05 }); },
  breakout()  { this.noise(0.25, { freq: 2600, vol: 0.8 }); this.tone(250, 0.25, { to: 900, vol: 0.4, type: 'sawtooth' }); },
  fanfare() {
    this.seq([784, 784, 784, 0, 622, 698, 784, 0, 698, 784, 1046, 0, 1046], 0.09, { vol: 0.45 });
    this.seq([392, 0, 392, 0, 311, 0, 349, 0, 392, 0, 523], 0.09, { vol: 0.22, type: 'triangle' });
  },
  gymIntro() {
    this.seq([196, 0, 196, 233, 262, 0, 294, 0, 330, 349, 392], 0.08, { vol: 0.45, type: 'sawtooth' });
    this.seq([98, 0, 98, 0, 131, 0, 147, 0, 165, 0, 196], 0.08, { vol: 0.3, type: 'square' });
  },
  badge() {
    this.seq([523, 659, 784, 1046, 0, 784, 1046, 1318, 0, 1568], 0.1, { vol: 0.45 });
    this.seq([262, 330, 392, 523, 0, 392, 523, 659, 0, 784], 0.1, { vol: 0.22, type: 'triangle' });
  },
  crack(i) {
    const f = [392, 523, 698][i] || 880;
    this.noise(0.09, { freq: 3000, vol: 0.7 });
    this.tone(f, 0.18, { to: f * 1.5, vol: 0.4, type: 'triangle' });
  },
  hatch() {
    this.noise(0.3, { freq: 5000, vol: 0.6 });
    this.seq([523, 659, 784, 1046, 1318, 1568, 2093], 0.06, { vol: 0.4, type: 'square' });
    this.seq([1046, 0, 1568, 0, 2093], 0.09, { vol: 0.2, type: 'sine', delay: 0.4, len: 1.6 });
  }
};

/* =====================================================================
   3. MON — Pokémon individuales (fórmulas de 1ª Generación)
   ===================================================================== */
const Mon = {
  STAT_KEYS: ['hp', 'atk', 'def', 'spd', 'spc'],

  sp(m) { return DATA.POKEDEX[m.speciesId]; },
  name(m) { return m.nickname || this.sp(m).name; },
  learnsetOf(sp) { return Array.isArray(sp.learnset) ? sp.learnset : (DATA.LEARNSETS[sp.learnset] || []); },

  expAt(growth, n) {
    if (n <= 1) return 0;
    switch (growth) {
      case 'fast':        return Math.floor(4 * n ** 3 / 5);
      case 'medium_fast': return n ** 3;
      case 'medium_slow': return Math.max(0, Math.floor(6 * n ** 3 / 5 - 15 * n ** 2 + 100 * n - 140));
      case 'slow':        return Math.floor(5 * n ** 3 / 4);
      default:            return n ** 3;
    }
  },
  expFor(m, lvl) { return this.expAt(this.sp(m).growth, lvl); },

  /* Multiplicadores: variante, estrellas y vitaminas */
  variantMult(m) { return (m.isShiny ? C.shinyStatMult : 1) * (m.isAlpha ? C.alphaStatMult : 1); },
  rebirthMult(m) { return 1 + C.rebirthStatBonus * (m.rebirths || 0); },
  ascMult(m) { return Math.pow(C.ascension.statMult, m.ascension || 0); },
  statMult(m) { return this.variantMult(m) * this.rebirthMult(m) * this.ascMult(m); },
  /* Techo de nivel propio: 100 + 50 por cada 💎 */
  maxLevel(m) { return C.maxLevel + C.ascension.levelStep * (m.ascension || 0); },
  hasTalent(m, id) { return !!m && (m.talent === id || m.talent2 === id); },
  vitaminMult(m, k) { return 1 + C.vitaminBonus * ((m.vitamins && m.vitamins[k]) || 0); },
  expBonusMult(m) { return 1 + C.rebirthExpBonus * (m.rebirths || 0); },

  /* Estadísticas Gen 1: DV (0-15) + Stat Exp, con bonus de variante, estrellas y vitaminas */
  calcStats(m) {
    const base = this.sp(m).base;
    const L = m.level;
    const mult = this.statMult(m);
    const s = {};
    for (const k of this.STAT_KEYS) {
      const evBonus = Math.floor(Math.ceil(Math.sqrt(m.evs[k] || 0)) / 4);
      const core = Math.floor(((base[k] + m.ivs[k]) * 2 + evBonus) * L / 100);
      const raw = k === 'hp' ? core + L + 10 : core + 5;
      s[k] = Math.floor(raw * mult * this.vitaminMult(m, k));
    }
    m.stats = s;
    return s;
  },
  /* Recalcula conservando el daño recibido */
  refreshStats(m) {
    const oldMax = m.stats ? m.stats.hp : 0;
    this.calcStats(m);
    if (m.hp > 0) m.hp = clamp(m.hp + (m.stats.hp - oldMax), 1, m.stats.hp);
  },

  movesAt(speciesId, level) {
    const learned = [];
    for (const [lv, id] of this.learnsetOf(DATA.POKEDEX[speciesId])) {
      if (lv <= level && DATA.MOVES[id] && !learned.includes(id)) learned.push(id);
    }
    return learned.slice(-4);
  },

  /* Primera fase evolutiva (Charizard → Charmander, Vaporeon → Eevee) */
  baseSpecies(speciesId) {
    let cur = speciesId;
    for (let guard = 0; guard < 6; guard++) {
      const prev = Object.keys(DATA.POKEDEX).find((k) => {
        const s = DATA.POKEDEX[k];
        return s.evolvesTo === cur || (s.evoItems && Object.values(s.evoItems).includes(cur));
      });
      if (!prev) break;
      cur = prev;
    }
    return cur;
  },
  evoTarget(m, itemId) {
    const e = this.sp(m).evoItems;
    return e && e[itemId] ? e[itemId] : null;
  },

  /* Renacimiento */
  rebirthReq(m) { return Math.min(C.rebirthReqCap, C.rebirthBaseLevel + C.rebirthLevelStep * (m.rebirths || 0)); },
  /* Ascensión 💎 */
  ascendReq(m) {
    const A = C.ascension, n = m.ascension || 0;
    return {
      level: this.maxLevel(m),
      stars: A.minStars,
      cost: A.baseCost * Math.pow(A.costMult, n),
      shards: A.shardsBase + A.shardsStep * n
    };
  },
  canAscend(m) {
    const r = this.ascendReq(m);
    return m.level >= r.level && (m.rebirths || 0) >= r.stars &&
      State.save.money >= r.cost && (State.save.bag.ascshard || 0) >= r.shards;
  },
  canRebirth(m) { return m.level >= this.rebirthReq(m); },
  inherited(m) { return Array.isArray(m.inheritedMoves) ? m.inheritedMoves : []; },
  isInherited(m, moveId) { return this.inherited(m).includes(moveId); },

  dvsFrom(src) {
    const dv = { atk: clamp(src.atk | 0, 0, 15), def: clamp(src.def | 0, 0, 15), spd: clamp(src.spd | 0, 0, 15), spc: clamp(src.spc | 0, 0, 15) };
    dv.hp = ((dv.atk & 1) << 3) | ((dv.def & 1) << 2) | ((dv.spd & 1) << 1) | (dv.spc & 1);
    return dv;
  },
  randomDVs() { return this.dvsFrom({ atk: rand(0, 15), def: rand(0, 15), spd: rand(0, 15), spc: rand(0, 15) }); },

  create(speciesId, level, extra = {}) {
    const moveIds = Array.isArray(extra.moves)
      ? extra.moves.filter((id) => DATA.MOVES[id]).slice(0, 4)
      : this.movesAt(speciesId, level);
    const m = {
      uid: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      speciesId,
      nickname: null,
      level,
      exp: 0,
      ivs: extra.dvs ? this.dvsFrom(extra.dvs) : this.randomDVs(),
      evs: { hp: 0, atk: 0, def: 0, spd: 0, spc: 0 },
      stats: null,
      hp: 0,
      status: null,
      statusTurns: 0,
      moves: moveIds.map((id) => ({ id, pp: DATA.MOVES[id].pp })),
      metLevel: level,
      metZone: extra.zone || null,
      caughtBall: null,
      // ---- Variantes ----
      isShiny: !!extra.shiny,
      isAlpha: !!extra.alpha,
      // ---- Renacimiento (Prestigio ★) ----
      rebirths: 0,
      inheritedMoves: [],
      inheritSlots: 1,
      inheritedMove: null,        // compatibilidad con la Fase 3 (= inheritedMoves[0])
      // ---- Fase 4 ----
      heldItem: null,
      talent: null,
      // ---- Fase 5 ----
      talent2: null,
      talentSlots: 1,
      ascension: 0,
      vitamins: { hp: 0, atk: 0, def: 0, spd: 0, spc: 0 }
    };
    m.exp = this.expFor(m, level);
    this.calcStats(m);
    m.hp = m.stats.hp;
    return m;
  },

  /* Tus Pokémon nunca superan su nivel máximo (los rivales de la Cueva y las Mazmorras sí) */
  capLevel(m) {
    const max = this.maxLevel(m);
    if (m.level <= max) return;
    m.level = max;
    m.exp = this.expFor(m, max);
    this.calcStats(m);
    m.hp = clamp(m.hp, 1, m.stats.hp);
  },

  addStatExp(m, foeSpeciesId) {
    const b = DATA.POKEDEX[foeSpeciesId].base;
    for (const k of this.STAT_KEYS) m.evs[k] = Math.min(65535, (m.evs[k] || 0) + b[k]);
  },

  healFull(m) {
    m.hp = m.stats.hp;
    m.status = null;
    m.statusTurns = 0;
    for (const s of m.moves) s.pp = DATA.MOVES[s.id].pp;
  },

  needsHeal(m) {
    return m.hp < m.stats.hp || !!m.status || m.moves.some((s) => s.pp < DATA.MOVES[s.id].pp);
  },

  spriteUrl(speciesId, back = false, shiny = false) {
    const dex = DATA.POKEDEX[speciesId].dex;
    return C.spriteBase + (back ? 'back/' : '') + (shiny ? 'shiny/' : '') + dex + '.png';
  },
  sprite(m, back = false) { return this.spriteUrl(m.speciesId, back, m.isShiny); },

  variantLabel(m) {
    if (m.isShiny && m.isAlpha) return 'Shiny Alfa';
    if (m.isShiny) return 'Shiny';
    if (m.isAlpha) return 'Alfa';
    return '';
  }
};

/* =====================================================================
   4. TEAM — Equipo (máx. 6), Caja del PC y Pokédex
   ===================================================================== */
const Team = {
  get party() { return State.save.party; },
  get box() { return State.save.box; },

  hasTeam() { return !!State.save && State.save.party.length > 0; },
  lead() { const p = this.party; return p.find((m) => m.hp > 0) || p[0] || null; },
  alive() { return this.party.filter((m) => m.hp > 0); },
  all() { return [...this.party, ...this.box]; },
  displayed() { return State.battle ? State.battle.player.mon : this.lead(); },
  topLevel() { return Math.max(1, ...this.all().map((m) => m.level)); },

  add(m) {
    Mon.capLevel(m);
    if (this.party.length < C.partyMax) { this.party.push(m); return 'party'; }
    Mon.healFull(m);
    this.box.push(m);
    return 'box';
  },
  healAll() { this.party.forEach((m) => Mon.healFull(m)); },

  /* ¿Algún Pokémon del equipo lleva este objeto? */
  partyHolds(itemId) { return this.party.some((m) => m.heldItem === itemId); },

  isRepeated(m) { return this.all().some((o) => o !== m && o.speciesId === m.speciesId); },
  releaseValue(m) {
    let v = C.releaseBase + C.releasePerLevel * m.level;
    if (m.isShiny) v *= C.releaseShinyMult;
    if (m.isAlpha) v *= C.releaseAlphaMult;
    return Math.round(v * (1 + 0.5 * (m.rebirths || 0)));
  },
  canLeaveParty(i) {
    const p = this.party;
    if (p.length <= 1) return false;
    return p.some((o, j) => j !== i && o.hp > 0);
  },

  /* ---- Pokédex ---- */
  markSeen(speciesId) { State.save.pokedex.seen[speciesId] = true; },
  markCaught(speciesId, mon) {
    const d = State.save.pokedex;
    d.seen[speciesId] = true;
    d.caught[speciesId] = true;
    if (mon && mon.isShiny) d.shiny[speciesId] = true;
    if (mon && mon.isAlpha) d.alpha[speciesId] = true;
  },
  dexCounts(region = null) {
    const d = State.save.pokedex;
    let ids = Object.keys(DATA.POKEDEX);
    let total = C.dexTotal;
    if (region) {
      const [a, b] = DATA.REGIONS[region].range;
      ids = ids.filter((id) => DATA.POKEDEX[id].dex >= a && DATA.POKEDEX[id].dex <= b);
      total = b - a + 1;
    }
    return {
      total,
      caught: ids.filter((id) => d.caught[id]).length,
      seen: ids.filter((id) => d.seen[id]).length,
      shiny: ids.filter((id) => d.shiny[id]).length,
      alpha: ids.filter((id) => d.alpha[id]).length
    };
  }
};

/* =====================================================================
   5. SAVE — localStorage, migración y exportar / importar
   ===================================================================== */
const Save = {
  migratedFromV1: false,
  fromVersion: null,

  freshBag(withStarterBalls) {
    const bag = {};
    for (const id of Object.keys(DATA.ITEMS)) bag[id] = 0;
    if (withStarterBalls) bag.pokeball = C.startBalls;
    return bag;
  },

  fresh(settings) {
    return {
      version: SAVE_VERSION,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      party: [],
      box: [],
      money: C.startMoney,
      bag: this.freshBag(true),
      tms: {},                                   // MTs ganadas en incursiones (sin usar)
      lures: { rare: 0, alpha: 0, shiny: 0 },    // combates restantes de cada cebo
      zone: 'route1',
      badges: {},
      gymWins: {},
      champion: false,
      cave: { floor: 1, maxFloor: 1, wins: {} },
      raidBoss: null,                            // (Fase 4) ya no se usa
      dungeon: { region: 'johto', tier: 't1', bosses: {}, mutator: null },
      extDex: {},                                // fichas Gen 2-5 de tus Pokémon (copia por si se borra la caché)
      settings: settings ? { ...settings } : { speed: 1, muted: false, vibration: true },
      stats: {
        battles: 0, wins: 0, losses: 0, runs: 0, caught: 0, released: 0, shinySeen: 0, alphaSeen: 0,
        gymBattles: 0, rebirths: 0, leagueWins: 0, raidsWon: 0, eggs: 0, tmsTaught: 0, talentsRolled: 0,
        dungeonsWon: 0, dungeonsLost: 0, recruits: 0, ascensions: 0
      },
      pokedex: { seen: {}, caught: {}, shiny: {}, alpha: {} },
      prestige: { totalRebirths: 0 }
    };
  },

  /* Acepta partidas de las Fases 1 a 5 */
  normalize(raw) {
    this.migratedFromV1 = false;
    this.fromVersion = null;
    const base = this.fresh();
    if (!raw || typeof raw !== 'object') return base;
    // Las fichas Gen 2-5 viajan dentro de la partida: se registran antes de leer el equipo
    if (raw.extDex && typeof raw.extDex === 'object' && typeof Pkdex !== 'undefined') Pkdex.registerAll(raw.extDex);

    const fromV1 = !Array.isArray(raw.party) && !!raw.player;
    const s = {
      ...base,
      ...raw,
      settings: { ...base.settings, ...(raw.settings || {}) },
      stats: { ...base.stats, ...(raw.stats || {}) },
      prestige: { ...base.prestige, ...(raw.prestige || {}) }
    };
    delete s.player;

    if (!C.speeds.includes(s.settings.speed)) s.settings.speed = 1;
    s.settings.muted = !!s.settings.muted;
    s.settings.vibration = s.settings.vibration !== false;
    for (const k of Object.keys(base.stats)) s.stats[k] = Math.max(0, parseInt(s.stats[k], 10) || 0);
    s.prestige.totalRebirths = Math.max(0, parseInt(s.prestige.totalRebirths, 10) || 0);

    // ---- Equipo y Caja ----
    let party = Array.isArray(raw.party) ? raw.party : (raw.player ? [raw.player] : []);
    party = party.map((m) => this.normalizeMon(m)).filter(Boolean);
    let box = (Array.isArray(raw.box) ? raw.box : []).map((m) => this.normalizeMon(m)).filter(Boolean);
    if (party.length > C.partyMax) { box = party.slice(C.partyMax).concat(box); party = party.slice(0, C.partyMax); }
    if (!party.length && box.length) party.push(box.shift());
    s.party = party;
    s.box = box;

    // ---- Dinero, Mochila y MTs ----
    s.bag = this.freshBag(false);
    if (fromV1) {
      s.money = C.startMoney;
      s.bag.pokeball = C.startBalls;
    } else {
      s.money = Number.isFinite(+raw.money) ? clamp(Math.floor(+raw.money), 0, C.maxMoney) : C.startMoney;
      if (raw.bag && typeof raw.bag === 'object') {
        for (const id of Object.keys(s.bag)) s.bag[id] = clamp(parseInt(raw.bag[id], 10) || 0, 0, C.stackMax);
      } else {
        s.bag.pokeball = C.startBalls;
      }
    }
    s.tms = {};
    if (raw.tms && typeof raw.tms === 'object') {
      for (const id of Object.keys(raw.tms)) if (DATA.TMS[id]) s.tms[id] = clamp(parseInt(raw.tms[id], 10) || 0, 0, C.stackMax);
    }
    s.lures = { rare: 0, alpha: 0, shiny: 0 };
    if (raw.lures && typeof raw.lures === 'object') {
      for (const k of Object.keys(s.lures)) s.lures[k] = clamp(parseInt(raw.lures[k], 10) || 0, 0, 9999);
    }

    // ---- Medallas, gimnasios, Liga y Cueva ----
    s.badges = {};
    if (raw.badges && typeof raw.badges === 'object') {
      for (const id of Object.keys(raw.badges)) if (DATA.BADGES[id] && raw.badges[id]) s.badges[id] = raw.badges[id];
    }
    s.gymWins = {};
    if (raw.gymWins && typeof raw.gymWins === 'object') {
      for (const id of Object.keys(raw.gymWins)) if (DATA.GYMS[id]) s.gymWins[id] = Math.max(0, parseInt(raw.gymWins[id], 10) || 0);
    }
    s.champion = !!raw.champion;
    s.raidBoss = null;
    const rd = raw.dungeon && typeof raw.dungeon === 'object' ? raw.dungeon : {};
    s.dungeon = {
      region: DATA.DUNGEON_REGIONS[rd.region] ? rd.region : 'johto',
      tier: C.dungeon.tiers[rd.tier] ? rd.tier : 't1',
      bosses: rd.bosses && typeof rd.bosses === 'object' ? rd.bosses : {},
      mutator: C.dungeon.mutators[rd.mutator] ? rd.mutator : null
    };
    s.extDex = {};
    const rc = raw.cave && typeof raw.cave === 'object' ? raw.cave : {};
    const maxFloor = clamp(parseInt(rc.maxFloor, 10) || 1, 1, C.caveMaxFloor);
    s.cave = { floor: clamp(parseInt(rc.floor, 10) || 1, 1, maxFloor), maxFloor, wins: {} };
    if (rc.wins && typeof rc.wins === 'object') {
      for (const f of Object.keys(rc.wins)) s.cave.wins[f] = Math.max(0, parseInt(rc.wins[f], 10) || 0);
    }

    // ---- Zona actual (si está bloqueada, se vuelve a la Ruta 1) ----
    const z = DATA.ZONES[s.zone];
    const zoneOk = z && (!z.requires || (z.requires === 'champion' ? s.champion : !!s.badges[z.requires]));
    if (!zoneOk) s.zone = 'route1';

    // ---- Pokédex (ahora con 151 entradas) ----
    const dex = { seen: {}, caught: {}, shiny: {}, alpha: {} };
    for (const kind of Object.keys(dex)) {
      const src = raw.pokedex && raw.pokedex[kind];
      if (src && typeof src === 'object') {
        for (const id of Object.keys(src)) if (DATA.POKEDEX[id] && src[id]) dex[kind][id] = true;
      }
    }
    for (const m of [...party, ...box]) {
      dex.seen[m.speciesId] = true;
      dex.caught[m.speciesId] = true;
      if (m.isShiny) dex.shiny[m.speciesId] = true;
      if (m.isAlpha) dex.alpha[m.speciesId] = true;
    }
    s.pokedex = dex;

    this.fromVersion = party.length ? (fromV1 ? 1 : (parseInt(raw.version, 10) || 2)) : null;
    s.version = SAVE_VERSION;
    this.migratedFromV1 = fromV1 && party.length > 0;
    return s;
  },

  normalizeMon(m) {
    if (!m || typeof m !== 'object' || !DATA.POKEDEX[m.speciesId]) return null;
    const asc = Math.max(0, parseInt(m.ascension, 10) || 0);
    const maxLv = C.maxLevel + C.ascension.levelStep * asc;
    const lvl = clamp(parseInt(m.level, 10) || C.starterLevel, 1, maxLv);
    const def = Mon.create(m.speciesId, lvl);
    const out = { ...def, ...m, level: lvl };
    out.uid = typeof m.uid === 'string' && m.uid ? m.uid : def.uid;
    out.ivs = { ...def.ivs };
    out.evs = { ...def.evs };
    out.vitamins = { ...def.vitamins };
    for (const k of Mon.STAT_KEYS) {
      if (m.ivs && Number.isFinite(+m.ivs[k])) out.ivs[k] = clamp(+m.ivs[k], 0, 15);
      if (m.evs && Number.isFinite(+m.evs[k])) out.evs[k] = clamp(+m.evs[k], 0, 65535);
      if (m.vitamins && Number.isFinite(+m.vitamins[k])) out.vitamins[k] = clamp(Math.floor(+m.vitamins[k]), 0, C.vitaminMax);
    }
    const moves = (Array.isArray(m.moves) ? m.moves : [])
      .filter((x) => x && DATA.MOVES[x.id] && x.id !== 'struggle')
      .slice(0, 4)
      .map((x) => {
        const max = DATA.MOVES[x.id].pp;
        return { id: x.id, pp: Number.isFinite(+x.pp) ? clamp(+x.pp, 0, max) : max };
      });
    out.moves = moves.length ? moves : def.moves;
    out.nickname = typeof m.nickname === 'string' && m.nickname.trim() ? m.nickname.trim().slice(0, 12) : null;
    out.metZone = typeof m.metZone === 'string' ? m.metZone : null;
    out.metLevel = clamp(parseInt(m.metLevel, 10) || lvl, 1, 999);
    out.caughtBall = DATA.ITEMS[m.caughtBall] ? m.caughtBall : null;
    out.isShiny = !!m.isShiny;
    out.isAlpha = !!m.isAlpha;
    out.rebirths = Math.max(0, parseInt(m.rebirths, 10) || 0);
    // Movimientos heredados: la Fase 3 guardaba uno solo en "inheritedMove"
    let inh = Array.isArray(m.inheritedMoves) ? m.inheritedMoves.slice() : [];
    if (!inh.length && m.inheritedMove) inh = [m.inheritedMove];
    inh = inh.filter((id, i, a) => DATA.MOVES[id] && id !== 'struggle' && a.indexOf(id) === i).slice(0, C.inheritSlotsMax);
    out.inheritedMoves = inh;
    out.inheritSlots = clamp(Math.max(parseInt(m.inheritSlots, 10) || 1, inh.length), 1, C.inheritSlotsMax);
    out.inheritedMove = inh[0] || null;
    out.heldItem = DATA.ITEMS[m.heldItem] && DATA.ITEMS[m.heldItem].kind === 'held' ? m.heldItem : null;
    out.talent = DATA.TALENTS[m.talent] ? m.talent : null;
    out.ascension = asc;
    out.talentSlots = clamp(parseInt(m.talentSlots, 10) || 1, 1, 2);
    out.talent2 = out.talentSlots > 1 && DATA.TALENTS[m.talent2] && m.talent2 !== out.talent ? m.talent2 : null;
    delete out.raidBoss;
    Mon.calcStats(out);
    const minExp = Mon.expFor(out, lvl);
    const maxExp = lvl < maxLv ? Mon.expFor(out, lvl + 1) - 1 : minExp;
    out.exp = clamp(Number.isFinite(+m.exp) ? +m.exp : minExp, minExp, maxExp);
    out.hp = Number.isFinite(+m.hp) ? clamp(Math.round(+m.hp), 0, out.stats.hp) : out.stats.hp;
    if (!DATA.STATUS[out.status] || out.status === 'tox') { out.status = out.status === 'tox' ? 'psn' : null; }
    out.statusTurns = Math.max(0, parseInt(out.statusTurns, 10) || 0);
    if (out.status === 'slp' && out.statusTurns <= 0) out.statusTurns = 1;
    if (out.hp <= 0) { out.status = null; out.statusTurns = 0; }
    return out;
  },

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const s = this.normalize(raw ? JSON.parse(raw) : null);
      if (s.party.length && !s.party.some((m) => m.hp > 0)) s.party.forEach((m) => Mon.healFull(m));
      return s;
    } catch (e) {
      console.warn('Partida dañada, se empieza de cero.', e);
      return this.fresh();
    }
  },

  write() {
    if (!State.save) return false;
    try {
      State.save.updatedAt = Date.now();
      if (typeof Pkdex !== 'undefined') State.save.extDex = Pkdex.exportFor(State.save);
      localStorage.setItem(SAVE_KEY, JSON.stringify(State.save));
      return true;
    } catch (e) {
      console.warn('No se pudo guardar.', e);
      return false;
    }
  },

  exportCode() {
    if (typeof Pkdex !== 'undefined') State.save.extDex = Pkdex.exportFor(State.save);
    return btoa(unescape(encodeURIComponent(JSON.stringify(State.save))));
  },

  importCode(text) {
    const t = String(text || '').trim();
    if (!t) throw new Error('vacío');
    let obj;
    try {
      obj = JSON.parse(decodeURIComponent(escape(atob(t.replace(/\s+/g, '')))));
    } catch (e) {
      obj = JSON.parse(t);
    }
    const s = this.normalize(obj);
    if (!s.party.length) throw new Error('sin Pokémon');
    if (!s.party.some((m) => m.hp > 0)) s.party.forEach((m) => Mon.healFull(m));
    return s;
  },

  reset() {
    const settings = State.save ? { ...State.save.settings } : undefined;
    localStorage.removeItem(SAVE_KEY);
    State.save = this.fresh(settings);
  }
};

/* =====================================================================
   6. MODAL — hoja inferior genérica
   ===================================================================== */
const Modal = {
  open({ title, html = '', buttons = [], onOpen = null, closable = true }) {
    return new Promise((resolve) => {
      const root = $('#modal');
      root.innerHTML =
        '<div class="modal-backdrop"></div>' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          `<h2 class="modal-title">${title}</h2>` +
          `<div class="modal-body">${html}</div>` +
          '<div class="modal-buttons"></div>' +
        '</div>';
      let done = false;
      const close = (value) => {
        if (done) return;
        done = true;
        root.classList.remove('show');
        setTimeout(() => { if (!root.classList.contains('show')) root.innerHTML = ''; }, 250);
        resolve(value);
      };
      const wrap = $('.modal-buttons', root);
      for (const b of buttons) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'mbtn ' + (b.cls || '');
        el.innerHTML = b.label;
        if (b.style) el.setAttribute('style', b.style);
        if (b.disabled) el.disabled = true;
        el.addEventListener('click', () => { Sfx.menu(); close(b.value); });
        wrap.appendChild(el);
      }
      if (!buttons.length) wrap.hidden = true;
      if (closable) $('.modal-backdrop', root).addEventListener('click', () => close(null));
      root.classList.add('show');
      if (onOpen) onOpen($('.modal-box', root), close);
    });
  },

  confirm(title, html, yes = 'Sí', no = 'No') {
    return this.open({
      title, html,
      buttons: [{ label: yes, value: true, cls: 'primary' }, { label: no, value: false, cls: 'ghost' }]
    });
  },

  info(title, html, ok = 'Entendido') {
    return this.open({ title, html, buttons: [{ label: ok, value: true, cls: 'primary' }] });
  }
};

/* =====================================================================
   7. UI — render, animaciones y "game juice"
   ===================================================================== */
const UI = {
  els: {},
  moveBtns: [],
  expShown: 0,
  lastMoney: null,

  init() {
    const ids = ['arena', 'foeInfo', 'foeName', 'foeLv', 'foeTypes', 'foeStatus', 'foeTeam', 'foeHpFill', 'foeSpot', 'foeSprite',
      'plSpot', 'plSprite', 'plInfo', 'plName', 'plStars', 'plLv', 'plTypes', 'plStatus', 'plHpFill', 'plHpText',
      'plExpFill', 'idleHint', 'idleText', 'idleExtra', 'ctas', 'app', 'fxLayer', 'flash', 'logPrev', 'logCur', 'moves', 'btnMain', 'btnBag', 'btnTeam',
      'btnHeal', 'btnShop', 'btnRebirth', 'btnMap', 'btnCity', 'btnDex', 'btnSpeed', 'btnMute', 'btnSettings', 'zoneName', 'zoneLevels',
      'medals', 'money', 'strip', 'starter', 'starterList', 'evo', 'evoImg', 'evoText', 'evoBtn', 'reb', 'rebStage', 'rebText', 'rebBtn'];
    for (const id of ids) this.els[id] = document.getElementById(id);

    for (let i = 0; i < 4; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'move-btn';
      b.innerHTML = '<span class="mv-name">—</span><span class="mv-meta"><span class="mv-type"></span><span class="mv-pp num"></span></span>' +
        '<span class="mv-eff num" hidden></span>';
      b.addEventListener('click', () => Game.onMove(i));
      this.els.moves.appendChild(b);
      this.moveBtns.push(b);
    }

    for (const img of [this.els.foeSprite, this.els.plSprite]) {
      img.addEventListener('error', () => img.classList.add('broken'));
      img.addEventListener('load', () => img.classList.remove('broken'));
    }

    // Botones de la zona (gimnasio, Liga, pisos de la Cueva…) con delegación
    this.els.ctas.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-act]');
      if (!b || b.disabled) return;
      Game.onCta(b.dataset.act);
    });
  },

  /* ---------- Helpers ---------- */
  typeBadge(type) {
    const t = DATA.TYPES[type];
    return `<span class="type-badge" style="--tc:${t.color};--tt:${textOn(t.color)}">${t.name}</span>`;
  },
  variantBadges(m) {
    return (m.isShiny ? '<span class="var-badge shiny" title="Shiny (variocolor)">✦</span>' : '') +
           (m.isAlpha ? '<span class="var-badge alpha" title="Alfa">ALFA</span>' : '');
  },
  statusBadge(m) {
    if (m.hp <= 0) return '<span class="status-tag" style="--sc:#5b2630">DEB</span>';
    if (!m.status) return '';
    const s = DATA.STATUS[m.status];
    return `<span class="status-tag" style="--sc:${s.color}">${s.short}</span>`;
  },
  /* Icono de objeto: sprite de PokéAPI con emoji de respaldo */
  itemIcon(id, cls = '') {
    const it = DATA.ITEMS[id];
    return `<span class="item-ico ${cls}"><img src="${itemSprite(id)}" alt="" draggable="false" loading="lazy" ` +
      'onerror="this.parentNode.classList.add(\'noimg\')">' + `<i>${it.icon || '•'}</i></span>`;
  },
  talentBadge(m) {
    return [m.talent, m.talent2].filter(Boolean).map((id) => {
      const t = DATA.TALENTS[id];
      return `<span class="talent-badge" title="${esc(t.desc)}">${t.icon} ${esc(t.name)}</span>`;
    }).join('');
  },
  ascBadge(m) { return m.ascension > 0 ? `<span class="asc-badge" title="Ascensión">💎${m.ascension}</span>` : ''; },
  heldBadge(m) {
    if (!m.heldItem) return '';
    return `<span class="held-badge" title="${esc(DATA.ITEMS[m.heldItem].name)}">${this.itemIcon(m.heldItem, 'xs')}</span>`;
  },
  sprite(side) { return side === 'player' ? this.els.plSprite : this.els.foeSprite; },
  setSrc(img, url) { if (img.dataset.src !== url) { img.dataset.src = url; img.src = url; } },

  /* Medalla dibujada en SVG (8 formas) */
  medalSvg(badgeId, owned, size = 16) {
    const b = DATA.BADGES[badgeId];
    const fill = owned ? b.color : '#232b3a';
    const line = owned ? '#0b0e14' : '#3a4458';
    const inner = owned ? 'rgba(255,255,255,.75)' : '#2d3647';
    const star = (n, r1, r2) => {
      const pts = [];
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 === 0 ? r1 : r2;
        const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        pts.push(`${(8 + Math.cos(a) * r).toFixed(2)},${(8 + Math.sin(a) * r).toFixed(2)}`);
      }
      return pts.join(' ');
    };
    let shape = '';
    switch (b.shape) {
      case 'octagon':
        shape = `<polygon points="5,1 11,1 15,5 15,11 11,15 5,15 1,11 1,5" fill="${fill}" stroke="${line}" stroke-width="1.2"/>` +
                `<rect x="5.5" y="5.5" width="5" height="5" fill="${inner}"/>`;
        break;
      case 'drop':
        shape = `<path d="M8 1 C11.5 5.5 14 8.4 14 10.6 A6 4.9 0 0 1 2 10.6 C2 8.4 4.5 5.5 8 1 Z" fill="${fill}" stroke="${line}" stroke-width="1.2"/>` +
                `<ellipse cx="6.2" cy="10.2" rx="1.5" ry="2" fill="${inner}"/>`;
        break;
      case 'flower':
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          shape += `<circle cx="${(8 + Math.cos(a) * 4.2).toFixed(2)}" cy="${(8 + Math.sin(a) * 4.2).toFixed(2)}" r="3.1" fill="${fill}" stroke="${line}" stroke-width="0.9"/>`;
        }
        shape += `<circle cx="8" cy="8" r="2.6" fill="${owned ? '#ffe680' : inner}" stroke="${line}" stroke-width="0.8"/>`;
        break;
      case 'heart':
        shape = `<path d="M8 14.5 C3 10.8 1.2 8.2 1.2 5.6 A3.4 3.4 0 0 1 8 4.3 A3.4 3.4 0 0 1 14.8 5.6 C14.8 8.2 13 10.8 8 14.5 Z" fill="${fill}" stroke="${line}" stroke-width="1.1"/>` +
                `<ellipse cx="5.2" cy="6" rx="1.3" ry="1.6" fill="${inner}"/>`;
        break;
      case 'ring':
        shape = `<circle cx="8" cy="8" r="6.6" fill="${fill}" stroke="${line}" stroke-width="1.1"/>` +
                `<circle cx="8" cy="8" r="3.4" fill="${owned ? '#0b0e14' : '#1b2230'}" stroke="${line}" stroke-width="0.9"/>` +
                `<circle cx="8" cy="8" r="1.3" fill="${inner}"/>`;
        break;
      case 'flame':
        shape = `<path d="M8 1 C10 4 13.5 6 13.5 10 A5.5 5.2 0 0 1 2.5 10 C2.5 7.5 4 6 5 4.5 C5.4 6.5 6.4 7 7 7 C6.6 5 7 3 8 1 Z" fill="${fill}" stroke="${line}" stroke-width="1.1"/>` +
                `<path d="M8 8.2 C9.2 9.6 10.4 10.4 10.4 11.8 A2.4 2.2 0 0 1 5.6 11.8 C5.6 10.4 6.8 9.6 8 8.2 Z" fill="${owned ? '#ffe680' : inner}"/>`;
        break;
      case 'leaf':
        shape = `<path d="M8 1 C13 4 14.5 8 13 11.5 C11.5 14.5 9 15 8 15 C7 15 4.5 14.5 3 11.5 C1.5 8 3 4 8 1 Z" fill="${fill}" stroke="${line}" stroke-width="1.1"/>` +
                `<path d="M8 3 L8 14 M8 7 L5.4 5.6 M8 7 L10.6 5.6 M8 10 L5 8.6 M8 10 L11 8.6" stroke="${inner}" stroke-width="0.9" fill="none"/>`;
        break;
      default:
        shape = `<polygon points="${star(8, 7.2, 4.3)}" fill="${fill}" stroke="${line}" stroke-width="1"/>` +
                `<circle cx="8" cy="8" r="2.4" fill="${inner}"/>`;
    }
    return `<svg class="medal-svg ${owned ? 'owned' : ''}" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${shape}</svg>`;
  },

  /* Huevo pixel-art con 3 grietas ocultas (color de las manchas configurable) */
  eggSvg(spotColor = '#6cbf5a', spotDark = '#4f9c42') {
    const W = 16, H = 20, cx = 8, cy = 11;
    let rects = '';
    const spot = [[9, 5], [10, 5], [9, 6], [5, 10], [6, 10], [5, 11], [6, 11], [10, 13], [11, 13], [10, 14], [7, 16], [8, 16]];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dy = (y + 0.5 - cy) / (y + 0.5 < cy ? 9.6 : 8.6);
        const rx = 6.9 * (y + 0.5 < cy ? 0.82 + 0.18 * (y / cy) : 1);
        const dx = (x + 0.5 - cx) / rx;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        let c = '#f6eed6';
        if (d > 0.78) c = '#2a2320';
        else if (x >= 11 || (x >= 10 && y >= 14)) c = '#ddd0ae';
        else if ((x === 5 && y === 4) || (x === 4 && y === 5) || (x === 5 && y === 5)) c = '#ffffff';
        if (c !== '#2a2320' && spot.some(([sx, sy]) => sx === x && sy === y)) c = x >= 10 ? spotDark : spotColor;
        rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c}"/>`;
      }
    }
    const crack = (cls, pts) => `<polyline class="crack ${cls}" points="${pts}" fill="none" stroke="#1a1412" stroke-width="0.75" stroke-linejoin="miter"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="egg-svg" shape-rendering="crispEdges">${rects}` +
      crack('c1', '3.5,8 5.5,9 4.8,10.5 7,11.3') +
      crack('c2', '9,3.2 10.2,5.4 9.2,6.6 11.6,8.2') +
      crack('c3', '4.2,13.5 6.4,14.4 7.6,13.2 9.8,15 12.2,13.8') +
      '</svg>';
  },

  async play(el, cls, ms) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    await wait(ms);
    el.classList.remove(cls);
  },

  async tween(el, frames, ms, easing = 'ease-out') {
    const last = frames[frames.length - 1];
    const apply = () => { for (const k of Object.keys(last)) if (k !== 'offset') el.style[k] = last[k]; };
    if (typeof el.animate !== 'function') { apply(); await wait(ms); return; }
    const a = el.animate(frames, { duration: Math.max(1, ms / speed()), easing, fill: 'forwards' });
    try { await a.finished; } catch (e) { /* cancelada */ }
    apply();
    a.cancel();
  },

  spriteBox(side) {
    const ar = this.els.arena.getBoundingClientRect();
    const r = this.sprite(side).getBoundingClientRect();
    return {
      x: r.left - ar.left + r.width / 2,
      y: r.top - ar.top + r.height / 2,
      w: r.width, h: r.height,
      top: r.top - ar.top, bottom: r.bottom - ar.top
    };
  },

  /* ---------- Ajustes visuales ---------- */
  applySettings() {
    const s = State.save.settings;
    document.documentElement.style.setProperty('--spd', String(s.speed));
    this.els.btnSpeed.textContent = 'x' + s.speed;
    this.els.btnSpeed.classList.toggle('fast', s.speed > 1);
    this.els.btnMute.textContent = s.muted ? '🔇' : '🔊';
    this.els.btnMute.setAttribute('aria-label', s.muted ? 'Activar sonido' : 'Silenciar sonido');
  },

  setArenaTheme(theme) {
    const arena = this.els.arena;
    for (const c of Array.from(arena.classList)) if (c.startsWith('zone-')) arena.classList.remove(c);
    arena.classList.add('zone-' + theme);
  },

  applyZone() {
    const id = State.save.zone;
    const z = DATA.ZONES[id];
    if (!State.battle) this.setArenaTheme(State.league ? DATA.LEAGUE.theme : z.theme);
    this.els.zoneName.textContent = State.league ? DATA.LEAGUE.name : z.name;
    this.els.zoneLevels.textContent = State.league ? DATA.LEAGUE.place : (z.cave ? `Piso ${State.save.cave.floor} · ${Cave.levelsLabel()}` : z.levels);
    this.renderMedals();
    this.renderCtas();
    this.renderStrip();
  },

  /* Medallas compactas: número + las conseguidas */
  renderMedals() {
    const ids = Object.keys(DATA.BADGES);
    const owned = ids.filter((id) => State.save.badges[id]);
    const last = owned.length ? owned[owned.length - 1] : ids[0];
    this.els.medals.innerHTML = this.medalSvg(last, owned.length > 0, 13) +
      `<b class="num">${owned.length}/${ids.length}</b>` + (State.save.champion ? '<b class="champ" title="Campeón de la Liga">👑</b>' : '');
    this.els.medals.title = ids.map((id) => `${DATA.BADGES[id].name}: ${State.save.badges[id] ? 'conseguida' : 'pendiente'}`).join(' · ');
  },

  /* Modo de la interfaz: exploración (acciones de zona + barra inferior)
     o combate (4 movimientos + fila de combate, sin barra inferior) */
  setMode(battle) {
    const app = this.els.app;
    if (app && app.classList.contains('battle') !== battle) app.classList.toggle('battle', battle);
  },

  /* Información de la zona dentro de la arena (sin botones) y botones de
     Gimnasio / Liga / Cueva en la zona inferior de controles */
  renderCtas() {
    const el = this.els.ctas;
    const s = State.save;
    const z = DATA.ZONES[s.zone];
    const off = State.busy || !!State.battle;
    let html = '';
    let text = 'Pulsa <b>BUSCAR</b> para<br>explorar la zona';
    let extra = '';

    if (State.league) {
      const L = State.league;
      const next = DATA.LEAGUE.members[L.idx];
      text = `<b>${esc(DATA.LEAGUE.name.toUpperCase())}</b><br>Siguiente: ${esc(next.name)}`;
      extra = `<div class="league-steps">${DATA.LEAGUE.members.map((m, i) =>
        `<i class="${i < L.idx ? 'done' : i === L.idx ? 'cur' : ''}" style="--gc:${DATA.TYPES[m.type].color}">${i < L.idx ? '✓' : i + 1}</i>`).join('')}</div>` +
        '<p class="cta-note">Sin Centro Pokémon entre combates</p>';
      html = `<button class="gym-cta ghost" data-act="leagueQuit" type="button" ${off ? 'disabled' : ''}>🏳 <span>Retirarse de la Liga</span></button>`;
    } else {
      if (z.gym) {
        const g = DATA.GYMS[z.gym];
        const unlocked = Gym.unlocked(z.gym);
        const won = !!s.badges[g.badge];
        html += `<button class="gym-cta ${won ? 'won' : ''}" data-act="gym" type="button" ${!unlocked || off ? 'disabled' : ''}>` +
          (unlocked ? `${this.medalSvg(g.badge, won, 20)}<span>${won ? 'Revancha con' : 'Retar a'} ${esc(g.leader)}</span>`
                    : `🔒 <span>${esc(g.leader)} · requiere ${esc(DATA.BADGES[g.requires].name)}</span>`) + '</button>';
      }
      if (z.league) {
        const ok = League.unlocked();
        html += `<button class="gym-cta league-cta ${s.champion ? 'won' : ''}" data-act="league" type="button" ${!ok || off ? 'disabled' : ''}>` +
          (ok ? `🏆 <span>${s.champion ? 'Revancha en la Liga' : 'Entrar en la Liga'}</span>`
              : `🔒 <span>Liga · requiere ${esc(DATA.BADGES[DATA.LEAGUE.requires].name)}</span>`) + '</button>';
      }
      if (z.cave) {
        const c = s.cave;
        const wins = c.wins[c.floor] || 0;
        text = `<b>PISO ${c.floor}</b> · ${Cave.levelsLabel()}<br>Botín x${Cave.lootMult().toFixed(1)}`;
        html += '<div class="floor-sel">' +
          `<button class="floor-btn" data-act="floorDown" type="button" ${c.floor <= 1 || off ? 'disabled' : ''} aria-label="Piso anterior">◀</button>` +
          `<span class="floor-num num">Piso ${c.floor}<small>${c.floor < c.maxFloor ? 'superado' : `${Math.min(wins, C.caveWinsToUnlock)}/${C.caveWinsToUnlock} para bajar`}</small></span>` +
          `<button class="floor-btn" data-act="floorUp" type="button" ${c.floor >= c.maxFloor || off ? 'disabled' : ''} aria-label="Piso siguiente">▶</button>` +
          '</div>';
      }
    }
    this.els.idleText.innerHTML = text;
    this.els.idleExtra.innerHTML = extra;
    this.els.idleExtra.hidden = !extra;
    this.els.idleHint.classList.toggle('compact', !!extra);
    el.innerHTML = html;
    el.hidden = !html;
  },

  /* Barra fina con cebos activos, Liga y Cueva */
  renderStrip() {
    const s = State.save;
    const chips = [];
    const L = s.lures;
    if (L.rare > 0)  chips.push(`<span class="strip-chip rare" title="Incienso Raro: solo raros">🌟 Raro <b class="num">${L.rare}</b></span>`);
    if (L.alpha > 0) chips.push(`<span class="strip-chip alpha" title="Cebo Alfa: salvajes Alfa">🔴 Alfa <b class="num">${L.alpha}</b></span>`);
    if (L.shiny > 0) chips.push(`<span class="strip-chip shiny" title="Incienso Shiny: x${C.shinyIncenseMult} Shiny">✦ Shiny <b class="num">${L.shiny}</b></span>`);
    if (State.league) chips.push(`<span class="strip-chip league">🏆 Liga <b class="num">${State.league.idx + 1}/${DATA.LEAGUE.members.length}</b></span>`);
    this.els.strip.innerHTML = chips.join('');
    this.els.strip.hidden = !chips.length;
  },

  renderMoney() {
    const el = this.els.money;
    const v = State.save.money;
    el.textContent = money(v);
    if (this.lastMoney !== null && v !== this.lastMoney) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
    this.lastMoney = v;
  },

  /* ---------- Barras ---------- */
  setHp(side, hp, max) {
    const fill = side === 'player' ? this.els.plHpFill : this.els.foeHpFill;
    const p = max > 0 ? clamp(hp / max, 0, 1) : 0;
    fill.style.width = (p * 100).toFixed(1) + '%';
    fill.classList.toggle('mid', p <= 0.5 && p > 0.2);
    fill.classList.toggle('low', p <= 0.2);
    if (side === 'player') this.els.plHpText.textContent = `${Math.max(0, hp)}/${max}`;
  },

  tweenHp(side, from, to) {
    const mon = side === 'player' ? Team.displayed() : (State.battle ? State.battle.foe.mon : null);
    if (!mon || from === to) { if (mon) this.setHp(side, to, mon.stats.hp); return Promise.resolve(); }
    const max = mon.stats.hp;
    const dur = clamp(Math.abs(from - to) / max * 900, 260, 900) / speed();
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        const eased = 1 - (1 - k) * (1 - k);
        this.setHp(side, Math.round(from + (to - from) * eased), max);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  },

  expFrac(m) {
    if (m.level >= Mon.maxLevel(m)) return 1;
    const a = Mon.expFor(m, m.level), b = Mon.expFor(m, m.level + 1);
    return clamp((m.exp - a) / Math.max(1, b - a), 0, 1);
  },
  setExp(frac) {
    this.expShown = frac;
    this.els.plExpFill.style.width = (frac * 100).toFixed(1) + '%';
  },
  tweenExp(to) {
    const from = this.expShown;
    if (Math.abs(to - from) < 0.001) { this.setExp(to); return Promise.resolve(); }
    const dur = clamp(Math.abs(to - from) * 1000, 250, 1000) / speed();
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        this.setExp(from + (to - from) * k);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  },

  /* ---------- Render de cajas ---------- */
  renderStatus(el, status) {
    if (status && DATA.STATUS[status]) {
      el.hidden = false;
      el.textContent = DATA.STATUS[status].short;
      el.style.setProperty('--sc', DATA.STATUS[status].color);
    } else {
      el.hidden = true;
    }
  },

  applyVariantLook(side, m, boss = false) {
    const img = this.sprite(side);
    const wrap = img.parentElement;
    img.classList.toggle('alpha', !!m.isAlpha);
    img.classList.toggle('raid-boss', boss);
    wrap.classList.toggle('alpha-aura', !!m.isAlpha);
    wrap.classList.toggle('shiny-glint', !!m.isShiny);
    wrap.classList.toggle('starred', (m.rebirths || 0) > 0 && !m.isAlpha && !m.ascension);
    wrap.classList.toggle('ascended', (m.ascension || 0) > 0);
  },

  /* Especie que se ve en pantalla (Transformación cambia el aspecto) */
  shownSpecies(f, m) { return f && f.tf ? f.tf.speciesId : m.speciesId; },
  shownTypes(f, m) { return f && f.tf ? f.tf.types : Mon.sp(m).types; },

  renderPlayer(opts = {}) {
    const m = Team.displayed();
    if (!m) return;
    const B = State.battle;
    const f = B && B.player.mon === m ? B.player : null;
    this.els.plName.textContent = Mon.name(m);
    this.els.plLv.textContent = 'Nv' + m.level;
    this.els.plStars.textContent = '★' + m.rebirths + (m.ascension > 0 ? ` 💎${m.ascension}` : '');
    this.els.plStars.classList.toggle('has', m.rebirths > 0);
    this.els.plTypes.innerHTML = this.shownTypes(f, m).map((t) => this.typeBadge(t)).join('') + this.variantBadges(m) + this.heldBadge(m);
    this.renderStatus(this.els.plStatus, m.status);
    this.setHp('player', m.hp, m.stats.hp);
    if (!opts.keepExp) this.setExp(this.expFrac(m));
    this.setSrc(this.els.plSprite, Mon.spriteUrl(this.shownSpecies(f, m), true, m.isShiny));
    this.applyVariantLook('player', m);
  },

  renderFoe() {
    const B = State.battle;
    if (!B) return;
    const m = B.foe.mon;
    this.els.foeName.textContent = Mon.name(m);
    this.els.foeLv.textContent = 'Nv' + m.level;
    this.els.foeTypes.innerHTML = this.shownTypes(B.foe, m).map((t) => this.typeBadge(t)).join('') + this.variantBadges(m) +
      (B.raid ? '<span class="var-badge boss">JEFE</span>' : '');
    this.renderStatus(this.els.foeStatus, m.status);
    this.setHp('foe', m.hp, m.stats.hp);
    this.setSrc(this.els.foeSprite, Mon.spriteUrl(this.shownSpecies(B.foe, m), false, m.isShiny));
    this.applyVariantLook('foe', m, !!B.raid);
    this.els.foeInfo.classList.toggle('boss', !!B.raid);
    const team = this.els.foeTeam;
    if (B.trainer && B.trainer.team.length > 1) {
      team.hidden = false;
      team.innerHTML = B.trainer.team.map((t, i) =>
        `<i class="${t.hp <= 0 ? 'out' : ''} ${i === B.trainer.idx ? 'cur' : ''}"></i>`).join('');
    } else {
      team.hidden = true;
      team.innerHTML = '';
    }
  },

  renderInfo(side) { if (side === 'player') this.renderPlayer({ keepExp: true }); else this.renderFoe(); },

  renderMoves() {
    const m = Team.displayed();
    if (!m) return;
    const B = State.battle;
    const inBattle = !!B && !B.over;
    const f = inBattle && B.player.mon === m ? B.player : null;
    const moves = f ? Battle.movesOf(f) : m.moves;
    const allOut = moves.length > 0 && moves.every((s) => s.pp <= 0);
    this.els.moves.classList.toggle('idle', !inBattle);
    const foeTypes = inBattle ? Battle.typesOf(B.foe) : null;

    this.moveBtns.forEach((btn, i) => {
      const slot = moves[i];
      const name = $('.mv-name', btn), type = $('.mv-type', btn), pp = $('.mv-pp', btn);
      const effEl = $('.mv-eff', btn);
      btn.classList.remove('empty', 'inherited');
      this.setEffBadge(btn, effEl, null);
      if (!slot) {
        btn.classList.add('empty');
        btn.style.removeProperty('--tc');
        btn.style.removeProperty('--tt');
        name.textContent = '—';
        type.textContent = '';
        pp.textContent = '';
        btn.disabled = true;
        return;
      }
      let mv = DATA.MOVES[slot.id];
      const maxPP = f && f.tf ? 5 : mv.pp;
      let ppText = `${slot.pp}/${maxPP}`;
      if (allOut && inBattle && i === 0) { mv = DATA.MOVES.struggle; ppText = '∞'; }
      const color = DATA.TYPES[mv.type].color;
      btn.style.setProperty('--tc', color);
      btn.style.setProperty('--tt', textOn(color));
      btn.classList.toggle('inherited', !(f && f.tf) && Mon.isInherited(m, slot.id));
      name.textContent = mv.name;
      type.textContent = DATA.TYPES[mv.type].name;
      pp.textContent = 'PP ' + ppText;
      pp.classList.toggle('out', slot.pp <= 0 && !(allOut && i === 0));
      pp.classList.toggle('low', slot.pp > 0 && slot.pp <= Math.ceil(maxPP / 4));
      btn.disabled = !inBattle || State.busy || (allOut ? i !== 0 : slot.pp <= 0);
      if (foeTypes && mv.power > 0) this.setEffBadge(btn, effEl, Battle.typeEff(mv.type, foeTypes));
    });
  },

  setEffBadge(btn, el, mult) {
    el.classList.remove('super', 'weak', 'immune');
    if (mult === null || mult === 1) {
      el.hidden = true;
      el.textContent = '';
      btn.classList.remove('has-eff');
      btn.removeAttribute('aria-description');
      return;
    }
    let cls, label;
    if (mult === 0)      { cls = 'immune'; label = 'Sin efecto'; }
    else if (mult > 1)   { cls = 'super';  label = 'Muy eficaz'; }
    else                 { cls = 'weak';   label = 'Poco eficaz'; }
    el.textContent = 'x' + mult;
    el.classList.add(cls);
    el.title = label;
    el.hidden = false;
    btn.classList.add('has-eff');
    btn.setAttribute('aria-description', `${label} (x${mult})`);
  },

  refresh() {
    const B = State.battle;
    const inBattle = !!B && !B.over;
    const noFlee = inBattle && (!!B.trainer || !!B.raid);
    const busy = State.busy;
    const has = Team.hasTeam();
    const L = State.league;
    const main = this.els.btnMain;
    if (noFlee) main.textContent = B.raid ? '💀 SIN HUIDA' : '🏟 SIN HUIDA';
    else if (inBattle) main.textContent = '🏃 HUIR';
    else if (L) main.textContent = `⚔ VS ${DATA.LEAGUE.members[L.idx].name.toUpperCase()}`;
    else main.textContent = '⚔ BUSCAR';
    main.classList.toggle('run', inBattle);
    main.classList.toggle('league', !inBattle && !!L);
    main.classList.toggle('pulse', !inBattle && !busy);
    main.disabled = busy || !has || noFlee;
    this.els.btnBag.disabled = busy || !has;
    this.els.btnTeam.disabled = busy || !has;
    $('span', this.els.btnTeam).textContent = inBattle ? 'CAMBIAR' : 'EQUIPO';
    for (const b of [this.els.btnHeal, this.els.btnShop, this.els.btnRebirth, this.els.btnMap, this.els.btnCity]) {
      b.disabled = busy || inBattle || !has || !!L;
    }
    this.els.btnDex.disabled = busy || inBattle || !has;
    this.els.btnRebirth.classList.toggle('ready', has && !inBattle && !L && Team.all().some((m) => Mon.canRebirth(m)));
    this.els.btnSettings.disabled = busy;
    this.setMode(!!B);
    this.renderCtas();
    this.renderStrip();
    this.renderMoney();
    this.renderMoves();
  },

  /* ---------- Log: un solo mensaje que sustituye al anterior ---------- */
  setLog(text) {
    const cur = this.els.logCur;
    this.els.logPrev.textContent = '';
    cur.textContent = text;
    this.fitLog();
    cur.classList.remove('pop');
    void cur.offsetWidth;
    cur.classList.add('pop');
  },
  fitLog() {
    const cur = this.els.logCur, box = this.els.logCur.parentElement;
    cur.style.fontSize = '';
    cur.style.lineHeight = '';
    const cs = getComputedStyle(box);
    const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let size = parseFloat(getComputedStyle(cur).fontSize);
    while (cur.scrollHeight > avail + 1 && size > 15) {
      size -= 1;
      cur.style.fontSize = size + 'px';
      cur.style.lineHeight = Math.round(size * 1.12) + 'px';
    }
  },
  async say(text, hold) {
    this.setLog(text);
    await wait(hold !== undefined ? hold : 430 + Math.min(text.length * 13, 520));
  },
  note(text) { this.setLog(text); },

  /* ---------- Efectos ---------- */
  floatAt(x, y, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'float-txt ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    this.els.fxLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 3000);
  },
  floatText(side, text, cls = '', dy = 0) {
    const b = this.spriteBox(side);
    this.floatAt(b.x + rand(-14, 14), b.top + b.h * 0.3 + dy, text, cls);
  },

  burstAt(x, y, color, n = 8, star = false, layer = null) {
    const host = layer || this.els.fxLayer;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      p.className = 'particle' + (star ? ' star' : '');
      if (star) p.textContent = '★';
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const dist = rand(star ? 40 : 28, star ? 110 : 72);
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      p.style.setProperty('--pc', color);
      host.appendChild(p);
      p.addEventListener('animationend', () => p.remove(), { once: true });
      setTimeout(() => p.remove(), 2500);
    }
  },
  burst(side, color, n = 8) {
    const b = this.spriteBox(side);
    this.burstAt(b.x, b.top + b.h * 0.55, color, n);
  },

  sparkle(side, waves = 3) {
    for (let w = 0; w < waves; w++) {
      setTimeout(() => {
        const b = this.spriteBox(side);
        for (let i = 0; i < 7; i++) {
          const s = document.createElement('span');
          s.className = 'sparkle';
          s.textContent = Math.random() < 0.5 ? '✦' : '✧';
          s.style.left = (b.x + (Math.random() - 0.5) * b.w * 0.8) + 'px';
          s.style.top = (b.top + b.h * 0.2 + Math.random() * b.h * 0.6) + 'px';
          s.style.fontSize = rand(14, 28) + 'px';
          s.style.animationDelay = (Math.random() * 0.25) + 's';
          this.els.fxLayer.appendChild(s);
          s.addEventListener('animationend', () => s.remove(), { once: true });
          setTimeout(() => s.remove(), 2500);
        }
      }, (w * 380) / speed());
    }
  },

  shake(big) { return this.play(this.els.arena, big ? 'shake-big' : 'shake', big ? 460 : 320); },
  flash(color) {
    this.els.flash.style.background = color || '#fff';
    return this.play(this.els.flash, 'on', 180);
  },
  attackAnim(side) { return this.play(this.sprite(side), side === 'player' ? 'lunge-pl' : 'lunge-foe', 300); },
  hitAnim(side) { return this.play(this.sprite(side), 'hit-blink', 380); },
  statAnim(side, up) { return this.play(this.sprite(side), up ? 'stat-up' : 'stat-down', 520); },
  chargeAnim(side) { return this.play(this.sprite(side), 'charging', 520); },
  confuseAnim(side) { return this.play(this.sprite(side), 'dizzy', 600); },
  freezeAnim(side) { return this.play(this.sprite(side), 'frozen', 600); },

  async faint(side) {
    const img = this.sprite(side);
    img.classList.remove('fainted', 'withdrawn');
    void img.offsetWidth;
    img.classList.add('fainted');
    await wait(620);
  },

  async withdraw() {
    const img = this.els.plSprite;
    img.classList.remove('withdrawn');
    void img.offsetWidth;
    img.classList.add('withdrawn');
    await wait(380);
  },

  async foeEnter() {
    const img = this.els.foeSprite;
    img.classList.remove('fainted', 'absorbed', 'breakout');
    this.els.foeSpot.classList.remove('gone');
    this.play(this.els.foeInfo, 'slide-in-l', 380);
    await this.play(img, 'enter-foe', 480);
  },

  async playerEnter() {
    const img = this.els.plSprite;
    img.classList.remove('fainted', 'withdrawn');
    await this.play(img, 'enter-pl', 480);
  },

  enterBattle() {
    this.els.idleHint.hidden = true;
    this.els.foeInfo.hidden = false;
    this.els.foeSpot.hidden = false;
    this.els.plSprite.classList.remove('fainted', 'withdrawn');
    this.renderPlayer();
    this.renderFoe();
    this.refresh();
  },

  async exitBattle() {
    if (!this.els.foeSpot.hidden) {
      this.els.foeSpot.classList.add('gone');
      await wait(300);
    }
    this.els.foeSpot.hidden = true;
    this.els.foeSpot.classList.remove('gone');
    this.els.foeInfo.hidden = true;
    this.els.foeInfo.classList.remove('boss');
    this.els.foeTeam.hidden = true;
    this.els.foeSprite.classList.remove('fainted', 'absorbed', 'breakout', 'raid-boss');
    $$('.ball-fx, .gym-banner', this.els.arena).forEach((b) => b.remove());
    this.els.idleHint.hidden = false;
    this.applyZone();
    const pl = this.els.plSprite;
    const needEnter = pl.classList.contains('fainted') || pl.classList.contains('withdrawn');
    this.renderPlayer();
    this.refresh();
    if (needEnter) await this.playerEnter();
  },

  /* Cartel de presentación (Líder, Alto Mando, Campeón o Jefe de incursión) */
  async trainerBanner(o) {
    this.setMode(true);
    const el = document.createElement('div');
    el.className = 'gym-banner' + (o.cls ? ' ' + o.cls : '');
    el.style.setProperty('--gc', o.color);
    el.innerHTML =
      `<div class="gb-medal">${o.icon}</div>` +
      '<div class="gb-text">' +
        `<span class="gb-kicker">${esc(o.kicker)}</span>` +
        `<b>${esc(o.name)}</b>` +
        `<span class="gb-type">${esc(o.sub)}</span>` +
      '</div>';
    this.els.arena.appendChild(el);
    const k = Math.min(speed(), 2);
    await sleep(2100 / k);
    el.classList.add('out');
    await sleep(380 / k);
    el.remove();
  },

  levelUpFx() {
    this.floatText('player', '¡NV ARRIBA!', 'lvl', -16);
    this.burst('player', '#ffcb05', 12);
    this.play(this.els.plInfo, 'glow', 700);
  },

  healFx() {
    this.play(this.els.plSprite, 'heal-glow', 900);
    this.burst('player', '#7dffa0', 10);
    setTimeout(() => this.burst('player', '#ffffff', 8), 250);
  },

  moveCardHtml(id) {
    const mv = DATA.MOVES[id];
    const pow = Battle.powerLabel(mv);
    const acc = mv.acc === null ? '—' : mv.acc;
    return `<div class="move-card">${this.typeBadge(mv.type)}<b>${esc(mv.name)}</b>` +
      `<span class="mc-stats num">POT ${pow} · PRE ${acc}<br>PP ${mv.pp}</span></div>`;
  },

  /* ---------- Bola de captura ---------- */
  spawnBall(itemId) {
    const img = document.createElement('img');
    img.className = 'ball-fx';
    img.alt = '';
    img.src = itemSprite(itemId);
    this.els.fxLayer.appendChild(img);
    return img;
  },
  ballT(x, y, r = 0, s = 1) { return `translate(${x - 18}px, ${y - 18}px) rotate(${r}deg) scale(${s})`; },

  /* ---------- Pantalla de selección de inicial ---------- */
  showStarter() {
    const list = this.els.starterList;
    list.innerHTML = '';
    for (const id of DATA.STARTERS) {
      const sp = DATA.POKEDEX[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'starter-card';
      card.style.setProperty('--tc', DATA.TYPES[sp.types[0]].color);
      card.innerHTML =
        `<img src="${Mon.spriteUrl(id)}" alt="${esc(sp.name)}" draggable="false">` +
        '<div>' +
          `<div class="sc-name">${esc(sp.name.toUpperCase())}</div>` +
          `<div class="sc-types">${sp.types.map((t) => this.typeBadge(t)).join('')}</div>` +
          `<div class="sc-flavor">${esc(sp.flavor || '')}</div>` +
        '</div>';
      card.addEventListener('click', () => Game.pickStarter(id));
      list.appendChild(card);
    }
    this.els.starter.hidden = false;
  },
  hideStarter() { this.els.starter.hidden = true; },

  /* Espera a que se pulse el botón de una superposición */
  waitBtn(btn) {
    btn.hidden = false;
    return new Promise((resolve) => {
      btn.onclick = () => { Sfx.menu(); btn.onclick = null; resolve(); };
    });
  },

  /* ---------- Secuencia de evolución ---------- */
  async evolution(mon, toId) {
    const ov = this.els.evo, img = this.els.evoImg, txt = this.els.evoText, btn = this.els.evoBtn;
    const oldName = Mon.name(mon);
    const fromUrl = Mon.sprite(mon, false);
    const toUrl = Mon.spriteUrl(toId, false, mon.isShiny);
    const pre = new Image();
    pre.src = toUrl;
    const evoSpeed = Math.min(speed(), 2);

    img.src = fromUrl;
    img.className = 'evo-sprite';
    btn.hidden = true;
    ov.classList.add('show');
    txt.textContent = `¿Eh? ¡${oldName} está evolucionando!`;
    Sfx.confirm();
    buzz(30);
    await sleep(1200 / evoSpeed);

    img.classList.add('silhouette');
    let delay = 440, toggle = false, i = 0;
    while (delay > 45) {
      toggle = !toggle;
      img.src = toggle ? toUrl : fromUrl;
      Sfx.evolveTick(i++);
      await sleep(delay / evoSpeed);
      delay *= 0.87;
    }
    img.src = toUrl;
    ov.classList.add('flash');
    await sleep(260);
    img.classList.remove('silhouette');
    await sleep(240);
    ov.classList.remove('flash');

    Sfx.evolve();
    buzz([60, 40, 140]);
    const newName = mon.nickname || DATA.POKEDEX[toId].name;
    txt.textContent = `¡Enhorabuena! ¡Tu ${oldName} ha evolucionado en ${newName}!`;
    await this.waitBtn(btn);
    ov.classList.remove('show');
  },

  /* Coordenadas del centro del escenario dentro de la superposición */
  stageCenter() {
    const r = this.els.rebStage.getBoundingClientRect();
    const orr = this.els.reb.getBoundingClientRect();
    return { x: r.left - orr.left + r.width / 2, y: r.top - orr.top + r.height / 2 };
  },

  /* Huevo que se agita, se agrieta y eclosiona (común a Renacer y Casino) */
  async eggCrackSequence(lines, k, spotA, spotB) {
    const stage = this.els.rebStage, txt = this.els.rebText;
    stage.innerHTML = `<div class="reb-egg">${this.eggSvg(spotA, spotB)}</div>`;
    const egg = $('.reb-egg', stage);
    for (let i = 0; i < 3; i++) {
      txt.textContent = lines[i];
      egg.classList.remove('wobble');
      void egg.offsetWidth;
      egg.classList.add('wobble');
      if (i === 2) egg.classList.add('hard');
      await sleep(260 / k);
      $(`.crack.c${i + 1}`, egg).classList.add('on');
      Sfx.crack(i);
      buzz(40 + i * 40);
      await sleep(820 / k);
    }
    egg.classList.remove('wobble');
    egg.classList.add('shiver');
    await sleep(650 / k);
  },

  async hatchReveal(toUrl, burstColor) {
    const ov = this.els.reb, stage = this.els.rebStage;
    Sfx.hatch();
    buzz([60, 40, 60, 40, 240]);
    ov.classList.add('flash');
    await sleep(180);
    stage.innerHTML = `<img class="reb-mon born" src="${toUrl}" alt="" draggable="false">`;
    ov.classList.add('hatched');
    const c = this.stageCenter();
    this.burstAt(c.x, c.y, burstColor, 24, true, ov);
    setTimeout(() => this.burstAt(c.x, c.y, '#fff6c0', 16, true, ov), 260);
    await sleep(300);
    ov.classList.remove('flash');
  },

  closeReb() {
    this.els.reb.classList.remove('show', 'hatched', 'flash', 'alpha-awake');
    this.els.rebStage.classList.remove('shiny-awake', 'alpha-awake');
  },

  /* ---------- Renacimiento: luz → huevo → grietas → eclosión ---------- */
  async rebirthAnim(o) {
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    const pre = new Image();
    pre.src = o.toUrl;
    btn.hidden = true;
    btn.textContent = '¡GENIAL!';
    ov.classList.remove('hatched', 'flash');
    stage.innerHTML = `<img class="reb-mon" src="${o.fromUrl}" alt="" draggable="false">`;
    ov.classList.add('show');
    txt.textContent = `${o.oldName} se está envolviendo en luz...`;
    Sfx.charge();
    await sleep(1000 / k);

    $('.reb-mon', stage).classList.add('glow-white');
    Sfx.absorb();
    buzz(40);
    await sleep(1100 / k);

    ov.classList.add('flash');
    await sleep(160);
    ov.classList.remove('flash');
    txt.textContent = '¡Se ha convertido en un Huevo!';
    Sfx.drop();
    await this.eggCrackSequence(['...', '¡El Huevo se está moviendo!', '¡Está a punto de eclosionar!'], k);
    await this.hatchReveal(o.toUrl, '#ffd84a');

    const stars = '★'.repeat(Math.min(o.stars, 5)) + (o.stars > 5 ? `×${o.stars}` : '');
    txt.innerHTML =
      `<span class="reb-title">¡${esc(o.newName)} ha renacido! <b class="reb-stars">${stars}</b></span>` +
      `<span class="reb-line num">+${pct(C.rebirthStatBonus * o.stars)} estadísticas · +${pct(C.rebirthExpBonus * o.stars)} EXP</span>` +
      `<span class="reb-line">Conserva <b>${esc(o.moveName)}</b> desde el Nv ${C.rebirthLevel}</span>`;
    if (o.becameShiny) {
      await sleep(700);
      Sfx.shiny();
      buzz([20, 40, 20, 40, 20, 40, 120]);
      stage.classList.add('shiny-awake');
      txt.innerHTML += '<span class="reb-shiny">✦ ¡¡HA DESPERTADO COMO SHINY!! ✦</span>';
    }
    if (o.becameAlpha) {
      await sleep(700);
      Sfx.alpha();
      buzz([120, 60, 200]);
      stage.classList.add('alpha-awake');
      txt.innerHTML += '<span class="reb-alpha">🔴 ¡¡HA DESPERTADO COMO ALFA!! 🔴</span>';
    }
    await this.waitBtn(btn);
    this.closeReb();
  },

  /* ---------- Suero Alfa: temblor, aura roja y sonido épico ---------- */
  async serumAnim(mon, mode = 'alpha') {
    if (mode === 'shiny') return this.shinySerumAnim(mon);
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    btn.hidden = true;
    btn.textContent = '¡BRUTAL!';
    ov.classList.remove('hatched', 'flash');
    stage.innerHTML = `<img class="reb-mon" src="${Mon.sprite(mon)}" alt="" draggable="false">`;
    ov.classList.add('show');
    txt.textContent = `${Mon.name(mon)} bebe el Suero Alfa...`;
    Sfx.potion();
    await sleep(900 / k);
    const img = $('.reb-mon', stage);
    img.classList.add('serum-shake');
    txt.textContent = '¡Su cuerpo empieza a temblar!';
    Sfx.charge();
    buzz([40, 30, 40, 30, 40]);
    await sleep(1300 / k);
    ov.classList.add('flash', 'alpha-awake');
    Sfx.epic();
    buzz([150, 60, 250]);
    await sleep(200);
    ov.classList.remove('flash');
    img.classList.remove('serum-shake');
    img.classList.add('alpha-grow');
    const c = this.stageCenter();
    this.burstAt(c.x, c.y, '#ff3b3b', 26, false, ov);
    setTimeout(() => this.burstAt(c.x, c.y, '#ffb347', 18, true, ov), 240);
    txt.innerHTML = `<span class="reb-title">¡${esc(Mon.name(mon))} es ahora ALFA!</span>` +
      `<span class="reb-line num">+${pct(C.alphaStatMult - 1)} estadísticas · tamaño gigante · aura roja</span>`;
    await this.waitBtn(btn);
    this.closeReb();
  },

  /* ---------- Suero Shiny: destellos y cambio de color ---------- */
  async shinySerumAnim(mon) {
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    btn.hidden = true;
    btn.textContent = '¡PRECIOSO!';
    ov.classList.remove('hatched', 'flash');
    stage.innerHTML = `<img class="reb-mon" src="${Mon.spriteUrl(mon.speciesId)}" alt="" draggable="false">`;
    ov.classList.add('show');
    txt.textContent = `${Mon.name(mon)} bebe el Suero Shiny...`;
    Sfx.potion();
    await sleep(900 / k);
    const img = $('.reb-mon', stage);
    img.classList.add('glow-white');
    Sfx.charge();
    await sleep(900 / k);
    ov.classList.add('flash');
    img.src = Mon.spriteUrl(mon.speciesId, false, true);
    img.classList.remove('glow-white');
    stage.classList.add('shiny-awake');
    Sfx.shiny();
    buzz([20, 40, 20, 40, 20, 40, 120]);
    await sleep(200);
    ov.classList.remove('flash');
    const c = this.stageCenter();
    this.burstAt(c.x, c.y, '#fff3a0', 22, true, ov);
    txt.innerHTML = `<span class="reb-title">¡${esc(Mon.name(mon))} es ahora SHINY!</span>` +
      `<span class="reb-line num">+${pct(C.shinyStatMult - 1)} estadísticas · colores variocolor</span>`;
    await this.waitBtn(btn);
    this.closeReb();
  },

  /* ---------- Ascensión 💎: luz prismática ---------- */
  async ascendAnim(mon, rank) {
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    btn.hidden = true;
    btn.textContent = '¡IMPARABLE!';
    ov.classList.remove('hatched', 'flash');
    ov.classList.add('show', 'ascend');
    stage.innerHTML = `<img class="reb-mon" src="${Mon.sprite(mon)}" alt="" draggable="false">`;
    txt.textContent = `Los Fragmentos rodean a ${Mon.name(mon)}...`;
    Sfx.charge();
    await sleep(900 / k);
    const img = $('.reb-mon', stage);
    img.classList.add('prism-charge');
    Sfx.beam();
    buzz([40, 30, 40, 30, 80]);
    await sleep(1300 / k);
    ov.classList.add('flash');
    Sfx.epic();
    await sleep(220);
    ov.classList.remove('flash');
    img.classList.remove('prism-charge');
    stage.classList.add('ascended-stage');
    const c = this.stageCenter();
    this.burstAt(c.x, c.y, '#c18bff', 24, true, ov);
    setTimeout(() => this.burstAt(c.x, c.y, '#ffd84a', 20, true, ov), 260);
    txt.innerHTML = `<span class="reb-title">¡${esc(Mon.name(mon))} ha ascendido! <b class="asc-big">💎${rank}</b></span>` +
      `<span class="reb-line num">Nivel máximo ${Mon.maxLevel(mon)} · estadísticas x${Math.pow(C.ascension.statMult, rank).toFixed(2).replace(/\.?0+$/, '')}</span>`;
    Sfx.badge();
    await this.waitBtn(btn);
    ov.classList.remove('ascend');
    stage.classList.remove('ascended-stage');
    this.closeReb();
  },

  /* ---------- Casino: ruleta de sprites → huevo → eclosión ---------- */
  async gachaAnim(o) {
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    const toUrl = Mon.spriteUrl(o.speciesId, false, o.shiny);
    const pre = new Image();
    pre.src = toUrl;
    btn.hidden = true;
    btn.textContent = '¡A POR MÁS!';
    ov.classList.remove('hatched', 'flash');
    ov.classList.add('show');

    // 1) Ruleta que se frena poco a poco
    stage.innerHTML = '<div class="roulette"><img alt="" draggable="false"></div>';
    const rimg = $('.roulette img', stage);
    txt.textContent = `${o.eggName}: ¡la ruleta está girando!`;
    let delay = 55, i = 0;
    while (delay < 360) {
      rimg.src = Mon.spriteUrl(pick(o.pool), false, false);
      Sfx.tick();
      if (i % 3 === 0) buzz(8);
      await sleep(delay / k);
      delay *= 1.11;
      i++;
    }
    rimg.parentElement.classList.add('stop');
    rimg.style.filter = 'brightness(0)';
    rimg.src = toUrl;
    txt.textContent = o.legendary ? '¡¿Qué es esa presencia?!' : '¡Un Huevo ha salido de la máquina!';
    if (o.legendary) { Sfx.legend(); this.shakeEl(stage); }
    else Sfx.drop();
    await sleep(1000 / k);

    // 2) Huevo con el color del tipo de huevo
    await this.eggCrackSequence(['...', '¡Se está moviendo!', o.legendary ? '¡Una energía inmensa sale del Huevo!' : '¡Está a punto de eclosionar!'], k, o.spot, o.spotDark);
    await this.hatchReveal(toUrl, o.color);

    const sp = DATA.POKEDEX[o.speciesId];
    txt.innerHTML = `<span class="reb-title">¡Ha nacido ${esc(sp.name)}!</span>` +
      `<span class="reb-line num">Nv ${o.level} · ${o.dest === 'party' ? 'se une a tu equipo' : 'enviado a la Caja del PC'}</span>`;
    if (o.legendary) txt.innerHTML += '<span class="reb-legend">★ ¡POKÉMON LEGENDARIO! ★</span>';
    if (o.shiny) {
      await sleep(600);
      Sfx.shiny();
      stage.classList.add('shiny-awake');
      txt.innerHTML += '<span class="reb-shiny">✦ ¡¡SHINY!! ✦</span>';
    }
    if (o.alpha) {
      await sleep(600);
      Sfx.alpha();
      stage.classList.add('alpha-awake');
      buzz([120, 60, 200]);
      txt.innerHTML += '<span class="reb-alpha">🔴 ¡¡ALFA!! 🔴</span>';
    }
    await this.waitBtn(btn);
    this.closeReb();
  },

  shakeEl(el) { el.classList.remove('shake-big'); void el.offsetWidth; el.classList.add('shake-big'); setTimeout(() => el.classList.remove('shake-big'), 600); }
};

/* =====================================================================
   8. AI — elección de movimiento del rival
   ===================================================================== */
const AI = {
  choose(self, target) {
    if (self.recharging) return 'recharge';
    if (self.charging) return self.charging;
    const usable = Battle.movesOf(self).filter((s) => s.pp > 0);
    if (!usable.length) return 'struggle';
    const tTypes = Battle.typesOf(target);
    const hpRatio = self.mon.hp / self.mon.stats.hp;
    const chosen = pickWeighted(usable, (s) => {
      const mv = DATA.MOVES[s.id];
      const e = mv.effect || {};
      if (mv.dreamEater) return target.mon.status === 'slp' ? 70 : 0.5;
      if (e.kind === 'ohko') return Battle.speedOf(target) > Battle.speedOf(self) ? 0.5 : 12;
      if (Battle.isDamaging(mv)) {
        const eff = (mv.levelDamage || mv.psywave) ? 1 : Battle.typeEff(mv.type, tTypes);
        if (mv.selfKO) return hpRatio < 0.3 ? 40 : 4;
        if (mv.recharge) return eff === 0 ? 0.5 : 25 + (mv.power || 40) * eff * 0.3;
        return eff === 0 ? 1 : 30 + (mv.power || 40) * eff * 0.5;
      }
      if (e.kind === 'status' && target.mon.status) return 2;
      if (e.kind === 'status' && e.status === 'slp' && Mon.hasTalent(target.mon, 'coldmind')) return 1;
      if (e.kind === 'confuse' && target.confused > 0) return 2;
      if (e.kind === 'stat') {
        const who = e.target === 'self' ? self : target;
        const next = who.stages[e.stat] + e.stages;
        if (next > 6 || next < -6) return 2;
      }
      if (e.kind === 'seed' && target.seeded) return 2;
      if (e.kind === 'focus' && self.focus) return 2;
      if (e.kind === 'screen') return self[e.screen] ? 1 : 16;
      if (e.kind === 'haze') {
        const mine = Object.values(self.stages).reduce((a, b) => a + b, 0);
        const theirs = Object.values(target.stages).reduce((a, b) => a + b, 0);
        return mine < 0 || theirs > 1 ? 30 : 2;
      }
      if (e.kind === 'transform') return self.tf ? 0.5 : 80;
      if (e.kind === 'splash') return 1;
      if (e.kind === 'heal' || e.kind === 'rest') return hpRatio < 0.5 ? 45 : 2;
      return 22;
    });
    return chosen.id;
  }
};

/* =====================================================================
   9. BATTLE — motor de combate por turnos (reglas Gen 1 + extras)
   ===================================================================== */
const Battle = {
  fighter(mon, side) {
    const f = {
      mon, side,
      stages: { atk: 0, def: 0, spd: 0, spc: 0, acc: 0, eva: 0 },
      seeded: false,
      charging: null,
      recharging: false,
      flinch: false,
      focus: false,
      confused: 0,
      toxic: 0,          // contador de Tóxico (N/16)
      reflect: false,
      light_screen: false,
      tf: null,          // datos de Transformación
      warcry: null,      // estadística potenciada por Grito de Guerra
      sashUsed: false    // Banda Focus gastada
    };
    if (Mon.hasTalent(mon, 'warcry')) f.warcry = mon.stats.atk >= mon.stats.spc ? 'atk' : 'spc';
    f.sashUsed = false;
    return f;
  },

  who(f) {
    if (f.side !== 'foe') return Mon.name(f.mon);
    const B = State.battle;
    return B && B.trainer ? `${Mon.name(f.mon)} enemigo` : `${Mon.name(f.mon)} salvaje`;
  },

  /* Transformación cambia tipos, estadísticas y movimientos */
  typesOf(f) { return f.tf ? f.tf.types : Mon.sp(f.mon).types; },
  movesOf(f) { return f.tf ? f.tf.moves : f.mon.moves; },
  baseStat(f, key) { return f.tf && key !== 'hp' ? f.tf.stats[key] : f.mon.stats[key]; },
  critSpeed(f) { return DATA.POKEDEX[f.tf ? f.tf.speciesId : f.mon.speciesId].base.spd; },

  isDamaging(mv) {
    return mv.power > 0 || !!mv.fixedDamage || !!mv.levelDamage || !!mv.psywave ||
      !!(mv.effect && (mv.effect.kind === 'halfHp' || mv.effect.kind === 'ohko'));
  },
  powerLabel(mv) {
    if (mv.power > 0) return mv.hits ? `${mv.power}×${Array.isArray(mv.hits) ? mv.hits.join('-') : mv.hits}` : mv.power;
    if (mv.fixedDamage) return `=${mv.fixedDamage}`;
    if (mv.levelDamage) return '=Nv';
    if (mv.psywave) return '≈Nv';
    if (mv.effect && mv.effect.kind === 'halfHp') return '½';
    if (mv.effect && mv.effect.kind === 'ohko') return 'KO';
    return '—';
  },

  typeEff(moveType, defTypes) {
    const row = DATA.TYPE_CHART[moveType] || {};
    return defTypes.reduce((acc, t) => acc * (row[t] !== undefined ? row[t] : 1), 1);
  },

  stageMult(s) { return s >= 0 ? (2 + s) / 2 : 2 / (2 - s); },
  accMult(s) { return s >= 0 ? (3 + s) / 3 : 3 / (3 - s); },

  stat(f, key) {
    let v = this.baseStat(f, key) * this.stageMult(f.stages[key]);
    if (f.warcry === key) v *= 1 + C.talent.warCryBonus;
    return clamp(Math.floor(v), 1, 99999);
  },
  speedOf(f) {
    let s = this.stat(f, 'spd');
    if (f.mon.status === 'par') s = Math.floor(s / 4);
    return Math.max(1, s);
  },

  /* Fórmula de daño de 1ª Generación + objetos y talentos */
  calcDamage(att, def, mv) {
    const defTypes = this.typesOf(def);
    const eff = this.typeEff(mv.type, defTypes);
    if (eff === 0) return { dmg: 0, eff, crit: false };

    let critT = Math.floor(this.critSpeed(att) / 2);
    if (mv.highCrit) critT *= 8;
    if (att.focus) critT *= 4;
    if (att.mon.heldItem === 'scopelens') critT *= C.scopeLensMult;
    critT = Math.min(255, critT);
    const crit = Math.random() * 256 < critT;

    const special = DATA.SPECIAL_TYPES.includes(mv.type);
    const aKey = special ? 'spc' : 'atk';
    const dKey = special ? 'spc' : 'def';
    let A, D;
    if (crit) {
      A = this.baseStat(att, aKey);
      D = this.baseStat(def, dKey);
    } else {
      A = this.stat(att, aKey);
      D = this.stat(def, dKey);
      if (!special && att.mon.status === 'brn') A = Math.floor(A / 2);
      if ((!special && def.reflect) || (special && def.light_screen)) D *= 2;   // Reflejo / Pantalla de Luz
    }
    if (att.mon.heldItem === 'limitlens') D = Math.floor(D * (1 - C.dungeon.mythicHeld.limitDefIgnore));
    const L = crit ? att.mon.level * 2 : att.mon.level;
    let dmg = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * mv.power * A / Math.max(1, D)) / 50) + 2;
    if (this.typesOf(att).includes(mv.type)) dmg = Math.floor(dmg * 1.5); // STAB
    dmg = Math.floor(dmg * eff);
    dmg = Math.floor(dmg * rand(217, 255) / 255);
    if (crit && Mon.hasTalent(att.mon, 'critfury')) dmg = Math.floor(dmg * C.talent.critFuryMult);
    if (crit && att.mon.heldItem === 'limitlens') dmg = Math.floor(dmg * C.dungeon.mythicHeld.limitCritMult);
    if (eff > 1 && Mon.hasTalent(att.mon, 'coldmind')) dmg = Math.floor(dmg * (1 + C.talent.coldMindSeBonus));
    if (att.mon.heldItem === 'lifeorb') dmg = Math.floor(dmg * C.lifeOrbDamage);
    if (att.mon.heldItem === 'prismcharm' && this.inPrismArea()) dmg = Math.floor(dmg * C.dungeon.mythicHeld.prismDamage);
    return { dmg: Math.max(1, dmg), eff, crit };
  },

  /* Amuleto Prisma: Cueva Celeste y Mazmorras */
  inPrismArea() {
    return (typeof Dungeon !== 'undefined' && Dungeon.active) || !!(State.battle && State.battle.cave);
  },
  /* Banda Focus: con los PS al máximo aguanta un golpe mortal con 1 PS */
  sash(f, old, d) {
    if (f.mon.heldItem === 'focussash' && !f.sashUsed && old >= f.mon.stats.hp && d >= old) {
      f.sashUsed = true;
      return { d: old - 1, saved: true };
    }
    return { d, saved: false };
  },

  confusionDamage(f) {
    const A = this.stat(f, 'atk'), D = this.stat(f, 'def');
    const L = f.mon.level;
    const d = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * 40 * A / Math.max(1, D)) / 50) + 2;
    return Math.max(1, Math.floor(d * rand(217, 255) / 255));
  },

  rollHits(mv) {
    if (!mv.hits) return 1;
    if (!Array.isArray(mv.hits)) return mv.hits;
    const [a, b] = mv.hits;
    if (a === 2 && b === 5) {
      const r = Math.random();
      return r < 0.375 ? 2 : r < 0.75 ? 3 : r < 0.875 ? 4 : 5;
    }
    return rand(a, b);
  },

  spendPP(f, moveId) {
    const slot = this.movesOf(f).find((s) => s.id === moveId);
    if (slot && slot.pp > 0) slot.pp--;
    if (f.side === 'player') UI.renderMoves();
  },

  rank(a) {
    if (a.kind === 'move') return DATA.MOVES[a.id] ? (DATA.MOVES[a.id].priority || 0) : 0;
    if (a.kind === 'recharge') return 0;
    return 10;
  },
  compare(a, b) {
    const pa = this.rank(a), pb = this.rank(b);
    if (pa !== pb) return pb - pa;
    const sa = this.speedOf(a.f), sb = this.speedOf(b.f);
    if (sa !== sb) return sb - sa;
    return Math.random() < 0.5 ? -1 : 1;
  },

  /* pAct: { kind:'move', id } | { kind:'recharge' } | { kind:'item', item, target } | { kind:'switch', idx } | null */
  async turn(pAct) {
    const B = State.battle;
    if (!B || B.over) return;
    B.turn++;
    const acts = [];
    if (pAct) acts.push({ ...pAct, f: B.player });
    const foeId = AI.choose(B.foe, B.player);
    acts.push(foeId === 'recharge' ? { kind: 'recharge', f: B.foe } : { kind: 'move', id: foeId, f: B.foe });
    if (acts.length === 2) acts.sort((a, b) => this.compare(a, b));

    for (const a of acts) {
      if (B.over) return;
      if (a.f.mon.hp <= 0) continue;
      if (a.f.side === 'player' && a.f !== B.player) continue;
      if (a.f.side === 'foe' && a.f !== B.foe) continue;
      const target = a.f.side === 'player' ? B.foe : B.player;
      if (a.kind === 'move') await this.execute(a.f, target, a.id);
      else if (a.kind === 'recharge') await this.recharge(a.f);
      else if (a.kind === 'item') await this.useItem(a);
      else if (a.kind === 'switch') await this.switchTo(a.idx, false);
      if (B.over) return;
      if (await this.checkFaint(B)) return;
    }

    for (const side of ['player', 'foe']) {
      if (B.over) return;
      const f = side === 'player' ? B.player : B.foe;
      const o = side === 'player' ? B.foe : B.player;
      await this.residual(f, o);
      if (await this.checkFaint(B)) return;
    }
    B.player.flinch = false;
    B.foe.flinch = false;
  },

  async recharge(f) {
    f.recharging = false;
    await UI.say(`¡${this.who(f)} necesita recuperarse!`);
  },

  async useItem(a) {
    const it = DATA.ITEMS[a.item];
    if (!it) return;
    if (it.kind === 'ball') await Capture.throwBall(a.item);
    else if (it.kind === 'potion') await Items.usePotion(a.item, a.target);
    else if (it.kind === 'revive') await Items.useRevive(a.item, a.target);
  },

  async switchTo(idx, forced) {
    const B = State.battle;
    const m = State.save.party[idx];
    if (!B || !m || m.hp <= 0) return;
    if (!forced) {
      Sfx.swap();
      await UI.say(`¡${Mon.name(B.player.mon)}, vuelve!`, 420);
      await UI.withdraw();
    }
    B.player = this.fighter(m, 'player');
    B.participants.add(m.uid);
    UI.renderPlayer();
    UI.renderMoves();
    await UI.playerEnter();
    if (m.isShiny) { Sfx.shiny(); UI.sparkle('player', 2); }
    await UI.say(`¡Adelante, ${Mon.name(m)}!`, 420);
    await this.onEnter(B.player);
  },

  /* Talento al entrar en combate */
  async onEnter(f) {
    if (!f.warcry) return;
    Sfx.statUp();
    UI.floatText(f.side, `${DATA.STAT_SHORT[f.warcry]} ▲`, 'up');
    UI.statAnim(f.side, true);
    await UI.say(`¡Grito de Guerra! ${cap(DATA.STAT_NAMES[f.warcry])} de ${this.who(f)} sube un ${pct(C.talent.warCryBonus)}.`);
  },

  async execute(user, target, moveId) {
    const mv = DATA.MOVES[moveId];
    const m = user.mon;
    const uN = this.who(user);

    // 1) Estados que impiden actuar
    if (m.status === 'slp') {
      m.statusTurns = Math.max(0, (m.statusTurns || 1) - 1);
      user.charging = null;
      if (m.statusTurns <= 0) {
        m.status = null;
        UI.renderInfo(user.side);
        await UI.say(`¡${uN} se ha despertado!`);
      } else {
        UI.floatText(user.side, 'Zzz', 'info');
        await UI.say(`${uN} está dormido como un tronco.`);
      }
      return;
    }
    if (m.status === 'frz') {
      user.charging = null;
      if (chance(C.thawChance)) {
        m.status = null;
        UI.renderInfo(user.side);
        await UI.say(`¡${uN} se ha descongelado!`);
      } else {
        Sfx.freeze();
        UI.floatText(user.side, '❄', 'status');
        await Promise.all([UI.freezeAnim(user.side), UI.say(`¡${uN} está congelado!`)]);
        return;
      }
    }
    if (user.flinch) {
      user.flinch = false;
      user.charging = null;
      await UI.say(`¡${uN} retrocedió y no pudo atacar!`);
      return;
    }
    if (user.confused > 0) {
      user.confused--;
      if (user.confused <= 0) {
        await UI.say(`¡${uN} ya no está confuso!`);
      } else {
        Sfx.confused();
        UI.floatText(user.side, '???', 'status');
        await Promise.all([UI.confuseAnim(user.side), UI.say(`¡${uN} está confuso!`, 480)]);
        if (chance(C.confusionSelfHitPct)) {
          user.charging = null;
          await this.directDamage(user, this.confusionDamage(user));
          await UI.say('¡Está tan confuso que se ha herido a sí mismo!');
          return;
        }
      }
    }
    if (m.status === 'par' && chance(25)) {
      user.charging = null;
      Sfx.status();
      UI.floatText(user.side, 'PAR', 'status');
      await UI.say(`¡${uN} está paralizado! No se puede mover.`);
      return;
    }

    // 2) Movimientos de dos turnos
    if (mv.charge && user.charging !== moveId) {
      this.spendPP(user, moveId);
      user.charging = moveId;
      await UI.say(`¡${uN} usó ${mv.name}!`, 380);
      Sfx.charge();
      await Promise.all([UI.chargeAnim(user.side), UI.say(`¡${uN} ${mv.charge}!`)]);
      return;
    }
    if (user.charging === moveId) user.charging = null;
    else if (moveId !== 'struggle') this.spendPP(user, moveId);

    await UI.say(`¡${uN} usó ${mv.name}!`, 380);
    await this.perform(user, target, mv);
  },

  /* Precisión y resolución (también la usa Metrónomo) */
  async perform(user, target, mv) {
    const uN = this.who(user);
    if (mv.acc !== null) {
      const acc = mv.acc * this.accMult(user.stages.acc - target.stages.eva);
      if (!chance(acc)) {
        Sfx.miss();
        UI.floatText(target.side, 'FALLO', 'miss');
        await UI.say(`¡El ataque de ${uN} falló!`);
        if (mv.selfKO) await this.selfKO(user);
        return;
      }
    }
    if (this.isDamaging(mv)) await this.damageMove(user, target, mv);
    else await this.statusMove(user, target, mv);
  },

  async damageMove(user, target, mv) {
    const B = State.battle;
    const tTypes = this.typesOf(target);
    const tN = this.who(target), uN = this.who(user);
    const e = mv.effect || null;
    let dmg, eff, crit = false, fixed = false;

    if (mv.dreamEater && target.mon.status !== 'slp') {
      await UI.say(`¡${tN} no está dormido! No afecta...`);
      return;
    }
    if (e && e.kind === 'ohko') {
      eff = this.typeEff(mv.type, tTypes) === 0 ? 0 : 1;
      if (eff && this.speedOf(target) > this.speedOf(user)) { await UI.say('¡Pero falló!'); return; }
      dmg = target.mon.hp;
      fixed = true;
    } else if (e && e.kind === 'halfHp') {
      eff = this.typeEff(mv.type, tTypes) === 0 ? 0 : 1;
      dmg = Math.max(1, Math.floor(target.mon.hp / 2));
      fixed = true;
    } else if (mv.fixedDamage) {
      eff = this.typeEff(mv.type, tTypes) === 0 ? 0 : 1;
      dmg = mv.fixedDamage;
      fixed = true;
    } else if (mv.levelDamage) {
      eff = 1;
      dmg = user.mon.level;
      fixed = true;
    } else if (mv.psywave) {
      eff = 1;
      dmg = rand(1, Math.max(1, Math.floor(user.mon.level * 1.5)));
      fixed = true;
    } else {
      ({ dmg, eff, crit } = this.calcDamage(user, target, mv));
    }
    if (eff === 0) {
      await UI.say(`No afecta a ${tN}...`);
      if (mv.selfKO) await this.selfKO(user);
      return;
    }

    if (mv.selfKO) { Sfx.boom(); UI.flash('#fff2c0'); UI.shake(true); buzz([100, 50, 160]); }
    if (mv.recharge) { Sfx.beam(); UI.flash('#fff7d0'); }
    await UI.attackAnim(user.side);

    let hits = this.rollHits(mv);
    let doubled = false;
    if (hits === 1 && !mv.selfKO && !(e && e.kind === 'ohko') && Mon.hasTalent(user.mon, 'doublestrike') && chance(C.talent.doubleStrikeChance)) {
      hits = 2;
      doubled = true;
    }
    const big = crit || (!fixed && eff > 1) || !!mv.selfKO || (e && e.kind === 'ohko');
    let total = 0, landed = 0, sashed = false;
    for (let h = 0; h < hits && target.mon.hp > 0; h++) {
      const old = target.mon.hp;
      const sv = this.sash(target, old, Math.min(dmg, old));
      const d = sv.d;
      target.mon.hp = old - d;
      if (sv.saved) sashed = true;
      total += d;
      landed++;

      if (h === 0) {
        if (crit) Sfx.crit();
        else if (!fixed && eff > 1) Sfx.superHit();
        else if (!fixed && eff < 1) Sfx.weak();
        else Sfx.hit();
        if (big) {
          UI.shake(crit || !!mv.selfKO);
          UI.flash();
          buzz(crit ? [45, 30, 70] : 60);
        }
        if (e && e.kind === 'ohko') UI.floatText(target.side, '¡FULMINADO!', 'tag', -30);
        else if (crit) UI.floatText(target.side, '¡CRÍTICO!', 'tag', -30);
        else if (!fixed && eff > 1) UI.floatText(target.side, '¡EFICAZ!', 'tag', -30);
      } else {
        Sfx.hit();
        if (doubled) UI.floatText(user.side, '¡x2!', 'tag', -20);
      }
      UI.burst(target.side, DATA.TYPES[mv.type].color, big ? 16 : 8);
      UI.floatText(target.side, `-${d}`, big && h === 0 ? 'big' : '');
      await Promise.all([UI.hitAnim(target.side), UI.tweenHp(target.side, old, target.mon.hp)]);
    }

    if (sashed) await UI.say(`¡${tN} ha aguantado el golpe gracias a la Banda Focus!`, 600);
    if (doubled && landed > 1) await UI.say(`¡Doble Golpe! ${uN} ha atacado dos veces.`, 520);
    else if (hits > 1) await UI.say(`¡Ha golpeado ${landed} ${landed === 1 ? 'vez' : 'veces'}!`, 520);
    if (e && e.kind === 'ohko') await UI.say('¡Fulminado de un solo golpe!', 560);
    if (crit) await UI.say(Mon.hasTalent(user.mon, 'critfury') ? '¡Golpe crítico con Furia Crítica!' : '¡Un golpe crítico!', 520);
    if (!fixed && eff > 1) await UI.say('¡Es muy eficaz!', 520);
    else if (!fixed && eff < 1) await UI.say('No es muy eficaz...', 520);

    // Un ataque de fuego descongela
    if (mv.type === 'fire' && target.mon.status === 'frz' && target.mon.hp > 0) {
      target.mon.status = null;
      UI.renderInfo(target.side);
      await UI.say(`¡El fuego ha descongelado a ${tN}!`);
    }

    // Drenaje
    if (mv.drain && user.mon.hp > 0) {
      await this.healBy(user, Math.max(1, Math.floor(total * mv.drain)));
      await UI.say(`¡${tN} ha perdido energía!`);
    }
    // Talento Vampiro
    if (Mon.hasTalent(user.mon, 'vampire') && user.mon.hp > 0 && user.mon.hp < user.mon.stats.hp) {
      await this.healBy(user, Math.max(1, Math.floor(total * C.talent.vampirePct)));
      await UI.say(`¡Vampiro! ${uN} absorbe vitalidad.`, 480);
    }

    // Día de Pago
    if (e && e.kind === 'payday' && user.side === 'player' && B) {
      B.payday = (B.payday || 0) + user.mon.level * C.paydayPerLevel;
      Sfx.coins();
      UI.floatText(target.side, '₽ ₽ ₽', 'money', -20);
      await UI.say('¡Han caído monedas por todas partes!');
    }

    // Efectos secundarios
    if (e && target.mon.hp > 0) {
      if (e.kind === 'status' && chance(e.chance !== undefined ? e.chance : 100)) {
        if (!tTypes.includes(mv.type)) await this.applyStatus(target, e.status, false);
      } else if (e.kind === 'flinch' && chance(e.chance)) {
        target.flinch = true;
      } else if (e.kind === 'stat' && chance(e.chance !== undefined ? e.chance : 100)) {
        await this.changeStat(e.target === 'self' ? user : target, e.stat, e.stages, false);
      } else if (e.kind === 'confuse' && chance(e.chance !== undefined ? e.chance : 100)) {
        await this.confuse(target, false);
      }
    }

    // Talento Escudo Estático: puede paralizar al atacante
    if (Mon.hasTalent(target.mon, 'staticshield') && target.mon.hp > 0 && user.mon.hp > 0 && !user.mon.status &&
        !this.typesOf(user).includes('electric') && chance(C.talent.staticShieldChance)) {
      await UI.say(`¡Escudo Estático de ${tN}!`, 420);
      await this.applyStatus(user, 'par', false);
    }

    // Retroceso
    if (mv.recoil && user.mon.hp > 0 && !mv.selfKO) {
      const rec = Math.min(user.mon.hp, Math.max(1, Math.floor(total * mv.recoil)));
      await this.directDamage(user, rec);
      await UI.say(`¡${uN} se ha herido por el retroceso!`);
    }
    // Vidasfera
    if (user.mon.heldItem === 'lifeorb' && user.mon.hp > 0 && !mv.selfKO && !fixed) {
      const rec = Math.min(user.mon.hp, Math.max(1, Math.floor(user.mon.stats.hp * C.lifeOrbRecoil)));
      await this.directDamage(user, rec);
      await UI.say(`¡La Vidasfera resta salud a ${uN}!`, 420);
    }

    if (mv.selfKO) await this.selfKO(user);

    // Hiperrayo: si el objetivo resiste, toca recargar
    if (mv.recharge && target.mon.hp > 0 && user.mon.hp > 0) user.recharging = true;
  },

  async healBy(f, amount) {
    const heal = Math.min(f.mon.stats.hp - f.mon.hp, amount);
    if (heal <= 0) return 0;
    const o = f.mon.hp;
    f.mon.hp += heal;
    UI.floatText(f.side, `+${heal}`, 'heal');
    await UI.tweenHp(f.side, o, f.mon.hp);
    return heal;
  },

  async selfKO(f) {
    if (f.mon.hp <= 0) return;
    const o = f.mon.hp;
    f.mon.hp = 0;
    await UI.tweenHp(f.side, o, 0);
  },

  async confuse(target, primary) {
    const tN = this.who(target);
    if (target.confused > 0) {
      if (primary) await UI.say(`¡${tN} ya está confuso!`);
      return false;
    }
    target.confused = rand(C.confusionTurns[0], C.confusionTurns[1]);
    Sfx.confused();
    UI.floatText(target.side, '???', 'status');
    await Promise.all([UI.confuseAnim(target.side), UI.say(`¡${tN} se ha quedado confuso!`)]);
    return true;
  },

  async statusMove(user, target, mv) {
    const B = State.battle;
    const e = mv.effect || {};
    const tTypes = this.typesOf(target);
    const tN = this.who(target), uN = this.who(user);

    switch (e.kind) {
      case 'stat':
        await this.changeStat(e.target === 'self' ? user : target, e.stat, e.stages, true);
        break;

      case 'status':
        if (this.typeEff(mv.type, tTypes) === 0) { await UI.say(`No afecta a ${tN}...`); break; }
        await this.applyStatus(target, e.status, true);
        break;

      case 'confuse':
        await this.confuse(target, true);
        break;

      case 'seed':
        if (tTypes.includes('grass')) { await UI.say(`No afecta a ${tN}...`); break; }
        if (target.seeded) { await UI.say('¡Pero falló!'); break; }
        target.seeded = true;
        Sfx.status();
        UI.burst(target.side, '#78C850', 10);
        UI.floatText(target.side, '🌱', 'status');
        await UI.say(`¡${tN} ha sido sembrado!`);
        break;

      case 'focus':
        if (user.focus) { await UI.say('¡Pero falló!'); break; }
        user.focus = true;
        Sfx.statUp();
        UI.statAnim(user.side, true);
        await UI.say(`¡${uN} se está concentrando!`);
        break;

      case 'screen': {
        const key = e.screen;
        if (user[key]) { await UI.say('¡Pero falló!'); break; }
        user[key] = true;
        Sfx.statUp();
        UI.burst(user.side, key === 'reflect' ? '#ffd0f0' : '#fff6b0', 12);
        UI.statAnim(user.side, true);
        await UI.say(key === 'reflect' ? `¡${uN} se protege del daño físico!` : `¡${uN} se protege del daño especial!`);
        break;
      }

      case 'haze':
        for (const f of [user, target]) {
          for (const k of Object.keys(f.stages)) f.stages[k] = 0;
          f.confused = 0;
          f.focus = false;
          f.reflect = false;
          f.light_screen = false;
          f.seeded = false;
          f.toxic = 0;
        }
        Sfx.statDown();
        UI.flash('#dfe7ff');
        await UI.say('¡Se han anulado todos los cambios de características!');
        break;

      case 'heal': {
        const m = user.mon;
        if (m.hp >= m.stats.hp) { await UI.say('¡Pero falló!'); break; }
        Sfx.potion();
        await this.healBy(user, Math.max(1, Math.floor(m.stats.hp * e.ratio)));
        await UI.say(`¡${uN} ha recuperado salud!`);
        break;
      }

      case 'rest': {
        const m = user.mon;
        if (m.hp >= m.stats.hp) { await UI.say('¡Pero falló!'); break; }
        Sfx.potion();
        await this.healBy(user, m.stats.hp);
        m.status = 'slp';
        m.statusTurns = 2;
        user.toxic = 0;
        UI.renderInfo(user.side);
        await UI.say(`¡${uN} se ha echado a dormir y ha recuperado toda su salud!`);
        break;
      }

      case 'transform': {
        if (user.tf) { await UI.say('¡Pero falló!'); break; }
        const src = target.tf || null;
        user.tf = {
          speciesId: src ? src.speciesId : target.mon.speciesId,
          types: this.typesOf(target).slice(),
          stats: { atk: this.baseStat(target, 'atk'), def: this.baseStat(target, 'def'), spd: this.baseStat(target, 'spd'), spc: this.baseStat(target, 'spc') },
          moves: this.movesOf(target).map((s) => ({ id: s.id, pp: 5 }))
        };
        Object.assign(user.stages, target.stages);
        Sfx.absorb();
        UI.flash('#f0d0ff');
        UI.renderInfo(user.side);
        if (user.side === 'player') UI.renderMoves();
        await UI.say(`¡${uN} se ha transformado en ${DATA.POKEDEX[user.tf.speciesId].name}!`);
        break;
      }

      case 'metronome': {
        const pool = Object.keys(DATA.MOVES).filter((id) => {
          const m2 = DATA.MOVES[id];
          return !['metronome', 'struggle', 'transform'].includes(id) && !m2.charge;
        });
        const id = pick(pool);
        Sfx.confirm();
        await UI.say(`¡Metrónomo ha elegido ${DATA.MOVES[id].name}!`);
        await this.perform(user, target, DATA.MOVES[id]);
        break;
      }

      case 'splash':
        await UI.say('¡Pero no pasó nada!');
        break;

      case 'roar':
        if (B && B.trainer) { await UI.say('¡Pero falló!'); break; }
        await this.roar(user, target);
        break;

      case 'flee':
        if (B && B.trainer) { await UI.say('¡Pero falló!'); break; }
        await this.teleport(user);
        break;

      default:
        await UI.say('¡Pero no pasó nada!');
    }
  },

  async applyStatus(target, st, primary) {
    const tN = this.who(target);
    const types = this.typesOf(target);
    const shown = st === 'tox' ? 'psn' : st;
    const info = DATA.STATUS[st];
    if (target.mon.status) {
      if (primary) await UI.say(target.mon.status === shown ? `¡${tN} ya está ${info.adj}!` : '¡Pero falló!');
      return false;
    }
    if (((st === 'psn' || st === 'tox') && types.includes('poison')) || (st === 'brn' && types.includes('fire')) ||
        (st === 'frz' && types.includes('ice'))) {
      if (primary) await UI.say(`No afecta a ${tN}...`);
      return false;
    }
    if (st === 'slp' && Mon.hasTalent(target.mon, 'coldmind')) {
      await UI.say(`¡Mente Fría! ${tN} no puede dormirse.`);
      return false;
    }
    target.mon.status = shown;
    target.mon.statusTurns = st === 'slp' ? rand(1, 7) : 0;
    if (st === 'tox') target.toxic = 1;
    if (st === 'slp' || st === 'frz') target.charging = null;
    if (st === 'frz') Sfx.freeze(); else Sfx.status();
    UI.floatText(target.side, info.short, 'status');
    UI.renderInfo(target.side);
    await UI.say(`¡${tN} ${info.inflict}!`);
    return true;
  },

  async changeStat(f, stat, stages, primary) {
    const n = this.who(f);
    const sName = cap(DATA.STAT_NAMES[stat]);
    const cur = f.stages[stat];
    const next = clamp(cur + stages, -6, 6);
    if (next === cur) {
      if (primary) await UI.say(`¡${sName} de ${n} no puede ${stages > 0 ? 'subir' : 'bajar'} más!`);
      return;
    }
    f.stages[stat] = next;
    const up = stages > 0;
    if (up) Sfx.statUp(); else Sfx.statDown();
    UI.floatText(f.side, `${DATA.STAT_SHORT[stat]} ${up ? '▲' : '▼'}`, up ? 'up' : 'down');
    UI.statAnim(f.side, up);
    const verb = up ? (stages > 1 ? 'subió mucho' : 'subió') : (stages < -1 ? 'bajó mucho' : 'bajó');
    await UI.say(`¡${sName} de ${n} ${verb}!`);
  },

  async roar(user, target) {
    const B = State.battle;
    Sfx.run();
    UI.burst(target.side, '#dfe7ff', 12);
    await UI.faint(target.side);
    if (user.side === 'foe') {
      await UI.say(`¡${Mon.name(target.mon)} ha salido despedido!`);
      await UI.say('¡El combate ha terminado!');
    } else {
      await UI.say(`¡${this.who(target)} ha salido volando!`);
    }
    B.over = true;
    await this.end('roar');
  },

  async teleport(user) {
    const B = State.battle;
    Sfx.run();
    UI.burst(user.side, '#f8a0ff', 14);
    await UI.faint(user.side);
    if (user.side === 'foe') {
      await UI.say(`¡${this.who(user)} se ha teletransportado!`);
    } else {
      State.save.stats.runs++;
      await UI.say('¡Has huido gracias a Teletransporte!');
    }
    B.over = true;
    await this.end('fled');
  },

  async residual(f, other) {
    const m = f.mon;
    if (m.hp <= 0 || !State.battle || State.battle.over) return;
    const n = this.who(f);

    if (m.status === 'psn' || m.status === 'brn') {
      let d = Math.max(1, Math.floor(m.stats.hp / 16));
      if (m.status === 'psn' && f.toxic > 0) { d = Math.max(1, Math.floor(m.stats.hp * f.toxic / 16)); f.toxic++; }
      await this.directDamage(f, d);
      await UI.say(m.status === 'psn' ? `¡${n} sufre por el veneno!` : `¡${n} se resiente de la quemadura!`);
      if (m.hp <= 0) return;
    }

    if (f.seeded && other.mon.hp > 0) {
      const d = Math.min(m.hp, Math.max(1, Math.floor(m.stats.hp / 16)));
      await this.directDamage(f, d);
      await this.healBy(other, d);
      await UI.say(`¡Drenadoras ha restado salud a ${n}!`);
      if (m.hp <= 0) return;
    }

    // Restos
    if (m.heldItem === 'leftovers' && m.hp < m.stats.hp) {
      await this.healBy(f, Math.max(1, Math.floor(m.stats.hp * C.leftoversRatio)));
      await UI.say(`¡${n} recupera salud gracias a los Restos!`, 420);
    }
  },

  async directDamage(f, d) {
    const o = f.mon.hp;
    f.mon.hp = Math.max(0, o - d);
    UI.floatText(f.side, `-${o - f.mon.hp}`, 'dot');
    await Promise.all([UI.hitAnim(f.side), UI.tweenHp(f.side, o, f.mon.hp)]);
  },

  async checkFaint(B) {
    if (B.foe.mon.hp <= 0) { await this.onFoeFaint(B); return true; }
    if (B.player.mon.hp <= 0) { await this.onPlayerFaint(B); return true; }
    return false;
  },

  /* Multiplicador de ₽: Cazatesoros (participante) y Moneda Amuleto (en el equipo) */
  moneyMult(B) {
    let k = 1;
    if (State.save.party.some((m) => Mon.hasTalent(m, 'treasure') && B.participants.has(m.uid))) k *= C.talent.treasureMult;
    if (Team.partyHolds('amuletcoin')) k *= C.amuletCoinMult;
    return k;
  },

  trainerLabel(t) {
    if (t.kind === 'gym') return `El Líder ${t.name}`;
    if (t.champion) return `El Campeón ${t.name}`;
    return `${t.name} del Alto Mando`;
  },

  /* EXP repartida: participantes + Repartir EXP, con estrellas, Huevo Suerte y Cueva */
  async awardExp(B, foe) {
    const sp = Mon.sp(foe);
    let total = Math.max(1, Math.floor(sp.baseExp * foe.level / 7));
    if (B.trainer) total = Math.floor(total * C.trainerExpMult);
    if (foe.isAlpha) total = Math.floor(total * C.alphaExpMult);
    if (B.cave) total = Math.floor(total * Cave.lootMult());
    const party = State.save.party;
    const gainers = party.filter((m) => m.hp > 0 && B.participants.has(m.uid));
    const sharers = party.filter((m) => m.hp > 0 && !B.participants.has(m.uid) && m.heldItem === 'expshare');
    const each = gainers.length ? Math.max(1, Math.floor(total / gainers.length)) : 0;
    const list = gainers.map((m) => ({ m, base: each, share: false }))
      .concat(sharers.map((m) => ({ m, base: Math.max(1, Math.floor(each * C.expShareRatio)), share: true })));
    for (const { m, base, share } of list) {
      Mon.addStatExp(m, foe.speciesId);
      if (m.level >= Mon.maxLevel(m)) continue;
      let gain = Math.floor(base * Mon.expBonusMult(m));
      if (m.heldItem === 'luckyegg') gain = Math.floor(gain * C.luckyEggMult);
      gain = Math.max(1, gain);
      const tags = [];
      if (m.rebirths > 0) tags.push(`★ +${pct(C.rebirthExpBonus * m.rebirths)}`);
      if (m.heldItem === 'luckyegg') tags.push('Huevo Suerte');
      if (share) tags.push('Repartir EXP');
      await UI.say(`¡${Mon.name(m)} ha ganado ${gain.toLocaleString('es-ES')} puntos de experiencia!${tags.length ? ` (${tags.join(' · ')})` : ''}`);
      await Progress.gainExp(m, gain, m === B.player.mon);
    }
  },

  async onFoeFaint(B) {
    const foe = B.foe.mon;
    const trainer = B.trainer;
    if (!trainer) B.over = true;
    Sfx.faint();
    await UI.faint('foe');
    await UI.say(`¡${cap(this.who(B.foe))} se ha debilitado!`);
    if (trainer) UI.renderFoe();

    await this.awardExp(B, foe);

    if (trainer) {
      trainer.idx++;
      if (trainer.idx < trainer.team.length) {
        const next = trainer.team[trainer.idx];
        await UI.say(`¡${this.trainerLabel(trainer)} va a sacar a ${Mon.name(next)}!`);
        B.foe = this.fighter(next, 'foe');
        B.participants = new Set(B.player.mon.hp > 0 ? [B.player.mon.uid] : []);
        Team.markSeen(next.speciesId);
        UI.renderFoe();
        await UI.foeEnter();
        UI.renderMoves();
        if (B.player.mon.hp <= 0) await this.onPlayerFaint(B);
        return;
      }
      B.over = true;
      if (trainer.kind === 'gym') await Gym.victory(B);
      else await League.victory(B);
      await this.end('win');
      return;
    }


    // Salvaje: Pokédólares
    State.save.stats.wins++;
    const mult = (foe.isShiny ? C.variantMoneyMult : 1) * (foe.isAlpha ? C.variantMoneyMult : 1);
    const extra = this.moneyMult(B) * (B.cave ? Cave.lootMult() : 1);
    const reward = Math.round((C.moneyBase + foe.level * C.moneyPerLevel) * mult * extra);
    State.save.money = Math.min(C.maxMoney, State.save.money + reward);
    Sfx.coin();
    UI.renderMoney();
    UI.floatText('player', `+${money(reward)}`, 'money', -10);
    const notes = [];
    if (mult > 1) notes.push(`x${mult} por variante`);
    if (extra > 1) notes.push(`x${extra.toFixed(extra % 1 ? 1 : 0)} bonus`);
    await UI.say(`¡Has conseguido ${money(reward)}!${notes.length ? ` (${notes.join(' · ')})` : ''}`);
    if (B.cave) await Cave.onWin();

    await this.end('win');
  },

  async onPlayerFaint(B) {
    Sfx.faint();
    buzz([80, 60, 80]);
    await UI.faint('player');
    await UI.say(`¡${Mon.name(B.player.mon)} se ha debilitado!`);
    B.player.mon.status = null;
    B.player.mon.statusTurns = 0;

    if (Team.alive().length > 0) {
      const idx = await Menus.openTeam('forced');
      await this.switchTo(idx, true);
      return;
    }
    B.over = true;
    State.save.stats.losses++;
    if (B.trainer) await UI.say(`Has perdido contra ${this.trainerLabel(B.trainer).replace(/^El /, 'el ')}...`);
    await this.end('lose');
  },

  async end(result) {
    const B = State.battle;
    if (B) B.over = true;
    State.battle = null;

    if (B && B.payday > 0 && result !== 'lose') {
      State.save.money = Math.min(C.maxMoney, State.save.money + B.payday);
      Sfx.coins();
      UI.renderMoney();
      await UI.say(`¡Has recogido ${money(B.payday)} del suelo!`);
    }

    // Derrota en la Liga: se acaba el recorrido
    if (B && B.trainer && B.trainer.kind === 'league' && result === 'lose') League.fail();

    if (Team.alive().length === 0) {
      await UI.say('¡No te quedan Pokémon en condiciones de combatir!');
      await UI.say('Corres a toda prisa al Centro Pokémon...');
      if (State.league) League.fail();
      Team.healAll();
      UI.renderPlayer();
      Sfx.heal();
      await UI.playerEnter();
      UI.healFx();
      await UI.say('¡Tu equipo está totalmente recuperado!');
    } else if (result === 'win') {
      for (const m of [...State.save.party]) {
        if (m.hp > 0) await Progress.checkEvolution(m);
      }
    }

    Save.write();
    await UI.exitBattle();
  }
};

/* =====================================================================
   10. CAPTURE — fórmula y animación de captura
   ===================================================================== */
const Capture = {
  probability(mon, it) {
    if (it.guaranteed) return 1;                       // Master Ball
    const max = mon.stats.hp;
    const hp = Math.max(1, mon.hp);
    const rate = Mon.sp(mon).catchRate;
    let a = ((3 * max - 2 * hp) * rate * it.ratio) / (3 * max);
    const bonus = C.catchStatusBonus[mon.status];
    if (bonus) a *= bonus;
    return clamp(a / 255, 0, 1);
  },

  roll(p) {
    if (p >= 1) return { shakes: 3, caught: true };
    const s = Math.pow(p, 1 / 4);
    let shakes = 0;
    while (shakes < 3 && Math.random() < s) shakes++;
    const caught = shakes === 3 && Math.random() < s;
    return { shakes, caught };
  },

  /* opts.p fuerza la probabilidad (intento especial de incursión).
     Devuelve true si el Pokémon queda atrapado. */
  async throwBall(ballId, opts = {}) {
    const B = State.battle;
    const it = DATA.ITEMS[ballId];
    const foe = B.foe.mon;
    State.save.bag[ballId] = Math.max(0, (State.save.bag[ballId] || 0) - 1);

    await UI.say(`¡Has lanzado una ${it.name}!`, 320);

    const start = UI.spriteBox('player');
    const end = UI.spriteBox('foe');
    const sx = start.x + start.w * 0.2, sy = start.top + start.h * 0.35;
    const ex = end.x, ey = end.top + end.h * 0.55;
    const cy = Math.min(sy, ey) - 120;
    const ball = UI.spawnBall(ballId);
    ball.style.transform = UI.ballT(sx, sy);
    const frames = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = sx + (ex - sx) * t;
      const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
      frames.push({ transform: UI.ballT(x, y, t * 720), offset: t });
    }
    Sfx.throwBall();
    await UI.tween(ball, frames, 620, 'linear');

    Sfx.absorb();
    UI.burstAt(ex, ey, it.guaranteed ? '#d070ff' : '#ffffff', 10);
    const foeImg = UI.els.foeSprite;
    foeImg.classList.remove('breakout');
    foeImg.classList.add('absorbed');
    await UI.tween(ball, [
      { transform: UI.ballT(ex, ey, 0) },
      { transform: UI.ballT(ex, ey - 14, -30, 1.15), offset: 0.5 },
      { transform: UI.ballT(ex, ey, 0) }
    ], 420);

    const gy = end.bottom - end.h * 0.16;
    Sfx.drop();
    await UI.tween(ball, [
      { transform: UI.ballT(ex, ey) },
      { transform: UI.ballT(ex, gy), offset: 0.45 },
      { transform: UI.ballT(ex, gy - 16), offset: 0.65 },
      { transform: UI.ballT(ex, gy), offset: 0.82 },
      { transform: UI.ballT(ex, gy - 5), offset: 0.91 },
      { transform: UI.ballT(ex, gy) }
    ], 520, 'ease-in');

    const p = opts.p !== undefined ? opts.p : this.probability(foe, it);
    const { shakes, caught } = this.roll(p);
    for (let i = 0; i < shakes; i++) {
      await wait(i === 0 ? 450 : 620);
      Sfx.wobble(i);
      buzz(35 + i * 25);
      await UI.tween(ball, [
        { transform: UI.ballT(ex, gy, 0) },
        { transform: UI.ballT(ex - 3, gy, -28), offset: 0.25 },
        { transform: UI.ballT(ex + 3, gy, 22), offset: 0.55 },
        { transform: UI.ballT(ex - 1, gy, -10), offset: 0.8 },
        { transform: UI.ballT(ex, gy, 0) }
      ], 520, 'ease-in-out');
    }
    await wait(caught ? 650 : 420);

    if (caught) {
      Sfx.click();
      ball.classList.add('caught');
      await wait(250);
      Sfx.fanfare();
      buzz([60, 40, 60, 40, 220]);
      UI.burstAt(ex, gy, '#ffd84a', 22, true);
      setTimeout(() => UI.burstAt(ex, gy, '#fff3a0', 14, true), 220 / speed());
      UI.flash('#fff3b0');
      await UI.say(`¡Ya está! ¡Has atrapado a ${Mon.name(foe)}!`, 1100);
      await this.store(foe, ballId);
      if (!opts.noEnd) {
        B.over = true;
        await Battle.end('caught');
      }
      return true;
    }
    Sfx.breakout();
    buzz(80);
    UI.burstAt(ex, gy - 10, '#ffffff', 12);
    ball.remove();
    foeImg.classList.remove('absorbed');
    void foeImg.offsetWidth;
    foeImg.classList.add('breakout');
    await UI.say(DATA.CATCH_FAIL_TEXT[shakes] || DATA.CATCH_FAIL_TEXT[0]);
    foeImg.classList.remove('breakout');
    return false;
  },

  async store(foe, ballId) {
    const mon = foe;
    mon.caughtBall = ballId;
    // Los jefes y los Pokémon de pisos profundos se normalizan (PS sin multiplicar, Nv máx. 100)
    Mon.capLevel(mon);
    const ratio = mon.hp / Math.max(1, mon.stats.hp);
    Mon.calcStats(mon);
    mon.hp = clamp(Math.round(mon.stats.hp * ratio), 1, mon.stats.hp);
    mon.metLevel = mon.level;
    mon.statusTurns = mon.status === 'slp' ? Math.max(1, mon.statusTurns) : 0;
    State.save.stats.caught++;
    const isNew = !State.save.pokedex.caught[mon.speciesId];
    Team.markCaught(mon.speciesId, mon);
    const where = Team.add(mon);
    if (isNew) await UI.say(`¡Se han registrado los datos de ${Mon.name(mon)} en la Pokédex!`);
    if (where === 'party') await UI.say(`¡${Mon.name(mon)} se ha unido a tu equipo!`);
    else await UI.say(`Tu equipo está lleno. ${Mon.name(mon)} se ha enviado a la Caja del PC.`);
    const v = Mon.variantLabel(mon);
    if (v) await UI.say(`¡Has conseguido un ${Mon.name(mon)} ${v}! ✦`);
  }
};

/* =====================================================================
   11. ITEMS — uso de objetos
   ===================================================================== */
const Items = {
  has(id) { return (State.save.bag[id] || 0) > 0; },
  take(id) { State.save.bag[id] = Math.max(0, (State.save.bag[id] || 0) - 1); },
  give(id, n = 1) { State.save.bag[id] = clamp((State.save.bag[id] || 0) + n, 0, C.stackMax); },

  async usePotion(itemId, idx) {
    const it = DATA.ITEMS[itemId];
    const m = State.save.party[idx];
    if (!it || !m || m.hp <= 0 || m.hp >= m.stats.hp || !this.has(itemId)) {
      await UI.say('No tendría ningún efecto.');
      return false;
    }
    this.take(itemId);
    const heal = Math.min(it.heal, m.stats.hp - m.hp);
    const shown = m === Team.displayed();
    Sfx.potion();
    if (shown) {
      const o = m.hp;
      m.hp += heal;
      UI.healFx();
      UI.floatText('player', `+${heal}`, 'heal');
      await UI.tweenHp('player', o, m.hp);
    } else {
      m.hp += heal;
    }
    await UI.say(`Has usado ${it.name}. ¡${Mon.name(m)} ha recuperado ${heal} PS!`);
    return true;
  },

  async useRevive(itemId, idx) {
    const it = DATA.ITEMS[itemId];
    const m = State.save.party[idx];
    if (!it || !m || m.hp > 0 || !this.has(itemId)) {
      await UI.say('No tendría ningún efecto.');
      return false;
    }
    this.take(itemId);
    m.hp = Math.max(1, Math.floor(m.stats.hp * (it.ratio || C.reviveRatio)));
    m.status = null;
    m.statusTurns = 0;
    Sfx.heal();
    await UI.say(`Has usado ${it.name}. ¡${Mon.name(m)} ha recuperado el conocimiento!`);
    if (!State.battle && m === Team.displayed()) { UI.renderPlayer(); await UI.playerEnter(); UI.healFx(); }
    return true;
  },

  async useCandy(m, itemId = 'rarecandy') {
    const max = Mon.maxLevel(m);
    if (m.level >= max) { await UI.say(`${Mon.name(m)} ya está en su nivel máximo (${max}).`); return false; }
    this.take(itemId);
    const shown = m === Team.displayed();
    Sfx.potion();
    const target = Math.min(max, m.level + (DATA.ITEMS[itemId].levels || 1));
    m.exp = Math.max(m.exp, Mon.expFor(m, target));
    await Progress.gainExp(m, 0, shown);
    await Progress.checkEvolution(m);
    return true;
  },

  async useSerum(m) {
    if (m.isAlpha) { await UI.say(`${Mon.name(m)} ya es Alfa.`); return false; }
    this.take('alphaserum');
    await UI.serumAnim(m);
    m.isAlpha = true;
    Mon.refreshStats(m);
    Team.markCaught(m.speciesId, m);
    State.save.stats.alphaSeen++;
    UI.renderPlayer();
    UI.note(`¡${Mon.name(m)} ahora es ALFA para siempre!`);
    return true;
  },

  async useShinySerum(m) {
    if (m.isShiny) { await UI.say(`${Mon.name(m)} ya es Shiny.`); return false; }
    this.take('shinyserum');
    await UI.serumAnim(m, 'shiny');
    m.isShiny = true;
    Mon.refreshStats(m);
    Team.markCaught(m.speciesId, m);
    State.save.stats.shinySeen++;
    UI.renderPlayer();
    UI.note(`¡${Mon.name(m)} ahora es SHINY para siempre!`);
    return true;
  },

  useScroll(m) {
    if ((m.talentSlots || 1) >= 2) return false;
    this.take('talentscroll');
    m.talentSlots = 2;
    Sfx.learn();
    return true;
  },

  async useStone(itemId, m) {
    const to = Mon.evoTarget(m, itemId);
    if (!to || !DATA.POKEDEX[to]) { await UI.say('No tendría ningún efecto.'); return false; }
    this.take(itemId);
    await UI.evolution(m, to);
    m.speciesId = to;
    Mon.refreshStats(m);
    Team.markCaught(to, m);
    if (m === Team.displayed()) { UI.renderPlayer(); await UI.playerEnter(); }
    await Progress.learnAt(m, m.level);
    return true;
  },

  equip(m, itemId) {
    if (m.heldItem) this.give(m.heldItem);
    this.take(itemId);
    m.heldItem = itemId;
    Sfx.confirm();
  },
  unequip(m) {
    if (!m.heldItem) return;
    this.give(m.heldItem);
    m.heldItem = null;
    Sfx.swap();
  },

  activateLure(itemId) {
    const it = DATA.ITEMS[itemId];
    this.take(itemId);
    State.save.lures[it.lure] += C.lureDurations[it.lure];
    Sfx.shiny();
    UI.renderStrip();
    UI.note(`¡${it.name} activado! Durará ${State.save.lures[it.lure]} ${it.lure === 'alpha' ? 'encuentros' : 'combates'}.`);
  },

  useVitamin(itemId, m) {
    const it = DATA.ITEMS[itemId];
    const k = it.stat;
    if ((m.vitamins[k] || 0) >= C.vitaminMax) return false;
    this.take(itemId);
    m.vitamins[k] = (m.vitamins[k] || 0) + 1;
    Mon.refreshStats(m);
    Sfx.statUp();
    return true;
  }
};

/* =====================================================================
   12. PROGRESS — EXP, niveles, movimientos y evolución
   ===================================================================== */
const Progress = {
  async gainExp(m, amount, isActive) {
    const max = Mon.maxLevel(m);
    if (m.level >= max) return;
    m.exp += amount;

    while (m.level < max && m.exp >= Mon.expFor(m, m.level + 1)) {
      if (isActive) await UI.tweenExp(1);
      const old = { ...m.stats };
      m.level++;
      Mon.calcStats(m);
      m.hp = m.hp > 0 ? Math.min(m.stats.hp, m.hp + (m.stats.hp - old.hp)) : 0;
      Sfx.levelUp();
      buzz([30, 40, 30]);
      if (isActive) {
        UI.renderPlayer({ keepExp: true });
        UI.setExp(0);
        UI.levelUpFx();
      }
      await UI.say(`¡${Mon.name(m)} ha subido al nivel ${m.level}!`, 800);
      const d = (k) => m.stats[k] - old[k];
      await UI.say(`PS +${d('hp')} · ATQ +${d('atk')} · DEF +${d('def')} · VEL +${d('spd')} · ESP +${d('spc')}`, 1000);
      await this.learnAt(m, m.level);
      if (Mon.canRebirth(m) && m.level === Mon.rebirthReq(m)) {
        await UI.say(`✨ ¡${Mon.name(m)} ya puede renacer en la Guardería! ✨`);
      }
    }
    if (m.level >= max) m.exp = Mon.expFor(m, max);
    if (isActive) await UI.tweenExp(UI.expFrac(m));
  },

  async learnAt(m, lvl) {
    for (const [lv, id] of Mon.learnsetOf(Mon.sp(m))) {
      if (lv !== lvl || !DATA.MOVES[id]) continue;
      if (m.moves.some((s) => s.id === id)) continue;
      await this.learn(m, id);
    }
  },

  /* Devuelve true si lo aprende */
  async learn(m, id) {
    const mv = DATA.MOVES[id];
    const name = Mon.name(m);
    if (m.moves.length < 4) {
      m.moves.push({ id, pp: mv.pp });
      Sfx.learn();
      UI.renderMoves();
      await UI.say(`¡${name} ha aprendido ${mv.name}!`);
      return true;
    }
    await UI.say(`${name} quiere aprender ${mv.name}...`);
    const choice = await Modal.open({
      title: `¿Aprender ${esc(mv.name)}?`,
      html: `<p>${esc(name)} ya conoce 4 movimientos. Elige uno para olvidarlo:</p>${UI.moveCardHtml(id)}` +
            (Mon.inherited(m).length ? '<p class="md-note">🔒 Los movimientos heredados por Renacimiento no se pueden olvidar.</p>' : ''),
      closable: false,
      buttons: [
        ...m.moves.map((s, i) => {
          const om = DATA.MOVES[s.id];
          const c = DATA.TYPES[om.type].color;
          const pow = Battle.isDamaging(om) ? `POT ${Battle.powerLabel(om)}` : 'Estado';
          const locked = Mon.isInherited(m, s.id);
          return {
            label: `${locked ? '🔒 ' : ''}${esc(om.name)}<small>${DATA.TYPES[om.type].name} · ${pow} · PP ${s.pp}/${om.pp}${locked ? ' · heredado' : ''}</small>`,
            value: i,
            disabled: locked,
            style: `--tc:${c};--tt:${textOn(c)}`
          };
        }),
        { label: `No aprender ${esc(mv.name)}`, value: -1, cls: 'ghost' }
      ]
    });
    if (choice !== null && choice >= 0) {
      const oldName = DATA.MOVES[m.moves[choice].id].name;
      m.moves[choice] = { id, pp: mv.pp };
      Sfx.learn();
      UI.renderMoves();
      await UI.say(`1, 2 y... ¡Puf! ${name} ha olvidado ${oldName}.`);
      await UI.say(`¡Y ha aprendido ${mv.name}!`);
      return true;
    }
    await UI.say(`${name} no ha aprendido ${mv.name}.`);
    return false;
  },

  async checkEvolution(m) {
    let sp = Mon.sp(m);
    while (sp.evolvesTo && DATA.POKEDEX[sp.evolvesTo] && sp.evolveLevel && m.level >= sp.evolveLevel && m.hp > 0) {
      const to = sp.evolvesTo;
      await UI.evolution(m, to);
      m.speciesId = to;
      Mon.refreshStats(m);
      Team.markCaught(to, m);
      if (m === Team.displayed()) {
        UI.renderPlayer();
        await UI.playerEnter();
      }
      await this.learnAt(m, m.level);
      sp = Mon.sp(m);
    }
  }
};

/* =====================================================================
   13. GYM — gimnasios, medallas y desbloqueos
   ===================================================================== */
/* Equipo rival a partir de los datos (movimientos propios o por nivel) */
function trainerTeam(list, zone, levelOffset = 0) {
  return list.map((t) => Mon.create(t.species, t.level + levelOffset, { moves: t.moves, dvs: C.trainerDVs, zone }));
}

function teamPreview(list) {
  return list.map((t) => {
    const sp = DATA.POKEDEX[t.species];
    return `<div class="gym-mon"><img src="${Mon.spriteUrl(t.species)}" alt="" draggable="false"><b>${esc(sp.name)}</b><span class="num">Nv ${t.level}</span></div>`;
  }).join('');
}

/* Prepara el combate contra un entrenador y lo presenta */
async function startTrainerBattle(trainer, banner, introLine) {
  let lead = Team.lead();
  if (!lead || lead.hp <= 0) return false;
  trainer.team.forEach((m) => Team.markSeen(m.speciesId));
  trainer.idx = 0;
  State.battle = {
    player: Battle.fighter(lead, 'player'),
    foe: Battle.fighter(trainer.team[0], 'foe'),
    participants: new Set([lead.uid]),
    trainer,
    turn: 0, runs: 0, over: false, payday: 0
  };
  UI.setArenaTheme(banner.theme);
  UI.els.idleHint.hidden = true;
  Sfx.gymIntro();
  buzz([40, 60, 40]);
  await UI.trainerBanner(banner);
  await UI.say(introLine, 1700);
  UI.enterBattle();
  await UI.foeEnter();
  await UI.say(`¡${Battle.trainerLabel(trainer)} saca a ${Mon.name(trainer.team[0])}!`);
  if (lead.isShiny) UI.sparkle('player', 1);
  await UI.say(`¡Adelante, ${Mon.name(lead)}!`, 360);
  await Battle.onEnter(State.battle.player);
  return true;
}

const Gym = {
  unlocked(id) {
    const g = DATA.GYMS[id];
    return !g.requires || !!State.save.badges[g.requires];
  },
  won(id) { return !!State.save.badges[DATA.GYMS[id].badge]; },
  zoneUnlocked(id) {
    const z = DATA.ZONES[id];
    if (!z.requires) return true;
    if (z.requires === 'champion') return !!State.save.champion;
    return !!State.save.badges[z.requires];
  },
  reward(id) {
    const g = DATA.GYMS[id];
    return this.won(id) ? Math.round(g.reward * C.gymRematchMoneyMult) : g.reward;
  },

  async confirm(id) {
    const g = DATA.GYMS[id];
    const won = this.won(id);
    return Modal.confirm(
      `🏟 GIMNASIO DE ${esc(g.city.toUpperCase())}`,
      `<div class="gym-head" style="--gc:${DATA.TYPES[g.type].color}">${UI.medalSvg(g.badge, true, 44)}` +
        `<div><b>Líder ${esc(g.leader)}</b><small>Tipo ${esc(DATA.TYPES[g.type].name)} · ${esc(DATA.BADGES[g.badge].name)}${won ? ' ✓' : ''}</small></div></div>` +
      `<div class="gym-team">${teamPreview(g.team)}</div>` +
      '<ul class="gym-rules"><li>⛔ No se puede huir ni capturar.</li><li>⚔ El Líder saca a su siguiente Pokémon al vencer al anterior.</li>' +
        `<li>💰 Premio: <b class="num">${money(this.reward(id))}</b>${won ? ' (revancha)' : ` + ${esc(DATA.BADGES[g.badge].name)}`}</li>` +
        (!won ? `<li>🗺 Desbloquea: <b>${esc(DATA.ZONES[g.unlocks].name)}</b></li>` : '') + '</ul>',
      won ? '🏟 ¡Revancha!' : '🏟 ¡Retar al Líder!', 'Ahora no'
    );
  },

  async start(id) {
    if (State.busy || State.battle || !Team.hasTeam() || !DATA.GYMS[id]) return;
    if (!this.unlocked(id)) { Sfx.error(); return; }
    const g = DATA.GYMS[id];
    Sfx.menu();
    const ok = await this.confirm(id);
    if (!ok) return;
    if (!Team.lead() || Team.lead().hp <= 0) Team.healAll();
    State.busy = true;
    UI.refresh();
    const trainer = { kind: 'gym', id, name: g.leader, team: trainerTeam(g.team, 'gym'), idx: 0 };
    State.save.stats.gymBattles++;
    await startTrainerBattle(trainer, {
      theme: 'gym-' + g.theme, color: DATA.TYPES[g.type].color, icon: UI.medalSvg(g.badge, true, 40),
      kicker: `LÍDER DE GIMNASIO · ${g.city.toUpperCase()}`, name: g.leader.toUpperCase(), sub: `Especialista en tipo ${DATA.TYPES[g.type].name}`
    }, `${g.leader}: «${this.won(id) ? g.rematch : g.intro}»`);
    State.busy = false;
    UI.refresh();
    UI.note(`¿Qué debería hacer ${Mon.name(State.battle.player.mon)}?`);
  },

  async victory(B) {
    const id = B.trainer.id;
    const g = DATA.GYMS[id];
    const first = !this.won(id);
    const reward = Math.round(this.reward(id) * Battle.moneyMult(B));
    Sfx.fanfare();
    buzz([60, 40, 60, 40, 200]);
    await UI.say(`¡Has derrotado al Líder ${g.leader}!`, 900);
    await UI.say(`${g.leader}: «${g.defeat}»`, 1500);
    State.save.money = Math.min(C.maxMoney, State.save.money + reward);
    State.save.stats.wins++;
    State.save.gymWins[id] = (State.save.gymWins[id] || 0) + 1;
    Sfx.coins();
    UI.renderMoney();
    UI.floatText('player', `+${money(reward)}`, 'money', -10);
    await UI.say(`¡Has recibido ${money(reward)} como premio!`, 900);
    if (first) {
      State.save.badges[g.badge] = Date.now();
      Save.write();
      UI.renderMedals();
      await this.badgeCeremony(id);
    }
  },

  async badgeCeremony(id) {
    const g = DATA.GYMS[id];
    const b = DATA.BADGES[g.badge];
    const z = DATA.ZONES[g.unlocks];
    const leagueNow = g.badge === DATA.LEAGUE.requires;
    Sfx.badge();
    buzz([40, 40, 40, 40, 300]);
    await Modal.open({
      title: '🏅 ¡NUEVA MEDALLA!',
      closable: false,
      html:
        `<div class="badge-big" style="--gc:${b.color}">${UI.medalSvg(g.badge, true, 112)}</div>` +
        `<p class="badge-name">¡Has conseguido la <b>${esc(b.name)}</b>!</p>` +
        `<div class="unlock-card">🗺 <span>Nueva zona desbloqueada:<b>${esc(z.icon)} ${esc(z.name)}</b><small class="num">${esc(z.levels)}</small></span></div>` +
        (leagueNow ? `<div class="unlock-card league">🏆 <span>¡Ya puedes desafiar a la<b>${esc(DATA.LEAGUE.name)}</b><small>Desde ${esc(z.name)}</small></span></div>` : ''),
      buttons: [{ label: '¡Genial!', value: true, cls: 'primary' }]
    });
  }
};

/* =====================================================================
   14. LEAGUE — Alto Mando y Campeón (5 combates seguidos)
   ===================================================================== */
const League = {
  unlocked() { return !!State.save.badges[DATA.LEAGUE.requires]; },
  member(i) { return DATA.LEAGUE.members[i]; },

  async start() {
    if (State.busy || State.battle || State.league || !this.unlocked()) return;
    Sfx.menu();
    const L = DATA.LEAGUE;
    const total = L.members.reduce((s, m) => s + m.reward, 0) + (State.save.champion ? 0 : C.championBonus);
    const html =
      `<div class="league-head">🏆<div><b>${esc(L.name)}</b><small>${esc(L.place)} · ${L.members.length} combates seguidos</small></div></div>` +
      '<div class="league-list">' + L.members.map((m, i) =>
        `<div class="league-row" style="--gc:${DATA.TYPES[m.type].color}"><i class="num">${i + 1}</i>` +
        `<img src="${Mon.spriteUrl(m.team[m.team.length - 1].species)}" alt="" draggable="false">` +
        `<span><b>${esc(m.name)}</b><small>${esc(m.title)} · ${DATA.TYPES[m.type].name}</small></span>` +
        `<em class="num">Nv ${Math.min(...m.team.map((t) => t.level))}-${Math.max(...m.team.map((t) => t.level))}</em></div>`).join('') + '</div>' +
      '<ul class="gym-rules"><li>⛔ Sin huida, sin capturas y <b>sin Centro Pokémon</b> entre combates.</li>' +
      '<li>🎒 Puedes usar la Mochila (Pociones, Revivir…) y reorganizar el equipo entre combates.</li>' +
      '<li>🏳 Si te retiras o pierdes, vuelves a empezar desde Lorelei.</li>' +
      `<li>💰 Premios: hasta <b class="num">${money(total)}</b>${State.save.champion ? ' (revancha repetible)' : ' + Cueva Celeste'}</li></ul>` +
      (Team.party.some((m) => Mon.needsHeal(m)) ? '<p class="md-note warn">⚠ Tu equipo no está al 100 %. Pasa antes por el Centro Pokémon.</p>' : '');
    const ok = await Modal.confirm('🏆 MESETA AÑIL', html, '🏆 ¡Comenzar!', 'Ahora no');
    if (!ok) return;
    State.league = { idx: 0, earned: 0 };
    UI.applyZone();
    UI.refresh();
    await this.fightNext();
  },

  async fightNext() {
    const Ls = State.league;
    if (!Ls || State.busy || State.battle) return;
    if (!Team.alive().length) { Sfx.error(); return; }
    const m = this.member(Ls.idx);
    State.busy = true;
    UI.refresh();
    const trainer = { kind: 'league', id: Ls.idx, name: m.name, title: m.title, champion: !!m.champion, team: trainerTeam(m.team, 'league'), idx: 0 };
    await startTrainerBattle(trainer, {
      theme: 'league', color: DATA.TYPES[m.type].color, cls: m.champion ? 'champion' : '',
      icon: `<span class="gb-icon">${m.champion ? '👑' : '🏆'}</span>`,
      kicker: m.champion ? 'CAMPEÓN DE LA LIGA POKÉMON' : `ALTO MANDO · ${Ls.idx + 1}/${DATA.LEAGUE.members.length - 1}`,
      name: m.name.toUpperCase(), sub: m.champion ? 'El entrenador más fuerte de Kanto' : `Especialista en tipo ${DATA.TYPES[m.type].name}`
    }, `${m.name}: «${m.intro}»`);
    State.busy = false;
    UI.refresh();
    UI.note(`¿Qué debería hacer ${Mon.name(State.battle.player.mon)}?`);
  },

  async victory(B) {
    const Ls = State.league;
    const m = this.member(B.trainer.id);
    const reward = Math.round(m.reward * (State.save.champion ? C.leagueRematchMoneyMult : 1) * Battle.moneyMult(B));
    Sfx.fanfare();
    buzz([60, 40, 60, 40, 200]);
    await UI.say(`¡Has derrotado a ${m.name}!`, 900);
    await UI.say(`${m.name}: «${m.defeat}»`, 1500);
    State.save.money = Math.min(C.maxMoney, State.save.money + reward);
    State.save.stats.wins++;
    Sfx.coins();
    UI.renderMoney();
    UI.floatText('player', `+${money(reward)}`, 'money', -10);
    await UI.say(`¡Has recibido ${money(reward)}!`, 800);
    if (!Ls) return;
    Ls.earned += reward;
    Ls.idx++;
    if (Ls.idx >= DATA.LEAGUE.members.length) {
      State.league = null;
      await this.champion();
    } else {
      const next = this.member(Ls.idx);
      await UI.say(`La puerta se abre... ¡${next.title} ${next.name} te espera!`, 900);
    }
  },

  async champion() {
    const first = !State.save.champion;
    State.save.champion = true;
    State.save.stats.leagueWins++;
    if (first) {
      State.save.money = Math.min(C.maxMoney, State.save.money + C.championBonus);
      UI.renderMoney();
    }
    Save.write();
    Sfx.badge();
    buzz([40, 40, 40, 40, 300]);
    const cave = DATA.ZONES.ceruleancave;
    await Modal.open({
      title: '👑 ¡CAMPEÓN DE LA LIGA!',
      closable: false,
      html:
        '<div class="badge-big champ">👑</div>' +
        `<p class="badge-name">¡Has entrado en el <b>Salón de la Fama</b>!${first ? '' : ` (victoria nº ${State.save.stats.leagueWins})`}</p>` +
        `<div class="hof">${Team.party.map((p) => `<img src="${Mon.sprite(p)}" alt="" draggable="false">`).join('')}</div>` +
        (first ? `<p class="md-note num">Bonus de Campeón: +${money(C.championBonus)}</p>` +
          `<div class="unlock-card">💠 <span>Nueva zona desbloqueada:<b>${esc(cave.name)}</b><small class="num">${esc(cave.levels)} · pisos sin fin</small></span></div>` : ''),
      buttons: [{ label: '¡Increíble!', value: true, cls: 'primary' }]
    });
  },

  fail() {
    if (!State.league) return;
    State.league = null;
    UI.applyZone();
  },

  async quit() {
    if (!State.league || State.busy || State.battle) return;
    const ok = await Modal.confirm('🏳 ¿Retirarse?', '<p>Si abandonas ahora tendrás que empezar la Liga desde el principio. Los premios ganados se conservan.</p>', 'Retirarme', 'Seguir');
    if (!ok) return;
    this.fail();
    UI.refresh();
    UI.note('Has abandonado la Meseta Añil. ¡Vuelve cuando estés listo!');
  }
};

/* =====================================================================
   15. CAVE — Cueva Celeste con pisos de dificultad
   ===================================================================== */
const Cave = {
  offset(floor = State.save.cave.floor) { return (floor - 1) * C.caveLevelPerFloor; },
  lootMult(floor = State.save.cave.floor) { return 1 + C.caveLootPerFloor * (floor - 1); },
  levelsLabel(floor = State.save.cave.floor) {
    const enc = DATA.ZONES.ceruleancave.encounters;
    const lo = Math.min(...enc.map((e) => e.min)) + this.offset(floor);
    const hi = Math.max(...enc.map((e) => e.max)) + this.offset(floor);
    return `Nv ${lo}-${hi}`;
  },
  setFloor(delta) {
    const c = State.save.cave;
    const next = clamp(c.floor + delta, 1, c.maxFloor);
    if (next === c.floor) { Sfx.error(); return; }
    c.floor = next;
    Sfx.menu();
    Save.write();
    UI.applyZone();
    UI.note(`Piso ${next} de la Cueva Celeste · ${this.levelsLabel()} · botín x${this.lootMult().toFixed(1)}`);
  },
  async onWin() {
    const c = State.save.cave;
    c.wins[c.floor] = (c.wins[c.floor] || 0) + 1;
    if (c.floor === c.maxFloor && c.wins[c.floor] >= C.caveWinsToUnlock && c.maxFloor < C.caveMaxFloor) {
      c.maxFloor++;
      Sfx.badge();
      await UI.say(`💠 ¡Has encontrado la escalera al Piso ${c.maxFloor}! (${this.levelsLabel(c.maxFloor)})`, 1100);
    }
  }
};

/* =====================================================================
   16. ASCENSION — Ascensión 💎: +50 niveles de techo y x1,5 estadísticas
   ===================================================================== */
const Ascension = {
  async perform(m) {
    if (!Mon.canAscend(m)) { Sfx.error(); return false; }
    const req = Mon.ascendReq(m);
    State.save.money -= req.cost;
    State.save.bag.ascshard -= req.shards;
    const rank = (m.ascension || 0) + 1;
    m.ascension = rank;
    Mon.refreshStats(m);            // conserva nivel, EXP, ★, talentos, vitaminas y objeto
    State.save.stats.ascensions++;
    Save.write();
    UI.renderMoney();
    await UI.ascendAnim(m, rank);
    UI.renderPlayer();
    UI.refresh();
    UI.note(`¡${Mon.name(m)} 💎${rank}! Ahora puede llegar al Nv ${Mon.maxLevel(m)}.`);
    return true;
  }
};

/* =====================================================================
   17. GACHA — huevos del Casino de Ciudad Azulona
   ===================================================================== */
const Gacha = {
  async buy(eggId) {
    const egg = DATA.EGGS[eggId];
    if (!egg || State.save.money < egg.price) { Sfx.error(); return false; }
    State.save.money -= egg.price;
    UI.renderMoney();
    const legendary = !!egg.legendPool && chance(egg.legendary || 0);
    const speciesId = legendary ? pick(egg.legendPool) : pick(egg.pool);
    const shiny = chance(egg.shiny);
    const alpha = chance(egg.alpha);
    const level = C.starterLevel;
    const m = Mon.create(speciesId, level, { shiny, alpha, zone: 'casino' });
    m.caughtBall = 'pokeball';
    Team.markCaught(speciesId, m);
    const dest = Team.add(m);
    State.save.stats.eggs++;
    if (shiny) State.save.stats.shinySeen++;
    if (alpha) State.save.stats.alphaSeen++;
    Save.write();
    await UI.gachaAnim({
      eggName: egg.name, color: egg.color, spot: egg.spot, spotDark: egg.spotDark,
      pool: legendary ? egg.legendPool.concat(egg.pool) : egg.pool,
      speciesId, shiny, alpha, legendary, level, dest
    });
    UI.renderPlayer();
    UI.refresh();
    return true;
  }
};

/* =====================================================================
   18. REBIRTH — Guardería de Renacimiento (Prestigio ★)
   ===================================================================== */
const Rebirth = {
  async perform(m, moveIds) {
    const baseId = Mon.baseSpecies(m.speciesId);
    const becameShiny = !m.isShiny && chance(C.rebirthShinyChance);
    const becameAlpha = !m.isAlpha && chance(C.rebirthAlphaChance);
    const oldName = Mon.name(m);
    const newName = m.nickname || DATA.POKEDEX[baseId].name;
    const stars = (m.rebirths || 0) + 1;

    await UI.rebirthAnim({
      fromUrl: Mon.sprite(m, false),
      toUrl: Mon.spriteUrl(baseId, false, m.isShiny || becameShiny),
      oldName, newName, stars, becameShiny, becameAlpha,
      moveName: moveIds.map((id) => DATA.MOVES[id].name).join(' y ')
    });

    m.rebirths = stars;
    m.inheritedMoves = moveIds.slice(0, m.inheritSlots || 1);
    m.inheritedMove = m.inheritedMoves[0] || null;
    m.speciesId = baseId;
    m.level = C.rebirthLevel;
    m.exp = Mon.expFor(m, m.level);
    m.evs = { hp: 0, atk: 0, def: 0, spd: 0, spc: 0 };
    if (becameShiny) m.isShiny = true;
    if (becameAlpha) m.isAlpha = true;
    const natural = Mon.movesAt(baseId, m.level).filter((id) => !m.inheritedMoves.includes(id));
    m.moves = [...m.inheritedMoves, ...natural].slice(0, 4).map((id) => ({ id, pp: DATA.MOVES[id].pp }));
    Mon.calcStats(m);          // las vitaminas, el objeto y el talento se conservan
    Mon.healFull(m);

    State.save.stats.rebirths++;
    State.save.prestige.totalRebirths++;
    Team.markCaught(baseId, m);
    Save.write();
    UI.renderPlayer();
    UI.refresh();
    UI.note(`¡${newName} ★${stars} vuelve al Nv ${C.rebirthLevel} con +${pct(C.rebirthStatBonus * stars)} de estadísticas!`);
  }
};

/* =====================================================================
   19. MENUS — Mochila, Tienda, Equipo / PC, Mapa, Guardería, Pokédex y Ciudad
   ===================================================================== */
const Menus = {
  /* ---------- Fila de Pokémon reutilizable ---------- */
  monRow(m, i, opts = {}) {
    const p = clamp(m.hp / m.stats.hp, 0, 1);
    const cls = p <= 0.2 ? 'low' : p <= 0.5 ? 'mid' : '';
    return `<button type="button" class="mon-row ${m.hp <= 0 ? 'is-fainted' : ''} ${opts.active ? 'active' : ''}" data-i="${i}" ${opts.src ? `data-src="${opts.src}"` : ''} ${opts.disabled ? 'disabled' : ''}>` +
      `<img src="${Mon.sprite(m, false)}" alt="" class="${m.isAlpha ? 'alpha' : ''}" draggable="false">` +
      '<span class="mr-main">' +
        `<span class="mr-top"><b>${esc(Mon.name(m))}</b>${UI.variantBadges(m)}${m.rebirths > 0 ? `<span class="mr-star">★${m.rebirths}</span>` : ''}${m.ascension > 0 ? `<span class="mr-asc">💎${m.ascension}</span>` : ''}` +
        `${[m.talent, m.talent2].filter(Boolean).map((t) => `<span class="mr-tal" title="${esc(DATA.TALENTS[t].name)}">${DATA.TALENTS[t].icon}</span>`).join('')}${UI.heldBadge(m)}<span class="mr-lv num">Nv${m.level}</span></span>` +
        `<span class="mr-hp"><span class="mini-track"><span class="mini-fill ${cls}" style="width:${(p * 100).toFixed(1)}%"></span></span>` +
        `<span class="mr-hptxt num">${m.hp}/${m.stats.hp}</span>${UI.statusBadge(m)}</span>` +
        (opts.sub ? `<span class="mr-sub">${opts.sub}</span>` : '') +
      '</span>' +
      (opts.tag ? `<span class="mr-tag ${opts.tagCls || ''}">${opts.tag}</span>` : '') +
    '</button>';
  },

  /* ---------- Elegir Pokémon objetivo ---------- */
  async pickTarget(title, filter, sub = null, note = '') {
    const party = State.save.party;
    if (!party.some(filter)) {
      Sfx.error();
      UI.note('Ningún Pokémon de tu equipo puede usarlo ahora mismo.');
      return null;
    }
    return Modal.open({
      title,
      html: (note ? `<p class="bag-hint">${note}</p>` : '') +
        `<div class="mon-list">${party.map((m, i) => this.monRow(m, i, { disabled: !filter(m), sub: sub ? sub(m) : '' })).join('')}</div>`,
      buttons: [{ label: 'Cancelar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        $$('.mon-row', box).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); close(+b.dataset.i); }));
      }
    });
  },

  /* ---------- Pestañas deslizables (Tienda, Mochila, Ciudad) ---------- */
  tabsHtml(tabs, active) {
    return '<div class="tabs scroll-tabs" role="tablist">' + tabs.map((t) =>
      `<button type="button" class="tab-btn ${t.id === active ? 'active' : ''}" data-tab="${t.id}" role="tab">${t.icon} ${esc(t.name)}</button>`).join('') + '</div>';
  },
  /* Panel horizontal con scroll-snap: se cambia de pestaña deslizando o tocando */
  bindSwipeTabs(box, onChange) {
    const pager = $('.pager', box);
    const btns = $$('.scroll-tabs .tab-btn', box);
    const pages = $$('.page', pager);
    const setActive = (id) => {
      btns.forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
      const ab = btns.find((b) => b.dataset.tab === id);
      if (ab && ab.scrollIntoView) ab.scrollIntoView({ block: 'nearest', inline: 'center' });
      if (onChange) onChange(id);
    };
    btns.forEach((b) => b.addEventListener('click', () => {
      Sfx.menu();
      const pg = pages.find((p) => p.dataset.tab === b.dataset.tab);
      if (pg) pager.scrollTo({ left: pg.offsetLeft, behavior: 'smooth' });
      setActive(b.dataset.tab);
    }));
    let t = null;
    pager.addEventListener('scroll', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const idx = Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth));
        const pg = pages[clamp(idx, 0, pages.length - 1)];
        if (pg && !$(`.tab-btn.active[data-tab="${pg.dataset.tab}"]`, box)) setActive(pg.dataset.tab);
      }, 90);
    }, { passive: true });
    return {
      goto(id) {
        const pg = pages.find((p) => p.dataset.tab === id);
        if (pg) pager.scrollLeft = pg.offsetLeft;
        setActive(id);
      }
    };
  },

  itemsOfTab(tab) { return Object.keys(DATA.ITEMS).filter((id) => DATA.ITEMS[id].tab === tab); },

  /* ---------- MOCHILA ---------- */
  bagTab: 'balls',
  async openBag() {
    if (State.busy || !Team.hasTeam()) return;
    Sfx.menu();
    const B = State.battle;
    const inBattle = !!B && !B.over;
    const noBalls = inBattle && (!!B.trainer || !!B.raid);
    const bag = State.save.bag;

    const usableNote = (id) => {
      const it = DATA.ITEMS[id];
      switch (it.kind) {
        case 'ball':
          if (noBalls) return [false, B.raid ? 'No se puede capturar a un jefe en pleno combate' : 'No se puede capturar al Pokémon de un entrenador'];
          return [inBattle, inBattle ? (it.guaranteed ? 'Captura asegurada' : `Captura x${it.ratio}`) : 'Solo se usa en combate'];
        case 'potion': return [true, `Cura ${it.heal} PS`];
        case 'revive': return [true, `Reanima con el ${pct(it.ratio || C.reviveRatio)} de PS`];
        case 'shard': return [false, 'Se usa en la Ascensión 💎 (Guardería)'];
        default: return [!inBattle, inBattle ? 'Fuera de combate' : esc(it.desc)];
      }
    };
    const row = (id) => {
      const it = DATA.ITEMS[id];
      const n = bag[id] || 0;
      const [ok, note] = usableNote(id);
      return `<button type="button" class="item-row" data-id="${id}" ${ok && n > 0 ? '' : 'disabled'}>` +
        UI.itemIcon(id) +
        `<span class="ir-main"><b>${esc(it.name)}</b><small>${note}</small></span>` +
        `<span class="ir-count num">x${n}</span></button>`;
    };
    const tmIds = Object.keys(State.save.tms).filter((id) => State.save.tms[id] > 0);
    const tabs = DATA.SHOP_TABS.concat([{ id: 'tms', name: 'MTs', icon: '💿' }]);
    const pages = tabs.map((t) => {
      let body;
      if (t.id === 'tms') {
        body = tmIds.length
          ? tmIds.map((id) => {
            const mv = DATA.MOVES[DATA.TMS[id].move];
            return `<div class="item-row static"><span class="item-ico"><i>💿</i></span><span class="ir-main"><b>MT ${esc(mv.name)}</b>` +
              `<small>${DATA.TYPES[mv.type].name} · POT ${Battle.powerLabel(mv)} · úsala en el Tutor de la Ciudad</small></span><span class="ir-count num">x${State.save.tms[id]}</span></div>`;
          }).join('')
          : '<p class="empty-note">No tienes MTs. ¡Consíguelas en las Incursiones!</p>';
      } else {
        const ids = this.itemsOfTab(t.id);
        const owned = ids.filter((id) => (bag[id] || 0) > 0);
        body = owned.length ? owned.map(row).join('') : '<p class="empty-note">No tienes objetos de este tipo. Pásate por la Tienda.</p>';
      }
      return `<section class="page" data-tab="${t.id}"><div class="item-list">${body}</div></section>`;
    }).join('');

    if (inBattle) this.bagTab = (noBalls || this.bagTab === 'meds') ? 'meds' : 'balls';
    const lures = State.save.lures;
    const res = await Modal.open({
      title: '🎒 MOCHILA',
      html: (inBattle ? '<p class="bag-hint">Usar un objeto gasta tu turno.</p>' : '') +
        (lures.rare + lures.alpha + lures.shiny > 0 ? `<p class="bag-hint">Cebos activos: ${lures.rare ? `🌟 ${lures.rare} ` : ''}${lures.alpha ? `🔴 ${lures.alpha} ` : ''}${lures.shiny ? `✦ ${lures.shiny}` : ''}</p>` : '') +
        this.tabsHtml(tabs, this.bagTab) + `<div class="pager">${pages}</div>`,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const tabsCtl = this.bindSwipeTabs(box, (id) => { this.bagTab = id; });
        tabsCtl.goto(this.bagTab);
        $$('.item-row[data-id]', box).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); close(b.dataset.id); }));
      }
    });
    if (!res) return;
    await this.useItem(res, inBattle, noBalls);
  },

  async useItem(id, inBattle, noBalls) {
    const it = DATA.ITEMS[id];
    const party = State.save.party;
    const run = async (fn) => {
      State.busy = true;
      UI.refresh();
      try { await fn(); } finally {
        Save.write();
        State.busy = false;
        UI.renderPlayer();
        UI.refresh();
      }
    };
    const title = (verb) => `¿${verb} ${esc(it.name.toUpperCase())}?`;
    let idx;
    switch (it.kind) {
      case 'ball':
        if (inBattle && !noBalls) await Game.battleAction({ kind: 'item', item: id });
        return;
      case 'potion':
        idx = await this.pickTarget(title('EN QUIÉN USAR'), (m) => m.hp > 0 && m.hp < m.stats.hp);
        if (idx === null || idx === undefined) return;
        if (inBattle) await Game.battleAction({ kind: 'item', item: id, target: idx });
        else await run(() => Items.usePotion(id, idx));
        return;
      case 'revive':
        idx = await this.pickTarget(title('A QUIÉN REANIMAR CON'), (m) => m.hp <= 0);
        if (idx === null || idx === undefined) return;
        if (inBattle) await Game.battleAction({ kind: 'item', item: id, target: idx });
        else await run(() => Items.useRevive(id, idx));
        return;
      case 'candy':
        idx = await this.pickTarget(title('A QUIÉN DAR'), (m) => m.level < Mon.maxLevel(m),
          (m) => (m.level < Mon.maxLevel(m) ? `Nv ${m.level} ➜ ${Math.min(Mon.maxLevel(m), m.level + (it.levels || 1))}` : `Nivel máximo (${Mon.maxLevel(m)})`));
        if (idx === null || idx === undefined) return;
        await run(() => Items.useCandy(party[idx], id));
        return;
      case 'shinyserum':
        idx = await this.pickTarget(title('A QUIÉN DAR'), (m) => !m.isShiny, (m) => (m.isShiny ? 'Ya es Shiny' : `+${pct(C.shinyStatMult - 1)} permanente`),
          '⚠ El efecto es permanente y no se puede deshacer.');
        if (idx === null || idx === undefined) return;
        await run(() => Items.useShinySerum(party[idx]));
        return;
      case 'scroll':
        idx = await this.pickTarget(title('A QUIÉN DAR'), (m) => (m.talentSlots || 1) < 2,
          (m) => ((m.talentSlots || 1) >= 2 ? 'Ya tiene 2 huecos' : 'Abre el 2º hueco de Talento'));
        if (idx === null || idx === undefined) return;
        if (Items.useScroll(party[idx])) {
          Save.write();
          UI.refresh();
          UI.note(`¡${Mon.name(party[idx])} ya puede tener 2 Talentos! Despierta el segundo en Ciudad › Talentos.`);
        }
        return;
      case 'serum':
        idx = await this.pickTarget(title('A QUIÉN DAR'), (m) => !m.isAlpha, (m) => (m.isAlpha ? 'Ya es Alfa' : `+${pct(C.alphaStatMult - 1)} permanente`),
          '⚠ El efecto es permanente y no se puede deshacer.');
        if (idx === null || idx === undefined) return;
        await run(() => Items.useSerum(party[idx]));
        return;
      case 'evo':
        idx = await this.pickTarget(title('EN QUIÉN USAR'), (m) => !!Mon.evoTarget(m, id),
          (m) => (Mon.evoTarget(m, id) ? `➜ ${DATA.POKEDEX[Mon.evoTarget(m, id)].name}` : 'No reacciona'));
        if (idx === null || idx === undefined) return;
        await run(() => Items.useStone(id, party[idx]));
        return;
      case 'held':
        idx = await this.pickTarget(title('A QUIÉN EQUIPAR'), () => true,
          (m) => (m.heldItem ? `Lleva: ${esc(DATA.ITEMS[m.heldItem].name)} (se devuelve a la Mochila)` : 'Sin objeto'));
        if (idx === null || idx === undefined) return;
        Items.equip(party[idx], id);
        Save.write();
        UI.refresh();
        UI.note(`${Mon.name(party[idx])} ahora lleva ${it.name}.`);
        return;
      case 'lure': {
        const left = State.save.lures[it.lure];
        const ok = await Modal.confirm(`${it.icon} ${esc(it.name)}`, `<p>${esc(it.desc)}</p>` +
          (left ? `<p class="md-note num">Ya tienes ${left} restantes: se sumarán ${C.lureDurations[it.lure]} más.</p>` : ''), '¡Activar!', 'Cancelar');
        if (!ok) return;
        Items.activateLure(id);
        Save.write();
        UI.refresh();
        return;
      }
      case 'vitamin':
        idx = await this.pickTarget(title('A QUIÉN DAR'), (m) => (m.vitamins[it.stat] || 0) < C.vitaminMax,
          (m) => `${DATA.STAT_SHORT[it.stat]} ${m.vitamins[it.stat] || 0}/${C.vitaminMax} · +${pct(C.vitaminBonus * (m.vitamins[it.stat] || 0))}`);
        if (idx === null || idx === undefined) return;
        if (Items.useVitamin(id, party[idx])) {
          Save.write();
          UI.renderPlayer();
          UI.refresh();
          const m = party[idx];
          UI.note(`¡${DATA.STAT_NAMES[it.stat].toUpperCase()} de ${Mon.name(m)} ha subido! (${m.vitamins[it.stat]}/${C.vitaminMax})`);
        }
        return;
      default:
    }
  },

  /* ---------- POKÉ TIENDA con pestañas ---------- */
  shopTab: 'balls',
  async openShop() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    Sfx.menu();
    const tabs = DATA.SHOP_TABS.filter((t) => t.shop !== false);
    const pages = tabs.map((t) => {
      const rows = this.itemsOfTab(t.id).filter((id) => DATA.ITEMS[id].shop !== false).map((id) => {
        const it = DATA.ITEMS[id];
        return `<div class="shop-row" data-id="${id}">` +
          UI.itemIcon(id) +
          `<span class="ir-main"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small>` +
          `<span class="shop-meta"><span class="price num">${money(it.price)}</span> · tienes <b class="owned num">${State.save.bag[id] || 0}</b></span></span>` +
          '<span class="shop-buy">' +
            '<button type="button" class="buy-btn" data-q="1">+1</button>' +
            '<button type="button" class="buy-btn" data-q="5">+5</button>' +
          '</span>' +
        '</div>';
      }).join('');
      return `<section class="page" data-tab="${t.id}"><div class="item-list">${rows}</div></section>`;
    }).join('');

    await Modal.open({
      title: '🛒 POKÉ TIENDA',
      html: `<div class="shop-money">Tienes <b id="shopMoney" class="num">${money(State.save.money)}</b></div>` +
            this.tabsHtml(tabs, this.shopTab) + `<div class="pager">${pages}</div>` +
            '<p class="swipe-hint">⇠ desliza para cambiar de sección ⇢</p><div id="shopMsg" class="set-msg"></div>',
      buttons: [{ label: 'Salir de la tienda', value: null, cls: 'ghost' }],
      onOpen: (box) => {
        const msg = $('#shopMsg', box);
        const tabsCtl = this.bindSwipeTabs(box, (id) => { this.shopTab = id; });
        tabsCtl.goto(this.shopTab);
        const update = () => {
          $('#shopMoney', box).textContent = money(State.save.money);
          $$('.shop-row', box).forEach((r) => {
            const id = r.dataset.id;
            $('.owned', r).textContent = State.save.bag[id] || 0;
            $$('.buy-btn', r).forEach((b) => {
              b.disabled = State.save.money < DATA.ITEMS[id].price * +b.dataset.q || (State.save.bag[id] || 0) + +b.dataset.q > C.stackMax;
            });
          });
        };
        $$('.buy-btn', box).forEach((b) => b.addEventListener('click', () => {
          const id = b.closest('.shop-row').dataset.id;
          const q = +b.dataset.q;
          const cost = DATA.ITEMS[id].price * q;
          if (State.save.money < cost) { Sfx.error(); msg.textContent = 'No tienes suficiente dinero.'; msg.classList.add('err'); return; }
          State.save.money -= cost;
          Items.give(id, q);
          Sfx.coin();
          buzz(15);
          msg.classList.remove('err');
          msg.textContent = `¡Gracias! Has comprado ${q} × ${DATA.ITEMS[id].name}.`;
          const row = b.closest('.shop-row');
          row.classList.remove('bought');
          void row.offsetWidth;
          row.classList.add('bought');
          Save.write();
          UI.renderMoney();
          update();
        }));
        update();
      }
    });
    UI.refresh();
  },

  /* ---------- MAPA DE KANTO ---------- */
  async openMap() {
    if (State.busy || State.battle || !Team.hasTeam()) return null;
    Sfx.menu();
    const reqName = (r) => (r === 'champion' ? 'ser Campeón de la Liga' : DATA.BADGES[r].name);
    const rows = DATA.MAP.map((e) => {
      if (e.kind === 'zone') {
        const z = DATA.ZONES[e.id];
        const open = Gym.zoneUnlocked(e.id);
        const here = State.save.zone === e.id;
        const lv = z.cave ? `Piso ${State.save.cave.floor}/${State.save.cave.maxFloor} · ${Cave.levelsLabel()}` : z.levels;
        const sub = open ? `<span class="num">${esc(lv)}</span> · ${esc(z.hint)}` : `🔒 Requiere ${esc(reqName(z.requires))}`;
        return `<button type="button" class="map-row zone ${here ? 'here' : ''}" data-zone="${e.id}" ${open ? '' : 'disabled'}>` +
          `<span class="map-ico">${open ? z.icon : '🔒'}</span>` +
          `<span class="ir-main"><b>${esc(z.name)}</b><small>${sub}</small></span>` +
          (here ? '<span class="mr-tag">AQUÍ</span>' : '') + '</button>';
      }
      if (e.kind === 'league') {
        const open = League.unlocked();
        const champ = State.save.champion;
        return `<div class="map-row gym league ${champ ? 'won' : ''} ${open ? '' : 'locked'}">` +
          `<span class="map-ico big">${champ ? '👑' : '🏆'}</span>` +
          `<span class="ir-main"><b>${esc(DATA.LEAGUE.name)}</b><small>${open ? `Alto Mando + Campeón · ${champ ? `${State.save.stats.leagueWins} victorias` : 'Nv 54-65'}` : `🔒 Requiere ${esc(DATA.BADGES[DATA.LEAGUE.requires].name)}`}</small></span>` +
          `<button type="button" class="gym-btn" data-league="1" ${open ? '' : 'disabled'}>${champ ? 'Revancha' : 'Entrar'}</button></div>`;
      }
      const g = DATA.GYMS[e.id];
      const open = Gym.unlocked(e.id);
      const won = Gym.won(e.id);
      const sub = open
        ? `Líder ${esc(g.leader)} · tipo ${esc(DATA.TYPES[g.type].name)} · <span class="num">${won ? `revancha ${money(Gym.reward(e.id))}` : `premio ${money(g.reward)}`}</span>`
        : `🔒 Requiere ${esc(DATA.BADGES[g.requires].name)}`;
      return `<div class="map-row gym ${won ? 'won' : ''} ${open ? '' : 'locked'}">` +
        `<span class="map-ico">${UI.medalSvg(g.badge, won, 30)}</span>` +
        `<span class="ir-main"><b>Gimnasio ${esc(g.city)}</b><small>${sub}</small></span>` +
        `<button type="button" class="gym-btn" data-gym="${e.id}" ${open ? '' : 'disabled'}>${won ? 'Revancha' : 'Retar'}</button>` +
      '</div>';
    }).join('');
    const nBadges = Object.keys(State.save.badges).length;
    return Modal.open({
      title: '🗺 MAPA DE KANTO',
      html: `<div class="map-medals">${Object.keys(DATA.BADGES).map((id) => UI.medalSvg(id, !!State.save.badges[id], 26)).join('')}` +
            `<span class="num">${nBadges}/${Object.keys(DATA.BADGES).length}</span></div>` +
            `<div class="map-list">${rows}</div>`,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        $$('.map-row.zone', box).forEach((b) => b.addEventListener('click', () => close({ zone: b.dataset.zone })));
        $$('.gym-btn[data-gym]', box).forEach((b) => b.addEventListener('click', () => close({ gym: b.dataset.gym })));
        $$('.gym-btn[data-league]', box).forEach((b) => b.addEventListener('click', () => close({ league: true })));
        const here = $('.map-row.here', box);
        if (here && here.scrollIntoView) here.scrollIntoView({ block: 'center' });
      }
    });
  },

  /* ---------- POKÉDEX (649) por regiones ---------- */
  dexRegion: 'kanto',
  async openDex() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    Sfx.menu();
    const d = State.save.pokedex;
    const byDex = {};
    for (const [id, sp] of Object.entries(DATA.POKEDEX)) byDex[sp.dex] = id;
    const regions = Object.entries(DATA.REGIONS);
    const total = Team.dexCounts();
    const cellsOf = (rid) => {
      const [a, b] = DATA.REGIONS[rid].range;
      let html = '';
      for (let n = a; n <= b; n++) {
        const id = byDex[n];
        const sp = id ? DATA.POKEDEX[id] : null;
        const got = !!(id && d.caught[id]);
        const seen = got || !!(id && d.seen[id]);
        const url = C.spriteBase + ((got && d.shiny[id]) ? 'shiny/' : '') + n + '.png';
        html += `<div class="dex-cell ${got ? 'got' : seen ? 'seen' : ''} ${sp && sp.legendary ? 'legend' : ''}" title="${seen ? esc(sp.name) : '???'}">` +
          `<span class="dex-no num">#${String(n).padStart(3, '0')}</span>` +
          `<img src="${url}" alt="" loading="lazy" draggable="false">` +
          `<span class="dex-name">${seen ? esc(sp.name) : '???'}</span>` +
          '<span class="dex-marks">' +
            (id && d.shiny[id] ? '<i class="dm-shiny">✦</i>' : '') +
            (id && d.alpha[id] ? '<i class="dm-alpha">A</i>' : '') +
            (seen && sp.legendary ? '<i class="dm-legend" title="Legendario">★</i>' : '') +
          '</span></div>';
      }
      return html;
    };
    const summary = (rid) => {
      const c = Team.dexCounts(rid);
      return '<div class="dex-summary">' +
        `<div><b class="num">${c.caught}/${c.total}</b><span>Capturados</span></div>` +
        `<div><b class="num">${c.seen}</b><span>Vistos</span></div>` +
        `<div><b class="txt-shiny num">${c.shiny}</b><span>✦ Shiny</span></div>` +
        `<div><b class="txt-alpha num">${c.alpha}</b><span>Alfa</span></div>` +
        '</div>' +
        `<div class="dex-bar"><span style="width:${(c.caught / c.total * 100).toFixed(1)}%"></span></div>`;
    };
    await Modal.open({
      title: `📖 POKÉDEX <span class="num dex-total">${total.caught}/${total.total}</span>`,
      html:
        '<div class="tabs scroll-tabs dex-tabs">' + regions.map(([rid, r]) => {
          const c = Team.dexCounts(rid);
          return `<button type="button" class="tab-btn ${rid === this.dexRegion ? 'active' : ''}" data-region="${rid}">${esc(r.name)} <span class="num">${c.caught}/${c.total}</span></button>`;
        }).join('') + '</div>' +
        '<div id="dexBody"></div>' +
        '<p class="md-note">Kanto: rutas, Cueva y Casino. Johto, Hoenn, Sinnoh y Teselia: solo en las Mazmorras de la Ciudad. ★ = legendario.</p>',
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box) => {
        const body = $('#dexBody', box);
        const show = (rid) => {
          this.dexRegion = rid;
          $$('.dex-tabs .tab-btn', box).forEach((b) => b.classList.toggle('active', b.dataset.region === rid));
          body.innerHTML = summary(rid) + `<div class="dex-grid">${cellsOf(rid)}</div>`;
          const grid = $('.dex-grid', body);
          if (grid) grid.scrollTop = 0;
        };
        $$('.dex-tabs .tab-btn', box).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); show(b.dataset.region); }));
        show(this.dexRegion);
      }
    });
  },

  /* ---------- GUARDERÍA DE RENACIMIENTO ---------- */
  async openDaycare(pre = null, tab = 'reb') {
    if (State.busy || State.battle || !Team.hasTeam()) return null;
    Sfx.menu();
    const view = { sel: pre, moves: [], tab, asc: null };
    return Modal.open({
      title: '🥚 GUARDERÍA',
      html: '<div id="dayRoot"></div>',
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const root = $('#dayRoot', box);
        const listOf = (src) => (src === 'party' ? State.save.party : State.save.box);

        const tabsHtml = () => '<div class="tabs">' +
          `<button type="button" class="tab-btn ${view.tab === 'reb' ? 'active' : ''}" data-dtab="reb">🥚 Renacer ★</button>` +
          `<button type="button" class="tab-btn ${view.tab === 'asc' ? 'active' : ''}" data-dtab="asc">💎 Ascensión</button></div>`;
        const bindTabs = () => $$('[data-dtab]', root).forEach((b) => b.addEventListener('click', () => {
          Sfx.menu(); view.tab = b.dataset.dtab; view.sel = null; view.asc = null; render();
        }));

        /* ---- Ascensión 💎 ---- */
        const renderAscList = () => {
          const A = C.ascension;
          const row = (m, i, src) => {
            const r = Mon.ascendReq(m);
            const ready = Mon.canAscend(m);
            const eligible = (m.rebirths || 0) >= A.minStars;
            return this.monRow(m, i, {
              src, disabled: !eligible,
              tag: ready ? `✓ 💎${(m.ascension || 0) + 1}` : (eligible ? `Nv ${r.level}` : `★${A.minStars}`),
              tagCls: ready ? 'ready asc' : ''
            });
          };
          const party = State.save.party.map((m, i) => row(m, i, 'party')).join('');
          const pcBox = State.save.box.map((m, i) => row(m, i, 'box')).join('');
          root.innerHTML = tabsHtml() +
            '<div class="day-rules asc-rules">' +
              '<p>Rompe el techo de nivel conservando <b>todo</b> su progreso (nivel, ★, vitaminas, talentos y objeto).</p>' +
              '<ul>' +
                `<li>📈 <b>+${A.levelStep} niveles</b> de techo por rango (Nv ${C.maxLevel + A.levelStep}, ${C.maxLevel + 2 * A.levelStep}, ${C.maxLevel + 3 * A.levelStep}…).</li>` +
                `<li>💎 <b>x${A.statMult}</b> a todas sus estadísticas por cada 💎 (se multiplica con Shiny, Alfa y ★).</li>` +
                `<li>✅ Requisitos: estar en su nivel máximo, <b>★${A.minStars}</b> o más, <b class="num">${money(A.baseCost)}</b> (x${A.costMult} por rango) y Fragmentos de Ascensión 💠.</li>` +
              '</ul>' +
              `<p class="num">Tienes <b>${State.save.bag.ascshard || 0}</b> 💠 Fragmentos (botín de las Mazmorras).</p>` +
            '</div>' +
            `<h3 class="sec-title">EQUIPO</h3><div class="mon-list">${party}</div>` +
            (pcBox ? `<h3 class="sec-title">CAJA DEL PC</h3><div class="mon-list">${pcBox}</div>` : '');
          bindTabs();
          $$('.mon-row', root).forEach((b) => b.addEventListener('click', () => {
            Sfx.menu();
            view.asc = { src: b.dataset.src, i: +b.dataset.i };
            render();
          }));
        };
        const renderAscDetail = () => {
          const m = listOf(view.asc.src)[view.asc.i];
          if (!m) { view.asc = null; render(); return; }
          const r = Mon.ascendReq(m);
          const n = m.ascension || 0;
          const chk = (ok, text) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✅' : '❌'} ${text}</li>`;
          const shards = State.save.bag.ascshard || 0;
          root.innerHTML =
            '<button type="button" class="md-back">← Volver</button>' +
            `<div class="asc-preview"><div class="rp-mon ascended"><img src="${Mon.sprite(m)}" alt="" draggable="false"></div>` +
              `<div><b class="md-name">${esc(Mon.name(m).toUpperCase())}</b>` +
              `<div class="reb-stars-row"><span class="asc-badge big">💎${n}</span> ➜ <span class="asc-badge big up">💎${n + 1}</span></div></div></div>` +
            '<ul class="reb-perks num">' +
              `<li>Nivel máximo: <b>${Mon.maxLevel(m)}</b> ➜ <b class="up">${Mon.maxLevel(m) + C.ascension.levelStep}</b></li>` +
              `<li>Estadísticas: <b>x${Mon.ascMult(m).toFixed(2).replace(/\.?0+$/, '')}</b> ➜ <b class="up">x${(Mon.ascMult(m) * C.ascension.statMult).toFixed(2).replace(/\.?0+$/, '')}</b></li>` +
            '</ul>' +
            '<h3 class="sec-title">REQUISITOS</h3><ul class="asc-checks num">' +
              chk(m.level >= r.level, `Nivel máximo actual: Nv ${m.level}/${r.level}`) +
              chk((m.rebirths || 0) >= r.stars, `Renacimientos: ★${m.rebirths || 0}/${r.stars}`) +
              chk(State.save.money >= r.cost, `Dinero: ${money(r.cost)}`) +
              chk(shards >= r.shards, `Fragmentos de Ascensión: ${shards}/${r.shards} 💠`) +
            '</ul>' +
            `<button type="button" class="mbtn primary asc-go" ${Mon.canAscend(m) ? '' : 'disabled'}>💎 ¡Ascender a 💎${n + 1}!</button>` +
            (shards < r.shards ? '<p class="md-note">Los Fragmentos solo se consiguen en las Mazmorras (Ciudad › Mazmorras).</p>' : '');
          $('.md-back', root).addEventListener('click', () => { Sfx.menu(); view.asc = null; render(); });
          $('.asc-go', root).addEventListener('click', () => { if (Mon.canAscend(m)) { Sfx.confirm(); close({ ascend: { src: view.asc.src, i: view.asc.i } }); } });
        };

        const renderList = () => {
          const row = (m, i, src) => {
            const ok = Mon.canRebirth(m);
            return this.monRow(m, i, {
              src, disabled: !ok,
              tag: ok ? `✓ ★${m.rebirths + 1}` : `Nv ${Mon.rebirthReq(m)}`,
              tagCls: ok ? 'ready' : ''
            });
          };
          const party = State.save.party.map((m, i) => row(m, i, 'party')).join('');
          const pcBox = State.save.box.map((m, i) => row(m, i, 'box')).join('');
          root.innerHTML = tabsHtml() +
            '<div class="day-rules">' +
              `<p>Un Pokémon puede renacer desde el <b>Nv ${C.rebirthBaseLevel}</b> (+${C.rebirthLevelStep} niveles por cada ★ que ya tenga, hasta un máximo de <b>Nv ${C.rebirthReqCap}</b>).</p>` +
              '<ul>' +
                `<li>🥚 Vuelve a su <b>primera fase</b> y al <b>Nv ${C.rebirthLevel}</b>.</li>` +
                `<li>★ <b>+${pct(C.rebirthStatBonus)}</b> estadísticas y <b>+${pct(C.rebirthExpBonus)}</b> EXP por estrella.</li>` +
                '<li>🔒 Conserva <b>1 movimiento</b> (o 2 con la ranura extra del Tutor).</li>' +
                `<li>✦ ${C.rebirthShinyChance}% de despertar Shiny · 🔴 ${C.rebirthAlphaChance}% de despertar Alfa.</li>` +
                '<li>💪 Conserva vitaminas, objeto equipado, talentos y 💎 Ascensión.</li>' +
              '</ul>' +
            '</div>' +
            `<h3 class="sec-title">EQUIPO</h3><div class="mon-list">${party}</div>` +
            (pcBox ? `<h3 class="sec-title">CAJA DEL PC</h3><div class="mon-list">${pcBox}</div>` : '');
          bindTabs();
          $$('.mon-row', root).forEach((b) => b.addEventListener('click', () => {
            Sfx.menu();
            view.sel = { src: b.dataset.src, i: +b.dataset.i };
            view.moves = [];
            render();
          }));
        };

        const renderDetail = () => {
          const m = listOf(view.sel.src)[view.sel.i];
          if (!m || !Mon.canRebirth(m)) { view.sel = null; render(); return; }
          const slots = m.inheritSlots || 1;
          const baseId = Mon.baseSpecies(m.speciesId);
          const base = DATA.POKEDEX[baseId];
          const n = m.rebirths || 0;
          const moves = m.moves.map((s) => {
            const mv = DATA.MOVES[s.id];
            const c = DATA.TYPES[mv.type].color;
            const pow = Battle.isDamaging(mv) ? `POT ${Battle.powerLabel(mv)}` : 'Estado';
            return `<button type="button" class="inh-btn ${view.moves.includes(s.id) ? 'sel' : ''}" data-move="${s.id}" style="--tc:${c};--tt:${textOn(c)}">` +
              `<b>${esc(mv.name)}</b><small>${DATA.TYPES[mv.type].name} · ${pow}</small></button>`;
          }).join('');
          const need = Math.min(slots, m.moves.length);
          root.innerHTML =
            '<button type="button" class="md-back">← Volver</button>' +
            '<div class="reb-preview">' +
              `<div class="rp-mon ${m.isAlpha ? 'alpha-aura' : ''}"><img src="${Mon.sprite(m, false)}" alt="" draggable="false"><span class="num">${esc(Mon.name(m))} · Nv ${m.level}</span></div>` +
              '<div class="rp-arrow">➜ 🥚 ➜</div>' +
              `<div class="rp-mon"><img src="${Mon.spriteUrl(baseId, false, m.isShiny)}" alt="" draggable="false"><span class="num">${esc(m.nickname || base.name)} · Nv ${C.rebirthLevel}</span></div>` +
            '</div>' +
            `<div class="reb-stars-row"><span class="ib-stars ${n > 0 ? 'has' : ''}">★${n}</span> ➜ <span class="ib-stars has big">★${n + 1}</span></div>` +
            '<ul class="reb-perks num">' +
              `<li>Estadísticas: <b>+${pct(C.rebirthStatBonus * n)}</b> ➜ <b class="up">+${pct(C.rebirthStatBonus * (n + 1))}</b></li>` +
              `<li>EXP ganada: <b>+${pct(C.rebirthExpBonus * n)}</b> ➜ <b class="up">+${pct(C.rebirthExpBonus * (n + 1))}</b></li>` +
              `<li>${m.isShiny ? '✦ Seguirá siendo Shiny' : `✦ ${C.rebirthShinyChance}% Shiny`} · ${m.isAlpha ? '🔴 sigue siendo Alfa' : `🔴 ${C.rebirthAlphaChance}% Alfa`}</li>` +
              `<li>Próximo renacimiento: Nv ${C.rebirthBaseLevel + C.rebirthLevelStep * (n + 1)}</li>` +
            '</ul>' +
            `<h3 class="sec-title">ELIGE ${need === 1 ? 'EL MOVIMIENTO QUE HEREDARÁ' : `${need} MOVIMIENTOS QUE HEREDARÁ`} <span class="num">(${view.moves.length}/${need})</span></h3>` +
            `<div class="inh-grid">${moves}</div>` +
            `<button type="button" class="mbtn primary reb-go" ${view.moves.length === need ? '' : 'disabled'}>🥚 ¡Renacer!</button>` +
            `<p class="md-note">⚠ Volverá a ${esc(base.name)} Nv ${C.rebirthLevel}. Esta acción no se puede deshacer.</p>`;

          $('.md-back', root).addEventListener('click', () => { Sfx.menu(); view.sel = null; render(); });
          $$('.inh-btn', root).forEach((b) => b.addEventListener('click', () => {
            Sfx.menu();
            const id = b.dataset.move;
            if (view.moves.includes(id)) view.moves = view.moves.filter((x) => x !== id);
            else if (need === 1) view.moves = [id];
            else if (view.moves.length < need) view.moves.push(id);
            render();
          }));
          $('.reb-go', root).addEventListener('click', () => {
            if (view.moves.length !== need) return;
            Sfx.confirm();
            close({ src: view.sel.src, i: view.sel.i, moves: view.moves.slice() });
          });
        };

        const render = () => {
          if (view.tab === 'asc') return view.asc ? renderAscDetail() : renderAscList();
          return view.sel ? renderDetail() : renderList();
        };
        render();
      }
    });
  },

  /* ---------- EQUIPO / PC ---------- */
  async openTeam(mode = 'manage') {
    if (mode !== 'forced') {
      if (State.busy || !Team.hasTeam()) return null;
      Sfx.menu();
    }
    const view = { tab: 'party', detail: null, confirmRelease: false, toast: '', equip: false };
    const titles = { manage: '👥 EQUIPO / PC', battle: '👥 CAMBIAR POKÉMON', forced: '¿A QUIÉN VAS A SACAR?' };
    const inLeague = !!State.league;

    return Modal.open({
      title: titles[mode],
      html: '<div id="teamRoot"></div>',
      closable: mode !== 'forced',
      buttons: mode === 'forced' ? [] : [{ label: mode === 'battle' ? 'Cancelar' : 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const root = $('#teamRoot', box);
        const after = () => { Save.write(); UI.renderPlayer(); UI.refresh(); };

        const render = () => {
          if (view.detail) { if (view.equip) renderEquip(); else renderDetail(); return; }
          const party = State.save.party, pcBox = State.save.box;
          const activeMon = State.battle ? State.battle.player.mon : null;
          let html = '';
          if (mode === 'manage') {
            html += '<div class="tabs">' +
              `<button type="button" class="tab-btn ${view.tab === 'party' ? 'active' : ''}" data-tab="party">Equipo <span class="num">${party.length}/${C.partyMax}</span></button>` +
              `<button type="button" class="tab-btn ${view.tab === 'box' ? 'active' : ''}" data-tab="box">Caja PC <span class="num">${pcBox.length}</span></button>` +
            '</div>';
            if (inLeague) html += '<p class="bag-hint">🏆 Durante la Liga no puedes usar la Caja del PC.</p>';
          } else {
            html += `<p class="bag-hint">${mode === 'forced' ? 'Elige al siguiente Pokémon que saldrá a combatir.' : 'Cambiar de Pokémon gasta tu turno.'}</p>`;
          }
          if (view.toast) html += `<div class="team-toast">${view.toast}</div>`;
          const list = mode === 'manage' && view.tab === 'box' ? pcBox : party;
          if (!list.length) {
            html += '<p class="empty-note">La Caja está vacía. ¡Captura Pokémon para llenarla!</p>';
          } else {
            html += '<div class="mon-list">' + list.map((m, i) => {
              if (mode === 'manage') {
                const ready = Mon.canRebirth(m);
                return this.monRow(m, i, {
                  disabled: inLeague && view.tab === 'box',
                  tag: view.tab === 'party' && i === 0 ? 'LÍDER' : (ready ? '🥚 ★' : ''),
                  tagCls: ready && !(view.tab === 'party' && i === 0) ? 'ready' : ''
                });
              }
              const isActive = m === activeMon;
              return this.monRow(m, i, {
                active: isActive,
                disabled: isActive || m.hp <= 0,
                tag: isActive ? 'EN COMBATE' : (m.hp <= 0 ? 'DEBILITADO' : '')
              });
            }).join('') + '</div>';
          }
          root.innerHTML = html;
          view.toast = '';

          $$('.tab-btn', root).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); view.tab = b.dataset.tab; render(); }));
          $$('.mon-row', root).forEach((b) => b.addEventListener('click', () => {
            const i = +b.dataset.i;
            Sfx.menu();
            if (mode === 'manage') { view.detail = { src: view.tab, i }; view.confirmRelease = false; view.equip = false; render(); }
            else close(i);
          }));
        };

        /* Selector de objeto equipable */
        const renderEquip = () => {
          const { src, i } = view.detail;
          const m = (src === 'party' ? State.save.party : State.save.box)[i];
          const held = Object.keys(DATA.ITEMS).filter((id) => DATA.ITEMS[id].kind === 'held');
          root.innerHTML = '<button type="button" class="md-back">← Volver</button>' +
            `<p class="bag-hint">${esc(Mon.name(m))} ${m.heldItem ? `lleva <b>${esc(DATA.ITEMS[m.heldItem].name)}</b>` : 'no lleva nada'}. Solo puede llevar 1 objeto.</p>` +
            '<div class="item-list">' + held.map((id) => {
              const it = DATA.ITEMS[id];
              const n = State.save.bag[id] || 0;
              return `<button type="button" class="item-row" data-id="${id}" ${n > 0 ? '' : 'disabled'}>${UI.itemIcon(id)}` +
                `<span class="ir-main"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></span><span class="ir-count num">x${n}</span></button>`;
            }).join('') + '</div>' +
            (m.heldItem ? '<button type="button" class="set-btn danger unequip">✖ Quitar objeto</button>' : '') +
            '<p class="md-note">¿No tienes ninguno? Cómpralos en la pestaña Equipables de la Tienda.</p>';
          $('.md-back', root).addEventListener('click', () => { Sfx.menu(); view.equip = false; render(); });
          $$('.item-row[data-id]', root).forEach((b) => b.addEventListener('click', () => {
            Items.equip(m, b.dataset.id);
            view.equip = false;
            after();
            render();
          }));
          const un = $('.unequip', root);
          if (un) un.addEventListener('click', () => { Items.unequip(m); view.equip = false; after(); render(); });
        };

        const renderDetail = () => {
          const { src, i } = view.detail;
          const list = src === 'party' ? State.save.party : State.save.box;
          const m = list[i];
          if (!m) { view.detail = null; render(); return; }
          const sp = Mon.sp(m);
          const st = m.stats;
          const vBonus = Math.round((Mon.variantMult(m) - 1) * 100);
          const maxLv = Mon.maxLevel(m);
          const nextExp = m.level < maxLv ? Mon.expFor(m, m.level + 1) - m.exp : 0;
          const p = clamp(m.hp / st.hp, 0, 1);
          const hpCls = p <= 0.2 ? 'low' : p <= 0.5 ? 'mid' : '';
          const special = { gym: 'un gimnasio', league: 'la Liga', casino: 'el Casino', raid: 'una Incursión', start: 'Pueblo Paleta', dungeon: 'una Mazmorra' };
          const zoneName = special[m.metZone] || esc((DATA.ZONES[m.metZone] || {}).name || 'Kanto');
          let origin;
          if (m.metZone === 'start') origin = 'Tu compañero inicial';
          else if (m.metZone === 'casino') origin = `Eclosionado en el Casino (Nv ${m.metLevel})`;
          else if (m.metZone === 'dungeon') origin = `Reclutado en una Mazmorra (Nv ${m.metLevel})`;
          else if (m.caughtBall) origin = `Capturado en ${zoneName} (Nv ${m.metLevel}) con ${esc(DATA.ITEMS[m.caughtBall].name)}`;
          else origin = `Conseguido en ${zoneName} (Nv ${m.metLevel})`;
          const repeated = Team.isRepeated(m);
          const canRelease = !inLeague && repeated && (src === 'box' || Team.canLeaveParty(i));
          const relValue = Team.releaseValue(m);
          const canReb = !inLeague && Mon.canRebirth(m);
          const vit = m.vitamins || {};

          let actions = '';
          if (src === 'party') {
            actions +=
              `<button type="button" class="set-btn" data-act="first" ${i === 0 ? 'disabled' : ''}>⭐ Poner de líder</button>` +
              `<button type="button" class="set-btn" data-act="up" ${i === 0 ? 'disabled' : ''}>⬆ Subir</button>` +
              `<button type="button" class="set-btn" data-act="down" ${i >= State.save.party.length - 1 ? 'disabled' : ''}>⬇ Bajar</button>` +
              `<button type="button" class="set-btn" data-act="deposit" ${Team.canLeaveParty(i) && !inLeague ? '' : 'disabled'}>📦 A la Caja</button>`;
          } else {
            actions += `<button type="button" class="set-btn" data-act="withdraw" ${State.save.party.length >= C.partyMax || inLeague ? 'disabled' : ''}>👥 Al equipo</button>`;
          }
          actions += `<button type="button" class="set-btn" data-act="equip">🎒 ${m.heldItem ? 'Cambiar objeto' : 'Equipar objeto'}</button>`;
          actions += `<button type="button" class="set-btn reborn ${canReb ? 'ready' : ''}" data-act="rebirth" ${canReb ? '' : 'disabled'}>🥚 Renacer${Mon.canRebirth(m) ? '' : ` (Nv ${Mon.rebirthReq(m)})`}</button>`;
          actions += `<button type="button" class="set-btn danger ${view.confirmRelease ? 'armed' : ''}" data-act="release" ${canRelease ? '' : 'disabled'}>` +
            (view.confirmRelease ? `¿Seguro? Liberar (+${money(relValue)})` : `🕊 Liberar (+${money(relValue)})`) + '</button>';

          root.innerHTML =
            '<div class="mon-detail">' +
              '<button type="button" class="md-back">← Volver</button>' +
              '<div class="md-head">' +
                `<div class="md-sprite-wrap ${m.isAlpha ? 'alpha-aura' : ''} ${m.isShiny ? 'shiny-glint' : ''}"><img class="md-sprite" src="${Mon.sprite(m, false)}" alt="" draggable="false"></div>` +
                '<div class="md-info">' +
                  `<div class="md-name">${esc(Mon.name(m).toUpperCase())} <span class="md-dex num">#${String(sp.dex).padStart(3, '0')}</span></div>` +
                  `<div class="md-tags">${sp.types.map((t) => UI.typeBadge(t)).join('')}${UI.variantBadges(m)}<span class="ib-stars ${m.rebirths > 0 ? 'has' : ''}">★${m.rebirths}</span>${UI.ascBadge(m)}</div>` +
                  `<div class="md-lv num">Nv ${m.level}${m.level < maxLv ? ` · faltan ${nextExp.toLocaleString('es-ES')} EXP` : ' · nivel máximo'} · máx. ${maxLv}</div>` +
                  `<div class="mr-hp"><span class="mini-track"><span class="mini-fill ${hpCls}" style="width:${(p * 100).toFixed(1)}%"></span></span><span class="mr-hptxt num">${m.hp}/${st.hp}</span>${UI.statusBadge(m)}</div>` +
                '</div>' +
              '</div>' +
              `<div class="md-extras">${m.talent || m.talent2 ? UI.talentBadge(m) : '<span class="talent-badge none">Sin talento</span>'}` +
                `${(m.talentSlots || 1) > 1 && !(m.talent && m.talent2) ? '<span class="talent-badge none">2º hueco libre</span>' : ''}` +
                `${m.heldItem ? `<span class="held-chip">${UI.itemIcon(m.heldItem, 'xs')} ${esc(DATA.ITEMS[m.heldItem].name)}</span>` : '<span class="held-chip none">Sin objeto</span>'}</div>` +
              '<div class="md-stats">' +
                ['hp', 'atk', 'def', 'spd', 'spc'].map((k) => `<div><span>${DATA.STAT_SHORT[k]}</span><b class="num">${st[k]}</b>` +
                  `<em class="vit num ${vit[k] ? 'has' : ''}" title="Vitaminas">💊${vit[k] || 0}/${C.vitaminMax}</em></div>`).join('') +
              '</div>' +
              (vBonus > 0 ? `<p class="md-bonus num">✦ Bonus de variante ${esc(Mon.variantLabel(m))}: +${vBonus}% a todas las estadísticas</p>` : '') +
              (m.ascension > 0 ? `<p class="md-bonus asc num">💎${m.ascension} Ascensión: estadísticas x${Mon.ascMult(m).toFixed(2).replace(/\.?0+$/, '')} · nivel máximo ${maxLv}</p>` : '') +
              (m.rebirths > 0 ? `<p class="md-bonus star num">★${m.rebirths} Renacimiento: +${pct(C.rebirthStatBonus * m.rebirths)} estadísticas · +${pct(C.rebirthExpBonus * m.rebirths)} EXP</p>` : '') +
              (Object.values(vit).some((v) => v > 0) ? `<p class="md-bonus vit num">💊 Vitaminas: +${pct(C.vitaminBonus)} por dosis en su estadística (se conservan al renacer)</p>` : '') +
              '<div class="md-moves">' +
                m.moves.map((s) => {
                  const mv = DATA.MOVES[s.id];
                  const inh = Mon.isInherited(m, s.id);
                  return `<div class="md-move ${inh ? 'inh' : ''}" style="--tc:${DATA.TYPES[mv.type].color}"><b>${inh ? '🔒 ' : ''}${esc(mv.name)}</b><small class="num">${DATA.TYPES[mv.type].name} · PP ${s.pp}/${mv.pp}${inh ? ' · heredado' : ''}</small></div>`;
                }).join('') +
              '</div>' +
              `<p class="md-origin num">${origin} · ranuras de herencia: ${m.inheritSlots || 1} · próximo renacimiento: Nv ${Mon.rebirthReq(m)}</p>` +
              (!repeated ? '<p class="md-note">Solo se pueden liberar Pokémon repetidos (tienes otro de la misma especie).</p>' : '') +
              `<div class="md-actions">${actions}</div>` +
            '</div>';

          $('.md-back', root).addEventListener('click', () => { Sfx.menu(); view.detail = null; render(); });
          $$('[data-act]', root).forEach((b) => b.addEventListener('click', () => {
            const act = b.dataset.act;
            const party = State.save.party, pcBox = State.save.box;
            if (act === 'first') {
              party.unshift(party.splice(i, 1)[0]);
              view.detail = { src, i: 0 };
              Sfx.swap();
            } else if (act === 'up') {
              [party[i - 1], party[i]] = [party[i], party[i - 1]];
              view.detail = { src, i: i - 1 };
              Sfx.swap();
            } else if (act === 'down') {
              [party[i + 1], party[i]] = [party[i], party[i + 1]];
              view.detail = { src, i: i + 1 };
              Sfx.swap();
            } else if (act === 'deposit') {
              const mon = party.splice(i, 1)[0];
              Mon.healFull(mon);
              pcBox.push(mon);
              Sfx.confirm();
              view.detail = null;
              view.toast = `${esc(Mon.name(mon))} se ha guardado en la Caja del PC.`;
            } else if (act === 'withdraw') {
              const mon = pcBox.splice(i, 1)[0];
              party.push(mon);
              Sfx.confirm();
              view.detail = null;
              view.tab = 'party';
              view.toast = `¡${esc(Mon.name(mon))} se ha unido a tu equipo!`;
            } else if (act === 'equip') {
              Sfx.menu();
              view.equip = true;
              render();
              return;
            } else if (act === 'rebirth') {
              close({ rebirth: { src, i } });
              return;
            } else if (act === 'release') {
              if (!view.confirmRelease) { view.confirmRelease = true; Sfx.error(); renderDetail(); return; }
              const mon = list.splice(i, 1)[0];
              if (mon.heldItem) Items.give(mon.heldItem);   // el objeto vuelve a la Mochila
              State.save.money = Math.min(C.maxMoney, State.save.money + relValue);
              State.save.stats.released++;
              Sfx.coin();
              buzz(30);
              view.detail = null;
              view.confirmRelease = false;
              view.toast = `Adiós, ${esc(Mon.name(mon))}... Has recibido ${money(relValue)}.`;
            }
            after();
            render();
          }));
        };

        render();
      }
    });
  },

  /* ---------- CIUDAD: Casino · Tutor · Talentos · Incursiones ---------- */
  cityTab: 'casino',
  CITY_TABS: [
    { id: 'casino', name: 'Casino', icon: '🎰' },
    { id: 'tutor', name: 'Tutor MT', icon: '💿' },
    { id: 'talent', name: 'Talentos', icon: '🧠' },
    { id: 'dungeon', name: 'Mazmorras', icon: '🗝' }
  ],

  tmCompatible(m, tmId) {
    const tm = DATA.TMS[tmId];
    if (C.tmCompatibility === 'all' || tm.types.includes('*')) return true;
    return Mon.sp(m).types.some((t) => tm.types.includes(t));
  },

  async openCity() {
    if (State.busy || State.battle || !Team.hasTeam() || State.league) return null;
    Sfx.menu();
    const s = State.save;
    const pages = {};

    // ---- Casino ----
    pages.casino = '<div class="city-intro">🎰 <span><b>Casino de Ciudad Azulona</b><small>Compra un Huevo, gira la ruleta y descubre qué eclosiona (Nv ' + C.starterLevel + ').</small></span></div>' +
      Object.entries(DATA.EGGS).map(([id, e]) =>
        `<div class="egg-card" style="--ec:${e.color}">` +
          `<div class="egg-ico">${UI.eggSvg(e.spot, e.spotDark)}</div>` +
          `<div class="ir-main"><b>${esc(e.name)}</b>` +
            `<small class="num">✦ Shiny ${e.shiny}% · 🔴 Alfa ${e.alpha}%${e.legendary ? ` · ★ Legendario ${e.legendary}%` : ''}</small>` +
            `<span class="egg-pool">${e.pool.slice(0, 10).map((sp) => `<img src="${Mon.spriteUrl(sp)}" alt="" loading="lazy" draggable="false">`).join('')}${e.pool.length > 10 ? `<i class="num">+${e.pool.length - 10}</i>` : ''}</span></div>` +
          `<button type="button" class="buy-btn big" data-egg="${id}" ${s.money < e.price ? 'disabled' : ''}><span class="num">${money(e.price)}</span></button>` +
        '</div>').join('') +
      `<p class="md-note num">Huevos abiertos: ${s.stats.eggs}</p>`;

    // ---- Tutor ----
    const slotMons = s.party.filter((m) => (m.inheritSlots || 1) < C.inheritSlotsMax).length;
    pages.tutor = '<div class="city-intro">💿 <span><b>Tutor de Movimientos</b><small>Enseña MTs a Pokémon compatibles. Las MTs de las Incursiones se usan gratis.</small></span></div>' +
      '<div class="item-list">' + Object.entries(DATA.TMS).map(([id, tm]) => {
        const mv = DATA.MOVES[tm.move];
        const owned = s.tms[id] || 0;
        const c = DATA.TYPES[mv.type].color;
        return `<button type="button" class="item-row tm-row" data-tm="${id}" style="--tc:${c}">` +
          `<span class="item-ico tm"><i>💿</i></span>` +
          `<span class="ir-main"><b>${esc(mv.name)}</b><small class="num">${DATA.TYPES[mv.type].name} · POT ${Battle.powerLabel(mv)} · PRE ${mv.acc === null ? '—' : mv.acc} · PP ${mv.pp}</small></span>` +
          `<span class="ir-count num">${owned ? `MT x${owned}` : money(tm.price)}</span></button>`;
      }).join('') + '</div>' +
      '<h3 class="sec-title">RANURA EXTRA DE HERENCIA</h3>' +
      `<div class="slot-card"><span class="ir-main"><b>2º movimiento heredado</b><small>Permite conservar 2 movimientos en el próximo Renacimiento. Pago único por Pokémon.</small></span>` +
      `<button type="button" class="buy-btn big" data-slot="1" ${slotMons && s.money >= C.inheritSlotPrice ? '' : 'disabled'}><span class="num">${money(C.inheritSlotPrice)}</span></button></div>`;

    // ---- Talentos ----
    pages.talent = '<div class="city-intro">🧠 <span><b>Maestro de Talentos</b><small>Despierta un talento pasivo. Si no te gusta, puedes quedarte con el anterior. Con el Pergamino de Doble Talento, cada hueco se cambia por separado.</small></span></div>' +
      '<div class="talent-list">' + Object.entries(DATA.TALENTS).map(([, t]) =>
        `<div class="talent-row"><i>${t.icon}</i><span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span></div>`).join('') + '</div>' +
      `<button type="button" class="mbtn primary city-go" data-talent="1" ${s.money >= C.talentRerollPrice ? '' : 'disabled'}>🧠 Despertar talento · <span class="num">${money(C.talentRerollPrice)}</span></button>`;

    // ---- Mazmorras (selector en dungeon.js) ----
    pages.dungeon = '<div id="dgSel"></div>';

    return Modal.open({
      title: '🏙 CIUDAD',
      html: `<div class="shop-money">Tienes <b class="num">${money(s.money)}</b></div>` +
        this.tabsHtml(this.CITY_TABS, this.cityTab) +
        `<div class="pager">${this.CITY_TABS.map((t) => `<section class="page" data-tab="${t.id}">${pages[t.id]}</section>`).join('')}</div>`,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const ctl = this.bindSwipeTabs(box, (id) => { this.cityTab = id; });
        ctl.goto(this.cityTab);
        $$('[data-egg]', box).forEach((b) => b.addEventListener('click', () => close({ egg: b.dataset.egg })));
        $$('[data-tm]', box).forEach((b) => b.addEventListener('click', () => close({ tm: b.dataset.tm })));
        $$('[data-slot]', box).forEach((b) => b.addEventListener('click', () => close({ slot: true })));
        $$('[data-talent]', box).forEach((b) => b.addEventListener('click', () => close({ talent: true })));
        const dg = $('#dgSel', box);
        if (dg && typeof Dungeon !== 'undefined') Dungeon.renderSelector(dg, (sel) => close({ dungeon: sel }));
      }
    });
  },

  /* Enseñar una MT (gratis si la tienes, si no se paga) */
  async teachTM(tmId) {
    const tm = DATA.TMS[tmId];
    const mv = DATA.MOVES[tm.move];
    const s = State.save;
    const owned = (s.tms[tmId] || 0) > 0;
    if (!owned && s.money < tm.price) { Sfx.error(); UI.note('No tienes suficiente dinero.'); return; }
    const idx = await this.pickTarget(`💿 ${esc(mv.name.toUpperCase())}`,
      (m) => this.tmCompatible(m, tmId) && !m.moves.some((x) => x.id === tm.move),
      (m) => (m.moves.some((x) => x.id === tm.move) ? 'Ya lo conoce' : this.tmCompatible(m, tmId) ? '✓ Compatible' : '✖ No compatible'),
      `${owned ? 'Usarás 1 MT de tu Mochila.' : `Precio: <b class="num">${money(tm.price)}</b> (solo se cobra si lo aprende).`}`);
    if (idx === null || idx === undefined) return;
    const m = s.party[idx];
    State.busy = true;
    UI.refresh();
    const learned = await Progress.learn(m, tm.move);
    if (learned) {
      if (owned) s.tms[tmId]--;
      else s.money -= tm.price;
      s.stats.tmsTaught++;
      Sfx.coin();
    }
    Save.write();
    State.busy = false;
    UI.refresh();
  },

  async buyInheritSlot() {
    const s = State.save;
    if (s.money < C.inheritSlotPrice) { Sfx.error(); return; }
    const idx = await this.pickTarget('🔒 RANURA EXTRA DE HERENCIA', (m) => (m.inheritSlots || 1) < C.inheritSlotsMax,
      (m) => `Ranuras: ${m.inheritSlots || 1}/${C.inheritSlotsMax}`, `Precio: <b class="num">${money(C.inheritSlotPrice)}</b>`);
    if (idx === null || idx === undefined) return;
    const m = s.party[idx];
    s.money -= C.inheritSlotPrice;
    m.inheritSlots = C.inheritSlotsMax;
    Sfx.learn();
    Save.write();
    UI.refresh();
    await Modal.info('🔒 ¡RANURA DESBLOQUEADA!', `<p>${esc(Mon.name(m))} podrá heredar <b>${C.inheritSlotsMax} movimientos</b> en su próximo Renacimiento.</p>`);
  },

  async rollTalent() {
    const s = State.save;
    const desc = (m) => [m.talent, m.talent2].filter(Boolean).map((t) => `${DATA.TALENTS[t].icon} ${esc(DATA.TALENTS[t].name)}`).join(' + ') || 'Sin talento';
    const idx = await this.pickTarget('🧠 ¿QUÉ POKÉMON?', () => true,
      (m) => `${desc(m)}${(m.talentSlots || 1) > 1 ? ' · 2 huecos' : ''}`,
      `Cada intento cuesta <b class="num">${money(C.talentRerollPrice)}</b>.`);
    if (idx === null || idx === undefined) return;
    const m = s.party[idx];
    // Con 2 huecos se elige cuál cambiar
    let slot = 'talent';
    if ((m.talentSlots || 1) > 1) {
      const lab = (id, n) => (id ? `${DATA.TALENTS[id].icon} Hueco ${n}: ${esc(DATA.TALENTS[id].name)}` : `➕ Hueco ${n}: vacío`);
      slot = await Modal.open({
        title: '🧠 ¿QUÉ HUECO?',
        html: `<p>${esc(Mon.name(m))} tiene 2 huecos de Talento. Elige cuál quieres despertar o cambiar.</p>`,
        buttons: [
          { label: lab(m.talent, 1), value: 'talent' },
          { label: lab(m.talent2, 2), value: 'talent2' },
          { label: 'Cancelar', value: null, cls: 'ghost' }
        ]
      });
      if (!slot) return;
    }
    const other = slot === 'talent' ? m.talent2 : m.talent;
    for (;;) {
      if (s.money < C.talentRerollPrice) { Sfx.error(); UI.note('No tienes suficiente dinero.'); return; }
      s.money -= C.talentRerollPrice;
      s.stats.talentsRolled++;
      UI.renderMoney();
      const pool = Object.keys(DATA.TALENTS).filter((id) => id !== m[slot] && id !== other);
      const nt = pick(pool);
      const t = DATA.TALENTS[nt];
      const old = m[slot] ? DATA.TALENTS[m[slot]] : null;
      Sfx.shiny();
      buzz([20, 30, 60]);
      Save.write();
      const res = await Modal.open({
        title: '🧠 ¡NUEVO TALENTO!',
        closable: false,
        html: `<div class="talent-reveal"><img src="${Mon.sprite(m)}" alt="" draggable="false"><div class="tr-new"><i>${t.icon}</i><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></div></div>` +
          (old ? `<p class="md-note">Talento actual${slot === 'talent2' ? ' (hueco 2)' : ''}: ${old.icon} <b>${esc(old.name)}</b> — ${esc(old.desc)}</p>` : '') +
          (other ? `<p class="md-note">Se mantiene: ${DATA.TALENTS[other].icon} ${esc(DATA.TALENTS[other].name)}</p>` : ''),
        buttons: [
          { label: `✓ Aprender ${esc(t.name)}`, value: 'accept', cls: 'primary' },
          { label: old ? `Quedarme con ${esc(old.name)}` : 'Descartar', value: 'keep', cls: 'ghost' },
          { label: `🎲 Probar otra vez · <span class="num">${money(C.talentRerollPrice)}</span>`, value: 'again', disabled: s.money < C.talentRerollPrice }
        ]
      });
      if (res === 'accept') {
        m[slot] = nt;
        Sfx.learn();
        Save.write();
        UI.refresh();
        UI.note(`¡${Mon.name(m)} ha despertado el talento ${t.name}!`);
        return;
      }
      if (res !== 'again') { UI.refresh(); return; }
    }
  }
};

/* =====================================================================
   20. GAME — controlador principal
   ===================================================================== */
const Game = {
  init() {
    Pkdex.init();                 // fichas Gen 2-5 en caché (antes de leer la partida)
    State.save = Save.load();
    UI.init();
    UI.applySettings();
    UI.applyZone();
    this.bind();
    this.registerSW();

    if (!Team.hasTeam()) {
      UI.showStarter();
      UI.refresh();
      return;
    }
    const from = Save.fromVersion;
    if (from && from < SAVE_VERSION) {
      Save.write();
      this.enterWorld('¡Partida actualizada a la Fase 5!');
      this.showUpdateNews(from);
    } else {
      this.enterWorld(`¡Hola de nuevo! ${Mon.name(Team.lead())} te esperaba.`);
    }
    Pkdex.ensureOwnedChains();    // en segundo plano: cadenas evolutivas de tus Pokémon Gen 2-5
  },

  bind() {
    UI.els.btnMain.addEventListener('click', () => this.onMain());
    UI.els.btnBag.addEventListener('click', () => Menus.openBag());
    UI.els.btnTeam.addEventListener('click', () => this.onTeam());
    UI.els.btnHeal.addEventListener('click', () => this.heal());
    UI.els.btnShop.addEventListener('click', () => Menus.openShop());
    UI.els.btnRebirth.addEventListener('click', () => this.onDaycare());
    UI.els.btnMap.addEventListener('click', () => this.onMap());
    UI.els.btnCity.addEventListener('click', () => this.onCity());
    UI.els.btnDex.addEventListener('click', () => Menus.openDex());
    UI.els.btnSpeed.addEventListener('click', () => this.cycleSpeed());
    UI.els.btnMute.addEventListener('click', () => this.toggleMute());
    UI.els.btnSettings.addEventListener('click', () => this.openSettings());

    document.addEventListener('pointerdown', () => Sfx.unlock(), { passive: true });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('button, img')) e.preventDefault(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && Team.hasTeam() && !State.battle && !Dungeon.active) Save.write();
    });
  },

  registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service Worker no registrado:', e));
    });
  },

  enterWorld(msg) {
    UI.hideStarter();
    UI.renderPlayer();
    UI.els.idleHint.hidden = false;
    UI.applyZone();
    UI.refresh();
    UI.playerEnter();
    UI.note(msg);
  },

  async showUpdateNews(fromVersion) {
    const gift = fromVersion === 1
      ? '<div class="gift-list">' +
          `<div><img src="${itemSprite('pokeball')}" alt=""><b>${C.startBalls} × Poké Ball</b></div>` +
          `<div><span class="gift-coin">₽</span><b class="num">${money(C.startMoney)}</b></div>` +
        '</div>'
      : '';
    await Modal.open({
      title: '🎁 ¡BIENVENIDO A LA FASE 5!',
      html:
        `<p>Tu partida se ha actualizado sin perder nada: equipo, Caja PC, medallas, Cueva Celeste, dinero, ★ y talentos${fromVersion === 1 ? '. Además, recibes un regalo:' : '.'}</p>` +
        gift +
        '<ul class="news-list">' +
          `<li>★ <b>Renacimiento infinito</b>: el nivel exigido ya no pasa de Nv ${C.rebirthReqCap}.</li>` +
          `<li>💎 <b>Ascensión</b> (Guardería): +${C.ascension.levelStep} niveles de techo y x${C.ascension.statMult} estadísticas por rango.</li>` +
          '<li>🗝 <b>Mazmorras Mundo Misterioso</b> (Ciudad): Johto, Hoenn, Sinnoh y Teselia, con reclutamiento y aliados que te siguen.</li>' +
          '<li>📖 <b>Pokédex de 649</b> por regiones. Los Pokémon Gen 2-5 solo salen en las Mazmorras.</li>' +
          '<li>🍭 <b>Caramelo XL</b> (+10 niveles) y vitaminas hasta <b>30</b> por estadística.</li>' +
          '<li>💠 Botín exclusivo: Fragmentos, Suero Shiny, Doble Talento y equipables míticos.</li>' +
        '</ul>',
      buttons: [{ label: '¡A por ellos!', value: true, cls: 'primary' }]
    });
    Sfx.levelUp();
  },

  /* ---------- Selección de inicial ---------- */
  async pickStarter(id) {
    if (State.busy) return;
    Sfx.unlock();
    Sfx.menu();
    const sp = DATA.POKEDEX[id];
    const ok = await Modal.confirm(
      `¿Elegir a ${esc(sp.name)}?`,
      `<img class="confirm-sprite" src="${Mon.spriteUrl(id)}" alt=""><p style="text-align:center">${sp.types.map((t) => UI.typeBadge(t)).join(' ')}</p><p>${esc(sp.flavor || '')}</p>`,
      `¡Sí, elijo a ${esc(sp.name)}!`, 'Mejor otro'
    );
    if (!ok) return;
    State.save = Save.fresh(State.save.settings);
    State.league = null;
    const starter = Mon.create(id, C.starterLevel, { zone: 'start' });
    State.save.party.push(starter);
    Team.markCaught(id, starter);
    Save.write();
    Sfx.levelUp();
    this.enterWorld(`¡${sp.name} se une a tu aventura! Tienes ${C.startBalls} Poké Balls y ${money(C.startMoney)}.`);
  },

  /* ---------- Botón principal: BUSCAR / HUIR / LIGA ---------- */
  onMain() {
    if (State.battle && !State.battle.over) this.flee();
    else if (State.league) League.fightNext();
    else this.startBattle();
  },

  /* Botones contextuales de la arena */
  onCta(act) {
    if (State.busy || State.battle) return;
    const z = DATA.ZONES[State.save.zone];
    if (act === 'gym' && z.gym) Gym.start(z.gym);
    else if (act === 'league') League.start();
    else if (act === 'leagueQuit') League.quit();
    else if (act === 'floorDown') Cave.setFloor(-1);
    else if (act === 'floorUp') Cave.setFloor(1);
  },

  /* Pokémon salvaje según la zona, los cebos y el piso de la Cueva */
  makeWild() {
    const s = State.save;
    const zone = DATA.ZONES[s.zone];
    let pool = zone.encounters;
    if (s.lures.rare > 0) {
      const rare = pool.filter((e) => e.weight <= C.rareWeightMax);
      if (rare.length) pool = rare;
    }
    const enc = pickWeighted(pool);
    const offset = zone.cave ? Cave.offset() : 0;
    const shinyP = C.shinyChance * (s.lures.shiny > 0 ? C.shinyIncenseMult : 1);
    return Mon.create(enc.species, rand(enc.min, enc.max) + offset, {
      zone: s.zone,
      shiny: chance(shinyP),
      alpha: s.lures.alpha > 0 || chance(C.alphaChance)
    });
  },

  consumeLures() {
    const L = State.save.lures;
    for (const k of Object.keys(L)) if (L[k] > 0) L[k]--;
  },

  async startBattle() {
    if (State.busy || State.battle || !Team.hasTeam() || State.league) return;
    let lead = Team.lead();
    if (!lead || lead.hp <= 0) { Team.healAll(); lead = Team.lead(); }
    State.busy = true;
    UI.refresh();
    Sfx.menu();

    const wild = this.makeWild();
    this.consumeLures();
    Team.markSeen(wild.speciesId);
    const zone = DATA.ZONES[State.save.zone];
    State.battle = {
      player: Battle.fighter(lead, 'player'),
      foe: Battle.fighter(wild, 'foe'),
      participants: new Set([lead.uid]),
      trainer: null,
      cave: !!zone.cave,
      turn: 0, runs: 0, over: false, payday: 0
    };
    const st = State.save.stats;
    st.battles++;
    if (wild.isShiny) st.shinySeen++;
    if (wild.isAlpha) st.alphaSeen++;

    UI.enterBattle();
    const legend = !!Mon.sp(wild).legendary;
    if (legend) { Sfx.legend(); UI.shake(true); buzz([200, 80, 200]); } else Sfx.encounter();
    buzz(25);
    await UI.foeEnter();

    const name = Mon.name(wild);
    if (wild.isAlpha) {
      Sfx.alpha();
      UI.flash('#ff5a1f');
      UI.shake(true);
      buzz([140, 60, 220]);
      await wait(500);
    }
    if (wild.isShiny) {
      Sfx.shiny();
      UI.sparkle('foe', 3);
      buzz([20, 40, 20, 40, 20]);
    }
    if (legend) await UI.say(`¡¡Un ${name} LEGENDARIO ha aparecido!!`, 1500);
    if (wild.isShiny && wild.isAlpha) await UI.say(`¡¡INCREÍBLE!! ¡Un ${name} SHINY ALFA ha aparecido! ✦`, 1700);
    else if (wild.isAlpha) await UI.say(`¡Cuidado! ¡Un ${name} ALFA salvaje ha aparecido!`, 1300);
    else if (wild.isShiny) await UI.say(`¡Un ${name} salvaje variocolor ha aparecido! ✦`, 1300);
    else if (!legend) await UI.say(`¡Un ${name} salvaje ha aparecido!`);
    if (lead.isShiny) UI.sparkle('player', 1);
    await UI.say(`¡Adelante, ${Mon.name(lead)}!`, 360);
    await Battle.onEnter(State.battle.player);
    State.busy = false;
    UI.refresh();
    UI.note(`¿Qué debería hacer ${Mon.name(lead)}?`);
  },

  async battleAction(act) {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    State.busy = true;
    UI.refresh();

    await Battle.turn(act);
    // Carga (Vuelo, Rayo Solar…) y recarga (Hiperrayo) se ejecutan solos
    while (State.battle && !State.battle.over && (State.battle.player.charging || State.battle.player.recharging)) {
      await wait(160);
      const P = State.battle.player;
      await Battle.turn(P.recharging ? { kind: 'recharge' } : { kind: 'move', id: P.charging });
    }

    State.busy = false;
    UI.refresh();
    if (State.battle && !State.battle.over) UI.note(`¿Qué debería hacer ${Mon.name(State.battle.player.mon)}?`);
  },

  onMove(i) {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    const moves = Battle.movesOf(B.player);
    const allOut = moves.every((s) => s.pp <= 0);
    let moveId;
    if (allOut) {
      moveId = 'struggle';
    } else {
      const slot = moves[i];
      if (!slot) return;
      if (slot.pp <= 0) { Sfx.error(); UI.note('¡No quedan PP para este movimiento!'); return; }
      moveId = slot.id;
    }
    Sfx.menu();
    this.battleAction({ kind: 'move', id: moveId });
  },

  async onTeam() {
    const B = State.battle;
    if (B && !B.over) {
      const idx = await Menus.openTeam('battle');
      if (idx !== null && idx !== undefined) await this.battleAction({ kind: 'switch', idx });
    } else {
      const res = await Menus.openTeam('manage');
      if (res && res.rebirth) await this.onDaycare(res.rebirth);
    }
  },

  async onMap() {
    const res = await Menus.openMap();
    if (!res) return;
    if (res.zone) this.setZone(res.zone);
    else if (res.gym) await Gym.start(res.gym);
    else if (res.league) {
      if (DATA.ZONES[State.save.zone].league !== true) this.setZone('victoryroad');
      await League.start();
    }
  },

  async onDaycare(pre = null) {
    if (State.league) return;
    const res = await Menus.openDaycare(pre);
    if (res && res.ascend) {
      const list = res.ascend.src === 'box' ? State.save.box : State.save.party;
      const am = list[res.ascend.i];
      if (!am) return;
      State.busy = true;
      UI.refresh();
      await Ascension.perform(am);
      State.busy = false;
      UI.refresh();
      return;
    }
    if (!res || !res.moves) return;
    const list = res.src === 'box' ? State.save.box : State.save.party;
    const m = list[res.i];
    if (!m || !Mon.canRebirth(m)) return;
    State.busy = true;
    UI.refresh();
    await Rebirth.perform(m, res.moves);
    State.busy = false;
    UI.refresh();
  },

  /* ---------- CIUDAD ---------- */
  async onCity() {
    for (;;) {
      const res = await Menus.openCity();
      if (!res) return;
      if (res.egg) {
        State.busy = true;
        UI.refresh();
        await Gacha.buy(res.egg);
        State.busy = false;
        UI.refresh();
      } else if (res.tm) {
        await Menus.teachTM(res.tm);
      } else if (res.slot) {
        await Menus.buyInheritSlot();
      } else if (res.talent) {
        await Menus.rollTalent();
      } else if (res.dungeon) {
        await Dungeon.start(res.dungeon.region, res.dungeon.tier);
        return;
      }
    }
  },

  async flee() {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    if (B.trainer) { Sfx.error(); UI.note('¡No puedes huir de este combate!'); return; }
    State.busy = true;
    UI.refresh();
    Sfx.menu();
    B.runs++;
    const ps = Battle.speedOf(B.player), fs = Battle.speedOf(B.foe);
    const div = Math.floor(fs / 4) % 256;
    const f = div === 0 ? 256 : Math.floor(ps * 32 / div) + 30 * B.runs;
    if (f > 255 || rand(0, 255) < f) {
      Sfx.run();
      await UI.say('¡Has escapado sin problemas!');
      State.save.stats.runs++;
      await Battle.end('run');
    } else {
      Sfx.error();
      await UI.say('¡No has podido escapar!');
      await Battle.turn(null);
    }
    State.busy = false;
    UI.refresh();
    if (State.battle && !State.battle.over) UI.note(`¿Qué debería hacer ${Mon.name(State.battle.player.mon)}?`);
  },

  /* ---------- Centro Pokémon ---------- */
  async heal() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    if (State.league) { Sfx.error(); UI.note('¡En la Liga no hay Centro Pokémon entre combates!'); return; }
    State.busy = true;
    UI.refresh();
    const before = Team.lead();
    const oldHp = before.hp;
    const anyHurt = State.save.party.some((m) => Mon.needsHeal(m));
    Sfx.heal();
    Team.healAll();
    const after = Team.lead();
    if (after !== before || oldHp <= 0) {
      UI.renderPlayer();
      await UI.playerEnter();
      UI.healFx();
    } else {
      UI.healFx();
      if (after.hp > oldHp) UI.floatText('player', `+${after.hp - oldHp}`, 'heal');
      await UI.tweenHp('player', oldHp, after.hp);
      UI.renderPlayer();
    }
    await UI.say(anyHurt
      ? '¡Tu equipo está totalmente recuperado! ¡Vuelve cuando quieras!'
      : 'Tu equipo ya estaba en plena forma. ¡Vuelve cuando quieras!', 900);
    Save.write();
    State.busy = false;
    UI.refresh();
  },

  /* ---------- Zona ---------- */
  setZone(id) {
    if (State.busy || State.battle || State.league || !DATA.ZONES[id]) return;
    if (!Gym.zoneUnlocked(id)) { Sfx.error(); return; }
    if (State.save.zone === id) return;
    Sfx.menu();
    State.save.zone = id;
    Save.write();
    UI.applyZone();
    UI.refresh();
    UI.note(`Has llegado a ${DATA.ZONES[id].name}. ${DATA.ZONES[id].hint}`);
  },

  cycleSpeed() {
    const list = C.speeds;
    const s = State.save.settings;
    s.speed = list[(list.indexOf(s.speed) + 1) % list.length];
    UI.applySettings();
    Sfx.menu();
    Save.write();
  },

  toggleMute() {
    const s = State.save.settings;
    s.muted = !s.muted;
    UI.applySettings();
    Sfx.unlock();
    if (!s.muted) Sfx.confirm();
    Save.write();
  },

  /* ---------- Ajustes: exportar / importar / reiniciar ---------- */
  async openSettings() {
    if (State.busy) return;
    Sfx.menu();
    const st = State.save.stats;
    const set = State.save.settings;
    const dex = Team.dexCounts();
    const stat = (v, label) => `<div><b class="num">${v}</b><span>${label}</span></div>`;
    const res = await Modal.open({
      title: '⚙ AJUSTES',
      html:
        '<div class="set-group"><h3>OPCIONES</h3><div class="set-row">' +
          `<button type="button" id="optSound" class="set-btn ${set.muted ? '' : 'on'}">${set.muted ? '🔇 Sonido: NO' : '🔊 Sonido: SÍ'}</button>` +
          `<button type="button" id="optVibe" class="set-btn ${set.vibration ? 'on' : ''}">${set.vibration ? '📳 Vibración: SÍ' : '📴 Vibración: NO'}</button>` +
        '</div></div>' +
        '<div class="set-group"><h3>ESTADÍSTICAS</h3><div class="set-stats">' +
          stat(st.battles, 'Combates') + stat(st.wins, 'Victorias') + stat(st.caught, 'Capturas') +
          stat(`${dex.caught}/${dex.total}`, 'Pokédex') +
          stat(`${Object.keys(State.save.badges).length}/${Object.keys(DATA.BADGES).length}`, 'Medallas') +
          stat(st.leagueWins, 'Ligas') + stat(st.rebirths, 'Renacer') + stat(st.dungeonsWon + st.raidsWon, 'Mazmorras') +
          stat(st.recruits, 'Reclutas') + stat(st.ascensions, '💎 Ascens.') + stat(Dungeon.hunterRank(), 'Rango Caz.') +
          stat(st.eggs, 'Huevos') + stat(st.shinySeen, '✦ vistos') + stat(st.alphaSeen, 'Alfa vistos') +
          stat(State.save.cave.maxFloor, 'Piso Cueva') +
        '</div></div>' +
        '<div class="set-group"><h3>COPIA DE SEGURIDAD</h3>' +
          '<textarea id="saveArea" class="set-area" placeholder="Pulsa EXPORTAR para generar tu código, o pega aquí un código para importarlo." spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>' +
          '<div class="set-row" style="margin-top:8px">' +
            '<button type="button" id="btnExport" class="set-btn">📤 Exportar</button>' +
            '<button type="button" id="btnCopy" class="set-btn">📋 Copiar</button>' +
            '<button type="button" id="btnImport" class="set-btn">📥 Importar</button>' +
          '</div><div id="saveMsg" class="set-msg"></div>' +
        '</div>' +
        '<div class="set-group"><h3>ZONA PELIGROSA</h3><div class="set-row">' +
          '<button type="button" id="btnReset" class="set-btn danger">🗑 Reiniciar partida</button>' +
        '</div></div>',
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const area = $('#saveArea', box);
        const msg = $('#saveMsg', box);
        const say = (t, err) => { msg.textContent = t; msg.classList.toggle('err', !!err); };

        $('#optSound', box).addEventListener('click', (ev) => {
          set.muted = !set.muted;
          UI.applySettings();
          Sfx.unlock();
          if (!set.muted) Sfx.confirm();
          ev.currentTarget.classList.toggle('on', !set.muted);
          ev.currentTarget.textContent = set.muted ? '🔇 Sonido: NO' : '🔊 Sonido: SÍ';
          Save.write();
        });
        $('#optVibe', box).addEventListener('click', (ev) => {
          set.vibration = !set.vibration;
          Sfx.menu();
          buzz(40);
          ev.currentTarget.classList.toggle('on', set.vibration);
          ev.currentTarget.textContent = set.vibration ? '📳 Vibración: SÍ' : '📴 Vibración: NO';
          Save.write();
        });
        $('#btnExport', box).addEventListener('click', () => {
          if (!Team.hasTeam()) { say('No hay partida que exportar.', true); return; }
          if (!State.battle) Save.write();
          area.value = Save.exportCode();
          area.focus();
          area.select();
          Sfx.confirm();
          say('Código generado. Guárdalo en un lugar seguro.');
        });
        $('#btnCopy', box).addEventListener('click', async () => {
          if (!area.value) area.value = Save.exportCode();
          try {
            await navigator.clipboard.writeText(area.value);
            Sfx.confirm();
            say('¡Copiado al portapapeles!');
          } catch (e) {
            area.focus();
            area.select();
            say('Selecciona el texto y cópialo manualmente.', true);
          }
        });
        $('#btnImport', box).addEventListener('click', () => {
          try {
            const imported = Save.importCode(area.value);
            close({ import: imported, from: Save.fromVersion });
          } catch (e) {
            Sfx.error();
            say('Código no válido. Revisa que esté completo.', true);
          }
        });
        $('#btnReset', box).addEventListener('click', () => close('reset'));
      }
    });

    if (res === 'reset') {
      const ok = await Modal.confirm('¿Reiniciar partida?', '<p>Se borrará tu equipo, la Caja del PC, tus medallas y todo tu progreso de este dispositivo. <b>No se puede deshacer.</b></p><p>Si quieres conservarla, exporta antes tu código.</p>', 'Sí, borrar todo', 'Cancelar');
      if (ok) this.resetGame();
    } else if (res && res.import) {
      const p = res.import.party[0];
      const extra = res.import.box.length ? ` y ${res.import.box.length} en la Caja` : '';
      const ok = await Modal.confirm('¿Importar partida?', `<p>Se cargará un equipo de <b>${res.import.party.length}</b> Pokémon${extra}, liderado por <b>${esc(Mon.name(p))}</b> (Nv ${p.level}). Sustituirá a tu partida actual.</p>`, 'Importar', 'Cancelar');
      if (ok) this.applyImport(res.import, res.from);
    }
  },

  async resetGame() {
    State.battle = null;
    State.league = null;
    State.busy = false;
    Save.reset();
    UI.els.foeSpot.hidden = true;
    UI.els.foeInfo.hidden = true;
    UI.els.idleHint.hidden = false;
    UI.applySettings();
    UI.applyZone();
    UI.note('Partida reiniciada.');
    UI.showStarter();
    UI.refresh();
  },

  applyImport(data, from) {
    State.battle = null;
    State.league = null;
    State.busy = false;
    State.save = data;
    Save.write();
    UI.els.foeSpot.hidden = true;
    UI.els.foeInfo.hidden = true;
    UI.applySettings();
    Sfx.levelUp();
    this.enterWorld(`¡Partida importada! ${Mon.name(Team.lead())} está listo.`);
    if (from && from < SAVE_VERSION) this.showUpdateNews(from);
  }
};

/* ---------- Arranque ---------- */
document.addEventListener('DOMContentLoaded', () => Game.init());
