// One number decides the day. Every system draws from its own stream, so a new feature never reshuffles the others.
export const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return (h ^ h >>> 16) >>> 0; };
export const rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const stream = (seed, name) => rng(hash(seed + ':' + name));
// Two numbers from -1 to 1 that belong to a name: where the pencil ring lies beside the truth.
export const drums = n => { const r = rng(hash(n)), a = r() * 6.283, k = .35 + r() * .65; return [Math.cos(a) * k, Math.sin(a) * k]; };
export const shuffle = (list, r) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const fresh = () => 1 + Math.floor(Math.random() * 999998);     // six digits: short enough to read to a friend
export const parseSeed = t => { t = String(t ?? '').trim(); if (!t) return null; return /^\d{1,9}$/.test(t) ? Math.max(1, +t) : 1 + hash(t.toLowerCase()) % 999998; };

// ---- the side jobs and where they may be. Places are those of woods.md; `at` is replaced by ctx.places when it knows better.
export const JOBS = {
  nest:     { slots: [['landing', 160, 250]] },
  repeater: { slots: [['tower', 542, -188]] },
  radio:    { slots: [['splitrock', -70, 120], ['hairpin', 40, 20]] },
  truck:    { slots: [['narrows', -505, 347], ['roadend', 99, 318]] },
  spotters: { slots: [['shelf', -162, -186], ['burying', 134, 360]] },
  local:    { slots: [['sugarhouse', -392, 172]] },
  stash:    { slots: [['camp', -434, -8]] },
};
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function rollJobs(seed, { ready = Object.keys(JOBS), n = 4 } = {}) {
  if (seed === 1) return ['radio', 'nest', 'stash', 'repeater'].filter(k => ready.includes(k)).map(k => { const [place, x, z] = JOBS[k].slots[0]; return { id: k, place, x, z }; });          // the first evening is always the same
  const r = stream(seed, 'side'); let best = null; for (let t = 0; t < 60; t++) {
    const pick = shuffle(ready, r).slice(0, n).map(k => { const s = JOBS[k].slots, [place, x, z] = s[Math.floor(r() * s.length)]; return { id: k, place, x, z }; }), has = k => pick.some(p => p.id === k); best ||= pick;
    if (has('spotters') && has('local')) continue; if (pick.some((a, i) => pick.some((b, j) => j > i && far(a, b) < 120))) continue; if (ready.length > 4 && (!pick.some(p => p.x > -80) || !pick.some(p => p.x < -80))) continue; return pick;
  } return best;
}
// Six of fourteen trail camera slots; the dog-leg always has one.
export const TRAIL = [['dogleg', 155, 495], ['tow', -44, -146], ['gully', 118, -34], ['splitrock', -58, 96], ['culvert', 92, 40], ['brook', -62, 208], ['blowdown', -2, 232], ['sugarroad', -404, 268], ['dam', -354, 236], ['landing', 138, 268], ['notch', 402, 62], ['burying', 112, 392], ['lane', -58, 527], ['westgap', -330, -368]].map(([id, x, z]) => ({ id, x, z }));
export function rollCams(seed, n = 6) { const r = stream(seed, 'cams'), rest = shuffle(TRAIL.slice(1), r).slice(0, n - 1); if (seed === 1 && !rest.some(c => c.id === 'tow')) rest[0] = TRAIL.find(c => c.id === 'tow'); return [TRAIL[0], ...rest].map(c => ({ ...c, yaw: r() * Math.PI * 2 })); }
export const roll = (seed, o = {}) => { const r = stream(seed, 'patrol'); return { seed, jobs: rollJobs(seed, o), cams: rollCams(seed, o.cams ?? 6), patrols: Math.floor(r() * 3), shift: r() }; };
