// What you can do to your own gun: put on what you made, change it at a workbench, and take from the rifle of a man who has no use for it any more.
// createBench(P, ctx) adds its offers to E (player/work.js). The parts are PARTS of parts.js; what the workbench of MATTER makes ('gunpart') goes on through guns.fit(id, thing).
import { DEFS } from './specs.js'; import { PARTS } from './parts.js';
// needs: what has to lie about (a question of MATTER's language), use: it is used up; secs of work, metres it is heard
const WORK = {
  bagtape: { say: 'Tape two magazines together', needs: '#tape | #cord', why: 'You need tape or cord.', use: 1, secs: 6, noise: 4 }, shellcard: { say: 'Sew a card for shells to the side', needs: '#cloth | #leather | #tape', why: 'You need cloth, leather or tape.', use: 1, secs: 9, noise: 3 },
  oilcan: { say: 'Screw an oil can on the muzzle', needs: '#container & #metal | jerry_can | beans | canteen', why: 'You need an empty can.', use: 1, secs: 12, noise: 14 }, choke: { say: 'Squeeze the muzzle tighter', needs: '#hammer | #file | #vise', why: 'You need a hammer or a file.', secs: 14, noise: 34 },
};
const HIS = { can: 3.2, dot: 2.6, laser: 2.2, grip: 2.2 };                      // what comes off a guard's rifle, and in how many seconds
export function createBench(P, ctx) {
  const G = () => ctx.guns, M = () => ctx.matter, bag = [], B = { bag }, say = (t, s = 2.6) => ctx.hud?.note?.(t, s), lower = s => s.charAt(0).toLowerCase() + s.slice(1), mine = id => lower(DEFS[id]?.name || 'gun');
  const ask = (q, r = 2.6) => { const m = M(); if (!m?.actors?.query || !m.eye) return []; try { return m.actors.query({ what: m.lang.query(q), near: m.eye, r }); } catch { return []; } }, have = q => { const m = M(); let f; try { f = m.lang.query(q); } catch { return null; } return (m.carried?.(m.actors.player) || []).find(t => { try { return f(t); } catch { return false; } }) || ask(q).find(t => t.held === null || t.held === undefined || t.held === 'player' ) || null; };
  let benchT = -9, bench = null; const atBench = () => { const now = ctx.time || 0; if (now - benchT > .4 || now < benchT) { benchT = now; bench = P.vehicle ? null : ask('#workbench')[0] || null; } return bench; };
  const fits = (id, part) => PARTS[part]?.on.includes(id) && !G().fitted(id).some(p => p.id === part), room = (id, s) => s === 'side' || !G().fitted(id).some(p => p.socket === s), drop = t => { const m = M(); if (t?.isThing && t.mass < 4) { if (t.held === 'player') m.hands?.let?.(t); m.remove?.(t); } };
  const put = (id, part) => { const s = G().fit(id, part); if (s) { const i = bag.indexOf(part); if (i >= 0) bag.splice(i, 1); ctx.audio?.gun?.('mag_in', { id }); } return s; };
  // ---- what you made is in your hand: it goes on the gun you carry
  const made = () => {
    const m = M(), h = m?.hands?.main, f = h?.bp?.fits, id = P.weapon; if (!f?.on || !id || !G().ref) return null; const act = G().ref(id)?.actor; if (!act) return null; let yes = false; try { yes = m.lang.query(f.on)(act, m.rules.env(null, { self: h })); } catch { return null; } if (!yes) return null;
    const s = [].concat(f.socket || 'rail').find(n => room(id, n) && m.fit.free(act, n)), bench_ = !f.at || ask(f.at).length > 0, tool = !f.tool || !!have(f.tool), ok = !!s && bench_ && tool, word = q => String(q).replace(/[#]/g, '').split(/\s*[|&]\s*/)[0].replace(/_/g, ' ');
    return { id: 'gunfit', key: 'gunfit' + h.uid, name: `Fit ${lower(h.name)} to your ${mine(id)}`, rank: 6.1, hold: f.hold || 3, ok, why: !s ? 'There is something in that place already.' : !bench_ ? `You have to stand at a ${word(f.at)}.` : !tool ? `You need a ${word(f.tool)}.` : '', pose: 'knot', noise: 8, run() { if (G().fit(id, h, s)) say(`${h.name}: on`); } };
  };
  // ---- at a workbench: everything that can come off or go on
  const works = () => {
    const at = atBench(), id = P.weapon; if (!at || !id || M()?.hands?.main) return null; const out = [], o = (key, name, hold, ok, why, noise, run) => out.push({ id: 'gunwork', key: 'gw' + key, name, hold, ok, why, noise, pose: 'knot', rank: 4.9 - out.length * .05, run });
    for (const p of bag) if (fits(id, p)) { const r = room(id, PARTS[p].socket); o('on' + p, `Put the ${lower(PARTS[p].name)} on your ${mine(id)}`, 3, r, 'There is something in that place already.', 6, () => { if (put(id, p)) say(PARTS[p].note, 3.4); }); }
    for (const p in WORK) if (fits(id, p) && !bag.includes(p)) { const w = WORK[p], r = room(id, PARTS[p].socket), t = r ? have(w.needs) : null; if (!r) continue; o(p, w.say, w.secs, !!t, w.why, w.noise, () => { const x = have(w.needs); if (!x) return say(w.why); if (w.use) drop(x); if (put(id, p)) say(PARTS[p].note, 3.4); }); }
    for (const p of G().fitted(id)) o('off' + (p.thing?.uid ?? p.id), `Take off the ${lower(p.name || p.id)}`, 2.4, true, '', 6, () => { B.off(id, p); });
    return out;
  };
  B.off = (id, p) => { const t = p.thing; G().unfit(id, t || p.id); if (t) M()?.hands?.take?.(t); else if (!bag.includes(p.id)) bag.push(p.id); };
  // ---- a guard who is down: his rifle has a can and a red dot, some have a green laser or a grip
  const his = () => {
    const L = ctx.brain?.units; if (!L || P.vehicle || M()?.hands?.main) return null; let u = null, d = 1.9; for (const x of L) { if (x.kind !== 'guard' && x.kind !== 'officer' || !(x.alive === false || x.out_ || x.asleep || x.tied) || x.id === undefined) continue; const l = Math.hypot(x.x - P.pos.x, x.z - P.pos.z); if (l < d) { d = l; u = x; } } if (!u) return null;
    const n = [...String(u.id)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), got = u.partsGone ||= {}, out = []; for (const p in HIS) { if (got[p] || bag.includes(p) || p === 'laser' && u.kind !== 'officer' && n % 3 || p === 'grip' && n % 2) continue; const id = [P.weapon, ...P.slots].find(s => s && fits(s, p)); if (!id) continue; out.push({ id: 'gunloot', key: 'gl' + p + u.id, name: `Take the ${lower(PARTS[p].name)} off his rifle`, hold: HIS[p], rank: 3.3 - out.length * .1, ok: P.hands > 1, why: 'You need both hands.', noise: 4, crouch: true, pose: 'knot', at: u, run() { got[p] = 1; if (room(id, PARTS[p].socket) && put(id, p)) say(`On your ${mine(id)}. ${PARTS[p].note}`, 3.4); else { bag.push(p); say(`In your pocket. At a workbench it goes on your ${mine(id)}`, 3.4); } } }); }
    return out;
  };
  B.offers = [made, works, his];
  B.start = () => { bag.length = 0; benchT = -9; if (B.told || !P.offers?.add) return; B.told = true; for (const f of B.offers) P.offers.add(f); };
  B.save = () => bag.slice(); B.load = l => { bag.length = 0; for (const p of l || []) if (PARTS[p]) bag.push(p); };
  return B;
}
