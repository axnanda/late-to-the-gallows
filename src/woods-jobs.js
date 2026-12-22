// What you can do in the woods before you go down. Four of these are live on any evening, chosen by its number (mission/seed.js).
// Everything that can be touched is data in the MATTER language: things, verbs, rules. It breaks, burns, falls and is found like everything else, and
// a mod can change it. The few lines of code below the data only put it in the world, put men beside it, and say what it changes at the farm.
//   ctx.mission.jobs = createJobs(ctx, M)   { list: [{id, place, x, z, rumour, known, done, t}], known(), done(id), air, slowFix, tap, start(rolled), update(dt), save(), load(j), reset() }
import { drums } from './mission/seed.js'; import { createLocal } from './mission/local.js';

// ---- small helpers for the data: a two-man crate, a round pole, a guy wire
const steel = '#4a4e4b', drab = '#4d5140', grey = '#6f7470', rust = '#7a4a2e';
const once = (name, extra = []) => [{ if: '!vars.done', do: [['set', 'vars', 'done', true], ...extra, ['emit', name]] }];

const boom = [['set', 'self', 'live', false], ['explode', 'self', { power: 4, heat: 1.6 }], { if: '!vars.blown', do: [['set', 'vars', 'blown', true], ['emit', 'job_truck_blown']] }];

// ---- the pole on the west road: always there. The farm's power and its only line out come in here.
export const POLE = {
  id: 'west_pole', name: 'The pole on the west road', summary: 'Power and the outside line of the farm come in at one pole.', vars: { fuse: true, splice: true, up: true },
  items: [{ id: 'fuse_pole', name: 'Utility pole', desc: 'A fuse at head height, a grey box with the glass fibre', tags: ['job', 'pole'], carry: 'no', anchored: true,
    parts: [
      { id: 'mast', shape: 'log', from: [0, -1.4, 0], to: [0, 9.2, 0], d: .27, mat: 'wood', color: '#5b5046' }, { id: 'arm', shape: 'beam', from: [-1.1, 8.55, .17], to: [1.1, 8.55, .17], d: .1, mat: 'wood', color: '#5b5046' },
      { id: 'cup', shape: 'cylinder', from: [-1, 8.6, .17], to: [-1, 8.78, .17], d: .08, mat: 'brick', color: '#6b3f2a', row: { n: 3, step: [1, 0, 0] } }, { id: 'can', shape: 'cylinder', from: [.32, 6.3, 0], to: [.32, 7.25, 0], d: .46, fill: .25, mat: 'steel', color: '#8b908c' }, { id: 'strap', shape: 'box', size: [.2, .06, .12], at: [.14, 6.55, 0], mat: 'steel' }, { id: 'strap2', shape: 'box', size: [.2, .06, .12], at: [.14, 7, 0], mat: 'steel' },
      { id: 'pipe', shape: 'pipe', from: [0, 1.95, .16], to: [0, 6.2, .16], d: .05, mat: 'steel', color: grey }, { id: 'fusebox', shape: 'panel', size: [.32, .46, .16], at: [0, 1.62, .22], fill: .2, mat: 'steel', color: grey, label: 'DANGER' }, { id: 'lever', shape: 'box', size: [.03, .16, .05], at: [.18, 1.62, .24], mat: 'steel', color: '#a5321c' },
      { id: 'splicebox', shape: 'panel', size: [.42, .3, .15], at: [0, 1.05, .215], fill: .2, mat: 'steel', color: '#3f4a45', label: 'FIBER' }, { id: 'conduit', shape: 'pipe', from: [.12, -.2, .17], to: [.12, .9, .17], d: .035, mat: 'steel', color: grey }, { id: 'step', shape: 'pipe', from: [.13, 2.6, 0], to: [.3, 2.6, 0], d: .016, mat: 'steel', row: { n: 8, step: [0, .42, 0] } },
    ],
    rules: [
      { when: '(broken(self.fusebox) || self.fusebox.hp < .93) && vars.fuse', do: [['set', 'vars', 'fuse', false], ['spark', 'self', { n: 30 }], ['emit', 'pole_fuse']] },
      { when: '(broken(self.splicebox) || self.splicebox.hp < .93) && vars.splice', do: [['set', 'vars', 'splice', false], ['emit', 'pole_splice']] },
      { when: 'self.mast.slope < 60 && vars.up', do: [['set', 'vars', 'up', false], ['set', 'vars', 'fuse', false], ['set', 'vars', 'splice', false], ['spark', 'self', { n: 60 }], ['sound', 'snap', 'self', { loud: 60 }], ['emit', 'pole_down']] },
    ] }],
};

