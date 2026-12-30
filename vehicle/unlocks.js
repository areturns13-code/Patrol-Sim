// Patrol Sim — vehicle catalog unlock rules (pure logic, browser + Node).
// Data lives in vehicle/catalog.json (derived from ../vehicles.json).
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatrolVehicle = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RANKS = [[0,'Cadet'],[300,'Officer'],[800,'Senior Officer'],[1500,'Corporal'],
    [2500,'Sergeant'],[4000,'Lieutenant'],[6500,'Captain'],[10000,'Chief']];
  const xpForRank = name => (RANKS.find(r => r[1] === name) || [0])[0];
  const isOwned = (owned, id) => !!(owned && (owned.includes ? owned.includes(id) : owned[id]));

  // A vehicle is unlocked if owned or free (starter Caprice, cost 0).
  // Buying needs BOTH the XP/rank threshold and enough bank money.
  function unlockState(vehicle, totalXP, bank, owned) {
    const needXP = vehicle.needXP != null ? vehicle.needXP : xpForRank(vehicle.rank);
    const ownedIt = isOwned(owned, vehicle.id);
    const unlocked = ownedIt || !vehicle.cost;
    const rankMet = totalXP >= needXP;
    const canAfford = bank >= (vehicle.cost || 0);
    return { id: vehicle.id, unlocked, owned: ownedIt, free: !vehicle.cost, needXP,
      rankMet, canAfford, canBuy: !unlocked && rankMet && canAfford,
      needMoreXP: Math.max(0, needXP - totalXP),
      needMoreMoney: Math.max(0, (vehicle.cost || 0) - bank) };
  }

  function filterCatalog(catalog, dept, category) {
    return catalog.vehicles.filter(v =>
      (!dept || dept === 'all' || v.dept === dept) &&
      (!category || category === 'all' || v.category === category));
  }

  function starterVehicles(catalog) {
    return catalog.vehicles.filter(v => !v.cost);
  }

  // Pure purchase: returns a NEW state, never mutates the input.
  function buyVehicle(catalog, state, vehicleId) {
    const vehicle = catalog.vehicles.find(v => v.id === vehicleId);
    if (!vehicle) return { ok: false, reason: 'unknown vehicle', state };
    const s = unlockState(vehicle, state.xp || 0, state.bank || 0, state.owned || []);
    if (s.unlocked) return { ok: false, reason: 'already unlocked', state };
    if (!s.rankMet) return { ok: false, reason: 'need ' + s.needMoreXP + ' more XP (' + vehicle.rank + ')', state };
    if (!s.canAfford) return { ok: false, reason: 'need $' + s.needMoreMoney + ' more', state };
    return { ok: true, vehicle, state: { ...state,
      bank: (state.bank || 0) - vehicle.cost,
      owned: [...(state.owned || []), vehicle.id] } };
  }

  return { RANKS, xpForRank, unlockState, filterCatalog, starterVehicles, buyVehicle };
});
