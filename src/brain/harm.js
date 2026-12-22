// What a blow takes from a body: one rule for a round, a car, a falling log, a fist, fire and a blast. Joules, the way they come, and where they land.
// Guards and machines are counted in points of health (kinds.js: a man has 100, a hound 60, a sentry 900).
import { clamp } from './util.js';
export const PER = { bullet: 45, heat: 30, cut: 5, blunt: 7, ram: 7 };                    // joules for one point
export const WHERE = { head: 2.4, neck: 2.4, chest: 1, belly: 1, arm: .55, leg: .65 };     // where it lands, for a person
export const zoneAt = k => k > .84 ? 'head' : k > .58 ? 'chest' : k > .42 ? 'belly' : 'legL';      // k: how high on him, 0 feet, 1 crown
const spot = z => WHERE[z] ?? WHERE[String(z || '').replace(/[LR]$/, '')] ?? 1;
export function harm(u, e) {
  if (e.kind === 'blast') return clamp(e.impulse / 210, 0, 3) * 100; let d = (e.energy || 0) / (PER[e.kind] || PER.blunt); if (!(d > 0)) return 0;
  if (e.kind === 'bullet' || e.kind === 'heat' || !u?.K?.person) return d;               // rounds have been weighed by whoever let them land (mission.js, guns.js)
  d *= spot(e.zone); if (u.helmet && spot(e.zone) > 2) d *= .4; return d;
}
// How far a knock moves him or takes him off his feet: m/s given to a body of that mass
export const jolt = (e, kg) => e.mass && e.speed ? e.mass * e.speed / (e.mass + kg) : Math.sqrt(2 * Math.max(0, e.energy || 0) / kg) * .5;
