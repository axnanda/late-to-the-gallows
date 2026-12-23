// Guns: the shot in your hands, the same shot far away, the round going by your head, what the valley answers, and every click of a reload.
import { C, TAU, clamp, rnd, hyp } from './mix.js';

const NAMES = { carbine300: 'hush', carbine: 'm4', guard: 'm4', dgun: 'dshot', launcher: 'gl', crossbow: 'xbow', netgun: 'net', sentry: 'machine', machinegun: 'machine', turret: 'machine', shotgun: 'pump', rifle: 'bolt', slingshot: 'sling', marksman: 'dmr', twenty: 'at20', forty: 'gl' };
// far: family heard far away; q: quiet by build; ear: how hard it hits your ears (0..1); act: what the gun does by itself after the shot, at which second
const GUN = {
  bolt: { far: 'rifle', ear: .62, act: ['bolt_cycle', .42] }, lever: { far: 'carbine', ear: .5, act: ['lever_cycle', .13] }, dmr: { far: 'rifle', ear: .42 }, smart: { far: 'carbine', ear: .5 }, m4: { far: 'quiet', q: 1, ear: .22 }, hush: { far: 'quiet', q: 2, ear: .1 }, machine: { far: 'carbine', ear: .4 },
  pump: { far: 'shotgun', ear: .58, act: ['pump_cycle', .17] }, dshot: { far: 'shotgun', ear: .55 }, net: { far: 'quiet', q: 1, ear: .2, act: ['pump_cycle', .2] }, at20: { far: 'at20', ear: 1, act: ['at20_bolt', .62] }, gl: { far: 'quiet', q: 1, ear: .22 }, smoke: { far: 'quiet', q: 1, ear: .15 },
  pistol: { far: '', q: 2, ear: .08 }, revolver: { far: 'pistol', ear: .55 }, xbow: { far: '', q: 3, ear: 0 }, bow: { far: '', q: 3, ear: 0 }, sling: { far: '', q: 3, ear: 0 },
  pipe: { far: 'at20', ear: 1, file: 'at20', pitch: .80, under: 'blast_m' }, oneshot: { far: 'at20', ear: .95, file: 'at20', pitch: .92, under: 'blast_s' }, six: { far: 'quiet', q: 1, ear: .24, file: 'gl', pitch: .95 }, belt: { far: 'rifle', ear: .5, file: 'dmr', pitch: .93 }, fifty: { far: 'at20', ear: .9, file: 'at20', pitch: 1.12 }, auto12: { far: 'shotgun', ear: .5, file: 'pump', pitch: 1.05 },      // ARSENAL
};
// a reload as hands do it: [sound, when 0..1, only if the gun was empty]
const mag = [['mag_out', .1], ['cloth', .3], ['mag_in', .6], ['bolt_drop', .88, 1]], big = [['mag_out_big', .1], ['cloth', .3], ['mag_in_big', .6], ['charge', .86, 1]];
const SEQ = { m4: mag, smart: mag, machine: mag, hush: [['mag_out', .1], ['cloth', .3], ['mag_in', .6], ['charge', .86, 1]], dmr: big, at20: [['at20_bolt', .04], ['at20_mag', .26], ['gear_heavy', .42], ['at20_mag', .62], ['at20_bolt', .86, 1]], pistol: [['pistol_mag_out', .1], ['cloth', .28], ['pistol_mag_in', .58], ['pistol_slide', .88, 1]],
  gl: [['gl_open', .06], ['cloth', .3], ['gl_round', .55], ['gl_close', .86]], xbow: [['xbow_crank', .04], ['xbow_crank', .2], ['xbow_crank', .36], ['xbow_crank', .52], ['xbow_latch', .7], ['xbow_bolt', .88]], bow: [['bow_nock', .3]], sling: [['cloth_s', .2], ['sling_draw', .6]], net: [['shell_in', .5]] };
