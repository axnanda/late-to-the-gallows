// What a body is: wounds, blood, shock, pain, breath, warmth, and hands that mend. Pure logic: no three.js, no DOM, runs in node.
// Three rules a player learns by playing:  a BLOW fades.  a LEAK does not.  a WOUND stays until you rest.
//   strength = blood - shock (+ what a fright lends you).   55: you go down.   blood 40: it is over.   1 point of blood = 50 ml.
// Lines are long on purpose: one line is one rule. The text that explains it is body.md.
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const ZONES = ['head', 'chest', 'belly', 'armL', 'armR', 'legL', 'legR'], DOWN = 55, GONE = 40, FLOOR = 62, LULL = 150, SPARE = 2;        // FLOOR: blood is raised to this when you get up; the rest of DIFF.up is lent and fades. LULL: quiet seconds with nothing open: wounds settle, and the next chance is back. SPARE: seconds they need before they shoot at a man who has just got up
export const partOf = z => z[0] === 'a' ? 'arm' : z[0] === 'l' ? 'leg' : z, isLimb = z => z[0] === 'a' || z[0] === 'l';
export const SPOKEN = { head: 'head', chest: 'chest', belly: 'belly', armL: 'left arm', armR: 'right arm', legL: 'left leg', legR: 'right leg' };

// ---- leaks: points of blood a second. A seep closes by itself, the rest never do.
export const LEAK = [0, .03, .2, .7, 1.1], LEAKS = ['dry', 'seeping', 'bleeding', 'bleeding hard', 'spurting'], LEAK_MOST = 1.4, PLUG = .3, SEEP_SHUT = 90, PRESS_STEP = [0, 10, 12, 14, 20];

// blow: most shock one hit may add. gate: most shock any .6 s may add. bone: share of bone-breaking rounds that do. grit: knock-downs you get up from; back: a lull is enough to earn it again, otherwise only rest. shut: plain bleeding stops by itself after so many seconds.
export const DIFF = {
  easy:   { blow: .7,  gate: 13, bleed: .6,  bone: 0,  head: 18, fade: 1.8, grit: 2, back: 1, mercy: 1.5, shut: 40, up: 74 },
  normal: { blow: 1.1, gate: 18, bleed: 1,   bone: .5, head: 26, fade: 1.3, grit: 1, back: 1, mercy: 1.0, up: 68 },
  hard:   { blow: 1.4, gate: 18, bleed: 1.4, bone: 1,  head: 28, fade: 1,   grit: 1, mercy: .6, up: 62 },        // head: shock of a rifle round on a bare head, x blow; 0 is the end. up: strength you get up with
  live:   { blow: 1.4, gate: 40, bleed: 1.4, bone: 1,  head: 0,  fade: 1,   grit: 0, mercy: 0, up: 62 },
};

// ---- what hits you. blow [head, chest, belly, arm, leg]; body: leak tier in the trunk; limb: [edge up to, leak tier, breaks bone].
// edge = how far from the middle of the limb the round passed, 0 centre .. 1 skin. So there are no dice: middle hits are bad, outer hits graze.
// hard: how much armour it takes (1 vest, 2 rifle plate, 3 plate at double wear, 9 nothing stops it). guard: how much worse WARDEN's men take it.
export const GRAZE = .82, CLASS = {
  pistol:   { blow: [24, 8, 8, 4, 5],       body: 2, limb: [[.06, 4, 0], [.14, 2, 1], [1, 2, 0]], hard: 1, guard: 2.2 },
  rifle:    { blow: [38, 12, 12, 6, 7],     body: 3, limb: [[.18, 4, 0], [.42, 3, 1], [1, 2, 0]], hard: 2, guard: 1.9 },
  sentry:   { blow: [30, 9, 9, 5, 6],       body: 3, limb: [[.12, 4, 0], [.3, 3, 1], [1, 2, 0]],  hard: 2, guard: 1.6 },
  big:      { blow: [60, 20, 20, 10, 12],   body: 3, limb: [[.28, 4, 1], [.55, 3, 1], [1, 3, 0]], hard: 3, guard: 2.4 },
  pellet:   { blow: [10, 5, 5, 3, 3],       body: 2, limb: [[.1, 3, 0], [1, 2, 0]],               hard: 1, guard: 1.3 },
  frag:     { blow: [16, 6, 6, 4, 4],       body: 2, limb: [[.1, 3, 0], [1, 2, 0]], stuck: 1,     hard: 1, guard: 1.5 },
  splinter: { blow: [8, 3, 3, 2, 2],        body: 1, limb: [[.2, 2, 0], [1, 1, 0]], stuck: 1,     hard: 1, guard: 1 },
  cut:      { blow: [5, 3, 3, 2, 2],        body: 2, limb: [[.15, 3, 0], [1, 2, 0]],              hard: 1, guard: 1 },
  blunt:    { blow: [20, 9, 9, 5, 5],       body: 0, limb: [[.3, 0, 1], [1, 0, 0]], bruise: 1,    hard: 1, guard: 1.6 },
  crush:    { blow: [60, 34, 30, 16, 18],   body: 1, limb: [[.7, 1, 1], [1, 0, 0]], bruise: 1,    hard: 9, guard: 2 },
  twenty:   { blow: [999, 999, 999, 40, 40], body: 3, limb: [[1, 4, 1]],                          hard: 9, guard: 9 },
};
// What other modules call things. Anything unknown is a blow, never a crash.
const ALIAS = { bullet: 'rifle', round: 'rifle', ram: 'crush', fall: 'crush', saw: 'cut', bite: 'cut', blade: 'cut', wire: 'cut', glass: 'splinter', shard: 'splinter', shot: 'pellet' }, FIRE = { heat: 1, burn: 1, fire: 1 }, classOf = c => CLASS[c] ? c : ALIAS[c] || 'blunt';
const KIDX = { head: 0, chest: 1, belly: 2, arm: 3, leg: 4 };
export const GUN = { m4: 'rifle', smart: 'rifle', machine: 'sentry', bolt: 'big', dmr: 'big', lever: 'big', xbow: 'big', hush: 'pistol', pistol: 'pistol', revolver: 'pistol', pump: 'pellet', dshot: 'pellet', at20: 'twenty', belt: 'sentry', fifty: 'big', auto12: 'big' };
const HOLD = { head: 5, chest: 8, belly: 8, arm: 3, leg: 4 }, ACHE = { head: .35, chest: .45, belly: .6, arm: .35, leg: .4 };           // shock that cannot fade while the wound is open; pain

