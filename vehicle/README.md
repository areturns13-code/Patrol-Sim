# vehicle/ — Patrol Sim vehicle catalog

Clean home for everything vehicle-related.

- `catalog.json` — the 12-vehicle Motor Pool catalog derived from
  `../vehicles.json`: Sheriff (green/white), Police (black/white) and shared
  Motor Pool fleets; sedan/SUV/truck/van categories; speed/handling/durability;
  colors, stripe and door label; plus `needXP`, `free` and a readable `unlock`
  rule per vehicle.
- `unlocks.js` — pure unlock/purchase logic (`PatrolVehicle` in the browser,
  CommonJS in Node): `unlockState`, `filterCatalog`, `starterVehicles`,
  `buyVehicle`. Buying needs BOTH the XP/rank threshold and enough bank money.

**Free starters:** Sheriff Caprice and Police Caprice (cost 0, Cadet).
Example: Sheriff Explorer unlocks at Officer (300 XP) + $1200;
SWAT Van at Sergeant (2500 XP) + $5000.

Ranks: Cadet 0 · Officer 300 · Senior Officer 800 · Corporal 1500 ·
Sergeant 2500 · Lieutenant 4000 · Captain 6500 · Chief 10000 XP.

Tests: `node ../tests/test.mjs` covers this folder.

## Item files
Each vehicle has its own file in `items/` (12 files). `index.js` exports all items + byId. catalog.json stays the combined catalog.
