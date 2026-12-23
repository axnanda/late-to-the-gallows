// What you carry and wear, what it weighs, and what that does to you. Data and arithmetic only: no three.js, no DOM, runs in node.
// The one place for item numbers. guns.js, signal.js, player.js, brain.js, the van and the HUD all read this file; nobody keeps a second copy.
//
//   import { GUNS, SHELLS, WEAR, KIT, PRESETS, compute, legal, createKit } from './kit.js';
//   load = { guns: { long, long2?, side }, kit: [ids, the first ones land in the nearest pockets], wear: { head, top, legs, feet, hands, vest, pack }, put?: { id: 'vest'|'coat'|'legs'|'pack' }, shell? }
//   B = compute(load)      see compute() for every field. One pass when the load changes; what is a function in B is cheap enough for every frame.
//   ctx.kit = createKit(ctx)     the living version: kit.load, kit.now (= B), kit.S (sweat, wet, cold hands, how soaked the sheet is), kit.use(id), kit.find('#bandage'), kit.reach(id) ...
//
// kg = as carried, loaded. len m. loud = metres at which a guard with normal ears reacts to a shot: the ONE loudness number. dB only explains it. civ: 1 = a hunter could own it, 0 = no, -1 = keep it covered.
import { bodyOf, goes, tidyYou, MIDDLE } from './player/shape.js';          // BODY: your own body (load.you) is part of every sum below; now.body holds its numbers
export const GUNS = {
  bolt:    { name: 'Bolt rifle',      slot: 'main', kg: 3.4, len: 1.08, speed: 850, drag: .00065, damage: 105, mag: 5,  rate: 1.35, reload: 3.4, spread: .0004, dB: 168, loud: 950,  E: 27, magKg: .13, civ: 1,  zoom: 30, note: 'Five big rounds, iron sights. You judge the drop yourself.', gives: 'No battery in it anywhere. One shot and they know the hill.' },
  lever:   { name: 'Lever gun',       slot: 'main', kg: 3.6, len: .98,  speed: 700, drag: .00115, damage: 88,  mag: 6,  rate: .62, reload: .75, each: 1, spread: .0011, dB: 162, loud: 590, E: 12, magKg: .15, civ: 1, zoom: 34, note: 'Six in the tube, as fast as your hand. Your grandfather\'s idea of a carbine.', gives: 'Loads one at a time. Past 150 metres it is throwing rocks.' },
  hush:    { name: 'Hush gun',        slot: 'main', kg: 3.7, len: .78,  speed: 310, drag: .00035, damage: 36,  mag: 20, rate: .11, auto: 1, reload: 2.3, spread: .0018, dB: 131, loud: 40, E: 4, magKg: .45, civ: 0, zoom: 40, note: 'Heavy, slow .30 bullets and a long can. Forty metres and nobody turns.', gives: 'Drops like a thrown shoe. Plates stop it.' },
  m4:      { name: 'Carbine',         slot: 'main', kg: 4.0, len: .95,  speed: 880, drag: .00095, damage: 44,  mag: 30, rate: .085, auto: 1, reload: 2.4, spread: .0012, dB: 148, loud: 170, E: 4, magKg: .5, civ: 0, zoom: 38, note: 'Thirty rounds, red dot, a can on the end. For when it goes wrong up close.', gives: 'The can hides the bang, not the crack.' },
  smart:   { name: 'Smart carbine',   slot: 'main', kg: 4.4, len: .84,  speed: 880, drag: .00095, damage: 44,  mag: 30, rate: .085, auto: 1, reload: 2.4, spread: .0008, dB: 165, loud: 700, E: 4, magKg: .5, civ: 0, rf: 3, zoom: 14, lead: 1, note: 'Reads range, wind and lead, and will not fire until it is sure.', gives: 'Never stops transmitting. Dead weight when the battery goes.' },
  dmr:     { name: 'Marksman rifle',  slot: 'main', kg: 7.4, len: 1.20, speed: 783, drag: .00058, damage: 92,  mag: 20, rate: .24, reload: 2.9, spread: .0003, dB: 154, loud: 300, E: 10, magKg: .75, civ: 0, zoom: 9, pierce: 1, note: 'Twenty heavy rounds and good glass. Eight hundred metres if you are lying down.', gives: 'Seven kilos. Standing up, it is a boat anchor with a view.' },
  xbow:    { name: 'Crossbow',        slot: 'main', kg: 3.7, len: .84,  speed: 122, drag: .0014, damage: 130, mag: 1,  rate: 1, reload: 9, spread: .0022, dB: 117, loud: 12, E: 2, magKg: .03, civ: 1, zoom: 30, pick: .6, note: 'One bolt. Quieter than the man it hits. Go and get it back.', gives: 'Nine seconds of cranking. Do not miss.' },
  pump:    { name: 'Pump gun',        slot: 'main', kg: 3.7, len: .98,  speed: 395, drag: .0154, damage: 3, pellets: 90, sigma: .0088, mag: 6, rate: .8, reload: .65, spread: 0, each: 1, dB: 163, loud: 640, E: 43, magKg: .3, civ: 1, zoom: 46, loads: ['bb', 'buck', 'net'], note: 'Shoots what you feed it: steel for wings, buck for men, a net for a drone you want back.', gives: 'Slow hand, big kick, short arm.' },
  dshot:   { name: 'Drone gun',       slot: 'main', kg: 4.3, len: 1.01, speed: 405, drag: .019, damage: .5, pellets: 350, sigma: .0077, mag: 7, rate: .2, reload: .6, spread: 0, each: 1, dB: 163, loud: 640, E: 35, magKg: .38, civ: 0, zoom: 44, note: 'Three hundred and fifty tungsten pellets a pull. Built for one thing, and it flies.', gives: 'Past sixty metres it is weather. On a man in plates it is an insult.' },
  at20:    { name: 'The 20',          slot: 'heavy', kg: 26, len: 1.95, speed: 820, drag: .0004, damage: 900, mag: 5, rate: 2.2, reload: 5, spread: .0003, dB: 181, loud: 3200, E: 300, magKg: 1.5, civ: 0, zoom: 8, pierce: 4, needs: 'frame', note: 'Goes through a drone, a sentry or an engine block. Rides on a pack frame.', gives: 'Twenty-six kilos. One shot and the whole valley turns round.' },
  gl:      { name: 'Forty',           slot: 'back', kg: 1.9, len: .62, speed: 76, drag: .003, damage: 170, blast: 5, mag: 1, rate: 1, reload: 3, spread: .006, dB: 144, loud: 120, E: 20, magKg: .23, civ: 0, zoom: 48, spare: 5, loads: ['he', 'smoke', 'star'], note: 'Lobs a bang, a cloud or a hot star a hundred and fifty metres from you.', gives: 'Six rounds. Will not arm inside fifteen metres.' },
  pistol:  { name: 'Quiet pistol',    slot: 'side', kg: 1.2, len: .36, speed: 305, drag: .0011, damage: 30, mag: 15, rate: .17, reload: 1.7, spread: .004, dB: 126, loud: 26, E: 4, magKg: .28, civ: -1, zoom: 46, note: 'Fifteen slow rounds. Get close.', gives: 'A cough. No hunter owns one, so keep it covered.' },
  revolver:{ name: 'Revolver',        slot: 'side', kg: 1.25, len: .24, speed: 380, drag: .0014, damage: 72, mag: 6, rate: .38, reload: 3.6, spread: .005, dB: 162, loud: 590, E: 10, magKg: .1, civ: 1, zoom: 46, note: 'Six of .357. Stops an argument. Any farmer might have one.', gives: 'Loud as a rifle, and then you are reloading.' },
  sling:   { name: 'Slingshot',       slot: 'side', kg: .3, len: .2, speed: 65, drag: .006, damage: 14, mag: 1, rate: .9, reload: .9, spread: .012, dB: 90, loud: 6, E: 0, magKg: 0, civ: 1, zoom: 46, spare: 30, note: 'Lamps, lenses, rotors. Or a stone on a tin roof, over there.', gives: 'It is a slingshot.' },
  jamgun:  { name: 'Jam gun',         slot: 'side', kg: 2.2, len: .5, dB: 40, loud: 5, E: 0, magKg: 0, mag: 1, rate: 1, reload: 0, spread: 0, damage: 0, speed: 0, drag: 0, civ: -1, busy: 9, zoom: 44, note: 'Point it at a drone, hold it there, and the drone forgets who it works for.', gives: 'A lighthouse with a trigger. Does nothing to the ones on a thread.' },
  // ---- ARSENAL: loud on purpose. rides: too much to walk with, it lies in the back of a car (rkg, rvol: with everything that belongs to it) and you take it out where you need it (guns/freight.js).
  // back: metres behind you that nobody should stand in. heat: share of a hot barrel per round. fuel: seconds in the tank. tool: swung, not fired. drop: thrown away after its one round.
  pipe:    { name: 'Long pipe', slot: 'heavy', rides: 1, rkg: 24, rvol: 2, kg: 9.6, len: 1.0, speed: 118, drag: .0011, damage: 260, mag: 1, rate: 1.4, reload: 5.6, spread: .0035, dB: 182, loud: 2700, E: 5, magKg: 2.4, spare: 2, stock: 3, back: 11, civ: 0, zoom: 40, loads: ['wall', 'hard', 'fog'], note: 'A tube you keep and rounds you do not: one for walls, one for machines, one that is only smoke.', gives: 'What goes out at the back is as bad as what goes out at the front. Never with a wall behind you.' },
  oneshot: { name: 'Throw-away', slot: 'back', kg: 2.9, len: .72, speed: 140, drag: .0014, damage: 220, mag: 1, rate: 2, reload: 0, spread: .006, dB: 180, loud: 2400, E: 4, magKg: 0, spare: 0, back: 7, drop: 1, civ: 0, zoom: 44, note: 'One rocket in its own wrapper. Pull it long, point, and leave the empty tube where it falls.', gives: 'Exactly one. And your eyebrows, in a small room.' },
  six:     { name: 'Six pack', slot: 'main', kg: 5.8, len: .69, speed: 76, drag: .003, damage: 170, blast: 5, mag: 6, rate: .42, reload: 1.05, each: 1, spread: .008, dB: 146, loud: 160, E: 15, magKg: .23, spare: 9, civ: 0, zoom: 48, loads: ['he', 'smoke', 'star'], note: 'Six forties as fast as you can pull. A whole yard goes to pieces before the first one is cold.', gives: 'Heavy as a pig, and six loose rounds to put back one by one while they come for you.' },
  belt:    { name: 'Belt gun', slot: 'heavy', rides: 1, rkg: 19, rvol: 2, kg: 13.8, len: 1.09, speed: 845, drag: .00085, damage: 66, mag: 100, rate: .105, auto: 1, reload: 7.4, spread: .0016, dB: 166, loud: 1500, E: 9, magKg: 3.2, spare: 100, stock: 200, heat: .0085, civ: 0, zoom: 40, pierce: 1, note: 'A hundred rounds in a green box. It does not aim at a man, it owns the yard he stands in.', gives: 'Wants the ground or a wall under it. Hold it down and the barrel goes soft, and so do your ears.' },
  fifty:   { name: 'The fifty', slot: 'heavy', rides: 1, rkg: 20, rvol: 2, kg: 14.6, len: 1.42, speed: 850, drag: .00042, damage: 340, mag: 10, rate: .52, reload: 4.4, spread: .0004, dB: 177, loud: 2300, E: 70, magKg: 1.9, spare: 10, stock: 20, civ: 0, zoom: 9, pierce: 3, note: 'Ten big ones as fast as you can stand it. Through the wall, through the man, through the next wall.', gives: 'Fifteen kilos that throw up a curtain of dust and say exactly where you lie.' },
  auto12:  { name: 'Street sweeper', slot: 'main', kg: 6.4, len: .97, speed: 430, drag: .006, damage: 60, mag: 20, rate: .2, auto: 1, reload: 3.6, spread: .004, dB: 164, loud: 700, E: 16, magKg: 1.5, spare: 20, civ: 0, zoom: 46, loads: ['slug', 'shot'], note: 'Twenty in a drum. Slugs for hinges and locks and engine blocks, shot for what comes out of the door.', gives: 'Empties itself in four seconds, and the drum is a brick on your hip.' },
  burner:  { name: 'Brush burner', slot: 'heavy', rides: 1, rkg: 16, rvol: 2, kg: 11.5, len: 1.35, speed: 0, drag: 0, damage: 0, mag: 100, rate: .1, reload: 0, spread: 0, dB: 96, loud: 45, E: 0, magKg: 0, spare: 0, stock: 100, fuel: 15, beam: 1, civ: .5, zoom: 52, note: 'The road crew burns ditches with it. Ten metres of fire, fifteen seconds in the tank.', gives: 'October. Dry leaves to your knees, and the wind has not decided yet.' },
  chainsaw:{ name: 'Chain saw', slot: 'heavy', rides: 1, rkg: 8, rvol: 1, kg: 6.4, len: .82, speed: 0, drag: 0, damage: 0, mag: 100, rate: .1, reload: 0, spread: 0, dB: 112, loud: 420, E: 0, magKg: 0, spare: 0, stock: 200, fuel: 90, beam: 1, tool: 1, civ: 1, zoom: 56, note: 'Trees, posts, doors, the wall beside the door. Anybody here might be sawing.', gives: 'You hear nothing else while it runs. It throws sparks when it finds a nail.' },
  sledge:  { name: 'Sledgehammer', slot: 'heavy', rides: 1, rkg: 5, rvol: 1, kg: 5.0, len: .86, speed: 0, drag: 0, damage: 0, mag: 1, rate: 1.35, reload: 0, spread: 0, dB: 105, loud: 90, E: 0, magKg: 0, spare: 0, tool: 1, blow: { kind: 'blunt', J: 1300, secs: 1.25 }, civ: .8, zoom: 58, note: 'Ten pounds on a long handle. Boards go on the first blow, a door on the third.', gives: 'Every blow costs you breath, and rings across the yard.' },
  felling: { name: 'Felling axe', slot: 'back', kg: 2.3, len: .82, speed: 0, drag: 0, damage: 0, mag: 1, rate: 1, reload: 0, spread: 0, dB: 90, loud: 55, E: 0, magKg: 0, spare: 0, tool: 1, blow: { kind: 'cut', J: 620, secs: .95 }, civ: 1, zoom: 58, note: 'Drops a tree where you want it, if you start on the right side. Goes through a door the slow way.', gives: 'Honest work. Bring gloves.' },
  wreck:   { name: 'Wrecking bar', slot: 'back', kg: 2.4, len: .76, speed: 0, drag: 0, damage: 0, mag: 1, rate: .9, reload: 0, spread: 0, dB: 78, loud: 28, E: 0, magKg: 0, spare: 0, tool: 1, blow: { kind: 'pry', J: 420, secs: .85 }, civ: .8, zoom: 58, note: 'Opens what was nailed shut: doors, boards, lids, hoods. The quiet one of this family.', gives: 'It is a bar. You are the engine.' },
  torch:   { name: 'Cutting torch', slot: 'heavy', rides: 1, rkg: 14, rvol: 1.5, kg: 10.4, len: .5, speed: 0, drag: 0, damage: 0, mag: 100, rate: .1, reload: 0, spread: 0, dB: 70, loud: 14, E: 0, magKg: 0, spare: 0, stock: 100, fuel: 75, beam: 1, tool: 1, civ: .4, zoom: 58, note: 'One small bottle, both hands and a blue flame. Steel posts, chains, hinges, tower legs.', gives: 'Slow, bright as a star in the dark, and you stand very close to it.' },
};