// ---- what hands do. for: what it answers. tag: what it needs. go: fastest you may move (0 still, 1 crouch, 2 walk). st: [name, seconds, x with one hand, metres heard, leak after it x]
export const TREAT = {                                                                                                                        // pack: the first push is the PLUG: 1.6 s, on the move if you must, and it stays in when you run
  press:  { tag: null, go: 2, st: [] },                                                                                                    // no end: works while you hold it
  wrap:   { tag: '#bandage', go: 2, st: [['open', .6, 1.3, 3, 1], ['pad', .9, 1.2, 0, .5], ['wrap', 2.2, 1.6, 1, .15], ['tie', .8, 1.7, 1, 0]] },
  pack:   { tag: '#bandage', go: 0, st: [['open', .4, 1.3, 3, 1], ['push', 1.2, 1.2, 0, .25], ['push', 1.7, 1.2, 0, .15], ['push', 1.7, 1.2, 0, .08], ['lean', 3, 1, 0, 0, 'bank']] },
  strap:  { tag: '#tourniquet', go: 1, st: [['loop', 1.6, 1.5, 0, 1], ['pull', 1, 1.5, 3, .6], ['turn', .8, 1.4, 0, .3], ['turn', .8, 1.4, 0, .08], ['lock', .8, 1.4, 2, 0]] },
  splint: { tag: '#splint', go: 0, st: [['set', 1.6, 1.4, 8, 1], ['lay', 1.2, 1.5, 1, 1], ['bind', 3.2, 1.5, 1, 1], ['tie', 1, 1.6, 0, 1]] },
  cool:   { tag: '#water', go: 0, st: [['pour', 5, 1, 2, 1, 'bank']] },
  tablet: { tag: '#painkiller', go: 2, st: [['find', .5, 1, 1, 1], ['swallow', .9, 1, 0, 1]] },
  strong: { tag: '#strong', go: 2, st: [['find', .5, 1, 1, 1], ['push', 1.2, 1, 0, 1]] },
  heat:   { tag: '#warm', go: 0, st: [['open', .8, 1.3, 2, 1], ['wrap up', 1.8, 1.4, 3, 1]] },
  sear:   { tag: '#sear', go: 0, st: [['bite', .8, 1, 0, 1], ['sear', 1.6, 1, 14, 0]] },
  drink:  { tag: '#fluid', go: 2, st: [['cap', .5, 1.3, 1, 1], ['drink', 1.9, 1, 1, 1]] },
};
const REACH = s => ['reach', s, 1.3, 2, 1], TEAR = ['tear', 2, 1.5, 14, 1], PULL = ['pull it out', 1.4, 1.1, 8, 1.6];                                                             // extra first stages: cloth off your back, a splinter in the way
// doses: effects that start late, last, and end. pain and sway multiply, blood is points in all, up: gets a downed man to his feet
export const DOSE = { tablet: { wait: 10, time: 240, pain: .35 }, strong: { wait: 2, time: 90, pain: 0, sway: 2, up: 1, noScope: 1 }, whiskey: { wait: 15, time: 180, pain: .6, sway: 1.1, chill: .3 }, drink: { wait: 0, time: 40, blood: 12 } };
export const ONEHAND = { long: { hipOnly: 1, sway: 2.6, reload: 1.9, bolt: 2.2 }, rested: { sights: 1, sway: 1.2 }, pistol: { right: 1.35, left: 1.8, rack: 1.9 } };         // what a gun does in the hand you have left (fx.oneHand). In place of fx.sway and fx.reload, not on top
export const NEXT = { strap: 'Strap it.', pack: 'Pack it, lean on it.', wrap: 'Dress it.', press: 'Press on it.', splint: 'Splint it.', cool: 'Get water on it.', tablet: 'Take something.', strong: 'The strong stuff gets you up.', plug: 'Plug it.', drink: 'Drink.', heat: 'Get warm.', sear: 'This will hurt.' };
export const CORE = [35.5, 34, 32.5, 31], CAPS = { sway: 2.2, reload: 1.6, walk: .55, hop: .4 };
// One line, once each, the first time it happens.
export const TEACH = {
  down: 'Down, not done. Hold V.', spurt: 'It pulses. Hold V: strap it, above the hole, now.', pour: 'Hold V: plug it. The rest can wait.', plug: 'Plugged. Let go. Finish it when it is quiet.', leak: 'Hold V. Your hands know what to do.', plate: 'The plate took it. It will not take many more.',
  reopen: 'You ran and it came through. A torn sleeve is not a bandage.', quiet: 'The shivering stopped. That is the bad part.', cold: 'You are shivering. Get dry, get to a fire, keep moving.', blow: 'The shove fades in half a minute. The hole does not.', leg: 'You can walk on it. You cannot run on it.', bone: 'Broken. Two sticks and a sleeve will do. Hold V.', strap: 'The strap costs you the limb if you leave it. Dress the hole when it is quiet, and it comes off.', numb: 'It is going numb. Dress it, and lose the strap.', lent: 'On your feet, not mended. Drink something.', sleeve: 'That was your sleeve. You have one more, and two legs of trousers.', trail: 'You are leaving a trail. Machines can read.',
  hurts: 'Now it starts to hurt. That means you got away.', tablet: 'You feel better. You are not better.', drink: 'Drink. You have to make more.',
};

