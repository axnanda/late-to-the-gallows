// What WARDEN has learned about you over the evenings, and what it does about it. One small object, kept in the browser.
//   D = createDossier(store)   D.use('long')  count something you did tonight    D.close({fibre, seen, gain}) the run is over: writes, returns what is new
//   D.close(o, true) only says what it would write (the player may still go back)
//   D.fx  everything it changes this evening, plain values: read it, never write it     D.sheet() lines to pin in the van     D.burn()
// A habit used: +30. Not used: -30, not below 0. Level 1 at 30, 2 at 90, 3 at 150. Never more than two habits above level 1.
export const HABITS = {
  long:   { need: 3, did: 'He shoots from far off.',            answer: ['Hang screens on the yard side.', 'Helmets for four men.', 'A spotter pair stays on the slope, always.'], opens: 'A man in a helmet hears less.' },
  close:  { need: 3, did: 'He comes close, and he is quiet.',   answer: ['Walk in pairs after dark.', 'Everybody checks in, every minute.', 'Pairs. Day and night.'], opens: 'Men in pairs watch fewer places.' },
  radio:  { need: 2, did: 'He carries things that transmit.',   answer: ['A guard at the repeater in the fire tower.', 'A fourth hunter.', 'A drone on a fibre thread. Nothing to jam.'], opens: 'A thread leads back to whoever holds it.' },
  heat:   { need: 1, did: 'He knows how to be cold.',           answer: ['The four-legged one walks the woods.', 'The big bird flies at sixty metres.', 'A second scout.'], opens: 'A low bird is an easy shot.' },
  wheels: { need: 1, did: 'He comes on wheels.',                answer: ['Chain the gate.', 'Park the truck across the road.', 'Mines on the farm road.'], opens: 'The woods are emptier for it.' },
  night:  { need: 1, did: 'He waits for the dark.',             answer: ['Four more lamps.', 'Night tubes for four men.', 'Star shells at the ready.'], opens: 'A lamp shows you the man who carries it.' },
  orange: { need: 1, did: 'He dresses up as a hunter.',         answer: ['The officer stands at the gate.', 'Ask for papers at sixty metres.', 'Orange is hostile.'], opens: 'Then the officer is not at the server.' },
  dark:   { need: 1, did: 'He turns off the lights.',           answer: ['A man at the generator.', 'A second generator.', 'Batteries. One minute.'], opens: 'One man fewer elsewhere, and more noise.' },
};
export const LEVELS = [30, 90, 150], KEY = 'dossier';
const lvl = s => s >= LEVELS[2] ? 3 : s >= LEVELS[1] ? 2 : s >= LEVELS[0] ? 1 : 0, IDS = Object.keys(HABITS);
export function createDossier(store) {
  const blank = () => ({ v: 1, runs: 0, score: {}, plate: false, last: [], seen: '' }), D = { data: blank(), tonight: {}, fx: {}, news: [] };
  // Level of a habit. The two strongest may go above 1, the rest hold there.
  D.level = id => { const s = D.data.score, l = lvl(s[id] || 0); if (l < 2) return l; const top = IDS.filter(k => lvl(s[k] || 0) > 1).sort((a, b) => s[b] - s[a] || IDS.indexOf(a) - IDS.indexOf(b)).slice(0, 2); return top.includes(id) ? l : 1; };
  const buildLine = b => b && b.kg ? `Boots size ${b.shoe}, about ${(Math.round(b.tall * 36) * .05).toFixed(2)} m, ${Math.round(b.kg / 5) * 5} kilos${b.side < 0 ? ', left-handed' : ''}.` : '';          // BODY: your build, as they have it on paper
  D.effects = () => { const L = Object.fromEntries(IDS.map(k => [k, D.level(k)])), a = (k, n) => L[k] >= n; return D.fx = { screens: a('long', 1), helmets: a('long', 2) ? 4 : 0, spotters: a('long', 3), pairs: a('close', 3) ? 'always' : a('close', 1) ? 'night' : '', checkin: a('close', 2) ? 60 : 0, repeaterGuard: a('radio', 1), hunters: a('radio', 2) ? 1 : 0, fibreDrone: a('radio', 3), scouts: a('heat', 3) ? 2 : a('heat', 1) ? 1 : 0, birdLow: a('heat', 2) ? 60 : 0, gateChained: a('wheels', 1), truckAcross: a('wheels', 2), mines: a('wheels', 3), lamps: a('night', 1) ? 4 : 0, tubes: a('night', 2) ? 4 : 0, stars: a('night', 3), officerGate: a('orange', 1), papers: a('orange', 2) ? 60 : 0, orangeHostile: a('orange', 3), genGuard: a('dark', 1), secondGen: a('dark', 2), batteries: a('dark', 3) ? 60 : 0, level: L, build: D.data.build || null }; };
  D.open = () => { const d = store?.get(KEY); D.data = d && d.v === 1 && d.score ? { ...blank(), ...d } : blank(); D.tonight = {}; D.effects(); return D; };
  D.start = () => { D.tonight = {}; D.effects(); }; D.use = (id, n = 1) => { if (HABITS[id]) D.tonight[id] = (D.tonight[id] || 0) + n; }; D.used = id => (D.tonight[id] || 0) >= HABITS[id].need;
  // The run is over. fibre: could it be sent. seen: did anybody see you at all.
  D.close = ({ fibre = true, seen = true, gain = 30, plate = false, build = null } = {}, dry = false) => {
    D.news = []; if (!fibre) return { wrote: false, why: 'The fibre was cut. Nothing of this got out.' }; if (!seen) return { wrote: false, why: 'Nobody saw you. There was nothing to write down.' };
    const kept = dry ? JSON.stringify(D.data) : '', was = Object.fromEntries(IDS.map(k => [k, D.level(k)])), s = D.data.score; for (const k of IDS) s[k] = Math.max(0, Math.min(180, (s[k] || 0) + (D.used(k) ? gain : -30))); D.data.runs++; if (plate) D.data.plate = true; if (build?.kg && build.known > .3 && !build.old) { const o = D.data.build; if (o && Math.abs(o.shoe - build.shoe) > 2) D.news.push({ id: 'build', level: 1, text: `Last time size ${o.shoe}, tonight size ${build.shoe}. Two people, or one very good liar.` }); D.data.build = { shoe: build.shoe, kg: Math.round(build.kg), tall: Math.round(build.tall * 1e3) / 1e3, side: build.side || 0 }; } D.data.last = IDS.filter(D.used); D.effects();
    for (const k of IDS) { const l = D.level(k); if (l > was[k]) D.news.push({ id: k, level: l, text: `${HABITS[k].did} ${HABITS[k].answer[l - 1]}` }); else if (l < was[k]) D.news.push({ id: k, level: l, gone: true, text: `${HABITS[k].did.replace(/^He/, 'He no longer').replace(/shoots/, 'shoots').replace(/\.$/, '')}? ${l ? HABITS[k].answer[was[k] - 1].replace(/\.$/, '') + ': stood down.' : 'Not any more.'}` }); }
    for (const n of D.news) if (n.gone && HABITS[n.id]) n.text = `Stood down: ${HABITS[n.id].answer[was[n.id] - 1].toLowerCase()}`; if (dry) { D.data = JSON.parse(kept); D.effects(); } else store?.set(KEY, D.data); return { wrote: true, news: D.news };
  };
  D.burn = () => { D.data = blank(); store?.del(KEY); D.tonight = {}; D.effects(); };
  // The sheet in the van, in its own words.
  D.sheet = () => { const L = IDS.map(k => [k, D.level(k)]).filter(q => q[1]).sort((a, b) => b[1] - a[1]); if (!L.length) return { head: D.data.runs ? 'Somebody. No pattern.' : 'Nobody yet.', lines: [], build: buildLine(D.data.build) }; return { head: `Subject. Seen on ${D.data.runs} evening${D.data.runs > 1 ? 's' : ''}.`, lines: L.map(([k, l]) => ({ id: k, level: l, did: HABITS[k].did, answer: HABITS[k].answer.slice(0, l), opens: HABITS[k].opens })), plate: D.data.plate, build: buildLine(D.data.build) }; };
  return D.open();
}