// what goes in the pump gun and the Forty. sigma = pattern spread in radians, wing = metres it is worth firing at a small drone
export const SHELLS = {
  bb:    { gun: 'pump', name: 'Steel BB',  pellets: 90, damage: 3,  drag: .0154, sigma: .0088, wing: 45, note: 'Goose load. Goose, quad, much the same.' },
  buck:  { gun: 'pump', name: 'Buckshot',  pellets: 9,  damage: 34, drag: .0058, sigma: .0088, wing: 25, note: 'Nine big ones. Twenty-five metres, then luck.' },
  net:   { gun: 'pump', name: 'Net shell', pellets: 1,  damage: 0,  drag: .02,   sigma: .004,  wing: 30, note: 'Wraps the rotors. It lands more or less whole, and nobody hears it burn.' },
  he:    { gun: 'gl',   name: 'High explosive', blast: 5, damage: 170, note: 'Trucks, doors, men behind walls.' },
  smoke: { gun: 'gl',   name: 'Smoke',     secs: 40, note: 'The same cloud as the can, a hundred metres further off.' },
  star:  { gun: 'gl',   name: 'Hot star',  secs: 40, hot: 1.3, note: 'A flare that hangs. Every heat camera looks up.' },
};

Object.assign(SHELLS, {   // ARSENAL. boom: how hard it goes off, heat: what it lights, punch: J it brings through a plate
  wall:  { gun: 'pipe', name: 'Wall round',    boom: 4.6, heat: .5, note: 'Fat and slow. Makes a door where there was none.' },
  hard:  { gun: 'pipe', name: 'Machine round', boom: 1.1, heat: 1, punch: 90000, note: 'Thin and mean. Goes into an engine and stays there.' },
  fog:   { gun: 'pipe', name: 'Smoke round',   secs: 55, note: 'A whole yard of white, three hundred metres off.' },
  slug:  { gun: 'auto12', name: 'Slug',        pellets: 1, damage: 135, drag: .0042, speed: 455, m: .028, cal: .0185, lock: 1, note: 'One lump of lead. Hinges, locks, engine blocks.' },
  shot:  { gun: 'auto12', name: 'Buckshot, 9', pellets: 9, damage: 34, drag: .0058, speed: 395, m: .0035, cal: .0084, sigma: .0105, note: 'Nine at a time, five times a second.' },
});

// clo = insulation. hold = seconds before a cover soaks through. rub = metres of rustle at a walk. grip/snag/tac/civ are read by the formulas.
// m = colour match [leaf, hemlock, grass, rock], measured against the ground textures in assets/tex.
export const WEAR = {
  head: {
    none:    { name: 'Bare head', kg: 0,    clo: .05, rub: 0, m: [.87, .76, .58, .75], note: 'You hear everything. So does the cold.' },
    beanie:  { name: 'Watch cap', kg: .09,  clo: .7,  rub: 0, m: [.52, .75, .26, .61], civ: .2, note: 'Warm. Dulls the ears a little.', hear: .92 },
    boonie:  { name: 'Brim hat',  kg: .12,  clo: .3,  rub: .3, m: [.82, .95, .63, .77], shade: 1, note: 'Breaks up a head from above. Shades the glass, so no glint.' },
    headset: { name: 'Ears',      kg: .35,  clo: .25, rub: 0, m: [.67, .80, .29, .68], tac: 1, hear: 1.6, note: 'Turns the woods up and gunshots down. You lose which way it came from.' },
    helmet:  { name: 'Helmet',    kg: 1.45, clo: .6,  rub: .5, m: [.78, .97, .51, .82], tac: 1.5, hear: .85, arm: { head: .45 }, note: 'One glancing round. Not two, and not square on.' },
  },
  top: {
    flannel: { name: 'Flannel',      kg: .75, clo: .42, rub: .5, dry: .7, m: [.73, .60, .37, .49], civ: .6, vol: .5, note: 'You look like you live here.' },
    wool:    { name: 'Wool coat',    kg: 1.5, clo: .85, rub: 0,  dry: .25, m: [.60, .80, .28, .65], civ: .5, vol: 1, note: 'Silent, and still warm when it is soaked. You will cook if you run.' },
    canvas:  { name: 'Barn coat',    kg: 2.0, clo: .75, rub: 3,  dry: .6, m: [.87, .68, .81, .57], civ: .7, vol: 1.5, brush: .5, note: 'Pockets, and briars slide off it. Creaks like a door.' },
    shell:   { name: 'Rain shell',   kg: .6,  clo: .55, rub: 5,  dry: 0,  m: [.44, .56, .22, .68], civ: .4, vol: 1, vent: 1.4, note: 'Dry and light. Sounds like a bag of chips.' },
    cold:    { name: 'Cold sheet',   kg: 1.9, clo: .8,  rub: 4,  dry: .1, m: [.55, .82, .28, .84], vol: .5, bulk: 1.5, vent: .4, cover: .22, hold: 260, note: 'To a heat camera you are ground. Then you soak through it, and you are not.' },
    ghillie: { name: 'Ghillie',      kg: 2.7, clo: .75, rub: 2,  dry: .8, m: [.96, .87, .68, .68], vol: 0, bulk: 3, vent: .5, shape: .75, snag: 5, burns: 1, note: 'Sit still in the leaves and you are leaves. Stand up and you are a bush with feet.' },
  },
  legs: {
    canvas:    { name: 'Canvas pants', kg: .75, clo: .28, rub: 1.5, dry: .7, m: [.90, .83, .76, .68], civ: .2, brush: .6, note: 'Briars lose. A brook wins.' },
    wool:      { name: 'Wool pants',   kg: 1.2, clo: .45, rub: 0,   dry: .25, snag: 1.5, m: [.69, .85, .35, .80], civ: .2, note: 'Quiet and warm. Every burr in the county comes along.' },
    softshell: { name: 'Climbing pants', kg: .5, clo: .35, rub: .8, dry: .4, m: [.57, .73, .27, .72], tac: .3, vault: .8, note: 'Up a wall like a cat. Briars go straight through.' },
  },
  feet: {
    pac:   { name: 'Pac boots',  kg: 2.1,  clo: 1.2, tread: 1.15, dry: 0, grip: .9,    civ: .1, note: 'Felt and rubber. Dry in a brook, and a brick on each leg.' },
    hiker: { name: 'Hikers',     kg: 1.25, clo: .6,  tread: 1,    dry: .4, grip: 1.15, note: 'Hold a wet rock. The one nobody regrets.' },
    mocs:  { name: 'Moccasins',  kg: .55,  clo: .25, tread: .62,  dry: .9, grip: .8,  note: 'You feel the twig before it breaks. You feel everything else too.' },
  },
  hands: {
    bare:    { name: 'Bare hands',     kg: 0,   clo: 0,   aim: 1,    work: 1,    m: 0, note: 'Best trigger there is, until they go numb.' },
    wool:    { name: 'Wool gloves',    kg: .08, clo: .9,  aim: 1.10, work: .8, civ: .1, wet: 1, note: 'Warm, wet or dry. Slippery on a bolt handle.' },
    leather: { name: 'Leather gloves', kg: .12, clo: .45, aim: 1.14, work: .78, civ: .1, hot: 1, note: 'Rope, wire, hot barrels. Thumbs like sausages.' },
    tac:     { name: 'Shooting gloves', kg: .09, clo: .25, aim: 1.02, work: .96, tac: .3, note: 'Nearly bare, nearly warm.' },
  },
  vest: {
    none:   { name: 'No vest',   kg: 0,   mags: 1, vol: 0,   note: 'One reload in your pocket, and nothing between you and the hill.' },
    belt:   { name: 'Belt',      kg: .9,  mags: 2, vol: 1,   bulk: .3, civ: .1, note: 'Two reloads and a knife. Any hunter has one.' },
    rig:    { name: 'Chest rig', kg: 1.4, mags: 5, vol: 1.5, bulk: 1, tac: 1, low: .15, swap: .8, m: [.83, .98, .53, .81], note: 'Five reloads right under your hands. You cannot lie flat on it.' },
    plates: { name: 'Plates',    kg: 7.4, mags: 4, vol: 1,   bulk: 2, tac: 1.6, low: .1, clo: .35, vent: .5, arm: { body: .3 }, m: [.74, .94, .43, .79], note: 'Takes six square hits. You carry it every other minute of the day.' },
  },
  pack: {
    none:  { name: 'No pack',    kg: 0,   vol: 0, note: 'Free shoulders.' },
    ruck:  { name: 'Canvas pack', kg: 1.6, vol: 5, bulk: 2, civ: .2, slow: 2.4, m: [.77, .97, .54, .76], note: 'Room for the lot. Stop and dig to get at any of it.' },
    tech:  { name: 'Power pack', kg: 3.6, vol: 3, bulk: 2, tac: .6, idle: .6, power: 1, slow: 1.4, m: [.44, .57, .17, .56], note: 'Batteries and an aerial. Everything digital works twice as well, and hums.' },
    frame: { name: 'Pack frame', kg: 3.0, vol: 2, bulk: 3, slow: 2.4, heavy: 1, m: [.73, .90, .38, .78], note: 'Carries the 20. Creaks when it does.' },
  },
};

