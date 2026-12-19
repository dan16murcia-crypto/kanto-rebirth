'use strict';
/* =====================================================================
   game.js — Motor de Kanto Rebirth · FASE 3
   ---------------------------------------------------------------------
   Módulos (en este orden):
     1. Utilidades y estado global
     2. Sfx      → sonido retro sintetizado con Web Audio API
     3. Mon      → Pokémon individuales, estadísticas, variantes, estrellas y EXP
     4. Team     → equipo (máx. 6), Caja del PC y Pokédex
     5. Save     → localStorage, migración Fase 1/2 → Fase 3, exportar / importar
     6. Modal    → hoja inferior genérica
     7. UI       → render, animaciones y "game juice"
     8. AI       → elección de movimiento del rival
     9. Battle   → motor de combate por turnos (movimientos, objetos, cambios, entrenadores)
    10. Capture  → fórmula y animación de captura
    11. Items    → uso de objetos (pociones)
    12. Progress → EXP, subida de nivel, movimientos nuevos y evolución
    13. Gym      → gimnasios, medallas y desbloqueos
    14. Rebirth  → Guardería de Renacimiento (Prestigio ★)
    15. Menus    → Mochila, Poké Tienda, Equipo / PC, Mapa, Guardería y Pokédex
    16. Game     → controlador principal
   ===================================================================== */

/* =====================================================================
   1. UTILIDADES Y ESTADO GLOBAL
   ===================================================================== */