// immune(): nothing hurts (god mode, cut scenes); every way in goes through it. find(tag): what is within reach, for the card at the end.
export function createBody({ difficulty = 'normal', emit = () => {}, rand = Math.random, plates = 0, helmet = 0, immune = () => false, find: reach = null, frame = null } = {}) {
  // BODY: whose body it is (bodyOf in player/shape.js), all 1 for the middle man: blood (litres over 5.3: the same hole empties a small man sooner), shock (blows shove light people more), dose, cold (loss through the skin for each kilo), fall, pain (what he is used to)
  const FR = { blood: 1, shock: 1, dose: 1, cold: 1, fall: 1, pain: 1 }, setFrame = f => { for (const k in FR) FR[k] = Number.isFinite(f?.[k]) && f[k] > 0 ? f[k] : 1; gunArm = f?.side < 0 ? 'armL' : 'armR'; }; let gunArm = 'armR'; setFrame(frame);
  const S = { blood: 100, shock: 0, pain: 0, lull: 0, hot: 0, wind: 1, core: 37.1, cold: 0, choke: 0, ring: 0, winded: 0, state: 'up', word: 'steady', grit: 0, t: 0, downT: 0, last: -99, drip: 0, groan: 12, strain: 0, loan: 0, glow: 0, run: 0, spent: 0, armed: 0, cut: 0, wounds: {}, doses: [], armour: { plates, helmet }, taught: {}, why: null, press: null };
  let D = DIFF[difficulty], job = null, win = [], idle = 1e9; S.grit = D.grit;
  const fx = { walk: 1, sprint: 99, canRun: true, sway: 1, reload: 1, steady: 1, wind: 1, oneHand: null, limp: 0, limpSide: null, step: 1, breath: 0, bpm: 72, faint: 0, daze: 0, muffle: 0, shake: 0, noScope: 0, scent: 1, leak: 0, pain: 0, heat: 1, hands: 1 };
  let lines = [], lineT = 0; const RANK = Object.keys(TEACH);                                                                                 // one line at a time, most urgent first, stale ones wait for the next time
  const teach = k => { if (!S.taught[k] && !lines.some(l => l.k === k)) { lines.push({ k, t: S.t }); lines.sort((a, b) => RANK.indexOf(a.k) - RANK.indexOf(b.k)); if (k === 'down' || k === 'plug') lineT = 0; } };
  const speak = dt => { if ((lineT -= dt) > 0 || !lines.length) return; lines = lines.filter(l => S.t - l.t < 20); const l = lines.shift(); if (l) { S.taught[l.k] = 1; lineT = 7; emit('teach', { key: l.k, text: TEACH[l.k] }); } };
  const strength = () => S.blood - S.shock + S.loan, list = () => Object.values(S.wounds);
  const leakOf = w => w.strap ? (w.strapQ < .6 ? LEAK[1] : 0) : LEAK[w.leak] * w.k * (S.press === w.zone ? (w.leak === 4 ? .55 : .25) : 1);
  const bare = w => w.strap ? leakOf(w) : LEAK[w.leak] * w.k, tier = r => r > .75 ? 4 : r > .24 ? 3 : r > .06 ? 2 : r > .004 ? 1 : 0, worst = () => list().reduce((m, w) => Math.max(m, tier(leakOf(w))), 0), open = () => list().reduce((m, w) => Math.max(m, tier(bare(w))), 0);
  const fresh = s => S.t0 !== undefined && S.t - S.t0 < s, held = () => Math.min(16, fresh(60) ? 0 : Math.max(0, S.blood - DOWN - 8), list().reduce((s, w) => s + (w.closed ? 0 : (HOLD[partOf(w.zone)] * w.sev + (w.bone ? 4 : 0) + (w.burn || 0) * 2) * (w.easy ? .25 : w.held || w.strap || w.bone === 2 ? .5 : 1)), 0)), over = w => w.held || w.closed || !w.top && w.bone !== 1 && w.burn < 1;                         // over: nothing left to do, only time

  // A hit, from geometry. {cls, zone, edge 0..1, k: energy left 0..1, what, who, from, dist, way}. Returns {kind, blow, stopped, leak, bone}.
  function hit({ cls = 'rifle', zone, edge = rand(), k = 1, ...info }) {
    if (immune() || S.state === 'dead' || S.state === 'down' && !S.armed && S.downT < D.mercy) return null; if (!ZONES.includes(zone)) zone = 'belly'; if (FIRE[cls]) return wound(zone, 'burn', 5 * k, { what: 'fire', leak: 0, ...info }); cls = classOf(cls); info.who = nameOf(info.who); info.from = spot(info.from); const C = CLASS[cls], part = partOf(zone), A = S.armour; let blow = C.blow[KIDX[part]] * k ** .7;
    if (part === 'chest' && A.plates > 0 && C.hard <= 3 && edge < .85) { A.plates = Math.max(0, A.plates - (C.hard === 3 ? 2 : 1)); S.winded = 1.2; teach('plate'); return wound(zone, 'bruise', blow * (C.hard === 3 ? .4 : .25), { ...info, cls, stopped: 'plate' }); }
    if (part === 'head' && A.helmet > 0 && (C.hard <= 2 || C.hard === 3 && edge > .5)) { A.helmet--; S.ring = Math.max(S.ring, 6); return wound(zone, 'bruise', Math.min(16, blow * .4), { ...info, cls, stopped: 'helmet' }); }
    if (edge > GRAZE) return wound(zone, C.bruise ? 'bruise' : 'graze', blow * .3, { ...info, cls, leak: C.bruise ? 0 : 1 });
    if (part === 'head' && !C.bruise && C.hard > 1 || blow > 500) { if (blow > 500 || !D.head) return die({ of: part === 'head' ? 'head' : 'hit', zone, kind: 'through', what: cls, ...info }); return wound(zone, 'graze', D.head, { ...info, cls, leak: 2, free: 1 }); }          // it creases you: past the gate, and once is nearly enough. live: the end
    let leak = C.body, bone = 0; if (isLimb(zone)) { const b = C.limb.find(q => edge / GRAZE <= q[0]) || C.limb[C.limb.length - 1]; leak = b[1]; bone = b[2] && (edge * 97.3 % 1) < D.bone ? 1 : 0; }
    return wound(zone, C.bruise ? (bone ? 'fracture' : 'bruise') : bone ? 'fracture' : C.stuck ? 'lodged' : 'through', blow, { ...info, cls, leak, bone, stuck: C.stuck && edge < .5 ? 1 : 0 });
  }
  // The one way to be hurt, also for rules and mods. amount = shock points on normal. One wound per zone: a new one makes the old one worse.
  function wound(zone, kind = 'through', amount = 8, o) {
    o = !o ? {} : typeof o !== 'object' || o.isActor || o.isThing ? { who: o } : o;
    if (S.state === 'dead' || immune() || !ZONES.includes(zone)) return null; amount = clamp(+amount || 0, 0, 100); let b = amount * D.blow * (kind === 'bruise' || kind === 'fracture' || kind === 'sprain' ? FR.shock : 1); const why = { t: S.t, zone, kind, what: o.what || o.cls || kind, who: nameOf(o.who), from: spot(o.from), dist: o.dist };
    win = win.filter(q => S.t - q.t < .6); if (!o.free) b = Math.min(b, Math.max(0, D.gate - win.reduce((s, q) => s + q.b, 0))); win.push({ t: S.t, b });
    if (S.state === 'down') { if (!S.armed) { if (S.downT < D.mercy) return null; if (S.downT < 4) b *= .5; } S.blood -= b; S.cut += b; } else { if (fresh(4)) b *= .5; S.shock += b; }
    S.last = S.t; S.hot = 1; S.why = why; const leak = o.leak ?? ({ graze: 1, through: 3, cut: 2, lodged: 2 }[kind] || 0), sev = kind === 'graze' ? .3 : kind === 'bruise' ? .35 : clamp(amount / (C0[partOf(zone)] || 8), .5, 1.2), most = isLimb(zone) ? 4 : 3;
    let w = S.wounds[zone]; const again = w && !w.closed && w.sev >= .5 && leak > 1;
    if (!w || w.closed) w = S.wounds[zone] = { zone, kind, leak: 0, k: 1, held: 0, bone: 0, sev: 0, top: 0, stuck: 0, burn: 0, strap: 0, strapQ: 1, clot: 0, shut: 0, closed: false, work: {} };
    if (leak) { const was = w.held ? 0 : w.leak; w.leak = Math.min(most, Math.max(was, leak + (again && was >= leak ? 1 : 0))); w.top = Math.max(w.top, w.leak); if (leak > 1) { w.k = 1; w.held = 0; w.easy = 0; w.work = {}; w.clot = 0; } }
    if (kind === 'burn') w.burn = Math.min(3, w.burn + 1); if (o.bone || kind === 'fracture') w.bone = 1; if (kind === 'sprain') w.sprain = 60; if (o.stuck) { w.stuck = 1; w.work = {}; } if (sev >= w.sev) w.kind = kind; w.sev = Math.max(w.sev, sev); w.t = S.t; if (leak > 1 || !w.what) { w.what = why.what; w.from = why.from; w.who = why.who; w.dist = why.dist; }
    if (partOf(zone) === 'head' && kind !== 'burn') S.ring = Math.max(S.ring, o.stopped ? 6 : 9); stop('hit');
    emit('wounded', { ...why, leak: w.leak, bone: w.bone, stopped: o.stopped, blow: b, way: o.way, say: say(w) }); teach('blow'); if (w.leak === 4) teach('spurt'); else if (w.leak === 3) teach('pour'); else if (w.leak === 2) teach('leak'); if (partOf(zone) === 'leg' && sev >= .5 && !w.bone) teach('leg'); if (w.bone) teach('bone');
    check(); return { kind, blow: b, stopped: o.stopped, leak: w.leak, bone: w.bone };
  }
  const nameOf = x => x && typeof x === 'object' ? x.name || x.id || x.kind || null : x ?? null, spot = p => p && Number.isFinite(p.x) ? { x: p.x, y: p.y, z: p.z } : null, bare1 = i => ({ id: i.id, q: i.q, fast: i.fast, tear: i.tear, secs: i.secs, dose: i.dose, warm: i.warm, from: i.from });
  const C0 = { head: 38, chest: 12, belly: 12, arm: 6, leg: 7 };
  const die = why => { if (immune()) return null; const y = why.of ? {} : { ...S.why, ...cause() }; S.state = 'dead'; S.blood = Math.min(S.blood, GONE); S.loan = 0; S.why = { ...y, ...why, t: S.t, who: nameOf(why.who ?? y.who), from: spot(why.from ?? y.from) }; stop('dead'); emit('dead', card(reach)); return { kind: 'dead' }; };
  // What really did it: the hole that took the most blood, if holes took more than blows. `last` is then the small thing that finished it.
  const cause = () => { const w = list().sort((a, b) => (b.lost || 0) - (a.lost || 0))[0], y = S.why || {}; if (!w || !(w.lost > 1) || 100 - S.blood - S.cut <= S.shock + S.cut) return { of: 'blow' }; return { of: 'leak', zone: w.zone, kind: w.kind, what: w.what, from: w.from, who: w.who, dist: w.dist, bled: Math.round(w.secs || 0), last: S.t - S.last < 3 && y.zone !== w.zone ? y.what : null }; };
  function check() {
    if (S.state === 'dead') return; if (immune()) { S.blood = Math.max(S.blood, DOWN + 2); S.shock = Math.min(S.shock, S.blood - DOWN - 1); return; } if (S.blood <= GONE) return die({});
    if (S.state === 'up' && (strength() <= DOWN || S.core < CORE[3] || S.choke >= 1)) { S.why = { ...S.why, last: null, ...(S.core < CORE[3] ? { of: 'cold' } : S.choke >= 1 ? { of: 'air' } : cause()) }; if (S.grit <= 0) return die({ ...S.why }); S.grit--; S.state = 'down'; S.downT = 0; S.armed = 0; S.loan = 0; stop('down'); emit('down', { ...S.why, say: say(), key: 'V' }); teach('down'); }
  }

  // cold in steps 0..3 (fine, shivering, fumbling, quiet), sticky by .3 of a degree so it never flickers
  const coldAt = () => { while (S.cold < 3 && S.core < CORE[S.cold]) S.cold++; while (S.cold > 0 && S.core > CORE[S.cold - 1] + .3) S.cold--; return S.cold; };

  // ---- hands. begin(id, zone, item {id, q 0..1, tear}) then work(dt, {one, blind, walk, prone}) every frame while the key is held. Finished stages stay finished.
  const stages = (id, w, it) => { const a = TREAT[id].st; return (w?.stuck && (id === 'wrap' || id === 'pack') ? [PULL] : []).concat(it?.secs > .25 ? [REACH(it.secs)] : [], it?.tear ? [TEAR] : [], a); };      // secs: which pocket it is in (kit.reach)
  const slow = (o, it) => clamp((it.fast || 1) * (2 - clamp(it.q ?? 1)) * (1 + .25 * (1 - fx.hands)) * (1 + (S.state === 'down' ? 0 : .3 * clamp((72 - strength()) / 17))) * (o.blind ? 1.25 : 1) * (o.walk ? 1.25 : 1) * (o.prone ? 1.1 : 1), .3, 2.2), quick = o => S.state === 'up' && (o.place || S.hot < .5) ? .6 : 1;                     // quick: ten seconds without danger, or a shut door: the same work in .6 of the time
  // fastest you may move at it: 0 still, 1 crouch, 2 walk. The plug goes in on the move, the rest wants peace; a leg wants you low.
  const goOf = (id, w) => Math.min(id === 'pack' && w && w.k > PLUG && w.leak > 2 ? 2 : TREAT[id].go, w && partOf(w.zone) === 'leg' ? 1 : 2);
  function begin(id, zone, item = {}) {
    const w = S.wounds[zone] || null; if (S.state === 'dead' || !TREAT[id] || job || !w && !['tablet', 'drink', 'strong', 'heat'].includes(id)) return false; if (id === 'press') { S.press = zone; job = { id, zone, w, item, i: 0, t: 0, go: goOf(id, w) }; emit('stage', { id, zone, stage: 'press', i: 0 }); return true; }
    if (w && (id === 'strap' ? !isLimb(zone) || w.auto || w.strap && w.strapQ >= (item.q ?? 1) : id === 'splint' ? w.bone !== 1 : id === 'cool' ? w.burn < 1 : (id === 'wrap' || id === 'pack') && !w.leak && !w.strap && w.held >= (item.q ?? 1))) return false;   // nothing to do, or already as good as that
    const store = w ? w.work : S.work ||= {}, p = store[id]; if (p && (p.i || p.t)) item = p.item; else delete store[id];
    const st = stages(id, w, item), k = store[id] ||= { i: 0, t: 0, item: bare1(item) }; job = { id, zone, w, item, st, k, store, grip: k.i || k.t ? .35 : 0, go: goOf(id, w) }; emit(k.i ? 'resume' : 'begin', { id, zone, stage: st[k.i]?.[0], item: item.id }); if (item.tear) teach('sleeve'); return true;
  }
  function stop(why = 'let go') { if (!job) return; const j = job; job = null; S.press = null; if (j.st && !j.st[j.k.i]?.[5]) j.k.t = 0; emit('stop', { id: j.id, zone: j.zone, why }); }
  function work(dt, o = {}) {
    const j = job; if (!j) return null; if (j.id === 'press') { const w = j.w; w.clot += dt / (S.core < CORE[1] ? 2 : 1); if (w.leak && w.clot >= PRESS_STEP[w.leak]) { w.clot = 0; w.leak--; emit('stage', { id: 'press', zone: w.zone, stage: LEAKS[w.leak], i: 4 - w.leak }); if (!w.leak) { w.held = .5; stop('done'); } } return j; }
    if (j.grip > 0) { j.grip -= dt; return j; } const st = j.st[j.k.i]; j.k.t += dt / quick(o) / (st[5] ? 1 : slow(o, j.item) * (o.one ? st[2] : 1)); if (j.k.t < st[1]) return j;
    j.k.t = 0; j.k.i++; if (j.w && st[0] === PULL[0]) { j.w.stuck = 0; j.w.leak = Math.min(isLimb(j.zone) ? 4 : 3, Math.max(2, j.w.leak)); j.st = j.st.slice(1); j.k.i = 0; } else if (j.w && st[4] !== 1) j.w.k = Math.min(j.w.k, j.id === 'strap' ? Math.max(st[4], .001) : st[4]);
    emit('stage', { id: j.id, zone: j.zone, stage: st[0], i: j.k.i, of: j.st.length, noise: st[3], item: j.item.id }); if (j.id === 'pack' && st[0] === 'push' && j.w.k > .2 && S.hot > .5 && !j.w.strap) teach('plug'); if (j.id === 'strap' && j.item.auto && st[0] === 'loop') { j.w.auto = { left: 4.3 * slow(o, j.item), q: j.item.q ?? 1 }; delete j.store.strap; job = null; emit('auto', { zone: j.zone, secs: j.w.auto.left }); return null; } j.go = goOf(j.id, j.w); if (j.k.i >= j.st.length) { delete j.store[j.id]; job = null; finish(j.id, j.zone, j.item.q ?? 1, j.item); } return job;
  }
  function finish(id, zone, q = 1, it = null) {
    const w = S.wounds[zone]; if (id === 'wrap' || id === 'pack') { if (!w) return false; w.leak = id === 'wrap' && w.leak > 2 ? w.leak - 2 : q < .7 && w.leak > 2 ? 1 : 0; w.k = 1; w.held = w.leak > 1 ? 0 : q; w.shut = 0; w.stuck = 0; w.strap = 0; w.tied = it?.id !== 'sleeve' ? 'gauze' : it.from?.[0] === 'l' ? 'leg' : 'sleeve'; if (w.leak === 0) emit('dry', { zone }); }
    else if (id === 'strap') { if (!w || !isLimb(zone) || w.strap && w.strapQ >= q) return false; w.strap = .01; w.strapQ = q; w.k = 1; w.auto = null; w.numb = 0; teach('strap'); } else if (id === 'splint') { if (!w?.bone) return false; w.bone = 2; if (!w.leak) w.held ||= .7; } else if (id === 'cool') { if (!w) return false; w.burn = Math.min(w.burn, .5); if (!w.leak) w.held ||= .7; }
    else if (id === 'tablet') { dose(it?.dose || 'tablet', 1); teach('tablet'); } else if (id === 'drink') { dose('drink', 1); if (it?.warm) warm(it.warm); } else if (id === 'strong') dose('strong', 1); else if (id === 'heat') warm(.8 * q); else if (id === 'sear') { if (!w || !w.leak) return false; w.leak = w.leak === 4 ? 2 : 0; w.k = 1; w.held = w.leak ? 0 : .8; w.burn = Math.min(3, w.burn + 1); w.strap = 0; w.easy = 0; S.shock += 8 * D.blow; S.hot = 1; check(); }
    emit('treated', { id, zone, q }); return true;
  }
  // For rules, mods and machines: the whole effect at once. tag as in PLAN2, zone may be 'worst'.
  function treat(tag, zone = 'worst', q = 1) {
    q = clamp(+q || 0); if (tag === '#warm') { warm(.4 * q); return true; }
    if (zone === 'worst') zone = (tag === '#splint' ? list().find(x => x.bone === 1) : tag === '#water' || tag === '#cold' ? list().find(x => x.burn >= 1) : tag === '#tourniquet' ? list().filter(x => isLimb(x.zone) && !x.strap && x.leak).sort((a, b) => leakOf(b) - leakOf(a))[0] : worstWound())?.zone; const w = S.wounds[zone]; if (tag === '#painkiller') return finish('tablet', null, q); if (tag === '#fluid') return finish('drink', null, q); if (!w) return false;
    if (tag === '#antiseptic') { if (w.held) w.held = Math.min(1, w.held + .2); w.clean = 1; return true; } const id = { '#bandage': 'wrap', '#tourniquet': 'strap', '#splint': 'splint', '#water': 'cool', '#cold': 'cool', '#sear': 'sear' }[tag]; return id ? finish(id, zone, q) : false;
  }
  const worstWound = () => list().filter(w => leakOf(w) > .004).sort((a, b) => leakOf(b) - leakOf(a))[0] || null;
  // What hands should do next, best first. find(tag) -> {id, q, tear?} or null (kit, clothes, or the world within reach). danger: somebody is shooting.
  function options(look, { danger = false, place = false } = {}) {
    if (S.state === 'dead') return [];
    const out = [], seen = new Map(), down = S.state === 'down', find = tag => { if (!seen.has(tag)) seen.set(tag, look(tag) || null); return seen.get(tag); }, dosed = id => S.doses.some(d => d.id === id);
    const add = (id, zone, item, score) => { const w = S.wounds[zone], st = stages(id, w, item), k = (w ? w.work : S.work || {})[id], low = partOf(zone || '') === 'leg'; out.push({ id, zone, item, score, low, go: goOf(id, w), secs: st.slice(k?.i || 0).reduce((s, q) => s + q[1] * (q[5] ? 1 : (2 - (item?.q ?? 1)) * (item?.fast || 1)), 0) * quick({ place }), say: `${id === 'pack' && danger && w.k > PLUG ? 'plug' : id} ${SPOKEN[zone] || ''}`.trim() }); };
    for (const w of list()) { if (w.auto) continue; const r = leakOf(w), t = tier(r), s = t * 100 + r * 50, z = w.zone, cloth = !w.closed && find('#bandage'), real = !w.bone && w.kind !== 'bruise' && w.kind !== 'sprain';
      if (t >= 2 || t === 1 && w.leak > 1) { const belt = isLimb(z) && w.leak >= 3 ? find('#tourniquet') : null, tie = belt && !(w.strap && w.strapQ >= (belt.q ?? 1)) && (w.leak === 4 || danger && belt.auto); if (tie) add('strap', z, belt, s + 20); if (cloth) add(w.leak >= 3 ? 'pack' : 'wrap', z, cloth, s + (w.leak === 4 ? 5 : 10)); if (!tie && !cloth) add('press', z, null, s); }
      else if (danger) continue; else if (w.strap && cloth) add(w.leak >= 3 ? 'pack' : 'wrap', z, cloth, 60 + Math.min(30, w.strap / 8));
      else if (cloth && !w.held && !w.strap && (w.stuck || w.sev >= .5 && real)) add('wrap', z, cloth, w.stuck ? 45 : 25);
      if (!danger && w.bone === 1 && find('#splint')) add('splint', z, find('#splint'), 55); if (!danger && w.burn >= 1 && find('#water')) add('cool', z, find('#water'), 40); }
    const leaking = worst(); if (S.pain * painDose() > .4 && !dosed('tablet') && find('#painkiller')) add('tablet', null, find('#painkiller'), leaking > 1 ? 20 : 50); if (S.blood < 88 && leaking < 2 && !S.doses.some(d => d.blood) && find('#fluid')) add('drink', null, find('#fluid'), 45); if (S.core < CORE[0] && leaking < 2 && find('#warm')) add('heat', null, find('#warm'), down ? 90 : 42);
    out.sort((a, b) => b.score - a.score); if ((down || S.pain > .5) && !dosed('strong') && find('#strong')) { add('strong', null, find('#strong'), 5); if (down) out.splice(1, 0, out.pop()); } return out.slice(0, down || danger ? 3 : 4);                     // a short list: down, the jab is always the second thing on it
  }

  // ---- doses, food, warmth. A dose of your own (rules, mods) may give at most 10 blood a minute, and never lifts it over 90.
  const dose = (id, amount = 1, time) => { const own = !DOSE[id], d = DOSE[id] || (typeof amount === 'object' ? amount : { [id]: amount }); if (d.up && S.state === 'down') rise(); let bl = d.blood ? Math.min(own ? 10 : 12, d.blood * (own ? 1 : amount)) || 0 : 0; if (own && bl > 0) { S.gift = Math.max(0, (S.gift || 0) - (S.t - (S.giftT || 0)) / 6); S.giftT = S.t; bl = Math.min(bl, 10 - S.gift); S.gift += bl; } if (!own && !d.blood) time = (time ?? d.time ?? 60) * FR.dose; else if (!own) bl = Math.min(18, bl / FR.blood); S.doses.push({ id, wait: d.wait || 0, left: time ?? d.time ?? 60, time: time ?? d.time ?? 60, pain: d.pain === undefined ? undefined : clamp(1 - (1 - d.pain) * FR.dose), sway: d.sway === undefined ? undefined : 1 + (d.sway - 1) * FR.dose, noScope: d.noScope, chill: d.chill, blood: bl }); emit('dose', { id }); };
  const WORDS = { pain: n => n < 0 ? { ache: -n } : { pain: 1 - n }, calm: n => ({ sway: 1 - .25 * n }), steadiness: n => ({ sway: 1 - .4 * n }), alert: n => ({ sway: 1 + .15 * n, wind: 1 + .2 * n }), sleep: n => ({ sway: 1 + .5 * n, walk: 1 - .3 * n }), sick: n => ({ sway: 1 + .6 * n, walk: 1 - .25 * n }), warmth: n => ({ chill: -.5 * n }), strength: n => ({ pain: 1 - .3 * n, sway: 1 - .1 * n }) };
  const ache = () => S.doses.reduce((s, d) => s + (active(d) && d.ache || 0), 0), painNow = () => clamp(S.pain * FR.pain * painDose() * lerp(1, .35, S.hot) + ache()); let lastZone = null;
  const zoneFor = (z, alt) => z && z !== 'any' && z !== 'worst' ? z : alt()?.zone || lastZone || S.why?.zone || 'armL';
  // The same body for the rules language: its zones ('any' and 'worst' = where it matters), its 0..1 amounts, its dose words.
  const rules = { wound(z, kind, n = .3, by) { lastZone = zoneFor(z, worstWound); return wound(lastZone, kind, 3 + 11 * clamp(+n || 0, 0, 1.5), { who: by, what: kind }); },
    treat(tag, z, q = 1) { tag = '#' + String(tag).replace('#', ''); const w = z && z !== 'any' && z !== 'worst' ? z : 'worst'; if (w === 'worst' && worstWound()) lastZone = worstWound().zone; if (tag === '#fluid') return rules.dose('blood', .8 * q, 40); return treat(tag, w, q); },
    dose(k, n = 1, t) { n = clamp(+n || 0, -1, 1); if (k === 'blood') { dose('own', { blood: 10 * n, time: t ?? 40 }); return true; } const d = WORDS[k]?.(n); if (!d) return false; S.doses.push({ id: k, wait: 0, left: t ?? 60, time: t ?? 60, blood: 0, ...d }); emit('dose', { id: k }); return true; },
    warm: k => warm(clamp(+k || 0, -1.5, 1.5)), feed: (n = 1) => rules.dose('blood', .4 * n, 90), skip };
  const active = d => d.wait <= 0, painDose = () => S.doses.reduce((m, d) => active(d) && d.pain !== undefined ? Math.min(m, d.pain) : m, 1);
  const warm = k => { S.glow = clamp(S.glow + (+k || 0), -1.5, 1.5); }, glowing = dt => { const g = clamp(S.glow, -.03 * dt, .03 * dt); S.glow -= g; S.core = clamp(S.core + g, 25, 37.2); };       // no more than a degree and a half waiting, at .03 a second: a hundred warm stones are one warm stone
  // Sleep, or hours skipped: wounds close, blood comes back. Refuses with an open leak.
  function calmer(dt) { if (S.lull > LULL || (S.lull += dt) <= LULL) return; let n = 0; for (const w of list()) if (over(w) && !w.easy) { w.easy = 1; n++; } if (D.back && S.grit < D.grit) { S.grit = D.grit; n++; } if (n) emit('steady', { say: 'Your hands have stopped shaking.' }); }
  // Clock seconds that go by while he waits, in pieces of any size: everything moves by what the time is worth, nothing is reset. rate: clock seconds in a played second.
  function skip(secs, { rate = 4, warm, env = null } = {}) { const w = warm ?? (env ? 0 : 1); if (S.state !== 'up' || open() > 1) return false; const h = secs / 3600, r = secs / rate; S.t += r; S.blood = Math.min(100, S.blood + 10 * h * (w || env?.fire > .25 ? 1 : .5)); S.shock = Math.max(Math.min(S.shock, held()), S.shock - D.fade * r); S.wind = 1; S.hot = Math.max(0, S.hot - r / 20); S.run = S.spent = 0; S.loan = Math.max(0, Math.min(S.loan - r * 12 / 90, D.up - S.blood)); glowing(r); if (w) S.core = Math.min(37.1, Math.max(S.core, S.core + h * 2)); else if (env) { const e = { ...E0, ...env }, lose = (30 - e.air) / 27 * (1 + 1.1 * e.wet) / (.4 + e.clo) * FR.cold, make = .62 + e.fire * 3 + (S.cold % 3 ? .45 : 0), c0 = S.cold; S.core = clamp(S.core + (make - lose) * .0035 * r, 25, 37.1); const c1 = coldAt(); if (c1 !== c0) emit('cold', { level: c1 }); } for (let i = S.doses.length; i--;) { const d = S.doses[i]; if ((d.wait -= r) < 0) { if (d.blood) S.blood = Math.min(Math.max(S.blood, 90), S.blood + d.blood * Math.min(r, d.left) / d.time); if ((d.left -= r) <= 0) S.doses.splice(i, 1); } } for (const x of list()) { if (x.leak === 1 && (x.shut += r) > SEEP_SHUT) { x.leak = 0; x.held ||= .5; } if (x.strap) x.strap += r; x.mend = (x.mend || 0) + h; if (!x.closed && x.mend >= (x.bone ? 24 : 4) && !x.strap) { x.closed = true; x.stuck = 0; } } calmer(r); feel(E0); return true; }
  function rest(hours, o) { if (open() > 1) return { ok: false, say: 'Not while you are bleeding.' }; if (S.state !== 'up') return { ok: false, say: 'Not now.' }; for (let t = hours * 3600; t > 0; t -= 30) skip(Math.min(30, t), o); return { ok: true }; }
  function rise() { if (S.state !== 'down') return; S.state = 'up'; S.choke = 0; S.blood = Math.max(S.blood, FLOOR); S.shock = Math.min(S.shock, Math.max(0, S.blood - D.up)); S.loan = Math.max(0, D.up - S.blood); S.core = Math.max(S.core, CORE[3] + .3); S.hot = 1; S.t0 = S.t; S.cut = 0; emit('up', { say: say() }); if (S.loan > 4) teach('lent'); }

  // ---- time. env {v m/s, sprint, still, stance 0..2, danger, sprintSecs, restSecs (gear), air degC, clo, wet 0..1, hand 0..1 (gear warmth()), water 0..2, fire 0..1, smoke 0..1, under, hush: holding his breath}
  const E0 = { v: 0, sprint: false, stance: 0, danger: false, sprintSecs: 17, restSecs: 17, air: 7, clo: .8, wet: 0, hand: 1, water: 0, fire: 0, smoke: 0, under: false, hush: false };
  function step(dt, env = E0) {
    const e = env === E0 ? E0 : { ...E0, ...env }; if (S.state === 'dead') return fx; S.t += dt; speak(dt); const quiet = S.t - S.last; if (e.danger) S.hot = 1; else { const was = S.hot; S.hot = Math.max(0, S.hot - dt / 20); if (was > 0 && S.hot === 0 && S.pain > .3) teach('hurts'); }
    // blood
    const effort = e.sprint ? 1.5 : S.state === 'down' || e.v < .3 ? .7 : 1, thin = clamp((S.blood - 25) / 60, .15, 1); let sum = 0; for (const w of list()) sum += leakOf(w); const flow = Math.min(LEAK_MOST, sum) * effort * thin * D.bleed; S.blood -= flow / FR.blood * dt; if (sum > 0) for (const w of list()) { const r = leakOf(w); if (r > 0) w.lost = (w.lost || 0) + flow / FR.blood * dt * r / sum; if (tier(r) > 1) w.secs = (w.secs || 0) + dt; } if (S.loan > 0) S.loan = clamp(S.loan - dt * 12 / 90, 0, Math.max(0, D.up - S.blood)); glowing(dt); fx.leak = flow; S.drip += flow * dt;
    if (S.drip >= .15) { const n = Math.floor(S.drip / .15); S.drip -= n * .15; emit('drip', { ml: 7.5 * n, tier: tier(flow), pool: e.v < .3 }); if (tier(flow) > 1) teach('trail'); }
    if (e.danger || open() > 1 || S.state !== 'up') S.lull = 0; else calmer(dt);
    S.strain = e.sprint ? S.strain + dt : Math.max(0, S.strain - dt / 3);
    // a bad leg gives you so many seconds of running (fx.sprint) and wants half of them back before the next
    if (fx.sprint > 90) S.run = S.spent = 0; else { S.run = e.sprint ? Math.min(fx.sprint, S.run + dt) : Math.max(0, S.run - dt / 4); if (S.run >= fx.sprint) S.spent = 1; else if (S.run <= fx.sprint / 2) S.spent = 0; }
    for (const w of list()) {
      if (w.auto && (w.auto.left -= dt) <= 0) { const q = w.auto.q; w.auto = null; finish('strap', w.zone, q); } if (w.strap) { w.strap += dt; const n = w.strap > 240 ? 2 : w.strap > 180 ? 1 : 0; if (n > (w.numb || 0)) { w.numb = n; emit('strap', { zone: w.zone, state: n > 1 ? 'dead' : 'numb', say: say(w) }); teach('numb'); } } if (D.shut && w.leak === 2 && !w.held && S.press !== w.zone && (w.shut += dt) > D.shut) { w.leak = 1; w.shut = 0; } if (w.sprain) { w.sprain -= dt; if (w.sprain <= 0) { w.sprain = 0; if (!w.bone && !w.top && !w.burn) delete S.wounds[w.zone]; } } if (w.leak === 1 && S.press !== w.zone) { w.shut += dt; if (w.shut > SEEP_SHUT * (S.core < CORE[1] ? 2 : 1)) { w.leak = 0; w.shut = 0; w.held ||= .5; } }
      if (w.held && w.held < .7 && !w.strap && !w.closed && w.sev >= .5) { if (S.strain > 4 && !w.wet) { w.wet = 1; emit('wet', { zone: w.zone, say: 'It is coming through.' }); } if (S.strain > 7) { w.leak = Math.min(2, w.top); w.held = 0; w.easy = 0; w.k = 1; w.shut = 0; w.wet = 0; w.work = {}; S.strain = 0; emit('reopened', { zone: w.zone }); teach('reopen'); } if (S.strain <= 0) w.wet = 0; }
      if (e.sprint && w.k < 1 && !w.held && job?.w !== w) { delete w.work.wrap; if (!w.work.strap && !w.work.pack) w.k = 1; }                                                       // a loose wrap falls off when you run. A plug stays in
    }
    // shock, pain, breath
    const floor = held(); if (quiet > 5) S.shock = Math.max(Math.min(S.shock, floor), S.shock - D.fade * dt); if (S.shock < floor && S.state === 'up') S.shock = Math.min(floor, S.shock + .5 * dt);
    let calm = 1; for (const w of list()) calm *= 1 - clamp((ACHE[partOf(w.zone)] * w.sev + (w.bone === 1 ? .35 : w.bone ? .1 : 0) + w.burn * .2 + (w.strap ? .1 + .5 * clamp(w.strap / 240) : 0) + (w.stuck ? .2 : 0)) * (w.easy ? .4 : w.held ? .6 : 1) * (w.closed ? .1 : 1) * (w.sprain ? .8 : 1), 0, .95); S.pain = 1 - calm;
    S.ring = Math.max(0, S.ring - dt); S.winded = Math.max(0, S.winded - dt); const most = clamp(1 - .015 * (100 - S.blood), .35) * (S.core < CORE[2] ? .4 : 1) * fx.wind; S.wind = clamp(S.wind + (e.sprint ? -dt / e.sprintSecs : dt / e.restSecs * (e.v < .3 ? 1 : .5)), 0, most);
    S.choke = clamp(S.choke + (e.under ? dt / 25 : e.smoke > .1 ? e.smoke * dt / 45 * (e.stance > 1.5 ? .3 : e.stance > .5 ? .6 : 1) : -dt / 20), 0, 1.5); if (S.choke > 1.45) return die({ of: e.under ? 'water' : 'smoke' }), fx;
    // warmth: what he makes (rest, work, shivering, a fire) minus what he loses (air, wet, water, through his clothes)
    const lose = (30 - e.air) / 27 * (1 + 1.1 * e.wet + (e.water > 1 ? 3 : e.water ? .4 : 0)) / (.4 + e.clo) * FR.cold, make = .62 + .9 * Math.min(1, e.v / 5.7) + (S.cold % 3 && e.water < 2 ? S.blood < 75 ? .25 : .45 : 0) + e.fire * 3 - S.doses.reduce((s, d) => s + (active(d) && d.chill || 0), 0), c0 = S.cold; S.core = clamp(S.core + (make - lose) * .0035 * dt, 25, 37.2); const c1 = coldAt(); if (c1 !== c0) { emit('cold', { level: c1 }); if (c1 > c0) teach(c1 > 2 ? 'quiet' : 'cold'); } if (S.core < 30) return die({ of: 'cold' }), fx;
    for (let i = S.doses.length; i--;) { const d = S.doses[i]; if (d.wait > 0) { d.wait -= dt; continue; } if (d.blood) S.blood = Math.min(Math.max(S.blood, 90), S.blood + d.blood * dt / d.time); if ((d.left -= dt) <= 0) S.doses.splice(i, 1); }
    // down, up
    if (S.state === 'down') { S.downT += dt; idle = open() > 2 ? 0 : idle + dt; if (S.downT > 4 && idle > 2 && S.choke < .6 && S.core > CORE[3] + .3) rise(); }
    check(); feel(e); const s = strength(), word = S.state === 'down' ? 'down' : s > 85 ? 'steady' : s > 73 ? 'hurt' : s > 63 ? 'bad' : 'fading'; if (word !== S.word) { S.word = word; emit('state', { word, say: say() }); }
    const p = painNow(); // a groan has 1.2 s of warning and a held breath swallows it; a man who is dressed, low and still keeps quiet
    if (p > .5 && S.state !== 'dead' && !(e.v < .2 && e.stance > .4 && worst() < 2 && list().every(w => over(w) || w.strap))) { const was = S.groan; S.groan -= dt; if (was > 1.2 && S.groan <= 1.2) emit('ache', { in: 1.2 }); if (S.groan < 0) { if (e.hush && S.wind > .1) { S.groan = 4; S.wind = Math.max(0, S.wind - .12); emit('bite', {}); } else { S.groan = 20 + 25 * (1 - p); emit('groan', { r: 6 + 8 * p }); } } } if (S.blood < 88 && worst() < 2 && quiet > 20) teach('drink'); return fx;
  }
  // Everything the rest of the game reads: factors, refreshed in place. Penalties never stack past CAPS, and run at half for the first seconds of a fright.
  function feel(e) {
    const dull = lerp(1, .5, S.hot) * lerp(1, FR.pain, .5) * (painDose() < 1 ? .6 : 1), F = fx; Object.assign(F, { walk: 1, sprint: 99, canRun: true, sway: 1, reload: 1, steady: 1, wind: 1, oneHand: null, limp: 0, limpSide: null, step: 1, breath: 0, daze: 0, noScope: 0, scent: 1 }); let hop = false;
    for (const w of list()) { let h = w.sev * (w.bone === 1 ? 1.5 : w.bone ? .95 : 1) * (w.easy ? .35 : w.held || w.bone === 2 ? .55 : 1) * (w.closed ? .1 : 1); if (w.sprain) h = .7; if (w.strap) h = Math.max(h, .6 + .4 * clamp(w.strap / 240)); const raw = h; h *= dull; const p = partOf(w.zone);
      if (p === 'arm') { const own = w.zone === gunArm; /* BODY: the arm that aims, and the one that loads; left-handed people have them the other way round */ F.sway += (own ? 1.05 : .75) * h; F.reload += (own ? .35 : .55) * h; if (w.bone === 1 || w.strap > 240) F.oneHand = w.zone === 'armL' ? 'R' : 'L'; } else if (p === 'leg') { F.walk -= .32 * h; F.sprint = Math.min(F.sprint, w.bone && !w.closed ? w.bone === 2 && w.easy ? 4 : 0 : raw > .7 ? 1.5 : raw > .45 ? 6 : raw > .2 ? 12 : 99); F.step += .3 * h; if (h > F.limp) { F.limp = h; F.limpSide = w.zone.slice(3); } if (w.bone === 1) hop = true; } else if (p === 'chest') { F.steady -= .55 * h; F.wind -= .35 * h; F.breath = Math.max(F.breath, 4 * raw); } else if (p === 'belly') { F.walk -= .12 * h; F.wind -= .2 * h; } else F.sway += .25 * h;
      const l = tier(leakOf(w)); if (l) F.scent = Math.max(F.scent, 1 + .5 * l); else if (!w.closed) F.scent = Math.max(F.scent, 1.3); }
    const weak = clamp((72 - strength()) / 17), cold = coldAt(); F.shake = cold === 0 || cold > 2 ? 0 : cold / 2; F.sway += .5 * weak + .4 * F.shake; F.walk -= .15 * weak; F.reload += .2 * weak + .25 * (1 - e.hand); F.hands = Math.min(e.hand, cold ? 1 - .3 * cold : 1); if (S.winded > 0) { F.steady = 0; F.sway += .6; } if (cold > 1) F.breath = Math.max(F.breath, 4); if (S.wind < .15) F.breath = Math.max(F.breath, 6);
    for (const d of S.doses) if (active(d)) { if (d.walk) F.walk *= d.walk; if (d.wind) F.wind *= d.wind; if (d.sway) F.sway *= d.sway; if (d.noScope) F.noScope = 1; }
    F.sway = Math.min(F.noScope ? 3 : CAPS.sway, F.sway); F.reload = Math.min(CAPS.reload, F.reload); F.walk = clamp(F.walk, hop ? CAPS.hop : CAPS.walk, 1); if (hop) F.walk = Math.min(F.walk, .5); if (fresh(8)) { F.sprint = Math.max(F.sprint, 8); F.walk = Math.max(F.walk, .8); S.spent = 0; } F.canRun = F.sprint > 0 && !S.spent && S.state === 'up'; F.steady = clamp(F.steady); F.wind = clamp(F.wind, .4);
    F.pain = painNow(); F.faint = clamp((70 - strength()) / 15); F.muffle = clamp(S.ring / 6); F.daze = clamp(S.ring / 12); F.bpm = Math.min(135, 72 + clamp((100 - S.blood) / 45) * 50 + (1 - S.wind) * 25 + S.hot * 12); F.heat = cold ? 1 - .06 * cold : 1;
  }

  // ---- words. Thing, place, what next: nine words at most.
  function say(w = worstWound() || list().filter(x => !x.closed).sort((a, b) => b.sev - a.sev)[0]) { if (!w) return S.core < CORE[0] ? 'Cold.' : 'Nothing broken.'; const n = SPOKEN[w.zone], t = tier(leakOf(w)); return n[0].toUpperCase() + n.slice(1) + (w.bone === 1 ? ', broken' : '') + (t > 1 ? w.leak > 2 && w.k <= PLUG ? ', plugged' : ', ' + LEAKS[t] : w.strap ? ', strapped' + (w.strap > 240 ? ', dead' : w.strap > 120 ? ', going numb' : '') : w.held ? ', dressed' : t ? ', seeping' : w.bone === 1 ? '' : ', sore') + '.'; }
  // The V glance: what is wrong and what to do about it. The card at the end: what, from where, how far, how long it bled, and what you still had.
  const advice = (find = () => null, o) => { const b = options(find, o)[0]; if (!b) return { say: say() }; const w = S.wounds[b.zone]; if (o?.danger && b.id === 'pack' && w.k <= PLUG && w.leak < 4) return { ...b, wait: true, say: say(w) + ' It can wait.' }; return { ...b, say: (w ? say(w) + ' ' : '') + NEXT[b.id === 'pack' && o?.danger ? 'plug' : b.id] }; };
  function card(find) { const y = S.why || {}, had = find ? options(find)[0]?.item : null, c = { bled: 0, ...y, had: had ? had.name || had.id : undefined }; return { ...c, text: cardText(c) }; }
  const view = { get blood() { return S.blood; }, get pain() { return fx.pain; }, get temp() { return S.core; }, get stamina() { return S.wind; }, get strength() { return strength(); }, get leak() { return worst(); }, get hands() { return fx.hands; }, get state() { return S.state; } };
  feel(E0);
  return { S, fx, view, rules, skip,
    // Nobody shoots a man on the ground, nor one who has just got up, until he does something. Tell the body when he does (a shot, a throw, a gun raised): provoke(). Everything that shoots asks truce first.
    get truce() { return !S.armed && (S.state === 'down' || S.state === 'up' && fresh(SPARE)); }, provoke() { if (S.state === 'down' || fresh(SPARE)) S.armed = 1; },
    get alive() { return S.state !== 'dead'; }, get down() { return S.state === 'down'; }, get bleeding() { return open() > 1; }, get wounds() { return list().filter(w => !w.closed); }, get blood() { return clamp((S.blood - GONE) / (100 - GONE)); }, get pain() { return fx.pain; }, get stamina() { return S.wind; }, set stamina(v) { S.wind = clamp(v); }, get temp() { return S.core; }, hit, wound, step, begin, work, stop, treat, dose, warm, rest, options, advice, rise, say, card, strength, worst, leakOf, get job() { return job; },
    wounded: z => z && z !== 'worst' ? !!S.wounds[z] && !S.wounds[z].closed : list().some(w => !w.closed), feed: (kind, n = 1) => kind === 'food' ? dose('food', { blood: 4 * n, time: 90 }) : dose('drink', n), setDifficulty(d) { difficulty = d; D = DIFF[d]; S.grit = Math.min(S.grit, D.grit); },
    // height in metres already scaled for load. roll: you pressed jump in time
    strain: n => { S.strain += n; },                                                                                             // a hard climb or a landing: seconds of running it is worth to a poor dressing
    setFrame, get frame() { return FR; }, fall(h, { roll } = {}) { h /= FR.fall; if (roll) h -= 1.5; if (h > 1.5) S.strain += h * 2; const z = rand() < .5 ? 'legL' : 'legR'; if (h < 2.5) return 'fine'; if (h < 4.5 || h < 6 && !D.bone) { wound(z, 'sprain', 5, { what: 'fall', leak: 0 }); return 'sprain'; } if (h < 7.5) { wound(z, 'fracture', 18, { what: 'fall', leak: 0 }); return 'break'; } if (h > 11) { die({ of: 'fall', what: 'fall' }); return S.state === 'dead' ? 'dead' : 'fine'; } wound(z, 'fracture', 60, { what: 'fall', free: 1, leak: 0 }); return 'down'; },
    // d: distance / the radius that kills in the open. Fragments are separate hits. Behind cover pass d x 1.6
    blast(d, o = {}) { const n = d < 1 ? null : d < 1.6 ? [34, 14] : d < 2.6 ? [16, 8] : d < 4.5 ? [4, 4] : [0, 0]; if (!n) return die({ of: 'blast', what: 'blast', ...o }); S.ring = Math.max(S.ring, n[1]); if (n[0] > 4) wound('chest', 'bruise', n[0], { what: 'blast', free: 1, ...o }); return n[0]; },
    save: () => ({ ...JSON.parse(JSON.stringify(S)), difficulty }), load(j) { stop(); win = []; lines = []; lineT = 0; idle = 1e9; if (DIFF[j.difficulty]) { difficulty = j.difficulty; D = DIFF[difficulty]; } for (const k in S) delete S[k]; Object.assign(S, JSON.parse(JSON.stringify(j))); feel(E0); }, calm: () => S.state === 'up' && worst() < 2 && S.t - S.last > 15 && coldAt() < 2 };
}