const STEP = { mag_out: i => i === 'pistol' ? 'pistol_mag_out' : i === 'at20' ? 'at20_mag' : i === 'dmr' ? 'mag_out_big' : 'mag_out', mag_in: i => i === 'pistol' ? 'pistol_mag_in' : i === 'at20' ? 'at20_mag' : i === 'dmr' ? 'mag_in_big' : 'mag_in', bolt_drop: i => i === 'pistol' ? 'pistol_slide' : 'bolt_drop', charge: i => i === 'pistol' ? 'pistol_slide' : 'charge', charge_back: () => 'charge_back',
  bolt_open: i => i === 'at20' ? 'at20_bolt' : i === 'lever' ? 'lever_open' : i === 'pump' || i === 'dshot' ? 'pump_open' : 'bolt_open', bolt_close: i => i === 'lever' ? 'lever_close' : i === 'pump' || i === 'dshot' ? 'pump_close' : 'bolt_close', bolt_cycle: i => i === 'at20' ? 'at20_bolt' : 'bolt_cycle', round_in: i => i === 'at20' ? 'at20_round' : i === 'lever' ? 'gate_load' : i === 'pump' || i === 'dshot' ? 'shell_in' : i === 'gl' ? 'gl_round' : i === 'revolver' ? 'cyl_load' : i === 'xbow' ? 'xbow_bolt' : 'round_in',
  lever: () => 'lever_cycle', pump: () => 'pump_cycle', shell_in: () => 'shell_in', gate: () => 'gate_load', hammer: i => i === 'revolver' ? 'hammer_cock' : 'hammer_back', cyl_open: () => 'cyl_open', cyl_load: () => 'cyl_load', cyl_close: () => 'cyl_close', cyl_spin: () => 'cyl_spin', eject: i => i === 'revolver' ? 'cyl_eject' : 'bolt_open', open: i => i === 'gl' ? 'gl_open' : 'bolt_open', close: i => i === 'gl' ? 'gl_close' : 'bolt_close',
  dry: i => i === 'pistol' ? 'pistol_dry' : i === 'revolver' ? 'revolver_dry' : i === 'xbow' || i === 'bow' ? 'xbow_dry' : i === 'at20' ? 'at20_dry' : 'dry', select: () => 'selector', swing: () => 'whizz', velcro: () => 'velcro', hit_wood: () => 'wood_m', raise: i => i === 'at20' ? 'gear_heavy' : 'gear_light', lower: () => 'cloth_s', holster: () => 'pistol_drop', aim: () => 'stock', stock: () => 'stock', sling: () => 'sling_draw', bipod: () => 'at20_bipod', draw: i => i === 'sling' ? 'sling_draw' : 'bow_draw', nock: () => 'bow_nock', crank: () => 'xbow_crank', latch: () => 'xbow_latch' };
// what a bullet arrives in: [sound, chance of a ricochet, what rains down after]
const HIT = { wood: ['wood', .02, 'wood'], greenwood: ['wood', 0, 'leaves'], metal: ['metal', .45], sheet: ['sheet', .22], glass: ['glass', 0, 'glass'], stone: ['stone', .5, 'stone'], dirt: ['dirt', .05, 'dirt'], road: ['stone', .4, 'dirt'], cloth: ['body', 0], rubber: ['body', 0], plastic: ['machine', .05], leaves: ['leaves', .03], hay: ['leaves', 0], water: ['water', .12], body: ['body', 0], snow: ['dirt', 0], machine: ['machine', .3], plate: ['plate', .4] };

