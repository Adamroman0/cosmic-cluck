/* Cosmic Cluck — procedural sprite artwork.
   Every sprite is original vector art drawn onto offscreen canvases, so the
   game ships zero image assets and looks identical on every platform.
   Sprites.build(U) must be called once at startup and again whenever the
   unit scale changes (window resize). */
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w));
    c.height = Math.max(2, Math.ceil(h));
    return c;
  }

  function ell(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    ctx.fill();
  }

  /* ---- chicken (front view, facing the player), 2 wing frames ---- */
  function drawChickenBody(g, s, frame, opts) {
    opts = opts || {};
    const cx = s / 2;
    const bodyY = s * 0.56;
    const bodyRx = s * 0.27, bodyRy = s * 0.31;

    // dangling feet
    g.strokeStyle = '#e8920a';
    g.lineWidth = Math.max(1.5, s * 0.035);
    g.lineCap = 'round';
    for (const side of [-1, 1]) {
      const fx = cx + side * s * 0.1;
      g.beginPath();
      g.moveTo(fx, bodyY + bodyRy * 0.7);
      g.lineTo(fx, s * 0.93);
      g.moveTo(fx - s * 0.045, s * 0.98);
      g.lineTo(fx, s * 0.93);
      g.lineTo(fx + s * 0.045, s * 0.98);
      g.stroke();
    }

    // wings (frame 0 = raised, 1 = lowered)
    const wingLift = frame === 0 ? -s * 0.1 : s * 0.06;
    const wingRot = frame === 0 ? 0.85 : 0.35;
    g.fillStyle = opts.wing || '#e8e2d6';
    ell(g, cx - bodyRx * 1.12, bodyY + wingLift, s * 0.19, s * 0.1, -wingRot);
    ell(g, cx + bodyRx * 1.12, bodyY + wingLift, s * 0.19, s * 0.1, wingRot);

    // body
    const grad = g.createRadialGradient(cx - s * 0.08, bodyY - s * 0.1, s * 0.05, cx, bodyY, bodyRy * 1.25);
    grad.addColorStop(0, opts.body || '#ffffff');
    grad.addColorStop(1, opts.shade || '#d8d0c2');
    g.fillStyle = grad;
    ell(g, cx, bodyY, bodyRx, bodyRy, 0);

    // comb
    g.fillStyle = '#e03131';
    ell(g, cx - s * 0.09, s * 0.2, s * 0.055, s * 0.07, -0.3);
    ell(g, cx, s * 0.16, s * 0.06, s * 0.08, 0);
    ell(g, cx + s * 0.09, s * 0.2, s * 0.055, s * 0.07, 0.3);

    // eyes
    const eyeY = s * 0.42;
    g.fillStyle = '#fff';
    ell(g, cx - s * 0.105, eyeY, s * 0.075, s * 0.085, 0);
    ell(g, cx + s * 0.105, eyeY, s * 0.075, s * 0.085, 0);
    g.fillStyle = '#1a1a2e';
    const pupilY = eyeY + (opts.angry ? -s * 0.005 : s * 0.015);
    ell(g, cx - s * 0.095, pupilY, s * 0.035, s * 0.042, 0);
    ell(g, cx + s * 0.095, pupilY, s * 0.035, s * 0.042, 0);
    if (opts.angry) {
      g.strokeStyle = '#7a1f1f';
      g.lineWidth = s * 0.04;
      g.beginPath();
      g.moveTo(cx - s * 0.19, s * 0.31); g.lineTo(cx - s * 0.03, s * 0.37);
      g.moveTo(cx + s * 0.19, s * 0.31); g.lineTo(cx + s * 0.03, s * 0.37);
      g.stroke();
    }

    // beak
    g.fillStyle = '#f59f00';
    g.beginPath();
    g.moveTo(cx - s * 0.055, s * 0.49);
    g.lineTo(cx + s * 0.055, s * 0.49);
    g.lineTo(cx, s * 0.585);
    g.closePath();
    g.fill();

    // wattle
    g.fillStyle = '#e03131';
    ell(g, cx, s * 0.63, s * 0.035, s * 0.05, 0);
  }

  function makeChicken(size, frame) {
    const c = mk(size, size);
    drawChickenBody(c.getContext('2d'), size, frame);
    return c;
  }

  /* ---- boss: giant armored chicken ---- */
  function makeBoss(size, frame) {
    const c = mk(size, size);
    const g = c.getContext('2d');
    drawChickenBody(g, size, frame, { angry: true, body: '#fff4f0', shade: '#c9b2a4', wing: '#dcd0c4' });
    // battle helmet over the comb
    const cx = size / 2;
    g.fillStyle = '#5c6b7a';
    g.beginPath();
    g.arc(cx, size * 0.3, size * 0.22, Math.PI, 0);
    g.closePath();
    g.fill();
    g.fillStyle = '#8494a4';
    g.fillRect(cx - size * 0.22, size * 0.28, size * 0.44, size * 0.035);
    g.fillStyle = '#3e4a56';
    for (const rx of [-0.13, 0, 0.13]) ell(g, cx + rx * size, size * 0.2, size * 0.018, size * 0.018, 0);
    // spike on top
    g.fillStyle = '#c0ced9';
    g.beginPath();
    g.moveTo(cx - size * 0.025, size * 0.1);
    g.lineTo(cx + size * 0.025, size * 0.1);
    g.lineTo(cx, size * 0.015);
    g.closePath();
    g.fill();
    return c;
  }

  /* ---- chick with parachute, 2 sway frames ---- */
  function makeChick(size, frame) {
    const c = mk(size, size * 1.35);
    const g = c.getContext('2d');
    const cx = size / 2;
    const sway = frame === 0 ? -size * 0.04 : size * 0.04;
    const bodyY = size * 0.95;

    // parachute canopy
    g.fillStyle = '#ff8787';
    g.beginPath();
    g.arc(cx, size * 0.42, size * 0.42, Math.PI, 0);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffe3e3';
    g.beginPath();
    g.arc(cx, size * 0.42, size * 0.42, Math.PI * 1.25, Math.PI * 1.45);
    g.arc(cx, size * 0.42, size * 0.001, 0, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = Math.max(1, size * 0.025);
    g.beginPath();
    g.moveTo(cx - size * 0.4, size * 0.44); g.lineTo(cx + sway - size * 0.12, bodyY - size * 0.18);
    g.moveTo(cx + size * 0.4, size * 0.44); g.lineTo(cx + sway + size * 0.12, bodyY - size * 0.18);
    g.stroke();

    // body
    const bx = cx + sway;
    const grad = g.createRadialGradient(bx - size * 0.05, bodyY - size * 0.08, size * 0.03, bx, bodyY, size * 0.3);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(1, '#f5b301');
    g.fillStyle = grad;
    ell(g, bx, bodyY, size * 0.24, size * 0.26, 0);
    // wing stubs
    g.fillStyle = '#f0a500';
    ell(g, bx - size * 0.25, bodyY, size * 0.09, size * 0.055, -0.5);
    ell(g, bx + size * 0.25, bodyY, size * 0.09, size * 0.055, 0.5);
    // eyes
    g.fillStyle = '#1a1a2e';
    ell(g, bx - size * 0.08, bodyY - size * 0.06, size * 0.03, size * 0.035, 0);
    ell(g, bx + size * 0.08, bodyY - size * 0.06, size * 0.03, size * 0.035, 0);
    // beak
    g.fillStyle = '#f76707';
    g.beginPath();
    g.moveTo(bx - size * 0.045, bodyY + size * 0.005);
    g.lineTo(bx + size * 0.045, bodyY + size * 0.005);
    g.lineTo(bx, bodyY + size * 0.085);
    g.closePath();
    g.fill();
    return c;
  }

  /* ---- egg projectile ---- */
  function makeEgg(size) {
    const c = mk(size, size * 1.3);
    const g = c.getContext('2d');
    const cx = size / 2, cy = size * 0.65;
    const grad = g.createRadialGradient(cx - size * 0.12, cy - size * 0.2, size * 0.05, cx, cy, size * 0.68);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#cfc4ae');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(cx, cy, size * 0.4, size * 0.55, 0, 0, TAU);
    g.fill();
    return c;
  }

  /* ---- drumstick pickup ---- */
  function makeFood(size) {
    const c = mk(size, size);
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.rotate(-0.7);
    // bone
    g.strokeStyle = '#f4ecd8';
    g.lineWidth = size * 0.11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, size * 0.05);
    g.lineTo(0, size * 0.33);
    g.stroke();
    g.fillStyle = '#f4ecd8';
    ell(g, -size * 0.06, size * 0.36, size * 0.07, size * 0.07, 0);
    ell(g, size * 0.06, size * 0.36, size * 0.07, size * 0.07, 0);
    // meat
    const grad = g.createRadialGradient(-size * 0.08, -size * 0.2, size * 0.04, 0, -size * 0.12, size * 0.36);
    grad.addColorStop(0, '#d9822b');
    grad.addColorStop(1, '#a05a1c');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(0, -size * 0.12, size * 0.24, size * 0.3, 0, 0, TAU);
    g.fill();
    return c;
  }

  /* ---- gift box (weapon upgrade) ---- */
  function makeGift(size) {
    const c = mk(size, size);
    const g = c.getContext('2d');
    const pad = size * 0.12;
    const w = size - pad * 2;
    // box
    g.fillStyle = '#e8590c';
    g.fillRect(pad, pad + size * 0.08, w, w - size * 0.08);
    g.fillStyle = '#fa7430';
    g.fillRect(pad, pad + size * 0.08, w, size * 0.14);
    // ribbon
    g.fillStyle = '#ffd43b';
    g.fillRect(size / 2 - size * 0.06, pad, size * 0.12, size - pad * 2);
    g.fillRect(pad, size / 2 - size * 0.02, w, size * 0.12);
    // bow
    g.strokeStyle = '#ffd43b';
    g.lineWidth = size * 0.07;
    g.beginPath();
    g.ellipse(size / 2 - size * 0.11, pad + size * 0.02, size * 0.1, size * 0.06, -0.5, 0, TAU);
    g.ellipse(size / 2 + size * 0.11, pad + size * 0.02, size * 0.1, size * 0.06, 0.5, 0, TAU);
    g.stroke();
    return c;
  }

  /* ---- missile pickup ---- */
  function makeMissilePickup(size) {
    const c = mk(size, size);
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    // glow ring
    g.strokeStyle = 'rgba(255,170,60,0.55)';
    g.lineWidth = size * 0.05;
    g.beginPath();
    g.arc(0, 0, size * 0.44, 0, TAU);
    g.stroke();
    // rocket body
    g.fillStyle = '#c8d2dc';
    g.beginPath();
    g.moveTo(0, -size * 0.36);
    g.quadraticCurveTo(size * 0.13, -size * 0.1, size * 0.11, size * 0.18);
    g.lineTo(-size * 0.11, size * 0.18);
    g.quadraticCurveTo(-size * 0.13, -size * 0.1, 0, -size * 0.36);
    g.fill();
    // nose + fins
    g.fillStyle = '#e8590c';
    g.beginPath();
    g.moveTo(0, -size * 0.36);
    g.quadraticCurveTo(size * 0.12, -size * 0.16, size * 0.12, -size * 0.12);
    g.lineTo(-size * 0.12, -size * 0.12);
    g.quadraticCurveTo(-size * 0.12, -size * 0.16, 0, -size * 0.36);
    g.fill();
    g.beginPath();
    g.moveTo(-size * 0.11, size * 0.02); g.lineTo(-size * 0.22, size * 0.24); g.lineTo(-size * 0.11, size * 0.18);
    g.moveTo(size * 0.11, size * 0.02); g.lineTo(size * 0.22, size * 0.24); g.lineTo(size * 0.11, size * 0.18);
    g.fill();
    // window
    g.fillStyle = '#4dabf7';
    g.beginPath();
    g.arc(0, -size * 0.02, size * 0.05, 0, TAU);
    g.fill();
    return c;
  }

  /* ---- player ship ---- */
  function makeShip(size) {
    const c = mk(size, size);
    const g = c.getContext('2d');
    const cx = size / 2;
    // wings
    g.fillStyle = '#d6336c';
    g.beginPath();
    g.moveTo(cx - size * 0.1, size * 0.42);
    g.lineTo(cx - size * 0.46, size * 0.78);
    g.lineTo(cx - size * 0.4, size * 0.86);
    g.lineTo(cx - size * 0.12, size * 0.74);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(cx + size * 0.1, size * 0.42);
    g.lineTo(cx + size * 0.46, size * 0.78);
    g.lineTo(cx + size * 0.4, size * 0.86);
    g.lineTo(cx + size * 0.12, size * 0.74);
    g.closePath();
    g.fill();
    // fuselage
    const grad = g.createLinearGradient(cx - size * 0.16, 0, cx + size * 0.16, 0);
    grad.addColorStop(0, '#9db4c8');
    grad.addColorStop(0.5, '#f1f6fb');
    grad.addColorStop(1, '#8fa6ba');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cx, size * 0.04);
    g.quadraticCurveTo(cx + size * 0.17, size * 0.35, cx + size * 0.15, size * 0.72);
    g.quadraticCurveTo(cx + size * 0.1, size * 0.86, cx, size * 0.88);
    g.quadraticCurveTo(cx - size * 0.1, size * 0.86, cx - size * 0.15, size * 0.72);
    g.quadraticCurveTo(cx - size * 0.17, size * 0.35, cx, size * 0.04);
    g.fill();
    // cockpit
    const cg = g.createRadialGradient(cx - size * 0.03, size * 0.36, size * 0.01, cx, size * 0.4, size * 0.12);
    cg.addColorStop(0, '#b3ecff');
    cg.addColorStop(1, '#1c7ed6');
    g.fillStyle = cg;
    ell(g, cx, size * 0.4, size * 0.07, size * 0.12, 0);
    // engine nozzles
    g.fillStyle = '#495057';
    g.fillRect(cx - size * 0.11, size * 0.84, size * 0.08, size * 0.09);
    g.fillRect(cx + size * 0.03, size * 0.84, size * 0.08, size * 0.09);
    return c;
  }

  /* ---- asteroid (seeded, irregular) ---- */
  function makeAsteroid(radius, seed) {
    const s = radius * 2.4;
    const c = mk(s, s);
    const g = c.getContext('2d');
    const cx = s / 2, cy = s / 2;
    // cheap deterministic PRNG
    let st = (seed * 9301 + 49297) % 233280;
    const rnd = function () { st = (st * 9301 + 49297) % 233280; return st / 233280; };
    const pts = 11;
    g.beginPath();
    const radii = [];
    for (let i = 0; i < pts; i++) radii.push(radius * (0.72 + rnd() * 0.32));
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * TAU;
      const px = cx + Math.cos(a) * radii[i];
      const py = cy + Math.sin(a) * radii[i];
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    const grad = g.createRadialGradient(cx - radius * 0.35, cy - radius * 0.35, radius * 0.1, cx, cy, radius * 1.15);
    grad.addColorStop(0, '#a89a88');
    grad.addColorStop(1, '#5d5346');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = '#3e372e';
    g.lineWidth = Math.max(1, radius * 0.06);
    g.stroke();
    // craters
    g.fillStyle = 'rgba(50,44,36,0.5)';
    for (let i = 0; i < 4; i++) {
      const a = rnd() * TAU, d = rnd() * radius * 0.5;
      ell(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, radius * (0.1 + rnd() * 0.14), radius * (0.08 + rnd() * 0.12), rnd() * 3);
    }
    return c;
  }

  const Sprites = {
    U: 1,
    build: function (U) {
      this.U = U;
      this.chicken = [makeChicken(52 * U, 0), makeChicken(52 * U, 1)];
      this.chick = [makeChick(34 * U, 0), makeChick(34 * U, 1)];
      this.boss = [makeBoss(170 * U, 0), makeBoss(170 * U, 1)];
      this.egg = makeEgg(17 * U);
      this.bigEgg = makeEgg(28 * U);
      this.food = makeFood(34 * U);
      this.gift = makeGift(34 * U);
      this.missilePickup = makeMissilePickup(36 * U);
      this.ship = makeShip(58 * U);
    },
    makeAsteroid: makeAsteroid
  };

  window.Sprites = Sprites;
})();
