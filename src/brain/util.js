// Small sums and words shared by the squad's modules.
import { wrap } from '../signal.js';
export { wrap };
export const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const dirOf = a => ({ x: Math.sin(a), z: -Math.cos(a) });           // compass bearing to a unit vector
export const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));     // three.js yaw: 0 looks to -Z
export const turn = (a, b, m) => { const d = wrap(b - a); return wrap(a + clamp(d, -m, m)); };
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
const SIDE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const say3 = a => { const d = Math.round(((a % TAU + TAU) % TAU) * 36 / TAU) % 36 * 10; return String(d).padStart(3, '0').split('').map(c => NUM[+c]).join('-'); };
export const compass = a => SIDE[Math.round(((a % TAU + TAU) % TAU) * 8 / TAU) % 8];
export const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