// vol in pockets. kind says which side of the bargain it is on. rf rest / busy working. n = uses.
export const KIT = {
  map:     { name: 'Paper map',     kind: 'analog', kg: .15, vol: .5, note: 'The hill, the road, the farm. Hold it up and find yourself.', gives: 'It is paper.' },
  binos:   { name: 'Glasses',       kind: 'analog', kg: .8,  vol: .5, note: 'Ten times closer, and no chip.', gives: 'Watch the glint when you face the sun.' },
  scope4:  { name: 'Four-power',    kind: 'analog', kg: .4,  vol: 0, on: ['bolt', 'lever', 'xbow'], zoom: 15, aim: 1.15, note: 'A plain glass tube. Four times closer.', gives: 'Slower to find him. Glints.' },
  thermo:  { name: 'Heat clip',     kind: 'digital', kg: .5, vol: .5, rf: .3, on: ['bolt', 'm4', 'dmr', 'hush'], aim: 1.2, note: 'Sees a warm man through brush at three hundred metres.', gives: 'Four hours of battery and no colours at all.' },
  nods:    { name: 'Night tube',    kind: 'digital', kg: .6, vol: .5, rf: 0, note: 'Dusk turns green and you can walk in it. After sundown only.', gives: 'Forty degrees wide. Things come from the side.' },
  lrf:     { name: 'Rangefinder',   kind: 'digital', kg: .2, vol: .5, rf: 0, note: 'The number, so you can do the sum.', gives: 'One blink of light. A machine can see it.' },
  mud:     { name: 'Mud and ash',   kind: 'analog', kg: 1.0, vol: .5, n: 2, cover: .35, note: 'Put it on and you go cold to a thermal camera.', gives: 'Lasts while you walk. Running sweats it off.' },
  foil:    { name: 'Foil and wool', kind: 'analog', kg: 1.3, vol: 1, cover: .12, hold: 90, note: 'Lie down, pull it over, stop being warm.', gives: 'Ninety seconds. In the open it shows up too cold.' },
  ice:     { name: 'Cold pack',     kind: 'analog', kg: .7, vol: .5, n: 2, note: 'Down the back of the shirt. Buys back a run, and a soaked sheet.', gives: 'Your hands pay for it.' },
  flare:   { name: 'Road flares',   kind: 'analog', kg: .75, vol: .5, n: 3, note: 'Hotter than you are. Heat cameras look there first.', gives: 'So does everyone with eyes.' },
  doll:    { name: 'Warm coat',     kind: 'analog', kg: 1.4, vol: 1, n: 1, note: 'An old coat full of hand warmers. To a drone it is you, sitting down.', gives: 'Sits very still. They work it out.' },
  radio_scrap: { name: 'Noisemaker', kind: 'analog', kg: .6, vol: .5, n: 3, note: 'Wind it, leave it, walk away. Somebody comes to look.', gives: 'Works twice, if you are lucky.' },
  bait:    { name: 'Apples',        kind: 'analog', kg: 1.5, vol: .5, n: 1, note: 'Tip them out and wait. Deer are the best heat decoy there is.', gives: 'Deer do not take orders.' },
  smoke:   { name: 'Smoke',         kind: 'analog', kg: 1.0, vol: .5, n: 2, note: 'Forty seconds of nothing to see.', gives: 'A heat camera looks straight through it.' },
  mistnet: { name: 'Mist net',      kind: 'analog', kg: .4, vol: .5, n: 1, note: 'For catching songbirds. String it between two trees and be on the other side.', gives: 'It has to come to you.' },
  trip:    { name: 'Trip lines',    kind: 'analog', kg: .6, vol: .5, n: 3, note: 'String, a mousetrap, a flash. Tells you someone is behind you.', gives: 'Tells him too.' },
  orange:  { name: 'Orange vest',   kind: 'analog', kg: .2, vol: .5, note: 'October. A man in orange with a shotgun is after grouse.', gives: 'Until you do anything a grouse hunter would not.' },
  print:   { name: 'Loud shawl',    kind: 'analog', kg: .25, vol: .5, note: 'A pattern that makes a camera see a couch.', gives: 'A man sees an idiot in a shawl. The machine learns.' },
  dazzle:  { name: 'Green laser',   kind: 'digital', kg: .35, vol: .5, rf: 0, note: 'Hold it on a lens and the lens sees green.', gives: 'It is also a line that points at you.' },
  scanner: { name: 'Scanner',       kind: 'digital', kg: .4, vol: .5, rf: 0, note: 'Listens to their net. Tells you a drone is up before you hear it.', gives: 'One ear gone. It hears, it does not see.' },
  medkit:  { name: 'Bandages',      kind: 'analog', kg: .5, vol: .5, n: 2, note: 'Stops the leak.', gives: 'Six seconds, two hands.' },
  phone:   { name: 'Phone',         kind: 'digital', kg: .2, vol: .25, rf: 1.2, busy: 5, note: 'A map, a camera, somebody to ask, a way into their gates.', gives: 'It says hello to every mast it can hear.' },
  notebook: { name: 'Notebook',     kind: 'analog', kg: .1, vol: 0, always: 1, note: 'Paper and a pencil. It lives in your shirt.', gives: 'Paper tells nobody.' },
  charge:  { name: 'Spare charge',  kind: 'analog', kg: 1.3, vol: 1, n: 1, note: 'You have one for the mast. This is for whatever else is in the way.', gives: 'Rides next to your spine.' },
  visor:   { name: 'Visor',         kind: 'digital', kg: .3, vol: .5, rf: 2, note: 'Map in the corner, names on people you have seen.', gives: 'Chatters to itself all day.' },
  drone:   { name: 'Recon quad',    kind: 'digital', kg: 1.3, vol: 1, rf: 6, idle: 0, note: 'Sees through the trees and marks what it finds.', gives: 'Shouts the whole time it is flying.' },
  deck:    { name: 'Deck',          kind: 'digital', kg: 1.9, vol: 1, rf: 4, busy: 9, note: 'Loops their cameras, blinds the big drone, turns the sentry round.', gives: 'Every hack is a flare on their radio.' },
  jammer:  { name: 'Jam box',       kind: 'digital', kg: 4.2, vol: 2, rf: 10, note: 'Small drones near you fall out of the sky, and no guard near you can call it in.', gives: 'Loudest thing in the county.' },
  kite:    { name: 'Interceptors',  kind: 'digital', kg: 2.4, vol: 1.5, n: 2, busy: 6, note: 'Two quads that only know how to crash into other quads.', gives: 'Four seconds of screaming, and a line back to your hand.' },
  oven:    { name: 'The Oven',      kind: 'digital', kg: 9.5, vol: 3, n: 6, busy: 16, needs: 'tech', note: 'A kitchen microwave with ambitions. Cooks anything with a chip in thirty metres.', gives: 'Including your chips.' },
  suit:    { name: 'Cooling suit',  kind: 'digital', kg: 4.6, vol: 1, rf: 3, cover: .12, note: 'Pump runs, body heat goes away. The only cold you can sprint in.', gives: 'The pump talks. Eight minutes a battery.' },
};

Object.assign(KIT, {   // ARSENAL: thrown, set, sent
  frag:    { name: 'Hand grenades', kind: 'analog', kg: 1.4, vol: .5, n: 3, note: 'Four seconds. Over a wall, round a corner, under a machine.', gives: 'It does not care who threw it.' },
  firebottle: { name: 'Fire bottles', kind: 'analog', kg: 1.7, vol: 1, n: 2, note: 'Break on what they hit, and that burns.', gives: 'So does the ground you stand on, in October.' },
  stun:    { name: 'Bang and flash', kind: 'analog', kg: .9, vol: .5, n: 3, note: 'Two seconds of white and ringing. Nobody dies of it.', gives: 'Look away, or it is your two seconds.' },
  satchel: { name: 'Satchel charge', kind: 'analog', kg: 5, vol: 2, n: 1, note: 'A canvas bag for a whole corner of a building. Fuse, wire or remote, you choose when you set it down.', gives: 'Five kilos of not wanting to be shot.' },
  cutter:  { name: 'Cutting charges', kind: 'analog', kg: 1.8, vol: .5, n: 3, note: 'Tape one round a post, a leg, a trunk. It goes where you put it and nowhere else.', gives: 'Next to nothing, two metres off.' },
  doorch:  { name: 'Door charges', kind: 'analog', kg: .9, vol: .5, n: 2, note: 'Hangs on a door and takes it off. You can stand round the corner.', gives: 'The door goes in. So does everything on it.' },
  linech:  { name: 'Line charge', kind: 'analog', kg: 7.5, vol: 2, n: 1, rides: 1, rkg: 8, rvol: 1.5, note: 'A small rocket pulls a rope over the ground. Then twenty metres of fence and gravel are gone, mines and all.', gives: 'Needs room in front, and gives everyone time to look.' },
  mortar:  { name: 'Small mortar', kind: 'analog', kg: 15, vol: 3, n: 8, rides: 1, rkg: 22, rvol: 3, note: 'Set it down, make a cross on the map, drop one in. It lands behind the barn, half a minute after you thought of it.', gives: 'Eight bombs, thirty metres of doubt, and it says where you are with every one.' },
  bedgun:  { name: 'Truck mount', kind: 'analog', kg: 18, vol: 4, rides: 1, rkg: 18, rvol: 1.5, note: 'A post and a swivel for the bed of a pickup. Takes the kick out of a heavy gun.', gives: 'You stand up there where everyone can see you.' },
  fpv:     { name: 'Two wasps', kind: 'digital', kg: 3.8, vol: 1.5, n: 2, busy: 9, note: 'You see what it sees until it stops seeing. Through a window, into a cab.', gives: 'A line back to your hand, and the box you hold is worth more to them than you are.' },
  sender:  { name: 'Remote pedal', kind: 'digital', kg: 1.4, vol: .5, n: 1, busy: 5, note: 'A box on the pedals. Send a car down the road without you in it.', gives: 'It is a good car. It was a good car.' },
});