const SAVE_KEY = 'pokerpg_kanto_save_v1';   // misma clave desde la Fase 1 → compatibilidad total
const SAVE_VERSION = 3;
const C = DATA.CONFIG;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (pct) => Math.random() * 100 < pct;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Math.floor(n).toLocaleString('es-ES')}₽`;
const pct = (x) => `${Math.round(x * 100)}%`;
const itemSprite = (id) => C.itemSpriteBase + DATA.ITEMS[id].sprite + '.png';

const State = {
  save: null,      // datos persistentes
  battle: null,    // combate en curso (no se guarda)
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

  /* Los navegadores exigen un gesto del usuario para iniciar el audio */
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
  confused()  { this.seq([600, 450, 700, 400], 0.06, { vol: 0.35, type: 'sine' }); },
  charge()    { this.tone(300, 0.35, { to: 900, vol: 0.4, type: 'triangle' }); },
  boom()      { this.noise(0.6, { freq: 900, vol: 1 }); this.tone(90, 0.6, { to: 30, vol: 0.7, type: 'sawtooth' }); },
  faint()     { this.tone(720, 0.6, { to: 60, vol: 0.6 }); },
  encounter() { this.seq([392, 523, 659, 784, 1046], 0.05, { vol: 0.45 }); },
  run()       { this.seq([660, 520, 400], 0.05, { vol: 0.4, type: 'triangle' }); },
  levelUp()   { this.seq([523, 659, 784, 1046, 0, 1046, 1318], 0.08, { vol: 0.5 }); },
  learn()     { this.seq([659, 784, 988, 1318], 0.07, { vol: 0.45 }); },
  heal()      { this.seq([1046, 0, 1046, 0, 1046, 784, 1046, 1318], 0.11, { vol: 0.42 }); },
  potion()    { this.seq([784, 988, 1175, 1568], 0.06, { vol: 0.4, type: 'triangle' }); },
  coin()      { this.seq([988, 1319], 0.065, { vol: 0.42 }); },
  coins()     { this.seq([988, 1319, 0, 1175, 1568, 0, 1319, 1760], 0.05, { vol: 0.35 }); },
  swap()      { this.seq([523, 392], 0.07, { vol: 0.4, type: 'triangle' }); },
  evolveTick(i) { this.tone(380 + i * 22, 0.05, { vol: 0.28 }); },
  evolve() {
    this.seq([523, 523, 523, 659, 784, 0, 659, 784, 1046], 0.11, { vol: 0.5 });
    this.seq([262, 0, 330, 0, 392, 0, 523, 0, 523], 0.11, { vol: 0.25, type: 'triangle' });
  },
  /* --- Variantes --- */
  shiny() {      // cristalino y brillante
    this.seq([1568, 2093, 2637, 3136, 4186], 0.055, { vol: 0.32, type: 'sine', len: 2.4 });
    this.seq([2637, 0, 3136, 0, 3951, 0, 4699], 0.06, { vol: 0.16, type: 'triangle', delay: 0.32, len: 1.8 });
  },
  alpha() {      // grave y amenazante
    this.tone(120, 0.9, { to: 38, vol: 0.7, type: 'sawtooth' });
    this.tone(58, 1.0, { vol: 0.55, type: 'square' });
    this.noise(0.8, { freq: 240, vol: 1 });
  },
  /* --- Captura --- */
  throwBall() { this.tone(300, 0.4, { to: 1200, vol: 0.35, type: 'triangle' }); },
  absorb()    { this.tone(1500, 0.32, { to: 180, vol: 0.4, type: 'sine' }); this.noise(0.15, { freq: 4200, vol: 0.3 }); },
  drop()      { this.tone(180, 0.06, { vol: 0.45 }); this.tone(150, 0.05, { vol: 0.3, delay: 0.12 }); },
  wobble(i) {   // sube de tono en cada meneo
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
  /* --- Gimnasios --- */
  gymIntro() {
    this.seq([196, 0, 196, 233, 262, 0, 294, 0, 330, 349, 392], 0.08, { vol: 0.45, type: 'sawtooth' });
    this.seq([98, 0, 98, 0, 131, 0, 147, 0, 165, 0, 196], 0.08, { vol: 0.3, type: 'square' });
  },
  badge() {
    this.seq([523, 659, 784, 1046, 0, 784, 1046, 1318, 0, 1568], 0.1, { vol: 0.45 });
    this.seq([262, 330, 392, 523, 0, 392, 523, 659, 0, 784], 0.1, { vol: 0.22, type: 'triangle' });
  },
  /* --- Renacimiento --- */
  crack(i) {    // ascendente en cada grieta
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

  /* Curvas de experiencia */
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

  /* Multiplicadores: variante (Shiny +25 %, Alfa +40 %) y estrellas (+20 % por ★) */
  variantMult(m) { return (m.isShiny ? C.shinyStatMult : 1) * (m.isAlpha ? C.alphaStatMult : 1); },
  rebirthMult(m) { return 1 + C.rebirthStatBonus * (m.rebirths || 0); },
  statMult(m) { return this.variantMult(m) * this.rebirthMult(m); },
  expBonusMult(m) { return 1 + C.rebirthExpBonus * (m.rebirths || 0); },

  /* Estadísticas Gen 1: DV (0-15) + Stat Exp, con bonus de variante y estrellas */
  calcStats(m) {
    const base = this.sp(m).base;
    const L = m.level;
    const mult = this.statMult(m);
    const s = {};
    for (const k of this.STAT_KEYS) {
      const evBonus = Math.floor(Math.ceil(Math.sqrt(m.evs[k] || 0)) / 4);
      const core = Math.floor(((base[k] + m.ivs[k]) * 2 + evBonus) * L / 100);
      const raw = k === 'hp' ? core + L + 10 : core + 5;
      s[k] = Math.floor(raw * mult);
    }
    m.stats = s;
    return s;
  },

  /* Los 4 últimos movimientos aprendidos hasta ese nivel */
  movesAt(speciesId, level) {
    const learned = [];
    for (const [lv, id] of DATA.POKEDEX[speciesId].learnset) {
      if (lv <= level && DATA.MOVES[id] && !learned.includes(id)) learned.push(id);
    }
    return learned.slice(-4);
  },

  /* Primera fase evolutiva (Charizard → Charmander) */
  baseSpecies(speciesId) {
    let cur = speciesId;
    for (let guard = 0; guard < 6; guard++) {
      const prev = Object.keys(DATA.POKEDEX).find((k) => DATA.POKEDEX[k].evolvesTo === cur);
      if (!prev) break;
      cur = prev;
    }
    return cur;
  },

  /* Renacimiento: Nv 20 para ★1, +5 por cada estrella ya conseguida */
  rebirthReq(m) { return C.rebirthBaseLevel + C.rebirthLevelStep * (m.rebirths || 0); },
  canRebirth(m) { return m.level >= this.rebirthReq(m); },

  dvsFrom(src) {
    const dv = { atk: clamp(src.atk | 0, 0, 15), def: clamp(src.def | 0, 0, 15), spd: clamp(src.spd | 0, 0, 15), spc: clamp(src.spc | 0, 0, 15) };
    // En Gen 1 el DV de PS se deriva de los demás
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
      inheritedMove: null
    };
    m.exp = this.expFor(m, level);
    this.calcStats(m);
    m.hp = m.stats.hp;
    return m;
  },

  /* Stat Exp de Gen 1: se suman las estadísticas base del rival derrotado */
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
  /* Primer Pokémon en pie del equipo (sale a combatir) */
  lead() { const p = this.party; return p.find((m) => m.hp > 0) || p[0] || null; },
  alive() { return this.party.filter((m) => m.hp > 0); },
  /* Pokémon que se ve en la arena (el activo en combate o el líder fuera de él) */
  displayed() { return State.battle ? State.battle.player.mon : this.lead(); },

  add(m) {
    if (this.party.length < C.partyMax) { this.party.push(m); return 'party'; }
    Mon.healFull(m);
    this.box.push(m);
    return 'box';
  },
  healAll() { this.party.forEach((m) => Mon.healFull(m)); },

  isRepeated(m) {
    return [...this.party, ...this.box].some((o) => o !== m && o.speciesId === m.speciesId);
  },
  releaseValue(m) {
    let v = C.releaseBase + C.releasePerLevel * m.level;
    if (m.isShiny) v *= C.releaseShinyMult;
    if (m.isAlpha) v *= C.releaseAlphaMult;
    return Math.round(v * (1 + 0.5 * (m.rebirths || 0)));
  },
  /* ¿Puede salir del equipo el Pokémon i sin dejarlo vacío o sin nadie en pie? */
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
  dexCounts() {
    const d = State.save.pokedex;
    const ids = Object.keys(DATA.POKEDEX).filter((id) => !DATA.POKEDEX[id].trainerOnly);
    return {
      total: ids.length,
      caught: ids.filter((id) => d.caught[id]).length,
      seen: Object.keys(d.seen).length,
      shiny: Object.keys(d.shiny).length,
      alpha: Object.keys(d.alpha).length
    };
  }
};

/* =====================================================================
   5. SAVE — localStorage, migración y exportar / importar
   ===================================================================== */
const Save = {
  migratedFromV1: false,
  fromVersion: null,     // versión de la partida cargada (para mostrar novedades)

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
      zone: 'route1',
      badges: {},       // medalla → fecha en que se consiguió
      gymWins: {},      // gimnasio → victorias
      settings: settings ? { ...settings } : { speed: 1, muted: false, vibration: true },
      stats: { battles: 0, wins: 0, losses: 0, runs: 0, caught: 0, released: 0, shinySeen: 0, alphaSeen: 0, gymBattles: 0, rebirths: 0 },
      pokedex: { seen: {}, caught: {}, shiny: {}, alpha: {} },
      prestige: { totalRebirths: 0 }
    };
  },

  /* Acepta partidas de la Fase 1 ("player"), Fase 2 y Fase 3 */
  normalize(raw) {
    this.migratedFromV1 = false;
    this.fromVersion = null;
    const base = this.fresh();
    if (!raw || typeof raw !== 'object') return base;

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

    // ---- Equipo y Caja (la Fase 1 tenía un único "player") ----
    let party = Array.isArray(raw.party) ? raw.party : (raw.player ? [raw.player] : []);
    party = party.map((m) => this.normalizeMon(m)).filter(Boolean);
    let box = (Array.isArray(raw.box) ? raw.box : []).map((m) => this.normalizeMon(m)).filter(Boolean);
    if (party.length > C.partyMax) { box = party.slice(C.partyMax).concat(box); party = party.slice(0, C.partyMax); }
    if (!party.length && box.length) party.push(box.shift());
    s.party = party;
    s.box = box;

    // ---- Dinero y Mochila (regalo de bienvenida al venir de la Fase 1) ----
    s.bag = this.freshBag(false);
    if (fromV1) {
      s.money = C.startMoney;
      s.bag.pokeball = C.startBalls;
    } else {
      s.money = Number.isFinite(+raw.money) ? clamp(Math.floor(+raw.money), 0, C.maxMoney) : C.startMoney;
      if (raw.bag && typeof raw.bag === 'object') {
        for (const id of Object.keys(s.bag)) s.bag[id] = clamp(parseInt(raw.bag[id], 10) || 0, 0, 999);
      } else {
        s.bag.pokeball = C.startBalls;
      }
    }

    // ---- Medallas y gimnasios (Fase 3) ----
    s.badges = {};
    if (raw.badges && typeof raw.badges === 'object') {
      for (const id of Object.keys(raw.badges)) if (DATA.BADGES[id] && raw.badges[id]) s.badges[id] = raw.badges[id];
    }
    s.gymWins = {};
    if (raw.gymWins && typeof raw.gymWins === 'object') {
      for (const id of Object.keys(raw.gymWins)) if (DATA.GYMS[id]) s.gymWins[id] = Math.max(0, parseInt(raw.gymWins[id], 10) || 0);
    }

    // ---- Zona actual (si está bloqueada, se vuelve a la Ruta 1) ----
    const z = DATA.ZONES[s.zone];
    if (!z || (z.requires && !s.badges[z.requires])) s.zone = 'route1';

    // ---- Pokédex ----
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
    const lvl = clamp(parseInt(m.level, 10) || C.starterLevel, 1, C.maxLevel);
    const def = Mon.create(m.speciesId, lvl);
    const out = { ...def, ...m, level: lvl };
    out.uid = typeof m.uid === 'string' && m.uid ? m.uid : def.uid;
    out.ivs = { ...def.ivs };
    out.evs = { ...def.evs };
    for (const k of Mon.STAT_KEYS) {
      if (m.ivs && Number.isFinite(+m.ivs[k])) out.ivs[k] = clamp(+m.ivs[k], 0, 15);
      if (m.evs && Number.isFinite(+m.evs[k])) out.evs[k] = clamp(+m.evs[k], 0, 65535);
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
    out.metLevel = clamp(parseInt(m.metLevel, 10) || lvl, 1, C.maxLevel);
    out.caughtBall = DATA.ITEMS[m.caughtBall] ? m.caughtBall : null;
    // Variantes y Renacimiento: siempre presentes
    out.isShiny = !!m.isShiny;
    out.isAlpha = !!m.isAlpha;
    out.rebirths = Math.max(0, parseInt(m.rebirths, 10) || 0);
    out.inheritedMove = DATA.MOVES[m.inheritedMove] && m.inheritedMove !== 'struggle' ? m.inheritedMove : null;
    Mon.calcStats(out);
    const minExp = Mon.expFor(out, lvl);
    const maxExp = lvl < C.maxLevel ? Mon.expFor(out, lvl + 1) - 1 : minExp;
    out.exp = clamp(Number.isFinite(+m.exp) ? +m.exp : minExp, minExp, maxExp);
    out.hp = Number.isFinite(+m.hp) ? clamp(Math.round(+m.hp), 0, out.stats.hp) : out.stats.hp;
    if (!DATA.STATUS[out.status]) { out.status = null; out.statusTurns = 0; }
    out.statusTurns = Math.max(0, parseInt(out.statusTurns, 10) || 0);
    if (out.status === 'slp' && out.statusTurns <= 0) out.statusTurns = 1;
    if (out.hp <= 0) { out.status = null; out.statusTurns = 0; }
    return out;
  },

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const s = this.normalize(raw ? JSON.parse(raw) : null);
      // Nunca empezar con todo el equipo debilitado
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
      localStorage.setItem(SAVE_KEY, JSON.stringify(State.save));
      return true;
    } catch (e) {
      console.warn('No se pudo guardar.', e);
      return false;
    }
  },

  exportCode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify(State.save))));
  },

  importCode(text) {
    const t = String(text || '').trim();
    if (!t) throw new Error('vacío');
    let obj;
    try {
      obj = JSON.parse(decodeURIComponent(escape(atob(t.replace(/\s+/g, '')))));
    } catch (e) {
      obj = JSON.parse(t); // también se acepta JSON plano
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
      'plExpFill', 'idleHint', 'gymCta', 'fxLayer', 'flash', 'logPrev', 'logCur', 'moves', 'btnMain', 'btnBag', 'btnTeam',
      'btnHeal', 'btnShop', 'btnRebirth', 'btnMap', 'btnDex', 'btnSpeed', 'btnMute', 'btnSettings', 'zoneName', 'zoneLevels',
      'medals', 'money', 'starter', 'starterList', 'evo', 'evoImg', 'evoText', 'evoBtn', 'reb', 'rebStage', 'rebText', 'rebBtn'];
    for (const id of ids) this.els[id] = document.getElementById(id);

    // Botones de movimiento (se crean una vez y se actualizan)
    for (let i = 0; i < 4; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'move-btn';
      b.innerHTML = '<span class="mv-name">—</span><span class="mv-meta"><span class="mv-type"></span><span class="mv-pp"></span></span>' +
        '<span class="mv-eff" hidden></span>';
      b.addEventListener('click', () => Game.onMove(i));
      this.els.moves.appendChild(b);
      this.moveBtns.push(b);
    }

    // Si un sprite no carga, se oculta en lugar de mostrar el icono roto
    for (const img of [this.els.foeSprite, this.els.plSprite]) {
      img.addEventListener('error', () => img.classList.add('broken'));
      img.addEventListener('load', () => img.classList.remove('broken'));
    }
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
  sprite(side) { return side === 'player' ? this.els.plSprite : this.els.foeSprite; },
  setSrc(img, url) { if (img.dataset.src !== url) { img.dataset.src = url; img.src = url; } },

  /* Medalla dibujada en SVG */
  medalSvg(badgeId, owned, size = 16) {
    const b = DATA.BADGES[badgeId];
    const fill = owned ? b.color : '#232b3a';
    const line = owned ? '#0b0e14' : '#3a4458';
    const inner = owned ? 'rgba(255,255,255,.75)' : '#2d3647';
    let shape = '';
    if (b.shape === 'octagon') {
      shape = `<polygon points="5,1 11,1 15,5 15,11 11,15 5,15 1,11 1,5" fill="${fill}" stroke="${line}" stroke-width="1.2"/>` +
              `<rect x="5.5" y="5.5" width="5" height="5" fill="${inner}"/>`;
    } else if (b.shape === 'drop') {
      shape = `<path d="M8 1 C11.5 5.5 14 8.4 14 10.6 A6 4.9 0 0 1 2 10.6 C2 8.4 4.5 5.5 8 1 Z" fill="${fill}" stroke="${line}" stroke-width="1.2"/>` +
              `<ellipse cx="6.2" cy="10.2" rx="1.5" ry="2" fill="${inner}"/>`;
    } else {
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const r = i % 2 === 0 ? 7.2 : 4.3;
        const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
        pts.push(`${(8 + Math.cos(a) * r).toFixed(2)},${(8 + Math.sin(a) * r).toFixed(2)}`);
      }
      shape = `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${line}" stroke-width="1"/>` +
              `<circle cx="8" cy="8" r="2.4" fill="${inner}"/>`;
    }
    return `<svg class="medal-svg ${owned ? 'owned' : ''}" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${shape}</svg>`;
  },

  /* Huevo pixel-art con 3 grietas ocultas */
  eggSvg() {
    const W = 16, H = 20, cx = 8, cy = 11;
    let rects = '';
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
        const spot = [[9, 5], [10, 5], [9, 6], [5, 10], [6, 10], [5, 11], [6, 11], [10, 13], [11, 13], [10, 14], [7, 16], [8, 16]];
        if (c !== '#2a2320' && spot.some(([sx, sy]) => sx === x && sy === y)) c = x >= 10 ? '#4f9c42' : '#6cbf5a';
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
    void el.offsetWidth; // reinicia la animación CSS
    el.classList.add(cls);
    await wait(ms);
    el.classList.remove(cls);
  },

  /* Animación con Web Animations API, escalada por la velocidad */
  async tween(el, frames, ms, easing = 'ease-out') {
    const last = frames[frames.length - 1];
    const apply = () => { for (const k of Object.keys(last)) if (k !== 'offset') el.style[k] = last[k]; };
    if (typeof el.animate !== 'function') { apply(); await wait(ms); return; }
    const a = el.animate(frames, { duration: Math.max(1, ms / speed()), easing, fill: 'forwards' });
    try { await a.finished; } catch (e) { /* cancelada */ }
    apply();
    a.cancel();
  },

  /* Posición de un sprite relativa a la arena */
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
    if (!State.battle) this.setArenaTheme(z.theme);
    this.els.zoneName.textContent = z.name;
    this.els.zoneLevels.textContent = z.levels;
    this.renderMedals();
    this.renderGymCta();
  },

  renderMedals() {
    this.els.medals.innerHTML = Object.keys(DATA.BADGES)
      .map((id) => this.medalSvg(id, !!State.save.badges[id], 13)).join('');
    this.els.medals.title = Object.keys(DATA.BADGES)
      .map((id) => `${DATA.BADGES[id].name}: ${State.save.badges[id] ? 'conseguida' : 'pendiente'}`).join(' · ');
  },

  /* Botón para retar al Líder de la zona actual */
  renderGymCta() {
    const z = DATA.ZONES[State.save.zone];
    const btn = this.els.gymCta;
    if (!z.gym) { btn.hidden = true; return; }
    const g = DATA.GYMS[z.gym];
    const unlocked = Gym.unlocked(z.gym);
    const won = !!State.save.badges[g.badge];
    btn.hidden = false;
    btn.disabled = !unlocked || State.busy || !!State.battle;
    btn.classList.toggle('won', won);
    btn.innerHTML = unlocked
      ? `${this.medalSvg(g.badge, won, 16)}<span>${won ? 'Revancha con' : 'Retar a'} ${esc(g.leader)}</span>`
      : `🔒 <span>${esc(g.leader)} · requiere ${esc(DATA.BADGES[g.requires].name)}</span>`;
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
    if (m.level >= C.maxLevel) return 1;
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

  /* Tamaño mayor y aura para Alfa, destello para Shiny, halo dorado con estrellas */
  applyVariantLook(side, m) {
    const img = this.sprite(side);
    const wrap = img.parentElement;
    img.classList.toggle('alpha', !!m.isAlpha);
    wrap.classList.toggle('alpha-aura', !!m.isAlpha);
    wrap.classList.toggle('shiny-glint', !!m.isShiny);
    wrap.classList.toggle('starred', (m.rebirths || 0) > 0 && !m.isAlpha);
  },

  renderPlayer(opts = {}) {
    const m = Team.displayed();
    if (!m) return;
    const sp = Mon.sp(m);
    this.els.plName.textContent = Mon.name(m);
    this.els.plLv.textContent = 'Nv' + m.level;
    this.els.plStars.textContent = '★' + m.rebirths;
    this.els.plStars.classList.toggle('has', m.rebirths > 0);
    this.els.plTypes.innerHTML = sp.types.map((t) => this.typeBadge(t)).join('') + this.variantBadges(m);
    this.renderStatus(this.els.plStatus, m.status);
    this.setHp('player', m.hp, m.stats.hp);
    if (!opts.keepExp) this.setExp(this.expFrac(m));
    this.setSrc(this.els.plSprite, Mon.sprite(m, true));
    this.applyVariantLook('player', m);
  },

  renderFoe() {
    const B = State.battle;
    if (!B) return;
    const m = B.foe.mon;
    const sp = Mon.sp(m);
    this.els.foeName.textContent = Mon.name(m);
    this.els.foeLv.textContent = 'Nv' + m.level;
    this.els.foeTypes.innerHTML = sp.types.map((t) => this.typeBadge(t)).join('') + this.variantBadges(m);
    this.renderStatus(this.els.foeStatus, m.status);
    this.setHp('foe', m.hp, m.stats.hp);
    this.setSrc(this.els.foeSprite, Mon.sprite(m, false));
    this.applyVariantLook('foe', m);
    // Pokémon restantes del Líder
    const team = this.els.foeTeam;
    if (B.trainer) {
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
    const allOut = m.moves.length > 0 && m.moves.every((s) => s.pp <= 0);
    this.els.moves.classList.toggle('idle', !inBattle);

    // Tipos del rival actual (solo con combate activo)
    const foeTypes = inBattle ? Mon.sp(B.foe.mon).types : null;

    this.moveBtns.forEach((btn, i) => {
      const slot = m.moves[i];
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
      let ppText = `${slot.pp}/${mv.pp}`;
      if (allOut && inBattle && i === 0) { mv = DATA.MOVES.struggle; ppText = '∞'; }
      const color = DATA.TYPES[mv.type].color;
      btn.style.setProperty('--tc', color);
      btn.style.setProperty('--tt', textOn(color));
      btn.classList.toggle('inherited', slot.id === m.inheritedMove);
      name.textContent = mv.name;
      type.textContent = DATA.TYPES[mv.type].name;
      pp.textContent = 'PP ' + ppText;
      pp.classList.toggle('out', slot.pp <= 0 && !(allOut && i === 0));
      pp.classList.toggle('low', slot.pp > 0 && slot.pp <= Math.ceil(mv.pp / 4));
      btn.disabled = !inBattle || State.busy || (allOut ? i !== 0 : slot.pp <= 0);

      // Indicador de efectividad: solo movimientos ofensivos y con rival en pantalla
      if (foeTypes && mv.power > 0) this.setEffBadge(btn, effEl, Battle.typeEff(mv.type, foeTypes));
    });
  },

  /* Etiqueta x4 / x2 / x0.5 / x0.25 / x0 (x1 y null = sin etiqueta) */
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
    const trainerBattle = inBattle && !!B.trainer;
    const busy = State.busy;
    const has = Team.hasTeam();
    const main = this.els.btnMain;
    main.textContent = trainerBattle ? '🏟 SIN HUIDA' : (inBattle ? '🏃 HUIR' : '⚔ BUSCAR');
    main.classList.toggle('run', inBattle);
    main.classList.toggle('pulse', !inBattle && !busy);
    main.disabled = busy || !has || trainerBattle;
    this.els.btnBag.disabled = busy || !has;
    this.els.btnTeam.disabled = busy || !has;
    $('span', this.els.btnTeam).textContent = inBattle ? 'CAMBIAR' : 'EQUIPO';
    for (const b of [this.els.btnHeal, this.els.btnShop, this.els.btnRebirth, this.els.btnMap, this.els.btnDex]) {
      b.disabled = busy || inBattle || !has;
    }
    this.els.btnRebirth.classList.toggle('ready', has && !inBattle && [...State.save.party, ...State.save.box].some((m) => Mon.canRebirth(m)));
    this.els.btnSettings.disabled = busy;
    this.renderGymCta();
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
  /* Si un mensaje no cabe en la caja, reduce la letra hasta que quepa entero */
  fitLog() {
    const cur = this.els.logCur, box = this.els.logCur.parentElement;
    cur.style.fontSize = '';
    cur.style.lineHeight = '';
    const cs = getComputedStyle(box);
    const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let size = parseFloat(getComputedStyle(cur).fontSize);
    while (cur.scrollHeight > avail + 1 && size > 11) {
      size -= 1;
      cur.style.fontSize = size + 'px';
      cur.style.lineHeight = Math.round(size * 1.3) + 'px';
    }
  },
  async say(text, hold) {
    this.setLog(text);
    await wait(hold !== undefined ? hold : 430 + Math.min(text.length * 13, 520));
  },
  note(text) {
    this.setLog(text);
  },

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

  /* Destellos de Shiny alrededor del sprite */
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
          s.style.fontSize = rand(12, 24) + 'px';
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
    this.renderPlayer();   // siempre muestra al Pokémon que sale a combatir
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
    this.els.foeTeam.hidden = true;
    this.els.foeSprite.classList.remove('fainted', 'absorbed', 'breakout');
    $$('.ball-fx, .gym-banner', this.els.arena).forEach((b) => b.remove());
    this.els.idleHint.hidden = false;
    this.applyZone();
    const pl = this.els.plSprite;
    const needEnter = pl.classList.contains('fainted') || pl.classList.contains('withdrawn');
    this.renderPlayer();
    this.refresh();
    if (needEnter) await this.playerEnter();
  },

  /* Cartel de presentación del Líder */
  async gymBanner(g) {
    const el = document.createElement('div');
    el.className = 'gym-banner';
    el.style.setProperty('--gc', DATA.TYPES[g.type].color);
    el.innerHTML =
      `<div class="gb-medal">${this.medalSvg(g.badge, true, 40)}</div>` +
      '<div class="gb-text">' +
        `<span class="gb-kicker">LÍDER DE GIMNASIO · ${esc(g.city.toUpperCase())}</span>` +
        `<b>${esc(g.leader.toUpperCase())}</b>` +
        `<span class="gb-type">Especialista en tipo ${esc(DATA.TYPES[g.type].name)}</span>` +
      '</div>';
    this.els.arena.appendChild(el);
    const k = Math.min(speed(), 2);   // el cartel nunca pasa demasiado rápido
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
      `<span class="mc-stats">POT ${pow} · PRE ${acc}<br>PP ${mv.pp}</span></div>`;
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
    btn.hidden = false;
    await new Promise((resolve) => {
      btn.onclick = () => { Sfx.menu(); btn.onclick = null; resolve(); };
    });
    ov.classList.remove('show');
  },

  /* ---------- Secuencia de renacimiento: luz → huevo → grietas → eclosión ---------- */
  async rebirthAnim(o) {
    const ov = this.els.reb, stage = this.els.rebStage, txt = this.els.rebText, btn = this.els.rebBtn;
    const k = Math.min(speed(), 2);
    const pre = new Image();
    pre.src = o.toUrl;
    btn.hidden = true;
    ov.classList.remove('hatched', 'flash');
    stage.innerHTML = `<img class="reb-mon" src="${o.fromUrl}" alt="" draggable="false">`;
    ov.classList.add('show');
    txt.textContent = `${o.oldName} se está envolviendo en luz...`;
    Sfx.charge();
    await sleep(1000 / k);

    // 1) Luz
    $('.reb-mon', stage).classList.add('glow-white');
    Sfx.absorb();
    buzz(40);
    await sleep(1100 / k);

    // 2) Huevo
    ov.classList.add('flash');
    await sleep(160);
    stage.innerHTML = `<div class="reb-egg">${this.eggSvg()}</div>`;
    await sleep(240);
    ov.classList.remove('flash');
    txt.textContent = '¡Se ha convertido en un Huevo!';
    Sfx.drop();
    await sleep(900 / k);

    // 3) Meneos y grietas
    const egg = $('.reb-egg', stage);
    const lines = ['...', '¡El Huevo se está moviendo!', '¡Está a punto de eclosionar!'];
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

    // 4) Eclosión
    egg.classList.remove('wobble');
    egg.classList.add('shiver');
    await sleep(650 / k);
    Sfx.hatch();
    buzz([60, 40, 60, 40, 240]);
    ov.classList.add('flash');
    await sleep(180);
    stage.innerHTML = `<img class="reb-mon born" src="${o.toUrl}" alt="" draggable="false">`;
    ov.classList.add('hatched');
    const r = stage.getBoundingClientRect();
    const orr = ov.getBoundingClientRect();
    const cx = r.left - orr.left + r.width / 2, cy = r.top - orr.top + r.height / 2;
    this.burstAt(cx, cy, '#ffd84a', 24, true, ov);
    setTimeout(() => this.burstAt(cx, cy, '#fff6c0', 16, true, ov), 260);
    await sleep(300);
    ov.classList.remove('flash');

    const stars = '★'.repeat(Math.min(o.stars, 5)) + (o.stars > 5 ? `×${o.stars}` : '');
    txt.innerHTML =
      `<span class="reb-title">¡${esc(o.newName)} ha renacido! <b class="reb-stars">${stars}</b></span>` +
      `<span class="reb-line">+${pct(C.rebirthStatBonus * o.stars)} estadísticas · +${pct(C.rebirthExpBonus * o.stars)} EXP</span>` +
      `<span class="reb-line">Conserva <b>${esc(o.moveName)}</b> desde el Nv ${C.rebirthLevel}</span>`;
    if (o.becameShiny) {
      await sleep(700);
      Sfx.shiny();
      buzz([20, 40, 20, 40, 20, 40, 120]);
      stage.classList.add('shiny-awake');
      txt.innerHTML += '<span class="reb-shiny">✦ ¡¡HA DESPERTADO COMO SHINY!! ✦</span>';
    }
    btn.hidden = false;
    await new Promise((resolve) => {
      btn.onclick = () => { Sfx.menu(); btn.onclick = null; resolve(); };
    });
    ov.classList.remove('show', 'hatched');
    stage.classList.remove('shiny-awake');
  }
};

