// Each body: how it walks, looks, hides, shoots and what it does with its hands. Reads only its own memory and the shared belief.
import { clamp, dist, lerp, TAU, turn, wrap, yawTo } from './util.js'; import { ROW } from '../nav.js';

const COVERED = new Set(['ambush', 'suppress', 'hold', 'guard', 'hide', 'angle', 'bound', 'flank', 'retreat']), RUN = new Set(['retreat', 'bound', 'flank', 'hunt', 'flee', 'douse']), READY = new Set(['suppress', 'hide', 'rescue', 'wake']), WATCH = new Set(['overwatch', 'guard', 'hold', 'angle']);

export function createSquad(B) {
  const { world, units, W, mem, belief, nav, talk, rand, plan, home, storeys, aim } = B, now = () => B.clock, sv = { x: 0, z: 0 }; let shooters = 0;

  // ---------------------------------------------------------------- one frame of one body
  function act(u, dt) {
    const o = u.out; o.fire = false; o.reload = u.reloadT > 0; o.moveX = o.moveZ = 0; o.say = null; o.act = null; o.lean = 0; o.alert = u.sees ? 1 : W.alert / 3; u.suppressed = Math.max(0, u.suppressed - dt * .35); u.lookT = Math.max(0, u.lookT - dt); u.jobT += dt; if (u.coverT && now() > u.coverT) u.coverT = 0;
    if (u.K.fixed) { u.sweep += dt * .35; u.yaw = u.K.battery ? u.baseYaw : u.baseYaw + Math.sin(u.sweep) * u.sweepR; if (u.sees && !u.K.battery) u.yaw = turn(u.yaw, yawTo(u, u.seen), dt * 1.2); o.yaw = u.yaw; return; }
    if (u.tele && !u.hacked && !(u.job && (u.job.ordered || u.job.type === 'track' && u.style.touch))) { if (B.tele.move(u, dt)) return; }
    if (u.K.fly) return fly(u, dt);
    if (u.hacked) return hostile(u, dt);
    if (u.out_ || u.tied || u.held) return lying(u, dt);
    if (u.K.machine && (!u.on || u.lost)) { o.act = 'off'; o.aim = 0; return; }
    if (u.foe) return against(u, dt, u.foe);          // WORLD: he takes one of his own for an enemy (doubt.js)
    if (u.vault) return vaulting(u, dt); if (u.op && B.tele.sitter(u, dt)) return; if (u.rest && B.duty.act(u, dt)) return; /* RIDERS: he sits in the house */
    const J = u.job; let wantYaw = null, hurry = false;
    if (J) switch (J.type) {
      case 'patrol': patrol(u, dt); break;
      case 'post': if (!u.goal && u.post) u.goal = u.post; if (u.arrived && u.post) { u.sweep += dt * .4; wantYaw = (u.post.yaw ?? u.yaw) + Math.sin(u.sweep) * .6; pass(u, dt); } break;
      case 'look': case 'investigate': case 'search': case 'check': hurry = J.type === 'search' && W.alert >= 2 && dist(u, u.goal || u) > 25 || J.type === 'check' && (W.alert >= 2 || J.help); if (J.help && u.arrived) { const q = units.find(v => v !== u && v.alive && v.job?.pinned && dist(u, v) < 3); if (!q) { u.job = null; return; } wantYaw = yawTo(u, q); u.out.act = 'treat'; if ((J.helpT = (J.helpT || 0) + dt) > 5) { u.out.act = ''; u.job = null; B.plan.order(q, { order: 'loose' }); return; } break; } if (u.arrived) wantYaw = poke(u, dt, J); break;
      case 'take': wantYaw = B.arrest.step(u, dt, J); if (!u.job) return; hurry = J.run; break;          // RIDERS: he goes up to you, he does not shoot
      case 'track': wantYaw = follow(u, dt, J); break;
      case 'line': if (u.arrived) { u.sweep += dt * 1.3; wantYaw = J.yaw + Math.sin(u.sweep) * .7; } break;
      case 'fix': case 'robot': case 'douse': case 'wake': case 'rescue': case 'errand': case 'order': hurry = J.type === 'rescue' || J.type === 'wake' || J.type === 'douse' || !!J.follow && !!u.goal && dist(u, u.goal) > 9; wantYaw = work(u, dt, J); if (!u.job) return; break;
      case 'surrender': o.act = 'handsup'; o.crouch = Math.min(1, o.crouch + dt * 3); o.aim = 0; if (now() - u.know.t < 6) wantYaw = yawTo(u, u.know); u.goal = null; break;
      case 'cower': o.act = 'cower'; o.crouch = 1; o.aim = 0; break;
      case 'flee': case 'leave': hurry = J.type === 'flee'; if (u.arrived) { if (J.type === 'leave') { u.left = true; B.emit('unitLeft', { unit: u }); u.job = null; u.goal = null; } else { J.type = 'cower'; } } break;
    }
    if (RUN.has(J?.type)) hurry = true; else if (READY.has(J?.type)) hurry ||= !u.arrived; else if (WATCH.has(J?.type)) hurry = !u.arrived && W.alert >= 2;
    const seen = now() - u.seen.t < 4 ? u.seen : null, fighting = seen || u.sees || !!u.aim?.decoy; walk(u, dt, J, hurry, fighting);
    // where to look
    const mv = Math.hypot(o.moveX, o.moveZ), sc = u.sees || W.alert > 1 ? .7 : .45;
    if (fighting && !u.running) wantYaw = yawTo(u, u.sees ? u.seen : aim.look(u, lk));          /* ENEMIES: lost for a moment, he looks where you would come out */ else if (u.coverT && u.coverAt) wantYaw = yawTo(u, u.coverAt); else if (u.lookT > 0 && u.lookAt && !u.running) wantYaw = yawTo(u, u.lookAt); else if (J?.face && (u.arrived || J.type === 'suppress')) { u.sweep += dt * .7; wantYaw = yawTo(u, J.face) + Math.sin(u.sweep) * .35; } else if (mv > .2) { u.sweep += dt * .8; wantYaw = Math.atan2(-o.moveX, -o.moveZ); u.scan = Math.sin(u.sweep) * (u.trail ? sc * 1.3 : sc); }
    if (mv <= .2 || fighting || u.lookT > 0) u.scan = 0; if (wantYaw !== null && wantYaw !== undefined) u.yaw = fighting && u.K.machine && !u.tele ? aim.slew(u, wantYaw, dt) : turn(u.yaw, wantYaw, dt * (fighting ? 5 : W.alert ? 3.4 : 2.2) * u.style.turn);          /* ENEMIES: a turret has a top speed and runs past */ o.yaw = u.yaw; o.scan = u.scan || 0;
    lampOf(u, dt); stance(u, dt, J, mv, hurry, fighting, seen);
  }
  // Lamps come on in the dark, and go off when somebody out there shoots at lamps.
  function lampOf(u) { if (!u.K.person) return; const L = world.light?.() ?? .8, need = (L < (u.bright ? .5 : .24) || W.dark && L < .6) && !u.tubes, off = now() - (u.shotAtT ?? -99) < 25 || mem.sniper && W.phase === 'contact' || u.job?.type === 'hide' || u.running; u.lamp = need && !off ? 1 : 0; u.out.lamp = u.lamp; }

  // Behind something: down when he must be, up or round the corner when he may be.
  function stance(u, dt, J, mv, hurry, fighting, seen) {
    const o = u.out, G = u.goal, inCover = u.arrived && J && COVERED.has(J.type), scared = u.K.person && B.nerve.shaken(u); u.peek -= dt; if (u.peek < -(scared ? 3.4 : 2.2)) u.peek = (scared ? .5 : .9) + rand() * 1.6;
    const push = u.coverT > 0, ducked = inCover && !push && (u.reloadT > 0 || u.suppressed > .7 || J.type === 'hide' || J.type === 'retreat' || u.peek < 0 && (u.sees || scared)) || u.K.person && !inCover && u.suppressed > .85 && !hurry; const flat = u.K.person && u.suppressed > .92 && !inCover && !hurry && u.fear > .3; if (u.K.person) o.prone += ((flat ? 1 : 0) - o.prone) * Math.min(1, dt * 4);
    // a trunk or a corner: he steps out to one side and back, instead of standing up over it
    if (inCover && G?.high && G.cx !== undefined && u.K.person && J.type !== 'hide' && !o.moveX && !o.moveZ) {
      const T = seen || J.face || u.know, dx = T.x - G.cx, dz = T.z - G.cz, d = Math.hypot(dx, dz) || 1; if (u.side === undefined || u.peek < -2 && rand() < dt * .5) { const l = side(G, dx / d, dz / d, 1), r = side(G, dx / d, dz / d, -1); u.side = l && (!r || (u.id.length + Math.floor(now() / 9)) % 2) ? 1 : r ? -1 : 0; }
      const out = !ducked && u.side && (fighting || J.type === 'suppress' || push), w = (G.cr || .3) + .3, px = out ? G.cx - dx / d * .25 - dz / d * u.side * w : G.x, pz = out ? G.cz - dz / d * .25 + dx / d * u.side * w : G.z, ex = px - u.x, ez = pz - u.z, e = Math.hypot(ex, ez); const k = u.step ||= { x: 0, z: 0, t: 0, shut: 0, tries: 0 };
      // something is in the way of that step (a crate, a friend, a wall): half a second is enough to notice. Try the other side, else lean from where he stands.
      if (e > .08 && e < 2.4 && now() > k.shut) { const v = Math.min(1.7, e * 5); o.moveX = ex / e * v; o.moveZ = ez / e * v; if ((u.x - k.x) ** 2 + (u.z - k.z) ** 2 > .01) { k.x = u.x; k.z = u.z; k.t = 0; } else if ((k.t += dt) > .5) { k.t = 0; o.moveX = o.moveZ = 0; if (out && k.tries++ % 2 === 0) { u.side = -u.side; k.shut = now() + .3; } else k.shut = now() + 5; } } else k.t = 0; o.lean = out ? -u.side * .8 : 0; o.crouch += ((ducked ? .8 : .25) - o.crouch) * Math.min(1, dt * 5);
    } else o.crouch += ((ducked ? 1 : inCover ? .55 : J?.type === 'flank' && mv > .2 ? .35 : J?.type === 'surrender' || J?.type === 'cower' || o.act === 'treat' || o.act === 'wake' ? 1 : 0) - o.crouch) * Math.min(1, dt * 5);
    if (!u.running && J?.type !== 'surrender' && J?.type !== 'cower' && !u.gunDown) o.aim += ((J?.type === 'take' ? (J.near || o.act ? 0 : 1) : fighting || push || J?.type === 'suppress' && u.arrived || W.phase === 'contact' && !hurry && !o.act ? 1 : W.alert >= 2 && !o.act ? .4 : 0) - o.aim) * Math.min(1, dt * 6); else o.aim = Math.max(0, o.aim - dt * 6);
    if (!u.gunDown && !u.running && J?.type !== 'surrender' && !(J?.type === 'cower')) shoot(u, dt, ducked, mv, seen);
  }
  const side = (G, dx, dz, s) => { const w = (G.cr || .3) + .5; return !world.blocked(G.cx - dz * s * w, G.cz + dx * s * w, .3); };

  // ---------------------------------------------------------------- feet
  function arrive(u) { u.arrived = true; u.settled = Math.hypot(u.goal.x - u.x, u.goal.z - u.z) + 2.6; u.wpTry = 0; u.path = null; u.way = null; u.wait = 0; u.stuckN = 0; if (u.job?.type === 'flank' && !u.job.told) { u.job.told = true; talk.say(u.name, 'In position.', 'inpos', 8); } }
  // His goal is on another floor, or he is: first the stairs, then up or down them, then on over that floor. Gives the goal for the ordinary way (the foot of the stairs), or true when this function moves him.
  function floors(u, dt, J, hurry, goal) {
    const there = goal.deck || null, here = u.deck || null, o = u.out; let L = u.lift; if (L && L.to !== goal && !L.pts[L.at]?.lift) L = u.lift = null;
    if (!L) {
      if (u.arrived || !here && !there) { if (u.arrived || Math.abs(u.y - (world.ground?.(u.x, u.z) ?? world.height(u.x, u.z))) < 1.1) return goal; }          // (between two floors: down again)
      let pts = null; if (!here && !there) { let k = null, m = 4; for (const S of storeys.list) for (const l of S.links) { const d_ = Math.min(dist(u, l.foot), dist(u, l.top)); if (d_ < m) { m = d_; k = l; } } if (!k) return goal; pts = [{ ...k.foot, lift: true }]; } else
      if (here) { if (here === there) { if (Math.hypot(goal.x - u.x, goal.z - u.z) < .6) { arrive(u); return true; } pts = storeys.path(here, u, goal)?.map((q, i, a) => ({ ...q, on: here, tight: i < a.length - 1 })); } else { const k = storeys.top(here, u); pts = k && [...(storeys.path(here, u, k.top) || []).map(q => ({ ...q, on: here, tight: true })), { ...k.top, tight: true }, { ...k.foot, lift: true }]; } }
      else { const k = storeys.link(there, u); if (!k) { arrive(u); return true; } if (Math.hypot(k.foot.x - u.x, k.foot.z - u.z) > .75) return k.foot; if (J?.storm && !stacked(u, dt, J, k)) return true; pts = [{ ...k.foot, tight: true }, { ...k.top, lift: true }, ...(storeys.path(there, k.top, goal) || []).map((q, i, a) => ({ ...q, on: there, tight: i < a.length - 1 }))]; }
      if (!pts?.length || (u.liftN = (u.liftN || 0) + 1) > 6) { u.liftN = 0; arrive(u); return true; } nav.cancel(u); u.path = u.way = null; u.wantPath = false; B.work += 60; L = u.lift = { pts, at: 0, to: goal, t: 0, best: 1e9 };
    }
    { const q = L.pts[L.at]; if (q?.on && Math.abs(u.y - q.on.y) > 1) { u.lift = null; return true; } }          // he fell, or was pushed
    let q = L.pts[L.at], d = q ? Math.hypot(q.x - u.x, q.z - u.z) : 0; while (q && d < (q.lift || q.tight ? .28 : .42)) { L.at++; L.best = 1e9; L.t = 0; q = L.pts[L.at]; if (q) d = Math.hypot(q.x - u.x, q.z - u.z); }
    if (!q) { u.lift = null; if (here && here === there) { u.liftN = 0; arrive(u); } else if (!there) { u.wantPath = true; u.liftN = 0; } return true; }
    if (d < L.best - .15) { L.best = d; L.t = 0; } else if ((L.t += dt) > 2.4) { u.lift = null; return true; } const v = (hurry && !q.lift ? u.K.run * .7 : u.K.walk * (q.lift ? .85 : 1.1)) * (u.pace ?? 1) * (u.sees ? .5 : 1), m = steer(u, (q.x - u.x) / (d || 1), (q.z - u.z) / (d || 1), v); o.moveX = m.x; o.moveZ = m.z; if (q.lift) o.stairs = Math.sign(goal.deck ? there.y - u.y : -1); return true;
  }
  // Nobody goes up alone: at the foot of the stairs he waits for his partner, a few seconds.
  function stacked(u, dt, J, k) {
    u.stack = (u.stack || 0) + dt; const mates = units.filter(v => v !== u && v.alive && v.job?.storm === J.storm && v.goal?.deck === u.goal.deck), near = mates.some(v => v.deck || v.lift || dist(v, k.foot) < 3.2); o_(u, k); if (u.stack < (mates.length && !near ? 9 : 1.1)) return false; u.stack = 0; if (!J.storm.said) { J.storm.said = true; talk.say(u.name, talk.pick(near ? ['On the stairs. Go.', 'Two going up.', 'Stairs. With me.'] : ['Going up alone.', 'Nobody here. Going up.']).replace('up', u.goal.deck.up ? 'up' : 'down'), 'stairs', 12); } return true;
  }
  const o_ = (u, k) => { u.yaw = turn(u.yaw, Math.atan2(-(k.top.x - u.x), -(k.top.z - u.z)), .08); u.out.moveX = u.out.moveZ = 0; };
  function walk(u, dt, J, hurry, fighting) {
    const o = u.out; let goal = u.goal; if (goal && (u.deck || goal.deck || u.lift)) { goal = floors(u, dt, J, hurry, goal); if (goal === true) return; } let speed = 0; if (goal && u.arrived && Math.hypot(goal.x - u.x, goal.z - u.z) > (u.settled || 2.6)) { u.arrived = false; u.wantPath = true; }
    if (!goal || u.arrived) { u.moveT = 0; u.fromX = u.x; u.fromZ = u.z; return; }
    if (u.wantPath && !nav.pending(u)) { u.wantPath = false; nav.request(u, goal.x, goal.z, J?.risk && now() - W.clueAt < 60 ? plan.riskFrom(W.relay ? W.target : u.know) : null, fighting || u.running ? 3 : hurry ? 2 : 0); }
    const gd = Math.hypot(goal.x - u.x, goal.z - u.z); if (gd < (J?.type === 'patrol' ? 1.1 : .6)) return goal === u.goal ? arrive(u) : undefined;
    if (!u.path) { if (!nav.pending(u) && !u.wantPath) { if (u.pathOk === false || ++u.noWay > 3) { u.noWay = 0; if (gd < 14 && ['search', 'investigate', 'flank', 'look', 'check'].includes(J?.type) && breach(u, dt, goal)) return; arrive(u); } else u.wantPath = true; } return; } u.noWay = 0;
    if (u.way?.more && u.path.length - u.pathAt < 5) nav.extend(u);
    let w = u.path[u.pathAt]; while (w && Math.hypot(w.x - u.x, w.z - u.z) < (w.tight ? .22 : w.keep || w.hop ? .32 : u.pathAt === u.path.length - 1 ? .5 : .7) && u.pathAt < u.path.length) { u.pathAt++; w = u.path[u.pathAt]; if (w?.hop && u.K.person) { startVault(u, w); return; } }
    // no nearer to the next point for a while: skip it if the one after can be walked to, else ask for a new way
    if (w) { const wd = Math.hypot(w.x - u.x, w.z - u.z); if (u.wpAt !== w) { u.wpAt = w; u.wpBest = wd; u.wpT = 0; } else if (wd < u.wpBest - .3) { u.wpBest = wd; u.wpT = 0; } else if ((u.wpT += dt) > 1.8) { u.wpT = 0; u.wpBest = wd; const n = u.path[u.pathAt + 1]; if (n && !n.hop && nav.free(u.x, u.z, n.x, n.z, u.K.walker)) { u.pathAt++; w = n; } else if (++u.wpTry > 3) { u.wpTry = 0; return arrive(u); } else u.wantPath = true; } }
    if (!w) { if (u.way?.more) return; if (gd < 4 || u.pathOk === false) { if (u.pathOk === false && gd > 1.6 && gd < 9 && ['search', 'investigate', 'flank', 'look', 'check'].includes(J?.type) && breach(u, dt, goal)) return; return arrive(u); } u.wantPath = true; u.path = null; return; }
    let dx = w.x - u.x, dz = w.z - u.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; speed = hurry ? u.K.run * (u.hp < u.maxHp * .5 ? .75 : 1) : W.alert ? u.K.walk * 1.35 : u.K.walk; speed *= u.style.pace * (u.pace ?? 1);
    if (u.tele) speed = u.job ? speed : u.speedTo ?? u.K.walk; else if (u.trail && u.pair?.alive && dist(u, u.pair) < 2.4) speed *= .6; if (J?.type === 'line') speed = u.K.walk * .8; if (u.sees && !RUN.has(J?.type) && J?.type !== 'take') speed *= .55; if (u.suppressed > .6 && J?.type !== 'flee') speed *= .8; const wet = world.depth?.(u.x, u.z) || 0; if (wet > .15) speed *= wet > .5 ? .45 : .7; if (u.wait_ > 0) { u.wait_ -= dt; speed = 0; }
    const v = steer(u, dx, dz, speed); o.moveX = v.x; o.moveZ = v.z; watchStuck(u, dt, speed);
  }
  // Over the wall: hands on it, legs across.
  function startVault(u, w) { const d = Math.hypot(w.x - u.x, w.z - u.z); u.vault = { t: 0, x0: u.x, z0: u.z, y0: u.y, x1: w.x, z1: w.z, T: Math.max(.7, d / 1.7), h: .75 }; B.emit('unitVault', { unit: u }); }
  function vaulting(u, dt) { const v = u.vault, o = u.out; v.t += dt; const k = clamp(v.t / v.T), e = k * k * (3 - 2 * k); v.x = lerp(v.x0, v.x1, e); v.z = lerp(v.z0, v.z1, e); v.lift = Math.sin(k * Math.PI) * v.h; o.act = 'vault'; o.actK = k; o.crouch = .5; o.moveX = (v.x - u.x) / Math.max(dt, .001); o.moveZ = (v.z - u.z) / Math.max(dt, .001); u.yaw = turn(u.yaw, Math.atan2(-(v.x1 - v.x0), -(v.z1 - v.z0)), dt * 6); o.yaw = u.yaw; if (k >= 1) { u.vault = null; u.pathAt++; } }
  // No way in: kick the door, the board, the barricade.
  function breach(u, dt, g) {
    if (!world.strike || !u.K.person) return false; u.kick ??= { n: 0, t: .5 }; const k = u.kick, d = Math.hypot(g.x - u.x, g.z - u.z) || 1, x = u.x + (g.x - u.x) / d, z = u.z + (g.z - u.z) / d; if (k.n === 0 && !k.said) { k.said = true; talk.say(u.name, talk.pick(['It is blocked. Kicking it in.', 'He shut it from inside. Stand back.']), 'breach', 12); }
    u.out.act = 'kick'; u.yaw = turn(u.yaw, Math.atan2(-(g.x - u.x), -(g.z - u.z)), dt * 5); if ((k.t -= dt) <= 0) { k.t = .95; const hit = world.strike(u, x, z); k.n++; B.emit('unitKick', { unit: u, hit }); if (!hit || k.n > 14) { u.kick = null; return false; } if (k.n % 3 === 0) u.wantPath = true; } return true;
  }
  // Keep a little space: slide around trunks and corners, around each other, and out of doorways where two meet.
  function steer(u, dx, dz, speed) {
    let ax = dx, az = dz; const r = u.K.r, obs = nav.obs?.(u.x, u.z); B.work += 1;
    if (obs) for (let q = 0; q < obs.length; q += ROW) {                                                     // the ground's own list: rounds and boxes near here
      let ex, ez, gap; if (!obs[q]) { ex = u.x - obs[q + 1]; ez = u.z - obs[q + 2]; if (ex > 3 || ex < -3 || ez > 3 || ez < -3) continue; const d = Math.hypot(ex, ez) || .01; gap = d - obs[q + 3] - r; ex /= d; ez /= d; } else continue;
      if (gap > .7 || ex * dx + ez * dz > .25) continue; const k = clamp(.7 - gap, 0, 1.1), s = Math.sign(ex * -dz + ez * dx) || 1; ax += ex * k * .8 - dz * s * k * .8; az += ez * k * .8 + dx * s * k * .8;
    }
    for (const v of units) if (v !== u && v.alive && v.K.ground && Math.abs(v.y - u.y) < 1.6) { const ex = u.x - v.x, ez = u.z - v.z, R = 1 + r + v.K.r, d2 = ex * ex + ez * ez; if (d2 < R * R && d2 > 1e-4 && ex * dx + ez * dz < .2) { const d = Math.sqrt(d2), k = (R - d) * .8; if (d < r + v.K.r + .25 && u.id > v.id && Math.hypot(v.out.moveX, v.out.moveZ) > .3 && !(u.wait_ > -2)) u.wait_ = .7; ax += ex / d * k - dz * k * .5; az += ez / d * k + dx * k * .5; } }
    if (u.wait_ <= 0) u.wait_ = Math.max(-2.01, u.wait_ - .03);
    if (u.nudge > 0) { u.nudge -= .016; ax += u.nx; az += u.nz; } const l = Math.hypot(ax, az) || 1; sv.x = ax / l * speed; sv.z = az / l * speed; return sv;
  }
  function watchStuck(u, dt, speed) {
    if (!speed) return; u.moveT += dt; if (u.moveT < 1.1) return; const moved = Math.hypot(u.x - u.fromX, u.z - u.fromZ); u.fromX = u.x; u.fromZ = u.z;
    if (moved < speed * u.moveT * .2) { u.stuckN++; u.stuckTotal = (u.stuckTotal || 0) + u.moveT; const a = rand() * TAU; u.nudge = .7; u.nx = Math.cos(a) * 1.1; u.nz = Math.sin(a) * 1.1; if (u.stuckN % 2 === 0) u.wantPath = true; if (u.stuckN > 5) { u.stuckN = 0; if (u.job?.type === 'patrol' && u.route) { u.routeAt = (u.routeAt + 1) % u.route.length; setLeg(u); } else arrive(u); } } else u.stuckN = Math.max(0, u.stuckN - 1); u.moveT = 0;
  }
  // His place in the route. The route may have been changed under him (another watch, a save, the mission), so the number is never trusted.
  function legOf(u) { const r = u.route, n = r.length; u.routeAt = ((Math.floor(u.routeAt) || 0) % n + n) % n; const p = r[u.routeAt]; return Array.isArray(p) ? { x: p[0], z: p[1], wait: p[2] } : p; }
  function setLeg(u) { const p = legOf(u); u.goal = { x: p.x, z: p.z, route: true }; u.arrived = false; u.wantPath = true; u.wait = 0; }
  function patrol(u, dt) {
    const r = u.route; if (!r?.length) return; if (!u.goal || !u.goal.route) { let b = u.routeAt, bd = 1e9; r.forEach((p, i) => { const d = Math.hypot((p.x ?? p[0]) - u.x, (p.z ?? p[1]) - u.z); if (d < bd) { bd = d; b = i; } }); if (u.jobT > 1) u.routeAt = b; setLeg(u); }
    if (u.trail && u.pair?.alive && !u.pair.out_ && !u.pair.asleep) { const l = u.pair, gx = l.x + Math.sin(l.yaw) * 2.6 + Math.cos(l.yaw) * 1.3, gz = l.z + Math.cos(l.yaw) * 2.6 - Math.sin(l.yaw) * 1.3; if (Math.hypot(gx - u.goal.x, gz - u.goal.z) > 3.5) { u.goal = { x: gx, z: gz, route: true }; u.arrived = false; u.wantPath = true; } if (u.arrived) pass(u, dt); return; }
    if (u.arrived) { const p = legOf(u); u.wait += dt; u.sweep += dt; u.yaw = turn(u.yaw, (p.yaw ?? u.yaw) + (p.yaw === undefined ? Math.sin(u.sweep * .7) * .02 : Math.sin(u.sweep * .7) * .5), dt * 1.5); pass(u, dt); if (u.wait >= (p.wait || 0) * (u.pair ? 1.2 : 1)) { u.routeAt = (u.routeAt + 1) % r.length; setLeg(u); } }
  }
  // What he does when nothing happens. Small things: they are how you tell him from the next one, and when his ears are busy.
  function pass(u, dt) { if (W.alert || !u.K.person || u.lookT > 0) { u.idle = null; return; }
    if (u.tired > .7) { if (u.idle !== 'doze' && (u.idleT = (u.idleT ?? 4) - dt) <= 0) { u.idle = 'doze'; u.idleT = 40 + 60 * u.tired; } if (u.idle === 'doze') { u.out.act = 'sit'; u.scan = 0; u.wait = Math.max(0, u.wait - dt); u.idleT -= dt; if (u.idleT <= 0) { u.idle = null; u.idleT = 25 / u.tired; u.tired = Math.max(0, u.tired - .15); } return; } }          // WORLD: dead tired: he sits down where he stops, and his head sinks
    u.idleT = (u.idleT ?? 3 + rand() * 14) - dt; if (u.idle) { u.out.act = u.idle; if (u.idleT <= 0) { u.idle = null; u.idleT = 14 + rand() * 30; } } else if (u.idleT <= 0) { u.idle = { smokes: 'smoke', 'checks his phone': 'phone', stretches: 'stretch', 'stamps his feet': 'stamp', talks: 'talk', hums: 'hum', whistles: 'whistle', reads: 'read' }[u.tell] || 'shift'; u.idleT = 5 + rand() * 7; if (u.idle === 'hum' || u.idle === 'whistle' || u.idle === 'talk') B.emit('idleSound', { unit: u, kind: u.idle, secs: u.idleT }); } }

  // ---------------------------------------------------------------- hands
  // At the place he was sent to: he walks round it, bends down, looks behind things.
  function poke(u, dt, J) {
    u.wait += dt; u.sweep += dt * .9; if (J.type !== 'check' && J.type !== 'look') B.senses.know(u, u.x, u.z, 60); const long = J.type === 'check' ? 5 : J.type === 'look' ? 4.2 : 3.2; if (u.wait > .8 && u.wait < long - .6 && (u.id.charCodeAt(u.id.length - 1) + Math.floor(J.start)) % 3 === 0) u.out.act = 'stoop';
    if (J.storm && u.deck && u.wait > 1.9 && !u.sees) { const Q = J.storm, g = Q.spots.shift(); belief.clear(u.x, u.z, .7); u.wait = 0; if (g) { u.goal = J.goal = g; u.arrived = false; u.liftN = 0; } else { Q.done = u.name; belief.clear(u.x, u.z, .9); } return u.yaw; }
    if (u.wait > long) {
      u.wait = 0; belief.clear(u.x, u.z, .9); J.n = (J.n || 0) + 1; const around = () => { const a = rand() * TAU, g = plan.ground(u.x + Math.cos(a) * 7, u.z + Math.sin(a) * 7); u.goal = g; J.goal = g; u.arrived = false; u.wantPath = true; };
      if (J.type === 'investigate' && belief.live) { const s = belief.spots(1, 14, [u]); B.work += 30; if (s[0] && dist(s[0], u) < 60) { u.goal = plan.ground(s[0].x, s[0].z); J.goal = u.goal; u.arrived = false; u.wantPath = true; } }
      else if (J.type === 'look' && J.n < 2 || J.type === 'check' && J.who && J.n < 4 && !J.who.found) around(); else { if (J.type === 'look' && !u.sees && W.alert < 1) talk.mutter(u, talk.pick(['Nothing.', 'Deer. Has to be.', 'Getting jumpy.', "Wind. It's the wind."]), 'none', 12); if (J.type === 'check' && J.who && !J.who.found) talk.say(u.name, `${J.who.who || J.who.name} is not here.`, 'nothere', 12); u.job = null; }
    } return u.yaw + Math.sin(u.sweep) * dt * 1.6;
  }
  // Along a track of prints, blood or scent, from point to point, until it breaks.
  function follow(u, dt, J) {
    const S = B.senses; if (!u.arrived) return null; let p = null, n = J.n; for (let k = 1; k <= 4; k++) { const q = S.point(J.n + k); if (q) { p = q; n = J.n + k; break; } } u.pace = J.how === 'nose' ? 1.25 : 1; const old = p && now() - p.t > 900;
    if (!p || p.gap || old || J.how === 'blood' && !p.blood && (J.miss = (J.miss || 0) + 1) > 3 || J.how === 'prints' && !p.mud && (J.miss = (J.miss || 0) + 1) > 4) { u.pace = 1; u.trackLost = now(); u.job = null; const at = talk.place(u.x, u.z).at; if (p?.gap === 1) talk.say(u.K.person ? u.name : 'WARDEN', `Track ends at the water, ${at}.`, 'trackend', 8); else if (n >= S.head - 2) S.report(u, u.x, u.z, 14, .6); else talk.say(u.K.person ? u.name : 'WARDEN', `Lost the track ${at}.`, 'trackend', 8); return null; }
    if (p.blood) J.miss = 0; J.n = n; J.t = now(); u.goal = { x: p.x, z: p.z }; J.goal = u.goal; u.arrived = false; u.wantPath = false; u.path = [u.goal]; u.pathAt = 0; u.pathOk = true; u.way = null; if (n % 5 === 0) S.report(u, p.x, p.z, 8 + Math.min(120, (now() - p.t) * .9), .4); if (n % 12 === 0) S.wonder && W.alert < 1 && B.raise(1); return null;
  }
  // Jobs with the hands: doors, fires, stopped machines, sleepers, the wounded, errands.
  function work(u, dt, J) {
    const o = u.out; if (J.until && now() > J.until) { u.job = null; u.order = null; return null; }
    if (J.type === 'order') { if (J.follow) { const L = typeof J.follow === 'object' ? J.follow : B.leader?.(); if (L && Math.hypot(L.x - u.x, L.z - u.z) > 3 && (!u.goal || Math.hypot(u.goal.x - L.x, u.goal.z - L.z) > 2)) { u.goal = { x: L.x, z: L.z }; u.arrived = false; u.wantPath = true; } } if (J.pose && u.arrived) o.act = J.pose; if (J.use && u.arrived) { o.act = 'reach'; if ((J.w = (J.w || 0) + dt) > 1.2) { const q = J.use; u.job = null; u.order = null; world.use?.(q, u); } } return null; }
    if (J.type === 'rescue') return rescue(u, dt, J);
    if (!u.arrived) return null; J.w = (J.w || 0) + dt; const s = J.sign;
    if (J.type === 'fix') { o.act = 'reach'; if (J.w > 1.1) { if (s.door !== undefined) world.door?.(s.door, 0, u); s.put?.(); B.senses.clearSign(s); B.emit('fixed', { unit: u, sign: s }); u.job = null; } return yawTo(u, s); }
    if (J.type === 'douse') { o.act = 'douse'; const gone = now() - s.t > 4; if (Math.floor(J.w * 1.25) !== Math.floor((J.w - dt) * 1.25)) world.douse?.(s.x, s.z, 9); if (gone || J.w > 26) { if (gone) talk.say(u.name, 'Fire is out. That did not start by itself.', 'fireout', 20); u.job = null; if (gone) B.senses.clearSign(s); } return yawTo(u, s); }
    if (J.type === 'robot') { const m = J.robot; o.act = 'repair'; if (J.w > 9 || m.on && !m.lost && !m.blind) { u.job = null; if (m.alive) { if (m.tele) B.tele.repaired(m); m.on = true; m.lost = false; m.blind = 0; m.hacked = 0; B.emit('robotUp', { unit: m, by: u }); talk.say(u.name, talk.pick([`${m.name} is up again. It was only sulking.`, `${m.name} is back. Somebody did this.`]), 'robotup', 10); } else { u.job = null; plan.sign(u, { id: 'w' + m.id, kind: 'wreck', x: m.x, z: m.z, t: m.deadT || now(), what: m.name, shot: true, by: 'you' }, 2); } } return yawTo(u, m); }
    if (J.type === 'wake') { const b = J.who; o.act = 'wake'; if (!b || b.alive && !b.asleep && !b.tied || b.held) { u.job = null; if (b) b.rousing = null; return null; } if (Math.hypot(b.x - u.x, b.z - u.z) > 2.4) { u.goal = { x: b.x, z: b.z }; u.arrived = false; u.wantPath = true; return null; } if (J.w > 5.5) { u.job = null; B.nerve.wake(b); talk.mutter(u, `Hey. Hey! ${b.who || b.name}. Wake up.`, 'wakeup', 14); } return yawTo(u, b); }
    if (J.type === 'errand') { o.act = J.name === 'home' ? null : 'repair'; const done = J.work ? J.work(dt) : J.w > (J.secs || 30); if (done) { const f = J.done; J.done = null; u.job = null; f?.(true); } return J.look ? yawTo(u, J.look) : null; }
    return null;
  }
  // To the wounded man, drag him behind something if they are being shot at, then kneel and work.
  function rescue(u, dt, J) {
    const b = J.who, o = u.out; if (!b || b.out_ !== 'down' || !b.alive) { if (b?.helper === u) b.helper = null; if (b) b.dragged = null; u.job = null; return null; } if (!u.arrived) { b.dragged = J.drag ? u : null; if (J.drag) { o.act = 'drag'; u.pace = .5; const a = Math.atan2(b.x - u.x, b.z - u.z), d = Math.hypot(b.x - u.x, b.z - u.z); if (d > .85) { b.x = u.x + Math.sin(a) * .85; b.z = u.z + Math.cos(a) * .85; } return Math.atan2(-(b.x - u.x), -(b.z - u.z)); } return null; }
    u.pace = 1; if (Math.hypot(b.x - u.x, b.z - u.z) > 2.2 && !J.drag) { u.goal = b.deck && storeys.place(b.deck, b.x, b.z) || { x: b.x, z: b.z }; u.arrived = false; u.wantPath = true; return null; }
    if (!J.drag && !b.deck && W.phase === 'contact') { const c = plan.pickCover(u, W.relay ? W.target : u.know, { r: 13 }); if (c && dist(c, u) > 1.5) { J.drag = true; J.w = 0; u.goal = c; u.arrived = false; u.wantPath = true; talk.mutter(u, 'I got you. I got you. Push with your legs.', 'drag', 25); return null; } J.drag = true; }
    b.dragged = null; o.act = 'treat'; J.w = (J.w || 0) + dt; b.bleedT = Math.max(b.bleedT, 12); if (J.w > 11) { B.nerve.treated(b); b.helper = null; u.job = null; } return yawTo(u, b);
  }
  // On the ground: wounded, tied or held by you. He only breathes, crawls a little, and looks.
  function lying(u, dt) { const o = u.out; o.fire = false; o.aim = 0; o.crouch = u.held ? .2 : 0; o.act = u.held ? 'held' : u.tied ? 'tied' : u.out_ === 'hurt' ? 'sithurt' : u.dragged ? 'dragged' : 'crawl'; o.prone = u.out_ === 'down' ? 1 : 0; if (u.out_ === 'down' && !u.dragged && !u.helper && u.hp > 8 && now() - u.know.t < 90) { const a = Math.atan2(u.x - u.know.x, u.z - u.know.z); if (Math.sin(now() * 1.7 + u.x) > -.2 && now() - u.deadT < 45) { o.moveX = Math.sin(a) * .22; o.moveZ = Math.cos(a) * .22; } u.yaw = turn(u.yaw, Math.atan2(-Math.sin(a), -Math.cos(a)), dt); } o.yaw = u.yaw; }

  // ---------------------------------------------------------------- fair shooting: see, react, the first rounds go close by, then it tightens the longer you stand there
  function shoot(u, dt, ducked, mv, seen) {
    if (W.truce || u.trust >= .6 || (u.tele ? !B.tele.canFire(u) : !u.K.gun || !u.style.gun || u.K.person && B.peace?.() && !(u.sees && B.arrest.sees(u, dt)))) { u.out.fire = false; return; } const o = u.out, J = u.job, A = u.aim || aim.attach(u); u.shotT -= dt; u.react = Math.max(0, u.react - dt);
    if (u.reloadT > 0) { u.reloadT -= dt; if (u.reloadT <= 0) u.mag = u.magSize; return; } if (u.mag <= 0) { u.reloadT = u.kind === 'sentry' ? 5 : 2.6 * (1 + u.fear * .5); if (u.K.person) talk.say(u.name, 'Reloading!', 'reload', 16); return; }
    // ENEMIES (aim.js, rule 12): firing at a place he cannot see must make sense: he saw you himself in the last 5 s, or you fired in the last 5 s.
    // At first contact only the one who saw you fires; the others look for a line for 3 s (Half-Life 2). Not longer than 5 s after the last news (Half-Life 2 turret, S.T.A.L.K.E.R.).
    const T = u.coverT ? u.coverAt : W.relay && B.net(u) ? W.target : u.know, own = now() - u.seen.t, heard = now() - (mem.firedT ?? -99) < 5, news = Math.max(u.seen.t, mem.firedT ?? -99, W.relay ? W.contactAt : -99);
    const blindFire = !u.sees && now() - news < 5 && (u.coverT > 0 && u.arrived !== false && (own < 10 || heard) || J?.type === 'suppress' && u.arrived && (own < 5 || heard && now() - W.contactAt > 3 && (W.relay ? W.target.r < 14 : own < 10)));
    const decoy = !u.sees ? aim.pick(u, null) : null;          // a machine that lost you takes the deer or the warm decoy for you
    if (!u.sees && !blindFire && !decoy) { u.onTarget *= Math.exp(-dt * .99); if (own > 3) u.onTarget = 0; u.asideT = 0; return; }          // rule 4: out of sight it halves every .7 s, gone after 3 s
    // A man you do not have in your picture shouts first and fires later: 3.4 s instead of 1.2. He sees which way you face; he does not know where you look.
    if (u.K.person && u.sees && u.onTarget < 3.4 && !(u.asideT < 0)) { const s = u.seen, off = s.face === undefined ? 0 : Math.abs(wrap(yawTo(s, u) - s.face)); if (off > .87 && dist(u, s) > 6) { if (!u.asideT) { u.asideT = now(); if (now() - (mem.asideT ?? -99) > 4) { mem.asideT = now(); talk.mutter(u, talk.pick(['Hey! You! Turn around!', 'Hands! Let me see your hands!', `Behind you, bud. Don't move.`]), 'aside', 70); } } if (now() - u.asideT < 3.4) return; } } if (u.react > 0 || ducked) return; if (u.call !== undefined && u.suppressed < .2 && dist(u, u.seen) > 8) return; if (u.ignore > now() || u.spotter && u.sees && dist(u, u.seen) > 60) return;
    const p = decoy || (u.sees ? aim.pick(u, u.seen) : seen ? u.seen : T), at = u.sees || decoy || !seen ? p : aim.look(u, lk), dx = (at.x ?? p.x) - u.x, dz = (at.z ?? p.z) - u.z, d = Math.hypot(dx, dz) || .1; if (Math.abs(wrap(Math.atan2(-dx, -dz) - u.yaw)) > A.p.gate) return; if (friendInLine(u, dx / d, dz / d, d, p.y ?? world.height(p.x, p.z) + .9)) {
      u.masked = (u.masked || 0) + dt; u.burst = 0; if (now() - (u.boxed ?? -9) < .2) { if (u.masked > .9 && u.K.ground && now() - (u.roundT ?? -99) > 9) { u.roundT = now(); B.plan.round(u, p, B.site.objectives.server); } return; } if (u.masked > 1 && u.K.ground) { const s = u.maskSide ||= rand() < .5 ? -1 : 1; if (u.arrived && u.side) { if (u.masked > 2) { u.side = -u.side; u.masked = 0; } } else { const go = Math.hypot(o.moveX, o.moveZ) < .3 ? 1.3 : 1.1; if (go > 1.2) o.moveX = o.moveZ = 0; o.moveX -= dz / d * s * go; o.moveZ += dx / d * s * go; A.sdx = -dz / d * s; A.sdz = dx / d * s; if (u.masked > 5) { u.maskSide = -s; u.masked = 1; } } }          // step aside until the line is free
      return; } if (u.masked > .9) { A.freeT = now() + 2.5; A.stepOn = now() + .5; } u.masked = 0; if (A.freeT > now() && !u.running) { const on = now() < A.stepOn; o.moveX = on ? A.sdx * 1.2 : 0; o.moveZ = on ? A.sdz * 1.2 : 0; }          /* ENEMIES: he stepped out of a friend's line: he stays there, he does not walk back into it */
    if (u.sees) u.onTarget += dt;
    if (!aim.ready(u, d)) return;          // rule 1: his sign first, each kind its own, and the time is kept
    if (u.shotT > 0) return;
    // where the round goes: aim.js (follower, sway, climb, the part that shows, who may mean it, the first rounds where you see them)
    aim.point(u, u.sees || decoy ? p : { x: at.x, y: p.y, z: at.z, vx: 0, vz: 0, t: p.t ?? now(), face: undefined, veh: 0 }, d, mv, !u.sees && !decoy);
    { const ax = o.aimPoint.x - u.x, az = o.aimPoint.z - u.z, al = Math.hypot(ax, az) || 1; if (friendInLine(u, ax / al, az / al, al, o.aimPoint.y)) { u.shotT = .2; A.side = -A.side; A.sx = -A.sx; return; } }          // nor by a shot gone wide: the next one goes by the other side
    o.fire = true; o.aim = 1; u.mag--; u.fired = (u.fired || 0) + 1; u.burst--; aim.fired(u); if (u.burst <= 0) { u.burst = aim.burstOf(u); u.shotT = lerp(1.25, .6, B.skill ?? B.difficulty) * A.p.rest * (.7 + rand() * .7) * (u.sees ? 1 : 1.5) * (u.coverT ? .5 : 1); } else u.shotT = A.p.gap;
  }
  const lk = { x: 0, y: 0, z: 0 };
  const gauss = () => { let a = 0; while (!a) a = rand(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(TAU * rand()); };
  // Somebody of ours in the line, man or machine: nobody shoots through a friend. A dog is low enough to shoot over, a mule is wide.
  // And nobody shoots at the box: what they guard is in it. Whoever stands in front of it makes them hold their fire and walk round. Not at six metres.
  function friendInLine(u, dx, dz, d, py) {
    const y0 = u.y + (u.kind === 'sentry' ? 1.1 : 1.42), box = B.site?.objectives?.server;
    if (box && box.alive !== false && d > 6) { const ex = box.x - u.x, ez = box.z - u.z, t = ex * dx + ez * dz; if (t > 1 && t < d + 14 && Math.abs(ex * dz - ez * dx) < 1.7) { const y = y0 + (py - y0) * t / d - (box.y ?? world.height(box.x, box.z)); if (y > -.4 && y < 2.7) { if (u.K.person && u.sees && now() - (mem.boxT ?? -99) > 25) { mem.boxT = now(); talk.mutter(u, talk.pick(['Not at the box! He is in front of the box!', 'Hold fire! You will hit the box!']), 'box', 60); } u.boxed = now(); return true; } } }
    const mast = B.site?.objectives?.relay; if (mast && mast.alive !== false && d > 4) { const ex = mast.x - u.x, ez = mast.z - u.z, t = ex * dx + ez * dz; if (t > 1 && t < d + 2 && Math.abs(ex * dz - ez * dx) < 1.4) return true; }          // ENEMIES: nor through their own mast
    for (const v of units) { if (v === u || !v.alive || v.K.fixed || v.K.fly || !v.K.person && !v.K.ground || v.gone) continue; const ex = v.x + v.out.moveX * .3 - u.x, ez = v.z + v.out.moveZ * .3 - u.z, t = ex * dx + ez * dz; if (t < .6 || t > d - .3) continue; const w = v.K.person ? .55 : v.kind === 'mule' ? .8 : .5; if (Math.abs(ex * dz - ez * dx) > w + Math.min(.8, t * .025)) continue;          /* ENEMIES: where he will be in .3 s, and a margin of 1.4 degrees (S.T.A.L.K.E.R. casts rays 2.8 degrees out; half of that keeps them from standing idle) */ const y = y0 + (py - y0) * t / d - v.y; if (y > -.4 && y < (v.K.person || v.kind === 'humanoid' ? 1.95 : v.kind === 'dog' ? .85 : 1.3)) return true; }
    return false;
  }
  // A turned sentry shoots WARDEN's own people.
  // WORLD: any body against one of its own: turns to him, and shoots when it points at him. A man fires in short bursts and has to load.
  function fireAt(u, v, dt) { const o = u.out; u.yaw = turn(u.yaw, yawTo(u, v), dt * (u.K.person ? 4 : 2.2)); o.yaw = u.yaw; o.aim = 1; u.shotT -= dt; if (u.reloadT > 0) { if ((u.reloadT -= dt) <= 0) u.mag = u.magSize; return; } if (u.K.person && u.mag <= 0) { u.reloadT = 2.6; return; } if (u.shotT > 0 || Math.abs(wrap(yawTo(u, v) - u.yaw)) > .1) return; const d = dist(u, v), h = v.y + (v.kind === 'sentry' ? 1.43 : Math.min(1.1, (v.K.eye || .5) * .75)) /* its hull stops rifle rounds, its eye does not */, j = u.K.person ? .12 + d * .012 : .5; if (friendInLine(u, (v.x - u.x) / d, (v.z - u.z) / d, d - .8, h)) return; o.fire = true; o.aimPoint.x = v.x + gauss() * j; o.aimPoint.y = h + gauss() * j * .7; o.aimPoint.z = v.z + gauss() * j; o.pitch = Math.atan2(h - (u.y + 1.45), d); if (u.K.person) { u.mag--; if (--u.burst <= 0) { u.burst = 2 + Math.floor(rand() * 3); u.shotT = .7 + rand() * .7; } else u.shotT = .115; } else u.shotT = .12; }
  function against(u, dt, v) { const o = u.out, d = dist(u, v), clear = d < 45 && world.sight(u.x, u.y + 1.5, u.z, v.x, v.y + Math.min(1.1, v.K.eye || .5), v.z) < .5; if (clear) { u.goal = null; u.path = null; fireAt(u, v, dt); if (d < 5) { o.moveX = (u.x - v.x) / (d || 1) * 1.6; o.moveZ = (u.z - v.z) / (d || 1) * 1.6; } } else { if (!u.goal || Math.hypot(u.goal.x - v.x, u.goal.z - v.z) > 3) { u.goal = { x: v.x, z: v.z }; u.arrived = false; u.wantPath = true; } walk(u, dt, u.job, true, true); if (Math.hypot(o.moveX, o.moveZ) > .2) u.yaw = turn(u.yaw, Math.atan2(-o.moveX, -o.moveZ), dt * 5); o.yaw = u.yaw; o.aim = .5; } lampOf(u, dt); }
  // Thrown, pushed, knocked aside: he staggers with it for a moment.
  function reel(u, dt) { const f = u.flung, o = u.out, k = Math.exp(-5 * dt); if (u.K.fly || u.K.fixed || u.vault) { u.flung = undefined; return; } o.moveX += f.x; o.moveZ += f.z; u.moved = true; f.x *= k; f.z *= k; if (Math.abs(f.x) + Math.abs(f.z) < .15) u.flung = undefined; else if (u.K.person) o.fire = false; }
  function hostile(u, dt) { const o = u.out; if (u.tele ? !u.tele.armed : !u.K.gun) return; let best = null, bd = 70; for (const v of units) if (v !== u && v.alive && v.K.person && !v.out_) { const d = dist(u, v); if (d < bd && world.sight(u.x, u.y + 1.7, u.z, v.x, v.y + 1.1, v.z) < .5) { bd = d; best = v; } } if (!best) { o.aim = 0; return; } fireAt(u, best, dt); }

  // Flying things: only a wish is given here (velocity and height); drones.js makes them fly like aircraft, round the trees.
  function fly(u, dt) {
    const o = u.out, J = u.job; if (!u.on || u.hacked || !J) { o.moveX *= .96; o.moveZ *= .96; o.y = u.on ? u.y : world.height(u.x, u.z); return; }
    // An order without a place: stay with whoever it follows (over his shoulder, not in his face), or hang where it is.
    if (J.follow) { const L = typeof J.follow === 'object' ? J.follow : B.leader?.(); if (Number.isFinite(L?.x)) { const l = Math.hypot(u.x - L.x, u.z - L.z) || 1; J.goal = l > 9 || !J.goal ? { x: L.x + (u.x - L.x) / l * 6, z: L.z + (u.z - L.z) / l * 6 } : J.goal; } } if (!Number.isFinite(J.goal?.x)) J.goal = { x: u.x, z: u.z };
    let gx = J.goal.x, gz = J.goal.z, top = u.K.fly; o.mode = J.type;
    if (J.type === 'survey') { u.orbit += dt * u.K.walk / J.r; gx += Math.cos(u.orbit + .35) * J.r; gz += Math.sin(u.orbit + .35) * J.r; if (B.fx?.birdLow) top = B.fx.birdLow; } else if (J.type === 'land') top = Math.hypot(gx - u.x, gz - u.z) < 2 ? 0 : 16; else if (J.type === 'fly') { const d = Math.hypot(gx - u.x, gz - u.z); if (u.sees) { gx = u.seen.x; gz = u.seen.z; } if (d < 26) { const R = J.under ? 9 : 13; u.orbit += dt * (J.under ? .35 : .5); gx += Math.cos(u.orbit) * R; gz += Math.sin(u.orbit) * R; } top = J.under ? 3.6 : u.sees ? 11 : d > 60 ? 24 : 13; if (J.under) o.mode = 'under'; }
    const dx = gx - u.x, dz = gz - u.z, d = Math.hypot(dx, dz) || 1, v = Math.min(J.type === 'land' ? 7 : J.under ? 4.5 : u.K.run, d * .8); o.moveX = dx / d * v; o.moveZ = dz / d * v; o.y = world.height(u.x, u.z) + top;
    let face = Math.atan2(-dx, -dz); if (u.kind === 'hunter') { if (u.sees) face = yawTo(u, u.seen); else if (d < 30) { u.sweep += dt * .8; face = u.yaw + Math.sin(u.sweep) * dt * 2; } } u.yaw = turn(u.yaw, face, dt * 2.4); o.yaw = u.yaw;
  }

  // ---------------------------------------------------------------- bodies meet the world
  const sp = { x: 0, z: 0 };
  // A foot does not fall into the crack between two floors (in a door the inside ends a hand before the step begins): floor on both sides is floor.
  function bridge(floor, u, dx, dz) { let best = -Infinity; for (let i = 0; i < 2; i++) { const ex = (i ? -dz : dx) * .34, ez = (i ? dx : dz) * .34, a = floor(u.x + ex, u.z + ez, u.y), b = floor(u.x - ex, u.z - ez, u.y); if (a > u.y - .7 && b > u.y - .7) best = Math.max(best, Math.min(a, b)); } return best; }
  // A shut door and a machine. One with hands opens it; a dog, a mule or a gun on wheels stands before it until WARDEN does. Without WARDEN it stays outside.
  function atDoor(u, dt) {
    const g = u.gate ||= { t: 0, d: null, wait: 0, x: 0, z: 0 }; g.t -= dt; if (g.t <= 0) { g.t = .2; const k = .75 / u.speedNow, o = u.out, D_ = world.doorAt(u.x + o.moveX * k, u.y, u.z + o.moveZ * k, 1.1), shut = D_ && !D_.link?.cut && (D_.open ?? 1) < .45; if (!shut) { if (g.d) { g.d = null; g.wait = 0; } return false; } if (g.d !== D_) { g.d = D_; g.wait = 0; } }
    if (!g.d) return false; if ((g.d.open ?? 1) >= .45) { g.d = null; return false; } g.wait += dt; u.moveT = 0; u.nudge = 0; const hands = u.kind === 'humanoid'; if (hands) u.out.act ||= 'reach';
    if (!g.d.locked && g.wait > (hands ? .9 : W.relay && B.net(u) ? 3.2 : 1e9)) { const d = g.d; g.wait = -4; world.door(d.id, 1, u); B.emit('doorFor', { unit: u, id: d.id, by: hands ? u : 'WARDEN' }); B.later(7, () => { if (!units.some(v => v.alive && v.K.ground && Math.hypot(v.x - d.x, v.z - d.z) < 1.6)) world.door(d.id, 0, u); }); if (!hands) talk.say('WARDEN', talk.pick(['Door.', `Opening for ${u.name}.`, 'Through you go.']), 'doorfor', 60); }
    return true;
  }
  function step(u, dt, floor) {
    if (!u.alive || u.K.fixed) return; const o = u.out; u.speedNow = Math.hypot(o.moveX, o.moveZ);
    if (u.vault && o.act === 'vault') { u.x = u.vault.x; u.z = u.vault.z; const f = floor ? floor(u.x, u.z, u.y + .5) : -Infinity; u.y = Math.max(world.height(u.x, u.z), f) + u.vault.lift; return; }
    if (!u.speedNow && !u.moved && !u.falls && u.y0 !== undefined && u.stillN++ < 30 && !u.K.fly) { u.y = u.y0; return; } u.stillN = 0; u.moved = false; if (u.speedNow > .1 && u.K.machine && u.K.ground && world.doorAt && Math.hypot(u.x - home.x, u.z - home.z) < 80 && atDoor(u, dt)) { u.y0 ??= u.y; return; } u.x += o.moveX * dt; u.z += o.moveZ * dt;
    if (u.K.fly) { u.y += clamp(o.y - u.y, -6 * dt, 5 * dt); return; }
    const r = u.K.r, obs = nav.obs?.(u.x, u.z); if (obs) for (let q = 0; q < obs.length; q += ROW) { if (obs[q]) continue; const ex = u.x - obs[q + 1], ez = u.z - obs[q + 2], R = obs[q + 3] + r; if (ex > R || ex < -R || ez > R || ez < -R) continue; const d = Math.hypot(ex, ez) || .01, k = R - d; if (k > 0) { u.x += ex / d * k; u.z += ez / d * k; } }
    // Who is near enough to matter is asked ten times a second, the pushing apart is done every frame.
    if (!u.near || now() - u.nearT > .1 || now() < u.nearT) { const L = u.near ||= []; L.length = 0; u.nearT = now(); for (const v of units) { if (v === u || !v.K.ground) continue; const ex = u.x - v.x, ez = u.z - v.z; if (ex < 3 && ex > -3 && ez < 3 && ez > -3) L.push(v); } }
    for (const v of u.near) if (v.alive && !v.dragged && !u.dragged && Math.abs(v.y - u.y) < 1.6) { const ex = u.x - v.x, ez = u.z - v.z, R = r + v.K.r; if (ex > R || ex < -R || ez > R || ez < -R) continue; const d = Math.hypot(ex, ez) || .01, k = R - d; if (k > 0 && d > .01) { u.x += ex / d * k * .5; u.z += ez / d * k * .5; } }
    // No wall within a good metre: none has to be asked for until he has walked that metre (or half a second is over: somebody may build one).
    if (!u.lift && Math.abs(u.x - u.freeX) + Math.abs(u.z - u.freeZ) < .85 && Math.abs(u.y - u.freeY) < .3 && now() - u.freeT < .5 && now() >= u.freeT); else if (world.blocked && !world.blocked(u.x, u.z, r + .9, u.y) && !world.blocked(u.x, u.z, r + .9, u.y - .4)) { u.freeX = u.x; u.freeZ = u.z; u.freeY = u.y; u.freeT = now(); } else if (sp.x = u.x, sp.z = u.z, world.push(sp, r + .02, u.y, 1.6)) {
      // He lifts his foot: a floor just ahead that is no more than a high step up is walked onto, its edge is not a wall.
      if (floor && u.speedNow) { const k = .5 / u.speedNow, up = floor(u.x + o.moveX * k, u.z + o.moveZ * k, u.y); if (up > u.y + .05) { sp.x = u.x; sp.z = u.z; world.push(sp, r + .02, up, 1.6); } } u.x = sp.x; u.z = sp.z; } const f = floor ? floor(u.x, u.z, u.y0 === undefined ? (world.ground?.(u.x, u.z) ?? world.height(u.x, u.z)) + 1.3 : u.y) : -Infinity, g = world.height(u.x, u.z); let h = f > -1e8 && (u.lift || u.deck && !u.deck.up) ? f : Math.max(g, f); /* under the ground: only on the cellar stairs and down there */ if (floor && u.speedNow && u.y0 !== undefined && h < u.y - .2) h = Math.max(h, bridge(floor, u, o.moveX / u.speedNow, o.moveZ / u.speedNow)); u.y = u.falls && h < u.y - .05 ? Math.max(h, u.y - (u.falls += dt * 9.8) * dt) /* MENDER: down into a pit */ : (u.falls = 0, u.y0 === undefined) || Math.abs(h - u.y) > 1.2 ? h : u.y + (h - u.y) * Math.min(1, dt * 14); u.y0 = u.y; if (u.K.person || u.deck || u.lift) u.deck = f > -1e8 || u.y > g + 1.5 || u.y < g - 1 ? storeys.at(u.x, u.z, u.y) : null;
  }
  return { act, step, arrive, walk, shoot, reel, frame() { shooters = 0; for (const u of units) if (u.alive && u.out.fire) shooters++; } };
}
