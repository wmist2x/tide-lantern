/* ============================================================
   《潮灯纪行 · 第一夜》 — playable ARPG prototype
   Pure HTML5 Canvas + DOM. No external libraries.
   Logical view: 320x180, tiles 16px, drawn at x4 on a 1280x720 canvas.
   ============================================================ */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const TAU = Math.PI * 2;
  const T = 16, VW = 320, VH = 180, OUT_W = 1280, OUT_H = 720, ZOOM = 4;
  const SAVE_KEY = 'tide_lantern_save_v1';
  const DIRV = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] };
  const DIR_ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
  const HERO_ROW = { down: 0, left: 32, right: 64, up: 96 };
  const IMG = {};
  let MAPS = {};
  let G = null;
  let uidCounter = 1;
  let minimapTimer = 0;

  const SPEAKERS = {
    narrator: { name: '', role: '', sprite: null, cls: 'narrator' },
    hero: { name: '小满', role: '引灯人', sprite: 'portrait_hero.png' },
    lao: { name: '老栎', role: '守灯人', sprite: 'visitor_D.png' },
    xiaotao: { name: '小桃', role: '桃叶药铺', sprite: 'visitor_B.png' },
    ahe: { name: '阿禾', role: '麦垄农人', sprite: 'visitor_A.png' },
    alan: { name: '阿澜', role: '渡口少年', sprite: 'visitor_C.png' },
    boss: { name: '无明灯兽', role: '沉灯古祠', sprite: null, cls: 'narrator' },
    stone: { name: '古祠石刻', role: '', sprite: null, cls: 'narrator' },
  };

  const ETYPE = {
    mist: { hp: 9, speed: 31, touch: 1, r: 6, h: 12, name: '雾团', img: 'enemy_mist.png', fw: 16, fh: 16, frames: 2, drawOx: -8, drawOy: -18, colHalf: 5 },
    windling: { hp: 8, speed: 26, touch: 1, r: 6, h: 12, name: '风灯蛾', img: 'enemy_windling.png', fw: 16, fh: 16, frames: 2, drawOx: -8, drawOy: -19, colHalf: 5 },
    thorn: { hp: 16, speed: 46, touch: 1, r: 7, h: 11, name: '棘鼠', img: 'enemy_thorn.png', fw: 18, fh: 16, frames: 2, drawOx: -9, drawOy: -15, colHalf: 5 },
    mossbeast: { hp: 86, speed: 24, touch: 1, r: 15, h: 23, name: '苔甲兽', img: 'enemy_mossbeast.png', fw: 32, fh: 28, frames: 3, drawOx: -16, drawOy: -26, colHalf: 10, boss: true },
    warden: { hp: 168, speed: 18, touch: 1, r: 16, h: 32, name: '无明灯兽', img: 'enemy_boss.png', fw: 40, fh: 44, frames: 2, drawOx: -20, drawOy: -39, colHalf: 10, boss: true },
  };

  const MAP_MUSIC = { town: 'town', meadow: 'field', forest: 'forest', shrine: 'shrine' };

  // ============================================================ AUDIO
  const AudioSys = (() => {
    let ctx = null, master = null, noiseBuf = null, muted = false;
    const seq = {
      title: { notes: [57, 60, 64, 67, 64, 60, 62, 64, 57, 60, 59, 55, 57, 60, 64, 62], bass: [45, 45, 50, 50], step: 0, every: 0.46, type: 'triangle', vol: 0.07 },
      town: { notes: [62, 66, 69, 74, 73, 69, 66, 64, 62, 66, 69, 71, 69, 66, 64, 62], bass: [50, 50, 47, 47], step: 0, every: 0.44, type: 'triangle', vol: 0.065 },
      field: { notes: [69, 74, 76, 74, 71, 69, 66, 69, 71, 74, 76, 79, 76, 74, 71, 69], bass: [52, 52, 47, 47], step: 0, every: 0.40, type: 'triangle', vol: 0.06 },
      forest: { notes: [57, 64, 60, 67, 64, 60, 59, 62, 57, 64, 67, 71, 69, 64, 62, 59], bass: [45, 45, 43, 43], step: 0, every: 0.5, type: 'sine', vol: 0.07 },
      shrine: { notes: [50, 57, 53, 60, 57, 53, 48, 55, 50, 57, 60, 62, 60, 57, 53, 50], bass: [38, 38, 41, 41], step: 0, every: 0.55, type: 'sine', vol: 0.075 },
      boss: { notes: [50, 53, 57, 62, 60, 57, 55, 53, 50, 53, 57, 62, 65, 62, 60, 57], bass: [38, 38, 41, 41], step: 0, every: 0.28, type: 'sawtooth', vol: 0.045 },
      ending: { notes: [62, 67, 71, 74, 76, 74, 71, 67, 69, 74, 76, 79, 78, 76, 74, 71], bass: [50, 50, 52, 52], step: 0, every: 0.42, type: 'triangle', vol: 0.075 },
    };
    let musicName = null, musicTimer = null, currentMode = null;
    function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    function unlock() {
      if (!ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
          noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
          const d = noiseBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    function tone(freq, dur, type, vol, slideTo, delay = 0) {
      if (!ctx || muted) return;
      const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, vol, freq, q = 1, type = 'bandpass', delay = 0, slideTo) {
      if (!ctx || muted || !noiseBuf) return;
      const t0 = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
      if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(Math.max(0.0002, vol), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.03);
    }
    const sfx = {
      swing(c) { noise(0.13, 0.16, 1700 + c * 250, 0.8, 'bandpass', 0, 480); tone(560 + c * 90, 0.09, 'triangle', 0.05, 260); },
      hit(heavy) { tone(heavy ? 190 : 240, 0.11, 'square', 0.085, 62); noise(0.08, 0.16, 1800, 1, 'bandpass', 0, 500); },
      kill() { noise(0.22, 0.16, 900, 0.8, 'lowpass', 0, 180); tone(300, 0.2, 'triangle', 0.06, 120); },
      hurt() { tone(150, 0.24, 'sawtooth', 0.12, 66); noise(0.16, 0.2, 500, 0.6, 'lowpass'); },
      dash() { noise(0.16, 0.15, 2600, 0.7, 'highpass', 0, 700); tone(420, 0.1, 'sine', 0.04, 800); },
      burst() { tone(95, 0.55, 'sine', 0.3, 38); noise(0.5, 0.24, 1200, 0.6, 'lowpass', 0, 120); [0, 0.05, 0.1, 0.16].forEach((d, i) => tone([523, 659, 880, 1175][i], 0.5, 'triangle', 0.07, null, d)); },
      pickup() { tone(880, 0.09, 'triangle', 0.06, 1320); },
      heart() { tone(660, 0.1, 'sine', 0.07, 990); tone(990, 0.15, 'sine', 0.05, 1320, 0.07); },
      talk() { tone(520 + Math.random() * 100, 0.04, 'triangle', 0.025); },
      open() { tone(392, 0.12, 'triangle', 0.06, 523); noise(0.12, 0.08, 2400, 1, 'highpass'); },
      deny() { tone(170, 0.13, 'square', 0.05, 120); },
      buy() { tone(1175, 0.08, 'triangle', 0.07); tone(1568, 0.14, 'triangle', 0.055, null, 0.07); },
      flame() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, 0.6, 'triangle', 0.08, null, i * 0.11); tone(f / 2, 0.5, 'sine', 0.055, null, i * 0.11); }); noise(0.5, 0.08, 3000, 1, 'highpass'); },
      roar() { tone(74, 0.9, 'sawtooth', 0.17, 42); tone(111, 0.8, 'square', 0.06, 60, 0.05); noise(0.9, 0.16, 380, 0.7, 'lowpass'); },
      bossHit() { tone(110, 0.28, 'sawtooth', 0.11, 55); noise(0.2, 0.16, 700, 0.6, 'lowpass'); },
      bossDie() { tone(86, 1.4, 'sawtooth', 0.2, 32); noise(1.2, 0.24, 900, 0.5, 'lowpass', 0, 90); [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.1, 'triangle', 0.08, null, 0.4 + i * 0.13)); },
      orb() { tone(310, 0.12, 'sine', 0.04, 180); },
      door() { tone(220, 0.35, 'sine', 0.08, 110); noise(0.3, 0.1, 500, 0.8, 'lowpass'); },
      step() {},
    };
    function setMusic(name) {
      if (Music.current === name) return;
      Music.current = name;
    }
    const Music = { current: null };
    function tickMusic() {
      if (!ctx || !Music.current || Music.current === 'none') return;
      const s = seq[Music.current]; if (!s) return;
      const step = s.step++;
      const n = s.notes[step % s.notes.length];
      tone(mtof(n), 0.36, s.type, s.vol * (Music.current === 'boss' ? 0.8 : 1));
      if (step % 4 === 0) {
        const b = s.bass[(step / 4) % s.bass.length];
        tone(mtof(b), 1.0, 'sine', 0.09);
        tone(mtof(b + 7), 0.9, 'sine', 0.035);
      }
      if (step % 8 === 0) {
        tone(mtof(n + 12), 0.6, 'sine', 0.03);
        if (Math.random() < 0.5) tone(mtof(s.notes[(step + 3) % s.notes.length] + 12), 0.4, 'triangle', 0.022, null, 0.21);
      }
      if (Music.current === 'boss' && step % 2 === 0) noise(0.06, 0.035, 140, 1, 'highpass');
    }
    function setMode(name) {
      if (musicName === name) return;
      musicName = name;
      if (musicTimer) clearInterval(musicTimer);
      Music.current = name;
      if (name && name !== 'none') {
        musicTimer = setInterval(() => { try { tickMusic(); } catch (e) {} }, (seq[name]?.every || 0.45) * 1000);
      }
    }
    return {
      unlock, tone, noise,
      sfx(name, ...args) { try { if (ctx && !muted && sfx[name]) sfx[name](...args); } catch (e) {} },
      setMode,
      get muted() { return muted; },
      toggle() {
        muted = !muted;
        if (master) master.gain.value = muted ? 0 : 0.55;
        updateSoundLabels();
        return muted;
      },
      get ctx() { return ctx; },
    };
  })();
  function sfx(name, ...args) { AudioSys.sfx(name, ...args); }

  // ============================================================ SAVE / RUN
  function defaultRun() {
    return {
      v: 1, coins: 0, atkLvl: 0, hpUp: 0,
      flames: { wind: false, forest: false, shrine: false },
      flags: { metLao: false, introDone: false, stew: false, endingSeen: false, northHint: false, shrineHint: false },
      chests: {}, kills: 0, deaths: 0, playTime: 0,
      checkpoint: { map: 'town', tx: 27, ty: 22 },
    };
  }
  function mergeRun(saved) {
    const base = defaultRun();
    if (!saved || typeof saved !== 'object') return base;
    const r = base;
    for (const k of ['coins', 'atkLvl', 'hpUp', 'kills', 'deaths', 'playTime']) if (typeof saved[k] === 'number') r[k] = saved[k];
    if (saved.flames) Object.assign(r.flames, { wind: !!saved.flames.wind, forest: !!saved.flames.forest, shrine: !!saved.flames.shrine });
    if (saved.flags) Object.assign(r.flags, saved.flags);
    if (saved.chests && typeof saved.chests === 'object') r.chests = { ...saved.chests };
    if (saved.checkpoint && MAPS[saved.checkpoint.map]) r.checkpoint = { map: saved.checkpoint.map, tx: saved.checkpoint.tx | 0, ty: saved.checkpoint.ty | 0 };
    r.atkLvl = clamp(r.atkLvl, 0, 3); r.hpUp = clamp(r.hpUp, 0, 2);
    return r;
  }
  function readSave() {
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return null; const s = JSON.parse(raw); return s && s.v ? s : null; } catch (e) { return null; }
  }
  function saveGame() {
    if (!G.run) return;
    G.run.playTime = G.time;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.run)); } catch (e) {}
  }
  function eraseSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function maxHp() { return 6 + G.run.hpUp; }
  function atkValue() { return 3 + G.run.atkLvl; }
  function flameCount() { return (G.run.flames.wind ? 1 : 0) + (G.run.flames.forest ? 1 : 0) + (G.run.flames.shrine ? 1 : 0); }
  function addEnergy(v) { G.energy = clamp(G.energy + v, 0, 100); }

  // ============================================================ TITLE / SCENES
  let titleSaveInfo = null;
  function refreshTitle() {
    const s = readSave();
    titleSaveInfo = s;
    const btn = $('btn-continue'), note = $('title-save-note');
    if (s) {
      btn.hidden = false;
      const m = MAPS[s.checkpoint?.map]?.name || '潮灯镇';
      const fl = ['wind', 'forest', 'shrine'].filter((k) => s.flames?.[k]).length;
      note.textContent = `上次：${m} · 灯焰 ${fl}/3`;
    } else {
      btn.hidden = true;
      note.textContent = '';
    }
    updateSoundLabels();
  }
  function updateSoundLabels() {
    const txt = AudioSys.muted ? '声音：关' : '声音：开';
    for (const id of ['title-sound', 'btn-sound', 'btn-pause-sound']) { const el = $(id); if (el) el.textContent = txt; }
  }
  function toggleSound() { AudioSys.unlock(); AudioSys.toggle(); }
  function setScene(which) {
    for (const [id, key] of [['scene-title', 'title'], ['scene-game', 'game'], ['scene-ending', 'ending']]) {
      $(id).classList.toggle('active', key === which);
    }
  }
  function closeModal(id) { $(id).classList.remove('show'); }
  function openHowto() { $('howto').classList.add('show'); }
  function closeHowto() { closeModal('howto'); }

  // ============================================================ INIT & ASSETS
  const ASSET_LIST = [
    'bg_title.png', 'bg_ending.png', 'hero.png', 'portrait_hero.png',
    'enemy_mist.png', 'enemy_windling.png', 'enemy_thorn.png', 'enemy_mossbeast.png', 'enemy_boss.png', 'enemy_boss_rage.png',
    'chest.png', 'beacon.png', 'signpost.png', 'windmill_blades.png',
    'ui_heart_full.png', 'ui_heart_empty.png', 'ui_orb.png', 'ui_crystal.png', 'ui_flame.png', 'ui_flame_empty.png',
    'fx_spark.png', 'fx_ember.png', 'fx_mistorb.png',
    'visitor_A.png', 'visitor_B.png', 'visitor_C.png', 'visitor_D.png',
  ];
  function loadImage(src) {
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('素材加载失败：' + src)); im.src = src; });
  }
  async function init() {
    try {
      let data = null;
      if (window.__TIDE_MAPS__ && window.__TIDE_MAPS__.maps) {
        data = window.__TIDE_MAPS__;
      } else {
        const r = await fetch('assets/maps.json');
        if (!r.ok) throw new Error('maps.json 读取失败');
        data = await r.json();
      }
      MAPS = data.maps || {};
      for (const id of Object.keys(MAPS)) ASSET_LIST.push('map_' + id + '.png');
      await Promise.all(ASSET_LIST.map(async (name) => { IMG[name] = await loadImage('assets/' + name); }));
      G = freshState();
      setupInput();
      setupCanvas();
      setupButtons();
      fitStage();
      window.addEventListener('resize', fitStage);
      document.body.classList.add('ready');
      G.ready = true;
      refreshTitle();
      window.__tide = makeDebugApi();
      lastT = performance.now();
      requestAnimationFrame(loop);
    } catch (e) {
      const l = $('loading'); l.classList.add('error');
      l.innerHTML = '<div class="loading-sub">潮水没能退下去：' + String(e && e.message || e) + '<br>请重新解压完整的分享包，或通过本地服务器打开本页（见 README）。</div><small>ERROR</small>';
      console.error(e);
    }
  }
  function freshState() {
    return {
      ready: false, phase: 'title', run: null, time: 0, playTime: 0,
      mapId: 'town', map: null, mapImg: null,
      P: null, energy: 0, enemies: [], projectiles: [], pickups: [], particles: [], floaters: [], ambient: [], pending: [],
      cam: { x: 0, y: 0 }, shake: 0, flash: { a: 0, color: '#fff' },
      keys: new Set(), dialogue: null, shopOpen: false, paused: false, transitioning: false, dead: false, deathT: 0, respawned: false,
      boss: null, bossActive: false, arenaLocked: false, wardenStarted: false, event: null,
      extraBlocks: [], prompt: null, promptKey: '', god: false, portalFlash: 0, glyphT: 0,
    };
  }
  function makePlayer() {
    return {
      x: 0, y: 0, dir: 'down', moving: false, animPhase: 0, walkMoving: false,
      hp: 6, attack: null, comboIdx: 0, comboT: 0, atkCd: 0, dash: null, dashCd: 0, iframes: 0, hurtT: 0,
      kx: 0, ky: 0, trail: [], slashGlow: 0, stepT: 0, deadFlash: 0,
    };
  }
  function playerInit(tx, ty, opts = {}) {
    const p = G.P || (G.P = makePlayer());
    p.x = tilePos(tx, ty).x; p.y = tilePos(tx, ty).y;
    p.dir = opts.dir || 'down'; p.moving = false;
    p.attack = null; p.dash = null; p.kx = 0; p.ky = 0; p.trail = [];
    p.atkCd = 0; p.dashCd = 0; p.comboIdx = 0; p.comboT = 0; p.hurtT = 0; p.iframes = opts.grace ?? 0.45;
    if (opts.full) p.hp = maxHp();
    p.hp = clamp(p.hp, 1, maxHp());
    return p;
  }
  function tilePos(tx, ty) { return { x: tx * T + 8, y: ty * T + 13 }; }
  function tileCenter(tx, ty) { return { x: tx * T + 8, y: ty * T + 8 }; }
  function fitStage() {
    const s = Math.min(window.innerWidth / OUT_W, window.innerHeight / OUT_H);
    document.documentElement.style.setProperty('--s', String(Math.max(0.2, s)));
  }
  function setupCanvas() {
    const c = $('gameCanvas');
    G.ctx = c.getContext('2d');
    G.ctx.imageSmoothingEnabled = false;
  }

  // ============================================================ WORLD HELPERS
  function baseWalkable(tt) { return tt !== 'w'; }
  function tileBlocked(tx, ty, forEnemy = false) {
    const m = G.map;
    if (!m || tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
    if (m.sol[ty][tx] === '1') return true;
    if (m.terr[ty][tx] === 'w') return true;
    for (const b of G.extraBlocks) {
      if (tx >= b.tx && tx < b.tx + b.tw && ty >= b.ty && ty < b.ty + b.th) return true;
    }
    return false;
  }
  function boxBlocked(cx, cy, half = 4, up = 4, down = 1) {
    const pts = [[cx - half, cy - up], [cx + half, cy - up], [cx - half, cy + down], [cx + half, cy + down], [cx, cy - up]];
    for (const [px, py] of pts) if (tileBlocked(Math.floor(px / T), Math.floor(py / T))) return true;
    return false;
  }
  function enemyBoxBlocked(e, cx, cy) {
    const half = (e.def.colHalf || 5) * 0.8;
    return boxBlocked(cx, cy, half, 4, 2);
  }
  function rebuildBlocks() {
    const m = G.map; if (!m) return;
    const out = [];
    for (const ex of m.exits || []) {
      if (ex.require && flameCount() < ex.require && ex.barrier) out.push(ex.barrier);
    }
    if (G.arenaLocked && m.boss && m.boss.gate) out.push(m.boss.gate);
    G.extraBlocks = out;
  }
  function pointBlockedForShot(x, y) {
    if (!G.map) return true;
    return tileBlocked(Math.floor(x / T), Math.floor(y / T), true);
  }
  function portalActive() { return G.mapId === 'shrine' && G.run && G.run.flames.shrine; }

  // ============================================================ MAP LOADING
  function loadMap(id, tx, ty, opts = {}) {
    const m = MAPS[id]; if (!m) return;
    G.mapId = id; G.map = m; G.mapImg = IMG['map_' + id + '.png'];
    G.enemies = []; G.projectiles = []; G.pickups = []; G.particles = []; G.floaters = []; G.pending = [];
    G.boss = null; G.bossActive = false; G.arenaLocked = false; G.wardenStarted = false; G.event = null;
    G.dead = false; G.deathT = 0; G.time = G.time || 0; G.shake = 0; G.flash.a = 0;
    playerInit(tx, ty, { full: opts.full || (G.P && G.P.hp == null), grace: 0.55 });
    if (opts.full) G.P.hp = maxHp();
    G.energy = clamp(G.energy || 0, 0, 100);
    rebuildBlocks();
    // baseline enemies
    for (const e of m.enemies || []) {
      const p = tilePos(e.tx, e.ty);
      G.enemies.push(makeEnemy(e.type, p.x, p.y));
    }
    // ambient motes
    G.ambient = [];
    const n = m.fireflies || 12;
    const cols = id === 'forest' ? ['#c4f5dc', '#8de6de', '#ffe28a', '#f8a9d8'] : id === 'shrine' ? ['#ffc779', '#89dadd', '#ffe6b0'] : ['#fce6a2', '#ffe0a0', '#c4f0e0'];
    for (let i = 0; i < n; i++) {
      G.ambient.push({ x: rand(20, m.w * T - 20), y: rand(20, m.h * T - 20), vx: rand(-5, 5), vy: rand(-4, 4), ph: rand(0, TAU), sp: rand(0.8, 2.1), col: pick(cols), size: Math.random() < 0.25 ? 2 : 1 });
    }
    // camera
    const cw = m.w * T, ch = m.h * T;
    G.cam.x = clamp(G.P.x - VW / 2, 0, Math.max(0, cw - VW));
    G.cam.y = clamp(G.P.y - 42 - VH / 2, 0, Math.max(0, ch - VH));
    G.run.checkpoint = { map: id, tx, ty };
    G.promptKey = ''; G.prompt = null; updatePromptDom(null);
    updateMapChip();
    updateHUD(true);
    updateQuestDom(true);
    if (portalActive()) G.portalFlash = 1;
    sfx('door');
    if (!opts.silent) showBanner('', m.name, '');
    if (!opts.noSave) saveGame();
    drawMinimap();
    AudioSys.setMode(G.phase === 'play' ? (MAP_MUSIC[id] || 'town') : null);
  }
  function updateMapChip() {
    if (!G.map) return;
    $('map-name').textContent = G.map.name;
  }

  // ============================================================ OBJECTIVE
  function objectiveInfo() {
    const r = G.run;
    if (r.flags.endingSeen) return { title: '随意走走' };
    if (!r.flags.metLao) return { title: '去灯塔下找老栎' };
    if (!r.flames.wind) return { title: '风歇原：点亮风灯' };
    if (!r.flames.forest) return { title: '萤木林：古树祭台' };
    if (!r.flames.shrine) return { title: '沉灯古祠：击败无明灯兽' };
    return { title: '回潮灯镇，点亮灯塔' };
  }
  function updateQuestDom(force = false) {
    const q = objectiveInfo();
    if (!force && updateQuestDom._key === q.title) return;
    updateQuestDom._key = q.title;
    $('quest-text').textContent = q.title;
  }
  function objectiveTarget() {
    const r = G.run; if (!r || r.flags.endingSeen) return null;
    if (!r.flags.metLao) return { map: 'town', x: 30 * T + 8, y: 11 * T - 30 };
    if (!r.flames.wind) return { map: 'meadow', x: 15 * T + 8, y: 15 * T - 30 };
    if (!r.flames.forest) return { map: 'forest', x: 24 * T + 8, y: 9 * T - 30 };
    if (!r.flames.shrine) return { map: 'shrine', x: 20 * T + 8, y: 11 * T };
    if (G.mapId === 'shrine') return { map: 'shrine', x: 20 * T + 8, y: 24 * T + 8 };
    return { map: 'town', x: 32 * T + 8, y: 10 * T - 60 };
  }

  // ============================================================ HUD / PROMPT / BANNER
  const HUD = { sig: '', heartsSig: '', questKey: '', modalShopSig: '', bossSig: '' };
  function updateHUD(force = false) {
    if (!G.P || !G.run) return;
    const p = G.P, mx = maxHp(), en = Math.round(G.energy);
    const hs = p.hp + '|' + mx;
    if (force || HUD.heartsSig !== hs) {
      HUD.heartsSig = hs;
      let h = '';
      for (let i = 0; i < mx; i++) h += '<img src="assets/ui_' + (i < p.hp ? 'heart_full' : 'heart_empty') + '.png" alt="">';
      $('hearts').innerHTML = h;
    }
    const fs = [G.run.flames.wind, G.run.flames.forest, G.run.flames.shrine].join('') + G.run.coins + '|' + G.run.atkLvl + G.run.hpUp;
    if (force || HUD.sig !== fs) {
      HUD.sig = fs;
      $('crystal-count').textContent = String(G.run.coins);
      let fl = '';
      for (const k of ['wind', 'forest', 'shrine']) fl += '<img src="assets/' + (G.run.flames[k] ? 'ui_flame.png' : 'ui_flame_empty.png') + '" alt="">';
      $('flame-slots').innerHTML = fl;
    }
    const fill = $('energy-fill');
    fill.style.width = clamp(G.energy, 0, 100).toFixed(1) + '%';
    const row = fill.parentElement.parentElement;
    row.classList.toggle('ready', G.energy >= 100);
    $('energy-ready').textContent = G.energy >= 100 ? '可放' : '待放';
    updateQuestDom(force);
    if (G.shopOpen) updateShopUI();
  }
  function updatePromptDom(action) {
    const el = $('interact-prompt');
    if (!action) { el.classList.remove('show'); G.prompt = null; G.promptKey = ''; return; }
    const key = action.key + '|' + action.label;
    if (key !== G.promptKey) {
      G.promptKey = key;
      $('interact-label').textContent = action.label;
      el.classList.add('show');
    }
    G.prompt = action;
  }
  let toastTimer = 0;
  function showToast(msg, dur = 2400) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), dur);
  }
  let bannerTimer = 0;
  function showBanner(kicker, title, sub) {
    const el = $('banner');
    $('banner-kicker').textContent = kicker || '';
    $('banner-title').textContent = title || '';
    $('banner-sub').textContent = sub || '';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 2700);
  }
  function popEnergyFlash() {
    const row = $('energy-fill').parentElement.parentElement;
    row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash');
  }
  function updateBossBarDom() {
    let show = false, name = '', note = '', ratio = 0, cls = '';
    if (G.phase === 'play' && G.event && G.event.kind === 'wind' && G.event.active) {
      const alive = G.enemies.filter((e) => e.event && !e.dead);
      const total = Math.max(1, G.event.total);
      show = true; name = '风铃下的灯影'; note = '第 ' + (G.event.wave + 1) + ' / ' + G.event.waves + ' 波';
      ratio = clamp((total - alive.length) / total, 0, 1);
    } else if (G.phase === 'play' && G.boss && !G.boss.dead) {
      const b = G.boss, d = b.def;
      show = true; name = d.name + (b.enraged ? ' · 燃' : ''); note = b.type === 'mossbeast' ? '古树祭台' : (b.enraged ? '灯心反燃' : '沉灯古祠');
      ratio = clamp(b.hp / b.maxHp, 0, 1); cls = b.type === 'warden' ? 'warden' : '';
    }
    const el = $('boss-bar');
    el.classList.toggle('show', show);
    el.classList.toggle('warden', cls === 'warden');
    if (!show) { HUD.bossSig = ''; return; }
    const sig = name + '|' + note + '|' + cls;
    if (HUD.bossSig !== sig) {
      HUD.bossSig = sig;
      $('boss-name').textContent = name; $('boss-note').textContent = note;
    }
    $('boss-fill').style.width = (ratio * 100).toFixed(1) + '%';
  }

  // ============================================================ DIALOGUE
  function openDialogue(lines, after = null) {
    if (!lines || !lines.length) { if (after) after(); return; }
    G.keys.clear();
    const norm = lines.map((l) => Array.isArray(l) ? { who: l[0], text: l[1] } : { who: l.who || 'narrator', text: l.text });
    G.dialogue = { lines: norm, idx: 0, shown: 0, acc: 0, after, done: false };
    $('dialogue').classList.add('show');
    $('hud').classList.add('talking');
    updatePromptDom(null);
    renderDialogueLine();
  }
  function renderDialogueLine() {
    const d = G.dialogue; if (!d) return;
    const line = d.lines[d.idx], sp = SPEAKERS[line.who] || SPEAKERS.narrator;
    const box = $('dialogue'), pimg = $('dlg-portrait-img'), pbox = $('dlg-portrait');
    box.classList.toggle('narrator', line.who === 'narrator' || line.who === 'boss' || line.who === 'stone');
    $('dlg-name').textContent = sp.name || '';
    if (sp.sprite) { pimg.src = 'assets/' + sp.sprite; pbox.classList.remove('empty'); }
    else { pbox.classList.add('empty'); pimg.removeAttribute('src'); }
    $('dlg-text').textContent = '';
    $('dlg-count').textContent = (d.idx + 1) + ' / ' + d.lines.length;
    d.shown = 0; d.acc = 0;
  }
  function updateDialogue(dt) {
    const d = G.dialogue; if (!d) return;
    const full = d.lines[d.idx].text;
    if (d.shown < full.length) {
      d.acc += dt * 38;
      const n = Math.min(full.length, Math.floor(d.acc));
      if (n > d.shown) {
        d.shown = n;
        $('dlg-text').textContent = full.slice(0, n);
        if (n % 4 === 0) sfx('talk');
      }
    }
  }
  function advanceDialogue() {
    const d = G.dialogue; if (!d) return;
    const full = d.lines[d.idx].text;
    if (d.shown < full.length) { d.shown = full.length; d.acc = full.length; $('dlg-text').textContent = full; return; }
    d.idx++;
    if (d.idx >= d.lines.length) {
      const after = d.after; G.dialogue = null;
      $('dialogue').classList.remove('show');
      $('hud').classList.remove('talking');
      if (after) { try { after(); } catch (e) { console.error(e); } }
    } else {
      renderDialogueLine();
    }
  }
  function pendingDialogue(delay, lines, after) {
    G.pending.push({ t: delay, fn: () => openDialogue(lines, after) });
  }
  function closeDialogueSilent() { G.dialogue = null; $('dialogue').classList.remove('show'); $('hud').classList.remove('talking'); }

  // ============================================================ MODALS: SHOP / PAUSE
  const SHOP_ATK_COSTS = [12, 18, 26], SHOP_HP_COSTS = [10, 16];
  function openShop() {
    G.shopOpen = true; G.keys.clear();
    $('shop').classList.add('show');
    updateShopUI();
  }
  function closeShop() { G.shopOpen = false; $('shop').classList.remove('show'); }
  function updateShopUI() {
    const r = G.P ? G.run : null; if (!r) return;
    $('shop-crystals').textContent = String(r.coins);
    const aMax = r.atkLvl >= 3, aCost = aMax ? 0 : SHOP_ATK_COSTS[r.atkLvl];
    $('buy-atk').querySelector('b').textContent = aMax ? '满' : String(aCost);
    $('buy-atk').disabled = aMax || r.coins < aCost;
    const hMax = r.hpUp >= 2, hCost = hMax ? 0 : SHOP_HP_COSTS[r.hpUp];
    $('buy-hp').querySelector('b').textContent = hMax ? '满' : String(hCost);
    $('buy-hp').disabled = hMax || r.coins < hCost;
    const needHeal = G.P.hp < maxHp();
    $('buy-heal').querySelector('b').textContent = '4';
    $('buy-heal').disabled = !needHeal || r.coins < 4;
  }
  function flashShopTip(msg, good = false) {
    const el = $('shop-tip'); el.textContent = msg; el.classList.toggle('flash', good);
    clearTimeout(flashShopTip._t); flashShopTip._t = setTimeout(() => { el.textContent = ''; el.classList.remove('flash'); }, 1600);
  }
  function buyItem(kind) {
    const r = G.run; if (!r) return;
    if (kind === 'atk') {
      if (r.atkLvl >= 3) return sfx('deny');
      const cost = SHOP_ATK_COSTS[r.atkLvl];
      if (r.coins < cost) { flashShopTip('雾晶不够。'); return sfx('deny'); }
      r.coins -= cost; r.atkLvl++; sfx('buy'); spawnBurst(G.P.x, G.P.y - 12, ['#ffe3a8', '#9de4dc', '#fff6db'], 12, 45);
      flashShopTip('剑刃 +1。', true); saveGame(); updateHUD(true);
    } else if (kind === 'hp') {
      if (r.hpUp >= 2) return sfx('deny');
      const cost = SHOP_HP_COSTS[r.hpUp];
      if (r.coins < cost) { flashShopTip('雾晶不够。'); return sfx('deny'); }
      r.coins -= cost; r.hpUp++; G.P.hp = maxHp(); sfx('buy'); sfx('heart'); spawnBurst(G.P.x, G.P.y - 12, ['#ffb09c', '#ffe6ae', '#9de4dc'], 14, 50);
      flashShopTip('生命上限 +1。', true); saveGame(); updateHUD(true);
    } else if (kind === 'heal') {
      if (G.P.hp >= maxHp()) return sfx('deny');
      if (r.coins < 4) { flashShopTip('雾晶不够。'); return sfx('deny'); }
      r.coins -= 4; G.P.hp = maxHp(); sfx('heart'); spawnBurst(G.P.x, G.P.y - 12, ['#b9f0dd', '#ffe6ae'], 10, 38);
      flashShopTip('生命回满。', true); saveGame(); updateHUD(true);
    }
  }
  function openPause() {
    if (G.phase !== 'play' || G.dialogue || G.transitioning || G.dead) return;
    G.paused = true; G.keys.clear(); $('pause').classList.add('show');
    $('btn-pause-sound').textContent = AudioSys.muted ? '声音：关' : '声音：开';
  }
  function closePause() { G.paused = false; $('pause').classList.remove('show'); }
  function closeOverlays() {
    if (G.shopOpen) closeShop();
    else if (G.paused) closePause();
  }

  // ============================================================ INPUT
  const KEY_MOVE = {
    KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };
  function setupInput() {
    window.addEventListener('keydown', (e) => {
      const c = e.code;
      if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault();
      if (KEY_MOVE[c]) G.keys.add(c);
      if (e.repeat) return;
      if (c === 'KeyM') { toggleSound(); return; }
      if (G.phase === 'title') {
        if (c === 'Enter' && !$('howto').classList.contains('show')) {
          if (!$('btn-continue').hidden) continueGame(); else startNewGame();
        } else if (c === 'Escape') closeHowto();
        return;
      }
      if (G.phase === 'ending') return;
      if (G.paused || G.shopOpen) { if (c === 'Escape') closeOverlays(); return; }
      if (G.transitioning) return;
      if (G.dead) return;
      if (G.dialogue) { if (c === 'KeyE' || c === 'Space' || c === 'Enter') advanceDialogue(); return; }
      if (c === 'Escape') { openPause(); return; }
      if (G.phase !== 'play') return;
      if (c === 'KeyJ' || c === 'Space') playerAttack();
      else if (c === 'KeyK' || c === 'ShiftLeft' || c === 'ShiftRight') playerDash();
      else if (c === 'KeyL') playerBurst();
      else if (c === 'KeyE') tryInteract();
    });
    window.addEventListener('keyup', (e) => { if (KEY_MOVE[e.code]) G.keys.delete(e.code); });
    window.addEventListener('blur', () => { if (G.keys) G.keys.clear(); });
    $('dialogue').addEventListener('click', () => { if (G.dialogue) advanceDialogue(); });
    $('gameCanvas').addEventListener('pointerdown', () => { /* keyboard game; click reserved for focus */ });
  }
  function setupButtons() {
    $('btn-new').addEventListener('click', () => { AudioSys.unlock(); startNewGame(); });
    $('btn-continue').addEventListener('click', () => { AudioSys.unlock(); continueGame(); });
    $('btn-howto').addEventListener('click', () => { AudioSys.unlock(); openHowto(); });
    $('btn-howto-close').addEventListener('click', closeHowto);
    $('howto').addEventListener('click', (e) => { if (e.target === $('howto')) closeHowto(); });
    $('title-sound').addEventListener('click', toggleSound);
    $('btn-sound').addEventListener('click', toggleSound);
    $('btn-pause-sound').addEventListener('click', toggleSound);
    $('btn-pause').addEventListener('click', openPause);
    $('btn-resume').addEventListener('click', closePause);
    $('btn-quit-title').addEventListener('click', () => { saveGame(); closePause(); fadeTo(() => { setScene('title'); G.phase = 'title'; G.keys.clear(); refreshTitle(); }); });
    $('btn-shop-close').addEventListener('click', closeShop);
    $('buy-atk').addEventListener('click', () => buyItem('atk'));
    $('buy-hp').addEventListener('click', () => buyItem('hp'));
    $('buy-heal').addEventListener('click', () => buyItem('heal'));
    $('btn-roam').addEventListener('click', () => {
      G.run.flags.endingSeen = true; saveGame();
      fadeTo(() => { setScene('game'); G.phase = 'play'; G.P.hp = Math.max(G.P.hp, Math.min(maxHp(), 4)); playerInit(32, 11, { dir: 'down' }); G.cam.x = clamp(G.P.x - VW / 2, 0, 768 - VW); G.cam.y = clamp(G.P.y - 42 - VH / 2, 0, 512 - VH); rebuildBlocks(); updateHUD(true); });
    });
    $('btn-title').addEventListener('click', () => {
      fadeTo(() => { setScene('title'); G.phase = 'title'; G.keys.clear(); AudioSys.setMode('title'); refreshTitle(); });
    });
    $('minimap').addEventListener('click', () => {});
  }

  // ============================================================ FADES & FLOW
  function fadeTo(fn, after = null) {
    if (G.transitioning) return;
    G.transitioning = true; G.keys.clear();
    const f = $('fade'); f.classList.add('on');
    setTimeout(() => {
      try { if (fn) fn(); } catch (e) { console.error(e); }
      setTimeout(() => {
        f.classList.remove('on'); G.transitioning = false;
        if (after) { try { after(); } catch (e) { console.error(e); } }
      }, 190);
    }, 210);
  }
  function startNewGame() {
    eraseSave();
    G.run = defaultRun();
    G.P = makePlayer(); G.P.hp = maxHp(); G.energy = 0;
    AudioSys.unlock(); AudioSys.setMode('town');
    fadeTo(() => {
      setScene('game'); G.phase = 'play';
      G.time = 0; G.run.playTime = 0;
      loadMap('town', 27, 22, { silent: true, noSave: true });
      pendingDialogue(0.2, [
        ['narrator', '潮灯塔灭了。三缕灯焰散在镇外。'],
        ['hero', '……我去找回来。'],
      ], () => { G.run.flags.introDone = true; saveGame(); updateQuestDom(true); });
      saveGame();
    });
  }
  function continueGame() {
    const s = readSave(); if (!s) { startNewGame(); return; }
    G.run = mergeRun(s);
    G.P = makePlayer(); G.P.hp = maxHp(); G.energy = 0;
    AudioSys.unlock();
    const cp = G.run.checkpoint;
    const m = MAPS[cp.map] || MAPS.town; const tx = MAPS[cp.map] ? cp.tx : 27, ty = MAPS[cp.map] ? cp.ty : 22;
    G.time = G.run.playTime || 0;
    fadeTo(() => {
      setScene('game'); G.phase = 'play';
      loadMap(m.id, tx, ty, { silent: false, full: true });
    });
  }
  function triggerEnding() {
    if (G.phase !== 'play' || G.transitioning) return;
    G.run.flags.endingSeen = true;
    sfx('flame');
    G.flash = { a: 0.85, color: '#ffe7b3' };
    fadeTo(() => {
      $('scene-ending').classList.add('active'); $('scene-game').classList.remove('active'); $('scene-title').classList.remove('active');
      G.phase = 'ending'; G.keys.clear(); AudioSys.setMode('ending');
      $('end-time').textContent = formatTime(G.run.playTime);
      $('end-kills').textContent = String(G.run.kills);
      $('end-crystals').textContent = String(G.run.coins);
      $('end-deaths').textContent = String(G.run.deaths);
      saveGame();
    });
  }
  function formatTime(sec) {
    const s = Math.max(0, Math.round(sec)); const m = Math.floor(s / 60); const ss = s % 60;
    return String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  }

  // ============================================================ ENEMIES / SPAWN
  function makeEnemy(type, x, y, opts = {}) {
    const def = ETYPE[type];
    const e = {
      id: uidCounter++, type, def, x, y, homeX: x, homeY: y, hp: def.hp, maxHp: def.hp,
      t: rand(0, 8), state: 'idle', stateT: 0, cd: rand(0.6, 1.6), facing: 1, hurtFlash: 0, hitT: 0,
      knockX: 0, knockY: 0, stunT: 0, dead: false, event: !!opts.event, summon: !!opts.summon, boss: !!def.boss,
      enraged: false, blocked: false, dirx: 0, diry: 0, castKind: null, fanLeft: 0, fanT: 0, hpBarT: 0, spawnT: 0.25,
      wanderT: rand(1, 3), wanderAng: rand(0, TAU), summonedAt: [0, 0], summonDone: false, leashed: false,
    };
    if (type === 'mossbeast') { e.hp = opts.hp || 86; e.maxHp = e.hp; e.cd = 1.4; e.state = 'idle'; }
    if (type === 'warden') { e.hp = opts.hp || 168; e.maxHp = e.hp; e.actionT = 1.2; e.phase = 'idle'; e.rotation = 0; }
    return e;
  }
  function findFreeSpotNear(x, y, rMin = 26, rMax = 70) {
    for (let i = 0; i < 28; i++) {
      const ang = rand(0, TAU), rr = rand(rMin, rMax);
      const nx = clamp(x + Math.cos(ang) * rr, 16, G.map.w * T - 16), ny = clamp(y + Math.sin(ang) * rr * 0.7, 16, G.map.h * T - 16);
      if (!boxBlocked(nx, ny, 5, 4, 2)) return { x: nx, y: ny };
    }
    return { x, y };
  }
  function spawnPuff(x, y, color = '#b9e9e3', n = 8, speed = 34) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(8, speed);
      G.particles.push({ x, y: y - 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.65 - 6, life: rand(0.28, 0.55), max: 0.55, size: pick([1, 2, 2]), col: color, drag: 3, grav: 8 });
    }
  }
  function spawnBurst(x, y, cols, n = 14, speed = 60) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(0.25, 1) * speed;
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.8 - 8, life: rand(0.3, 0.7), max: 0.7, size: pick([1, 2, 2, 3]), col: pick(cols), drag: 2.6, grav: 24, glow: true });
    }
  }
  function floatText(x, y, text, col = '#fff3d6', big = false) {
    G.floaters.push({ x: x + rand(-3, 3), y, text: String(text), col, t: 0, life: big ? 0.9 : 0.65, big });
  }
  function spawnPickup(kind, x, y) {
    const a = rand(0, TAU), s = rand(18, 46);
    G.pickups.push({ type: kind, x, y: y - 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.65, z: rand(3, 10), vz: rand(40, 70), t: 0, taken: false });
  }
  function dropLoot(e) {
    const def = e.def;
    const n = e.boss ? (e.type === 'warden' ? 18 : 12) : (2 + ((Math.random() * 3) | 0));
    for (let i = 0; i < n; i++) spawnPickup('crystal', e.x + rand(-8, 8), e.y - rand(2, 10));
    const hearts = e.boss ? 2 : (Math.random() < 0.17 ? 1 : 0);
    for (let i = 0; i < hearts; i++) spawnPickup('heart', e.x + rand(-6, 6), e.y - 2);
  }

  // ============================================================ PLAYER ACTIONS
  function playerAttack() {
    const P = G.P; if (!P || P.atkCd > 0 || P.dash) return;
    P.comboIdx = (P.comboT > 0) ? (P.comboIdx + 1) % 3 : 0;
    if (P.comboT <= 0) P.comboIdx = 0;
    P.comboT = 0.72;
    const heavy = P.comboIdx === 2;
    P.attack = { t: 0, dur: heavy ? 0.34 : 0.27, heavy, hit: new Set(), active: 0, dir: P.dir, angle: DIR_ANG[P.dir], sfxPlayed: false };
    P.atkCd = heavy ? 0.4 : 0.27;
    if (!G.dialogue) sfx('swing', heavy ? 2 : P.comboIdx);
  }
  function attackHitTest() {
    const P = G.P, a = P.attack; if (!a) return;
    const v = DIRV[a.dir], heavy = a.heavy;
    const cx = P.x + v[0] * (heavy ? 17 : 14), cy = P.y - 10 + v[1] * (heavy ? 17 : 14);
    const reach = heavy ? 26 : 22;
    // enemies
    for (const e of G.enemies) {
      if (e.dead || a.hit.has(e.id)) continue;
      const ex = e.x, ey = e.y - e.def.h * 0.5;
      const dx = ex - cx, dy = ey - cy, dd = Math.hypot(dx, dy);
      const rr = reach + e.def.r + (heavy ? 2 : 0);
      if (dd > rr) continue;
      // directional feel: for the small arc, also allow anything mostly in front of the body
      const relx = ex - P.x, rely = ey - (P.y - 10);
      if (relx * v[0] + rely * v[1] < -8) continue;
      a.hit.add(e.id);
      const dmg = Math.round(atkValue() * (heavy ? 1.7 : 1));
      damageEnemy(e, dmg, v[0], v[1], heavy);
    }
    // cut the projectiles in range
    for (const p of G.projectiles) {
      if (p.dead) continue;
      const dx = p.x - cx, dy = p.y - cy;
      if (Math.hypot(dx, dy) < reach + p.r + 2) {
        p.dead = true; spawnBurst(p.x, p.y, ['#ffe4a3', '#fff5d9', '#a4e9e1'], 5, 30); sfx('pickup');
      }
    }
  }
  function damageEnemy(e, dmg, dx, dy, heavy, quiet = false) {
    if (e.dead) return;
    if (e.spawnT > 0.12) { e.spawnT = 0.02; }
    e.hp -= dmg; e.hurtFlash = 0.13; e.hpBarT = 2.4;
    const kb = e.boss ? (e.type === 'mossbeast' ? 26 : 12) : (heavy ? 155 : 85);
    e.knockX += dx * kb; e.knockY += dy * kb;
    const hy = e.y - e.def.h - 12;
    if (!quiet) {
      floatText(e.x, hy, dmg, heavy ? '#ffe7a8' : '#fff7e3', heavy);
      sfx(e.boss ? 'bossHit' : 'hit', heavy);
      spawnBurst(e.x + dx * 6, e.y - e.def.h * 0.5, heavy ? ['#ffeac0', '#ffd083', '#fff8e6'] : ['#fff4d8', '#ffd695'], heavy ? 11 : 6, heavy ? 65 : 42);
      addEnergy(heavy ? 9 : 6);
      if (heavy) { G.shake = Math.max(G.shake, 2.4); popEnergyFlash(); }
    }
    if (e.type === 'warden' && !e.enraged && e.hp <= e.maxHp * 0.55) {
      e.enraged = true; e.hp = Math.max(e.hp, 1);
      G.shake = Math.max(G.shake, 4.5); G.flash = { a: 0.32, color: '#ffb08a' };
      showBanner('无明灯兽', '灯心反燃', '');
      sfx('roar'); e.actionT = Math.min(e.actionT, 0.5);
    }
    if (e.hp <= 0) killEnemy(e, dx, dy);
  }
  function killEnemy(e, dx = 0, dy = 0) {
    if (e.dead) return;
    e.dead = true; e.hp = 0;
    G.run.kills++;
    const cols = e.type === 'mist' ? ['#8e9cc9', '#c7d3ef', '#ffe6a3'] : e.type === 'windling' ? ['#ffe2a0', '#a2e6e0', '#fff4d0'] : e.type === 'thorn' ? ['#b8cd99', '#e1c98f', '#f6b18f'] : ['#c6f0c9', '#ffe5a4', '#b0e4dd'];
    spawnBurst(e.x, e.y - e.def.h * 0.5, cols, e.boss ? 34 : 14, e.boss ? 95 : 60);
    dropLoot(e);
    G.shake = Math.max(G.shake, e.boss ? 6 : 1.8);
    sfx('kill');
    if (e.type === 'warden') onWardenKilled(e);
    else if (e.type === 'mossbeast') onMossbeastKilled(e);
    // clean up summons when their boss is gone
    if (e.boss) for (const o of G.enemies) { if (o.summon && !o.dead && o !== e) { o.dead = true; spawnPuff(o.x, o.y, '#d9e8df', 6); } }
  }
  function playerDash() {
    const P = G.P;
    if (!P || P.dashCd > 0 || P.dash) return;
    let dx = 0, dy = 0;
    for (const k of G.keys) { if (KEY_MOVE[k]) { dx += KEY_MOVE[k][0]; dy += KEY_MOVE[k][1]; } }
    if (!dx && !dy) { const v = DIRV[P.dir]; dx = v[0]; dy = v[1]; }
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    if (Math.abs(dx) > Math.abs(dy)) P.dir = dx > 0 ? 'right' : 'left'; else P.dir = dy > 0 ? 'down' : 'up';
    P.dash = { t: 0, dur: 0.17, dx, dy };
    P.dashCd = 0.72; P.iframes = Math.max(P.iframes, 0.34); P.attack = null;
    sfx('dash');
    spawnPuff(P.x, P.y, '#a8e2dc', 7, 26);
  }
  function playerBurst() {
    const P = G.P;
    if (!P) return;
    if (G.energy < 100) { showToast('灯辉不足。', 1200); sfx('deny'); return; }
    G.energy = 0;
    const R = 86;
    G.flash = { a: 0.5, color: '#ffe6ad' }; G.shake = Math.max(G.shake, 5.5);
    sfx('burst');
    spawnBurst(P.x, P.y - 10, ['#fff4cf', '#ffd58a', '#9fe9df', '#ffffff'], 34, 110);
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - P.x, (e.y - e.def.h * 0.5) - (P.y - 10));
      if (d <= R + e.def.r) {
        e.stunT = Math.max(e.stunT, e.boss ? 1.7 : 2.7);
        e.state = 'idle'; e.stateT = 0;
        if (e.type === 'mossbeast' || e.type === 'warden') { e.cd = Math.max(e.cd || 0, 0.8); if (e.type === 'warden') e.actionT = Math.max(e.actionT || 0, 0.9); }
        damageEnemy(e, 10 + atkValue() * 2, Math.sign(e.x - P.x) || 1, -0.2, true, true);
        floatText(e.x, e.y - e.def.h - 16, 10 + atkValue() * 2, '#ffe7a8', true);
      }
    }
    for (const p of G.projectiles) {
      if (!p.dead && Math.hypot(p.x - P.x, p.y - (P.y - 10)) < R + 4) { p.dead = true; spawnPuff(p.x, p.y, '#ffe5a8', 4, 24); }
    }
    G.burstFx = { t: 0, x: P.x, y: P.y - 10, r: R };
    popEnergyFlash(); updateHUD();
  }
  function damagePlayer(amount, srcX = null, srcY = null, kind = 'hit') {
    const P = G.P; if (!P || G.dead || G.god) return false;
    if (P.iframes > 0) return false;
    P.hp -= amount; P.iframes = 0.95; P.hurtT = 0.28;
    if (srcX != null) {
      const dx = P.x - srcX, dy = P.y - srcY, d = Math.hypot(dx, dy) || 1;
      P.kx += (dx / d) * (kind === 'heavy' ? 150 : 105); P.ky += (dy / d) * (kind === 'heavy' ? 120 : 80);
    }
    G.shake = Math.max(G.shake, kind === 'heavy' ? 5.5 : 3.4);
    P.comboT = 0;
    floatText(P.x, P.y - 38, '-' + amount, '#ff9c87', true);
    spawnBurst(P.x, P.y - 14, ['#ffb39b', '#ffe1c2', '#f07866'], 9, 48);
    sfx('hurt');
    if (P.hp <= 0) { P.hp = 0; startDeath(); }
    updateHUD();
    return true;
  }
  function startDeath() {
    if (G.dead) return;
    G.dead = true; G.deathT = 0; G.respawned = false; G.run.deaths++;
    G.keys.clear(); G.event = null; G.boss = null; G.bossActive = false; G.arenaLocked = false; G.pending = [];
    closeDialogueSilent(); G.projectiles = [];
    sfx('bossDie');
  }

  // ============================================================ INTERACTIONS
  function closestAction() {
    if (!G.P || G.dialogue || G.shopOpen || G.paused || G.transitioning || G.dead || G.phase !== 'play') return null;
    const m = G.map, P = G.P; const cand = [];
    const add = (type, key, x, y, radius, label, data) => { const d = Math.hypot(P.x - x, P.y - y); if (d <= radius) cand.push({ type, key, x, y, d, label, data }); };
    for (const n of m.npcs || []) { const p = tilePos(n.tx, n.ty); add('npc', 'npc:' + n.id, p.x, p.y, 27, '交谈 · ' + n.name, n); }
    for (const s of m.signs || []) { const p = tilePos(s.tx, s.ty); add('sign', 'sign:' + s.tx + ',' + s.ty, p.x, p.y, 26, '读一读路牌', s); }
    for (const c of m.chests || []) { if (G.run.chests[c.id]) continue; const p = tilePos(c.tx, c.ty); add('chest', 'chest:' + c.id, p.x, p.y, 26, '打开木箱', c); }
    for (const b of m.beacons || []) {
      if (G.run.flames[b.id]) continue;
      if (G.event || (G.boss && !G.boss.dead)) continue;
      const p = tilePos(b.tx, b.ty); add('beacon', 'beacon:' + b.id, p.x, p.y, 30, b.id === 'wind' ? '触碰风灯座' : '触碰林灯座', b);
    }
    if (portalActive() && m.portal) { const p = tilePos(m.portal.tx, m.portal.ty); add('portal', 'portal', p.x, p.y - 4, 26, '回镇', m.portal); }
    if (m.lighthouse) {
      const lh = m.lighthouse; const p = tilePos(lh.tx, lh.ty);
      add('lighthouse', 'lighthouse', p.x, p.y - 4, 32, flameCount() >= 3 && !G.run.flags.endingSeen ? '点亮灯塔' : '查看灯塔', lh);
    }
    if (cand.length) { cand.sort((a, b) => a.d - b.d); return cand[0]; }
    return null;
  }
  function tryInteract() {
    if (G.phase !== 'play' || G.dialogue || G.shopOpen || G.paused || G.transitioning || G.dead) return;
    const a = closestAction(); if (!a) return;
    doAction(a);
  }
  function doAction(a) {
    const m = G.map, P = G.P;
    G.keys.clear();
    if (a.type === 'npc') {
      if (a.data.id === 'lao') talkLao();
      else if (a.data.id === 'xiaotao') talkXiaotao();
      else if (a.data.id === 'ahe') talkAhe();
      else if (a.data.id === 'alan') talkAlan();
      return;
    }
    if (a.type === 'sign') { openDialogue([['narrator', a.data.text]]); return; }
    if (a.type === 'chest') {
      const c = a.data; G.run.chests[c.id] = true;
      G.run.coins += c.crystals; let heal = 0;
      if (c.heal) { heal = Math.min(2, maxHp() - P.hp); P.hp += heal; }
      sfx('open'); sfx('pickup'); spawnBurst(a.x, a.y - 8, ['#ffe7b0', '#9fe8e0', '#fff7df'], 16, 55);
      addEnergy(10); saveGame(); updateHUD(true);
      showToast(`+${c.crystals} 雾晶${c.heal && heal > 0 ? ' · 灯露' : ''}`, 1600);
      return;
    }
    if (a.type === 'beacon') {
      if (a.data.id === 'wind') interactWindBeacon(a.data);
      else if (a.data.id === 'forest') interactForestBeacon(a.data);
      return;
    }
    if (a.type === 'portal') {
      if (!portalActive()) return;
      sfx('flame'); G.flash = { a: 0.45, color: '#b9f0e3' };
      fadeTo(() => {
        loadMap('town', 32, 11, { fromPortal: true, silent: true });
      });
      return;
    }
    if (a.type === 'lighthouse') {
      const need = flameCount();
      if (G.run.flags.endingSeen) {
        openDialogue([['narrator', '灯亮着。']]);
      } else if (need < 3) {
        openDialogue([['narrator', '还差 ' + (3 - need) + ' 缕灯焰。']]);
      } else {
        sfx('flame');
        G.flash = { a: 0.6, color: '#ffe8b6' };
        openDialogue([
          ['lao', '……你听。潮声退了。'],
          ['narrator', '灯亮了。'],
        ], () => triggerEnding());
      }
      return;
    }
  }
  function talkLao() {
    const r = G.run, f = flameCount();
    if (r.flags.endingSeen) {
      openDialogue([['lao', '灯亮着，去歇会儿吧。']]);
      return;
    }
    if (!r.flags.metLao) {
      openDialogue([
        ['lao', '潮灯塔灭了，三缕灯焰散在镇外。'],
        ['lao', '风灯在风歇原的风车下，林灯在萤木林的古树祭台，地灯在沉灯古祠。'],
        ['lao', '找回来，点亮灯塔。'],
      ], () => {
        r.flags.metLao = true; saveGame(); updateQuestDom(true);
        addEnergy(30); updateHUD();
      });
      return;
    }
    if (f === 0) openDialogue([['lao', '风灯在风歇原的风车下。顺着土路往西北走。']]);
    else if (f === 1) openDialogue([['lao', '还差林灯、地灯。林灯在萤木林。']]);
    else if (f === 2) openDialogue([['lao', '只差地灯。古祠在萤木林北边。']]);
    else openDialogue([['lao', '去点亮灯塔。']]);
  }
  function talkXiaotao() {
    const firstTime = !G.run.flags.metXiaotao;
    const lines = firstTime ? [['xiaotao', '雾晶换升级。']] : [['xiaotao', '要什么？']];
    openDialogue(lines, () => { G.run.flags.metXiaotao = true; saveGame(); openShop(); });
  }
  function talkAhe() {
    const r = G.run, P = G.P;
    if (!r.flags.stew) {
      r.flags.stew = true; P.hp = maxHp(); saveGame(); updateHUD(true);
      openDialogue([['ahe', '喝碗麦汤吧。']], () => showToast('生命回满。', 1400));
    } else {
      openDialogue([['ahe', '棘鼠冲撞前会伏身，看准了再闪。']]);
    }
  }
  function talkAlan() {
    openDialogue([['alan', '闪避穿弹，灯爆清场。']]);
  }

  // ============================================================ BEACON EVENTS
  function interactWindBeacon(b) {
    if (G.run.flames.wind) return;
    G.event = { kind: 'wind', active: true, wave: 0, waves: 2, nextT: 0.55, total: 3, started: false };
    G.energy = Math.max(G.energy, 55); updateHUD();
    spawnWindWave(0);
  }
  function spawnWindWave(i) {
    const m = G.map, b = (m.beacons || []).find((x) => x.id === 'wind'); if (!b) return;
    const bp = tilePos(b.tx, b.ty);
    const list = (m.boss.waves[i] || []).slice();
    G.pendingEnemies = [];
    let added = 0;
    for (const type of list) {
      const s = findFreeSpotNear(bp.x, bp.y, 38, 78);
      const e = makeEnemy(type, s.x, s.y, { event: true });
      e.spawnT = 0.35; G.enemies.push(e); added++;
      spawnPuff(s.x, s.y, '#b7e9df', 10, 36);
    }
    G.event.wave = i; G.event.total = Math.max(1, added); G.event.nextT = 0.5;
    sfx('door'); G.shake = Math.max(G.shake, 2);
    showToast(`第 ${i + 1} / ${G.event.waves} 波`, 1200);
  }
  function updateWindEvent(dt) {
    if (!G.event || G.event.kind !== 'wind' || !G.event.active) return;
    const alive = G.enemies.some((e) => e.event && !e.dead);
    if (!alive) {
      G.event.nextT -= dt;
      if (G.event.nextT <= 0) {
        if (G.event.wave + 1 < G.event.waves) {
          spawnWindWave(G.event.wave + 1);
        } else {
          G.event = null;
          grantFlame('wind');
        }
      }
    }
  }
  function interactForestBeacon(b) {
    if (G.run.flames.forest) return;
    if (G.boss) return;
    startMossbeast();
  }
  function startMossbeast() {
    if (G.run.flames.forest || G.boss) return;
    const b = G.map.boss; if (!b) return;
    const pos = tilePos(b.tx, b.ty);
    const e = makeEnemy('mossbeast', pos.x, pos.y, { hp: b.hp || 86 });
    e.spawnT = 0.45; e.cd = 1.4; e.state = 'idle';
    G.enemies.push(e); G.boss = e; G.bossActive = true;
    sfx('roar'); G.shake = Math.max(G.shake, 4);
    spawnBurst(e.x, e.y - 12, ['#a8dcab', '#e0cf97', '#8dcbb6'], 26, 80);
    showBanner('', '苔甲兽', '');
  }
  function onMossbeastKilled(e) {
    G.boss = null; G.bossActive = false;
    if (G.run.flames.forest) return;
    grantFlame('forest', { quietDialogue: true });
    showToast('北边雾墙散了。', 1600);
  }
  function startWardenEncounter() {
    if (G.run.flames.shrine || G.wardenStarted) return;
    G.wardenStarted = true; G.arenaLocked = true; rebuildBlocks();
    showBanner('', '无明灯兽', '');
    spawnWarden();
  }
  function spawnWarden() {
    const b = G.map.boss; if (!b) return;
    const pos = tilePos(b.tx, b.ty);
    const e = makeEnemy('warden', pos.x, pos.y, { hp: b.hp || 168 });
    e.spawnT = 0.6; e.actionT = 1.1; e.phase = 'idle';
    G.enemies.push(e); G.boss = e; G.bossActive = true;
    sfx('roar'); G.shake = Math.max(G.shake, 5);
    G.flash = { a: 0.35, color: '#cfb7ff' };
    spawnBurst(e.x, e.y - 16, ['#9b8fe6', '#8fe3e6', '#ffe4a5', '#ff9b9b'], 32, 90);
  }
  function onWardenKilled(e) {
    G.boss = null; G.bossActive = false; G.arenaLocked = false; rebuildBlocks();
    G.projectiles = [];
    grantFlame('shrine', { quietDialogue: true });
    showToast('归潮灯阵亮了。', 1800);
    G.portalFlash = 1;
  }
  function grantFlame(id, opts = {}) {
    if (G.run.flames[id]) return;
    G.run.flames[id] = true;
    G.energy = 100; updateHUD(true); rebuildBlocks(); saveGame();
    const titles = { wind: '风灯焰', forest: '林灯焰', shrine: '地灯焰' };
    sfx('flame'); G.flash = { a: 0.45, color: id === 'shrine' ? '#ffe7b4' : '#c9f0df' };
    showBanner('', titles[id] || '灯焰', '');
    sfx('door');
    // particle fountain around the player
    if (G.P) { for (let i = 0; i < 26; i++) { const a = rand(0, TAU), s = rand(10, 70); G.particles.push({ x: G.P.x, y: G.P.y - 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - rand(10, 40), life: rand(0.5, 1.1), max: 1.1, size: pick([1, 2, 2]), col: pick(['#ffe9a9', '#fff6d8', '#a8eadf']), drag: 1.6, grav: 42, glow: true }); } }
    updateQuestDom(true); updateHUD(true);
  }

  // ============================================================ UPDATE: PLAY
  function updatePlay(dt) {
    const P = G.P, m = G.map; if (!P || !m) return;
    G.time += dt; G.run.playTime = G.time;
    G.glyphT += dt;
    // pending world events
    for (let i = G.pending.length - 1; i >= 0; i--) {
      const pe = G.pending[i]; pe.t -= dt;
      if (pe.t <= 0 && !G.dialogue && !G.dead) { G.pending.splice(i, 1); try { pe.fn(); } catch (e) { console.error(e); } }
    }
    if (G.dead) {
      G.deathT += dt;
      if (G.deathT > 0.8 && !G.respawned) {
        G.respawned = true;
        const cp = G.run.checkpoint || { map: 'town', tx: 27, ty: 22 };
        saveGame();
        fadeTo(() => {
          G.dead = false;
          G.P.hp = maxHp(); G.P.energy = 0; G.energy = Math.min(G.energy, 65);
          loadMap(cp.map, cp.tx, cp.ty, { respawn: true, silent: true });
          showToast('回到落脚点。', 1400);
        });
      }
      return;
    }
    // timers
    P.atkCd = Math.max(0, P.atkCd - dt);
    P.comboT = Math.max(0, P.comboT - dt);
    P.dashCd = Math.max(0, P.dashCd - dt);
    P.iframes = Math.max(0, P.iframes - dt);
    P.hurtT = Math.max(0, P.hurtT - dt);
    if (P.iframes <= 0 && P.hp < maxHp() && !G.enemies.some((e) => !e.dead && e.hitT > 0)) { /* no passive regen */ }

    // ---------- player movement ----------
    let ix = 0, iy = 0;
    if (!G.transitioning) {
      for (const k of G.keys) { const v = KEY_MOVE[k]; if (v) { ix += v[0]; iy += v[1]; } }
    }
    if (ix && iy) { ix *= 0.7071; iy *= 0.7071; }
    const movingInput = (ix !== 0 || iy !== 0);
    // dash
    if (P.dash) {
      P.dash.t += dt;
      const step = 192 * dt;
      movePlayerBy(P.dash.dx * step, P.dash.dy * step);
      P.trail.push({ x: P.x, y: P.y, dir: P.dir, t: 0.22 });
      if (P.dash.t >= P.dash.dur) P.dash = null;
    } else if (P.attack) {
      P.attack.t += dt;
      if (P.attack.t >= 0.04 && P.attack.t <= 0.17) attackHitTest();
      // a small step with the swing for feel
      movePlayerBy(ix * 30 * dt, iy * 30 * dt);
      if (P.attack.t >= P.attack.dur) P.attack = null;
    } else if (movingInput) {
      const sp = 68;
      movePlayerBy(ix * sp * dt, iy * sp * dt);
      // facing prefers the horizontal when both are held, else last axis
      if (Math.abs(ix) >= Math.abs(iy) && ix !== 0) P.dir = ix > 0 ? 'right' : 'left';
      else if (iy !== 0) P.dir = iy > 0 ? 'down' : 'up';
    }
    // knockback
    if (Math.abs(P.kx) + Math.abs(P.ky) > 1) {
      movePlayerBy(P.kx * dt, P.ky * dt);
      const f = Math.exp(-9 * dt); P.kx *= f; P.ky *= f;
    } else { P.kx = 0; P.ky = 0; }
    // walk animation flags
    P.moving = movingInput && !P.dash;
    if ((movingInput || P.dash) && !P.attack) {
      P.animPhase += dt * (P.dash ? 15 : 9.2);
      if (P.animPhase - (P._lastStep || 0) > 2.1) { P._lastStep = P.animPhase; }
    } else if (!movingInput) {
      P.animPhase = 0;
    }
    for (const t of P.trail) t.t -= dt;
    P.trail = P.trail.filter((t) => t.t > 0);

    // ---------- exits ----------
    if (!G.event && !G.boss && !G.transitioning && !G.dialogue) {
      for (const ex of m.exits || []) {
        if (P.x >= ex.tx * T && P.x < (ex.tx + ex.tw) * T && P.y >= ex.ty * T && P.y < (ex.ty + ex.th) * T) {
          if (ex.require && flameCount() < ex.require) {
            showToast('还差灯焰。', 1200);
          } else {
            const to = ex.to; const sp = ex.spawn.slice();
            fadeTo(() => { loadMap(to, sp[0], sp[1], {}); });
          }
          break;
        }
      }
    }
    // locked barrier bump hint
    if (!G.boss && !G.event) {
      for (const ex of m.exits || []) {
        if (ex.require && flameCount() < ex.require && ex.barrier) {
          const bx = (ex.barrier.tx + ex.barrier.tw / 2) * T, by = (ex.barrier.ty + ex.barrier.th) * T + 6;
          const key = ex.to + ex.require;
          if (Math.hypot(P.x - bx, P.y - by) < 36 && G.hintBarrier !== key) { G.hintBarrier = key; showToast(ex.to === 'forest' ? '需风灯焰。' : '还需一缕灯焰。', 1600); }
        }
      }
    }
    // ---------- warden trigger ----------
    if (m.id === 'shrine' && m.boss && !G.run.flames.shrine && !G.wardenStarted && G.phase === 'play') {
      if (P.y < (m.boss.arenaTop * T + T)) startWardenEncounter();
    }

    // ---------- enemies ----------
    for (const e of G.enemies) updateEnemy(e, dt);
    G.enemies = G.enemies.filter((e) => !e.dead);
    updateWindEvent(dt);
    updateProjectiles(dt);
    updatePickups(dt);
    updateParticles(dt, true);
    updateFloaters(dt);
    updateAmbient(dt);
    // mossbeast leash check
    if (G.boss && G.boss.type === 'mossbeast' && !G.boss.dead) {
      const dx = P.x - 392, dy = P.y - 178;
      const out = (dx * dx) / (152 * 152) + (dy * dy) / (102 * 102) > 1.0;
      if (out && Math.hypot(dx, dy) > 188 && !G.boss.summonDone) {
        // player fled: reset the encounter
        G.boss.summonDone = true;
        const old = G.boss; old.dead = true; G.boss = null; G.bossActive = false;
        for (const o of G.enemies) if (o.summon) { o.dead = true; }
        G.projectiles = [];
        showToast('苔甲兽回到了树根下。', 1400);
      }
    }
    // camera
    const cw = m.w * T, ch = m.h * T;
    const tx = clamp(P.x - VW / 2, 0, Math.max(0, cw - VW));
    const ty = clamp(P.y - 42 - VH / 2, 0, Math.max(0, ch - VH));
    const k = 1 - Math.exp(-7 * dt);
    G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
    // shake & flash decay
    G.shake = Math.max(0, G.shake - dt * 18);
    if (G.flash.a > 0) G.flash.a = Math.max(0, G.flash.a - dt * 2.6);
    if (G.burstFx) { G.burstFx.t += dt; if (G.burstFx.t > 0.4) G.burstFx = null; }
    // prompts
    const act = closestAction();
    updatePromptDom(act);
    // energy / hud
    updateHUD();
    updateBossBarDom();
    minimapTimer -= dt;
    if (minimapTimer <= 0) { minimapTimer = 0.12; drawMinimap(); }
  }
  function movePlayerBy(dx, dy) {
    const P = G.P;
    if (dx) { if (!boxBlocked(P.x + dx, P.y, 4, 4, 1)) P.x += dx; else P.kx = 0; }
    if (dy) { if (!boxBlocked(P.x, P.y + dy, 4, 4, 1)) P.y += dy; else P.ky = 0; }
    P.x = clamp(P.x, 4, G.map.w * T - 4); P.y = clamp(P.y, 6, G.map.h * T - 1);
  }
  function moveEnemyBy(e, dx, dy) {
    let moved = false;
    if (dx) { if (!enemyBoxBlocked(e, e.x + dx, e.y)) { e.x += dx; moved = true; } }
    if (dy) { if (!enemyBoxBlocked(e, e.x, e.y + dy)) { e.y += dy; moved = true; } }
    return moved;
  }

  // ============================================================ ENEMY AI
  function updateEnemy(e, dt) {
    if (e.dead) return;
    e.t += dt; e.hurtFlash = Math.max(0, e.hurtFlash - dt); e.hitT = Math.max(0, e.hitT - dt); e.hpBarT = Math.max(0, e.hpBarT - dt);
    if (e.spawnT > 0) { e.spawnT = Math.max(0, e.spawnT - dt); return; }
    const P = G.P;
    // knockback
    if (Math.abs(e.knockX) + Math.abs(e.knockY) > 1) {
      moveEnemyBy(e, e.knockX * dt, e.knockY * dt);
      const f = Math.exp(-8 * dt); e.knockX *= f; e.knockY *= f;
    } else { e.knockX = 0; e.knockY = 0; }
    if (e.stunT > 0) {
      e.stunT -= dt; e.state = 'stunned';
      if (e.stunT <= 0) { e.state = e.boss ? 'idle' : 'chase'; e.stateT = 0; }
      return;
    }
    const pcx = P.x, pcy = P.y - 10;
    const ecx = e.x, ecy = e.y - e.def.h * 0.5;
    const dx = pcx - ecx, dy = pcy - ecy, dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    if (Math.abs(ux) > 0.15) e.facing = ux > 0 ? 1 : -1;
    if (P.hp <= 0 || G.dead) { e.cd = Math.max(e.cd, 0.5); return; }

    if (e.type === 'mist') {
      if (dist < 120) {
        const wob = Math.sin(e.t * 3.1) * 0.55;
        const mx = (ux * Math.cos(wob) - uy * Math.sin(wob)) * e.def.speed * dt;
        const my = (ux * Math.sin(wob) + uy * Math.cos(wob)) * e.def.speed * dt * 0.8;
        moveEnemyBy(e, mx, my);
      } else {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = rand(1.6, 3.2); e.wanderAng = rand(0, TAU); }
        const wx = Math.cos(e.wanderAng) * 14 * dt, wy = Math.sin(e.wanderAng) * 10 * dt;
        if (!moveEnemyBy(e, wx, wy)) e.wanderAng += 2.1;
      }
      e.state = 'chase';
    } else if (e.type === 'windling') {
      e.cd -= dt;
      // hover around, shoot when in range
      const targetDist = 72;
      if (dist < 155) {
        const dir = dist > targetDist + 12 ? 1 : (dist < targetDist - 18 ? -1 : 0);
        const strafe = Math.sin(e.t * 1.4 + e.homeX) * 0.6;
        const mx = (ux * dir + (-uy) * strafe) * e.def.speed * dt;
        const my = (uy * dir + ux * strafe) * e.def.speed * dt * 0.7;
        moveEnemyBy(e, mx, my);
        if (e.cd <= 0 && dist < 150) {
          e.cd = rand(1.9, 2.5);
          e.hitT = 0.25;
          spawnOrb(e.x, e.y - 14, Math.atan2(pcy - (e.y - 14), pcx - e.x), 47, 1, 'mist');
          sfx('orb');
        }
      } else {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = rand(2, 4); e.wanderAng = rand(0, TAU); }
        const hx = e.homeX - e.x, hy = (e.homeY - 10) - e.y, hd = Math.hypot(hx, hy) || 1;
        e.wanderAng += Math.sin(e.t * 0.9) * dt * 1.2;
        moveEnemyBy(e, (Math.cos(e.wanderAng) * 8 + (hx / hd) * 10) * dt, (Math.sin(e.wanderAng) * 6 + (hy / hd) * 9) * dt);
      }
      e.state = 'hover';
    } else if (e.type === 'thorn') {
      e.cd -= dt;
      if (e.state === 'windup') {
        e.stateT -= dt; e.vx = 0;
        if (e.stateT <= 0) { e.state = 'lunge'; e.stateT = 0.28; }
      } else if (e.state === 'lunge') {
        e.stateT -= dt;
        const ok = moveEnemyBy(e, e.dirx * 168 * dt, e.diry * 155 * dt);
        if (!ok) { e.state = 'recover'; e.stateT = 0.5; }
        if (e.stateT <= 0) { e.state = 'recover'; e.stateT = 0.45; }
      } else if (e.state === 'recover') {
        e.stateT -= dt; if (e.stateT <= 0) e.state = 'idle';
      } else {
        if (dist < 105) {
          if (dist < 56 && e.cd <= 0) {
            e.state = 'windup'; e.stateT = 0.46; e.dirx = ux; e.diry = uy; e.cd = 1.9;
            spawnPuff(e.x, e.y - 6, '#d7c391', 5, 22);
          } else {
            const sp = e.def.speed * (dist > 70 ? 1 : 0.55);
            moveEnemyBy(e, ux * sp * dt, uy * sp * dt * 0.85);
          }
        } else {
          e.wanderT -= dt;
          if (e.wanderT <= 0) { e.wanderT = rand(1.2, 2.4); e.wanderAng = rand(0, TAU); }
          if (!moveEnemyBy(e, Math.cos(e.wanderAng) * 22 * dt, Math.sin(e.wanderAng) * 18 * dt)) e.wanderAng += 2.3;
        }
      }
    } else if (e.type === 'mossbeast') {
      updateMossbeast(e, dt, ux, uy, dist);
    } else if (e.type === 'warden') {
      updateWarden(e, dt, ux, uy, dist);
    }
    // contact damage
    if (!e.dead) {
      const ccx = e.x, ccy = e.y - e.def.h * 0.5;
      const dd = Math.hypot(pcx - ccx, pcy - ccy);
      if (dd < e.def.r + 6.5) {
        let dmg = e.def.touch;
        if (e.type === 'thorn' && e.state === 'lunge') dmg = 2;
        if (e.type === 'mossbeast' && e.state === 'charge') dmg = 2;
        if (e.type === 'warden') dmg = 1;
        if (damagePlayer(dmg, e.x, e.y, dmg > 1 ? 'heavy' : 'hit')) {
          // brief recoil for non-boss enemies so they don't stick to the player
          if (!e.boss) { const a = Math.atan2(e.y - P.y, e.x - P.x); e.knockX += Math.cos(a) * 70; e.knockY += Math.sin(a) * 70; }
        }
      }
    }
  }
  const MOSS_ARENA = { x: 24 * T + 8, y: 10.7 * T + 6, rx: 118, ry: 72 };
  function updateMossbeast(e, dt, ux, uy, dist) {
    const P = G.P; e.cd -= dt;
    if (e.state === 'windup') {
      e.stateT -= dt; e.vx = 0;
      if (e.stateT <= 0) { e.state = 'charge'; e.stateT = 0.62; }
    } else if (e.state === 'charge') {
      e.stateT -= dt;
      const ok = moveEnemyBy(e, e.dirx * 152 * dt, e.diry * 140 * dt);
      if (!ok || e.stateT <= 0) {
        if (!ok) { G.shake = Math.max(G.shake, 3); spawnPuff(e.x + e.dirx * e.def.r, e.y - 10, '#d9cf9f', 10, 44); }
        e.state = 'recover'; e.stateT = 0.72;
        // shock ring of orbs
        const n = 8, off = Math.atan2(P.y - e.y, P.x - e.x) + 0.35;
        for (let i = 0; i < n; i++) spawnOrb(e.x, e.y - 12, off + i * TAU / n, 38, 1, 'mist');
        sfx('orb');
      }
    } else if (e.state === 'recover') {
      e.stateT -= dt; if (e.stateT <= 0) e.state = 'idle';
    } else {
      // chase player slowly within the arena, clamped inside it
      const sp = e.def.speed * (e.hp < e.maxHp * 0.45 ? 1.25 : 1);
      if (dist > 10) moveEnemyBy(e, ux * sp * dt, uy * sp * dt);
      // clamp inside arena ellipse
      const ax = (e.x - MOSS_ARENA.x) / (MOSS_ARENA.rx * 0.86), ay = (e.y - MOSS_ARENA.y) / (MOSS_ARENA.ry * 0.86);
      const r2 = ax * ax + ay * ay;
      if (r2 > 1) { const f = 1 / Math.sqrt(r2); e.x = MOSS_ARENA.x + (e.x - MOSS_ARENA.x) * f; e.y = MOSS_ARENA.y + (e.y - MOSS_ARENA.y) * f; }
      if (e.cd <= 0 && dist < 155) {
        e.state = 'windup'; e.stateT = e.hp < e.maxHp * 0.45 ? 0.5 : 0.62; e.dirx = ux; e.diry = uy;
        e.cd = e.hp < e.maxHp * 0.45 ? 1.7 : 2.15;
        spawnPuff(e.x, e.y - 8, '#f4c87e', 8, 28); sfx('deny');
      }
    }
  }
  function updateWarden(e, dt, ux, uy, dist) {
    const P = G.P; const rage = e.enraged;
    // slow drift around player; keeps a medium distance
    const sp = (rage ? 25 : 18);
    const ideal = rage ? 62 : 74;
    const radial = dist > ideal + 8 ? 1 : (dist < ideal - 14 ? -0.7 : 0);
    const strafe = Math.sin(e.t * (rage ? 1.1 : 0.55)) * (rage ? 0.85 : 0.5);
    let mvx = (ux * radial - uy * strafe) * sp * dt, mvy = (uy * radial + ux * strafe) * sp * dt;
    const nx = e.x + mvx, ny = e.y + mvy;
    // keep inside arena floor (x 4..36 tiles, y 4..20 tiles ; leave margin)
    if (!enemyBoxBlocked(e, nx, e.y) && nx > 5 * T + 8 && nx < 35 * T - 8) e.x = nx;
    if (!enemyBoxBlocked(e, e.x, ny) && ny > 5 * T + 14 && ny < 20 * T + 4) e.y = ny;
    // attacks
    if (e.phase === 'idle') {
      e.actionT -= dt;
      if (e.actionT <= 0) {
        if (!e.castCycle) e.castCycle = 0;
        const pattern = e.castCycle++ % 3;
        if (pattern === 0) { e.phase = 'ring'; e.stateT = 0; }
        else if (pattern === 1) { e.phase = 'fan'; e.fanLeft = 3; e.fanT = 0; }
        else { e.phase = 'ring'; e.stateT = 0; e.doubleRing = true; }
      }
    } else if (e.phase === 'ring') {
      e.stateT += dt;
      const wind = rage ? 0.34 : 0.46;
      if (e.stateT >= wind) {
        const count = rage ? 14 : 10;
        e.rotation = (e.rotation || 0) + 0.2;
        const off = Math.atan2(P.y - e.y, P.x - e.x) + (rage ? 0.12 : 0.3) + (e.rotation || 0) * 0.35;
        for (let i = 0; i < count; i++) spawnOrb(e.x, e.y - 14, off + i * TAU / count, rage ? 46 : 39, 1, 'ember');
        sfx('orb'); G.shake = Math.max(G.shake, 1.6);
        if (e.doubleRing) { e.doubleRing = false; e.stateT = -0.18; }
        else { e.phase = 'idle'; e.actionT = rage ? 0.95 : 1.45; }
      }
    } else if (e.phase === 'fan') {
      e.fanT -= dt;
      if (e.fanT <= 0) {
        const base = Math.atan2((P.y - 10) - (e.y - 14), P.x - e.x);
        const count = rage ? 5 : 3, spread = rage ? 0.34 : 0.24;
        for (let i = 0; i < count; i++) spawnOrb(e.x, e.y - 14, base + (i - (count - 1) / 2) * spread, rage ? 56 : 48, 1, 'ember');
        sfx('orb'); e.fanLeft--; e.fanT = 0.24;
        if (e.fanLeft <= 0) { e.phase = 'idle'; e.actionT = rage ? 0.95 : 1.45; }
      }
    }
    // summons once per phase
    if (!e.summonedAt1 && e.hp < e.maxHp * 0.68) {
      e.summonedAt1 = true; summonMists(e, 2);
    }
    if (rage && !e.summonedAt2 && e.hp < e.maxHp * 0.32) {
      e.summonedAt2 = true; summonMists(e, 2); e.actionT = 0.6;
    }
  }
  function summonMists(boss, n) {
    for (let i = 0; i < n; i++) {
      const pos = tilePos(i === 0 ? 9 : 31, 8 + ((Math.random() * 4) | 0));
      const e = makeEnemy('mist', pos.x, pos.y, { summon: true });
      e.spawnT = 0.4; G.enemies.push(e); spawnPuff(e.x, e.y, '#a9b8e0', 10, 36);
    }
  }
  function spawnOrb(x, y, ang, speed, dmg, style = 'ember', opts = {}) {
    G.projectiles.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: opts.r || 3.2, dmg, t: 0, life: 5.5, style, dead: false, ang });
  }
  function updateProjectiles(dt) {
    const P = G.P;
    for (const p of G.projectiles) {
      if (p.dead) continue;
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t > p.life || pointBlockedForShot(p.x, p.y) || p.x < 2 || p.y < 2 || p.x > G.map.w * T - 2 || p.y > G.map.h * T - 2) {
        p.dead = true; spawnPuff(p.x, p.y, p.style === 'mist' ? '#9fe3df' : '#ffd28b', 3, 18); continue;
      }
      const d = Math.hypot(p.x - P.x, p.y - (P.y - 9));
      if (d < p.r + 4.5) {
        const hit = damagePlayer(p.dmg, p.x - p.vx, p.y - p.vy, 'hit');
        if (hit || P.iframes > 0) { p.dead = true; spawnBurst(p.x, p.y, ['#ffd18b', '#ff9d88', '#fff1d2'], 6, 32); }
      }
    }
    G.projectiles = G.projectiles.filter((p) => !p.dead);
  }
  function updatePickups(dt) {
    const P = G.P;
    for (const u of G.pickups) {
      if (u.taken) continue;
      u.t += dt;
      u.x += u.vx * dt; u.y += u.vy * dt;
      u.vx *= Math.exp(-5 * dt); u.vy *= Math.exp(-5 * dt);
      u.vz -= 180 * dt; u.z += u.vz * dt;
      if (u.z < 0) { u.z = 0; u.vz = Math.abs(u.vz) * 0.4; if (u.vz < 12) u.vz = 0; }
      const dx = P.x - u.x, dy = (P.y - 10) - (u.y - 4 - u.z), d = Math.hypot(dx, dy) || 1;
      if (u.t > 0.32) {
        const pull = d < 78 ? 150 : 0;
        if (pull) { u.x += (dx / d) * pull * dt; u.y += (dy / d) * pull * dt; }
      }
      if (d < 9) {
        u.taken = true;
        if (u.type === 'crystal') { G.run.coins++; sfx('pickup'); spawnBurst(u.x, u.y - 6 - u.z, ['#b8efe7', '#fff0bd'], 4, 24); }
        else if (u.type === 'heart') {
          if (P.hp < maxHp()) { P.hp = Math.min(maxHp(), P.hp + 1); } 
          sfx('heart'); spawnBurst(u.x, u.y - 6 - u.z, ['#ffb4a0', '#ffe4b0'], 6, 28); floatText(P.x, P.y - 38, '+1', '#ffc4ad');
        }
        updateHUD();
      }
    }
    G.pickups = G.pickups.filter((u) => !u.taken);
  }
  function updateParticles(dt, withSpawn) {
    for (const p of G.particles) {
      p.life -= dt;
      p.vy += (p.grav || 0) * dt;
      const dr = Math.exp(-(p.drag || 0) * dt); p.vx *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    G.particles = G.particles.filter((p) => p.life > 0);
    if (G.particles.length > 320) G.particles.splice(0, G.particles.length - 320);
  }
  function updateFloaters(dt) {
    for (const f of G.floaters) { f.t += dt; f.y -= dt * (f.big ? 22 : 16); }
    G.floaters = G.floaters.filter((f) => f.t < f.life);
  }
  function updateAmbient(dt) {
    const m = G.map; if (!m) return;
    const W = m.w * T, H = m.h * T;
    for (const a of G.ambient) {
      a.ph += dt * a.sp;
      a.x += (a.vx + Math.sin(a.ph * 0.7) * 5) * dt;
      a.y += (a.vy + Math.cos(a.ph * 0.6) * 4) * dt;
      if (a.x < 8) a.x = W - 8; else if (a.x > W - 8) a.x = 8;
      if (a.y < 8) a.y = H - 8; else if (a.y > H - 8) a.y = 8;
    }
  }

  // ============================================================ RENDER
  let lastT = 0;
  function loop(now) {
    const dtRaw = (now - lastT) / 1000; lastT = now;
    const dt = clamp(dtRaw, 0, 0.05);
    // typewriter runs even when scene logic is frozen
    if (G.phase === 'play') updateDialogue(dt);
    if (G.phase === 'play' && !G.paused && !G.shopOpen && !G.dialogue && !G.transitioning) {
      updatePlay(dt);
    } else if (G.phase === 'play') {
      // dialogue / modal / fade: keep ambient drift and let light flashes fade out
      updateAmbient(dt);
      if (G.flash.a > 0) G.flash.a = Math.max(0, G.flash.a - dt * 2.6);
      if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 18);
      if (G.burstFx) { G.burstFx.t += dt; if (G.burstFx.t > 0.4) G.burstFx = null; }
      updateHUD();
      updateBossBarDom();
    }
    if (G.ready && $('scene-game').classList.contains('active')) renderWorld(now / 1000);
    AudioSys.setMode(musicModeForState());
    requestAnimationFrame(loop);
  }
  function musicModeForState() {
    if (G.phase === 'ending') return 'ending';
    if (G.phase === 'title') return 'title';
    if (G.phase === 'play') {
      if (G.boss && !G.boss.dead) return 'boss';
      return MAP_MUSIC[G.mapId] || 'town';
    }
    return 'none';
  }
  function renderWorld(now) {
    const ctx = G.ctx, m = G.map; if (!ctx || !m) return;
    const cw = m.w * T, ch = m.h * T;
    // Camera is kept at quarter-logical-pixel precision (= 1 physical pixel on the 4x canvas),
    // instead of being rounded to whole logical pixels. This removes the 4-screen-pixel
    // stepping of the map and the independent rounding jitter between hero and scenery.
    const camX = G.P ? clamp(G.cam.x, 0, Math.max(0, cw - VW)) : 0;
    const camY = G.P ? clamp(G.cam.y, 0, Math.max(0, ch - VH)) : 0;
    const q = (v) => Math.round(v * ZOOM) / ZOOM;
    const viewX = q(camX) + (G.shake > 0.2 ? q(rand(-G.shake, G.shake) * 0.55) : 0);
    const viewY = q(camY) + (G.shake > 0.2 ? q(rand(-G.shake, G.shake) * 0.55) : 0);
    G._rd = { viewX, viewY, tileX: Math.round(viewX * ZOOM), tileY: Math.round(viewY * ZOOM), heroX: null, heroY: null };
    ctx.setTransform(ZOOM, 0, 0, ZOOM, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#07151f'; ctx.fillRect(0, 0, VW, VH);
    ctx.save();
    // The map is drawn source-1:1 into a world-aligned crop, letting the 4x transform do the
    // upscale. viewX/viewY sit on whole device pixels, so every pixel block stays 4x4 and crisp
    // while scrolling one screen pixel at a time.
    ctx.translate(-viewX, -viewY);
    if (G.mapImg) {
      const mx0 = Math.floor(viewX) - 1, my0 = Math.floor(viewY) - 1, mw = VW + 4, mh = VH + 4;
      ctx.drawImage(G.mapImg, mx0, my0, mw, mh, mx0, my0, mw, mh);
    }
    const view = { x0: viewX - 24, y0: viewY - 36, x1: viewX + VW + 24, y1: viewY + VH + 24 };
    const inView = (x, y, pad = 24) => x >= view.x0 - pad && x <= view.x1 + pad && y >= view.y0 - pad && y <= view.y1 + pad;

    // windmill blades (animated)
    if (m.windmill) {
      const wm = m.windmill, fi = Math.floor(now * 5.5) % 4;
      ctx.drawImage(IMG['windmill_blades.png'], fi * 56, 0, 56, 56, wm.x - 28, wm.y - 28, 56, 56);
    }
    // portal ground swirl
    if (portalActive() && m.portal) drawPortal(ctx, m.portal, now);
    // world list sorted
    const drawList = [];
    // beacons
    for (const b of m.beacons || []) {
      const p = tilePos(b.tx, b.ty); if (!inView(p.x, p.y)) continue;
      drawList.push({ y: p.y, fn: () => drawBeacon(ctx, b, p, now) });
    }
    // chests & signs
    for (const cst of m.chests || []) { const p = tilePos(cst.tx, cst.ty); if (!inView(p.x, p.y)) continue; drawList.push({ y: p.y, fn: () => drawChest(ctx, cst, p) }); }
    for (const sg of m.signs || []) { const p = tilePos(sg.tx, sg.ty); if (!inView(p.x, p.y)) continue; drawList.push({ y: p.y, fn: () => drawSign(ctx, sg, p) }); }
    for (const n of m.npcs || []) { const p = tilePos(n.tx, n.ty); if (!inView(p.x, p.y)) continue; drawList.push({ y: p.y, fn: () => drawNPC(ctx, n, p, now) }); }
    // pickups (grounded glow)
    for (const u of G.pickups) if (inView(u.x, u.y)) drawList.push({ y: u.y - 1, fn: () => drawPickup(ctx, u) });
    // enemies
    for (const e of G.enemies) { if (!e.dead && inView(e.x, e.y, 36)) drawList.push({ y: e.y, fn: () => drawEnemy(ctx, e, now) }); }
    // player
    if (G.P && !G.dead) drawList.push({ y: G.P.y, fn: () => drawPlayer(ctx, G.P, now) });
    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) d.fn();

    // burst ring fx
    if (G.burstFx) drawBurstFx(ctx, G.burstFx);
    // projectiles
    for (const p of G.projectiles) if (inView(p.x, p.y, 8)) drawOrb(ctx, p, now);
    // particles
    for (const p of G.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = p.glow ? Math.min(1, a * 1.2) : a;
      ctx.fillStyle = p.col;
      const s = p.size;
      ctx.fillRect(q(p.x - s / 2), q(p.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
    // ambient fireflies (sparse, twinkle)
    for (const a of G.ambient) {
      if (!inView(a.x, a.y, 12)) continue;
      const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(a.ph * 2.0));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillStyle = a.col; ctx.fillRect(q(a.x), q(a.y), a.size, a.size);
      if (a.size > 1) { ctx.globalAlpha = tw * 0.25; ctx.fillRect(q(a.x) - 2, q(a.y) + 1, 5, 1); ctx.fillRect(q(a.x) + 1, q(a.y) - 2, 1, 5); }
    }
    ctx.globalAlpha = 1;
    // fog barriers for locked exits
    for (const ex of m.exits || []) {
      if (ex.require && flameCount() < ex.require && ex.barrier) drawFogBarrier(ctx, ex.barrier, now, ex.to === 'forest' ? 0 : 1);
    }
    // warden gate fog while fighting
    if (G.arenaLocked && m.boss && m.boss.gate) drawFogBarrier(ctx, m.boss.gate, now, 2);
    // world objective marker
    const ot = objectiveTarget();
    if (ot && ot.map === G.mapId) drawMarker(ctx, ot.x, ot.y, now);
    // floaters
    for (const f of G.floaters) {
      const a = clamp(1 - f.t / f.life, 0, 1);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.font = (f.big ? 'bold 10px ' : 'bold 8px ') + '"Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(6,15,24,.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.restore();

    // ambient light & vignette (screen space, logical)
    drawAmbientOverlay(ctx, { x: viewX, y: viewY }, now);

    // screen flash
    if (G.flash.a > 0.01) { ctx.fillStyle = G.flash.color; ctx.globalAlpha = clamp(G.flash.a, 0, 1); ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
    // subtle vignette
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, 82, VW / 2, VH / 2, 205);
    vg.addColorStop(0, 'rgba(2,8,14,0)'); vg.addColorStop(1, 'rgba(2,8,14,.36)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
    // death darkening
    if (G.dead) { ctx.fillStyle = 'rgba(10,4,10,' + clamp(G.deathT * 0.9, 0, 0.7) + ')'; ctx.fillRect(0, 0, VW, VH); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function drawAmbientOverlay(ctx, c, now) {
    const m = G.map, P = G.P; if (!m || !P) return;
    if (m.id === 'shrine') {
      const px = P.x - c.x, py = P.y - 10 - c.y;
      const g = ctx.createRadialGradient(px, py, 14, px, py, 112);
      g.addColorStop(0, 'rgba(4,8,22,0)'); g.addColorStop(0.5, 'rgba(4,8,22,.16)'); g.addColorStop(1, 'rgba(3,6,18,.62)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const warm = ctx.createRadialGradient(px + 2, py + 4, 2, px + 2, py + 4, 58);
      warm.addColorStop(0, 'rgba(255,186,110,.18)'); warm.addColorStop(0.55, 'rgba(255,160,90,.07)'); warm.addColorStop(1, 'rgba(255,160,90,0)');
      ctx.fillStyle = warm; ctx.fillRect(px - 64, py - 64, 128, 128);
      ctx.restore();
    } else if (m.id === 'forest') {
      const g = ctx.createRadialGradient(VW / 2, VH / 2, 84, VW / 2, VH / 2, 200);
      g.addColorStop(0, 'rgba(4,16,22,0)'); g.addColorStop(1, 'rgba(4,14,22,.30)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    }
  }
  function drawPlayer(ctx, P, now) {
    const H = IMG['hero.png'];
    // shadow
    ctx.fillStyle = 'rgba(5,16,22,.38)';
    ctx.beginPath(); ctx.ellipse(P.x, P.y + 1, 7, 2.6, 0, 0, TAU); ctx.fill();
    // dash afterimages
    for (const t of P.trail) {
      const a = clamp(t.t / 0.22, 0, 1) * 0.35;
      ctx.globalAlpha = a; ctx.drawImage(H, 0, HERO_ROW[t.dir], 16, 32, t.x - 8, t.y - 31, 16, 32);
    }
    ctx.globalAlpha = 1;
    // frame
    let col = 0;
    if (P.moving && !P.attack) { const seq = [1, 0, 2, 0]; col = seq[Math.floor(P.animPhase) % 4]; }
    // invulnerability flicker
    if (P.iframes > 0 && !P.dash) ctx.globalAlpha = (Math.floor(now * 24) % 2 === 0) ? 0.62 : 0.92;
    if (P.hurtT > 0.14) ctx.globalAlpha = 0.55;
    // smooth sub-pixel stride bob (peaks on the two step frames)
    const bob = (P.moving && !P.attack) ? -Math.max(0, Math.sin(P.animPhase * Math.PI)) * 0.9 : 0;
    // tiny warm lantern halo under the hero
    if (G.mapId === 'shrine' || G.mapId === 'forest') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(P.x + 7, P.y - 8, 1, P.x + 7, P.y - 8, 26);
      gr.addColorStop(0, 'rgba(255,186,104,.20)'); gr.addColorStop(1, 'rgba(255,186,104,0)');
      ctx.fillStyle = gr; ctx.fillRect(P.x - 22, P.y - 34, 58, 58); ctx.restore();
    }
    if (G._rd) { G._rd.heroX = (P.x - 8 - G._rd.viewX) * ZOOM; G._rd.heroY = (P.y - 31 + bob - G._rd.viewY) * ZOOM; }
    ctx.drawImage(H, col * 16, HERO_ROW[P.dir], 16, 32, P.x - 8, P.y - 31 + bob, 16, 32);
    ctx.globalAlpha = 1;
    // swing VFX
    if (P.attack) drawSlash(ctx, P, now);
  }
  function drawSlash(ctx, P, now) {
    const a = P.attack, p = clamp(a.t / 0.2, 0, 1), ang = DIR_ANG[a.dir];
    const cx = P.x + DIRV[a.dir][0] * 4, cy = P.y - 10 + DIRV[a.dir][1] * 4;
    const R = a.heavy ? 27 : 22;
    const alpha = clamp(1 - p, 0, 1) * (a.t < 0.04 ? 0.45 : 0.95);
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(cx, cy);
    // bright crescent
    const sweep = a.heavy ? 2.4 : 2.0;
    const start = ang - sweep * 0.55 + p * sweep * 0.55;
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = alpha * (k === 0 ? 0.34 : k === 1 ? 0.6 : 0.95);
      ctx.strokeStyle = k === 0 ? '#4fd0c0' : k === 1 ? '#ffd68c' : '#fff6dc';
      ctx.lineWidth = k === 0 ? (a.heavy ? 6 : 5) : k === 1 ? 3.2 : 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, R - k * 2, start - 0.55, start + 0.7 - p * 0.25); ctx.stroke();
    }
    // leading spark points
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff8e6';
    for (let i = 0; i < 3; i++) {
      const aa = ang - 0.8 + p * 1.4 + i * 0.2, rr = R - i * 3;
      ctx.fillRect(Math.cos(aa) * rr - 1, Math.sin(aa) * rr - 1, 2, 2);
    }
    ctx.restore();
  }
  function drawEnemy(ctx, e, now) {
    const d = e.def, img = IMG[d.img];
    // spawn materialize
    if (e.spawnT > 0) {
      ctx.globalAlpha = clamp(1 - e.spawnT / 0.5, 0.2, 1);
    }
    // shadow
    ctx.globalAlpha *= 1;
    ctx.fillStyle = 'rgba(5,14,22,.36)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 1, e.boss ? 15 : 6, e.boss ? 4.5 : 2.4, 0, 0, TAU); ctx.fill();
    const bobT = now * (e.type === 'windling' ? 5 : 2.6) + e.id;
    const bob = Math.sin(bobT) * (e.type === 'windling' ? 2.2 : 1.2);
    // stun stars
    if (e.stunT > 0) drawStun(ctx, e.x, e.y - d.h - 14, now);
    let frame = 0, imgUse = img, fw = d.fw, fh = d.fh;
    if (e.type === 'mist' || e.type === 'windling') frame = Math.floor(now * (e.type === 'windling' ? 10 : 5) + e.id) % 2;
    else if (e.type === 'thorn') frame = e.state === 'windup' ? 0 : Math.floor(now * 8 + e.id) % 2;
    else if (e.type === 'mossbeast') frame = e.state === 'windup' ? 1 : e.state === 'charge' ? 2 : 0;
    else if (e.type === 'warden') { frame = Math.floor(now * 3 + e.id) % 2; imgUse = IMG[e.enraged ? 'enemy_boss_rage.png' : 'enemy_boss.png']; }
    let dx = e.x + d.drawOx, dy = e.y + d.drawOy + (e.type === 'mist' || e.type === 'windling' ? bob : (e.type === 'mossbeast' && e.state === 'windup' ? Math.sin(now * 55) * 1.4 : 0));
    let flip = (e.type === 'thorn' && e.facing < 0);
    // mossbeast windup shake
    if (e.state === 'windup' || (e.type === 'thorn' && e.state === 'windup')) dx += Math.sin(now * 60 + e.id) * 1.4;
    // telegraph circle for bosses
    if (e.type === 'warden' && e.phase === 'ring') {
      const k = clamp((e.stateT + (e.doubleRing ? 0.18 : 0)) / (e.enraged ? 0.34 : 0.46), 0, 1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.5 * k; ctx.strokeStyle = e.enraged ? '#ff9d8b' : '#9adfe4'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(e.x, e.y - 14, 14 + k * 16, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (e.type === 'windling' && e.hitT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = e.hitT * 2.5; ctx.fillStyle = '#ffe7a8'; ctx.beginPath(); ctx.arc(e.x + d.facing * 3, e.y - 16, 4, 0, TAU); ctx.fill(); ctx.restore(); }
    // draw sprite
    ctx.save();
    if (flip) { ctx.translate(dx + fw, dy); ctx.scale(-1, 1); ctx.drawImage(imgUse, frame * fw, 0, fw, fh, 0, 0, fw, fh); }
    else ctx.drawImage(imgUse, frame * fw, 0, fw, fh, dx, dy, fw, fh);
    ctx.restore();
    // hit flash overlay
    if (e.hurtFlash > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(e.hurtFlash * 5, 0, 0.8);
      ctx.fillStyle = '#fff1d0'; ctx.beginPath(); ctx.ellipse(e.x, e.y - d.h * 0.55, d.r + 2, d.h * 0.55 + 2, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    // rage flame aura
    if (e.type === 'warden' && e.enraged) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.22 + 0.08 * Math.sin(now * 5);
      const gr = ctx.createRadialGradient(e.x, e.y - 16, 4, e.x, e.y - 16, 34); gr.addColorStop(0, 'rgba(255,150,120,.5)'); gr.addColorStop(1, 'rgba(255,120,110,0)');
      ctx.fillStyle = gr; ctx.fillRect(e.x - 36, e.y - 52, 72, 72); ctx.restore();
    }
    ctx.globalAlpha = 1;
    // small health bar when recently hit (non-boss)
    if (!e.boss && e.hpBarT > 0 && e.hp < e.maxHp) {
      const bw = 16, bx = Math.round(e.x - bw / 2), by = Math.round(e.y - d.h - (e.type === 'windling' ? 24 : 19));
      ctx.globalAlpha = clamp(e.hpBarT, 0, 1);
      ctx.fillStyle = 'rgba(4,13,20,.85)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = '#f0886e'; ctx.fillRect(bx, by, Math.max(1, Math.round(bw * clamp(e.hp / e.maxHp, 0, 1))), 2);
      ctx.globalAlpha = 1;
    }
    // ascend indicator for windling / spawn telegraph
    if (e.spawnT > 0) {
      ctx.globalAlpha = clamp(e.spawnT * 2.2, 0, 1); ctx.strokeStyle = '#ffe3a3'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(e.x, e.y, 8 + e.spawnT * 20, 3 + e.spawnT * 7, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  function drawStun(ctx, x, y, now) {
    ctx.save(); ctx.translate(x, y);
    for (let i = 0; i < 3; i++) {
      const a = now * 5 + i * TAU / 3;
      const sx = Math.cos(a) * 8, sy = Math.sin(a) * 2.5;
      ctx.fillStyle = i % 2 ? '#fff0b6' : '#ffe08d';
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
      ctx.fillRect(Math.round(sx), Math.round(sy) - 2, 1, 1);
    }
    ctx.restore();
  }
  function drawBurstFx(ctx, b) {
    const p = clamp(b.t / 0.42, 0, 1), a = clamp(1 - p, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * 0.9; ctx.strokeStyle = '#ffe8b1'; ctx.lineWidth = 3.2 - p * 1.6;
    ctx.beginPath(); ctx.arc(b.x, b.y, 8 + p * (b.r - 8), 0, TAU); ctx.stroke();
    ctx.globalAlpha = a * 0.55; ctx.strokeStyle = '#9cece1'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(b.x, b.y, 4 + p * (b.r - 6), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  function drawOrb(ctx, p, now) {
    const im = IMG[p.style === 'mist' ? 'fx_mistorb.png' : 'fx_ember.png'];
    ctx.globalAlpha = 1;
    // glow
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const col = p.style === 'mist' ? 'rgba(128,225,220,' : 'rgba(255,165,110,';
    const gr = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 9); gr.addColorStop(0, col + '0.35)'); gr.addColorStop(1, col + '0)');
    ctx.fillStyle = gr; ctx.fillRect(p.x - 10, p.y - 10, 20, 20); ctx.restore();
    ctx.drawImage(im, p.x - 4, p.y - 4, 8, 8);
  }
  function drawPickup(ctx, u) {
    const bob = Math.sin(u.t * 5 + u.x * 0.2) * 1.2;
    const img = u.type === 'crystal' ? IMG['ui_crystal.png'] : IMG['ui_heart_full.png'];
    const x = u.x - 5, y = u.y - 6 - u.z + bob;
    ctx.save();
    if (u.t > 0.32) { ctx.globalAlpha = 0.22; ctx.fillStyle = u.type === 'crystal' ? '#8fe8e1' : '#ffb2a0'; ctx.beginPath(); ctx.ellipse(u.x, u.y - 2, 6, 2.2, 0, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.drawImage(img, 0, 0, 16, 16, x, y, 10, 10);
    if (u.type === 'crystal') { ctx.globalAlpha = 0.7; ctx.fillStyle = '#fff8df'; ctx.fillRect(x + 4, y + 2, 1, 1); }
    ctx.restore();
  }
  function drawBeacon(ctx, b, p, now) {
    const lit = !!G.run.flames[b.id];
    // shadow + pedestal
    ctx.fillStyle = 'rgba(5,14,20,.35)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 9, 3.2, 0, 0, TAU); ctx.fill();
    ctx.drawImage(IMG['beacon.png'], Math.round(p.x - 8), Math.round(p.y - 28), 16, 28);
    const top = p.y - 28;
    if (lit) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createRadialGradient(p.x, top + 4, 2, p.x, top + 4, 30); gr.addColorStop(0, 'rgba(255,210,126,.42)'); gr.addColorStop(1, 'rgba(255,200,110,0)'); ctx.fillStyle = gr; ctx.fillRect(p.x - 30, top - 26, 60, 60); ctx.restore();
      drawFlame(ctx, p.x, top + 7, now, 1.15, litColor(b.id));
    } else if (!G.event && !G.boss) {
      const py = top - 12 + Math.sin(now * 3 + 1) * 2;
      drawDiamond(ctx, p.x, Math.round(py), 3, now, '#ffe3a1');
    }
  }
  function litColor(id) { return id === 'wind' ? ['#f7b35f', '#ffe08a', '#fff7d6'] : id === 'forest' ? ['#70d6bd', '#d8f3a8', '#fff7d6'] : ['#8fd6ea', '#ffe3a0', '#fff7d6']; }
  function drawFlame(ctx, x, y, now, sc, cols) {
    const c = cols || ['#f08c52', '#ffd17c', '#fff5d2'];
    const w1 = Math.sin(now * 11 + x) * 1.2, w2 = Math.cos(now * 9 + x * 0.7) * 0.9;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // glow
    ctx.globalAlpha = 0.5; ctx.fillStyle = c[1]; ctx.fillRect(Math.round(x - 5), Math.round(y - 12), 11, 13);
    ctx.globalAlpha = 0.26; ctx.fillRect(Math.round(x - 8), Math.round(y - 15), 17, 19);
    ctx.restore();
    const px = (v) => Math.round(v);
    // outer flame
    ctx.fillStyle = c[0];
    ctx.beginPath(); ctx.moveTo(px(x - 4 * sc), px(y + 1)); ctx.lineTo(px(x - 3 * sc + w1), px(y - 5 * sc)); ctx.lineTo(px(x + w2), px(y - 11 * sc)); ctx.lineTo(px(x + 3 * sc + w2), px(y - 5 * sc)); ctx.lineTo(px(x + 4 * sc), px(y + 1)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c[1];
    ctx.beginPath(); ctx.moveTo(px(x - 2.2 * sc), px(y + 1)); ctx.lineTo(px(x - 1.2 * sc + w2), px(y - 4 * sc)); ctx.lineTo(px(x + w1), px(y - 7.5 * sc)); ctx.lineTo(px(x + 2 * sc + w1), px(y - 3.5 * sc)); ctx.lineTo(px(x + 2.4 * sc), px(y + 1)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c[2]; ctx.fillRect(px(x - 1), px(y - 3 * sc), 2, Math.max(2, Math.round(3 * sc)));
  }
  function drawChest(ctx, cst, p) {
    const opened = !!G.run.chests[cst.id];
    ctx.fillStyle = 'rgba(5,14,20,.34)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 8, 3, 0, 0, TAU); ctx.fill();
    ctx.drawImage(IMG['chest.png'], opened ? 16 : 0, 0, 16, 16, Math.round(p.x - 8), Math.round(p.y - 15), 16, 16);
    if (!opened) { const py = p.y - 25 + Math.sin((G.time || 0) * 3 + cst.tx) * 1.5; drawDiamond(ctx, p.x, Math.round(py), 2, G.time || 0, '#ffe3a1', 0.75); }
  }
  function drawSign(ctx, sg, p) {
    ctx.fillStyle = 'rgba(5,14,20,.32)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 7, 2.6, 0, 0, TAU); ctx.fill();
    ctx.drawImage(IMG['signpost.png'], 0, 0, 16, 20, Math.round(p.x - 8), Math.round(p.y - 19), 16, 20);
  }
  function drawNPC(ctx, n, p, now) {
    ctx.fillStyle = 'rgba(5,14,20,.35)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 8, 2.8, 0, 0, TAU); ctx.fill();
    const im = IMG[n.sprite];
    const bob = Math.sin(now * 2.1 + p.x * 0.3) * 0.6;
    ctx.drawImage(im, 0, 0, 16, 32, Math.round(p.x - 8), Math.round(p.y - 31 + bob), 16, 32);
    // tiny name tag above head
    ctx.font = 'bold 7px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(n.name).width;
    const ty = Math.round(p.y - 40 + bob);
    ctx.fillStyle = 'rgba(6,18,28,.72)'; ctx.fillRect(Math.round(p.x - tw / 2 - 4), ty - 6, Math.round(tw + 8), 11);
    ctx.fillStyle = '#ffe1a4'; ctx.fillText(n.name, Math.round(p.x), ty);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function drawPortal(ctx, pr, now) {
    const p = tilePos(pr.tx, pr.ty);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(p.x, p.y - 2, 2, p.x, p.y - 2, 32); gr.addColorStop(0, 'rgba(130,225,220,.42)'); gr.addColorStop(1, 'rgba(90,190,200,0)'); ctx.fillStyle = gr; ctx.fillRect(p.x - 34, p.y - 34, 68, 68);
    ctx.restore();
    for (let i = 0; i < 3; i++) {
      const t = now * (0.7 + i * 0.2) + i * 1.7;
      ctx.save(); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 2); ctx.strokeStyle = i === 1 ? '#ffe4a4' : '#93e9e0'; ctx.lineWidth = 1 + (i === 0 ? 0.6 : 0);
      ctx.beginPath(); ctx.ellipse(p.x + Math.sin(t) * 3, p.y - 2, 15 + i * 3 + Math.cos(t) * 2, 7 + i * 1.5, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }
    for (let i = 0; i < 4; i++) { const tt = (now * 0.8 + i * 0.25) % 1; ctx.globalAlpha = (1 - tt) * 0.9; ctx.fillStyle = i % 2 ? '#fff1c2' : '#a6efe5'; ctx.fillRect(Math.round(p.x + Math.sin(tt * 8 + i * 2) * 10), Math.round(p.y - 4 - tt * 24), 1, 2); }
    ctx.globalAlpha = 1;
    const py = p.y - 32 + Math.sin(now * 3) * 2;
    drawDiamond(ctx, p.x, Math.round(py), 3, now, '#e9fbf3');
  }
  function drawMarker(ctx, x, y, now) {
    const py = y + Math.sin(now * 3.4) * 2.2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(x, py, 1, x, py, 15); gr.addColorStop(0, 'rgba(255,220,144,.36)'); gr.addColorStop(1, 'rgba(255,210,130,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 16, py - 16, 32, 32);
    ctx.restore();
    drawDiamond(ctx, Math.round(x), Math.round(py), 4, now, '#ffecb7');
    ctx.fillStyle = '#fff8df'; ctx.fillRect(Math.round(x - 1), Math.round(py - 2 + Math.sin(now * 4)), 2, 2);
  }
  function drawDiamond(ctx, x, y, r, now, col, alpha = 1) {
    ctx.save(); ctx.globalAlpha = alpha * (0.8 + 0.2 * Math.sin(now * 4)); ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
    ctx.globalAlpha *= 0.45; ctx.fillStyle = '#715020'; ctx.fillRect(x - 1, y, 2, 1);
    ctx.restore();
  }
  function drawFogBarrier(ctx, b, now, mode) {
    // pixel-mist curtain: layered drifting wisps, a pulsing seal and rising motes
    const x0 = b.tx * T, y0 = b.ty * T, w = b.tw * T, h = b.th * T;
    const sets = mode === 0 ? [[186, 232, 226], [104, 152, 190], [220, 205, 244]]
      : mode === 1 ? [[206, 186, 244], [118, 162, 210], [140, 214, 224]]
        : [[255, 190, 150], [164, 124, 202], [255, 226, 168]];
    const col = (i, a) => `rgba(${sets[i % sets.length][0]},${sets[i % sets.length][1]},${sets[i % sets.length][2]},${a})`;
    ctx.save();
    // soft dark backing so the wall reads as solid
    ctx.fillStyle = mode === 2 ? 'rgba(24,14,40,.34)' : 'rgba(8,26,38,.36)';
    ctx.fillRect(x0 + 1, y0 + 2, w - 2, h - 3);
    // horizontal mist bands made of chunky pixels
    const rows = Math.ceil(h / 4);
    for (let row = 0; row < rows; row++) {
      const bandY = y0 + 3 + row * 4;
      const edge = Math.min(row, rows - 1 - row) / 2.2;
      const spread = clamp(edge, 0, 1);
      const colsN = 11;
      for (let i = 0; i < colsN; i++) {
        const drift = Math.sin(now * 1.7 + row * 0.62 + i * 0.87 + b.tx * 1.3) * 0.42;
        const fx = x0 + 2 + ((i + 0.5 + drift) / colsN) * (w - 4);
        const px = Math.round(fx - (1 - spread) * (i < colsN / 2 ? -1 : 1) * 3);
        const sz = 3 + ((i + row * 2) % 3);
        const a = (0.16 + 0.30 * (0.5 + 0.5 * Math.sin(now * 2.2 + i * 1.2 + row * 0.9))) * (0.45 + 0.55 * spread);
        ctx.globalAlpha = 1; ctx.fillStyle = col(i + row, a.toFixed(3));
        ctx.fillRect(px, Math.round(bandY), sz, 2);
        if ((i + row) % 3 === 0) { ctx.fillStyle = col(i + row + 1, (a * 0.6).toFixed(3)); ctx.fillRect(px + 2, Math.round(bandY) + 2, 2, 2); }
      }
    }
    // curled wisps at the edges
    for (let k = 0; k < 4; k++) {
      const ang = now * (mode === 2 ? 1.2 : 0.8) + k * 1.6;
      const cx = x0 + w * (0.15 + 0.7 * ((k % 2) ? 0.5 + 0.5 * Math.sin(ang) : 0.5 + 0.5 * Math.cos(ang)));
      const cy = y0 + 5 + ((k * 7 + now * 5) % (h - 10));
      ctx.strokeStyle = col(k + 2, '0.55'); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 3.5 + k * 0.7, ang, ang + 3.6); ctx.stroke();
      ctx.fillStyle = col(k, '0.7'); ctx.fillRect(Math.round(cx + Math.cos(ang + 3.6) * 4), Math.round(cy + Math.sin(ang + 3.6) * 4), 1, 1);
    }
    // central seal glyph
    const sx = Math.round(x0 + w / 2), sy = Math.round(y0 + h / 2);
    const pulse = 0.55 + 0.35 * Math.sin(now * 3 + b.tx);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(7,16,28,.64)`; ctx.fillRect(sx - 7, sy - 7, 14, 14);
    ctx.strokeStyle = col(2, pulse.toFixed(3)); ctx.lineWidth = 1;
    ctx.strokeRect(sx - 5.5, sy - 5.5, 11, 11);
    ctx.fillStyle = col(2, pulse.toFixed(3));
    for (let i = 0; i < 4; i++) { const a = now * 0.7 + i * Math.PI / 2; ctx.fillRect(Math.round(sx + Math.cos(a) * 3.4), Math.round(sy + Math.sin(a) * 3.4), 2, 2); }
    ctx.fillStyle = col(0, '0.9'); ctx.fillRect(sx, sy - 1, 1, 2);
    // rising motes
    for (let i = 0; i < 6; i++) {
      const t = ((now * 0.34 + i * 0.19) % 1);
      ctx.fillStyle = col(i, (0.65 * (1 - t)).toFixed(3));
      ctx.fillRect(Math.round(x0 + w * (0.12 + i * 0.146) + Math.sin(now * 2 + i) * 2), Math.round(y0 + h - 2 - t * (h - 3)), 1, 2);
    }
    ctx.restore();
  }

  // ============================================================ MINIMAP
  function drawMinimap() {
    const m = G.map, cv = $('minimap'); if (!m || !cv) return;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const CW = 304, CH = 186;
    ctx.clearRect(0, 0, CW, CH); ctx.fillStyle = '#07151f'; ctx.fillRect(0, 0, CW, CH);
    const mw = m.w * T, mh = m.h * T;
    const k = Math.min((CW - 8) / mw, (CH - 8) / mh);
    const w = Math.round(mw * k), h = Math.round(mh * k), ox = Math.floor((CW - w) / 2), oy = Math.floor((CH - h) / 2);
    if (G.mapImg) ctx.drawImage(G.mapImg, 0, 0, mw, mh, ox, oy, w, h);
    ctx.fillStyle = 'rgba(4,15,25,.18)'; ctx.fillRect(ox, oy, w, h);
    // exits
    for (const ex of m.exits || []) {
      const locked = ex.require && flameCount() < ex.require;
      ctx.fillStyle = locked ? 'rgba(130,120,168,.9)' : 'rgba(255,220,150,.9)';
      ctx.fillRect(Math.round(ox + ex.tx * T * k) - 1, Math.round(oy + ex.ty * T * k) - 1, Math.max(3, Math.round(ex.tw * T * k)) + 2, Math.max(2, Math.round(ex.th * T * k)) + 2);
    }
    // npcs
    for (const n of m.npcs || []) { ctx.fillStyle = '#f6e2b6'; ctx.fillRect(Math.round(ox + (n.tx * T + 8) * k) - 2, Math.round(oy + (n.ty * T + 8) * k) - 2, 4, 4); }
    for (const b of m.beacons || []) {
      const lit = !!G.run.flames[b.id];
      ctx.fillStyle = lit ? '#ffe6a8' : '#9fe6de'; ctx.fillRect(Math.round(ox + (b.tx * T + 8) * k) - 2, Math.round(oy + (b.ty * T + 8) * k) - 2, 4, 4);
    }
    if (portalActive() && m.portal) { ctx.fillStyle = '#a8f0e4'; ctx.fillRect(Math.round(ox + (m.portal.tx * T + 8) * k) - 3, Math.round(oy + (m.portal.ty * T + 8) * k) - 3, 6, 6); }
    // enemies
    for (const e of G.enemies) if (!e.dead && e.type !== 'boss') { ctx.fillStyle = 'rgba(255,130,112,.85)'; ctx.fillRect(Math.round(ox + e.x * k) - 1, Math.round(oy + e.y * k) - 1, 3, 3); }
    if (G.boss && !G.boss.dead) { ctx.fillStyle = '#ffb083'; ctx.fillRect(Math.round(ox + G.boss.x * k) - 3, Math.round(oy + G.boss.y * k) - 3, 6, 6); }
    // target
    const ot = objectiveTarget();
    if (ot && ot.map === G.mapId) {
      const tx = Math.round(ox + ot.x * k), ty = Math.round(oy + ot.y * k + 12);
      const r = 5 + Math.sin(performance.now() / 240) * 1.2;
      ctx.strokeStyle = '#ffe8ae'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty - r); ctx.lineTo(tx + r, ty); ctx.lineTo(tx, ty + r); ctx.lineTo(tx - r, ty); ctx.closePath(); ctx.stroke();
    }
    // player
    if (G.P) {
      const px = Math.round(ox + G.P.x * k), py = Math.round(oy + G.P.y * k);
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 180);
      ctx.fillStyle = 'rgba(255,244,210,' + (0.25 + 0.2 * pulse) + ')'; ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff8e1'; ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = '#e8694b'; ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // viewport rect
    if (G.P) {
      const cxp = clamp(G.cam.x, 0, Math.max(0, mw - VW)), cyp = clamp(G.cam.y, 0, Math.max(0, mh - VH));
      ctx.strokeStyle = 'rgba(255,235,193,.45)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(Math.round(ox + cxp * k) + 0.5, Math.round(oy + cyp * k) + 0.5, Math.round(VW * k), Math.round(VH * k));
    }
    // frame
    ctx.strokeStyle = 'rgba(244,214,165,.22)'; ctx.lineWidth = 2; ctx.strokeRect(ox - 2, oy - 2, w + 4, h + 4);
  }

  // ============================================================ DEBUG API (QA / test hook)
  function makeDebugApi() {
    return {
      get ready() { return G.ready; },
      maps() { return Object.keys(MAPS); },
      state() {
        const P = G.P;
        return {
          phase: G.phase, mapId: G.mapId, x: P ? +P.x.toFixed(1) : null, y: P ? +P.y.toFixed(1) : null,
          dir: P?.dir, hp: P?.hp ?? null, maxHp: G.run ? maxHp() : null, atk: G.run ? atkValue() : null, energy: +(G.energy || 0).toFixed(1), coins: G.run?.coins ?? 0,
          crystals: G.run?.coins ?? 0, kills: G.run?.kills ?? 0, deaths: G.run?.deaths ?? 0,
          flames: G.run ? { ...G.run.flames } : null, flags: G.run ? { ...G.run.flags } : null,
          chests: G.run ? { ...G.run.chests } : null,
          enemies: G.enemies.filter((e) => !e.dead).map((e) => ({ id: e.id, type: e.type, x: +e.x.toFixed(1), y: +e.y.toFixed(1), hp: e.hp, maxHp: e.maxHp, h: e.def.h, state: e.state, event: e.event, summon: !!e.summon })),
          projectiles: G.projectiles.length,
          boss: G.boss && !G.boss.dead ? { type: G.boss.type, hp: G.boss.hp, maxHp: G.boss.maxHp, enraged: !!G.boss.enraged, state: G.boss.state, phase: G.boss.phase, stunT: +(G.boss.stunT || 0).toFixed(2) } : null,
          event: G.event ? { ...G.event } : null,
          dialogueOpen: !!G.dialogue, dialogueText: $('dlg-text').textContent, dialogueDone: G.dialogue ? G.dialogue.shown >= G.dialogue.lines[G.dialogue.idx].text.length : false, dialogueIdx: G.dialogue?.idx, dialogueLen: G.dialogue?.lines.length,
          prompt: G.prompt ? { type: G.prompt.type, key: G.prompt.key, label: G.prompt.label } : null,
          transitioning: G.transitioning, paused: G.paused, shopOpen: G.shopOpen, dead: G.dead,
          quest: $('quest-text').textContent, mapName: $('map-name').textContent,
          scene: ['title', 'game', 'ending'].find((s) => $('scene-' + s).classList.contains('active')),
          cam: { x: +(G.cam?.x || 0).toFixed(3), y: +(G.cam?.y || 0).toFixed(3) }, rd: G._rd ? { ...G._rd } : null,
          updated: { checkpoint: G.run?.checkpoint, meta: G.map ? { name: G.map.name, w: G.map.w, h: G.map.h } : null },
        };
      },
      warp(mapId, tx, ty) {
        if (!MAPS[mapId] || G.transitioning) return false;
        if (G.phase !== 'play') { setScene('game'); G.phase = 'play'; }
        loadMap(mapId, tx, ty, { silent: true }); return true;
      },
      teleport(tx, ty) { if (!G.P) return; const p = tilePos(tx, ty); G.P.x = p.x; G.P.y = p.y; },
      teleportPx(x, y) { if (!G.P) return; G.P.x = x; G.P.y = y; G.P.kx = 0; G.P.ky = 0; },
      face(dir) { if (G.P && DIRV[dir]) G.P.dir = dir; },
      rawHurt(n) { if (!G.P) return false; G.god = false; G.P.iframes = 0; return damagePlayer(n, null, null, 'hit'); },
      setGod(v) { G.god = !!v; },
      setFlames(f) { for (const k of ['wind', 'forest', 'shrine']) if (k in f) G.run.flames[k] = !!f[k]; rebuildBlocks(); updateQuestDom(true); updateHUD(true); },
      setEnergy(v) { G.energy = clamp(v, 0, 100); },
      setCoins(v) { G.run.coins = v; updateHUD(true); },
      hurt(n) { return damagePlayer(n, null, null, 'hit'); },
      healFull() { if (G.P) { G.P.hp = maxHp(); updateHUD(true); } },
      spawnEnemy(type, tx, ty) { const p = tilePos(tx, ty); const e = makeEnemy(type, p.x, p.y); G.enemies.push(e); return e.id; },
      clearEnemies() { for (const e of G.enemies) if (!e.boss) e.dead = true; G.projectiles = []; },
      killBoss() { if (G.boss && !G.boss.dead) { const b = G.boss; b.hp = 1; damageEnemy(b, 99, 1, 0, true, true); } },
      interact() { tryInteract(); },
      skipDialogue() { let guard = 0; while (G.dialogue && guard++ < 80) { if (G.dialogue.shown < G.dialogue.lines[G.dialogue.idx].text.length) { G.dialogue.shown = G.dialogue.lines[G.dialogue.idx].text.length; $('dlg-text').textContent = G.dialogue.lines[G.dialogue.idx].text; } advanceDialogue(); } },
      eraseSave() { eraseSave(); refreshTitle(); },
      startNewGame, continueGame,
      get mapBlocked() { return G.extraBlocks; },
    };
  }

  // expose state for tests (init() runs at load below)
  init();
})();