// Trail cameras: six of fourteen places, chosen by the evening's number. Own battery, so darkness does not stop them; they need the mast to tell anybody.
export const TRAILCAM = {
  id: 'trail_cams', name: 'Trail cameras', summary: 'Hunters\' cameras on short stakes beside the paths. They click, then the farm knows where you were.', vars: { n: 0 },
  items: [{ id: 'trail_cam', name: 'Trail camera', desc: 'A hunter\'s camera on a stake', tags: ['job', 'camera'], carry: 'no', anchored: true, state: { live: true, n: 0 }, parts: [
    { id: 'stake', shape: 'beam', from: [0, -.35, 0], to: [0, 1.12, 0], d: .055, mat: 'greenwood' }, { id: 'case', shape: 'panel', size: [.1, .14, .07], at: [0, .98, -.063], fill: .4, mat: 'plastic', color: '#4a4b35' }, { id: 'eye', shape: 'cylinder', from: [0, 1.01, -.098], to: [0, 1.01, -.107], d: .03, mat: 'glass', color: '#0c0f12' }, { id: 'led', shape: 'box', size: [.012, .012, .006], at: [.03, .945, -.1], mat: 'plastic', color: '#5a0f0a' }, { id: 'strap', shape: 'ring', size: [.075, .025, .075], at: [0, .98, 0], mat: 'cloth', color: '#23241c' } ],
    verbs: [{ id: 'cam_off', name: 'Take the batteries out', target: 'self', when: 'self.live', why: 'It is dead already.', hold: 1.6, noise: 2, effects: [['set', 'self', 'live', false]] }],
    rules: [{ when: '!self.live', do: [['emit', 'trail_cam', { value: '=self.n' }]] }, { on: 'break', if: 'self.live', do: [['set', 'self', 'live', false]] }, { when: '(self.case.hp < .9 || self.stake.slope < 45) && self.live', do: [['set', 'self', 'live', false]] }] }],
};

