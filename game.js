/* Novahive — original game. All code, art and sound are generated procedurally. */
(() => {
  'use strict';

  // ---------- Platform adapter (CrazyGames SDK v3 only on crazygames domains) ----------
  const Platform = {
    sdk: null, ready: false, adPlaying: false, loaded: false, sdkMute: false,
    init() {
      if (!/crazygames/.test(location.hostname)) return;
      const s = document.createElement('script');
      s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      s.onload = async () => {
        try {
          await window.CrazyGames.SDK.init(); this.sdk = window.CrazyGames.SDK; this.ready = true;
          if (this.loaded) { try { this.sdk.game.loadingStop(); } catch (e) {} }
          try {
            const st = this.sdk.game.settings; this.sdkMute = !!(st && st.muteAudio); Sound.apply();
            this.sdk.game.addSettingsChangeListener((ns) => { this.sdkMute = !!(ns && ns.muteAudio); Sound.apply(); });
          } catch (e) {}
        } catch (e) { /* offline */ }
      };
      document.head.appendChild(s);
    },
    loadingStop() { this.loaded = true; try { this.ready && this.sdk.game.loadingStop(); } catch (e) {} },
    gameplayStart() { try { this.ready && this.sdk.game.gameplayStart(); } catch (e) {} },
    gameplayStop() { try { this.ready && this.sdk.game.gameplayStop(); } catch (e) {} },
    happytime() { try { this.ready && this.sdk.game.happytime(); } catch (e) {} },
    midgameAd(done) {
      if (!this.ready) return done();
      let fin = false, started = false;
      const end = () => { if (fin) return; fin = true; this.adPlaying = false; Sound.setAdMute(false); done(); };
      setTimeout(() => { if (!started) end(); }, 4000);
      try {
        this.sdk.ad.requestAd('midgame', {
          adStarted: () => { started = true; this.adPlaying = true; Sound.setAdMute(true); },
          adFinished: end, adError: end
        });
      } catch (e) { end(); }
    }
  };
  Platform.init();
  // ---------- Ads: every reward point in one config (shared module games/_shared/ads.js) ----------
  const Ads = window.Ads || { rewarded: () => Promise.resolve(false), interstitial: () => Promise.resolve(), canShow: () => false, cooldownLeft: () => 0, configure() {}, busy: false };
  Ads.configure({
    noAdsFirstSec: 120, interstitialGapSec: 200,
    placements: {
      dust_x2:    { on: true, dailyLimit: 20 },                     // double the stardust after a win
      head_start: { on: true, cooldownSec: 180, dailyLimit: 10 },   // +30 ships at home in the first seconds
      reinforce:  { on: true, cooldownSec: 240, dailyLimit: 10 },   // +25 ships on every planet when you are losing (once per level)
      free_dust:  { on: true, cooldownSec: 300, dailyLimit: 12 },   // upgrades screen: +30 stardust
      daily_x2:   { on: true, dailyLimit: 1 },                      // double the daily gift
      try_swarm:  { on: true, cooldownSec: 180, dailyLimit: 10 },   // play one level with a locked swarm
      between_levels: { on: true }                                  // interstitial only on NEXT / RETRY
    }
  });
  Ads.onPause = () => { Platform.adPlaying = true; Sound.setAdMute(true); };
  Ads.onResume = () => { Platform.adPlaying = false; Sound.setAdMute(false); };
  Ads.onMessage = (m) => note(m);
  let msg = null; function note(t) { msg = { t, life: 2.4 }; }

  const store = {
    get(k, d) { try { const v = localStorage.getItem('novaswarm_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('novaswarm_' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- Sound ----------
  const Sound = {
    ctx: null, master: null, muted: store.get('muted', false), adMuted: false, lastBlip: 0,
    ensure() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.apply();
    },
    apply() { if (this.master) this.master.gain.value = (this.muted || this.adMuted || Platform.sdkMute) ? 0 : 0.45; },
    setAdMute(m) { this.adMuted = m; this.apply(); },
    toggle() { this.muted = !this.muted; store.set('muted', this.muted); this.apply(); },
    cycle() { if (!this.muted && this.musicOn) { this.musicOn = false; note('Music off'); } else if (!this.muted) { this.toggle(); note('Sound off'); } else { this.toggle(); this.musicOn = true; note('Sound + music on'); } store.set('music', this.musicOn); },
    musicOn: store.get('music', true), mNext: 0, mStep: 0,
    pad(f, t0, d, type, v) { const o = this.ctx.createOscillator(), gn = this.ctx.createGain(); o.type = type; o.frequency.value = f; gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(v, t0 + d * 0.3); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(gn); gn.connect(this.master); o.start(t0); o.stop(t0 + d + 0.02); },
    music(mode) { // dreamy space arpeggio with soft pads
      if (!this.ctx || !this.musicOn || !mode || this.ctx.state !== 'running') { this.mNext = 0; return; }
      const now = this.ctx.currentTime, spb = mode === 'play' ? 0.2 : 0.28;
      if (this.mNext < now) this.mNext = now + 0.05;
      const CH = [[220, 277, 330, 440], [196, 247, 294, 392], [175, 220, 262, 349], [196, 247, 330, 392]];
      while (this.mNext < now + 0.3) {
        const st = this.mStep % 32, bar = Math.floor(this.mStep / 8) % 4, ch = CH[bar];
        this.pad(ch[[0, 1, 2, 3, 2, 1, 3, 2][st % 8]] * 2, this.mNext, spb * 1.6, 'sine', 0.035);
        if (st % 8 === 0) { this.pad(ch[0] / 2, this.mNext, spb * 8, 'triangle', 0.06); this.pad(ch[2], this.mNext, spb * 8, 'sine', 0.025); }
        this.mNext += spb; this.mStep++;
      }
    },
    tone(f, d, type = 'sine', v = 0.25, slide = 0, delay = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.03);
    },
    noise(d, v = 0.15, f = 1200) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, n = Math.floor(this.ctx.sampleRate * d), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = this.ctx.createBufferSource(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = f; g.gain.value = v;
      s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t);
    },
    send() { this.noise(0.25, 0.12, 900); this.tone(320, 0.18, 'triangle', 0.12, 260); },
    select() { this.tone(660, 0.07, 'sine', 0.12); },
    capture(mine) { if (mine) { this.tone(523, 0.12, 'triangle', 0.2); this.tone(784, 0.18, 'triangle', 0.2, 0, 0.08); } else { this.tone(300, 0.25, 'sawtooth', 0.08, -120); } },
    pop() { const now = performance.now(); if (now - this.lastBlip < 45) return; this.lastBlip = now; this.tone(900 + Math.random() * 500, 0.04, 'sine', 0.035); },
    win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.2, 0, i * 0.11)); },
    lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.32, 'sawtooth', 0.09, -20, i * 0.16)); },
    click() { this.tone(520, 0.05, 'square', 0.06); }
  };

  // ---------- Canvas ----------
  const cv = document.getElementById('c'), g = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, CX = 0, CY = 0, R = 300, UI = 1;
  let bg = null, bgGal = 0;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    UI = Math.max(0.75, Math.min(1.3, Math.min(W, H) / 600));
    const top = 56 * UI, bottom = 74 * UI;
    CX = W / 2; CY = top + (H - top - bottom) / 2;
    R = Math.min(W * 0.47, (H - top - bottom) * 0.5);
    buildBg();
    if (level) layoutPlanets(0);
  }
  function buildBg() {
    bg = document.createElement('canvas'); bg.width = Math.max(1, Math.round(W * DPR)); bg.height = Math.max(1, Math.round(H * DPR));
    const b = bg.getContext('2d'); b.setTransform(DPR, 0, 0, DPR, 0, 0);
    const gr = b.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    gr.addColorStop(0, '#0d1433'); gr.addColorStop(1, '#03050e'); b.fillStyle = gr; b.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 3; i++) {
      const x = rnd() * W, y = rnd() * H, r = (0.3 + rnd() * 0.4) * Math.max(W, H);
      const ng = b.createRadialGradient(x, y, 0, x, y, r);
      const hue = GAL[bgGal || 0].hues[i];
      ng.addColorStop(0, `hsla(${hue},70%,40%,0.10)`); ng.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = ng; b.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < (W * H) / 2200; i++) {
      const a = rnd(); b.fillStyle = `rgba(255,255,255,${0.15 + a * 0.6})`;
      const s = a > 0.97 ? 1.6 : 0.9; b.fillRect(rnd() * W, rnd() * H, s, s);
    }
  }
  window.addEventListener('resize', resize);

  // ---------- Game data ----------
  const COLORS = ['#9aa3b8', '#3fd0ff', '#ff5470', '#ffb43a', '#b77bff'];   // 0 neutral, 1 player, 2-4 AI
  const RGB = [[154, 163, 184], [63, 208, 255], [255, 84, 112], [255, 180, 58], [183, 123, 255]];
  const NAMES = ['', 'You', 'Crimson', 'Amber', 'Violet'];
  const MAXU = 4000;
  const ux = new Float32Array(MAXU), uy = new Float32Array(MAXU), uvx = new Float32Array(MAXU), uvy = new Float32Array(MAXU);
  const uo = new Int8Array(MAXU), ut = new Int16Array(MAXU), udead = new Uint8Array(MAXU);
  let un = 0;

  let level = 0, planets = [], hazard = null, time = 0, state = 'menu', selected = new Set(), pct = 0.5;
  let unlocked = store.get('unlocked', 1), stars = store.get('stars', {});
  // ---------- Stardust + permanent upgrades ----------
  const meta = Object.assign({ dust: 0, up: {}, daily: { day: '', claimed: false, doubled: false } }, store.get('meta', {}));
  const saveMeta = () => store.set('meta', meta);
  if (!meta.sp) meta.sp = { nova: 1 }; if (!meta.sel) meta.sel = 'nova';
  const todayStr = () => new Date().toISOString().slice(0, 10);
  if (meta.daily.day !== todayStr()) meta.daily = { day: todayStr(), claimed: false, doubled: false };
  const DAILY_DUST = 40;
  const UPG = [
    { id: 'grow',  name: 'Hive Growth',   d: 'Your planets grow ships {v} faster', v: (l) => '+' + 6 * l + '%', max: 10, base: 25 },
    { id: 'eng',   name: 'Swift Wings',   d: 'Your ships fly {v} faster', v: (l) => '+' + 5 * l + '%', max: 5, base: 35 },
    { id: 'home',  name: 'Home Fleet',    d: 'Start with {v} extra ships', v: (l) => '+' + 5 * l, max: 10, base: 20 },
    { id: 'shell', name: 'Shell Armor',   d: 'Your planets block {v} of attackers', v: (l) => 4 * l + '%', max: 5, base: 45 },
    { id: 'big',   name: 'Big Nests',     d: 'Your planets hold {v} more ships', v: (l) => '+' + 10 * l + '%', max: 5, base: 30 }
  ];
  // ---------- 20 hive species (player colour + emblem + small perk) ----------
  // perk: grow / eng / home / shell / big  (same as upgrades, stacked on top)
  const SPECIES = [
    { id: 'nova',   name: 'Nova Bees',     col: '#3fd0ff', em: 'bee',    perk: 'grow',  pv: 3,  price: 0 },
    { id: 'mint',   name: 'Mint Moths',    col: '#5ff0b0', em: 'leaf',   perk: 'home',  pv: 4,  price: 60 },
    { id: 'sky',    name: 'Sky Sparks',    col: '#8ab8ff', em: 'spark',  perk: 'eng',   pv: 4,  price: 90 },
    { id: 'frost',  name: 'Frost Fireflies', col: '#c8f4ff', em: 'flake', perk: 'shell', pv: 3, price: 120 },
    { id: 'lime',   name: 'Lime Locusts',  col: '#b4f04a', em: 'leaf',   perk: 'grow',  pv: 6,  price: 160 },
    { id: 'teal',   name: 'Teal Tadpoles', col: '#2ac8b4', em: 'drop',   perk: 'big',   pv: 8,  price: 200 },
    { id: 'aqua',   name: 'Aqua Ants',     col: '#4ae0e0', em: 'dot3',   perk: 'home',  pv: 8,  price: 250 },
    { id: 'azure',  name: 'Azure Wasps',   col: '#4a8cff', em: 'bolt',   perk: 'eng',   pv: 8,  price: 320 },
    { id: 'pearl',  name: 'Pearl Puffs',   col: '#eef4ff', em: 'moon',   perk: 'shell', pv: 5,  price: 400 },
    { id: 'jade',   name: 'Jade Gliders',  col: '#3ad070', em: 'wing',   perk: 'grow',  pv: 9,  price: 500 },
    { id: 'ocean',  name: 'Ocean Orbs',    col: '#2a9aff', em: 'ring',   perk: 'big',   pv: 14, price: 620 },
    { id: 'spring', name: 'Spring Sprites', col: '#9aff8a', em: 'star',  perk: 'home',  pv: 12, price: 760 },
    { id: 'glacier',name: 'Glacier Gnats', col: '#a8e8ff', em: 'flake',  perk: 'shell', pv: 7,  price: 920 },
    { id: 'lagoon', name: 'Lagoon Larks',  col: '#40e8c8', em: 'wing',   perk: 'eng',   pv: 12, price: 1100 },
    { id: 'neon',   name: 'Neon Nibblers', col: '#6aff6a', em: 'spark',  perk: 'grow',  pv: 12, price: 1350 },
    { id: 'cloud',  name: 'Cloud Crickets', col: '#dce8ff', em: 'cloud', perk: 'big',   pv: 20, price: 1600 },
    // star club: unlocked by total stars
    { id: 'comet',  name: 'Comet Kids',    col: '#7ad8ff', em: 'comet',  perk: 'eng',   pv: 15, stars: 60 },
    { id: 'aurora', name: 'Aurora Swarm',  col: '#5affd0', em: 'star',   perk: 'grow',  pv: 15, stars: 120 },
    { id: 'galaxy', name: 'Galaxy Guard',  col: '#9ac8ff', em: 'ring',   perk: 'shell', pv: 10, stars: 200 },
    { id: 'royal',  name: 'Royal Hive',    col: '#b0f0ff', em: 'crown',  perk: 'home',  pv: 20, stars: 280 }
  ];
  const SP_MAX = 5, spLv = (id) => (meta.sp && meta.sp[id]) || 0, spById = (id) => SPECIES.find(q => q.id === id) || SPECIES[0];
  const spPerkTxt = { grow: (v) => '+' + v + '% ship growth', eng: (v) => '+' + v + '% ship speed', home: (v) => '+' + v + ' ships at start', shell: (v) => v + '% attackers blocked', big: (v) => '+' + v + '% planet room' };
  const spVal = (q, lv) => Math.round(q.pv * (1 + 0.25 * (Math.max(1, lv) - 1)));
  const spCost = (q, lv) => Math.round((40 + (q.price || q.stars * 6) * 0.5) * Math.pow(1.8, lv - 1) / 5) * 5;
  let trySp = null, activeSp = 'nova';
  const starTotal = () => Object.values(stars).reduce((a, b) => a + b, 0);
  function spBonus(kind) { const q = spById(activeSp); return q.perk === kind ? spVal(q, Math.max(1, spLv(q.id))) : 0; }
  function applySpecies() { const q = spById(activeSp); COLORS[1] = q.col; const n = parseInt(q.col.slice(1), 16); RGB[1] = [n >> 16, (n >> 8) & 255, n & 255]; }
  const upLv = (id) => meta.up[id] || 0;
  const upCost = (u) => Math.round(u.base * Math.pow(1.55, upLv(u.id)) / 5) * 5;
  const upAny = () => UPG.some(u => upLv(u.id) < u.max && meta.dust >= upCost(u));
  let aiState = [], endTimer = 0, result = null, totalPlayed = 0, flashes = [], hintT = 0, sendsMade = 0;
  const NLEVELS = 101;
  const GAL = [
    { name: 'Milky Lane', from: 1, to: 15, hues: [220, 280, 190], rule: '' },
    { name: 'Ruby Nebula', from: 16, to: 30, hues: [340, 10, 300], rule: 'Pink nebula ring slows every ship' },
    { name: 'Comet Belt', from: 31, to: 48, hues: [190, 160, 210], rule: 'Comets fly through: they pop ships on the way' },
    { name: 'Twin Suns', from: 49, to: 66, hues: [40, 20, 60], rule: 'Planets orbit much faster' },
    { name: 'Dark Void', from: 67, to: 84, hues: [270, 250, 290], rule: 'A black hole in every system' },
    { name: 'Crystal Core', from: 85, to: 101, hues: [170, 200, 140], rule: 'Crystal planets: well guarded, but grow fast' }
  ];
  const galOf = (n) => Math.max(0, GAL.findIndex(q => n >= q.from && n <= q.to));
  let galView = 0, comet = null, cometT = 8;

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  function levelSpec(n) {
    const ai = n <= 5 ? 1 : n <= 16 ? 2 : 3, gal = galOf(n);
    const np = Math.min(20, 7 + Math.floor(Math.min(n, 40) * 0.45) + (ai - 1) + Math.floor(Math.max(0, n - 40) / 30));
    const moving = n >= 3;
    const hole = (n >= 8 && n % 4 === 0) || gal === 4;
    const diff = Math.min(1, (n - 1) / 30);           // 0 .. 1
    const boost = n > 31 ? (n - 31) / 70 : 0;          // AIs grow stronger after level 31
    return { ai, np, moving, hole, diff, boost, gal, boss: n % 10 === 0, seed: 1000 + n * 7919 };
  }

  function makeLevel(n) {
    const sp = levelSpec(n), r = rng(sp.seed);
    planets = []; un = 0; selected.clear(); flashes = []; time = 0; result = null; endTimer = 0; sendsMade = 0;
    hazard = sp.hole ? { kind: 'hole', r: 0.07 } : { kind: 'sun', r: 0.075 };
    const players = 1 + sp.ai;
    // home planets: same orbit, evenly spaced
    const homeOrbit = 0.72 + r() * 0.12, base = r() * Math.PI * 2;
    for (let i = 0; i < players; i++) {
      const a = base + (i / players) * Math.PI * 2;
      planets.push({ orbit: homeOrbit, ang: a, size: 1.15, owner: i + 1, g: 20, home: true });
    }
    // neutrals: try to keep them apart
    let tries = 0;
    while (planets.length < sp.np && tries < 600) {
      tries++;
      const orbit = 0.25 + r() * 0.72, ang = r() * Math.PI * 2, size = 0.55 + r() * 0.8;
      const px = Math.cos(ang) * orbit, py = Math.sin(ang) * orbit;
      let ok = true;
      for (const p of planets) {
        const qx = Math.cos(p.ang) * p.orbit, qy = Math.sin(p.ang) * p.orbit;
        if (Math.hypot(px - qx, py - qy) < 0.075 * (size + p.size) + 0.06) { ok = false; break; }
      }
      if (!ok) continue;
      const gar = Math.round((4 + size * 14) * (0.6 + r() * 0.8) * (1 + sp.diff * 0.5));
      planets.push({ orbit, ang, size, owner: 0, g: gar, home: false });
    }
    for (const p of planets) {
      p.w = sp.moving ? (0.05 + r() * 0.03) / Math.pow(p.orbit, 1.5) * (r() < 0.5 ? 1 : 1) : 0;   // same direction, Kepler-ish
      p.cap = Math.round(40 + p.size * 60); p.acc = 0; p.flash = 0; p.wob = r() * 6;
    }
    if (sp.gal === 3) for (const p of planets) p.w *= 1.6;
    // special planets (from level 11): factory / fortress / cannon / beacon
    if (n >= 11) { const kinds = ['factory'].concat(n >= 21 ? ['fortress'] : [], n >= 31 ? ['cannon'] : [], n >= 41 ? ['beacon'] : []), ch = 0.18 + Math.min(0.22, n / 450);
      for (const p of planets) if (!p.home && r() < ch) p.type = kinds[Math.floor(r() * kinds.length)]; }
    if (sp.gal === 5) for (const p of planets) if (!p.owner) { p.g = Math.round(p.g * 1.5); p.size = Math.min(1.6, p.size + 0.2); p.crystal = true; }
    if (sp.boss) for (const p of planets) if (p.home && p.owner >= 2 && (n === NLEVELS || p.owner === 2)) { p.queen = true; p.size = 1.9; p.g = 60 + n; p.cap = Math.round(p.cap * 2.2); }
    if (sp.boost) for (const p of planets) if (p.home && p.owner >= 2) p.g += Math.round(20 * sp.boost);
    comet = null; cometT = 8; if (bgGal !== sp.gal) { bgGal = sp.gal; buildBg(); }
    aiState = [];
    for (let i = 0; i < sp.ai; i++) aiState.push({ owner: i + 2, t: 2.5 + i * 0.7 + r(), });
    layoutPlanets(0);
    hintT = n === 1 ? 0 : -1;
  }

  function layoutPlanets(dt) {
    for (let i = 0; i < planets.length; i++) {
      const p = planets[i];
      p.ang += p.w * dt;
      p.x = CX + Math.cos(p.ang) * p.orbit * R; p.y = CY + Math.sin(p.ang) * p.orbit * R;
      p.r = (12 + p.size * 16) * Math.max(0.7, R / 330);
    }
  }

  // ---------- Units ----------
  function spawn(owner, from, to, count) {
    const p = planets[from], q = planets[to];
    const sp = speed() * (p.type === 'beacon' ? 1.6 : 1) * (owner === 1 ? 1 + 0.05 * upLv('eng') + spBonus('eng') / 100 : 1);
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    for (let k = 0; k < count && un < MAXU; k++) {
      const a = Math.random() * Math.PI * 2, rr = p.r * (0.6 + Math.random() * 0.6);
      ux[un] = p.x + Math.cos(a) * rr; uy[un] = p.y + Math.sin(a) * rr;
      const j = 0.35;
      uvx[un] = (dx / d + (Math.random() - 0.5) * j) * sp * (0.4 + Math.random() * 0.3);
      uvy[un] = (dy / d + (Math.random() - 0.5) * j) * sp * (0.4 + Math.random() * 0.3);
      uo[un] = owner; ut[un] = to; udead[un] = 0; un++;
    }
  }
  function speed() { return R * 0.21; }

  function send(owner, from, to, frac) {
    const p = planets[from];
    if (p.owner !== owner || from === to) return 0;
    const n = Math.floor(p.g * frac);
    if (n < 1) return 0;
    const room = MAXU - un; const m = Math.min(n, room);
    p.g -= m; spawn(owner, from, to, m);
    return m;
  }

  // spatial grid for collisions
  const CELL = 9;
  let gw = 0, gh = 0, ghead = null; const gnext = new Int32Array(MAXU);
  function collide() {
    const nw = Math.ceil(W / CELL) + 2, nh = Math.ceil(H / CELL) + 2;
    if (nw !== gw || nh !== gh || !ghead) { gw = nw; gh = nh; ghead = new Int32Array(gw * gh); }
    ghead.fill(-1);
    for (let i = 0; i < un; i++) {
      let cx = (ux[i] / CELL + 1) | 0, cy = (uy[i] / CELL + 1) | 0;
      if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1; if (cy < 0) cy = 0; else if (cy >= gh) cy = gh - 1;
      const c = cy * gw + cx; gnext[i] = ghead[c]; ghead[c] = i;
    }
    const R2 = 5.5 * 5.5;
    let kills = 0;
    for (let i = 0; i < un; i++) {
      if (udead[i]) continue;
      const cx = (ux[i] / CELL + 1) | 0, cy = (uy[i] / CELL + 1) | 0, o = uo[i];
      outer:
      for (let yy = cy - 1; yy <= cy + 1; yy++) {
        if (yy < 0 || yy >= gh) continue;
        for (let xx = cx - 1; xx <= cx + 1; xx++) {
          if (xx < 0 || xx >= gw) continue;
          for (let j = ghead[yy * gw + xx]; j !== -1; j = gnext[j]) {
            if (j === i || udead[j] || uo[j] === o) continue;
            const dx = ux[j] - ux[i], dy = uy[j] - uy[i];
            if (dx * dx + dy * dy < R2) { udead[i] = 1; udead[j] = 1; kills++; if (kills < 40) spark(ux[i], uy[i], o, uo[j]); break outer; }
          }
        }
      }
    }
    if (kills) Sound.pop();
  }
  const sparks = [];
  function spark(x, y, a, b) { if (sparks.length < 300) sparks.push({ x, y, t: 0, c: a, d: b }); }

  function compact() {
    let j = 0;
    for (let i = 0; i < un; i++) {
      if (udead[i]) continue;
      if (i !== j) { ux[j] = ux[i]; uy[j] = uy[i]; uvx[j] = uvx[i]; uvy[j] = uvy[i]; uo[j] = uo[i]; ut[j] = ut[i]; udead[j] = 0; }
      j++;
    }
    un = j;
  }

  function stepComet(dt) {
    if (!comet) { cometT -= dt; if (cometT <= 0) { cometT = 10 + Math.random() * 5; const a = Math.random() * Math.PI * 2, d = Math.max(W, H) * 0.7; comet = { x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, vx: -Math.cos(a + 0.3) * R * 0.55, vy: -Math.sin(a + 0.3) * R * 0.55, life: 7 }; } return; }
    comet.x += comet.vx * dt; comet.y += comet.vy * dt; comet.life -= dt; if (comet.life <= 0) { comet = null; return; }
    const rr = 20 * UI;
    for (let i = 0; i < un; i++) if (!udead[i] && Math.abs(ux[i] - comet.x) < rr && Math.abs(uy[i] - comet.y) < rr) { udead[i] = 1; spark(ux[i], uy[i], uo[i], 0); }
  }
  function updateUnits(dt) {
    const sp = speed(), steer = Math.min(1, dt * 3.2), hz = hazard, nebula = levelSpec(level).gal === 1;
    const hr = hz.r * R;
    for (let i = 0; i < un; i++) {
      const q = planets[ut[i]];
      let dx = q.x - ux[i], dy = q.y - uy[i];
      const d = Math.hypot(dx, dy) || 1;
      if (d < q.r * 0.9) { arrive(i, q); continue; }
      let tx = dx / d * sp, ty = dy / d * sp;
      if (nebula) { const od = Math.hypot(ux[i] - CX, uy[i] - CY) / R; if (od > 0.38 && od < 0.58) { tx *= 0.55; ty *= 0.55; } }
      // steer around the central star / pulled by black hole
      const sx = CX - ux[i], sy = CY - uy[i], sd = Math.hypot(sx, sy) || 1;
      if (hz.kind === 'sun') {
        if (sd < hr * 2.2) { const push = (hr * 2.2 - sd) / (hr * 2.2) * sp * 2.2; tx -= sx / sd * push; ty -= sy / sd * push; }
      } else {
        if (sd < hr * 0.55) { udead[i] = 1; continue; }
        const pull = Math.min(sp * 2.5, sp * 0.9 * (hr * 4) / sd) * (sd < R * 0.55 ? 1 : 0.25);
        uvx[i] += sx / sd * pull * dt * 2.2; uvy[i] += sy / sd * pull * dt * 2.2;
      }
      uvx[i] += (tx - uvx[i]) * steer; uvy[i] += (ty - uvy[i]) * steer;
      ux[i] += uvx[i] * dt; uy[i] += uvy[i] * dt;
    }
  }

  function arrive(i, q) {
    udead[i] = 1;
    const o = uo[i];
    if (q.owner === o) { q.g += 1; return; }
    if (q.type === 'fortress' && Math.random() < 0.45) { q.flash = 0.08; return; }
    if (q.owner === 1 && Math.random() < 0.04 * upLv('shell') + spBonus('shell') / 100) { q.flash = 0.1; return; }
    q.g -= 1; q.flash = 0.15;
    if (q.g < 0) {
      const prev = q.owner;
      q.owner = o; q.g = -q.g; q.flash = 0.6;
      if (selected.has(planets.indexOf(q)) && o !== 1) selected.delete(planets.indexOf(q));
      flashes.push({ x: q.x, y: q.y, r: q.r, t: 0, c: o });
      if (o === 1 || prev === 1) Sound.capture(o === 1);
    }
  }

  // ---------- AI ----------
  function aiTick(ai, sp) {
    const me = ai.owner;
    const incoming = new Float32Array(planets.length * 5);
    for (let i = 0; i < un; i++) incoming[ut[i] * 5 + uo[i]] += 1;
    const mine = [], others = [];
    planets.forEach((p, i) => (p.owner === me ? mine : others).push(i));
    if (!mine.length) return;
    // defend threatened planets
    for (const i of mine) {
      const p = planets[i]; let threat = 0;
      for (let o = 1; o < 5; o++) if (o !== me) threat += incoming[i * 5 + o];
      const def = p.g + incoming[i * 5 + me];
      if (threat > def + 2 && sp.diff > 0.15) {
        let best = -1, bd = 1e9;
        for (const j of mine) if (j !== i && planets[j].g > 10) { const d = dist(planets[j], p); if (d < bd) { bd = d; best = j; } }
        if (best >= 0) { send(me, best, i, 0.6); return; }
      }
    }
    // attack / expand
    let total = 0; for (const i of mine) total += planets[i].g;
    let bestT = -1, bestS = -1e9;
    for (const t of others) {
      const q = planets[t];
      const myInc = incoming[t * 5 + me];
      const def = q.g + (q.owner ? q.cap * 0 + 4 : 0) - myInc;
      let near = 1e9; for (const i of mine) near = Math.min(near, dist(planets[i], q));
      if (q.owner === 1 && time < (1 - sp.diff) * 45) continue;   // early grace period on easy levels
      const value = q.size * (q.owner ? 1.6 : 1.2) + (q.owner === 1 ? 0.4 * sp.diff : 0);
      const score = value / (Math.max(0, def) + 6) / (near / R + 0.35);
      if (score > bestS && def < total * 0.85) { bestS = score; bestT = t; }
    }
    if (bestT < 0) return;
    const q = planets[bestT];
    const need = Math.max(0, q.g - incoming[bestT * 5 + me]) * 1.25 + 4 + (q.owner ? q.size * 3 : 0);
    const srcs = mine.slice().sort((a, b) => dist(planets[a], q) - dist(planets[b], q));
    let sent = 0;
    for (const s of srcs) {
      if (sent >= need) break;
      const p = planets[s]; if (p.g < 6) continue;
      const frac = Math.min(0.85, Math.max(0.45, (need - sent) / p.g));
      sent += send(me, s, bestT, frac);
    }
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  // ---------- Update ----------
  function update(dt) {
    time += dt;
    const sp = levelSpec(level);
    layoutPlanets(dt);
    for (const p of planets) {
      if (p.type === 'cannon' && p.owner) { p.ct = (p.ct || 0) - dt; if (p.ct <= 0) { p.ct = 0.35; let bi = -1, bd = (p.r * 3.2) ** 2; for (let i = 0; i < un; i++) { if (udead[i] || uo[i] === p.owner) continue; const d = (ux[i] - p.x) ** 2 + (uy[i] - p.y) ** 2; if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { udead[bi] = 1; spark(ux[bi], uy[bi], uo[bi], p.owner); p.shot = { x: ux[bi], y: uy[bi], t: 0.15 }; } } if (p.shot) { p.shot.t -= dt; if (p.shot.t <= 0) p.shot = null; } }
      if (p.owner) { const m = (p.type === 'factory' ? 1.6 : 1) * (p.owner === 1 ? 1.05 * (1 + 0.06 * upLv('grow') + spBonus('grow') / 100) : (0.8 + 0.25 * sp.diff) * (1 + 0.5 * (sp.boost || 0)) * (p.queen ? 1.4 : 1)), cap = p.owner === 1 ? p.cap * (1 + 0.1 * upLv('big') + spBonus('big') / 100) : p.cap; if (p.g < cap) p.g = Math.min(cap, p.g + p.size * m * dt); }
      p.flash = Math.max(0, p.flash - dt);
    }
    updateUnits(dt);
    if (sp.gal === 2) stepComet(dt);
    collide();
    compact();
    if (state === 'play') {
      for (const ai of aiState) {
        ai.t -= dt;
        if (ai.t <= 0) { ai.t = (3.2 - sp.diff * 2.2) * (0.8 + Math.random() * 0.4); aiTick(ai, sp); }
      }
      checkEnd();
    }
    for (let i = sparks.length - 1; i >= 0; i--) { sparks[i].t += dt; if (sparks[i].t > 0.35) sparks.splice(i, 1); }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].t += dt; if (flashes[i].t > 0.7) flashes.splice(i, 1); }
    if (hintT >= 0) hintT += dt;
    if (state === 'end') endTimer += dt;
  }

  function alive(o) {
    for (const p of planets) if (p.owner === o) return true;
    for (let i = 0; i < un; i++) if (uo[i] === o) return true;
    return false;
  }
  function checkEnd() {
    if (!alive(1)) return finish(false);
    for (let o = 2; o < 2 + aiState.length; o++) if (alive(o)) return;
    finish(true);
  }
  function finish(win) {
    state = 'end'; endTimer = 0; selected.clear(); Platform.gameplayStop(); totalPlayed++;
    const sp = levelSpec(level), par = 55 + sp.np * 9;
    const st = win ? (time < par ? 3 : time < par * 1.8 ? 2 : 1) : 0;
    trySp = null;
    result = { win, stars: st, time, dust: win ? 10 + level * 2 + st * 5 : 3, doubled: false };
    meta.dust += result.dust; saveMeta();
    if (win) {
      Sound.win(); Platform.happytime();
      stars[level] = Math.max(stars[level] || 0, st); store.set('stars', stars);
      if (level >= unlocked && level < NLEVELS) { unlocked = level + 1; store.set('unlocked', unlocked); }
    } else Sound.lose();
  }

  let headStart = false, reinforced = false;
  function startLevel(n) {
    activeSp = trySp || meta.sel; applySpecies();
    level = n; makeLevel(n); state = 'play'; Platform.gameplayStart(); headStart = false; reinforced = false;
    const home = planets.find(p => p.owner === 1 && p.home); if (home) home.g += 5 * upLv('home') + spBonus('home');
  }
  function goLevel(n) { Ads.interstitial('between_levels').then(() => startLevel(n)); }

  // ---------- Input ----------
  let pointer = { x: 0, y: 0, down: false, drag: false, startPlanet: -1, moved: 0 };
  function planetAt(x, y, pad = 14) {
    let best = -1, bd = 1e9;
    planets.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < p.r + pad * UI && d < bd) { bd = d; best = i; } });
    return best;
  }
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  cv.addEventListener('pointerdown', (e) => {
    Sound.ensure();
    const { x, y } = pos(e);
    pointer.x = x; pointer.y = y; pointer.down = true; pointer.moved = 0; pointer.drag = false;
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    if (uiClick(x, y)) { pointer.down = false; return; }
    if (state !== 'play') return;
    const pi = planetAt(x, y);
    pointer.startPlanet = pi; pointer.swipe = false; pointer.fresh = false;
    if (pi >= 0 && planets[pi].owner === 1) {
      if (!selected.has(pi)) { selected.add(pi); pointer.fresh = true; Sound.select(); }
      pointer.drag = true;
    } else if (pi >= 0 && selected.size) {
      dispatch(pi);
    } else {
      selected.clear(); pointer.drag = true; pointer.swipe = true;   // swipe across own planets to select them
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const { x, y } = pos(e);
    if (pointer.down) pointer.moved += Math.hypot(x - pointer.x, y - pointer.y);
    pointer.x = x; pointer.y = y;
    if (!pointer.down || !pointer.drag || state !== 'play') return;
    const pi = planetAt(x, y, 2);
    if (pi >= 0 && planets[pi].owner === 1 && !selected.has(pi)) { selected.add(pi); Sound.select(); }
  });
  cv.addEventListener('pointerup', (e) => {
    const { x, y } = pos(e);
    if (!pointer.down) return;
    pointer.down = false;
    if (state !== 'play' || !pointer.drag) return;
    pointer.drag = false;
    const pi = planetAt(x, y);
    if (pointer.moved < 12) {          // plain tap on own planet: second tap deselects it
      if (pi >= 0 && pi === pointer.startPlanet && !pointer.fresh) selected.delete(pi);
      return;
    }
    if (pi < 0 || pointer.swipe) return;
    if (planets[pi].owner === 1) {
      if (pi === pointer.startPlanet) return;
      selected.delete(pi);
      if (selected.size) dispatch(pi);
      return;
    }
    dispatch(pi);
  });
  cv.addEventListener('pointercancel', () => { pointer.down = false; pointer.drag = false; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Digit1') pct = 0.25; if (e.code === 'Digit2') pct = 0.5; if (e.code === 'Digit3') pct = 0.75; if (e.code === 'Digit4') pct = 1;
    if (e.code === 'KeyM') Sound.toggle();
    if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') state = 'paused'; else if (state === 'paused') state = 'play'; }
    if (e.code === 'KeyA' && state === 'play') { selected.clear(); planets.forEach((p, i) => p.owner === 1 && selected.add(i)); }
  });

  function dispatch(target) {
    let total = 0;
    for (const s of selected) if (s !== target) total += send(1, s, target, pct);
    if (total > 0) { Sound.send(); sendsMade++; if (hintT >= 0 && sendsMade >= 2) hintT = -1; }
    selected.clear();
  }

  // ---------- UI layout & buttons ----------
  let buttons = [], noHud = false;
  function btn(id, x, y, w, h, label, opts = {}) { buttons.push({ id, x, y, w, h, label, ...opts }); }
  function uiClick(x, y) {
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && !b.disabled) { Sound.click(); onButton(b.id, b); return true; }
    }
    return false;
  }
  function onButton(id, b) {
    if (id === 'mute') Sound.cycle();
    else if (id === 'gfx') { const Lq = ['auto', 'low', 'med', 'high']; window.Space3D.setQ(Lq[(Lq.indexOf(window.Space3D.gfx) + 1) % 4]); }
    else if (id.startsWith('pct')) pct = b.val;
    else if (id === 'play') goLevel(Math.min(unlocked, NLEVELS));
    else if (id === 'levels') { state = 'levels'; galView = galOf(Math.min(unlocked, NLEVELS)); }
    else if (id === 'gprev') galView = Math.max(0, galView - 1);
    else if (id === 'gnext') galView = Math.min(GAL.length - 1, galView + 1);
    else if (id === 'pause') state = 'paused';
    else if (id === 'resume') state = 'play';
    else if (id === 'menu') { if (state === 'play' || state === 'paused') Platform.gameplayStop(); state = 'menu'; makeDemo(); }
    else if (id === 'retry') goLevel(level);
    else if (id === 'next') goLevel(Math.min(level + 1, NLEVELS));
    else if (id.startsWith('lv')) goLevel(b.val);
    else if (id === 'back') { state = 'menu'; }
    else if (id === 'upgrades') { state = 'upgrades'; }
    else if (id === 'species') { state = 'species'; spSel = meta.sel; }
    else if (id.startsWith('spc_')) { spSel = id.slice(4); }
    else if (id === 'spsel') { if (spLv(spSel)) { meta.sel = spSel; saveMeta(); note(spById(spSel).name + ' ready!'); } }
    else if (id === 'spbuy') { const q = spById(spSel); if (spLv(q.id)) return; if (q.stars) { if (starTotal() < q.stars) return; } else { if (meta.dust < q.price) { note('Need more stardust!'); return; } meta.dust -= q.price; } meta.sp[q.id] = 1; meta.sel = q.id; saveMeta(); Platform.happytime(); note(q.name + ' joined your hive!'); }
    else if (id === 'spup') { const q = spById(spSel), lv = spLv(q.id); if (!lv || lv >= SP_MAX) return; const c = spCost(q, lv); if (meta.dust < c) { note('Need more stardust!'); return; } meta.dust -= c; meta.sp[q.id] = lv + 1; saveMeta(); note(q.name + ' ★' + (lv + 1)); }
    else if (id.startsWith('up_')) { const u = UPG.find(q => q.id === id.slice(3)); if (u && upLv(u.id) < u.max) { const c = upCost(u); if (meta.dust < c) { note('Need more stardust: win levels!'); return; } meta.dust -= c; meta.up[u.id] = upLv(u.id) + 1; saveMeta(); Sound.capture && Sound.capture(true); } }
    else if (id === 'daily') { if (!meta.daily.claimed) { meta.daily.claimed = true; meta.dust += DAILY_DUST; saveMeta(); note('+' + DAILY_DUST + ' stardust! Come back tomorrow'); } }
    else if (b && b.placement) {
      const P = b.placement;
      Ads.rewarded(P).then(ok => { if (!ok) return;
        if (P === 'daily_x2') { meta.daily.doubled = true; meta.dust += DAILY_DUST; saveMeta(); note('+' + DAILY_DUST + ' more stardust!'); }
        else if (P === 'free_dust') { meta.dust += 30; saveMeta(); note('+30 stardust!'); }
        else if (P === 'dust_x2' && result && !result.doubled) { result.doubled = true; meta.dust += result.dust; saveMeta(); }
        else if (P === 'head_start') { headStart = true; const home = planets.find(p => p.owner === 1); if (home) { home.g += 30; home.flash = 0.6; } note('+30 ships!'); }
        else if (P === 'try_swarm') { trySp = spSel; startLevel(Math.min(unlocked, NLEVELS)); note('Trying ' + spById(spSel).name + '!'); }
        else if (P === 'reinforce') { reinforced = true; for (const p of planets) if (p.owner === 1) { p.g += 25; p.flash = 0.6; } note('Reinforcements arrived!'); }
      });
    }
  }

  // ---------- Demo background for menu ----------
  function makeDemo() {
    activeSp = meta.sel; applySpecies();
    level = 6; makeLevel(6); aiState = [{ owner: 1, t: 1 }, { owner: 2, t: 1.5 }, { owner: 3, t: 2 }];
  }

  // ---------- Render ----------
  let S3 = null, A3 = false;
  function ensure3D() { if (S3 === null) { S3 = false; try { const c3 = document.getElementById('g3'); S3 = !!(c3 && window.Space3D && !/[?&]flat/.test(location.search) && window.Space3D.init(c3)); if (!S3 && c3) c3.style.display = 'none'; } catch (e) { S3 = false; } } return S3; }
  function render() {
    A3 = false;
    if (ensure3D() && planets.length) {
      const gs = levelSpec(level || 1);
      try { A3 = !!window.Space3D.frame({ planets, CX, CY, R, w: W, h: H, dpr: DPR, UI, hazard, gal: gs.gal, hues: (GAL[gs.gal] || GAL[0]).hues, COLORS, t: performance.now() / 1000, playing: state === 'play', units: { ux, uy, uvx, uvy, uo, un } }); }
      catch (e) { console.error(e); S3 = false; const c3 = document.getElementById('g3'); if (c3) c3.style.display = 'none'; }
    }
    if (A3) g.clearRect(0, 0, W, H); else g.drawImage(bg, 0, 0, W, H);
    buttons = [];
    drawWorld();
    if (noHud) return;
    if (state === 'play' || state === 'paused' || state === 'end') drawHud();
    if (state === 'menu') drawMenu();

    if (state === 'levels') drawLevels();
    if (state === 'paused') drawPause();
    if (state === 'end') drawEnd();
    if (state === 'upgrades') drawUpgrades();
    if (state === 'species') drawSpecies();
    drawMute();
    drawMsg();
  }

  function drawWorld() {
    if (!planets.length) return;
    if (!A3) {
    // orbits
    g.lineWidth = 1; g.strokeStyle = 'rgba(140,170,255,0.07)';
    const orbits = new Set(planets.map(p => p.orbit.toFixed(3)));
    for (const o of orbits) { g.beginPath(); g.arc(CX, CY, +o * R, 0, Math.PI * 2); g.stroke(); }
    // hazard
    const hr = hazard.r * R;
    if (hazard.kind === 'sun') {
      const sg = g.createRadialGradient(CX, CY, 0, CX, CY, hr * 3);
      sg.addColorStop(0, 'rgba(255,245,200,1)'); sg.addColorStop(0.25, 'rgba(255,200,90,0.9)'); sg.addColorStop(0.45, 'rgba(255,140,40,0.25)'); sg.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(CX, CY, hr * 3, 0, Math.PI * 2); g.fill();
    } else {
      const t = performance.now() / 1000;
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = `rgba(170,120,255,${0.25 - k * 0.07})`; g.lineWidth = 2;
        g.beginPath(); g.ellipse(CX, CY, hr * (1.4 + k * 0.6), hr * (0.5 + k * 0.25), t * (0.6 + k * 0.3), 0, Math.PI * 2); g.stroke();
      }
      const hg = g.createRadialGradient(CX, CY, hr * 0.3, CX, CY, hr * 1.3);
      hg.addColorStop(0, '#000'); hg.addColorStop(0.7, '#000'); hg.addColorStop(1, 'rgba(120,60,220,0)');
      g.fillStyle = hg; g.beginPath(); g.arc(CX, CY, hr * 1.3, 0, Math.PI * 2); g.fill();
    }
    }
    const gsp = levelSpec(level || 1);
    if (gsp.gal === 1) { g.strokeStyle = 'rgba(255,110,170,0.10)'; g.lineWidth = R * 0.2; g.beginPath(); g.arc(CX, CY, R * 0.48, 0, Math.PI * 2); g.stroke(); }
    if (comet) { const tl = g.createLinearGradient(comet.x, comet.y, comet.x - comet.vx * 0.5, comet.y - comet.vy * 0.5); tl.addColorStop(0, 'rgba(200,240,255,0.9)'); tl.addColorStop(1, 'rgba(200,240,255,0)'); g.strokeStyle = tl; g.lineWidth = 10 * UI; g.lineCap = 'round'; g.beginPath(); g.moveTo(comet.x, comet.y); g.lineTo(comet.x - comet.vx * 0.5, comet.y - comet.vy * 0.5); g.stroke(); g.lineCap = 'butt'; g.fillStyle = '#eaf8ff'; g.beginPath(); g.arc(comet.x, comet.y, 9 * UI, 0, Math.PI * 2); g.fill(); }
    // selection lines while dragging
    if (state === 'play' && pointer.down && pointer.drag && selected.size) {
      g.strokeStyle = 'rgba(63,208,255,0.55)'; g.lineWidth = 2; g.setLineDash([6, 6]);
      for (const s of selected) { const p = planets[s]; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(pointer.x, pointer.y); g.stroke(); }
      g.setLineDash([]);
      const tp = planetAt(pointer.x, pointer.y);
      if (tp >= 0 && !selected.has(tp)) { const q = planets[tp]; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, q.r + 9, 0, Math.PI * 2); g.stroke(); }
    }
    // planets
    const t = performance.now() / 1000;
    for (let i = 0; i < planets.length; i++) {
      const p = planets[i], c = RGB[p.owner];
      if (!A3) {
      const glow = g.createRadialGradient(p.x, p.y, p.r * 0.5, p.x, p.y, p.r * 2.1);
      glow.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${p.owner ? 0.35 : 0.12})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(p.x, p.y, p.r * 2.1, 0, Math.PI * 2); g.fill();
      const body = g.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.1, p.x, p.y, p.r);
      body.addColorStop(0, `rgb(${Math.min(255, c[0] + 70)},${Math.min(255, c[1] + 70)},${Math.min(255, c[2] + 70)})`);
      body.addColorStop(1, `rgb(${c[0] * 0.45 | 0},${c[1] * 0.45 | 0},${c[2] * 0.45 | 0})`);
      g.fillStyle = body; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
      if (p.flash > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(0.7, p.flash)})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
      }
      // orbiting garrison dots
      if (p.owner) {
        const n = Math.min(24, Math.ceil(p.g / 4));
        g.fillStyle = COLORS[p.owner];
        for (let k = 0; k < n; k++) {
          const a = t * (0.9 + (k % 3) * 0.25) + k * 2.399 + p.wob, rr = p.r * (1.25 + (k % 4) * 0.12);
          g.fillRect(p.x + Math.cos(a) * rr - 1, p.y + Math.sin(a) * rr * 0.92 - 1, 2, 2);
        }
      }
      if (selected.has(i)) {
        g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, p.r + 6 + Math.sin(t * 6) * 1.5, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = '#fff'; g.font = `700 ${Math.round(Math.max(11, p.r * 0.72))}px system-ui,Segoe UI,Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (A3) { g.lineWidth = Math.max(2, p.r * 0.12); g.strokeStyle = 'rgba(5,10,30,0.75)'; g.lineJoin = 'round'; g.strokeText(Math.floor(p.g), p.x, p.y + 1); }
      g.fillText(Math.floor(p.g), p.x, p.y + 1);
      if (p.owner === 1 && p.r > 14) drawEmblem(spById(activeSp).em, p.x, p.y - p.r * 0.62, p.r * 0.26, 'rgba(255,255,255,0.85)');
      if (p.type) drawPType(p, t);
      if (p.queen) { const cy = p.y - p.r - 6, cw = p.r * 0.8; g.fillStyle = '#ffd24a'; g.beginPath(); g.moveTo(p.x - cw, cy); g.lineTo(p.x - cw, cy - cw * 0.7); g.lineTo(p.x - cw * 0.5, cy - cw * 0.35); g.lineTo(p.x, cy - cw * 0.9); g.lineTo(p.x + cw * 0.5, cy - cw * 0.35); g.lineTo(p.x + cw, cy - cw * 0.7); g.lineTo(p.x + cw, cy); g.closePath(); g.fill(); }
      if (p.crystal && !p.owner) { g.strokeStyle = 'rgba(150,255,230,0.7)'; g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + t * 0.3; g.lineTo(p.x + Math.cos(a) * (p.r + 5), p.y + Math.sin(a) * (p.r + 5)); } g.closePath(); g.stroke(); }
    }
    // units
    if (!A3) for (let o = 0; o < 5; o++) {
      g.fillStyle = COLORS[o];
      let any = false;
      for (let i = 0; i < un; i++) if (uo[i] === o) { any = true; g.fillRect(ux[i] - 1.25, uy[i] - 1.25, 2.5, 2.5); }
      if (!any) continue;
    }
    // sparks & capture flashes
    for (const s of sparks) { const k = s.t / 0.35; g.fillStyle = `rgba(255,255,255,${1 - k})`; g.beginPath(); g.arc(s.x, s.y, 1 + k * 6, 0, Math.PI * 2); g.fill(); }
    for (const f of flashes) { const k = f.t / 0.7, c = RGB[f.c]; g.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${1 - k})`; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.r + k * 40, 0, Math.PI * 2); g.stroke(); }
    // tutorial hint
    if (state === 'play' && hintT >= 0 && level === 1) drawHint();
  }

  function drawHint() {
    const home = planets.findIndex(p => p.owner === 1); if (home < 0) return;
    let tgt = -1, bd = 1e9; planets.forEach((p, i) => { if (p.owner === 0) { const d = dist(p, planets[home]); if (d < bd) { bd = d; tgt = i; } } });
    if (tgt < 0) return;
    const a = planets[home], b = planets[tgt], k = (hintT % 2) / 2, e = k < 0.15 ? 0 : k > 0.75 ? 1 : (k - 0.15) / 0.6;
    const hx = a.x + (b.x - a.x) * e, hy = a.y + (b.y - a.y) * e;
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([5, 7]); g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(hx, hy, 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, 15 + Math.sin(hintT * 8) * 2, 0, Math.PI * 2); g.stroke();
    text(sendsMade === 0 ? 'Drag from your blue planet to another planet' : 'Great! Capture every planet to win', W / 2, H - 100 * UI, 17 * UI, 'rgba(255,255,255,0.95)');
  }

  function text(s, x, y, size, color = '#fff', weight = 700, align = 'center') {
    g.font = `${weight} ${Math.round(size)}px system-ui,Segoe UI,Arial`; g.textAlign = align; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(s, x + 1, y + 2); g.fillStyle = color; g.fillText(s, x, y);
  }
  function rbox(x, y, w, h, r, fill, stroke) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
  }
  function button(id, x, y, w, h, label, opts = {}) {
    btn(id, x, y, w, h, label, opts);
    const on = opts.active;
    rbox(x, y, w, h, Math.min(14, h / 2), opts.disabled ? 'rgba(255,255,255,0.06)' : on ? 'rgba(63,208,255,0.9)' : (opts.primary ? '#3fd0ff' : 'rgba(255,255,255,0.12)'), on || opts.primary ? null : 'rgba(255,255,255,0.18)');
    text(label, x + w / 2, y + h / 2 + 1, (opts.fs || 18) * UI, opts.primary || on ? '#05122a' : (opts.disabled ? 'rgba(255,255,255,0.3)' : '#fff'));
  }

  function drawHud() {
    // owner strength bar
    const tot = [0, 0, 0, 0, 0];
    for (const p of planets) tot[p.owner] += p.g;
    for (let i = 0; i < un; i++) tot[uo[i]]++;
    const sum = tot[1] + tot[2] + tot[3] + tot[4] || 1;
    const bw = Math.min(W - 180 * UI, 420 * UI), bx = (W - bw) / 2, by = 18 * UI, bh = 10 * UI;
    let x = bx;
    rbox(bx - 2, by - 2, bw + 4, bh + 4, 6, 'rgba(0,0,0,0.35)');
    for (let o = 1; o < 5; o++) { if (!tot[o]) continue; const w = bw * tot[o] / sum; g.fillStyle = COLORS[o]; g.fillRect(x, by, w, bh); x += w; }
    text('Level ' + level + '  •  ' + GAL[galOf(level)].name + (level % 10 === 0 ? '  •  👑 Hive Queen' : ''), bx + bw / 2, by + bh + 14 * UI, 13 * UI, 'rgba(255,255,255,0.75)', 600);
    if (time < 6 && state === 'play') { const ty = [...new Set(planets.filter(p => p.type).map(p => p.type))]; ty.forEach((k, i) => text(PTYPE[k], W / 2, H - 120 * UI - i * 22 * UI, 14 * UI, '#ffe07a', 700)); }
    if (time < 4 && state === 'play') { const G0 = GAL[galOf(level)]; if (level === G0.from && G0.rule) text(G0.rule, W / 2, H * 0.2, 17 * UI, '#ffe07a', 800); else if (level % 10 === 0) text('Boss level: the crowned Hive Queen grows fast!', W / 2, H * 0.2, 17 * UI, '#ffe07a', 800); }
    // pause
    button('pause', 12 * UI, 12 * UI, 40 * UI, 40 * UI, 'II', { fs: 16 });
    // percent buttons
    const opts = [0.25, 0.5, 0.75, 1], w = 64 * UI, h = 42 * UI, gap = 8 * UI, tw = opts.length * w + (opts.length - 1) * gap;
    let px = (W - tw) / 2; const py = H - h - 16 * UI;
    opts.forEach((v, i) => { button('pct' + i, px, py, w, h, Math.round(v * 100) + '%', { val: v, active: pct === v, fs: 16 }); px += w + gap; });
    if (state === 'play') {
      const aw = 190 * UI, ah = 38 * UI, ax = (W - aw) / 2, ay = by + bh + 30 * UI;
      if (!headStart && time < 8) adBtn('ad_head', 'head_start', ax, ay, aw, ah, '▶ Head start +30');
      else if (!reinforced && time > 20 && tot[1] / sum < 0.3) adBtn('ad_reinf', 'reinforce', ax, ay, aw, ah, '▶ Reinforcements!');
    }
  }

  const PTYPE = { factory: 'Factory: grows ships fast', fortress: 'Fortress: blocks many attackers', cannon: 'Cannon: zaps enemy ships nearby', beacon: 'Beacon: its ships fly fast' };
  function drawPType(p, t) {
    const y = p.y + p.r * 0.62, r = p.r * 0.24; g.save(); g.translate(p.x, y); g.fillStyle = 'rgba(255,255,255,0.85)'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1.5, r * 0.3);
    if (p.type === 'factory') { g.rotate(t); for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.fillRect(-r * 0.2, -r * 1.1, r * 0.4, r * 0.5); } g.beginPath(); g.arc(0, 0, r * 0.7, 0, Math.PI * 2); g.fill(); }
    else if (p.type === 'fortress') { g.beginPath(); g.moveTo(-r, -r * 0.8); g.lineTo(r, -r * 0.8); g.lineTo(r, 0); g.quadraticCurveTo(r, r, 0, r * 1.2); g.quadraticCurveTo(-r, r, -r, 0); g.closePath(); g.fill(); }
    else if (p.type === 'cannon') { g.beginPath(); g.arc(0, 0, r * 0.6, 0, Math.PI * 2); g.fill(); g.fillRect(-r * 0.2, -r * 1.3, r * 0.4, r * 0.8); }
    else if (p.type === 'beacon') { g.beginPath(); for (let k = 0; k < 2; k++) { g.arc(0, 0, r * (0.5 + k * 0.5) + Math.sin(t * 4) * r * 0.1, -2.4, -0.7); } g.stroke(); g.beginPath(); g.arc(0, r * 0.3, r * 0.3, 0, Math.PI * 2); g.fill(); }
    g.restore();
    if (p.shot) { g.strokeStyle = COLORS[p.owner]; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.shot.x, p.shot.y); g.stroke(); }
  }
  function drawEmblem(em, x, y, r, col) {
    g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(1.5, r * 0.25); g.beginPath();
    const star = (n, r1, r2) => { for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r2 : r1; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); };
    if (em === 'bee') { g.ellipse(0, 0, r, r * 0.7, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-r * 0.2, -r * 0.7, r * 0.25, r * 1.4); }
    else if (em === 'leaf') { g.ellipse(0, 0, r * 0.55, r, 0.6, 0, Math.PI * 2); g.fill(); }
    else if (em === 'spark' || em === 'star') star(em === 'star' ? 5 : 4, r, r * 0.4);
    else if (em === 'flake') { for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); g.moveTo(0, -r); g.lineTo(0, r); g.restore(); } g.stroke(); }
    else if (em === 'drop') { g.moveTo(0, -r); g.quadraticCurveTo(r, r * 0.3, 0, r); g.quadraticCurveTo(-r, r * 0.3, 0, -r); g.fill(); }
    else if (em === 'dot3') { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(Math.cos(i * 2.1) * r * 0.55, Math.sin(i * 2.1) * r * 0.55, r * 0.35, 0, Math.PI * 2); g.fill(); } }
    else if (em === 'bolt') { g.moveTo(r * 0.2, -r); g.lineTo(-r * 0.5, r * 0.1); g.lineTo(0, r * 0.1); g.lineTo(-r * 0.2, r); g.lineTo(r * 0.5, -r * 0.1); g.lineTo(0, -r * 0.1); g.closePath(); g.fill(); }
    else if (em === 'moon') { g.arc(0, 0, r, 0.6, Math.PI * 2 - 0.6); g.arc(r * 0.45, 0, r * 0.7, Math.PI * 2 - 0.9, 0.9, true); g.fill(); }
    else if (em === 'wing') { g.ellipse(-r * 0.45, 0, r * 0.5, r * 0.9, -0.5, 0, Math.PI * 2); g.ellipse(r * 0.45, 0, r * 0.5, r * 0.9, 0.5, 0, Math.PI * 2); g.fill(); }
    else if (em === 'ring') { g.arc(0, 0, r * 0.8, 0, Math.PI * 2); g.stroke(); }
    else if (em === 'cloud') { g.arc(-r * 0.4, r * 0.1, r * 0.5, 0, Math.PI * 2); g.arc(r * 0.3, 0, r * 0.6, 0, Math.PI * 2); g.fill(); }
    else if (em === 'comet') { g.arc(r * 0.4, -r * 0.4, r * 0.45, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(r * 0.1, -r * 0.1); g.lineTo(-r, r); g.stroke(); }
    else if (em === 'crown') { g.moveTo(-r, r * 0.5); g.lineTo(-r, -r * 0.4); g.lineTo(-r * 0.5, 0); g.lineTo(0, -r * 0.7); g.lineTo(r * 0.5, 0); g.lineTo(r, -r * 0.4); g.lineTo(r, r * 0.5); g.closePath(); g.fill(); }
    else { g.arc(0, 0, r * 0.6, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  function drawSpecies() {
    overlay(0.8);
    const pw = Math.min(W - 16, 760 * UI), px = (W - pw) / 2, py = 60 * UI, ph = H - 70 * UI;
    rbox(px, py, pw, ph, 18, 'rgba(10,16,40,0.95)', 'rgba(63,208,255,0.4)');
    text('MY SWARMS', W / 2, py + 28 * UI, 24 * UI, '#3fd0ff', 900);
    dustIcon(px + 24 * UI, py + 28 * UI, 9 * UI); text(String(meta.dust), px + 38 * UI, py + 29 * UI, 16 * UI, '#ffe07a', 800, 'left');
    button('back', px + pw - 86 * UI, py + 10 * UI, 74 * UI, 34 * UI, 'BACK', { fs: 14 });
    const cols = W > H ? 5 : 4, rows = Math.ceil(SPECIES.length / cols), gap = 6, dh = 112 * UI;
    const cw = (pw - 20 - gap * (cols - 1)) / cols, ch = Math.min(110 * UI, (ph - 56 * UI - dh - gap * rows) / rows);
    const sel = spSel;
    SPECIES.forEach((q, i) => {
      const x = px + 10 + (i % cols) * (cw + gap), y = py + 52 * UI + Math.floor(i / cols) * (ch + gap), lv = spLv(q.id), on = meta.sel === q.id;
      btn('spc_' + q.id, x, y, cw, ch, '');
      rbox(x, y, cw, ch, 10, q.id === sel ? 'rgba(63,208,255,0.22)' : 'rgba(255,255,255,0.06)', on ? '#7cf06b' : q.id === sel ? '#3fd0ff' : 'rgba(255,255,255,0.12)');
      const r = Math.min(cw, ch) * 0.24, cx = x + cw / 2, cy = y + ch * 0.4;
      const gl = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r); gl.addColorStop(0, '#fff'); gl.addColorStop(1, lv ? q.col : '#3a4058');
      g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      drawEmblem(q.em, cx, cy, r * 0.5, lv ? 'rgba(10,20,50,0.75)' : 'rgba(255,255,255,0.3)');
      let fz = Math.min(12 * UI, ch * 0.12); g.font = `700 ${fz}px system-ui`; while (g.measureText(q.name).width > cw - 6 && fz > 7) { fz *= 0.92; g.font = `700 ${fz}px system-ui`; }
      text(q.name, cx, y + ch * 0.8, fz, lv ? '#fff' : 'rgba(255,255,255,0.45)', 700);
      if (lv) text('★' + lv, x + 14 * UI, y + 11 * UI, 10 * UI, '#ffd24a', 800);
      if (on) text('✓', x + cw - 12 * UI, y + 12 * UI, 14 * UI, '#7cf06b', 900);
    });
    // details
    const q = spById(sel), lv = spLv(q.id), dy = py + ph - dh - 6;
    rbox(px + 10, dy, pw - 20, dh, 12, 'rgba(255,255,255,0.06)');
    text(q.name + (lv ? '  ★' + lv : ''), px + 24, dy + 22 * UI, 17 * UI, q.col, 800, 'left');
    text(spPerkTxt[q.perk](spVal(q, Math.max(1, lv))) + (lv && lv < SP_MAX ? '  →  ' + spPerkTxt[q.perk](spVal(q, lv + 1)).match(/[0-9]+/)[0] : ''), px + 24, dy + 46 * UI, 13 * UI, 'rgba(255,255,255,0.75)', 600, 'left');
    const bw = Math.min(170 * UI, (pw - 60) / 3), bh = 38 * UI, by = dy + dh - bh - 10 * UI;
    if (!lv) {
      if (q.stars) { const ok = starTotal() >= q.stars; if (ok) button('spbuy', px + 24, by, bw, bh, 'JOIN!', { primary: true, fs: 15 }); else text('★ ' + starTotal() + ' / ' + q.stars + ' stars', px + 24, by + bh / 2, 14 * UI, '#ffd24a', 700, 'left'); }
      else button('spbuy', px + 24, by, bw, bh, '✦ ' + q.price, { primary: meta.dust >= q.price, disabled: meta.dust < q.price, fs: 15 });
      adBtn('ad_trysp', 'try_swarm', px + 34 + bw, by, bw, bh, '▶ Try 1 level', 14);
    } else {
      if (meta.sel === q.id) text('Your swarm ✓', px + 24, by + bh / 2, 15 * UI, '#7cf06b', 800, 'left');
      else button('spsel', px + 24, by, bw, bh, 'CHOOSE', { primary: true, fs: 15 });
      if (lv < SP_MAX) { const c = spCost(q, lv); button('spup', px + 34 + bw, by, bw, bh, '★' + (lv + 1) + ' ✦ ' + c, { primary: meta.dust >= c, disabled: meta.dust < c, fs: 14 }); }
      else text('MAX ★', px + 34 + bw + bw / 2, by + bh / 2, 15 * UI, '#7cf06b', 900);
    }
  }
  let spSel = 'nova';
  function adBtn(id, placement, x, y, w, h, label, fs) {
    if (!Ads.canShow(placement)) { const cd = Ads.cooldownLeft(placement); if (cd > 0 && fs === 'cd') { rbox(x, y, w, h, Math.min(14, h / 2), 'rgba(255,255,255,0.06)'); text('▶ ' + Math.floor(cd / 60) + ':' + String(cd % 60).padStart(2, '0'), x + w / 2, y + h / 2 + 1, 15 * UI, 'rgba(255,255,255,0.5)'); } return false; }
    btn(id, x, y, w, h, label, { placement });
    rbox(x, y, w, h, Math.min(14, h / 2), '#9a6aff', 'rgba(255,255,255,0.35)');
    text(label, x + w / 2, y + h / 2 + 1, (typeof fs === 'number' ? fs : 16) * UI, '#fff', 800);
    return true;
  }
  function dustIcon(x, y, r) { g.save(); g.translate(x, y); g.fillStyle = '#ffe07a'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.4 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore(); }
  function drawUpgrades() {
    overlay(0.75);
    const pw = Math.min(W - 20, 560 * UI), px = (W - pw) / 2, py = 60 * UI, ph = H - 76 * UI;
    rbox(px, py, pw, ph, 18, 'rgba(10,16,40,0.95)', 'rgba(63,208,255,0.4)');
    text('UPGRADES', W / 2, py + 30 * UI, 26 * UI, '#3fd0ff', 900);
    dustIcon(px + 26 * UI, py + 30 * UI, 10 * UI); text(String(meta.dust), px + 42 * UI, py + 31 * UI, 18 * UI, '#ffe07a', 800, 'left');
    button('back', px + pw - 90 * UI, py + 12 * UI, 76 * UI, 36 * UI, 'BACK', { fs: 14 });
    const top = py + 64 * UI, rh = Math.min(76 * UI, (ph - 140 * UI) / UPG.length);
    UPG.forEach((u, i) => {
      const y = top + i * rh, lv = upLv(u.id), max = lv >= u.max, c = upCost(u);
      rbox(px + 10, y + 3, pw - 20, rh - 6, 12, i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)');
      text(u.name, px + 24, y + rh * 0.3, 17 * UI, '#fff', 800, 'left');
      g.save(); g.beginPath(); g.rect(px + 14, y, pw - 150 * UI, rh); g.clip(); text(u.d.replace('{v}', u.v(lv)) + (max ? '' : '  →  ' + u.v(lv + 1)), px + 24, y + rh * 0.56, 12.5 * UI, 'rgba(255,255,255,0.7)', 600, 'left'); g.restore();
      for (let k = 0; k < u.max; k++) { g.fillStyle = k < lv ? '#3fd0ff' : 'rgba(255,255,255,0.15)'; g.fillRect(px + 24 + k * 13 * UI, y + rh * 0.76, 10 * UI, 4 * UI); }
      const bw = 110 * UI;
      if (max) text('MAX', px + pw - 20 - bw / 2, y + rh / 2, 16 * UI, '#3fd0ff', 900);
      else { button('up_' + u.id, px + pw - 20 - bw, y + rh * 0.2, bw, rh * 0.6, '   ' + c, { fs: 16, disabled: meta.dust < c, primary: meta.dust >= c }); dustIcon(px + pw - 20 - bw + 26 * UI, y + rh / 2, 8 * UI); }
    });
    const fw = Math.min(pw - 40, 280 * UI);
    adBtn('ad_dust', 'free_dust', W / 2 - fw / 2, py + ph - 58 * UI, fw, 42 * UI, '▶ Free +30 stardust', 'cd');
  }
  function drawMsg() { if (!msg) return; g.globalAlpha = Math.min(1, msg.life * 2); g.font = `700 ${16 * UI}px system-ui`; const tw = g.measureText(msg.t).width + 40; rbox(W / 2 - tw / 2, H * 0.12, tw, 40 * UI, 20 * UI, 'rgba(10,16,40,0.92)', 'rgba(63,208,255,0.4)'); text(msg.t, W / 2, H * 0.12 + 20 * UI, 16 * UI, '#fff', 700); g.globalAlpha = 1; }
  function drawMute() {
    const x = W - 52 * UI, y = 12 * UI, s = 40 * UI;
    btn('mute', x, y, s, s, '');
    rbox(x, y, s, s, 12, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.18)');
    const cx = x + s / 2 - 4 * UI, cy = y + s / 2;
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx - 8 * UI, cy - 4 * UI); g.lineTo(cx - 3 * UI, cy - 4 * UI); g.lineTo(cx + 3 * UI, cy - 9 * UI); g.lineTo(cx + 3 * UI, cy + 9 * UI); g.lineTo(cx - 3 * UI, cy + 4 * UI); g.lineTo(cx - 8 * UI, cy + 4 * UI); g.closePath(); g.fill();
    if (Sound.muted) { g.strokeStyle = '#ff5470'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 6 * UI, cy - 6 * UI); g.lineTo(cx + 14 * UI, cy + 6 * UI); g.stroke(); }
    else { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(cx + 4 * UI, cy, 7 * UI, -0.8, 0.8); g.stroke(); }
  }

  function overlay(a = 0.55) { g.fillStyle = `rgba(3,5,14,${a})`; g.fillRect(0, 0, W, H); }

  function drawMenu() {
    overlay(0.45);
    const t = performance.now() / 1000;
    text('NOVA', W / 2, H * 0.27, 64 * UI, '#3fd0ff', 900);
    text('HIVE', W / 2, H * 0.27 + 58 * UI, 64 * UI, '#ffffff', 900);
    text('Conquer the stars, one swarm at a time', W / 2, H * 0.27 + 108 * UI, 16 * UI, 'rgba(255,255,255,0.75)', 500);
    const bw = 220 * UI, bh = 58 * UI, bx = (W - bw) / 2, by = H * 0.58;
    const pulse = 1 + Math.sin(t * 3) * 0.03;
    g.save(); g.translate(W / 2, by + bh / 2); g.scale(pulse, pulse); g.translate(-W / 2, -(by + bh / 2));
    button('play', bx, by, bw, bh, unlocked > 1 ? 'PLAY  •  LEVEL ' + Math.min(unlocked, NLEVELS) : 'PLAY', { primary: true, fs: 20 });
    g.restore();
    const hw = (bw - 10 * UI) / 2;
    button('levels', bx, by + bh + 16 * UI, hw, 44 * UI, 'LEVELS', { fs: 16 });
    button('upgrades', bx + hw + 10 * UI, by + bh + 16 * UI, hw, 44 * UI, 'UPGRADES', { fs: 15 });
    if (upAny()) { g.fillStyle = '#ff5470'; g.beginPath(); g.arc(bx + bw - 4, by + bh + 18 * UI, 6 * UI, 0, Math.PI * 2); g.fill(); }
    button('species', bx + 30 * UI, by + bh + 66 * UI, bw - 60 * UI, 40 * UI, 'MY SWARMS', { fs: 15 });
    if (SPECIES.some(q => !spLv(q.id) && (q.stars ? starTotal() >= q.stars : meta.dust >= q.price))) { g.fillStyle = '#ff5470'; g.beginPath(); g.arc(bx + bw - 34 * UI, by + bh + 68 * UI, 6 * UI, 0, Math.PI * 2); g.fill(); }
    const gy = by + bh + 116 * UI;
    if (!meta.daily.claimed) button('daily', bx + 30 * UI, gy, bw - 60 * UI, 40 * UI, '🎁 Daily gift', { fs: 15 });
    else if (!meta.daily.doubled) adBtn('ad_daily', 'daily_x2', bx + 30 * UI, gy, bw - 60 * UI, 40 * UI, '▶ Gift +' + DAILY_DUST, 15);
    dustIcon(20 * UI, 32 * UI, 10 * UI); text(String(meta.dust), 36 * UI, 33 * UI, 18 * UI, '#ffe07a', 800, 'left');
    const st = Object.values(stars).reduce((a, b) => a + b, 0);
    text('★ ' + st + ' / ' + NLEVELS * 3, W / 2, by + bh + 174 * UI, 15 * UI, '#ffd24a', 700);
    if (S3 && window.Space3D) { const gl = { auto: 'AUTO', low: 'LOW', med: 'MID', high: 'HIGH' }[window.Space3D.gfx] || 'AUTO'; button('gfx', W - 172 * UI, H - 54 * UI, 160 * UI, 40 * UI, 'Graphics: ' + gl, { fs: 14 }); }
  }

  function drawLevels() {
    overlay(0.7);
    const G0 = GAL[galView];
    text('SELECT LEVEL', W / 2, 40 * UI, 26 * UI, '#fff', 900);
    const aw = 50 * UI, ay = 64 * UI;
    button('gprev', W / 2 - 170 * UI, ay, aw, 40 * UI, '◀', { fs: 18, disabled: galView === 0 });
    button('gnext', W / 2 + 120 * UI, ay, aw, 40 * UI, '▶', { fs: 18, disabled: galView === GAL.length - 1 });
    text((galView + 1) + '. ' + G0.name, W / 2, ay + 14 * UI, 19 * UI, `hsl(${G0.hues[0]},80%,72%)`, 800);
    if (G0.rule) text(G0.rule, W / 2, ay + 34 * UI, 12 * UI, 'rgba(255,255,255,0.65)', 600);
    const n = G0.to - G0.from + 1, cols = W > H ? 9 : 5, rows = Math.ceil(n / cols), gap = 10;
    const top = ay + 54 * UI, bottom = H - 72 * UI;
    const s = Math.min(72 * UI, (W - 30) / cols - gap, ((bottom - top) / rows - gap) / 0.8);
    const tw = cols * s + (cols - 1) * gap, x0 = (W - tw) / 2;
    for (let k = 0; k < n; k++) {
      const i = G0.from + k, c = k % cols, r = Math.floor(k / cols), x = x0 + c * (s + gap), y = top + r * (s * 0.8 + gap);
      const lock = i > unlocked, boss = i % 10 === 0;
      button('lv' + i, x, y, s, s * 0.8, lock ? '🔒' : (boss ? '👑' : '') + i, { val: i, disabled: lock, fs: 17, active: i === unlocked });
      const st = stars[i] || 0;
      if (st) text('★'.repeat(st), x + s / 2, y + s * 0.8 - 9 * UI, 10 * UI, '#ffd24a', 700);
    }
    button('back', (W - 160 * UI) / 2, H - 62 * UI, 160 * UI, 44 * UI, 'BACK', { fs: 16 });
  }

  function drawPause() {
    overlay(0.6);
    text('PAUSED', W / 2, H * 0.35, 40 * UI, '#fff', 900);
    const bw = 200 * UI, bh = 50 * UI, bx = (W - bw) / 2;
    button('resume', bx, H * 0.46, bw, bh, 'RESUME', { primary: true });
    button('retry', bx, H * 0.46 + bh + 12 * UI, bw, bh, 'RESTART');
    button('menu', bx, H * 0.46 + 2 * (bh + 12 * UI), bw, bh, 'MENU');
  }

  function drawEnd() {
    const k = Math.min(1, endTimer / 0.5);
    overlay(0.55 * k);
    if (endTimer < 0.6) return;
    const r = result;
    text(r.win ? 'VICTORY' : 'DEFEATED', W / 2, H * 0.3, 46 * UI, r.win ? '#3fd0ff' : '#ff5470', 900);
    if (r.win) {
      for (let i = 0; i < 3; i++) text('★', W / 2 + (i - 1) * 46 * UI, H * 0.3 + 62 * UI, 40 * UI, i < r.stars ? '#ffd24a' : 'rgba(255,255,255,0.2)', 900);
      text('Time ' + Math.floor(r.time / 60) + ':' + String(Math.floor(r.time % 60)).padStart(2, '0'), W / 2, H * 0.3 + 108 * UI, 16 * UI, 'rgba(255,255,255,0.8)', 600);
    } else text('Your swarm was wiped out. Try another route!', W / 2, H * 0.3 + 56 * UI, 16 * UI, 'rgba(255,255,255,0.8)', 500);
    dustIcon(W / 2 - 30 * UI, H * 0.3 + 136 * UI, 10 * UI); text('+' + r.dust * (r.doubled ? 2 : 1), W / 2 - 14 * UI, H * 0.3 + 137 * UI, 18 * UI, '#ffe07a', 800, 'left');
    let by = H * 0.56; const bw = 200 * UI, bh = 52 * UI, bx = (W - bw) / 2;
    if (r.win && !r.doubled && adBtn('ad_x2', 'dust_x2', bx, by, bw, 44 * UI, '▶ x2 stardust (+' + r.dust + ')', 15)) by += 56 * UI;
    if (r.win && level < NLEVELS) button('next', bx, by, bw, bh, 'NEXT LEVEL', { primary: true });
    else if (r.win) button('menu', bx, by, bw, bh, 'ALL DONE!', { primary: true });
    else button('retry', bx, by, bw, bh, 'RETRY', { primary: true });
    button(r.win ? 'retry' : 'menu', bx + 20 * UI, by + bh + 12 * UI, bw - 40 * UI, 44 * UI, r.win ? 'REPLAY' : 'MENU', { fs: 16 });
  }

  // ---------- Loop ----------
  let last = performance.now(), paused = false;
  document.addEventListener('visibilitychange', () => { paused = document.hidden; last = performance.now(); });
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (msg) { msg.life -= dt; if (msg.life <= 0) msg = null; }
    if (!paused && !Platform.adPlaying && state !== 'paused' && state !== 'levels') {
      if (state === 'menu' || state === 'upgrades' || state === 'species') demoStep(dt); else update(dt);
    }
    render();
    Sound.music(Platform.adPlaying ? null : state === 'play' ? 'play' : state === 'paused' || state === 'end' ? null : 'menu');
    requestAnimationFrame(frame);
  }
  function demoStep(dt) {
    // menu backdrop: AIs (including a stand-in for the player) fight slowly
    layoutPlanets(dt);
    for (const p of planets) if (p.owner && p.g < p.cap) p.g = Math.min(p.cap, p.g + p.size * dt);
    updateUnits(dt); collide(); compact();
    for (const ai of aiState) { ai.t -= dt; if (ai.t <= 0) { ai.t = 2 + Math.random() * 2; aiTick(ai, { diff: 0.5 }); } }
    let owners = new Set(planets.map(p => p.owner)); owners.delete(0);
    if (owners.size <= 1 && un === 0) makeDemo();
    for (let i = sparks.length - 1; i >= 0; i--) { sparks[i].t += dt; if (sparks[i].t > 0.35) sparks.splice(i, 1); }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].t += dt; if (flashes[i].t > 0.7) flashes.splice(i, 1); }
  }

  resize();
  makeDemo();
  Platform.loadingStop();
  requestAnimationFrame(frame);

  // test hooks (harmless)
  window.__nova = {
    SPECIES, get spSel() { return spSel; }, meta, press: (id, b) => onButton(id, b || {}), get buttons() { return buttons.map(b => b.id); }, setState: (v) => { state = v; }, finish: (w) => finish(w), get time() { return time; },
    get state() { return state; }, get result() { return result; }, get level() { return level; }, get units() { return un; }, get planets() { return planets; },
    battle: () => { planets.forEach((p, i) => { if (!p.owner) return; p.g += 160; let best = -1, bd = 1e9; planets.forEach((q, j) => { if (q.owner && q.owner !== p.owner) { const d = dist(p, q); if (d < bd) { bd = d; best = j; } } }); if (best >= 0) send(p.owner, i, best, 0.9); }); },
    start: (n) => startLevel(n), autoplay: false, hud: (v) => { noHud = !v; },
    aiFor1: () => aiTick({ owner: 1 }, { diff: 1 }),
    flood: (n) => { const a = planets.findIndex(p => p.owner === 1), b = planets.findIndex(p => p.owner === 2); if (a >= 0 && b >= 0) { planets[a].g += n; planets[b].g += n; send(1, a, b, 1); send(2, b, a, 1); } }
  };
})();