export const PRESETS = {
  grouse:   { name: 'Grouse season', main: 'pump', side: 'revolver', wear: ['beanie', 'flannel', 'canvas', 'pac', 'leather', 'belt', 'none'], kit: ['orange', 'map', 'binos', 'flare', 'smoke'] },
  leaves:   { name: 'Leaf pile',     main: 'xbow', side: 'pistol', wear: ['boonie', 'ghillie', 'wool', 'mocs', 'bare', 'belt', 'none'], kit: ['scope4', 'mud', 'binos', 'radio_scrap', 'bait'] },
  coldman:  { name: 'Cold ground',   main: 'hush', side: 'sling', wear: ['boonie', 'cold', 'wool', 'hiker', 'wool', 'belt', 'none'], kit: ['mud', 'scanner', 'ice'] },
  skeet:    { name: 'Skeet',         main: 'dshot', side: 'pistol', wear: ['helmet', 'canvas', 'canvas', 'hiker', 'tac', 'plates', 'none'], kit: ['mistnet', 'doll', 'medkit', 'smoke', 'flare'] },
  overwatch:{ name: 'The far hill',  main: 'dmr', side: 'pistol', wear: ['boonie', 'wool', 'canvas', 'hiker', 'tac', 'rig', 'none'], kit: ['lrf', 'binos', 'trip', 'map', 'foil'] },
  operator: { name: 'Everything on', main: 'smart', side: 'jamgun', wear: ['headset', 'shell', 'softshell', 'hiker', 'tac', 'rig', 'tech'], kit: ['visor', 'phone', 'drone', 'deck', 'medkit', 'kite'] },
  mule:     { name: 'The mule',      main: 'at20', side: 'revolver', wear: ['beanie', 'flannel', 'canvas', 'hiker', 'leather', 'belt', 'frame'], kit: ['map', 'binos', 'smoke', 'flare', 'medkit'] },
  runner:   { name: 'Travel light',  main: 'm4', side: 'sling', wear: ['none', 'flannel', 'softshell', 'mocs', 'bare', 'none', 'none'], kit: ['phone', 'smoke', 'print'] },
  crew:     { name: 'Demolition crew', main: 'auto12', side: 'revolver', wear: ['helmet', 'canvas', 'canvas', 'pac', 'leather', 'rig', 'ruck'], kit: ['doorch', 'cutter', 'satchel', 'frag', 'medkit'], truck: ['sledge', 'chainsaw', 'torch', 'linech'] },
  metal:    { name: 'Heavy metal', main: 'm4', back: 'oneshot', side: 'revolver', wear: ['helmet', 'canvas', 'canvas', 'hiker', 'leather', 'plates', 'none'], kit: ['frag', 'stun', 'medkit', 'smoke'], truck: ['belt', 'fifty', 'pipe', 'bedgun'] },
  thunder:  { name: 'Fire and thunder', main: 'six', side: 'pistol', wear: ['beanie', 'wool', 'canvas', 'pac', 'leather', 'rig', 'none'], kit: ['firebottle', 'map', 'flare', 'medkit'], truck: ['burner', 'mortar', 'pipe'] },
  braces:   { name: 'Belt and braces', main: 'bolt', back: 'wreck', side: 'pistol', wear: ['beanie', 'canvas', 'canvas', 'hiker', 'leather', 'belt', 'ruck'], kit: ['map', 'binos', 'satchel', 'firebottle', 'sender', 'fpv'], truck: ['pipe', 'belt', 'chainsaw'] },
};
export { GUNS as WEAPON, SHELLS as LOAD, PRESETS as PRESET };

// ---- the second set of columns. sop: water it drinks, share of its own weight. air/track: how strongly you smell on the wind / in your footprints (1 = flannel, hikers). look: what a man takes you for.
const more = (T, rows) => { for (const k in rows) Object.assign(T[k], rows[k]); };
more(WEAR.head, { none: { air: .02 }, beanie: { sop: .6 }, boonie: { sop: .5 }, headset: { batt: 5400 }, helmet: { hits: 1 } });
more(WEAR.top, { flannel: { sop: .8 }, wool: { sop: .45, air: .12 }, canvas: { sop: .55 }, shell: { sop: .05, air: -.15 }, cold: { sop: .15, air: -.1 }, ghillie: { sop: 1.1, air: -.2 } });
more(WEAR.legs, { canvas: { sop: .6 }, wool: { sop: .5, air: .04 }, softshell: { sop: .25 } });
more(WEAR.feet, { pac: { sop: .02, track: .5, noseNote: 'Rubber soles leave little for a nose.' }, hiker: { sop: .25, track: 1 }, mocs: { sop: .8, track: 1.3 } });
more(WEAR.vest, { plates: { hits: 6 } });
// at: where it wants to live, in order. now: how badly you want it fast (sorts the pockets). worn: it is on you or on the gun, never in a pocket you dig in. use: seconds of hand work once it is out.
more(KIT, {
  map: { now: 3 }, binos: { now: 7, use: .3 }, scope4: { worn: 1 }, thermo: { worn: 1, batt: 14400 }, nods: { worn: 1, batt: 10800 }, lrf: { now: 6, use: .4, batt: 3600 }, mud: { now: 4, use: 4 }, foil: { now: 5, use: 2.2, tags: ['warm'] }, ice: { now: 3, use: 1.2 }, flare: { now: 8, use: .7 },
  doll: { now: 1, use: 3, hands: 2 }, radio_scrap: { now: 7, use: .9 }, bait: { now: 1, use: 2 }, smoke: { now: 9, use: .5 }, mistnet: { now: 1, use: 7, hands: 2 }, trip: { now: 2, use: 4, hands: 2 }, orange: { worn: 1 }, print: { worn: 1 }, phone: { now: 8, use: .3 }, dazzle: { now: 8, use: .3, batt: 600 }, scanner: { worn: 1, batt: 7200 },
  medkit: { now: 10, use: .6, holds: { dressing: 2, strap: 1, tablet: 2, drink: 1 } }, charge: { now: 1, use: 3.2, hands: 2 }, visor: { worn: 1, batt: 5400 }, drone: { now: 2, use: 2.5, hands: 2, batt: 420 }, deck: { now: 6, use: 1, hands: 2, batt: 1500 }, jammer: { now: 5, use: .6, batt: 360 }, kite: { now: 7, use: 1.2, hands: 2 }, oven: { now: 2, use: 1.5, hands: 2 }, suit: { worn: 1, batt: 480 },
});
// Two more things for mending, asked for by body.js: a roll that holds enough for a bad day, and a cuff that does the strap for you and says so on the radio.
Object.assign(KIT, {
  roll: { name: 'Trauma roll', kind: 'analog', kg: 1.6, vol: 1.5, n: 6, now: 9, use: .8, holds: { dressing: 6, strap: 2, tablet: 4, drink: 1, splint: 1 }, note: 'What a medic carries. Enough for a bad day and a friend.', gives: 'A pocket and a half you hope to waste.' },
  cuff: { name: 'The cuff', kind: 'digital', kg: .5, vol: .5, n: 4, busy: 5, now: 9, use: .3, batt: 1800, holds: { cuff: 4 }, note: 'Slap it on above the hole. It winds itself tight while you keep shooting.', gives: 'It reports your pulse. To anyone.' },
});
more(KIT, { frag: { now: 9, use: .7 }, firebottle: { now: 7, use: 1.6, hands: 2 }, stun: { now: 9, use: .6 }, satchel: { now: 3, use: 5, hands: 2 }, cutter: { now: 4, use: 4.2, hands: 2 }, doorch: { now: 6, use: 2.6, hands: 2 }, linech: { now: 1, use: 6, hands: 2 }, mortar: { now: 1, use: 7, hands: 2 }, bedgun: { now: 0, use: 6, hands: 2 }, fpv: { now: 5, use: 2.4, hands: 2, batt: 300 }, sender: { now: 2, use: 6, hands: 2, batt: 900 } });   // ARSENAL
// What hands can make use of, by tag (body.js, matter verbs). q: how good it is, fast: x the time it takes.
export const MEND = { dressing: { tag: '#bandage', name: 'dressing', q: 1, kg: .08 }, strap: { tag: '#tourniquet', name: 'strap', q: 1, kg: .09 }, cuff: { tag: '#tourniquet', name: 'cuff', q: 1, fast: .35, kg: .12, rf: 5 }, splint: { tag: '#splint', name: 'splint', q: 1, kg: .2 }, tablet: { tag: '#painkiller', name: 'tablet', q: 1, kg: .01 }, drink: { tag: '#fluid', name: 'bottle', q: 1, kg: .35 } };

export const SLOTS = ['head', 'top', 'legs', 'feet', 'hands', 'vest', 'pack'], NAMES = { head: 'Head', top: 'Coat', legs: 'Legs', feet: 'Feet', hands: 'Hands', vest: 'Vest', pack: 'Back' };
export const LIMIT = 45, JOG = 35, GROUND = { leaves: 1.25, wood: 1.1, hay: 1.1, slash: 1.7, gravel: 1, dirt: .8, grass: .8, moss: .5, needles: .6, road: .75, concrete: .75, rock: .7, metal: 1.2, mud: .6, water: .9, snow: .7, frost: 1.45 };
// Biomes of woods.md as shares of the four grounds the colours were measured on.
export const BIOME = { 1: { grass: .5, leaf: .2, hem: .3 }, 2: { hem: 1 }, 3: { hem: .85, rock: .15 }, 4: { rock: .7, leaf: .3 }, 5: { leaf: 1 }, 6: { leaf: .9, hem: .1 }, 7: { leaf: 1 }, 8: { hem: .5, grass: .5 }, 9: { hem: .6, leaf: .4 }, 10: { leaf: .5, grass: .4, rock: .1 }, 11: { grass: .7, rock: .3 }, 12: { grass: 1 } };
const WORD = [[/bog|meadow|marsh/, 1], [/hemlock/, 2], [/spruce|fir\b/, 3], [/ledge|rock/, 4], [/oak/, 5], [/sugar/, 7], [/pine/, 8], [/swamp/, 9], [/cut/, 10], [/line|slope|scrub/, 11], [/field|grass|orchard|yard/, 12], [/hardwood|beech|birch|maple|leaf/, 6]];
export const ground = b => { if (b && typeof b === 'object') { if ('leaf' in b || 'hem' in b || 'grass' in b || 'rock' in b) return b; b = b.id ?? b.name; } if (BIOME[b]) return BIOME[b]; const w = typeof b === 'string' && WORD.find(q => q[0].test(b)); return w ? BIOME[w[1]] : BIOME[6]; };

export const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const AIR = .6, leak = clo => AIR / (AIR + clo), NONE = Object.freeze({ kg: 0 });

// A bench or a mod can change a row for good: tweak('bolt', { loud: { mul: .4 }, kg: { add: .5 }, name: 'Bolt rifle, canned' }) -> undo()
const over = new Map(); export const tweaks = { version: 0 };
export function tweak(id, how) { const L = over.get(id) || []; L.push(how); over.set(id, L); tweaks.version++; return () => { const i = L.indexOf(how); if (i >= 0) { L.splice(i, 1); tweaks.version++; } }; }
const row = (T, id) => { const r = T[id]; if (!r || !over.has(id)) return r; const o = { ...r }; for (const h of over.get(id)) for (const k in h) { const v = h[k]; o[k] = v && typeof v === 'object' && ('mul' in v || 'add' in v) ? (o[k] || 0) * (v.mul ?? 1) + (v.add || 0) : v; } return o; };
export const gun = id => row(GUNS, id), item = id => row(KIT, id), worn = (s, id) => row(WEAR[s], id);
export const nameOf = id => (GUNS[id] || KIT[id] || SHELLS[id])?.name || id;

