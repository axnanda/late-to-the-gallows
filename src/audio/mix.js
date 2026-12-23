// The mixing desk: how loud a thing is at your ear, from where, through what, in which room. Every sound in the game passes here.
// Loudness is absolute. KIND says how loud a kind of sound is (dB, same scale for all) at a distance; bank.json knows how loud each recording is; the desk does the sum.
// Distances then follow physics: twice as far, 6 dB less, less treble, 343 metres a second late, and dull and weak behind a hill or a wall.
export const C = 343, TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lin = d => Math.pow(10, d / 20), rnd = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;

// [names, dB, near m, far m, dull, more]. near: full level up to here. dull: how fast air and trees take the top off. pri: who wins when too much happens. dop: moving things shift pitch. wet: how much of it the room answers.
const KIND = [
  [/^shot_at20/, -8, 60, 5000, .3, { pri: 9 }], [/^shot_m4/, -14, 9, 700, .7, { pri: 7 }], [/^shot_hush/, -20, 5, 260, .9, { pri: 6 }], [/^shot_pistol/, -21, 4, 160, .9, { pri: 6 }], [/^shot_(xbow|sling)/, -20, 3, 70, 1, { pri: 5 }], [/^shot_bow/, -24, 2, 45, 1, { pri: 5 }], [/^shot_/, -10, 40, 3000, .4, { pri: 8 }],
  [/^mid_quiet/, -30, 30, 700, .6, { pri: 6 }], [/^mid_/, -13, 60, 2500, .3, { pri: 7 }], [/^far_at20/, -16, 260, 7000, .15, { pri: 8 }], [/^far_blast/, -15, 260, 7000, .12, { pri: 8 }], [/^far_/, -23, 200, 5000, .2, { pri: 6 }], [/^echo_/, -22, 1e9, 1e9, 0, { pri: 4 }], [/^launch/, -18, 4, 200, .7, { pri: 6 }],
  [/^crack/, -11, 4, 70, .1, { pri: 9, wet: .3 }], [/^(whizz|arrow)/, -19, 2, 24, .1, { pri: 7 }], [/^ricochet/, -22, 7, 260, .5, { pri: 4 }], [/^hit_(metal|machine|sheet|plate)/, -18, 6, 420, .5, { pri: 5 }], [/^hit_/, -20, 5, 240, .7, { pri: 4 }], [/^case_/, -34, 1.4, 25, 1, { pri: 1 }],
  [/^blast_l/, -7, 34, 5000, .25, { pri: 10 }], [/^blast_m/, -8, 20, 3000, .3, { pri: 9 }], [/^blast_s/, -10, 10, 1500, .4, { pri: 8 }], [/^(bang|tyre_burst)/, -13, 7, 900, .5, { pri: 7 }], [/^crash_l/, -11, 10, 1200, .5, { pri: 8 }], [/^crash_/, -14, 7, 700, .6, { pri: 7 }], [/^(windshield|bottom)/, -18, 5, 250, .7, { pri: 5 }],
  [/^step_/, -26, 2, 70, 1, { pri: 4 }], [/^(creep|crawl)_/, -32, 1.5, 24, 1, { pri: 3 }], [/^sole_/, -33, 2, 40, .9, { pri: 2 }], [/^(cloth|gear|pack|slosh)/, -34, 1.5, 18, 1.2, { pri: 1 }], [/^(land|slide|drop_prone|vault|climb)/, -24, 2, 60, .9, { pri: 4 }],
  [/^shout_/, -19, 7, 380, .5, { pri: 7 }], [/^talk_/, -26, 2.8, 70, .7, { pri: 6 }], [/^(radio_|murmur|warden|squelch|static)/, -29, 1.9, 45, .8, { pri: 6 }], [/^(hurt|groan|cough)/, -25, 2, 70, .8, { pri: 6 }], [/^(breath|teeth|swallow|drink)/, -40, 1, 9, 1.4, { pri: 2 }],
  [/^jay/, -25, 10, 420, .2, { pri: 5 }], [/^(crow|raven)/, -29, 50, 1300, .12, { pri: 3 }], [/^(squirrel|chipmunk|chickadee_alarm)/, -29, 9, 260, .2, { pri: 4 }], [/^(chickadee|nuthatch)/, -34, 10, 200, .25, { pri: 2 }], [/^(woodpecker|pileated)/, -31, 24, 600, .15, { pri: 2 }], [/^(owl|dog_)/, -32, 70, 1600, .1, { pri: 3 }], [/^dog$/, -32, 70, 1600, .1, { pri: 3 }], [/^(coyotes|geese)/, -33, 220, 4000, .05, { pri: 3 }],
  [/^grouse/, -15, 4, 160, .4, { pri: 7 }], [/^flush/, -25, 4, 90, .6, { pri: 3 }], [/^deer_snort/, -19, 7, 380, .4, { pri: 6 }], [/^deer_run/, -23, 6, 160, .6, { pri: 5 }], [/^scurry/, -33, 3, 40, .9, { pri: 2 }], [/^bark/, -17, 6, 700, .35, { pri: 7 }], [/^growl/, -26, 2, 30, .7, { pri: 6 }],
  [/^leaf_fall/, -42, 2, 20, 1, { pri: 1 }], [/^acorn/, -35, 3, 50, .8, { pri: 2 }], [/^(trunk|frost_pop)/, -34, 14, 260, .3, { pri: 2 }], [/^thud_far/, -34, 90, 900, .1, { pri: 2 }], [/^drip/, -40, 1.5, 16, 1, { pri: 1 }], [/^thunder/, -24, 1e9, 1e9, 0, { pri: 5 }],
  [/^wind_gust/, -31, 1e9, 1e9, 0], [/^wind_/, -36, 1e9, 1e9, 0], [/^leaves/, -38, 1e9, 1e9, 0], [/^quiet/, -52, 1e9, 1e9, 0], [/^rain_hood/, -31, 1e9, 1e9, 0], [/^rain_/, -32, 1e9, 1e9, 0], [/^brook_l/, -27, 5, 190, .5, { wet: .2 }], [/^brook_s/, -31, 3.5, 90, .6, { wet: .2 }], [/^dam/, -21, 9, 500, .4, { wet: .2 }],
  [/^v8/, -24, 5, 900, .5, { pri: 7, dop: 1 }], [/^ev/, -34, 4, 160, .6, { pri: 5, dop: 1 }], [/^(tyres|skid)/, -29, 4, 260, .8, { pri: 5, dop: 1 }], [/^(engine|gen_)/, -22, 4, 500, .6, { pri: 7 }], [/^(horn|beeper|siren)/, -17, 8, 1400, .3, { pri: 7, dop: 1 }], [/^(van_rattle|susp|brush|gear_)/, -31, 2.5, 90, .9, { pri: 3 }], [/^(car_|trunk_|van_|handbrake|key_)/, -24, 3, 180, .8, { pri: 6 }],
  [/^generator/, -25, 6, 520, .6, { pri: 5 }], [/^(hum|buzz|fan|oven|pump|jammer)/, -38, 1.5, 40, .9, { pri: 3 }], [/^(breaker|power_)/, -20, 5, 300, .6, { pri: 6 }],
  [/^(quad|hexa|fpv)/, -25, 7, 480, .45, { pri: 7, dop: 1 }], [/^uav/, -39, 100, 1600, .2, { pri: 5, dop: 1 }], [/^drone_/, -20, 7, 420, .5, { pri: 7 }], [/^rotor_hit/, -22, 5, 200, .6, { pri: 6 }], [/^(servo|dog_motor)/, -35, 3, 90, .8, { pri: 4 }], [/^(dogstep|sentry_turn)/, -30, 3, 90, .8, { pri: 5 }], [/^(bodystep|sentry_step)/, -25, 3, 140, .8, { pri: 6 }], [/^machine_/, -25, 4, 200, .6, { pri: 7 }], [/^jam$/, -24, 3, 60, .8, { pri: 5 }],
  [/^fire_(m|l)/, -26, 4, 260, .5, { pri: 5 }], [/^fire_/, -33, 2, 60, .7, { pri: 4 }], [/^(ignite|steam)/, -24, 3, 120, .7, { pri: 5 }], [/^(arc|spark|fuse)/, -30, 2, 60, .8, { pri: 4 }], [/^tree_/, -18, 9, 700, .4, { pri: 8 }], [/^branch/, -23, 4, 180, .7, { pri: 5 }], [/^twig/, -26, 2.5, 70, .9, { pri: 5 }],
  [/^break_\w+_l/, -14, 7, 600, .5, { pri: 7 }], [/^break_/, -20, 4, 260, .6, { pri: 5 }], [/^debris/, -26, 3, 120, .8, { pri: 3 }], [/^creak_big/, -24, 6, 260, .5, { pri: 6 }], [/^creak/, -31, 3, 90, .7, { pri: 4 }], [/^(scrape|roll)/, -28, 3, 90, .8, { pri: 4 }], [/_l$/, -14, 6, 420, .6, { pri: 6 }], [/_m$/, -21, 4, 180, .7, { pri: 4 }], [/_s$/, -28, 2.5, 60, .9, { pri: 2 }],
  [/^(chop|hammer|hammer_metal|weld)$/, -19, 4, 380, .6, { pri: 6 }], [/^(saw_|dig|pry|rope_snap|nails)/, -25, 3, 160, .7, { pri: 5 }], [/^(rattle|windup)/, -22, 4, 180, .7, { pri: 6 }], [/^flare/, -25, 3, 150, .7, { pri: 5 }], [/^(ui_|phone_|hack|make_|hitmark|pickup|drop_item|map_|tag|key|switch|pencil|camera)/, -31, 1e9, 1e9, 0, { pri: 8 }], [/^(mu_|sting)/, -27, 1e9, 1e9, 0, { pri: 8 }], [/^heart/, -26, 1e9, 1e9, 0, { pri: 3 }], [/^ring/, -24, 1e9, 1e9, 0, { pri: 8 }],
];
const PLAIN = { db: -28, near: 2, far: 90, dull: .8, pri: 3, wet: 1 };

