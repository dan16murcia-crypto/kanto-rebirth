'use strict';
/* =====================================================================
   data.js — SOLO DATOS (sin lógica)
   Kanto Rebirth · RPG por turnos inspirado en Pokémon 1ª Gen · FASE 3
   ---------------------------------------------------------------------
   Todo lo que hay aquí es configuración pura: tablas, números y textos.
   El motor (game.js) lee este objeto global DATA.
   Todos los parámetros de balance están en CONFIG.
   ===================================================================== */

const DATA = {

  /* -------------------------------------------------------------------
     CONFIGURACIÓN GENERAL Y BALANCE
     ------------------------------------------------------------------- */
  CONFIG: {
    starterLevel: 5,
    maxLevel: 100,
    spriteBase: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/',
    itemSpriteBase: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/',
    speeds: [1, 2, 4],

    /* ---- Equipo ---- */
    partyMax: 6,

    /* ---- Variantes salvajes (probabilidades en %) ---- */
    shinyChance: 3,          // Shiny: 3 %
    alphaChance: 5,          // Alfa: 5 %  (ambas a la vez ≈ 0,15 %)
    shinyStatMult: 1.25,     // +25 % a todas las estadísticas
    alphaStatMult: 1.40,     // +40 % a todas las estadísticas (Shiny Alfa: x1,25 · x1,40 = +75 %)
    alphaExpMult: 1.5,       // un Alfa da un 50 % más de EXP

    /* ---- Economía ---- */
    startMoney: 500,         // también se regala al migrar una partida de la Fase 1
    startBalls: 5,
    maxMoney: 999999,
    moneyBase: 10,           // ₽ por victoria salvaje = (moneyBase + nivel · moneyPerLevel) · multiplicadores
    moneyPerLevel: 18,
    variantMoneyMult: 2,     // x2 si es Shiny, x2 si es Alfa (x4 si es Shiny Alfa)
    releaseBase: 20,         // ₽ al liberar = (releaseBase + nivel · releasePerLevel) · multiplicadores
    releasePerLevel: 8,
    releaseShinyMult: 3,
    releaseAlphaMult: 2,
    paydayPerLevel: 2,       // Día de Pago: monedas = nivel del usuario · 2 por uso

    /* ---- Captura (inspirada en Gen 1/3) ---- */
    catchStatusBonus: { slp: 2, par: 1.5, psn: 1.5, brn: 1.5 },

    /* ---- Combate ---- */
    confusionTurns: [2, 5],  // turnos de confusión (mín, máx)
    confusionSelfHitPct: 50, // % de golpearse a sí mismo

    /* ---- Gimnasios / entrenadores ---- */
    trainerExpMult: 1.5,                        // Gen 1: los Pokémon de entrenador dan x1,5 de EXP
    trainerDVs: { atk: 9, def: 8, spd: 8, spc: 8 }, // DV fijos de los entrenadores (Gen 1)
    gymRematchMoneyMult: 0.5,                   // revancha: 50 % del premio en ₽ (la EXP es completa)

    /* ---- Renacimiento (Prestigio ★) ---- */
    rebirthBaseLevel: 20,    // nivel mínimo para conseguir ★1
    rebirthLevelStep: 5,     // +5 niveles de requisito por cada estrella ya obtenida (★2 → Nv 25…)
    rebirthLevel: 1,         // nivel al que vuelve tras renacer
    rebirthStatBonus: 0.20,  // +20 % a todas las estadísticas por estrella (acumulable)
    rebirthExpBonus: 0.35,   // +35 % de EXP ganada por estrella (acumulable)
    rebirthShinyChance: 10   // % de despertar Shiny al eclosionar (si no lo era)
  },

  /* -------------------------------------------------------------------
     TIPOS DE 1ª GENERACIÓN (15 tipos, sin Siniestro/Acero/Hada)
     ------------------------------------------------------------------- */
  TYPES: {
    normal:   { name: 'Normal',    color: '#A8A878' },
    fire:     { name: 'Fuego',     color: '#F08030' },
    water:    { name: 'Agua',      color: '#6890F0' },
    electric: { name: 'Eléctrico', color: '#F8D030' },
    grass:    { name: 'Planta',    color: '#78C850' },
    ice:      { name: 'Hielo',     color: '#98D8D8' },
    fighting: { name: 'Lucha',     color: '#C03028' },
    poison:   { name: 'Veneno',    color: '#A040A0' },
    ground:   { name: 'Tierra',    color: '#E0C068' },
    flying:   { name: 'Volador',   color: '#A890F0' },
    psychic:  { name: 'Psíquico',  color: '#F85888' },
    bug:      { name: 'Bicho',     color: '#A8B820' },
    rock:     { name: 'Roca',      color: '#B8A038' },
    ghost:    { name: 'Fantasma',  color: '#705898' },
    dragon:   { name: 'Dragón',    color: '#7038F8' }
  },

  /* En la 1ª Gen la categoría física/especial depende del TIPO del movimiento.
     Estos tipos usan la estadística Especial; el resto, Ataque/Defensa. */
  SPECIAL_TYPES: ['fire', 'water', 'electric', 'grass', 'ice', 'psychic', 'dragon'],

  /* -------------------------------------------------------------------
     TABLA DE EFECTIVIDAD REAL DE 1ª GENERACIÓN (Rojo/Azul)
     atacante -> { defensor: multiplicador }. Lo que no aparece = x1.
     Incluye las peculiaridades originales:
       · Fantasma -> Psíquico = x0 (bug famoso de Gen 1)
       · Bicho <-> Veneno = x2 en ambos sentidos
       · Hielo -> Fuego = x1
     ------------------------------------------------------------------- */
  TYPE_CHART: {
    normal:   { rock: 0.5, ghost: 0 },
    fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5 },
    water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5 },
    ice:      { water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0 },
    poison:   { grass: 2, poison: 0.5, ground: 0.5, bug: 2, rock: 0.5, ghost: 0.5 },
    ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2 },
    flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5 },
    psychic:  { fighting: 2, poison: 2, psychic: 0.5 },
    bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 2, flying: 0.5, psychic: 2, ghost: 0.5 },
    rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2 },
    ghost:    { normal: 0, psychic: 0, ghost: 2 },
    dragon:   { dragon: 2 }
  },

  /* -------------------------------------------------------------------
     ESTADOS ALTERADOS
     ------------------------------------------------------------------- */
  STATUS: {
    psn: { short: 'ENV', adj: 'envenenado', inflict: 'ha sido envenenado',                         color: '#A040A0' },
    brn: { short: 'QUE', adj: 'quemado',    inflict: 'se ha quemado',                              color: '#F08030' },
    par: { short: 'PAR', adj: 'paralizado', inflict: 'está paralizado. ¡Quizás no pueda moverse',  color: '#D8B020' },
    slp: { short: 'DOR', adj: 'dormido',    inflict: 'se ha dormido',                              color: '#8890A0' }
  },

  /* Nombre (con artículo) y abreviatura de cada estadística modificable en combate */
  STAT_NAMES: {
    atk: 'el Ataque', def: 'la Defensa', spd: 'la Velocidad',
    spc: 'el Especial', acc: 'la Precisión', eva: 'la Evasión'
  },
  STAT_SHORT: { hp: 'PS', atk: 'ATQ', def: 'DEF', spd: 'VEL', spc: 'ESP', acc: 'PRE', eva: 'EVA' },

  /* -------------------------------------------------------------------
     MOVIMIENTOS (valores reales de 1ª Gen)
     power: 0 = movimiento de estado · acc: null = no falla
     priority: 1 = ataca primero · highCrit: índice de crítico alto
     charge: texto del turno de carga (movimientos de 2 turnos)
     hits: nº de golpes (número fijo o [mín, máx])
     drain: fracción del daño que recupera el usuario
     recoil: fracción del daño que sufre el usuario
     selfKO: el usuario se debilita (Autodestrucción, Explosión)
     fixedDamage: daño fijo · levelDamage: daño = nivel del usuario
     effect.kind:
       'stat'    -> cambia niveles { target:'foe'|'self', stat, stages, chance? }
       'status'  -> estado alterado { status, chance }
       'confuse' -> confunde { chance? }
       'flinch'  -> hace retroceder { chance }
       'seed'    -> Drenadoras
       'halfHp'  -> quita la mitad de los PS actuales (Superdiente)
       'roar'    -> termina un combate salvaje (Remolino, Rugido)
       'flee'    -> huye de un combate salvaje (Teletransporte)
       'focus'   -> aumenta la probabilidad de crítico (Foco Energía)
       'heal'    -> recupera { ratio } de los PS máximos
       'rest'    -> recupera todo y duerme 2 turnos (Descanso)
       'payday'  -> esparce monedas que se recogen al terminar
     ------------------------------------------------------------------- */
  MOVES: {
    /* ---- Estado ---- */
    growl:         { name: 'Gruñido',         type: 'normal',   power: 0,   acc: 100,  pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'atk', stages: -1 } },
    tail_whip:     { name: 'Látigo',          type: 'normal',   power: 0,   acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1 } },
    leer:          { name: 'Malicioso',       type: 'normal',   power: 0,   acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1 } },
    screech:       { name: 'Chirrido',        type: 'normal',   power: 0,   acc: 85,   pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -2 } },
    sand_attack:   { name: 'Ataque Arena',    type: 'normal',   power: 0,   acc: 100,  pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'acc', stages: -1 } },
    smokescreen:   { name: 'Pantallahumo',    type: 'normal',   power: 0,   acc: 100,  pp: 20, effect: { kind: 'stat', target: 'foe', stat: 'acc', stages: -1 } },
    string_shot:   { name: 'Disparo Demora',  type: 'bug',      power: 0,   acc: 95,   pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1 } },
    harden:        { name: 'Fortaleza',       type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    defense_curl:  { name: 'Rizo Defensa',    type: 'normal',   power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    withdraw:      { name: 'Refugio',         type: 'water',    power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    growth:        { name: 'Desarrollo',      type: 'normal',   power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'spc', stages: 1 } },
    agility:       { name: 'Agilidad',        type: 'psychic',  power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'spd', stages: 2 } },
    minimize:      { name: 'Reducción',       type: 'normal',   power: 0,   acc: null, pp: 20, effect: { kind: 'stat', target: 'self', stat: 'eva', stages: 1 } },
    focus_energy:  { name: 'Foco Energía',    type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'focus' } },
    recover:       { name: 'Recuperación',    type: 'normal',   power: 0,   acc: null, pp: 20, effect: { kind: 'heal', ratio: 0.5 } },
    rest:          { name: 'Descanso',        type: 'psychic',  power: 0,   acc: null, pp: 10, effect: { kind: 'rest' } },
    leech_seed:    { name: 'Drenadoras',      type: 'grass',    power: 0,   acc: 90,   pp: 10, effect: { kind: 'seed' } },
    poison_powder: { name: 'Polvo Veneno',    type: 'poison',   power: 0,   acc: 75,   pp: 35, effect: { kind: 'status', status: 'psn', chance: 100 } },
    stun_spore:    { name: 'Paralizador',     type: 'grass',    power: 0,   acc: 75,   pp: 30, effect: { kind: 'status', status: 'par', chance: 100 } },
    sleep_powder:  { name: 'Somnífero',       type: 'grass',    power: 0,   acc: 75,   pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    spore:         { name: 'Espora',          type: 'grass',    power: 0,   acc: 100,  pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    sing:          { name: 'Canto',           type: 'normal',   power: 0,   acc: 55,   pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    hypnosis:      { name: 'Hipnosis',        type: 'psychic',  power: 0,   acc: 60,   pp: 20, effect: { kind: 'status', status: 'slp', chance: 100 } },
    thunder_wave:  { name: 'Onda Trueno',     type: 'electric', power: 0,   acc: 100,  pp: 20, effect: { kind: 'status', status: 'par', chance: 100 } },
    supersonic:    { name: 'Supersónico',     type: 'normal',   power: 0,   acc: 55,   pp: 20, effect: { kind: 'confuse' } },
    confuse_ray:   { name: 'Rayo Confuso',    type: 'ghost',    power: 0,   acc: 100,  pp: 10, effect: { kind: 'confuse' } },
    whirlwind:     { name: 'Remolino',        type: 'normal',   power: 0,   acc: 85,   pp: 20, effect: { kind: 'roar' } },
    roar:          { name: 'Rugido',          type: 'normal',   power: 0,   acc: 100,  pp: 20, effect: { kind: 'roar' } },
    teleport:      { name: 'Teletransporte',  type: 'psychic',  power: 0,   acc: null, pp: 20, effect: { kind: 'flee' } },

    /* ---- Normal ---- */
    tackle:        { name: 'Placaje',         type: 'normal',   power: 35,  acc: 95,   pp: 35 },
    scratch:       { name: 'Arañazo',         type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    pound:         { name: 'Destructor',      type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    gust:          { name: 'Tornado',         type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    quick_attack:  { name: 'Ataque Rápido',   type: 'normal',   power: 40,  acc: 100,  pp: 30, priority: 1 },
    rage:          { name: 'Furia',           type: 'normal',   power: 20,  acc: 100,  pp: 20 },
    bite:          { name: 'Mordisco',        type: 'normal',   power: 60,  acc: 100,  pp: 25, effect: { kind: 'flinch', chance: 10 } },
    slash:         { name: 'Cuchillada',      type: 'normal',   power: 70,  acc: 100,  pp: 20, highCrit: true },
    karate_chop:   { name: 'Golpe Kárate',    type: 'normal',   power: 50,  acc: 100,  pp: 25, highCrit: true },
    swift:         { name: 'Rapidez',         type: 'normal',   power: 60,  acc: null, pp: 20 },
    slam:          { name: 'Atizar',          type: 'normal',   power: 80,  acc: 75,   pp: 20 },
    hyper_fang:    { name: 'Hipercolmillo',   type: 'normal',   power: 80,  acc: 90,   pp: 15, effect: { kind: 'flinch', chance: 10 } },
    body_slam:     { name: 'Golpe Cuerpo',    type: 'normal',   power: 85,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 30 } },
    take_down:     { name: 'Derribo',         type: 'normal',   power: 90,  acc: 85,   pp: 20, recoil: 0.25 },
    double_edge:   { name: 'Doble Filo',      type: 'normal',   power: 100, acc: 100,  pp: 15, recoil: 0.25 },
    skull_bash:    { name: 'Cabezazo',        type: 'normal',   power: 100, acc: 100,  pp: 15, charge: 'ha agachado la cabeza' },
    pay_day:       { name: 'Día de Pago',     type: 'normal',   power: 40,  acc: 100,  pp: 20, effect: { kind: 'payday' } },
    double_slap:   { name: 'Doble Bofetón',   type: 'normal',   power: 15,  acc: 85,   pp: 10, hits: [2, 5] },
    fury_attack:   { name: 'Ataque Furia',    type: 'normal',   power: 15,  acc: 85,   pp: 20, hits: [2, 5] },
    fury_swipes:   { name: 'Golpes Furia',    type: 'normal',   power: 18,  acc: 80,   pp: 15, hits: [2, 5] },
    self_destruct: { name: 'Autodestrucción', type: 'normal',   power: 130, acc: 100,  pp: 5,  selfKO: true },
    explosion:     { name: 'Explosión',       type: 'normal',   power: 170, acc: 100,  pp: 5,  selfKO: true },
    sonic_boom:    { name: 'Bomba Sónica',    type: 'normal',   power: 0,   acc: 90,   pp: 20, fixedDamage: 20 },
    super_fang:    { name: 'Superdiente',     type: 'normal',   power: 0,   acc: 90,   pp: 10, effect: { kind: 'halfHp' } },

    /* ---- Planta ---- */
    vine_whip:     { name: 'Látigo Cepa',     type: 'grass',    power: 35,  acc: 100,  pp: 10 },
    absorb:        { name: 'Absorber',        type: 'grass',    power: 20,  acc: 100,  pp: 20, drain: 0.5 },
    razor_leaf:    { name: 'Hoja Afilada',    type: 'grass',    power: 55,  acc: 95,   pp: 25, highCrit: true },
    petal_dance:   { name: 'Danza Pétalo',    type: 'grass',    power: 70,  acc: 100,  pp: 20 },
    solar_beam:    { name: 'Rayo Solar',      type: 'grass',    power: 120, acc: 100,  pp: 10, charge: 'está absorbiendo luz' },

    /* ---- Fuego ---- */
    ember:         { name: 'Ascuas',          type: 'fire',     power: 40,  acc: 100,  pp: 25, effect: { kind: 'status', status: 'brn', chance: 10 } },
    fire_spin:     { name: 'Giro Fuego',      type: 'fire',     power: 15,  acc: 70,   pp: 15 },
    fire_punch:    { name: 'Puño Fuego',      type: 'fire',     power: 75,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'brn', chance: 10 } },
    flamethrower:  { name: 'Lanzallamas',     type: 'fire',     power: 95,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'brn', chance: 10 } },

    /* ---- Agua ---- */
    bubble:        { name: 'Burbuja',         type: 'water',    power: 20,  acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1, chance: 33 } },
    water_gun:     { name: 'Pistola Agua',    type: 'water',    power: 40,  acc: 100,  pp: 25 },
    bubblebeam:    { name: 'Rayo Burbuja',    type: 'water',    power: 65,  acc: 100,  pp: 20, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1, chance: 33 } },
    hydro_pump:    { name: 'Hidrobomba',      type: 'water',    power: 120, acc: 80,   pp: 5 },

    /* ---- Eléctrico ---- */
    thunder_shock: { name: 'Impactrueno',     type: 'electric', power: 40,  acc: 100,  pp: 30, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunder_punch: { name: 'Puño Trueno',     type: 'electric', power: 75,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunderbolt:   { name: 'Rayo',            type: 'electric', power: 95,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunder:       { name: 'Trueno',          type: 'electric', power: 120, acc: 70,   pp: 10, effect: { kind: 'status', status: 'par', chance: 10 } },

    /* ---- Volador ---- */
    wing_attack:   { name: 'Ataque Ala',      type: 'flying',   power: 35,  acc: 100,  pp: 35 },

    /* ---- Veneno ---- */
    poison_sting:  { name: 'Picotazo Ven',    type: 'poison',   power: 15,  acc: 100,  pp: 35, effect: { kind: 'status', status: 'psn', chance: 20 } },
    smog:          { name: 'Polución',        type: 'poison',   power: 20,  acc: 70,   pp: 20, effect: { kind: 'status', status: 'psn', chance: 40 } },
    acid:          { name: 'Ácido',           type: 'poison',   power: 40,  acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1, chance: 33 } },

    /* ---- Bicho ---- */
    leech_life:    { name: 'Chupavidas',      type: 'bug',      power: 20,  acc: 100,  pp: 15, drain: 0.5 },
    pin_missile:   { name: 'Pin Misil',       type: 'bug',      power: 14,  acc: 85,   pp: 20, hits: [2, 5] },
    twineedle:     { name: 'Doble Ataque',    type: 'bug',      power: 25,  acc: 100,  pp: 20, hits: 2, effect: { kind: 'status', status: 'psn', chance: 20 } },

    /* ---- Psíquico ---- */
    confusion:     { name: 'Confusión',       type: 'psychic',  power: 50,  acc: 100,  pp: 25, effect: { kind: 'confuse', chance: 10 } },
    psybeam:       { name: 'Psicorrayo',      type: 'psychic',  power: 65,  acc: 100,  pp: 20, effect: { kind: 'confuse', chance: 10 } },
    psychic_move:  { name: 'Psíquico',        type: 'psychic',  power: 90,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 33 } },

    /* ---- Roca / Tierra ---- */
    rock_throw:    { name: 'Lanzarrocas',     type: 'rock',     power: 50,  acc: 65,   pp: 15 },
    earthquake:    { name: 'Terremoto',       type: 'ground',   power: 100, acc: 100,  pp: 10 },

    /* ---- Lucha ---- */
    low_kick:      { name: 'Patada Baja',     type: 'fighting', power: 50,  acc: 90,   pp: 20, effect: { kind: 'flinch', chance: 30 } },
    submission:    { name: 'Sumisión',        type: 'fighting', power: 80,  acc: 80,   pp: 25, recoil: 0.25 },
    seismic_toss:  { name: 'Mov. Sísmico',    type: 'fighting', power: 0,   acc: 100,  pp: 20, levelDamage: true },

    /* ---- Fantasma ---- */
    lick:          { name: 'Lengüetazo',      type: 'ghost',    power: 20,  acc: 100,  pp: 30, effect: { kind: 'status', status: 'par', chance: 30 } },
    night_shade:   { name: 'Tinieblas',       type: 'ghost',    power: 0,   acc: 100,  pp: 15, levelDamage: true },

    /* Movimiento de emergencia cuando no quedan PP */
    struggle:      { name: 'Forcejeo',        type: 'normal',   power: 50,  acc: 100,  pp: 1,  recoil: 0.5 }
  },

  /* -------------------------------------------------------------------
     POKÉDEX (estadísticas base reales de 1ª Gen: PS/ATQ/DEF/VEL/ESP)
     growth: curva de experiencia · baseExp: experiencia base que otorga
     learnset: [nivel, movimiento] · catchRate: índice de captura
     evolvesTo/evolveLevel: evolución por nivel (las de piedra o intercambio
     quedan en null) · trainerOnly: solo aparece en gimnasios (no cuenta
     para completar la Pokédex)
     ------------------------------------------------------------------- */
  POKEDEX: {
    /* ---------- Iniciales y evoluciones ---------- */
    bulbasaur: {
      dex: 1, name: 'Bulbasaur', types: ['grass', 'poison'],
      base: { hp: 45, atk: 49, def: 49, spd: 45, spc: 65 },
      baseExp: 64, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'ivysaur', evolveLevel: 16,
      flavor: 'Lleva una semilla en el lomo desde que nace. Resistente y versátil.',
      learnset: [[1, 'tackle'], [1, 'growl'], [7, 'leech_seed'], [13, 'vine_whip'], [20, 'poison_powder'], [27, 'razor_leaf'], [34, 'growth'], [41, 'sleep_powder'], [48, 'solar_beam']]
    },
    ivysaur: {
      dex: 2, name: 'Ivysaur', types: ['grass', 'poison'],
      base: { hp: 60, atk: 62, def: 63, spd: 60, spc: 80 },
      baseExp: 141, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'venusaur', evolveLevel: 32,
      learnset: [[1, 'tackle'], [1, 'growl'], [1, 'leech_seed'], [7, 'leech_seed'], [13, 'vine_whip'], [22, 'poison_powder'], [30, 'razor_leaf'], [38, 'growth'], [46, 'sleep_powder'], [54, 'solar_beam']]
    },
    venusaur: {
      dex: 3, name: 'Venusaur', types: ['grass', 'poison'],
      base: { hp: 80, atk: 82, def: 83, spd: 80, spc: 100 },
      baseExp: 208, growth: 'medium_slow', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'growl'], [1, 'leech_seed'], [1, 'vine_whip'], [7, 'leech_seed'], [13, 'vine_whip'], [22, 'poison_powder'], [30, 'razor_leaf'], [43, 'growth'], [55, 'sleep_powder'], [65, 'solar_beam']]
    },
    charmander: {
      dex: 4, name: 'Charmander', types: ['fire'],
      base: { hp: 39, atk: 52, def: 43, spd: 65, spc: 50 },
      baseExp: 65, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'charmeleon', evolveLevel: 16,
      flavor: 'La llama de su cola indica su fuerza vital. Rápido y ofensivo.',
      learnset: [[1, 'scratch'], [1, 'growl'], [9, 'ember'], [15, 'leer'], [22, 'rage'], [30, 'slash'], [38, 'flamethrower'], [46, 'fire_spin']]
    },
    charmeleon: {
      dex: 5, name: 'Charmeleon', types: ['fire'],
      base: { hp: 58, atk: 64, def: 58, spd: 80, spc: 65 },
      baseExp: 142, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'charizard', evolveLevel: 36,
      learnset: [[1, 'scratch'], [1, 'growl'], [1, 'ember'], [9, 'ember'], [15, 'leer'], [24, 'rage'], [33, 'slash'], [42, 'flamethrower'], [56, 'fire_spin']]
    },
    charizard: {
      dex: 6, name: 'Charizard', types: ['fire', 'flying'],
      base: { hp: 78, atk: 84, def: 78, spd: 100, spc: 85 },
      baseExp: 209, growth: 'medium_slow', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'scratch'], [1, 'growl'], [1, 'ember'], [1, 'leer'], [9, 'ember'], [15, 'leer'], [24, 'rage'], [36, 'slash'], [46, 'flamethrower'], [55, 'fire_spin']]
    },
    squirtle: {
      dex: 7, name: 'Squirtle', types: ['water'],
      base: { hp: 44, atk: 48, def: 65, spd: 43, spc: 50 },
      baseExp: 66, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'wartortle', evolveLevel: 16,
      flavor: 'Se refugia en su caparazón y contraataca con chorros de agua. Muy defensivo.',
      learnset: [[1, 'tackle'], [1, 'tail_whip'], [8, 'bubble'], [15, 'water_gun'], [22, 'bite'], [28, 'withdraw'], [35, 'skull_bash'], [42, 'hydro_pump']]
    },
    wartortle: {
      dex: 8, name: 'Wartortle', types: ['water'],
      base: { hp: 59, atk: 63, def: 80, spd: 58, spc: 65 },
      baseExp: 143, growth: 'medium_slow', catchRate: 45,
      evolvesTo: 'blastoise', evolveLevel: 36,
      learnset: [[1, 'tackle'], [1, 'tail_whip'], [1, 'bubble'], [8, 'bubble'], [15, 'water_gun'], [24, 'bite'], [31, 'withdraw'], [39, 'skull_bash'], [47, 'hydro_pump']]
    },
    blastoise: {
      dex: 9, name: 'Blastoise', types: ['water'],
      base: { hp: 79, atk: 83, def: 100, spd: 78, spc: 85 },
      baseExp: 210, growth: 'medium_slow', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'tail_whip'], [1, 'bubble'], [1, 'water_gun'], [8, 'bubble'], [15, 'water_gun'], [24, 'bite'], [31, 'withdraw'], [42, 'skull_bash'], [52, 'hydro_pump']]
    },

    /* ---------- Ruta 1 y Bosque Verde (con sus evoluciones) ---------- */
    caterpie: {
      dex: 10, name: 'Caterpie', types: ['bug'],
      base: { hp: 45, atk: 30, def: 35, spd: 45, spc: 20 },
      baseExp: 53, growth: 'medium_fast', catchRate: 255,
      evolvesTo: 'metapod', evolveLevel: 7,
      learnset: [[1, 'tackle'], [1, 'string_shot']]
    },
    metapod: {
      dex: 11, name: 'Metapod', types: ['bug'],
      base: { hp: 50, atk: 20, def: 55, spd: 30, spc: 25 },
      baseExp: 72, growth: 'medium_fast', catchRate: 120,
      evolvesTo: 'butterfree', evolveLevel: 10,
      learnset: [[1, 'harden'], [7, 'harden']]
    },
    butterfree: {
      dex: 12, name: 'Butterfree', types: ['bug', 'flying'],
      base: { hp: 60, atk: 45, def: 50, spd: 70, spc: 80 },
      baseExp: 160, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'confusion'], [12, 'confusion'], [15, 'poison_powder'], [16, 'stun_spore'], [17, 'sleep_powder'], [21, 'supersonic'], [26, 'whirlwind'], [32, 'psybeam']]
    },
    weedle: {
      dex: 13, name: 'Weedle', types: ['bug', 'poison'],
      base: { hp: 40, atk: 35, def: 30, spd: 50, spc: 20 },
      baseExp: 52, growth: 'medium_fast', catchRate: 255,
      evolvesTo: 'kakuna', evolveLevel: 7,
      learnset: [[1, 'poison_sting'], [1, 'string_shot']]
    },
    kakuna: {
      dex: 14, name: 'Kakuna', types: ['bug', 'poison'],
      base: { hp: 45, atk: 25, def: 50, spd: 35, spc: 25 },
      baseExp: 71, growth: 'medium_fast', catchRate: 120,
      evolvesTo: 'beedrill', evolveLevel: 10,
      learnset: [[1, 'harden'], [7, 'harden']]
    },
    beedrill: {
      dex: 15, name: 'Beedrill', types: ['bug', 'poison'],
      base: { hp: 65, atk: 80, def: 40, spd: 75, spc: 45 },
      baseExp: 159, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'fury_attack'], [12, 'fury_attack'], [16, 'focus_energy'], [20, 'twineedle'], [25, 'rage'], [30, 'pin_missile'], [35, 'agility']]
    },
    pidgey: {
      dex: 16, name: 'Pidgey', types: ['normal', 'flying'],
      base: { hp: 40, atk: 45, def: 40, spd: 56, spc: 35 },
      baseExp: 55, growth: 'medium_slow', catchRate: 255,
      evolvesTo: 'pidgeotto', evolveLevel: 18,
      learnset: [[1, 'gust'], [5, 'sand_attack'], [12, 'quick_attack'], [19, 'whirlwind'], [28, 'wing_attack'], [36, 'agility']]
    },
    pidgeotto: {
      dex: 17, name: 'Pidgeotto', types: ['normal', 'flying'],
      base: { hp: 63, atk: 60, def: 55, spd: 71, spc: 50 },
      baseExp: 113, growth: 'medium_slow', catchRate: 120,
      evolvesTo: 'pidgeot', evolveLevel: 36,
      learnset: [[1, 'gust'], [1, 'sand_attack'], [5, 'sand_attack'], [12, 'quick_attack'], [21, 'whirlwind'], [31, 'wing_attack'], [40, 'agility']]
    },
    pidgeot: {
      dex: 18, name: 'Pidgeot', types: ['normal', 'flying'],
      base: { hp: 83, atk: 80, def: 75, spd: 91, spc: 70 },
      baseExp: 172, growth: 'medium_slow', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'gust'], [1, 'sand_attack'], [1, 'quick_attack'], [5, 'sand_attack'], [12, 'quick_attack'], [21, 'whirlwind'], [31, 'wing_attack'], [44, 'agility']]
    },
    rattata: {
      dex: 19, name: 'Rattata', types: ['normal'],
      base: { hp: 30, atk: 56, def: 35, spd: 72, spc: 25 },
      baseExp: 57, growth: 'medium_fast', catchRate: 255,
      evolvesTo: 'raticate', evolveLevel: 20,
      learnset: [[1, 'tackle'], [1, 'tail_whip'], [7, 'quick_attack'], [14, 'hyper_fang'], [23, 'focus_energy'], [34, 'super_fang']]
    },
    raticate: {
      dex: 20, name: 'Raticate', types: ['normal'],
      base: { hp: 55, atk: 81, def: 60, spd: 97, spc: 50 },
      baseExp: 116, growth: 'medium_fast', catchRate: 127,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'tail_whip'], [1, 'quick_attack'], [7, 'quick_attack'], [14, 'hyper_fang'], [27, 'focus_energy'], [41, 'super_fang']]
    },
    pikachu: {
      dex: 25, name: 'Pikachu', types: ['electric'],
      base: { hp: 35, atk: 55, def: 30, spd: 90, spc: 50 },
      baseExp: 82, growth: 'medium_fast', catchRate: 190,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'thunder_shock'], [1, 'growl'], [9, 'thunder_wave'], [16, 'quick_attack'], [26, 'swift'], [33, 'agility'], [43, 'thunder']]
    },
    raichu: {
      dex: 26, name: 'Raichu', types: ['electric'], trainerOnly: true,
      base: { hp: 60, atk: 90, def: 55, spd: 100, spc: 90 },
      baseExp: 122, growth: 'medium_fast', catchRate: 75,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'thunder_shock'], [1, 'growl'], [1, 'thunder_wave']]
    },

    /* ---------- Monte Moon ---------- */
    clefairy: {
      dex: 35, name: 'Clefairy', types: ['normal'],
      base: { hp: 70, atk: 45, def: 48, spd: 35, spc: 60 },
      baseExp: 68, growth: 'fast', catchRate: 150,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'pound'], [1, 'growl'], [13, 'sing'], [18, 'double_slap'], [24, 'minimize'], [39, 'defense_curl']]
    },
    jigglypuff: {
      dex: 39, name: 'Jigglypuff', types: ['normal'],
      base: { hp: 115, atk: 45, def: 20, spd: 20, spc: 25 },
      baseExp: 76, growth: 'fast', catchRate: 170,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'sing'], [9, 'pound'], [19, 'defense_curl'], [24, 'double_slap'], [29, 'rest'], [34, 'body_slam'], [39, 'double_edge']]
    },
    zubat: {
      dex: 41, name: 'Zubat', types: ['poison', 'flying'],
      base: { hp: 40, atk: 45, def: 35, spd: 55, spc: 40 },
      baseExp: 54, growth: 'medium_fast', catchRate: 255,
      evolvesTo: 'golbat', evolveLevel: 22,
      learnset: [[1, 'leech_life'], [10, 'supersonic'], [15, 'bite'], [21, 'confuse_ray'], [28, 'wing_attack']]
    },
    golbat: {
      dex: 42, name: 'Golbat', types: ['poison', 'flying'],
      base: { hp: 75, atk: 80, def: 70, spd: 90, spc: 75 },
      baseExp: 171, growth: 'medium_fast', catchRate: 90,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'leech_life'], [1, 'screech'], [1, 'supersonic'], [10, 'supersonic'], [15, 'bite'], [21, 'confuse_ray'], [32, 'wing_attack']]
    },
    paras: {
      dex: 46, name: 'Paras', types: ['bug', 'grass'],
      base: { hp: 35, atk: 70, def: 55, spd: 25, spc: 55 },
      baseExp: 70, growth: 'medium_fast', catchRate: 190,
      evolvesTo: 'parasect', evolveLevel: 24,
      learnset: [[1, 'scratch'], [13, 'stun_spore'], [20, 'leech_life'], [27, 'spore'], [34, 'slash'], [41, 'growth']]
    },
    parasect: {
      dex: 47, name: 'Parasect', types: ['bug', 'grass'],
      base: { hp: 60, atk: 95, def: 80, spd: 30, spc: 80 },
      baseExp: 128, growth: 'medium_fast', catchRate: 75,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'scratch'], [1, 'stun_spore'], [1, 'leech_life'], [13, 'stun_spore'], [20, 'leech_life'], [30, 'spore'], [39, 'slash'], [48, 'growth']]
    },
    geodude: {
      dex: 74, name: 'Geodude', types: ['rock', 'ground'],
      base: { hp: 40, atk: 80, def: 100, spd: 20, spc: 30 },
      baseExp: 86, growth: 'medium_slow', catchRate: 255,
      evolvesTo: 'graveler', evolveLevel: 25,
      learnset: [[1, 'tackle'], [11, 'defense_curl'], [16, 'rock_throw'], [21, 'self_destruct'], [26, 'harden'], [31, 'earthquake'], [36, 'explosion']]
    },
    graveler: {
      dex: 75, name: 'Graveler', types: ['rock', 'ground'],
      base: { hp: 55, atk: 95, def: 115, spd: 35, spc: 45 },
      baseExp: 134, growth: 'medium_slow', catchRate: 120,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'defense_curl'], [11, 'defense_curl'], [16, 'rock_throw'], [21, 'self_destruct'], [29, 'harden'], [36, 'earthquake'], [43, 'explosion']]
    },
    onix: {
      dex: 95, name: 'Onix', types: ['rock', 'ground'], trainerOnly: true,
      base: { hp: 35, atk: 45, def: 160, spd: 70, spc: 30 },
      baseExp: 108, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'screech'], [19, 'rock_throw'], [25, 'rage'], [33, 'slam'], [43, 'harden']]
    },

    /* ---------- Ruta 24 ---------- */
    abra: {
      dex: 63, name: 'Abra', types: ['psychic'],
      base: { hp: 25, atk: 20, def: 15, spd: 90, spc: 105 },
      baseExp: 73, growth: 'medium_slow', catchRate: 200,
      evolvesTo: 'kadabra', evolveLevel: 16,
      learnset: [[1, 'teleport']]
    },
    kadabra: {
      dex: 64, name: 'Kadabra', types: ['psychic'],
      base: { hp: 40, atk: 35, def: 30, spd: 105, spc: 120 },
      baseExp: 145, growth: 'medium_slow', catchRate: 100,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'teleport'], [16, 'confusion'], [27, 'psybeam'], [31, 'recover'], [38, 'psychic_move']]
    },
    oddish: {
      dex: 43, name: 'Oddish', types: ['grass', 'poison'],
      base: { hp: 45, atk: 50, def: 55, spd: 30, spc: 75 },
      baseExp: 78, growth: 'medium_slow', catchRate: 255,
      evolvesTo: 'gloom', evolveLevel: 21,
      learnset: [[1, 'absorb'], [15, 'poison_powder'], [17, 'stun_spore'], [19, 'sleep_powder'], [24, 'acid'], [33, 'petal_dance'], [46, 'solar_beam']]
    },
    gloom: {
      dex: 44, name: 'Gloom', types: ['grass', 'poison'],
      base: { hp: 60, atk: 65, def: 70, spd: 40, spc: 85 },
      baseExp: 132, growth: 'medium_slow', catchRate: 120,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'absorb'], [1, 'poison_powder'], [1, 'stun_spore'], [15, 'poison_powder'], [17, 'stun_spore'], [19, 'sleep_powder'], [28, 'acid'], [38, 'petal_dance'], [52, 'solar_beam']]
    },
    bellsprout: {
      dex: 69, name: 'Bellsprout', types: ['grass', 'poison'],
      base: { hp: 50, atk: 75, def: 35, spd: 40, spc: 70 },
      baseExp: 84, growth: 'medium_slow', catchRate: 255,
      evolvesTo: 'weepinbell', evolveLevel: 21,
      learnset: [[1, 'vine_whip'], [1, 'growth'], [15, 'poison_powder'], [18, 'sleep_powder'], [21, 'stun_spore'], [26, 'acid'], [33, 'razor_leaf'], [42, 'slam']]
    },
    weepinbell: {
      dex: 70, name: 'Weepinbell', types: ['grass', 'poison'],
      base: { hp: 65, atk: 90, def: 50, spd: 55, spc: 85 },
      baseExp: 151, growth: 'medium_slow', catchRate: 120,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'vine_whip'], [1, 'growth'], [15, 'poison_powder'], [18, 'sleep_powder'], [23, 'stun_spore'], [29, 'acid'], [38, 'razor_leaf'], [49, 'slam']]
    },
    psyduck: {
      dex: 54, name: 'Psyduck', types: ['water'],
      base: { hp: 50, atk: 52, def: 48, spd: 55, spc: 50 },
      baseExp: 80, growth: 'medium_fast', catchRate: 190,
      evolvesTo: 'golduck', evolveLevel: 33,
      learnset: [[1, 'scratch'], [28, 'tail_whip'], [36, 'confusion'], [43, 'fury_swipes'], [52, 'hydro_pump']]
    },
    golduck: {
      dex: 55, name: 'Golduck', types: ['water'],
      base: { hp: 80, atk: 82, def: 78, spd: 85, spc: 80 },
      baseExp: 174, growth: 'medium_fast', catchRate: 75,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'scratch'], [1, 'tail_whip'], [28, 'tail_whip'], [39, 'confusion'], [48, 'fury_swipes'], [59, 'hydro_pump']]
    },
    meowth: {
      dex: 52, name: 'Meowth', types: ['normal'],
      base: { hp: 40, atk: 45, def: 35, spd: 90, spc: 40 },
      baseExp: 69, growth: 'medium_fast', catchRate: 255,
      evolvesTo: 'persian', evolveLevel: 28,
      learnset: [[1, 'scratch'], [1, 'growl'], [12, 'bite'], [17, 'pay_day'], [24, 'screech'], [33, 'fury_swipes'], [44, 'slash']]
    },
    persian: {
      dex: 53, name: 'Persian', types: ['normal'],
      base: { hp: 65, atk: 70, def: 60, spd: 115, spc: 65 },
      baseExp: 148, growth: 'medium_fast', catchRate: 90,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'scratch'], [1, 'growl'], [1, 'bite'], [1, 'screech'], [12, 'bite'], [17, 'pay_day'], [24, 'screech'], [37, 'fury_swipes'], [51, 'slash']]
    },
    eevee: {
      dex: 133, name: 'Eevee', types: ['normal'],
      base: { hp: 55, atk: 55, def: 50, spd: 55, spc: 65 },
      baseExp: 92, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'sand_attack'], [27, 'quick_attack'], [31, 'tail_whip'], [37, 'bite'], [45, 'take_down']]
    },

    /* ---------- Túnel Roca ---------- */
    machop: {
      dex: 66, name: 'Machop', types: ['fighting'],
      base: { hp: 70, atk: 80, def: 50, spd: 35, spc: 35 },
      baseExp: 88, growth: 'medium_slow', catchRate: 180,
      evolvesTo: 'machoke', evolveLevel: 28,
      learnset: [[1, 'karate_chop'], [20, 'low_kick'], [25, 'leer'], [32, 'focus_energy'], [39, 'seismic_toss'], [46, 'submission']]
    },
    machoke: {
      dex: 67, name: 'Machoke', types: ['fighting'],
      base: { hp: 80, atk: 100, def: 70, spd: 45, spc: 50 },
      baseExp: 146, growth: 'medium_slow', catchRate: 90,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'karate_chop'], [1, 'low_kick'], [1, 'leer'], [20, 'low_kick'], [25, 'leer'], [36, 'focus_energy'], [44, 'seismic_toss'], [52, 'submission']]
    },
    gastly: {
      dex: 92, name: 'Gastly', types: ['ghost', 'poison'],
      base: { hp: 30, atk: 35, def: 30, spd: 80, spc: 100 },
      baseExp: 95, growth: 'medium_slow', catchRate: 190,
      evolvesTo: 'haunter', evolveLevel: 25,
      learnset: [[1, 'lick'], [1, 'confuse_ray'], [1, 'night_shade'], [27, 'hypnosis']]
    },
    haunter: {
      dex: 93, name: 'Haunter', types: ['ghost', 'poison'],
      base: { hp: 45, atk: 50, def: 45, spd: 95, spc: 115 },
      baseExp: 126, growth: 'medium_slow', catchRate: 90,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'lick'], [1, 'confuse_ray'], [1, 'night_shade'], [29, 'hypnosis']]
    },
    growlithe: {
      dex: 58, name: 'Growlithe', types: ['fire'],
      base: { hp: 55, atk: 70, def: 45, spd: 60, spc: 50 },
      baseExp: 91, growth: 'slow', catchRate: 190,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'bite'], [1, 'roar'], [18, 'ember'], [23, 'leer'], [30, 'take_down'], [39, 'agility'], [50, 'flamethrower']]
    },
    vulpix: {
      dex: 37, name: 'Vulpix', types: ['fire'],
      base: { hp: 38, atk: 41, def: 40, spd: 65, spc: 65 },
      baseExp: 63, growth: 'medium_fast', catchRate: 190,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'ember'], [1, 'tail_whip'], [16, 'quick_attack'], [21, 'roar'], [28, 'confuse_ray'], [35, 'flamethrower'], [42, 'fire_spin']]
    },
    magnemite: {
      dex: 81, name: 'Magnemite', types: ['electric'],
      base: { hp: 25, atk: 35, def: 70, spd: 45, spc: 95 },
      baseExp: 89, growth: 'medium_fast', catchRate: 190,
      evolvesTo: 'magneton', evolveLevel: 30,
      learnset: [[1, 'tackle'], [21, 'sonic_boom'], [25, 'thunder_shock'], [29, 'supersonic'], [35, 'thunder_wave'], [41, 'swift'], [47, 'screech']]
    },
    magneton: {
      dex: 82, name: 'Magneton', types: ['electric'],
      base: { hp: 50, atk: 60, def: 95, spd: 70, spc: 120 },
      baseExp: 161, growth: 'medium_fast', catchRate: 60,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'sonic_boom'], [1, 'thunder_shock'], [21, 'sonic_boom'], [25, 'thunder_shock'], [29, 'supersonic'], [38, 'thunder_wave'], [46, 'swift'], [54, 'screech']]
    },
    electabuzz: {
      dex: 125, name: 'Electabuzz', types: ['electric'],
      base: { hp: 65, atk: 83, def: 57, spd: 105, spc: 85 },
      baseExp: 156, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'quick_attack'], [1, 'leer'], [34, 'thunder_shock'], [37, 'screech'], [42, 'thunder_punch'], [54, 'thunder']]
    },
    magmar: {
      dex: 126, name: 'Magmar', types: ['fire'],
      base: { hp: 65, atk: 95, def: 57, spd: 93, spc: 85 },
      baseExp: 167, growth: 'medium_fast', catchRate: 45,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'ember'], [36, 'leer'], [39, 'confuse_ray'], [43, 'fire_punch'], [48, 'smokescreen'], [52, 'smog'], [55, 'flamethrower']]
    },

    /* ---------- Solo de entrenador (gimnasios) ---------- */
    staryu: {
      dex: 120, name: 'Staryu', types: ['water'], trainerOnly: true,
      base: { hp: 30, atk: 45, def: 55, spd: 85, spc: 70 },
      baseExp: 105, growth: 'slow', catchRate: 225,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [17, 'water_gun'], [22, 'harden'], [27, 'recover'], [32, 'swift'], [37, 'minimize'], [47, 'hydro_pump']]
    },
    starmie: {
      dex: 121, name: 'Starmie', types: ['water', 'psychic'], trainerOnly: true,
      base: { hp: 60, atk: 75, def: 85, spd: 115, spc: 100 },
      baseExp: 207, growth: 'slow', catchRate: 60,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'water_gun'], [1, 'harden']]
    },
    voltorb: {
      dex: 100, name: 'Voltorb', types: ['electric'], trainerOnly: true,
      base: { hp: 40, atk: 30, def: 50, spd: 100, spc: 55 },
      baseExp: 103, growth: 'medium_fast', catchRate: 190,
      evolvesTo: null, evolveLevel: null,
      learnset: [[1, 'tackle'], [1, 'screech'], [17, 'sonic_boom'], [22, 'self_destruct'], [36, 'swift'], [43, 'explosion']]
    }
  },

  /* Orden de los iniciales en la pantalla de selección */
  STARTERS: ['bulbasaur', 'charmander', 'squirtle'],

  /* -------------------------------------------------------------------
     OBJETOS (Poké Tienda / Mochila)
     kind: 'ball' (ratio = multiplicador de captura) · 'potion' (heal = PS)
     sprite: nombre del icono en PokéAPI /sprites/items/<sprite>.png
     ------------------------------------------------------------------- */
  ITEMS: {
    pokeball:    { name: 'Poké Ball',   kind: 'ball',   price: 200,  ratio: 1,   sprite: 'poke-ball',    desc: 'La Ball básica para atrapar Pokémon.' },
    greatball:   { name: 'Super Ball',  kind: 'ball',   price: 600,  ratio: 1.5, sprite: 'great-ball',   desc: 'Mejor índice de captura que la Poké Ball.' },
    ultraball:   { name: 'Ultra Ball',  kind: 'ball',   price: 1200, ratio: 2,   sprite: 'ultra-ball',   desc: 'Ball de alto rendimiento.' },
    potion:      { name: 'Poción',      kind: 'potion', price: 150,  heal: 20,   sprite: 'potion',       desc: 'Restaura 20 PS a un Pokémon.' },
    superpotion: { name: 'Superpoción', kind: 'potion', price: 400,  heal: 50,   sprite: 'super-potion', desc: 'Restaura 50 PS a un Pokémon.' }
  },

  /* Mensajes según los meneos de la Ball antes de escaparse (0, 1, 2 o 3) */
  CATCH_FAIL_TEXT: [
    '¡Oh, no! ¡El Pokémon se ha escapado!',
    '¡Vaya! ¡Parecía que lo habías atrapado!',
    '¡Qué rabia! ¡Casi lo consigues!',
    '¡Rayos! ¡Lo tenías prácticamente atrapado!'
  ],

  /* -------------------------------------------------------------------
     ZONAS Y ENCUENTROS (pesos relativos)
     requires: medalla necesaria para entrar · gym: gimnasio que se puede
     retar desde esta zona · theme: fondo de la arena (style.css)
     ------------------------------------------------------------------- */
  ZONES: {
    route1: {
      icon: '🌿', name: 'Ruta 1', short: 'Ruta 1', levels: 'Nv 2-5', theme: 'route1',
      requires: null, gym: null,
      hint: 'Hierba alta entre Pueblo Paleta y Ciudad Verde.',
      encounters: [
        { species: 'pidgey',  min: 2, max: 5, weight: 55 },
        { species: 'rattata', min: 2, max: 4, weight: 45 }
      ]
    },
    forest: {
      icon: '🌲', name: 'Bosque Verde', short: 'Bosque', levels: 'Nv 3-6', theme: 'forest',
      requires: null, gym: 'brock',
      hint: 'Un laberinto de árboles. Al salir está Ciudad Plateada.',
      encounters: [
        { species: 'caterpie', min: 3, max: 5, weight: 25 },
        { species: 'weedle',   min: 3, max: 5, weight: 30 },
        { species: 'metapod',  min: 4, max: 6, weight: 20 },
        { species: 'kakuna',   min: 4, max: 6, weight: 20 },
        { species: 'pikachu',  min: 3, max: 5, weight: 5 }
      ]
    },
    mtmoon: {
      icon: '⛰️', name: 'Monte Moon', short: 'Mt. Moon', levels: 'Nv 9-14', theme: 'mtmoon',
      requires: 'boulder', gym: 'misty',
      hint: 'Una cueva llena de fósiles y Pokémon caídos del cielo.',
      encounters: [
        { species: 'zubat',      min: 9,  max: 12, weight: 40 },
        { species: 'geodude',    min: 9,  max: 12, weight: 25 },
        { species: 'paras',      min: 10, max: 13, weight: 15 },
        { species: 'jigglypuff', min: 10, max: 14, weight: 12 },
        { species: 'clefairy',   min: 11, max: 14, weight: 8 }
      ]
    },
    route24: {
      icon: '🌉', name: 'Ruta 24', short: 'Ruta 24', levels: 'Nv 15-21', theme: 'route24',
      requires: 'cascade', gym: 'surge',
      hint: 'El Puente Pepita, al norte de Ciudad Celeste.',
      encounters: [
        { species: 'oddish',     min: 15, max: 19, weight: 20 },
        { species: 'bellsprout', min: 15, max: 19, weight: 20 },
        { species: 'meowth',     min: 16, max: 21, weight: 20 },
        { species: 'abra',       min: 15, max: 17, weight: 15 },
        { species: 'psyduck',    min: 16, max: 20, weight: 22 },
        { species: 'eevee',      min: 18, max: 21, weight: 3 }
      ]
    },
    rocktunnel: {
      icon: '🕳️', name: 'Túnel Roca', short: 'Túnel', levels: 'Nv 22-30', theme: 'rocktunnel',
      requires: 'thunder', gym: null,
      hint: 'Un túnel oscurísimo. Hay que andar con mucho cuidado.',
      encounters: [
        { species: 'machop',     min: 22, max: 26, weight: 22 },
        { species: 'magnemite',  min: 22, max: 28, weight: 20 },
        { species: 'growlithe',  min: 22, max: 27, weight: 16 },
        { species: 'vulpix',     min: 22, max: 27, weight: 16 },
        { species: 'gastly',     min: 22, max: 26, weight: 16 },
        { species: 'electabuzz', min: 26, max: 30, weight: 5 },
        { species: 'magmar',     min: 26, max: 30, weight: 5 }
      ]
    }
  },

  /* -------------------------------------------------------------------
     MEDALLAS (shape: dibujo de la medalla en el juego)
     ------------------------------------------------------------------- */
  BADGES: {
    boulder: { name: 'Medalla Roca',    color: '#a9b0bb', shape: 'octagon' },
    cascade: { name: 'Medalla Cascada', color: '#4fa8ff', shape: 'drop' },
    thunder: { name: 'Medalla Trueno',  color: '#ffb020', shape: 'sun' }
  },

  /* -------------------------------------------------------------------
     GIMNASIOS (combates de entrenador)
     team: Pokémon del líder (con sus movimientos de Rojo/Azul adaptados)
     requires: medalla necesaria · unlocks: zona que desbloquea
     ------------------------------------------------------------------- */
  GYMS: {
    brock: {
      leader: 'Brock', city: 'Ciudad Plateada', type: 'rock', badge: 'boulder',
      reward: 1500, requires: null, unlocks: 'mtmoon', theme: 'rock',
      intro: '¡Soy Brock, Líder de Ciudad Plateada! Mi defensa es dura como la roca. ¡Adelante!',
      rematch: '¿Otra vez por aquí? ¡Mis rocas te estaban esperando!',
      defeat: 'Te he subestimado... ¡Eres un gran Entrenador!',
      team: [
        { species: 'geodude', level: 12, moves: ['tackle', 'defense_curl'] },
        { species: 'onix',    level: 14, moves: ['tackle', 'screech', 'rock_throw'] }
      ]
    },
    misty: {
      leader: 'Misty', city: 'Ciudad Celeste', type: 'water', badge: 'cascade',
      reward: 3000, requires: 'boulder', unlocks: 'route24', theme: 'water',
      intro: '¡Soy Misty, la sirena de Ciudad Celeste! Mi estrategia es el ataque total con Pokémon de agua.',
      rematch: '¡Has vuelto! Esta vez mis Pokémon no se lo pondrán tan fácil.',
      defeat: '¡Uf! Eres demasiado bueno... ¡Está bien, has ganado!',
      team: [
        { species: 'staryu',  level: 18, moves: ['tackle', 'water_gun'] },
        { species: 'starmie', level: 21, moves: ['tackle', 'water_gun', 'bubblebeam'] }
      ]
    },
    surge: {
      leader: 'Lt. Surge', city: 'Ciudad Carmín', type: 'electric', badge: 'thunder',
      reward: 5000, requires: 'cascade', unlocks: 'rocktunnel', theme: 'electric',
      intro: '¡Eh, chaval! ¡Los Pokémon eléctricos me salvaron en la guerra! ¡Te voy a electrocutar!',
      rematch: '¡Vaya, vaya! ¿Quieres otra descarga? ¡Adelante!',
      defeat: '¡Uaaah! ¡Eres electrizante, chaval!',
      team: [
        { species: 'voltorb', level: 21, moves: ['tackle', 'screech', 'sonic_boom'] },
        { species: 'pikachu', level: 18, moves: ['thunder_shock', 'growl', 'thunder_wave', 'quick_attack'] },
        { species: 'raichu',  level: 24, moves: ['thunderbolt', 'growl', 'thunder_wave', 'quick_attack'] }
      ]
    }
  },

  /* Orden del mapa de Kanto: zonas y gimnasios intercalados */
  MAP: [
    { kind: 'zone', id: 'route1' },
    { kind: 'zone', id: 'forest' },
    { kind: 'gym',  id: 'brock' },
    { kind: 'zone', id: 'mtmoon' },
    { kind: 'gym',  id: 'misty' },
    { kind: 'zone', id: 'route24' },
    { kind: 'gym',  id: 'surge' },
    { kind: 'zone', id: 'rocktunnel' }
  ]
};
