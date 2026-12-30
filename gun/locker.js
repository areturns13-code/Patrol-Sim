// Patrol Sim — gun locker rules (pure logic, browser + Node).
// Data lives in gun/catalog.json. Locker rooms: Police station (in the city)
// and Sheriff's office (out of the city). Weapons unlock by XP/rank + money;
// the duty handgun and taser are free starters.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PatrolGun = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RANKS = [[0,'Cadet'],[300,'Officer'],[800,'Senior Officer'],[1500,'Corporal'],
    [2500,'Sergeant'],[4000,'Lieutenant'],[6500,'Captain'],[10000,'Chief']];
  const xpForRank = name => (RANKS.find(r => r[1] === name) || [0])[0];
  const isOwned = (owned, id) => !!(owned && (owned.includes ? owned.includes(id) : owned[id]));
  const SLOTS = ['primary', 'sidearm', 'lessLethal', 'melee'];

  function unlockState(gun, totalXP, bank, owned) {
    const needXP = gun.needXP != null ? gun.needXP : xpForRank(gun.rank);
    const ownedIt = isOwned(owned, gun.id);
    const unlocked = ownedIt || !gun.cost;
    const rankMet = totalXP >= needXP;
    const canAfford = bank >= (gun.cost || 0);
    return { id: gun.id, unlocked, owned: ownedIt, free: !gun.cost, needXP,
      rankMet, canAfford, canBuy: !unlocked && rankMet && canAfford,
      needMoreXP: Math.max(0, needXP - totalXP),
      needMoreMoney: Math.max(0, (gun.cost || 0) - bank) };
  }

  // What a locker room offers a department (e.g. SWAT-only guns stay SWAT).
  function lockerCatalog(catalog, department) {
    return catalog.guns.filter(g => !department || g.departments.includes(department));
  }

  function starterGuns(catalog) { return catalog.guns.filter(g => !g.cost); }

  // Pure purchase: returns a NEW state, never mutates the input.
  function buyGun(catalog, state, gunId) {
    const gun = catalog.guns.find(g => g.id === gunId);
    if (!gun) return { ok: false, reason: 'unknown gun', state };
    const s = unlockState(gun, state.xp || 0, state.bank || 0, state.owned || []);
    if (s.unlocked) return { ok: false, reason: 'already unlocked', state };
    if (!s.rankMet) return { ok: false, reason: 'need ' + s.needMoreXP + ' more XP (' + gun.rank + ')', state };
    if (!s.canAfford) return { ok: false, reason: 'need $' + s.needMoreMoney + ' more', state };
    return { ok: true, gun, state: { ...state,
      bank: (state.bank || 0) - gun.cost,
      owned: [...(state.owned || []), gun.id] } };
  }

  // Equip an unlocked gun into its slot (one per slot). Pure: new loadout.
  function equipGun(catalog, state, loadout, gunId) {
    const gun = catalog.guns.find(g => g.id === gunId);
    if (!gun) return { ok: false, reason: 'unknown gun', loadout };
    if (!SLOTS.includes(gun.slot)) return { ok: false, reason: 'bad slot', loadout };
    const s = unlockState(gun, state.xp || 0, state.bank || 0, state.owned || []);
    if (!s.unlocked) return { ok: false, reason: 'locked: ' + gun.rank + ' / $' + gun.cost, loadout };
    return { ok: true, gun, loadout: { ...(loadout || {}), [gun.slot]: gun.id } };
  }

  return { RANKS, SLOTS, xpForRank, unlockState, lockerCatalog, starterGuns, buyGun, equipGun };
});