/* =====================================================================
   8. AI — elección de movimiento del rival
   ===================================================================== */
const AI = {
  choose(self, target) {
    if (self.charging) return self.charging;
    const usable = self.mon.moves.filter((s) => s.pp > 0);
    if (!usable.length) return 'struggle';
    const tTypes = Mon.sp(target.mon).types;
    const hpRatio = self.mon.hp / self.mon.stats.hp;
    const pick = pickWeighted(usable, (s) => {
      const mv = DATA.MOVES[s.id];
      const e = mv.effect || {};
      if (Battle.isDamaging(mv)) {
        const eff = mv.levelDamage ? 1 : Battle.typeEff(mv.type, tTypes);
        if (mv.selfKO) return hpRatio < 0.3 ? 40 : 4;
        return eff === 0 ? 1 : 30 + (mv.power || 40) * eff * 0.5;
      }
      if (e.kind === 'status' && target.mon.status) return 2;
      if (e.kind === 'confuse' && target.confused > 0) return 2;
      if (e.kind === 'stat') {
        const who = e.target === 'self' ? self : target;
        const next = who.stages[e.stat] + e.stages;
        if (next > 6 || next < -6) return 2;
      }
      if (e.kind === 'seed' && target.seeded) return 2;
      if (e.kind === 'focus' && self.focus) return 2;
      if (e.kind === 'heal' || e.kind === 'rest') return hpRatio < 0.5 ? 45 : 2;
      return 22;
    });
    return pick.id;
  }
};

/* =====================================================================
   9. BATTLE — motor de combate por turnos (reglas Gen 1)
   ===================================================================== */
