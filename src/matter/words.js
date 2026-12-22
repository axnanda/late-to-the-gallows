// The registry of the language: every key, tag, event, stat and limit that exists. check() looks things up here and docs() prints it.
// Actions live beside their code (actions.js), readings and functions in lang.js; both are tables of the same kind.
const w = s => s.split(' ');
export const TRIGGER = ['on', 'every', 'when'];
export const KEYS = {                                               // name! = needed
  mod: 'id! name! summary! cheat vars items recipes verbs rules materials do expect replace',
  item: 'id! name! desc tags like stretch drop parts joints apart auto lines sockets fits changes signs state place motors verbs rules carry pose anchored holdsLitres model kin sound',
  part: 'id shape! mat! size at rot from to d w t row fill kg color tags anchor label elec bend dirt rust char model',
  joint: 'a! b! type! at axis limit holds', line: 'id! from! to! mat d length holds sag data', recipe: 'id! gives! name needs tools at time noise note', socket: 'at! rot role holds',
  verb: 'id! name! target tool key when why hold reach pose noise during effects!', rule: 'on every when of if for cooldown once do else who changes', fits: 'on! socket at tool hold type', place: 'on span height thick dig loose', expect: 'say do within that! measure', material: 'id! like! tags name color', motor: 'do! part joint line to! max uses',
};
export const LISTS = {
  joint: w('weld nail screw lash glue rest hinge slide ball'), carry: w('hand two back drag no'), key: w('fire reload use drop alt'), role: w('grip seat lie mount gun'), ground: w('ground tree wall water any'), motor: w('spin angle aim push hover reel'),
  kind: w('guard officer operator local robot drone camera vehicle animal tree gun player person thing'), side: w('warden mine local wild'), looks: w('person guard animal vehicle machine bush nothing'), belief: w('enemy friend prisoner dead gone odd'),
  order: w('go stay look follow attack flee use sit sleep hands_up drop free'), hit: w('bullet blunt cut blast heat ram shock'), wound: w('graze through lodged cut fracture burn blast'), zone: w('any worst head chest belly armL armR legL legR'), axis: w('x y z'), world: w('until max seen hurt near cold no'),
  // tags nobody has to declare, besides every shape, material and item id
  tag: w('wood metal conductor stone masonry glass brittle soft flammable explosive cord liquid battery light medium heavy long short debris container tinder firestarter fuel cutter hammer saw digger welder screwdriver file wrench needle nails tape workbench campfire furniture trap machine weapon gunpart armour camera motor receiver radio relay generator lamp cutting fence door gate wall food raw cooked water bandage tourniquet splint painkiller antiseptic sear strong stretcher fluid warm smokes dog shelter cart boat bed blood ground green tool electronics cloth hearth stump tree_trunk switch antenna ladder charge switched'),
  socket: w('muzzle barrel sight rail stock mag grip fore roof bed hood hitch hitchF bumper bumperR seatL seatR cargo under engine doorL doorR head top legs feet hands vest pack mount deck gun crate handL handR belly'),
  place: w('gate barn mast yard shed road pond brook trailer van farm lookout sugarhouse dock'),
  sound: w('none click clank thud snap creak splash hiss thunder whistle hum bell squelch bark engine rattle saw chop tear strum'), dose: w('pain alert calm warmth steadiness sleep sick strength'), power: w('on off'),
};
export const SAID = {                                               // one meaning each, for docs()
  tag: { tinder: 'catches from a spark', firestarter: 'makes a flame', cord: 'ties and lashes', cutter: 'knife or blade', digger: 'digs', hearth: 'a fire in it does not run into the leaves', receiver: 'a part that hears radio signals', bandage: 'stops bleeding', tourniquet: 'stops the worst bleeding on an arm or leg', splint: 'holds a broken limb', fluid: 'to drink after losing blood', warm: 'warms a body', shelter: 'keeps wind and rain off', bed: 'to rest in', smokes: 'makes smoke that hides', green: 'fresh wood: heavy, smoky, hard to light' },
  carry: { hand: 'one hand', two: 'both hands', back: 'on the back', drag: 'dragged', no: 'cannot be carried' },
};
export const EVENTS = {                                             // name: [argument, meaning]
  spawn: ['', 'was made'], use: ['', 'used with E'], hit: ['', 'struck hard enough to matter: event.energy, .part, .by'], break: ['', 'a part broke: event.part'], ignite: ['', 'caught fire'], burnout: ['', 'burnt out or away'], doused: ['', 'put out by water'], boiled: ['', 'its water has boiled'], emptied: ['', 'its liquid ran out'],
  touch: ['', 'something bumped it: event.speed'], cross: ['line', 'something went through that line'], snap: ['line', 'the line was pulled apart'], caught: ['', 'a pin holds somebody'], near: ['metres', 'other came within that distance'], leave: ['metres', 'other went beyond that distance'], noise: ['metres', 'a noise loud enough to be heard from that far: event.value, .text'],
  signal: ['name', 'an emitted signal arrived: event.value'], timer: ['name', 'a timer ran out'], did: ['verb', 'that verb was done to it'], power: ['', 'power came or went: event.value'], hour: ['hour', 'the clock reached that hour, e.g. hour(6)'], shot: ['', 'somebody fired a gun: event.value metres it is heard'], kill: ['', 'somebody died: event.by'], alert: ['', 'the farm was alarmed: event.value 1 to 3'], wounded: ['', 'a body was wounded: event.part is the zone'], treated: ['', 'a wound was treated'], down: ['', 'a body fell and cannot rise'], up: ['', 'it got up again'], reopened: ['', 'a poor dressing came open: event.part'],
  fitted: ['', 'was fitted to host'], off: ['', 'came off'], crash: ['', 'a vehicle ran into something: event.speed, .energy'], land: ['', 'came down after being thrown: event.speed'], said: ['', 'you said something over the radio: event.text'],
};
export const EVENT = w('speed energy part by value text');
// Which of the numbers below somebody really reads, and of whom. Only these are offered and accepted. A module that begins to read one says so:
// ctx.matter.reads({ climb: 'you', top: 'car' }), and from then on it is in the docs and passes the check, here and in the trial.
export const READERS = { noise: 'gun thing', flash: 'gun', velocity: 'gun', damage: 'gun', spread: 'gun', kick: 'gun', aim: 'gun', sway: 'gun', reload: 'gun', mag: 'gun', zoom: 'gun', rf: 'thing', heat: 'thing', strength: 'you', speed: 'world', gravity: 'world', smoke: 'world', burn: 'world' };
export const reads = o => { for (const k in o) if (k in STATS) READERS[k] = [...new Set(`${READERS[k] || ''} ${o[k]}`.trim().split(/\s+/))].join(' '); };
// Numbers a change can bend: [lowest, highest share of normal, meaning]
export const STATS = {
  noise: [0, 5, 'metres at which it is heard'], speed: [.05, 3, 'how fast one moves; of the world: time itself'], climb: [.1, 3, 'climbing'], jump: [0, 3, ''], aim: [.2, 5, 'seconds to the sights'], sway: [0, 5, ''], breath: [.1, 5, 'seconds of sprint'], reload: [.2, 5, 'seconds'], carry: [.2, 4, 'kg before you slow'], warmth: [0, 5, 'insulation'], heat: [0, 5, 'how warm it looks'], seen: [0, 5, 'how visible'], scent: [0, 5, ''], rf: [0, 20, 'radio, 0 to 10'], hurt: [0, 5, 'damage taken'], hear: [0, 5, 'hearing'],
  dB: [0, 2, 'loudness at the ear'], spread: [.1, 10, ''], kick: [0, 5, ''], rate: [.1, 3, 'rate of fire'], mag: [.1, 5, 'rounds'], damage: [0, 5, ''], zoom: [.2, 6, ''], len: [.3, 3, 'length; "+0.12" is metres'], flash: [0, 5, ''], velocity: [.3, 1.6, ''], top: [.1, 2, 'top speed'], pull: [.1, 4, 'engine'], grip: [.1, 3, ''], armour: [0, 10, ''], fuel_use: [0, 5, ''], ram: [0, 5, 'harm done by ramming'], see: [0, 5, 'eyesight'], move: [0, 3, ''], shoot: [0, 5, 'aim of others'], radio: [0, 10, 'range'], think: [.1, 5, 'reaction time'], smoke: [0, 5, 'how much a fire gives'], burn: [0, 5, 'how fast fire eats'], strength: [.1, 20, ''], gravity: [0, 3, 'of loose things'], fov: [.3, 1.6, ''], battery_use: [0, 5, ''],
};
export const LIMITS = { parts: 120, live: 40, joints: 60, lines: 8, motors: 6, rules: 24, verbs: 12, items: 12, state: 24, vars: 32, list: 64, depth: 4, repeat: 50, each: 20, each_max: 60, waits: 32, time: 12 * 3600, power: 12, loose: 80, kg: 8000, size: 14, bytes: 49152, chars: 200, actions: 200 };
