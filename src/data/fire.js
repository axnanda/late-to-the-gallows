// Fire and what one does with it: camp fire, torch, candle, smoke, hot stones, cooking, drying.
export default {
  items: [
    { id: 'campfire', name: 'Camp fire', desc: 'Sticks over tinder, on ground scraped bare', tags: ['campfire', 'hearth'], carry: 'no', place: { on: 'ground', loose: true },
      parts: [{ id: 'nest', shape: 'chunk', size: [.17, .07, .17], at: [0, .035, 0], mat: 'leaf', color: '#a98a5c', tags: ['tinder'] }, { id: 'bark', shape: 'sheet', size: [.12, .014, .15], at: [0, .075, 0], rot: [6, 30, 4], mat: 'paper', color: '#cdb893', tags: ['tinder'] },
        { id: 'leanA', shape: 'stick', from: [.22, .012, 0], to: [-.035, .36, .01], d: .026, mat: 'wood' }, { id: 'leanB', shape: 'stick', from: [.11, .012, .19], to: [-.03, .37, -.03], d: .03, mat: 'wood' }, { id: 'leanC', shape: 'stick', from: [-.11, .012, .19], to: [.02, .36, -.04], d: .024, mat: 'wood' }, { id: 'leanD', shape: 'stick', from: [-.22, .012, 0], to: [.035, .36, .0], d: .03, mat: 'wood' }, { id: 'leanE', shape: 'stick', from: [-.11, .012, -.19], to: [.03, .35, .035], d: .027, mat: 'wood' }, { id: 'leanF', shape: 'stick', from: [.11, .012, -.19], to: [-.02, .37, .035], d: .028, mat: 'wood' },
        { id: 'splitA', shape: 'wedge', size: [.09, .09, .4], at: [.15, .045, -.02], rot: [0, 12, 0], mat: 'wood' }, { id: 'splitB', shape: 'wedge', size: [.1, .08, .38], at: [-.16, .04, .03], rot: [0, -16, 0], mat: 'wood' }] },
    { id: 'fire_ring', name: 'Fire ring', desc: 'A ring of stones: hidden light, and the wind stays out', tags: ['hearth'], carry: 'no', place: { on: 'ground', loose: true }, parts: [{ id: 'stone', shape: 'rock', size: [.16, .14, .24], at: [.35, .06, 0], mat: 'stone', row: { n: 10, round: true } }] },
    { id: 'torch', name: 'Torch', desc: 'Burns ten minutes, seen for a mile', tags: ['flammable'], carry: 'hand', pose: 'upright', parts: [{ id: 'staff', shape: 'stick', from: [0, 0, 0], to: [0, .62, 0], d: .034, mat: 'wood' }, { id: 'head', shape: 'cylinder', from: [0, .56, 0], to: [0, .72, 0], d: .075, mat: 'cloth', color: '#6d5636', tags: ['tinder'] }], rules: [{ on: 'ignite', once: true, do: [['tell', 'It lights your way, and you.']] }] },
    { id: 'candle', name: 'Candle', tags: ['warm', 'firestarter'], carry: 'hand', state: { on: false, lasts: 1 }, parts: [{ id: 'wax', shape: 'cylinder', size: [.035, .11, .035], at: [0, .055, 0], mat: 'plastic', color: '#d9cfae' }, { id: 'wick', shape: 'cylinder', size: [.004, .014, .004], at: [0, .117, 0], mat: 'rope', color: '#1b1612' }], verbs: [{ id: 'candle_on', name: 'Light it or blow it out', target: 'self', effects: [['set', 'self', 'on', '=!self.on']] }], rules: [{ when: 'self.on && self.lasts > 0', do: [['light', 'self.wick', { power: .25, color: '#ffb066', flicker: .2, id: 'flame' }]], else: [['light', 'self.wick', { power: 0, id: 'flame' }]] }, { every: '1m', if: 'self.on', do: [['add', 'self', 'lasts', -.004, { min: 0 }], ['heat', 'host', .2]] }] },
    { id: 'smoke_pot', name: 'Smoke pot', desc: 'A can of green stuff on embers. Ten minutes of grey', tags: ['smokes'], carry: 'hand', state: { on: false, left: 1 }, parts: [{ id: 'can', shape: 'bucket', size: [.18, .2, .18], at: [0, .1, 0], mat: 'sheetmetal', rust: .4 }, { id: 'stuffing', shape: 'chunk', size: [.15, .1, .15], at: [0, .17, 0], mat: 'leaf', color: '#5d6a35' }], verbs: [{ id: 'smoke_on', name: 'Light it', target: 'self', when: '!self.on && self.left > 0', why: 'It is spent.', tool: '#firestarter | burning', hold: 2, effects: [['set', 'self', 'on', true]] }], rules: [{ every: 1.5, if: 'self.on && self.left > 0', do: [['smoke', 'self.stuffing', { r: 1.7, for: 16, color: '#b9bab4' }], ['add', 'self', 'left', -.01]] }] },
    { id: 'warm_stone', name: 'Stone from the fire', desc: 'In a sock, inside your coat', tags: ['warm', 'rock'], carry: 'hand', parts: [{ id: 'a', shape: 'rock', size: [.15, .1, .13], at: [0, .05, 0], mat: 'stone' }], rules: [{ every: 5, if: 'host && self.temp > 34', do: [['warm', 'host', .02]] }] },
    { id: 'raw_meat', name: 'Raw meat', tags: ['food', 'raw'], carry: 'hand', parts: [{ id: 'cut', shape: 'chunk', size: [.17, .05, .12], at: [0, .025, 0], mat: 'raw_meat' }] },
    { id: 'cooked_meat', name: 'Cooked meat', tags: ['food', 'cooked'], carry: 'hand', parts: [{ id: 'cut', shape: 'chunk', size: [.15, .045, .1], at: [0, .023, 0], mat: 'cooked_meat' }] },
    { id: 'beans', name: 'Can of beans', tags: ['food', 'cooked'], carry: 'hand', parts: [{ id: 'can', shape: 'can', size: [.075, .11, .075], at: [0, .055, 0], kg: .45, mat: 'sheetmetal', color: '#7a2f22' }] },
    { id: 'spit', name: 'Roasting spit', tags: ['campfire_gear'], carry: 'no', place: { on: 'ground' }, sockets: { hook: { at: [0, .56, 0], holds: '#food' } }, parts: [{ id: 'fork', shape: 'stick', from: [-.55, -.12, 0], to: [-.55, .62, 0], d: .035, mat: 'greenwood', row: { n: 2, step: [1.1, 0, 0] } }, { id: 'bar', shape: 'stick', from: [-.68, .64, 0], to: [.68, .64, 0], d: .026, mat: 'greenwood' }] },
  ],
  materials: [{ id: 'raw_meat', like: 'flesh', tags: ['food', 'raw'], name: 'raw meat' }, { id: 'cooked_meat', like: 'flesh', tags: ['food', 'cooked'], name: 'cooked meat', color: '#5e3820' }],
  recipes: [
    { id: 'make_campfire', name: 'Camp fire', gives: 'campfire', needs: [{ what: '#tinder', n: 1 }], time: 40, noise: 8, note: 'Tinder, then sticks. Somebody will smell it.' },
    { id: 'make_ring', name: 'Fire ring', gives: 'fire_ring', time: 60, noise: 18, note: 'Stones keep the light low.' },
    { id: 'make_torch', name: 'Torch', gives: 'torch', needs: [{ what: 'cloth_strip', n: 2 }], time: 12, noise: 2 },
    { id: 'make_smoke', name: 'Smoke pot', gives: 'smoke_pot', needs: [{ what: 'bucket | pot | #can', n: 1 }], time: 20, noise: 6 },
    { id: 'make_spit', name: 'Roasting spit', gives: 'spit', tools: ['#cutter'], time: 25, noise: 8 },
  ],
  verbs: [
    { id: 'feed_fire', name: 'Put wood on', target: 'burning & (campfire | #fuelwood | stick)', tool: '(stick | firewood | board | pole) & !burning', hold: .6, noise: 6, effects: [['move', 'tool', '=at(target, 0, .3)']] },
    { id: 'stamp_out', name: 'Stamp it out', target: 'burning[it.kg < 12] & kind:thing', hold: 3, noise: 14, effects: [['douse', 'target', 6], { if: 'chance(.25)', do: [['wound', 'player', 'legR', 'burn', .06]] }] },
    { id: 'scatter', name: 'Kick it apart', target: 'campfire', hold: .4, noise: 20, effects: [['push', 'target', 'player', { speed: -2.5 }], ['break', 'target']] },
    { id: 'eat', name: 'Eat', target: '#food & !raw_meat', hold: 4, noise: 3, pose: 'eat', effects: [['feed', 'player', '=min(.6, target.kg)'], ['remove', 'target']] },
    { id: 'warm_hands', name: 'Warm your hands', target: 'burning', hold: 6, pose: 'warm', during: [['warm', 'player', .02]], effects: [['stat', 'player', { sway: '*0.8', reload: '*0.9' }, { for: '10m' }]] },
  ],
  rules: [
    { of: 'mat:raw_meat', when: 'self.temp > 70', for: '6m', do: [['become', 'self', 'cooked_meat'], ['tell', 'Done through.']] },
    { of: 'rock', when: 'self.temp > 60', for: '4m', do: [['become', 'self', 'warm_stone']] },
  ],
};
