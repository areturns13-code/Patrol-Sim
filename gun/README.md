# gun/ — Patrol Sim gun locker

Clean home for weapons and the locker rooms.

- `catalog.json` — 12 locker items: handgun, shotgun, rifle, SMG, precision
  and less-lethal (taser, pepper spray, baton, beanbag, PepperBall). Each has
  category, equip slot (primary/sidearm/lessLethal/melee), rank + `needXP`,
  cost, game stats (damage/range/fire rate), departments allowed, and the
  locker rooms that stock it.
- `locker.js` — pure locker logic (`PatrolGun` in the browser, CommonJS in
  Node): `unlockState`, `lockerCatalog`, `starterGuns`, `buyGun`, `equipGun`
  (one gun per slot, locked guns cannot be equipped).

**Locker rooms:** Police Station Locker Room (in the city) and Sheriff's
Office Locker Room (out of the city) — same room as the character creator.

**Free starters:** Duty Handgun and Taser (Cadet). Weapons then unlock by
XP/rank + money, e.g. Pump Shotgun Officer (300 XP) + $900, Patrol Rifle
Senior Officer (800 XP) + $1600, SWAT Rifle Sergeant (2500 XP) + $3800
(SWAT department only).

Game stats are fictional balance numbers for Patrol Sim, not real-world specs.
Tests: `node ../tests/test.mjs` covers this folder.

**Clay wireframe showcase:** `../index.html?clay=gun` shows all 12 catalog
weapons as Blender-style black clay + light-gray quad-wireframe models on `#333333`,
with a selector bar (`?clay=gun&weapon=<id>`). Smoother: subdivided rounded
boxes, beveled 64-tessellation cylinders, Chaikin-smoothed profiles, smooth
normals, beveled edges. Procedural code-built models,
not Blender-exported/scanned.

## Item files
Each gun/gear item has its own file in `items/` (12 files). `index.js` exports all items + byId. catalog.json stays the combined catalog.