// Rooms: length s, brightness hz, bass cut hz, how dense, early walls [ms...], how much of it you get
const ROOM = {
  forest: { T: .95, hi: 3400, lo: 170, k: 6.4, pre: .010, taps: 46, wet: .20 }, hemlock: { T: .7, hi: 2100, lo: 150, k: 8.5, pre: .008, taps: 40, wet: .17 }, open: { T: .8, hi: 1800, lo: 120, k: 6, pre: .045, taps: 7, wet: .07 },
  barn: { T: 1.7, hi: 3000, lo: 90, k: 3.3, pre: .012, taps: 26, wet: .42 }, house: { T: .5, hi: 3600, lo: 140, k: 11, pre: .004, taps: 18, wet: .40 }, trailer: { T: .28, hi: 4200, lo: 190, k: 19, pre: .003, taps: 14, wet: .40 }, van: { T: .2, hi: 3300, lo: 130, k: 26, pre: .002, taps: 12, wet: .42 }, shed: { T: .34, hi: 3900, lo: 150, k: 15, pre: .003, taps: 16, wet: .38 },
  culvert: { T: 2.1, hi: 2600, lo: 150, k: 2.7, pre: .006, taps: 9, wet: .62, comb: .0092 }, tower: { T: .5, hi: 4200, lo: 220, k: 9, pre: .004, taps: 12, wet: .22 },
}; ROOM.cabin = ROOM.house; ROOM.shop = ROOM.barn;

