// The brain's window on the game. Everything it asks for may be missing or late; the tests give a small stand-in instead.
import { clamp, lerp } from './util.js'; import { wpos, wquat, halfY } from '../matter/things.js'; import { V, Q, qrot } from '../matter/math.js';

// What of matter stands in a walker's way, as rows of small circles: the same shape as matter.solids, but the farm's own houses are left out before
// anything is reckoned (the plan knows them as boxes with doors). With them it is 5,000 circles and 10 ms for every board that breaks.
const A = V(), C = V(), E = V(), q_ = Q(), AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
function loose(M, x, z, r, out) {
  const T = M.things; if (!T?.statics?.list || !T.bodies?.list) { const k = out.length; M.solids?.(x, z, r, out); let j = k; for (let i = k; i < out.length; i++) { const f = out[i].thing?.farm; if (!f || f.yard) out[j++] = out[i]; } out.length = j; return out; }
  const g = M.lidAt ? M.lidAt(x, z, M.height(x, z)) : M.height(x, z), R = r + .8; const near_ = [], add_ = b => { near_.push(b); }; T.statics.about ? (T.statics.about(x, z, R, add_), T.bodies.about(x, z, R, add_)) : near_.push(...T.statics.list(), ...T.bodies.list()); /* SPEED: only the cells about here */ for (const b of near_) {
    const dx = b.c.x - x, dz = b.c.z - z, m = b.rad + R; if (dx * dx + dz * dz > m * m || !b.fixed && (b.awake || b.mass < 40)) continue; const t = b.parts[0]?.thing; if (!t || t.held || t.farm && !t.farm.yard) continue;
    for (const p of b.parts) {
      if (!p.body) continue; wpos(p, A); const s = p.size, big = (s[0] + s[1] + s[2]) / 2 + R, ex = A.x - x, ez = A.z - z; if (ex > big || ex < -big || ez > big || ez < -big) continue; wquat(p, q_); const h = halfY(q_, s); if (A.y + h < g + .35 || A.y - h > g + 1.7) continue;
      let a = 0, L_ = -1; for (let i = 0; i < 3; i++) { qrot(C, q_, AX[i]); const l = s[i] * Math.hypot(C.x, C.z); if (l > L_) { L_ = l; a = i; E.x = C.x; E.z = C.z; } } if (Math.hypot(ex, ez) > L_ / 2 + 1.2 + R) continue;
      const hl = Math.hypot(E.x, E.z) || 1, ux = E.x / hl, uz = E.z / hl, w = clamp(Math.min(s[(a + 1) % 3], s[(a + 2) % 3]) * .5 + .02, .05, .6), n = Math.max(1, Math.ceil(L_ / Math.max(.3, w * 2))), soft = p.mat.style === 'tear' || p.mat.id === 'leaf';
      for (let i = 0; i < n; i++) { const d = n > 1 ? -L_ / 2 + w + (L_ - 2 * w) * i / (n - 1) : 0; out.push({ x: A.x + ux * d, z: A.z + uz * d, r: w, top: A.y + h, soft, thing: t }); }
    }
  } return out;
}