// The last card, in words. place: 'the silo', when the mission knows what stands where the shot came from.
const WHAT = { rifle: 'Rifle', pistol: 'Pistol', sentry: 'Sentry gun', big: 'Heavy rifle', pellet: 'Shotgun', frag: 'Fragment', splinter: 'Splinter', cut: 'Blade', blunt: 'Blow', crush: 'Something heavy', twenty: 'Cannon', blast: 'Blast', fire: 'Fire', fall: 'A fall', crash: 'The crash' }, COLD = { cold: 'The cold. You were wet and you stopped moving.', air: 'Smoke. You breathed too much of it.', smoke: 'Smoke. You breathed too much of it.', water: 'The water kept you.' };
export function cardText(y, place) {
  if (COLD[y.of]) return COLD[y.of]; const w = String(y.what || 'blow'), cap = t => t[0].toUpperCase() + t.slice(1), name = t => WHAT[t] || WHAT[GUN[t]] || cap(String(t)), a = [name(w)]; if (place) a.push('from ' + place); if (Number.isFinite(y.dist) && y.dist > 3) a.push(Math.round(y.dist) + ' m');
  return a.join(', ') + (y.zone && !['fall', 'blast', 'crash'].includes(w) ? ': ' + SPOKEN[y.zone] : '') + '.' + (y.of === 'blast' ? ' You stood too close.' : y.of === 'fall' ? ' That was too high.' : '') + (y.of === 'leak' && y.bled > 0 ? ` You bled for ${y.bled} s.` : '') + (y.of === 'leak' && y.last ? ` ${cap((/^(a |the |some)/i.test(name(y.last)) ? '' : 'a ') + name(y.last).toLowerCase())} finished it.` : '') + (y.had ? ` You had ${/^(a|an|the|your) /.test(y.had) ? '' : /s$/.test(y.had) ? '' : 'a '}${y.had}.` : '');
}

