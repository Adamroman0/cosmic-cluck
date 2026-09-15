# 🐔 Cosmic Cluck

A browser space shooter inspired by classic chicken-invasion arcade games.
Blast waves of intergalactic chickens, dodge their eggs, collect drumsticks and
weapon upgrades, and take down the Mother Hen.

**Play it live:** https://adamroman0.github.io/cosmic-cluck/

## Features

- **3 hand-tuned levels**, 4 waves each — formation grids, swarming flocks,
  chick paratroopers, asteroid fields, and a final boss fight.
- **Core loop**: move, auto-fire, dodge eggs, collect drumsticks (🍗 = points,
  every 20 = a missile), gifts (weapon upgrades, 6 power levels), and missile
  pickups. Extra life every 30,000 points.
- **Mobile-first controls**: drag anywhere to fly (relative touch steering, so
  your finger never covers the ship), autofire, and a dedicated missile button.
- **Desktop controls**: the ship chases your mouse (or use WASD / arrow keys),
  `M` fires a missile, `P` / `Esc` pauses.
  Tap the ♪ button to mute; the mute preference is saved in localStorage.
- **Zero assets, zero dependencies**: all artwork is procedural canvas vector
  art and every sound effect is synthesized with WebAudio at runtime. Nothing
  to download, nothing to license, loads instantly.
- Score + persistent local high score, lives, screen shake, particles,
  full win/lose/restart flow.

## Tech

Plain HTML + CSS + vanilla JavaScript (Canvas 2D + WebAudio). No build step,
no frameworks, no external requests.

```
index.html      page shell + menu/game-over/victory overlays
css/style.css   responsive layout + UI
js/audio.js     synthesized sound effects (lazy AudioContext)
js/sprites.js   procedural sprite artwork
js/game.js      game engine: states, waves, enemies, weapons, input, HUD
```

## Run locally

Any static file server works:

```bash
git clone https://github.com/Adamroman0/cosmic-cluck.git
cd cosmic-cluck
python3 -m http.server 8000
# then open http://localhost:8000
```

(or `npx serve`, or just open `index.html` directly — there are no module
imports or fetches, so `file://` works too.)

To test the mobile experience on desktop, open browser dev tools and toggle
device emulation (e.g. iPhone viewport) — touch controls are driven by pointer
events and work in emulation.

### Debug mode

Append `?debug=1` to the URL to enable test keys while playing:

- `K` — kill the current wave
- `I` — toggle invincibility
- `G` — grant a weapon upgrade
- `D` — take a hit (lose a life)

A `window.__game` hook exposes read-only state (`state`, `score`, `level`,
`wave`, `lives`, `enemies`) plus `start()`, `killWave()`, `hit()` and
`setInvincible(v)` for automated testing.

## Deploy (GitHub Pages)

The game is fully static and served straight from the repository root — all
URLs are relative, so it works from any subpath.

1. Push the repository to GitHub.
2. Repo **Settings → Pages → Build and deployment**: set *Source* to
   **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site publishes at `https://<user>.github.io/<repo>/` within a minute.

Or with the GitHub CLI:

```bash
gh api repos/<user>/<repo>/pages -X POST -f "source[branch]=main" -f "source[path]=/"
```

## Credits

All code, artwork, and sounds are original and generated procedurally.
Inspired by (but sharing no assets or code with) InterAction Studios'
*Chicken Invaders* series.