export const WOODS = {
  // The hunters' nest: three pads and the box that feeds them. Without it every hunter has four minutes of air.
  nest: {
    rumour: { landing: 'Lights at the old log landing' }, say: 'The hunters have nowhere to charge. Four minutes of air, then they are down.', radio: ['WARDEN', 'Nest is dark. Hunters stay up as long as they can.'], news: 'You took their drone nest apart',
    mod: { id: 'drone_nest', name: 'The drone nest', summary: 'Three pads and a power box in the woods. Break the pads or cut the power, and the hunters have nowhere to land.', vars: { pads: 3, done: false },
      items: [
        { id: 'nest_pad', name: 'Landing pad', tags: ['job', 'machine'], carry: 'no', anchored: true, state: { live: true }, parts: [
          { id: 'foot', shape: 'pipe', from: [-.5, 0, -.5], to: [-.5, .34, -.5], d: .05, mat: 'aluminium', row: { n: 2, step: [1, 0, 0] } }, { id: 'foot2', shape: 'pipe', from: [-.5, 0, .5], to: [-.5, .34, .5], d: .05, mat: 'aluminium', row: { n: 2, step: [1, 0, 0] } },
          { id: 'plate', shape: 'panel', size: [1.24, .05, 1.24], at: [0, .36, 0], fill: .35, mat: 'aluminium', color: '#2f3331' }, { id: 'ring', shape: 'disc', size: [.92, .014, .92], at: [0, .392, 0], mat: 'rubber', color: '#c7c2ae' }, { id: 'mid', shape: 'disc', size: [.78, .018, .78], at: [0, .393, 0], mat: 'rubber', color: '#242725' },
          { id: 'contact', shape: 'box', size: [.07, .035, .24], at: [-.16, .417, 0], mat: 'copper', row: { n: 2, step: [.32, 0, 0] } }, { id: 'lead', shape: 'panel', size: [.22, .16, .14], at: [.66, .3, .3], fill: .3, mat: 'plastic', color: '#1f2120' }, { id: 'lampbox', shape: 'box', size: [.05, .05, .05], at: [.66, .4, .3], mat: 'plastic', color: '#d8e6d2' } ],
          verbs: [{ id: 'pad_pull', name: 'Tear out the charging lead', target: 'self', when: 'self.live', why: 'It is dead already.', hold: 2.4, noise: 9, effects: [['set', 'self', 'live', false]] }],
          rules: [{ when: 'self.live', do: [['light', 'self.lampbox', { power: 1.2, color: '#7dff9a', id: 'led' }]], else: [['light', 'self.lampbox', { power: 0, id: 'led' }], ['spark', 'self', { n: 12 }], ['add', 'vars', 'pads', -1]] }, { on: 'break', if: 'self.live', do: [['set', 'self', 'live', false]] }, { when: 'self.plate.hp < .97 && self.live', do: [['set', 'self', 'live', false]] }] },
        { id: 'nest_box', name: 'Power box', desc: 'It hums. Three cables go to the pads', tags: ['job', 'machine'], carry: 'no', anchored: true, state: { live: true }, parts: [
          { id: 'skid', shape: 'beam', from: [-.5, .05, -.28], to: [.5, .05, -.28], d: .09, mat: 'wood', row: { n: 2, step: [0, 0, .56] } }, { id: 'case', shape: 'panel', size: [.96, .62, .58], at: [0, .41, 0], fill: .035, mat: 'steel', color: drab }, { id: 'grille', shape: 'panel', size: [.5, .34, .03], at: [-.14, .42, .3], mat: 'steel', color: '#23251f' }, { id: 'lever', shape: 'box', size: [.05, .17, .06], at: [.33, .46, .31], mat: 'steel', color: '#a5321c' },
          { id: 'pole', shape: 'pipe', from: [-.4, .7, -.2], to: [-.4, 2.7, -.2], d: .03, mat: 'aluminium' }, { id: 'whip', shape: 'cylinder', from: [-.4, 2.7, -.2], to: [-.4, 3.4, -.2], d: .009, mat: 'steel' }, { id: 'lampbox', shape: 'box', size: [.07, .05, .05], at: [-.4, 2.55, -.17], mat: 'plastic', color: '#ffd9a0' } ],
          verbs: [{ id: 'nest_off', name: 'Throw the switch and break it off', target: 'self', when: 'self.live', why: 'It is dead already.', hold: 1.8, noise: 14, effects: [['set', 'self', 'live', false]] }],
          rules: [{ when: 'self.live', do: [['light', 'self.lampbox', { power: 2.2, color: '#ffc27a', id: 'led' }], ['sound', 'hum', 'self', { loop: true, id: 'hum' }]], else: [['light', 'self.lampbox', { power: 0, id: 'led' }], ['sound', 'none', 'self', { id: 'hum' }], ['spark', 'self', { n: 24 }], ['set', '#nest_pad', 'live', false], ['set', 'vars', 'pads', 0]] }, { on: 'break', if: 'self.live', do: [['set', 'self', 'live', false]] }, { when: 'self.case.hp < .985 && self.live', do: [['set', 'self', 'live', false]] }] },
      ],
      rules: [{ when: 'vars.pads <= 0 && !vars.done', do: [['set', 'vars', 'done', true], ['emit', 'job_nest']] }] },
    things: [{ item: 'nest_pad', at: [-2.6, 1.2] }, { item: 'nest_pad', at: [0, -1.4], yaw: .3 }, { item: 'nest_pad', at: [2.8, 1], yaw: -.2 }, { item: 'nest_box', at: [.3, 3.6], yaw: 3 }],
    men: [{ name: 'Nest', x: 4.2, z: 4.6, yaw: 2.4 }],
    ways: [{ name: 'the switch', gives: 'job_nest', do: [{ on: 'nest_box', verb: 'nest_off' }] }, { name: 'three leads', gives: 'job_nest', do: [0, 1, 2].map(n => ({ on: 'nest_pad', n, verb: 'pad_pull' })) }, { name: 'a blast at the box', gives: 'job_nest', do: [{ on: 'nest_box', boom: 2.5 }] }, { name: 'rifle rounds in the box', gives: 'job_nest', do: [{ on: 'nest_box', shoot: 'case', times: 8, energy: 3300 }] }],
  },

  // The repeater on the fire tower. Without it WARDEN hears you worse: bearings take three times as long.
  repeater: {
    rumour: { tower: 'Something new on the fire tower' }, say: 'Their ear on the ridge is gone. Finding a radio takes them three times as long now.', radio: ['WARDEN', 'Lost the east ear. Bearings will be slow.'], news: 'You silenced the ear on the fire tower',
    mod: { id: 'ridge_ear', name: 'The ear on the ridge', summary: 'A listening box on the fire tower. It tells the farm where radios are.', vars: { done: false },
      items: [{ id: 'ear_box', name: 'Listening box', desc: 'A sun panel, a battery, four short antennas', tags: ['job', 'machine', 'radio'], carry: 'no', anchored: true, state: { live: true }, parts: [
        { id: 'leg', shape: 'pipe', from: [0, .85, 0], to: [.55, 0, 0], d: .035, mat: 'aluminium', row: { n: 3, round: true } }, { id: 'case', shape: 'panel', size: [.46, .4, .26], at: [0, 1, 0], fill: .2, mat: 'plastic', color: drab }, { id: 'pole', shape: 'pipe', from: [0, 1.18, 0], to: [0, 2.9, 0], d: .032, mat: 'aluminium' }, { id: 'arm', shape: 'pipe', from: [-.42, 2.5, 0], to: [.42, 2.5, 0], d: .022, mat: 'aluminium' },
        { id: 'ear', shape: 'cylinder', from: [-.4, 2.5, 0], to: [-.4, 3.1, 0], d: .014, mat: 'steel', row: { n: 2, step: [.8, 0, 0] } }, { id: 'sun', shape: 'panel', size: [.74, .02, .5], at: [0, 1.72, .24], rot: [38, 0, 0], mat: 'glass', color: '#17212e' }, { id: 'brace', shape: 'box', size: [.05, .05, .26], at: [0, 1.7, .11], mat: 'aluminium' }, { id: 'lampbox', shape: 'box', size: [.04, .04, .04], at: [.17, 1.21, .1], mat: 'plastic', color: '#ffb0a0' } ],
        verbs: [{ id: 'ear_cut', name: 'Cut the feed', target: 'self', when: 'self.live', why: 'It is dead already.', hold: 3, noise: 5, effects: [['set', 'self', 'live', false]] }],
        rules: [{ when: 'self.live', do: [['light', 'self.lampbox', { power: .8, color: '#ff5a3c', id: 'led' }]], else: [['light', 'self.lampbox', { power: 0, id: 'led' }], ['spark', 'self', { n: 10 }], ...once('job_repeater')] }, { on: 'break', if: 'self.live', do: [['set', 'self', 'live', false]] }, { when: 'self.case.hp < .93 && self.live', do: [['set', 'self', 'live', false]] }, { when: 'self.pole.slope < 50', do: [['set', 'self', 'live', false]] }] }] },
    things: [{ item: 'ear_box', at: [2.6, 3.4] }], men: [],
    ways: [{ name: 'by hand', gives: 'job_repeater', do: [{ on: 'ear_box', verb: 'ear_cut' }] }, { name: 'a blast', gives: 'job_repeater', do: [{ on: 'ear_box', boom: 1 }] }, { name: 'a rifle', gives: 'job_repeater', do: [{ on: 'ear_box', shoot: 'case', times: 5 }] }],
  },

  // A lone lookout with a radio. Ten minutes of plain orders, and where they think you are, drawn on your map.
  radio: {
    rumour: { splitrock: 'A man alone at Split Rock', hairpin: 'A man alone at the hairpin' }, say: 'His radio. You hear their orders now, and where they think you are goes on your map.', news: 'You listened to them on their own radio',
    mod: { id: 'lookout_radio', name: 'The lookout and his radio', summary: 'A lookout sits alone with a thermos and a radio. The radio is worth more than he is.', vars: { done: false },
      items: [
        { id: 'patrol_radio', name: 'Patrol radio', desc: 'It only listens now', tags: ['job', 'radio'], carry: 'hand', state: { mine: false }, parts: [{ id: 'case', shape: 'panel', size: [.062, .13, .036], at: [0, .065, 0], fill: .6, mat: 'plastic', color: '#1d1f1e' }, { id: 'stub', shape: 'cylinder', from: [.018, .13, 0], to: [.018, .215, 0], d: .013, mat: 'rubber' }, { id: 'knob', shape: 'cylinder', from: [-.014, .13, 0], to: [-.014, .145, 0], d: .014, mat: 'plastic', color: '#c9521d' }],
          verbs: [{ id: 'radio_take', name: 'Take his radio', target: 'self', when: '!self.mine', why: 'You have it.', hold: .8, effects: [['set', 'self', 'mine', true], ...once('job_radio'), ['remove', 'self']] }] },
        { id: 'camp_stool', name: 'Folding stool', tags: ['furniture', 'job'], carry: 'hand', parts: [{ id: 'seat', shape: 'cloth', size: [.36, .015, .32], at: [0, .42, 0], mat: 'canvas', color: '#4b5238' }, { id: 'rail', shape: 'pipe', from: [-.18, .412, -.16], to: [-.18, .412, .16], d: .02, mat: 'aluminium', row: { n: 2, step: [.36, 0, 0] } }, { id: 'lega', shape: 'pipe', from: [-.18, .41, -.14], to: [.18, .01, -.14], d: .02, mat: 'aluminium', row: { n: 2, step: [0, 0, .28] } }, { id: 'legb', shape: 'pipe', from: [.18, .41, -.115], to: [-.18, .01, -.115], d: .02, mat: 'aluminium', row: { n: 2, step: [0, 0, .23] } }] },
        { id: 'thermos', name: 'Thermos', desc: 'Still warm', tags: ['job', 'warm', 'fluid'], carry: 'hand', state: { full: true }, parts: [{ id: 'flask', shape: 'cylinder', from: [0, 0, 0], to: [0, .24, 0], d: .085, fill: .35, mat: 'steel', color: '#2f4a3a' }, { id: 'cup', shape: 'cylinder', from: [0, .24, 0], to: [0, .3, 0], d: .08, fill: .3, mat: 'steel' }], verbs: [{ id: 'thermos_drink', name: 'Drink his coffee', target: 'self', when: 'self.full', why: 'Empty.', hold: 2.5, effects: [['set', 'self', 'full', false], ['warm', 'player', .4], ['dose', 'player', 'alert', .4, 240], ['tell', 'Hot, black, too much sugar.']] }] },
      ] },
    things: [{ item: 'camp_stool', at: [.9, .3], yaw: .4 }, { item: 'thermos', at: [1.35, .1] }], men: [{ name: 'Lookout', x: 0, z: 0, yaw: Math.PI, alone: true, radio: true }],
    ways: [{ name: 'taking it', gives: 'job_radio', do: [{ make: 'patrol_radio', on: 'patrol_radio', verb: 'radio_take' }] }],
  },

  // An old man's locker in the hunting camp. Nobody is there.
  stash: {
    rumour: { camp: 'Old hunting camp, still stocked?' }, say: 'A blanket, straps, dressings, cord, a good hatchet. He would not mind.', news: 'You used the old camp',
    mod: { id: 'camp_stash', name: 'The locker in the camp', summary: 'An old foot locker under the bunk: a blanket, dressings, cord, tools, mud paint.', vars: { done: false },
      items: [{ id: 'foot_locker', name: 'Foot locker', desc: 'Stencilled: K. LESSARD', tags: ['job', 'furniture'], carry: 'drag', state: { full: true }, parts: [
        { id: 'floor', shape: 'plank', size: [.84, .018, .42], at: [0, .02, 0], mat: 'plywood' }, { id: 'front', shape: 'plank', size: [.84, .34, .018], at: [0, .19, .21], mat: 'plywood', color: drab }, { id: 'rear', shape: 'plank', size: [.84, .34, .018], at: [0, .19, -.21], mat: 'plywood', color: drab }, { id: 'left', shape: 'plank', size: [.018, .34, .4], at: [-.42, .19, 0], mat: 'plywood', color: drab }, { id: 'right', shape: 'plank', size: [.018, .34, .4], at: [.42, .19, 0], mat: 'plywood', color: drab },
        { id: 'lid', shape: 'plank', size: [.87, .03, .45], at: [0, .377, 0], mat: 'plywood', color: drab, label: 'K. LESSARD' }, { id: 'hasp', shape: 'box', size: [.07, .08, .015], at: [0, .33, .227], mat: 'steel', rust: .7 }, { id: 'corner', shape: 'box', size: [.04, .05, .04], at: [-.41, .03, .2], mat: 'steel', rust: .6, row: { n: 2, step: [.82, 0, 0] } } ],
        verbs: [{ id: 'stash_open', name: 'Search the locker', target: 'self', when: 'self.full', why: 'You have been through it.', hold: 2, noise: 4, effects: [['set', 'self', 'full', false], ['spawn', 'blanket', { at: '=at(self, .8, .3, 0)' }], ['spawn', 'hatchet', { at: '=at(self, .75, .3, .4)' }], ['spawn', 'cord', { at: '=at(self, .8, .25, -.4)' }], ['spawn', 'bandage', { at: '=at(self, .6, .25, -.2)' }], ['spawn', 'tourniquet', { at: '=at(self, .6, .25, .2)' }], ...once('job_stash')] }] }] },
    things: [{ item: 'foot_locker', at: [0, 0], yaw: .1 }], men: [],
    ways: [{ name: 'searching', gives: 'job_stash', do: [{ on: 'foot_locker', verb: 'stash_open' }] }],
  },

  // Two men and a pickup with what the farm shoots. Take two charges, or let it go up and watch who runs.
  truck: {
    rumour: { narrows: 'A truck that does not move, at the Narrows', roadend: 'A truck that does not move, at the road end' }, say: 'Two charges, and nobody has missed them yet.', news: 'You robbed their ammunition truck',
    mod: { id: 'ammo_truck', name: 'The ammunition', summary: 'Four sealed red boxes under a tarp. Taking two is quiet. Lighting them is not.', vars: { done: false, blown: false },
      items: [{ id: 'red_box', name: 'Sealed red box', desc: 'Do not shoot at it. Or do', tags: ['job', 'charge', 'explosive'], carry: 'two', state: { live: true }, parts: [{ id: 'case', shape: 'crate', size: [.46, .26, .32], at: [0, .13, 0], mat: 'charge', kg: 19, color: '#8d2b1a', label: 'KEEP DRY' }, { id: 'grip', shape: 'handle', size: [.03, .05, .16], at: [-.245, .17, 0], mat: 'rope', row: { n: 2, step: [.49, 0, 0] } }],
        verbs: [{ id: 'box_rob', name: 'Take two charges', target: 'self', when: '!vars.done', why: 'You cannot carry more of that.', hold: 3, noise: 6, effects: once('job_truck') }],
        rules: [{ on: 'break', if: 'self.live', do: boom }, { when: 'self.case.hp < .99992 && self.live', do: boom }, { on: 'ignite', do: [['timer', 'cook', 6]] }, { on: 'timer(cook)', if: 'self.live', do: boom }] }] },
    things: [{ item: 'red_box', at: [2.3, -.4], yaw: .1 }, { item: 'red_box', at: [2.32, .1], yaw: -.05 }, { item: 'red_box', at: [2.9, -.3], yaw: .2 }], car: { x: 0, z: 0, yaw: 0 }, men: [{ name: 'Load-One', x: 1.2, z: 2.6, yaw: .5 }, { name: 'Load-Two', x: -2.4, z: 3.4, yaw: -1.2 }],
    ways: [{ name: 'two charges', gives: 'job_truck', do: [{ on: 'red_box', verb: 'box_rob' }] }, { name: 'a blast', gives: 'job_truck_blown', do: [{ on: 'red_box', boom: 1.5 }] }, { name: 'a rifle', gives: 'job_truck_blown', do: [{ on: 'red_box', shoot: 'case', times: 8, energy: 3300 }] }],
  },

  // A pair with a long glass. While they lie there the whole slope is watched.
  spotters: {
    rumour: { shelf: 'Glint up on the Shelf', burying: 'Glint at the old burying ground' }, say: 'That slope is blind now. Their glass is yours.', news: 'You took out their spotters',
    mod: { id: 'spotter_nest', name: 'The spotters', summary: 'Two men, a long glass on three legs and a net over it.', vars: { done: false },
      items: [
        { id: 'long_glass', name: 'Spotting glass', desc: 'You can read a plate at the farm with it', tags: ['job', 'glasses'], carry: 'hand', state: { out: true }, parts: [{ id: 'leg', shape: 'pipe', from: [0, .3, 0], to: [.26, 0, 0], d: .018, mat: 'aluminium', row: { n: 3, round: true } }, { id: 'head', shape: 'box', size: [.05, .07, .06], at: [0, .32, 0], mat: 'aluminium' }, { id: 'tube', shape: 'cylinder', from: [0, .4, .16], to: [0, .42, -.2], d: .075, fill: .4, mat: 'aluminium', color: '#2c3029' }, { id: 'eye', shape: 'cylinder', from: [0, .4, .16], to: [0, .44, .24], d: .045, fill: .5, mat: 'rubber' }] },
        { id: 'net_roof', name: 'Net on sticks', tags: ['job', 'furniture'], carry: 'no', anchored: true, parts: [{ id: 'pole', shape: 'stick', from: [-1.1, -.2, -.8], to: [-1.1, .95, -.8], d: .03, mat: 'greenwood', row: { n: 2, step: [2.2, 0, 0] } }, { id: 'poleb', shape: 'stick', from: [-1.1, -.2, .9], to: [-1.1, .7, .9], d: .03, mat: 'greenwood', row: { n: 2, step: [2.2, 0, 0] } }, { id: 'net', shape: 'cloth', from: [0, .95, -.86], to: [0, .7, .96], w: 2.4, t: .02, mat: 'burlap', color: '#5c5b3a' }] },
      ] },
    things: [{ item: 'net_roof', at: [0, 0] }, { item: 'long_glass', at: [.2, -1.25] }], men: [{ name: 'Eyes-One', x: -.5, z: .1, far: true }, { name: 'Eyes-Two', x: .6, z: .5, far: true }], both: true, ways: [],
  },

  // A neighbour tied to his own chair, and two who watch him (mission/local.js has the man himself).
  local: {
    rumour: { sugarhouse: 'Smoke at the sugarhouse. Too early for sap' }, say: 'Whatever he has seen is on your map now.', news: 'You cut Ken Lessard loose',
    mod: { id: 'sugar_guest', name: 'The man in the sugarhouse', summary: 'A kitchen chair, tape, and a cold cup of tea.', vars: { done: false },
      items: [{ id: 'kitchen_chair', name: 'Kitchen chair', desc: 'Painted green, three times', tags: ['job', 'furniture'], carry: 'hand', parts: [{ id: 'seat', shape: 'plank', size: [.42, .025, .4], at: [0, .43, 0], mat: 'wood', color: '#3f5a45' }, { id: 'leg', shape: 'stick', from: [-.18, 0, -.17], to: [-.17, .42, -.16], d: .032, mat: 'wood', color: '#3f5a45', row: { n: 2, step: [.35, 0, 0] } }, { id: 'post', shape: 'stick', from: [-.18, 0, .17], to: [-.18, .92, .2], d: .032, mat: 'wood', color: '#3f5a45', row: { n: 2, step: [.36, 0, 0] } }, { id: 'back', shape: 'plank', size: [.38, .09, .018], at: [0, .86, .195], mat: 'wood', color: '#3f5a45' }, { id: 'back2', shape: 'plank', size: [.38, .07, .018], at: [0, .68, .188], mat: 'wood', color: '#3f5a45' }] }] },
    things: [{ item: 'kitchen_chair', at: [0, 0], yaw: 2.6 }], men: [{ name: 'Sitter-One', x: 1.9, z: 1.5, yaw: 2.2 }, { name: 'Sitter-Two', x: -3.6, z: 4.6, yaw: -.6 }], ways: [],
  },
};
// Whose verbs these are: the hands of the mission offer them as long as nobody else does.
export const MINE = new Set(['farm_answers', POLE.id, TRAILCAM.id, ...Object.values(WOODS).map(w => w.mod.id)]);
export const READY = ['nest', 'radio', 'stash', 'repeater', 'truck', 'spotters', 'local'];