// ---- WARDEN's men: the same hits, three numbers instead of thirty. state: up, hurt (limps, runs for cover, calls), down (alive, bleeding, calling), dead
// A round into a man who has not noticed you counts 1.6 for the first one, and he has no breath to call for 12 s; anybody else calls after 5.
export function createGuardBody({ tough = 45, plates = 0, helmet = 0, rand = Math.random } = {}) {
  const G = { left: tough, state: 'up', leak: 0, timer: 0, limp: 0, armed: true, plates, helmet, zones: {}, t: 0, sneak: -99, callT: 1e9, call: false, held: false, tied: false }, fall = (first, secs) => { if (G.state === 'dead') return; G.state = 'down'; G.timer = secs; if (G.callT > 1e8) G.callT = first; };
  const lose = (b, zone, m, dead) => { G.left -= b; if (m) { G.leak = Math.max(G.leak, m[1]); const p = partOf(zone); if (p === 'leg') G.limp = 1; if (p === 'arm' && (m[1] > 2 || m[2])) G.armed = false; if (p === 'leg' && m[2]) G.left = Math.min(G.left, 0); } if (G.left <= 0) { if (G.state === 'down' || dead) G.state = 'dead'; else fall(G.t - G.sneak < 4 ? 12 : 5, lerp(180, 90, clamp(LEAK[G.leak] / .3))); } else if (G.leak > 1) { G.state = 'hurt'; G.held = false; } return G; };
  const api = { G, get alive() { return G.state !== 'dead'; }, get down() { return G.state === 'down'; }, get hurt() { return G.state === 'hurt'; }, get calling() { return G.state === 'down' && G.callT < 1e8; },
    // unaware: he had not noticed you when it hit him
    hit({ cls = 'rifle', zone, edge = rand(), k = 1, unaware = false }) {
      if (G.state === 'dead') return G; if (!ZONES.includes(zone)) zone = 'chest'; if (FIRE[cls]) return lose(9 * k, zone, null, false); cls = classOf(cls); const C = CLASS[cls], p = partOf(zone), first = unaware && G.sneak < 0; if (first) G.sneak = G.t; const b = C.blow[KIDX[p]] * C.guard * k ** .7 * (first ? 1.6 : 1);
      if (p === 'chest' && G.plates > 0 && C.hard <= 3 && edge < .85) { G.plates -= C.hard === 3 ? 2 : 1; return lose(b * .3, zone, null, false); } if (p === 'head' && G.helmet > 0 && C.hard <= 2) { G.helmet--; return lose(16, zone, null, false); } if (edge > GRAZE) return lose(b * .3, zone, null, false);
      G.zones[zone] = 1; if (p === 'head' && !C.bruise || b > 500) { G.state = 'dead'; return G; } return lose(b, zone, isLimb(zone) ? C.limb.find(q => edge / GRAZE <= q[0]) || C.limb.at(-1) : [0, C.body, 0], !isLimb(zone) && edge < .5); },
    // the rules language, the same words as for you: amounts 0..1
    wound(zone, kind = 'through', n = .3) { return lose(45 * clamp(+n || 0, 0, 1.5), ZONES.includes(zone) ? zone : 'chest', [0, { graze: 1, through: 3, cut: 2, lodged: 2 }[kind] || 0, kind === 'fracture' ? 1 : 0], false); },
    // d: distance over the radius that kills in the open
    blast(d) { if (d < 1) { G.state = 'dead'; return G; } return d < 4.5 ? lose(d < 1.6 ? 50 : d < 2.6 ? 24 : 6, 'chest', null, false) : G; },
    // calls: G.call is true in the step in which he calls out. Every 6 to 10 s, for 45 s at most.
    step(dt) { G.t += dt; G.call = false; if (G.state === 'down') { if (!G.tied && !G.held && (G.callT -= dt) <= 0) { G.called = (G.called || 0) + 1; G.call = true; G.callT = G.called > 5 ? 1e9 : 6 + 4 * rand(); } if (!G.held && (G.timer -= dt) <= 0) G.state = 'dead'; } else if (G.state === 'hurt' && !G.held) { G.left -= LEAK[G.leak] * .45 * dt; if (G.left <= 0) fall(5, 90); } return G; },
    // a hand over his mouth and his radio out: he will not call again. Dressing him keeps him alive, tying him keeps him there.
    quiet() { G.callT = 1e9; G.called = 9; return G; }, tie() { G.tied = true; return api.quiet(); },
    treat() { G.held = true; G.leak = 0; if (G.state === 'hurt') G.left = Math.max(G.left, 20); return true; } };
  return api;
}
