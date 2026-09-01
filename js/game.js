/* Cosmic Cluck — main game.
   A browser space shooter inspired by classic chicken-invasion arcade games.
   Vanilla JS + Canvas 2D, no dependencies. */
(function () {
  'use strict';

  /* ================= helpers ================= */
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hyp2 = (dx, dy) => dx * dx + dy * dy;
  const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const DEBUG = /[?&]debug=1/.test(location.search);

  /* ================= canvas ================= */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, U = 1;

  let resizeTimer = 0;
  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    U = clamp(Math.min(W / 460, H / 760), 0.6, 1.5);
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { Sprites.build(U); makeStars(); }, 120);
    if (player) {
      player.x = clamp(player.x, 20, W - 20);
      player.y = clamp(player.y, H * 0.3, H - 30);
      input.tx = player.x;
      input.ty = player.y;
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  /* ================= persistent data ================= */
  function loadHi() {
    try { return parseInt(localStorage.getItem('cosmicCluckHi') || '0', 10) || 0; } catch (e) { return 0; }
  }
  function saveHi(v) {
    try { localStorage.setItem('cosmicCluckHi', String(v)); } catch (e) { /* ignore */ }
  }

  /* ================= game state ================= */
  const game = {
    state: 'title',      // title | intro | playing | levelclear | dying | gameover | victory
    stateT: 0,           // time in current state
    time: 0,
    level: 0,
    waveIdx: 0,
    score: 0,
    hi: loadHi(),
    lives: 3,
    missiles: 1,
    power: 1,
    food: 0,
    nextLifeAt: 30000,
    shake: 0,
    banner: null,        // {text, sub, t, dur}
    paused: false,
    invincible: false,   // debug only
  };

  let player = null;
  let wave = null;
  const enemies = [];
  const bullets = [];
  const eggs = [];
  const drops = [];
  const particles = [];
  const popups = [];
  let stars = [];

  function makeStars() {
    stars = [];
    const n = Math.round((W * H) / 6500);
    for (let i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        z: 0.25 + Math.random() * 0.75, // depth: speed + brightness
        r: Math.random() < 0.12 ? 1.8 : 1.1,
      });
    }
  }

  /* ================= level definitions =================
     Three hand-tuned levels. Difficulty scales with level index. */
  const LEVELS = [
    {
      name: 'FIRST CONTACT',
      waves: [
        { type: 'grid', rows: 3, cols: 6 },
        { type: 'orbit', count: 10 },
        { type: 'rain', count: 10 },
        { type: 'grid', rows: 4, cols: 7 },
      ],
    },
    {
      name: 'THE YOLK STAR',
      waves: [
        { type: 'orbit', count: 14 },
        { type: 'asteroids', count: 12 },
        { type: 'grid', rows: 4, cols: 7 },
        { type: 'grid', rows: 4, cols: 8, tight: true },
      ],
    },
    {
      name: 'MOTHER HEN',
      waves: [
        { type: 'rain', count: 15 },
        { type: 'orbit', count: 16 },
        { type: 'grid', rows: 5, cols: 8 },
        { type: 'boss' },
      ],
    },
  ];

  const diff = () => 1 + game.level * 0.32 + game.waveIdx * 0.045;

  /* ================= input ================= */
  const input = {
    tx: 0, ty: 0,          // ship target position
    keys: {},
    touchId: null,
    lastTouchX: 0, lastTouchY: 0,
    mouseInside: false,
  };

  canvas.addEventListener('pointerdown', (e) => {
    SFX.unlock();
    if (e.pointerType === 'mouse') {
      input.tx = e.clientX;
      input.ty = e.clientY;
    } else {
      input.touchId = e.pointerId;
      input.lastTouchX = e.clientX;
      input.lastTouchY = e.clientY;
    }
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      // Chicken-Invaders-style: the ship chases the cursor.
      input.tx = e.clientX;
      input.ty = e.clientY;
    } else if (e.pointerId === input.touchId) {
      // Relative drag: the ship moves with the finger's delta, so the
      // finger never has to cover the ship.
      const dx = e.clientX - input.lastTouchX;
      const dy = e.clientY - input.lastTouchY;
      input.lastTouchX = e.clientX;
      input.lastTouchY = e.clientY;
      input.tx += dx * 1.15;
      input.ty += dy * 1.15;
    }
    e.preventDefault();
  });

  function endTouch(e) {
    if (e.pointerId === input.touchId) input.touchId = null;
  }
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  window.addEventListener('keydown', (e) => {
    input.keys[e.code] = true;
    SFX.unlock();
    if (e.code === 'KeyM' || e.code === 'Space') fireMissile();
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (DEBUG && game.state === 'playing') {
      if (e.code === 'KeyK') { enemies.forEach((en) => { if (!en.dead) { en.hp = 0; killEnemy(en, true); } }); cleanupDead(); } // kill wave
      if (e.code === 'KeyI') { game.invincible = !game.invincible; popup(W / 2, H / 2, game.invincible ? 'INVINCIBLE ON' : 'INVINCIBLE OFF', '#ffd23f'); }
      if (e.code === 'KeyG') upgradeWeapon();
      if (e.code === 'KeyD') { player.invuln = 0; hitPlayer(); } // take a hit
    }
  });
  window.addEventListener('keyup', (e) => { input.keys[e.code] = false; });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'playing' && !game.paused) togglePause();
  });

  window.addEventListener('pagehide', () => saveHi(game.hi));

  /* ================= DOM ================= */
  const $ = (id) => document.getElementById(id);
  const screens = {
    title: $('screen-title'),
    pause: $('screen-pause'),
    gameover: $('screen-gameover'),
    victory: $('screen-victory'),
  };
  const hudButtons = $('hud-buttons');
  const btnMissile = $('btn-missile');
  const missileCount = $('missile-count');
  const btnMute = $('btn-mute');

  function showScreen(name) {
    for (const k in screens) screens[k].classList.toggle('hidden', k !== name);
  }
  function hideScreens() { showScreen('__none__'); }

  function syncMuteBtn() { btnMute.classList.toggle('off', SFX.muted); }
  syncMuteBtn();

  $('btn-start').addEventListener('click', () => { SFX.unlock(); SFX.click(); startGame(); });
  $('btn-retry').addEventListener('click', () => { SFX.unlock(); SFX.click(); startGame(); });
  $('btn-again').addEventListener('click', () => { SFX.unlock(); SFX.click(); startGame(); });
  $('btn-resume').addEventListener('click', () => { SFX.click(); togglePause(); });
  $('btn-quit').addEventListener('click', () => { SFX.click(); game.paused = false; startGame(); });
  $('btn-title').addEventListener('click', () => { SFX.click(); quitToTitle(); });
  $('btn-pause').addEventListener('click', () => { SFX.click(); togglePause(); });
  btnMute.addEventListener('click', () => { SFX.unlock(); SFX.toggleMute(); syncMuteBtn(); });
  btnMissile.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); SFX.unlock(); fireMissile(); });

  function togglePause() {
    if (game.state !== 'playing' && game.state !== 'dying') return;
    game.paused = !game.paused;
    screens.pause.classList.toggle('hidden', !game.paused);
  }

  function syncHudButtons() {
    const inGame = game.state === 'playing' || game.state === 'dying' || game.state === 'intro' || game.state === 'levelclear';
    hudButtons.classList.toggle('hidden', !(inGame || game.state === 'title'));
    btnMissile.classList.toggle('hidden', !inGame);
    btnMissile.classList.toggle('empty', game.missiles <= 0);
    missileCount.textContent = game.missiles;
    document.body.classList.toggle('on-title', game.state === 'title');
  }

  /* ================= flow ================= */
  function setState(s) {
    game.state = s;
    game.stateT = 0;
    syncHudButtons();
  }

  function startGame() {
    game.score = 0;
    game.lives = 3;
    game.missiles = 1;
    game.power = 1;
    game.food = 0;
    game.level = 0;
    game.nextLifeAt = 30000;
    game.paused = false;
    enemies.length = bullets.length = eggs.length = drops.length = particles.length = popups.length = 0;
    player = {
      x: W / 2,
      y: H - 90 * U,
      r: 13 * U,
      invuln: 2,
      fireT: 0,
      flame: 0,
    };
    input.tx = player.x;
    input.ty = player.y;
    hideScreens();
    startLevel();
  }

  function quitToTitle() {
    game.paused = false;
    game.banner = null;
    game.shake = 0;
    enemies.length = bullets.length = eggs.length = drops.length = particles.length = popups.length = 0;
    player = null;
    wave = null;
    saveHi(game.hi);
    setState('title');
    $('title-hiscore').textContent = fmt(game.hi);
    showScreen('title');
  }

  function startLevel() {
    game.waveIdx = 0;
    setState('intro');
    banner('LEVEL ' + (game.level + 1), LEVELS[game.level].name, 2.0);
  }

  function banner(text, sub, dur) {
    game.banner = { text, sub: sub || '', t: 0, dur: dur || 1.6 };
  }

  function popup(x, y, txt, color) {
    popups.push({ x, y, txt, color: color || '#ffffff', t: 0 });
  }

  function addScore(n, x, y) {
    game.score += n;
    if (x !== undefined) popup(x, y, '+' + n, '#ffd23f');
    if (game.score >= game.nextLifeAt) {
      game.nextLifeAt += 30000;
      game.lives++;
      popup(player.x, player.y - 40 * U, 'EXTRA LIFE!', '#69db7c');
      SFX.extraLife();
    }
    if (game.score > game.hi) game.hi = game.score;
  }

  /* ================= waves ================= */
  function startWave() {
    const def = LEVELS[game.level].waves[game.waveIdx];
    wave = {
      def,
      age: 0,
      spawned: 0,
      spawnT: 0,
      total: def.count || (def.rows ? def.rows * def.cols : 1),
      doneT: 0,
    };
    setState('playing');
    const nWaves = LEVELS[game.level].waves.length;
    if (def.type === 'boss') {
      banner('FINAL WAVE', 'THE MOTHER HEN APPROACHES', 2.2);
      SFX.bossRoar();
    } else {
      banner('WAVE ' + (game.waveIdx + 1) + ' / ' + nWaves, waveTitle(def.type), 1.5);
    }
    spawnWaveEnemies(def);
  }

  function waveTitle(type) {
    switch (type) {
      case 'grid': return 'CHICKEN FORMATION';
      case 'orbit': return 'THE FLOCK SWARMS';
      case 'rain': return 'CHICK PARATROOPERS';
      case 'asteroids': return 'ASTEROID FIELD';
      default: return '';
    }
  }

  function spawnWaveEnemies(def) {
    const d = diff();
    if (def.type === 'grid') {
      const hp = 1 + game.level;
      for (let r = 0; r < def.rows; r++) {
        for (let c = 0; c < def.cols; c++) {
          enemies.push({
            kind: 'chicken', move: 'grid',
            row: r, col: c, rows: def.rows, cols: def.cols, tight: !!def.tight,
            x: W / 2 + (c - (def.cols - 1) / 2) * 40, y: -60 - r * 44,
            sx: 0, sy: 0,
            r: 20 * U, hp, maxHp: hp,
            flyIn: 0, flyDur: 0.9 + (r * def.cols + c) * 0.045,
            phase: Math.random() * TAU,
            eggRate: 0.075 * d,
            score: 100 + game.level * 25,
          });
          wave.spawned++;
        }
      }
    } else if (def.type === 'orbit') {
      const hp = 1 + game.level;
      for (let i = 0; i < def.count; i++) {
        enemies.push({
          kind: 'chicken', move: 'orbit',
          idx: i, n: def.count,
          x: W / 2, y: -60,
          r: 20 * U, hp, maxHp: hp,
          flyIn: 0, flyDur: 1.1 + i * 0.08,
          speed: (0.55 + game.level * 0.08),
          phase: (i / def.count) * TAU,
          eggRate: 0.055 * d,
          score: 120 + game.level * 25,
        });
        wave.spawned++;
      }
    } else if (def.type === 'rain' || def.type === 'asteroids') {
      // spawned over time in updateWave()
      wave.interval = def.type === 'rain' ? Math.max(0.35, 0.75 / d) : Math.max(0.42, 0.95 / d);
    } else if (def.type === 'boss') {
      const hp = Math.round(300 * d);
      enemies.push({
        kind: 'boss', move: 'boss',
        x: W / 2, y: -180 * U,
        r: 62 * U, hp, maxHp: hp,
        flyIn: 0, flyDur: 2.2,
        mode: 'sway', modeT: 0, attackT: 1.4,
        diveX: 0, diveY: 0, homeY: H * 0.2,
        phase: 0,
        score: 5000,
      });
      wave.spawned = 1;
    }
  }

  function spawnRainChick() {
    const d = diff();
    enemies.push({
      kind: 'chick', move: 'rain',
      baseX: rand(40 * U, W - 40 * U),
      x: 0, y: -50 * U,
      vy: rand(65, 105) * U * (0.8 + d * 0.25),
      swayA: rand(18, 55) * U,
      phase: rand(0, TAU),
      r: 15 * U, hp: 1, maxHp: 1,
      eggRate: 0.035 * d,
      score: 80 + game.level * 20,
      t: 0,
    });
  }

  function spawnAsteroid() {
    const d = diff();
    const radius = rand(16, 40) * U;
    enemies.push({
      kind: 'asteroid', move: 'ast',
      x: rand(radius, W - radius), y: -radius * 2,
      vx: rand(-45, 45) * U,
      vy: rand(80, 140) * U * (0.75 + d * 0.28),
      rot: rand(0, TAU), vrot: rand(-1.6, 1.6),
      r: radius, hp: Math.max(1, Math.round(radius / (9 * U))),
      sprite: Sprites.makeAsteroid(radius, Math.floor(rand(1, 99999))),
      score: 60,
    });
  }

  function updateWave(dt) {
    wave.age += dt;
    const def = wave.def;

    // timed spawners
    if (def.type === 'rain' || def.type === 'asteroids') {
      if (wave.spawned < wave.total) {
        wave.spawnT -= dt;
        if (wave.spawnT <= 0) {
          wave.spawnT = wave.interval * rand(0.7, 1.3);
          if (def.type === 'rain') spawnRainChick(); else spawnAsteroid();
          wave.spawned++;
        }
      }
    }

    // wave complete?
    if (wave.spawned >= wave.total && enemies.length === 0) {
      wave.doneT += dt;
      if (wave.doneT > 0.7) {
        SFX.waveClear();
        addScore(250 + game.level * 150);
        game.waveIdx++;
        if (game.waveIdx >= LEVELS[game.level].waves.length) {
          if (game.level >= LEVELS.length - 1) {
            setState('victory');
          } else {
            setState('levelclear');
            banner('LEVEL ' + (game.level + 1) + ' CLEAR!', 'BONUS +1000', 2.2);
            addScore(1000);
          }
        } else {
          startWave();
        }
      }
    }
  }

  /* ================= enemies ================= */
  function updateEnemy(e, dt) {
    if (e.hitT > 0) e.hitT -= dt;
    e.flyIn = Math.min(e.flyIn + dt, e.flyDur);
    const fi = e.flyDur > 0 ? e.flyIn / e.flyDur : 1;
    const ease = 1 - Math.pow(1 - fi, 3);

    if (e.move === 'grid') {
      const cols = e.cols;
      const sx = Math.min((e.tight ? 52 : 60) * U, (W * 0.86) / cols);
      const sy = 51 * U;
      const swayA = clamp((W - cols * sx) / 2 - 14, 8, W * 0.18);
      const creep = Math.min(wave.age * 3.5 * U, H * 0.1);
      const ax = W / 2 + Math.sin(game.time * 0.55 + game.level) * swayA;
      const ay = H * 0.12 + creep + Math.sin(game.time * 0.8) * 8 * U;
      const gx = ax + (e.col - (cols - 1) / 2) * sx;
      const gy = ay + e.row * sy + Math.sin(game.time * 2 + e.phase) * 3 * U;
      if (fi < 1) {
        // fly in from above, staggered
        const startX = W / 2 + (e.col - (cols - 1) / 2) * 40;
        const startY = -60 - e.row * 44;
        e.x = lerp(startX, gx, ease);
        e.y = lerp(startY, gy, ease);
      } else {
        e.x = gx;
        e.y = gy;
      }
    } else if (e.move === 'orbit') {
      const cx = W / 2, cy = H * 0.3;
      const Rx = W * 0.37, Ry = H * 0.17;
      const a = game.time * e.speed + e.phase;
      const gx = cx + Math.sin(a) * Rx;
      const gy = cy + Math.sin(a * 2) * Ry;
      if (fi < 1) {
        e.x = lerp(W / 2, gx, ease);
        e.y = lerp(-60, gy, ease);
      } else {
        e.x = gx;
        e.y = gy;
      }
    } else if (e.move === 'rain') {
      e.t += dt;
      e.y += e.vy * dt;
      e.x = e.baseX + Math.sin(e.t * 2.2 + e.phase) * e.swayA;
      if (e.y > H + 60 * U) {
        // loop back to the top so the wave can always be finished
        e.y = -50 * U;
        e.baseX = rand(40 * U, W - 40 * U);
      }
    } else if (e.move === 'ast') {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rot += e.vrot * dt;
      if (e.x < e.r * 0.5 || e.x > W - e.r * 0.5) e.vx *= -1;
      if (e.y > H + e.r * 2.5) e.dead = true; // dodged — passes harmlessly off screen
    } else if (e.move === 'boss') {
      updateBoss(e, dt, fi, ease);
    }

    // egg laying
    if (e.eggRate && fi >= 1 && game.state === 'playing') {
      if (Math.random() < e.eggRate * dt) dropEgg(e.x, e.y + e.r * 0.7, false);
    }
  }

  function updateBoss(b, dt, fi, ease) {
    const d = diff();
    if (fi < 1) {
      b.x = W / 2;
      b.y = lerp(-180 * U, b.homeY, ease);
      return;
    }
    b.modeT += dt;
    b.phase += dt;
    if (b.mode === 'sway') {
      b.x = W / 2 + Math.sin(b.phase * 0.55) * W * 0.3;
      b.y = b.homeY + Math.sin(b.phase * 1.2) * H * 0.045;
      // egg attacks
      b.attackT -= dt;
      if (b.attackT <= 0) {
        b.attackT = Math.max(0.9, 2.1 / d);
        const spread = b.hp < b.maxHp * 0.5 ? 5 : 3;
        for (let i = 0; i < spread; i++) {
          const t = i / (spread - 1) - 0.5;
          const aimX = (player.x - b.x) * 0.55 + t * 240 * U;
          dropEgg(b.x + t * 50 * U, b.y + b.r * 0.6, true, aimX * 0.55);
        }
        SFX.squawk();
      }
      // occasional dive once damaged
      if (b.hp < b.maxHp * 0.62 && b.modeT > 5.5) {
        b.mode = 'dive';
        b.modeT = 0;
        b.diveX = b.x;
        b.diveY = b.y;
        b.targetX = clamp(player.x, 60 * U, W - 60 * U);
        b.targetY = Math.min(player.y - 30 * U, H * 0.72);
        SFX.bossRoar();
      }
    } else if (b.mode === 'dive') {
      const D = 1.9; // dive duration (down + back)
      const p = b.modeT / D;
      if (p >= 1) {
        b.mode = 'sway';
        b.modeT = 0;
        b.phase = Math.asin(clamp((b.x - W / 2) / (W * 0.3), -1, 1)) / 0.55;
      } else {
        const k = p < 0.5 ? (p * 2) : (2 - p * 2); // out and back
        const s = k * k * (3 - 2 * k);
        b.x = lerp(b.diveX, b.targetX, s);
        b.y = lerp(b.diveY, b.targetY, s);
      }
    }
  }

  function dropEgg(x, y, big, vx) {
    eggs.push({
      x, y,
      vx: vx || 0,
      vy: (big ? 120 : 105) * U * (0.8 + diff() * 0.3),
      r: (big ? 11 : 7) * U,
      big: !!big,
      rot: rand(-0.4, 0.4),
    });
  }

  function killEnemy(e, byMissile) {
    e.dead = true;
    addScore(e.score, e.x, e.y);
    if (e.kind === 'asteroid') {
      burst(e.x, e.y, 14, ['#a89a88', '#5d5346', '#c8b8a2'], 3 * U);
      if (!byMissile) { SFX.rockHit(); SFX.explode(); }
      return;
    }
    // feathers!
    burst(e.x, e.y, e.kind === 'boss' ? 60 : 16, ['#ffffff', '#f1e9d7', '#ffe066'], (e.kind === 'boss' ? 6 : 3.4) * U);
    if (!byMissile) SFX.squawk(); // the missile SFX already covers a screen wipe

    if (e.kind === 'boss') {
      SFX.explode();
      game.shake = 22;
      for (let i = 0; i < 6; i++) {
        drops.push(makeDrop(e.x + rand(-70, 70) * U, e.y + rand(-40, 40) * U, i === 0 ? 'gift' : 'food'));
      }
      return;
    }
    if (!byMissile || Math.random() < 0.5) {
      const roll = Math.random();
      if (roll < 0.3) drops.push(makeDrop(e.x, e.y, 'food'));
      else if (roll < 0.36) drops.push(makeDrop(e.x, e.y, 'gift'));
      else if (roll < 0.385) drops.push(makeDrop(e.x, e.y, 'missile'));
    }
  }

  function makeDrop(x, y, type) {
    return { x, y, type, vy: 70 * U, t: rand(0, TAU), r: 16 * U };
  }

  /* ================= weapons ================= */
  const VOLLEYS = [
    [[0, 0]],
    [[-7, 0], [7, 0]],
    [[0, 0], [-10, -0.1], [10, 0.1]],
    [[-6, 0], [6, 0], [-14, -0.14], [14, 0.14]],
    [[0, 0], [-9, 0], [9, 0], [-17, -0.18], [17, 0.18]],
    [[-5, 0], [5, 0], [-13, -0.1], [13, 0.1], [-20, -0.22], [20, 0.22]],
  ];
  const MAX_POWER = VOLLEYS.length;

  function fireVolley() {
    const v = VOLLEYS[game.power - 1];
    const speed = 640 * U;
    for (const [off, ang] of v) {
      bullets.push({
        x: player.x + off * U,
        y: player.y - 18 * U,
        vx: Math.sin(ang) * speed,
        vy: -Math.cos(ang) * speed,
        r: 4 * U,
      });
    }
    SFX.shoot();
  }

  function upgradeWeapon() {
    if (game.power < MAX_POWER) {
      game.power++;
      popup(player.x, player.y - 40 * U, 'WEAPON UP!', '#4dabf7');
    } else {
      addScore(500, player.x, player.y - 40 * U);
    }
    SFX.powerup();
  }

  function fireMissile() {
    if (game.state !== 'playing' || game.paused || game.missiles <= 0) return;
    game.missiles--;
    syncHudButtons();
    SFX.missile();
    game.shake = 18;
    // white flash + damage everything on screen
    particles.push({ x: W / 2, y: H / 2, vx: 0, vy: 0, r: Math.max(W, H), life: 0.35, t: 0, color: 'rgba(255,240,200,0.85)', flash: true });
    eggs.length = 0;
    let survivors = 0;
    for (const e of enemies) {
      const dmg = e.kind === 'boss' ? 60 : 50;
      e.hp -= dmg;
      if (e.hp <= 0) killEnemy(e, true);
      else { e.hitT = 0.1; survivors++; }
    }
    if (survivors) SFX.hit(); // one hit sound, not one per enemy
    cleanupDead();
  }

  function cleanupDead() {
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
  }

  /* ================= particles / fx ================= */
  function burst(x, y, n, colors, spd) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(30, 130) * (spd || 2);
      particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        r: rand(1.6, 4.2) * U,
        life: rand(0.4, 0.9),
        t: 0,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  /* ================= player ================= */
  function updatePlayer(dt) {
    // keyboard steering adjusts the target
    const ks = 460 * U * dt;
    if (input.keys.ArrowLeft || input.keys.KeyA) input.tx -= ks;
    if (input.keys.ArrowRight || input.keys.KeyD) input.tx += ks;
    if (input.keys.ArrowUp || input.keys.KeyW) input.ty -= ks;
    if (input.keys.ArrowDown || input.keys.KeyS) input.ty += ks;

    input.tx = clamp(input.tx, 18 * U, W - 18 * U);
    input.ty = clamp(input.ty, H * 0.28, H - 24 * U);

    // smooth chase
    const k = 1 - Math.exp(-dt * 14);
    player.x = lerp(player.x, input.tx, k);
    player.y = lerp(player.y, input.ty, k);

    player.invuln = Math.max(0, player.invuln - dt);
    player.flame += dt * 30;

    // autofire
    player.fireT -= dt;
    if (player.fireT <= 0 && game.state === 'playing') {
      player.fireT = 1 / (6.5 + game.power * 0.4);
      fireVolley();
    }
  }

  function hitPlayer() {
    if (player.invuln > 0 || game.invincible) return;
    game.lives--;
    game.power = Math.max(1, game.power - 2);
    SFX.playerHit();
    game.shake = 20;
    burst(player.x, player.y, 40, ['#ff8787', '#ffd43b', '#e8590c', '#ffffff'], 4 * U);
    eggs.length = 0; // mercy clear
    if (game.lives < 0) {
      setState('dying');
    } else {
      player.invuln = 2.5;
      popup(player.x, player.y - 46 * U, game.lives === 0 ? 'LAST LIFE!' : 'OUCH!', '#ff6b6b');
    }
  }

  /* ================= update ================= */
  function update(dt) {
    game.time += dt;
    game.stateT += dt;
    game.shake = Math.max(0, game.shake - dt * 40);

    // starfield always scrolls
    const starSpeed = (game.state === 'title' ? 20 : 55) * U;
    for (const s of stars) {
      s.y += starSpeed * s.z * dt;
      if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
    }

    if (game.banner) {
      game.banner.t += dt;
      if (game.banner.t > game.banner.dur) game.banner = null;
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.t += dt;
      p.y -= 30 * U * dt;
      if (p.t > 1.1) popups.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t += dt;
      if (p.t >= p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
    }

    switch (game.state) {
      case 'title':
        return;

      case 'intro':
        updatePlayer(dt);
        updateWorld(dt, false); // keep bullets/drops/particles moving
        if (game.stateT > 2.0) startWave();
        return;

      case 'levelclear':
        updatePlayer(dt);
        updateWorld(dt, false);
        if (game.stateT > 2.4) {
          game.level++;
          startLevel();
        }
        return;

      case 'playing':
        updatePlayer(dt);
        updateWorld(dt, true);
        updateWave(dt);
        return;

      case 'dying':
        updateWorld(dt, false);
        if (game.stateT > 1.6) {
          saveHi(game.hi);
          setState('gameover');
          $('go-score').textContent = fmt(game.score);
          $('go-hiscore').textContent = fmt(game.hi);
          showScreen('gameover');
        }
        return;

      case 'victory':
        updateWorld(dt, false);
        if (game.stateT > 1.8 && screens.victory.classList.contains('hidden')) {
          saveHi(game.hi);
          $('v-score').textContent = fmt(game.score);
          $('v-hiscore').textContent = fmt(game.hi);
          showScreen('victory');
        }
        return;
    }
  }

  function updateWorld(dt, live) {
    const canCollect = game.state !== 'dying' && game.state !== 'victory';
    // bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -20 || b.x > W + 20) { bullets.splice(i, 1); continue; }
      // vs enemies
      for (const e of enemies) {
        if (e.dead) continue;
        const rr = e.r + b.r;
        if (hyp2(e.x - b.x, e.y - b.y) < rr * rr) {
          e.hp -= 1;
          e.hitT = 0.08;
          bullets.splice(i, 1);
          if (e.hp <= 0) killEnemy(e, false);
          else SFX.hit();
          break;
        }
      }
    }
    cleanupDead();

    // enemies
    for (const e of enemies) {
      updateEnemy(e, dt);
      if (live && player.invuln <= 0 && !game.invincible) {
        const rr = e.r * 0.82 + player.r;
        if (hyp2(e.x - player.x, e.y - player.y) < rr * rr) hitPlayer();
      }
    }

    // eggs
    for (let i = eggs.length - 1; i >= 0; i--) {
      const g = eggs[i];
      g.vy += 60 * U * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      if (g.y > H + 30) { eggs.splice(i, 1); continue; }
      if (live) {
        const rr = g.r + player.r;
        if (hyp2(g.x - player.x, g.y - player.y) < rr * rr) {
          eggs.splice(i, 1);
          burst(g.x, g.y, 8, ['#fff9db', '#ffe066'], 2 * U);
          SFX.splat();
          hitPlayer();
          break; // hitPlayer() may have emptied `eggs`
        }
      }
    }

    // drops
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.t += dt;
      d.y += d.vy * dt;
      d.x += Math.sin(d.t * 2.5) * 14 * U * dt;
      if (d.y > H + 30) { drops.splice(i, 1); continue; }
      const rr = d.r + player.r + 8 * U;
      if (canCollect && hyp2(d.x - player.x, d.y - player.y) < rr * rr) {
        drops.splice(i, 1);
        collectDrop(d);
      }
    }
  }

  function collectDrop(d) {
    if (d.type === 'food') {
      game.food++;
      addScore(100, d.x, d.y);
      SFX.pickup();
      if (game.food % 20 === 0) {
        game.missiles++;
        popup(player.x, player.y - 40 * U, '+1 MISSILE!', '#ffa94d');
        SFX.powerup();
        syncHudButtons();
      }
    } else if (d.type === 'gift') {
      upgradeWeapon();
      addScore(300);
    } else if (d.type === 'missile') {
      game.missiles++;
      addScore(200, d.x, d.y);
      popup(player.x, player.y - 40 * U, '+1 MISSILE!', '#ffa94d');
      SFX.powerup();
      syncHudButtons();
    }
  }

  /* ================= render ================= */
  function render() {
    // background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a0f24');
    bg.addColorStop(0.6, '#0c1128');
    bg.addColorStop(1, '#141034');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (game.shake > 0) {
      ctx.translate(rand(-game.shake, game.shake) * 0.5, rand(-game.shake, game.shake) * 0.5);
    }

    // stars
    for (const s of stars) {
      ctx.globalAlpha = 0.35 + s.z * 0.6;
      ctx.fillStyle = s.z > 0.8 ? '#cfe2ff' : '#8fa3cc';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    if (game.state !== 'title') {
      renderWorld();
      renderHUD();
    }
    ctx.restore();
  }

  function renderWorld() {
    const flap = Math.floor(game.time * 6) % 2;

    // drops
    for (const d of drops) {
      const spr = d.type === 'food' ? Sprites.food : d.type === 'gift' ? Sprites.gift : Sprites.missilePickup;
      const bob = Math.sin(d.t * 4) * 0.12 + 1;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(bob, bob);
      ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
      ctx.restore();
    }

    // bullets
    for (const b of bullets) {
      const grad = ctx.createLinearGradient(b.x, b.y - 14 * U, b.x, b.y + 6 * U);
      grad.addColorStop(0, 'rgba(120,220,255,0)');
      grad.addColorStop(0.6, '#7fd4ff');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 0.7, b.r * 2.4, 0, 0, TAU);
      ctx.fill();
    }

    // enemies
    for (const e of enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.hitT > 0) {
        ctx.globalAlpha = 0.6;
      }
      if (e.kind === 'chicken') {
        const s = Sprites.chicken[flap];
        ctx.drawImage(s, -s.width / 2, -s.height / 2);
      } else if (e.kind === 'chick') {
        const s = Sprites.chick[flap];
        ctx.drawImage(s, -s.width / 2, -s.height * 0.62);
      } else if (e.kind === 'boss') {
        const s = Sprites.boss[flap];
        ctx.drawImage(s, -s.width / 2, -s.height / 2);
      } else if (e.kind === 'asteroid') {
        ctx.rotate(e.rot);
        ctx.drawImage(e.sprite, -e.sprite.width / 2, -e.sprite.height / 2);
      }
      ctx.restore();
    }

    // eggs
    for (const g of eggs) {
      const spr = g.big ? Sprites.bigEgg : Sprites.egg;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
      ctx.restore();
    }

    // player
    if (player && game.state !== 'dying' && game.state !== 'gameover' && game.state !== 'victory') {
      const blink = player.invuln > 0 && Math.floor(player.invuln * 12) % 2 === 0;
      if (!blink) {
        const s = Sprites.ship;
        // engine flame
        const fl = (Math.sin(player.flame) * 0.25 + 1) * 14 * U;
        const grad = ctx.createLinearGradient(0, player.y + 20 * U, 0, player.y + 20 * U + fl);
        grad.addColorStop(0, '#ffd43b');
        grad.addColorStop(0.5, '#ff922b');
        grad.addColorStop(1, 'rgba(255,80,30,0)');
        ctx.fillStyle = grad;
        for (const off of [-4.5, 4.5]) {
          ctx.beginPath();
          ctx.ellipse(player.x + off * U, player.y + 22 * U + fl / 2, 4 * U, fl / 2 + 4 * U, 0, 0, TAU);
          ctx.fill();
        }
        ctx.drawImage(s, player.x - s.width / 2, player.y - s.height / 2);
      }
    }
    // player death explosion handled by burst particles at hit time
    if (game.state === 'dying' && game.stateT < 0.1 && player) {
      burst(player.x, player.y, 10, ['#ff8787', '#ffd43b', '#ffffff'], 5 * U);
    }

    // particles
    for (const p of particles) {
      const a = 1 - p.t / p.life;
      if (p.flash) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.8;
        ctx.fillRect(-50, -50, W + 100, H + 100);
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // popups
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(15 * U) + 'px "Trebuchet MS", sans-serif';
    for (const p of popups) {
      ctx.globalAlpha = clamp(1.4 - p.t, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.txt, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function renderHUD() {
    const pad = 10 * U + 4;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // lives (mini ships)
    const s = Sprites.ship;
    const mini = 24 * U;
    for (let i = 0; i < Math.max(0, game.lives); i++) {
      ctx.drawImage(s, pad + i * (mini + 5), pad, mini, mini);
    }

    // score
    ctx.font = '800 ' + Math.round(17 * U + 4) + 'px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'center';
    ctx.fillText(fmt(game.score), W / 2, pad);
    ctx.font = '600 ' + Math.round(10 * U + 2) + 'px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#8fa3cc';
    ctx.fillText('HI ' + fmt(game.hi), W / 2, pad + 22 * U + 6);

    // level + wave, left under lives
    ctx.textAlign = 'left';
    ctx.font = '700 ' + Math.round(11 * U + 2) + 'px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#7fd4ff';
    const nWaves = LEVELS[game.level] ? LEVELS[game.level].waves.length : 0;
    ctx.fillText('LV ' + (game.level + 1) + '  ·  WAVE ' + Math.min(game.waveIdx + 1, nWaves) + '/' + nWaves, pad, pad + mini + 8);

    // weapon power pips
    ctx.fillStyle = '#4dabf7';
    for (let i = 0; i < game.power; i++) {
      ctx.fillRect(pad + i * 9 * U, pad + mini + 26 * U, 6 * U, 6 * U);
    }

    // boss health bar
    const boss = enemies.find((e) => e.kind === 'boss');
    if (boss) {
      const bw = Math.min(W * 0.66, 420);
      const bx = (W - bw) / 2, by = pad + 44 * U + 8;
      ctx.fillStyle = 'rgba(10,16,34,0.7)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 12 * U + 4);
      ctx.fillStyle = '#40222a';
      ctx.fillRect(bx, by, bw, 12 * U);
      const hpFrac = clamp(boss.hp / boss.maxHp, 0, 1);
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, '#ff6b6b');
      grad.addColorStop(1, '#e03131');
      ctx.fillStyle = grad;
      ctx.fillRect(bx, by, bw * hpFrac, 12 * U);
      ctx.textAlign = 'center';
      ctx.font = '700 ' + Math.round(9 * U + 2) + 'px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#ffe3e3';
      ctx.fillText('MOTHER HEN', W / 2, by + 1.5 * U);
    }

    // banner
    if (game.banner) {
      const b = game.banner;
      const a = clamp(Math.min(b.t / 0.25, (b.dur - b.t) / 0.4), 0, 1);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(34 * U + 6) + 'px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#7fd4ff';
      ctx.shadowColor = 'rgba(72,168,255,0.8)';
      ctx.shadowBlur = 18;
      ctx.fillText(b.text, W / 2, H * 0.42);
      ctx.shadowBlur = 0;
      if (b.sub) {
        ctx.font = '700 ' + Math.round(14 * U + 3) + 'px "Trebuchet MS", sans-serif';
        ctx.fillStyle = '#ffd23f';
        ctx.fillText(b.sub, W / 2, H * 0.42 + 40 * U);
      }
      ctx.globalAlpha = 1;
      ctx.textBaseline = 'top';
    }
  }

  /* ================= main loop ================= */
  let lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min((t - lastT) / 1000 || 0, 0.05);
    lastT = t;
    if (game.paused) return;
    update(dt);
    render();
  }

  /* ================= boot ================= */
  document.body.classList.toggle('is-touch',
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (navigator.maxTouchPoints || 0) > 0);
  resize();
  clearTimeout(resizeTimer);
  Sprites.build(U);
  makeStars();
  $('title-hiscore').textContent = fmt(game.hi);
  showScreen('title');
  syncHudButtons();
  requestAnimationFrame(frame);

  // Expose hooks for automated testing / debugging.
  window.__game = {
    get state() { return game.state; },
    get score() { return game.score; },
    get level() { return game.level; },
    get wave() { return game.waveIdx; },
    get lives() { return game.lives; },
    get enemies() { return enemies.length; },
    get player() { return player; },
    debug: DEBUG,
    start: startGame,
    killWave: () => { enemies.forEach((e) => { if (!e.dead) { e.hp = 0; killEnemy(e, true); } }); cleanupDead(); },
    setInvincible: (v) => { game.invincible = !!v; },
    hit: () => { if (player) { player.invuln = 0; hitPlayer(); } },
  };
})();