// ---- ARSENAL: what rides in the back of the van, the pickup or a car. TRUCK: how much goes in, kilos and places
export const TRUCK = { kg: 110, vol: 8 }, rides = id => !!(GUNS[id] || KIT[id])?.rides, freight = ids => ids.reduce((s, i) => { const r = gun(i) || item(i); return { kg: s.kg + (r.rkg || r.kg), vol: s.vol + (r.rvol || r.vol || 1) }; }, { kg: 0, vol: 0 });
// Any older shape in, the one shape out.
export function normal(l = {}) {
  const wear = Array.isArray(l.wear) ? Object.fromEntries(SLOTS.map((s, i) => [s, l.wear[i]])) : { ...l.wear }, g = l.guns ? { ...l.guns } : { long: l.main, long2: l.back, side: l.side }, tr = [...new Set([...(l.truck || []), ...(l.guns ? [] : l.kit || []).filter(rides)])].filter(rides); for (const s of SLOTS) if (!WEAR[s][wear[s]]) wear[s] = BARE[s];
  for (const k in g) if (!GUNS[g[k]]) delete g[k]; if (!g.long && g.long2) { g.long = g.long2; delete g.long2; } return { guns: g, kit: [...new Set(l.kit || [])].filter(i => KIT[i] && !KIT[i].always && (!KIT[i].rides || l.guns)), wear, put: { ...l.put }, ...(tr.length ? { truck: tr } : {}), ...(l.shell ? { shell: { ...l.shell } } : {}), ...(l.you ? { you: tidyYou(l.you) } : {}), ...(l.evening && Object.keys(l.evening).length ? { evening: { ...l.evening } } : {}), ...(l.name ? { name: l.name } : {}) };
}
export const BARE = { head: 'none', top: 'flannel', legs: 'canvas', feet: 'hiker', hands: 'bare', vest: 'none', pack: 'none' };
for (const k in PRESETS) PRESETS[k] = { ...normal(PRESETS[k]), id: k, line: PRESETS[k].line };

// Everything that follows from what you carry.
export function compute(load) {
  const l = load.guns && load.wear && !Array.isArray(load.wear) ? load : normal(load), w = {}; for (const s of SLOTS) w[s] = worn(s, l.wear[s]) || NONE;
  const kit = l.kit.map(item), has = i => l.kit.includes(i), g3 = l.guns, main = g3.long ? gun(g3.long) : null, back = g3.long2 ? gun(g3.long2) : null, side = g3.side ? gun(g3.side) : null, arms = g3.arms ? gun(g3.arms) : null /* ARSENAL: what you took out of the back of the car */, guns = [main, back, side, arms].filter(Boolean), ids = [g3.long, g3.long2, g3.side, g3.arms].filter(Boolean);
  const B = { load: l, w, has, main, back, side, arms, guns, ids, truck: { ids: l.truck || [], ...freight(l.truck || []) } }; const which = g => typeof g === 'string' ? gun(g) : g || main || side || NONE, isMain = g => main && (g === main || g.name === main.name);
  const mags = g => g.slot === 'side' ? Math.min(2, w.vest.mags) : g.slot === 'heavy' ? 1 : g.spare !== undefined ? 0 : w.vest.mags;
  B.mags = main ? mags(main) : 0; B.kgFeet = w.feet.kg; const S = f => SLOTS.reduce((s, k) => s + f(w[k]), 0);
  // rounds: {id: {mag, spare, loads?}}. A pump carries its spare shells as a mix, a Forty its six rounds as three kinds.
  B.ammo = {}; ids.forEach((id, i) => { const g = guns[i], n = g.spare !== undefined ? g.spare : mags(g) * g.mag, o = B.ammo[id] = { mag: g.mag, spare: n }; if (g.loads) { const f = l.shell?.[id] || g.loads[0], r = g.loads.filter(x => x !== f), t = g.mag + n, third = Math.floor(t / 4); o.first = f; o.loads = { [f]: t - third * r.length }; if (id === 'pipe') { o.loads = { wall: 1, hard: 1, fog: 1 }; return; } /* ARSENAL: one of each */ for (const x of r) o.loads[x] = third; } });
  const Y = B.body = l.you ? bodyOf(l.you) : MIDDLE;          // BODY: whose back it is
  // ---- weight. +1: the charge for the mast, which you always carry
  const K = { wear: S(k => k.kg), guns: guns.reduce((s, g) => s + g.kg + g.magKg * mags(g), 0), kit: kit.reduce((s, k) => s + k.kg, 0), charge: 1 }; B.kg = K.wear + K.guns + K.kit + 1; B.parts = K; const g = l.evening?.gravity || 1; /* BODY: what a kilo weighs this evening */ B.limit = Math.round(LIMIT * cl(Y.load, .7, 1.45) / g); B.jogAt = Math.round(JOG * Y.load / g); B.over = B.kg > B.limit; B.jog = B.kg > B.jogAt;
  // ---- pockets
  const vol = kit.reduce((s, k) => s + k.vol, 0), room = 1 + (w.top.vol || 0) + (w.vest.vol || 0) + (w.pack.vol || 0); B.vol = vol; B.room = room;
  B.bulk = S(k => k.bulk || 0) + guns.reduce((s, g) => s + (g === main ? Math.max(0, g.len - .8) * 2.5 : g.slot === 'side' ? 0 : 2.5), 0);
  // ---- moving
  const L = B.kg * g, go = goes(Y, L, B.kgFeet * g, B.bulk), pull = (Y.pull + Y.kg) / g - Y.kg;                 // a kilo on the foot costs about four on the back. BODY: goes() has the old sums and puts the man into them
  B.run = go.run; if (B.jog) B.run = Math.min(B.run, 4); B.walk = go.walk; B.crouch = go.crouch; B.wind = go.wind; B.rest = go.rest; B.accel = go.accel;
  B.crawl = .75 * go.crawl / (1 + .006 * L) * (1 - (w.vest.low || 0) - .02 * B.bulk); B.vault = .72 * (1 + .05 * B.bulk + .008 * L / Y.load) * (w.legs.vault || 1) / Y.climb;
  B.speed = { run: B.run, walk: B.walk, crouch: B.crouch, crawl: B.crawl }; B.climb = { ok: B.kg < pull && B.bulk < 8, vault: B.vault, why: B.kg >= pull ? 'too heavy' : B.bulk >= 8 ? 'too bulky' : '' }; B.grip = w.feet.grip || 1; B.low = w.vest.low || 0;
  // ---- hands
  const glove = (w.hands.aim || 1) / Y.work, quick = lerp(1, Y.tuck, .6), opt = main ? l.kit.reduce((k, i, n) => k * (kit[n].on?.includes(g3.long) ? kit[n].aim : 1), 1) : 1;
  B.aim = g => (g = which(g), (.08 + .035 * g.kg + .10 * (g.len || 0)) * glove * quick * (1 + .02 * B.bulk) * (isMain(g) ? opt : 1)); B.turn = g => (g = which(g), B.aim(g) * 1.4 + .09 * g.kg * (g.len || 0) ** 2 * Y.tuck); B.kick = g => .29 * Y.recoil * Math.sqrt(which(g).E || 0);
  B.sway = (g, stance = 0) => (g = which(g), (1.15 - .045 * Math.min(6, g.kg)) * Y.sway * (stance > 1 ? .25 : stance > .4 ? .6 * (1 + Math.max(0, g.kg - 4.5 * Y.hold) * .2) : 1 + Math.max(0, g.kg - 4.5 * Y.hold) * .55)); B.reload = g => (g = which(g), (g.reload || 0) / (w.hands.work || 1) / Y.work * (w.vest.swap || 1));
  B.held = g => (g = which(g), 26 * Y.hold / (1 + (g.kg / 4.2) ** 2 * .9 * (.7 + .3 * (g.len || .2)))); /* BODY: seconds at the shoulder, standing, before the arms begin to shake */ B.swap = { long2: 1.6, side: .55 / (w.hands.work || 1) }; B.hands = { aim: B.aim, turn: B.turn, sway: B.sway, reload: B.reload, kick: B.kick, glove, work: w.hands.work || 1, rough: !!w.hands.hot, warm: w.hands.clo || 0 };
  // ---- noise in metres. speed m/s, stance 0..1..2 (stand, crouch, prone), ground: a surface name or its number
  const creak = l.wear.pack === 'frame' && (g3.long === 'at20' || g3.long2 === 'at20') ? 2 : 0; /* JOINS: the pack frame creaks when it carries the 20, as its card says */
  B.noise = (v, stance = 0, on = 1.25, brush = 0) => { if (v < .3) return 0; if (typeof on === 'string') on = GROUND[on] ?? 1; const run = v > B.walk + .4, base = stance > 1.5 ? 3 : stance > .5 ? 6.5 : run ? 31 : 15, k = v / 3.3, cloth = w.top.rub + w.legs.rub + w.head.rub + creak, snag = brush * ((w.top.snag || 0) + (w.legs.snag || 0) + B.bulk * .8 + 3) * (1 - (w.legs.brush || 0) * .4 - (w.top.brush || 0) * .4);
    return base * on * w.feet.tread * (1 + .01 * (L - 10)) * Y.noise + (cloth + snag) * k; };
  B.cloth = (w.top.rub || 0) + (w.legs.rub || 0) + (w.head.rub || 0) + creak; Object.assign(B.noise, { walk: B.noise(B.walk), crouch: B.noise(B.crouch, 1), run: B.noise(B.run), crawl: B.noise(.7, 2), cloth: B.cloth });
  B.shot = guns.reduce((m, g) => Math.max(m, g.loud), 0); B.shotMain = main ? main.loud : side ? side.loud : 0;
  // ---- what a heat camera sees: share of the body x how much gets out. 1 = cap, flannel, canvas, pacs, bare hands
  const raw = .13 * leak(w.head.clo) + .46 * leak(w.top.clo + (w.vest.clo || 0) * .5) + .28 * leak(w.legs.clo) + .06 * leak(w.hands.clo) + .07 * leak(w.feet.clo); B.leak = raw / .62; B.clo = .13 * w.head.clo + .5 * (w.top.clo + (w.vest.clo || 0) * .4) + .3 * w.legs.clo + .07 * w.feet.clo;
  // cover: {sheet 0..1 soaked, open: true when you let it air, mud 0..1 left, foil 0..1 soaked or undefined, suit: true while it runs}
  B.heat = (v = 0, c = {}) => { let h = B.leak * Y.heat * (1 + .25 * cl(v / 5.5)); if (w.top.cover && !c.open) { const flap = v < .4 ? 0 : v < 2 ? .16 : .5, k = lerp(w.top.cover, .85, c.sheet || 0); h *= Math.min(1, k + flap * (1 - k)); } if (c.mud) h *= 1 - (1 - KIT.mud.cover) * c.mud; if (c.foil !== undefined && c.foil !== null && v < .4) h *= lerp(KIT.foil.cover, .9, c.foil); if (c.suit) h *= KIT.suit.cover; return Math.max(.1, h); };
  B.soak = v => (.55 + .45 * (v / 1.75) ** 1.3) * Y.heat / (w.top.hold || 260);  // how fast a cover soaks through, per second: faster when you work
  B.cold = { sheet: !!w.top.cover, mud: has('mud'), foil: has('foil'), suit: has('suit') }; const best = { sheet: w.top.cover ? 0 : undefined, mud: has('mud') ? 1 : 0, foil: has('foil') ? 0 : undefined, suit: has('suit') }; Object.assign(B.heat, { still: B.heat(0), crouch: B.heat(1.7), run: B.heat(5), best: B.heat(0, best) });
  // ---- colour, shape: how well you match, 0..1, and how far a man or a machine picks you out (1 = plain)
  const col = b => { const q = m => m ? m[0] * (b.leaf || 0) + m[1] * (b.hem || 0) + m[2] * (b.grass || 0) + m[3] * (b.rock || 0) : 0, vest = w.vest.m, pk = w.pack.m; return .10 * q(w.head.m) + .52 * (q(w.top.m) * (1 - (vest ? .4 : 0) - (pk ? .2 : 0)) + (vest ? .4 * q(vest) : 0) + (pk ? .2 * q(pk) : 0)) + .38 * (w.top.shape || w.top.cover ? q(w.top.m) * .6 + q(w.legs.m) * .4 : q(w.legs.m)); };
  const shape = w.top.shape || 0; B.orange = has('orange'); B.print = has('print'); B.camo = b => B.orange ? .02 : cl(col(ground(b)));
  B.seen = (b, v = 0, eye = 'man', known = 0) => { const m = B.camo(b), out = 1 + .02 * B.bulk, still = 1 - cl((v - .3) / 3); let s = eye === 'man' ? .5 + 1.8 * (1 - m) : .72 + .7 * (1 - m); s *= 1 - (eye === 'man' ? .42 : .55) * shape; if (B.print) s *= eye === 'man' ? 1.2 : known > 1 ? 1 : .45; s = Math.min(1.5, s * out); return lerp(Math.max(s, .85), s, .3 + .7 * still); };
  // ---- does he pass for a hunter? .6 or more: yes, until you do something a hunter would not
  B.tac = S(k => k.tac || 0) + (w.top.shape || w.top.cover ? 1.2 : 0) + (has('visor') ? 1 : 0) + (B.print ? .8 : 0) + guns.reduce((s, g) => s + (g.civ < 1 ? g.civ < 0 ? .3 : 1.5 : 0), 0); B.civ = cl((B.orange ? .75 : .2) + S(k => k.civ || 0) * .15 - B.tac * .5);
  B.look = B.civ >= .6 ? 'Hunter' : B.tac < .9 ? 'Local' : w.top.shape ? 'A bush' : B.tac < 2.2 ? 'Trouble' : 'Soldier';
  // ---- radio: rest = as long as it is switched on, busy = at its worst
  const on = []; if (has('visor')) on.push(['visor', 2]); if (g3.long === 'smart' || g3.long2 === 'smart') on.push(['smart', 3]); if (has('suit')) on.push(['suit', 3]); if (w.pack.idle) on.push(['tech', w.pack.idle]); if (has('phone')) on.push(['phone', KIT.phone.rf]); if (has('thermo')) on.push(['thermo', .3]); const loud = [...l.kit.map((i, n) => [i, kit[n].busy || kit[n].rf || 0]), ...ids.map((i, n) => [i, guns[n].busy || guns[n].rf || 0])].filter(q => q[1]).sort((a, b) => b[1] - a[1]);
  B.rest0 = on.reduce((s, q) => s + q[1], 0); B.busy = Math.max(0, ...loud.map(q => q[1])); B.rf = { rest: B.rest0, busy: B.busy, on, loud, batt: w.pack.power ? 2 : 1, hack: w.pack.power ? .7 : 1 }; B.digital = l.kit.some(i => KIT[i].kind === 'digital') || g3.long === 'smart' || g3.long2 === 'smart' || g3.side === 'jamgun' || !!w.pack.power;
  // ---- warmth, wet, scent, ears, armour
  const dry = w.top.dry * .55 + w.legs.dry * .45; B.warmth = B.clo; B.wet = { loss: .75 * dry, kg: S(k => (k.sop || 0) * k.kg), feet: w.feet.dry }; B.scent = { air: cl((1 + S(k => k.air || 0) + kit.reduce((s, k) => s + (k.air || 0), 0)) * Y.scent, .3, 2), track: (w.feet.track || 1) };
  B.hear = (w.head.hear || 1) * Y.hearing * (has('scanner') ? .7 : 1); B.hearDir = w.head.tac === 1 && w.head.hear > 1 ? 60 : 0; B.arm = { body: w.vest.arm?.body || 1, head: w.head.arm?.head || 1 }; B.armour = { plates: w.vest.hits || 0, helmet: w.head.hits || 0 }; B.glint = !w.head.shade && (has('binos') || has('scope4') || g3.long === 'dmr' || g3.long === 'at20' || g3.arms === 'fifty');
  let tm; Object.defineProperty(B, 'time', { enumerable: false, get: () => tm ||= times(B) });
  // ---- which pocket, how fast
  B.pockets = stow(B, kit); B.quick = l.kit.filter(i => !KIT[i].worn && i !== 'map' && i !== 'binos' && i !== 'phone'); B.mend = {}; for (const k of kit) if (k.holds) for (const t in k.holds) B.mend[t] = (B.mend[t] || 0) + k.holds[t];
  // what you can do at all with this load, for anyone who asks "has he got ..."
  B.can = { map: has('map') || has('visor') || has('phone'), links: has('phone'), glass: has('binos') || has('scope4') || g3.long === 'dmr' || g3.long === 'at20' || g3.long === 'smart', range: has('lrf') || g3.long === 'smart', heat: has('thermo'), night: has('nods'), names: has('visor'), listen: has('scanner'), jam: has('jammer') || g3.side === 'jamgun', hack: has('deck'), breach: ['charge', 'satchel', 'cutter', 'doorch'].some(has) || ids.some(i => ['at20', 'pipe', 'oneshot', 'auto12', 'sledge', 'wreck', 'felling', 'chainsaw', 'torch', 'six', 'gl'].includes(i)), pass: B.civ >= .6 };
  B.notes = notes(B); return B;
}

