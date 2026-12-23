// Where the living meet MATTER. A guard, a robot, a drone, the farm's old dog: each is taken in as an actor, with what one may call it, what it weighs, what a
// blow does to it, what it feels, and which of its numbers a wish may read, write and bend. matter/actors.js asks here; nothing about people is written there.
//   live   fields that belong to the body itself: read and written in the brain, never in a copy (matter/lang.js and rules.js go through them)
//   struck something of matter hit it: a log, a crate, a door off its hinges
// Nothing in here decides anything. What a man makes of it stands in nerve.js, doubt.js and sense.js.
import { clamp } from './util.js';
import { harm, zoneAt, jolt } from './harm.js';

// What the machines weigh and how high they stand (kg, m).
export const BUILD = { humanoid: [62, 1.75], dog: [38, .7], mule: [240, 1.35], sentry: [410, 2.1], hunter: [2.1, .2], fibre: [3.4, .25], uav: [9, .4], camera: [2, .25], trailcam: [1, .2], operator: [78, 1.78] };
// What people call them. A wish says #dog, #drone or #turret, not the name of a class.
export const CALLED = {  /* TRIAL: the yard's stand-ins are made from these two as well (matter/dummies.js) */ dog: ['hound'], humanoid: ['walker'], mule: ['carrier'], sentry: ['turret', 'gun'], hunter: ['copter'], fibre: ['copter'], uav: ['bird', 'plane'], camera: ['eye'], trailcam: ['camera', 'eye'], officer: ['guard', 'boss'], tech: ['guard'] };
export const TAGS = [...new Set([...Object.keys(BUILD), ...Object.keys(CALLED), ...Object.values(CALLED).flat(), 'captain', 'guard', 'tech'])];
const FEAR = 1.6;          // the brain counts fear to 1.6 (nerve.js), a wish from 0 to 1
export const isMachine = u => !!u.K?.machine || /drone|quad|dog|robot|wheel/.test(u.kind);

const DRIVER = { loop: 'loop', warden: 'warden', ridden: 'person', yours: 'you', mine: 'loop', lost: 'none' };          // RIDERS: who has the machine in hand