// Signals of the matter world that somebody outside it wants to know. f(name, data)
export function ears(M, f) { const R = M?.rules; if (!R?.signal || R.eared) return; const was = R.signal; R.signal = (n, o) => { try { f(n, o); } catch (e) { console.error('jobs', e); } return was(n, o); }; R.eared = true; }

export function createJobs(ctx, M) {
  const J = { list: [], air: -1, slowFix: 1, tap: 0, things: [] }, ev = ctx.events, D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), P = () => ctx.player, B = () => ctx.brain; let heard = false, tick = 0;
  const find = id => J.list.find(j => j.id === id); J.done = id => !!find(id)?.done; J.known = () => J.list.filter(j => j.known);
  // places.js builds these better: then only the rules of the job are ours (mission/spots.js)
  const theirs = id => { const k = { pole: 'fuse', nest: 'nest', repeater: 'repeater', stash: 'stash', local: 'local' }[id]; return !!k && !!ctx.places?.spots?.[k]?.[0]; }; J.finish = (id, how) => finish(id, how); const guest = J.guest = createLocal(ctx, M, J);
  const ground = (x, z) => ctx.terrain.height(x, z), near = j => D(j, P().pos);
  // ---- what each one changes
  const gives = {
    nest() { J.air = 240; }, repeater() { J.slowFix = 3; if (B()) B().slowFix = 3; }, radio() { J.tap = 600; if (ctx.hud) ctx.hud.receiver = true; },
    stash() { ctx.kit?.give?.('mud', 1); P().pockets?.add?.('mud', 1); }, truck() { for (let i = 0; i < 2; i++) ctx.kit?.give?.('c4', 1) ?? P().pockets?.add?.('c4', 1); M.extra = (M.extra || 0) + 2; }, spotters() {},
  };
  function finish(id, how = '') {
    const j = find(id); if (!j || j.done) return; j.done = true; j.known = true; j.t = M.time; j.how = how; const W = WOODS[id]; if (!how) gives[id]?.(); if (how === 'blown') { B()?.raise?.(2, { x: j.x, z: j.z }); if (B()?.state) B().state.alert = Math.max(B().state.alert || 0, 2); draw(j, 3, 150); ctx.hud?.note?.('That will bring some of them out of the farm.', 4); } else ctx.hud?.note?.(W.say, 6);
    if (W.radio && !how) M.after?.(5, () => ev.emit('radio', { who: W.radio[0], text: W.radio[1] })); ev.emit('job', { id, done: true, how, x: j.x, z: j.z }); M.story?.add?.('job', how === 'blown' ? 'Their ammunition went up' : W.news, j, { big: true }); M.checkpoint?.();
  }
  // Men leave the farm for a while to look.
  function draw(j, n, secs) { const men = (B()?.units || []).filter(u => u.alive && u.K.person && !u.inside && u.kind === 'guard' && !u.job_ && !u.gone).sort((a, b) => D(a, j) - D(b, j)).slice(0, n); for (const [i, u] of men.entries()) M.crew?.send(u, { x: j.x + 3 + i * 2, z: j.z + 4 }, dt => (u.lookedFor = (u.lookedFor || 0) + dt) > secs, null, { secs, name: 'look' }); }
  J.draw = draw;
  function hear(name, o) {
    if (M.phase !== 'play' || M.loading) return; const by = 'you'; if (name === 'pole_fuse') M.layers.cut('line', by, true); else if (name === 'pole_splice') M.layers.cut('fibre', by, true); else if (name === 'pole_down') { M.layers.cut('line', by, true); M.layers.cut('fibre', by, true); } else if (name === 'trail_cam') { const u = B().units.find(u => u.id === J.cams[o?.value]); if (u?.alive) { u.alive = false; u.on = false; ev.emit('cam:dead', { x: u.x, z: u.z, trail: true }); } } else if (name === 'job_truck_blown') finish('truck', 'blown'); else if (/^gravel_/.test(name)) M.answers?.hear(name, o); else if (/^job_/.test(name)) finish(name.slice(4)); void o; }
  const rot = (j, x, z) => { const s = Math.sin(j.yaw || 0), c = Math.cos(j.yaw || 0); return { x: j.x + x * c + z * s, z: j.z - x * s + z * c }; };
  function put(mod, j, things) { const T = ctx.matter; if (!T?.mods) return []; const r = T.mods.install(mod, { run: false, snapshot: false }); if (!r.ok) { console.error('job', mod.id, r.errors?.slice(0, 3)); return []; } return things.map(q => { const p = rot(j, q.at[0], q.at[1]); return T.spawn(q.item, { x: p.x, z: p.z, y: j.y === undefined ? undefined : j.y + (q.at[2] || 0), yaw: (j.yaw || 0) + (q.yaw || 0) }); }).filter(Boolean); }
  // The two ways a job may stand: places.js knows a better spot than the plan (a floor, a flat piece of ground).
  const HERE = { splitrock: 'split', sugarhouse: 'sugar' }, KIND = { truck: 'ammoTruck', spotters: 'spotter', local: 'local', radio: 'lookout', stash: 'stash', nest: 'nest', repeater: 'repeater' }, inPlace = (j, k) => (ctx.places?.spots?.[k] || []).filter(s => s.place === (HERE[j.place] || j.place));
  const spot = j => { const s = inPlace(j, KIND[j.id])[0], p = ctx.places?.get?.(HERE[j.place] || j.place); if (s) { j.x = s.x; j.z = s.z; j.y = s.y; j.yaw = s.yaw || 0; } else if (p) { j.x = p.x; j.z = p.z; } j.posts = [...inPlace(j, 'guards'), ...inPlace(j, 'guard2')].map(q => ({ x: q.x, z: q.z, y: q.y, yaw: q.yaw })); if (j.id === 'stash' && !s) j.yaw = 0; };
  J.reset = () => { guest.reset(); J.list = []; J.air = -1; J.slowFix = 1; J.tap = 0; J.things = []; J.cams = []; if (B()) B().slowFix = 1; if (ctx.hud) ctx.hud.receiver = undefined; M.extra = 0; const T = ctx.matter; if (T?.mods) for (const m of [POLE, TRAILCAM, ...Object.values(WOODS).map(w => w.mod)]) if (T.mods.get?.(m.id) || T.mods.list?.().some?.(x => x.id === m.id)) T.mods.remove(m.id, { things: true, quiet: true }); };
  // rolled: [{id, place, x, z}] of mission/seed.js. Things first, then men (person(u) gives a man his body).
  J.start = (rolled, { person, things = true } = {}) => {
    J.reset(); if (!heard && ctx.matter) { heard = true; ears(ctx.matter, hear); /* their own machines hum all night: the men beside the power box took that for you, from the first second on */ { const X = ctx.matter, f = X.noise; if (f) X.noise = (x, y, z, loud, kind, by) => { if (by?.isThing && (by.farm || by.tags?.has('job')) && /^(hum|buzz|fan|motor|engine)$/.test(kind)) return; f(x, y, z, loud, kind, by); }; } ctx.matter.listen?.('break', () => 0); } const p = M.layers.spots.pole; if (things && !theirs('pole')) J.pole = put(POLE, { x: p.x, z: p.z, yaw: p.yaw || 0 }, [{ item: 'fuse_pole', at: [0, 0] }])[0];
    (M.day?.cams || []).forEach((c, i) => { const y = ground(c.x, c.z), u = B().addUnit({ id: 'trail' + i, name: c.id, kind: 'trailcam', x: c.x, z: c.z, y: y + 1, yaw: c.yaw, sweep: .02 }); if (u.K.range > 25 || !u.K.fixed) { const K = B().units.find(q => q.kind === 'camera')?.K || u.K; u.kind = 'camera'; u.K = { ...K, range: 22, fov: .39 }; u.hp = u.maxHp = 8; } u.trail_ = true; u.y = y + 1.9; /* above the thing itself: MATTER puts a body round every unit, and that would stand in front of it */ J.cams.push(u.id); });
    if (things && ctx.matter?.mods?.install(TRAILCAM, { run: false, snapshot: false }).ok) (M.day?.cams || []).forEach((c, i) => { const t = ctx.matter.spawn('trail_cam', { x: c.x, z: c.z, yaw: c.yaw, state: { n: i } }); if (t) J.things.push(t); });
    for (const r of rolled) { const W = WOODS[r.id]; if (!W) continue; const j = { ...r, rumour: W.rumour[r.place] || Object.values(W.rumour)[0], known: true, done: false, men: [], r: 100 }; spot(j); const g = drums(`${M.seed}:${r.id}`); j.cx = r.x + g[0] * 55; j.cz = r.z + g[1] * 55; J.list.push(j); if (things && !theirs(r.id)) J.things.push(...put(W.mod, j, W.things || []));
      if (!M.loading) for (const [i, m] of (W.men || []).entries()) { const q = j.posts?.[i] || rot(j, m.x, m.z), look = m.far ? Math.atan2(-(ctx.site.plan.x - q.x), -(ctx.site.plan.z - q.z)) : m.yaw ?? 0, u = B().addUnit({ kind: 'guard', name: m.name, x: q.x, z: q.z, yaw: look, post: { x: q.x, z: q.z, yaw: look } }); u.woods = r.id; if (m.far) { u.sight = 1.7; u.spotter = true; } u.alone = !!m.alone; j.men.push(u.id); person?.(u); }
      if (r.id === 'local') guest.start(j);
      if (W.car && !M.loading) { const v = M.spareTruck?.(); if (v) { const q = rot(j, W.car.x, W.car.z); v.place(q.x, q.z, (j.yaw || 0) + W.car.yaw); v.root.visible = true; j.car = ctx.vehicles.list.indexOf(v); } } delete j.posts; }
  };
  // The lone lookout's radio: from him, by hand. Without the matter world, or when PLAYER searches him, it comes along.
  ev.on('search', e => { if (e.unit?.woods === 'radio') finish('radio'); });
  J.offers = () => { const g = guest.offers(); if (g) return g; const j = find('radio'); if (!j || j.done) return null; const u = B()?.units.find(u => j.men.includes(u.id)); return u && (!u.alive || u.asleep || u.tied) && D(u, P().pos) < 1.9 ? { id: 'radio', name: 'Take his radio', at: u, hold: .8, rank: 8, pose: 'pickup', run() { finish('radio'); ctx.audio?.play?.('cloth_1'); } } : null; };
  J.update = dt => {
    guest.update(dt);
    if (J.tap > 0 && (J.tap -= dt) <= 0) { if (ctx.hud) ctx.hud.receiver = undefined; ctx.hud?.note?.('They have changed the codes. The radio only hisses now.', 4); }
    if (J.air > 0 && (J.air -= dt) <= 0) { let n = 0; for (const u of B().units) if (u.alive && u.kind === 'hunter') { n++; ctx.drones?.ground ? ctx.drones.ground(u.id) : B().kill(u, { x: 0, y: -1, z: 0 }); } if (n) ev.emit('radio', { who: 'WARDEN', text: 'Hunters are down. No charge left.' }); }
    if ((tick -= dt) > 0) return; tick = .5; for (const j of J.list) { const W = WOODS[j.id], men = (W.men || []).length ? B().units.filter(u => j.men.includes(u.id)) : []; if (W.both && !j.done && men.length && men.every(u => !u.alive || u.asleep)) finish(j.id); if (J.tap > 0 && j.id === 'radio' && men.some(u => u.found)) J.tap = Math.min(J.tap, 1); if (!j.near && near(j) < 60) { j.near = true; ev.emit('job:near', { id: j.id }); } }
  };
  // For the map in the van and in your hands: a loose ring and a few words, never a pin.
  J.rings = () => J.list.filter(j => j.known).map(j => ({ x: j.done ? j.x : j.cx, z: j.done ? j.z : j.cz, r: j.done || j.sure ? 34 : 100, text: j.done ? '' : j.rumour, done: j.done, toString() { return j.rumour; } }));
  J.save = () => ({ list: J.list.map(j => ({ ...j })), air: J.air, slowFix: J.slowFix, tap: J.tap, guest: guest.save() }); J.load = d => { if (!d) return; J.list = d.list.map(j => ({ ...j })); J.air = d.air; J.slowFix = d.slowFix; J.tap = d.tap; if (B()) B().slowFix = d.slowFix; if (ctx.hud) ctx.hud.receiver = J.tap > 0 ? true : undefined; if (d.guest) guest.load(d.guest); };
  return J;
}