// ---- pockets. Four places, nearest first; things go where they fit, the ones you may need in a hurry first. load.put says where you want one thing.
const HOLE = { vest: 'vest', coat: 'coat', legs: 'trouser pocket', pack: 'pack', sling: 'on a strap' };
function stow(B, kit) {
  const l = B.load, w = B.w, slow = w.pack.slow || 2.4, P = []; if (w.vest.vol) P.push({ id: 'vest', name: l.wear.vest === 'belt' ? 'belt pouch' : l.wear.vest === 'rig' ? 'chest rig' : 'vest pouch', room: w.vest.vol, secs: .5 }); if (w.top.vol) P.push({ id: 'coat', name: l.wear.top === 'flannel' ? 'shirt pocket' : 'coat pocket', room: w.top.vol, secs: .8 });
  P.push({ id: 'legs', name: HOLE.legs, room: 1, secs: 1.1 }); if (w.pack.vol) P.push({ id: 'pack', name: l.wear.pack === 'ruck' ? 'pack' : l.wear.pack === 'tech' ? 'power pack' : 'pack frame', room: w.pack.vol, secs: slow }); for (const p of P) { p.left = p.room; p.items = []; }
  const of = {}, put = (id, p, k) => { p.items.push(id); p.left -= k.vol; of[id] = { at: p.id, name: k.worn ? 'on you' : p.name, secs: k.worn ? 0 : p.secs / (B.w.hands.work || 1), use: k.use || 0, two: k.hands === 2 }; };
  const list = l.kit.map((id, i) => ({ id, i, k: kit[i], want: l.put?.[id] })).filter(q => q.k); for (const q of list) if (!q.k.vol) of[q.id] = { at: 'gun', name: 'on the gun', secs: 0, use: 0 };
  const go = list.filter(q => q.k.vol).sort((a, b) => !!b.want - !!a.want || !!a.k.worn - !!b.k.worn || (b.k.now || 0) - (a.k.now || 0) || a.i - b.i);
  for (const q of go) { let p = q.want && P.find(x => x.id === q.want && x.left >= q.k.vol - 1e-6); if (!p && (q.k.worn || (q.k.now || 0) <= 3)) p = [...P].reverse().find(x => x.left >= q.k.vol - 1e-6); p ||= P.find(x => x.left >= q.k.vol - 1e-6); if (p) { put(q.id, p, q.k); continue; } let need = q.k.vol; for (const x of [...P].reverse()) { const n = Math.min(Math.max(0, x.left), need); x.left -= n; need -= n; if (n) x.items.push(q.id); if (need <= 1e-6) break; } of[q.id] = { at: 'sling', name: HOLE.sling, secs: q.k.worn ? 0 : 1.6 / (B.w.hands.work || 1), use: q.k.use || 0, two: q.k.hands === 2 }; }
  return { used: B.vol, room: B.room, free: B.room - B.vol, places: P, of };
}
// Seconds until it is in your hand. how: {prone, cold 0..1 (1 = numb), hurt}
export const reach = (B, id, how = {}) => { const p = B.pockets.of[id]; if (!p) return null; const k = how.prone ? { vest: 1.7, coat: 1.3, legs: 1.5, pack: 1.35, sling: 1.4 }[p.at] || 1 : 1; return p.secs * k * (1 + .7 * (how.cold || 0)) * (how.hurt || 1); };

// Can you walk out of the van with it? Returns {ok, why: [lines], bad: [ids]}
export function legal(load) {
  const done = load.load && load.kg !== undefined, l = done ? load.load : normal(load), B = done ? load : compute(l), why = [], bad = [], no = (s, ...i) => { why.push(s); bad.push(...i); };
  if (B.vol > B.room + 1e-6) no(`Pockets full: ${f1(B.vol - B.room)} too many.`); if (B.kg > B.limit) no(`${f1(B.kg)} kilos. ${B.limit === 45 ? 'Forty-five' : B.limit} is all you can lift.`);
  for (const id of B.ids) if (GUNS[id].needs === 'frame' && l.wear.pack !== 'frame') no('The 20 rides on a pack frame.', id); for (const id of l.kit) { const k = KIT[id]; if (k.needs && l.wear.pack !== k.needs) no(`${k.name} needs the ${worn('pack', k.needs).name.toLowerCase()}.`, id); if (k.on && !k.on.includes(l.guns.long)) no(`${k.name} fits ${list(k.on.map(nameOf))}.`, id); }
  if (l.guns.long && l.guns.long2 && GUNS[l.guns.long].slot === 'heavy' && GUNS[l.guns.long2].slot === 'heavy') no('One of those is enough for any war.', l.guns.long2); if (B.truck.vol > TRUCK.vol + 1e-6) no(`The back is full: ${f1(B.truck.vol - TRUCK.vol)} too much.`, ...B.truck.ids.slice(-1)); return { ok: !why.length, why, bad };
}
const f1 = v => (Math.round(v * 10) / 10).toString(), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ').toLowerCase() + ' or ' + a[a.length - 1].toLowerCase();

// What an old hand would say, looking you over. Worst first, at most four are worth showing.
function notes(B) {
  const { has } = B, l = B.load, n = [], say = (k, t) => n.push([k, t]), heavy = B.ids.includes('at20'); if (B.over) say(9, 'You cannot lift that.'); else if (B.jog) say(8, B.jogAt === 35 ? 'Over thirty-five kilos. You will jog, not run.' : `Over ${B.jogAt} kilos. With your legs that is a jog, not a run.`); else if (B.kg > 28) say(5, 'That is a long walk home.'); else if (B.kg < 10) say(2, 'Light. Nobody here runs further.');
  if (heavy) say(7, 'The 20 wants you flat on your belly, or resting on something.'); if (B.truck.ids.length) { say(6, `${Math.round(B.truck.kg)} kilos in the back. It is no use to you two hundred metres from the car.`); if (B.truck.ids.includes('burner') || has('firebottle')) say(5, 'Dry leaves everywhere. Know which way the wind blows before you light anything.'); } if (['satchel', 'cutter', 'frag'].some(has)) say(3, 'Do not get shot in the pack.'); if (!B.climb.ok) say(6, B.body.pull < 8 ? 'You cannot pull your own weight over a wall. Look for the door.' : 'Walls are walls now. You will not get over them.'); if (B.rf.rest >= 3) say(7, 'You hum the whole way down. They will have a line on you early.'); else if (B.rf.busy >= 9) say(4, 'Silent until you press the button. Then it is a lighthouse.'); else if (B.rf.rest > 1 && has('phone') && !has('visor')) say(5, 'A phone in your pocket is a radio in your pocket.'); else if (!B.digital) say(3, 'Nothing on you for a receiver to hear.');
  if (B.civ >= .6) say(6, 'You could walk up the road in that.'); else if (B.orange) say(8, 'Orange, and dressed for a war. Nobody will believe the vest.'); if (l.wear.top === 'cold') say(5, `Cold to a camera for ${mins(1 / B.soak(0))}, less if you hurry.`); if (B.w.top.shape) say(4, 'Still, you are leaves. Moving, you are a bush with feet.'); if (B.cloth >= 5) say(4, 'Your coat talks when you walk.');
  if (l.wear.feet === 'mocs') say(3, 'Quiet feet. Keep them out of the brook.'); if (l.wear.hands === 'bare') say(2, 'Bare hands go numb if you lie still.'); if (!B.mend.dressing && !B.mend.cuff) say(4, 'Two dressings in your pocket, and that is all.'); if (!B.ids.length) say(6, 'No gun. That is a plan, too.'); else if (B.mags < 2 && B.main && !heavy && B.main.spare === undefined) say(3, 'One reload.'); if (B.glint) say(2, 'Glass glints when you face the sun.');
  return n.sort((a, b) => b[0] - a[0]).map(q => q[1]);
}
export const mins = s => s < 90 ? `${Math.round(s / 5) * 5} seconds` : `${Math.round(s / 60)} minutes`;

