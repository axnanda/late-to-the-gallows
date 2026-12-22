// Doors, lids and the other things a hand can do to a vehicle that stands there.
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, hyp = Math.hypot;
// axis: what it turns about; max: radians when wide open (sign: which way); slide: [out, back] metres; time: seconds to swing; grip: where the hand goes, own frame.
const side = (n, s, K, z, o = {}) => ({ name: n, word: s < 0 ? 'the driver\'s door' : 'the other door', axis: 'y', max: s * -1.13 * -1, time: .85, grip: { x: s * K.ring.side, y: K.box.belt - .16, z }, ...o });
const DOORS = {
  van: K => [side('doorL', -1, K, -.02), side('doorR', 1, K, -.02), { name: 'slide', word: 'the sliding door', slide: [.075, 1.10], time: 1.25, grip: { x: 1.0, y: 1.08, z: .22 } }, { name: 'backL', word: 'the back doors', axis: 'y', max: -1.92, time: 1.1, grip: { x: -.08, y: 1.05, z: 2.74 }, pair: 'backR' }, { name: 'backR', word: 'the right back door', axis: 'y', max: 1.92, time: 1.1, grip: { x: .1, y: 1.05, z: 2.74 }, second: true }, hood(K, 'x', .98)],
  pickup: K => [side('doorL', -1, K, .30), side('doorR', 1, K, .30), { name: 'tailgate', word: 'the tailgate', axis: 'x', max: 1.54, time: .8, grip: { x: 0, y: 1.0, z: 2.98 } }, hood(K, 'x', .98)],
  suv: K => [side('doorL', -1, K, .30), side('doorR', 1, K, .30), side('doorL2', -1, K, 1.30, { word: 'the back door on the left' }), side('doorR2', 1, K, 1.30, { word: 'the back door on the right' }), { name: 'hatch', word: 'the tailgate', axis: 'x', max: -1.35, time: 1.6, grip: { x: 0, y: .95, z: 2.62 } }, hood(K, 'x', .95)],
  tractor: () => [], atv: () => [], trailer: K => [{ name: 'tailgate', word: 'the tailgate', axis: 'x', max: 1.7, time: .7, grip: { x: 0, y: .9, z: K.box.z1 } }],
};
function hood(K, axis, max) { return { name: 'hood', word: 'the hood', axis, max, time: 1.4, grip: { x: 0, y: K.box.belt - .15, z: K.box.z0 } }; }

