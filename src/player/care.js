// Looking at yourself and seeing to it: V. A tap shows, holding works: the hands do the next sensible thing and go on as long as you hold.
import { clamp } from './move.js'; import { TREAT, NEXT, isLimb } from '../body.js';
// How far you look down for each part, and to which side.
export const VIEW = { head: [-.55, 0], chest: [-1.12, 0], belly: [-1.2, 0], armL: [-.72, .32], armR: [-.72, -.32], legL: [-1.5, .1], legR: [-1.5, -.1], none: [-1.02, 0] };
const POSE = { wrap: 'wrap_', pack: 'press_', press: 'press_', strap: 'strap_', splint: 'wrap_', cool: 'wrap_', strong: 'press_' };
export const poseOf = (id, zone, stage) => { if (stage === 'reach') return 'pouch'; if (id === 'tablet') return stage === 'find' ? 'pouch' : 'eat'; if (id === 'drink') return 'drink'; if (id === 'heat') return 'press_chest'; if (id === 'sear') return 'press_' + (zone || 'legL'); if (id === 'strong') return stage === 'find' ? 'pouch' : 'press_legR'; if (/open|find/.test(stage)) return 'teeth'; if (stage === 'tear') return 'pull'; if (stage === 'tie' || stage === 'lock' || stage === 'loop') return zone && isLimb(zone) ? 'strap_' + zone : 'knot'; const p = (POSE[id] || 'press_') + zone; return { wrap_chest: 'press_chest', press_head: 'wrap_head', strap_chest: 'press_chest', strap_belly: 'press_belly' }[p] || p; };

// ---- what there is to mend with: pockets first, then your own clothes, then whatever lies about with the right tag
export function createPockets(P, ctx) {
  const STICKS = new Set(['leaves', 'needles', 'slash', 'moss', 'grass', 'brush']), N = {}, cloth = { armL: 1, armR: 1, legL: 1, legR: 1 }, Q = { dressing: ['#bandage', 1], gauze: ['#bandage', 1], bandage: ['#bandage', 1], strap: ['#tourniquet', 1], cuff: ['#tourniquet', 1, .35, 1], roll: ['#bandage', 1, .6], splint: ['#splint', 1], tablets: ['#painkiller', 1], strong: ['#strong', 1], water: ['#fluid', 1], thermos: ['#fluid', 1], whiskey: ['#painkiller', .7], tape: ['#bandage', .5] };
  const K = { N, cloth, list: () => Object.entries(N).filter(e => e[1] > 0).map(([id, n]) => ({ id, n })), count: id => N[id] || 0, add(id, n = 1) { N[id] = (N[id] || 0) + n; }, take(id, n = 1) { if ((N[id] || 0) < n) return false; N[id] -= n; return true; } };
  // -> {id, q how good, fast?, tear?, spend()} or null
  K.find = tag => {
    if ((tag === '#water' || tag === '#fluid') && P.S.depth > .03) return { id: 'brook', q: .8, spend() { N.water = Math.max(N.water || 0, 2); } }; const k = ctx.kit?.find?.(tag); let b = null; for (const id in N) if (N[id] > 0 && Q[id]?.[0] === tag && (!b || Q[id][1] > b.q)) b = { id, q: Q[id][1], fast: Q[id][2], auto: Q[id][3], spend: () => K.take(id) }; // what is as good and nearer to the hand comes first: the pocket before the bottom of the pack
    if (k && !(b && b.q >= (k.q ?? 1) && (k.secs || 0) > 1.5)) return { ...k, spend: () => ctx.kit.spend?.(k.id) }; if (b) return b;
    const M = ctx.matter, things = [], tagN = tag.slice(1); if (M?.ready && M.actors) { for (const t of M.carried?.(M.actors.player) || []) if (t.tags?.has(tagN)) things.push(t); if (!things.length) try { things.push(...M.query({ what: `kind:thing & ${tag}`, near: P.pos, r: 1.8 }).slice(0, 1)); } catch { /* no such tag */ } } const t = things[0]; if (t) return { id: t.id, name: t.name, q: t.state?.q ?? (tag === '#splint' ? .7 : .6), thing: t, spend() { if (tag === '#splint' || tag === '#bandage' || tag === '#tourniquet') { M.verbs?.X; try { M.remove(t); } catch { /* gone already */ } } else if (t.state?.litres) t.state.litres = Math.max(0, t.state.litres - .3); } };
    if (tag === '#bandage') { const z = ['armL', 'armR', 'legL', 'legR'].find(z => cloth[z] > 0 && !P.body?.wounded(z)) || Object.keys(cloth).find(z => cloth[z] > 0); if (z) return { id: 'sleeve', from: z, q: .5, tear: true, spend() { cloth[z]--; P.person?.dress?.({ ['torn' + z]: true }); } }; }
    // a strap needs something to twist it with: cloth and a stick, never cloth alone
    if (tag === '#tourniquet' && STICKS.has(P.S.surface)) { if (P.slots.length && !K.slingGone) return { id: 'sling', q: .4, spend() { K.slingGone = true; } }; const z = Object.keys(cloth).find(z => cloth[z] > 0); if (z) return { id: 'sleeve', from: z, q: .4, tear: true, spend() { cloth[z]--; P.person?.dress?.({ ['torn' + z]: true }); } }; }
    if (tag === '#splint' && STICKS.has(P.S.surface)) { const z = Object.keys(cloth).find(z => cloth[z] > 0); if (z) return { id: 'sticks', name: 'two sticks and a strip of cloth', from: z, q: .6, tear: true, spend() { cloth[z]--; P.person?.dress?.({ ['torn' + z]: true }); } }; }
    return null;
  };
  // the pocket kit everybody has, on top of what the loadout holds
  K.start = gear => { for (const k in N) delete N[k]; Object.assign(cloth, { armL: 1, armR: 1, legL: 1, legR: 1 }); K.slingGone = false; const given = gear?.pockets; for (const [id, n] of Object.entries(given || { dressing: 2, strap: 1, tablets: 2, water: 2 })) K.add(id, n); };
  K.save = () => ({ N: { ...N }, cloth: { ...cloth }, sling: !!K.slingGone }); K.load = j => { if (!j) return; for (const k in N) delete N[k]; Object.assign(N, j.N); Object.assign(cloth, j.cloth); K.slingGone = j.sling; }; return K;
}

