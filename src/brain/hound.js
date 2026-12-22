// The farm's own dog: a real one, old, no machine. It lives in the dark under the porch, so you hear it and never quite see it.
// It has a nose and ears and no radio. First it growls, and that is your time to stop or go back; then it barks, and somebody comes to
// see what it has. It takes food from anybody: something to eat near the porch and you have a friend. Shots send it to the far corner.
import { clamp, dist } from './util.js';

export function createHound(B) {
  const { units, W, mem, talk, world, rand } = B, now = () => B.clock, wind = { x: 0, z: 1, w: .4 }; let at, t = 0, eatT = 0, sus = 0, growlT = -99, barkT = -99, from = null, mood = 'sleeps', last = -999, n = 0;
  const M = () => mem.hound ||= { trust: 0, hush: 0 };
  function place() { if (at !== undefined) return at; const f = B.site?.floors?.find?.(q => q.id === 'porch'); if (!f) return at = null; const a = (f.x0 + f.x1) / 2, b = (f.z0 + f.z1) / 2, x = f.x + a * f.c + b * f.s, z = f.z - a * f.s + b * f.c; return at = { x, z, y: world.height(x, z) + .3 }; }
  const say = (kind, loud) => B.emit('hound', { kind, x: at.x, y: at.y, z: at.z, loud, trust: M().trust });
  // Something to eat, near enough to smell: {x, z}. world.food gives what lies about; each piece wins it over once.
  function eat() { const L = world.food?.(at.x, at.z, 14); if (!L?.length) return; const m = M(), q = L.find(f => !(m.ate ||= []).includes(f.id)); if (!q) return; m.ate.push(q.id); m.trust = clamp(m.trust + (q.much ?? .5), 0, 1); sus = 0; mood = 'eats'; m.hush = now() + (m.trust >= .6 ? 1e6 : 120); say('eats', 6); }
  function bark(x0, z0) {
    // what the men get out of it is only where it points, and that it is near
    const a = Math.atan2(x0 - at.x, z0 - at.z) + (rand() - .5) * .7, r = 9 + rand() * 8, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, d1 = Math.hypot(x0 - at.x, z0 - at.z); n = now() - last < 80 ? n + 1 : 1; last = barkT = now(); say('bark', 70); mood = 'barks'; let man = null, d0 = 75; for (const u of units) if (u.alive && u.K.person && !u.op && !u.out_ && !u.asleep && !u.tied && !u.sees && !u.inside) { const d = dist(u, at); if (d < 45) { u.lookAt = { x, z }; u.lookT = 3; } if (d < d0 && (!u.job || ['patrol', 'post', 'hold', 'idle'].includes(u.job.type))) { d0 = d; man = u; } }
    if (!man || W.alert > 1) return; if (n === 1) { talk.mutter(man, talk.pick(['Quiet, dog.', 'What has he got now?', 'Shut up, Captain.', 'It is a squirrel, Captain. It is always a squirrel.']), 'hound', 16); return; }
    // The second time somebody walks over, to where the dog points.
    if (n === 2 || n === 4) { talk.mutter(man, talk.pick(['All right, Captain. Show me.', 'What is it, boy? What do you hear?']), 'hound', 16); S().why('dog', { d: d1 }, { unit: man }); S().wonder(man, x, z, 8, 'ear', true); }
    if (n === 3 && W.relay && W.alert < 1) { B.raise(1); talk.say(man.name, 'The dog will not stop. He never does this for deer.', 'hound', 40); }
  }
  const S = () => B.senses;
  // WORLD: as somebody of his own: what a wish or a rule may do with him (matter.js captain()). He is old, he is fond of food, and he does not come out.
  const me = { name: 'Captain', isHound: true, tired: 0 }; let fear = 0; const won = () => { const m = M(); if (m.trust >= .6) m.hush = 1e9; else if (m.hush > 1e8) m.hush = 0; };
  return {
    get at() { return place(); }, get mood() { return mood; }, get sus() { return sus; }, reset() { sus = 0; last = -999; n = 0; at = undefined; fear = 0; }, me, get trust() { return M().trust; }, get fear() { return fear; },
    befriend(v) { M().trust = clamp(v); won(); }, feed(k) { if (!place()) return; const m = M(); m.trust = clamp(m.trust + .5 * k); m.hush = Math.max(m.hush, now() + 120); sus = 0; mood = 'eats'; won(); say('eats', 6); },
    scare(v) { fear = clamp(v); if (!place()) return; if (fear > .5) { mood = 'hides'; sus = 0; const m = M(); m.hush = Math.max(m.hush, now() + 120 * fear); say('whine', 10); } }, calm(secs) { const m = M(); m.hush = Math.max(m.hush, now() + secs); mood = 'sleeps'; sus = 0; },
    // He listens to whom he likes. Look: he barks, that way, and they come to see what he has. The rest is lying still; for nobody does he leave his place.
    order(o, d = {}) { if (!place()) return; if (o === 'look' && d.at) { M().hush = 0; barkT = -99; bark(d.at.x, d.at.z); won(); } else if (['stay', 'sit', 'sleep'].includes(o)) this.calm(d.for || 300); else if (o === 'flee') this.scare(1); else if (o === 'go' || o === 'follow' || o === 'attack') say('whine', 8); },
    // every noise the brain is told of
    hear(e) {
      if (!place() || e.by?.K) return; const d = Math.hypot(e.x - at.x, e.z - at.z); if (['shot', 'explosion', 'supershot', 'collapse'].includes(e.kind) || e.loud > 250) { if (d < 160) { M().hush = Math.max(M().hush, now() + 90); mood = 'hides'; sus = 0; if (d < 90) say('whine', 10); } return; }
      if (d > 42 || now() < M().hush) return; const c = e.loud * 1.5; if (d < c) { sus = Math.min(1.4, sus + (1 - d / c) * .5); from = { x: e.x, z: e.z }; }
    },
    update(dt, P) {
      if ((t += dt) < .25) return; const d = t; t = 0; if (!place()) return; fear = Math.max(0, fear - d * .01); const r = P ? Math.hypot(P.x - at.x, P.z - at.z) : 1e9; if (r > 90 && sus <= 0) { mood = 'sleeps'; return; } if ((eatT -= d) <= 0) { eatT = 2; eat(); } if (now() < M().hush) { sus = 0; return; }
      if (P && P.alive !== false && !P.vehicle) {          // its nose: the same cone as the machines have, but a real one, so further
        world.wind?.(wind); const L = (34 + 46 * wind.w) * (P.scent ?? 1); if (r < L) { const off = Math.acos(clamp(((at.x - P.x) * wind.x + (at.z - P.z) * wind.z) / (r || 1), -1, 1)); if (off < (35 - 15 * wind.w) * Math.PI / 180 || r < 5) { sus += d * (1 - r / L) * .45; from = { x: P.x, z: P.z }; } }
      }
      sus = Math.max(0, sus - d * .05); if (sus > .45 && mood !== 'barks' && now() - growlT > 9) { growlT = now(); mood = 'growls'; say('growl', 14); }
      if (sus >= 1 && from && now() - barkT > Math.min(26, 5 + n * 3) && now() - growlT > 1.8) { sus = .62; bark(from.x, from.z); } else if (sus < .2 && mood !== 'eats') mood = 'listens';
    },
  };
}
