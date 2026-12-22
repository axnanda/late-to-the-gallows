// Healing with what is there. The body decides what a treatment is worth (ctx.body); these are the things and the ways.
const near = 'player';
export default {
  items: [
    { id: 'bandage', name: 'Field dressing', tags: ['bandage', 'soft'], carry: 'hand', state: { n: 1 }, parts: [{ id: 'roll', shape: 'cylinder', size: [.055, .1, .055], at: [0, .028, 0], rot: [0, 0, 90], mat: 'cloth', color: '#c9c2ae' }] },
    { id: 'tourniquet', name: 'Tourniquet', tags: ['tourniquet'], carry: 'hand', parts: [{ id: 'strap', shape: 'ring', size: [.13, .04, .1], at: [0, .02, 0], mat: 'cloth', color: '#1d1e20' }, { id: 'rod', shape: 'cylinder', from: [-.05, .045, 0], to: [.05, .045, 0], d: .012, mat: 'plastic' }] },
    { id: 'splint', name: 'Splint', desc: 'Two sticks and cord', tags: ['splint'], carry: 'hand', parts: [{ id: 'a', shape: 'stick', from: [-.04, .015, -.24], to: [-.04, .015, .24], d: .026, mat: 'wood', row: { n: 2, step: [.08, 0, 0] } }, { id: 'tie', shape: 'ring', size: [.125, .04, .02], at: [0, .02, -.14], mat: 'rope', row: { n: 3, step: [0, 0, .14] } }] },
    { id: 'painkiller', name: 'Painkillers', tags: ['painkiller'], carry: 'hand', state: { n: 8 }, parts: [{ id: 'tube', shape: 'can', size: [.045, .085, .045], at: [0, .043, 0], fill: .3, mat: 'plastic', color: '#c9862e' }, { id: 'cap', shape: 'cylinder', size: [.047, .018, .047], at: [0, .094, 0], mat: 'plastic', color: '#e2e0d8' }] },
    { id: 'antiseptic', name: 'Bottle of iodine', tags: ['antiseptic'], carry: 'hand', state: { n: 6 }, parts: [{ id: 'glass', shape: 'bottle', size: [.045, .11, .045], at: [0, .055, 0], mat: 'glass', color: '#4a2410' }] },
    { id: 'bark_tea', name: 'Birch-bark tea', desc: 'Bitter and hot. Takes the edge off', tags: ['fluid', 'warm', 'painkiller_weak'], carry: 'hand', parts: [{ id: 'cup', shape: 'bucket', size: [.09, .09, .09], at: [0, .045, 0], mat: 'steel' }], verbs: [{ id: 'drink_tea', name: 'Drink it', target: 'self', hold: 3, pose: 'drink', effects: [['treat', near, 'fluid', 'any'], ['warm', near, .4], ['dose', near, 'pain', .15, '20m'], ['remove', 'self']] }] },
    { id: 'stretcher', name: 'Stretcher', desc: 'Two poles and a tarp. One man can drag it', tags: ['stretcher', 'sled'], carry: 'drag', place: { on: 'ground', loose: true }, sockets: { bed: { at: [0, .2, 0], role: 'lie' } }, parts: [{ id: 'pole', shape: 'log', from: [-.3, .1, -1.15], to: [-.3, .1, 1.15], d: .055, mat: 'greenwood', row: { n: 2, step: [.6, 0, 0] } }, { id: 'cloth', shape: 'sheet', size: [.62, .02, 1.7], at: [0, .13, 0], mat: 'canvas', color: '#4d5a45' }, { id: 'cross', shape: 'stick', from: [-.32, .06, -.9], to: [.32, .06, -.9], d: .04, mat: 'wood', row: { n: 2, step: [0, 0, 1.8] } }] },
  ],
  recipes: [
    { id: 'make_splint', name: 'Splint', gives: 'splint', needs: [{ what: 'stick', n: 2 }, { what: '#cord | cloth_strip', n: 1 }], time: 25, noise: 3 }, { id: 'make_stretcher', name: 'Stretcher', gives: 'stretcher', needs: [{ what: 'tarp | blanket', n: 1 }, { what: '#cord', n: 1 }], tools: ['#cutter'], time: 120, noise: 8 },
    { id: 'make_tea', name: 'Birch-bark tea', gives: 'bark_tea', needs: [{ what: 'tinder', n: 1 }], at: '#container[it.boiled]', time: 60, noise: 2, note: 'Needs water that has boiled.' },
  ],
  verbs: [
    { id: 'use_dressing', name: 'Dress the wound', target: '#bandage', when: 'player.wounded', why: 'You are not bleeding.', hold: 5, noise: 3, pose: 'treat', effects: [['treat', near, 'bandage', 'any'], ['take', near, 'target', 1], { if: "!is(target, 'held')", do: [['remove', 'target']] }] },
    { id: 'use_splint', name: 'Splint it', target: 'splint', when: 'player.wounded', why: 'Nothing is broken.', hold: 8, noise: 5, pose: 'treat', effects: [['treat', near, 'splint', 'any'], ['remove', 'target']] },
    { id: 'use_pills', name: 'Take one', target: 'painkiller', when: 'target.n > 0', why: 'It is empty.', hold: 1.2, effects: [['add', 'target', 'n', -1], ['treat', near, 'painkiller', 'any']] },
    { id: 'use_iodine', name: 'Clean the wound', target: 'antiseptic', when: 'player.wounded && target.n > 0', why: 'You are not hurt.', hold: 3, effects: [['add', 'target', 'n', -1], ['treat', near, 'antiseptic', 'any'], ['dose', near, 'pain', -.1, 20]] },
  ],
};