const RADIO = [{ id: 'radio', name: 'Radio', tags: ['radio', 'electronics', 'gadget'] }], ARMED = [...RADIO, { id: 'm4', name: 'Carbine', tags: ['weapon', 'gun', 'kind_gun', 'metal', 'm4'] }], NOTHING = [];          // MENDER
export function living(M, B, u) {
  const K = u.K || {}, mach = isMachine(u), kind = mach ? K.fixed ? 'camera' : K.fly || /drone|quad|hunter|fibre|uav/.test(u.kind) ? 'drone' : 'robot' : u.kind === 'officer' || u.kind === 'operator' ? u.kind : 'guard', [kg, tall] = BUILD[u.kind] || (kind === 'drone' ? [3, .25] : kind === 'camera' ? [2, .25] : mach ? [40, .8] : [82, 1.78]), I = () => B.B || {}, net = () => u.alive !== false && !(u.jammed > 0) && !u.lost && B.relay !== false;
  const mine = (k, scale = 1, lo = 0, hi = 1) => ({ get: () => clamp((u[k] || 0) / scale, lo, hi), set: v => { u[k] = clamp(+v || 0, lo, hi) * scale; } });
  let hitAt = -9; const S = {}, me = {
    kind, id: u.kind || kind, name: u.name || (mach ? 'machine' : 'guard'), ref: u, mass: K.mass || K.kg || kg, radius: mach ? Math.min(K.r || .4, tall * .55 + .1) : .32, height: tall,
    tags: [...(mach ? ['machine', 'electronics', 'metal'] : ['person', 'soft', 'warmblooded', ...(u.op || K.person ? ['radio'] : [])]), ...(u.kind ? [u.kind] : []), ...(CALLED[u.kind] || [])],
    away: () => u.left || !!M.ctx.brain && M.ctx.brain !== B,          // gone home, or of an evening that is over
    pos: o => { o.x = u.x; o.y = u.y; o.z = u.z; return o; }, vel: o => { o.x = u.vx || u.out?.vx || u.out?.moveX || 0; o.y = 0; o.z = u.vz || u.out?.vz || u.out?.moveZ || 0; return o; }, yaw: () => u.yaw || 0,
    // MENDER: what he has on him, for has(it, '#radio') and it.rf: until now every guard was a man without a radio and without a gun
    gear: () => mach || !(K.person || u.op) ? NOTHING : K.gun && !u.gunDown && !u.op ? ARMED : RADIO,
    live: {
      hp: { get: () => clamp((u.hp ?? 1) / (u.maxHp || (u.hp > 1 ? 100 : 1))) }, trust: mine('trust'), tired: mine('tired'),
      ...(mach ? { on: { get: () => u.alive !== false && u.on !== false && (u.robot?.power ?? 1) > 0, set: v => me.power(!!v) } } : { fear: mine('fear', FEAR), radio: { get: net } }),
    },
    hit(e) {
      const d = harm(u, e); if (d < 2) return; hitAt = M.clock || 0; const R = u.robot; if (R?.damage && !R.gone) { const x = e.kind === 'blast' ? e.dir : null, v = (e.impulse || 0) / (R.actor?.mass || this.mass); R.damage(e.point && e.kind !== 'heat' && e.kind !== 'blast' && R.nearestPart ? R.nearestPart(e.point) : 'body', Math.min(400, d), { point: e.point, dir: e.dir }); if (x) R.push?.(x.x * v, x.z * v, v); }
      if (!u.alive) return; const part = e.zone === 'head' ? 'head' : /^(arm|leg)/.test(e.zone || '') ? 'limb' : 'chest', shot = e.kind === 'bullet' || e.kind === 'blast'; B.hit?.(u, { damage: d, dir: e.dir, part, blast: e.kind === 'blast', bit: !!e.fragment, by: e.by, what: shot ? undefined : e.what || (e.kind === 'heat' ? 'fire' : 'something'), thing: e.thing });
    },
    // A thing of matter against this body (matter/feel.js says how hard, where, and whose thing it is). Pressed or brushed: that is no blow.
    struck(e) { if (e.energy < 12 || e.speed < 12 && e.thing?.farm && e.thing.parts.some(p => p.doorOf || p.tags?.has('leaf'))) return;          /* their own gate and doors push, they do not strike */ const by = e.by !== undefined ? e.by : e.thing?.isActor ? e.thing : e.thing?.by ?? null; this.hit({ ...e, kind: 'blunt', zone: e.zone || (e.point ? zoneAt((e.point.y - u.y) / tall) : 'chest'), by, what: e.what || e.thing?.name || 'something heavy' }); if (!e.kind) { const v = jolt(e, this.mass) * this.mass; if (e.dir) this.push({ x: e.dir.x * v, y: 0, z: e.dir.z * v }); } },
    // A shove: he goes with it, two or three steps. A hard one is a blow as well, if it did not come with one.
    push(i) { const l = Math.hypot(i.x, i.y || 0, i.z), k = 1 / this.mass; u.shove?.(i); if (u.robot) { if (!u.shove) u.robot.push?.(i.x, i.z, Math.hypot(i.x, i.z) * k); } else if (u.alive && !K.fixed && !K.fly) { const f = u.flung ||= { x: 0, z: 0 }; f.x = clamp(f.x + i.x * k, -7, 7); f.z = clamp(f.z + i.z * k, -7, 7); } if (!mach && l > 160 && (M.clock || 0) - hitAt > .15) this.hit({ kind: 'blunt', energy: 60, dir: i, by: i.by, what: 'a push' }); },
    heat(dT) { if (dT > 25 && u.alive) this.hit({ kind: 'heat', energy: dT * 12 }); },
    // ---- what is done to a body with care, or without
    treat(tag) { if (mach) { if (/tool|weld|repair/.test(tag)) u.hp = Math.min(u.maxHp || u.hp, u.hp + (u.maxHp || 100) * .3); return true; } if (u.out_ !== 'down' || !/bandage|tourniquet/.test(tag)) return true; I().nerve?.treated(u); return true; },
    wound(zone, k, n, by) { if (mach) return false; this.hit({ kind: k === 'burn' ? 'heat' : k === 'cut' ? 'cut' : 'blunt', energy: n * (k === 'burn' ? 1200 : 480), dir: null, zone, by, what: k }); },
    dose(k, n, secs) { if (mach) return false; I().nerve?.dose?.(u, k, n, secs); return true; }, warm(dT) { if (dT > 25) this.heat(dT); else if (!mach) I().nerve?.dose?.(u, 'warmth', dT / 10, 300); }, feed(n) { if (!mach) { u.tired = clamp((u.tired || 0) - n * .3); u.trust = clamp((u.trust || 0) + n * .12); } },
    say(order, d) { u.order = { order, ...d, t: M.clock }; M.guards?.(u, order, d); },
    power(on) { if (!u.alive) return; if (!mach) { u.jammed = on ? 0 : 1e9; return; }          /* the only switch a man has is that of his radio */ if (on) { u.on = true; u.why = null; if (u.tele) I().tele?.repaired?.(u); } else B.stop?.(u, 'switched off'); }, hack(s) { M.hooks?.hack?.(this, s); },
    move(q) { u.x = q.x; u.z = q.z; u.y0 = undefined; if (Number.isFinite(q.y) && !K.fly) u.y = q.y; u.path = u.goal = null; u.moved = true; u.lift = u.deck = null; if (u.job) u.job = null; }, vanish() { const L = B.units, i = L?.indexOf(u) ?? -1; if (i >= 0) L.splice(i, 1); u.alive = false; u.left = true; if (u.person) { u.person.root.visible = false; u.person.unit = null; } },
    write(f, v) { if (f === 'side' && u.tele) I().machines?.own(u, v === 'mine' || v === 'you'); if (f === 'fear' && u.op) I().machines?.tele?.scare(u.op, v * 60); },          // RIDERS: a machine that is yours; a rider who is afraid
    get state() {          // one object, filled again each time it is asked for: seventy bodies are asked sixty times a second
      const up = u.alive !== false; S.alive = up || !!u.asleep; S.hp = me.live.hp.get(); S.alert = u.alert ?? u.state; S.kind = u.kind; S.asleep = !!u.asleep; S.down = !up || !!u.asleep || u.out_ === 'down'; S.hurt = !!u.out_; S.tied = !!u.tied; S.surrendered = !!u.surrendered; S.inside = !!u.inside; S.seated = !!u.seated; S.sees = !!u.sees; S.order = u.job?.ordered ? u.order?.order || '' : ''; S.rf = !net() || u.on === false ? 0 : mach ? u.tele && u.tele.via !== 'fibre' ? 3 : 1 : K.person || u.op ? .5 : 0;          // (a radio that listens gives off a little, a picture a lot)
      if (mach) { S.on = up && u.on !== false && (u.robot?.power ?? 1) > 0; S.battery = u.tele?.batt ?? u.robot?.power ?? 1; if (u.tele) S.driver = DRIVER[u.tele.mode]; S.link = u.robot?.link ?? (u.lost ? 'lost' : u.tele?.mode === 'ridden' ? 'ridden' : 'warden'); } else S.on = up && !u.asleep; return S;
    }, set state(v) { },
  }; return me;
}

