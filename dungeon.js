'use strict';
/* =====================================================================
   dungeon.js — Kanto Rebirth · FASE 5
   ---------------------------------------------------------------------
     1. Pkdex   → Pokémon de Gen 2-5 (#152-#649) cargados desde PokéAPI,
                  con caché persistente en localStorage (funcionan sin conexión
                  una vez descargados) y copia dentro de la partida.
     2. Dungeon → Mazmorras "Mundo Misterioso": selector, mapa procedural por
                  cuadrícula en Canvas 2D, turnos, seguidores, reclutamiento,
                  Tripa, Bolsa de Mazmorra, trampas, Kecleon y Jefe Alfa.
   Todo el balance está en DATA.CONFIG.dungeon (data.js).
   ===================================================================== */

/* =====================================================================
   1. PKDEX — gestor de especies Gen 2-5
   ===================================================================== */
const Pkdex = {
  CACHE_KEY: 'kr_pkdex_v1',
  cache: {},            // dex → ficha compacta
  pending: {},          // dex → promesa en curso
  chainMem: {},         // url de cadena → JSON (solo en memoria)

  GROWTH: {
    slow: 'slow', medium: 'medium_fast', fast: 'fast', 'medium-slow': 'medium_slow',
    'slow-then-very-fast': 'medium_fast', 'fast-then-very-slow': 'slow'
  },
  STONES: { 'fire-stone': 'firestone', 'water-stone': 'waterstone', 'thunder-stone': 'thunderstone', 'leaf-stone': 'leafstone', 'moon-stone': 'moonstone' },

  keyOf(apiName) { return String(apiName).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); },
  idFromUrl(url) { const m = /\/(\d+)\/?$/.exec(url || ''); return m ? +m[1] : 0; },
  regionOf(dex) {
    for (const [id, r] of Object.entries(DATA.REGIONS)) if (dex >= r.range[0] && dex <= r.range[1]) return id;
    return null;
  },
  keyByDex(dex) {
    if (this.cache[dex]) return this.cache[dex].key;
    for (const [id, sp] of Object.entries(DATA.POKEDEX)) if (sp.dex === dex) return id;
    return null;
  },

  /* ---------- Caché ---------- */
  init() {
    try {
      const raw = localStorage.getItem(this.CACHE_KEY);
      if (raw) this.registerAll(JSON.parse(raw), false);
    } catch (e) { console.warn('Caché de Pokédex dañada, se ignora.', e); }
  },
  saveCache() {
    try { localStorage.setItem(this.CACHE_KEY, JSON.stringify(this.cache)); }
    catch (e) { console.warn('No se pudo guardar la caché de Pokédex.', e); }
  },

  /* Registra fichas (de la caché, de una partida importada o recién descargadas) */
  registerAll(map, persist = true) {
    let added = 0;
    for (const e of Object.values(map || {})) if (this.register(e)) added++;
    if (added && persist) this.saveCache();
  },
  register(e) {
    if (!e || !e.key || !(e.dex > 151) || e.dex > C.dexTotal || !Array.isArray(e.types) || !e.base) return false;
    const types = e.types.filter((t) => DATA.TYPES[t]);
    if (!types.length) types.push('normal');
    const entry = {
      dex: e.dex, name: e.name || cap(e.key), types,
      base: { hp: e.base.hp | 0 || 50, atk: e.base.atk | 0 || 50, def: e.base.def | 0 || 50, spd: e.base.spd | 0 || 50, spc: e.base.spc | 0 || 50 },
      baseExp: e.baseExp || 120, growth: e.growth || 'medium_fast', catchRate: e.catchRate || 45,
      legendary: !!e.legendary, ext: true, region: this.regionOf(e.dex),
      chain: Array.isArray(e.chain) ? e.chain : [],
      flavor: e.flavor || ''
    };
    if (e.evolvesTo) { entry.evolvesTo = e.evolvesTo; entry.evolveLevel = e.evolveLevel || C.dungeon.friendLevel; }
    if (e.evoItems && typeof e.evoItems === 'object') entry.evoItems = { ...e.evoItems };
    entry.learnset = this.learnsetFor(entry);
    DATA.POKEDEX[e.key] = entry;
    this.cache[e.dex] = this.compact(e.key);
    return true;
  },
  compact(key) {
    const s = DATA.POKEDEX[key];
    if (!s) return null;
    const o = { key, dex: s.dex, name: s.name, types: s.types, base: s.base, baseExp: s.baseExp, growth: s.growth,
      catchRate: s.catchRate, legendary: s.legendary, chain: s.chain };
    if (s.evolvesTo) { o.evolvesTo = s.evolvesTo; o.evolveLevel = s.evolveLevel; }
    if (s.evoItems) o.evoItems = s.evoItems;
    return o;
  },

  /* Fichas que viajan dentro de la partida (vistos, capturados y sus evoluciones) */
  exportFor(save) {
    const keys = new Set();
    const add = (k) => { const s = DATA.POKEDEX[k]; if (s && s.ext) keys.add(k); };
    for (const kind of ['seen', 'caught']) for (const k of Object.keys(save.pokedex[kind] || {})) add(k);
    for (const m of [...(save.party || []), ...(save.box || [])]) {
      add(m.speciesId);
      const sp = DATA.POKEDEX[m.speciesId];
      if (sp && sp.ext) {
        if (sp.evolvesTo) add(sp.evolvesTo);
        for (const t of Object.values(sp.evoItems || {})) add(t);
        for (const c of sp.chain || []) { const k = this.keyByDex(c); if (k) add(k); }
      }
    }
    const out = {};
    for (const k of keys) out[k] = this.compact(k);
    return out;
  },

  /* ---------- Descarga ---------- */
  async fetchJson(path) {
    const D = C.dungeon;
    const urls = [D.pokeApi + path, D.pokeApiMirror + path.replace(/\/?$/, '/') + 'index.json'];
    let lastErr = null;
    for (const url of urls) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
      try {
        const r = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } catch (e) {
        lastErr = e;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw lastErr || new Error('sin conexión');
  },

  async load(dex) {
    if (this.cache[dex] && DATA.POKEDEX[this.cache[dex].key]) return DATA.POKEDEX[this.cache[dex].key];
    if (this.pending[dex]) return this.pending[dex];
    this.pending[dex] = (async () => {
      try {
        const [pk, sp] = await Promise.all([this.fetchJson(`pokemon/${dex}/`), this.fetchJson(`pokemon-species/${dex}/`)]);
        let chain = null;
        const curl = sp.evolution_chain && sp.evolution_chain.url;
        if (curl) {
          const cid = this.idFromUrl(curl);
          chain = this.chainMem[cid] || (this.chainMem[cid] = await this.fetchJson(`evolution-chain/${cid}/`));
        }
        const e = this.buildEntry(dex, pk, sp, chain);
        this.register(e);
        this.saveCache();
        return DATA.POKEDEX[e.key];
      } finally {
        delete this.pending[dex];
      }
    })();
    return this.pending[dex];
  },

  /* Descarga varias especies (4 a la vez). Devuelve las claves que se han podido cargar. */
  async ensure(dexList, onProgress) {
    const list = [...new Set(dexList)];
    const ok = [];
    let done = 0, i = 0;
    const worker = async () => {
      while (i < list.length) {
        const dex = list[i++];
        try { const sp = await this.load(dex); if (sp) ok.push(dex); }
        catch (e) { /* sin conexión o especie no disponible */ }
        done++;
        if (onProgress) onProgress(done, list.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return ok;
  },

  async ensureChain(key) {
    const sp = DATA.POKEDEX[key];
    if (!sp || !sp.ext || !sp.chain) return;
    await this.ensure(sp.chain.filter((d) => d > 151));
  },

  ensureOwnedChains() {
    if (!State.save) return;
    const keys = new Set([...State.save.party, ...State.save.box].map((m) => m.speciesId).filter((k) => DATA.POKEDEX[k] && DATA.POKEDEX[k].ext));
    const dexes = [];
    for (const k of keys) for (const d of DATA.POKEDEX[k].chain || []) if (d > 151 && !this.cache[d]) dexes.push(d);
    if (dexes.length) this.ensure(dexes).then((ok) => { if (ok.length) Save.write(); });
  },

  /* ---------- PokéAPI → ficha del juego ---------- */
  buildEntry(dex, pk, sp, chain) {
    // Tipos de 5ª Generación (past_types); el tipo Hada no existía
    let types = (pk.types || []).slice().sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
    const past = (pk.past_types || []).filter((p) => {
      const g = this.idFromUrl(p.generation && p.generation.url) || ({ 'generation-v': 5 }[p.generation && p.generation.name] || 99);
      return g >= 5;
    }).sort((a, b) => this.idFromUrl(a.generation.url) - this.idFromUrl(b.generation.url));
    if (past.length) types = past[0].types.slice().sort((a, b) => a.slot - b.slot).map((t) => t.type.name);
    types = types.map((t) => (t === 'fairy' ? 'normal' : t)).filter((t, i, a) => DATA.TYPES[t] && a.indexOf(t) === i);
    if (types.length > 1 && types.includes('normal') && (pk.types || []).some((t) => t.type.name === 'fairy')) types = types.filter((t) => t !== 'normal');
    if (!types.length) types = ['normal'];

    const st = {};
    for (const s of pk.stats || []) st[s.stat.name] = s.base_stat;
    const base = {
      hp: st.hp || 50, atk: st.attack || 50, def: st.defense || 50, spd: st.speed || 50,
      spc: Math.round(((st['special-attack'] || 50) + (st['special-defense'] || 50)) / 2)
    };
    const es = (sp.names || []).find((n) => n.language && n.language.name === 'es');
    const key = this.keyOf(sp.name || pk.name);
    const e = {
      key, dex, name: es ? es.name : cap(sp.name || pk.name), types, base,
      baseExp: pk.base_experience || 120,
      growth: this.GROWTH[sp.growth_rate && sp.growth_rate.name] || 'medium_fast',
      catchRate: sp.capture_rate || 45,
      legendary: !!(sp.is_legendary || sp.is_mythical),
      chain: []
    };
    if (chain && chain.chain) this.applyChain(e, sp.name, chain.chain);
    return e;
  },

  applyChain(e, speciesName, root) {
    const D = C.dungeon;
    let node = null;
    const walk = (n) => {
      const cd = this.idFromUrl(n.species.url);
      if (cd <= C.dexTotal) e.chain.push(cd);        // nada posterior a la 5ª Gen
      if (n.species.name === speciesName) node = n;
      for (const c of n.evolves_to || []) walk(c);
    };
    walk(root);
    if (!node) return;
    for (const child of node.evolves_to || []) {
      const to = this.keyOf(child.species.name);
      const toDex = this.idFromUrl(child.species.url);
      if (toDex > 649) continue;
      const det = (child.evolution_details || [])[0] || {};
      const trig = det.trigger && det.trigger.name;
      if (trig === 'level-up' && det.min_level) {
        if (!e.evolvesTo) { e.evolvesTo = to; e.evolveLevel = det.min_level; }
      } else if (trig === 'use-item' && det.item && this.STONES[det.item.name]) {
        e.evoItems = e.evoItems || {};
        if (!e.evoItems[this.STONES[det.item.name]]) e.evoItems[this.STONES[det.item.name]] = to;
      } else if (trig === 'trade') {
        e.evoItems = e.evoItems || {};
        if (!e.evoItems.linkcable) e.evoItems.linkcable = to;
        else if (!e.evolvesTo) { e.evolvesTo = to; e.evolveLevel = D.stoneLevel; }
      } else if (trig === 'use-item') {
        if (!e.evolvesTo) { e.evolvesTo = to; e.evolveLevel = D.stoneLevel; }
      } else if (trig === 'level-up' || !trig) {
        if (!e.evolvesTo) { e.evolvesTo = to; e.evolveLevel = D.friendLevel; }
      }
    }
  },

  /* ---------- Movimientos coherentes según tipos y nivel ---------- */
  pools: null,
  buildPools() {
    const pools = {};
    for (const [id, mv] of Object.entries(DATA.MOVES)) {
      if (id === 'struggle' || !(mv.power > 0) || mv.charge || mv.selfKO || mv.recharge || mv.fixedDamage || mv.levelDamage ||
          mv.psywave || mv.dreamEater || mv.hits || (mv.effect && ['ohko', 'halfHp', 'payday'].includes(mv.effect.kind))) continue;
      const p = pools[mv.type] || (pools[mv.type] = { low: [], mid: [], high: [] });
      if (mv.power <= 50) p.low.push(id); else if (mv.power <= 80) p.mid.push(id); else p.high.push(id);
    }
    this.pools = pools;
  },
  STATUS_BY_TYPE: {
    dark: 'nasty_plot', steel: 'iron_defense', psychic: 'amnesia', ghost: 'confuse_ray', grass: 'sleep_powder',
    poison: 'toxic', electric: 'thunder_wave', water: 'withdraw', bug: 'string_shot', fire: 'smokescreen',
    ice: 'haze', fighting: 'focus_energy', dragon: 'agility', flying: 'agility', rock: 'harden', ground: 'sand_attack', normal: 'swords_dance'
  },
  learnsetFor(sp) {
    if (!this.pools) this.buildPools();
    let seed = sp.dex * 9301 + 49297;
    const rnd = () => { seed = (seed * 233280 + 12345) % 2147483647; return seed / 2147483647; };
    const pk = (arr) => (arr && arr.length ? arr[Math.floor(rnd() * arr.length)] : null);
    const ok = (id) => !!(id && DATA.MOVES[id]);
    const [t1, t2] = sp.types;
    const P = (t) => this.pools[t] || { low: [], mid: [], high: [] };
    const out = [];
    const add = (lv, id) => { if (ok(id) && !out.some((x) => x[1] === id)) out.push([lv, id]); };
    add(1, pk(['tackle', 'scratch', 'pound']));
    add(1, pk(['growl', 'leer', 'tail_whip', 'harden', 'sand_attack']));
    add(6, pk(P(t1).low) || pk(P(t1).mid));
    if (t2) add(12, pk(P(t2).low) || pk(P(t2).mid));
    add(17, pk(['headbutt', 'body_slam', 'take_down', 'strength', 'slam'].filter(ok)));
    add(23, pk(P(t1).mid));
    if (t2) add(29, pk(P(t2).mid));
    add(33, this.STATUS_BY_TYPE[t1] && ok(this.STATUS_BY_TYPE[t1]) ? this.STATUS_BY_TYPE[t1] : 'agility');
    const cover = Object.keys(this.pools).filter((t) => t !== t1 && t !== t2 && t !== 'normal');
    add(38, pk(P(pk(cover)).mid));
    add(42, pk(P(t1).high) || pk(P(t1).mid));
    if (t2) add(50, pk(P(t2).high) || pk(P(t2).mid));
    else add(50, pk(['hyper_voice', 'double_edge', 'body_slam'].filter(ok)));
    return out.sort((a, b) => a[0] - b[0]);
  }
};

/* =====================================================================
   2. DUNGEON — Mazmorras "Mundo Misterioso"
   ===================================================================== */
const DIRS8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const DGI = () => DATA.DUNGEON_ITEMS;
const DC = () => C.dungeon;

const Dungeon = {
  active: false,
  busy: false,
  run: null,
  els: null,

  /* ---------- Rango de Cazador ---------- */
  hunterWins() { const s = State.save.stats; return (s.raidsWon || 0) + (s.dungeonsWon || 0); },
  hunterRank() { return Math.floor(this.hunterWins() / DC().hunterWinsPerRank); },

  /* Nivel del Tier Omega: el de tu piso máximo de la Cueva Celeste */
  omegaLevel() {
    const enc = DATA.ZONES.ceruleancave.encounters;
    return Math.max(...enc.map((e) => e.max)) + Cave.offset(State.save.cave.maxFloor);
  },
  tierLevel(tid) { const t = DC().tiers[tid]; return t.omega ? this.omegaLevel() : t.level; },

  /* Jefe y mutador actuales (se guardan para que no cambien al reabrir el menú) */
  bossOf(region, tid) {
    const d = State.save.dungeon;
    const R = DATA.DUNGEON_REGIONS[region];
    const b = d.bosses[region] || (d.bosses[region] = {});
    if (!R.strong.includes(b.strong)) b.strong = pick(R.strong);
    if (!R.legends.includes(b.legend)) b.legend = pick(R.legends);
    return DC().tiers[tid].legend ? b.legend : b.strong;
  },
  mutator() {
    const d = State.save.dungeon;
    if (!DC().mutators[d.mutator]) d.mutator = pick(Object.keys(DC().mutators));
    return d.mutator;
  },
  rerollAfterRun(region) {
    const d = State.save.dungeon;
    d.bosses[region] = {};
    d.mutator = null;
    this.bossOf(region, d.tier);
    this.mutator();
  },

  /* ---------- Selector (Ciudad › Mazmorras) ---------- */
  renderSelector(root, onEnter) {
    const s = State.save;
    const D = DC();
    const draw = () => {
      const region = s.dungeon.region, tid = s.dungeon.tier;
      const R = DATA.DUNGEON_REGIONS[region], T = D.tiers[tid];
      const bossDex = this.bossOf(region, tid);
      const bossKey = Pkdex.keyByDex(bossDex);
      const bossName = bossKey ? DATA.POKEDEX[bossKey].name : `Pokémon #${bossDex}`;
      const mut = D.mutators[this.mutator()];
      const rank = this.hunterRank();
      const lvl = this.tierLevel(tid);
      const recruit = D.recruitBase + rank * D.hunterRecruitPerRank;
      root.innerHTML =
        '<div class="city-intro">🗝 <span><b>Mazmorras Mundo Misterioso</b><small>Explora pisos generados al azar con tu equipo, recluta Pokémon de Gen 2-5 y derrota al Jefe Alfa. Sin Poké Balls.</small></span></div>' +
        `<div class="hunter-card"><b>🎖 Rango de Cazador ${rank}</b><small class="num">${this.hunterWins()} victorias · +${rank * D.hunterRecruitPerRank}% reclutar · +${Math.round(rank * D.hunterMoneyPerRank * 100)}% ₽ · siguiente en ${D.hunterWinsPerRank - (this.hunterWins() % D.hunterWinsPerRank)}</small></div>` +
        '<h3 class="sec-title">REGIÓN</h3><div class="dg-regions">' +
        Object.entries(DATA.DUNGEON_REGIONS).map(([rid, r]) => {
          const reg = DATA.REGIONS[r.region];
          const c = Team.dexCounts(r.region);
          return `<button type="button" class="dg-region ${rid === region ? 'sel' : ''}" data-region="${rid}">` +
            `<i>${r.icon}</i><b>${esc(reg.name)}</b><small>Gen ${reg.gen} · #${reg.range[0]}-${reg.range[1]}</small><small class="num">📖 ${c.caught}/${c.total}</small></button>`;
        }).join('') + '</div>' +
        '<h3 class="sec-title">DIFICULTAD</h3><div class="dg-tiers">' +
        Object.entries(D.tiers).map(([id, t]) =>
          `<button type="button" class="dg-tier ${id === tid ? 'sel' : ''} ${t.omega ? 'omega' : ''}" data-tier="${id}">` +
          `<b>${esc(t.name)}</b><small class="num">Nv ${this.tierLevel(id)}</small><small class="num">${t.floors} pisos</small></button>`).join('') + '</div>' +
        `<div class="dg-brief"><div class="dg-boss-prev alpha-aura"><img src="${C.spriteBase}${bossDex}.png" alt="" draggable="false" class="alpha"></div>` +
          `<div class="ir-main"><b>${esc(R.name)} · ${esc(T.name)}</b>` +
          `<small>Jefe Alfa: <b class="boss-name">${esc(bossName)}</b>${T.legend ? ' (legendario)' : ''} · PS x${T.bossHp}</small>` +
          `<small class="num">Nv ${lvl} · ${T.floors} pisos · reclutar ${recruit}%+</small></div></div>` +
        `<div class="dg-mut"><i>${mut.icon}</i><span><b>Mutador: ${esc(mut.name)}</b><small>${esc(mut.desc)}</small></span></div>` +
        '<ul class="gym-rules num">' +
          `<li>💠 ${T.shards} Fragmento${T.shards > 1 ? 's' : ''} de Ascensión + ${money(T.money)} al vencer al Jefe</li>` +
          `<li>✨ Suero Shiny ${T.serum}% · 📜 Doble Talento ${T.scroll}% · 🎗️ Equipable Mítico ${T.mythic}%</li>` +
          `<li>🤝 Hasta ${D.followersMax} aliados te siguen. Solo se quedan si vences al Jefe o escapas con una Esfera Escape.</li>` +
          '<li>☠ Si cae todo tu equipo pierdes la entrada, el botín y los reclutas.</li>' +
        '</ul>' +
        `<button type="button" class="mbtn primary city-go dg-go" ${s.money >= T.price && Team.alive().length ? '' : 'disabled'}>🗝 Entrar · <span class="num">${money(T.price)}</span></button>`;
      $$('[data-region]', root).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); s.dungeon.region = b.dataset.region; draw(); }));
      $$('[data-tier]', root).forEach((b) => b.addEventListener('click', () => { Sfx.menu(); s.dungeon.tier = b.dataset.tier; draw(); }));
      $('.dg-go', root).addEventListener('click', () => { Sfx.confirm(); onEnter({ region: s.dungeon.region, tier: s.dungeon.tier }); });
      // Nombre real del jefe (se descarga en segundo plano la primera vez)
      if (!bossKey) {
        Pkdex.load(bossDex).then((sp) => {
          const el = $('.boss-name', root);
          if (sp && el && s.dungeon.region === region && s.dungeon.tier === tid) el.textContent = sp.name;
        }).catch(() => {});
      }
    };
    draw();
  },

  /* ---------- Entrar ---------- */
  async start(region, tid) {
    if (this.active || State.busy || State.battle || !Team.alive().length) return;
    const D = DC();
    const T = D.tiers[tid];
    const R = DATA.DUNGEON_REGIONS[region];
    if (State.save.money < T.price) { Sfx.error(); UI.note('No tienes suficiente dinero para la entrada.'); return; }
    State.busy = true;
    UI.refresh();
    this.ensureDom();
    this.show(true);
    this.els.loading.hidden = false;
    this.setLoading('Preparando la expedición...', 0, 1);

    // Especies de la región (sin legendarios) + el Jefe
    const [a, b] = DATA.REGIONS[R.region].range;
    const all = [];
    for (let n = a; n <= b; n++) if (!R.legends.includes(n)) all.push(n);
    const pool = [];
    while (pool.length < D.speciesPerRun && all.length) pool.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]);
    const bossDex = this.bossOf(region, tid);
    const ok = await Pkdex.ensure([...pool, bossDex], (d, n) => this.setLoading('Descargando datos de Pokémon...', d, n));
    let species = ok.filter((d) => d !== bossDex).map((d) => Pkdex.keyByDex(d)).filter(Boolean);
    // Sin conexión: se usa lo que ya está en caché de esa región
    if (species.length < 4) {
      const cached = Object.values(DATA.POKEDEX).filter((sp) => sp.ext && sp.region === R.region && !sp.legendary).map((sp) => Pkdex.keyByDex(sp.dex));
      species = [...new Set([...species, ...cached])];
    }
    if (species.length < 3) {
      this.show(false);
      State.busy = false;
      UI.refresh();
      Sfx.error();
      await Modal.info('📡 SIN CONEXIÓN', '<p>No se han podido descargar los datos de los Pokémon de esta región. Conéctate a Internet la primera vez; después se guardan y funcionan sin conexión.</p><p>No se ha cobrado la entrada.</p>');
      return;
    }
    let bossKey = Pkdex.keyByDex(bossDex);
    if (!bossKey || !DATA.POKEDEX[bossKey]) bossKey = pick(species);

    State.save.money -= T.price;
    Save.write();
    UI.renderMoney();

    const mutator = this.mutator();
    this.run = {
      region, tid, T, R, mutator,
      level: this.tierLevel(tid),
      species, bossKey,
      floor: 0,
      turn: 0,
      belly: D.bellyMax,
      bag: { ...D.startKit },
      loot: { money: 0, items: {} },
      leaderIdx: State.save.party.findIndex((m) => m.hp > 0),
      allies: [],
      levelLog: new Map(),
      log: [],
      over: false
    };
    this.active = true;
    this.els.loading.hidden = true;
    this.startLoop();
    await this.nextFloor();
    State.busy = false;
    this.busy = false;
    this.renderHud();
  },

  setLoading(text, d, n) {
    if (!this.els) return;
    this.els.loadText.textContent = text;
    this.els.loadFill.style.width = (n ? (d / n) * 100 : 0).toFixed(0) + '%';
    this.els.loadNum.textContent = n > 1 ? `${d}/${n}` : '';
  },

  /* ---------- Salir (victoria, escape o derrota) ---------- */
  async finish(result) {
    const run = this.run;
    if (!run || run.over) return;
    run.over = true;
    this.busy = true;
    const s = State.save;
    const D = DC();
    const T = run.T;
    const rank = this.hunterRank();
    const lootMult = run.mutator === 'loot' ? D.mutatorValues.lootMult : 1;
    const lines = [];
    const kept = [];

    if (result === 'win' || result === 'escape') {
      // Botín recogido en los pisos
      if (run.loot.money > 0) {
        s.money = Math.min(C.maxMoney, s.money + run.loot.money);
        lines.push(`💰 Recogido en los pisos: <b class="num">${money(run.loot.money)}</b>`);
      }
      for (const [id, n] of Object.entries(run.loot.items)) {
        Items.give(id, n);
        lines.push(`${UI.itemIcon(id, 'xs')} ${esc(DATA.ITEMS[id].name)} <b class="num">x${n}</b>`);
      }
      if (result === 'win') {
        const cash = Math.round(T.money * (1 + rank * D.hunterMoneyPerRank) * Battle.moneyMult({ participants: new Set(s.party.map((m) => m.uid)) }) * lootMult);
        s.money = Math.min(C.maxMoney, s.money + cash);
        lines.push(`🏆 Premio del Jefe: <b class="num">${money(cash)}</b>`);
        Items.give('ascshard', T.shards);
        lines.push(`${UI.itemIcon('ascshard', 'xs')} Fragmento de Ascensión <b class="num">x${T.shards}</b>`);
        const extra = [];
        if (chance(T.serum)) extra.push('shinyserum');
        if (chance(T.scroll)) extra.push('talentscroll');
        if (chance(T.mythic)) extra.push(pick(['focussash', 'limitlens', 'prismcharm', 'friendribbon']));
        for (const id of extra) { Items.give(id); lines.push(`${UI.itemIcon(id, 'xs')} <b>¡${esc(DATA.ITEMS[id].name)}!</b>`); }
        if (chance(D.tmChance)) {
          const tm = pick(Object.keys(DATA.TMS));
          s.tms[tm] = (s.tms[tm] || 0) + 1;
          lines.push(`💿 MT <b>${esc(DATA.MOVES[DATA.TMS[tm].move].name)}</b>`);
        }
        s.stats.dungeonsWon++;
        s.stats.wins++;
      }
      // Los aliados vivos se quedan para siempre
      for (const a of run.allies) {
        if (a.mon.hp <= 0) continue;
        const m = a.mon;
        m.status = null;
        m.statusTurns = 0;
        m.metZone = 'dungeon';
        m.caughtBall = null;
        Mon.capLevel(m);
        Mon.calcStats(m);
        Mon.healFull(m);
        Team.markCaught(m.speciesId, m);
        const where = Team.add(m);
        s.stats.recruits++;
        kept.push(m);
        lines.push(`🤝 <b>${esc(Mon.name(m))}</b> ${UI.variantBadges(m)} se une a ${where === 'party' ? 'tu equipo' : 'la Caja del PC'} (Nv ${m.level})`);
        Pkdex.ensureChain(m.speciesId).then(() => Save.write()).catch(() => {});
      }
    } else {
      s.stats.dungeonsLost++;
      if (run.allies.length) lines.push(`💔 Tus ${run.allies.length} reclutas se quedan en la mazmorra.`);
      if (run.loot.money > 0 || Object.keys(run.loot.items).length) lines.push('🎒 Has perdido el botín de la expedición.');
    }

    // Todos descansan al salir
    for (const m of s.party) { Mon.healFull(m); }
    this.rerollAfterRun(run.region);
    Save.write();

    const titles = { win: '🏆 ¡MAZMORRA SUPERADA!', escape: '🟢 ¡HAS ESCAPADO!', lose: '☠ EXPEDICIÓN FALLIDA' };
    Sfx[result === 'lose' ? 'faint' : 'fanfare']();
    await Modal.open({
      title: titles[result],
      closable: false,
      html: (result === 'lose' ? '<p>Tu equipo ha caído. Te rescatan y te llevan al Centro Pokémon.</p>' : '<p>Has vuelto a la Ciudad con:</p>') +
        (lines.length ? `<ul class="loot-list">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : '') +
        (kept.length ? `<div class="hof">${kept.map((m) => `<img src="${Mon.sprite(m)}" alt="" draggable="false">`).join('')}</div>` : '') +
        `<p class="md-note num">Rango de Cazador ${this.hunterRank()} · ${this.hunterWins()} victorias</p>`,
      buttons: [{ label: 'Volver a la Ciudad', value: true, cls: 'primary' }]
    });

    this.stopLoop();
    this.show(false);
    this.active = false;
    this.busy = false;
    const levelLog = run.levelLog;
    this.run = null;
    UI.renderPlayer();
    UI.refresh();

    // Movimientos nuevos y evoluciones pendientes (con las pantallas normales)
    State.busy = true;
    UI.refresh();
    for (const [m, from] of levelLog) {
      if (![...s.party, ...s.box].includes(m)) continue;
      for (let lv = from + 1; lv <= m.level; lv++) await Progress.learnAt(m, lv);
      await Progress.checkEvolution(m);
    }
    for (const m of kept) await Progress.checkEvolution(m);
    Save.write();
    State.busy = false;
    UI.renderPlayer();
    UI.refresh();
    UI.note(result === 'lose' ? 'Tu equipo se ha recuperado en el Centro Pokémon.' : '¡Bienvenido de vuelta a la Ciudad!');
  }
};

/* ---------- Generación de pisos, entidades y turnos ---------- */
Object.assign(Dungeon, {
  idx(x, y) { return y * this.run.W + x; },
  inMap(x, y) { return x >= 0 && y >= 0 && x < this.run.W && y < this.run.H; },
  isFloor(x, y) { return this.inMap(x, y) && this.run.tiles[this.idx(x, y)] === 1; },
  roomAt(x, y) { return this.inMap(x, y) ? this.run.roomMap[this.idx(x, y)] : -1; },
  entities() { const r = this.run; return [r.leader, ...r.allies, ...r.enemies].filter((e) => e && e.mon.hp > 0); },
  entityAt(x, y) { return this.entities().find((e) => e.x === x && e.y === y) || null; },
  friendly(e) { return e.kind === 'leader' || e.kind === 'ally'; },
  hostile(a, b) { return this.friendly(a) !== this.friendly(b); },
  dist(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); },
  pause(ms) { return sleep(ms / Math.max(1, Math.min(speed(), 4))); },

  /* Diagonal permitida solo si no corta una esquina de pared */
  canStep(x, y, dx, dy) {
    const nx = x + dx, ny = y + dy;
    if (!this.isFloor(nx, ny)) return false;
    if (dx && dy && (!this.isFloor(x + dx, y) || !this.isFloor(x, y + dy))) return false;
    return true;
  },

  makeEntity(mon, kind, x, y) {
    const f = Battle.fighter(mon, kind === 'enemy' || kind === 'boss' ? 'foe' : 'player');
    return { mon, f, kind, x, y, rx: x, ry: y, dir: [0, 1], aware: false, conf: 0, petrified: 0, stun: 0, moving: 0, hitT: 0, lunge: null, uid: mon.uid };
  },

  /* ---------- Generar piso ---------- */
  async nextFloor() {
    const run = this.run;
    const D = DC();
    run.floor++;
    run.boss = null;
    const isBoss = run.floor >= run.T.floors;
    const W = D.mapW, H = D.mapH;
    run.W = W; run.H = H;
    run.tiles = new Uint8Array(W * H);
    run.roomMap = new Int16Array(W * H).fill(-1);
    run.explored = new Uint8Array(W * H);
    run.visible = new Uint8Array(W * H);
    run.items = [];
    run.traps = [];
    run.enemies = [];
    run.rooms = [];
    run.stairs = null;
    run.shopRoom = -1;
    run.houseRoom = -1;
    run.houseTriggered = false;
    run.trail = [];
    run.radar = false;
    run.floorTurn = 0;

    const carveRoom = (r, id) => {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        run.tiles[this.idx(x, y)] = 1;
        run.roomMap[this.idx(x, y)] = id;
      }
    };
    const carveCorridor = (a, b) => {
      let x = a.cx, y = a.cy;
      const horizFirst = Math.random() < 0.5;
      const stepX = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); run.tiles[this.idx(x, y)] = 1; } };
      const stepY = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); run.tiles[this.idx(x, y)] = 1; } };
      if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    };

    if (isBoss) {
      const r = { x: Math.floor(W / 2) - 8, y: Math.floor(H / 2) - 6, w: 17, h: 13 };
      r.cx = r.x + 8; r.cy = r.y + 6;
      run.rooms.push(r);
      carveRoom(r, 0);
    } else {
      const cols = 3, rows = 3;
      const cw = Math.floor((W - 2) / cols), ch = Math.floor((H - 2) / rows);
      const cells = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cells.push([i, j]);
      const n = rand(D.roomsMin, Math.min(D.roomsMax, cells.length));
      const chosen = cells.sort(() => Math.random() - 0.5).slice(0, n).sort((p, q) => (p[1] - q[1]) || ((p[1] % 2 ? -1 : 1) * (p[0] - q[0])));
      for (const [i, j] of chosen) {
        const w = rand(5, Math.min(10, cw - 2)), h = rand(4, Math.min(8, ch - 2));
        const x = 1 + i * cw + rand(0, cw - w - 1), y = 1 + j * ch + rand(0, ch - h - 1);
        const r = { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
        run.rooms.push(r);
        carveRoom(r, run.rooms.length - 1);
      }
      for (let k = 1; k < run.rooms.length; k++) carveCorridor(run.rooms[k - 1], run.rooms[k]);
      if (run.rooms.length > 3) carveCorridor(run.rooms[0], run.rooms[rand(2, run.rooms.length - 1)]);
    }

    const roomTiles = (ri) => {
      const r = run.rooms[ri], out = [];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, y]);
      return out;
    };
    const taken = new Set();
    const freeTile = (ri) => {
      const list = roomTiles(ri).filter(([x, y]) => !taken.has(x + ',' + y));
      const t = pick(list);
      taken.add(t[0] + ',' + t[1]);
      return t;
    };

    // Líder y aliados
    const startRoom = isBoss ? 0 : rand(0, run.rooms.length - 1);
    let sx, sy;
    if (isBoss) { sx = run.rooms[0].cx; sy = run.rooms[0].y + run.rooms[0].h - 2; taken.add(sx + ',' + sy); }
    else [sx, sy] = freeTile(startRoom);
    const leaderMon = State.save.party[run.leaderIdx];
    if (!run.leader) run.leader = this.makeEntity(leaderMon, 'leader', sx, sy);
    const L = run.leader;
    L.x = L.rx = sx; L.y = L.ry = sy;
    L.f = Battle.fighter(L.mon, 'player');
    L.dir = [0, -1];
    this.cam.x = sx; this.cam.y = sy;          // la cámara arranca centrada en el líder
    for (const a of run.allies) {
      a.f = Battle.fighter(a.mon, 'player');
      const spot = this.freeAround(sx, sy, taken);
      if (spot) { a.x = a.rx = spot[0]; a.y = a.ry = spot[1]; taken.add(spot[0] + ',' + spot[1]); }
    }

    if (isBoss) {
      const r = run.rooms[0];
      const bm = this.makeMon(run.bossKey, run.level + D.bossLevelBonus, { boss: true });
      const boss = this.makeEntity(bm, 'boss', r.cx, r.y + 2);
      boss.aware = true;
      boss.shield = 0;
      boss.shieldUsed = false;
      run.boss = boss;
      run.enemies.push(boss);
      taken.add(r.cx + ',' + (r.y + 2));
      for (let k = 0; k < 2; k++) {
        const t = freeTile(0);
        const e = this.makeEntity(this.makeMon(pick(run.species), run.level - 2), 'enemy', t[0], t[1]);
        e.aware = true;
        run.enemies.push(e);
      }
      for (let k = 0; k < 3; k++) { const t = freeTile(0); run.items.push(this.rollItem(t[0], t[1])); }
      this.log(`¡${Mon.name(bm)} Alfa gigante os espera en el fondo de la mazmorra!`);
      Sfx.epic();
      buzz([120, 60, 220]);
    } else {
      // Escaleras lejos del inicio
      const far = run.rooms.map((r, i) => i).filter((i) => i !== startRoom);
      const stairsRoom = far.length ? far.sort((p, q) => this.roomDist(q, startRoom) - this.roomDist(p, startRoom))[0] : startRoom;
      const st = freeTile(stairsRoom);
      run.stairs = { x: st[0], y: st[1] };
      // Salas especiales
      const others = far.filter((i) => i !== stairsRoom);
      if (others.length && chance(D.shopChance)) {
        run.shopRoom = others.splice(rand(0, others.length - 1), 1)[0];
        const ids = Object.keys(DGI());
        for (let k = 0; k < rand(4, 6); k++) {
          const t = freeTile(run.shopRoom);
          const id = pick(ids);
          run.items.push({ x: t[0], y: t[1], id, price: Math.round(DGI()[id].price * D.shopPriceMult * Math.max(1, run.level / 50)) });
        }
      }
      if (others.length && chance(D.monsterHouseChance)) run.houseRoom = pick(others);
      // Objetos, trampas y rivales
      const nItems = rand(D.itemsPerFloor[0], D.itemsPerFloor[1]);
      for (let k = 0; k < nItems; k++) { const ri = rand(0, run.rooms.length - 1); if (ri === run.shopRoom) continue; const t = freeTile(ri); run.items.push(this.rollItem(t[0], t[1])); }
      if (chance(D.floorShardChance[run.tid] || 0)) { const t = freeTile(pick(far.length ? far : [startRoom])); run.items.push({ x: t[0], y: t[1], id: 'ascshard', main: true }); }
      if (chance(run.T.exclusive || 0)) {
        const t = freeTile(pick(far.length ? far : [startRoom]));
        run.items.push({ x: t[0], y: t[1], id: pick(['shinyserum', 'talentscroll', 'focussash', 'limitlens', 'prismcharm', 'friendribbon']), main: true });
      }
      const nTraps = rand(D.trapsPerFloor[0], D.trapsPerFloor[1]);
      for (let k = 0; k < nTraps; k++) {
        const ri = pick(far.length ? far : [startRoom]);
        if (ri === run.shopRoom) continue;
        const t = freeTile(ri);
        run.traps.push({ x: t[0], y: t[1], kind: pick(Object.keys(DATA.DUNGEON_TRAPS)), seen: false });
      }
      const nEnemies = rand(D.enemiesPerFloor[0], D.enemiesPerFloor[1]);
      for (let k = 0; k < nEnemies; k++) {
        const ri = pick(far.length ? far : [startRoom]);
        if (ri === run.shopRoom) continue;
        const t = freeTile(ri);
        run.enemies.push(this.makeEntity(this.makeMon(pick(run.species), run.level + rand(-2, 2)), 'enemy', t[0], t[1]));
      }
      this.log(`${run.R.name} · Piso ${run.floor}`);
    }
    this.updateVision();
    this.renderHud();
    this.flashFloor();
  },

  roomDist(a, b) { const A = this.run.rooms[a], B = this.run.rooms[b]; return Math.abs(A.cx - B.cx) + Math.abs(A.cy - B.cy); },

  freeAround(x, y, taken) {
    for (let r = 1; r <= 3; r++) {
      for (const [dx, dy] of DIRS8) {
        const nx = x + dx * r, ny = y + dy * r;
        if (this.isFloor(nx, ny) && !(taken && taken.has(nx + ',' + ny)) && !this.entityAt(nx, ny)) return [nx, ny];
      }
    }
    return null;
  },

  rollItem(x, y) {
    const D = DC();
    const run = this.run;
    if (chance(28)) {
      const mult = run.mutator === 'loot' ? D.mutatorValues.lootMult : 1;
      const amt = Math.round(run.level * 200 * (D.moneyPile[0] + Math.random() * (D.moneyPile[1] - D.moneyPile[0])) * mult);
      return { x, y, money: amt };
    }
    const id = pickWeighted(Object.keys(DGI()), (k) => DGI()[k].weight);
    return { x, y, id, n: run.mutator === 'loot' && chance(50) ? 2 : 1 };
  },

  makeMon(key, level, o = {}) {
    const m = Mon.create(key, Math.max(1, level), {
      zone: 'dungeon',
      shiny: chance(C.shinyChance),
      alpha: o.boss || chance(C.alphaChance),
      dvs: o.boss ? { atk: 15, def: 15, spd: 15, spc: 15 } : undefined
    });
    if (o.boss) {
      m.stats.hp *= this.run.T.bossHp;
      m.hp = m.stats.hp;
    }
    Team.markSeen(key);
    return m;
  },

  /* ---------- Visión y niebla ---------- */
  updateVision() {
    const run = this.run;
    const L = run.leader;
    run.visible.fill(0);
    const mark = (x, y) => { if (this.inMap(x, y)) { run.visible[this.idx(x, y)] = 1; run.explored[this.idx(x, y)] = 1; } };
    const room = this.roomAt(L.x, L.y);
    if (room >= 0) {
      const r = run.rooms[room];
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) mark(x, y);
    }
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(L.x + dx, L.y + dy);
    if (run.radar) { for (let i = 0; i < run.explored.length; i++) if (run.tiles[i]) run.explored[i] = 1; }
  },
  seen(x, y) { return this.inMap(x, y) && this.run.visible[this.idx(x, y)] === 1; },

  /* ---------- Mensajes ---------- */
  log(text) {
    const run = this.run;
    if (!run) return;
    run.log.push(text);
    if (run.log.length > 30) run.log.shift();
    if (this.els) {
      const box = this.els.log;
      box.innerHTML = run.log.slice(-2).map((t, i, a) => `<p class="${i === a.length - 1 ? 'cur' : ''}">${esc(t)}</p>`).join('');
    }
  },

  /* ---------- Alcance táctico de un movimiento ---------- */
  rangeOf(mv) {
    if (!mv) return 'melee';
    if (!Battle.isDamaging(mv)) {
      const e = mv.effect || {};
      if (['heal', 'rest', 'screen', 'focus', 'haze', 'splash', 'transform', 'metronome'].includes(e.kind) || (e.kind === 'stat' && e.target === 'self')) return 'self';
      return 'line';
    }
    if (DATA.AREA_MOVES.includes(mv.id)) return 'area';
    if (DATA.SPECIAL_TYPES.includes(mv.type) || mv.acc === null) return 'line';
    return 'melee';
  },
  RANGE_ICON: { melee: '👊', line: '➶', area: '✺', self: '✚' },

  /* Objetivo según el alcance (dir = [dx,dy]) */
  targetIn(att, dir, range) {
    const [dx, dy] = dir;
    if (range === 'melee') {
      if (!this.canStep(att.x, att.y, dx, dy) && !(this.isFloor(att.x + dx, att.y + dy))) return null;
      if (dx && dy && (!this.isFloor(att.x + dx, att.y) || !this.isFloor(att.x, att.y + dy))) return null;
      const e = this.entityAt(att.x + dx, att.y + dy);
      return e && this.hostile(att, e) ? [e] : null;
    }
    if (range === 'line') {
      let x = att.x, y = att.y;
      for (let k = 0; k < DC().projectileRange; k++) {
        x += dx; y += dy;
        if (!this.isFloor(x, y)) return null;
        const e = this.entityAt(x, y);
        if (e) return this.hostile(att, e) ? [e] : null;
      }
      return null;
    }
    if (range === 'area') {
      const list = this.entities().filter((e) => this.hostile(att, e) && this.dist(att, e) <= DC().areaRadius);
      return list.length ? list : null;
    }
    return [att];
  },
  /* Apunta solo: primero en la dirección actual y luego en las otras 7 */
  aim(att, range) {
    const order = [att.dir, ...DIRS8.filter((d) => d[0] !== att.dir[0] || d[1] !== att.dir[1])];
    for (const d of order) {
      const t = this.targetIn(att, d, range);
      if (t) return { dir: d, targets: t };
    }
    return null;
  },

  /* ---------- Combate ---------- */
  BASIC: { id: 'basic', name: 'Ataque', type: 'typeless', power: 0, acc: 95, pp: 99 },
  basicMove() { return { ...this.BASIC, power: DC().basicPower }; },

  async useMove(att, mv, targets, dir) {
    const run = this.run;
    if (dir) att.dir = dir;
    const range = mv.id === 'basic' ? 'melee' : this.rangeOf(mv);
    att.lunge = { t0: performance.now(), dir: att.dir };
    if (mv.id !== 'basic') this.log(`¡${this.nameOf(att)} usó ${mv.name}!`);
    // Efecto visual
    const color = DATA.TYPES[mv.type] ? DATA.TYPES[mv.type].color : '#ffffff';
    if (range === 'line' && targets && targets[0] !== att) {
      this.fx.push({ kind: 'proj', x0: att.x, y0: att.y, x1: targets[0].x, y1: targets[0].y, color, t0: performance.now(), dur: 220 });
      Sfx.throwBall();
      await this.pause(220);
    } else if (range === 'area') {
      this.fx.push({ kind: 'ring', x: att.x, y: att.y, r: DC().areaRadius, color, t0: performance.now(), dur: 360 });
      Sfx.boom();
      UI.shakeEl(this.els.stage);
      await this.pause(260);
    } else {
      await this.pause(120);
    }
    if (!Battle.isDamaging(mv) && mv.id !== 'basic') { await this.statusMove(att, mv, targets); return; }
    for (const t of targets || []) {
      if (!this.run || this.run.over) return;
      if (t.mon.hp <= 0) continue;
      await this.strike(att, t, mv);
      if (att.mon.hp <= 0) break;
    }
    if (mv.selfKO && att.mon.hp > 0 && this.run && !this.run.over) { att.mon.hp = 0; await this.onFaint(att, att); }
  },

  nameOf(e) {
    const n = Mon.name(e.mon);
    if (e.kind === 'boss') return `${n} (Jefe)`;
    if (e.kind === 'enemy') return `${n} salvaje`;
    return n;
  },

  async strike(att, def, mv) {
    const D = DC();
    const run = this.run;
    if (!run || run.over) return;
    const f1 = att.f, f2 = def.f;
    if (mv.acc !== null && !chance(mv.acc * Battle.accMult(f1.stages.acc - f2.stages.eva))) {
      this.float(def, 'FALLO', '#cfd6e4');
      Sfx.miss();
      return;
    }
    let dmg, eff = 1, crit = false;
    const e = mv.effect || {};
    const tTypes = Battle.typesOf(f2);
    if (e.kind === 'ohko') { eff = Battle.typeEff(mv.type, tTypes) ? 1 : 0; dmg = def.mon.level > att.mon.level ? 0 : def.mon.hp; }
    else if (e.kind === 'halfHp') { eff = Battle.typeEff(mv.type, tTypes) ? 1 : 0; dmg = Math.max(1, Math.floor(def.mon.hp / 2)); }
    else if (mv.fixedDamage) { eff = Battle.typeEff(mv.type, tTypes) ? 1 : 0; dmg = mv.fixedDamage; }
    else if (mv.levelDamage) dmg = att.mon.level;
    else if (mv.psywave) dmg = rand(1, Math.floor(att.mon.level * 1.5));
    else if (mv.dreamEater && def.mon.status !== 'slp') { this.float(def, 'NO AFECTA', '#cfd6e4'); return; }
    else ({ dmg, eff, crit } = Battle.calcDamage(f1, f2, mv));
    if (!eff || !dmg) { this.float(def, 'NO AFECTA', '#cfd6e4'); Sfx.miss(); return; }
    if (run.mutator === 'tough' && !this.friendly(def)) dmg = Math.floor(dmg * (1 - D.mutatorValues.toughReduction));
    // Escudo del Jefe
    if (def.kind === 'boss' && def.shield > 0) {
      if (eff > 1) {
        def.shield = 0;
        def.stun = D.bossShield.stunTurns;
        this.float(def, '¡ESCUDO ROTO!', '#ffe066', 22);
        this.log(`¡El ataque muy eficaz rompe el escudo de ${Mon.name(def.mon)} y lo aturde!`);
        Sfx.breakout();
      } else {
        dmg = Math.floor(dmg * (1 - D.bossShield.reduction));
        this.float(def, '🛡', '#9fd8ff', 18);
      }
    }
    dmg = Math.max(1, dmg);
    const old = def.mon.hp;
    const sv = Battle.sash(f2, old, Math.min(old, dmg));
    def.mon.hp = old - sv.d;
    def.hitT = performance.now();
    if (crit) Sfx.crit(); else if (eff > 1) Sfx.superHit(); else if (eff < 1) Sfx.weak(); else Sfx.hit();
    this.float(def, `-${sv.d}`, crit || eff > 1 ? '#ffe066' : '#ffffff', crit || eff > 1 ? 24 : 20);
    if (eff > 1) this.float(def, `x${eff}`, '#7dff8a', 16, -0.55);
    else if (eff < 1) this.float(def, `x${eff}`, '#ffb070', 16, -0.55);
    if (crit) this.float(def, '¡CRÍTICO!', '#ffcb05', 15, -0.8);
    if (def.kind === 'leader') buzz(crit || eff > 1 ? [40, 30, 60] : 30);
    if (sv.saved) this.log(`¡${this.nameOf(def)} aguanta con la Banda Focus!`);
    // Escudo al 50 %
    if (def.kind === 'boss' && !def.shieldUsed && def.mon.hp > 0 && def.mon.hp <= def.mon.stats.hp * D.bossShield.atPct / 100) {
      def.shieldUsed = true;
      def.shield = D.bossShield.turns;
      this.log(`¡${Mon.name(def.mon)} levanta un escudo! (-${Math.round(D.bossShield.reduction * 100)}% daño durante ${D.bossShield.turns} turnos)`);
      Sfx.charge();
    }
    // Drenaje y Vampiro
    const total = sv.d;
    if (mv.drain && att.mon.hp > 0) this.heal(att, Math.floor(total * mv.drain));
    if (Mon.hasTalent(att.mon, 'vampire') && att.mon.hp > 0) this.heal(att, Math.floor(total * C.talent.vampirePct));
    if (Mon.hasTalent(att.mon, 'doublestrike') && def.mon.hp > 0 && !mv.selfKO && chance(C.talent.doubleStrikeChance)) {
      const d2 = Math.min(def.mon.hp, Math.max(1, Math.floor(dmg * 0.8)));
      def.mon.hp -= d2;
      this.float(def, `-${d2}`, '#ffffff', 18, 0.3);
    }
    // Secundarios
    if (def.mon.hp > 0) {
      if (e.kind === 'status' && chance(e.chance !== undefined ? e.chance : 100) && !tTypes.includes(mv.type)) this.applyStatus(def, e.status);
      else if (e.kind === 'confuse' && chance(e.chance !== undefined ? e.chance : 100)) this.confuse(def);
      else if (e.kind === 'stat' && chance(e.chance !== undefined ? e.chance : 100)) this.stage(e.target === 'self' ? att : def, e.stat, e.stages);
      if (Mon.hasTalent(def.mon, 'staticshield') && !att.mon.status && chance(C.talent.staticShieldChance)) this.applyStatus(att, 'par');
    }
    if (mv.recoil && att.mon.hp > 0 && !mv.selfKO) this.hurt(att, Math.max(1, Math.floor(total * mv.recoil)));
    if (att.mon.heldItem === 'lifeorb' && att.mon.hp > 0 && mv.id !== 'basic') this.hurt(att, Math.max(1, Math.floor(att.mon.stats.hp * C.lifeOrbRecoil)));
    await this.pause(90);
    if (def.mon.hp <= 0) await this.onFaint(def, att);
    if (att.mon.hp <= 0 && att !== def) await this.onFaint(att, def);
  },

  heal(e, n) {
    const h = Math.min(e.mon.stats.hp - e.mon.hp, Math.max(0, n));
    if (h <= 0) return 0;
    e.mon.hp += h;
    this.float(e, `+${h}`, '#7dffa0', 18);
    return h;
  },
  hurt(e, n) {
    const d = Math.min(e.mon.hp, Math.max(1, n));
    e.mon.hp -= d;
    e.hitT = performance.now();
    this.float(e, `-${d}`, '#ff9a9a', 17);
    return d;
  },

  applyStatus(e, st) {
    const types = Battle.typesOf(e.f);
    if (e.mon.status) return false;
    if (((st === 'psn' || st === 'tox') && (types.includes('poison') || types.includes('steel'))) ||
        (st === 'brn' && types.includes('fire')) || (st === 'frz' && types.includes('ice'))) return false;
    if (st === 'slp' && Mon.hasTalent(e.mon, 'coldmind')) return false;
    if (e.kind === 'boss' && st === 'slp') return false;
    e.mon.status = st === 'tox' ? 'psn' : st;
    e.statusTurns = rand(DC().statusTurns[0], DC().statusTurns[1]);
    const info = DATA.STATUS[st];
    this.float(e, info.short, info.color, 15, -0.7);
    this.log(`¡${this.nameOf(e)} ${info.inflict}!`);
    Sfx.status();
    return true;
  },
  confuse(e) {
    if (e.conf > 0) return;
    e.conf = rand(3, 5);
    this.float(e, '???', '#f8a0ff', 15, -0.7);
    Sfx.confused();
  },
  stage(e, stat, n) {
    const cur = e.f.stages[stat];
    const next = clamp(cur + n, -6, 6);
    if (next === cur) return;
    e.f.stages[stat] = next;
    this.float(e, `${DATA.STAT_SHORT[stat]} ${n > 0 ? '▲' : '▼'}`, n > 0 ? '#7dffa0' : '#ff9a9a', 14, -0.7);
    if (n > 0) Sfx.statUp(); else Sfx.statDown();
  },

  async statusMove(att, mv, targets) {
    const e = mv.effect || {};
    switch (e.kind) {
      case 'stat':
        if (e.target === 'self') this.stage(att, e.stat, e.stages);
        else for (const t of targets || []) if (t !== att && chance(mv.acc || 100)) this.stage(t, e.stat, e.stages);
        break;
      case 'status':
        for (const t of targets || []) if (t !== att && Battle.typeEff(mv.type, Battle.typesOf(t.f)) && chance(mv.acc || 100)) this.applyStatus(t, e.status);
        break;
      case 'confuse': for (const t of targets || []) if (t !== att) this.confuse(t); break;
      case 'seed': for (const t of targets || []) if (t !== att && !Battle.typesOf(t.f).includes('grass')) this.applyStatus(t, 'psn'); break;
      case 'heal': this.heal(att, Math.floor(att.mon.stats.hp * e.ratio)); Sfx.potion(); break;
      case 'rest': this.heal(att, att.mon.stats.hp); att.mon.status = 'slp'; att.statusTurns = 2; break;
      case 'focus': att.f.focus = true; Sfx.statUp(); break;
      case 'screen': att.f[e.screen] = true; Sfx.statUp(); this.float(att, '🛡', '#fff6b0', 18); break;
      case 'haze': for (const t of this.entities()) { for (const k of Object.keys(t.f.stages)) t.f.stages[k] = 0; t.conf = 0; } this.log('¡Se han anulado todos los cambios de características!'); break;
      case 'flee': case 'roar': {
        const who = e.kind === 'flee' ? att : (targets || [])[0];
        if (who && who.kind !== 'boss' && who !== this.run.leader) { this.warp(who); this.log(`¡${this.nameOf(who)} ha salido volando!`); }
        break;
      }
      case 'metronome': {
        const pool = Object.keys(DATA.MOVES).filter((id) => DATA.MOVES[id].power > 0 && !DATA.MOVES[id].charge && id !== 'struggle');
        const id = pick(pool);
        const m2 = { ...DATA.MOVES[id], id };
        this.log(`¡Metrónomo ha elegido ${m2.name}!`);
        const a = this.aim(att, this.rangeOf(m2));
        if (a) await this.useMove(att, m2, a.targets, a.dir);
        break;
      }
      default:
        this.log('¡Pero no pasó nada!');
    }
  },

  warp(e) {
    const run = this.run;
    for (let k = 0; k < 200; k++) {
      const r = pick(run.rooms);
      const x = rand(r.x, r.x + r.w - 1), y = rand(r.y, r.y + r.h - 1);
      if (!this.entityAt(x, y)) { e.x = e.rx = x; e.y = e.ry = y; return; }
    }
  },

  /* ---------- Debilitados, EXP y reclutamiento ---------- */
  async onFaint(e, by) {
    const run = this.run;
    if (e.dead) return;
    if (e.kind === 'leader') { await this.leaderDown(); return; }
    e.dead = true;
    Sfx.faint();
    this.float(e, '✖', '#ff6b6b', 22);
    if (e.kind === 'ally') {
      this.log(`${Mon.name(e.mon)} se ha debilitado y abandona la expedición...`);
      run.allies = run.allies.filter((a) => a !== e);
      return;
    }
    run.enemies = run.enemies.filter((x) => x !== e);
    this.log(`¡${this.nameOf(e)} se ha debilitado!`);
    // EXP: quien lo derrota y un poco el resto del equipo
    const sp = Mon.sp(e.mon);
    let exp = Math.max(1, Math.floor(sp.baseExp * e.mon.level / 7 * DC().expMult));
    if (e.kind === 'boss') exp *= 3;
    if (e.mon.isAlpha) exp = Math.floor(exp * C.alphaExpMult);
    if (by && this.friendly(by)) this.gainExp(by.mon, exp);
    for (const m of State.save.party) if (m.hp > 0 && (!by || m !== by.mon)) this.gainExp(m, Math.floor(exp * DC().expShareParty));
    if (by && this.friendly(by)) await this.tryRecruit(e);
    if (e.kind === 'boss') await this.victory();
  },

  gainExp(m, amount) {
    const max = Mon.maxLevel(m);
    if (m.level >= max || amount <= 0) return;
    let gain = Math.floor(amount * Mon.expBonusMult(m));
    if (m.heldItem === 'luckyegg') gain = Math.floor(gain * C.luckyEggMult);
    m.exp += Math.max(1, gain);
    const run = this.run;
    while (m.level < max && m.exp >= Mon.expFor(m, m.level + 1)) {
      if (!run.levelLog.has(m)) run.levelLog.set(m, m.level);
      const oldMax = m.stats.hp;
      m.level++;
      Mon.calcStats(m);
      if (m.hp > 0) m.hp = Math.min(m.stats.hp, m.hp + (m.stats.hp - oldMax));
      const ent = this.entities().find((x) => x.mon === m);
      if (ent) { this.float(ent, '¡NV ARRIBA!', '#ffcb05', 16, -0.9); }
      this.log(`¡${Mon.name(m)} ha subido al nivel ${m.level}!`);
      Sfx.levelUp();
      // Aprende solo si tiene hueco libre (el resto se decide al salir)
      for (const [lv, id] of Mon.learnsetOf(Mon.sp(m))) {
        if (lv === m.level && DATA.MOVES[id] && m.moves.length < 4 && !m.moves.some((s) => s.id === id)) {
          m.moves.push({ id, pp: DATA.MOVES[id].pp });
          this.log(`¡${Mon.name(m)} ha aprendido ${DATA.MOVES[id].name}!`);
        }
      }
    }
    if (m.level >= max) m.exp = Mon.expFor(m, max);
  },

  recruitChance(e) {
    const D = DC();
    let p = e.kind === 'boss' ? D.recruitBoss : D.recruitBase * (Mon.sp(e.mon).legendary ? D.recruitLegendMult : 1);
    p += this.hunterRank() * D.hunterRecruitPerRank;
    if (State.save.party.some((m) => m.heldItem === 'friendribbon')) p += D.friendRibbonBonus;
    return clamp(p, 0, 100);
  },

  async tryRecruit(e) {
    const run = this.run;
    if (!chance(this.recruitChance(e))) return;
    const m = e.mon;
    if (run.allies.length >= DC().followersMax) {
      this.log(`${Mon.name(m)} quería unirse, pero ya llevas ${DC().followersMax} aliados.`);
      return;
    }
    Sfx.encounter();
    buzz([30, 40, 30]);
    const yes = await Modal.open({
      title: '🤝 ¡QUIERE UNIRSE!',
      closable: false,
      html: `<div class="recruit-card"><img src="${Mon.sprite(m)}" alt="" draggable="false" class="${m.isAlpha ? 'alpha' : ''}">` +
        `<div><b>¡${esc(Mon.name(m))} quiere unirse a tu equipo!</b> ${UI.variantBadges(m)}` +
        `<small class="num">Nv ${m.level} · ${Mon.sp(m).types.map((t) => DATA.TYPES[t].name).join(' / ')}</small>` +
        '<small>Te seguirá por la mazmorra. Solo se quedará si vences al Jefe o escapas con una Esfera Escape.</small></div></div>',
      buttons: [{ label: '✓ Aceptar', value: true, cls: 'primary' }, { label: 'Rechazar', value: false, cls: 'ghost' }]
    });
    if (!yes) { this.log(`${Mon.name(m)} se marcha...`); return; }
    if (m.stats.hp > 0 && e.kind === 'boss') Mon.calcStats(m);
    Mon.healFull(m);
    m.status = null;
    const ally = this.makeEntity(m, 'ally', e.x, e.y);
    ally.dir = [0, 1];
    if (this.entityAt(e.x, e.y)) { const s = this.freeAround(e.x, e.y); if (s) { ally.x = ally.rx = s[0]; ally.y = ally.ry = s[1]; } }
    run.allies.push(ally);
    Team.markSeen(m.speciesId);
    Sfx.learn();
    this.log(`¡${Mon.name(m)} se ha unido como aliado!`);
    Pkdex.ensureChain(m.speciesId).catch(() => {});
  },

  async leaderDown() {
    const run = this.run;
    const L = run.leader;
    Sfx.faint();
    this.log(`¡${Mon.name(L.mon)} se ha debilitado!`);
    if ((run.bag.reviveseed || 0) > 0) {
      run.bag.reviveseed--;
      L.mon.hp = L.mon.stats.hp;
      L.mon.status = null;
      this.float(L, '🌱 ¡REVIVE!', '#7dffa0', 20);
      this.log(`¡La Semilla Revivir reanima a ${Mon.name(L.mon)}!`);
      Sfx.heal();
      return;
    }
    L.mon.status = null;
    const next = State.save.party.findIndex((m) => m.hp > 0);
    if (next < 0) { await this.pause(500); await this.finish('lose'); return; }
    run.leaderIdx = next;
    L.mon = State.save.party[next];
    L.f = Battle.fighter(L.mon, 'player');
    L.uid = L.mon.uid;
    L.hitT = 0;
    this.float(L, '¡RELEVO!', '#9fd8ff', 18);
    this.log(`¡${Mon.name(L.mon)} sale a relevarle!`);
    Sfx.swap();
  },

  async victory() {
    const run = this.run;
    this.log('¡Has derrotado al Jefe de la mazmorra!');
    await this.pause(600);
    await this.finish('win');
  },

  /* ---------- Acción del jugador ---------- */
  async act(a) {
    const run = this.run;
    if (!run || run.over || this.busy) return;
    this.busy = true;
    try {
      const used = await this.playerAction(a);
      if (used && this.run && !run.over) await this.endTurn();
    } catch (e) {
      console.error(e);
    }
    this.busy = false;
    if (this.run) this.renderHud();
  },

  async playerAction(a) {
    const run = this.run;
    const L = run.leader;
    // Cambiar de líder siempre está permitido
    if (a.type === 'switch') {
      const m = State.save.party[a.i];
      if (!m || m.hp <= 0 || a.i === run.leaderIdx) return false;
      run.leaderIdx = a.i;
      L.mon = m;
      L.f = Battle.fighter(m, 'player');
      L.uid = m.uid;
      this.float(L, '¡CAMBIO!', '#9fd8ff', 18);
      this.log(`¡${Mon.name(m)} toma el mando!`);
      Sfx.swap();
      return true;
    }
    // Estados que impiden actuar
    if (L.mon.status === 'slp') { this.log(`${Mon.name(L.mon)} está dormido...`); return true; }
    if (L.mon.status === 'frz') { this.log(`${Mon.name(L.mon)} está congelado...`); return true; }
    if (L.petrified > 0) return true;
    if (a.type === 'wait') { L.moving = 0; return true; }

    if (a.type === 'step') {
      let [dx, dy] = a.dir;
      if (L.conf > 0 && chance(50)) [dx, dy] = pick(DIRS8);
      L.dir = [dx, dy];
      const nx = L.x + dx, ny = L.y + dy;
      if (!this.canStep(L.x, L.y, dx, dy)) { return false; }
      const other = this.entityAt(nx, ny);
      if (other && this.hostile(L, other)) {
        await this.useMove(L, this.basicMove(), [other], [dx, dy]);
        return true;
      }
      const ox = L.x, oy = L.y;
      if (other) { other.x = ox; other.y = oy; other.dir = [-dx, -dy]; } // intercambio con un aliado
      L.x = nx; L.y = ny;
      L.moving = performance.now();
      run.trail.unshift([ox, oy]);
      if (run.trail.length > 8) run.trail.length = 8;
      await this.onEnterTile();
      return true;
    }

    if (a.type === 'basic') {
      const t = this.targetIn(L, L.dir, 'melee') ? { dir: L.dir, targets: this.targetIn(L, L.dir, 'melee') } : this.aim(L, 'melee');
      if (t) await this.useMove(L, this.basicMove(), t.targets, t.dir);
      else {
        // Golpear al aire revela trampas delante
        L.lunge = { t0: performance.now(), dir: L.dir };
        const tr = run.traps.find((x) => x.x === L.x + L.dir[0] && x.y === L.y + L.dir[1]);
        if (tr && !tr.seen) { tr.seen = true; this.log(`¡Has descubierto una ${DATA.DUNGEON_TRAPS[tr.kind].name}!`); }
        Sfx.miss();
        await this.pause(120);
      }
      return true;
    }

    if (a.type === 'move') {
      const slot = L.mon.moves[a.i];
      if (!slot || slot.pp <= 0) { Sfx.error(); this.log('¡No quedan PP para ese movimiento!'); return false; }
      const mv = { ...DATA.MOVES[slot.id], id: slot.id };
      const range = this.rangeOf(mv);
      let t;
      if (range === 'self') t = { dir: L.dir, targets: [L] };
      else t = this.aim(L, range);
      if (!t) { Sfx.error(); this.log(`No hay ningún objetivo al alcance de ${mv.name}.`); return false; }
      slot.pp--;
      await this.useMove(L, mv, t.targets, t.dir);
      return true;
    }

    if (a.type === 'item') return this.useBagItem(a.id);
    if (a.type === 'switch') {
      const m = State.save.party[a.i];
      if (!m || m.hp <= 0 || a.i === run.leaderIdx) return false;
      run.leaderIdx = a.i;
      L.mon = m;
      L.f = Battle.fighter(m, 'player');
      L.uid = m.uid;
      this.float(L, '¡CAMBIO!', '#9fd8ff', 18);
      this.log(`¡${Mon.name(m)} toma el mando!`);
      Sfx.swap();
      return true;
    }
    return false;
  },

  /* Al pisar una casilla: objetos, trampas, escaleras, salas especiales */
  async onEnterTile() {
    const run = this.run;
    const L = run.leader;
    this.updateVision();
    // Casa de Monstruos
    const room = this.roomAt(L.x, L.y);
    if (room >= 0 && room === run.houseRoom && !run.houseTriggered) {
      run.houseTriggered = true;
      const r = run.rooms[room];
      const n = rand(5, 8);
      for (let k = 0; k < n; k++) {
        const x = rand(r.x, r.x + r.w - 1), y = rand(r.y, r.y + r.h - 1);
        if (this.entityAt(x, y)) continue;
        const e = this.makeEntity(this.makeMon(pick(run.species), run.level + rand(-1, 3)), 'enemy', x, y);
        e.aware = true;
        run.enemies.push(e);
      }
      this.log('¡¡Es una Casa de Monstruos!!');
      Sfx.alpha();
      buzz([100, 50, 100]);
      UI.shakeEl(this.els.stage);
    }
    // Objetos
    const it = run.items.find((i) => i.x === L.x && i.y === L.y);
    if (it) {
      if (it.price) {
        const def = DGI()[it.id];
        const ok = await Modal.confirm('🦎 MERCADER KECLEON', `<p>«¡Bienvenido! ${def.icon} <b>${esc(def.name)}</b> por <b class="num">${money(it.price)}</b>. ¿Te lo llevas?»</p><p class="md-note">${esc(def.desc)}</p>`, 'Comprar', 'No, gracias');
        if (ok) {
          if (State.save.money < it.price) { Sfx.error(); this.log('«¡No tienes suficiente dinero!»'); }
          else if (this.bagCount() >= DC().bagMax) { Sfx.error(); this.log('La Bolsa está llena.'); }
          else {
            State.save.money -= it.price;
            run.bag[it.id] = (run.bag[it.id] || 0) + 1;
            run.items = run.items.filter((x) => x !== it);
            Sfx.coin();
            this.log(`Has comprado ${def.name}. «¡Gracias!»`);
          }
        }
      } else if (it.money) {
        run.loot.money += it.money;
        run.items = run.items.filter((x) => x !== it);
        Sfx.coin();
        this.float(L, `+${money(it.money)}`, '#ffe066', 16, -0.6);
        this.log(`Has recogido ${money(it.money)}.`);
      } else if (it.main) {
        run.loot.items[it.id] = (run.loot.items[it.id] || 0) + 1;
        run.items = run.items.filter((x) => x !== it);
        Sfx.shiny();
        this.log(`¡Has encontrado ${DATA.ITEMS[it.id].name}! (se guarda al salir con vida)`);
      } else if (this.bagCount() < DC().bagMax) {
        run.bag[it.id] = (run.bag[it.id] || 0) + (it.n || 1);
        run.items = run.items.filter((x) => x !== it);
        Sfx.coin();
        this.log(`Has recogido ${DGI()[it.id].name}${it.n > 1 ? ' x' + it.n : ''}.`);
      } else {
        this.log(`Hay ${DGI()[it.id].name} en el suelo, pero tu Bolsa está llena.`);
      }
    }
    // Trampas
    const tr = run.traps.find((x) => x.x === L.x && x.y === L.y);
    if (tr) {
      tr.seen = true;
      this.log(`¡Has pisado una ${DATA.DUNGEON_TRAPS[tr.kind].name}!`);
      buzz(60);
      if (tr.kind === 'poison') this.applyStatus(L, 'psn');
      else if (tr.kind === 'blast') {
        Sfx.boom();
        this.fx.push({ kind: 'ring', x: L.x, y: L.y, r: 1, color: '#ff8a3a', t0: performance.now(), dur: 360 });
        for (const e of this.entities()) if (this.dist(e, L) <= 1) this.hurt(e, Math.floor(e.mon.stats.hp * 0.15));
        if (L.mon.hp <= 0) await this.leaderDown();
      } else if (tr.kind === 'warp') { this.warp(L); run.trail = []; this.updateVision(); Sfx.absorb(); }
      else if (tr.kind === 'ppdrain') { for (const s of L.mon.moves) s.pp = Math.max(0, s.pp - 3); Sfx.statDown(); }
    }
    // Escaleras
    if (run.stairs && L.x === run.stairs.x && L.y === run.stairs.y) {
      const ok = await Modal.confirm('▼ ESCALERAS', `<p>¿Avanzar al piso ${run.floor + 1}${run.floor + 1 >= run.T.floors ? ' (¡el Jefe!)' : ''}?</p>`, 'Avanzar', 'Todavía no');
      if (ok) {
        Sfx.confirm();
        await this.nextFloor();
        return 'floor';
      }
    }
    return true;
  },

  bagCount() { return Object.values(this.run.bag).reduce((a, b) => a + b, 0); },

  async useBagItem(id) {
    const run = this.run;
    const L = run.leader;
    const def = DGI()[id];
    if (!def || !(run.bag[id] > 0)) return false;
    const take = () => { run.bag[id]--; if (run.bag[id] <= 0) delete run.bag[id]; };
    switch (def.kind) {
      case 'food':
        take();
        run.belly = Math.min(DC().bellyMax, run.belly + def.belly);
        Sfx.potion();
        this.log(`¡${Mon.name(L.mon)} se ha comido la ${def.name}! Tripa ${Math.round(run.belly)}/${DC().bellyMax}.`);
        return true;
      case 'heal':
        take();
        this.heal(L, Math.floor(L.mon.stats.hp * def.heal));
        Sfx.potion();
        this.log(`${Mon.name(L.mon)} se come la ${def.name}.`);
        return true;
      case 'pp':
        take();
        for (const s of L.mon.moves) s.pp = DATA.MOVES[s.id].pp;
        Sfx.potion();
        this.log(`¡Los PP de ${Mon.name(L.mon)} se han restaurado!`);
        return true;
      case 'revive':
        this.log('La Semilla Revivir se usa sola cuando tu líder se debilita.');
        return false;
      case 'throw': {
        const t = this.aim(L, 'line');
        take();
        Sfx.throwBall();
        if (!t) { this.log(`Has lanzado la ${def.name}... ¡y no ha dado a nadie!`); return true; }
        L.dir = t.dir;
        const tg = t.targets[0];
        this.fx.push({ kind: 'proj', x0: L.x, y0: L.y, x1: tg.x, y1: tg.y, color: def.status ? '#c8a0ff' : '#ff8a3a', t0: performance.now(), dur: 220 });
        await this.pause(220);
        if (def.status) { if (!this.applyStatus(tg, def.status)) this.log('No ha tenido efecto.'); }
        else {
          Sfx.boom();
          this.hurt(tg, Math.max(1, Math.floor(tg.mon.stats.hp * (tg.kind === 'boss' ? def.blast / 3 : def.blast))));
          if (tg.mon.hp <= 0) await this.onFaint(tg, L);
        }
        return true;
      }
      case 'orb':
        take();
        if (def.orb === 'radar') {
          run.radar = true;
          this.updateVision();
          Sfx.shiny();
          this.log('¡El piso entero se ha revelado!');
        } else if (def.orb === 'petrify') {
          const room = this.roomAt(L.x, L.y);
          let n = 0;
          for (const e of run.enemies) {
            if ((room >= 0 && this.roomAt(e.x, e.y) === room) || this.dist(e, L) <= 3) { e.petrified = 5; n++; }
          }
          Sfx.freeze();
          this.log(n ? `¡${n} rival${n > 1 ? 'es' : ''} se ha${n > 1 ? 'n' : ''} quedado petrificado${n > 1 ? 's' : ''}!` : 'No había rivales cerca.');
        } else if (def.orb === 'escape') {
          Sfx.run();
          this.log('¡La Esfera Escape te saca de la mazmorra!');
          await this.pause(500);
          await this.finish('escape');
          return false;
        }
        return true;
      default:
        return false;
    }
  },

  /* ---------- Final del turno: Tripa, estados, aliados y rivales ---------- */
  async endTurn() {
    const run = this.run;
    const D = DC();
    const L = run.leader;
    run.turn++;
    run.floorTurn++;
    // Tripa
    run.belly = Math.max(0, run.belly - D.bellyPerTurn);
    if (run.belly <= 0) {
      this.hurt(L, Math.max(1, Math.floor(L.mon.stats.hp * D.starvePct)));
      if (run.turn % 5 === 0) this.log('¡Tienes hambre! Tu Tripa está vacía.');
      if (L.mon.hp <= 0) { await this.leaderDown(); if (!this.run || run.over) return; }
    } else {
      for (const e of [L, ...run.allies]) if (e.mon.hp > 0 && e.mon.hp < e.mon.stats.hp && !e.mon.status) e.mon.hp = Math.min(e.mon.stats.hp, e.mon.hp + Math.max(1, Math.floor(e.mon.stats.hp * D.regenPct)));
    }
    // Tormenta Tóxica
    if (run.mutator === 'toxic' && run.turn % D.mutatorValues.toxicEvery === 0) {
      for (const e of this.entities()) {
        const ty = Battle.typesOf(e.f);
        if (ty.includes('poison') || ty.includes('steel')) continue;
        this.hurt(e, Math.max(1, Math.floor(e.mon.stats.hp * D.mutatorValues.toxicPct)));
      }
      if (run.turn % (D.mutatorValues.toxicEvery * 3) === 0) this.log('☣️ La Tormenta Tóxica os desgasta...');
      for (const e of this.entities().slice()) if (e.mon.hp <= 0) await this.onFaint(e, null);
      if (!this.run || run.over) return;
    }
    // Restos
    for (const e of this.entities()) if (e.mon.heldItem === 'leftovers' && e.mon.hp < e.mon.stats.hp) e.mon.hp = Math.min(e.mon.stats.hp, e.mon.hp + Math.max(1, Math.floor(e.mon.stats.hp * C.leftoversRatio / 4)));

    // Aliados
    for (const a of run.allies.slice()) {
      if (!this.run || run.over) return;
      if (a.mon.hp > 0) await this.allyTurn(a);
    }
    // Rivales (Velocidad x2: dos acciones)
    const reps = run.mutator === 'speed' ? 2 : 1;
    for (let r = 0; r < reps; r++) {
      for (const e of run.enemies.slice()) {
        if (!this.run || run.over) return;
        if (e.mon.hp > 0 && !e.dead) await this.enemyTurn(e);
      }
    }
    // Estados alterados al final del turno
    for (const e of this.entities().slice()) {
      if (!this.run || run.over) return;
      await this.tickStatus(e);
    }
    if (run.boss && run.boss.shield > 0) { run.boss.shield--; if (run.boss.shield === 0) this.log(`El escudo de ${Mon.name(run.boss.mon)} se desvanece.`); }
    // Refuerzos
    if (!run.boss && run.floorTurn % D.spawnEvery === 0 && run.enemies.length < D.maxEnemies) {
      const far = run.rooms.map((r, i) => i).filter((i) => i !== this.roomAt(L.x, L.y) && i !== run.shopRoom);
      if (far.length) {
        const r = run.rooms[pick(far)];
        const x = rand(r.x, r.x + r.w - 1), y = rand(r.y, r.y + r.h - 1);
        if (!this.entityAt(x, y)) run.enemies.push(this.makeEntity(this.makeMon(pick(run.species), run.level + rand(-2, 2)), 'enemy', x, y));
      }
    }
    this.updateVision();
  },

  async tickStatus(e) {
    const D = DC();
    const st = e.mon.status;
    if (e.petrified > 0) e.petrified--;
    if (e.conf > 0) e.conf--;
    if (!st) return;
    if (st === 'psn' || st === 'brn') {
      this.hurt(e, Math.max(1, Math.floor(e.mon.stats.hp * D.poisonPct / 2)));
      if (e.mon.hp <= 0) { await this.onFaint(e, null); return; }
    }
    e.statusTurns = (e.statusTurns || 1) - 1;
    if (e.statusTurns <= 0) {
      e.mon.status = null;
      if (e.kind !== 'enemy') this.log(`${Mon.name(e.mon)} se ha recuperado de su estado.`);
    }
  },

  /* ¿Puede actuar este turno? */
  blocked(e) {
    if (e.petrified > 0) return true;
    if (e.stun > 0) { e.stun--; return true; }
    const st = e.mon.status;
    if (st === 'slp') return true;
    if (st === 'frz') { if (chance(C.thawChance)) { e.mon.status = null; return false; } return true; }
    if (st === 'par' && chance(25)) return true;
    return false;
  },

  /* Mejor ataque disponible contra un objetivo (o null) */
  bestAttack(att, foes, allowBasic = true) {
    const options = [];
    for (const slot of att.mon.moves) {
      if (slot.pp <= 0) continue;
      const mv = { ...DATA.MOVES[slot.id], id: slot.id };
      const range = this.rangeOf(mv);
      if (range === 'self') {
        const e = mv.effect || {};
        if ((e.kind === 'heal' || e.kind === 'rest') && att.mon.hp < att.mon.stats.hp * 0.4) options.push({ slot, mv, w: 40, t: { dir: att.dir, targets: [att] } });
        else if (e.kind === 'stat' && att.f.stages[e.stat] < 2) options.push({ slot, mv, w: 6, t: { dir: att.dir, targets: [att] } });
        continue;
      }
      const t = this.aim(att, range);
      if (!t) continue;
      if (!Battle.isDamaging(mv)) { options.push({ slot, mv, t, w: t.targets[0].mon.status ? 2 : 10 }); continue; }
      const eff = Battle.typeEff(mv.type, Battle.typesOf(t.targets[0].f));
      if (eff === 0) continue;
      const stab = Battle.typesOf(att.f).includes(mv.type) ? 1.5 : 1;
      options.push({ slot, mv, t, w: (mv.power || 40) * eff * stab * (range === 'area' ? 1.2 : 1) });
    }
    if (allowBasic) {
      const t = this.aim(att, 'melee');
      if (t) options.push({ slot: null, mv: this.basicMove(), t, w: 18 });
    }
    if (!options.length) return null;
    return pickWeighted(options, (o) => o.w * o.w);
  },

  async allyTurn(a) {
    const run = this.run;
    if (this.blocked(a)) return;
    const atk = this.bestAttack(a, null);
    if (atk && (atk.t.targets[0] !== a)) {
      if (atk.slot) atk.slot.pp--;
      await this.useMove(a, atk.mv, atk.t.targets, atk.t.dir);
      return;
    }
    // Seguir en fila india: el aliado i va a la casilla que dejó el de delante
    const i = run.allies.indexOf(a);
    const ahead = i === 0 ? run.leader : run.allies[i - 1];
    if (this.dist(a, ahead) <= 1) return;
    const want = run.trail[i];
    let step = null;
    if (want && this.dist(a, { x: want[0], y: want[1] }) === 1 && !this.entityAt(want[0], want[1])) {
      step = [want[0] - a.x, want[1] - a.y];
      if (!this.canStep(a.x, a.y, step[0], step[1])) step = null;
    }
    if (!step) step = this.pathStep(a, ahead.x, ahead.y);
    if (step) this.moveEntity(a, step);
  },

  async enemyTurn(e) {
    const run = this.run;
    const L = run.leader;
    const targets = [L, ...run.allies].filter((t) => t.mon.hp > 0);
    const near = targets.reduce((best, t) => (!best || this.dist(e, t) < this.dist(e, best) ? t : best), null);
    if (!near) return;
    const d = this.dist(e, near);
    if (!e.aware) {
      const sameRoom = this.roomAt(e.x, e.y) >= 0 && this.roomAt(e.x, e.y) === this.roomAt(near.x, near.y);
      if (d <= 2 || (sameRoom && d <= 8)) e.aware = true;
    } else if (d > 14) e.aware = false;
    if (this.blocked(e)) return;
    if (!e.aware) {
      if (chance(40)) { const dir = pick(DIRS8); if (this.canStep(e.x, e.y, dir[0], dir[1]) && !this.entityAt(e.x + dir[0], e.y + dir[1])) this.moveEntity(e, dir); }
      return;
    }
    if (e.conf > 0 && chance(50)) { const dir = pick(DIRS8); if (this.canStep(e.x, e.y, dir[0], dir[1]) && !this.entityAt(e.x + dir[0], e.y + dir[1])) this.moveEntity(e, dir); return; }
    const atk = this.bestAttack(e, null);
    const adjacent = d <= 1;
    if (atk && atk.t.targets[0] !== e && (adjacent || chance(e.kind === 'boss' ? 70 : 45))) {
      if (atk.slot) atk.slot.pp = Math.max(0, atk.slot.pp - 1);
      if (atk.slot && e.mon.moves.every((s) => s.pp <= 0)) for (const s of e.mon.moves) s.pp = DATA.MOVES[s.id].pp;
      await this.useMove(e, atk.mv, atk.t.targets, atk.t.dir);
      return;
    }
    if (atk && adjacent) return;
    const step = this.pathStep(e, near.x, near.y);
    if (step) this.moveEntity(e, step);
  },

  moveEntity(e, [dx, dy]) {
    e.x += dx; e.y += dy;
    e.dir = [dx, dy];
    e.moving = performance.now();
  },

  /* Un paso hacia (tx,ty) con BFS corto (evita atascos en pasillos) */
  pathStep(e, tx, ty) {
    const run = this.run;
    const W = run.W;
    const start = this.idx(e.x, e.y), goal = this.idx(tx, ty);
    const prev = new Int32Array(W * run.H).fill(-1);
    prev[start] = start;
    const q = [start];
    let found = -1;
    const occupied = new Set(this.entities().filter((o) => o !== e).map((o) => this.idx(o.x, o.y)));
    for (let qi = 0; qi < q.length && qi < 1500; qi++) {
      const cur = q[qi];
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of DIRS8) {
        if (!this.canStep(cx, cy, dx, dy)) continue;
        const ni = this.idx(cx + dx, cy + dy);
        if (prev[ni] !== -1) continue;
        if (ni === goal) { prev[ni] = cur; found = ni; break; }
        if (occupied.has(ni)) continue;
        prev[ni] = cur;
        q.push(ni);
      }
      if (found >= 0) break;
    }
    if (found < 0) return null;
    let n = found;
    while (prev[n] !== start) n = prev[n];
    if (n === goal) return null;   // ya está pegado al objetivo
    return [(n % W) - e.x, ((n / W) | 0) - e.y];
  }
});

/* ---------- Interfaz: DOM, Canvas, HUD y controles ---------- */
Object.assign(Dungeon, {
  fx: [],
  imgs: {},
  raf: 0,
  cam: { x: 0, y: 0 },
  holdTimer: 0,

  ensureDom() {
    if (this.els) return;
    const el = document.createElement('div');
    el.id = 'dungeon';
    el.className = 'dungeon';
    el.hidden = true;
    const pad = [['↖', -1, -1], ['↑', 0, -1], ['↗', 1, -1], ['←', -1, 0], ['wait', 0, 0], ['→', 1, 0], ['↙', -1, 1], ['↓', 0, 1], ['↘', 1, 1]];
    el.innerHTML =
      '<header class="dg-top">' +
        '<div class="dg-floor"><b id="dgFloor">P1</b><small id="dgName"></small></div>' +
        '<div class="dg-bars">' +
          '<div class="dg-bar hp"><span id="dgLeadName">PS</span><i><em id="dgHpFill"></em></i><b id="dgHpTxt" class="num"></b></div>' +
          '<div class="dg-bar belly"><span>🍎 Tripa</span><i><em id="dgBellyFill"></em></i><b id="dgBellyTxt" class="num"></b></div>' +
        '</div>' +
        '<button id="dgMenuBtn" class="chip" type="button" aria-label="Menú">☰</button>' +
      '</header>' +
      '<div id="dgBoss" class="dg-boss" hidden><b id="dgBossName"></b><i><em id="dgBossFill"></em></i><span id="dgBossShield"></span></div>' +
      '<div id="dgStage" class="dg-stage"><canvas id="dgCanvas"></canvas><div id="dgChips" class="dg-chips"></div>' +
        '<div id="dgLoading" class="dg-loading" hidden><div class="dg-spinner">🗝</div><p id="dgLoadText"></p><i><em id="dgLoadFill"></em></i><small id="dgLoadNum" class="num"></small></div>' +
      '</div>' +
      '<div id="dgLog" class="dg-log"></div>' +
      '<div class="dg-controls">' +
        '<div class="dg-pad">' + pad.map(([l, dx, dy]) => l === 'wait'
          ? '<button type="button" class="dg-dir wait" data-wait="1" aria-label="Esperar un turno">⏳</button>'
          : `<button type="button" class="dg-dir" data-dx="${dx}" data-dy="${dy}" aria-label="Mover">${l}</button>`).join('') + '</div>' +
        '<div class="dg-acts">' +
          '<div id="dgMoves" class="dg-moves"></div>' +
          '<div class="dg-row">' +
            '<button type="button" id="dgBasic" class="dg-btn basic">👊 Ataque</button>' +
            '<button type="button" id="dgBagBtn" class="dg-btn">🎒 Bolsa</button>' +
            '<button type="button" id="dgSwitch" class="dg-btn">🔄 Líder</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);
    const g = (id) => el.querySelector('#' + id);
    this.els = {
      root: el, canvas: g('dgCanvas'), stage: g('dgStage'), log: g('dgLog'), floor: g('dgFloor'), name: g('dgName'),
      hpFill: g('dgHpFill'), hpTxt: g('dgHpTxt'), leadName: g('dgLeadName'), bellyFill: g('dgBellyFill'), bellyTxt: g('dgBellyTxt'),
      boss: g('dgBoss'), bossName: g('dgBossName'), bossFill: g('dgBossFill'), bossShield: g('dgBossShield'),
      moves: g('dgMoves'), chips: g('dgChips'), loading: g('dgLoading'), loadText: g('dgLoadText'), loadFill: g('dgLoadFill'), loadNum: g('dgLoadNum')
    };
    this.ctx = this.els.canvas.getContext('2d');

    // Cruceta con repetición al mantener pulsado
    $$('.dg-dir', el).forEach((b) => {
      const fire = () => {
        if (b.dataset.wait) this.act({ type: 'wait' });
        else this.act({ type: 'step', dir: [+b.dataset.dx, +b.dataset.dy] });
      };
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        Sfx.unlock();
        fire();
        clearInterval(this.holdTimer);
        if (!b.dataset.wait) this.holdTimer = setInterval(() => { if (!this.busy) fire(); }, 210);
      });
      const stop = () => clearInterval(this.holdTimer);
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointerleave', stop);
      b.addEventListener('pointercancel', stop);
    });
    g('dgBasic').addEventListener('click', () => this.act({ type: 'basic' }));
    g('dgBagBtn').addEventListener('click', () => this.openBag());
    g('dgSwitch').addEventListener('click', () => this.openSwitch());
    g('dgMenuBtn').addEventListener('click', () => this.openMenu());
    // Tocar el mapa: un paso hacia esa casilla
    this.els.canvas.addEventListener('pointerdown', (ev) => {
      if (!this.run || this.busy) return;
      const r = this.els.canvas.getBoundingClientRect();
      const T = this.tile;
      const L = this.run.leader;
      const tx = Math.floor((ev.clientX - r.left - r.width / 2) / T + this.cam.x + 0.5);
      const ty = Math.floor((ev.clientY - r.top - r.height / 2) / T + this.cam.y + 0.5);
      const dx = Math.sign(tx - L.x), dy = Math.sign(ty - L.y);
      if (dx || dy) this.act({ type: 'step', dir: [dx, dy] });
    });
    // Teclado (PC)
    document.addEventListener('keydown', (ev) => {
      if (!this.active || !this.run || document.querySelector('#modal.show')) return;
      const k = ev.key.toLowerCase();
      const map = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1] };
      if (map[k]) { ev.preventDefault(); this.act({ type: 'step', dir: map[k] }); }
      else if (k === ' ' || k === 'enter') { ev.preventDefault(); this.act({ type: 'basic' }); }
      else if (k === 'x' || k === '.') this.act({ type: 'wait' });
      else if (['1', '2', '3', '4'].includes(k)) this.act({ type: 'move', i: +k - 1 });
      else if (k === 'b') this.openBag();
    });
    window.addEventListener('resize', () => this.resize());
  },

  show(on) {
    this.ensureDom();
    this.els.root.hidden = !on;
    document.body.classList.toggle('in-dungeon', on);
    if (on) this.resize();
  },

  resize() {
    if (!this.els) return;
    const c = this.els.canvas;
    const r = this.els.stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.max(1, Math.round(r.width * dpr));
    c.height = Math.max(1, Math.round(r.height * dpr));
    c.style.width = r.width + 'px';
    c.style.height = r.height + 'px';
    this.dpr = dpr;
    this.tile = clamp(Math.floor(r.width / 9), 30, 60);
  },

  startLoop() {
    cancelAnimationFrame(this.raf);
    const loop = () => {
      if (!this.active) return;
      try { this.draw(); } catch (e) { console.error(e); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  },
  stopLoop() { cancelAnimationFrame(this.raf); clearInterval(this.holdTimer); this.fx = []; },

  flashFloor() {
    if (!this.els) return;
    const st = this.els.stage;
    st.classList.remove('floor-in');
    void st.offsetWidth;
    st.classList.add('floor-in');
  },

  float(e, text, color, size = 18, dy = 0) {
    this.fx.push({ kind: 'text', x: e.x, y: e.y + dy, text, color, size, t0: performance.now(), dur: 900 });
  },

  img(url) {
    let im = this.imgs[url];
    if (!im) {
      im = new Image();
      im.src = url;
      this.imgs[url] = im;
    }
    return im;
  },

  /* ---------- HUD ---------- */
  renderHud() {
    const run = this.run;
    if (!run || !this.els) return;
    const L = run.leader;
    const D = DC();
    const E = this.els;
    E.floor.textContent = run.floor >= run.T.floors ? 'JEFE' : `P${run.floor}/${run.T.floors}`;
    E.name.textContent = `${run.R.name} · ${run.T.name}`;
    const hp = L.mon.hp / L.mon.stats.hp;
    E.leadName.textContent = Mon.name(L.mon).slice(0, 10);
    E.hpFill.style.width = (hp * 100).toFixed(1) + '%';
    E.hpFill.className = hp <= 0.2 ? 'low' : hp <= 0.5 ? 'mid' : '';
    E.hpTxt.textContent = `${L.mon.hp}/${L.mon.stats.hp}`;
    E.bellyFill.style.width = (run.belly / D.bellyMax * 100).toFixed(1) + '%';
    E.bellyFill.className = run.belly <= 0 ? 'low' : run.belly < 20 ? 'mid' : '';
    E.bellyTxt.textContent = `${Math.ceil(run.belly)}`;
    if (run.boss && run.boss.mon.hp > 0) {
      E.boss.hidden = false;
      E.bossName.textContent = `${Mon.name(run.boss.mon)} Alfa · Nv ${run.boss.mon.level}`;
      E.bossFill.style.width = (run.boss.mon.hp / run.boss.mon.stats.hp * 100).toFixed(1) + '%';
      E.bossShield.textContent = run.boss.shield > 0 ? `🛡 ${run.boss.shield}` : (run.boss.stun > 0 ? '💫' : '');
    } else E.boss.hidden = true;
    const mut = D.mutators[run.mutator];
    E.chips.innerHTML = `<span title="${esc(mut.desc)}">${mut.icon} ${esc(mut.name)}</span>` +
      (run.allies.length ? `<span>🤝 ${run.allies.length}/${D.followersMax}</span>` : '') +
      (run.loot.money ? `<span class="num">💰 ${money(run.loot.money)}</span>` : '');
    // Movimientos
    const nearest = this.aim(L, 'line') || this.aim(L, 'melee');
    const foeTypes = nearest && nearest.targets[0] !== L ? Battle.typesOf(nearest.targets[0].f) : null;
    E.moves.innerHTML = L.mon.moves.map((s, i) => {
      const mv = DATA.MOVES[s.id];
      const range = this.rangeOf({ ...mv, id: s.id });
      const c = DATA.TYPES[mv.type].color;
      const eff = foeTypes && Battle.isDamaging(mv) ? Battle.typeEff(mv.type, foeTypes) : 1;
      const effTag = eff !== 1 ? `<em class="${eff > 1 ? 'super' : eff === 0 ? 'immune' : 'weak'}">x${eff}</em>` : '';
      return `<button type="button" class="dg-move" data-i="${i}" style="--tc:${c};--tt:${textOn(c)}" ${s.pp <= 0 || this.busy ? 'disabled' : ''}>` +
        `<b>${esc(mv.name)}</b><small class="num">${this.RANGE_ICON[range]} PP ${s.pp}/${mv.pp}</small>${effTag}</button>`;
    }).join('');
    $$('.dg-move', E.moves).forEach((b) => b.addEventListener('click', () => this.act({ type: 'move', i: +b.dataset.i })));
  },

  /* ---------- Dibujo ---------- */
  draw() {
    const run = this.run;
    const ctx = this.ctx;
    if (!run || !run.tiles || !ctx) return;
    const now = performance.now();
    const c = this.els.canvas;
    const dpr = this.dpr || 1;
    const T = this.tile || 40;
    const Wc = c.width / dpr, Hc = c.height / dpr;
    const pal = run.R.palette;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.fog;
    ctx.fillRect(0, 0, Wc, Hc);

    // Posiciones suavizadas
    for (const e of this.entities()) {
      e.rx += (e.x - e.rx) * 0.35;
      e.ry += (e.y - e.ry) * 0.35;
      if (Math.abs(e.x - e.rx) < 0.01) e.rx = e.x;
      if (Math.abs(e.y - e.ry) < 0.01) e.ry = e.y;
    }
    const L = run.leader;
    this.cam.x += (L.rx - this.cam.x) * 0.3;
    this.cam.y += (L.ry - this.cam.y) * 0.3;
    const ox = Wc / 2 - this.cam.x * T - T / 2, oy = Hc / 2 - this.cam.y * T - T / 2;
    const sx = (x) => ox + x * T, sy = (y) => oy + y * T;
    const x0 = Math.max(0, Math.floor(this.cam.x - Wc / T / 2) - 1), x1 = Math.min(run.W - 1, Math.ceil(this.cam.x + Wc / T / 2) + 1);
    const y0 = Math.max(0, Math.floor(this.cam.y - Hc / T / 2) - 1), y1 = Math.min(run.H - 1, Math.ceil(this.cam.y + Hc / T / 2) + 1);

    // Suelo y paredes
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = this.idx(x, y);
        if (!run.explored[i]) continue;
        const px = sx(x), py = sy(y);
        if (run.tiles[i]) {
          ctx.fillStyle = (x + y) % 2 ? pal.floor : pal.floor2;
          ctx.fillRect(px, py, T + 0.5, T + 0.5);
          if (run.roomMap[i] >= 0 && run.roomMap[i] === run.shopRoom) { ctx.fillStyle = 'rgba(90,200,120,.18)'; ctx.fillRect(px, py, T, T); }
        } else {
          ctx.fillStyle = pal.wall;
          ctx.fillRect(px, py, T + 0.5, T + 0.5);
          if (this.isFloor(x, y + 1)) { ctx.fillStyle = pal.wallTop; ctx.fillRect(px, py + T * 0.62, T + 0.5, T * 0.38); }
        }
        if (!run.visible[i]) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(px, py, T + 0.5, T + 0.5); }
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Escaleras, trampas, objetos
    if (run.stairs && run.explored[this.idx(run.stairs.x, run.stairs.y)]) {
      const px = sx(run.stairs.x), py = sy(run.stairs.y);
      ctx.fillStyle = '#2b2440';
      ctx.fillRect(px + T * 0.1, py + T * 0.1, T * 0.8, T * 0.8);
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2;
      ctx.strokeRect(px + T * 0.1, py + T * 0.1, T * 0.8, T * 0.8);
      ctx.fillStyle = '#ffe066';
      ctx.font = `${Math.round(T * 0.55)}px VT323, monospace`;
      ctx.fillText('▼', px + T / 2, py + T / 2 + 1);
    }
    ctx.font = `${Math.round(T * 0.5)}px sans-serif`;
    for (const t of run.traps) if (t.seen && run.explored[this.idx(t.x, t.y)]) ctx.fillText(DATA.DUNGEON_TRAPS[t.kind].icon, sx(t.x) + T / 2, sy(t.y) + T / 2);
    for (const it of run.items) {
      if (!(this.seen(it.x, it.y) || (run.radar && run.explored[this.idx(it.x, it.y)]))) continue;
      const px = sx(it.x) + T / 2, py = sy(it.y) + T / 2;
      const icon = it.money ? '💰' : it.main ? DATA.ITEMS[it.id].icon : DGI()[it.id].icon;
      ctx.font = `${Math.round(T * 0.52)}px sans-serif`;
      ctx.fillText(icon, px, py + Math.sin(now / 300 + it.x) * 2);
      if (it.main) { ctx.strokeStyle = 'rgba(255,230,120,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, T * 0.4, 0, 6.3); ctx.stroke(); }
      if (it.price) {
        ctx.font = `${Math.round(T * 0.3)}px VT323, monospace`;
        ctx.fillStyle = '#ffe066';
        ctx.fillText(Math.round(it.price / 1000) + 'k', px, py + T * 0.42);
      }
    }
    if (run.shopRoom >= 0 && run.explored[this.idx(run.rooms[run.shopRoom].cx, run.rooms[run.shopRoom].y)]) {
      const r = run.rooms[run.shopRoom];
      ctx.font = `${Math.round(T * 0.7)}px sans-serif`;
      ctx.fillText('🦎', sx(r.x) + T / 2, sy(r.y) + T / 2);
    }

    // Entidades (de arriba abajo)
    const ents = this.entities().filter((e) => e === L || this.friendly(e) || this.seen(e.x, e.y)).sort((a, b) => a.ry - b.ry);
    for (const e of ents) this.drawEntity(e, sx(e.rx), sy(e.ry), T, now);

    // Efectos
    this.fx = this.fx.filter((f) => now - f.t0 < f.dur);
    for (const f of this.fx) {
      const k = (now - f.t0) / f.dur;
      if (f.kind === 'text') {
        ctx.globalAlpha = Math.min(1, 2 - 2 * k);
        ctx.font = `${f.size}px VT323, monospace`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#000';
        const px = sx(f.x) + T / 2, py = sy(f.y) + T * 0.1 - k * T * 0.8;
        ctx.strokeText(f.text, px, py);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, px, py);
        ctx.globalAlpha = 1;
      } else if (f.kind === 'proj') {
        const px = sx(f.x0 + (f.x1 - f.x0) * k) + T / 2, py = sy(f.y0 + (f.y1 - f.y0) * k) + T / 2;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(px, py, T * 0.18, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.stroke();
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = 1 - k;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(sx(f.x) + T / 2, sy(f.y) + T / 2, (f.r + 0.5) * T * k, 0, 6.3); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    this.drawMinimap(ctx, Wc, now);
  },

  drawEntity(e, px, py, T, now) {
    const ctx = this.ctx;
    const boss = e.kind === 'boss';
    const scale = boss ? 1.9 : (e.mon.isAlpha ? 1.25 : 1);
    let lx = 0, ly = 0;
    if (e.lunge && now - e.lunge.t0 < 180) { const k = Math.sin((now - e.lunge.t0) / 180 * Math.PI) * 0.3; lx = e.lunge.dir[0] * k * T; ly = e.lunge.dir[1] * k * T; }
    const walking = now - e.moving < 260;
    const bob = walking ? -Math.abs(Math.sin((now - e.moving) / 260 * Math.PI)) * T * 0.15 : Math.sin(now / 420 + e.x) * T * 0.03;
    const cx = px + T / 2 + lx, cy = py + T / 2 + ly;
    // Sombra y aura
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(cx, py + T * 0.86 + ly, T * 0.36 * scale, T * 0.13 * scale, 0, 0, 6.3); ctx.fill();
    const aura = e.kind === 'leader' ? '#ffe066' : e.kind === 'ally' ? '#4fd8a8' : boss ? '#ff3b6b' : '#ff4b4b';
    ctx.strokeStyle = aura;
    ctx.lineWidth = boss ? 3 : 2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.ellipse(cx, py + T * 0.86 + ly, T * 0.4 * scale, T * 0.15 * scale, 0, 0, 6.3); ctx.stroke();
    ctx.globalAlpha = 1;
    if (e.mon.ascension > 0) { ctx.strokeStyle = `hsla(${(now / 8) % 360},90%,70%,.8)`; ctx.beginPath(); ctx.ellipse(cx, py + T * 0.86 + ly, T * 0.46, T * 0.18, 0, 0, 6.3); ctx.stroke(); }
    // Sprite
    const im = this.img(Mon.spriteUrl(e.mon.speciesId, false, e.mon.isShiny));
    const size = T * 1.7 * scale;
    ctx.save();
    if (now - e.hitT < 260 && Math.floor((now - e.hitT) / 65) % 2 === 0) ctx.globalAlpha = 0.35;
    if (e.petrified > 0) ctx.filter = 'grayscale(1) brightness(.8)';
    ctx.translate(cx, py + T * 0.9 + bob + ly);
    if (e.dir[0] > 0) ctx.scale(-1, 1);
    if (im.complete && im.naturalWidth) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, -size / 2, -size * 0.92, size, size);
    } else {
      ctx.fillStyle = DATA.TYPES[Mon.sp(e.mon).types[0]].color;
      ctx.beginPath(); ctx.arc(0, -T * 0.4, T * 0.3, 0, 6.3); ctx.fill();
    }
    ctx.restore();
    // Barra de PS
    const bw = T * 0.8 * (boss ? 1.4 : 1), bx = cx - bw / 2, by = py + T * 0.9 - size * 0.8;
    const p = clamp(e.mon.hp / e.mon.stats.hp, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,.7)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = this.friendly(e) ? (p > 0.5 ? '#4fd88a' : p > 0.2 ? '#f8d030' : '#f05050') : '#ff5a5a';
    ctx.fillRect(bx, by, bw * p, 4);
    if (e.kind === 'ally') { ctx.fillStyle = '#4fd8a8'; ctx.font = `${Math.round(T * 0.28)}px sans-serif`; ctx.fillText('🤝', bx - 6, by + 2); }
    // Estado
    const st = e.mon.status ? DATA.STATUS[e.mon.status].short : (e.conf > 0 ? '???' : '');
    if (st) {
      ctx.font = `${Math.round(T * 0.3)}px VT323, monospace`;
      ctx.fillStyle = e.mon.status ? DATA.STATUS[e.mon.status].color : '#f8a0ff';
      ctx.fillText(st, cx + bw / 2 + 2, by - 6);
    }
    if (boss && e.shield > 0) {
      ctx.strokeStyle = 'rgba(140,210,255,.8)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, py + T * 0.3, T * 0.95, 0, 6.3); ctx.stroke();
    }
  },

  drawMinimap(ctx, Wc, now) {
    const run = this.run;
    const s = 3;
    const mw = run.W * s, mh = run.H * s;
    const x0 = Wc - mw - 6, y0 = 6;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(x0 - 2, y0 - 2, mw + 4, mh + 4);
    ctx.fillStyle = 'rgba(150,200,255,.55)';
    for (let y = 0; y < run.H; y++) for (let x = 0; x < run.W; x++) {
      const i = this.idx(x, y);
      if (run.tiles[i] && run.explored[i]) ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
    }
    if (run.stairs && run.explored[this.idx(run.stairs.x, run.stairs.y)]) { ctx.fillStyle = '#ffe066'; ctx.fillRect(x0 + run.stairs.x * s - 1, y0 + run.stairs.y * s - 1, s + 2, s + 2); }
    for (const e of run.enemies) if (this.seen(e.x, e.y) || run.radar) { ctx.fillStyle = '#ff4b4b'; ctx.fillRect(x0 + e.x * s, y0 + e.y * s, s, s); }
    for (const a of run.allies) { ctx.fillStyle = '#4fd8a8'; ctx.fillRect(x0 + a.x * s, y0 + a.y * s, s, s); }
    ctx.fillStyle = Math.floor(now / 300) % 2 ? '#ffffff' : '#ffe066';
    ctx.fillRect(x0 + run.leader.x * s - 1, y0 + run.leader.y * s - 1, s + 2, s + 2);
    ctx.globalAlpha = 1;
  },

  /* ---------- Menús dentro de la mazmorra ---------- */
  async openBag() {
    const run = this.run;
    if (!run || this.busy) return;
    Sfx.menu();
    const ids = Object.keys(run.bag).filter((id) => run.bag[id] > 0);
    const loot = Object.entries(run.loot.items);
    const res = await Modal.open({
      title: `🎒 BOLSA DE MAZMORRA <span class="num">${this.bagCount()}/${DC().bagMax}</span>`,
      html: (ids.length
        ? '<div class="item-list">' + ids.map((id) => {
          const d = DGI()[id];
          return `<button type="button" class="item-row" data-id="${id}"><span class="item-ico noimg"><i>${d.icon}</i></span>` +
            `<span class="ir-main"><b>${esc(d.name)}</b><small>${esc(d.desc)}</small></span><span class="ir-count num">x${run.bag[id]}</span></button>`;
        }).join('') + '</div>'
        : '<p class="empty-note">La Bolsa está vacía. Recoge objetos del suelo.</p>') +
        `<p class="md-note num">Botín de la expedición: ${money(run.loot.money)}${loot.length ? ' · ' + loot.map(([id, n]) => `${DATA.ITEMS[id].icon} ${esc(DATA.ITEMS[id].name)} x${n}`).join(' · ') : ''}</p>`,
      buttons: [{ label: 'Cerrar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => { $$('.item-row[data-id]', box).forEach((b) => b.addEventListener('click', () => close(b.dataset.id))); }
    });
    if (res) await this.act({ type: 'item', id: res });
  },

  async openSwitch() {
    const run = this.run;
    if (!run || this.busy) return;
    Sfx.menu();
    const party = State.save.party;
    const idx = await Modal.open({
      title: '🔄 CAMBIAR DE LÍDER',
      html: '<p class="bag-hint">Elige quién toma el mando. Gasta 1 turno.</p><div class="mon-list">' +
        party.map((m, i) => Menus.monRow(m, i, { active: i === run.leaderIdx, disabled: i === run.leaderIdx || m.hp <= 0, tag: i === run.leaderIdx ? 'LÍDER' : (m.hp <= 0 ? 'DEB.' : '') })).join('') + '</div>' +
        (run.allies.length ? '<h3 class="sec-title">ALIADOS RECLUTADOS</h3><div class="mon-list">' + run.allies.map((a, i) => Menus.monRow(a.mon, 100 + i, { disabled: true, tag: '🤝' })).join('') + '</div>' : ''),
      buttons: [{ label: 'Cancelar', value: null, cls: 'ghost' }],
      onOpen: (box, close) => { $$('.mon-row:not([disabled])', box).forEach((b) => b.addEventListener('click', () => close(+b.dataset.i))); }
    });
    if (idx !== null && idx !== undefined) await this.act({ type: 'switch', i: idx });
  },

  async openMenu() {
    const run = this.run;
    if (!run || this.busy) return;
    Sfx.menu();
    const mut = DC().mutators[run.mutator];
    const res = await Modal.open({
      title: `🗝 ${esc(run.R.name.toUpperCase())}`,
      html: `<ul class="gym-rules num"><li>📍 ${esc(DATA.REGIONS[run.R.region].name)} · ${esc(run.T.name)} · Piso ${run.floor}/${run.T.floors}</li>` +
        `<li>${mut.icon} ${esc(mut.name)}: ${esc(mut.desc)}</li>` +
        `<li>🤝 Aliados: ${run.allies.length ? run.allies.map((a) => esc(Mon.name(a.mon))).join(', ') : 'ninguno'}</li>` +
        `<li>🎖 Reclutar: ${this.recruitChance({ kind: 'enemy', mon: { speciesId: run.species[0] } }).toFixed(0)}% · Jefe ${this.recruitChance({ kind: 'boss', mon: { speciesId: run.bossKey } }).toFixed(0)}%</li>` +
        '<li>🎮 Cruceta o toca el mapa para moverte (caminar hacia un rival = ataque básico, hacia un aliado = intercambiar sitio).</li>' +
        '<li>👊 cuerpo a cuerpo · ➶ proyectil (4 casillas) · ✺ área · ✚ estado</li></ul>',
      buttons: [{ label: 'Seguir explorando', value: null, cls: 'primary' }, { label: '🏳 Abandonar la expedición', value: 'quit', cls: 'ghost' }]
    });
    if (res === 'quit') {
      const ok = await Modal.confirm('🏳 ¿ABANDONAR?', '<p>Perderás la entrada, el botín de la expedición y los Pokémon reclutados.</p>', 'Abandonar', 'Seguir');
      if (ok) await this.finish('lose');
    }
  }
});