export function createMix(M) {
  const { ctx, L, bank } = M, kinds = new Map(), pool = [], flat = [], live = new Set(), voices = new Set(), vol = { master: .9, music: .7, world: 1, voice: 1, ui: 1 }, B = {}; let ac, conv = null, room = 'forest', zoneT = 0, ear = 0, ringT = 0, frameRays = 0, cansOn = false, mic_ = null, want_ = 'ears';
  const N = { dropped: 0, stolen: 0, rays: 0, made: 0 };
  const kind = n => { let k = kinds.get(n); if (!k) { const r = KIND.find(([x]) => x.test(n)) || KIND.find(([x]) => x.test(n.replace(/_\d+$/, ''))); k = r ? { ...PLAIN, db: r[1], near: r[2], far: r[3], dull: r[4], ...r[5] } : { ...PLAIN }; kinds.set(n, k); } return k; };
  const now = () => ac.currentTime, node = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };

  // world: everything out there (goes dull when your ears ring or a windscreen is in between). body: you. ui, music, air: beds that step back when something loud happens.
  function build() {
    ac = M.ac; if (B.master) return; const A = (n, v, to) => B[n] = node(v, to);
    A('master', vol.master, null); const lim = B.lim = ac.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = .0015; lim.release.value = .18; lim.connect(B.master); B.master.connect(ac.destination); if (want_ === 'cam') setTimeout(() => X.lens('cam'), 0);
    B.tone = ac.createBiquadFilter(); B.tone.type = 'lowpass'; B.tone.frequency.value = 20000; B.tone.Q.value = .3; B.cans = ac.createDynamicsCompressor(); B.cans.threshold.value = 0; B.cans.ratio.value = 1; B.cans.attack.value = .001; B.cans.release.value = .12;
    A('world', 1, B.tone); B.tone.connect(B.cans); B.cans.connect(lim); A('air', 1, B.world); A('body', 1, lim); A('ui', 1, lim); A('music', vol.music, lim); A('wetIn', 1, null); A('wetOut', 1, B.world);
    conv = [0, 1].map(() => { const i = node(0, null), c = ac.createConvolver(), o = node(0, B.wetOut); B.wetIn.connect(i); i.connect(c); c.connect(o); return { i, c, o, name: '' }; }); setRoom('forest', 0);
  }
  const irs = {};
  // An echo is a tenth of a second of sums: made in slices of 2 ms while the game loads (warmRooms). Asked for sooner, it is finished in one go.
  function* make(name) {
    const r = ROOM[name], sr = ac.sampleRate, n = Math.ceil(r.T * sr), b = ac.createBuffer(2, n, sr); let seed = 7; for (const c of name) seed = seed * 31 + c.charCodeAt(0) | 0; const rand = () => { seed = Math.imul(seed ^ seed >>> 15, 1 | seed) + 0x6D2B79F5 | 0; return ((seed ^ seed >>> 14) >>> 0) / 4294967296; };
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); for (let i = Math.floor(r.pre * sr * 1.6); i < n; i++) { const t = i / sr; d[i] = (rand() * 2 - 1) * Math.exp(-t * r.k) * Math.min(1, (t - r.pre) * 60) * .34; if ((i & 4095) === 0) yield; }
      for (let j = 0; j < r.taps; j++) { const t = r.pre * (1 + rand()) + Math.pow(rand(), 1.8) * r.T * .5, i = Math.floor(t * sr); if (i < n - 9) for (let q = 0; q < 8; q++) d[i + q] += (rand() < .5 ? -1 : 1) * Math.exp(-t * r.k) * (1.6 - q * .18) * (name === 'open' ? 2.2 : 1); }
      if (r.comb) { const m = Math.round(r.comb * sr * (c ? 1.013 : 1)); for (let i = m; i < n; i++) d[i] += d[i - m] * .62; } yield;
      const a = 1 - Math.exp(-TAU * r.hi / sr), h = Math.exp(-TAU * r.lo / sr); let y = 0, y2 = 0, x1 = 0, z = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / n, k = a * (1 - .55 * t); y += (d[i] - y) * k; y2 += (y - y2) * k; z = h * (z + y2 - x1); x1 = y2; d[i] = z * Math.min(1, (n - i) / (sr * .03)); e += d[i] * d[i]; if ((i & 4095) === 0) yield; }
      const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g; yield;
    }
    irs[name] = b;
  }
  const half = {}; function ir(name) { if (!irs[name]) { const g = half[name] ||= make(name); while (!g.next().done); delete half[name]; } return irs[name]; }
  async function warmRooms() { for (const name in ROOM) while (!irs[name]) { const g = half[name] ||= make(name), t = performance.now(); let over = false; while (!(over = g.next().done) && performance.now() - t < 2); if (over) delete half[name]; await new Promise(f => setTimeout(f, 8)); } }
  function setRoom(name, tc = .35) { if (!ROOM[name] || !conv) return; const to = conv.find(x => x.name === name && x.on) || conv.find(x => !x.on) || conv[0]; if (to.on && to.name === name) return; for (const x of conv) if (x !== to) { x.on = false; x.i.gain.setTargetAtTime(0, now(), tc + .001); x.o.gain.setTargetAtTime(0, now(), tc * 1.6 + .001); } if (to.name !== name) { to.c.normalize = false; to.c.buffer = ir(name); to.name = name; } to.on = true; to.i.gain.setTargetAtTime(1, now(), tc * .4 + .001); to.o.gain.setTargetAtTime(ROOM[name].wet, now(), tc + .001); room = name; }

  // ---- which room are you in, and how closed is it
  const boxes = new Map(); M.rooms = boxes;
  function boxAt(x, y, z) { for (const b of boxes.values()) if (b.hx ? Math.abs((x - b.x) * b.c - (z - b.z) * b.s) < b.hx && Math.abs((x - b.x) * b.s + (z - b.z) * b.c) < b.hz && y > b.y0 - .3 && y < b.y1 + .2 : x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && (b.y0 === undefined || y > b.y0) && (b.y1 === undefined || y < b.y1)) return b; return null; }
  // rooms the farm and the places tell about: [{id, sound, x, z, yaw, hx, hz, y0, y1 (or y, hy), doors: [ids], hurt}], doors [{id, open, link}]
  let askT = 0; function askRooms() {
    const F = ctx.site?.farm, P = ctx.places, D = [...(Array.isArray(F?.doors) ? F.doors : []), ...(Array.isArray(P?.doors) ? P.doors : [])]; /* JOINS: and the doors of the cabins */ for (const list of [F?.rooms, F?.roomList, P?.rooms]) if (Array.isArray(list)) for (const r of list) {
      if (!(r?.hx > 0 && r.hz > 0)) continue; const id = 'auto ' + r.id; let b = boxes.get(id); if (!b) { const y0 = r.y0 ?? r.y - (r.hy ?? 1.3), y1 = r.y1 ?? r.y + (r.hy ?? 1.3); boxes.set(id, b = { x: r.x, z: r.z, hx: r.hx, hz: r.hz, y0, y1, c: Math.cos(r.yaw || 0), s: Math.sin(r.yaw || 0), name: ROOM[r.sound] ? r.sound : y1 - y0 > 3.6 ? 'barn' : 'house', gap: 0 }); }
      let g = r.hurt || 0; if (r.doors) for (const d of D) if (r.doors.includes(d.id)) g = Math.max(g, d.link?.cut || d.gone ? .8 : (d.open || 0) * .7); b.gap = clamp(g); }
  }
  function zone() {
    if ((askT -= .22) < 0) { askT = 2; askRooms(); }
    const p = L.pos, y = p.y - .3; let n = null, k = 0; if (M.forced) { n = M.forced; k = /forest|open|hemlock|tower/.test(n) ? 0 : 1; }
    else if (L.quiet) { n = 'van'; k = .72; } else if (L.vehicle || L.inside > .7) { const v = L.vehicle; n = 'van'; k = v ? 1 - (v.windowOpen || 0) * .5 - (v.doorAjar ? .25 : 0) : .9; }
    else { const b = boxAt(p.x, y, p.z); if (b) { n = b.name; k = 1 - (b.gap || 0); } else { const at = ctx.places?.at?.(p.x, p.z), s = ctx.site?.indoor?.(p.x, y, p.z) || 0; if (at?.sound && !(ctx.matter?.ray?.(p.x, y, p.z, 0, 1, 0, 9) == null)) { n = at.sound; k = .8; } else if (s > .4) { const up = ctx.site?.ray?.(p.x, y, p.z, 0, 1, 0, 14)?.t ?? 3; n = up > 3.4 ? 'barn' : 'house'; k = s; } } }
    L.closed = k; if (!n) { const bio = ctx.forest?.biome?.(p.x, p.z), op = ctx.terrain?.open?.(p.x, p.z) ?? 0; L.biome = bio ? String(bio.name || bio.id || '') : L.biome; n = op > .55 ? 'open' : /hemlock|gully|spruce|conifer/i.test(String(bio?.id || '') + (bio?.name || '')) ? 'hemlock' : 'forest'; } if (n !== room) setRoom(n);
  }

  // ---- what stands in between: 0 nothing, 1 a hill. A few rays a frame, remembered for a while.
  const seen = new Map();
  function block(p) {
    const ox = L.pos.x, oy = L.pos.y, oz = L.pos.z, dx = p.x - ox, dy = (p.y ?? oy) + .4 - oy, dz = p.z - oz, d = hyp(dx, dy, dz); if (d < 2.5) return 0; frameRays++; N.rays++; const x = dx / d, y = dy / d, z = dz / d, m = d - .8; let o = 0;
    const H = ctx.terrain?.height; if (H && d > 14) { const n = Math.min(14, 3 + (d / 24 | 0)); let up = 0; for (let i = 1; i <= n; i++) { const t = i / (n + 1), e = H(ox + dx * t, oz + dz * t) - (oy + dy * t); if (e > up) up = e; } if (up > .3) o = clamp(.3 + up * .055, .3, .95); }                          // a few heights on the way are enough: just over the brow sound bends down to you, behind a real hill little is left
    if (o < .6 && d < 160) { const s = ctx.site?.ray?.(ox, oy, oz, x, y, z, m); if (s && s.t < m) o = Math.max(o, /glass|window|fence|wire|net/.test(s.kind || '') ? .12 : .5); if (o < .4 && d < 70) { const q = ctx.matter?.ray?.(ox, oy, oz, x, y, z, m, { glass: false }); if (q && q.t < m && (q.part?.vol ?? .1) > .02) o = Math.max(o, .42); } }
    const b = boxAt(p.x, p.y ?? oy, p.z), mine = boxAt(ox, oy, oz); if (b !== mine) o = Math.max(o, .5 * (1 - (b?.gap || 0) * .7)); return o;
  }
  function blocked(p) { const k = (Math.round(p.x / 4) * 73856093) ^ (Math.round(p.z / 4) * 19349663) ^ Math.round((p.y || 0) / 5), s = seen.get(k), t = M.clock; if (s && t - s.t < 1.2) return s.o; if (frameRays >= 3) return s ? s.o : .2; if (seen.size > 160) seen.clear(); const o = block(p); seen.set(k, { t, o }); return o; }

  // ---- level, dullness and direction for a listener who looks down -Z
  const Q = { d: 0, g: 0, cut: 20000, x: 0, y: 0, z: -1 };
  function locate(k, p, o = 0, q = Q) {
    const dx = p.x - L.pos.x, dy = (p.y ?? L.pos.y) - L.pos.y, dz = p.z - L.pos.z, d = hyp(dx, dy, dz), c = Math.cos(L.yaw), s = Math.sin(L.yaw), r = Math.max(d, .001); q.d = d;
    q.g = k.near > 1e8 ? 1 : (d < k.near ? 1 : k.near / d) * clamp((k.far - d) / (k.far * .3)) * (1 - .62 * o); q.cut = clamp(20000 * Math.exp(-Math.max(0, d - k.near * .5) * k.dull * .011) * Math.pow(.09, o * (d < 12 ? .6 : 1)), 190, 20000); if (L.closed && !boxAt(p.x, p.y ?? L.pos.y, p.z) && d > 3) { q.cut = Math.min(q.cut, 20000 - 18200 * L.closed * (L.vehicle ? .9 : .8)); q.g *= 1 - .3 * L.closed; }
    const near = clamp(d / 1.2, .12, 1); q.x = (dx * c - dz * s) / r * near; q.z = (dx * s + dz * c) / r * near - (1 - near) * .4; q.y = dy / r * near; if (L.lost) q.x *= 1 - L.lost * .75; return q;
  }

  // ---- chains are kept and used again: filter, level, direction, room
  function chain(placed, bus, close) {
    const n = (placed ? pool : flat).pop() || (() => { N.made++; const c = { placed, f: ac.createBiquadFilter(), g: ac.createGain(), p: null, s: null, bus: null, end: null }; c.f.type = 'lowpass'; c.f.Q.value = .25; c.f.connect(c.g); if (placed) { c.p = ac.createPanner(); c.p.rolloffFactor = 0; c.p.panningModel = 'equalpower'; c.g.connect(c.p); c.end = c.p; } else if (ac.createStereoPanner) { c.sp = ac.createStereoPanner(); c.g.connect(c.sp); c.end = c.sp; } else c.end = c.g; c.s = ac.createGain(); c.g.connect(c.s); c.s.connect(B.wetIn); return c; })();
    if (n.bus !== bus) { if (n.bus) n.end.disconnect(n.bus); n.end.connect(bus); n.bus = bus; } if (n.p) { const m = close && ctx.hrtf !== false && !L.lost && L.hrtf < 14 ? 'HRTF' : 'equalpower'; if (n.p.panningModel !== m) n.p.panningModel = m; n.hr = m === 'HRTF'; if (n.hr) L.hrtf++; }
    for (const p of [n.g.gain, n.f.frequency, n.s.gain, n.p?.positionX, n.p?.positionY, n.p?.positionZ]) if (p) { p.cancelScheduledValues(0); p.want = undefined; } return n;
  }
  function free(n) { if (n.hr) L.hrtf--; n.hr = false; const a = n.placed ? pool : flat; n.g.gain.cancelScheduledValues(0); n.g.gain.value = 0; if (a.length < 40) a.push(n); else { n.end.disconnect(); n.s.disconnect(); } }
  const smooth = (p, v, tc) => { const o = p.want; if (o !== undefined && Math.abs(v - o) <= Math.abs(o) * .012 + 1e-4) return; p.want = v; p.setTargetAtTime(v, now(), tc); }, put = (p, v, tc) => { if (tc) smooth(p, v, tc); else p.value = p.want = v; };
  const aim = (n, q, gain, tc) => { put(n.g.gain, gain, tc); put(n.f.frequency, q.cut, tc); const p = n.p; if (!p) return; if (p.positionX) { put(p.positionX, q.x, tc); put(p.positionY, q.y, tc); put(p.positionZ, q.z, tc); } else p.setPosition(q.x, q.y, q.z); };

  // ---- one sound, once. o: pos, gain (1 = as loud as its kind), db (instead of the kind's), pitch, vary, delay s, bus, wet, lag (false: no travel time), pri, cut hz, late s (how long it may wait for decoding)
  const MAX = 46; let quietest = null;
  function one(name, o = {}) {
    if (!ac || !M.on || ac.state === 'closed') return null; const s = bank.get(name); if (!s) { if (!bank.info(name)) return null; const h = { stop() { h.dead = true; } }, t0 = now(); bank.load(name).then(b => { if (b && !h.dead) { const late = now() - t0; if (late <= (o.late ?? .09) + (o.delay || 0)) { const r = one(name, { ...o, delay: Math.max(0, (o.delay || 0) - late) }); if (r) h.stop = r.stop; } } }); return h; }
    const k = kind(name), pos = o.pos; let q = null, t = o.delay || 0, g = (o.gain ?? 1) * lin((o.db ?? k.db) - s.lev), rel = o.gain ?? 1;
    if (pos) { const far2 = (pos.x - L.pos.x) ** 2 + (pos.z - L.pos.z) ** 2; if (far2 > k.far * k.far) return null; const oc = o.open || far2 < 9 ? 0 : blocked(pos); q = locate(k, pos, oc); g *= q.g; rel *= q.g; if (o.lag !== false && q.d > 8) t += q.d / C; } const loud = 20 * Math.log10(rel * lin(o.db ?? k.db) + 1e-9); if (loud < -66 + (ear > .4 ? 16 * ear : 0)) return null;
    const pri = (o.pri ?? k.pri) + (loud + 40) * .12; if (voices.size >= MAX) { let w = null; for (const v of voices) if (!w || v.pri < w.pri) w = v; if (!w || w.pri >= pri) { N.dropped++; return null; } N.stolen++; w.stop(.015); voices.delete(w); }
    const src = ac.createBufferSource(); src.buffer = s.buf; src.playbackRate.value = clamp((o.pitch || 1) * (1 + (Math.random() * 2 - 1) * (o.vary ?? .035)), .1, 6); const bus = o.bus || (k.near > 1e8 ? B.ui : pos ? B.world : B.body), n = chain(!!pos, bus, q && q.d < 45 && k.pri > 2); aim(n, q || { cut: o.cut || 20000 }, g, 0); if (pos && o.cut) n.f.frequency.value = Math.min(o.cut, q.cut); if (n.sp) n.sp.pan.value = o.pan || 0; n.s.gain.value = (o.wet ?? (pos ? 1 : .7)) * k.wet * (q ? clamp(.5 + q.d / 30, .5, 1.6) : 1) * (bus === B.ui || bus === B.music ? 0 : 1);
    let fx = null; if (o.fx) { fx = speaker(o.fx); src.connect(fx.a); fx.b.connect(n.f); } else src.connect(n.f); const at = now() + t, v = { name, at, pri, src, n, d: q ? q.d : 0, loud, stop(sec = .06) { if (v.over) return; try { n.g.gain.cancelScheduledValues(0); n.g.gain.setTargetAtTime(0, now(), sec / 3 + .001); src.stop(now() + sec + .02); } catch { /* already over */ } } }; voices.add(v); src.onended = () => { v.over = true; voices.delete(v); src.disconnect(); if (fx) fx.b.disconnect(); free(n); }; src.start(at, s.skip + (o.from || 0)); if (o.len) src.stop(at + o.len); return v;
  }
  // a small loudspeaker: 'radio' (earpiece, shoulder), 'robot' (a machine's chest), 'phone'
  let bent = null; function speaker(kindOf) { if (!bent) { bent = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; bent[i] = Math.tanh(x * 3.2) / Math.tanh(3.2); } } const a = ac.createBiquadFilter(), w = ac.createWaveShaper(), b = ac.createBiquadFilter(); a.type = 'bandpass'; a.frequency.value = kindOf === 'robot' ? 900 : 1500; a.Q.value = kindOf === 'robot' ? .9 : .7; w.curve = bent; b.type = 'peaking'; b.frequency.value = kindOf === 'robot' ? 520 : 2300; b.Q.value = 3; b.gain.value = 9; a.connect(w); w.connect(b); return { a, b }; }
  // a family name, or one of its takes
  const play = (f, o) => { const n = bank.pick(f); return n ? one(n, o) : null; };

  // ---- a sound that goes on. h.set({pos, gain, pitch, cut}) as often as you like; it opens and closes itself when it can or cannot be heard
  function loop(f, o = {}) {
    let s = null, n = null, over = false, pd = -1, pt = 0, vr = 0, occ = 0, inf = null, k = null; const want = { gain: 1, pitch: 1, ...o }, h = { name: f, want, get on() { return !!s; }, pri: 0 };
    const open = () => { const name = inf ? inf.name : bank.pick(f); inf = name && bank.get(name); if (!inf) return false; h.take = name; k = kind(name); s = ac.createBufferSource(); s.buffer = inf.buf; s.loop = true; if (inf.loop) { s.loopStart = .07; s.loopEnd = .07 + inf.loop; } n = chain(!!want.pos, want.bus || (k.near > 1e8 ? B.air : want.pos ? B.world : B.body), k.pri > 4); n.g.gain.value = 0; n.g.gain.want = 0; s.connect(n.f); s.playbackRate.value = want.pitch; s.start(now(), inf.loop ? .07 + Math.random() * inf.loop * .98 : 0); if (want.pos) { occ = blocked(want.pos); } return true; };
    const shut = (sec = .1) => { if (!s) return; const a = s, b = n; s = n = null; b.g.gain.cancelScheduledValues(0); b.g.gain.setTargetAtTime(0, now(), sec / 3 + .001); a.stop(now() + sec + .05); a.onended = () => { a.disconnect(); free(b); }; };
    h.set = v => { if (typeof v === 'number') want.gain = v; else if (v) { if (v.x !== undefined && v.z !== undefined && !v.pos) want.pos = v; else Object.assign(want, v); } return h; }; h.stop = sec => { over = true; live.delete(h); shut(sec ?? .15); }; h.occlude = () => { if (want.pos && s) { occ += (block(want.pos) - occ) * .7; } };
    h.tick = dt => {
      if (over) return; if (h.cool > M.clock) { shut(.3); return; } if (!k) { const nm = bank.pick(f); if (!nm) return; k = kind(nm); } let g = want.gain, q = null, rate = want.pitch;
      if (want.pos) { q = locate(k, want.pos, want.open ? 0 : occ); g *= q.g; if (k.dop && pd >= 0 && dt > 0) { vr += (clamp((q.d - pd) / dt, -60, 60) - vr) * Math.min(1, dt * 5); rate *= C / (C + vr); } pd = q.d; if (want.cut) q.cut = Math.min(q.cut, want.cut); } else { Q.cut = want.cut || 20000; q = Q; }
      h.loud = 20 * Math.log10(g + 1e-9) + (want.db ?? k.db); if (h.loud < -68) { if (s && (pt += dt) > 1.5) shut(); else if (s) smooth(n.g.gain, 0, .1); return; } pt = 0; if (!s && !open()) return; aim(n, q, g * lin((want.db ?? k.db) - inf.lev), want.tc || .05); smooth(n.s.gain, want.wet ?? (want.pos ? k.wet * .8 : 0), .1); smooth(s.playbackRate, clamp(rate, .15, 5), .05);
    };
    live.add(h); return h;
  }

  // ---- your ears: a bang makes quiet things quieter for a while, a near one makes them ring
  function bang(k) { ear = Math.max(ear, clamp(k)); } function ring(a) { a = clamp(a); ringT = Math.max(ringT, a); bang(a); if (a > .45 && ctx.settings?.ringing !== false) play('ring', { gain: a * a * 1.2, vary: .02 }); }
  let rr = 0, fullT = 0; const MOST = 36;                                                                                                                       // placed loops at once; the faintest rest for a second
  function update(dt) {
    ear = Math.max(0, ear - dt * (ear > .6 ? .45 : .22)); ringT = Math.max(M.ears || 0, ringT - dt * .22); frameRays = 0; if ((zoneT -= dt) < 0) { zoneT = .22; zone(); }
    smooth(B.tone.frequency, clamp(20000 * Math.pow(.07, clamp(ringT * 1.1)) * (M.under ? .03 : 1) * (1 - (L.hear < 1 ? (1 - L.hear) * 2.2 : 0)), 300, 20000), .06); smooth(B.world.gain, vol.world * (L.hear >= 1 ? 1 + (L.hear - 1) * .9 : L.hear) * (1 - ringT * .45) * (cansOn ? .3 : 1) * (M.asleep ? .3 : 1), M.asleep ? .5 : .08); smooth(B.air.gain, (1 - ear * .85) * (1 - (M.focus || 0) * .35), ear > .5 ? .02 : .25); smooth(B.wetOut.gain, 1 - ringT * .5, .1);
    smooth(B.music.gain, vol.music * (1 - ear * .5), .2);
    let i = 0, n = live.size, a = rr++ % Math.max(1, n); for (const h of live) { if (n && (i === a || i === (a + (n >> 1)) % n) && h.on) h.occlude(); i++; h.tick(dt); } if ((fullT -= dt) < 0) { fullT = .5; const a = []; for (const h of live) if (h.on && h.want.pos) a.push(h); if (a.length > MOST) { a.sort((x, y) => x.loud - y.loud); for (let i = 0; i < a.length - MOST; i++) a[i].cool = M.clock + 1.2; } }
  }
  M.playing = name => { for (const v of voices) if (v.name === name) return true; for (const h of live) if (h.on && h.take === name) return true; return false; };
  const X = { build, B, vol, one, play, loop, kind, locate, blocked, bang, ring, update, setRoom, boxAt, now, smooth, node, live, voices, N, get ear() { return ear; }, get room() { return room; }, get ringing() { return ringT; }, ROOM, ir, warmRooms,
    // EYES: the small microphone of a body camera: nothing below 150 Hz or above 7.5 kHz, hardly any left and right, and a shot pushes everything else down for half a second
    lens(kind) { want_ = kind; if (!B.master || (mic_ ? 'cam' : 'ears') === kind) return; const d = ac.destination; B.master.disconnect(); if (kind !== 'cam') { mic_ = null; B.master.connect(d); return; }
      const f = (type, hz, q = .7) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = hz; n.Q.value = q; return n; }, hp = f('highpass', 150), mid = f('peaking', 2600, .8), lp = f('lowpass', 7500), duck = ac.createDynamicsCompressor(), sp = ac.createChannelSplitter(2), mg = ac.createChannelMerger(2), g = ac.createGain(), w = .35; mid.gain.value = 4; duck.threshold.value = -30; duck.knee.value = 4; duck.ratio.value = 14; duck.attack.value = .002; duck.release.value = .5; g.gain.value = 1;
      B.master.connect(hp); hp.connect(mid); mid.connect(lp); lp.connect(duck); duck.connect(sp); for (const [i, o] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const k = ac.createGain(); k.gain.value = i === o ? (1 + w) / 2 : (1 - w) / 2; sp.connect(k, i); k.connect(mg, 0, o); } mg.connect(g); g.connect(d); mic_ = g; },
    volume(v = {}) { Object.assign(vol, v); if (!B.master) return; const t = now(); B.master.gain.setTargetAtTime(vol.master, t, .03); B.ui.gain.setTargetAtTime(vol.ui, t, .03); },
    // headphones that turn the woods up and gunshots down
    cans(on) { cansOn = !!on; if (!B.cans) return; B.cans.threshold.setTargetAtTime(on ? -30 : 0, now(), .05); B.cans.ratio.setTargetAtTime(on ? 8 : 1, now(), .05); } }; return X;
}
