// LOADING: what the bar on the title says. Every step has a name and a usual length; the length is what this machine needed last time, so that the bar moves evenly.
//   const L = createProgress(title)   L.step('woods')   L.part(share 0..1, 'shader 12 of 78')   L.bytes(got, total)   L.done() -> { woods: 8.1, ... } seconds
// No three.js in here: also runs in node (dev/load-test.mjs).
export const STEPS = [['files', 'Unpacking', 3], ['hill', 'Laying out the hill', 7], ['ground', 'Water and stones', 5], ['woods', 'Growing the woods', 12], ['things', 'Everything you can pick up and break', 8], ['farm', 'Putting up the farm', 8], ['van', 'Parking the van', 6], ['people', 'Placing the people and the machines', 10], ['kit', 'Packing your gear', 5], ['light', 'Preparing the picture', 60], ['last', 'Last checks', 3]];
const KEY = 'livefree-steps', SLOW = 240;
export function createProgress(title, { now = () => performance.now() / 1000, store = globalThis.localStorage, beat = 400 } = {}) {
  let old = null; try { old = JSON.parse(store.getItem(KEY)); } catch { /* private window */ } const first = !old, len = Object.fromEntries(STEPS.map(([k, , s]) => [k, Math.min(600, Math.max(.3, old?.[k] ?? s))])), took = {}, from = now(); let i = 0, at = from, share = null, note = '', got = 0, total = 0, most = 0, over = false;
  const all = STEPS.reduce((a, [k]) => a + len[k], 0), before = n => STEPS.slice(0, n).reduce((a, [k]) => a + len[k], 0), clock = s => `${s / 60 | 0}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
  // Inside a step that cannot say how far it is, the bar goes on by the clock, slower and slower, and never reaches the end by itself.
  const inside = () => share ?? .95 * (1 - Math.exp(-1.6 * (now() - at) / len[STEPS[i][0]]));
  const L = { get share() { return most; }, get first() { return first; },
    show() { if (over) return; const t = now(); most = Math.min(.995, Math.max(most, (before(i) + inside() * len[STEPS[i][0]]) / all)); const loading = total && got < total * .995;
      title.steps?.({ share: most, line: STEPS[i][1] + (note ? ': ' + note : ''), more: [`Step ${i + 1} of ${STEPS.length}`, clock(t - from), loading ? `${(got / 1048576).toFixed(0)} of ${(total / 1048576).toFixed(0)} MB` : ''].filter(Boolean).join(', '),
        hint: t - at > SLOW ? 'This step takes longer than it should. If it goes on, close the game and start it again.' : first ? 'The first start takes the longest.' : '' }); },
    step(k) { const n = STEPS.findIndex(s => s[0] === k); if (n < 0 || n < i) return; const t = now(); if (n > i) took[STEPS[i][0]] = +(t - at).toFixed(1); i = n; at = t; share = null; note = ''; L.show(); },
    part(s, text = '') { share = Math.max(share || 0, Math.min(1, s)); note = text; L.show(); }, bytes(g, t) { got = g; total = t; L.show(); },
    done() { if (over) return took; const t = now(); took[STEPS[i][0]] = +(t - at).toFixed(1); most = 1; title.steps?.({ share: 1, line: '', more: '', hint: '' }); over = true; clearInterval(timer); try { store.setItem(KEY, JSON.stringify(took)); } catch { /* private window */ } return took; } };
  const timer = beat ? setInterval(L.show, beat) : 0; timer?.unref?.(); return L;
}
