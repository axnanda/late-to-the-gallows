// Orders the language gives to you: ['order', 'player', 'sit' | 'sleep' | 'stay' | 'drop' | 'hands_up' | 'go' | 'look' | 'free' ...]. Your legs stay yours: any key you press takes them back.
//   T.obey(word, {at, who, for, run})   T.up: your hands are up. Whoever sees that holds his fire and comes for you; whoever raises a gun again is not believed a second time.
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function createTold(ctx, M) {
  const P = ctx.player, ev = ctx.events, B = () => ctx.brain, T = { up: false, word: '', laid: null, lied: 0 }; let t = 0, look = null, sent = null, from = null, sent_ = 0;
  // What is in your hands goes down on the ground, with everything that belongs to it, and lies there until you take it up again.
  function drop() {
    const H = ctx.matter?.hands; if (H?.main) { H.drop?.(); return true; } const id = P.weapon; if (!id || !P.arms?.save) return false; { const F = ctx.matter?.firearms, g = F?.mine().find(a => a.id === 'gun:' + id); if (g && F.loose(g)) { ctx.audio?.play?.('thud', { pos: P.pos }); return true; } } /* MENDER: it lies there as a thing */ const j = P.arms.save(), y = P.yaw; P.arms.load({ ...j, slots: j.slots.filter(s => s !== id), weapon: null }); P.gun = null; P.weapon = null; P.person?.hold?.(null); P.aim = 0; P.holding = null;
    (T.laid ||= []).push({ id, x: P.pos.x - Math.sin(y) * .7, y: P.pos.y, z: P.pos.z - Math.cos(y) * .7, ammo: j.ammo[id], spare: j.spare[id], tube: j.tube?.[id], chamber: j.chamber?.[id], load: j.loads?.[id] }); if (T.laid.length > 4) T.laid.shift(); ctx.audio?.play?.('gun_drop', { pos: P.pos }) ?? ctx.audio?.play?.('thud', { pos: P.pos }); ev.emit('gun:laid', T.laid[T.laid.length - 1]); return true;
  }
  T.offers = () => { const g = T.laid?.find(g => D(P.pos, g) < 1.8); if (!g) return null; return { id: 'laid:' + g.id, name: `Pick up the ${(ctx.kit?.guns?.[g.id]?.name || g.id).toLowerCase()}`, at: { x: g.x, y: g.y + .1, z: g.z }, hold: .5, rank: 8, pose: 'work', run() { T.laid.splice(T.laid.indexOf(g), 1); if (!T.laid.length) T.laid = null; const j = P.arms.save(); j.slots = [...j.slots, g.id]; j.ammo = { ...j.ammo, [g.id]: g.ammo }; j.spare = { ...j.spare, [g.id]: g.spare }; for (const [k, v] of [['tube', g.tube], ['chamber', g.chamber], ['loads', g.load]]) if (v !== undefined) j[k] = { ...j[k], [g.id]: v }; j.weapon = g.id; P.arms.load(j); } }; };
  const free = why => { if (T.up && why === 'gun') T.lied++; T.up = false; T.word = ''; sent = null; look = null; P.pose_ = null; };
  T.obey = (w, o = {}) => {
    if (M.phase !== 'play' || M.held || !P.alive) return; if (w === 'free' || w === 'go' && P.vehicle) return free(); T.word = w; from = { x: P.pos.x, z: P.pos.z }; t = 0; const S = P.S;
    if (w === 'sit' || w === 'stay' || w === 'use') S?.stand?.(w === 'sit' ? 1 : S.want); else if (w === 'sleep') S?.stand?.(2); else if (w === 'flee' || w === 'go' || w === 'follow') S?.stand?.(0); else if (w === 'drop') { drop(); T.word = ''; } else if (w === 'hands_up') { while (P.weapon && drop()); S?.stand?.(0); T.up = T.lied < 1; ctx.hud?.note?.(T.up ? 'Your hands are up' : 'They have seen that before', 3); }
    look = w === 'look' || w === 'follow' || w === 'go' ? o.at || (o.who?.pos ?? o.who) || null : null;
  };
  T.update = dt => {
    const a = ctx.matter?.actors?.player; if (a && !a.say) a.say = (w, o) => T.obey(w, o); if (!T.word) return; if (M.phase !== 'play' || M.held || !P.alive) return free(); t += dt; if (look) { const y = Math.atan2(-(look.x - P.pos.x), -(look.z - P.pos.z)); let d = y - P.yaw; d -= Math.round(d / 6.2832) * 6.2832; P.yaw += d * Math.min(1, dt * 5); if (Math.abs(d) < .03) look = null; }
    if (P.weapon && T.up) return free('gun'); if (t > .6 && D(P.pos, from) > (T.up ? 3 : 1.5)) return free('walked'); if (!T.up) { if (T.word === 'look' && !look || t > 3) T.word = ''; return; }
    // Hands up: who sees it lowers his gun, says so, and one of them comes.
    const w = B(); if ((sent_ -= dt) > 0) return; sent_ = .4; const L = w.units.filter(u => u.alive && !u.asleep && !u.gone && !u.tied && !u.surrendered && !u.K.fly && !u.K.fixed && (u.sees || D(u, P.pos) < 30 && w.alert >= 2)); if (!L.length) { if (t > 8 && t < 8.5) ctx.hud?.note?.('Nobody is there to see it', 3); return; }
    if (!sent || !sent.alive || sent.asleep) { sent = L.filter(u => u.K.person).sort((a, b) => D(a, P.pos) - D(b, P.pos))[0] || L[0]; if (sent.K.person) ev.emit('radio', { who: sent.name, text: 'His hands are up. Hold your fire. I am going to him.', voice: true, near: true }); } if (D(sent, P.pos) > 2.2) w.order?.(sent, { order: 'go', at: { x: P.pos.x, z: P.pos.z }, for: 20 }); else { T.up = false; T.word = ''; const u = sent; sent = null; ev.emit('caught', { by: u, why: 'gave up' }); }
  };
  T.reset = () => { free(); T.laid = null; T.lied = 0; }; T.save = () => ({ laid: T.laid, lied: T.lied }); T.load = d => { free(); T.laid = d?.laid || null; T.lied = d?.lied || 0; };
  return T;
}
