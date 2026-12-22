// Which parts can be seen from outside, and from which side? Rays from every face of every part, glass taken away.
// Gives tags: 'deep' = never seen from outside while the building stands; 'far-' 'far+' 'far2' = a flat piece of which one side or both are seen
// (along its thinnest axis), so that far away two or four triangles do.
import { V, qrot } from '../../src/matter/math.js';
const T = V(), N = V(), D = []; for (let i = 0; i < 26; i++) { const y = -.12 + 1.05 * ((i * .618) % 1) ** 1.6, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)); D.push([Math.cos(a) * r, Math.min(.98, y), Math.sin(a) * r]); }
export function expose(M, bp, P) {
  const t = M.spawn({ ...bp, joints: [], doors: undefined, parts: bp.parts.filter(p => p.mat !== 'glass').map(p => ({ ...p, anchor: true })) }, { x: 0, y: 0, z: 0, quiet: true }), n = { deep: 0, flat: 0, two: 0, box: 0 }; M.update(1 / 30);
  const free = (x, y, z, k) => { for (const d of D) { if (d[0] * N.x + d[1] * N.y + d[2] * N.z < .12) continue; if (y < -.05) continue; if (!M.phys.cast(x + N.x * .004, y + N.y * .004, z + N.z * .004, d[0], d[1], d[2], k, M.phys.GROUPS.solids)) return true; } return false; };
  bp.parts.forEach((p, i) => { p.tags = (p.tags || []).filter(t => t !== 'deep' && !t.startsWith('far')); const q = P[i].q, c = P[i].p || P[i].lp || V(...p.at), s = p.size, ax = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2, seen = [0, 0, 0, 0, 0, 0]; let any = false;
    for (let a = 0; a < 3; a++) for (const e of [0, 1]) { const b = (a + 1) % 3, g = (a + 2) % 3; if (s[b] * s[g] < 1e-4) continue; const n = [0, 0, 0]; n[a] = e ? 1 : -1; qrot(N, q, V(...n)); for (const [u, v] of [[0, 0], [.42, .4], [-.42, .4], [.42, -.4], [-.42, -.4]]) { const l = [0, 0, 0]; l[a] = (e ? .5 : -.5) * s[a]; l[b] = u * s[b]; l[g] = v * s[g]; qrot(T, q, V(...l)); if (free(c.x + T.x, c.y + T.y, c.z + T.z, 26)) { seen[a * 2 + e] = 1; any = true; break; } } if (any && a !== ax && false) break; }
    if (!any && p.mat !== 'glass') { p.tags.push('deep'); n.deep++; return; } const thin = s[ax] < .05 && Math.min(...s.filter((_, k) => k !== ax)) > s[ax] * 2.5; if (!thin || p.mat === 'glass') { n.box++; return; } const lo = seen[ax * 2], hi = seen[ax * 2 + 1]; p.tags.push(lo && hi || !lo && !hi ? 'far2' : lo ? 'far-' : 'far+'); lo && hi || !lo && !hi ? n.two++ : n.flat++; });
  M.things.remove(t, true); return n;
}