const Battle = {
  fighter(mon, side) {
    return {
      mon, side,
      stages: { atk: 0, def: 0, spd: 0, spc: 0, acc: 0, eva: 0 },
      seeded: false,
      charging: null,
      flinch: false,
      focus: false,
      confused: 0
    };
  },

  who(f) {
    if (f.side !== 'foe') return Mon.name(f.mon);
    return State.battle && State.battle.trainer ? `${Mon.name(f.mon)} enemigo` : `${Mon.name(f.mon)} salvaje`;
  },

  isDamaging(mv) {
    return mv.power > 0 || !!mv.fixedDamage || !!mv.levelDamage || !!(mv.effect && mv.effect.kind === 'halfHp');
  },
  powerLabel(mv) {
    if (mv.power > 0) return mv.hits ? `${mv.power}×${Array.isArray(mv.hits) ? mv.hits.join('-') : mv.hits}` : mv.power;
    if (mv.fixedDamage) return `=${mv.fixedDamage}`;
    if (mv.levelDamage) return '=Nv';
    if (mv.effect && mv.effect.kind === 'halfHp') return '½';
    return '—';
  },

  typeEff(moveType, defTypes) {
    const row = DATA.TYPE_CHART[moveType] || {};
    return defTypes.reduce((acc, t) => acc * (row[t] !== undefined ? row[t] : 1), 1);
  },

  stageMult(s) { return s >= 0 ? (2 + s) / 2 : 2 / (2 - s); },
  accMult(s) { return s >= 0 ? (3 + s) / 3 : 3 / (3 - s); },

  stat(f, key) { return clamp(Math.floor(f.mon.stats[key] * this.stageMult(f.stages[key])), 1, 999); },
  speedOf(f) {
    let s = this.stat(f, 'spd');
    if (f.mon.status === 'par') s = Math.floor(s / 4);
    return Math.max(1, s);
  },

  /* Fórmula de daño de 1ª Generación */
  calcDamage(att, def, mv) {
    const defTypes = Mon.sp(def.mon).types;
    const eff = this.typeEff(mv.type, defTypes);
    if (eff === 0) return { dmg: 0, eff, crit: false };

    // Crítico basado en la Velocidad base (Gen 1)
    let critT = Math.floor(Mon.sp(att.mon).base.spd / 2);
    if (mv.highCrit) critT *= 8;
    if (att.focus) critT *= 4;
    critT = Math.min(255, critT);
    const crit = Math.random() * 256 < critT;

    const special = DATA.SPECIAL_TYPES.includes(mv.type);
    const aKey = special ? 'spc' : 'atk';
    const dKey = special ? 'spc' : 'def';
    let A, D;
    if (crit) {
      // Los críticos ignoran cambios de nivel y quemaduras
      A = att.mon.stats[aKey];
      D = def.mon.stats[dKey];
    } else {
      A = this.stat(att, aKey);
      D = this.stat(def, dKey);
      if (!special && att.mon.status === 'brn') A = Math.floor(A / 2);
    }
    const L = crit ? att.mon.level * 2 : att.mon.level;
    let dmg = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * mv.power * A / Math.max(1, D)) / 50) + 2;
    if (Mon.sp(att.mon).types.includes(mv.type)) dmg = Math.floor(dmg * 1.5); // STAB
    dmg = Math.floor(dmg * eff);
    dmg = Math.floor(dmg * rand(217, 255) / 255);
    return { dmg: Math.max(1, dmg), eff, crit };
  },

  /* Golpe a sí mismo por confusión: 40 de potencia, sin tipo */
  confusionDamage(f) {
    const A = this.stat(f, 'atk'), D = this.stat(f, 'def');
    const L = f.mon.level;
    const d = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * 40 * A / Math.max(1, D)) / 50) + 2;
    return Math.max(1, Math.floor(d * rand(217, 255) / 255));
  },

  /* Nº de golpes: Gen 1 → 2 o 3 (37,5 % cada uno), 4 o 5 (12,5 % cada uno) */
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
    const slot = f.mon.moves.find((s) => s.id === moveId);
    if (slot && slot.pp > 0) slot.pp--;
    if (f.side === 'player') UI.renderMoves();
  },

  /* Objetos y cambios van antes que cualquier movimiento */
  rank(a) { return a.kind === 'move' ? (DATA.MOVES[a.id].priority || 0) : 10; },
  compare(a, b) {
    const pa = this.rank(a), pb = this.rank(b);
    if (pa !== pb) return pb - pa;
    const sa = this.speedOf(a.f), sb = this.speedOf(b.f);
    if (sa !== sb) return sb - sa;
    return Math.random() < 0.5 ? -1 : 1;
  },

  /* Un turno completo.
     pAct: { kind:'move', id } | { kind:'item', item, target } | { kind:'switch', idx } | null (huida fallida) */
  async turn(pAct) {
    const B = State.battle;
    if (!B || B.over) return;
    B.turn++;
    const acts = [];
    if (pAct) acts.push({ ...pAct, f: B.player });
    acts.push({ kind: 'move', id: AI.choose(B.foe, B.player), f: B.foe });
    if (acts.length === 2) acts.sort((a, b) => this.compare(a, b));

    for (const a of acts) {
      if (B.over) return;
      if (a.f.mon.hp <= 0) continue;
      if (a.f.side === 'player' && a.f !== B.player) continue; // el que iba a actuar ya no está
      if (a.f.side === 'foe' && a.f !== B.foe) continue;
      const target = a.f.side === 'player' ? B.foe : B.player;
      if (a.kind === 'move') await this.execute(a.f, target, a.id);
      else if (a.kind === 'item') await this.useItem(a);
      else if (a.kind === 'switch') await this.switchTo(a.idx, false);
      if (B.over) return;
      if (await this.checkFaint(B)) return;
    }

    // Daño residual al final del turno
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

  async useItem(a) {
    const it = DATA.ITEMS[a.item];
    if (!it) return;
    if (it.kind === 'ball') await Capture.throwBall(a.item);
    else if (it.kind === 'potion') await Items.usePotion(a.item, a.target);
  },

  /* Cambiar de Pokémon (forced = tras debilitarse, sin retirar al anterior) */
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

    // 3) Precisión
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

    // 4) Resolución
    if (this.isDamaging(mv)) await this.damageMove(user, target, mv);
    else await this.statusMove(user, target, mv);
  },

  async damageMove(user, target, mv) {
    const B = State.battle;
    const tTypes = Mon.sp(target.mon).types;
    const tN = this.who(target), uN = this.who(user);
    const e = mv.effect || null;
    let dmg, eff, crit = false, fixed = false;

    if (e && e.kind === 'halfHp') {
      eff = this.typeEff(mv.type, tTypes) === 0 ? 0 : 1;
      dmg = Math.max(1, Math.floor(target.mon.hp / 2));
      fixed = true;
    } else if (mv.fixedDamage) {
      eff = this.typeEff(mv.type, tTypes) === 0 ? 0 : 1;
      dmg = mv.fixedDamage;
      fixed = true;
    } else if (mv.levelDamage) {
      eff = 1;                       // Gen 1: Mov. Sísmico / Tinieblas ignoran los tipos
      dmg = user.mon.level;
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
    await UI.attackAnim(user.side);

    const hits = this.rollHits(mv);
    const big = crit || (!fixed && eff > 1) || !!mv.selfKO;
    let total = 0, landed = 0;
    for (let h = 0; h < hits && target.mon.hp > 0; h++) {
      const old = target.mon.hp;
      const d = Math.min(dmg, old);
      target.mon.hp = old - d;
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
        if (crit) UI.floatText(target.side, '¡CRÍTICO!', 'tag', -30);
        else if (!fixed && eff > 1) UI.floatText(target.side, '¡EFICAZ!', 'tag', -30);
      } else {
        Sfx.hit();
      }
      UI.burst(target.side, DATA.TYPES[mv.type].color, big ? 16 : 8);
      UI.floatText(target.side, `-${d}`, big && h === 0 ? 'big' : '');
      await Promise.all([UI.hitAnim(target.side), UI.tweenHp(target.side, old, target.mon.hp)]);
    }

    if (hits > 1) await UI.say(`¡Ha golpeado ${landed} ${landed === 1 ? 'vez' : 'veces'}!`, 520);
    if (crit) await UI.say('¡Un golpe crítico!', 520);
    if (!fixed && eff > 1) await UI.say('¡Es muy eficaz!', 520);
    else if (!fixed && eff < 1) await UI.say('No es muy eficaz...', 520);

    // Drenaje (Absorber, Chupavidas)
    if (mv.drain && user.mon.hp > 0) {
      const heal = Math.min(user.mon.stats.hp - user.mon.hp, Math.max(1, Math.floor(total * mv.drain)));
      if (heal > 0) {
        const o = user.mon.hp;
        user.mon.hp += heal;
        UI.floatText(user.side, `+${heal}`, 'heal');
        await UI.tweenHp(user.side, o, user.mon.hp);
      }
      await UI.say(`¡${tN} ha perdido energía!`);
    }

    // Día de Pago
    if (e && e.kind === 'payday' && user.side === 'player' && B) {
      B.payday = (B.payday || 0) + user.mon.level * C.paydayPerLevel;
      Sfx.coins();
      UI.floatText(target.side, '₽ ₽ ₽', 'money', -20);
      await UI.say('¡Han caído monedas por todas partes!');
    }

    // Efectos secundarios (solo si el objetivo sigue en pie)
    if (e && target.mon.hp > 0) {
      if (e.kind === 'status' && chance(e.chance !== undefined ? e.chance : 100)) {
        // Gen 1: un efecto secundario no afecta a Pokémon del mismo tipo que el ataque
        if (!tTypes.includes(mv.type)) await this.applyStatus(target, e.status, false);
      } else if (e.kind === 'flinch' && chance(e.chance)) {
        target.flinch = true;
      } else if (e.kind === 'stat' && chance(e.chance !== undefined ? e.chance : 100)) {
        await this.changeStat(e.target === 'self' ? user : target, e.stat, e.stages, false);
      } else if (e.kind === 'confuse' && chance(e.chance !== undefined ? e.chance : 100)) {
        await this.confuse(target, false);
      }
    }

    // Retroceso (Forcejeo, Derribo, Doble Filo, Sumisión)
    if (mv.recoil && user.mon.hp > 0 && !mv.selfKO) {
      const rec = Math.min(user.mon.hp, Math.max(1, Math.floor(total * mv.recoil)));
      const o = user.mon.hp;
      user.mon.hp -= rec;
      UI.floatText(user.side, `-${rec}`, 'dot');
      await Promise.all([UI.hitAnim(user.side), UI.tweenHp(user.side, o, user.mon.hp)]);
      await UI.say(`¡${uN} se ha herido por el retroceso!`);
    }

    // Autodestrucción / Explosión
    if (mv.selfKO) await this.selfKO(user);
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
    const tTypes = Mon.sp(target.mon).types;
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

      case 'heal': {
        const m = user.mon;
        if (m.hp >= m.stats.hp) { await UI.say('¡Pero falló!'); break; }
        const heal = Math.min(m.stats.hp - m.hp, Math.max(1, Math.floor(m.stats.hp * e.ratio)));
        const o = m.hp;
        m.hp += heal;
        Sfx.potion();
        UI.floatText(user.side, `+${heal}`, 'heal');
        await UI.tweenHp(user.side, o, m.hp);
        await UI.say(`¡${uN} ha recuperado salud!`);
        break;
      }

      case 'rest': {
        const m = user.mon;
        if (m.hp >= m.stats.hp) { await UI.say('¡Pero falló!'); break; }
        const o = m.hp;
        m.hp = m.stats.hp;
        m.status = 'slp';
        m.statusTurns = 2;
        Sfx.potion();
        UI.floatText(user.side, `+${m.hp - o}`, 'heal');
        await UI.tweenHp(user.side, o, m.hp);
        UI.renderInfo(user.side);
        await UI.say(`¡${uN} se ha echado a dormir y ha recuperado toda su salud!`);
        break;
      }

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
    const types = Mon.sp(target.mon).types;
    const info = DATA.STATUS[st];
    if (target.mon.status) {
      if (primary) await UI.say(target.mon.status === st ? `¡${tN} ya está ${info.adj}!` : '¡Pero falló!');
      return false;
    }
    if ((st === 'psn' && types.includes('poison')) || (st === 'brn' && types.includes('fire'))) {
      if (primary) await UI.say(`No afecta a ${tN}...`);
      return false;
    }
    target.mon.status = st;
    target.mon.statusTurns = st === 'slp' ? rand(1, 7) : 0;
    if (st === 'slp') target.charging = null;
    Sfx.status();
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
      const d = Math.max(1, Math.floor(m.stats.hp / 16));
      await this.directDamage(f, d);
      await UI.say(m.status === 'psn' ? `¡${n} sufre por el veneno!` : `¡${n} se resiente de la quemadura!`);
      if (m.hp <= 0) return;
    }

    if (f.seeded && other.mon.hp > 0) {
      const d = Math.min(m.hp, Math.max(1, Math.floor(m.stats.hp / 16)));
      await this.directDamage(f, d);
      const heal = Math.min(d, other.mon.stats.hp - other.mon.hp);
      if (heal > 0) {
        const o = other.mon.hp;
        other.mon.hp += heal;
        UI.floatText(other.side, `+${heal}`, 'heal');
        await UI.tweenHp(other.side, o, other.mon.hp);
      }
      await UI.say(`¡Drenadoras ha restado salud a ${n}!`);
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

  async onFoeFaint(B) {
    const foe = B.foe.mon;
    const trainer = B.trainer;
    if (!trainer) B.over = true;
    Sfx.faint();
    await UI.faint('foe');
    await UI.say(`¡${this.who(B.foe)} se ha debilitado!`);
    if (trainer) UI.renderFoe();

    // EXP repartida entre los participantes que siguen en pie (como en Gen 1)
    const sp = Mon.sp(foe);
    let total = Math.max(1, Math.floor(sp.baseExp * foe.level / 7));
    if (trainer) total = Math.floor(total * C.trainerExpMult);
    if (foe.isAlpha) total = Math.floor(total * C.alphaExpMult);
    const gainers = State.save.party.filter((m) => m.hp > 0 && B.participants.has(m.uid));
    const each = gainers.length ? Math.max(1, Math.floor(total / gainers.length)) : 0;
    for (const m of gainers) {
      Mon.addStatExp(m, foe.speciesId);
      const gain = Math.max(1, Math.floor(each * Mon.expBonusMult(m)));
      const bonus = m.rebirths > 0 ? ` (★ +${pct(C.rebirthExpBonus * m.rebirths)})` : '';
      await UI.say(`¡${Mon.name(m)} ha ganado ${gain} puntos de experiencia!${bonus}`);
      await Progress.gainExp(m, gain, m === B.player.mon);
    }

    // Entrenador: saca al siguiente Pokémon
    if (trainer) {
      trainer.idx++;
      if (trainer.idx < trainer.team.length) {
        const g = DATA.GYMS[trainer.gymId];
        const next = trainer.team[trainer.idx];
        await UI.say(`¡El Líder ${g.leader} va a sacar a ${Mon.name(next)}!`);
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
      await Gym.victory(B);
      await this.end('win');
      return;
    }

    // Pokédólares (x2 por Shiny, x2 por Alfa)
    State.save.stats.wins++;
    const mult = (foe.isShiny ? C.variantMoneyMult : 1) * (foe.isAlpha ? C.variantMoneyMult : 1);
    const reward = Math.round((C.moneyBase + foe.level * C.moneyPerLevel) * mult);
    State.save.money = Math.min(C.maxMoney, State.save.money + reward);
    Sfx.coin();
    UI.renderMoney();
    UI.floatText('player', `+${money(reward)}`, 'money', -10);
    await UI.say(mult > 1 ? `¡Has conseguido ${money(reward)}! (¡bonus x${mult} por variante!)` : `¡Has conseguido ${money(reward)}!`);

    await this.end('win');
  },

  async onPlayerFaint(B) {
    Sfx.faint();
    buzz([80, 60, 80]);
    await UI.faint('player');
    await UI.say(`¡${Mon.name(B.player.mon)} se ha debilitado!`);
    B.player.mon.status = null;
    B.player.mon.statusTurns = 0;

    // ¿Quedan Pokémon en pie? → elegir el siguiente
    if (Team.alive().length > 0) {
      const idx = await Menus.openTeam('forced');
      await this.switchTo(idx, true);
      return;
    }
    B.over = true;
    State.save.stats.losses++;
    if (B.trainer) await UI.say(`Has perdido contra el Líder ${DATA.GYMS[B.trainer.gymId].leader}...`);
    await this.end('lose');
  },

  async end(result) {
    const B = State.battle;
    if (B) B.over = true;
    State.battle = null;

    // Monedas de Día de Pago
    if (B && B.payday > 0 && result !== 'lose') {
      State.save.money = Math.min(C.maxMoney, State.save.money + B.payday);
      Sfx.coins();
      UI.renderMoney();
      await UI.say(`¡Has recogido ${money(B.payday)} del suelo!`);
    }

    if (Team.alive().length === 0) {
      await UI.say('¡No te quedan Pokémon en condiciones de combatir!');
      await UI.say('Corres a toda prisa al Centro Pokémon...');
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
  /* Probabilidad final (0-1): menos PS y estados alterados = más fácil */
  probability(mon, ballRatio) {
    const max = mon.stats.hp;
    const hp = Math.max(1, mon.hp);
    const rate = Mon.sp(mon).catchRate;
    let a = ((3 * max - 2 * hp) * rate * ballRatio) / (3 * max);
    const bonus = C.catchStatusBonus[mon.status];
    if (bonus) a *= bonus;
    return clamp(a / 255, 0, 1);
  },

  /* 4 comprobaciones: las 3 primeras son los meneos visibles, la 4ª el "clic" final */
  roll(p) {
    const s = Math.pow(p, 1 / 4);
    let shakes = 0;
    while (shakes < 3 && Math.random() < s) shakes++;
    const caught = shakes === 3 && Math.random() < s;
    return { shakes, caught };
  },

  async throwBall(ballId) {
    const B = State.battle;
    const it = DATA.ITEMS[ballId];
    const foe = B.foe.mon;
    State.save.bag[ballId] = Math.max(0, (State.save.bag[ballId] || 0) - 1);

    await UI.say(`¡Has lanzado una ${it.name}!`, 320);

    // 1) Vuelo en parábola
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

    // 2) Absorción
    Sfx.absorb();
    UI.burstAt(ex, ey, '#ffffff', 10);
    const foeImg = UI.els.foeSprite;
    foeImg.classList.remove('breakout');
    foeImg.classList.add('absorbed');
    await UI.tween(ball, [
      { transform: UI.ballT(ex, ey, 0) },
      { transform: UI.ballT(ex, ey - 14, -30, 1.15), offset: 0.5 },
      { transform: UI.ballT(ex, ey, 0) }
    ], 420);

    // 3) Caída al suelo con rebote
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

    // 4) Meneos con pausa dramática
    const p = this.probability(foe, it.ratio);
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
      // 5a) ¡Capturado!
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
      B.over = true;
      await Battle.end('caught');
    } else {
      // 5b) Se escapa
      Sfx.breakout();
      buzz(80);
      UI.burstAt(ex, gy - 10, '#ffffff', 12);
      ball.remove();
      foeImg.classList.remove('absorbed');
      void foeImg.offsetWidth;
      foeImg.classList.add('breakout');
      await UI.say(DATA.CATCH_FAIL_TEXT[shakes] || DATA.CATCH_FAIL_TEXT[0]);
      foeImg.classList.remove('breakout');
    }
  },

  async store(foe, ballId) {
    const mon = foe;
    mon.caughtBall = ballId;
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
   11. ITEMS — uso de pociones (en combate o fuera de él)
   ===================================================================== */
const Items = {
  async usePotion(itemId, idx) {
    const it = DATA.ITEMS[itemId];
    const m = State.save.party[idx];
    if (!it || !m || m.hp <= 0 || m.hp >= m.stats.hp || (State.save.bag[itemId] || 0) <= 0) {
      await UI.say('No tendría ningún efecto.');
      return false;
    }
    State.save.bag[itemId]--;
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
  }
};

/* =====================================================================
   12. PROGRESS — EXP, niveles, movimientos y evolución
   ===================================================================== */
const Progress = {
  async gainExp(m, amount, isActive) {
    if (m.level >= C.maxLevel) return;
    m.exp += amount;

    while (m.level < C.maxLevel && m.exp >= Mon.expFor(m, m.level + 1)) {
      if (isActive) await UI.tweenExp(1);
      const old = { ...m.stats };
      m.level++;
      Mon.calcStats(m);
      m.hp = Math.min(m.stats.hp, m.hp + (m.stats.hp - old.hp));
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
    if (m.level >= C.maxLevel) m.exp = Mon.expFor(m, C.maxLevel);
    if (isActive) await UI.tweenExp(UI.expFrac(m));
  },

  async learnAt(m, lvl) {
    for (const [lv, id] of Mon.sp(m).learnset) {
      if (lv !== lvl || !DATA.MOVES[id]) continue;
      if (m.moves.some((s) => s.id === id)) continue;
      await this.learn(m, id);
    }
  },

  async learn(m, id) {
    const mv = DATA.MOVES[id];
    const name = Mon.name(m);
    if (m.moves.length < 4) {
      m.moves.push({ id, pp: mv.pp });
      Sfx.learn();
      UI.renderMoves();
      await UI.say(`¡${name} ha aprendido ${mv.name}!`);
      return;
    }
    await UI.say(`${name} quiere aprender ${mv.name}...`);
    const choice = await Modal.open({
      title: `¿Aprender ${esc(mv.name)}?`,
      html: `<p>${esc(name)} ya conoce 4 movimientos. Elige uno para olvidarlo:</p>${UI.moveCardHtml(id)}` +
            (m.inheritedMove ? '<p class="md-note">🔒 El movimiento heredado por Renacimiento no se puede olvidar.</p>' : ''),
      closable: false,
      buttons: [
        ...m.moves.map((s, i) => {
          const om = DATA.MOVES[s.id];
          const c = DATA.TYPES[om.type].color;
          const pow = Battle.isDamaging(om) ? `POT ${Battle.powerLabel(om)}` : 'Estado';
          const locked = s.id === m.inheritedMove;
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
    } else {
      await UI.say(`${name} no ha aprendido ${mv.name}.`);
    }
  },

  async checkEvolution(m) {
    let sp = Mon.sp(m);
    while (sp.evolvesTo && DATA.POKEDEX[sp.evolvesTo] && sp.evolveLevel && m.level >= sp.evolveLevel && m.hp > 0) {
      const to = sp.evolvesTo;
      await UI.evolution(m, to);
      const oldMax = m.stats.hp;
      m.speciesId = to;
      Mon.calcStats(m);
      m.hp = Math.min(m.stats.hp, m.hp + (m.stats.hp - oldMax));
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
const Gym = {
  unlocked(id) {
    const g = DATA.GYMS[id];
    return !g.requires || !!State.save.badges[g.requires];
  },
  won(id) { return !!State.save.badges[DATA.GYMS[id].badge]; },
  zoneUnlocked(id) {
    const z = DATA.ZONES[id];
    return !z.requires || !!State.save.badges[z.requires];
  },
  reward(id) {
    const g = DATA.GYMS[id];
    return this.won(id) ? Math.round(g.reward * C.gymRematchMoneyMult) : g.reward;
  },

  /* Ficha previa al combate */
  async confirm(id) {
    const g = DATA.GYMS[id];
    const won = this.won(id);
    const team = g.team.map((t) => {
      const sp = DATA.POKEDEX[t.species];
      return `<div class="gym-mon"><img src="${Mon.spriteUrl(t.species)}" alt="" draggable="false"><b>${esc(sp.name)}</b><span>Nv ${t.level}</span></div>`;
    }).join('');
    return Modal.confirm(
      `🏟 GIMNASIO DE ${esc(g.city.toUpperCase())}`,
      `<div class="gym-head" style="--gc:${DATA.TYPES[g.type].color}">${UI.medalSvg(g.badge, true, 44)}` +
        `<div><b>Líder ${esc(g.leader)}</b><small>Tipo ${esc(DATA.TYPES[g.type].name)} · ${esc(DATA.BADGES[g.badge].name)}${won ? ' ✓' : ''}</small></div></div>` +
      `<div class="gym-team">${team}</div>` +
      '<ul class="gym-rules"><li>⛔ No se puede huir ni capturar.</li><li>⚔ El Líder saca a su siguiente Pokémon al vencer al anterior.</li>' +
        `<li>💰 Premio: <b>${money(this.reward(id))}</b>${won ? ' (revancha)' : ` + ${esc(DATA.BADGES[g.badge].name)}`}</li>` +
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
    let lead = Team.lead();
    if (!lead || lead.hp <= 0) { Team.healAll(); lead = Team.lead(); }
    State.busy = true;
    UI.refresh();

    const team = g.team.map((t) => Mon.create(t.species, t.level, { moves: t.moves, dvs: C.trainerDVs, zone: 'gym' }));
    team.forEach((m) => Team.markSeen(m.speciesId));
    State.battle = {
      player: Battle.fighter(lead, 'player'),
      foe: Battle.fighter(team[0], 'foe'),
      participants: new Set([lead.uid]),
      trainer: { gymId: id, team, idx: 0 },
      turn: 0, runs: 0, over: false, payday: 0
    };
    State.save.stats.gymBattles++;

    UI.setArenaTheme('gym-' + g.theme);
    UI.els.idleHint.hidden = true;
    Sfx.gymIntro();
    buzz([40, 60, 40]);
    await UI.gymBanner(g);
    await UI.say(`${g.leader}: «${this.won(id) ? g.rematch : g.intro}»`, 1700);
    UI.enterBattle();
    await UI.foeEnter();
    await UI.say(`¡El Líder ${g.leader} saca a ${Mon.name(team[0])}!`);
    if (lead.isShiny) UI.sparkle('player', 1);
    await UI.say(`¡Adelante, ${Mon.name(lead)}!`, 360);
    State.busy = false;
    UI.refresh();
    UI.note(`¿Qué debería hacer ${Mon.name(lead)}?`);
  },

  async victory(B) {
    const id = B.trainer.gymId;
    const g = DATA.GYMS[id];
    const first = !this.won(id);
    const reward = this.reward(id);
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
    Sfx.badge();
    buzz([40, 40, 40, 40, 300]);
    await Modal.open({
      title: '🏅 ¡NUEVA MEDALLA!',
      closable: false,
      html:
        `<div class="badge-big" style="--gc:${b.color}">${UI.medalSvg(g.badge, true, 112)}</div>` +
        `<p class="badge-name">¡Has conseguido la <b>${esc(b.name)}</b>!</p>` +
        `<div class="unlock-card">🗺 <span>Nueva zona desbloqueada:<b>${esc(DATA.ZONES[g.unlocks].icon)} ${esc(DATA.ZONES[g.unlocks].name)}</b><small>${esc(DATA.ZONES[g.unlocks].levels)}</small></span></div>`,
      buttons: [{ label: '¡Genial!', value: true, cls: 'primary' }]
    });
  }
};

/* =====================================================================
   14. REBIRTH — Guardería de Renacimiento (Prestigio ★)
   ===================================================================== */
const Rebirth = {
  async perform(m, moveId) {
    const baseId = Mon.baseSpecies(m.speciesId);
    const becameShiny = !m.isShiny && chance(C.rebirthShinyChance);
    const oldName = Mon.name(m);
    const newName = m.nickname || DATA.POKEDEX[baseId].name;
    const stars = (m.rebirths || 0) + 1;

    await UI.rebirthAnim({
      fromUrl: Mon.sprite(m, false),
      toUrl: Mon.spriteUrl(baseId, false, m.isShiny || becameShiny),
      oldName, newName, stars, becameShiny,
      moveName: DATA.MOVES[moveId].name
    });

    // Efecto del renacimiento
    m.rebirths = stars;
    m.inheritedMove = moveId;
    m.speciesId = baseId;
    m.level = C.rebirthLevel;
    m.exp = Mon.expFor(m, m.level);
    m.evs = { hp: 0, atk: 0, def: 0, spd: 0, spc: 0 };
    if (becameShiny) m.isShiny = true;
    const natural = Mon.movesAt(baseId, m.level).filter((id) => id !== moveId);
    m.moves = [moveId, ...natural].slice(0, 4).map((id) => ({ id, pp: DATA.MOVES[id].pp }));
    Mon.calcStats(m);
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
   15. MENUS — Mochila, Poké Tienda, Equipo / PC, Mapa, Guardería y Pokédex
   ===================================================================== */
const Menus = {
  /* ---------- Fila de Pokémon reutilizable ---------- */
  monRow(m, i, opts = {}) {
    const p = clamp(m.hp / m.stats.hp, 0, 1);
    const cls = p <= 0.2 ? 'low' : p <= 0.5 ? 'mid' : '';
    return `<button type="button" class="mon-row ${m.hp <= 0 ? 'is-fainted' : ''} ${opts.active ? 'active' : ''}" data-i="${i}" ${opts.src ? `data-src="${opts.src}"` : ''} ${opts.disabled ? 'disabled' : ''}>` +
      `<img src="${Mon.sprite(m, false)}" alt="" class="${m.isAlpha ? 'alpha' : ''}" draggable="false">` +
      '<span class="mr-main">' +
        `<span class="mr-top"><b>${esc(Mon.name(m))}</b>${UI.variantBadges(m)}${m.rebirths > 0 ? `<span class="mr-star">★${m.rebirths}</span>` : ''}<span class="mr-lv">Nv${m.level}</span></span>` +
        `<span class="mr-hp"><span class="mini-track"><span class="mini-fill ${cls}" style="width:${(p * 100).toFixed(1)}%"></span></span>` +
        `<span class="mr-hptxt">${m.hp}/${m.stats.hp}</span>${UI.statusBadge(m)}</span>` +
      '</span>' +
      (opts.tag ? `<span class="mr-tag ${opts.tagCls || ''}">${opts.tag}</span>` : '') +
    '</button>';
  },

  /* ---------- Elegir Pokémon objetivo (pociones) ---------- */
  async pickTarget(title, filter) {
    const party = State.save.party;
    if (!party.some(filter)) {
      Sfx.error();
      UI.note('Ningún Pokémon de tu equipo lo necesita ahora mismo.');
      return null;
    }
    return Modal.open({
      title,
      html: `<div class="mon-list">${party.map((m, i) => this.monRow(m, i, { disabled: !filter(m) })).join('')}</div>`,
      buttons: [{ label: 'Cancelar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        $$('.mon-row', box).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); close(+b.dataset.i); }));
      }
    });
  },

  /* ---------- MOCHILA ---------- */
  async openBag() {
    if (State.busy || !Team.hasTeam()) return;
    Sfx.menu();
    const B = State.battle;
    const inBattle = !!B && !B.over;
    const trainer = inBattle && !!B.trainer;
    const bag = State.save.bag;
    const row = (id) => {
      const it = DATA.ITEMS[id];
      const n = bag[id] || 0;
      const usable = n > 0 && (it.kind === 'ball' ? inBattle && !trainer : true);
      const note = it.kind === 'ball'
        ? (trainer ? 'No se puede capturar al Pokémon de un Líder' : inBattle ? `Captura x${it.ratio}` : 'Solo se usa en combate')
        : `Cura ${it.heal} PS`;
      return `<button type="button" class="item-row" data-id="${id}" ${usable ? '' : 'disabled'}>` +
        `<img src="${itemSprite(id)}" alt="" draggable="false">` +
        `<span class="ir-main"><b>${esc(it.name)}</b><small>${note}</small></span>` +
        `<span class="ir-count">x${n}</span></button>`;
    };
    const ids = Object.keys(DATA.ITEMS);
    const balls = ids.filter((id) => DATA.ITEMS[id].kind === 'ball');
    const meds = ids.filter((id) => DATA.ITEMS[id].kind === 'potion');
    const html =
      (inBattle ? '<p class="bag-hint">Usar un objeto gasta tu turno.</p>' : '') +
      `<h3 class="sec-title">POKÉ BALLS</h3><div class="item-list">${balls.map(row).join('')}</div>` +
      `<h3 class="sec-title">MEDICINAS</h3><div class="item-list">${meds.map(row).join('')}</div>`;

    const res = await Modal.open({
      title: '🎒 MOCHILA',
      html,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        $$('.item-row', box).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); close(b.dataset.id); }));
      }
    });
    if (!res) return;
    const it = DATA.ITEMS[res];

    if (it.kind === 'ball') {
      if (inBattle && !trainer) await Game.battleAction({ kind: 'item', item: res });
      return;
    }
    const idx = await this.pickTarget(`¿EN QUIÉN USAR ${esc(it.name.toUpperCase())}?`, (m) => m.hp > 0 && m.hp < m.stats.hp);
    if (idx === null || idx === undefined) return;
    if (inBattle) {
      await Game.battleAction({ kind: 'item', item: res, target: idx });
    } else {
      State.busy = true;
      UI.refresh();
      await Items.usePotion(res, idx);
      Save.write();
      State.busy = false;
      UI.refresh();
    }
  },

  /* ---------- POKÉ TIENDA ---------- */
  async openShop() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    Sfx.menu();
    const rows = Object.entries(DATA.ITEMS).map(([id, it]) =>
      `<div class="shop-row" data-id="${id}">` +
        `<img src="${itemSprite(id)}" alt="" draggable="false">` +
        `<span class="ir-main"><b>${esc(it.name)}</b><small>${esc(it.desc)}</small>` +
        `<span class="shop-meta"><span class="price">${money(it.price)}</span> · tienes <b class="owned">${State.save.bag[id] || 0}</b></span></span>` +
        '<span class="shop-buy">' +
          '<button type="button" class="buy-btn" data-q="1">+1</button>' +
          '<button type="button" class="buy-btn" data-q="5">+5</button>' +
        '</span>' +
      '</div>').join('');

    await Modal.open({
      title: '🛒 POKÉ TIENDA',
      html: `<div class="shop-money">Tienes <b id="shopMoney">${money(State.save.money)}</b></div>` +
            `<div class="item-list">${rows}</div><div id="shopMsg" class="set-msg"></div>`,
      buttons: [{ label: 'Salir de la tienda', value: null, cls: 'ghost' }],
      onOpen: (box) => {
        const msg = $('#shopMsg', box);
        const update = () => {
          $('#shopMoney', box).textContent = money(State.save.money);
          $$('.shop-row', box).forEach((r) => {
            const id = r.dataset.id;
            $('.owned', r).textContent = State.save.bag[id] || 0;
            $$('.buy-btn', r).forEach((b) => {
              b.disabled = State.save.money < DATA.ITEMS[id].price * +b.dataset.q || (State.save.bag[id] || 0) + +b.dataset.q > 999;
            });
          });
        };
        $$('.buy-btn', box).forEach((b) => b.addEventListener('click', () => {
          const id = b.closest('.shop-row').dataset.id;
          const q = +b.dataset.q;
          const cost = DATA.ITEMS[id].price * q;
          if (State.save.money < cost) { Sfx.error(); msg.textContent = 'No tienes suficiente dinero.'; msg.classList.add('err'); return; }
          State.save.money -= cost;
          State.save.bag[id] = (State.save.bag[id] || 0) + q;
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

  /* ---------- MAPA DE KANTO (zonas y gimnasios) ---------- */
  async openMap() {
    if (State.busy || State.battle || !Team.hasTeam()) return null;
    Sfx.menu();
    const rows = DATA.MAP.map((e) => {
      if (e.kind === 'zone') {
        const z = DATA.ZONES[e.id];
        const open = Gym.zoneUnlocked(e.id);
        const here = State.save.zone === e.id;
        const sub = open ? `${esc(z.levels)} · ${esc(z.hint)}` : `🔒 Requiere ${esc(DATA.BADGES[z.requires].name)}`;
        return `<button type="button" class="map-row zone ${here ? 'here' : ''}" data-zone="${e.id}" ${open ? '' : 'disabled'}>` +
          `<span class="map-ico">${open ? z.icon : '🔒'}</span>` +
          `<span class="ir-main"><b>${esc(z.name)}</b><small>${sub}</small></span>` +
          (here ? '<span class="mr-tag">AQUÍ</span>' : '') + '</button>';
      }
      const g = DATA.GYMS[e.id];
      const open = Gym.unlocked(e.id);
      const won = Gym.won(e.id);
      const sub = open
        ? `Líder ${esc(g.leader)} · tipo ${esc(DATA.TYPES[g.type].name)} · ${won ? `revancha ${money(Gym.reward(e.id))}` : `premio ${money(g.reward)}`}`
        : `🔒 Requiere ${esc(DATA.BADGES[g.requires].name)}`;
      return `<div class="map-row gym ${won ? 'won' : ''} ${open ? '' : 'locked'}">` +
        `<span class="map-ico">${UI.medalSvg(g.badge, won, 28)}</span>` +
        `<span class="ir-main"><b>Gimnasio ${esc(g.city)}</b><small>${sub}</small></span>` +
        `<button type="button" class="gym-btn" data-gym="${e.id}" ${open ? '' : 'disabled'}>${won ? 'Revancha' : 'Retar'}</button>` +
      '</div>';
    }).join('');
    const nBadges = Object.keys(State.save.badges).length;
    return Modal.open({
      title: '🗺 MAPA DE KANTO',
      html: `<div class="map-medals">${Object.keys(DATA.BADGES).map((id) => UI.medalSvg(id, !!State.save.badges[id], 26)).join('')}` +
            `<span>${nBadges}/${Object.keys(DATA.BADGES).length} medallas</span></div>` +
            `<div class="map-list">${rows}</div>`,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        $$('.map-row.zone', box).forEach((b) => b.addEventListener('click', () => close({ zone: b.dataset.zone })));
        $$('.gym-btn', box).forEach((b) => b.addEventListener('click', () => close({ gym: b.dataset.gym })));
      }
    });
  },

  /* ---------- MINI-POKÉDEX ---------- */
  async openDex() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    Sfx.menu();
    const d = State.save.pokedex;
    const c = Team.dexCounts();
    const cells = Object.entries(DATA.POKEDEX)
      .sort((a, b) => a[1].dex - b[1].dex)
      .map(([id, s]) => {
        const got = !!d.caught[id];
        const seen = got || !!d.seen[id];
        return `<div class="dex-cell ${got ? 'got' : seen ? 'seen' : ''} ${s.trainerOnly ? 'trainer' : ''}" title="${seen ? esc(s.name) : '???'}">` +
          `<span class="dex-no">#${String(s.dex).padStart(3, '0')}</span>` +
          `<img src="${Mon.spriteUrl(id, false, got && !!d.shiny[id])}" alt="" loading="lazy" draggable="false">` +
          `<span class="dex-name">${seen ? esc(s.name) : '???'}</span>` +
          '<span class="dex-marks">' +
            (d.shiny[id] ? '<i class="dm-shiny">✦</i>' : '') +
            (d.alpha[id] ? '<i class="dm-alpha">A</i>' : '') +
            (s.trainerOnly ? '<i class="dm-trainer" title="Solo de entrenador">🏟</i>' : '') +
          '</span>' +
        '</div>';
      }).join('');
    await Modal.open({
      title: '📖 POKÉDEX',
      html:
        '<div class="dex-summary">' +
          `<div><b>${c.caught}/${c.total}</b><span>Capturados</span></div>` +
          `<div><b>${c.seen}</b><span>Vistos</span></div>` +
          `<div><b class="txt-shiny">${c.shiny}</b><span>✦ Shiny</span></div>` +
          `<div><b class="txt-alpha">${c.alpha}</b><span>Alfa</span></div>` +
        '</div>' +
        `<div class="dex-bar"><span style="width:${(c.caught / c.total * 100).toFixed(1)}%"></span></div>` +
        `<div class="dex-grid">${cells}</div>` +
        '<p class="md-note">Cuentan los capturados y los conseguidos por evolución. 🏟 = solo aparece en gimnasios (no cuenta).</p>',
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }]
    });
  },

  /* ---------- GUARDERÍA DE RENACIMIENTO ---------- */
  async openDaycare(pre = null) {
    if (State.busy || State.battle || !Team.hasTeam()) return null;
    Sfx.menu();
    const view = { sel: pre, move: null };
    return Modal.open({
      title: '🥚 GUARDERÍA DE RENACIMIENTO',
      html: '<div id="dayRoot"></div>',
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const root = $('#dayRoot', box);
        const listOf = (src) => (src === 'party' ? State.save.party : State.save.box);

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
          root.innerHTML =
            '<div class="day-rules">' +
              `<p>Un Pokémon puede renacer desde el <b>Nv ${C.rebirthBaseLevel}</b> (+${C.rebirthLevelStep} niveles por cada ★ que ya tenga).</p>` +
              '<ul>' +
                '<li>🥚 Vuelve a su <b>primera fase</b> y al <b>Nv ' + C.rebirthLevel + '</b>.</li>' +
                `<li>★ <b>+${pct(C.rebirthStatBonus)}</b> a todas sus estadísticas por estrella.</li>` +
                `<li>⚡ <b>+${pct(C.rebirthExpBonus)}</b> de EXP ganada por estrella.</li>` +
                '<li>🔒 Conserva <b>1 movimiento</b> a tu elección.</li>' +
                `<li>✦ Mantiene Shiny/Alfa y tiene un <b>${C.rebirthShinyChance}%</b> de despertar Shiny.</li>` +
              '</ul>' +
            '</div>' +
            `<h3 class="sec-title">EQUIPO</h3><div class="mon-list">${party}</div>` +
            (pcBox ? `<h3 class="sec-title">CAJA DEL PC</h3><div class="mon-list">${pcBox}</div>` : '');
          $$('.mon-row', root).forEach((b) => b.addEventListener('click', () => {
            Sfx.menu();
            view.sel = { src: b.dataset.src, i: +b.dataset.i };
            view.move = null;
            render();
          }));
        };

        const renderDetail = () => {
          const m = listOf(view.sel.src)[view.sel.i];
          if (!m || !Mon.canRebirth(m)) { view.sel = null; render(); return; }
          const baseId = Mon.baseSpecies(m.speciesId);
          const base = DATA.POKEDEX[baseId];
          const n = m.rebirths || 0;
          const moves = m.moves.map((s) => {
            const mv = DATA.MOVES[s.id];
            const c = DATA.TYPES[mv.type].color;
            const pow = Battle.isDamaging(mv) ? `POT ${Battle.powerLabel(mv)}` : 'Estado';
            return `<button type="button" class="inh-btn ${view.move === s.id ? 'sel' : ''}" data-move="${s.id}" style="--tc:${c};--tt:${textOn(c)}">` +
              `<b>${esc(mv.name)}</b><small>${DATA.TYPES[mv.type].name} · ${pow}</small></button>`;
          }).join('');
          root.innerHTML =
            '<button type="button" class="md-back">← Volver</button>' +
            '<div class="reb-preview">' +
              `<div class="rp-mon ${m.isAlpha ? 'alpha-aura' : ''}"><img src="${Mon.sprite(m, false)}" alt="" draggable="false"><span>${esc(Mon.name(m))} · Nv ${m.level}</span></div>` +
              '<div class="rp-arrow">➜ 🥚 ➜</div>' +
              `<div class="rp-mon"><img src="${Mon.spriteUrl(baseId, false, m.isShiny)}" alt="" draggable="false"><span>${esc(m.nickname || base.name)} · Nv ${C.rebirthLevel}</span></div>` +
            '</div>' +
            `<div class="reb-stars-row"><span class="ib-stars ${n > 0 ? 'has' : ''}">★${n}</span> ➜ <span class="ib-stars has big">★${n + 1}</span></div>` +
            '<ul class="reb-perks">' +
              `<li>Estadísticas: <b>+${pct(C.rebirthStatBonus * n)}</b> ➜ <b class="up">+${pct(C.rebirthStatBonus * (n + 1))}</b></li>` +
              `<li>EXP ganada: <b>+${pct(C.rebirthExpBonus * n)}</b> ➜ <b class="up">+${pct(C.rebirthExpBonus * (n + 1))}</b></li>` +
              `<li>${m.isShiny ? '✦ Seguirá siendo Shiny' : `✦ ${C.rebirthShinyChance}% de despertar Shiny`}${m.isAlpha ? ' · sigue siendo Alfa' : ''}</li>` +
              `<li>Próximo renacimiento: Nv ${C.rebirthBaseLevel + C.rebirthLevelStep * (n + 1)}</li>` +
            '</ul>' +
            '<h3 class="sec-title">ELIGE EL MOVIMIENTO QUE HEREDARÁ</h3>' +
            `<div class="inh-grid">${moves}</div>` +
            `<button type="button" class="mbtn primary reb-go" ${view.move ? '' : 'disabled'}>🥚 ¡Renacer!</button>` +
            `<p class="md-note">⚠ Volverá a ${esc(base.name)} Nv ${C.rebirthLevel}. Esta acción no se puede deshacer.</p>`;

          $('.md-back', root).addEventListener('click', () => { Sfx.menu(); view.sel = null; render(); });
          $$('.inh-btn', root).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); view.move = b.dataset.move; render(); }));
          $('.reb-go', root).addEventListener('click', () => {
            if (!view.move) return;
            Sfx.confirm();
            close({ src: view.sel.src, i: view.sel.i, move: view.move });
          });
        };

        const render = () => (view.sel ? renderDetail() : renderList());
        render();
      }
    });
  },

  /* ---------- EQUIPO / PC ----------
     mode: 'manage' (fuera de combate) · 'battle' (cambiar, gasta turno) · 'forced' (tras debilitarse) */
  async openTeam(mode = 'manage') {
    if (mode !== 'forced') {
      if (State.busy || !Team.hasTeam()) return null;
      Sfx.menu();
    }
    const view = { tab: 'party', detail: null, confirmRelease: false, toast: '' };
    const titles = { manage: '👥 EQUIPO / PC', battle: '👥 CAMBIAR POKÉMON', forced: '¿A QUIÉN VAS A SACAR?' };

    return Modal.open({
      title: titles[mode],
      html: '<div id="teamRoot"></div>',
      closable: mode !== 'forced',
      buttons: mode === 'forced' ? [] : [{ label: mode === 'battle' ? 'Cancelar' : 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => {
        const root = $('#teamRoot', box);
        const after = () => { Save.write(); UI.renderPlayer(); UI.refresh(); };

        const render = () => {
          if (view.detail) { renderDetail(); return; }
          const party = State.save.party, pcBox = State.save.box;
          const activeMon = State.battle ? State.battle.player.mon : null;
          let html = '';
          if (mode === 'manage') {
            html += '<div class="tabs">' +
              `<button type="button" class="tab-btn ${view.tab === 'party' ? 'active' : ''}" data-tab="party">Equipo ${party.length}/${C.partyMax}</button>` +
              `<button type="button" class="tab-btn ${view.tab === 'box' ? 'active' : ''}" data-tab="box">Caja PC ${pcBox.length}</button>` +
            '</div>';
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
            if (mode === 'manage') { view.detail = { src: view.tab, i }; view.confirmRelease = false; render(); }
            else close(i);
          }));
        };

        const renderDetail = () => {
          const { src, i } = view.detail;
          const list = src === 'party' ? State.save.party : State.save.box;
          const m = list[i];
          if (!m) { view.detail = null; render(); return; }
          const sp = Mon.sp(m);
          const st = m.stats;
          const vBonus = Math.round((Mon.variantMult(m) - 1) * 100);
          const nextExp = m.level < C.maxLevel ? Mon.expFor(m, m.level + 1) - m.exp : 0;
          const p = clamp(m.hp / st.hp, 0, 1);
          const hpCls = p <= 0.2 ? 'low' : p <= 0.5 ? 'mid' : '';
          const zoneName = m.metZone === 'gym' ? 'un gimnasio' : esc((DATA.ZONES[m.metZone] || {}).name || 'Kanto');
          const origin = m.caughtBall
            ? `Capturado en ${zoneName} (Nv ${m.metLevel}) con ${esc(DATA.ITEMS[m.caughtBall].name)}`
            : (m.metZone === 'start' ? 'Tu compañero inicial' : `Conseguido en ${zoneName} (Nv ${m.metLevel})`);
          const repeated = Team.isRepeated(m);
          const canRelease = repeated && (src === 'box' || Team.canLeaveParty(i));
          const relValue = Team.releaseValue(m);
          const canReb = Mon.canRebirth(m);

          let actions = '';
          if (src === 'party') {
            actions +=
              `<button type="button" class="set-btn" data-act="first" ${i === 0 ? 'disabled' : ''}>⭐ Poner de líder</button>` +
              `<button type="button" class="set-btn" data-act="up" ${i === 0 ? 'disabled' : ''}>⬆ Subir</button>` +
              `<button type="button" class="set-btn" data-act="down" ${i >= State.save.party.length - 1 ? 'disabled' : ''}>⬇ Bajar</button>` +
              `<button type="button" class="set-btn" data-act="deposit" ${Team.canLeaveParty(i) ? '' : 'disabled'}>📦 A la Caja</button>`;
          } else {
            actions += `<button type="button" class="set-btn" data-act="withdraw" ${State.save.party.length >= C.partyMax ? 'disabled' : ''}>👥 Al equipo</button>`;
          }
          actions += `<button type="button" class="set-btn reborn ${canReb ? 'ready' : ''}" data-act="rebirth" ${canReb ? '' : 'disabled'}>🥚 Renacer${canReb ? '' : ` (Nv ${Mon.rebirthReq(m)})`}</button>`;
          actions += `<button type="button" class="set-btn danger ${view.confirmRelease ? 'armed' : ''}" data-act="release" ${canRelease ? '' : 'disabled'}>` +
            (view.confirmRelease ? `¿Seguro? Liberar (+${money(relValue)})` : `🕊 Liberar (+${money(relValue)})`) + '</button>';

          root.innerHTML =
            '<div class="mon-detail">' +
              '<button type="button" class="md-back">← Volver</button>' +
              '<div class="md-head">' +
                `<div class="md-sprite-wrap ${m.isAlpha ? 'alpha-aura' : ''} ${m.isShiny ? 'shiny-glint' : ''}"><img class="md-sprite" src="${Mon.sprite(m, false)}" alt="" draggable="false"></div>` +
                '<div class="md-info">' +
                  `<div class="md-name">${esc(Mon.name(m).toUpperCase())}</div>` +
                  `<div class="md-tags">${sp.types.map((t) => UI.typeBadge(t)).join('')}${UI.variantBadges(m)}<span class="ib-stars ${m.rebirths > 0 ? 'has' : ''}">★${m.rebirths}</span></div>` +
                  `<div class="md-lv">Nv ${m.level}${m.level < C.maxLevel ? ` · faltan ${nextExp} EXP` : ' · nivel máximo'}</div>` +
                  `<div class="mr-hp"><span class="mini-track"><span class="mini-fill ${hpCls}" style="width:${(p * 100).toFixed(1)}%"></span></span><span class="mr-hptxt">${m.hp}/${st.hp}</span>${UI.statusBadge(m)}</div>` +
                '</div>' +
              '</div>' +
              '<div class="md-stats">' +
                ['hp', 'atk', 'def', 'spd', 'spc'].map((k) => `<div><span>${DATA.STAT_SHORT[k]}</span><b>${st[k]}</b></div>`).join('') +
              '</div>' +
              (vBonus > 0 ? `<p class="md-bonus">✦ Bonus de variante ${esc(Mon.variantLabel(m))}: +${vBonus}% a todas las estadísticas</p>` : '') +
              (m.rebirths > 0
                ? `<p class="md-bonus star">★${m.rebirths} Renacimiento: +${pct(C.rebirthStatBonus * m.rebirths)} estadísticas · +${pct(C.rebirthExpBonus * m.rebirths)} EXP</p>`
                : '') +
              '<div class="md-moves">' +
                m.moves.map((s) => {
                  const mv = DATA.MOVES[s.id];
                  const inh = s.id === m.inheritedMove;
                  return `<div class="md-move ${inh ? 'inh' : ''}" style="--tc:${DATA.TYPES[mv.type].color}"><b>${inh ? '🔒 ' : ''}${esc(mv.name)}</b><small>${DATA.TYPES[mv.type].name} · PP ${s.pp}/${mv.pp}${inh ? ' · heredado' : ''}</small></div>`;
                }).join('') +
              '</div>' +
              `<p class="md-origin">${origin} · próximo renacimiento: Nv ${Mon.rebirthReq(m)}</p>` +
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
              Mon.healFull(mon);   // el PC cura a los Pokémon depositados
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
            } else if (act === 'rebirth') {
              close({ rebirth: { src, i } });
              return;
            } else if (act === 'release') {
              if (!view.confirmRelease) { view.confirmRelease = true; Sfx.error(); renderDetail(); return; }
              const mon = list.splice(i, 1)[0];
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
  }
};

/* =====================================================================
   16. GAME — controlador principal
   ===================================================================== */
const Game = {
  init() {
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
      this.enterWorld('¡Partida actualizada a la Fase 3!');
      this.showUpdateNews(from);
    } else {
      this.enterWorld(`¡Hola de nuevo! ${Mon.name(Team.lead())} te esperaba.`);
    }
  },

  bind() {
    UI.els.btnMain.addEventListener('click', () => this.onMain());
    UI.els.btnBag.addEventListener('click', () => Menus.openBag());
    UI.els.btnTeam.addEventListener('click', () => this.onTeam());
    UI.els.btnHeal.addEventListener('click', () => this.heal());
    UI.els.btnShop.addEventListener('click', () => Menus.openShop());
    UI.els.btnRebirth.addEventListener('click', () => this.onDaycare());
    UI.els.btnMap.addEventListener('click', () => this.onMap());
    UI.els.btnDex.addEventListener('click', () => Menus.openDex());
    UI.els.gymCta.addEventListener('click', () => {
      const z = DATA.ZONES[State.save.zone];
      if (z.gym) Gym.start(z.gym);
    });
    UI.els.btnSpeed.addEventListener('click', () => this.cycleSpeed());
    UI.els.btnMute.addEventListener('click', () => this.toggleMute());
    UI.els.btnSettings.addEventListener('click', () => this.openSettings());

    // Desbloqueo del audio en el primer toque
    document.addEventListener('pointerdown', () => Sfx.unlock(), { passive: true });
    // Evitar zoom por gestos y doble toque (iOS / Android)
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('button, img')) e.preventDefault(); });
    // Guardar al salir de la app (solo fuera de combate)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && Team.hasTeam() && !State.battle) Save.write();
    });
  },

  /* Service Worker (solo funciona servido por http/https, p. ej. GitHub Pages) */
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

  /* Novedades al actualizar (y regalo si la partida venía de la Fase 1) */
  async showUpdateNews(fromVersion) {
    const gift = fromVersion === 1
      ? '<div class="gift-list">' +
          `<div><img src="${itemSprite('pokeball')}" alt=""><b>${C.startBalls} × Poké Ball</b></div>` +
          `<div><span class="gift-coin">₽</span><b>${money(C.startMoney)}</b></div>` +
        '</div>'
      : '';
    await Modal.open({
      title: '🎁 ¡BIENVENIDO A LA FASE 3!',
      html:
        `<p>Tu partida se ha actualizado y tu equipo conserva todo su progreso${fromVersion === 1 ? '. Además, recibes un regalo:' : '.'}</p>` +
        gift +
        '<ul class="news-list">' +
          '<li>🥚 <b>Guardería de Renacimiento</b>: desde Nv 20 tus Pokémon pueden renacer con estrellas ★ (+20% estadísticas y +35% EXP por estrella).</li>' +
          '<li>🏟 <b>Gimnasios</b> de Brock, Misty y Lt. Surge con sus <b>medallas</b>.</li>' +
          '<li>🗺 <b>Nuevas zonas</b>: Monte Moon, Ruta 24 y Túnel Roca, con ~40 Pokémon nuevos.</li>' +
          '<li>📖 <b>Mini-Pokédex</b> con marcas de Shiny y Alfa.</li>' +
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
    const starter = Mon.create(id, C.starterLevel, { zone: 'start' });
    State.save.party.push(starter);
    Team.markCaught(id, starter);
    Save.write();
    Sfx.levelUp();
    this.enterWorld(`¡${sp.name} se une a tu aventura! Tienes ${C.startBalls} Poké Balls y ${money(C.startMoney)}.`);
  },

  /* ---------- Botón principal: BUSCAR / HUIR ---------- */
  onMain() {
    if (State.battle && !State.battle.over) this.flee();
    else this.startBattle();
  },

  makeWild() {
    const zone = DATA.ZONES[State.save.zone];
    const enc = pickWeighted(zone.encounters);
    return Mon.create(enc.species, rand(enc.min, enc.max), {
      zone: State.save.zone,
      shiny: chance(C.shinyChance),
      alpha: chance(C.alphaChance)
    });
  },

  async startBattle() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    let lead = Team.lead();
    if (!lead || lead.hp <= 0) { Team.healAll(); lead = Team.lead(); }
    State.busy = true;
    UI.refresh();
    Sfx.menu();

    const wild = this.makeWild();
    Team.markSeen(wild.speciesId);
    State.battle = {
      player: Battle.fighter(lead, 'player'),
      foe: Battle.fighter(wild, 'foe'),
      participants: new Set([lead.uid]),
      trainer: null,
      turn: 0, runs: 0, over: false, payday: 0
    };
    const st = State.save.stats;
    st.battles++;
    if (wild.isShiny) st.shinySeen++;
    if (wild.isAlpha) st.alphaSeen++;

    UI.enterBattle();
    Sfx.encounter();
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
    if (wild.isShiny && wild.isAlpha) {
      await UI.say(`¡¡INCREÍBLE!! ¡Un ${name} SHINY ALFA ha aparecido! ✦`, 1700);
    } else if (wild.isAlpha) {
      await UI.say(`¡Cuidado! ¡Un ${name} ALFA salvaje ha aparecido!`, 1300);
    } else if (wild.isShiny) {
      await UI.say(`¡Un ${name} salvaje variocolor ha aparecido! ✦`, 1300);
    } else {
      await UI.say(`¡Un ${name} salvaje ha aparecido!`);
    }
    if (lead.isShiny) UI.sparkle('player', 1);
    await UI.say(`¡Adelante, ${Mon.name(lead)}!`, 360);
    State.busy = false;
    UI.refresh();
    UI.note(`¿Qué debería hacer ${Mon.name(lead)}?`);
  },

  /* Ejecuta una acción del jugador en combate (movimiento, objeto o cambio) */
  async battleAction(act) {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    State.busy = true;
    UI.refresh();

    await Battle.turn(act);
    // Movimientos de carga: el segundo turno se ejecuta solo
    while (State.battle && !State.battle.over && State.battle.player.charging) {
      await wait(160);
      await Battle.turn({ kind: 'move', id: State.battle.player.charging });
    }

    State.busy = false;
    UI.refresh();
    if (State.battle && !State.battle.over) UI.note(`¿Qué debería hacer ${Mon.name(State.battle.player.mon)}?`);
  },

  onMove(i) {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    const mon = B.player.mon;
    const allOut = mon.moves.every((s) => s.pp <= 0);
    let moveId;
    if (allOut) {
      moveId = 'struggle';
    } else {
      const slot = mon.moves[i];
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
  },

  async onDaycare(pre = null) {
    const res = await Menus.openDaycare(pre);
    if (!res || !res.move) return;
    const list = res.src === 'box' ? State.save.box : State.save.party;
    const m = list[res.i];
    if (!m || !Mon.canRebirth(m)) return;
    State.busy = true;
    UI.refresh();
    await Rebirth.perform(m, res.move);
    State.busy = false;
    UI.refresh();
  },

  async flee() {
    const B = State.battle;
    if (State.busy || !B || B.over) return;
    if (B.trainer) { Sfx.error(); UI.note('¡No puedes huir de un combate contra un Líder!'); return; }
    State.busy = true;
    UI.refresh();
    Sfx.menu();
    B.runs++;
    // Fórmula de huida de Gen 1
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

  /* ---------- Centro Pokémon: cura a todo el equipo ---------- */
  async heal() {
    if (State.busy || State.battle || !Team.hasTeam()) return;
    State.busy = true;
    UI.refresh();
    const before = Team.lead();
    const oldHp = before.hp;
    const anyHurt = State.save.party.some((m) => Mon.needsHeal(m));
    Sfx.heal();
    Team.healAll();
    const after = Team.lead();
    if (after !== before) {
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
    if (State.busy || State.battle || !DATA.ZONES[id]) return;
    if (!Gym.zoneUnlocked(id)) { Sfx.error(); return; }
    if (State.save.zone === id) return;
    Sfx.menu();
    State.save.zone = id;
    Save.write();
    UI.applyZone();
    UI.refresh();
    UI.note(`Has llegado a ${DATA.ZONES[id].name}. ${DATA.ZONES[id].hint}`);
  },

  /* ---------- Velocidad y sonido ---------- */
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
    const res = await Modal.open({
      title: '⚙ AJUSTES',
      html:
        '<div class="set-group"><h3>OPCIONES</h3><div class="set-row">' +
          `<button type="button" id="optSound" class="set-btn ${set.muted ? '' : 'on'}">${set.muted ? '🔇 Sonido: NO' : '🔊 Sonido: SÍ'}</button>` +
          `<button type="button" id="optVibe" class="set-btn ${set.vibration ? 'on' : ''}">${set.vibration ? '📳 Vibración: SÍ' : '📴 Vibración: NO'}</button>` +
        '</div></div>' +
        '<div class="set-group"><h3>ESTADÍSTICAS</h3><div class="set-stats">' +
          `<div><b>${st.battles}</b><span>Combates</span></div>` +
          `<div><b>${st.wins}</b><span>Victorias</span></div>` +
          `<div><b>${st.caught}</b><span>Capturas</span></div>` +
          `<div><b>${dex.caught}/${dex.total}</b><span>Pokédex</span></div>` +
          `<div><b>${Object.keys(State.save.badges).length}/${Object.keys(DATA.BADGES).length}</b><span>Medallas</span></div>` +
          `<div><b>${st.rebirths}</b><span>Renacer</span></div>` +
          `<div><b>${st.shinySeen}</b><span>✦ vistos</span></div>` +
          `<div><b>${st.alphaSeen}</b><span>Alfa vistos</span></div>` +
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
