// Whoever can be called into the running game by name: people of the farm, machines, cars. In the trial yard stand-ins do it (dummies.js).
//   M.comers.ids()                      what can come at this moment (docs and the check offer exactly these)
//   M.comers.call(id, {x, z}, yaw)      -> the actor, or null with a word to the player
//   .clear() .pack() .load(list)        with the world
import { V, clamp } from './math.js';
import { LISTS } from './words.js';
const PEOPLE = { guard: 'guard', dummy_guard: 'guard', officer: 'officer' }, BOTS = { robot: 'biped', dummy_robot: 'biped', hound: 'hound', dog: 'hound', drone: 'hunter' }, MOST = { people: 8, bots: 6, cars: 4 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), n2 = x => Math.round(x * 100) / 100;

export function createComers(M) {
  const { ctx } = M, men = [], bots = [], cars = [], garage = [], S = [], T = V(); let n = 0;
  const C = { men, bots, cars, berth: (p, box) => berth(p, box) };
  C.ids = () => [...(ctx.brain?.addUnit && ctx.mission?.person ? ['guard', 'officer'] : []), ...(ctx.robots?.make ? ['robot', 'hound', 'dog', 'drone'] : []), ...['van', 'pickup', 'suv', 'tractor', 'atv'].filter(k => ctx.vehicles?.TYPES?.[k])];
  // A spot near p where something that wide can stand.
  const spot = (p, r) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = i ? 1 + r * .5 + i * .45 : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; S.length = 0; M.solids(x, z, r + .3, S); if (S.some(o => !o.soft && (o.x - x) ** 2 + (o.z - z) ** 2 < (r + (o.r || .3)) ** 2) || (ctx.terrain?.water?.(x, z)?.depth || 0) > .2) continue; if (r > 1 && Math.abs(M.height(x + 2, z) - M.height(x - 2, z)) + Math.abs(M.height(x, z + 2) - M.height(x, z - 2)) > 2) continue; const P = ctx.player?.pos; if (r > 1 && P && (P.x - x) ** 2 + (P.z - z) ** 2 < (r + .6) ** 2) continue; return { x, z }; } return null; };
  // Where a car is left: the flattest free ground within 25 m, on a road or a yard if there is one near, nose the way the player drives out. More than 6 degrees is no place to leave a car: the handbrake holds two wheels, and leaves are slippery.
  const STEEP = Math.tan(6 * Math.PI / 180), wayOut = (x, z) => { const van = ctx.mission?.van, c = ctx.site?.gate, v = van?.pos && van.root?.visible !== false && Math.hypot(van.pos.x - x, van.pos.z - z) > 30 ? { x: van.pos.x - x, z: van.pos.z - z } : Number.isFinite(c?.x) ? { x: x - c.x, z: z - c.z } : { x: 0, z: -1 }; return v; };
  function berth(p, box) {
    const R = ctx.terrain, B = box || { x: .95, z0: -2.4, z1: 2.4 }, H = (x, z) => M.height(x, z), P = ctx.player?.pos, long = Math.max(B.z1, -B.z0), all = []; const tilt = (x, z, yaw, o) => { const s = Math.sin(yaw), c = Math.cos(yaw), L = long * .62, W = B.x * .9, h = (u, w) => H(x + u * c + w * s, z - u * s + w * c), a = h(-W, -L), b = h(W, -L), d = h(-W, L), e = h(W, L), m = H(x, z); o.along = Math.abs(d + e - a - b) / (4 * L); o.across = Math.abs(b + e - a - d) / (4 * W); o.rough = Math.max(Math.abs(a + e - b - d) / 2, Math.abs((a + b + d + e) / 4 - m)); return o; };
    for (let i = 0; i < 118; i++) {
      const a = i * 2.4, d = i ? 2.3 * Math.sqrt(i) : 0, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, gx = (H(x + 2, z) - H(x - 2, z)) / 4, gz = (H(x, z + 2) - H(x, z - 2)) / 4, g = Math.hypot(gx, gz); if (g > STEEP * 1.15 || (R?.water?.(x, z)?.depth || 0) > .05) continue; const road = R?.road && R.roadDist?.(x, z) < 1.6, yard = !road && /yard|gravel|concrete|asphalt|road/.test(R?.surface?.(x, z) || ''), w = wayOut(x, z); let yaw = Math.atan2(-w.x, -w.z), on = [0, .4, -.4, .8, -.8, 1.4, -1.4, 2.2, -2.2, Math.PI];
      if (road) { const q = [0, 0], f = (u, v) => R.road(u, v, q)[0], u = f(x + 1, z) - f(x - 1, z), v = f(x, z + 1) - f(x, z - 1); if (Math.hypot(u, v) > .2) { const k = -v * w.x + u * w.z < 0 ? -1 : 1; yaw = Math.atan2(v * k, -u * k); on = [0]; } }
      all.push({ x, z, yaw, on, k: g / STEEP * 6 + d * .12 - (road ? 4 : yard ? 2.5 : 0) });
    }
    all.sort((a, b) => a.k - b.k); const o = {}; for (const q of all) { S.length = 0; M.solids(q.x, q.z, Math.hypot(B.x, long) + .4, S); for (const t of q.on) { const yaw = q.yaw + t; tilt(q.x, q.z, yaw, o); if (o.along > STEEP || o.across > STEEP || o.rough > .16) continue; const s = Math.sin(yaw), c = Math.cos(yaw), hits = (x, z, r) => { const X = x - q.x, Z = z - q.z, u = X * c - Z * s, w = X * s + Z * c; return Math.abs(u) < B.x + r && w > B.z0 - r && w < B.z1 + r; }; if (S.some(k => !k.soft && hits(k.x, k.z, (k.r || .3) + .2)) || P && hits(P.x, P.z, .6)) continue; let near = false; for (const a of M.actors.actors) { if (a.gone || a.kind === 'tree' || a.kind === 'gun' || a.kind === 'camera' || a.kind === 'player') continue; a.pos(T); if (Math.abs(T.x - q.x) < 9 && Math.abs(T.z - q.z) < 9 && hits(T.x, T.z, a.kind === 'vehicle' ? 1.6 : .5)) { near = true; break; } } if (near) continue; return { x: q.x, z: q.z, yaw: wrap(yaw), slope: Math.atan(Math.hypot(o.along, o.across)) * 180 / Math.PI }; } }
    return null;
  }

  function person(id, p, yaw, o = {}) {
    const B = ctx.brain, P = ctx.mission?.person, q = o.exact ? p : spot(p, .4); if (!B?.addUnit || !P || !q) return null; const had = o.uid && B.units.find(u => u.id === o.uid), u = had || B.addUnit({ id: o.uid || 'came' + ++n + '_' + (M.clock * 10 | 0), kind: PEOPLE[id], x: q.x, z: q.z, yaw, post: { x: q.x, z: q.z, yaw } });
    if (!u.person) P(u); if (!u.person) { const i = B.units.indexOf(u); if (i >= 0) B.units.splice(i, 1); return null; } if (o.hp) u.hp = o.hp; M.actors.sync(); const a = M.actors.of(u); if (!a) return null;
    a.came = id; a.vanish = () => { const i = B.units.indexOf(u); if (i >= 0) B.units.splice(i, 1); if (u.person) { u.person.root.visible = false; u.person.unit = null; u.person = null; } u.alive = false; u.gone = true; M.actors.drop(a); out(men, a); }; men.push(a); return a;
  }

  // A machine that is nobody's in the brain: it stands where it was put and does what it is told.
  function bot(id, p, yaw, o = {}) {
    const type = BOTS[id], RB = ctx.robots, q = o.exact ? p : spot(p, .4); if (!RB?.make || !q) return null; const R = RB.make(type, { x: q.x, z: q.z, y: M.height(q.x, q.z), yaw, id, name: id === 'dog' || id === 'hound' ? 'the dog' : id === 'drone' ? 'the flyer' : 'the robot' }), a = R.join?.(M); if (!a) { R.dispose?.(); return null; } if (id === 'dog') a.tags.add('dog');
    const fly = type === 'hunter', W = { x: q.x, z: q.z, path: null, pathAt: 0, pathOk: false, walker: 0 }, J = a.job = { k: o.job || (fly ? 'stay' : 'stay'), at: o.at || { x: q.x, z: q.z }, who: null }; let t = Math.random() * .3, goal = null, asked = null, bite = 0;
    R.onSay = (k, d = {}) => { if (!LISTS.order.includes(k)) return;   /* 'believe', 'pinned', 'loose' are no jobs */ J.k = k; J.who = d.who || null; if (d.at) J.at = { x: d.at.x, z: d.at.z }; J.run = !!d.run; if (k === 'sit') R.drive.stance = 'sit'; else if (R.drive.stance === 'sit') R.drive.stance = 'stand'; R.link = k === 'sleep' ? 'lost' : 'idle'; };
    const whom = () => { const w = J.who || M.actors.player; return w?.pos ? (typeof w.pos === 'function' ? w.pos(T) : w.pos) : w; };
    a.think = dt => {
      const D = R.drive, L = R.pos; W.x = L.x; W.z = L.z; if (R.dead || R.link === 'lost') { D.speed = D.turn = 0; return; }
      if ((t -= dt) <= 0) {
        t = .25; const w = J.k === 'follow' || J.k === 'attack' || J.k === 'flee' ? whom() : null; let stop = .6; goal = null;
        if (J.k === 'flee' && w) { const d = Math.hypot(L.x - w.x, L.z - w.z) || 1; if (d < 45) goal = { x: L.x + (L.x - w.x) / d * 14, z: L.z + (L.z - w.z) / d * 14 }; } else if (w) { goal = { x: w.x, z: w.z }; stop = J.k === 'attack' ? .9 : fly ? 5 : 2.4; } else if ((J.k === 'go' || J.k === 'look' || J.k === 'stay') && J.at) goal = J.at;
        const d = goal ? Math.hypot(goal.x - L.x, goal.z - L.z) : 0; J.far = d; if (goal && d < stop + (J.near ? .9 : 0)) { J.near = true; goal = null; W.path = null; asked = null; } else J.near = false;
        const nav = ctx.nav; if (goal && !fly && nav?.request) { if (d < 14 && nav.free?.(L.x, L.z, goal.x, goal.z, 0)) { W.path = null; asked = null; } else if (!asked || Math.hypot(asked.x - goal.x, asked.z - goal.z) > Math.max(1.5, d * .15)) { asked = { ...goal }; nav.request(W, goal.x, goal.z, 0, 2); } }
      }
      let g = goal; if (g && W.path) { if (W.way?.more && W.path.length - W.pathAt < 5) ctx.nav.extend?.(W); while (W.pathAt < W.path.length - 1 && Math.hypot(W.path[W.pathAt].x - L.x, W.path[W.pathAt].z - L.z) < .7) W.pathAt++; g = W.path[W.pathAt] || g; }
      if (fly) D.fly = J.k === 'stay' || J.k === 'free' || J.k === 'sit' ? 0 : 5; if (!g) { D.speed = 0; const w = J.k === 'follow' && whom(); D.turn = w ? clamp(wrap(Math.atan2(-(w.x - L.x), -(w.z - L.z)) - R.yaw) * 2, -1.2, 1.2) : 0; }
      else { const e = wrap(Math.atan2(-(g.x - L.x), -(g.z - L.z)) - R.yaw); D.turn = clamp(e * 4, -2.4, 2.4); D.speed = Math.abs(e) > 1.1 ? 0 : J.far > 9 || J.run || J.k === 'flee' || J.k === 'attack' ? (fly ? 9 : 3.6) : J.far > 4 ? 2.2 : 1.3; }
      if (J.k === 'attack' && J.near && (bite -= dt) <= 0) { bite = 2.2; const v = J.who?.isActor ? J.who : M.actors.of(J.who); if (v && v.state?.alive !== false) { const p = v.pos(V()), dx = p.x - L.x, dz = p.z - L.z, l = Math.hypot(dx, dz) || 1; v.hit?.({ kind: 'blunt', energy: 260, zone: 'legR', dir: V(dx / l, 0, dz / l), point: V(p.x, p.y + .5, p.z), by: a }); v.push?.(V(dx / l * 190, 0, dz / l * 190)); } }
    };
    a.came = id; a.vanish = () => { M.actors.drop(a); R.dispose?.(); out(bots, a); }; bots.push(a); return a;
  }

  // A car. Those that were sent away again wait out of sight and are used first: making one costs a tenth of a second.
  function car(id, p, yaw, o = {}) {
    const V0 = ctx.vehicles, q = o.exact ? p : berth(p, V0?.TYPES?.[id]?.box); if (!V0?.make || !q) return null; const i = garage.findIndex(v => v.came === id); let v = i >= 0 ? garage.splice(i, 1)[0] : null; if (!v) { v = V0.make(id); v.came = id; ctx.mission?.shadeOne?.(v.root); }
    v.place(q.x, q.z, q.yaw ?? yaw); v.root.visible = true; if (o.car && v.restore) v.restore({ ...o.car, seen: 1 }); else if (o.health !== undefined) { v.health = o.health; if (!(o.health > 0)) v.dead = true; } const K = v.K, x = K.box; let a = M.actors.of(v); a ||= M.actors.adapt({ kind: 'vehicle', id, name: K.name || id, ref: v, mass: K.mass, radius: Math.max(x.x, (x.z1 - x.z0) / 2), height: x.top, box: x, tags: ['metal', 'heavy', 'machine', 'container', id], pos: o => { o.x = v.pos.x; o.y = v.pos.y; o.z = v.pos.z; return o; }, vel: o => { const u = v.vel; o.x = u?.x || 0; o.y = u?.y || 0; o.z = u?.z || 0; return o; }, yaw: () => v.yaw || 0, hit() { }, push() { }, heat() { }, say() { } });       // its own solver takes this over with the next step (vehicles/matter.js)
    a.came = id; a.vanish = () => { v.root.visible = false; v.place(-930, 380 + garage.length * 12, 0); garage.push(v); a.fitted = []; out(cars, a); }; cars.push(a); return a;
  }
  const out = (l, a) => { const i = l.indexOf(a); if (i >= 0) l.splice(i, 1); }, live = l => l.filter(a => !a.gone && a.state?.alive !== false).length;

  const driven = a => !!a.ref?.driver && a.ref.driver === ctx.player;                        // he sits in it: it stays
  C.call = (id, p, yaw = 0, o = {}) => {
    const [make, list, most, word] = PEOPLE[id] ? [person, men, MOST.people, 'Nobody else will come.'] : BOTS[id] ? [bot, bots, MOST.bots, 'There are no more machines than that.'] : ctx.vehicles?.TYPES?.[id] ? [car, cars, MOST.cars, 'There is no other car.'] : []; if (!make) return null;
    if (live(list) >= most) { M.tell?.(word); return null; } const a = make(id, p, yaw, o); if (!a) { M.tell?.(make === car ? 'No car comes: there is no level, free place for one near here.' : word); return null; } return a;
  };
  C.known = id => !!(PEOPLE[id] || BOTS[id] || ctx.vehicles?.TYPES?.[id]);
  C.clear = () => { for (const l of [men, bots, cars]) for (const a of [...l]) if (!driven(a)) a.vanish(); };
  // The mission keeps the men and the cars of its own list; what was called keeps its name, so that nobody comes twice.
  const row = a => { const p = a.pos(V()); return { id: a.came, x: n2(p.x), z: n2(p.z), yaw: n2(a.yaw()), mod: a.mod || undefined, side: a.memo?.side, uid: a.ref?.id && PEOPLE[a.came] ? a.ref.id : undefined, hp: PEOPLE[a.came] ? a.ref.hp : undefined, health: cars.includes(a) ? a.ref.health : undefined, car: cars.includes(a) && a.ref.save && a.ref.restore ? a.ref.save() : undefined, job: a.job?.k, at: a.job?.at, trust: +M.lang.get(a, 'trust') || undefined }; };
  C.pack = () => [...men, ...bots, ...cars].filter(a => !a.gone && (a.state?.alive !== false || cars.includes(a))).map(row);          // a wreck that was called comes back as a wreck
  C.load = l => { for (const e of l || []) { if (cars.some(a => a.came === e.id && driven(a))) continue; const a = C.call(e.id, e, e.yaw, { ...e, exact: true }); if (!a) continue; a.mod = e.mod || null; if (e.side) a.memo.side = e.side; if (e.trust) M.rules.write(a, 'trust', e.trust); } };
  return C;
}
