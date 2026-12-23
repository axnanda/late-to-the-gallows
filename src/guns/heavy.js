// LOUD ON PURPOSE: how the big things are built, held and worked. Same tables as specs.js and works.js, which take these in; names, weights, times and texts are in ../kit.js. Effects: boom.js.
// More fields of HOLD: kind = resting pose (POSE below), left / right = where a hand belongs when nothing else is going on, need = 'rest' (will not fire standing) or 'low' (kneel at least), loose = how much wider it shoots off nothing,
// tool = the swing that a trigger starts, power = what a held trigger does (burner, saw, torch), rounds = rounds that show in the gun, slot3 = the key for the big thing takes it
const V = (x, y, z) => [x, y, z];
export const DEFS2 = {
  pipe: { name: 'Long pipe', speed: 118, drag: .0011, damage: 260, loud: 2700, m: 2.2, flash: 1.6, zero: 40, brass: null, heavy: 3, load: 'wall', lob: 1, rocket: 1, cal: .09, vent: 11 },
  oneshot: { name: 'Throw-away', speed: 140, drag: .0014, damage: 220, loud: 2400, m: 1.1, flash: 1.3, zero: 45, brass: null, heavy: 2.4, load: 'single', lob: 1, rocket: 1, cal: .07, vent: 7 },
  six: { name: 'Six pack', speed: 76, drag: .003, damage: 170, loud: 160, m: .23, flash: .14, zero: 35, brass: null, heavy: 1.5, load: 'he', lob: 1, cal: .04 },
  belt: { name: 'Belt gun', speed: 845, drag: .00085, damage: 66, loud: 1500, m: .0095, flash: .9, zero: 150, brass: 'rifle', heavy: 1.15, cal: .0078, streak: 5 },
  fifty: { name: 'The fifty', speed: 850, drag: .00042, damage: 340, loud: 2300, m: .042, flash: 2.2, zero: 150, brass: 'big', heavy: 3.4, cal: .0127, dusty: 1 },
  auto12: { name: 'Street sweeper', speed: 455, drag: .006, damage: 60, loud: 700, m: .028, flash: .8, zero: 40, brass: 'hull', heavy: 1.2, load: 'slug', cal: .018 },
  burner: { name: 'Brush burner', speed: 0, drag: 0, damage: 0, loud: 45, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 },
  chainsaw: { name: 'Chain saw', speed: 0, drag: 0, damage: 0, loud: 420, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 },
  torch: { name: 'Cutting torch', speed: 0, drag: 0, damage: 0, loud: 14, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 },
  sledge: { name: 'Sledgehammer', speed: 0, drag: 0, damage: 0, loud: 90, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 }, felling: { name: 'Felling axe', speed: 0, drag: 0, damage: 0, loud: 55, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 }, wreck: { name: 'Wrecking bar', speed: 0, drag: 0, damage: 0, loud: 28, m: 0, flash: 0, zero: 0, brass: null, heavy: 0, beam: 1, cal: 0 },
};
export const LOADS2 = { wall: { boom: 3.4, heat: .5 }, hard: { boom: 1.1, heat: 1, punch: 90000 }, fog: { boom: 0, secs: 55 }, single: { boom: 2.0, heat: .8, punch: 52000 }, slug: { pellets: 0, m: .028, heavy: 1.6, lock: 1, cal: .018 }, shot: { pellets: 9, damage: 30, drag: .0058, sigma: .012, m: .0035, q: .9, cal: .0084 } };
const TRIG = { trigger: { r: [1, 0, 0], a: -.20 } }, legs = a => ({ bipodL: { r: [1, 0, 0], a }, bipodR: { r: [1, 0, 0], a } });
export const MOVES2 = { pipe: { ...TRIG, hammer: { r: [1, 0, 0], a: .6 } }, oneshot: { trigger: { t: [0, -.003, 0] } }, six: { ...TRIG, drum: { r: [0, 0, 1], a: 1.0472 } }, belt: { ...TRIG, ...legs(-1.45), mag: { t: [-.02, -.20, .01] } }, fifty: { ...TRIG, ...legs(-1.5), mag: { t: [0, -.22, .02] } }, auto12: { ...TRIG, mag: { t: [0, -.24, 0] } }, burner: {}, chainsaw: {}, torch: {}, sledge: {}, felling: {}, wreck: {} };
export const HOLD2 = {
  pipe: { kind: 'tube', relief: .20, zoom0: 48, left: 'fore', reload: 'pipe', rounds: 1, big: 1, slow: .88 }, oneshot: { kind: 'tube', relief: .24, zoom0: 50, left: 'under', right: 'haft', reload: 'none', big: 1 },
  six: { kind: 'launcher', relief: .30, zoom0: 50, left: 'vert', reload: 'six', gz: .012 }, belt: { kind: 'heavy', relief: .30, zoom0: 46, reload: 'belt', grab: 'boxed', loose: 5, big: 1, slow: .80, hot: 1 },
  fifty: { kind: 'heavy', relief: .085, glass: 'big', steps: [14, 8, 4.5], reload: 'box', need: 'low', loose: 3, big: 1, slow: .78, push: 1.5 }, auto12: { kind: 'long', relief: .30, zoom0: 48, left: 'vert', reload: 'box' },
  burner: { kind: 'low', relief: .36, zoom0: 54, reload: 'none', power: 'burner', big: 1, slow: .86 }, chainsaw: { kind: 'saw', relief: .5, zoom0: 58, left: 'over', reload: 'none', power: 'saw', big: 1, slow: .92 }, torch: { kind: 'lamp', relief: .5, zoom0: 58, hand: 1, left: 'steady', right: 'bottle', reload: 'none', power: 'torch', big: 1 },
  sledge: { kind: 'swing', relief: .5, zoom0: 58, left: 'haftL', right: 'haft', reload: 'none', tool: 'swing_over', big: 1 }, felling: { kind: 'swing', relief: .5, zoom0: 58, left: 'haftL', right: 'haft', reload: 'none', tool: 'swing_side', big: 1 }, wreck: { kind: 'swing', relief: .5, zoom0: 58, left: 'haftL', right: 'haft', reload: 'none', tool: 'pry', big: 1 },
};
export const HEAVY_IDS = Object.keys(HOLD2);
// where they live when you do not look along them: x y z of the grip from the eye, pitch yaw roll. aim: the same with the sight button held, for what has no sights
export const POSE = {
  tube: { hip: [.150, -.185, -.235, .10, .03, .05], run: [.120, -.300, -.250, .62, .55, .30], tuck: [.150, -.330, -.160, .75, .16, .10] }, low: { hip: [.150, -.330, -.270, .03, .05, .02] }, saw: { hip: [.200, -.385, -.340, .56, .66, .12], aim: [.150, -.350, -.390, .50, .56, .06], run: [.150, -.400, -.260, -.35, .40, .15], tuck: [.120, -.380, -.260, .25, .20, .10] }, lamp: { hip: [.115, -.200, -.380, .10, .16, .05], aim: [.045, -.140, -.440, .02, .10, .02] },
  swing: { hip: [.150, -.285, -.330, .58, .40, -.25], aim: [.105, -.175, -.350, .66, .30, -.20], run: [.160, -.420, -.330, .35, .80, -.10], tuck: [.170, -.380, -.300, .95, .35, -.10] },
};
export const PLACES2 = {
  vert: { s: 'fore', o: V(0, 0, 0), d: V(.30, -.10, -.95), n: V(.94, 0, .30), along: .070, out: .034, f: 'grip' },
  haft: { p: V(0, 0, 0), d: V(-.80, -.12, -.58), n: V(-.42, .90, .06), along: .078, out: .024, f: 'grip' }, haftL: { s: 'fore', o: V(0, 0, 0), d: V(.80, -.12, -.58), n: V(.42, .90, .06), along: .078, out: .024, f: 'grip' },
  under: null, steady: { s: 'fore', o: V(-.02, -.045, .02), d: V(.60, .10, -.79), n: V(.30, .95, .05), along: .078, out: .022, f: 'hold' },
  bottle: { p: V(0, -.005, .015), d: V(-.72, -.10, -.68), n: V(-.55, .83, .02), along: .078, out: .040, f: 'grip' }, over: { s: 'fore', o: V(0, 0, 0), d: V(.22, -.12, -.97), n: V(.05, -.98, .12), along: .084, out: .020, f: 'grip' },
  under2: { s: 'fore', o: V(0, -.004, 0), d: V(.55, .15, -.82), n: V(.15, .98, .10), along: .078, out: .024, f: 'hold' },
  nose: { s: 'load', o: V(0, -.030, .02), d: V(.70, .15, -.70), n: V(.12, .98, .15), along: .080, out: .022, f: 'hold' }, nosepush: { s: 'load', o: V(0, -.026, .13), d: V(.55, .15, -.82), n: V(.12, .98, .15), along: .080, out: .022, f: 'hold' },
  sixin: { s: 'load', o: V(-.020, .004, -.010), d: V(.62, .20, .76), n: V(.55, .10, -.83), along: .115, out: .010, f: 'pinch' }, sixturn: { s: 'load', o: V(-.075, -.060, .070), d: V(.55, .10, -.82), n: V(.92, .20, .33), along: .085, out: .030, f: 'cradle' },
  boxed: { s: 'mag', o: V(-.045, -.050, 0), d: V(.30, .20, -.93), n: V(.90, .40, .15), along: .078, out: .045, f: 'open' }, boxdown: { s: 'mag', o: V(-.060, -.240, .05), d: V(.30, .20, -.93), n: V(.90, .40, .15), along: .078, out: .045, f: 'open' }, lid: { s: 'load', o: V(0, .030, .01), d: V(.75, -.20, -.63), n: V(.05, -.98, .18), along: .085, out: .016, f: 'open' },
};
delete PLACES2.under;                                                     // (specs above say 'under': the tube of works.js; the throw-away has its own)
HOLD2.oneshot.left = 'under2';
const Z = [0, 0, 0, 0, 0, 0], at = (u, ...g) => [u, ...g, ...Z.slice(g.length)];
export const WORKS2 = {
  // the rocket goes in from the front: tube down off the shoulder, the nose in your left hand, home it goes
  pipe: { secs: 1, g: [at(0), at(.14, -.06, -.07, .16, .12, -.42, .10), at(.60, -.06, -.08, .18, .14, -.46, .10), at(.72, -.055, -.075, .20, .12, -.44, .10), at(.84, -.03, -.04, .10, .08, -.20, .05), at(1)], L: [[0, 'fore'], [.12, 'fore'], [.24, 'pouch'], [.36, 'pouch'], [.56, 'nose', 0, .10], [.64, 'nose'], [.74, 'nosepush'], [.80, 'nosepush'], [.96, 'fore']], R: [[0, 'grip']], s: [[.03, 'lower'], [.30, 'velcro'], [.64, 'shell_in'], [.74, 'mag_in'], [.86, 'raise'], [.93, 'select']], e: [[.74, 'in']], held: [['rocket', 'L', .30, .74]] },
  six_in: { secs: .50, g: [at(0), at(1, -.05, .035, .035, .16, .36, -.42)], L: [[0, 'home'], [.45, 'sixturn'], [1, 'pouch']], R: [[0, 'grip']], s: [[.3, 'cyl_open']] },
  six: { secs: 1, base: [-.05, .035, .035, .16, .36, -.42], g: [at(0), at(.60), at(.74, 0, .006, .008, .02, 0, 0), at(1)], L: [[0, 'pouch'], [.16, 'pouch'], [.52, 'sixin', 0, .05], [.70, 'sixin'], [.78, 'sixturn'], [.88, 'sixturn'], [1, 'pouch']], R: [[0, 'grip']], m: { drum: [[.78, 0], [.90, 1], [.96, 1]] }, s: [[.68, 'shell_in'], [.80, 'crank']], e: [[.72, 'one']], held: [['round40', 'L', .13, .72]] },
  six_out: { secs: .42, base: [-.05, .035, .035, .16, .36, -.42], unbase: 1, g: [at(0), at(1)], L: [[0, 'pouch'], [.4, 'sixturn'], [.95, 'home']], R: [[0, 'grip']], s: [[.3, 'cyl_close']] },
  // the green box and its belt: off, on, lay the belt in, lid down, pull it back
  belt: { secs: 1, g: [at(0), at(.08, -.02, .035, .03, .10, -.05, .14), at(.52, -.02, .045, .02, .12, -.05, .16), at(.74, -.015, .035, .02, .08, -.02, .06), at(.90, 0, .012, .03, .02, 0, -.05), at(1)], L: [[0, 'home'], [.07, 'lid'], [.11, 'lid', 0, .06], [.17, 'boxed'], [.22, 'boxed'], [.28, 'boxdown'], [.37, 'pouch'], [.44, 'pouch'], [.55, 'boxdown'], [.60, 'boxed'], [.65, 'boxed'], [.71, 'lid', 0, .05], [.77, 'lid', 0, .05], [.80, 'lid'], [.84, 'lid'], [.97, 'home']], R: [[0, 'grip'], [.84, 'grip'], [.89, 'bigbolt'], [.94, 'bigbolt'], [1, 'grip']], s: [[.08, 'cyl_open'], [.21, 'mag_out'], [.60, 'mag_in_big'], [.72, 'gate'], [.76, 'gate'], [.80, 'cyl_close'], [.89, 'bolt_open'], [.93, 'bolt_close']], e: [[.21, 'out'], [.80, 'in']], held: [['mag', 'L', .21, .605]], gone: [['mag', .37, .43]] },
  box: { secs: 1, g: [at(0), at(.13, -.02, .04, .03, .18, .04, -.20), at(.45, -.02, .045, .03, .20, .04, -.22), at(.66, -.02, .055, .02, .22, .04, -.16), at(.84, -.01, .02, .03, .05, 0, -.10), at(1)], L: [[0, 'home'], [.12, 'mag'], [.18, 'mag'], [.27, 'magdown'], [.38, 'pouch'], [.44, 'pouch'], [.57, 'magdown'], [.65, 'mag'], [.72, 'slap'], [.76, 'slap'], [.90, 'home']], R: [[0, 'grip'], [.78, 'grip'], [.84, 'bigbolt'], [.92, 'bigbolt'], [1, 'grip']], s: [[.02, 'aim'], [.17, 'mag_out'], [.64, 'mag_in_big'], [.84, 'bolt_open'], [.90, 'bolt_close']], e: [[.18, 'out'], [.65, 'in']], held: [['mag', 'L', .17, .655]], gone: [['mag', .38, .43]] },
  // the empty tube goes over the shoulder into the leaves
  toss: { secs: .7, soft: 1, g: [at(0), at(.35, .02, .02, .06, .25, .2, .1), at(.70, .24, -.02, .10, .10, .9, .6), at(1, .34, -.45, .10, -.60, 1.1, .9)], L: [[0, 'home'], [.4, 'rest'], [1, 'rest']], R: [[0, 'haft']], e: [[.72, 'drop']] },
  // work: back, round, through. off is turned in the hands, so the head goes a long way
  swing_over: { secs: 1.25, g: [at(0), at(.10, .01, -.03, .02, -.10, 0, 0), at(.38, .02, .26, .20, 1.25, -.30, .10), at(.44, .02, .27, .22, 1.32, -.30, .10), at(.545, -.10, .12, -.18, -.95, -.34, .05), at(.60, -.10, .08, -.20, -1.00, -.34, .05), at(.76, -.05, .02, -.06, -.40, -.12, .02), at(1)], L: [[0, 'home']], R: [[0, 'haft']], s: [[.40, 'swing']], e: [[.548, 'hit']] },
  swing_side: { secs: .95, g: [at(0), at(.12, .02, -.02, .02, -.08, -.10, -.10), at(.40, .16, .17, .12, .35, -1.15, -.75), at(.46, .17, .18, .13, .38, -1.22, -.80), at(.575, -.12, .06, -.17, -.72, .20, -1.05), at(.63, -.13, .05, -.17, -.74, .26, -1.05), at(.78, -.06, .01, -.05, -.30, .06, -.45), at(1)], L: [[0, 'home']], R: [[0, 'haft']], s: [[.44, 'swing']], e: [[.578, 'hit']] },
  pry: { secs: .85, g: [at(0), at(.22, .02, .03, .10, -.25, -.22, .10), at(.36, -.09, .05, -.20, -.62, -.36, .15), at(.46, -.09, .05, -.21, -.60, -.36, .15), at(.62, -.11, .10, -.10, .05, -.55, .20), at(.72, -.10, .08, -.10, -.05, -.50, .18), at(1)], L: [[0, 'home']], R: [[0, 'haft']], s: [[.36, 'hit_wood']], e: [[.56, 'hit']] },
};
