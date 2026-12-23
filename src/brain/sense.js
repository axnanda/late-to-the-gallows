// Eyes, ears, noses and heat. THE ONLY PLACE THAT EVER SEES THE PLAYER. What comes out of here is a report: a spot with an
// error, a direction, a track in the leaves. Everything else in the squad works from those reports and its own memory.
import { bearing } from '../signal.js';
import { TAU, clamp, lerp, wrap, dist, say3, compass, yawTo, COUNT } from './util.js';
import { GLYPH, whyLine } from './talk.js';

const QUIET = new Set(['foot', 'stone', 'thud', 'brush', 'cloth', 'whistle', 'knock', 'door', 'drag', 'cough', 'rattle', 'tool', 'hop']);      // things a man first wonders about, by himself
const SHOTS = new Set(['shot', 'crack']), BIG = { explosion: 1, crash: 1, collapse: 1, tree: 1 };
const MUT = { huh: ['Huh?', 'What was that.', 'Hm.', 'Hello?'], ear: ['You hear that?', 'What was that.', 'Somebody there?'], go: ["I'll go look.", 'Probably a deer. Going to look.', 'All right. All right, I am coming.'], none: ['Nothing.', 'Deer. Has to be.', 'Getting jumpy.', "Wind. It's the wind."] };