// ---- one step of body heat. S = {t: 0 (deg above comfort), wet 0..1, hand 1..0}; air 7 C in late October
export function warmth(B, S, dt, v, { air = 7, sun = 0, wade = 0, fire = 0, rain = 0, chill } = {}) {   // chill 0..1: the body keeps its own core (body.js); then only sweat is reckoned here
  const L = B.kg, Y = B.body, W = Y.kg, big = W / 80, M = Math.min(1250 * big, 105 * Y.food + (S.t < -.4 ? 110 * cl((-.4 - S.t) / .5) : 0) + 60 * v * v * (1 + (L + 3 * B.kgFeet) / W) * big), dry = B.w.top.dry * .55 + B.w.legs.dry * .45, clo = B.clo * (1 - .75 * S.wet * dry) * (v > 2 ? .8 : 1) + (v < .4 ? .85 : .55);
  const out = (33 - air) * 1.8 * Y.heat / (.155 * clo), vent = Math.min(B.w.top.vent || 1, B.w.vest.vent || 1), sweat = cl((S.t - .15) / .5) * 620 * vent, gain = .8 * M + sun * 60 + fire * 260 - out - sweat; S.t = cl(S.t + gain * dt * (gain > 0 ? 4 : 2.2) / (290000 * big), chill === undefined ? -1.2 : 0, 1.6); const core = chill ? -chill : S.t;
  S.wet = cl(S.wet + (sweat / 620 * .0045 + wade * .5 + rain * .004 * B.w.top.dry - .0006 * (1 + v) * (1 + fire * 6)) * dt); const g = B.w.hands.clo, want = cl(.5 + .35 * (1 - Y.coldTrain) + .55 * g + .5 * core + v * .06 + fire * .6 - (S.wet > .5 && B.w.hands.wet !== 1 ? .15 : 0) - (S.ice > 0 ? .3 : 0)); S.hand += (want - S.hand) * Math.min(1, dt / (fire ? 40 : 150)); return S;
}
export const feel = S => ({ sway: 1 + .7 * cl((.45 - S.hand) / .45) + .35 * cl(S.t - .6), reload: 1 + .45 * cl((.45 - S.hand) / .45), wind: 1 - .4 * cl((S.t - .6) / .8) });
// Minutes and seconds a person asks about: how long until your hands go, until you shiver, until you cook when you run.
function times(B) {
  const run = (v, stop, cap, S = { t: 0, wet: 0, hand: .85, ice: 0 }) => { let n = 0; while (n < cap && !stop(S)) { warmth(B, S, 5, v); n += 5; } return n >= cap ? Infinity : n; }; return { numb: run(0, S => S.hand < .45, 1800), shiver: run(0, S => S.t < -.6, 3600), shiverWet: run(0, S => S.t < -.6, 3600, { t: 0, wet: 1, hand: .75, ice: 0 }), cook: run(4.6, S => S.t > .6, 900), sheet: B.w.top.cover ? 1 / B.soak(0) : 0, sheetRun: B.w.top.cover ? 1 / B.soak(4.6) : 0 };
}

// A plain list of ids, as the old saves and the first missions had it. 'ghillie' was a kit item once.
export function fromItems(ids = [], wear = {}) { const l = normal({ guns: {}, kit: ids.filter(i => KIT[i] && !KIT[i].rides), wear: { head: 'beanie', top: ids.includes('ghillie') ? 'ghillie' : 'canvas', legs: 'canvas', feet: 'hiker', hands: 'tac', vest: 'belt', pack: ids.includes('at20') ? 'frame' : ids.includes('oven') ? 'tech' : 'none', ...wear } }); let r = l; for (const i of ids) if (GUNS[i] || KIT[i]?.rides) r = take(r, slotOf(i), i); if (r.wear.pack === 'none' && compute(r).vol > compute(r).room) r.wear.pack = 'ruck'; return r; }
export const itemsOf = l => [l.guns.long, l.guns.long2, l.guns.side, l.guns.arms, ...l.kit, ...(l.wear.top === 'ghillie' ? ['ghillie'] : [])].filter(Boolean);

// ---- comparing. axes(B) = the twelve things a player weighs, each with a number, a unit and a 0..1 where 1 is good. diff(a, b) = what changes, biggest first.
const inv = (v, lo, hi) => cl((hi - v) / (hi - lo)), up = (v, lo, hi) => cl((v - lo) / (hi - lo));
export const AXES = {
  weight: ['Weight', 'kg', B => B.kg, v => inv(v, 6, 45), 1], truck: ['In the back', 'kg', B => B.truck.kg, v => inv(v, 0, TRUCK.kg), 0], run: ['Sprint', 'm/s', B => B.run, v => up(v, 3.6, 6.1), 1], wind: ['Breath', 's', B => B.wind, v => up(v, 8, 22), 0], steps: ['Steps', 'm', B => B.noise.walk, v => inv(v, 8, 34), 0], shot: ['Shot', 'm', B => B.shotMain, v => 1 - Math.log(1 + v) / Math.log(3201), 0], heat: ['Heat', 'x', B => B.heat.best, v => inv(v, .1, 1.25), 2],
  leaf: ['In leaves', '%', B => B.camo(5) * 100, v => v / 100, 0], hem: ['In hemlock', '%', B => B.camo(2) * 100, v => v / 100, 0], grass: ['In the field', '%', B => B.camo(12) * 100, v => v / 100, 0], rock: ['On rock', '%', B => B.camo(4) * 100, v => v / 100, 0], machine: ['To a machine', 'x', B => B.seen(6, 0, 'ai'), v => inv(v, .35, 1.3), 2], civ: ['Passes', '%', B => B.civ * 100, v => v / 100, 0],
  radio: ['Radio', '', B => B.rf.rest, v => 1 - Math.log(1 + v) / Math.log(12), 1], busy: ['Radio, working', '', B => B.rf.busy, v => 1 - Math.log(1 + v) / Math.log(20), 1], warm: ['Warm', '', B => B.clo, v => up(v, .3, 1.2), 2], wet: ['Lost when wet', '%', B => B.wet.loss * 100, v => 1 - v / 60, 0], scent: ['Smell', 'x', B => B.scent.air * (.5 + .5 * B.scent.track), v => inv(v, .5, 1.5), 2],
  aim: ['Sights', 's', B => B.ids.length ? B.aim(B.main || B.side) : 0, v => inv(v, .15, .9), 2], reload: ['Reload', 's', B => B.ids.length ? B.reload(B.main || B.side) : 0, v => inv(v, .5, 9), 1], mags: ['Spare', 'mags', B => B.mags, v => v / 5, 0], hear: ['Your ears', 'x', B => B.hear, v => up(v, .6, 1.6), 2], armour: ['Hits it takes', '', B => B.armour.plates + B.armour.helmet, v => v / 4, 0], pockets: ['Pockets free', '', B => B.room - B.vol, v => up(v, 0, 6), 1], vault: ['Over a wall', 's', B => B.climb.ok ? B.vault : 9.9, v => inv(v, .6, 1.4), 2],
};
export const axes = B => Object.fromEntries(Object.entries(AXES).map(([k, [name, unit, f, good, dp]]) => { const v = f(B); return [k, { name, unit, v, good: good(v), dp }]; }));
export function diff(a, b, least = .012) { const A = axes(a), Z = axes(b); return Object.keys(A).map(k => ({ k, name: A[k].name, unit: A[k].unit, dp: A[k].dp, from: A[k].v, to: Z[k].v, d: Z[k].v - A[k].v, good: Z[k].good - A[k].good })).filter(q => Math.abs(q.good) > least || Math.abs(q.d) > 1e-9 && ['weight', 'pockets'].includes(q.k) && Math.abs(q.d) > .04).sort((x, y) => Math.abs(y.good) - Math.abs(x.good)); }
// Put a thing on or in, take it out: one pure function for every hand, key and test. slot: 'long' | 'side' | 'kit' | one of SLOTS
export const slotOf = id => rides(id) ? 'truck' : GUNS[id] ? (GUNS[id].slot === 'side' ? 'side' : 'long') : KIT[id] ? 'kit' : SLOTS.find(s => WEAR[s][id]);
export function take(load, slot, id) {
  const l = normal(load); if (slot === 'truck') { if (!l.truck?.includes(id)) l.truck = [...(l.truck || []), id]; return l; } if (slot === 'arms') { l.guns.arms = id; return l; } if (slot === 'kit') { l.kit = l.kit.includes(id) ? l.kit : [...l.kit, id]; return l; } if (slot === 'side') { l.guns.side = id; return l; } if (SLOTS.includes(slot)) { l.wear[slot] = id; return l; }
  const g = l.guns; if (g.long === id || g.long2 === id) return l; const backy = GUNS[id].slot !== 'main'; if (!g.long) g.long = id; else if (GUNS[g.long].slot !== 'main') { if (backy) g.long = id; else { g.long2 = g.long; g.long = id; } } else if (backy) g.long2 = id; else g.long = id; l.kit = l.kit.filter(i => !KIT[i].on || KIT[i].on.includes(g.long)); return l;
}
export function leave(load, slot, id) { const l = normal(load); if (slot === 'truck') { l.truck = (l.truck || []).filter(i => i !== id); if (!l.truck.length) delete l.truck; } else if (slot === 'arms') delete l.guns.arms; else if (slot === 'kit') l.kit = l.kit.filter(i => i !== id); else if (slot === 'side') delete l.guns.side; else if (SLOTS.includes(slot)) l.wear[slot] = slot === 'top' || slot === 'legs' || slot === 'feet' ? BARE[slot] : 'none' in WEAR[slot] ? 'none' : 'bare'; else { if (l.guns.long === id) { l.guns.long = l.guns.long2; delete l.guns.long2; } else delete l.guns.long2; if (!l.guns.long) delete l.guns.long; l.kit = l.kit.filter(i => !KIT[i].on || KIT[i].on.includes(l.guns.long)); } return l; }