// The farm's own dog. He lies under the porch and has never been seen, but he hears, smells, eats and makes up his mind (hound.js).
export function captain(M, B) {
  const H = B.hound, me = H.me; return {
    kind: 'animal', id: 'dog', name: me.name, ref: me, mass: 31, radius: .3, height: .6, side: 'warden', tags: ['dog', 'hound', 'soft', 'warmblooded', 'captain'], away: () => !!M.ctx.brain && M.ctx.brain !== B,
    pos: o => { const p = H.at; o.x = p?.x ?? 0; o.y = p?.y ?? 0; o.z = p?.z ?? 0; return o; }, live: { trust: { get: () => H.trust, set: v => H.befriend(v) }, fear: { get: () => H.fear, set: v => H.scare(v) }, tired: mineOf(me, 'tired'), hp: { get: () => 1 } },
    hit(e) { if (harm(null, e) > 2) H.scare(1); }, push() { }, heat(dT) { if (dT > 15) H.scare(1); }, feed(n) { H.feed(n); }, dose(k, n) { if (k === 'sleep' || k === 'calm') H.calm(n * 900); }, warm() { }, treat() { return true; }, wound() { H.scare(1); }, say(order, d) { H.order(order, d); }, read: k => ({ asleep: H.mood === 'sleeps' })[k],
    get state() { return { alive: true, hp: 1, mood: H.mood, asleep: H.mood === 'sleeps', down: false, on: true, trust: H.trust }; }, set state(v) { },
  };
}
const mineOf = (o, k) => ({ get: () => clamp(o[k] || 0), set: v => { o[k] = clamp(+v || 0); } });
