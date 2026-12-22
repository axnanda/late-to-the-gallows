// A car that comes at people: whoever sees or hears it in time jumps out of its way, to the side he already stands on. A machine that only runs its loop does
// not judge what a car means and is run down; one that WARDEN or a person drives steps aside, late. And when somebody has been struck, the others who saw it know
// very well who is at the wheel.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function createCars(B) {
  const { units, world, talk, nerve, senses: S, rand } = B, now = () => B.clock; let t = 0;
  // Everybody in the strip the car will cover within the next second and a third.
  function look(v) {
    const p = v.pos || v, K = v.K?.box || { x: .95, z0: -2.4, z1: 2.4 }, sp = Math.abs(v.speed || 0); if (sp < 3) return; const k = Math.sign(v.speed), fx = -Math.sin(v.yaw) * k, fz = -Math.cos(v.yaw) * k, nose = k > 0 ? -K.z0 : K.z1;
    for (const u of units) {
      if (!u.alive || !u.K.ground || u.out_ || u.tied || u.held || u.asleep || u.vault || u.seated || u.deck || u.carT > now() || u === v.driver) continue;
      const dx = u.x - p.x, dz = u.z - p.z, along = dx * fx + dz * fz - nose; if (along < -.5 || along > 3 + sp * 1.6 || Math.abs((p.y ?? u.y) - u.y) > 2.5) continue;
      const side = dx * -fz + dz * fx; if (Math.abs(side) > K.x + u.K.r + .55) continue;
      const person = u.K.person, mind = person || u.tele && u.style.plan; if (!mind) continue;
      const need = (K.x + u.K.r + .5 - Math.abs(side)) / (u.K.run * .9) + (person ? .25 + (u.suppressed + u.fear) * .2 : .45), left = along / sp;          // seconds to get clear, seconds there are
      const yaw = Math.atan2(-(p.x - u.x), -(p.z - u.z)), off = Math.abs(Math.atan2(Math.sin(yaw - u.yaw), Math.cos(yaw - u.yaw))), late = off < 1.2 ? .2 : off < 2 ? 0 : -.3;          // from behind he only has his ears, and is late
      if (left > need + late) { if (left < need + 1.1 && off < 2) { u.lookAt = { x: p.x, z: p.z }; u.lookT = Math.max(u.lookT, .6); } continue; }
      const s = side >= 0 ? 1 : -1; u.carT = now() + clamp(need + .35, .5, 1.4); u.nx = -fz * s; u.nz = fx * s; if (person) talk.mutter(u, talk.pick(['Look out!', 'Car! Move!', 'Get off the road!', 'He is not stopping!']), 'car' + u.id, 9);
    }
  }
  return {
    update(dt) { if ((t -= dt) > 0) return; t = .1; const L = world.cars?.(); if (L) for (const v of L) if (v && Math.abs(v.speed || 0) >= 3) look(v); },
    // Over whatever he was about to do: two or three long steps to the side.
    leap(u) { const o = u.out, v = u.K.run * .95; o.moveX = u.nx * v; o.moveZ = u.nz * v; o.fire = false; o.aim = 0; o.crouch = 0; o.prone = 0; o.act = null; },
    // `u` was struck. mine: you were at the wheel.
    struck(u, mine, at) {
      let who = null, bd = 1e9; for (const v of units) { if (v === u || !v.alive || !v.K.person || v.out_ || v.asleep || v.tied) continue; const d = Math.hypot(v.x - u.x, v.z - u.z); if (d > 70 || d > 12 && world.sight(v.x, v.y + 1.6, v.z, u.x, u.y + 1, u.z) > .6) continue; nerve.add(v, u.K.person ? .16 : .04); v.lookAt = { x: at.x, z: at.z }; v.lookT = 4; if (d < bd) { bd = d; who = v; } }
      if (!who || !mine) return; S.report(who, at.x, at.z, 4, .9); B.raise(3); const pl = talk.place(at.x, at.z).at; talk.say(who.name, u.K.person ? talk.pick([`He ran ${u.name} down! ${pl[0].toUpperCase() + pl.slice(1)}!`, `${u.name} is down! He hit him with the car!`]) : `He drove right into ${u.name}, ${pl}!`, 'struck', 4);
    },
  };
}
