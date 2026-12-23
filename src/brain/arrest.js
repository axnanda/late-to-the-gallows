// Before a shot has fallen nobody of theirs shoots at a person. A man who sees you calls out, comes, and takes you by the arm; two of them, or he and a
// machine, and that is an arrest (the grip itself is PLAYTEST's, in player/deeds.js). A shot of yours ends it, and so does a gun you point at one of them.
import { clamp, dist, wrap, yawTo } from './util.js';
const CALL = ['Hey! You! Stand still!', 'Stop right there, bud.', 'Hands! Let me see your hands!', 'You are on closed ground. Do not move.'], COME = ['Easy. Nobody gets hurt.', 'Do not run. I do not want to run.', 'Stay there. I am coming to you.', 'Just stand still for me.'], RUNS = ['He is running!', 'Come on, man. Where to?', 'Stop! STOP!'], GOT = ['Got you. Easy now.', 'I have him! Give me a hand here!', 'I have his arm!'], GUN = ['Gun! He has a gun on me!', 'He is aiming at me! Gun!'];

export function createArrest(B) {
  const { world, units, W, talk } = B, now = () => B.clock, A = {}, T = () => B.tele?.on ? B.tele.tele : null; let told = -999;
  // Peace: the machines are there, and nobody has drawn. Without machines (small test worlds) men shoot as they always did.
  B.peace = () => !!T() && !T().drawn;
  const holds = u => { const q = B.player?.seized; return !!q && (q.u === u || q.v === u); }, wake = u => !(now() < (u.offT || 0));
  // You point a gun at a man who sees you: half a second later it is that kind of evening.
  A.sees = (u, dt) => { const s = u.seen; /* ENEMIES: what HE saw (sense.js writes it): your gun pointed at him, hands up, in a car */ if (!u.sees || now() - s.t > .5 || s.truce || !s.aimAt || s.veh > 0 || dist(u, s) > 70) { u.gunT = Math.max(0, (u.gunT || 0) - dt); return false; } if ((u.gunT = (u.gunT || 0) + dt) < .5) return false; u.gunT = 0; talk.mutter(u, talk.pick(GUN), 'gun', 90); T()?.draw('aimed'); return true; };
  // Three at most go to him; the others look for him as they would, with their fingers off the trigger.
  A.plan = (t, free, take) => {
    if (now() - told > 90) { told = now(); talk.urgent('WARDEN', 'He has not fired. Nobody shoots. Go up to him and take him by the arm, two of you.', 'nofire'); }
    const L = free.filter(u => u.job?.type === 'take').concat(free.filter(u => u.job?.type !== 'take' && dist(u, t) < 70 && (u.sees || now() - u.seen.t < 5 || W.target.r < 12)).sort((a, b) => dist(a, t) - dist(b, t))).slice(0, 3); for (const u of L) take(u); return L;
  };
  // One man on his way to you. Gives the direction he looks.
  A.step = (u, dt, J) => {
    const s = u.seen, fresh = now() - s.t < 1.5, P = B.player, g = fresh ? s : W.relay && B.net(u) && W.target.r < 16 ? W.target : u.know, d = Math.hypot(g.x - u.x, g.z - u.z), v = Math.hypot(s.vx || 0, s.vz || 0); J.run = false; J.near = d < 5;
    if (!B.peace() || P?.alive === false) { u.job = null; return null; }
    if (!wake(u)) { u.goal = u.path = null; const l = d || 1; if (u.offT - now() > 1.2) { u.out.moveX = -(g.x - u.x) / l * 1.4; u.out.moveZ = -(g.z - u.z) / l * 1.4; } return yawTo(u, g); }          // he lost his grip and his balance with it
    if (holds(u)) { u.goal = u.path = null; u.out.act = 'grab'; const q = P; if (q && d > .8) { u.out.moveX = (q.x - u.x) / d * 2.2; u.out.moveZ = (q.z - u.z) / d * 2.2; } return yawTo(u, P); }
    if (!fresh && now() - s.t > 6 && (u.arrived || now() - J.start > 14)) { u.job = null; return null; }
    if (!J.said) { J.said = 1; J.t0 = now(); if (now() - (A.calledT ?? -9) > 2.5) { A.calledT = now(); talk.mutter(u, talk.pick(CALL), 'take', 70); } }
    if (now() - J.t0 < 1) { u.goal = u.path = null; return yawTo(u, g); }
    if (J.said === 1 && d < 22 && now() - J.t0 > 3) { J.said = 2; if (now() - (A.calledT ?? -9) > 3) { A.calledT = now(); talk.mutter(u, talk.pick(v > 3 ? RUNS : COME), 'come', 40); } }
    J.run = d > 9 || v > 2.4; if (!u.goal || Math.hypot(u.goal.x - g.x, u.goal.z - g.z) > (d > 16 ? 3 : .7)) { u.goal = { x: g.x, z: g.z }; u.arrived = false; if (d < 16 && B.nav.free(u.x, u.z, g.x, g.z, 1)) { u.path = [u.goal]; u.pathAt = 0; u.way = null; u.wantPath = false; } else if (!u.path || !B.nav.pending(u)) u.wantPath = true; }
    if (fresh && u.sees && now() - s.t < .4 && d < 1.35 && !P?.vehicle && now() >= (u.grabT || 0) && !holds(u)) { u.grabT = now() + 4; u.out.act = 'grab'; talk.mutter(u, talk.pick(GOT), 'got', 40); B.emit('seize', { unit: u, who: u.who, secs: 3 }); }
    return yawTo(u, g);
  };
  // PLAYTEST's rule (NOTICE 14:55), for people too: off balance for 2.5 s, no second try for 12; whoever stands beside waits 5.
  A.loose = e => { const u = e.unit; if (e.on || !u?.K?.person || !u.alive || e.why === 'gone' || e.why === 'caught') return; const t = now(); u.offT = t + 2.5; u.grabT = t + 12; for (const v of units) if (v !== u && v.alive && (v.K.person || v.tele?.K.hands) && dist(v, u) < 4 && !holds(v)) v.grabT = Math.max(v.grabT || 0, t + 5); if (e.why === 'struck' || e.why === 'hurt') talk.mutter(u, talk.pick(['Ah! Damn it!', 'He hit me!', 'My nose. My nose.']), 'struck', 40); };
  A.drew = why => { if (why && W.alert >= 1 && W.relay) talk.say('WARDEN', why === 'aimed' ? 'He points a gun at our people. You are free to fire.' : 'Shots. You are free to fire.', 'free', 90); for (const u of units) if (u.job?.type === 'take') u.job = null; };
  A.hurt = u => { if (u?.K?.person && holds(u)) world.ctx?.player?.letGo?.(u, 'hurt'); };
  return A;
}