const PARTS_CAR = [1.05, .75, 1.35];
export function createSenses(B) {
  const { world, units, W, mem, belief, talk, rand, eyes } = B, hot = [], signs = [], POINTS = 512, trail = [];
  let head = 0, lastX = 1e9, lastZ = 0, signId = 0, whyT = -99, lampT = 0, lampK = 0, lampWho = null, birdAt = null, huntT = -9999, huntN = 0;
  const meter = { v: 0, angle: 0, who: null, thermal: false, cause: null, glyph: null, f: null, call: 0, friendly: false }, F = { d: 0, dist: 0, light: 0, light_: 0, move: 0, size: 0, cover: 0, near: 0, stance: 0, speed: 0 };
  const wind = { x: 0, z: 1, w: .5 }, now = () => B.clock;

  // ---------------------------------------------------------------- telling: who knows what
  function know(u, x, z, r) { if (r < u.know.r + (now() - u.know.t) * 2) { u.know.x = x; u.know.z = z; u.know.r = r; } u.know.t = now(); }
  // Shared mind: everyone knows. Without the net, or with his radio jammed: only those within 25 m of the speaker.
  function report(u, x, z, r, w) {
    know(u, x, z, r); W.clueAt = now();
    if (B.net(u)) belief.point(x, z, r, w); else for (const v of units) if (v !== u && v.alive && v.K.person && !v.out_ && (v.x - u.x) ** 2 + (v.z - u.z) ** 2 < 625) know(v, x, z, r + 6);
  }
  // The answer to "why was I noticed". One sentence at most every ten seconds, and the first five stay for the end card.
  let whyWas = '';
  function why(cause, f, x = {}) {
    const text = whyLine(cause, f || {}, x), t = now(), L = B.whys.at(-1); if (B.whys.length < 24 && !(L && L.cause === cause && t - L.t < 20)) B.whys.push({ t, cause, text, x: P_?.x, z: P_?.z }); B.lastWhy = { cause, text, t }; if (t - whyT < 10 || cause === whyWas && t - whyT < 60 && W.alert >= 3) return; whyWas = cause;          /* the same reason again in the same fight is no news */ whyT = t; B.emit('why', { cause, text, glyph: GLYPH[cause] || 'eye', d: f?.d });
  }

  // ---------------------------------------------------------------- the track he leaves: a point every 3 m. Water breaks it.
  function leave(P) {
    if (P.vehicle || P.alive === false) { lastX = 1e9; return; } const dx = P.x - lastX, dz = P.z - lastZ; if (dx * dx + dz * dz < 9) return;
    const jump = dx * dx + dz * dz > 400, wade = (world.depth?.(P.x, P.z) || 0) > .12; lastX = P.x; lastZ = P.z; trail[head % POINTS] = { x: P.x, z: P.z, t: now(), n: head, gap: wade ? 1 : jump ? 2 : 0, blood: (P.bleed || 0) > .04, build: P.build ? { shoe: P.build.shoe, press: P.build.press, kg: P.build.kg, tall: P.build.tall, load: P.build.load, limp: P.build.limp } : null, /* BODY */ mud: !!world.prints?.(P.x, P.z), k: (P.scent ?? 1) * (P.track ?? 1) * ((world.roadDist?.(P.x, P.z) ?? 99) < 4 ? .5 : 1) }; head++;
  }
  // Glass turned toward a low sun flashes once, a long way. Whoever stands in front of it gets a direction, not a man.
  let glassT = 0, flashT = -99; function glass(P, dt) {
    if (!P.glass || P.vehicle || (glassT -= dt) > 0) return; glassT = .4; const s = world.sun?.(); if (!s || s.y < .02 || s.y > .6 || (world.cloud?.() ?? 0) > .7 || (world.light?.() ?? .8) < .3 || now() - flashT < 14) return; if (Math.abs(wrap(Math.atan2(-s.x, -s.z) - P.yaw)) > .6) return; const ey = P.y + (P.eye || 1.5);
    if (world.sight(P.x, ey, P.z, P.x + s.x * 40, ey + s.y * 40, P.z + s.z * 40) > .6) return;                    // in the shade nothing flashes
    let who = null, wd = 1e9; for (const u of units) { if (!u.alive || !u.K.person || u.out_ || u.tied || u.asleep || u.headset || u.sees) continue; const d = dist(u, P); if (d > 260 || d < 20 || Math.abs(wrap(Math.atan2(-(u.x - P.x), -(u.z - P.z)) - P.yaw)) > .16 || Math.abs(wrap(yawTo(u, P) - u.yaw - (u.scan || 0))) > 1.1) continue; B.work += 2; if (world.sight(u.x, u.y + 1.6, u.z, P.x, ey, P.z) > .45) continue; if (d < wd) { wd = d; who = u; } }
    if (!who) return; flashT = now(); know(who, P.x + (eyes() - .5) * wd * .12, P.z + (eyes() - .5) * wd * .12, 8 + wd * .08); who.lookAt = { x: P.x, z: P.z }; who.lookT = 7; if (W.alert < 3) { why('glint', { d: Math.round(wd) }, { name: who.name }); if (W.alert < 1) B.raise(1); talk.say(who.name, `Something flashed, ${talk.place(who.know.x, who.know.z).at}.`, 'glint', 20); }
  }
  // Star shells: for half a minute it is dusk again around the place they hung it over.
  const stars = []; const litBy = (x, z) => { let k = 0; for (let i = stars.length - 1; i >= 0; i--) { const s = stars[i], t = now() - s.t; if (t > 36) { stars.splice(i, 1); continue; } if (t < 2) continue; k = Math.max(k, .62 * clamp(1.5 - Math.hypot(s.x - x, s.z - z) / 90) * clamp((36 - t) / 8)); } return k; };
  const point = n => { const p = trail[n % POINTS]; return p && p.n === n ? p : null; };
  function trailNear(u, r, test) { let best = null, bd = r * r; for (const p of trail) { if (p.gap || now() - p.t < 3 || !test(p)) continue; const d = (p.x - u.x) ** 2 + (p.z - u.z) ** 2; if (d < bd) { bd = d; best = p; } } return best; }

  // ---------------------------------------------------------------- every frame
  let P_ = null;
  function sense(dt, P) {
    P_ = P; const m = meter; m.v = Math.max(0, m.v - dt * .8); if (m.v <= 0) { m.who = null; m.thermal = false; m.cause = m.glyph = null; } world.wind?.(wind); if (P) { leave(P); glass(P, dt); if (stars.length) P.light = Math.max(P.light ?? .7, litBy(P.x, P.z)); }
    const caller = m.who?.call !== undefined ? m.who : null; m.call = caller ? 1 - caller.call / (caller.callOf || 1) : 0;
    if (P && (lampT -= dt) <= 0) { lampT = .2; lampK = 0; lampWho = null; for (const u of units) if (u.alive && u.lamp > .5) { const d = dist(u, P); if (d < (u.bright ? 40 : 27) && d > .5) { const off = Math.abs(wrap(yawTo(u, P) - u.yaw - (u.scan || 0))); if (off < .34) { const k = (1 - d / 30) * (1 - off / .5) * 1.25 * (1 - world.sight(u.x, u.y + 1.5, u.z, P.x, P.y + .9, P.z)); if (k > lampK) { lampK = k; lampWho = u; } } } } }
    for (const u of units) {
      if (!u.alive) continue; u.blind = Math.max(0, u.blind - dt); u.loop = Math.max(0, u.loop - dt); u.hacked = Math.max(0, u.hacked - dt); u.jammed = Math.max(0, u.jammed - dt);
      u.senseT -= dt; if (u.senseT > 0) continue; const step = u.kind === 'uav' ? .3 : .16; u.senseT += step; if (u.out_ && u.out_ !== 'hurt' || u.held || u.tied || u.headset) { u.sees = false; continue; }          // a bandaged man against a wall still has eyes and a radio
      let v = 0; const was = u.sees; u.sees = false; if (P && P.alive !== false && !P.gone && !u.blind && !u.loop && !u.hacked && u.on) v = look(u, P, step, was);
      if (v < .02) u.aware = Math.max(0, u.aware - step * (W.alert > 1 ? .12 : .22)); if (P?.lamp && u.K.person && u.aim && (world.light?.() ?? .8) < .35) { const d = dist(u, P); if (d < 25 && Math.abs(wrap(Math.atan2(-(u.x - P.x), -(u.z - P.z)) - (P.yaw || 0))) < .2 && world.sight(P.x, P.y + 1.5, P.z, u.x, u.y + 1.6, u.z) < .5) B.aim.dazzle(u, 1.5); }          // ENEMIES: your lamp in his eyes
      if (u.K.thermal && u.on && !u.blind && !u.hacked && hot.length) decoys(u);
      if (u.K.person || u.kind === 'hunter' || u.kind === 'dog' || u.kind === 'humanoid') { bodies(u); u.signT = (u.signT || 0) - step; if (u.signT <= 0) { u.signT = .45; lookForSigns(u); } }
      if (u.K.nose && u.on && P) sniff(u, P, step);
    }
    // Somebody goes to wake a sleeper who was found; if he does not get there, the next one goes.
    if (W.phase !== 'contact') for (const b of units) if (b.asleep && b.found && !b.alive && now() - (b.askT ?? -99) > 12 && !(b.rousing?.alive && b.rousing.job?.type === 'wake' && b.rousing.job.who === b)) { b.askT = now(); b.rousing = null; B.nerve.rouse(b); }
    // Vital signs: with the net up, WARDEN notices a dead man after a while. A sleeping one keeps a pulse, and only misses his check-in.
    if (W.relay) for (const b of units) if ((!b.alive || b.tied) && b.K.person && !b.found && !b.vitals && now() - b.deadT > (b.asleep || b.tied ? lerp(210, 110, B.difficulty) / (mem.checkIn || 1) : lerp(26, 12, B.difficulty))) { b.found = true; B.raise(1); if (b.byFar && !b.asleep) { why('silent', null, { name: b.name }); talk.urgent('WARDEN', `${b.name} is gone. No pulse on his band. ${cap(talk.place(b.x, b.z).at)}, in the open. Nobody walks over there while that rifle is awake.`, 'vitals' + b.id); continue; } belief.point(b.x, b.z, 45, .4); W.clueAt = now(); why('silent', null, { name: b.name }); const at = talk.place(b.x, b.z).at; talk.urgent('WARDEN', b.asleep || b.tied ? `${b.name} missed his check-in. Last seen ${at}. Send two.` : `${b.name} is not answering. No pulse on his band. Last seen ${at}. Send two.`, 'vitals' + b.id); B.plan?.checkOn(b); }
  }

  // How visible is he to this pair of eyes? Returns the rate at which the watcher becomes sure.
  function look(u, P, step, was) {
    const veh = P.vehicle, Y = !veh && P.build || null, /* BODY: his own height, breadth and size; 1 for the middle man */ h = veh ? 1.2 : Y ? lerp(1.5 * Y.tall, .28 * lerp(1, Y.deep, .5), clamp(P.stance || 0)) : lerp(1.5, .28, clamp(P.stance || 0)), K = u.K, eyeY = u.y + (K.fly || K.fixed ? 0 : K.eye * (1 - .35 * u.out.crouch)); let tx = P.x, ty = P.y + h, tz = P.z;
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz, ty - eyeY), therm = K.thermal && u.tele && B.tele?.tele ? K.thermal * B.tele.tele.warmth() : K.thermal, reach = K.thermal ? Math.max(therm, K.range) : K.range * (veh ? 2.4 : 1); const lamp = !veh && P.lamp ? 2.2 : 1; if (d > reach * 1.05 * lamp) return 0;
    if (u.kind === 'uav' && !veh && (now() < (u.quietT || 0) || (world.open?.(P.x, P.z) ?? 1) < .4)) return 0;
    if (u.tele && B.tele?.worth && !veh && !B.tele.worth(u, d)) return 0;          // docked, sitting, lost, or too far: do not ask the trees
    const off = u.kind === 'uav' ? 0 : Math.abs(wrap(Math.atan2(-dx, -dz) - u.yaw - (u.scan || 0))), f = K.fov, cone = off < f * .5 ? 1 : off < f ? lerp(1, .45, (off - f * .5) / (f * .5)) : K.person && off < 1.75 ? .12 : d < 2.2 && (!K.person || (P.speed || 0) > 2) ? .5 : 0; if (!cone) return 0;
    let open = 1 - world.sight(u.x, eyeY, u.z, tx, ty, tz), lean = 1; B.work += 2;
    if (open < .05 && Math.abs(P.lean || 0) > .3 && !veh) { const c = Math.cos(P.yaw || 0), s = Math.sin(P.yaw || 0), k = P.lean * .32; const hx = P.x + c * k, hz = P.z - s * k, hy = P.y + (P.eye || 1.6) - .05; const o = 1 - world.sight(u.x, eyeY, u.z, hx, hy, hz); B.work += 2; if (o > open) { open = o; lean = .45; tx = hx; ty = hy; tz = hz; } }      // only his head is round the corner
    // BODY: a trunk hides the middle of a broad man, and the rest of him looks out on both sides; a narrow one is all behind it
    if (Y && d < 90 && d > 2) { const over = Math.max(Y.wide, Y.deep * .9) - 1.1; if (over > 0 && open < .75) { const e = .2 + over * .35, sx = -dz / d * e, sz = dx / d * e, a = 1 - world.sight(u.x, eyeY, u.z, tx + sx, ty, tz + sz), b = 1 - world.sight(u.x, eyeY, u.z, tx - sx, ty, tz - sz); B.work += 4; open = Math.max(open, clamp((a + b) / 2) * clamp(over * 1.7, 0, .7)); } else if (Y.wide < .93 && open < .9) open *= clamp(1 - (1 - Y.wide) * 1.6 * (1 - open), .5); }
    let warm = clamp(open); if (K.thermal && open < .9 && d < therm) { warm = clamp(1 - world.sight(u.x, eyeY, u.z, tx, ty, tz, true)); B.work += 2; } open = clamp(open); if (open <= .02 && warm <= .02) return 0;
    // eyes and cameras
    const night = clamp((.3 - (P.light ?? .7)) / .25), day = K.battery ? Math.max(P.light ?? .7, .6) : K.fixed ? Math.max(P.light ?? .7, .3) : Math.max(P.light ?? .7, Math.min(.9, lampK)), dark = K.fixed || lampK > .3 ? 1 : lerp(1, .5, night);
    const light = lerp(.35, 1, clamp(day)), size = (veh ? 2.6 : lerp(1, .3, clamp(P.stance || 0))) * lean * (Y ? Y.size : 1), moving = lerp(.62, 1.5, clamp((P.speed || 0) / 5)), shine = !K.battery && night > .2 && P.glow > .05 && !veh ? P.glow * night * clamp(1.3 - d / 28) : 0, camo = (K.person ? P.seen : P.seenAI ?? P.seen) ?? 1;
    const eff = K.range * (veh ? 2.4 : 1) * Math.sqrt(light * size * camo) * lerp(.8, 1.15, W.alert / 3) * (lamp > 1 ? lerp(1, 2.2, night) : lerp(dark, 1.25, shine)) * (u.sight ?? 1) * (world.bend?.(u, 'see') ?? 1) * (u.wits ?? 1) * (u.idle === 'doze' ? .3 : 1);
    let eye = 0, heat = 0, thermal = false; const drive = u.tele && B.tele?.notice;
    if (drive) { const v = B.tele.notice(u, { d, off, open, warm, light: day, size, speed: P.speed || 0, seen: (u.tele.mode === 'ridden' ? P.seen : camo) ?? 1, heat: P.heat ?? 1, moving: Math.hypot(u.out.moveX, u.out.moveZ) > .1, dusk: clamp(1 - Math.abs((world.hour?.() ?? 12) - 18.08) / .33), fog: world.fog?.() || 0, gust: (world.gust?.() || 0) > .7, blend: P.blend }); eye = v; }
    else {
      if (K.battery) eye = d < K.range && open > .3 ? .95 / 1.2 / lerp(.6, 1.25, B.difficulty) * clamp(.3 + (P.speed || 0)) : 0;
      else if (u.kind !== 'uav') { const k = clamp(1.12 - d / eff); eye = k * k * 3.2 * moving * cone * open * open; if (d < 9 && open > .5 && cone >= .45) eye = Math.max(eye, (5 - 3.6 * clamp((d - 3) / 6)) * lerp(1, .55, night * (lampK > .3 ? 0 : 1))); if (W.alert < 3 && K.person) eye = Math.min(eye, lerp(.95, 1.55, B.difficulty) * (W.alert < 2 ? lerp(1, .6, clamp(P.stance || 0)) * lerp(.42, 1, clamp(B.difficulty * 1.4 - .4)) : 1) + 5 * clamp((9 - d) / 6)); /* PLAYTEST: nobody expects you yet: from the first moment of his ring to being sure took .8 s at any distance, less than a person needs to see the ring and drop */ }
      // heat, from above through thin crowns or along the ground
      if (K.thermal && d < K.thermal) { const cold = P.foil && d < 60 && (world.open?.(P.x, P.z) ?? 0) > .6 ? .16 : 0, H = Math.max(cold, clamp((P.heat ?? 1) * (veh ? 1.6 : 1) - .16 - (K.fly && !veh && d > 45 && (P.stance || 0) > .4 ? .3 * clamp((.8 - (P.heat ?? 1)) / .3) * clamp((1 - B.difficulty) * 2.2) : 0), 0, 1.2)); /* PLAYTEST: covered in mud AND low is the answer to the big bird: up to normal it finds nothing then. Upright it does */ /* foil in the open is a hole in the warm ground */ heat = H * clamp(1.2 - d / K.thermal) * 2.6 * warm * (u.kind === 'uav' ? .55 : 1) * (busy(u) ? .15 : 1); /* PLAYTEST: from above it looks through the crowns, and which wood you walk in decides */ if (K.fly && d > 6 && world.leaves) heat *= lerp(1, world.leaves(tx, tz), clamp(((eyeY - ty) / d - .22) / .3)); }
      thermal = heat > eye;
    }
    let v = Math.max(eye, heat) * (drive ? 1 : u.style.gain * (u.trust > .15 ? 1 - .5 * u.trust : 1));          /* WORLD: whom he half trusts he does not want to have seen */ if (v <= .015) return v;
    // a man with a bird gun and an orange vest, outside the wire, is only a nuisance
    if (K.person && !veh && hunterCover(u, P, d, v, step)) return v;
    if (P.guise) { const k = B.guise.fools(u, P, d, v, step, { night, thermal, veh, meter }); if (k === true) return v; v *= k; }          // WORLD: in their jacket, under a deer's hide, in a coat of leaves
    u.aware = Math.min(1.6, u.aware + v * step * (drive ? 1 : lerp(.6, 1.25, B.difficulty)));
    if (u.aware > meter.v || meter.who === u) {
      const m = meter; m.v = Math.min(1, u.aware); m.angle = Math.atan2(-(u.x - P.x), -(u.z - P.z)); m.who = u; m.thermal = thermal; m.friendly = false; m.cause = thermal ? 'heat' : K.fixed ? 'camera' : lamp > 1 && night > .3 ? 'lamp' : K.machine ? 'machine' : 'eyes'; m.glyph = GLYPH[m.cause];
      F.d = d; F.dist = d; F.light = day; F.speed = P.speed || 0; F.stance = P.stance || 0; F.light_ = Math.sqrt(light / lerp(.35, 1, .15)); F.move = moving / .62; F.size = Math.sqrt(size / .3); F.cover = open; F.cover = open > .92 ? 1.6 : open; F.near = clamp(1.12 - d / eff) * 1.7; F.veh = veh ? { lamps: !!(veh.lightsOn ?? veh.v?.lightsOn) && night > .3, type: [veh.type, veh.kind, veh.id, veh.K?.name, veh.name].filter(q => typeof q === 'string').join(' ') } : null; m.f = F;
    }
    // The big bird over a quiet hill: after its first word it has to turn and look again. Until then it is not sure, and you have five to nine seconds to get under something.
    if (u.kind === 'uav' && W.alert < 3 && u.aware > .38) { if (!(now() - u.firstT < 40)) { u.firstT = now(); u.glimpseT = undefined; } if (now() - u.firstT < lerp(9, 5.5, B.difficulty)) u.aware = Math.min(u.aware, .97); }
    if (u.aware >= 1 && v > .04) {
      const s = u.seen, gap = now() - s.t, err = d * (thermal ? .012 : .0025) * (1 + 1.4 * (1 - open)) + (K.battery ? 5 : 0), nx = P.x + (eyes() - .5) * err * 2, nz = P.z + (eyes() - .5) * err * 2;
      if (gap < 1 && gap > .01) { s.vx = lerp(s.vx, (nx - s.x) / gap, .35); s.vz = lerp(s.vz, (nz - s.z) / gap, .35); const q = Math.hypot(s.vx, s.vz); if (q > 9 && !veh) { s.vx *= 9 / q; s.vz *= 9 / q; } } else s.vx = s.vz = 0;
      s.x = nx; s.z = nz; s.y = ty; s.t = now(); /* ENEMIES: what he can see of you besides where: which way you face, how fast your car goes, hands up, a gun on him */ s.face = P.yaw || 0; s.veh = veh ? Math.abs(veh.speed || 0) : 0; s.truce = !!P.truce; s.gunUp = !veh && (P.aim || 0) > .4; s.aimAt = !veh && !P.glass && (P.aim || 0) > .5 && Math.abs(wrap(Math.atan2(-(u.x - P.x), -(u.z - P.z)) - (P.yaw || 0))) < .14; if (!veh && !K.battery && (!u.tele || u.style.plan) && Math.hypot(nx - B.home.x, nz - B.home.z) < 90) high(B.storeys.at(nx, nz, P.y + .3), nx, nz, u, 'eye'); u.sees = true; u.seesHow = thermal ? 'heat' : 'eye'; u.seesOpen = open; u.seesCrouch = P.stance || 0;
      if (veh) mem.vehicle = { x: veh.x, z: veh.z, t: now(), speed: veh.speed || 0 };
      if (u.tele && !u.style.plan) stare(u, s.x, s.z, 3 + d * .05, 1); else if (K.battery) snap(u, d); else spotted(u, was, d, thermal, veh, P);
    } else if (u.aware > .38 && v > .03) { if (u.tele && !u.style.plan) stare(u, P.x + (eyes() - .5) * (8 + d * .19), P.z + (eyes() - .5) * (8 + d * .19), 5 + d * .12, .4); else if (!K.battery) glimpse(u, P.x, P.z, d, thermal); }
    return v;
  }
  const busy = u => { const h = u.lure; if (!h || mem.flareOff || now() - h.t > 40) return false; return Math.hypot(h.x - u.x, h.z - u.z) < u.K.thermal; };
  // A machine in its loop cannot judge what it sees: it stops, stares, and asks for a mind.
  function stare(u, x, z, r, sure) { u.sees = false; know(u, x, z, r); u.lookAt = { x, z }; u.lookT = 3; B.tele.flag?.(u, x, z, r, sure); }
  // A trail camera takes one picture. Through the mast it is on WARDEN's desk a second later; without it, it only remembers.
  function snap(u, d) {
    u.sees = false; u.aware = 0; if (now() - (u.snapT ?? -99) < 8) return; u.snapT = now(); u.photos = (u.photos || 0) + 1; B.emit('camClick', { unit: u, x: u.x, y: u.y, z: u.z }); if (!W.relay) return;
    B.later(1.1, () => { if (!u.alive || !W.relay) return; B.raise(1); belief.point(u.seen.x, u.seen.z, 12, .7); W.clueAt = now(); W.target.why = 'camera'; why('camera', { d }, { trail: true }); talk.say('WARDEN', `Trail camera ${talk.place(u.x, u.z).at}. One person, on foot${u.photos > 1 ? '. Same place as before' : ''}.`, 'trail' + u.id, 12); });
  }

  // Sure of him. A man must call it in first: that is your two seconds.
  const heardX = { x: 0, z: 0, kind: '', from: null };
  function spotted(u, was, d, thermal, veh, P) {
    if (u.trust >= .6) { u.sees = false; u.aware = .7; meter.friendly = meter.who === u; if (!was && d < 30 && u.K.person) talk.mutter(u, talk.pick(['Go on. I did not see you.', 'It is you. Keep your head down.', 'Not this way. The other side.']), 'friend' + u.id, 60); return; }          // WORLD: he is with you
    if (now() < u.heed) { if ((P?.aim || 0) > .5 || d > 15) u.heed = undefined; else { u.sees = false; u.aware = .8; u.lookAt = { x: P.x, z: P.z }; u.lookT = 2; return; } }          // MENDER: he hears you out
    if (u.spared && u.out_) { if (d < 30) talk.mutter(u, talk.pick(['I did not see you. Go.', 'Nobody here. That is what I will tell them.', 'You could have left me. Go on, get.']), 'spared' + u.id, 120); return; }      // you dressed his wound
    // The big bird knows warmth, not places: a circle of 18 m, two machines go and look, then it flies on for a while.
    if (u.kind === 'uav') { const n = u.calls = (u.calls || 0) + 1, a = eyes() * TAU, r = Math.sqrt(eyes()) * 18, gx = P.x + Math.sin(a) * r, gz = P.z + Math.cos(a) * r; u.sees = false; u.aware = 0; u.quietT = now() + (n % 2 ? 20 : 90); report(u, gx, gz, 18, .5); if (W.alert < 1) why('heat', F, { name: u.name, bird: true }); B.raise(1); B.tele?.tele?.hint(gx, gz, 9, .7, 2); talk.say('WARDEN', `The big bird has something warm ${talk.place(gx, gz).at}. Could be a deer. Two of you, look.`, 'bird', 12); return; }
    if (u.tele && B.tele.saw(u) === false) return;          // the far desk is a second and a half late
    if (u.K.machine && u.tele?.mode !== 'ridden' && now() - (mem.logT ?? -99) > 60) { mem.logT = now(); world.learns?.(); }                  // a machine has your picture now
    const s = u.seen, x = { name: u.name, bird: u.kind === 'uav' || u.K.fly, lampBeam: lampWho && lampK > .3, at: u.kind === 'camera' ? talk.place(u.x, u.z).at : null };
    if (u.K.person && W.relay && W.alert < 3 && !u.told) {
      know(u, s.x, s.z, 2 + d * .015); if (!was) { u.react = Math.max(u.react, lerp(.95, .38, B.difficulty)); u.onTarget = u.warm = 0; }
      if (u.call === undefined) { u.call = u.callOf = lerp(2.7, 1.3, B.difficulty) * (u.jammed > 0 ? 3 : 1) * (u.fear > .6 ? 1.3 : 1); u.callWhy = [meter.cause || 'eyes', { ...F }, x]; B.emit('call', { unit: u, secs: u.call }); why(...u.callWhy); talk.mutter(u, d < 25 ? 'Hey! HEY!' : 'There! Somebody there!', 'shout', 45); for (const v of units) if (v !== u && v.alive && v.K.person && !v.out_ && dist(u, v) < 25) { know(v, s.x, s.z, 8); v.lookAt = { x: s.x, z: s.z }; v.lookT = 5; } } return;
    }
    if (u.K.person && P) B.build?.saw(P, d); W.contactAt = mem.seenT = now(); W.sightings++; if (W.alert < 3) why(meter.cause || (thermal ? 'heat' : 'eyes'), F, x); B.raise(3); report(u, s.x, s.z, 2 + d * .015, .9); W.target.y = s.y; const a = say3(bearing(u.x, u.z, s.x, s.z));
    if (!was) {
      u.react = lerp(.95, .38, B.difficulty) * u.style.react * (.8 + rand() * .5) * (W.relay ? 1 : 1.5); u.onTarget = 0; u.warm = 0; const at = talk.place(s.x, s.z);
      if (u.K.person) tell(u, s, d, a, at, veh, P); else if (now() - told.t > 45 || Math.hypot(told.x - s.x, told.z - s.z) > 25) talk.say('WARDEN', thermal ? `Heat, ${at.at}, from ${u.name}. That is a person.` : `${u.name} has him, ${at.at}.`, 'contact', 6);
    }
  }
  // The first man who has you gives the whole report. After that only what is new goes over the radio: a second pair of eyes, that you moved, that you do not.
  const told = { x: 1e9, z: 0, t: -99, n: 0, by: '', who: new Set() };
  function tell(u, s, d, a, at, veh, P) {
    const off = Math.hypot(s.x - told.x, s.z - told.z), age = now() - told.t, At = at.at[0].toUpperCase() + at.at.slice(1); let text, gap = 5;
    if (veh) text = `Vehicle, bearing ${a}!`;
    else if (age > 45 || off > 60 || told.t < 0) { told.who.clear(); told.n = 0; text = d < 25 ? talk.pick(['Contact, close!', `Contact! Right on top of me, ${at.at}!`]) : at.id && !['barn', 'house'].includes(at.id) && rand() < .6 ? `Contact! ${At}!` : `Contact, bearing ${a}, ${Math.round(d / 10) * 10} metres.`; }
    else if (off > 16) { gap = 4; const way = compass(bearing(told.x, told.z, s.x, s.z)); text = (P.speed || 0) > 3 ? talk.pick([`He is running, ${way}!`, `Running! ${way[0].toUpperCase() + way.slice(1)}!`]) : talk.pick([`He moved. ${At} now.`, `Shifting ${way}. ${At}.`, `He is going ${way}.`]); told.n = 0; }
    else if (!told.who.has(u.name) && told.who.size < 5) { gap = 7; text = d < 15 ? 'I am right on him!' : talk.pick(['I have him too.', `I see him. ${Math.round(d / 10) * 10} metres from me.`, 'Eyes on.', `Same man, from my side. Bearing ${a}.`]); }
    else { if (age < Math.min(40, 14 + told.n * 9)) return; gap = 10; told.n++; text = (P.stance || 0) > .7 && (P.speed || 0) < .3 ? talk.pick(['Still there. Flat on the ground.', 'He is not moving.', 'Same place. Lying down.']) : talk.pick(['Still there.', 'Same place.', 'He has not moved.']); }
    if (!talk.say(u.name, text, 'contact', gap)) return; told.x = s.x; told.z = s.z; told.t = now(); told.who.add(u.name);
  }
  function called(u) { u.call = undefined; u.told = true;
    // PLAYTEST: "or be somewhere else" was a lie: whoever dropped out of his sight while he called was a contact for all of them just the same. Now it is a search: he saw somebody, far off, and lost him.
    if (W.alert < 2 && B.difficulty < .9 && u.K.person && !u.sees && now() - u.seen.t > .6 && Math.hypot(u.x - u.seen.x, u.z - u.seen.z) > 18) { u.told = false; const at = talk.place(u.seen.x, u.seen.z); W.clueAt = now(); B.raise(2); report(u, u.seen.x, u.seen.z, 9, .6); talk.say(u.name, talk.pick([`There was somebody ${at.at}. He is gone.`, `Somebody ${at.at}. I lost him.`]), 'contact', 1); return; }
    W.contactAt = mem.seenT = now(); W.sightings++; B.raise(3); report(u, u.seen.x, u.seen.z, 3, .9); if (u.K.person) { const at = talk.place(u.seen.x, u.seen.z); talk.say(u.name, `Contact, bearing ${say3(bearing(u.x, u.z, u.seen.x, u.seen.z))}! ${at.at[0].toUpperCase() + at.at.slice(1)}!`, 'contact', 1); told.who.clear(); told.who.add(u.name); told.x = u.seen.x; told.z = u.seen.z; told.t = now(); told.n = 0; } }
  function calls(dt) { for (const u of units) if (u.call !== undefined) { if (!u.alive || u.out_ && u.out_ !== 'hurt' || u.surrendered || (u.jammed > 0 || B.player && world.muted?.(u, B.player)) && B.guardJam !== false && u.K.person) { u.call = undefined; B.emit('callCut', { unit: u }); continue; } if ((u.call -= dt) <= 0) called(u); } }
  // Half sure. The first time at a quiet hour it stays between him and the trees.
  function glimpse(u, x, z, d, thermal) {
    if (u.trust >= .6 || now() < u.heed) return;
    if (now() - (u.glimpseT ?? -9) < 1.6) return; const again = now() - (u.glimpseT ?? -99) < 20; u.glimpseT = now(); const r = 5 + d * .12, gx = x + (eyes() - .5) * r * 1.6, gz = z + (eyes() - .5) * r * 1.6;
    if (u.K.person && W.alert < 1 && !again) { wonder(u, gx, gz, r, 'huh'); return; }
    report(u, gx, gz, r, .35); if (W.alert < 1) why(meter.cause || 'eyes', F, { name: u.name, bird: u.kind === 'uav' }); B.raise(1); u.lookAt = { x: gx, z: gz }; u.lookT = 4;
    if (now() - told.t < 40 && Math.hypot(told.x - gx, told.z - gz) < 30) return; if (u.K.person) talk.say(u.name, d < 40 ? `Something moved. ${cap(talk.place(gx, gz).at)}.` : `Movement, ${compass(bearing(u.x, u.z, gx, gz))}. Checking.`, 'glimpse', 10); else if (thermal) talk.say('WARDEN', `Faint heat ${talk.place(gx, gz).at}. Could be a deer. Look again.`, 'glimpse', 12);
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);
  // Private suspicion: he stops, he looks, he says "huh". Nobody else knows. A third thing in half a minute and he calls it in.
  function wonder(u, x, z, r, how, go) {
    know(u, x, z, r); u.lookAt = { x, z }; u.lookT = 5; u.itch = now() - (u.itchT ?? -99) < 30 ? (u.itch || 0) + 1 : 1; u.itchT = now(); B.emit('curious', { unit: u, n: u.itch, how }); talk.mutter(u, talk.pick(MUT[how] || MUT.huh), how, 14);
    if ((u.itch === 2 || go && u.itch < 2) && dist(u, { x, z }) < 45 && (!u.job || ['patrol', 'post', 'hold', 'idle', 'look'].includes(u.job.type))) { B.plan.alone(u, x, z); B.later(1.2, () => { if (u.alive) talk.mutter(u, talk.pick(MUT.go), 'go', 14); }); }
    if (u.itch >= 3 && W.relay) { report(u, x, z, r + 4, .4); B.raise(1); u.itch = 0; talk.say(u.name, `There is something ${talk.place(x, z).at}. That is three times now.`, 'third', 12); }
  }

  // ---------------------------------------------------------------- the orange vest
  const cover = B.cover = { warned: 0, v: 0, until: 0, off: null, by: null };
  function hunterCover(u, P, d, v, step) {
    if (cover.off || (P.civ ?? 0) < .6) return false; const broken = Math.hypot(P.x - B.home.x, P.z - B.home.z) < (B.site?.wire || 62) ? 'inside the wire' : B.fx?.orangeHostile ? 'orange is hostile now' : (P.aim || 0) > .5 && (P.aimed === u || d < 220 && Math.abs(wrap(Math.atan2(-(u.x - P.x), -(u.z - P.z)) - (P.yaw || 0))) < .055) ? 'aimed at a man' : W.alert >= 2 ? 'everybody is looking' : units.some(b => !b.alive && b.K.person && dist(b, P) < 30) ? 'a body near you' : mem.vestOff ? 'they know the vest' : u.kind === 'officer' && d < 15 && (u.vestT = (u.vestT || 0) + step) > 3 ? 'the officer looked twice' : null;
    if (broken) { cover.off = broken; B.emit('coverBlown', { why: broken }); return false; }
    // They ask for papers: stand still, hands away from the gun, for three seconds. Who walks on is no hunter.
    const ask = cover.ask; if (ask) { if (ask.u !== u && ask.u?.alive && !ask.u.out_) { u.lookAt = { x: P.x, z: P.z }; u.lookT = 1; return true; } if (ask.u !== u) ask.u = u; if ((P.speed || 0) < .4 && (P.aim || 0) < .3) ask.still += step; else ask.moved += step; u.lookAt = { x: P.x, z: P.z }; u.lookT = 2; meter.v = Math.max(meter.v, .8); meter.angle = Math.atan2(-(u.x - P.x), -(u.z - P.z)); meter.who = u; meter.friendly = true; meter.cause = 'eyes'; meter.glyph = 'eye';
      if (ask.still > 3) { cover.ask = null; cover.papers = now(); cover.until = now() + 25; talk.mutter(u, talk.pick(['Season ends at sundown. Turn around, bud.', 'Fine. Wrong side of the line, though. That way.', 'All right. You did not see us, we did not see you.']), 'papersok', 5); B.emit('papers', { unit: u, ok: true }); } else if (ask.moved > 5) { cover.ask = null; cover.off = 'would not show his papers'; B.emit('papers', { unit: u, ok: false }); B.emit('coverBlown', { why: cover.off }); return false; } return true; }
    cover.v = Math.min(1, cover.v + v * step * .3); meter.v = Math.max(meter.v, cover.v); meter.angle = Math.atan2(-(u.x - P.x), -(u.z - P.z)); meter.who = u; meter.friendly = true; meter.cause = 'eyes'; meter.glyph = 'eye'; u.lookAt = { x: P.x, z: P.z }; u.lookT = 2;
    if (cover.v >= 1 && now() > cover.until) {
      if (cover.warned && dist(P, cover) < (cover.last ?? 1e9) + 2 && cover.warned >= 3) { cover.off = 'told three times'; B.emit('coverBlown', { why: cover.off }); return false; }
      if (B.fx?.papers && d < B.fx.papers && !(now() - (cover.papers ?? -999) < 240)) { cover.ask = { u, still: 0, moved: 0 }; cover.v = 0; know(u, P.x, P.z, 4); talk.say(u.name, talk.pick(['Hold it there. Licence and tag, where I can see them.', 'Stop right there. Papers. And the rifle stays where it is.']), 'papers', 6); B.emit('papers', { unit: u, asked: true }); B.plan.alone(u, P.x + (u.x - P.x) * .4, P.z + (u.z - P.z) * .4); return true; }
      cover.warned++; cover.v = 0; cover.until = now() + 8; cover.x = P.x; cover.z = P.z; cover.by = u; know(u, P.x, P.z, 4); talk.mutter(u, ['Posted land. Turn around.', 'I told you. Back the way you came. I will walk with you.', 'Last time, bud. Out.'][Math.min(2, cover.warned - 1)], 'posted', 40); B.emit('warned', { unit: u, n: cover.warned }); if (cover.warned > 1) B.plan.alone(u, P.x, P.z);
    }
    return true;
  }

  // ---------------------------------------------------------------- hot decoys, and people who do not answer
  function decoys(u) {
    for (let i = hot.length - 1; i >= 0; i--) {
      const h = hot[i]; if (now() - h.t > (h.life || 60)) { hot.splice(i, 1); continue; } const d = Math.hypot(h.x - u.x, h.z - u.z); if (d > u.K.thermal || h.done && mem.flareOff) continue; u.lure = h; if (h.done) continue; h.done = true;
      if (h.shape === 'person') { if (mem.dolls >= 2) { talk.say('WARDEN', `Warm coat ${talk.place(h.x, h.z).at}. It has not breathed. Ignore it.`, 'dolloff', 12); continue; } mem.dolls = (mem.dolls || 0) + 1; report(u, h.x, h.z, 6, .85); B.raise(2); W.contactAt = Math.max(W.contactAt, now() - 5); talk.say('WARDEN', `A person, sitting still, ${talk.place(h.x, h.z).at}. Go and take him.`, 'doll', 5); if (mem.dolls >= 2) B.later(20, () => talk.adapt('dolls', 'It is a coat full of hand warmers. Twice. From now on I want to see him move.')); continue; }
      if (h.shape === 'deer') { talk.say('WARDEN', h.n > 1 ? `${h.n} warm bodies ${talk.place(h.x, h.z).at}. Four legs each. Deer.` : `Deer, ${talk.place(h.x, h.z).at}.`, 'deer', 60); continue; }
      if (mem.flareOff) talk.say('WARDEN', 'Flare. Not him. Ignore it.', 'flareoff', 12); else { mem.flares++; report(u, h.x, h.z, 10, .75); B.raise(1); talk.say('WARDEN', `Heat source ${talk.place(h.x, h.z).at}. Moving to look.`, 'heat', 5); if (mem.flares >= 2) B.later(9, () => { mem.flareOff = true; talk.adapt('flares', 'Heat source is a road flare. Second time. Flares are flagged: match heat with movement.'); }); }
    }
  }
  function bodies(u) {
    const ey = u.y + (u.K.fly ? 0 : u.K.eye); for (const b of units) if ((!b.alive || b.out_ || b.tied) && b !== u && b.K.person && !b.found) {
      const d = dist(b, u), reach = (b.hidden || b.body?.hidden > .5) ? 4 : b.out_ ? 34 : 24; if (d > reach || d > 3 && Math.abs(wrap(yawTo(u, b) - u.yaw - (u.scan || 0))) > 1.2 || world.sight(u.x, ey, u.z, b.x, b.y + .3, b.z) > .7) continue; if (u.tele && !u.style.plan) { if (now() - (b.flagT ?? -99) > 25) { b.flagT = now(); B.tele.flag?.(u, b.x, b.z, 4, 1); } continue; }          // a loop does not know what lies there: it lifts an arm and asks, and he is found when a person looks through it
      b.found = true; const who = u.K.person ? u.name : u.tele?.op?.name || 'WARDEN';
      const luck = B.doubt?.luck(b); if (luck) { B.raise(1); b.found = true; talk.urgent(who, `${b.name} is down, ${talk.place(b.x, b.z).at}. ${cap(b.mishap.what)} came down on him.`, 'body' + b.id); if (b.alive) B.nerve.help(b, u); else if (b.asleep) B.nerve.rouse(b, u); else if (u.K.person) { B.nerve.saw(u, b); B.plan.checkOn(b); } continue; }          /* WORLD */
      B.raise(2); report(u, b.x, b.z, 32 + Math.min(60, (now() - b.deadT) * 1.5), .5); if (b.alive) { talk.urgent(who, `${b.name} is hurt! ${cap(talk.place(b.x, b.z).at)}!`, 'body' + b.id); B.nerve.help(b, u); continue; }
      why('body', null, { name: b.name }); talk.urgent(who, b.asleep ? `${b.name} is down, ${talk.place(b.x, b.z).at}! He is breathing.` : `Man down! ${b.name} is down, ${talk.place(b.x, b.z).at}!`, 'body' + b.id); if (b.asleep) B.nerve.rouse(b, u); if (u.K.person) B.nerve.saw(u, b); else if (!b.asleep) B.plan.checkOn(b);
    }
  }

  // ---------------------------------------------------------------- noses
  function sniff(u, P, step) {
    const loop = u.tele && !u.style.plan; if (u.tele && (!B.tele.canSmell(u) || Math.hypot(u.out.moveX, u.out.moveZ) > .1 && loop)) { u.scent = Math.max(0, (u.scent || 0) - step * .3); if (!loop || u.tele.st !== 'walk') return; }
    // on the wind: a cone downwind of him, wider in calm air
    if (!P.vehicle && P.alive !== false) { const L = (30 + 50 * wind.w) * (P.scent ?? 1), dx = u.x - P.x, dz = u.z - P.z, d = Math.hypot(dx, dz); if (d < L && d > .5) { const half = (35 - 15 * wind.w) * Math.PI / 180, off = Math.acos(clamp((dx * wind.x + dz * wind.z) / d, -1, 1)); if (off < half || d < 3) { u.scent = Math.min(1.5, (u.scent || 0) + step * (1 - d / L) * .8); if (u.scent > .5 && u.scent > meter.v) { meter.v = Math.min(1, u.scent); meter.who = u; meter.cause = 'scent'; meter.glyph = 'nose'; meter.angle = Math.atan2(-(u.x - P.x), -(u.z - P.z)); meter.thermal = false; } if (u.scent >= 1) { u.scent = .55; const a = bearing(u.x, u.z, P.x, P.z) + (eyes() - .5) * .5, rr = d * (.8 + eyes() * .5); know(u, u.x + Math.sin(a) * rr, u.z - Math.cos(a) * rr, 8 + d * .3); if (loop) B.tele.flag(u, u.know.x, u.know.z, 8 + d * .3, .7); else if (B.net(u)) { belief.ray(u.x, u.z, (a + TAU) % TAU, .28, rr, 10 + d * .3, .6); W.clueAt = now(); } why('scent', { d }); B.raise(1); talk.say('WARDEN', `${u.name} has a scent, ${talk.place(u.x, u.z).at}. Wind from the ${compass(a)}.`, 'scent', W.phase === 'contact' ? 90 : 30); } return; } } }
    u.scent = Math.max(0, (u.scent || 0) - step * .3);
    // on the ground: any track younger than a quarter of an hour
    if (u.job?.type === 'track' || u.K.nose !== true) return; const p = trailNear(u, 3.5, p => now() - p.t < 900 * p.k); if (p && loop) { if (now() - (u.trackT ?? -99) > 90 && now() - p.t < 240) { u.trackT = now(); B.tele.flag(u, p.x, p.z, 3, .6); } return; } if (p && now() - (u.trackLost ?? -99) > 25) { why('scent', { d: 0 }, { trackOnly: true }); B.raise(1); talk.say('WARDEN', `${u.name} has a track, ${talk.place(p.x, p.z).at}. ${Math.round((now() - p.t) / 60) < 1 ? 'Fresh' : COUNTMIN(now() - p.t)}. Following.`, 'track', W.phase === 'contact' ? 75 : 20); B.plan.track(u, p.n, 'nose'); }
  }
  const COUNTMIN = s => { const m = Math.round(s / 60); return m <= 1 ? 'A minute old' : `${COUNT[m][0].toUpperCase() + COUNT[m].slice(1)} minutes old`; };

  // ---------------------------------------------------------------- signs: things out of place that anyone may notice
  // {kind: 'fire|smoke|door|moved|broken|wreck|van|blood', x, y?, z, see: metres, what, by, life}. Returns the sign; clearSign(id) when it is put right.
  const SEE = { fire: 130, smoke: 90, door: 26, moved: 11, figure: 75, broken: 24, wreck: 60, van: 45, blood: 8, hole: 14, trap: 3 }, LIFE = { fire: 90, smoke: 40, door: 1e9, moved: 1e9, figure: 1e9, broken: 1e9, wreck: 1e9, van: 1e9, blood: 900, hole: 1e9, trap: 1e9 };
  function sign(o) { const s = { id: ++signId, y: undefined, see: SEE[o.kind] ?? 15, life: LIFE[o.kind] ?? 600, ...o, t: now(), by: o.by, seen: new Set() }; if (s.y === undefined) s.y = world.height(s.x, s.z) + .6; const near = signs.find(q => q.kind === s.kind && q.key === s.key && Math.hypot(q.x - s.x, q.z - s.z) < (s.kind === 'fire' ? 9 : 1.5)); if (near) { near.t = now(); return near; } signs.push(s); if (signs.length > 72) signs.splice(Math.max(0, signs.findIndex(q => q.known)), 1); return s; }
  const figs = new Map(), vans = new Map(), OWN = { figure: .5, van: 1.7, wreck: 1.2 };
  function clearSign(id) { const i = signs.findIndex(s => s.id === id || s === id); if (i >= 0) signs.splice(i, 1); }
  function lookForSigns(u) {
    if (u.job?.type === 'cower' || u.surrendered || u.sees || u.call !== undefined) return; const loop = u.tele && !u.style.plan; if (loop && (!figs.size || u.K.fly || !B.tele.tele?.awake(u))) return; const ey = u.y + (u.K.fly ? 0 : u.K.eye), dim = clamp((world.light?.() ?? .8) * 1.4 + (u.lamp > .5 ? .5 : 0), .25, 1);
    for (let i = signs.length - 1; i >= 0; i--) {
      const s = signs[i]; if (now() - s.t > s.life) { signs.splice(i, 1); continue; } if (s.seen.has(u.id) || loop && s.kind !== 'figure') continue; const d = Math.hypot(s.x - u.x, s.z - u.z), glow = s.kind === 'fire' ? lerp(2, 1, dim) : dim; if (d > s.see * glow || d > 2.5 && Math.abs(wrap(yawTo(u, s) - u.yaw - (u.scan || 0))) > u.K.fov) continue;
      /* MENDER: a thing does not hide itself: he looks at the side that is turned to him, not at the middle behind its own chest */ const own = Math.min(d * .5, OWN[s.kind] ?? 0) / (d || 1), wx = s.x + (u.x - s.x) * own, wz = s.z + (u.z - s.z) * own; B.work += 2; if (world.sight(u.x, ey, u.z, wx, s.y + .4, wz, s.kind === 'fire') > (s.kw > 1500 ? .97 : .75)) continue; /* PLAYTEST: its own smoke does not hide a fire, it shows it */ s.seen.add(u.id); if (loop) { B.tele.flag(u, s.x, s.z, 3, .6); return; } if (s.kind === 'fire' || !s.known || s.kind === 'moved' || s.kind === 'door' || s.kind === 'figure') B.plan.sign(u, s, d); return;
    }
    // blood and boot prints: the same track the dog smells, but it has to be in front of his feet
    if (u.job?.type === 'track' || W.phase === 'contact' || now() - (u.trackLost ?? -99) < 40) return; const p = trailNear(u, 6, p => p.blood ? now() - p.t < 600 : p.mud && now() - p.t < 420 * clamp(p.build?.press ?? 1, .6, 1.8) && Math.hypot(p.x - u.x, p.z - u.z) < 3.2 * dim * clamp(p.build?.press ?? 1, .7, 1.5)); /* BODY: a deep print keeps longer and shows from farther */ if (!p || Math.abs(wrap(yawTo(u, p) - u.yaw - (u.scan || 0))) > 1.1) return;
    why('sign', null, { kind: p.blood ? 'blood' : 'track' }); B.raise(p.blood ? 2 : 1); report(u, p.x, p.z, 10 + Math.min(80, (now() - p.t) * 1.2), .5); talk.say(u.name, p.blood ? `Blood, ${talk.place(p.x, p.z).at}. Fresh. Following it.` : `Boot prints, ${talk.place(p.x, p.z).at}. Not ours. ${p.build && u.K.person ? B.build?.read(p.build) || '' : ''}`.trim(), 'prints', 8); B.plan.track(u, p.n, p.blood ? 'blood' : 'prints');
  }

  // ---------------------------------------------------------------- ears
  // How well this unit hears something right now: metres it carries to him, after walls, wind and whatever is loud beside him.
  function carry(u, n, dx, dz, d) {
    const shot = SHOTS.has(n.kind); if (u.maskT === undefined || now() - u.maskT > .5) { u.maskT = now(); u.mask = world.mask ? world.mask(u.x, u.z, u) : 0; } const mask = shot || BIG[n.kind] ? (d < 60 ? 0 : Math.min(.3, u.mask)) : u.mask;
    const along = d > .1 ? -(dx * wind.x + dz * wind.z) / d : 0, blow = along > 0 ? 1 + .25 * wind.w * along : 1 + .35 * wind.w * along;                     // sound carries down the wind
    if (u.earAt === undefined || now() - u.earAt > 2) { u.earAt = now(); u.wood = world.biome?.(n.x, n.z)?.hear ?? 1; }
    return n.loud * (u.ears ?? u.K.hear) * (BIG[n.kind] || shot ? 1 : u.wood) * (u.inside ? .6 : 1) * (u.helmet ? .85 : 1) * (u.lost ? 0 : 1) * blow * (1 - mask);
  }
  // W.high: the floor, above or below, on which somebody saw or heard him last.
  function high(S, x, z, u, how) {
    const was = W.high; if (!S) { if (was && how === 'eye') W.high = null; return; } W.high = { S, x, z, t: now(), t0: was?.S === S ? was.t0 : now(), by: u, how }; if (was?.S === S || W.alert < 2 && how === 'ear') return; const at = S.name === 'upstairs' ? 'upstairs in the house' : S.name === 'loft' ? 'up in the loft' : 'down in the cellar';
    B.later(.6, () => talk.say(u.K.person ? u.name : u.tele?.op?.name || 'WARDEN', how === 'eye' ? talk.pick([`He is ${at}!`, `There! ${at[0].toUpperCase() + at.slice(1)}!`]) : talk.pick([`He is ${at}. I can hear him.`, `Somebody is ${at}.`]), 'high' + S.name, 14));
  }
  // MENDER: a quiet word said to a man is no noise in the wood. Whoever stands near enough and has no barrel before his face stops, turns to you and hears you out (u.heed), before he decides
  // whether to shout. It is patience, not trust: a raised gun ends it, and so does talk that wins nothing. A frightened or half won man has more of it, an officer hardly any.
  function word(n) {
    const P = B.player; if (!P || (P.aim || 0) > .5 || W.alert >= 3 || W.phase === 'contact') return 0; let some = 0;
    for (const u of units) {
      if (!u.alive || !u.K.person || u.out_ || u.tied || u.asleep || u.surrendered || u.foe) continue; const d = Math.hypot(n.x - u.x, n.z - u.z); if (d > n.loud || d > 2.5 && world.sight(u.x, u.y + u.K.eye, u.z, n.x, n.y ?? u.y + 1.4, n.z) > .85) continue;
      if (u.heedAt === undefined || now() - u.heedAt > 240) u.heedAt = now(); const long = (u.kind === 'officer' ? 9 : 32) + 60 * (u.trust || 0) + 20 * (1 - (u.nerve ?? .5)); if (now() - u.heedAt > long) continue; const first = !(now() < u.heed); some++; u.heed = Math.min(now() + 12, u.heedAt + long);
      if (u.call !== undefined) { u.call = undefined; B.emit('callCut', { unit: u }); } u.sees = false; u.aware = Math.min(u.aware, .85); know(u, n.x, n.z, 1); B.plan.order(u, { order: 'look', at: { x: n.x, z: n.z }, for: u.heed - now() }); if (first) talk.mutter(u, talk.pick(['Who is that? Stay where you are.', 'Hold it. Let me see your hands.', 'Hey. ... What do you want?']), 'heed', 14);
    }
    return some;
  }
  function hear(n) {
    const shot = SHOTS.has(n.kind), lure = n.kind === 'lure', mine = !n.by || n.by === 'you' || n.by === B.player || n.by === world.ctx?.player /* MENDER: what the matter system calls you */, low = n.kind === 'voice' && n.loud <= 14; if (low && mine) { const w = word(n); if (w) return w; } if (shot && mine && !n.civ) { mem.firedT = now(); mem.firedAt = { x: n.x, z: n.z }; } let heard = 0, first = null, firstA = 0, fd = 1e9, near = null, nd = 1e9;
    if (lure && mem.lureOff) { if (now() - (mem.lureT ?? -99) > 20) talk.say('WARDEN', 'Noisemaker again. Hold your posts.', 'lureoff', 15); mem.lureT = now(); return 0; }
    const quiet = (low || QUIET.has(n.kind)) && W.alert < 1; let who = null;
    // the October rule: one bird gun far off, in daylight, is only October
    const bird = shot && (n.civ ?? (n.by === 'you' ? B.player?.civ ?? 0 : 0)) >= .6 && W.alert < 2 && (world.light?.() ?? .8) > .3 && Math.hypot(n.x - B.home.x, n.z - B.home.z) > 450 && (now() - huntT > 600 || huntN < 1);
    for (const u of units) {
      if (!u.alive || !u.K.hear || u.hacked || u.out_ || u.tied || u.tele?.mode === 'mine') continue; const dx = n.x - u.x, dz = n.z - u.z, d = Math.hypot(dx, dz), bent = (world.bend?.(u, 'hear') ?? 1) * (u.wits ?? 1), ear = (u.ears ?? u.K.hear) * bent; if (d > n.loud * ear * 1.3) continue; const c = carry(u, n, dx, dz, d) * bent; if (d > c) continue; if (u.tele) { if (!(u.K.nose && Math.hypot(u.out.moveX, u.out.moveZ) > .1 && !shot)) { heardX.x = n.x + (eyes() - .5) * d * .25; heardX.z = n.z + (eyes() - .5) * d * .25; heardX.kind = n.kind; heardX.from = n.from || (n.kind === 'stone' && mine && B.player && d < 40 ? B.player : null); B.tele.heard(u, heardX); } if (!shot || u.style.lost) continue; }
      heard++; const newOne = !first; if (newOne) { first = u; fd = d; } if (u.K.person && u.kind !== 'officer' && d < nd && !u.sees && (!u.job || ['patrol', 'post', 'hold', 'idle'].includes(u.job.type))) { nd = d; near = u; }
      const q = clamp(1 - d / c), sig = lerp(.3, .1, q), a = Math.atan2(dx, -dz) + (eyes() - .5) * sig * 2, _ = newOne && (firstA = a), rr = d * (1 + (eyes() - .5) * .5), gx = u.x + Math.sin(a) * rr, gz = u.z - Math.cos(a) * rr;
      know(u, gx, gz, 4 + d * .22); if (!u.sees) { u.lookAt = { x: gx, z: gz }; u.lookT = shot ? 6 : 3.5; } if (shot && d < 120) u.suppressed = Math.min(1, u.suppressed + .06); if (shot && u.asleepish) u.asleepish = 0;
      if (B.net(u) && heard <= 5 && !quiet) { belief.ray(u.x, u.z, (a + TAU) % TAU, sig, rr, Math.max(5, d * .2), n.kind === 'foot' ? .5 : .8); W.clueAt = now(); }
    }
    if (!heard) return 0; const k = first.know;
    if (quiet) { who = units.find(v => v.alive && v.K.person && v.job?.type === 'look' && Math.hypot(v.job.goal.x - n.x, v.job.goal.z - n.z) < 16) || near || first; if (who.K.person) { if (mine) { F.d = nd < 1e9 ? nd : fd; meter.cause ||= 'sound'; } mem.stones ||= []; if (n.kind === 'stone' || n.kind === 'whistle' || n.kind === 'knock') { mem.stones = mem.stones.filter(t => now() - t < 240); mem.stones.push(now()); if (mem.stones.length === 4 && W.relay) { talk.adapt('stones', 'That is four little noises in as many minutes. Somebody is throwing stones. Look the other way.'); B.raise(1); return heard; } } wonder(who, who.know.x, who.know.z, who.know.r, 'ear', n.kind !== 'foot' && n.kind !== 'brush' && n.kind !== 'cloth'); if (mine && who.itch >= 2) why('sound', { d: nd < 1e9 ? nd : fd }, { kind: n.kind, floor: n.floor }); } return heard; }
    // From which floor? A shot in the window, or steps over his head: whoever is near enough can tell.
    if (mine && Number.isFinite(n.y) && Math.hypot(n.x - B.home.x, n.z - B.home.z) < 90) { const S = B.storeys.at(n.x, n.z, n.y + .2); if (S) { let w = null; for (const u of units) if (u.alive && u.K.person && !u.out_ && !u.tied) { const d = Math.hypot(u.x - n.x, u.z - n.z); if (shot ? d < 80 : d < 13 && d < n.loud * 1.2 && B.storeys.over(u.x, u.z).some(q => q.of === S.of)) { w = u; break; } } if (w) high(S, n.x, n.z, w, 'ear'); } }
    if (mine && W.alert < (shot ? 2 : 1)) why('sound', { d: fd }, { kind: n.kind, floor: n.floor });
    if (bird) { huntT = now(); huntN++; B.raise(1); talk.say(first.name, "Shotgun, way out. Somebody's after birds.", 'birds', 20); return heard; }
    if (shot) {
      B.raise(2); mem.shots++; W.contactAt = Math.max(W.contactAt, now() - 6); const T = B.net(first) ? belief.peak : k, far = Math.hypot(T.x - B.home.x, T.z - B.home.z);
      const old = mem.spots.find(s => Math.hypot(s.x - T.x, s.z - T.z) < 40); if (old) { old.n++; old.t = now(); old.x = lerp(old.x, T.x, .4); old.z = lerp(old.z, T.z, .4); } else { mem.spots.push({ x: T.x, z: T.z, n: 1, t: now() }); if (mem.spots.length > 6) mem.spots.shift(); }
      talk.say(first.name, `Shot! ${far > 180 ? 'Long gun, ' : ''}${far < 180 && talk.place(T.x, T.z).d < 40 && talk.place(T.x, T.z).id ? talk.place(T.x, T.z).at : compass(firstA)}!`, 'shot', 7); if (mine && B.tele?.on && W.relay) { const q = Math.hypot(n.x - B.home.x, n.z - B.home.z); if (q > 45 && q < 260) { const e = B.rand() * 11, a = B.rand() * 6.283; mem.rifle = { x: n.x + Math.cos(a) * e, z: n.z + Math.sin(a) * e, t: now() }; } } /* RIDERS: many ears hear one shot: for 90 s the search keeps to within 14 m of where it fell (plan.js) */ if (mine && fd > 140) { if (now() - (mem.longT ?? -999) > 200) mem.long0 = now(); mem.longT = now(); for (const b of units) if (!b.alive && b.K.person && now() - b.deadT < 1.5) b.byFar = true; }
      if (W.relay && far > 150 && !mem.sniper) { mem.sniper = true; B.later(2.5, () => { const p = belief.peak, f = Math.hypot(p.x - B.home.x, p.z - B.home.z); talk.adapt('sniper', `Rifleman, bearing ${say3(bearing(B.home.x, B.home.z, p.x, p.z))}, about ${Math.round(f / 50) * 50} metres, ${talk.place(p.x, p.z).at}. Stay off the open ground. Keep a wall between you and that hill.`); }); }
      else if (W.relay && old && old.n === 3) talk.adapt('spot', `Same firing point again, ${talk.place(old.x, old.z).at}. He likes that spot. Send two around behind it.`);
    } else if (lure) {
      B.raise(1); const again = mem.lureAt && now() - mem.lureT < 40 && Math.hypot(mem.lureAt.x - n.x, mem.lureAt.z - n.z) < 15; mem.lureT = now(); mem.lureAt = { x: n.x, z: n.z }; if (again) return heard;
      mem.lures++; const c = mem.lures; talk.say(first.name, c > 1 ? 'There it is again. Different place.' : 'You hear that? Going to look.', 'lure', 5); if (c === 2) B.later(45, () => { if (!mem.lureOff) { mem.lureOff = true; talk.adapt('lures', 'Second noisemaker. He wants you to walk to it. Ignore the noise and watch the other side.'); } });
    } else if (n.kind === 'glass' || n.kind === 'explosion' || n.kind === 'collapse' || n.kind === 'crash') { B.raise(n.kind === 'glass' ? 1 : 2); talk.say(first.name, `${{ glass: 'Glass breaking', explosion: 'Explosion', collapse: 'Something came down', crash: 'Crash' }[n.kind]}, ${talk.place(k.x, k.z).at}!`, n.kind, 6); if (n.kind !== 'glass') B.nerve.shock(n.x, n.z, n.kind === 'explosion' ? 60 : 25, .35); }
    else if (n.kind === 'engine') { B.raise(1); talk.say(first.name, `Engine, ${compass(bearing(first.x, first.z, k.x, k.z))}.`, 'engine', 20); }
    else if (n.kind === 'tree') { B.raise(1); talk.say(first.name, `Tree came down ${talk.place(k.x, k.z).at}. There is no wind for that.`, 'tree', 20); }
    else if (n.kind === 'saw' || n.kind === 'chop') { B.raise(1); talk.say(first.name, `Somebody is cutting wood ${talk.place(k.x, k.z).at}.`, 'saw', 25); }
    else if (n.kind === 'groan' || n.kind === 'body') { B.raise(1); talk.say(first.name, `Somebody is hurt ${talk.place(k.x, k.z).at}. Not one of ours.`, 'groan', 20); }
    else { B.raise(1); talk.say(first.name, n.kind === 'foot' ? `Footsteps, ${talk.place(k.x, k.z).at}?` : `Noise ${talk.place(k.x, k.z).at}.`, 'foot', 14); }
    return heard;
  }
  // A jay or a squirrel. It never says where you are, only that something moved: men in 60 m look, twice in a minute they come.
  function wild(e) {
    if (e.act !== 'scold' && e.act !== 'flush') return; const r = e.r || 60; let any = null; for (const u of units) if (u.alive && u.K.person && !u.sees && !u.out_ && dist(u, e.pos) < r && (e.by === 'you' || e.by === undefined || e.by !== u)) { any ||= u; u.lookAt = { x: e.pos.x, z: e.pos.z }; u.lookT = 5; know(u, e.pos.x, e.pos.z, 14); } if (!any) return;
    if (birdAt && now() - birdAt.t < 60 && now() - birdAt.t > 3 && dist(birdAt, e.pos) < 40 && W.alert < 1) { B.raise(1); report(any, e.pos.x, e.pos.z, 16, .35); if (e.by === 'you' || !e.by) why('bird', null, { animal: e.animal }); talk.say(any.name, `Birds are up ${talk.place(e.pos.x, e.pos.z).at}. Twice. Somebody walks there.`, 'bird', 15); } else talk.mutter(any, talk.pick(['Loud bird.', "What's got into him."]), 'bird', 10); birdAt = { x: e.pos.x, z: e.pos.z, t: now() };
  }
  // A bearing from a receiver: {x, z, angle, sigma, id, what?}
  function rf(b) {
    if (!W.relay) return; /* PLAYTEST: on a quiet hill the first bearing is a question, not an alarm: you hear that they listen, and have ten seconds or so to go dark. Before this the loud kit was known six seconds after the van's door. */ if (!(Math.abs(now() - (mem.rfT ?? -99)) < 45)) mem.rf0 = now(); mem.rfT = now(); if (W.alert < 1 && now() - mem.rf0 < lerp(16, 8, B.difficulty)) { belief.ray(b.x, b.z, b.angle, Math.max(.05, b.sigma * 2), 0, 0, .35); talk.say('WARDEN', `Something is sending, ${say3(b.angle)} from ${b.id === 'uav' ? 'the big bird' : 'the mast'}. Listening. Once more and I have a line.`, 'rf0', 30); return; }
    belief.ray(b.x, b.z, b.angle, Math.max(.03, b.sigma * 1.25), 0, 0, .8); W.clueAt = now(); mem.rf = now(); mem.fixes = (mem.fixes || 0) + 1; if (W.alert < 1 || belief.peak.r < 45 && !mem.fixTold) { if (belief.peak.r < 45) mem.fixTold = true; why('radio', { d: 0 }, { what: b.what }); } B.raise(1); B.emit('fix', { cause: 'radio', x: b.x, z: b.z, what: b.what });
    talk.say('WARDEN', belief.peak.r < 45 ? `Emitter, ${talk.place(belief.peak.x, belief.peak.z).at}. ${b.what ? 'It is a ' + b.what + '.' : ''}` : `Emitter, bearing ${say3(b.angle)} from ${b.id === 'mast' ? 'the mast' : b.id === 'uav' ? 'the big bird' : 'the ' + (b.name || b.id)}.`, 'rf', 14);
  }
  // Negative evidence: units look at likely cells in their view; empty ground loses probability. A few units per call.
  let lk = 0; function lookAround(n) {
    if (!W.relay || !belief.live) return; const L = units.length; for (let c = 0; c < n; c++) {
      const u = units[lk++ % L]; if (!u || !u.alive || u.blind || u.loop || u.hacked || !u.on || u.out_ || u.tied || !B.net(u) || u.K.battery || u.tele && !u.style.plan) continue; const R = u.kind === 'uav' ? 110 : u.K.range * .55, m = u.kind === 'uav' ? 12 : 7, ey = u.y + (u.K.fly || u.K.fixed ? 0 : u.K.eye);
      for (let i = 0; i < m; i++) { const a = u.kind === 'uav' ? rand() * TAU : u.yaw + (u.scan || 0) + (rand() - .5) * u.K.fov * 1.3, r = Math.sqrt(rand()) * R, x = u.x - Math.sin(a) * r, z = u.z - Math.cos(a) * r; if (belief.at(x, z) < 1e-6) continue; B.work += 2; const s = world.sight(u.x, ey, u.z, x, world.height(x, z) + .7, z); belief.clear(x, z, clamp(.75 * (1 - s) * (1.1 - r / R) * (u.K.thermal ? 1.2 : 1), 0, .85)); }
      if (u.K.person) belief.clear(u.x, u.z, .8);
    }
  }
  return {
    sense, look, hear, wild, rf, calls, know, report, wonder, why, sign, clearSign, signs, trail, point, get head() { return head; }, lookAround, meter, wind, carry,
    star(x, z) { stars.push({ x, z, t: now() }); }, stars,
    // ENEMIES (aim.js, rule 10): which part of you he can see from where he stands: chest first, then hips, then the head. Three looks, only when he is about to fire.
    parts(u) { const P = P_; if (!P || !P.alive && P.alive !== undefined) return null; const st = clamp(P.stance || 0), veh = P.vehicle, K = u.K, eyeY = u.y + (K.fly || K.fixed ? 0 : K.eye * (1 - .35 * u.out.crouch)), H = veh ? PARTS_CAR : [lerp(1.3, .3, st), lerp(.95, .18, st), lerp(1.6, .34, st)]; let n = 0, y = null, head = false; B.work += 3;
      for (let i = 0; i < 3; i++) { const ty = P.y + H[i]; if (world.sight(u.x, eyeY, u.z, P.x, ty, P.z) < .5) { n++; if (y === null) { y = ty; head = i === 2; } } } return { n, y: y ?? P.y + H[0], head }; },
    // Straw men (world.figures): a warm one is a person to the heat cameras, a cold one only to eyes. One that was moved is a new one.
    figures(L) { if (!L.length && !figs.size) return; for (const [id, o] of figs) if (!L.some(f => f.id === id)) { const i = signs.indexOf(o.sign); if (i >= 0) signs.splice(i, 1); figs.delete(id); } for (const f of L) { const o = figs.get(f.id); if (o && Math.hypot(o.x - f.x, o.z - f.z) < 2.5 && o.warm === f.warm) continue; if (o?.sign) { const i = signs.indexOf(o.sign); if (i >= 0) signs.splice(i, 1); } const s = sign({ kind: 'figure', key: f.id, x: f.x, y: f.y, z: f.z, beyond: f.beyond, by: 'you' }); figs.set(f.id, { x: f.x, z: f.z, warm: f.warm, sign: s }); if (f.warm) hot.push({ x: f.x, z: f.z, t: now(), shape: 'person', life: 1800 }); } },
    // MENDER: your car, left standing (world.vans). Until now nothing ever told them of it, though everything they do when they find it was there. What hides it says so by what it looks like: they walk past boughs until they stand before them.
    vans(L) { for (const [id, o] of vans) if (!L.some(f => f.id === id)) { clearSign(o); vans.delete(id); } for (const f of L) { const o = vans.get(f.id); if (o && Math.hypot(o.x - f.x, o.z - f.z) < 3 && o.see === f.see && signs.includes(o)) { o.warm = f.warm; o.t = now(); continue; } if (o) clearSign(o); vans.set(f.id, sign({ kind: 'van', key: f.id, x: f.x, y: f.y, z: f.z, see: f.see, warm: f.warm, by: 'you' })); } },
    flare(x, z, o) { hot.push({ x, z, t: now(), ...o }); if (hot.length > 12) hot.shift(); }, hot,
    reset() { told.t = -99; told.who.clear(); figs.clear(); vans.clear(); hot.length = signs.length = trail.length = 0; head = 0; lastX = 1e9; whyT = -99; whyWas = ''; birdAt = null; huntT = -9999; huntN = 0; meter.v = 0; meter.who = null; Object.assign(cover, { warned: 0, v: 0, until: 0, off: null, ask: null, papers: -999 }); },
  };
}
