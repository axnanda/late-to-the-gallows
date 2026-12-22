// What WARDEN's answers to your habits (the dossier) look like on the ground, as far as the mission builds them. The men and machines are BRAIN's (brain.garrison(fx)).
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// What stands there because of you, as data in the MATTER language: burlap against long shots, lamps against the dark, and a square of gravel that somebody has put back.
export const ANSWERS = {
  id: 'farm_answers', name: 'What they changed because of you', summary: 'Burlap screens, work lamps and three places on the road where somebody has dug.', vars: { n: 0 },
  items: [
    { id: 'yard_screen', name: 'Burlap screen', desc: 'So that nobody on the hill sees who walks here', tags: ['job', 'furniture'], carry: 'no', anchored: true, parts: [
      { id: 'post', shape: 'stick', from: [-1.55, -.55, 0], to: [-1.55, 2.35, 0], d: .07, mat: 'greenwood', row: { n: 2, step: [3.1, 0, 0] } }, { id: 'rail', shape: 'stick', from: [-1.6, 2.26, 0], to: [1.6, 2.26, 0], d: .045, mat: 'greenwood' }, { id: 'foot', shape: 'stick', from: [-1.6, .3, 0], to: [1.6, .3, 0], d: .035, mat: 'greenwood' },
      { id: 'burlap', shape: 'sheet', size: [1.02, 1.95, .014], at: [-1.02, 1.28, .034], mat: 'burlap', color: '#7a7048', row: { n: 3, step: [1.02, 0, 0] } }] },
    { id: 'work_lamp', name: 'Work lamp', desc: 'On a battery, so the line does not matter to it', tags: ['job', 'machine', 'tool'], carry: 'no', anchored: true, state: { live: true }, parts: [
      { id: 'leg', shape: 'pipe', from: [0, .7, 0], to: [.5, 0, 0], d: .03, mat: 'aluminium', row: { n: 3, round: true } }, { id: 'pole', shape: 'pipe', from: [0, .42, 0], to: [0, 1.95, 0], d: .032, mat: 'aluminium' }, { id: 'battery', shape: 'box', size: [.26, .2, .18], at: [0, .32, 0], mat: 'plastic', color: '#c9a227' },
      { id: 'head', shape: 'panel', size: [.34, .22, .07], at: [0, 2.05, 0], fill: .4, mat: 'aluminium', color: '#2b2d2c' }, { id: 'face', shape: 'panel', size: [.3, .18, .012], at: [0, 2.05, -.045], mat: 'glass', color: '#fff0cf' }],
      verbs: [{ id: 'lamp_kill', name: 'Pull its lead', target: 'self', when: 'self.live', why: 'It is dead already.', hold: .8, noise: 2, effects: [['set', 'self', 'live', false]] }],
      rules: [{ when: 'self.live && world.dark', do: [['light', 'self.face', { power: 9, color: '#ffe4b4', id: 'work' }]], else: [['light', 'self.face', { power: 0, id: 'work' }]] }, { on: 'break', if: 'self.live', do: [['set', 'self', 'live', false]] }, { when: '(self.face.hp < .9 || self.pole.slope < 40) && self.live', do: [['set', 'self', 'live', false]] }] },
    { id: 'dug_gravel', name: 'Fresh gravel', desc: 'Somebody has dug here and put the gravel back, too neatly', tags: ['job'], carry: 'no', anchored: true, state: { live: true, n: 0 }, parts: [
      { id: 'patch', shape: 'disc', from: [0, -.05, 0], to: [0, .012, 0], d: .74, mat: 'soil', color: '#4a4136' }, { id: 'stone', shape: 'rock', size: [.06, .035, .05], at: [.2, .012, 0], mat: 'stone', color: '#8f8b82', row: { n: 7, round: true } }, { id: 'stoneb', shape: 'rock', size: [.045, .03, .04], at: [.1, .014, .02], mat: 'stone', color: '#77736a', row: { n: 4, round: true } }],
      verbs: [{ id: 'gravel_lift', name: 'Lift it out, slowly', target: 'self', when: 'self.live', why: 'There is nothing in it any more.', hold: 7, noise: 4, effects: [['set', 'self', 'live', false], ['emit', 'gravel_out', { value: '=self.n' }]] }],
      rules: [{ on: 'break', if: 'self.live', do: [['set', 'self', 'live', false], ['emit', 'gravel_hit', { value: '=self.n' }]] }, { when: 'self.patch.hp < .97 && self.live', do: [['set', 'self', 'live', false], ['emit', 'gravel_hit', { value: '=self.n' }]] }] },
  ],
};
export function createAnswers(ctx, M, o) {
  const A = { mines: [], chained: false, things: [] }, ev = ctx.events, L = M.layers; let tick = 0, spare = 0;
  // speed the barrier takes: the chain on it doubles what it needs
  Object.defineProperty(A, 'gateHolds', { get: () => A.chained ? 10.5 : 6.5 });
  // Where: a screen across each long view into the yard, off everybody's round; a lamp in each corner that has none.
  function put(fx, road) {
    const T = ctx.matter, S = ctx.site, F = S.plan; if (!T?.mods || !(fx.screens || fx.lamps || A.mines.length)) return; const r = T.mods.install(ANSWERS, { run: false, snapshot: false }); if (!r.ok) { console.error('answers', r.errors?.slice(0, 3)); return; }
    const walks = (S.routes || []).flatMap(q => q.pts.map((p, i) => [p, q.pts[(i + 1) % q.pts.length]])), off = (p, m) => walks.every(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) > m; }) && road.every(q => D(q, p) > m + 2) && (S.parking || []).every(q => D(q, p) > m + 3.2) && ctx.vehicles.list.every(v => !v.root.visible || D(v.pos, p) > m + 3.2) && !S.blocked?.(p.x, p.z, m) && !S.roomAt?.(p.x, ctx.terrain.height(p.x, p.z) + 1, p.z) && (S.posts || []).every(q => D(q, p) > m);
    const find = (x, z, m) => { for (let i = 0; i < 90; i++) { const a = i * 2.4, d = .75 * Math.sqrt(i), p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; if (off(p, m)) return p; } return null; }, taken = [];
    if (fx.screens) for (const [v, side] of [[{ x: -162, z: -186 }, -1], [{ x: -162, z: -186 }, 1], [{ x: 134, z: 360 }, -1], [{ x: 134, z: 360 }, 1]]) { const dx = v.x - F.x, dz = v.z - F.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, p = find(F.x + ux * 15 - uz * side * 3.4, F.z + uz * 15 + ux * side * 3.4, 1.9); if (p && taken.every(q => D(q, p) > 3)) { taken.push(p); const t = T.spawn('yard_screen', { x: p.x, z: p.z, yaw: Math.atan2(-ux, -uz) }); if (t) A.things.push(t); } }
    if (fx.lamps) for (const [a, d] of [[.6, 19], [2.3, 21], [3.9, 20], [5.4, 22]]) { const p = find(F.x + Math.cos(a) * d, F.z + Math.sin(a) * d, 1.1); if (p) { const t = T.spawn('work_lamp', { x: p.x, z: p.z, yaw: Math.atan2(p.x - F.x, p.z - F.z) }); if (t) A.things.push(t); } }
    A.mines.forEach((m, i) => { const t = T.spawn('dug_gravel', { x: m.x, z: m.z, yaw: i, state: { n: i } }); if (t) A.things.push(t); });
  }
  // Signals of those things (woods-jobs.js listens for everybody).
  A.hear = (name, o) => { const m = A.mines[o?.value]; if (!m?.live) return; if (name === 'gravel_out') { m.live = false; M.story.add('mine', 'You lifted a mine out of the farm road', m); ctx.hud?.note?.('Safe. Your hands know it later than your head', 3.5); } else blow(m); };
  A.start = (fx, things = true) => {
    if (fx.orangeHostile && ctx.brain?.B?.cover) ctx.brain.B.cover.off = 'they know the vest'; A.things = [];
    A.mines.length = 0; A.chained = !!fx.gateChained; spare = fx.secondGen ? 1 : 0; L.mast.battery = L.mast.full = fx.batteries ? 420 : 360; A.batteries = !!fx.batteries; const G = ctx.site.gate, F = ctx.site.plan, road = o.road(0) || []; if (!G) return;
    if (fx.truckAcross) { const v = M.spareTruck?.(); if (v) { const k = 7, dx = F.x - G.x, dz = F.z - G.z, l = Math.hypot(dx, dz) || 1, [x0, z0, x1, z1] = G.arm, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; v.place(mx + dx / l * k, mz + dz / l * k, Math.atan2(-(x1 - x0), -(z1 - z0))); v.root.visible = true; A.truck = v; } }
    // Three under the farm road, outside the barrier. You see a square of fresh gravel if you look; a wheel does not.
    if (fx.mines) { const near = [...road, ...(o.road(1) || [])].filter(p => D(p, G) > 24 && D(p, G) < 130 && D(p, F) > D(G, F)).sort((a, b) => D(a, G) - D(b, G)); for (const k of [.1, .45, .8]) { const p = near[Math.floor(near.length * k)]; if (p) A.mines.push({ x: p.x + (k === .45 ? .9 : -.8), z: p.z, live: true }); } }
    if (things) try { put(fx, road); } catch (e) { console.error('answers', e); }
  };
  ev.on('layer', e => {                                                  // a second generator behind the house: the farm has light again, once
    if (e.id !== 'gen' || e.on || e.by === 'line' || !spare || M.loading || M.phase !== 'play') return; spare = 0; A.second = 25; });
  function blow(m) { m.live = false; const y = ctx.terrain.height(m.x, m.z); if (ctx.matter?.explode) ctx.matter.explode({ x: m.x, y: y + .1, z: m.z, power: .7, by: 'them' }); else ev.emit('explosion', { x: m.x, y, z: m.z, power: .7, by: 'them' }); M.story.add('mine', 'A mine under the farm road', m, { big: true }); }
  A.update = dt => {
    if (A.second > 0 && (A.second -= dt) <= 0 && L.power.gen === 'dead') { L.power.genHard = false; L.mend('gen', 'second'); ev.emit('radio', { who: 'Actual', text: 'Second generator is up.', voice: true }); }
    if (!A.mines.length || (tick -= dt) > 0) return; tick = .05; const v = ctx.player.vehicle; if (!v || Math.abs(v.speed) < .5) return; for (const m of A.mines) if (m.live && D(m, v.pos) < 1.9) blow(m);
  };
  A.save = () => ({ mines: A.mines.map(m => ({ ...m })), spare, second: A.second || 0, chained: A.chained }); A.load = d => { if (!d) return; A.mines = d.mines.map(m => ({ ...m })); spare = d.spare; A.second = d.second; A.chained = d.chained; };
  return A;
}
