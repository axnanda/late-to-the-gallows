// What you carry, what it gives away, and how WARDEN's receivers work out where the emitter is.
// Pure logic: no three.js, no DOM. Runs in node tests.

// Every number about a thing comes from kit.js. This file only adds what is switched on, and who hears it.
import { GUNS, KIT, WEAR, current } from './kit.js';

// The old table, for whoever still reads it: rf while on, busy while working, heat and seen as multipliers. Derived, never edited here.
export const GEAR = {};
for (const id in GUNS) { const g = GUNS[id], rf = g.rf || 0; GEAR[id] = { name: g.name, kind: rf || g.busy ? 'digital' : 'analog', slot: g.slot === 'side' ? 'sidearm' : g.slot === 'main' ? 'primary' : 'heavy', rf, busy: g.busy, sound: g.loud / 950, note: g.note }; }
for (const id in KIT) { const k = KIT[id]; GEAR[id] = { name: k.name, kind: k.kind, slot: 'kit', rf: k.rf || 0, busy: k.busy, idle: k.idle, heat: k.cover, count: k.n, note: k.note }; }
GEAR.tech = { name: WEAR.pack.tech.name, kind: 'digital', slot: 'pack', rf: WEAR.pack.tech.idle }; GEAR.ghillie = { name: WEAR.top.ghillie.name, kind: 'analog', slot: 'kit', rf: 0, seen: .5, heat: .86, pace: 1 };
const WORN = ['smart', 'visor', 'suit', 'tech', 'thermo', 'phone'];   // on from the moment you dress
export const JAM_RANGE = 60, MUTE_RANGE = 40;                // metres: the jam box drops small radio drones, and guards near you cannot call in
// Loudness in metres: about how far away a guard with normal ears reacts to a shot. One number per gun, in kit.js.
export const SOUND = Object.fromEntries(Object.keys(GUNS).map(id => [id, GUNS[id].loud]));

const TAU = Math.PI * 2;
export const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
// Compass bearing in radians: 0 is north (-Z), growing clockwise (east is +X).
export const bearing = (ax, az, bx, bz) => { const a = Math.atan2(bx - ax, az - bz); return a < 0 ? a + TAU : a; };