// ---- the living kit. One per game, on ctx.kit. signal.js reads `current` by itself.
export const current = { B: null, S: null };
const BYHAND = { dazzle: 1, scanner: 1, nods: 1, thermo: 1, drone: 1 };        // these run down where they are used (mission/field.js, drones.js, or while you look through them)
export function createKit(ctx = {}) {
  const say = (n, d) => ctx.events?.emit?.(n, d), S = { t: 0, wet: 0, hand: 1, ice: 0, sheet: 0, open: false, foil: null, foilWas: 0, plates: 0, helmet: 0, batt: {}, left: {}, mend: {}, used: 0, known: 0, words: {} }; let B = compute(PRESETS.grouse), seenV = tweaks.version, v = 0;
  const K = {
    guns: GUNS, shells: SHELLS, clothes: WEAR, items: KIT, presets: PRESETS, compute, legal, axes, diff, take, leave, tweak, AXES, S, get load() { return B.load; }, get now() { if (seenV !== tweaks.version) { seenV = tweaks.version; B = compute(B.load); current.B = B; } return B; },
    // Leave the van with this. keep: true when you only change something in the field and stay as sweaty and as shot up as you were.
    set(load, { keep = false } = {}) {
      const was = B.load; load = !load.you && was.you ? { ...load, you: was.you } : load; /* BODY: another coat, the same man */ B = compute(normal(load)); current.B = B; current.S = S; if (!keep) Object.assign(S, { t: 0, wet: 0, hand: 1, ice: 0, sheet: 0, open: false, foil: null, foilWas: 0, batt: {}, known: 0, words: {} }); if (!keep || was.wear.vest !== B.load.wear.vest) S.plates = B.armour.plates; if (!keep || was.wear.head !== B.load.wear.head) S.helmet = B.armour.helmet; if (was.wear.top !== B.load.wear.top) { S.sheet = 0; S.open = false; }
      const left = {}; for (const id of B.load.kit) if (KIT[id].n) left[id] = KIT[id].n; S.left = left; S.mend = { ...B.mend }; S.used = 0; if (ctx.signal?.equip) K.tune(ctx.signal, !keep); say('kit:changed', { load: B.load, now: B, was }); return B;
    },
    tune(sig, fresh = false) { sig.equip([...B.ids, ...B.load.kit, ...(B.w.pack.power ? ['tech'] : [])], fresh); },
    // ---- counts. use('flare') takes one and gives false when there is none; the weight goes with it.
    count: id => S.left[id] ?? (B.has(id) ? Infinity : 0), use(id) { if (!B.has(id)) return false; const n = S.left[id]; if (n === undefined) return true; if (n <= 0) return false; S.left[id] = n - 1; if (KIT[id].n) S.used += KIT[id].kg / KIT[id].n; say('kit:used', { id, left: n - 1 }); return true; }, give(id, n = 1) { S.left[id] = (S.left[id] || 0) + n; if (!B.has(id) && KIT[id]) { const l = normal(B.load); l.kit.push(id); B = compute(l); current.B = B; say('kit:changed', { load: B.load, now: B }); } },
    // ARSENAL: the big thing out of the back of the car: in your arms, on your back, or gone again. drop(id): something of the pockets goes back there
    arm(id) { const l = normal(B.load); if (id) l.guns.arms = id; else delete l.guns.arms; B = compute(l); current.B = B; say('kit:changed', { load: B.load, now: B }); return B; }, drop(id) { const l = normal(B.load); l.kit = l.kit.filter(i => i !== id); delete S.left[id]; B = compute(l); current.B = B; say('kit:changed', { load: B.load, now: B }); },
    // ---- mending, by tag, for body.js: the best thing you have for it, or null
    find(tag) { let best = null; for (const id in S.mend) if (S.mend[id] > 0 && MEND[id]?.tag === tag && (!best || (MEND[id].fast || 1) < (best.fast || 1))) best = { id, ...MEND[id] }; if (best) best.secs = Math.min(9, ...B.load.kit.filter(i => KIT[i].holds?.[best.id]).map(i => reach(B, i, { cold: cl((.45 - S.hand) / .45) }) ?? 9)); if (!best && tag === '#warm' && B.has('foil')) return { id: 'foil', q: 1 }; return best; }, spend(id) { if (!(S.mend[id] > 0)) return false; S.mend[id]--; S.used += MEND[id].kg; if (MEND[id].rf) ctx.signal?.burst?.('cuff', 8); return true; },
    // ---- hands
    reach: (id, how = {}) => reach(B, id, { cold: cl((.45 - S.hand) / .45), ...how }), feel: () => feel(S), get kg() { return Math.max(0, B.kg + S.wet * B.wet.kg - S.used); }, get slower() { return (1 + .0055 * B.kg) / (1 + .0055 * K.kg); },
    aim: g => B.aim(g), sway: (g, st) => B.sway(g, st) * feel(S).sway, reload: g => B.reload(g) * feel(S).reload, get wind() { return B.wind * feel(S).wind; }, get restSecs() { return B.rest; }, get run() { return B.run * K.slower; }, get walk() { return B.walk * K.slower; }, get crouch() { return B.crouch * K.slower; },
    // ---- how you look, sound and smell right now
    noise: (speed, stance, on, brush) => B.noise(speed, stance, on, brush) * (1 + .25 * S.wet * (B.w.top.dry || 0)), heat(speed = v, mud = ctx.signal?.mud || 0) { return B.heat(speed, { sheet: S.sheet, open: S.open, foil: S.foil, mud, suit: !!ctx.signal?.on?.has('suit') }) * (1 + .12 * cl(S.t - .3)); },
    seenMan: (biome, speed = v) => B.seen(biome, speed, 'man'), seenAI: (biome, speed = v) => B.seen(biome, speed, 'ai', S.known), get civ() { return B.civ; }, get scent() { return { air: B.scent.air * (1 + .5 * cl(S.t) + .3 * S.wet) * (ctx.signal?.mud > .2 ? .7 : 1), track: B.scent.track * (S.wet > .7 ? .6 : 1) }; }, get hear() { return S.batt.headset === 0 && B.load.wear.head === 'headset' ? .7 * (B.has('scanner') ? .7 : 1) : B.hear; },
    machineLearns() { if (++S.known === 2 && B.print) say('kit:word', { id: 'print', text: 'The shawl has stopped working on them.', on: true }); },
    // ---- covers
    vent(on = !S.open) { if (!B.w.top.cover) return false; S.open = on; say('kit:word', { id: 'sheet', text: on ? 'Sheet open. Airing it.' : 'Sheet closed.', on }); return true; }, foilOn(on = S.foil === null) { if (!B.has('foil')) return false; if (on && S.foil === null) S.foil = S.foilWas; else if (!on && S.foil !== null) { S.foilWas = S.foil; S.foil = null; } return S.foil !== null; }, ice() { if (!K.use('ice')) return false; S.t -= .6; S.sheet = Math.max(0, S.sheet - .5); S.ice = 120; return true; },
    // Armour, for whoever works out hits. Returns true when it stopped the round.
    stop(zone, hard = 2) { if (zone === 'chest' && S.plates > 0 && hard <= 3) { S.plates = Math.max(0, S.plates - (hard === 3 ? 2 : 1)); return true; } if (zone === 'head' && S.helmet > 0 && hard <= 2) { S.helmet--; return true; } return false; },
    // Batteries: seconds left at full use. drain(id, dt) returns false when it has died.
    battery: id => { const R = id === 'drone' && ctx.drones?.recon; if (R && R.battery !== undefined) return R.battery * 420 * B.rf.batt; /* JOINS: as drones.js counts it */ const b = KIT[id]?.batt || WEAR.head[id]?.batt || (id === 'smart' ? 5400 : 0); return b ? S.batt[id] ?? b * B.rf.batt : Infinity; }, drain(id, dt) { const b = K.battery(id); if (b === Infinity) return true; const n = S.batt[id] = Math.max(0, b - dt); if (n === 0) ctx.signal?.set?.(id, false); if (n === 0 && b > 0) { say('kit:word', { id: 'batt', text: `${nameOf(id)}: battery gone.`, on: true }); } return n > 0; },
    // flat('deck'): true and one line on the screen when there is nothing left in it. Ask before you switch a thing on: signal.set() would leave it off without a word.
    flat(id, quiet) { const f = S.batt[id] === 0; if (f && !quiet) say('kit:word', { id: 'flat', text: `${nameOf(id)}: the battery is flat.`, on: true }); return f; },
    // Every frame. env: {v m/s, stance, sun 0..1, air C, wade 0..1, rain 0..1, fire 0..1}; what is missing is asked from ctx.
    update(dt, env = {}) {
      const P = ctx.player, W = ctx.weather?.now || {}; v = env.v ?? (P?.vehicle ? 0 : P?.speed || 0); acc += dt; for (const id of ctx.signal?.on || []) if (!BYHAND[id] && (id === 'smart' || KIT[id]?.batt)) K.drain(id, dt); if (P?.scoped && B.has('thermo') && KIT.thermo.on.includes(B.load.guns.long)) K.drain('thermo', dt); if (B.load.wear.head === 'headset') K.drain('headset', dt); if (S.ice > 0) S.ice -= dt;
      if (B.w.top.cover) S.sheet = S.open ? Math.max(0, S.sheet - dt / 180 * (1 + (ctx.state?.wind?.strength || 0) * .5)) : cl(S.sheet + B.soak(v) * dt); if (S.foil !== null) { if (v > .4) K.foilOn(false); else S.foil = cl(S.foil + dt / 90); } else S.foilWas = Math.max(0, S.foilWas - dt / 60);
      if (acc < .25) return; const step = acc; acc = 0; const at = P?.pos, wade = env.wade ?? (at && !P.vehicle ? cl((ctx.water?.depth?.(at.x, at.z) || 0) / .8) * (B.w.feet.dry === 0 && (ctx.water?.depth?.(at.x, at.z) || 0) < .3 ? 0 : 1) * (.3 + .7 * (B.w.feet.dry || 0)) : 0);
      warmth(B, S, step, v, { air: env.air ?? W.temp ?? 7, sun: env.sun ?? 0, wade: wade * .25, rain: env.rain ?? (P?.vehicle ? 0 : W.rain || 0), fire: env.fire ?? fireAt(at), chill: ctx.body ? (ctx.body.S?.cold || 0) / 3 : undefined }); words();
    },
    // One short line when something about you changes. HUD listens to 'kit:word' {id, text, on}.
    get words() { return Object.keys(S.words); }, save: () => JSON.parse(JSON.stringify({ load: B.load, S })), restore(j) { B = compute(normal(j.load)); current.B = B; current.S = S; Object.assign(S, JSON.parse(JSON.stringify(j.S))); if (S.foil === undefined) S.foil = null; if (ctx.signal?.equip) K.tune(ctx.signal, true); say('kit:changed', { load: B.load, now: B }); },
  };
  // a fire within reach of your hands: his stove, a burning barrel, your own
  const fireAt = at => { if (!at) return 0; let w = ctx.site?.warmth?.(at.x, at.z) || 0; for (const b of ctx.matter?.fields?.blazes || []) { const d = Math.hypot(b.x - at.x, (b.y - at.y) * .7, b.z - at.z); if (d < 9) w += Math.sqrt(b.kw) * .55 / Math.max(.8, d * d * .55); } return cl(w); };
  let acc = 0; const flag = (id, on, off, a, b) => { if (S.words[id] ? !off : on) { if (!S.words[id]) { S.words[id] = 1; say('kit:word', { id, text: a, on: true }); } } else if (S.words[id]) { delete S.words[id]; if (b) say('kit:word', { id, text: b, on: false }); } };
  function words() { flag('hot', S.t > .55, S.t < .3, 'Sweating. Slow down or lose a layer.', ''); flag('hands', S.hand < .45, S.hand > .55, 'Hands numb.', 'You can feel your fingers again.'); flag('cold', S.t < -.6, S.t > -.35, 'Shivering.', 'Warm enough.'); flag('wet', S.wet > .6, S.wet < .4, `Soaked. ${Math.round(B.wet.kg * S.wet * 10) / 10} kilos of water.`, ''); if (B.w.top.cover) flag('sheet', S.sheet > .75, S.sheet < .3, 'The sheet is warm. Open it and stand still.', 'The sheet is cold again.'); if (S.foil !== null) flag('foil', S.foil > .8, S.foil < .4, 'The foil has soaked through.', ''); }
  K.set(PRESETS.leaves); return K;
}