export function createGuns(M) {
  const { ctx, L, mix } = M, resolve = id => { const k = String(id || 'm4').toLowerCase().replace(/^shot_/, ''); return GUN[k] ? k : GUN[NAMES[k]] ? NAMES[k] : 'm4'; };
  let echoT = -9, lastAct = {}, lastShot = new Map(), running = null, auto = 0;

  // ---- the valley: where would a bang come back from? Look out level in twelve directions once in a while and remember the faces.
  const face = { x: 1e9, z: 1e9, at: -99, list: [] };
  function faces() {
    const T = ctx.terrain, p = L.pos; if (!T?.height || (hyp(p.x - face.x, p.z - face.z) < 14 && M.clock - face.at < 40)) return face.list; face.x = p.x; face.z = p.z; face.at = M.clock; face.list = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .13, x = Math.sin(a), z = Math.cos(a); let d = -1; for (let s = 50; s < 900; s += 14 + s * .05) if (T.height(p.x + x * s, p.z + z * s) > p.y + 6 + s * .015) { d = s; break; } const op = T.open; if (op && op(p.x, p.z) > .5) for (let s = 40; s < 260; s += 20) if (op(p.x + x * s, p.z + z * s) < .35) { if (!(d > 0) || s < d) d = s; break; } if (d > 45) face.list.push({ x: p.x + x * d, y: p.y + 6, z: p.z + z * d, d, k: Math.min(1, 160 / d) }); }
    face.list.sort((a, b) => b.k - a.k || a.d - b.d); const out = []; for (const f of face.list) if (out.every(o => Math.abs(o.d - f.d) > 30)) out.push(f); return face.list = out.slice(0, 5);
  }
  // power 1 = a rifle. The baked roll of the hills plus three or four single answers from real slopes and tree lines, each from its own side and at its own time.
  function echo(pos, power, big, small) {
    const t = mix.now(); if (t - echoT < (big ? .15 : .3)) return; echoT = t; const inside = L.closed || 0, d = pos ? hyp(pos.x - L.pos.x, pos.z - L.pos.z) : 0, k = power * (1 - inside * .75) * clamp(1.15 - d / 1800, .25, 1); if (k < .03) return;
    M.play(big ? 'echo_at20' : small ? 'echo_small' : 'echo_rifle', { gain: k, delay: d / C + .06, bus: mix.B.world, vary: .06, pri: 4 });
    const s = pos || L.pos, far = big ? 'far_at20' : small ? 'mid_quiet' : 'far_rifle'; let n = 0; for (const f of faces()) { const path = hyp(s.x - f.x, s.z - f.z) + f.d, late = path / C; if (late - d / C < .14) continue; M.play(far, { pos: f, open: 1, lag: false, delay: late, db: -30 - 7 * n + (big ? 7 : 0) + 20 * Math.log10(Math.max(.05, k)), cut: 2600 - n * 380, pitch: .93, wet: .8, pri: 3 - n * .5 }); if (++n > 3) break; }
  }

  function shot(id, o = {}) {
    if (/shot_/.test(id) && typeof o.gain === 'number' && o.gain <= 0) return null; let g = resolve(id); const load = o.load; if (load === 'net') g = 'net'; else if (g === 'gl' && (load === 'smoke' || load === 'star')) g = 'smoke';
    const G = GUN[g], file = g === 'net' ? 'shot_net' : g === 'smoke' ? 'shot_gl' : 'shot_' + (G.file || g), pos = o.pos, d = pos ? hyp(pos.x - L.pos.x, (pos.y ?? L.pos.y) - L.pos.y, pos.z - L.pos.z) : 0, mine = !pos || o.by === 'you' || o.by === 'player' || d < 2.6;
    const key = g + (mine ? 'me' : Math.round(pos.x) + ',' + Math.round(pos.z)), t = mix.now(); if (t - (lastShot.get(key) ?? -9) < .035) return null; if (lastShot.size > 40) lastShot.clear(); lastShot.set(key, t);
    const hush = o.quiet && !G.q ? 1 : 0, gain = (o.gain ?? 1) * (hush ? .42 : 1), q = G.q || hush, small = q || /revolver|pistol/.test(g); let v = null;
    if (mine) {
      v = M.play(hush ? 'shot_m4' : file, { gain, bus: mix.B.world, wet: L.closed ? 1.5 : .8, pri: 12, vary: .025, pitch: G.pitch || 1 }); if (G.under) M.play(G.under, { gain: gain * .8, bus: mix.B.world, pitch: .85 }); if (hush) M.play(file, { gain: gain * .4, bus: mix.B.world, cut: 1600, pri: 9 });
      if (L.closed && !q) M.play(file, { gain: gain * .5, bus: mix.B.world, delay: .012, cut: 1500, pitch: .92, wet: 2 }); M.play('gear_light', { gain: q > 1 ? .5 : .8, delay: .05, late: .02 });
      if (G.act && !o.last) { const at = G.act; lastAct[at[0]] = t + at[1]; M.play(at[0], { gain: 1.1, delay: at[1], bus: mix.B.world, late: .2, pri: 6 }); }
      const e = clamp(G.ear * (hush ? .3 : 1) * (1 + (L.closed || 0) * .55) * (L.head === 'headset' ? .25 : L.head === 'helmet' ? .85 : 1)); auto = Math.min(1, auto + e * .12); mix.bang(e + auto * .3); if (e > .8) mix.ring(e * .42); echo(null, q > 1 ? .12 : q ? .3 : g === 'at20' ? 1.1 : 1, g === 'at20', small);
    } else {
      const hyb = q ? [60, 260] : g === 'at20' ? [160, 700] : [70, 260], near = clamp(1 - (d - hyb[0]) / (hyb[1] - hyb[0])), farK = clamp((d - hyb[1]) / (hyb[1] * 1.6)), mid = Math.max(0, 1 - near) * (1 - farK);
      if (near > 0) v = M.play(file, { ...o, gain: gain * Math.sqrt(near), vary: .03, pitch: (o.pitch || 1) * (G.pitch || 1) }); if (G.far) { if (mid > 0) v = M.play('mid_' + G.far, { ...o, gain: gain * Math.sqrt(mid) }) || v; if (farK > 0 && q < 1) v = M.play('far_' + G.far, { ...o, gain: gain * Math.sqrt(farK) }) || v; }
      if (d < 260 && !q) mix.bang(G.ear * clamp(1.2 - d / 200) * .8); if (d < 9 && G.ear > .4) mix.ring(.35 * (1 - d / 12)); if (!q || d < 120) echo(pos, q ? .18 : g === 'at20' ? 1 : .7, g === 'at20', small);
    }
    M.world?.wild?.({ kind: 'shot', pos: pos || L.pos, by: o.by, loud: q > 1 ? .1 : q ? .3 : 1 }); return v;
  }

  // A round going by. fast: faster than sound, so it cracks and the gun is heard afterwards.
  function pass(pos, miss = 2, o = {}) { const fast = typeof o === 'boolean' ? o : o?.fast ?? !/pistol|hush|xbow|bow|sling|gl|net/.test(resolve(o?.id)); if (miss > 60) return; if (!fast && /xbow|bow/.test(o?.id || '')) { if (miss < 8) M.play('arrow_pass', { pos, lag: false, open: 1 }); return; } if (fast) M.play('crack', { pos, gain: clamp(1.1 - miss / 45, .12, 1), lag: false, open: 1, cut: 20000 * Math.pow(.2, clamp(miss / 40)) }); if (miss < 4) M.play('whizz', { pos, gain: clamp(1.2 - miss / 5, .3, 1), lag: false, delay: .008, open: 1 }); if (fast && miss < 1.3) mix.ring(.3 * (1.4 - miss)); else if (fast) mix.bang(.3 * clamp(1 - miss / 14)); }

  let hitN = 0, hitT = 0;
  function hit(mat, o = {}) {
    const t = mix.now(); if (t - hitT > .06) { hitT = t; hitN = 0; } if (++hitN > 7) return; const p = clamp(o.power ?? .6, .05, 6), f = HIT[mat] ? mat : M.matter.family(mat), [s, ric, rain] = HIT[f] || HIT.dirt, g = Math.pow(p, .35), pellet = p < .2; M.play('hit_' + s, { pos: o.pos, gain: g, pitch: pellet ? 1.25 : 1, vary: .08 }); if (f === 'plastic') M.play('break_plastic', { pos: o.pos, gain: g * .5 });
    if (!M.guns?.skips && !pellet && Math.random() < ric * (p > 2.5 ? .4 : 1) && o.by !== 'gl') M.play('ricochet', { pos: o.pos, gain: .8, delay: .015, vary: .12 }); if (rain && p > .4 && Math.random() < .7) M.play(rain === 'leaves' ? 'leaf_fall' : 'debris_' + rain, { pos: o.pos, gain: .35 * g, delay: .12 + Math.random() * .12, late: .2 }); if (p > 2.5) M.play({ metal: 'metal_l', sheet: 'sheet_l', wood: 'wood_l', stone: 'stone_l' }[f] || 'dirt_l', { pos: o.pos, gain: .8 });
  }
  // Brass on what you stand on. size: length of the case in metres or a scale of about 1.
  function casing(pos, size = 1) { const s = M.you.surfaceAt(pos), k = /wood|concrete|metal/.test(s) ? 'wood' : /rock|road|gravel/.test(s) ? 'rock' : /leaves|needles|moss|grass|frost|hay|slash/.test(s) ? 'leaves' : 'dirt'; const bigOne = size > 1.6 || (size > .09 && size < .5); M.play(bigOne ? 'case_at20' : 'case_' + k, { pos, gain: k === 'leaves' ? .7 : 1, pitch: size > .5 && size < 1.6 ? 1.1 - size * .1 : 1 }); }

  function gun(step, o = {}) { const id = resolve(o.id), f = STEP[step], n = f ? f(id) : step; if (/_cycle$|at20_bolt/.test(n) && Math.abs(mix.now() - (lastAct[n] ?? -9)) < .8) return null; return M.play(n, { pos: o.pos, gain: o.gain ?? 1, delay: o.delay, vary: .025, bus: o.pos ? undefined : mix.B.world, late: .15 }); }
  // The whole reload, stretched to the time the hands need. stop() when it is broken off.
  function reload(id, o = {}) {
    running?.stop(); const g = resolve(id); let q, T = o.time || 2.4; const n = clamp(o.rounds ?? 1, 1, 12), single = T < 1.3, many = (a, s, b, k) => { const r = a.slice(); for (let i = 0; i < n; i++) r.push([s, .12 + (i + .4) / n * k]); return r.concat(b); };
    if (g === 'bolt') q = single ? [['round_in', .4]] : many([['bolt_open', .03]], 'round_in', [['bolt_close', .9]], .72); else if (g === 'lever') q = single ? [['gate_load', .4]] : many([], 'gate_load', o.empty ? [['lever_cycle', .92]] : [], .8); else if (g === 'pump' || g === 'dshot') q = single ? [['shell_in', .35]] : many([], 'shell_in', o.empty ? [['pump_cycle', .9]] : [], .76); else if (g === 'revolver') q = single && !o.empty ? [['cyl_load', .4]] : many([['cyl_open', .03], ['cyl_eject', .13]], 'cyl_load', [['cyl_close', .92]], .62).map(([s, t]) => s === 'cyl_load' ? [s, t + .12] : [s, t]); else q = SEQ[g] || mag;
    if (single && q.length === 1 && o.empty) q = q.concat([[g === 'lever' ? 'lever_cycle' : 'pump_cycle', 1.05]]).slice(0, /lever|pump|dshot/.test(g) ? 2 : 1); const hs = q.filter(e => !e[2] || o.empty !== false).map(([s, t]) => M.play(s, { pos: o.pos, delay: t * T, gain: 1, vary: .02, late: .3, bus: o.pos ? undefined : mix.B.world, pri: 5 })); const h = { stop() { const t = mix.now(); for (const v of hs) if (v && (!v.at || v.at > t)) v.stop(); running === h && (running = null); } }; return running = h;
  }
  return { shot, pass, hit, casing, gun, reload, echo, faces, ids: Object.keys(GUN), resolve, stopReload() { running?.stop(); }, update(dt) { auto = Math.max(0, auto - dt * .5); }, need: id => { const g = resolve(id), G = GUN[g]; return ['shot_' + g, 'mid_' + G.far, 'far_' + G.far, G.act?.[0] || '', ...(SEQ[g] || []).map(s => s[0]), ...({ bolt: ['bolt_open', 'round_in', 'bolt_close'], lever: ['gate_load'], pump: ['shell_in'], dshot: ['shell_in', 'pump_cycle'], revolver: ['cyl_open', 'cyl_eject', 'cyl_load', 'cyl_close'] }[g] || []), 'gear_light', STEP.dry(g)]; } };
}