export function createCare(P, ctx, pockets) {
  const C = { on: false, text: '', job: null }, T = P.self; let held = 0, seen = 0, wait = 0, away = 0, nth = 0; const spare = {};
  const view = z => { const v = VIEW[z] || VIEW.none; T.pitch = P.prone > .5 ? Math.max(-.7, v[0]) : v[0]; T.yaw = v[1]; };
  const stop = why => { const B = P.body; if (C.byE) return; if (B?.job) B.stop(why); if (P.treating) { P.treating = null; ctx.events?.emit('treat', { on: false, why }); } };
  // nothing at all to mend it with: your bare hand, on E
  C.press = () => { const B = P.body, w = B && worst(B); if (!w || B.leakOf(w) < 2 || B.job || T.on) return null; return { id: 'press', name: 'Press on it', rank: .6, hold: 24, walk: true, ok: P.hands > 0, why: 'You need a free hand.', pose: 'press_' + w.zone, begin() { C.byE = B.begin('press', w.zone, {}); }, tick(k, dt) { B.work(dt, {}); }, stop(why) { C.byE = false; B.stop(why); }, run() { C.byE = false; B.stop('done'); } }; };
  C.stop = stop;
  // -> {still, slow, hands, prompt} while you are at it
  C.step = (dt, inp, foot) => {
    const B = P.body, out = spare; out.on = false; out.still = false; out.slow = 1; out.hands = 2; out.prompt = null; if (!B || !P.alive) { T.k = 0; return out; } if (P.treating && !B.job) P.treating = null; const down = B.S.state === 'down', want = inp.is('self'); if (inp.hit('self')) { held = 0; seen = 1.7; nth = 0; away = 0; ctx.events?.emit('self', { on: true }); } held = want ? held + dt : 0; seen = want ? Math.max(seen, .35) : inp.hit('use') || inp.hit('fire') || inp.hit('reload') || inp.hit('jump') || inp.is('aim') || inp.is('sprint') ? 0 : Math.max(0, seen - dt); /* any other deed ends the look at once */ wait = Math.max(0, wait - dt);
    const danger = P.suppressed > .2 || ctx.brain?.phase === 'contact' && B.S.t - B.S.last < 8, opts = seen > 0 ? B.options(pockets.find, { danger }) : []; if (want && inp.wheel && opts.length > 1) { nth = (nth + Math.sign(inp.wheel) + opts.length) % opts.length; if (B.job) stop('another'); wait = .25; } if (want) inp.wheel = 0; const adv = opts[nth % (opts.length || 1)] || (seen > 0 ? B.advice(pockets.find, { danger }) : null);
    // your eyes go down until you want them elsewhere; hands that nobody watches are slower
    away = Math.abs(inp.look.x) + Math.abs(inp.look.y) > .006 ? 1.4 : Math.max(0, away - dt); T.on = seen > 0 ? 1 : 0; T.away = away > 0; const zone = B.job?.zone || adv?.zone || worst(B)?.zone || 'none'; T.zone = zone; if (T.on) view(zone); T.k += ((T.on && !(away > 0) && (foot || !P.vehicle || Math.abs(P.vehicle.speed) < 4) ? 1 : 0) - T.k) * (1 - Math.exp(-(T.on ? 7 : 9) * dt)); if (T.k < .002) T.k = 0;
    if (!T.on) { if (B.job && !C.byE) stop('let go'); return out; }
    if (want && (held > .28 || down) && !B.job && adv?.id && wait <= 0) { const it = adv.item || {}; if (adv.id !== 'press' && P.speed > [.25, 1.9, 3.4][adv.go ?? TREAT[adv.id].go]) { out.prompt = { key: 'V', text: TREAT[adv.id].go ? 'Slower.' : 'Stand still for that.', ok: false }; } else { if (B.begin(adv.id, adv.zone, it)) { C.item = it; ctx.events?.emit('treat', { on: true, id: adv.id, zone: adv.zone, item: it.id }); } else wait = .5; } }
    const j = C.byE ? null : B.job; if (j) {
      const low = j.zone?.[0] === 'l', go = j.go ?? TREAT[j.id].go; if (low && P.S.want < 1) P.S.want = 1; out.on = true; out.slow = go === 2 ? .55 : go === 1 ? .4 : 0; out.still = go === 0 && P.speed < .4; out.hands = j.id === 'press' ? 1 : 0; if (!want) { stop('let go'); return out; } if (go === 0 && P.speed > 1.2) { stop('moved'); return out; }
      const one = !!B.fx.oneHand || P.hands < 1 || j.zone?.[0] === 'a' && j.id !== 'press'; B.work(dt, { place: !!P.vehicle && Math.abs(P.vehicle.speed) < 1, one, walk: P.speed > .4, prone: P.prone > .5, blind: T.k < .35 || (P.presence_?.light ?? 1) < .08 && !ctx.lampOn }); if (j.k && j.k.i >= 1 && !j.k.paid) { j.k.paid = true; C.item?.spend?.(); } const n = B.job; if (n && n.st) { const st = n.st[n.k.i]; P.treating = { id: n.id, zone: n.zone, stage: st?.[0], i: n.k.i, of: n.st.length, k: st ? clamp(n.k.t / st[1]) : 1, item: n.item?.id, pose: poseOf(n.id, n.zone, st?.[0] || '') }; } else if (n) P.treating = { id: 'press', zone: n.zone, stage: 'press', i: 0, of: 1, k: clamp(n.w.clot / 14), pose: poseOf('press', n.zone, 'press') }; else { P.treating = null; wait = .35; }
      const t = P.treating; if (t && !/_/.test(t.pose || '_')) { T.pitch = Math.max(T.pitch, -.42); T.yaw = 0; } if (t) out.prompt = { key: 'V', text: `${B.say(B.S.wounds[t.zone]) || ''}`.trim() || NEXT[t.id], ok: true, k: (t.i + t.k) / t.of, stage: t.stage };
    } else out.prompt ||= { key: 'V', text: adv?.id ? adv.say : status(B), ok: true, hold: !!adv?.id, choices: opts.map(o => ({ name: o.say, ok: true })), pick: nth % (opts.length || 1) };
    return out;
  };
  const worst = B => Object.values(B.S.wounds).filter(w => !w.closed).sort((a, b) => B.leakOf(b) - B.leakOf(a) || b.sev - a.sev)[0];
  // Nothing to mend: what you are wearing and carrying, in one line.
  const status = B => { const w = B.say(), kg = Math.round(P.load.kg), wet = P.wet > .6 ? 'Soaked.' : P.wet > .25 ? 'Damp.' : '', n = ctx.kit?.now?.notes?.[0]; return [w, `${kg} kg on you.`, wet, typeof n === 'string' ? n : n?.text].filter(Boolean).join(' '); }; C.status = status;
  return C;
}