export function makeWorld(ctx) {
  // WORLD: what he passes for (a jacket of theirs, a hide, a coat of leaves) and what he carries that shines: asked of matter, a few times a second.
  let gT = -1, gu = null, gl = 0; const about = () => { const M = ctx.matter, a = M?.actors?.player; if (!M?.lang?.guise || !a) return; if (Math.abs(M.clock - gT) < .25) return; gT = M.clock; gu = M.lang.guise(a); if (gu && (gu.looks === 'person' || gu.looks === 'vehicle')) gu = null; gl = M.glowOf?.(a) || 0; }, guise = () => (about(), gu), shines = () => (about(), gl);
  const T = ctx.terrain, S = () => ctx.site, F = () => ctx.forest, L = () => ctx.places, K = () => ctx.stones, V = {}, sum = (a, b) => 1 - (1 - a) * (1 - b), stairs = [];
  // Trees that were felled can come back with a radius below nothing (forest-ask.js marks them so): they are no longer there.
  const real = (out, from) => { for (let i = out.length; i-- > from;) if (out[i].r < 0) { out[i] = out[out.length - 1]; out.pop(); } };
  const w = {
    // WORLD: somebody uses a thing because he was told to: a door, a switch, a lamp. What it does with it is the thing's own business.
    use(q, u) { const M = ctx.matter, t = q?.isActor || q?.isThing ? q : M?.lang?.one?.(q, {}); if (!t) return; const a = M.actors.of(u); if (t.isThing) { const s = t.state || {}, L = t.parts?.find(p => p.doorOf)?.doorOf; if (L) ctx.site?.door?.(L.id, L.open > .5 ? 0 : 1, u); else if ('open' in s) M.rules.write(t, 'open', !s.open); else if ('on' in s) M.rules.write(t, 'on', !s.on); M.emit(t, 'use', a, {}); } else t.say?.('use', { who: u }); },
    pits(x, z, s) { const M = ctx.matter, L = M?.holes; return L?.length && M.lids ? L.filter(h => h.y0 !== undefined && h.depth >= .8 && h.r >= .45 && h.x > x - 2 && h.z > z - 2 && h.x < x + s + 2 && h.z < z + s + 2 && !M.lids.includes(h) && h.y0 - T.height(h.x, h.z) > .8) : null; },
    game: true, height: (x, z) => { const h = T.height(x, z), M = ctx.matter; return M?.lids?.length ? M.lidAt(x, z, h) : h; } /* MENDER: a hole under branches looks like ground, and bears whoever is light enough (matter/pits.js) */, rand: ctx.rand || Math.random, now: () => ctx.state?.time ?? 0,
    surface: (x, z) => T.surface ? T.surface(x, z) : 'leaves', open: (x, z) => T.open ? T.open(x, z) : 0, roadDist: (x, z) => T.roadDist ? T.roadDist(x, z) : 99,
    depth: (x, z) => ctx.water?.depth?.(x, z) || 0, wet: (x, z) => ctx.water?.noise?.(x, z) || (T.wet?.(x, z) || 0) * .3, prints: (x, z) => { const s = T.surface?.(x, z); return s === 'mud' || s === 'sand' || s === 'snow' || (T.wet?.(x, z) || 0) > .5; },
    leaves: (x, z) => F()?.heat?.(x, z) ?? 1,          // PLAYTEST: the share of your warmth that gets up through the crowns (biome.js): next to nothing under hemlock, half under maples, all of it in a field
    biome: (x, z) => F()?.biome?.(x, z), hour: () => ctx.clock?.hour, rate: () => ctx.clock?.rate, temp: () => ctx.weather?.now?.temp, rain: () => ctx.weather?.now?.rain, learns: () => ctx.kit?.machineLearns?.(), sun: () => ctx.gfx?.sunDir, cloud: () => ctx.weather?.now?.cloud, layers: () => ctx.mission?.layers, trailcams: () => (L()?.cams || []).map(q => q.yaw === undefined && q.near ? { ...q, yaw: Math.atan2(-((q.near.x ?? q.x) - q.x), -((q.near.z ?? q.z - 1) - q.z)) } : q), seats: () => S()?.farm?.seats, docks: () => S()?.farm?.docks, doors: () => S()?.doors, windows: () => S()?.windows,
    light: () => ctx.clock?.light ? ctx.clock.light() : .9, places: () => (L()?.list || []).filter(p => p.name),
    // 0 clear .. 1 blocked: walls and ground block, plants add up
    sight(ax, ay, az, bx, by, bz, heat) {          // heat: smoke hides nothing from a heat camera
      const s = S(); if (s?.sight && s.sight(ax, ay, az, bx, by, bz) >= 1) return 1;
      const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < .5) return 0;
      if (d > 14) { const n = Math.min(26, Math.ceil(d / 12)); for (let i = 1; i < n; i++) { const t = i / n; if (T.height(ax + dx * t, az + dz * t) > ay + dy * t + .05) return 1; } }
      let hid = 0; const f = F(), m = ctx.matter, k = K(); if (f?.sight) hid = clamp(f.sight(ax, ay, az, bx, by, bz)); if (hid < 1 && k?.sight && f?.sight !== k.sight && !k.joined) hid = Math.max(hid, clamp(k.sight(ax, ay, az, bx, by, bz))); if (hid < 1 && m?.sight) { let q = clamp(m.sight(ax, ay, az, bx, by, bz)); if (heat && q > 0 && m.fields?.clear && Math.abs(q - (1 - m.fields.clear(ax, ay, az, bx, by, bz))) < 1e-4) q = 0; hid = sum(hid, q); } return hid;
    },
    // Round solid things for feet and ways: trees, stones, machines that stand there.
    circles(x, z, r, out) { const n = out.length; F()?.solids?.(x, z, r, out); real(out, n); if (!K()?.joined) K()?.solids?.(x, z, r, out); if (ctx.matter?.things) loose(ctx.matter, x, z, r, out); else L()?.solids?.(x, z, r, out);          // the farm's houses are known as boxes with doors, not board by board. PLACES' solids are matter's, the farm's boards among them: with those every room was shut
      { const k = out.length; ctx.vehicles?.solids?.(x, z, r, out);          // a pickup is five metres long: as many circles as it takes, else machines and men walk through its bed
        for (let i = k, m = out.length; i < m; i++) { const o = out[i], n = Math.min(6, Math.ceil((o.hz || 0) / (o.hx || 1))); if (n < 2) continue; for (let j = 0; j < n; j++) { const s = o.hz * (2 * (j + .5) / n - 1), q = { x: o.x + s * Math.sin(o.yaw), z: o.z + s * Math.cos(o.yaw), r: o.hx * 1.05, top: o.top, kind: o.kind, vehicle: o.vehicle }; if (j) out.push(q); else out[i] = q; } } }
      return out; },
    boxes(x, z, r, out) { const b = S()?.boxes || S()?.plan?.boxes; if (b) for (const q of b) if (!q.gone && !q.dead && Math.hypot(q.x - x, q.z - z) < r + q.rad) out.push(q); return out; },          // dead: a wall that is no more, or a door leaf (doors open for those who walk)
    // Where one stands who is neither upstairs nor in a cellar. The earth under a house with a cellar is dug out, three to six metres deep: height() alone says a man in the kitchen is in the air.
    ground: (x, z) => { const h = w.height(x, z), f = w.floor?.(x, z) ?? -Infinity; return f > h ? f : h; },
    floor: (x, z, y) => { const a = S()?.floor?.(x, z, y) ?? -Infinity, b = L()?.floor?.(x, z, y) ?? -Infinity; return a > b ? a : b; },
    solids(x, z, r, out) { const n = out.length; F()?.solids?.(x, z, r, out); real(out, n); S()?.solids?.(x, z, r, out); return out; }, trees(x, z, r, out) { return w.circles(x, z, r, out); },
    blocked: (x, z, r, y) => S()?.blocked ? S().blocked(x, z, r, y) : false, rooms: () => S()?.rooms, stairs: () => S()?.stairs, push: (p, r, y, top) => S()?.push ? S().push(p, r, y, top) : false,
    cover(x, z, r) { const f = F(), s = S(), a = f?.cover ? f.cover(x, z, r) || [] : []; for (const q of [s?.cover, L()?.cover]) if (Array.isArray(q)) for (const c of q) if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) a.push(c); if (!K()?.joined && K()?.cover) a.push(...(K().cover(x, z, r) || [])); return a; },
    // The air: a direction and how strong, 0..1
    wind(o) { const q = ctx.state?.wind; if (!q) return; const l = Math.hypot(q.x, q.z) || 1; o.x = q.x / l; o.z = q.z / l; o.w = clamp((q.strength ?? .5) + (q.gust ?? 0) * .3); },
    // What drowns small sounds for somebody who stands here: 0 nothing .. .85
    mask(x, z) {
      let m = clamp(ctx.weather?.mask ?? 0, 0, .5), O = S()?.objectives?.generator || S()?.plan?.objectives?.generator, gen = ctx.mission?.layers?.power?.gen; if (O && (gen ? gen === 'running' : O.alive !== false)) { const d = Math.hypot(O.x - x, O.z - z); if (d < 70) m = sum(m, .5 * (d < 35 ? 1 : 1 - (d - 35) / 35)); }
      m = sum(m, clamp(ctx.water?.noise?.(x, z) || 0, 0, .7)); for (const v of ctx.vehicles?.list || []) if (v.running && !v.electric) { const p = v.pos || v, d = Math.hypot(p.x - x, p.z - z); if (d < 40) m = sum(m, .5 * (1 - d / 40)); }
      const b = ctx.brain?.bird; if (b?.alive) { const d = Math.hypot(b.x - x, b.z - z, (b.y - w.height(x, z)) * .5); if (d < 60) m = sum(m, .3 * (1 - d / 60)); } return Math.min(.85, m);
    },
    // What the player looks like to a watcher, beyond what the mission already says. Only the senses ever get this object.
    player(P) {
      const p = ctx.player, k = ctx.kit; if (!p) return P; P.yaw = p.yaw; P.lean = p.lean || 0; P.aim = p.aim || 0; P.pitch = p.pitch || 0; P.glass = (p.scoped || p.holding === 'binos') && !(k?.now?.w?.head?.shade ?? k?.now?.shade) ? 1 : 0; const n = k?.now; P.civ = n?.civ ?? P.civ ?? 0; P.scent = ctx.mission?.held ? 0 : k?.scent?.air ?? P.scent ?? 1; /* PLAYTEST: a prisoner smells of nothing new */ P.track = k?.scent?.track ?? 1; /* BODY: your build, for eyes and for whoever reads the ground */ { const y = n?.body; if (y) { const b = P.build ||= {}; b.tall = y.tall; b.wide = y.wide; b.deep = y.deep; b.size = y.size; b.kg = y.kg; b.shoe = y.shoe; b.side = y.side; b.jacket = y.jacket; b.load = k.kg ?? n.kg; b.press = (y.kg + b.load) / 95 / (y.foot * y.foot); b.stride = y.step; b.limp = ctx.body?.fx?.limp > .25 ? ctx.body.fx.limpSide : null; } } P.glow = Math.max(ctx.maker?.glow || 0, shines()); P.guise = guise(); P.foil = k?.S?.foil !== null && k?.S?.foil !== undefined; if (k?.seenAI) P.seenAI = k.seenAI(w.biome(P.x, P.z)?.id, P.speed || 0); P.lamp = !!(p.lamp?.on ?? p.lampOn ?? (typeof p.lamp === 'boolean' && p.lamp)); P.bleed = (ctx.body?.leak ?? ctx.body?.bleeding ?? 0) > 0 ? .1 : 0;
      if (p.presence) { const q = p.presence(V); if (q) { P.stance = q.stance ?? P.stance; P.eye = q.eye ?? P.eye; P.size = q.size; if (q.hidden) { const h = typeof q.hidden === 'object' ? q.hidden.k ?? .9 : .9; P.seen = Math.min(P.seen ?? 1, lerp(1, .04, h)); if (P.seenAI !== undefined) P.seenAI = Math.min(P.seenAI, lerp(1, .06, h)); P.hidden = h; } else P.hidden = 0; if (q.dead) P.alive = false; } } const bent = ctx.matter?.value ? ctx.matter.value('player', 'seen', 1) : 1; if (bent !== 1) { P.seen = Math.max(0, (P.seen ?? 1) * bent); if (P.seenAI !== undefined) P.seenAI = Math.max(0, P.seenAI * bent); } return P;
    },
    // His jam box: men near him cannot call in.
    muted: (u, P) => !!ctx.signal?.on?.has?.('jammer') && Math.hypot(u.x - P.x, u.z - P.z) < 40,
    // Straw men and the like: things that pass for a person from far enough. warm: something in it burns or glows.
    // something to eat that lies on the ground: for the farm's dog
    food(x, z, r) { const out = [], T = ctx.matter?.things?.things; for (const q of ctx.mission?.field?.baits || []) if (Math.hypot(q.x - x, q.z - z) < r) out.push({ id: `b${Math.round(q.x)},${Math.round(q.z)}`, much: .7 }); if (T) for (const t of T.values()) { if (t.gone || t.held || t.host || !(t.tags?.has?.('food') || t.bp?.tags?.includes?.('food'))) continue; const p = t.pos({ x: 0, y: 0, z: 0 }); if (Math.hypot(p.x - x, p.z - z) < r) out.push({ id: 't' + t.uid, much: .5 }); } return out; },
    cars: () => ctx.vehicles?.list,
    ear: () => (ctx.eyes || ctx.camera)?.position,          // where somebody could overhear a talk: only for what is worth saying, never for what anybody does
    bend: (u, stat) => ctx.matter?.value ? ctx.matter.value(u, stat, 1) : 1,          // what a wish has done to somebody's eyes and ears ('see', 'hear')
    figures() { const M = ctx.matter, out = []; if (!M?.things?.things) return out; for (const t of M.things.things.values()) { if (t.held || t.gone || t.bp?.signs?.looks !== 'person') continue; const p = t.pos({ x: 0, y: 0, z: 0 }); let warm = false; M.things.near({ x: p.x, y: p.y + .6, z: p.z }, 1.1, q => { if (q.temp > 45 || q.fire) warm = true; }); out.push({ id: t.uid, x: p.x, y: p.y, z: p.z, warm, beyond: t.bp.signs.beyond ?? 15 }); }
      // A dead or bound machine that somebody dressed up passes for a person too.
      for (const u of ctx.brain?.units || []) { if (!u.tele || u.alive && !u.tele.bound) continue; const a = M.actors?.of(u); if (a && M.lang?.looks(a) === 'person') out.push({ id: 'body' + u.id, x: u.x, y: u.y, z: u.z, warm: false, beyond: 15 }); } return out; },
    // MENDER: the car you came in, when it stands and you are not in it: how far off one sees that it is a car. t = when its engine last ran.
    vans() { const v = ctx.mission?.van, out = [], M = ctx.matter, P = ctx.player; if (!v?.pos || v.dead || v.driver || !P || P.vehicle === v || Math.abs(v.speed || 0) > .5 || ctx.mission.phase !== 'play') return out; const a = M?.actors?.of(v), as = a && M.lang?.looks(a), near = !as || !['bush', 'nothing', 'rock', 'tree', 'animal'].includes(as); if (v.running) v.ranAt = ctx.brain?.clock; out.push({ id: 'van', x: v.pos.x, y: v.pos.y + .5, z: v.pos.z, see: near ? 45 : 9, warm: v.ranAt }); return out; },
    // Put things right, or break them.
    door(d, open, by) { S()?.door?.(d, open, by); }, doorAt: (x, y, z, r) => S()?.farm && S().doorAt ? S().doorAt(x, y, z, r) : null, douse(x, z, r) { ctx.matter?.douse?.({ x, y: w.height(x, z) + .1, z }, r); },
    fires: () => ctx.matter?.fields?.blazes || ctx.matter?.F?.blazes || null,
    strike(u, x, z) { const m = ctx.matter; if (!m?.ray || !m?.hit) return false; const dx = x - u.x, dz = z - u.z, l = Math.hypot(dx, dz) || 1, dir = { x: dx / l, y: 0, z: dz / l }, h = m.ray(u.x, u.y + 1.05, u.z, dir.x, 0, dir.z, 1.7); if (!h?.thing) return false; m.hit({ thing: h.thing, part: h.part, point: { x: u.x + dir.x * h.t, y: u.y + 1.05, z: u.z + dir.z * h.t }, dir, kind: 'blunt', energy: 190, by: u }); return true; },
    wayOut: () => { const r = T.roads?.[1] || T.roads?.[0]; if (!r) return null; const p = r[r.length - 1]; return Array.isArray(p) ? { x: p[0], z: p[p.length - 1] } : { x: p.x, z: p.z }; },
    trucks: () => ctx.mission?.layers?.trucks, slow: () => ctx.mission?.layers?.server?.slow, powered: () => ctx.mission?.layers?.power?.on ?? S()?.powered?.() ?? true,
    ctx,
  };
  return w;
}

// Fill in what a small test world leaves out.
export function complete(world, plan) {
  world.blocked ||= () => false; world.cover ||= () => []; world.push ||= () => false; world.circles ||= world.trees || world.solids || ((x, z, r, o) => o); world.trees ||= world.circles;
  if (!world.doors && plan?.doors) world.doors = () => plan.doors; if (!world.windows && plan?.windows) world.windows = () => plan.windows;
  if (!world.boxes && plan?.boxes) world.boxes = (x, z, r, o) => { for (const b of plan.boxes) if (!b.gone && !b.dead && Math.hypot(b.x - x, b.z - z) < r + b.rad) o.push(b); return o; };
  if (!world.floor && plan?.floor) world.floor = plan.floor; if (!world.rooms && plan?.rooms) { world.rooms = () => plan.rooms; world.stairs = () => plan.stairs; } return world;
}
