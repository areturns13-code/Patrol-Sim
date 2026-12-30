# Patrol Sim 3D

Original 3D police patrol game in the patrol-sim style. Not affiliated with Roblox; no Roblox assets used.

## Play
Open `index.html` through a web server (or GitHub Pages). Babylon.js is bundled in vendor/.

- **W A S D / arrows** drive · **Space** handbrake
- **L** lights & siren (traffic yields) · **H** horn
- **E** handle call at the marker · **C** camera (chase/high/hood) · **P** pause
- Touch controls appear on phones.

Drive Palm City in 3D: buildings, traffic, pedestrians, police station (free repair),
dispatch calls with timers, XP/ranks, money, damage, minimap, 3/5/10-minute shifts.

## Motor Pool / vehicle database
Menu → **Motor Pool** tabs: **Sheriff** (green/white Caprice, Explorer, Tahoe, F-150),
**Police** (black/white Caprice, Explorer, Charger, Tahoe), **Motor Pool**
(unmarked, traffic, SWAT van, rescue truck). Category filter: sedan/SUV/truck/van.
12 vehicles in `vehicles.json` (+ browser copy `vehicles.js`); pick one and it drives in 3D
(two-tone doors, stripe, door label, sedan/SUV/truck/van body). Choice saves on device.

Backend API in TypeScript, Python, Rust, Go and Lua — see `backend/README.md`.

## Files
- `index.html` HUD/menu · `styles.css` · `app.js` Babylon scene + gameplay
- `logic.js` pure rules (calls, scoring, ranks, car physics) shared with tests
- `tests/test.mjs` — run `node tests/test.mjs`

`?demo=1` opens a demo scene with an active call and lights on.
