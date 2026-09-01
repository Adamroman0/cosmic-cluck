# Cosmic Cluck — remaining fixes

Findings from a code read on 2026-09-01. The three "cheap UX wins" (Space fires
a missile, Quit-to-title on the pause screen, no per-enemy SFX on a missile
wipe) are already done. Everything below is still open.

Line numbers refer to the current `main` after the UX-wins commit.

---

## Bugs

### 1. Egg loop reads past the end after a hit

**Where:** `js/game.js` — the eggs loop in `updateWorld()` (~line 852).

**What happens:** when an egg hits the player, `hitPlayer()` does the mercy
clear `eggs.length = 0`, but the reverse `for` loop keeps iterating. The next
`eggs[i]` is `undefined`, so `g.vy += …` throws a `TypeError`. The exception
escapes `update()`, which means that frame's drop update and `render()` are
skipped and an error lands in the console. Triggers on any real hit where the
colliding egg isn't index 0 — i.e. most hits.

**Fix:** stop iterating once the array has been cleared.

```js
if (hyp2(g.x - player.x, g.y - player.y) < rr * rr) {
  eggs.splice(i, 1);
  burst(g.x, g.y, 8, ['#fff9db', '#ffe066'], 2 * U);
  SFX.splat();
  hitPlayer();
  break; // hitPlayer() may have emptied `eggs`
}
```

### 2. Mute button is unreachable on the title and pause screens

**Where:** `css/style.css` — `#hud-buttons { z-index: 15 }` vs
`.screen { z-index: 20 }`.

**What happens:** the pause/mute buttons are drawn *behind* the overlay
screens. They're visible through the blur, but every click lands on the
overlay, so you can't mute from the title screen or while paused. The pause
button is also shown on the title screen even though `togglePause()` ignores
it there.

**Fix:**

```css
/* css/style.css */
#hud-buttons { z-index: 25; }        /* above .screen (20) */
body.on-title #btn-pause { display: none; }
```

```js
// js/game.js — in syncHudButtons()
document.body.classList.toggle('on-title', game.state === 'title');
```

(Or simply hide the whole `#hud-buttons` on the title screen and add a mute
toggle to the title panel instead — either works.)

### 3. Drops become uncollectable during level-clear

**Where:** `js/game.js` — `update()` `levelclear` case calls
`updateWorld(dt, false)`; `updateWorld()` gates `collectDrop()` on `live`;
the `intro` case doesn't call `updateWorld()` at all.

**What happens:** gifts / missiles / food dropped by the last kills of a level
fall past the ship during the 2.4 s `levelclear` state (collision disabled),
then freeze mid-air for the 2 s `intro` banner, then continue. The player can
see the reward and can't take it.

**Fix:** decouple "can be hurt" from "can pick things up", and keep the world
ticking during `intro`.

```js
// js/game.js — updateWorld(dt, live)
const canCollect = game.state !== 'dying' && game.state !== 'victory';
…
if (canCollect && hyp2(d.x - player.x, d.y - player.y) < rr * rr) {
  drops.splice(i, 1);
  collectDrop(d);
}
```

```js
// js/game.js — update(), 'intro' case
case 'intro':
  updatePlayer(dt);
  updateWorld(dt, false);   // keep bullets/drops/particles moving
  if (game.stateT > 2.0) startWave();
  return;
```

Note `updatePlayer()` already only autofires when `state === 'playing'`, so
this won't cause shooting during the banner.

---

## Perf / polish

### 4. `resize()` rebuilds every sprite and re-rolls the starfield on every event

**Where:** `js/game.js` — `resize()` and the `resize` / `orientationchange`
listeners (~lines 22–40).

**What happens:** mobile browsers fire `resize` repeatedly while the address
bar collapses/expands; each event rebuilds all sprite canvases and generates a
fresh random starfield, so the stars visibly jump.

**Fix:** debounce the heavy part; apply the canvas size immediately.

```js
let resizeTimer = 0;
function resize() {
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  U = clamp(Math.min(W / 460, H / 760), 0.6, 1.5);
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { Sprites.build(U); makeStars(); }, 120);
  if (player) { … }
}
```

Call `Sprites.build(U); makeStars();` directly once at boot so the first frame
isn't blank. (Existing asteroid sprites keep their old scale after a resize —
acceptable, they're short-lived.)

### 5. `localStorage` write on every score tick past the high score

**Where:** `js/game.js` — `addScore()`:
`if (game.score > game.hi) { game.hi = game.score; saveHi(game.hi); }`

**What happens:** once you pass your record, every score increment (many per
second) does a synchronous `localStorage.setItem`.

**Fix:** keep `game.hi` updated in memory, but only persist at game over,
victory, quit-to-title, and `pagehide` (covers tab close mid-run).

```js
// addScore(): drop the saveHi() call, keep the in-memory update
if (game.score > game.hi) game.hi = game.score;

// call saveHi(game.hi) in: 'dying' → gameover transition, 'victory'
// transition, quitToTitle(), and:
window.addEventListener('pagehide', () => saveHi(game.hi));
```

### 6. Enemy hit-flash timer is frame-rate dependent

**Where:** `js/game.js` — `renderWorld()`: `e.hitT -= 1 / 60;`

**What happens:** the flash lasts half as long on a 120 Hz display and twice
as long at 30 fps. Also mutating state inside `render()` is a smell.

**Fix:** move the decrement into `updateEnemy(e, dt)`:

```js
if (e.hitT > 0) e.hitT -= dt;
```

and leave `render()` to only read it (`if (e.hitT > 0) ctx.globalAlpha = 0.6`).

### 7. Dead branch in the boss egg spread

**Where:** `js/game.js` — `updateBoss()`:
`const t = spread === 1 ? 0 : i / (spread - 1) - 0.5;`

`spread` is always 3 or 5, so the `=== 1` case is unreachable. Simplify to
`const t = i / (spread - 1) - 0.5;`. Pure cleanup, no behaviour change.

---

## Suggested order

1 → 2 → 3 are user-visible and each is a few lines; do those first and ship.
4 → 7 can go in one "polish" commit afterwards.

## Verification checklist

- **#1:** play until an egg hits you with several eggs on screen — no
  `TypeError` in the console.
- **#2:** on the title screen, click ♪ — the button toggles its `off` style and
  `localStorage.cosmicCluckMuted` flips. Pause button not visible on title.
- **#3:** with `?debug=1`, press `K` on the last wave of level 1 while a drop
  is falling — it should still be collectable during "LEVEL 1 CLEAR!" and keep
  moving during the "LEVEL 2" banner.
- **#4:** in mobile emulation, toggle the device toolbar repeatedly — stars
  should not re-roll on every event.
- **#5:** beat your high score, then check DevTools → Application →
  Local Storage updates only at game over / tab close.