export function createDoors(v, say) {
  const K = v.K, S = v.S, list = DOORS[K.type](K).map(d => ({ ...d, open: 0, want: 0, rate: 1 / d.time, gone: false })), by = Object.fromEntries(list.map(d => [d.name, d])), D = () => v.damage;
  const out = { list, by,
    set(n, k, quick) { const d = by[n]; if (!d || d.gone) return false; const p = D().parts[n]; k = clamp(+k); if (p?.jam && k > d.open && !quick) { say('door', { name: n, k: d.open, open: false, jam: true, pos: v.at(d.grip) }); return false; } if (n === 'hood' && p?.state === 'loose') p.state = 'on'; d.want = k; if ((k > .02) !== (d.open > .02)) say('door', { name: n, open: k > .02, k, pos: v.at(d.grip) }); return true; },
    rear(k) { for (const n of ['backL', 'backR', 'hatch', 'tailgate']) if (by[n] && !by[n].gone) { by[n].want = by[n].open = k; } },
    update(dt) {
      let ajar = 0; for (const d of list) { if (d.gone) continue; const p = D().parts[d.name], was = d.open; if (d.open !== d.want) { const s = Math.sign(d.want - d.open), e = .35 + 1.5 * Math.sin(Math.PI * clamp(d.open, .06, .94)) ** .8; d.open += s * Math.min(Math.abs(d.want - d.open), dt * d.rate * e); if (d.open === 0 && was > 0) say('door', { name: d.name, open: false, shut: true, k: 0, pos: v.at(d.grip) }); }
        // a loose lid or door that nobody latched moves with the car
        let k = d.open; if (p?.state === 'loose' && d.want === 0) { const V = Math.abs(S.speed); d.flap = (d.flap || 0) + dt * (5 + V * .6); const lift = d.name === 'hood' ? clamp((V - 14) / 14) * .8 : 0; k = clamp(.05 + lift + (.03 + .05 * clamp(V / 12)) * (Math.sin(d.flap) * .5 + .5) + S.bump * .06); } if (p?.bent > .1) k = Math.max(k, Math.min(.05, p.bent * .08)); d.shown = k; if (k > .02 && d.name !== 'hood') ajar = Math.max(ajar, k); }
      v.doorAjar = ajar;
    },
    // What a person at p can do to this vehicle, nearest first: [{id, name, at, hold (seconds), d, do(by)}]
    actions(p, host) {
      const A = [], still = Math.abs(S.speed) < .6, o = v.toOwn(p); if (hyp(o.x, o.z) > v.length / 2 + 2.2) return A; const add = (id, name, at, hold, fn, more = {}) => { const d = hyp(o.x - at.x, o.z - at.z); if (d < 1.75) A.push({ id, name, at: v.at(at), hold, d, do: fn, v, ...more }); }, dm = D();
      if (still) for (const d of list) { if (d.gone || d.second) continue; const w = d.want > .5, jam = dm.parts[d.name]?.jam; add((w ? 'shut:' : 'open:') + d.name, jam && !w ? 'Force ' + d.word : (w ? 'Shut ' : 'Open ') + d.word, d.grip, jam ? 2.5 : 0, () => { if (jam) { dm.parts[d.name].jam = false; dm.parts[d.name].hp = Math.min(0, dm.parts[d.name].hp); } out.set(d.name, w ? 0 : 1); if (d.pair) out.set(d.pair, w ? 0 : 1); if (d.name === 'backL') { v.open = w ? 0 : 1; } }, { door: d.name }); }
      if (!K.trailer && !v.driver && !v.dead) add('enter', 'Drive ' + v.name, { x: -K.box.x, y: 1, z: K.seat.z }, 0, by => by.enter?.(v)); if (K.seats?.includes('seatR') && !v.riders.seatR && (host.ctx.player?.ride || !host.ctx.player)) add('ride', 'Sit in the passenger seat', { x: K.box.x, y: 1, z: K.seat.z }, 0, by => by.ride?.(v, 'seatR'));
      if (by.hood && (by.hood.open > .8 || by.hood.gone)) add('engine', 'Look at the engine', { x: 0, y: 1, z: K.box.z0 }, 0, () => v.report());
      if (still && dm.fuel > .5 && !v.electric && K.guts?.tank) add('siphon', 'Siphon fuel', { x: K.box.x * (K.open ? .3 : 1), y: .9, z: (K.guts.tank.box[2] + K.guts.tank.box[5]) / 2 }, 4, () => {
        const M = host.ctx.matter; let can = null; try { can = M?.carried?.(M.actors.player)?.find(t => t.isThing && t.tags?.has('fuel') && t.tags.has('container')); } catch { /* nothing in hand */ }
        const had = can?.state?.litres || 0, room = can ? Math.max(0, (M.things.room(can) || 10) - had) : 10, l = Math.min(10, dm.fuel, room); dm.fuel -= l; if (can && l > 0) M.things.fill(can, had + l, 'fuel'); return { litres: l, can };
      }, { needs: '#fuel & #container', loud: 4 });
      if (still) S.wheels.forEach((k, i) => { if (k.on && k.p > .1) add('deflate:' + i, 'Let the air out of the tyre', { x: k.x + k.side * .15, y: k.r, z: k.z }, 1.5, () => { k.dmg.leak = Math.max(k.dmg.leak, .09); S.asleep = false; say('leak', { what: 'air', wheel: i }); }, { loud: 6 }); });
      const near = host.sim.cars.map(T => T.view).filter(t => t && t !== v && t.K.tongue); const hz = K.sockets.hitch?.at; if (S.trailer) add('unhitch', 'Unhitch the trailer', hz, 1.6, () => host.api.unhitch(S.trailer.view)); else if (hz) for (const t of near) { const q = v.toOwn(t.at(t.K.tongue)); if (hyp(q.x - hz.x, q.z - hz.z) < 1.6 && !t.S.tow) add('hitch', 'Hitch the trailer', hz, 2, () => host.api.hitch(v, t)); }
      if (!v.driver && !K.trailer && K.sockets.hitchF && K.winch) add('winch', v.rope ? 'Let go the winch rope' : 'Take the winch hook', K.sockets.hitchF.at, .8, by => v.rope ? v.winchOff() : { hook: v, by });
      if (still && !v.driver && K.drive) add('free', S.free ? 'Put the handbrake on' : 'Handbrake off, out of gear', K.open ? K.seat : { x: -K.box.x, y: 1, z: K.seat.z }, 1, () => { S.free = !S.free; v.handOff = S.free; S.in.hand = S.free ? 0 : 1; S.asleep = false; });
      if (!v.driver && K.drive) add(v.keyOut ? 'key:in' : 'key:out', v.keyOut ? 'Put the key back' : 'Take the key', K.open ? K.seat : { x: -K.box.x, y: 1, z: K.seat.z - .1 }, .5, () => { v.keyOut = !v.keyOut; });
      for (const n of ['bed', 'cargo']) { const s = K.sockets[n]; if (s && (n === 'bed' || by.backL?.open > .5 || by.hatch?.open > .5 || by.slide?.open > .5)) { const at = { x: 0, y: 1, z: K.box.z1 }; add('load:' + n, 'Put it in the back', at, .4, (who, thing) => v.stow(thing, n), { needs: 'held', socket: n }); if (!v.riders.back && s.size[1] > .7) add('hide', 'Hide in the back', at, .8, b => b.hide ? b.hide(v) : (v.riders.back = b, { seat: 'back' })); } }
      return A.sort((a, b) => a.d - b.d);
    } };
  // Plain words for what is wrong, as someone who knows cars would say it: [{what, state 0..1, say, fix}]
  v.report = () => { const d = D(), c = d.comp, L = [], add = (what, state, say, fix) => { if (state < .95) L.push({ what, state, say, fix }); }; add('engine', c.engine, c.engine <= 0 ? 'The engine is finished.' : c.engine < .5 ? 'It is hit badly and runs on half its cylinders.' : 'It took a knock but it runs.', c.engine <= 0 ? null : ['tools', 'metal']); if (!v.electric) { add('radiator', Math.min(c.radiator, d.coolant), d.coolant < .3 ? 'The water is gone. It will cook itself.' : 'The radiator leaks.', ['tape', 'water']); add('tank', d.leak > 0 ? Math.min(.9, c.tank) : 1, 'Fuel drips from the tank.', ['tape', 'clay']); } else add('tank', c.tank, 'The battery pack is holed. Keep away if it smokes.', null); add('battery', c.battery, 'The starter battery is cracked.', ['battery']); add('steering', Math.min(c.steering, 1 - Math.abs(S.hurt.bent) * .6), 'The steering is bent; it pulls to the ' + (S.hurt.bent > 0 ? 'left' : 'right') + '.', ['hammer', 'jack']); S.wheels.forEach((k, i) => add('wheel' + i, k.on ? k.p : 0, k.on ? 'Tyre down.' : 'The wheel is off.', ['spare wheel', 'jack'])); return L; };
  return out;
}
