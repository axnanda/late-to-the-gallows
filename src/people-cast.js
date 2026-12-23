// Who works on this farm: every person with a face, hair, build and way of walking that stay his. Invented people.
// people.make('guard') takes the next one that fits; people.make('operator', { who: 'dale' }) takes that one.
const G = (id, looks, shape, gait) => ({ id, looks, shape, gait }), O = (id, looks, shape, gait, wear) => ({ id, looks, shape, gait, wear });
export const GUARDS = [
  G('wade', { face: 'nick', hair: 'buzz', hairColour: 'dark', beard: 'stubble', eyes: 'hazel' }, { height: 1.84, muscle: .5, weight: .1, shoulders: .3, age: 34 }, 'brisk'),
  G('tully', { face: 'gil', hair: 'receding', hairColour: 'sandy', beard: 'moustache', beardColour: 'sandy', skin: -.2 }, { height: 1.76, weight: .55, belly: .6, muscle: -.1, age: 50 }, 'heavy'),
  G('marcus', { face: 'marcus' }, { height: 1.91, muscle: .8, shoulders: .5, age: 35 }, 'soldier'),
  G('carla', { face: 'joy', hair: 'knot', hairColour: 'dark', eyes: 'brown', skin: .25 }, { height: 1.67, female: 1, weight: .1, muscle: .3, age: 31 }, 'woman'),
  G('erik', { face: 'erik', hair: 'buzz', hairColour: 'blond', beard: 'stubble', beardColour: 'blond', scar: 'brow' }, { height: 1.87, weight: -.45, muscle: .1, age: 25 }, 'young'),
  G('cole', { face: 'cole', beard: 'goatee', beardColour: 'dark', scar: 'cheek' }, { height: 1.80, weight: .4, muscle: .7, shoulders: .4, age: 45 }, 'heavy'),
  G('jun', { face: 'jun', hair: 'crop' }, { height: 1.73, weight: -.2, muscle: .2, age: 30 }, 'soldier'),
  G('luis', { face: 'luis', skin: .15 }, { height: 1.70, weight: .05, muscle: .4, age: 36 }, 'brisk'),
  G('orrin', { face: 'orrin', hair: 'stubbly', beard: 'grey' }, { height: 1.78, weight: -.5, muscle: -.4, age: 63 }, 'knee'),
  G('dana', { face: 'dana', hair: 'pinned', hairColour: 'black' }, { height: 1.72, female: 1, muscle: .4, weight: -.2, age: 35 }, 'soldier'),
  G('fitch', { face: 'wes', hair: 'crop', hairColour: 'brown', beard: 'full', beardColour: 'brown', eyes: 'green', skin: -.35 }, { height: 1.85, weight: .75, belly: .4, muscle: .3, age: 41 }, 'slouch'),
  G('beck', { face: 'micah', hair: 'buzz', hairColour: 'sandy', eyes: 'blue', freckles: .35 }, { height: 1.79, weight: -.6, muscle: -.2, age: 21 }, 'young'),
];
export const OFFICERS = [G('harlan', { face: 'harlan', beard: 'moustache', beardColour: 'white' }, { height: 1.82, weight: .45, belly: .5, muscle: .1, age: 62 }, 'old')];
export const RIDERS = [
  O('dale', { face: 'dale' }, { height: 1.79, weight: .4, belly: .55, muscle: .1, age: 61 }, 'knee', { top: 'flannel', legs: 'canvas', feet: 'pac' }),
  O('kay', { face: 'kay' }, { height: 1.66, female: 1, weight: -.25, age: 24 }, 'woman', { top: 'wool', legs: 'softshell', feet: 'hiker' }),
  O('thib', { face: 'thib', glasses: 'square' }, { height: 1.74, weight: .7, belly: .8, muscle: -.1, age: 47 }, 'heavy', { top: 'canvas', legs: 'canvas', feet: 'hiker' }),
  O('reese', { face: 'reese' }, { height: 1.70, female: 1, weight: -.1, muscle: .1, age: 34 }, 'brisk', { top: 'shell', legs: 'softshell', feet: 'hiker' }),
  O('micah', { face: 'micah' }, { height: 1.81, weight: -.8, muscle: -.5, age: 19 }, 'slouch', { top: 'flannel', legs: 'wool', feet: 'hiker' }),
  O('joy', { face: 'joy', glasses: 'round' }, { height: 1.63, female: 1, weight: .3, age: 29 }, 'woman', { top: 'wool', legs: 'canvas', feet: 'hiker' }),
];
export const FARM = [
  O('ruth', { face: 'ruth' }, { height: 1.68, female: 1, weight: .25, age: 52 }, 'farmer', { top: 'flannel', legs: 'canvas', feet: 'pac', head: 'none', hands: 'bare' }),
  O('orrin', { face: 'orrin', hair: 'thin' }, { height: 1.77, weight: -.3, muscle: -.5, age: 65 }, 'old', { top: 'canvas', legs: 'wool', feet: 'pac', head: 'beanie', hands: 'bare' }),
];
const ALL = [...RIDERS, ...FARM, ...GUARDS, ...OFFICERS], turn = { guard: 0, officer: 0, operator: 0 };
// who: a name or a number; without one the next in the row (their own number is their seed, so the same evening brings the same people)
export function whoIs(look, wear) {
  if (wear.who === false) return null; const list = look === 'officer' ? OFFICERS : look === 'operator' ? RIDERS : /^guard/.test(look) ? GUARDS : null;
  if (typeof wear.who === 'string') return ALL.find(c => c.id === wear.who) || null; if (typeof wear.who === 'number' && list) return list[Math.abs(Math.floor(wear.who)) % list.length]; if (!list || wear.looks || wear.shape) return null;
  return look === 'operator' && wear.seed != null ? list[Math.abs(Math.floor(wear.seed)) % list.length] : list[turn[/^guard/.test(look) ? 'guard' : look]++ % list.length];
}
export const CAST = { guards: GUARDS, officers: OFFICERS, riders: RIDERS, farm: FARM };
