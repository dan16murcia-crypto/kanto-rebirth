'use strict';
/* =====================================================================
   data.js — SOLO DATOS (sin lógica)
   Kanto Rebirth · RPG por turnos inspirado en Pokémon 1ª Gen · FASE 4
   ---------------------------------------------------------------------
   Todo lo que hay aquí es configuración pura: tablas, números y textos.
   El motor (game.js) lee este objeto global DATA.
   Todos los precios, probabilidades, multiplicadores y límites están
   en CONFIG. Las tablas (Pokédex, zonas, objetos…) van debajo.
   ===================================================================== */

const DATA = {

  /* -------------------------------------------------------------------
     CONFIGURACIÓN GENERAL Y BALANCE
     ------------------------------------------------------------------- */
  CONFIG: {
    starterLevel: 5,
    maxLevel: 100,               // nivel máximo de TUS Pokémon sin Ascensión (los rivales pueden superarlo)
    dexTotal: 649,               // Pokédex completa: Kanto en data.js + Gen 2-5 cargados desde PokéAPI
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
    startMoney: 500,
    startBalls: 5,
    maxMoney: 99999999,
    moneyBase: 10,           // ₽ por victoria salvaje = (moneyBase + nivel · moneyPerLevel) · multiplicadores
    moneyPerLevel: 18,
    variantMoneyMult: 2,     // x2 si es Shiny, x2 si es Alfa (x4 si es Shiny Alfa)
    releaseBase: 20,         // ₽ al liberar = (releaseBase + nivel · releasePerLevel) · multiplicadores
    releasePerLevel: 8,
    releaseShinyMult: 3,
    releaseAlphaMult: 2,
    paydayPerLevel: 2,       // Día de Pago: monedas = nivel del usuario · 2 por uso
    stackMax: 999,           // máximo de unidades de un objeto en la Mochila

    /* ---- Captura ---- */
    catchStatusBonus: { slp: 2, frz: 2, par: 1.5, psn: 1.5, brn: 1.5 },

    /* ---- Combate ---- */
    confusionTurns: [2, 5],
    confusionSelfHitPct: 50,
    thawChance: 20,          // % de descongelarse en cada turno
    rareWeightMax: 6,        // encuentros con peso ≤ 6 cuentan como "raros" para el Incienso Raro

    /* ---- Gimnasios / entrenadores ---- */
    trainerExpMult: 1.5,
    trainerDVs: { atk: 9, def: 8, spd: 8, spc: 8 },
    gymRematchMoneyMult: 0.5,    // revancha de gimnasio: 50 % del premio en ₽ (EXP completa)

    /* ---- Liga Pokémon ---- */
    leagueRematchMoneyMult: 1,   // la Liga paga siempre el premio completo (para farmear)
    championBonus: 25000,        // extra al proclamarte Campeón

    /* ---- Cueva Celeste (endgame escalable) ---- */
    caveLevelPerFloor: 15,       // cada piso suma +15 niveles a los rivales
    caveLootPerFloor: 0.5,       // cada piso suma +50 % de ₽ y EXP
    caveWinsToUnlock: 5,         // victorias en un piso para desbloquear el siguiente
    caveMaxFloor: 99,

    /* ---- Renacimiento (Prestigio ★) ---- */
    rebirthBaseLevel: 20,
    rebirthLevelStep: 5,
    rebirthReqCap: 100,          // el nivel exigido para renacer nunca pasa de 100 (★ infinitas)
    rebirthLevel: 1,
    rebirthStatBonus: 0.20,
    rebirthExpBonus: 0.35,
    rebirthShinyChance: 10,      // % de despertar Shiny (si no lo era)
    rebirthAlphaChance: 5,       // % de despertar Alfa (si no lo era)
    inheritSlotsMax: 2,          // huecos de movimiento heredado (1 de serie, 2 comprando el extra)
    inheritSlotPrice: 80000,

    /* ---- Objetos ---- */
    reviveRatio: 0.5,            // Revivir devuelve el 50 % de los PS
    vitaminMax: 30,              // dosis máximas por estadística y Pokémon
    vitaminBonus: 0.03,          // +3 % a esa estadística por dosis (se conserva al renacer)
    expShareRatio: 0.5,          // Repartir EXP: el portador recibe el 50 % aunque no combata
    luckyEggMult: 1.5,
    leftoversRatio: 0.08,
    lifeOrbDamage: 1.3,
    lifeOrbRecoil: 0.10,
    scopeLensMult: 2,
    amuletCoinMult: 1.5,
    lureDurations: { rare: 10, alpha: 5, shiny: 10 },
    shinyIncenseMult: 5,

    xlCandyLevels: 10,           // Caramelo XL: +10 niveles de golpe

    /* ---- Ascensión (💎): rompe el techo de nivel ---- */
    ascension: {
      minStars: 10,              // ★ mínimas para ascender
      levelStep: 50,             // +50 niveles de techo por rango (Nv 150, 200, 250…)
      statMult: 1.5,             // x1,5 a todas las estadísticas por cada 💎 (multiplicativo)
      baseCost: 1000000,         // 💎1 = 1.000.000 ₽ …
      costMult: 2,               // … y x2 por cada rango siguiente
      shardsBase: 3,             // Fragmentos de Ascensión: 3 para 💎1 …
      shardsStep: 2              // … +2 por cada rango siguiente (5, 7, 9…)
    },

    /* ---- Tutor de MTs ---- */
    tmCompatibility: 'type',     // 'type' = solo Pokémon de tipos compatibles · 'all' = cualquiera (builds rotas)

    /* ---- Talentos (habilidades pasivas) ---- */
    talentRerollPrice: 25000,
    talent: {
      vampirePct: 0.15,
      doubleStrikeChance: 20,
      critFuryMult: 1.25,        // los críticos pasan de x2 a x2,5
      staticShieldChance: 20,
      treasureMult: 2,
      coldMindSeBonus: 0.15,
      warCryBonus: 0.15
    },

    /* ---- Mazmorras "Mundo Misterioso" (dungeon.js) ---- */
    dungeon: {
      pokeApi: 'https://pokeapi.co/api/v2/',                                              // fuente principal
      pokeApiMirror: 'https://raw.githubusercontent.com/PokeAPI/api-data/master/data/api/v2/', // espejo oficial (JSON estático)
      speciesPerRun: 12,         // especies distintas que pueblan una expedición
      followersMax: 3,           // aliados reclutados que te siguen por el mapa
      bagMax: 16,                // capacidad de la Bolsa de Mazmorra
      startKit: { apple: 1, oranberry: 2 },
      bellyMax: 100,
      bellyPerTurn: 0.1,         // la Tripa baja 1 punto cada 10 turnos
      starvePct: 0.03,           // con la Tripa a 0 pierdes un 3 % de PS por turno
      regenPct: 0.01,            // al caminar se recupera un 1 % de PS por turno
      statusTurns: [4, 8],       // duración de los estados alterados en la mazmorra
      poisonPct: 0.04,
      mapW: 44, mapH: 34,
      roomsMin: 5, roomsMax: 8,
      enemiesPerFloor: [4, 7],
      spawnEvery: 30,            // turnos entre apariciones nuevas
      maxEnemies: 10,
      itemsPerFloor: [5, 8],
      moneyPile: [0.4, 1.2],     // montones de ₽: nivel · 200 · (aleatorio en este rango)
      trapsPerFloor: [3, 6],
      monsterHouseChance: 18,    // % de que un piso tenga Casa de Monstruos
      shopChance: 22,            // % de que un piso tenga Mercader Kecleon
      shopPriceMult: 1,
      projectileRange: 4,
      areaRadius: 2,
      basicPower: 30,            // Ataque básico (sin PP)
      expMult: 1,
      expShareParty: 0.25,       // el resto del equipo aprende un 25 %
      recruitBase: 12,           // % de reclutamiento al derrotar a un salvaje
      recruitBoss: 70,           // % de reclutamiento del Jefe derrotado
      recruitLegendMult: 0.5,    // los legendarios salvajes son más difíciles de reclutar
      friendRibbonBonus: 15,     // Lazo Amistad: +15 puntos
      hunterWinsPerRank: 10,     // Rango de Cazador: 1 rango cada 10 victorias (Incursiones + Mazmorras)
      hunterRecruitPerRank: 2,   // +2 % de reclutamiento por rango
      hunterMoneyPerRank: 0.05,  // +5 % de ₽ por rango
      friendLevel: 25,           // evoluciones por amistad/hora/lugar → por nivel
      stoneLevel: 35,            // piedras que no existen en Kanto (Alba, Noche…) → por nivel
      bossLevelBonus: 5,
      bossShield: { atPct: 50, reduction: 0.6, turns: 3, stunTurns: 1 },
      tiers: {
        t1:    { name: 'Tier 1', level: 50,  floors: 3, price: 30000,   shards: 1,  bossHp: 4, legend: false, money: 60000,   exclusive: 0,  serum: 0,  scroll: 0,  mythic: 0 },
        t2:    { name: 'Tier 2', level: 100, floors: 4, price: 100000,  shards: 2,  bossHp: 4, legend: false, money: 180000,  exclusive: 12, serum: 4,  scroll: 4,  mythic: 4 },
        t3:    { name: 'Tier 3', level: 180, floors: 5, price: 350000,  shards: 4,  bossHp: 5, legend: false, money: 500000,  exclusive: 25, serum: 8,  scroll: 8,  mythic: 10 },
        t4:    { name: 'Tier 4', level: 260, floors: 6, price: 750000,  shards: 7,  bossHp: 5, legend: true,  money: 1100000, exclusive: 40, serum: 14, scroll: 14, mythic: 18 },
        omega: { name: 'Omega',  level: 0,   floors: 6, price: 1500000, shards: 12, bossHp: 6, legend: true,  money: 2500000, exclusive: 60, serum: 25, scroll: 22, mythic: 30, omega: true }
      },
      floorShardChance: { t1: 4, t2: 8, t3: 12, t4: 18, omega: 25 },   // % por piso de encontrar un Fragmento en el suelo
      tmChance: 35,
      mutators: {
        tough:  { name: 'Piel Dura',        icon: '🪨', desc: 'Los rivales reciben un 35 % menos de daño.' },
        speed:  { name: 'Velocidad x2',     icon: '💨', desc: 'Los rivales actúan dos veces por turno.' },
        toxic:  { name: 'Tormenta Tóxica',  icon: '☣️', desc: 'Cada 4 turnos todos (salvo Veneno y Acero) pierden un 5 % de PS.' },
        loot:   { name: 'Botín x2',         icon: '💰', desc: 'Dinero y objetos del suelo duplicados.' }
      },
      mutatorValues: { toughReduction: 0.35, toxicEvery: 4, toxicPct: 0.05, lootMult: 2 },
      mythicHeld: { sashOnce: true, limitCritMult: 1.5, limitDefIgnore: 0.25, prismDamage: 1.35 }
    }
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
    dragon:   { name: 'Dragón',    color: '#7038F8' },
    dark:     { name: 'Siniestro', color: '#705848' },
    steel:    { name: 'Acero',     color: '#B8B8D0' }
  },

  /* En la 1ª Gen la categoría física/especial depende del TIPO del movimiento. */
  SPECIAL_TYPES: ['fire', 'water', 'electric', 'grass', 'ice', 'psychic', 'dragon', 'dark'],

  /* -------------------------------------------------------------------
     TABLA DE EFECTIVIDAD REAL DE 1ª GENERACIÓN (Rojo/Azul)
     ------------------------------------------------------------------- */
  TYPE_CHART: {
    normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
    fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice:      { water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2 },
    poison:   { grass: 2, poison: 0.5, ground: 0.5, bug: 2, rock: 0.5, ghost: 0.5, steel: 0 },
    ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 2, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5 },
    rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost:    { normal: 0, psychic: 0, ghost: 2, dark: 0.5, steel: 0.5 },
    dragon:   { dragon: 2, steel: 0.5 },
    /* Gen 2-5: Siniestro y Acero con sus relaciones clásicas de 5ª Gen */
    dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 },
    steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5 }
  },

  STATUS: {
    psn: { short: 'ENV', adj: 'envenenado', inflict: 'ha sido envenenado',                         color: '#A040A0' },
    tox: { short: 'ENV', adj: 'envenenado', inflict: 'ha sido gravemente envenenado',              color: '#7a2f7a' },
    brn: { short: 'QUE', adj: 'quemado',    inflict: 'se ha quemado',                              color: '#F08030' },
    par: { short: 'PAR', adj: 'paralizado', inflict: 'está paralizado. ¡Quizás no pueda moverse',  color: '#D8B020' },
    slp: { short: 'DOR', adj: 'dormido',    inflict: 'se ha dormido',                              color: '#8890A0' },
    frz: { short: 'CON', adj: 'congelado',  inflict: 'se ha congelado',                            color: '#5ab8d8' }
  },

  STAT_NAMES: {
    atk: 'el Ataque', def: 'la Defensa', spd: 'la Velocidad',
    spc: 'el Especial', acc: 'la Precisión', eva: 'la Evasión'
  },
  STAT_SHORT: { hp: 'PS', atk: 'ATQ', def: 'DEF', spd: 'VEL', spc: 'ESP', acc: 'PRE', eva: 'EVA' },

  /* -------------------------------------------------------------------
     MOVIMIENTOS (valores de 1ª Gen; algunos simplificados)
     power: 0 = estado · acc: null = no falla · priority · highCrit
     charge: texto del turno de carga · recharge: turno de descanso tras usarlo
     hits: nº de golpes (fijo o [mín, máx]) · drain · recoil · selfKO
     fixedDamage · levelDamage · psywave · dreamEater (solo contra dormidos)
     effect.kind: stat · status · confuse · flinch · seed · halfHp · roar ·
       flee · focus · heal · rest · payday · ohko · haze · screen ·
       transform · metronome · splash
     ------------------------------------------------------------------- */
  MOVES: {
    /* ---- Estado: bajar estadísticas del rival ---- */
    growl:         { name: 'Gruñido',         type: 'normal',   power: 0,   acc: 100,  pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'atk', stages: -1 } },
    tail_whip:     { name: 'Látigo',          type: 'normal',   power: 0,   acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1 } },
    leer:          { name: 'Malicioso',       type: 'normal',   power: 0,   acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1 } },
    screech:       { name: 'Chirrido',        type: 'normal',   power: 0,   acc: 85,   pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -2 } },
    sand_attack:   { name: 'Ataque Arena',    type: 'normal',   power: 0,   acc: 100,  pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'acc', stages: -1 } },
    smokescreen:   { name: 'Pantallahumo',    type: 'normal',   power: 0,   acc: 100,  pp: 20, effect: { kind: 'stat', target: 'foe', stat: 'acc', stages: -1 } },
    kinesis:       { name: 'Kinético',        type: 'psychic',  power: 0,   acc: 80,   pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'acc', stages: -1 } },
    string_shot:   { name: 'Disparo Demora',  type: 'bug',      power: 0,   acc: 95,   pp: 40, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1 } },
    /* ---- Estado: subir estadísticas propias ---- */
    harden:        { name: 'Fortaleza',       type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    defense_curl:  { name: 'Rizo Defensa',    type: 'normal',   power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    withdraw:      { name: 'Refugio',         type: 'water',    power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1 } },
    barrier:       { name: 'Barrera',         type: 'psychic',  power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 2 } },
    acid_armor:    { name: 'Armadura Ácida',  type: 'poison',   power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 2 } },
    growth:        { name: 'Desarrollo',      type: 'normal',   power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'spc', stages: 1 } },
    amnesia:       { name: 'Amnesia',         type: 'psychic',  power: 0,   acc: null, pp: 20, effect: { kind: 'stat', target: 'self', stat: 'spc', stages: 2 } },
    sharpen:       { name: 'Afilar',          type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'atk', stages: 1 } },
    meditate:      { name: 'Meditación',      type: 'psychic',  power: 0,   acc: null, pp: 40, effect: { kind: 'stat', target: 'self', stat: 'atk', stages: 1 } },
    swords_dance:  { name: 'Danza Espada',    type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'atk', stages: 2 } },
    agility:       { name: 'Agilidad',        type: 'psychic',  power: 0,   acc: null, pp: 30, effect: { kind: 'stat', target: 'self', stat: 'spd', stages: 2 } },
    minimize:      { name: 'Reducción',       type: 'normal',   power: 0,   acc: null, pp: 20, effect: { kind: 'stat', target: 'self', stat: 'eva', stages: 1 } },
    double_team:   { name: 'Doble Equipo',    type: 'normal',   power: 0,   acc: null, pp: 15, effect: { kind: 'stat', target: 'self', stat: 'eva', stages: 1 } },
    focus_energy:  { name: 'Foco Energía',    type: 'normal',   power: 0,   acc: null, pp: 30, effect: { kind: 'focus' } },
    reflect:       { name: 'Reflejo',         type: 'psychic',  power: 0,   acc: null, pp: 20, effect: { kind: 'screen', screen: 'reflect' } },
    light_screen:  { name: 'Pantalla Luz',    type: 'psychic',  power: 0,   acc: null, pp: 30, effect: { kind: 'screen', screen: 'light' } },
    haze:          { name: 'Niebla',          type: 'ice',      power: 0,   acc: null, pp: 30, effect: { kind: 'haze' } },
    /* ---- Estado: curación ---- */
    recover:       { name: 'Recuperación',    type: 'normal',   power: 0,   acc: null, pp: 20, effect: { kind: 'heal', ratio: 0.5 } },
    soft_boiled:   { name: 'Amortiguador',    type: 'normal',   power: 0,   acc: null, pp: 10, effect: { kind: 'heal', ratio: 0.5 } },
    rest:          { name: 'Descanso',        type: 'psychic',  power: 0,   acc: null, pp: 10, effect: { kind: 'rest' } },
    /* ---- Estado: alterar al rival ---- */
    leech_seed:    { name: 'Drenadoras',      type: 'grass',    power: 0,   acc: 90,   pp: 10, effect: { kind: 'seed' } },
    poison_powder: { name: 'Polvo Veneno',    type: 'poison',   power: 0,   acc: 75,   pp: 35, effect: { kind: 'status', status: 'psn', chance: 100 } },
    poison_gas:    { name: 'Gas Venenoso',    type: 'poison',   power: 0,   acc: 55,   pp: 40, effect: { kind: 'status', status: 'psn', chance: 100 } },
    toxic:         { name: 'Tóxico',          type: 'poison',   power: 0,   acc: 85,   pp: 10, effect: { kind: 'status', status: 'tox', chance: 100 } },
    stun_spore:    { name: 'Paralizador',     type: 'grass',    power: 0,   acc: 75,   pp: 30, effect: { kind: 'status', status: 'par', chance: 100 } },
    glare:         { name: 'Deslumbrar',      type: 'normal',   power: 0,   acc: 75,   pp: 30, effect: { kind: 'status', status: 'par', chance: 100 } },
    thunder_wave:  { name: 'Onda Trueno',     type: 'electric', power: 0,   acc: 100,  pp: 20, effect: { kind: 'status', status: 'par', chance: 100 } },
    sleep_powder:  { name: 'Somnífero',       type: 'grass',    power: 0,   acc: 75,   pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    spore:         { name: 'Espora',          type: 'grass',    power: 0,   acc: 100,  pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    sing:          { name: 'Canto',           type: 'normal',   power: 0,   acc: 55,   pp: 15, effect: { kind: 'status', status: 'slp', chance: 100 } },
    hypnosis:      { name: 'Hipnosis',        type: 'psychic',  power: 0,   acc: 60,   pp: 20, effect: { kind: 'status', status: 'slp', chance: 100 } },
    lovely_kiss:   { name: 'Beso Amoroso',    type: 'normal',   power: 0,   acc: 75,   pp: 10, effect: { kind: 'status', status: 'slp', chance: 100 } },
    supersonic:    { name: 'Supersónico',     type: 'normal',   power: 0,   acc: 55,   pp: 20, effect: { kind: 'confuse' } },
    confuse_ray:   { name: 'Rayo Confuso',    type: 'ghost',    power: 0,   acc: 100,  pp: 10, effect: { kind: 'confuse' } },
    whirlwind:     { name: 'Remolino',        type: 'normal',   power: 0,   acc: 85,   pp: 20, effect: { kind: 'roar' } },
    roar:          { name: 'Rugido',          type: 'normal',   power: 0,   acc: 100,  pp: 20, effect: { kind: 'roar' } },
    teleport:      { name: 'Teletransporte',  type: 'psychic',  power: 0,   acc: null, pp: 20, effect: { kind: 'flee' } },
    transform:     { name: 'Transformación',  type: 'normal',   power: 0,   acc: null, pp: 10, effect: { kind: 'transform' } },
    metronome:     { name: 'Metrónomo',       type: 'normal',   power: 0,   acc: null, pp: 10, effect: { kind: 'metronome' } },
    splash:        { name: 'Salpicadura',     type: 'normal',   power: 0,   acc: null, pp: 40, effect: { kind: 'splash' } },

    /* ---- Normal ---- */
    tackle:        { name: 'Placaje',         type: 'normal',   power: 35,  acc: 95,   pp: 35 },
    scratch:       { name: 'Arañazo',         type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    pound:         { name: 'Destructor',      type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    gust:          { name: 'Tornado',         type: 'normal',   power: 40,  acc: 100,  pp: 35 },
    quick_attack:  { name: 'Ataque Rápido',   type: 'normal',   power: 40,  acc: 100,  pp: 30, priority: 1 },
    rage:          { name: 'Furia',           type: 'normal',   power: 20,  acc: 100,  pp: 20 },
    constrict:     { name: 'Restricción',     type: 'normal',   power: 10,  acc: 100,  pp: 35, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1, chance: 10 } },
    wrap:          { name: 'Constricción',    type: 'normal',   power: 15,  acc: 85,   pp: 20 },
    bind:          { name: 'Atadura',         type: 'normal',   power: 15,  acc: 75,   pp: 20 },
    vice_grip:     { name: 'Agarre',          type: 'normal',   power: 55,  acc: 100,  pp: 30 },
    cut:           { name: 'Corte',           type: 'normal',   power: 50,  acc: 95,   pp: 30 },
    bite:          { name: 'Mordisco',        type: 'normal',   power: 60,  acc: 100,  pp: 25, effect: { kind: 'flinch', chance: 10 } },
    horn_attack:   { name: 'Cornada',         type: 'normal',   power: 65,  acc: 100,  pp: 25 },
    stomp:         { name: 'Pisotón',         type: 'normal',   power: 65,  acc: 100,  pp: 20, effect: { kind: 'flinch', chance: 30 } },
    headbutt:      { name: 'Golpe Cabeza',    type: 'normal',   power: 70,  acc: 100,  pp: 15, effect: { kind: 'flinch', chance: 30 } },
    slash:         { name: 'Cuchillada',      type: 'normal',   power: 70,  acc: 100,  pp: 20, highCrit: true },
    karate_chop:   { name: 'Golpe Kárate',    type: 'normal',   power: 50,  acc: 100,  pp: 25, highCrit: true },
    swift:         { name: 'Rapidez',         type: 'normal',   power: 60,  acc: null, pp: 20 },
    strength:      { name: 'Fuerza',          type: 'normal',   power: 80,  acc: 100,  pp: 15 },
    slam:          { name: 'Atizar',          type: 'normal',   power: 80,  acc: 75,   pp: 20 },
    mega_punch:    { name: 'Megapuño',        type: 'normal',   power: 80,  acc: 85,   pp: 20 },
    tri_attack:    { name: 'Triataque',       type: 'normal',   power: 80,  acc: 100,  pp: 10 },
    hyper_fang:    { name: 'Hipercolmillo',   type: 'normal',   power: 80,  acc: 90,   pp: 15, effect: { kind: 'flinch', chance: 10 } },
    body_slam:     { name: 'Golpe Cuerpo',    type: 'normal',   power: 85,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 30 } },
    thrash:        { name: 'Golpe',           type: 'normal',   power: 90,  acc: 100,  pp: 20 },
    take_down:     { name: 'Derribo',         type: 'normal',   power: 90,  acc: 85,   pp: 20, recoil: 0.25 },
    double_edge:   { name: 'Doble Filo',      type: 'normal',   power: 100, acc: 100,  pp: 15, recoil: 0.25 },
    egg_bomb:      { name: 'Bomba Huevo',     type: 'normal',   power: 100, acc: 75,   pp: 10 },
    skull_bash:    { name: 'Cabezazo',        type: 'normal',   power: 100, acc: 100,  pp: 15, charge: 'ha agachado la cabeza' },
    mega_kick:     { name: 'Megapatada',      type: 'normal',   power: 120, acc: 75,   pp: 5 },
    hyper_beam:    { name: 'Hiperrayo',       type: 'normal',   power: 150, acc: 90,   pp: 5,  recharge: true },
    sky_attack:    { name: 'Ataque Aéreo',    type: 'flying',   power: 140, acc: 90,   pp: 5,  charge: 'está envuelto en una luz intensa' },
    pay_day:       { name: 'Día de Pago',     type: 'normal',   power: 40,  acc: 100,  pp: 20, effect: { kind: 'payday' } },
    comet_punch:   { name: 'Puño Cometa',     type: 'normal',   power: 18,  acc: 85,   pp: 15, hits: [2, 5] },
    double_slap:   { name: 'Doble Bofetón',   type: 'normal',   power: 15,  acc: 85,   pp: 10, hits: [2, 5] },
    fury_attack:   { name: 'Ataque Furia',    type: 'normal',   power: 15,  acc: 85,   pp: 20, hits: [2, 5] },
    fury_swipes:   { name: 'Golpes Furia',    type: 'normal',   power: 18,  acc: 80,   pp: 15, hits: [2, 5] },
    barrage:       { name: 'Bomba',           type: 'normal',   power: 15,  acc: 85,   pp: 20, hits: [2, 5] },
    spike_cannon:  { name: 'Clavo Cañón',     type: 'normal',   power: 20,  acc: 100,  pp: 15, hits: [2, 5] },
    self_destruct: { name: 'Autodestrucción', type: 'normal',   power: 130, acc: 100,  pp: 5,  selfKO: true },
    explosion:     { name: 'Explosión',       type: 'normal',   power: 170, acc: 100,  pp: 5,  selfKO: true },
    sonic_boom:    { name: 'Bomba Sónica',    type: 'normal',   power: 0,   acc: 90,   pp: 20, fixedDamage: 20 },
    super_fang:    { name: 'Superdiente',     type: 'normal',   power: 0,   acc: 90,   pp: 10, effect: { kind: 'halfHp' } },
    horn_drill:    { name: 'Perforador',      type: 'normal',   power: 0,   acc: 30,   pp: 5,  effect: { kind: 'ohko' } },
    guillotine:    { name: 'Guillotina',      type: 'normal',   power: 0,   acc: 30,   pp: 5,  effect: { kind: 'ohko' } },

    /* ---- Planta ---- */
    vine_whip:     { name: 'Látigo Cepa',     type: 'grass',    power: 35,  acc: 100,  pp: 10 },
    absorb:        { name: 'Absorber',        type: 'grass',    power: 20,  acc: 100,  pp: 20, drain: 0.5 },
    mega_drain:    { name: 'Megaagotar',      type: 'grass',    power: 40,  acc: 100,  pp: 10, drain: 0.5 },
    razor_leaf:    { name: 'Hoja Afilada',    type: 'grass',    power: 55,  acc: 95,   pp: 25, highCrit: true },
    petal_dance:   { name: 'Danza Pétalo',    type: 'grass',    power: 70,  acc: 100,  pp: 20 },
    solar_beam:    { name: 'Rayo Solar',      type: 'grass',    power: 120, acc: 100,  pp: 10, charge: 'está absorbiendo luz' },

    /* ---- Fuego ---- */
    ember:         { name: 'Ascuas',          type: 'fire',     power: 40,  acc: 100,  pp: 25, effect: { kind: 'status', status: 'brn', chance: 10 } },
    fire_spin:     { name: 'Giro Fuego',      type: 'fire',     power: 15,  acc: 70,   pp: 15 },
    fire_punch:    { name: 'Puño Fuego',      type: 'fire',     power: 75,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'brn', chance: 10 } },
    flamethrower:  { name: 'Lanzallamas',     type: 'fire',     power: 95,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'brn', chance: 10 } },
    fire_blast:    { name: 'Llamarada',       type: 'fire',     power: 120, acc: 85,   pp: 5,  effect: { kind: 'status', status: 'brn', chance: 30 } },

    /* ---- Agua ---- */
    bubble:        { name: 'Burbuja',         type: 'water',    power: 20,  acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1, chance: 33 } },
    water_gun:     { name: 'Pistola Agua',    type: 'water',    power: 40,  acc: 100,  pp: 25 },
    clamp:         { name: 'Tenaza',          type: 'water',    power: 35,  acc: 75,   pp: 10 },
    bubblebeam:    { name: 'Rayo Burbuja',    type: 'water',    power: 65,  acc: 100,  pp: 20, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1, chance: 33 } },
    crabhammer:    { name: 'Martillazo',      type: 'water',    power: 90,  acc: 85,   pp: 10, highCrit: true },
    surf:          { name: 'Surf',            type: 'water',    power: 95,  acc: 100,  pp: 15 },
    hydro_pump:    { name: 'Hidrobomba',      type: 'water',    power: 120, acc: 80,   pp: 5 },

    /* ---- Hielo ---- */
    aurora_beam:   { name: 'Rayo Aurora',     type: 'ice',      power: 65,  acc: 100,  pp: 20, effect: { kind: 'stat', target: 'foe', stat: 'atk', stages: -1, chance: 33 } },
    ice_punch:     { name: 'Puño Hielo',      type: 'ice',      power: 75,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'frz', chance: 10 } },
    ice_beam:      { name: 'Rayo Hielo',      type: 'ice',      power: 95,  acc: 100,  pp: 10, effect: { kind: 'status', status: 'frz', chance: 10 } },
    blizzard:      { name: 'Ventisca',        type: 'ice',      power: 120, acc: 90,   pp: 5,  effect: { kind: 'status', status: 'frz', chance: 10 } },

    /* ---- Eléctrico ---- */
    thunder_shock: { name: 'Impactrueno',     type: 'electric', power: 40,  acc: 100,  pp: 30, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunder_punch: { name: 'Puño Trueno',     type: 'electric', power: 75,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunderbolt:   { name: 'Rayo',            type: 'electric', power: 95,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 10 } },
    thunder:       { name: 'Trueno',          type: 'electric', power: 120, acc: 70,   pp: 10, effect: { kind: 'status', status: 'par', chance: 10 } },

    /* ---- Volador ---- */
    peck:          { name: 'Picotazo',        type: 'flying',   power: 35,  acc: 100,  pp: 35 },
    wing_attack:   { name: 'Ataque Ala',      type: 'flying',   power: 35,  acc: 100,  pp: 35 },
    drill_peck:    { name: 'Pico Taladro',    type: 'flying',   power: 80,  acc: 100,  pp: 20 },
    fly:           { name: 'Vuelo',           type: 'flying',   power: 70,  acc: 95,   pp: 15, charge: 'ha volado muy alto' },

    /* ---- Veneno ---- */
    poison_sting:  { name: 'Picotazo Ven',    type: 'poison',   power: 15,  acc: 100,  pp: 35, effect: { kind: 'status', status: 'psn', chance: 20 } },
    smog:          { name: 'Polución',        type: 'poison',   power: 20,  acc: 70,   pp: 20, effect: { kind: 'status', status: 'psn', chance: 40 } },
    acid:          { name: 'Ácido',           type: 'poison',   power: 40,  acc: 100,  pp: 30, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1, chance: 33 } },
    sludge:        { name: 'Residuos',        type: 'poison',   power: 65,  acc: 100,  pp: 20, effect: { kind: 'status', status: 'psn', chance: 30 } },

    /* ---- Bicho ---- */
    leech_life:    { name: 'Chupavidas',      type: 'bug',      power: 20,  acc: 100,  pp: 15, drain: 0.5 },
    pin_missile:   { name: 'Pin Misil',       type: 'bug',      power: 14,  acc: 85,   pp: 20, hits: [2, 5] },
    twineedle:     { name: 'Doble Ataque',    type: 'bug',      power: 25,  acc: 100,  pp: 20, hits: 2, effect: { kind: 'status', status: 'psn', chance: 20 } },

    /* ---- Psíquico ---- */
    confusion:     { name: 'Confusión',       type: 'psychic',  power: 50,  acc: 100,  pp: 25, effect: { kind: 'confuse', chance: 10 } },
    psybeam:       { name: 'Psicorrayo',      type: 'psychic',  power: 65,  acc: 100,  pp: 20, effect: { kind: 'confuse', chance: 10 } },
    psychic_move:  { name: 'Psíquico',        type: 'psychic',  power: 90,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 33 } },
    psywave:       { name: 'Psicoonda',       type: 'psychic',  power: 0,   acc: 80,   pp: 15, psywave: true },
    dream_eater:   { name: 'Comesueños',      type: 'psychic',  power: 100, acc: 100,  pp: 15, drain: 0.5, dreamEater: true },

    /* ---- Roca / Tierra ---- */
    rock_throw:    { name: 'Lanzarrocas',     type: 'rock',     power: 50,  acc: 65,   pp: 15 },
    rock_slide:    { name: 'Avalancha',       type: 'rock',     power: 75,  acc: 90,   pp: 10 },
    bone_club:     { name: 'Hueso Palo',      type: 'ground',   power: 65,  acc: 85,   pp: 20, effect: { kind: 'flinch', chance: 10 } },
    bonemerang:    { name: 'Huesomerang',     type: 'ground',   power: 50,  acc: 90,   pp: 10, hits: 2 },
    dig:           { name: 'Excavar',         type: 'ground',   power: 100, acc: 100,  pp: 10, charge: 'se ha escondido bajo tierra' },
    earthquake:    { name: 'Terremoto',       type: 'ground',   power: 100, acc: 100,  pp: 10 },
    fissure:       { name: 'Fisura',          type: 'ground',   power: 0,   acc: 30,   pp: 5,  effect: { kind: 'ohko' } },

    /* ---- Lucha ---- */
    double_kick:   { name: 'Doble Patada',    type: 'fighting', power: 30,  acc: 100,  pp: 30, hits: 2 },
    low_kick:      { name: 'Patada Baja',     type: 'fighting', power: 50,  acc: 90,   pp: 20, effect: { kind: 'flinch', chance: 30 } },
    rolling_kick:  { name: 'Patada Giro',     type: 'fighting', power: 60,  acc: 85,   pp: 15, effect: { kind: 'flinch', chance: 30 } },
    jump_kick:     { name: 'Patada Salto',    type: 'fighting', power: 70,  acc: 95,   pp: 25 },
    submission:    { name: 'Sumisión',        type: 'fighting', power: 80,  acc: 80,   pp: 25, recoil: 0.25 },
    hi_jump_kick:  { name: 'Pat. Salto Alta', type: 'fighting', power: 85,  acc: 90,   pp: 20 },
    seismic_toss:  { name: 'Mov. Sísmico',    type: 'fighting', power: 0,   acc: 100,  pp: 20, levelDamage: true },

    /* ---- Fantasma ---- */
    lick:          { name: 'Lengüetazo',      type: 'ghost',    power: 20,  acc: 100,  pp: 30, effect: { kind: 'status', status: 'par', chance: 30 } },
    night_shade:   { name: 'Tinieblas',       type: 'ghost',    power: 0,   acc: 100,  pp: 15, levelDamage: true },

    /* ---- Dragón ---- */
    dragon_rage:   { name: 'Furia Dragón',    type: 'dragon',   power: 0,   acc: 100,  pp: 10, fixedDamage: 40 },

    /* ---- Gen 2-5 (usados por los Pokémon de las Mazmorras y por MTs) ---- */
    pursuit:       { name: 'Persecución',     type: 'dark',     power: 40,  acc: 100,  pp: 20 },
    faint_attack:  { name: 'Finta',           type: 'dark',     power: 60,  acc: null, pp: 20 },
    thief:         { name: 'Ladrón',          type: 'dark',     power: 60,  acc: 100,  pp: 25 },
    night_slash:   { name: 'Tajo Umbrío',     type: 'dark',     power: 70,  acc: 100,  pp: 15, highCrit: true },
    crunch:        { name: 'Triturar',        type: 'dark',     power: 80,  acc: 100,  pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1, chance: 20 } },
    dark_pulse:    { name: 'Pulso Umbrío',    type: 'dark',     power: 80,  acc: 100,  pp: 15, effect: { kind: 'flinch', chance: 20 } },
    nasty_plot:    { name: 'Maquinación',     type: 'dark',     power: 0,   acc: null, pp: 20, effect: { kind: 'stat', target: 'self', stat: 'spc', stages: 2 } },
    bullet_punch:  { name: 'Puño Bala',       type: 'steel',    power: 40,  acc: 100,  pp: 30, priority: 1 },
    metal_claw:    { name: 'Garra Metal',     type: 'steel',    power: 50,  acc: 95,   pp: 35, effect: { kind: 'stat', target: 'self', stat: 'atk', stages: 1, chance: 10 } },
    steel_wing:    { name: 'Ala de Acero',    type: 'steel',    power: 70,  acc: 90,   pp: 25, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 1, chance: 10 } },
    iron_head:     { name: 'Cabeza de Hierro', type: 'steel',   power: 80,  acc: 100,  pp: 15, effect: { kind: 'flinch', chance: 30 } },
    flash_cannon:  { name: 'Foco Resplandor', type: 'steel',    power: 80,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 10 } },
    meteor_mash:   { name: 'Puño Meteoro',    type: 'steel',    power: 90,  acc: 85,   pp: 10, effect: { kind: 'stat', target: 'self', stat: 'atk', stages: 1, chance: 20 } },
    iron_tail:     { name: 'Cola Férrea',     type: 'steel',    power: 100, acc: 75,   pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'def', stages: -1, chance: 30 } },
    iron_defense:  { name: 'Defensa Férrea',  type: 'steel',    power: 0,   acc: null, pp: 15, effect: { kind: 'stat', target: 'self', stat: 'def', stages: 2 } },
    shadow_sneak:  { name: 'Sombra Vil',      type: 'ghost',    power: 40,  acc: 100,  pp: 30, priority: 1 },
    shadow_claw:   { name: 'Garra Umbría',    type: 'ghost',    power: 70,  acc: 100,  pp: 15, highCrit: true },
    shadow_ball:   { name: 'Bola Sombra',     type: 'ghost',    power: 80,  acc: 100,  pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 20 } },
    seed_bomb:     { name: 'Bomba Germen',    type: 'grass',    power: 80,  acc: 100,  pp: 15 },
    giga_drain:    { name: 'Gigadrenado',     type: 'grass',    power: 75,  acc: 100,  pp: 10, drain: 0.5 },
    leaf_blade:    { name: 'Hoja Aguda',      type: 'grass',    power: 90,  acc: 100,  pp: 15, highCrit: true },
    energy_ball:   { name: 'Energibola',      type: 'grass',    power: 90,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 10 } },
    signal_beam:   { name: 'Doble Rayo',      type: 'bug',      power: 75,  acc: 100,  pp: 15, effect: { kind: 'confuse', chance: 10 } },
    x_scissor:     { name: 'Tijera X',        type: 'bug',      power: 80,  acc: 100,  pp: 15 },
    bug_buzz:      { name: 'Zumbido',         type: 'bug',      power: 90,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 10 } },
    aerial_ace:    { name: 'Golpe Aéreo',     type: 'flying',   power: 60,  acc: null, pp: 20 },
    air_slash:     { name: 'Tajo Aéreo',      type: 'flying',   power: 75,  acc: 95,   pp: 15, effect: { kind: 'flinch', chance: 30 } },
    brave_bird:    { name: 'Pájaro Osado',    type: 'flying',   power: 120, acc: 100,  pp: 15, recoil: 0.33 },
    dragon_breath: { name: 'Dragoaliento',    type: 'dragon',   power: 60,  acc: 100,  pp: 20, effect: { kind: 'status', status: 'par', chance: 30 } },
    dragon_claw:   { name: 'Garra Dragón',    type: 'dragon',   power: 80,  acc: 100,  pp: 15 },
    dragon_pulse:  { name: 'Pulso Dragón',    type: 'dragon',   power: 85,  acc: 100,  pp: 10 },
    outrage:       { name: 'Enfado',          type: 'dragon',   power: 120, acc: 100,  pp: 10, effect: { kind: 'confuse', chance: 30 } },
    mach_punch:    { name: 'Ultrapuño',       type: 'fighting', power: 40,  acc: 100,  pp: 30, priority: 1 },
    brick_break:   { name: 'Demolición',      type: 'fighting', power: 75,  acc: 100,  pp: 15 },
    aura_sphere:   { name: 'Esfera Aural',    type: 'fighting', power: 80,  acc: null, pp: 20 },
    close_combat:  { name: 'A Bocajarro',     type: 'fighting', power: 120, acc: 100,  pp: 5,  effect: { kind: 'stat', target: 'self', stat: 'def', stages: -1 } },
    mud_shot:      { name: 'Disparo Lodo',    type: 'ground',   power: 55,  acc: 95,   pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1 } },
    earth_power:   { name: 'Tierra Viva',     type: 'ground',   power: 90,  acc: 100,  pp: 10, effect: { kind: 'stat', target: 'foe', stat: 'spc', stages: -1, chance: 10 } },
    rock_tomb:     { name: 'Tumba Rocas',     type: 'rock',     power: 60,  acc: 95,   pp: 15, effect: { kind: 'stat', target: 'foe', stat: 'spd', stages: -1 } },
    power_gem:     { name: 'Joya de Luz',     type: 'rock',     power: 80,  acc: 100,  pp: 20 },
    stone_edge:    { name: 'Roca Afilada',    type: 'rock',     power: 100, acc: 80,   pp: 5,  highCrit: true },
    poison_fang:   { name: 'Colmillo Veneno', type: 'poison',   power: 50,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'psn', chance: 30 } },
    poison_jab:    { name: 'Puya Nociva',     type: 'poison',   power: 80,  acc: 100,  pp: 20, effect: { kind: 'status', status: 'psn', chance: 30 } },
    sludge_bomb:   { name: 'Bomba Lodo',      type: 'poison',   power: 90,  acc: 100,  pp: 10, effect: { kind: 'status', status: 'psn', chance: 30 } },
    psycho_cut:    { name: 'Psicocorte',      type: 'psychic',  power: 70,  acc: 100,  pp: 20, highCrit: true },
    extrasensory:  { name: 'Paranormal',      type: 'psychic',  power: 80,  acc: 100,  pp: 20, effect: { kind: 'flinch', chance: 10 } },
    zen_headbutt:  { name: 'Cabezazo Zen',    type: 'psychic',  power: 80,  acc: 90,   pp: 15, effect: { kind: 'flinch', chance: 20 } },
    aqua_jet:      { name: 'Acua Jet',        type: 'water',    power: 40,  acc: 100,  pp: 20, priority: 1 },
    water_pulse:   { name: 'Hidropulso',      type: 'water',    power: 60,  acc: 100,  pp: 20, effect: { kind: 'confuse', chance: 20 } },
    scald:         { name: 'Escaldar',        type: 'water',    power: 80,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'brn', chance: 30 } },
    aqua_tail:     { name: 'Acua Cola',       type: 'water',    power: 90,  acc: 90,   pp: 10 },
    flame_wheel:   { name: 'Rueda Fuego',     type: 'fire',     power: 60,  acc: 100,  pp: 25, effect: { kind: 'status', status: 'brn', chance: 10 } },
    fire_fang:     { name: 'Colmillo Ígneo',  type: 'fire',     power: 65,  acc: 95,   pp: 15, effect: { kind: 'status', status: 'brn', chance: 10 } },
    heat_wave:     { name: 'Onda Ígnea',      type: 'fire',     power: 95,  acc: 90,   pp: 10, effect: { kind: 'status', status: 'brn', chance: 10 } },
    spark:         { name: 'Chispa',          type: 'electric', power: 65,  acc: 100,  pp: 20, effect: { kind: 'status', status: 'par', chance: 30 } },
    thunder_fang:  { name: 'Colmillo Rayo',   type: 'electric', power: 65,  acc: 95,   pp: 15, effect: { kind: 'status', status: 'par', chance: 10 } },
    discharge:     { name: 'Chispazo',        type: 'electric', power: 80,  acc: 100,  pp: 15, effect: { kind: 'status', status: 'par', chance: 30 } },
    ice_shard:     { name: 'Canto Helado',    type: 'ice',      power: 40,  acc: 100,  pp: 30, priority: 1 },
    ice_fang:      { name: 'Colmillo Hielo',  type: 'ice',      power: 65,  acc: 95,   pp: 15, effect: { kind: 'status', status: 'frz', chance: 10 } },
    hyper_voice:   { name: 'Vozarrón',        type: 'normal',   power: 90,  acc: 100,  pp: 10 },

    /* Movimiento de emergencia cuando no quedan PP */
    struggle:      { name: 'Forcejeo',        type: 'normal',   power: 50,  acc: 100,  pp: 1,  recoil: 0.5 }
  },

  /* -------------------------------------------------------------------
     POKÉDEX — los 151 Pokémon de Kanto (estadísticas base de 1ª Gen:
     PS/ATQ/DEF/VEL/ESP). learnset: lista [nivel, movimiento] o clave de
     LEARNSETS (familias que comparten movimientos).
     evolvesTo/evolveLevel: evolución por nivel · evoItems: evolución con
     objeto (piedras y Cable Link) → { objeto: especie }.
     ------------------------------------------------------------------- */
  POKEDEX: {
    bulbasaur:  { dex: 1,   name: 'Bulbasaur',  types: ['grass', 'poison'],   base: { hp: 45,  atk: 49,  def: 49,  spd: 45,  spc: 65 },  baseExp: 64,  growth: 'medium_slow', catchRate: 45,  evolvesTo: 'ivysaur', evolveLevel: 16, learnset: 'bulbasaur', flavor: 'Lleva una semilla en el lomo desde que nace. Resistente y versátil.' },
    ivysaur:    { dex: 2,   name: 'Ivysaur',    types: ['grass', 'poison'],   base: { hp: 60,  atk: 62,  def: 63,  spd: 60,  spc: 80 },  baseExp: 141, growth: 'medium_slow', catchRate: 45,  evolvesTo: 'venusaur', evolveLevel: 32, learnset: 'bulbasaur' },
    venusaur:   { dex: 3,   name: 'Venusaur',   types: ['grass', 'poison'],   base: { hp: 80,  atk: 82,  def: 83,  spd: 80,  spc: 100 }, baseExp: 208, growth: 'medium_slow', catchRate: 45,  learnset: 'bulbasaur' },
    charmander: { dex: 4,   name: 'Charmander', types: ['fire'],              base: { hp: 39,  atk: 52,  def: 43,  spd: 65,  spc: 50 },  baseExp: 65,  growth: 'medium_slow', catchRate: 45,  evolvesTo: 'charmeleon', evolveLevel: 16, learnset: 'charmander', flavor: 'La llama de su cola indica su fuerza vital. Rápido y ofensivo.' },
    charmeleon: { dex: 5,   name: 'Charmeleon', types: ['fire'],              base: { hp: 58,  atk: 64,  def: 58,  spd: 80,  spc: 65 },  baseExp: 142, growth: 'medium_slow', catchRate: 45,  evolvesTo: 'charizard', evolveLevel: 36, learnset: 'charmander' },
    charizard:  { dex: 6,   name: 'Charizard',  types: ['fire', 'flying'],    base: { hp: 78,  atk: 84,  def: 78,  spd: 100, spc: 85 },  baseExp: 209, growth: 'medium_slow', catchRate: 45,  learnset: 'charmander' },
    squirtle:   { dex: 7,   name: 'Squirtle',   types: ['water'],             base: { hp: 44,  atk: 48,  def: 65,  spd: 43,  spc: 50 },  baseExp: 66,  growth: 'medium_slow', catchRate: 45,  evolvesTo: 'wartortle', evolveLevel: 16, learnset: 'squirtle', flavor: 'Se refugia en su caparazón y contraataca con chorros de agua. Muy defensivo.' },
    wartortle:  { dex: 8,   name: 'Wartortle',  types: ['water'],             base: { hp: 59,  atk: 63,  def: 80,  spd: 58,  spc: 65 },  baseExp: 143, growth: 'medium_slow', catchRate: 45,  evolvesTo: 'blastoise', evolveLevel: 36, learnset: 'squirtle' },
    blastoise:  { dex: 9,   name: 'Blastoise',  types: ['water'],             base: { hp: 79,  atk: 83,  def: 100, spd: 78,  spc: 85 },  baseExp: 210, growth: 'medium_slow', catchRate: 45,  learnset: 'squirtle' },
    caterpie:   { dex: 10,  name: 'Caterpie',   types: ['bug'],               base: { hp: 45,  atk: 30,  def: 35,  spd: 45,  spc: 20 },  baseExp: 53,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'metapod', evolveLevel: 7, learnset: [[1, 'tackle'], [1, 'string_shot']] },
    metapod:    { dex: 11,  name: 'Metapod',    types: ['bug'],               base: { hp: 50,  atk: 20,  def: 55,  spd: 30,  spc: 25 },  baseExp: 72,  growth: 'medium_fast', catchRate: 120, evolvesTo: 'butterfree', evolveLevel: 10, learnset: [[1, 'harden'], [7, 'harden']] },
    butterfree: { dex: 12,  name: 'Butterfree', types: ['bug', 'flying'],     base: { hp: 60,  atk: 45,  def: 50,  spd: 70,  spc: 80 },  baseExp: 160, growth: 'medium_fast', catchRate: 45,  learnset: [[1, 'confusion'], [12, 'confusion'], [15, 'poison_powder'], [16, 'stun_spore'], [17, 'sleep_powder'], [21, 'supersonic'], [26, 'whirlwind'], [32, 'psybeam']] },
    weedle:     { dex: 13,  name: 'Weedle',     types: ['bug', 'poison'],     base: { hp: 40,  atk: 35,  def: 30,  spd: 50,  spc: 20 },  baseExp: 52,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'kakuna', evolveLevel: 7, learnset: [[1, 'poison_sting'], [1, 'string_shot']] },
    kakuna:     { dex: 14,  name: 'Kakuna',     types: ['bug', 'poison'],     base: { hp: 45,  atk: 25,  def: 50,  spd: 35,  spc: 25 },  baseExp: 71,  growth: 'medium_fast', catchRate: 120, evolvesTo: 'beedrill', evolveLevel: 10, learnset: [[1, 'harden'], [7, 'harden']] },
    beedrill:   { dex: 15,  name: 'Beedrill',   types: ['bug', 'poison'],     base: { hp: 65,  atk: 80,  def: 40,  spd: 75,  spc: 45 },  baseExp: 159, growth: 'medium_fast', catchRate: 45,  learnset: [[1, 'fury_attack'], [12, 'fury_attack'], [16, 'focus_energy'], [20, 'twineedle'], [25, 'rage'], [30, 'pin_missile'], [35, 'agility']] },
    pidgey:     { dex: 16,  name: 'Pidgey',     types: ['normal', 'flying'],  base: { hp: 40,  atk: 45,  def: 40,  spd: 56,  spc: 35 },  baseExp: 55,  growth: 'medium_slow', catchRate: 255, evolvesTo: 'pidgeotto', evolveLevel: 18, learnset: 'pidgey' },
    pidgeotto:  { dex: 17,  name: 'Pidgeotto',  types: ['normal', 'flying'],  base: { hp: 63,  atk: 60,  def: 55,  spd: 71,  spc: 50 },  baseExp: 113, growth: 'medium_slow', catchRate: 120, evolvesTo: 'pidgeot', evolveLevel: 36, learnset: 'pidgey' },
    pidgeot:    { dex: 18,  name: 'Pidgeot',    types: ['normal', 'flying'],  base: { hp: 83,  atk: 80,  def: 75,  spd: 91,  spc: 70 },  baseExp: 172, growth: 'medium_slow', catchRate: 45,  learnset: 'pidgey' },
    rattata:    { dex: 19,  name: 'Rattata',    types: ['normal'],            base: { hp: 30,  atk: 56,  def: 35,  spd: 72,  spc: 25 },  baseExp: 57,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'raticate', evolveLevel: 20, learnset: 'rattata' },
    raticate:   { dex: 20,  name: 'Raticate',   types: ['normal'],            base: { hp: 55,  atk: 81,  def: 60,  spd: 97,  spc: 50 },  baseExp: 116, growth: 'medium_fast', catchRate: 127, learnset: 'rattata' },
    spearow:    { dex: 21,  name: 'Spearow',    types: ['normal', 'flying'],  base: { hp: 40,  atk: 60,  def: 30,  spd: 70,  spc: 31 },  baseExp: 58,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'fearow', evolveLevel: 20, learnset: 'spearow' },
    fearow:     { dex: 22,  name: 'Fearow',     types: ['normal', 'flying'],  base: { hp: 65,  atk: 90,  def: 65,  spd: 100, spc: 61 },  baseExp: 162, growth: 'medium_fast', catchRate: 90,  learnset: 'spearow' },
    ekans:      { dex: 23,  name: 'Ekans',      types: ['poison'],            base: { hp: 35,  atk: 60,  def: 44,  spd: 55,  spc: 40 },  baseExp: 62,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'arbok', evolveLevel: 22, learnset: 'ekans' },
    arbok:      { dex: 24,  name: 'Arbok',      types: ['poison'],            base: { hp: 60,  atk: 85,  def: 69,  spd: 80,  spc: 65 },  baseExp: 147, growth: 'medium_fast', catchRate: 90,  learnset: 'ekans' },
    pikachu:    { dex: 25,  name: 'Pikachu',    types: ['electric'],          base: { hp: 35,  atk: 55,  def: 30,  spd: 90,  spc: 50 },  baseExp: 82,  growth: 'medium_fast', catchRate: 190, evoItems: { thunderstone: 'raichu' }, learnset: 'pikachu' },
    raichu:     { dex: 26,  name: 'Raichu',     types: ['electric'],          base: { hp: 60,  atk: 90,  def: 55,  spd: 100, spc: 90 },  baseExp: 122, growth: 'medium_fast', catchRate: 75,  learnset: 'pikachu' },
    sandshrew:  { dex: 27,  name: 'Sandshrew',  types: ['ground'],            base: { hp: 50,  atk: 75,  def: 85,  spd: 40,  spc: 30 },  baseExp: 93,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'sandslash', evolveLevel: 22, learnset: 'sandshrew' },
    sandslash:  { dex: 28,  name: 'Sandslash',  types: ['ground'],            base: { hp: 75,  atk: 100, def: 110, spd: 65,  spc: 55 },  baseExp: 163, growth: 'medium_fast', catchRate: 90,  learnset: 'sandshrew' },
    nidoran_f:  { dex: 29,  name: 'Nidoran♀',   types: ['poison'],            base: { hp: 55,  atk: 47,  def: 52,  spd: 41,  spc: 40 },  baseExp: 59,  growth: 'medium_slow', catchRate: 235, evolvesTo: 'nidorina', evolveLevel: 16, learnset: 'nidoran_f' },
    nidorina:   { dex: 30,  name: 'Nidorina',   types: ['poison'],            base: { hp: 70,  atk: 62,  def: 67,  spd: 56,  spc: 55 },  baseExp: 117, growth: 'medium_slow', catchRate: 120, evoItems: { moonstone: 'nidoqueen' }, learnset: 'nidoran_f' },
    nidoqueen:  { dex: 31,  name: 'Nidoqueen',  types: ['poison', 'ground'],  base: { hp: 90,  atk: 82,  def: 87,  spd: 76,  spc: 75 },  baseExp: 194, growth: 'medium_slow', catchRate: 45,  learnset: 'nidoqueen' },
    nidoran_m:  { dex: 32,  name: 'Nidoran♂',   types: ['poison'],            base: { hp: 46,  atk: 57,  def: 40,  spd: 50,  spc: 40 },  baseExp: 60,  growth: 'medium_slow', catchRate: 235, evolvesTo: 'nidorino', evolveLevel: 16, learnset: 'nidoran_m' },
    nidorino:   { dex: 33,  name: 'Nidorino',   types: ['poison'],            base: { hp: 61,  atk: 72,  def: 57,  spd: 65,  spc: 55 },  baseExp: 118, growth: 'medium_slow', catchRate: 120, evoItems: { moonstone: 'nidoking' }, learnset: 'nidoran_m' },
    nidoking:   { dex: 34,  name: 'Nidoking',   types: ['poison', 'ground'],  base: { hp: 81,  atk: 92,  def: 77,  spd: 85,  spc: 75 },  baseExp: 195, growth: 'medium_slow', catchRate: 45,  learnset: 'nidoking' },
    clefairy:   { dex: 35,  name: 'Clefairy',   types: ['normal'],            base: { hp: 70,  atk: 45,  def: 48,  spd: 35,  spc: 60 },  baseExp: 68,  growth: 'fast',        catchRate: 150, evoItems: { moonstone: 'clefable' }, learnset: 'clefairy' },
    clefable:   { dex: 36,  name: 'Clefable',   types: ['normal'],            base: { hp: 95,  atk: 70,  def: 73,  spd: 60,  spc: 85 },  baseExp: 129, growth: 'fast',        catchRate: 25,  learnset: 'clefable' },
    vulpix:     { dex: 37,  name: 'Vulpix',     types: ['fire'],              base: { hp: 38,  atk: 41,  def: 40,  spd: 65,  spc: 65 },  baseExp: 63,  growth: 'medium_fast', catchRate: 190, evoItems: { firestone: 'ninetales' }, learnset: 'vulpix' },
    ninetales:  { dex: 38,  name: 'Ninetales',  types: ['fire'],              base: { hp: 73,  atk: 76,  def: 75,  spd: 100, spc: 100 }, baseExp: 178, growth: 'medium_fast', catchRate: 75,  learnset: 'ninetales' },
    jigglypuff: { dex: 39,  name: 'Jigglypuff', types: ['normal'],            base: { hp: 115, atk: 45,  def: 20,  spd: 20,  spc: 25 },  baseExp: 76,  growth: 'fast',        catchRate: 170, evoItems: { moonstone: 'wigglytuff' }, learnset: 'jigglypuff' },
    wigglytuff: { dex: 40,  name: 'Wigglytuff', types: ['normal'],            base: { hp: 140, atk: 70,  def: 45,  spd: 45,  spc: 50 },  baseExp: 109, growth: 'fast',        catchRate: 50,  learnset: 'jigglypuff' },
    zubat:      { dex: 41,  name: 'Zubat',      types: ['poison', 'flying'],  base: { hp: 40,  atk: 45,  def: 35,  spd: 55,  spc: 40 },  baseExp: 54,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'golbat', evolveLevel: 22, learnset: 'zubat' },
    golbat:     { dex: 42,  name: 'Golbat',     types: ['poison', 'flying'],  base: { hp: 75,  atk: 80,  def: 70,  spd: 90,  spc: 75 },  baseExp: 171, growth: 'medium_fast', catchRate: 90,  learnset: 'zubat' },
    oddish:     { dex: 43,  name: 'Oddish',     types: ['grass', 'poison'],   base: { hp: 45,  atk: 50,  def: 55,  spd: 30,  spc: 75 },  baseExp: 78,  growth: 'medium_slow', catchRate: 255, evolvesTo: 'gloom', evolveLevel: 21, learnset: 'oddish' },
    gloom:      { dex: 44,  name: 'Gloom',      types: ['grass', 'poison'],   base: { hp: 60,  atk: 65,  def: 70,  spd: 40,  spc: 85 },  baseExp: 132, growth: 'medium_slow', catchRate: 120, evoItems: { leafstone: 'vileplume' }, learnset: 'oddish' },
    vileplume:  { dex: 45,  name: 'Vileplume',  types: ['grass', 'poison'],   base: { hp: 75,  atk: 80,  def: 85,  spd: 50,  spc: 100 }, baseExp: 184, growth: 'medium_slow', catchRate: 45,  learnset: 'vileplume' },
    paras:      { dex: 46,  name: 'Paras',      types: ['bug', 'grass'],      base: { hp: 35,  atk: 70,  def: 55,  spd: 25,  spc: 55 },  baseExp: 70,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'parasect', evolveLevel: 24, learnset: 'paras' },
    parasect:   { dex: 47,  name: 'Parasect',   types: ['bug', 'grass'],      base: { hp: 60,  atk: 95,  def: 80,  spd: 30,  spc: 80 },  baseExp: 128, growth: 'medium_fast', catchRate: 75,  learnset: 'paras' },
    venonat:    { dex: 48,  name: 'Venonat',    types: ['bug', 'poison'],     base: { hp: 60,  atk: 55,  def: 50,  spd: 45,  spc: 40 },  baseExp: 75,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'venomoth', evolveLevel: 31, learnset: 'venonat' },
    venomoth:   { dex: 49,  name: 'Venomoth',   types: ['bug', 'poison'],     base: { hp: 70,  atk: 65,  def: 60,  spd: 90,  spc: 90 },  baseExp: 138, growth: 'medium_fast', catchRate: 75,  learnset: 'venonat' },
    diglett:    { dex: 50,  name: 'Diglett',    types: ['ground'],            base: { hp: 10,  atk: 55,  def: 25,  spd: 95,  spc: 45 },  baseExp: 81,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'dugtrio', evolveLevel: 26, learnset: 'diglett' },
    dugtrio:    { dex: 51,  name: 'Dugtrio',    types: ['ground'],            base: { hp: 35,  atk: 80,  def: 50,  spd: 120, spc: 70 },  baseExp: 153, growth: 'medium_fast', catchRate: 50,  learnset: 'diglett' },
    meowth:     { dex: 52,  name: 'Meowth',     types: ['normal'],            base: { hp: 40,  atk: 45,  def: 35,  spd: 90,  spc: 40 },  baseExp: 69,  growth: 'medium_fast', catchRate: 255, evolvesTo: 'persian', evolveLevel: 28, learnset: 'meowth' },
    persian:    { dex: 53,  name: 'Persian',    types: ['normal'],            base: { hp: 65,  atk: 70,  def: 60,  spd: 115, spc: 65 },  baseExp: 148, growth: 'medium_fast', catchRate: 90,  learnset: 'meowth' },
    psyduck:    { dex: 54,  name: 'Psyduck',    types: ['water'],             base: { hp: 50,  atk: 52,  def: 48,  spd: 55,  spc: 50 },  baseExp: 80,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'golduck', evolveLevel: 33, learnset: 'psyduck' },
    golduck:    { dex: 55,  name: 'Golduck',    types: ['water'],             base: { hp: 80,  atk: 82,  def: 78,  spd: 85,  spc: 80 },  baseExp: 174, growth: 'medium_fast', catchRate: 75,  learnset: 'psyduck' },
    mankey:     { dex: 56,  name: 'Mankey',     types: ['fighting'],          base: { hp: 40,  atk: 80,  def: 35,  spd: 70,  spc: 35 },  baseExp: 74,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'primeape', evolveLevel: 28, learnset: 'mankey' },
    primeape:   { dex: 57,  name: 'Primeape',   types: ['fighting'],          base: { hp: 65,  atk: 105, def: 60,  spd: 95,  spc: 60 },  baseExp: 149, growth: 'medium_fast', catchRate: 75,  learnset: 'mankey' },
    growlithe:  { dex: 58,  name: 'Growlithe',  types: ['fire'],              base: { hp: 55,  atk: 70,  def: 45,  spd: 60,  spc: 50 },  baseExp: 91,  growth: 'slow',        catchRate: 190, evoItems: { firestone: 'arcanine' }, learnset: 'growlithe' },
    arcanine:   { dex: 59,  name: 'Arcanine',   types: ['fire'],              base: { hp: 90,  atk: 110, def: 80,  spd: 95,  spc: 80 },  baseExp: 213, growth: 'slow',        catchRate: 75,  learnset: 'arcanine' },
    poliwag:    { dex: 60,  name: 'Poliwag',    types: ['water'],             base: { hp: 40,  atk: 50,  def: 40,  spd: 90,  spc: 40 },  baseExp: 77,  growth: 'medium_slow', catchRate: 255, evolvesTo: 'poliwhirl', evolveLevel: 25, learnset: 'poliwag' },
    poliwhirl:  { dex: 61,  name: 'Poliwhirl',  types: ['water'],             base: { hp: 65,  atk: 65,  def: 65,  spd: 90,  spc: 50 },  baseExp: 131, growth: 'medium_slow', catchRate: 120, evoItems: { waterstone: 'poliwrath' }, learnset: 'poliwag' },
    poliwrath:  { dex: 62,  name: 'Poliwrath',  types: ['water', 'fighting'], base: { hp: 90,  atk: 85,  def: 95,  spd: 70,  spc: 70 },  baseExp: 185, growth: 'medium_slow', catchRate: 45,  learnset: 'poliwrath' },
    abra:       { dex: 63,  name: 'Abra',       types: ['psychic'],           base: { hp: 25,  atk: 20,  def: 15,  spd: 90,  spc: 105 }, baseExp: 73,  growth: 'medium_slow', catchRate: 200, evolvesTo: 'kadabra', evolveLevel: 16, learnset: [[1, 'teleport']] },
    kadabra:    { dex: 64,  name: 'Kadabra',    types: ['psychic'],           base: { hp: 40,  atk: 35,  def: 30,  spd: 105, spc: 120 }, baseExp: 145, growth: 'medium_slow', catchRate: 100, evoItems: { linkcable: 'alakazam' }, learnset: 'kadabra' },
    alakazam:   { dex: 65,  name: 'Alakazam',   types: ['psychic'],           base: { hp: 55,  atk: 50,  def: 45,  spd: 120, spc: 135 }, baseExp: 186, growth: 'medium_slow', catchRate: 50,  learnset: 'kadabra' },
    machop:     { dex: 66,  name: 'Machop',     types: ['fighting'],          base: { hp: 70,  atk: 80,  def: 50,  spd: 35,  spc: 35 },  baseExp: 88,  growth: 'medium_slow', catchRate: 180, evolvesTo: 'machoke', evolveLevel: 28, learnset: 'machop' },
    machoke:    { dex: 67,  name: 'Machoke',    types: ['fighting'],          base: { hp: 80,  atk: 100, def: 70,  spd: 45,  spc: 50 },  baseExp: 146, growth: 'medium_slow', catchRate: 90,  evoItems: { linkcable: 'machamp' }, learnset: 'machop' },
    machamp:    { dex: 68,  name: 'Machamp',    types: ['fighting'],          base: { hp: 90,  atk: 130, def: 80,  spd: 55,  spc: 65 },  baseExp: 193, growth: 'medium_slow', catchRate: 45,  learnset: 'machop' },
    bellsprout: { dex: 69,  name: 'Bellsprout', types: ['grass', 'poison'],   base: { hp: 50,  atk: 75,  def: 35,  spd: 40,  spc: 70 },  baseExp: 84,  growth: 'medium_slow', catchRate: 255, evolvesTo: 'weepinbell', evolveLevel: 21, learnset: 'bellsprout' },
    weepinbell: { dex: 70,  name: 'Weepinbell', types: ['grass', 'poison'],   base: { hp: 65,  atk: 90,  def: 50,  spd: 55,  spc: 85 },  baseExp: 151, growth: 'medium_slow', catchRate: 120, evoItems: { leafstone: 'victreebel' }, learnset: 'bellsprout' },
    victreebel: { dex: 71,  name: 'Victreebel', types: ['grass', 'poison'],   base: { hp: 80,  atk: 105, def: 65,  spd: 70,  spc: 100 }, baseExp: 191, growth: 'medium_slow', catchRate: 45,  learnset: 'victreebel' },
    tentacool:  { dex: 72,  name: 'Tentacool',  types: ['water', 'poison'],   base: { hp: 40,  atk: 40,  def: 35,  spd: 70,  spc: 100 }, baseExp: 105, growth: 'slow',        catchRate: 190, evolvesTo: 'tentacruel', evolveLevel: 30, learnset: 'tentacool' },
    tentacruel: { dex: 73,  name: 'Tentacruel', types: ['water', 'poison'],   base: { hp: 80,  atk: 70,  def: 65,  spd: 100, spc: 120 }, baseExp: 205, growth: 'slow',        catchRate: 60,  learnset: 'tentacool' },
    geodude:    { dex: 74,  name: 'Geodude',    types: ['rock', 'ground'],    base: { hp: 40,  atk: 80,  def: 100, spd: 20,  spc: 30 },  baseExp: 86,  growth: 'medium_slow', catchRate: 255, evolvesTo: 'graveler', evolveLevel: 25, learnset: 'geodude' },
    graveler:   { dex: 75,  name: 'Graveler',   types: ['rock', 'ground'],    base: { hp: 55,  atk: 95,  def: 115, spd: 35,  spc: 45 },  baseExp: 134, growth: 'medium_slow', catchRate: 120, evoItems: { linkcable: 'golem' }, learnset: 'geodude' },
    golem:      { dex: 76,  name: 'Golem',      types: ['rock', 'ground'],    base: { hp: 80,  atk: 110, def: 130, spd: 45,  spc: 55 },  baseExp: 177, growth: 'medium_slow', catchRate: 45,  learnset: 'geodude' },
    ponyta:     { dex: 77,  name: 'Ponyta',     types: ['fire'],              base: { hp: 50,  atk: 85,  def: 55,  spd: 90,  spc: 65 },  baseExp: 152, growth: 'medium_fast', catchRate: 190, evolvesTo: 'rapidash', evolveLevel: 40, learnset: 'ponyta' },
    rapidash:   { dex: 78,  name: 'Rapidash',   types: ['fire'],              base: { hp: 65,  atk: 100, def: 70,  spd: 105, spc: 80 },  baseExp: 192, growth: 'medium_fast', catchRate: 60,  learnset: 'ponyta' },
    slowpoke:   { dex: 79,  name: 'Slowpoke',   types: ['water', 'psychic'],  base: { hp: 90,  atk: 65,  def: 65,  spd: 15,  spc: 40 },  baseExp: 99,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'slowbro', evolveLevel: 37, learnset: 'slowpoke' },
    slowbro:    { dex: 80,  name: 'Slowbro',    types: ['water', 'psychic'],  base: { hp: 95,  atk: 75,  def: 110, spd: 30,  spc: 80 },  baseExp: 164, growth: 'medium_fast', catchRate: 75,  learnset: 'slowpoke' },
    magnemite:  { dex: 81,  name: 'Magnemite',  types: ['electric'],          base: { hp: 25,  atk: 35,  def: 70,  spd: 45,  spc: 95 },  baseExp: 89,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'magneton', evolveLevel: 30, learnset: 'magnemite' },
    magneton:   { dex: 82,  name: 'Magneton',   types: ['electric'],          base: { hp: 50,  atk: 60,  def: 95,  spd: 70,  spc: 120 }, baseExp: 161, growth: 'medium_fast', catchRate: 60,  learnset: 'magnemite' },
    farfetchd:  { dex: 83,  name: "Farfetch'd", types: ['normal', 'flying'],  base: { hp: 52,  atk: 65,  def: 55,  spd: 60,  spc: 58 },  baseExp: 94,  growth: 'medium_fast', catchRate: 45,  learnset: 'farfetchd' },
    doduo:      { dex: 84,  name: 'Doduo',      types: ['normal', 'flying'],  base: { hp: 35,  atk: 85,  def: 45,  spd: 75,  spc: 35 },  baseExp: 96,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'dodrio', evolveLevel: 31, learnset: 'doduo' },
    dodrio:     { dex: 85,  name: 'Dodrio',     types: ['normal', 'flying'],  base: { hp: 60,  atk: 110, def: 70,  spd: 100, spc: 60 },  baseExp: 158, growth: 'medium_fast', catchRate: 45,  learnset: 'doduo' },
    seel:       { dex: 86,  name: 'Seel',       types: ['water'],             base: { hp: 65,  atk: 45,  def: 55,  spd: 45,  spc: 70 },  baseExp: 100, growth: 'medium_fast', catchRate: 190, evolvesTo: 'dewgong', evolveLevel: 34, learnset: 'seel' },
    dewgong:    { dex: 87,  name: 'Dewgong',    types: ['water', 'ice'],      base: { hp: 90,  atk: 70,  def: 80,  spd: 70,  spc: 95 },  baseExp: 176, growth: 'medium_fast', catchRate: 75,  learnset: 'seel' },
    grimer:     { dex: 88,  name: 'Grimer',     types: ['poison'],            base: { hp: 80,  atk: 80,  def: 50,  spd: 25,  spc: 40 },  baseExp: 90,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'muk', evolveLevel: 38, learnset: 'grimer' },
    muk:        { dex: 89,  name: 'Muk',        types: ['poison'],            base: { hp: 105, atk: 105, def: 75,  spd: 50,  spc: 65 },  baseExp: 157, growth: 'medium_fast', catchRate: 75,  learnset: 'grimer' },
    shellder:   { dex: 90,  name: 'Shellder',   types: ['water'],             base: { hp: 30,  atk: 65,  def: 100, spd: 40,  spc: 45 },  baseExp: 97,  growth: 'slow',        catchRate: 190, evoItems: { waterstone: 'cloyster' }, learnset: 'shellder' },
    cloyster:   { dex: 91,  name: 'Cloyster',   types: ['water', 'ice'],      base: { hp: 50,  atk: 95,  def: 180, spd: 70,  spc: 85 },  baseExp: 203, growth: 'slow',        catchRate: 60,  learnset: 'cloyster' },
    gastly:     { dex: 92,  name: 'Gastly',     types: ['ghost', 'poison'],   base: { hp: 30,  atk: 35,  def: 30,  spd: 80,  spc: 100 }, baseExp: 95,  growth: 'medium_slow', catchRate: 190, evolvesTo: 'haunter', evolveLevel: 25, learnset: 'gastly' },
    haunter:    { dex: 93,  name: 'Haunter',    types: ['ghost', 'poison'],   base: { hp: 45,  atk: 50,  def: 45,  spd: 95,  spc: 115 }, baseExp: 126, growth: 'medium_slow', catchRate: 90,  evoItems: { linkcable: 'gengar' }, learnset: 'gastly' },
    gengar:     { dex: 94,  name: 'Gengar',     types: ['ghost', 'poison'],   base: { hp: 60,  atk: 65,  def: 60,  spd: 110, spc: 130 }, baseExp: 190, growth: 'medium_slow', catchRate: 45,  learnset: 'gastly' },
    onix:       { dex: 95,  name: 'Onix',       types: ['rock', 'ground'],    base: { hp: 35,  atk: 45,  def: 160, spd: 70,  spc: 30 },  baseExp: 108, growth: 'medium_fast', catchRate: 45,  learnset: 'onix' },
    drowzee:    { dex: 96,  name: 'Drowzee',    types: ['psychic'],           base: { hp: 60,  atk: 48,  def: 45,  spd: 42,  spc: 90 },  baseExp: 102, growth: 'medium_fast', catchRate: 190, evolvesTo: 'hypno', evolveLevel: 26, learnset: 'drowzee' },
    hypno:      { dex: 97,  name: 'Hypno',      types: ['psychic'],           base: { hp: 85,  atk: 73,  def: 70,  spd: 67,  spc: 115 }, baseExp: 165, growth: 'medium_fast', catchRate: 75,  learnset: 'drowzee' },
    krabby:     { dex: 98,  name: 'Krabby',     types: ['water'],             base: { hp: 30,  atk: 105, def: 90,  spd: 50,  spc: 25 },  baseExp: 115, growth: 'medium_fast', catchRate: 225, evolvesTo: 'kingler', evolveLevel: 28, learnset: 'krabby' },
    kingler:    { dex: 99,  name: 'Kingler',    types: ['water'],             base: { hp: 55,  atk: 130, def: 115, spd: 75,  spc: 50 },  baseExp: 206, growth: 'medium_fast', catchRate: 60,  learnset: 'krabby' },
    voltorb:    { dex: 100, name: 'Voltorb',    types: ['electric'],          base: { hp: 40,  atk: 30,  def: 50,  spd: 100, spc: 55 },  baseExp: 103, growth: 'medium_fast', catchRate: 190, evolvesTo: 'electrode', evolveLevel: 30, learnset: 'voltorb' },
    electrode:  { dex: 101, name: 'Electrode',  types: ['electric'],          base: { hp: 60,  atk: 50,  def: 70,  spd: 140, spc: 80 },  baseExp: 150, growth: 'medium_fast', catchRate: 60,  learnset: 'voltorb' },
    exeggcute:  { dex: 102, name: 'Exeggcute',  types: ['grass', 'psychic'],  base: { hp: 60,  atk: 40,  def: 80,  spd: 40,  spc: 60 },  baseExp: 98,  growth: 'slow',        catchRate: 90,  evoItems: { leafstone: 'exeggutor' }, learnset: 'exeggcute' },
    exeggutor:  { dex: 103, name: 'Exeggutor',  types: ['grass', 'psychic'],  base: { hp: 95,  atk: 95,  def: 85,  spd: 55,  spc: 125 }, baseExp: 212, growth: 'slow',        catchRate: 45,  learnset: 'exeggutor' },
    cubone:     { dex: 104, name: 'Cubone',     types: ['ground'],            base: { hp: 50,  atk: 50,  def: 95,  spd: 35,  spc: 40 },  baseExp: 87,  growth: 'medium_fast', catchRate: 190, evolvesTo: 'marowak', evolveLevel: 28, learnset: 'cubone' },
    marowak:    { dex: 105, name: 'Marowak',    types: ['ground'],            base: { hp: 60,  atk: 80,  def: 110, spd: 45,  spc: 50 },  baseExp: 124, growth: 'medium_fast', catchRate: 75,  learnset: 'cubone' },
    hitmonlee:  { dex: 106, name: 'Hitmonlee',  types: ['fighting'],          base: { hp: 50,  atk: 120, def: 53,  spd: 87,  spc: 35 },  baseExp: 139, growth: 'medium_fast', catchRate: 45,  learnset: 'hitmonlee' },
    hitmonchan: { dex: 107, name: 'Hitmonchan', types: ['fighting'],          base: { hp: 50,  atk: 105, def: 79,  spd: 76,  spc: 35 },  baseExp: 140, growth: 'medium_fast', catchRate: 45,  learnset: 'hitmonchan' },
    lickitung:  { dex: 108, name: 'Lickitung',  types: ['normal'],            base: { hp: 90,  atk: 55,  def: 75,  spd: 30,  spc: 60 },  baseExp: 127, growth: 'medium_fast', catchRate: 45,  learnset: 'lickitung' },
    koffing:    { dex: 109, name: 'Koffing',    types: ['poison'],            base: { hp: 40,  atk: 65,  def: 95,  spd: 35,  spc: 60 },  baseExp: 114, growth: 'medium_fast', catchRate: 190, evolvesTo: 'weezing', evolveLevel: 35, learnset: 'koffing' },
    weezing:    { dex: 110, name: 'Weezing',    types: ['poison'],            base: { hp: 65,  atk: 90,  def: 120, spd: 60,  spc: 85 },  baseExp: 173, growth: 'medium_fast', catchRate: 60,  learnset: 'koffing' },
    rhyhorn:    { dex: 111, name: 'Rhyhorn',    types: ['ground', 'rock'],    base: { hp: 80,  atk: 85,  def: 95,  spd: 25,  spc: 30 },  baseExp: 135, growth: 'slow',        catchRate: 120, evolvesTo: 'rhydon', evolveLevel: 42, learnset: 'rhyhorn' },
    rhydon:     { dex: 112, name: 'Rhydon',     types: ['ground', 'rock'],    base: { hp: 105, atk: 130, def: 120, spd: 40,  spc: 45 },  baseExp: 204, growth: 'slow',        catchRate: 60,  learnset: 'rhyhorn' },
    chansey:    { dex: 113, name: 'Chansey',    types: ['normal'],            base: { hp: 250, atk: 5,   def: 5,   spd: 50,  spc: 105 }, baseExp: 255, growth: 'fast',        catchRate: 30,  learnset: 'chansey' },
    tangela:    { dex: 114, name: 'Tangela',    types: ['grass'],             base: { hp: 65,  atk: 55,  def: 115, spd: 60,  spc: 100 }, baseExp: 166, growth: 'medium_fast', catchRate: 45,  learnset: 'tangela' },
    kangaskhan: { dex: 115, name: 'Kangaskhan', types: ['normal'],            base: { hp: 105, atk: 95,  def: 80,  spd: 90,  spc: 40 },  baseExp: 175, growth: 'medium_fast', catchRate: 45,  learnset: 'kangaskhan' },
    horsea:     { dex: 116, name: 'Horsea',     types: ['water'],             base: { hp: 30,  atk: 40,  def: 70,  spd: 60,  spc: 70 },  baseExp: 83,  growth: 'medium_fast', catchRate: 225, evolvesTo: 'seadra', evolveLevel: 32, learnset: 'horsea' },
    seadra:     { dex: 117, name: 'Seadra',     types: ['water'],             base: { hp: 55,  atk: 65,  def: 95,  spd: 85,  spc: 95 },  baseExp: 155, growth: 'medium_fast', catchRate: 75,  learnset: 'horsea' },
    goldeen:    { dex: 118, name: 'Goldeen',    types: ['water'],             base: { hp: 45,  atk: 67,  def: 60,  spd: 63,  spc: 50 },  baseExp: 111, growth: 'medium_fast', catchRate: 225, evolvesTo: 'seaking', evolveLevel: 33, learnset: 'goldeen' },
    seaking:    { dex: 119, name: 'Seaking',    types: ['water'],             base: { hp: 80,  atk: 92,  def: 65,  spd: 68,  spc: 80 },  baseExp: 170, growth: 'medium_fast', catchRate: 60,  learnset: 'goldeen' },
    staryu:     { dex: 120, name: 'Staryu',     types: ['water'],             base: { hp: 30,  atk: 45,  def: 55,  spd: 85,  spc: 70 },  baseExp: 105, growth: 'slow',        catchRate: 225, evoItems: { waterstone: 'starmie' }, learnset: 'staryu' },
    starmie:    { dex: 121, name: 'Starmie',    types: ['water', 'psychic'],  base: { hp: 60,  atk: 75,  def: 85,  spd: 115, spc: 100 }, baseExp: 207, growth: 'slow',        catchRate: 60,  learnset: 'staryu' },
    mr_mime:    { dex: 122, name: 'Mr. Mime',   types: ['psychic'],           base: { hp: 40,  atk: 45,  def: 65,  spd: 90,  spc: 100 }, baseExp: 136, growth: 'medium_fast', catchRate: 45,  learnset: 'mr_mime' },
    scyther:    { dex: 123, name: 'Scyther',    types: ['bug', 'flying'],     base: { hp: 70,  atk: 110, def: 80,  spd: 105, spc: 55 },  baseExp: 187, growth: 'medium_fast', catchRate: 45,  learnset: 'scyther' },
    jynx:       { dex: 124, name: 'Jynx',       types: ['ice', 'psychic'],    base: { hp: 65,  atk: 50,  def: 35,  spd: 95,  spc: 95 },  baseExp: 137, growth: 'medium_fast', catchRate: 45,  learnset: 'jynx' },
    electabuzz: { dex: 125, name: 'Electabuzz', types: ['electric'],          base: { hp: 65,  atk: 83,  def: 57,  spd: 105, spc: 85 },  baseExp: 156, growth: 'medium_fast', catchRate: 45,  learnset: 'electabuzz' },
    magmar:     { dex: 126, name: 'Magmar',     types: ['fire'],              base: { hp: 65,  atk: 95,  def: 57,  spd: 93,  spc: 85 },  baseExp: 167, growth: 'medium_fast', catchRate: 45,  learnset: 'magmar' },
    pinsir:     { dex: 127, name: 'Pinsir',     types: ['bug'],               base: { hp: 65,  atk: 125, def: 100, spd: 85,  spc: 55 },  baseExp: 200, growth: 'slow',        catchRate: 45,  learnset: 'pinsir' },
    tauros:     { dex: 128, name: 'Tauros',     types: ['normal'],            base: { hp: 75,  atk: 100, def: 95,  spd: 110, spc: 70 },  baseExp: 211, growth: 'slow',        catchRate: 45,  learnset: 'tauros' },
    magikarp:   { dex: 129, name: 'Magikarp',   types: ['water'],             base: { hp: 20,  atk: 10,  def: 55,  spd: 80,  spc: 20 },  baseExp: 20,  growth: 'slow',        catchRate: 255, evolvesTo: 'gyarados', evolveLevel: 20, learnset: [[1, 'splash'], [15, 'tackle']] },
    gyarados:   { dex: 130, name: 'Gyarados',   types: ['water', 'flying'],   base: { hp: 95,  atk: 125, def: 79,  spd: 81,  spc: 100 }, baseExp: 214, growth: 'slow',        catchRate: 45,  learnset: 'gyarados' },
    lapras:     { dex: 131, name: 'Lapras',     types: ['water', 'ice'],      base: { hp: 130, atk: 85,  def: 80,  spd: 60,  spc: 95 },  baseExp: 219, growth: 'slow',        catchRate: 45,  learnset: 'lapras' },
    ditto:      { dex: 132, name: 'Ditto',      types: ['normal'],            base: { hp: 48,  atk: 48,  def: 48,  spd: 48,  spc: 48 },  baseExp: 61,  growth: 'medium_fast', catchRate: 35,  learnset: [[1, 'transform']] },
    eevee:      { dex: 133, name: 'Eevee',      types: ['normal'],            base: { hp: 55,  atk: 55,  def: 50,  spd: 55,  spc: 65 },  baseExp: 92,  growth: 'medium_fast', catchRate: 45,  evoItems: { waterstone: 'vaporeon', thunderstone: 'jolteon', firestone: 'flareon' }, learnset: 'eevee' },
    vaporeon:   { dex: 134, name: 'Vaporeon',   types: ['water'],             base: { hp: 130, atk: 65,  def: 60,  spd: 65,  spc: 110 }, baseExp: 196, growth: 'medium_fast', catchRate: 45,  learnset: 'vaporeon' },
    jolteon:    { dex: 135, name: 'Jolteon',    types: ['electric'],          base: { hp: 65,  atk: 65,  def: 60,  spd: 130, spc: 110 }, baseExp: 197, growth: 'medium_fast', catchRate: 45,  learnset: 'jolteon' },
    flareon:    { dex: 136, name: 'Flareon',    types: ['fire'],              base: { hp: 65,  atk: 130, def: 60,  spd: 65,  spc: 110 }, baseExp: 198, growth: 'medium_fast', catchRate: 45,  learnset: 'flareon' },
    porygon:    { dex: 137, name: 'Porygon',    types: ['normal'],            base: { hp: 65,  atk: 60,  def: 70,  spd: 40,  spc: 75 },  baseExp: 130, growth: 'medium_fast', catchRate: 45,  learnset: 'porygon' },
    omanyte:    { dex: 138, name: 'Omanyte',    types: ['rock', 'water'],     base: { hp: 35,  atk: 40,  def: 100, spd: 35,  spc: 90 },  baseExp: 120, growth: 'medium_fast', catchRate: 45,  evolvesTo: 'omastar', evolveLevel: 40, learnset: 'omanyte' },
    omastar:    { dex: 139, name: 'Omastar',    types: ['rock', 'water'],     base: { hp: 70,  atk: 60,  def: 125, spd: 55,  spc: 115 }, baseExp: 199, growth: 'medium_fast', catchRate: 45,  learnset: 'omanyte' },
    kabuto:     { dex: 140, name: 'Kabuto',     types: ['rock', 'water'],     base: { hp: 30,  atk: 80,  def: 90,  spd: 55,  spc: 45 },  baseExp: 119, growth: 'medium_fast', catchRate: 45,  evolvesTo: 'kabutops', evolveLevel: 40, learnset: 'kabuto' },
    kabutops:   { dex: 141, name: 'Kabutops',   types: ['rock', 'water'],     base: { hp: 60,  atk: 115, def: 105, spd: 80,  spc: 70 },  baseExp: 201, growth: 'medium_fast', catchRate: 45,  learnset: 'kabuto' },
    aerodactyl: { dex: 142, name: 'Aerodactyl', types: ['rock', 'flying'],    base: { hp: 80,  atk: 105, def: 65,  spd: 130, spc: 60 },  baseExp: 202, growth: 'slow',        catchRate: 45,  learnset: 'aerodactyl' },
    snorlax:    { dex: 143, name: 'Snorlax',    types: ['normal'],            base: { hp: 160, atk: 110, def: 65,  spd: 30,  spc: 65 },  baseExp: 154, growth: 'slow',        catchRate: 25,  learnset: 'snorlax' },
    articuno:   { dex: 144, name: 'Articuno',   types: ['ice', 'flying'],     base: { hp: 90,  atk: 85,  def: 100, spd: 85,  spc: 125 }, baseExp: 215, growth: 'slow',        catchRate: 3,   legendary: true, learnset: 'articuno' },
    zapdos:     { dex: 145, name: 'Zapdos',     types: ['electric', 'flying'],base: { hp: 90,  atk: 90,  def: 85,  spd: 100, spc: 125 }, baseExp: 216, growth: 'slow',        catchRate: 3,   legendary: true, learnset: 'zapdos' },
    moltres:    { dex: 146, name: 'Moltres',    types: ['fire', 'flying'],    base: { hp: 90,  atk: 100, def: 90,  spd: 90,  spc: 125 }, baseExp: 217, growth: 'slow',        catchRate: 3,   legendary: true, learnset: 'moltres' },
    dratini:    { dex: 147, name: 'Dratini',    types: ['dragon'],            base: { hp: 41,  atk: 64,  def: 45,  spd: 50,  spc: 50 },  baseExp: 67,  growth: 'slow',        catchRate: 45,  evolvesTo: 'dragonair', evolveLevel: 30, learnset: 'dratini' },
    dragonair:  { dex: 148, name: 'Dragonair',  types: ['dragon'],            base: { hp: 61,  atk: 84,  def: 65,  spd: 70,  spc: 70 },  baseExp: 144, growth: 'slow',        catchRate: 45,  evolvesTo: 'dragonite', evolveLevel: 55, learnset: 'dratini' },
    dragonite:  { dex: 149, name: 'Dragonite',  types: ['dragon', 'flying'],  base: { hp: 91,  atk: 134, def: 95,  spd: 80,  spc: 100 }, baseExp: 218, growth: 'slow',        catchRate: 45,  learnset: 'dratini' },
    mewtwo:     { dex: 150, name: 'Mewtwo',     types: ['psychic'],           base: { hp: 106, atk: 110, def: 90,  spd: 130, spc: 154 }, baseExp: 220, growth: 'slow',        catchRate: 3,   legendary: true, learnset: 'mewtwo' },
    mew:        { dex: 151, name: 'Mew',        types: ['psychic'],           base: { hp: 100, atk: 100, def: 100, spd: 100, spc: 100 }, baseExp: 64,  growth: 'medium_slow', catchRate: 45,  legendary: true, learnset: 'mew' }
  },

  /* -------------------------------------------------------------------
     MOVIMIENTOS POR NIVEL compartidos por familias (basados en Rojo/Azul,
     adaptados a los movimientos disponibles en el juego)
     ------------------------------------------------------------------- */
  LEARNSETS: {
    bulbasaur:  [[1, 'tackle'], [1, 'growl'], [7, 'leech_seed'], [13, 'vine_whip'], [20, 'poison_powder'], [27, 'razor_leaf'], [34, 'growth'], [41, 'sleep_powder'], [48, 'solar_beam']],
    charmander: [[1, 'scratch'], [1, 'growl'], [9, 'ember'], [15, 'leer'], [22, 'rage'], [30, 'slash'], [38, 'flamethrower'], [46, 'fire_spin']],
    squirtle:   [[1, 'tackle'], [1, 'tail_whip'], [8, 'bubble'], [15, 'water_gun'], [22, 'bite'], [28, 'withdraw'], [35, 'skull_bash'], [42, 'hydro_pump']],
    pidgey:     [[1, 'gust'], [5, 'sand_attack'], [12, 'quick_attack'], [19, 'whirlwind'], [28, 'wing_attack'], [36, 'agility']],
    rattata:    [[1, 'tackle'], [1, 'tail_whip'], [7, 'quick_attack'], [14, 'hyper_fang'], [23, 'focus_energy'], [34, 'super_fang']],
    spearow:    [[1, 'peck'], [1, 'growl'], [9, 'leer'], [15, 'fury_attack'], [29, 'drill_peck'], [36, 'agility']],
    ekans:      [[1, 'wrap'], [1, 'leer'], [10, 'poison_sting'], [17, 'bite'], [24, 'glare'], [31, 'screech'], [38, 'acid']],
    pikachu:    [[1, 'thunder_shock'], [1, 'growl'], [9, 'thunder_wave'], [16, 'quick_attack'], [26, 'swift'], [33, 'agility'], [43, 'thunder']],
    sandshrew:  [[1, 'scratch'], [10, 'sand_attack'], [17, 'slash'], [24, 'poison_sting'], [31, 'swift'], [38, 'fury_swipes']],
    nidoran_f:  [[1, 'growl'], [1, 'tackle'], [8, 'scratch'], [14, 'poison_sting'], [21, 'tail_whip'], [29, 'bite'], [36, 'fury_swipes'], [43, 'double_kick']],
    nidoqueen:  [[1, 'tackle'], [1, 'scratch'], [1, 'tail_whip'], [14, 'poison_sting'], [23, 'body_slam'], [40, 'double_kick']],
    nidoran_m:  [[1, 'leer'], [1, 'tackle'], [8, 'horn_attack'], [14, 'poison_sting'], [21, 'focus_energy'], [29, 'fury_attack'], [36, 'horn_drill'], [43, 'double_kick']],
    nidoking:   [[1, 'tackle'], [1, 'horn_attack'], [1, 'poison_sting'], [23, 'thrash'], [40, 'double_kick']],
    clefairy:   [[1, 'pound'], [1, 'growl'], [13, 'sing'], [18, 'double_slap'], [24, 'minimize'], [31, 'metronome'], [39, 'defense_curl'], [48, 'light_screen']],
    clefable:   [[1, 'sing'], [1, 'double_slap'], [1, 'minimize'], [1, 'metronome']],
    vulpix:     [[1, 'ember'], [1, 'tail_whip'], [16, 'quick_attack'], [21, 'roar'], [28, 'confuse_ray'], [35, 'flamethrower'], [42, 'fire_spin']],
    ninetales:  [[1, 'ember'], [1, 'tail_whip'], [1, 'quick_attack'], [1, 'confuse_ray'], [40, 'flamethrower'], [50, 'fire_blast']],
    jigglypuff: [[1, 'sing'], [9, 'pound'], [19, 'defense_curl'], [24, 'double_slap'], [29, 'rest'], [34, 'body_slam'], [39, 'double_edge']],
    zubat:      [[1, 'leech_life'], [10, 'supersonic'], [15, 'bite'], [21, 'confuse_ray'], [28, 'wing_attack'], [36, 'haze']],
    oddish:     [[1, 'absorb'], [15, 'poison_powder'], [17, 'stun_spore'], [19, 'sleep_powder'], [24, 'acid'], [33, 'petal_dance'], [46, 'solar_beam']],
    vileplume:  [[1, 'stun_spore'], [1, 'sleep_powder'], [1, 'acid'], [1, 'petal_dance'], [30, 'mega_drain'], [46, 'solar_beam']],
    paras:      [[1, 'scratch'], [13, 'stun_spore'], [20, 'leech_life'], [27, 'spore'], [34, 'slash'], [41, 'growth']],
    venonat:    [[1, 'tackle'], [11, 'supersonic'], [19, 'confusion'], [22, 'poison_powder'], [27, 'leech_life'], [30, 'stun_spore'], [35, 'psybeam'], [38, 'sleep_powder'], [43, 'psychic_move']],
    diglett:    [[1, 'scratch'], [15, 'growl'], [19, 'dig'], [24, 'sand_attack'], [31, 'slash'], [40, 'earthquake']],
    meowth:     [[1, 'scratch'], [1, 'growl'], [12, 'bite'], [17, 'pay_day'], [24, 'screech'], [33, 'fury_swipes'], [44, 'slash']],
    psyduck:    [[1, 'scratch'], [28, 'tail_whip'], [36, 'confusion'], [43, 'fury_swipes'], [52, 'hydro_pump']],
    mankey:     [[1, 'scratch'], [1, 'leer'], [15, 'karate_chop'], [21, 'fury_swipes'], [27, 'focus_energy'], [33, 'seismic_toss'], [39, 'thrash']],
    growlithe:  [[1, 'bite'], [1, 'roar'], [18, 'ember'], [23, 'leer'], [30, 'take_down'], [39, 'agility'], [50, 'flamethrower']],
    arcanine:   [[1, 'roar'], [1, 'ember'], [1, 'leer'], [1, 'take_down'], [45, 'flamethrower'], [55, 'fire_blast']],
    poliwag:    [[1, 'bubble'], [16, 'hypnosis'], [19, 'water_gun'], [25, 'double_slap'], [31, 'body_slam'], [38, 'amnesia'], [45, 'hydro_pump']],
    poliwrath:  [[1, 'hypnosis'], [1, 'water_gun'], [1, 'double_slap'], [1, 'body_slam'], [40, 'submission'], [50, 'hydro_pump']],
    kadabra:    [[1, 'teleport'], [16, 'confusion'], [27, 'psybeam'], [31, 'recover'], [38, 'psychic_move'], [42, 'reflect']],
    machop:     [[1, 'karate_chop'], [20, 'low_kick'], [25, 'leer'], [32, 'focus_energy'], [39, 'seismic_toss'], [46, 'submission']],
    bellsprout: [[1, 'vine_whip'], [1, 'growth'], [13, 'wrap'], [15, 'poison_powder'], [18, 'sleep_powder'], [21, 'stun_spore'], [26, 'acid'], [33, 'razor_leaf'], [42, 'slam']],
    victreebel: [[1, 'sleep_powder'], [1, 'stun_spore'], [1, 'acid'], [1, 'razor_leaf'], [40, 'slam'], [50, 'solar_beam']],
    tentacool:  [[1, 'acid'], [7, 'supersonic'], [13, 'wrap'], [18, 'poison_sting'], [22, 'water_gun'], [27, 'constrict'], [33, 'barrier'], [40, 'screech'], [48, 'hydro_pump']],
    geodude:    [[1, 'tackle'], [11, 'defense_curl'], [16, 'rock_throw'], [21, 'self_destruct'], [26, 'harden'], [31, 'earthquake'], [36, 'explosion'], [44, 'rock_slide']],
    ponyta:     [[1, 'ember'], [30, 'tail_whip'], [32, 'stomp'], [35, 'growl'], [39, 'fire_spin'], [43, 'take_down'], [48, 'agility'], [55, 'fire_blast']],
    slowpoke:   [[1, 'confusion'], [22, 'headbutt'], [27, 'growl'], [33, 'water_gun'], [37, 'withdraw'], [40, 'amnesia'], [48, 'psychic_move']],
    magnemite:  [[1, 'tackle'], [21, 'sonic_boom'], [25, 'thunder_shock'], [29, 'supersonic'], [35, 'thunder_wave'], [41, 'swift'], [47, 'screech'], [54, 'thunderbolt']],
    farfetchd:  [[1, 'peck'], [1, 'sand_attack'], [7, 'leer'], [15, 'fury_attack'], [23, 'swords_dance'], [31, 'agility'], [39, 'slash']],
    doduo:      [[1, 'peck'], [20, 'growl'], [24, 'fury_attack'], [30, 'drill_peck'], [36, 'rage'], [40, 'tri_attack'], [44, 'agility']],
    seel:       [[1, 'headbutt'], [30, 'growl'], [35, 'aurora_beam'], [40, 'rest'], [45, 'take_down'], [50, 'ice_beam']],
    grimer:     [[1, 'pound'], [30, 'poison_gas'], [33, 'minimize'], [37, 'sludge'], [42, 'harden'], [48, 'screech'], [55, 'acid_armor']],
    shellder:   [[1, 'tackle'], [1, 'withdraw'], [18, 'supersonic'], [23, 'clamp'], [30, 'aurora_beam'], [39, 'leer'], [50, 'ice_beam']],
    cloyster:   [[1, 'withdraw'], [1, 'supersonic'], [1, 'clamp'], [1, 'aurora_beam'], [45, 'ice_beam'], [50, 'spike_cannon']],
    gastly:     [[1, 'lick'], [1, 'confuse_ray'], [1, 'night_shade'], [27, 'hypnosis'], [35, 'dream_eater']],
    onix:       [[1, 'tackle'], [1, 'screech'], [15, 'bind'], [19, 'rock_throw'], [25, 'rage'], [33, 'slam'], [43, 'harden'], [50, 'rock_slide']],
    drowzee:    [[1, 'pound'], [1, 'hypnosis'], [17, 'confusion'], [24, 'headbutt'], [29, 'poison_gas'], [32, 'psychic_move'], [37, 'meditate']],
    krabby:     [[1, 'bubble'], [1, 'leer'], [20, 'vice_grip'], [25, 'guillotine'], [30, 'stomp'], [35, 'crabhammer'], [40, 'harden']],
    voltorb:    [[1, 'tackle'], [1, 'screech'], [17, 'sonic_boom'], [22, 'self_destruct'], [29, 'light_screen'], [36, 'swift'], [43, 'explosion'], [50, 'thunderbolt']],
    exeggcute:  [[1, 'barrage'], [1, 'hypnosis'], [25, 'reflect'], [28, 'leech_seed'], [32, 'stun_spore'], [37, 'poison_powder'], [42, 'solar_beam'], [48, 'sleep_powder']],
    exeggutor:  [[1, 'barrage'], [1, 'hypnosis'], [28, 'stomp'], [35, 'egg_bomb'], [45, 'psychic_move'], [55, 'solar_beam']],
    cubone:     [[1, 'bone_club'], [1, 'growl'], [25, 'leer'], [31, 'focus_energy'], [38, 'thrash'], [43, 'bonemerang'], [46, 'rage'], [52, 'earthquake']],
    hitmonlee:  [[1, 'double_kick'], [1, 'meditate'], [33, 'rolling_kick'], [38, 'jump_kick'], [43, 'focus_energy'], [48, 'hi_jump_kick'], [53, 'mega_kick']],
    hitmonchan: [[1, 'comet_punch'], [1, 'agility'], [33, 'fire_punch'], [38, 'ice_punch'], [43, 'thunder_punch'], [48, 'mega_punch']],
    lickitung:  [[1, 'wrap'], [1, 'supersonic'], [7, 'stomp'], [23, 'defense_curl'], [31, 'slam'], [39, 'screech'], [47, 'body_slam']],
    koffing:    [[1, 'tackle'], [1, 'smog'], [32, 'sludge'], [37, 'smokescreen'], [40, 'self_destruct'], [45, 'haze'], [48, 'explosion']],
    rhyhorn:    [[1, 'horn_attack'], [30, 'stomp'], [35, 'tail_whip'], [40, 'fury_attack'], [45, 'horn_drill'], [50, 'leer'], [55, 'take_down'], [60, 'earthquake']],
    chansey:    [[1, 'pound'], [1, 'double_slap'], [12, 'soft_boiled'], [24, 'sing'], [30, 'growl'], [38, 'minimize'], [44, 'defense_curl'], [48, 'light_screen'], [54, 'double_edge']],
    tangela:    [[1, 'constrict'], [1, 'bind'], [29, 'absorb'], [32, 'poison_powder'], [36, 'stun_spore'], [39, 'sleep_powder'], [45, 'slam'], [49, 'growth'], [55, 'mega_drain']],
    kangaskhan: [[1, 'comet_punch'], [1, 'rage'], [26, 'bite'], [31, 'tail_whip'], [36, 'mega_punch'], [41, 'leer'], [50, 'body_slam']],
    horsea:     [[1, 'bubble'], [19, 'smokescreen'], [24, 'leer'], [30, 'water_gun'], [37, 'agility'], [45, 'hydro_pump']],
    goldeen:    [[1, 'peck'], [1, 'tail_whip'], [19, 'supersonic'], [24, 'horn_attack'], [30, 'fury_attack'], [37, 'surf'], [45, 'horn_drill'], [54, 'agility']],
    staryu:     [[1, 'tackle'], [17, 'water_gun'], [22, 'harden'], [27, 'recover'], [32, 'swift'], [37, 'minimize'], [42, 'light_screen'], [47, 'hydro_pump']],
    mr_mime:    [[1, 'confusion'], [1, 'barrier'], [23, 'light_screen'], [31, 'double_slap'], [39, 'meditate'], [47, 'psychic_move']],
    scyther:    [[1, 'quick_attack'], [17, 'leer'], [20, 'focus_energy'], [24, 'double_team'], [29, 'slash'], [35, 'swords_dance'], [42, 'agility'], [50, 'wing_attack']],
    jynx:       [[1, 'pound'], [1, 'lovely_kiss'], [18, 'lick'], [23, 'double_slap'], [31, 'ice_punch'], [39, 'body_slam'], [47, 'thrash'], [58, 'blizzard']],
    electabuzz: [[1, 'quick_attack'], [1, 'leer'], [25, 'thunder_shock'], [34, 'screech'], [37, 'thunder_punch'], [42, 'light_screen'], [54, 'thunder']],
    magmar:     [[1, 'ember'], [25, 'leer'], [36, 'confuse_ray'], [39, 'fire_punch'], [43, 'smokescreen'], [48, 'smog'], [55, 'flamethrower']],
    pinsir:     [[1, 'vice_grip'], [25, 'seismic_toss'], [30, 'guillotine'], [36, 'focus_energy'], [43, 'harden'], [49, 'slash'], [54, 'swords_dance']],
    tauros:     [[1, 'tackle'], [21, 'stomp'], [28, 'tail_whip'], [35, 'leer'], [44, 'rage'], [51, 'take_down'], [58, 'body_slam']],
    gyarados:   [[1, 'bite'], [1, 'dragon_rage'], [1, 'leer'], [20, 'bite'], [25, 'dragon_rage'], [32, 'leer'], [41, 'hydro_pump'], [52, 'hyper_beam']],
    lapras:     [[1, 'water_gun'], [1, 'growl'], [16, 'sing'], [25, 'body_slam'], [31, 'confuse_ray'], [38, 'ice_beam'], [46, 'hydro_pump']],
    eevee:      [[1, 'tackle'], [1, 'sand_attack'], [27, 'quick_attack'], [31, 'tail_whip'], [37, 'bite'], [45, 'take_down']],
    vaporeon:   [[1, 'tackle'], [1, 'sand_attack'], [1, 'quick_attack'], [1, 'water_gun'], [31, 'water_gun'], [37, 'tail_whip'], [40, 'bite'], [42, 'acid_armor'], [44, 'haze'], [54, 'hydro_pump']],
    jolteon:    [[1, 'tackle'], [1, 'sand_attack'], [1, 'quick_attack'], [1, 'thunder_shock'], [37, 'tail_whip'], [40, 'thunder_wave'], [42, 'double_kick'], [44, 'agility'], [48, 'pin_missile'], [54, 'thunder']],
    flareon:    [[1, 'tackle'], [1, 'sand_attack'], [1, 'quick_attack'], [1, 'ember'], [37, 'tail_whip'], [40, 'bite'], [42, 'leer'], [44, 'fire_spin'], [48, 'rage'], [54, 'flamethrower']],
    porygon:    [[1, 'tackle'], [1, 'sharpen'], [23, 'psybeam'], [28, 'recover'], [35, 'agility'], [42, 'tri_attack']],
    omanyte:    [[1, 'water_gun'], [1, 'withdraw'], [34, 'horn_attack'], [39, 'leer'], [46, 'spike_cannon'], [53, 'hydro_pump']],
    kabuto:     [[1, 'scratch'], [1, 'harden'], [34, 'absorb'], [39, 'slash'], [44, 'leer'], [49, 'hydro_pump']],
    aerodactyl: [[1, 'wing_attack'], [1, 'agility'], [33, 'supersonic'], [38, 'bite'], [45, 'take_down'], [54, 'hyper_beam']],
    snorlax:    [[1, 'headbutt'], [1, 'amnesia'], [1, 'rest'], [35, 'body_slam'], [41, 'harden'], [48, 'double_edge'], [56, 'hyper_beam']],
    articuno:   [[1, 'peck'], [1, 'ice_beam'], [51, 'blizzard'], [55, 'agility'], [60, 'reflect']],
    zapdos:     [[1, 'thunder_shock'], [1, 'drill_peck'], [51, 'thunder'], [55, 'agility'], [60, 'light_screen']],
    moltres:    [[1, 'peck'], [1, 'fire_spin'], [45, 'flamethrower'], [51, 'leer'], [55, 'agility'], [60, 'sky_attack']],
    dratini:    [[1, 'wrap'], [1, 'leer'], [10, 'thunder_wave'], [20, 'agility'], [30, 'slam'], [40, 'dragon_rage'], [50, 'hyper_beam']],
    mewtwo:     [[1, 'confusion'], [1, 'swift'], [1, 'psychic_move'], [63, 'barrier'], [70, 'recover'], [81, 'amnesia']],
    mew:        [[1, 'pound'], [10, 'transform'], [20, 'mega_punch'], [30, 'metronome'], [40, 'psychic_move']]
  },

  /* Orden de los iniciales en la pantalla de selección */
  STARTERS: ['bulbasaur', 'charmander', 'squirtle'],

  /* -------------------------------------------------------------------
     OBJETOS (Poké Tienda / Mochila) — tab = pestaña de la tienda
     kind: ball · potion · revive · candy · serum · shinyserum · scroll · shard · evo · held · lure · vitamin
     shop: false = no se vende (botín exclusivo de Mazmorras)
     sprite: icono de PokéAPI (/sprites/items/<sprite>.png) · icon: emoji de respaldo
     ------------------------------------------------------------------- */
  SHOP_TABS: [
    { id: 'balls',    name: 'Balls',      icon: '⚪' },
    { id: 'meds',     name: 'Botiquín',   icon: '💊' },
    { id: 'evo',      name: 'Evolución',  icon: '💎' },
    { id: 'held',     name: 'Equipables', icon: '🎒' },
    { id: 'lures',    name: 'Cebos',      icon: '🌟' },
    { id: 'vitamins', name: 'Vitaminas',  icon: '💪' },
    { id: 'dungeon',  name: 'Mazmorra',   icon: '🗝', shop: false }   // botín exclusivo: solo en la Mochila
  ],

  ITEMS: {
    /* ---- Balls ---- */
    pokeball:     { name: 'Poké Ball',      tab: 'balls',    kind: 'ball',    price: 200,    ratio: 1,   sprite: 'poke-ball',     icon: '🔴', desc: 'La Ball básica para atrapar Pokémon.' },
    greatball:    { name: 'Super Ball',     tab: 'balls',    kind: 'ball',    price: 600,    ratio: 1.5, sprite: 'great-ball',    icon: '🔵', desc: 'Mejor índice de captura que la Poké Ball.' },
    ultraball:    { name: 'Ultra Ball',     tab: 'balls',    kind: 'ball',    price: 1200,   ratio: 2,   sprite: 'ultra-ball',    icon: '🟡', desc: 'Ball de alto rendimiento.' },
    masterball:   { name: 'Master Ball',    tab: 'balls',    kind: 'ball',    price: 150000, ratio: 255, guaranteed: true, sprite: 'master-ball', icon: '🟣', desc: 'Captura garantizada. Sin fallos.' },
    /* ---- Botiquín / Especiales ---- */
    potion:       { name: 'Poción',         tab: 'meds',     kind: 'potion',  price: 150,    heal: 20,   sprite: 'potion',        icon: '🧴', desc: 'Restaura 20 PS a un Pokémon.' },
    superpotion:  { name: 'Superpoción',    tab: 'meds',     kind: 'potion',  price: 400,    heal: 50,   sprite: 'super-potion',  icon: '🧴', desc: 'Restaura 50 PS a un Pokémon.' },
    hyperpotion:  { name: 'Hiperpoción',    tab: 'meds',     kind: 'potion',  price: 1500,   heal: 200,  sprite: 'hyper-potion',  icon: '🧴', desc: 'Restaura 200 PS a un Pokémon.' },
    revive:       { name: 'Revivir',        tab: 'meds',     kind: 'revive',  price: 3000,               sprite: 'revive',        icon: '💛', desc: 'Reanima a un Pokémon debilitado con el 50 % de sus PS. También en combate.' },
    rarecandy:    { name: 'Caramelo Raro',  tab: 'meds',     kind: 'candy',   price: 15000,  levels: 1,  sprite: 'rare-candy',    icon: '🍬', desc: 'Sube 1 nivel al instante.' },
    xlcandy:      { name: 'Caramelo XL',    tab: 'meds',     kind: 'candy',   price: 120000, levels: 10, sprite: 'exp-candy-xl',  icon: '🍭', desc: 'Sube 10 niveles de golpe (hasta su nivel máximo).' },
    alphaserum:   { name: 'Suero Alfa',     tab: 'meds',     kind: 'serum',   price: 100000,             sprite: 'red-orb',       icon: '🧪', desc: 'Convierte para siempre a un Pokémon en ALFA (+40 % estadísticas, más grande y con aura roja).' },
    /* ---- Evolución ---- */
    firestone:    { name: 'Piedra Fuego',   tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'fire-stone',    icon: '🔥', desc: 'Vulpix, Growlithe y Eevee.' },
    waterstone:   { name: 'Piedra Agua',    tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'water-stone',   icon: '💧', desc: 'Poliwhirl, Shellder, Staryu y Eevee.' },
    thunderstone: { name: 'Piedra Trueno',  tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'thunder-stone', icon: '⚡', desc: 'Pikachu y Eevee.' },
    leafstone:    { name: 'Piedra Hoja',    tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'leaf-stone',    icon: '🍃', desc: 'Gloom, Weepinbell y Exeggcute.' },
    moonstone:    { name: 'Piedra Lunar',   tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'moon-stone',    icon: '🌙', desc: 'Nidorina, Nidorino, Clefairy y Jigglypuff.' },
    linkcable:    { name: 'Cable Link',     tab: 'evo',      kind: 'evo',     price: 12000,              sprite: 'linking-cord',  icon: '🔗', desc: 'Kadabra, Machoke, Graveler y Haunter (evolución por intercambio).' },
    /* ---- Equipables (1 por Pokémon) ---- */
    expshare:     { name: 'Repartir EXP',   tab: 'held',     kind: 'held',    price: 25000,              sprite: 'exp-share',     icon: '📡', desc: 'El portador gana el 50 % de la EXP aunque no salga a combatir.' },
    luckyegg:     { name: 'Huevo Suerte',   tab: 'held',     kind: 'held',    price: 40000,              sprite: 'lucky-egg',     icon: '🥚', desc: '+50 % de EXP para el portador.' },
    leftovers:    { name: 'Restos',         tab: 'held',     kind: 'held',    price: 35000,              sprite: 'leftovers',     icon: '🍎', desc: 'Recupera el 8 % de los PS máximos al final de cada turno.' },
    lifeorb:      { name: 'Vidasfera',      tab: 'held',     kind: 'held',    price: 35000,              sprite: 'life-orb',      icon: '🔮', desc: '+30 % de daño, pero pierde el 10 % de sus PS al atacar.' },
    scopelens:    { name: 'Periscopio',     tab: 'held',     kind: 'held',    price: 30000,              sprite: 'scope-lens',    icon: '🔭', desc: 'Duplica la probabilidad de golpe crítico.' },
    amuletcoin:   { name: 'Moneda Amuleto', tab: 'held',     kind: 'held',    price: 30000,              sprite: 'amulet-coin',   icon: '🪙', desc: '+50 % de ₽ al ganar si el portador está en el equipo.' },
    /* ---- Cebos e Inciensos ---- */
    rareincense:  { name: 'Incienso Raro',  tab: 'lures',    kind: 'lure',    price: 30000,  lure: 'rare',  sprite: 'luck-incense', icon: '🌟', desc: '10 combates: solo aparecen los Pokémon raros y ultra raros de la zona.' },
    alphalure:    { name: 'Cebo Alfa',      tab: 'lures',    kind: 'lure',    price: 40000,  lure: 'alpha', sprite: 'honey',        icon: '🔴', desc: 'Los próximos 5 encuentros salvajes serán Alfa.' },
    shinyincense: { name: 'Incienso Shiny', tab: 'lures',    kind: 'lure',    price: 60000,  lure: 'shiny', sprite: 'shiny-charm',  icon: '✨', desc: '10 combates: probabilidad de Shiny x5.' },
    /* ---- Vitaminas ---- */
    hpup:         { name: 'Más PS',         tab: 'vitamins', kind: 'vitamin', price: 10000,  stat: 'hp',  sprite: 'hp-up',   icon: '❤️', desc: '+3 % de PS (máx. 30 por Pokémon). Se conserva al renacer.' },
    protein:      { name: 'Proteína',       tab: 'vitamins', kind: 'vitamin', price: 10000,  stat: 'atk', sprite: 'protein', icon: '💪', desc: '+3 % de Ataque (máx. 30). Se conserva al renacer.' },
    iron:         { name: 'Hierro',         tab: 'vitamins', kind: 'vitamin', price: 10000,  stat: 'def', sprite: 'iron',    icon: '🛡️', desc: '+3 % de Defensa (máx. 30). Se conserva al renacer.' },
    carbos:       { name: 'Carburante',     tab: 'vitamins', kind: 'vitamin', price: 10000,  stat: 'spd', sprite: 'carbos',  icon: '👟', desc: '+3 % de Velocidad (máx. 30). Se conserva al renacer.' },
    calcium:      { name: 'Calcio',         tab: 'vitamins', kind: 'vitamin', price: 10000,  stat: 'spc', sprite: 'calcium', icon: '🧠', desc: '+3 % de Especial (máx. 30). Se conserva al renacer.' },
    /* ---- Botín exclusivo de Mazmorras (no se vende) ---- */
    ascshard:     { name: 'Fragmento de Ascensión', tab: 'dungeon', kind: 'shard', shop: false, price: 0, sprite: 'comet-shard', icon: '💠', desc: 'Cristal prismático. Necesario para la Ascensión 💎 en la Guardería.' },
    shinyserum:   { name: 'Suero Shiny',    tab: 'dungeon',  kind: 'shinyserum', shop: false, price: 0, sprite: 'shiny-stone', icon: '✨', desc: 'Despierta para siempre el gen Shiny (+25 % estadísticas y sprite variocolor).' },
    talentscroll: { name: 'Pergamino de Doble Talento', tab: 'dungeon', kind: 'scroll', shop: false, price: 0, sprite: 'old-sea-map', icon: '📜', desc: 'Abre un 2º hueco de Talento: dos pasivas activas a la vez.' },
    focussash:    { name: 'Banda Focus',    tab: 'dungeon',  kind: 'held', mythic: true, shop: false, price: 0, sprite: 'focus-sash',  icon: '🎗️', desc: 'Con los PS al máximo, aguanta con 1 PS un golpe mortal (1 vez por combate o piso).' },
    limitlens:    { name: 'Lente Rompelímites', tab: 'dungeon', kind: 'held', mythic: true, shop: false, price: 0, sprite: 'wide-lens', icon: '🔍', desc: 'Sus críticos hacen x3 e ignoran un 25 % de la defensa rival.' },
    prismcharm:   { name: 'Amuleto Prisma', tab: 'dungeon',  kind: 'held', mythic: true, shop: false, price: 0, sprite: 'prism-scale', icon: '🔷', desc: '+35 % de daño en la Cueva Celeste y en las Mazmorras.' },
    friendribbon: { name: 'Lazo Amistad',   tab: 'dungeon',  kind: 'held', mythic: true, shop: false, price: 0, sprite: 'soothe-bell', icon: '🎀', desc: '+15 % de probabilidad de que los Pokémon de la mazmorra quieran unirse.' }
  },

  /* Mensajes según los meneos de la Ball antes de escaparse (0, 1, 2 o 3) */
  CATCH_FAIL_TEXT: [
    '¡Oh, no! ¡El Pokémon se ha escapado!',
    '¡Vaya! ¡Parecía que lo habías atrapado!',
    '¡Qué rabia! ¡Casi lo consigues!',
    '¡Rayos! ¡Lo tenías prácticamente atrapado!'
  ],

  /* -------------------------------------------------------------------
     MTs DEL TUTOR (types: tipos compatibles · '*' = cualquiera)
     Con CONFIG.tmCompatibility = 'all' cualquier Pokémon puede aprenderlas.
     ------------------------------------------------------------------- */
  TMS: {
    tm_flamethrower: { move: 'flamethrower', price: 35000, types: ['fire', 'dragon', 'normal'] },
    tm_fireblast:    { move: 'fire_blast',   price: 40000, types: ['fire', 'dragon', 'normal'] },
    tm_thunderbolt:  { move: 'thunderbolt',  price: 35000, types: ['electric', 'normal', 'dragon', 'water'] },
    tm_thunder:      { move: 'thunder',      price: 40000, types: ['electric', 'normal', 'dragon', 'water'] },
    tm_icebeam:      { move: 'ice_beam',     price: 35000, types: ['ice', 'water', 'normal', 'dragon'] },
    tm_blizzard:     { move: 'blizzard',     price: 40000, types: ['ice', 'water', 'normal', 'dragon'] },
    tm_surf:         { move: 'surf',         price: 35000, types: ['water', 'normal', 'dragon', 'ice'] },
    tm_hydropump:    { move: 'hydro_pump',   price: 35000, types: ['water', 'ice'] },
    tm_earthquake:   { move: 'earthquake',   price: 40000, types: ['ground', 'rock', 'fighting', 'normal', 'dragon'] },
    tm_rockslide:    { move: 'rock_slide',   price: 30000, types: ['rock', 'ground', 'fighting', 'normal', 'dragon'] },
    tm_psychic:      { move: 'psychic_move', price: 40000, types: ['psychic', 'ghost'] },
    tm_dreameater:   { move: 'dream_eater',  price: 25000, types: ['psychic', 'ghost'] },
    tm_solarbeam:    { move: 'solar_beam',   price: 30000, types: ['grass'] },
    tm_sludge:       { move: 'sludge',       price: 25000, types: ['poison', 'ghost'] },
    tm_toxic:        { move: 'toxic',        price: 25000, types: ['*'] },
    tm_bodyslam:     { move: 'body_slam',    price: 30000, types: ['*'] },
    tm_doubleedge:   { move: 'double_edge',  price: 30000, types: ['*'] },
    tm_hyperbeam:    { move: 'hyper_beam',   price: 40000, types: ['*'] },
    tm_swordsdance:  { move: 'swords_dance', price: 25000, types: ['normal', 'bug', 'grass', 'fighting', 'ground', 'rock'] },
    tm_dig:          { move: 'dig',          price: 25000, types: ['ground', 'rock', 'normal', 'fighting'] },
    tm_fly:          { move: 'fly',          price: 25000, types: ['flying', 'dragon'] },
    tm_submission:   { move: 'submission',   price: 25000, types: ['fighting', 'normal', 'water'] },
    tm_crunch:       { move: 'crunch',       price: 30000, types: ['dark', 'normal', 'water', 'dragon', 'fire'] },
    tm_darkpulse:    { move: 'dark_pulse',   price: 35000, types: ['dark', 'ghost', 'psychic', 'dragon'] },
    tm_flashcannon:  { move: 'flash_cannon', price: 35000, types: ['steel', 'rock', 'electric', 'water'] },
    tm_ironhead:     { move: 'iron_head',    price: 35000, types: ['steel', 'rock', 'ground', 'normal'] },
    tm_shadowball:   { move: 'shadow_ball',  price: 35000, types: ['ghost', 'psychic', 'dark', 'normal'] },
    tm_energyball:   { move: 'energy_ball',  price: 30000, types: ['grass', 'bug'] },
    tm_dragonpulse:  { move: 'dragon_pulse', price: 40000, types: ['dragon', 'water', 'fire'] },
    tm_xscissor:     { move: 'x_scissor',    price: 30000, types: ['bug', 'steel', 'dark'] },
    tm_sludgebomb:   { move: 'sludge_bomb',  price: 30000, types: ['poison', 'ghost', 'dark'] },
    tm_aurasphere:   { move: 'aura_sphere',  price: 40000, types: ['fighting', 'psychic', 'steel'] }
  },

  /* -------------------------------------------------------------------
     TALENTOS (habilidades pasivas) — valores en CONFIG.talent
     ------------------------------------------------------------------- */
  TALENTS: {
    vampire:      { name: 'Vampiro',          icon: '🦇', desc: 'Cura el 15 % del daño que inflige.' },
    doublestrike: { name: 'Doble Golpe',      icon: '⚔️', desc: '20 % de probabilidad de golpear dos veces seguidas.' },
    critfury:     { name: 'Furia Crítica',    icon: '💥', desc: 'Sus golpes críticos hacen x2,5 en vez de x2.' },
    staticshield: { name: 'Escudo Estático',  icon: '⚡', desc: '20 % de paralizar al rival cuando le golpean.' },
    treasure:     { name: 'Cazatesoros',      icon: '💰', desc: 'x2 de dinero al vencer si ha participado.' },
    coldmind:     { name: 'Mente Fría',       icon: '🧊', desc: 'Inmune a dormir y +15 % de daño en ataques muy eficaces.' },
    warcry:       { name: 'Grito de Guerra',  icon: '📣', desc: '+15 % a su mejor estadística de ataque al salir al combate.' }
  },

  /* -------------------------------------------------------------------
     CASINO DE CIUDAD AZULONA — huevos gacha (nacen a Nv 5)
     shiny / alpha / legendary en % · color: brillo · spot/spotDark: manchas del huevo
     pool: especies posibles (al azar)
     ------------------------------------------------------------------- */
  EGGS: {
    common: {
      name: 'Huevo Común', price: 15000, shiny: 3, alpha: 5, legendary: 0, color: '#f6eed6', spot: '#e0b050', spotDark: '#b8862a',
      pool: ['pidgey', 'rattata', 'spearow', 'ekans', 'sandshrew', 'nidoran_f', 'nidoran_m', 'vulpix', 'jigglypuff', 'zubat', 'oddish', 'paras',
             'venonat', 'diglett', 'meowth', 'psyduck', 'mankey', 'growlithe', 'poliwag', 'abra', 'machop', 'bellsprout', 'tentacool', 'geodude',
             'ponyta', 'slowpoke', 'magnemite', 'doduo', 'seel', 'grimer', 'shellder', 'gastly', 'drowzee', 'krabby', 'voltorb', 'exeggcute',
             'cubone', 'koffing', 'horsea', 'goldeen', 'staryu', 'magikarp', 'caterpie', 'weedle', 'clefairy', 'rhyhorn', 'pikachu']
    },
    rare: {
      name: 'Huevo Raro', price: 50000, shiny: 8, alpha: 12, legendary: 0, color: '#9fd0ff', spot: '#4fa8ff', spotDark: '#2a6fc0',
      pool: ['bulbasaur', 'charmander', 'squirtle', 'eevee', 'dratini', 'omanyte', 'kabuto', 'aerodactyl', 'lapras', 'snorlax', 'porygon',
             'scyther', 'pinsir', 'kangaskhan', 'tauros', 'chansey', 'hitmonlee', 'hitmonchan', 'ditto', 'farfetchd', 'lickitung', 'mr_mime',
             'jynx', 'electabuzz', 'magmar', 'tangela', 'onix', 'pikachu']
    },
    elite: {
      name: 'Huevo Élite', price: 150000, shiny: 25, alpha: 30, legendary: 12, color: '#ffd84a', spot: '#ff8a1f', spotDark: '#c85a00',
      pool: ['bulbasaur', 'charmander', 'squirtle', 'eevee', 'dratini', 'aerodactyl', 'lapras', 'snorlax', 'porygon', 'scyther', 'pinsir',
             'kangaskhan', 'tauros', 'chansey', 'ditto', 'omanyte', 'kabuto'],
      legendPool: ['articuno', 'zapdos', 'moltres', 'mewtwo', 'mew']
    }
  },

  /* Jefes posibles de las Incursiones (siempre Alfa, PS x3) */
  /* -------------------------------------------------------------------
     REGIONES DE LA POKÉDEX (649) — Kanto vive en este archivo; el resto
     se carga desde PokéAPI la primera vez y queda en caché sin conexión.
     ------------------------------------------------------------------- */
  REGIONS: {
    kanto:   { name: 'Kanto',   gen: 1, range: [1, 151] },
    johto:   { name: 'Johto',   gen: 2, range: [152, 251] },
    hoenn:   { name: 'Hoenn',   gen: 3, range: [252, 386] },
    sinnoh:  { name: 'Sinnoh',  gen: 4, range: [387, 493] },
    teselia: { name: 'Teselia', gen: 5, range: [494, 649] }
  },

  /* -------------------------------------------------------------------
     MAZMORRAS "MUNDO MISTERIOSO" (Gen 2-5, exclusivos)
     strong: jefes de Tier 1-3 · legends: jefes de Tier 4 y Omega
     palette: colores del suelo y las paredes del mapa
     ------------------------------------------------------------------- */
  DUNGEON_REGIONS: {
    johto:   { name: 'Bosque Encina',      region: 'johto',   icon: '🌲',
               strong: [157, 160, 154, 248, 214, 212, 227, 230, 229, 197, 196, 181, 186, 199],
               legends: [243, 244, 245, 249, 250, 251],
               palette: { floor: '#7d8b4f', floor2: '#74824a', wall: '#2f3a1f', wallTop: '#4d5d31', fog: '#0c1008' } },
    hoenn:   { name: 'Pilar Celeste',      region: 'hoenn',   icon: '🌋',
               strong: [257, 260, 254, 373, 376, 306, 330, 334, 350, 359, 365, 310, 282, 286],
               legends: [377, 378, 379, 380, 381, 382, 383, 384, 385, 386],
               palette: { floor: '#c4a670', floor2: '#b99c66', wall: '#5a3e26', wallTop: '#7c5a39', fog: '#120b05' } },
    sinnoh:  { name: 'Monte Corona',       region: 'sinnoh',  icon: '🏔️',
               strong: [392, 395, 389, 445, 448, 442, 474, 466, 467, 461, 462, 473, 468, 407],
               legends: [480, 481, 482, 483, 484, 485, 486, 487, 488, 491, 492],
               palette: { floor: '#8a96aa', floor2: '#808ca0', wall: '#2a3042', wallTop: '#454e66', fog: '#07090f' } },
    teselia: { name: 'Bosque Blanco',      region: 'teselia', icon: '🌀',
               strong: [497, 500, 503, 635, 612, 609, 553, 537, 530, 534, 598, 630, 623, 589],
               legends: [494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647],
               palette: { floor: '#9a87b8', floor2: '#907dae', wall: '#33254a', wallTop: '#52406e', fog: '#0b0712' } }
  },

  /* Objetos de la Bolsa de Mazmorra (se recogen del suelo; Kecleon los vende) */
  DUNGEON_ITEMS: {
    apple:      { name: 'Manzana',          icon: '🍎', kind: 'food',   belly: 45,  price: 300,   weight: 14, desc: '+45 de Tripa.' },
    bigapple:   { name: 'Manzana Grande',   icon: '🍏', kind: 'food',   belly: 100, price: 900,   weight: 5,  desc: 'Llena la Tripa (+100).' },
    oranberry:  { name: 'Baya Aranja',      icon: '🫐', kind: 'heal',   heal: 0.4,  price: 500,   weight: 14, desc: 'Recupera el 40 % de los PS del líder.' },
    maxelixir:  { name: 'Elixir Máximo',    icon: '🧃', kind: 'pp',                 price: 1500,  weight: 5,  desc: 'Restaura todos los PP del líder.' },
    reviveseed: { name: 'Semilla Revivir',  icon: '🌱', kind: 'revive',             price: 4000,  weight: 3,  desc: 'Se usa sola si tu líder cae: lo reanima con todos sus PS.' },
    sleepseed:  { name: 'Semilla Dormir',   icon: '🌰', kind: 'throw',  status: 'slp', price: 700, weight: 7,  desc: 'Lánzala en línea recta: duerme al primer rival.' },
    blastseed:  { name: 'Semilla Explosiva', icon: '💥', kind: 'throw', blast: 0.3,  price: 800,   weight: 7,  desc: 'Lánzala en línea recta: quita un 30 % de PS al primer rival.' },
    radarorb:   { name: 'Esfera Radar',     icon: '🔵', kind: 'orb',    orb: 'radar',  price: 1200, weight: 4, desc: 'Revela todo el piso: salas, objetos y escaleras.' },
    petrifyorb: { name: 'Esfera Petrif.',   icon: '🟤', kind: 'orb',    orb: 'petrify', price: 1500, weight: 4, desc: 'Paraliza 5 turnos a todos los rivales de la sala.' },
    escapeorb:  { name: 'Esfera Escape',    icon: '🟢', kind: 'orb',    orb: 'escape', price: 6000, weight: 2, desc: 'Sales al instante conservando el botín y los aliados vivos.' }
  },

  /* Trampas ocultas */
  DUNGEON_TRAPS: {
    poison:   { name: 'Trampa Veneno',    icon: '☠️' },
    blast:    { name: 'Trampa Explosión', icon: '💣' },
    warp:     { name: 'Trampa Teletransporte', icon: '🌀' },
    ppdrain:  { name: 'Trampa Quita-PP',  icon: '🔻' }
  },

  /* Alcance táctico en la mazmorra: el resto se deduce (físico = 1 casilla, especial = proyectil) */
  AREA_MOVES: ['earthquake', 'surf', 'self_destruct', 'explosion', 'discharge', 'heat_wave', 'hyper_voice', 'blizzard',
    'rock_slide', 'thunder', 'bug_buzz', 'petal_dance', 'thrash', 'outrage'],

  /* -------------------------------------------------------------------
     ZONAS Y ENCUENTROS (pesos relativos)
     Encuentros con peso ≤ CONFIG.rareWeightMax = raros (Incienso Raro)
     requires: medalla necesaria ('champion' = haber ganado la Liga)
     gym: gimnasio que se reta desde aquí · league / cave: accesos especiales
     ------------------------------------------------------------------- */
  ZONES: {
    route1: {
      icon: '🌿', name: 'Ruta 1', short: 'Ruta 1', levels: 'Nv 2-5', theme: 'route1',
      requires: null, gym: null,
      hint: 'Hierba alta entre Pueblo Paleta y Ciudad Verde.',
      encounters: [
        { species: 'pidgey', min: 2, max: 5, weight: 34 }, { species: 'rattata', min: 2, max: 4, weight: 34 },
        { species: 'spearow', min: 3, max: 5, weight: 18 }, { species: 'nidoran_f', min: 3, max: 5, weight: 6 },
        { species: 'nidoran_m', min: 3, max: 5, weight: 6 }
      ]
    },
    forest: {
      icon: '🌲', name: 'Bosque Verde', short: 'Bosque', levels: 'Nv 3-6', theme: 'forest',
      requires: null, gym: 'brock',
      hint: 'Un laberinto de árboles. Al salir está Ciudad Plateada.',
      encounters: [
        { species: 'caterpie', min: 3, max: 5, weight: 24 }, { species: 'weedle', min: 3, max: 5, weight: 26 },
        { species: 'metapod', min: 4, max: 6, weight: 18 }, { species: 'kakuna', min: 4, max: 6, weight: 18 },
        { species: 'pikachu', min: 3, max: 5, weight: 5 }, { species: 'bulbasaur', min: 4, max: 6, weight: 2 }
      ]
    },
    mtmoon: {
      icon: '⛰️', name: 'Monte Moon', short: 'Mt. Moon', levels: 'Nv 9-14', theme: 'mtmoon',
      requires: 'boulder', gym: 'misty',
      hint: 'Una cueva llena de fósiles y Pokémon caídos del cielo.',
      encounters: [
        { species: 'zubat', min: 9, max: 12, weight: 30 }, { species: 'geodude', min: 9, max: 12, weight: 20 },
        { species: 'paras', min: 10, max: 13, weight: 12 }, { species: 'sandshrew', min: 10, max: 13, weight: 12 },
        { species: 'ekans', min: 10, max: 13, weight: 12 }, { species: 'jigglypuff', min: 10, max: 14, weight: 7 },
        { species: 'clefairy', min: 11, max: 14, weight: 5 }
      ]
    },
    route24: {
      icon: '🌉', name: 'Ruta 24', short: 'Ruta 24', levels: 'Nv 15-21', theme: 'route24',
      requires: 'cascade', gym: 'surge',
      hint: 'El Puente Pepita, al norte de Ciudad Celeste.',
      encounters: [
        { species: 'oddish', min: 15, max: 19, weight: 14 }, { species: 'bellsprout', min: 15, max: 19, weight: 14 },
        { species: 'meowth', min: 16, max: 21, weight: 12 }, { species: 'mankey', min: 16, max: 20, weight: 12 },
        { species: 'psyduck', min: 16, max: 20, weight: 12 }, { species: 'abra', min: 15, max: 17, weight: 10 },
        { species: 'venonat', min: 16, max: 20, weight: 10 }, { species: 'magikarp', min: 15, max: 20, weight: 8 },
        { species: 'goldeen', min: 15, max: 20, weight: 7 }, { species: 'farfetchd', min: 17, max: 21, weight: 2 },
        { species: 'eevee', min: 18, max: 21, weight: 2 }, { species: 'squirtle', min: 15, max: 18, weight: 1.5 }
      ]
    },
    rocktunnel: {
      icon: '🕳️', name: 'Túnel Roca', short: 'Túnel', levels: 'Nv 22-30', theme: 'rocktunnel',
      requires: 'thunder', gym: 'erika',
      hint: 'Un túnel oscurísimo. Hay que andar con mucho cuidado.',
      encounters: [
        { species: 'machop', min: 22, max: 26, weight: 15 }, { species: 'magnemite', min: 22, max: 28, weight: 12 },
        { species: 'growlithe', min: 22, max: 27, weight: 10 }, { species: 'vulpix', min: 22, max: 27, weight: 10 },
        { species: 'gastly', min: 22, max: 26, weight: 10 }, { species: 'onix', min: 24, max: 29, weight: 10 },
        { species: 'cubone', min: 22, max: 26, weight: 9 }, { species: 'diglett', min: 22, max: 26, weight: 8 },
        { species: 'drowzee', min: 22, max: 26, weight: 8 }, { species: 'electabuzz', min: 26, max: 30, weight: 2.5 },
        { species: 'magmar', min: 26, max: 30, weight: 2.5 }, { species: 'charmander', min: 22, max: 25, weight: 1 }
      ]
    },
    safari: {
      icon: '🦏', name: 'Zona Safari', short: 'Safari', levels: 'Nv 26-34', theme: 'safari',
      requires: 'rainbow', gym: 'koga',
      hint: 'Una reserva llena de Pokémon que no viven en ningún otro sitio.',
      encounters: [
        { species: 'nidorina', min: 26, max: 32, weight: 10 }, { species: 'nidorino', min: 26, max: 32, weight: 10 },
        { species: 'exeggcute', min: 26, max: 32, weight: 12 }, { species: 'rhyhorn', min: 27, max: 33, weight: 10 },
        { species: 'venomoth', min: 30, max: 34, weight: 8 }, { species: 'doduo', min: 26, max: 32, weight: 10 },
        { species: 'parasect', min: 27, max: 33, weight: 8 }, { species: 'tangela', min: 28, max: 32, weight: 6 },
        { species: 'kangaskhan', min: 28, max: 34, weight: 5 }, { species: 'tauros', min: 28, max: 34, weight: 5 },
        { species: 'scyther', min: 28, max: 34, weight: 4 }, { species: 'pinsir', min: 28, max: 34, weight: 4 },
        { species: 'chansey', min: 28, max: 34, weight: 3 }, { species: 'lickitung', min: 28, max: 32, weight: 3 },
        { species: 'mr_mime', min: 28, max: 32, weight: 2 }, { species: 'dratini', min: 26, max: 30, weight: 1.5 }
      ]
    },
    powerplant: {
      icon: '🏭', name: 'Central Energía', short: 'Central', levels: 'Nv 32-40', theme: 'powerplant',
      requires: 'soul', gym: 'sabrina',
      hint: 'Una central abandonada donde zumba la electricidad.',
      encounters: [
        { species: 'magnemite', min: 32, max: 36, weight: 18 }, { species: 'magneton', min: 34, max: 40, weight: 14 },
        { species: 'voltorb', min: 32, max: 36, weight: 18 }, { species: 'electrode', min: 34, max: 40, weight: 12 },
        { species: 'pikachu', min: 32, max: 36, weight: 12 }, { species: 'raichu', min: 36, max: 40, weight: 7 },
        { species: 'electabuzz', min: 34, max: 40, weight: 6 }, { species: 'porygon', min: 32, max: 38, weight: 2.5 },
        { species: 'zapdos', min: 50, max: 50, weight: 0.4 }
      ]
    },
    seafoam: {
      icon: '🧊', name: 'Islas Espuma', short: 'Espuma', levels: 'Nv 36-44', theme: 'seafoam',
      requires: 'marsh', gym: 'blaine',
      hint: 'Cuevas heladas con corrientes marinas muy fuertes.',
      encounters: [
        { species: 'seel', min: 36, max: 40, weight: 13 }, { species: 'shellder', min: 36, max: 40, weight: 11 },
        { species: 'krabby', min: 36, max: 40, weight: 11 }, { species: 'horsea', min: 36, max: 40, weight: 9 },
        { species: 'poliwag', min: 36, max: 40, weight: 9 }, { species: 'poliwhirl', min: 38, max: 44, weight: 7 },
        { species: 'slowpoke', min: 36, max: 42, weight: 10 }, { species: 'tentacool', min: 36, max: 42, weight: 9 },
        { species: 'staryu', min: 36, max: 42, weight: 7 }, { species: 'jynx', min: 38, max: 44, weight: 4 },
        { species: 'lapras', min: 38, max: 44, weight: 2 }, { species: 'squirtle', min: 36, max: 40, weight: 1.5 },
        { species: 'articuno', min: 50, max: 50, weight: 0.4 }
      ]
    },
    mansion: {
      icon: '🏚️', name: 'Mansión Pokémon', short: 'Mansión', levels: 'Nv 40-48', theme: 'mansion',
      requires: 'volcano', gym: 'giovanni',
      hint: 'Ruinas de un laboratorio de Isla Canela. Aquí se creó algo terrible…',
      encounters: [
        { species: 'koffing', min: 40, max: 44, weight: 14 }, { species: 'grimer', min: 40, max: 44, weight: 14 },
        { species: 'ponyta', min: 40, max: 44, weight: 13 }, { species: 'rapidash', min: 42, max: 48, weight: 6 },
        { species: 'magmar', min: 42, max: 48, weight: 8 }, { species: 'weezing', min: 42, max: 48, weight: 7 },
        { species: 'muk', min: 42, max: 48, weight: 6 }, { species: 'ditto', min: 40, max: 46, weight: 6 },
        { species: 'omanyte', min: 40, max: 44, weight: 3 }, { species: 'kabuto', min: 40, max: 44, weight: 3 },
        { species: 'aerodactyl', min: 42, max: 46, weight: 1 }, { species: 'charmander', min: 40, max: 44, weight: 1.5 }
      ]
    },
    victoryroad: {
      icon: '🏔️', name: 'Calle Victoria', short: 'C. Victoria', levels: 'Nv 46-54', theme: 'victoryroad',
      requires: 'earth', league: true,
      hint: 'La última prueba antes de la Liga Pokémon.',
      encounters: [
        { species: 'machoke', min: 46, max: 52, weight: 14 }, { species: 'graveler', min: 46, max: 52, weight: 14 },
        { species: 'onix', min: 46, max: 54, weight: 12 }, { species: 'marowak', min: 46, max: 52, weight: 12 },
        { species: 'golbat', min: 46, max: 52, weight: 12 }, { species: 'venomoth', min: 46, max: 52, weight: 8 },
        { species: 'hitmonlee', min: 48, max: 54, weight: 3 }, { species: 'hitmonchan', min: 48, max: 54, weight: 3 },
        { species: 'snorlax', min: 48, max: 54, weight: 1.5 }, { species: 'dragonair', min: 48, max: 54, weight: 1.5 },
        { species: 'moltres', min: 55, max: 55, weight: 0.4 }
      ]
    },
    ceruleancave: {
      icon: '💠', name: 'Cueva Celeste', short: 'C. Celeste', levels: 'Nv 60-75', theme: 'ceruleancave',
      requires: 'champion', cave: true,
      hint: 'Solo los Campeones pueden entrar. Cuanto más profundo, más fuertes.',
      encounters: [
        { species: 'alakazam', min: 60, max: 75, weight: 8 }, { species: 'gengar', min: 60, max: 75, weight: 8 },
        { species: 'machamp', min: 60, max: 75, weight: 8 }, { species: 'golem', min: 60, max: 75, weight: 8 },
        { species: 'rhydon', min: 60, max: 75, weight: 9 }, { species: 'gyarados', min: 60, max: 75, weight: 8 },
        { species: 'arcanine', min: 60, max: 75, weight: 7 }, { species: 'starmie', min: 60, max: 75, weight: 7 },
        { species: 'electrode', min: 60, max: 75, weight: 7 }, { species: 'magneton', min: 60, max: 75, weight: 7 },
        { species: 'wigglytuff', min: 60, max: 75, weight: 6 }, { species: 'dodrio', min: 60, max: 75, weight: 6 },
        { species: 'ditto', min: 60, max: 75, weight: 5 }, { species: 'chansey', min: 60, max: 75, weight: 4 },
        { species: 'lapras', min: 60, max: 75, weight: 3 }, { species: 'snorlax', min: 60, max: 75, weight: 3 },
        { species: 'dragonite', min: 60, max: 75, weight: 2 },
        { species: 'mewtwo', min: 70, max: 75, weight: 0.4 }, { species: 'mew', min: 70, max: 75, weight: 0.4 }
      ]
    }
  },

  /* -------------------------------------------------------------------
     MEDALLAS (shape: dibujo de la medalla en el juego)
     ------------------------------------------------------------------- */
  BADGES: {
    boulder: { name: 'Medalla Roca',     color: '#a9b0bb', shape: 'octagon' },
    cascade: { name: 'Medalla Cascada',  color: '#4fa8ff', shape: 'drop' },
    thunder: { name: 'Medalla Trueno',   color: '#ffb020', shape: 'sun' },
    rainbow: { name: 'Medalla Arcoíris', color: '#7ad05a', shape: 'flower' },
    soul:    { name: 'Medalla Alma',     color: '#ff6fa8', shape: 'heart' },
    marsh:   { name: 'Medalla Pantano',  color: '#e6c040', shape: 'ring' },
    volcano: { name: 'Medalla Volcán',   color: '#ff5a3a', shape: 'flame' },
    earth:   { name: 'Medalla Tierra',   color: '#4fbf7a', shape: 'leaf' }
  },

  /* -------------------------------------------------------------------
     GIMNASIOS (combates de entrenador)
     team: Pokémon del líder (sin moves = sus 4 últimos movimientos por nivel)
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
    },
    erika: {
      leader: 'Erika', city: 'Ciudad Azulona', type: 'grass', badge: 'rainbow',
      reward: 7500, requires: 'thunder', unlocks: 'safari', theme: 'grass',
      intro: 'Hola... Me encanta el olor de las flores. Soy Erika, y mis Pokémon planta no te lo pondrán fácil.',
      rematch: 'Qué alegría verte de nuevo. Mis flores han crecido mucho…',
      defeat: 'Oh... He perdido. Eres extraordinario.',
      team: [
        { species: 'victreebel', level: 29, moves: ['razor_leaf', 'wrap', 'poison_powder', 'sleep_powder'] },
        { species: 'tangela',    level: 24, moves: ['constrict', 'bind', 'mega_drain', 'stun_spore'] },
        { species: 'vileplume',  level: 29, moves: ['petal_dance', 'poison_powder', 'mega_drain', 'sleep_powder'] }
      ]
    },
    koga: {
      leader: 'Koga', city: 'Ciudad Fucsia', type: 'poison', badge: 'soul',
      reward: 10000, requires: 'rainbow', unlocks: 'powerplant', theme: 'poison',
      intro: '¡Fua, ja, ja! Soy Koga, maestro ninja. ¡Mis venenos te harán sufrir!',
      rematch: '¡Fua, ja, ja! Has caído en mi trampa otra vez.',
      defeat: 'Mmm... Has demostrado tu valía. Tuya es la medalla.',
      team: [
        { species: 'koffing', level: 37, moves: ['tackle', 'smog', 'sludge', 'smokescreen'] },
        { species: 'muk',     level: 39, moves: ['minimize', 'sludge', 'acid_armor', 'poison_gas'] },
        { species: 'koffing', level: 37, moves: ['tackle', 'smog', 'sludge', 'smokescreen'] },
        { species: 'weezing', level: 43, moves: ['tackle', 'smog', 'sludge', 'toxic'] }
      ]
    },
    sabrina: {
      leader: 'Sabrina', city: 'Ciudad Azafrán', type: 'psychic', badge: 'marsh',
      reward: 12000, requires: 'soul', unlocks: 'seafoam', theme: 'psychic',
      intro: 'Sabía que vendrías. Lo vi hace tres años... Soy Sabrina. Mis poderes psíquicos son reales.',
      rematch: 'Ya había visto este combate en mi mente.',
      defeat: 'No lo predije... Eres más fuerte de lo que creía.',
      team: [
        { species: 'kadabra',  level: 38, moves: ['psybeam', 'recover', 'kinesis', 'psychic_move'] },
        { species: 'mr_mime',  level: 37, moves: ['confusion', 'barrier', 'light_screen', 'double_slap'] },
        { species: 'venomoth', level: 38, moves: ['poison_powder', 'leech_life', 'stun_spore', 'psybeam'] },
        { species: 'alakazam', level: 43, moves: ['psybeam', 'recover', 'psywave', 'reflect'] }
      ]
    },
    blaine: {
      leader: 'Blaine', city: 'Isla Canela', type: 'fire', badge: 'volcano',
      reward: 14000, requires: 'marsh', unlocks: 'mansion', theme: 'fire',
      intro: '¡Uaaah! ¡Soy Blaine, el abrasador Líder de Isla Canela! ¡Más vale que tengas Antiquemar!',
      rematch: '¡Has vuelto a por más calor! ¡Me gusta!',
      defeat: '¡Me he quemado hasta las cenizas! ¡Te has ganado la medalla!',
      team: [
        { species: 'growlithe', level: 42, moves: ['ember', 'take_down', 'agility', 'leer'] },
        { species: 'ponyta',    level: 40, moves: ['tail_whip', 'stomp', 'growl', 'fire_spin'] },
        { species: 'rapidash',  level: 42, moves: ['tail_whip', 'stomp', 'growl', 'fire_spin'] },
        { species: 'arcanine',  level: 47, moves: ['ember', 'fire_blast', 'take_down', 'leer'] }
      ]
    },
    giovanni: {
      leader: 'Giovanni', city: 'Ciudad Verde', type: 'ground', badge: 'earth',
      reward: 20000, requires: 'volcano', unlocks: 'victoryroad', theme: 'ground',
      intro: 'Así que has llegado hasta aquí... Soy Giovanni. Este gimnasio será tu final.',
      rematch: 'Otra vez tú. No volveré a subestimarte.',
      defeat: '¡Ja! Ha sido un combate apasionante. Toma la Medalla Tierra.',
      team: [
        { species: 'rhyhorn',   level: 45, moves: ['stomp', 'tail_whip', 'fury_attack', 'horn_drill'] },
        { species: 'dugtrio',   level: 42, moves: ['dig', 'slash', 'sand_attack', 'earthquake'] },
        { species: 'nidoqueen', level: 44, moves: ['scratch', 'tail_whip', 'body_slam', 'poison_sting'] },
        { species: 'nidoking',  level: 45, moves: ['thrash', 'double_kick', 'poison_sting', 'earthquake'] },
        { species: 'rhydon',    level: 50, moves: ['fissure', 'leer', 'horn_drill', 'earthquake'] }
      ]
    }
  },

  /* -------------------------------------------------------------------
     LIGA POKÉMON — 5 combates seguidos SIN curación del Centro entre medias
     ------------------------------------------------------------------- */
  LEAGUE: {
    name: 'Liga Pokémon', place: 'Meseta Añil', requires: 'earth', theme: 'league',
    members: [
      { name: 'Lorelei', title: 'Alto Mando', type: 'ice', reward: 15000,
        intro: 'Bienvenido a la Liga Pokémon. Soy Lorelei. ¡Nadie puede con mis Pokémon de hielo!',
        defeat: '¡Cómo te atreves!... Ve, el siguiente te espera.',
        team: [{ species: 'dewgong', level: 54 }, { species: 'cloyster', level: 53 }, { species: 'slowbro', level: 54 },
               { species: 'jynx', level: 56 }, { species: 'lapras', level: 56 }] },
      { name: 'Bruno', title: 'Alto Mando', type: 'fighting', reward: 16000,
        intro: 'Soy Bruno. ¡Entrenamos al límite para ser los más fuertes! ¡Uaaa!',
        defeat: '¿Cómo es posible? Mi entrenamiento… Sigue adelante.',
        team: [{ species: 'onix', level: 53 }, { species: 'hitmonchan', level: 55 }, { species: 'hitmonlee', level: 55 },
               { species: 'onix', level: 56 }, { species: 'machamp', level: 58 }] },
      { name: 'Agatha', title: 'Alto Mando', type: 'ghost', reward: 17000,
        intro: 'Soy Agatha. ¡Te enseñaré lo que es un combate de verdad, jovencito!',
        defeat: 'Oh, cielos… Ya veo por qué te tiene tanto aprecio el viejo Oak.',
        team: [{ species: 'gengar', level: 56, moves: ['hypnosis', 'dream_eater', 'night_shade', 'confuse_ray'] },
               { species: 'golbat', level: 56 }, { species: 'haunter', level: 55, moves: ['hypnosis', 'dream_eater', 'night_shade', 'lick'] },
               { species: 'arbok', level: 58 }, { species: 'gengar', level: 60, moves: ['hypnosis', 'dream_eater', 'night_shade', 'confuse_ray'] }] },
      { name: 'Lance', title: 'Alto Mando', type: 'dragon', reward: 20000,
        intro: 'Soy Lance, el maestro de los dragones. Los dragones son Pokémon místicos… ¡e invencibles!',
        defeat: 'Increíble… Eres digno de enfrentarte al Campeón.',
        team: [{ species: 'gyarados', level: 58 }, { species: 'dragonair', level: 56 }, { species: 'dragonair', level: 56 },
               { species: 'aerodactyl', level: 60 }, { species: 'dragonite', level: 62 }] },
      { name: 'Azul', title: 'Campeón', type: 'normal', reward: 40000, champion: true,
        intro: '¡Hola! ¡Por fin has llegado! Soy el Campeón de la Liga. ¡Soy el entrenador más fuerte del mundo!',
        defeat: '¡NO! ¡No puede ser! ¡Mi reinado de Campeón ha durado tan poco…!',
        team: [{ species: 'pidgeot', level: 61 }, { species: 'alakazam', level: 59 }, { species: 'rhydon', level: 61 },
               { species: 'gyarados', level: 61 }, { species: 'arcanine', level: 63 }, { species: 'venusaur', level: 65 }] }
    ]
  },

  /* Orden del mapa de Kanto: zonas, gimnasios, Liga y Cueva */
  MAP: [
    { kind: 'zone', id: 'route1' },
    { kind: 'zone', id: 'forest' },
    { kind: 'gym',  id: 'brock' },
    { kind: 'zone', id: 'mtmoon' },
    { kind: 'gym',  id: 'misty' },
    { kind: 'zone', id: 'route24' },
    { kind: 'gym',  id: 'surge' },
    { kind: 'zone', id: 'rocktunnel' },
    { kind: 'gym',  id: 'erika' },
    { kind: 'zone', id: 'safari' },
    { kind: 'gym',  id: 'koga' },
    { kind: 'zone', id: 'powerplant' },
    { kind: 'gym',  id: 'sabrina' },
    { kind: 'zone', id: 'seafoam' },
    { kind: 'gym',  id: 'blaine' },
    { kind: 'zone', id: 'mansion' },
    { kind: 'gym',  id: 'giovanni' },
    { kind: 'zone', id: 'victoryroad' },
    { kind: 'league' },
    { kind: 'zone', id: 'ceruleancave' }
  ]
};