// createSignal({rand}) -> live state of your devices and WARDEN's radio fix on you.
export function createSignal({ rand = Math.random } = {}) {
  const on = new Set(), busy = new Map(), kit = new Set();
  let mud = 0, clock = 0;
  // Position estimate as a 2D gaussian (a small Kalman filter): mean, covariance, seconds since last bearing.
  const fix = { confidence: 0, estimate: { x: 0, z: 0, r: Infinity }, quiet: 1e9, bearings: [], live: false };
  let mx = 0, mz = 0, pxx = 0, pxz = 0, pzz = 0, have = false;
  const timers = new Map();
  const gauss = () => { let u = 0; while (!u) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rand()); };

  const sig = {
    GEAR, on, fix,
    get rf() { return rfNow(); },
    get mud() { return mud; }, set mud(v) { mud = Math.max(0, Math.min(1, +v || 0)); },
    // Set what the player carries. Digital worn items start switched on; the drone, deck and jammer start off.
    // What you had and had switched off (the phone's radio) stays off, unless fresh: a new evening. The power pack comes along by itself, it is no kit id.
    equip(ids, fresh = false) { const off = fresh ? [] : WORN.filter(id => kit.has(id) && !on.has(id)); kit.clear(); on.clear(); busy.clear(); for (const id of [...ids, ...(current.B?.w.pack.power ? ['tech'] : [])]) { if (!GEAR[id]) continue; kit.add(id); if (WORN.includes(id) && !off.includes(id)) on.add(id); } },
    has: id => kit.has(id),
    set(id, state) { if (!GEAR[id]) return; if (state) { if (!flat(id)) on.add(id); } else { on.delete(id); busy.delete(id); } },
    toggle(id) { sig.set(id, !on.has(id)); return on.has(id); },
    // Work a device hard for some seconds (a hack in progress).
    burst(id, seconds) { if (!GEAR[id] || flat(id)) return false; on.add(id); busy.set(id, clock + seconds); return true; },          // false: its battery is flat
    dark() { on.clear(); busy.clear(); },
    applyMud() { mud = 1; },
    // Everything that gives you away right now. player: {speed, stance 0..1, light 0..1, biome?}. seen: how far a man picks you out (1 = plain), seenAI: a machine. Both from what you really wear.
    signature(player = {}) {
      const v = player.speed || 0, run = Math.min(1, v / 5.5), B = current.B, S = current.S; let heat = 1 + run * .25, seen = 1, seenAI = 1;
      if (B) { heat = B.heat(v, { sheet: S.sheet, open: S.open, foil: S.foil, mud, suit: on.has('suit') }); seen = B.seen(player.biome ?? 6, v, 'man'); seenAI = B.seen(player.biome ?? 6, v, 'ai', S.known); }
      else { if (on.has('suit')) heat *= KIT.suit.cover; if (mud > 0) heat *= 1 - (1 - KIT.mud.cover) * mud; if (kit.has('ghillie')) seen *= .5; }
      return { rf: rfNow(), heat: Math.max(.04, heat), seen, seenAI, civ: B?.civ ?? 0, sound: run * (1 - .7 * (player.stance || 0)), light: player.light ?? .6 };
    },
    // receivers: [{id, x, z, live, los?(x,z)->0..1}] such as the relay mast and the survey drone.
    // Returns the bearings taken this step: [{id,x,z,angle,sigma,power}]. Each costs the player some secrecy.
    update(dt, player, receivers) {
      clock += dt; out.length = 0;
      for (const [id, t] of busy) if (t < clock) { busy.delete(id); if (!WORN.includes(id)) on.delete(id); }
      if (mud > 0) { const s = player.speed || 0; mud = Math.max(0, mud - dt * (.002 /* PLAYTEST: was .0035, half gone after 70 s of creeping: every hunter had it on at the edge of the wood and was warm again at the mast */ + (s > 4 ? .028 : s > 2 ? .007 : 0))); if (mud < .04) mud = 0; }
      const rf = rfNow(); fix.quiet += dt; fix.live = fix.quiet < 6;
      if (have) { const q = (fix.quiet < 6 ? 2.2 : 3.4) * dt, g = q * 3.2; pxx += g; pzz += g; }        // you may have walked since
      if (rf > 0) for (const r of receivers) {
        if (r.live === false) continue;
        const dx = player.x - r.x, dz = player.z - r.z, d = Math.hypot(dx, dz) || 1;
        const power = rf * (r.los ? .35 + .65 * (1 - r.los(player.x, player.z)) : 1) / (.4 + (d / 260) ** 1.6);
        if (power < .35) continue;                                  // lost in the noise
        const t = (timers.get(r.id) ?? 2.5 + rand() * 3) - dt * Math.min(2, .5 + power * .3); timers.set(r.id, t);
        if (t > 0) continue; timers.set(r.id, 3 + rand() * 1.5);
        const sigma = Math.max(.045, .26 / Math.sqrt(1 + power)), a = bearing(r.x, r.z, player.x, player.z) + gauss() * sigma;
        const b = { id: r.id, x: r.x, z: r.z, angle: (a + TAU) % TAU, sigma, power, t: clock }; out.push(b); fuse(b, rf);
      }
      if (have) {
        const r = Math.sqrt(Math.max(1, (pxx + pzz) / 2)); fix.estimate.x = mx; fix.estimate.z = mz; fix.estimate.r = r;
        fix.confidence = Math.max(0, Math.min(1, 1.15 - Math.log2(Math.max(8, r) / 8) / 5)) * Math.max(0, 1 - fix.quiet / 90);
        if (fix.quiet > 90) { have = false; fix.confidence = 0; fix.estimate.r = Infinity; fix.bearings.length = 0; }
      }
      return out;
    },
  };
  const out = [], flat = id => current.S?.batt?.[id] === 0;
  function rfNow() { let s = 0; for (const id of on) { const g = GEAR[id]; if (g) s = Math.max(s, 0) + (busy.has(id) ? g.busy || g.rf : g.rf); } return s; }
  function fuse(b, rf) {
    fix.quiet = 0; fix.bearings.push(b); if (fix.bearings.length > 12) fix.bearings.shift();
    const ux = Math.sin(b.angle), uz = -Math.cos(b.angle);          // direction of arrival
    if (!have) {                                                    // one bearing: a long thin guess, range from signal strength
      const rough = 260 * Math.max(.05, rf / b.power - .4) ** (1 / 1.6) * (1 + gauss() * .3), d = Math.min(1100, Math.max(40, rough)), along = (d * .45) ** 2, across = (d * b.sigma) ** 2 + 9;
      mx = b.x + ux * d; mz = b.z + uz * d;
      pxx = ux * ux * along + uz * uz * across; pzz = uz * uz * along + ux * ux * across; pxz = ux * uz * (along - across); have = true; return;
    }
    // Kalman update: the bearing measures only the offset at right angles to the line.
    const d = Math.max(20, Math.hypot(mx - b.x, mz - b.z)), nx = -(mz - b.z) / d, nz = (mx - b.x) / d, R = (d * b.sigma) ** 2 + 4;
    const e = wrap(b.angle - bearing(b.x, b.z, mx, mz)) * d, hx = pxx * nx + pxz * nz, hz = pxz * nx + pzz * nz, S = nx * hx + nz * hz + R;
    if (e * e / S > 25) { pxx *= 4; pzz *= 4; pxz *= 4; return; }      // does not fit: open the guess up
    const kx = hx / S, kz = hz / S; mx += kx * e; mz += kz * e; pxx -= kx * hx; pxz -= kx * hz; pzz -= kz * hz;
  }
  return sig;
}
