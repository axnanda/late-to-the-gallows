// The gun in your hands, as player.js sees it. The work is done in src/guns/wield.js (GUNS); this door keeps the promise of wiring/PLAYER.md.
import { createWield } from '../guns/wield.js'; import { DEFS, HOLD } from '../guns/specs.js';
export const WEAPONS = Object.fromEntries(Object.keys(HOLD).map(id => [id, DEFS[id]])), RELIEF = Object.fromEntries(Object.entries(HOLD).map(([id, h]) => [id, h.relief]));
export const createWeapon = (P, ctx) => createWield(P, ctx);
