// What they say, and what they call the places. One mouth for the whole net: short, plain, and never two people at once.
import { clamp, compass, dist, COUNT, say3 } from './util.js';
import { bearing } from '../signal.js';

// The hill in the guards' own words. r: how close counts as "at". Places that ctx.places knows are taken from there first.
export const HILL = [
  ['tow', 'the old tow', 'at', -22, -322, 40], ['tow slope', 'the tow slope', 'on', -20, -180, 70], ['shelf', 'the Shelf', 'on', -162, -186, 30], ['rock', 'Split Rock', 'at', -70, 120, 28], ['culvert', 'the culverts', 'at', 80, 44, 42],
  ['blowdown', 'the blowdown', 'in', -30, 250, 42], ['pond', 'the pond', 'at', -290, 254, 60], ['dam', 'the dam', 'on', -338, 268, 34], ['camp', 'the hunting camp', 'at', -434, -8, 34], ['sugar', 'the sugarhouse', 'at', -392, 172, 34],
  ['landing', 'the log landing', 'at', 160, 250, 42], ['graves', 'the graves', 'at', 134, 360, 26], ['cellar', 'the cellar hole', 'at', 74, 464, 24], ['orchard', 'the orchard', 'in', 60, 440, 40], ['tower', 'the fire tower', 'at', 542, -188, 40],
  ['pole', 'the fuse pole', 'at', -397, 363, 26], ['bridge', 'the covered bridge', 'at', -808, 420, 40], ['narrows', 'the Narrows', 'in', -505, 347, 40], ['dogleg', 'the dog-leg', 'at', 155, 495, 40], ['post road', 'the old post road', 'on', -60, 545, 70], ['bank', 'the Bank', 'under', -30, 505, 55],
];
const WOODS = { hemlock: 'the hemlocks', spruce: 'the spruce', ledge: 'the ledges', oak: 'the oaks', hardwood: 'the hardwoods', northern: 'the hardwoods', sugar: 'the sugar bush', pine: 'the pines', swamp: 'the swamp', bog: 'the bog', beaver: 'the bog', cut: 'the cut-over', field: 'the field', power: 'the power line', slope: 'the tow slope', birch: 'the birches', beech: 'the beeches', blowdown: 'the blowdown' };

export function createTalk(B) {
  const { world, W } = B, said = new Map(), plan = B.site, names = []; let last = -9;
  // 'The Shelf' -> the Shelf, 'Split Rock' stays, 'Power pole' -> the power pole.
  const spoken = n => /^the /i.test(n) ? n.replace(/^The /, 'the ') : /^[A-Z]\S* +[A-Z]/.test(n) ? n : 'the ' + n[0].toLowerCase() + n.slice(1);
  const add = (id, name, prep, x, z, r) => names.push({ id, name, prep, x, z, r });
  function learn() {
    names.length = 0; for (const h of HILL) add(...h); if (world.places) for (const p of world.places()) if (!names.some(n => dist(n, p) < 30 && n.id.length)) add(p.id, spoken(p.name), 'at', p.x, p.z, Math.max(18, p.r || 24));
    if (!plan) return; const at = { barn: ['the barn', 'at'], house: ['the house', 'at'], shed: ['the machine shed', 'at'], genshed: ['the generator', 'by'] }; for (const b of plan.buildings || []) if (at[b.id]) add(b.id, at[b.id][0], at[b.id][1], b.x, b.z, Math.max(b.w || 6, b.l || 6) * .75 + 2);
    const O = plan.objectives || {}; if (O.server) add('server', 'the server box', 'by', O.server.x, O.server.z, 7); if (O.relay) add('mast', 'the mast', 'by', O.relay.x, O.relay.z, 9); const g = plan.posts?.find(p => p.id === 'gate'); if (g) add('gate', 'the gate', 'at', g.x, g.z, 14);
    for (const w of plan.walls || []) { const p = w.p; if (!p) continue; const a = p[0], b = p[p.length - 1]; add('wall', 'the stone wall', 'at', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 9); }
  }
  // The name of a place: {name, at, d}. Falls back to what grows there, and which side of the farm it is.
  const out = { name: '', at: '', d: 0, id: '' };
  function place(x, z) {
    if (!names.length) learn(); let best = null, bs = 1.7; for (const n of names) { const s = Math.hypot(n.x - x, n.z - z) / n.r; if (s < bs) { bs = s; best = n; } }
    if (best) { out.name = best.name; out.at = `${best.prep} ${best.name}`; out.id = best.id; out.d = Math.hypot(best.x - x, best.z - z); return out; }
    const wet = world.wet ? world.wet(x, z) : 0, far = Math.hypot(x - B.home.x, z - B.home.z), side = compass(bearing(B.home.x, B.home.z, x, z)); let what = null; if (wet > .25) what = 'the brook'; else { const id = String(world.biome?.(x, z)?.id ?? ''); for (const k in WOODS) if (id.includes(k)) { what = WOODS[k]; break; } what ||= (world.roadDist?.(x, z) ?? 99) < 9 ? 'the road' : world.open?.(x, z) > .5 ? 'the field' : 'the trees'; }
    out.name = `${what}, ${side} side`; out.at = `${what === 'the road' || what === 'the ledges' ? 'on' : what === 'the brook' ? 'by' : 'in'} ${what}, ${side} side`; out.id = what; out.d = 0; if (far > 260) { const h = Math.round(far / 100); out.at += h > 9 ? ', most of a mile out' : `, ${COUNT[h]} hundred out`; } return out;
  }
  // Over the radio, or by voice when the net is down. key and gap keep people from repeating themselves.
  function say(who, text, key, gap = 6) {
    if (!W.relay && who === 'WARDEN') return false; const now = B.clock, t = said.get(key) ?? -99; if (now - t < gap || now - last < 1.1 && gap > 2) return false; said.set(key, now); last = now;
    const u = who === 'WARDEN' ? null : B.byName(who); if (u && u.jammed > 0 && W.relay) { mutter(u, text, key, 30); return true; } B.emit('radio', { who, text, voice: !W.relay, unit: u, plain: true }); return true;
  }
  const urgent = (who, text, key) => { last = -9; return say(who, text, key, 1); };
  // Said to himself or to the man beside him: no radio, heard only near him. loud: metres.
  function mutter(u, text, key, loud = 14) { const t = said.get('m' + u.id + key) ?? -99; if (B.clock - t < 6) return; said.set('m' + u.id + key, B.clock); u.talkT = B.clock; B.emit('mutter', { unit: u, who: u.name, text, key, loud, x: u.x, y: u.y + u.K.eye, z: u.z }); }
  const pick = l => l[Math.floor(B.rand() * l.length)];
  const list = us => { const n = us.map(u => u.name); return n.length < 2 ? n[0] || '' : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };
  const metres = d => { const r = d < 20 ? Math.max(1, Math.round(d)) : d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 50) * 50; return `${r} metres`; };
  return { say, urgent, mutter, place, learn, pick, list, metres, names, say3, clamp, reset() { said.clear(); last = -9; }, adapt(key, text) { B.emit('warden', { learned: key }); urgent('WARDEN', text, 'adapt' + key); } };
}

// ---------------------------------------------------------------- why was I noticed: one sentence, from the factor that hurt most
export const GLYPH = { eyes: 'eye', camera: 'lens', heat: 'flame', radio: 'mast', sound: 'ear', scent: 'nose', dog: 'nose', bird: 'bird', body: 'eye', silent: 'mast', van: 'eye', lamp: 'eye', sign: 'eye', machine: 'lens', told: 'mast' };
export function whyLine(cause, f = {}, x = {}) {
  const d = Math.max(1, Math.round(f.d ?? x.d ?? 0)), how = f.stance > .7 ? (f.speed > .4 ? 'crawling' : 'lying') : f.stance > .25 ? (f.speed > .5 ? 'moving, crouched,' : 'crouching') : f.speed > 4 ? 'running' : f.speed > .5 ? 'walking' : 'standing';
  const car = f.veh && (/atv|quad/.test(f.veh.type) ? 'quad' : /tractor/.test(f.veh.type) ? 'tractor' : /\bvan/.test(f.veh.type) ? 'van' : /truck|pickup|suv/.test(f.veh.type) ? 'truck' : 'car');
  if (car && (cause === 'eyes' || cause === 'machine')) return `${cause === 'machine' ? `${x.name || 'A machine'} saw you` : 'Seen'} from ${d} m. ${f.veh.lamps ? 'Your headlamps gave you away.' : f.speed > 2 ? `A moving ${car} is hard to miss.` : `A ${car} with a man in it is hard to miss.`}`;
  if (cause === 'eyes' || cause === 'machine') {
    const where = x.lampBeam ? 'in his lamp' : f.light > .62 ? 'in the sun' : f.light > .4 ? 'in the open light' : 'in the dusk', R = [[f.move, 'move'], [f.light_, 'light'], [f.size, 'size'], [f.cover, 'cover'], [f.near, 'near']].sort((a, b) => b[0] - a[0])[0][1];
    const seen = cause === 'machine' ? `${x.name || 'A machine'} saw you from ${d} m.` : `Seen from ${d} m.`;
    return `${seen} ${d < 9 ? 'Too close to his face.' : R === 'cover' ? 'Nothing stood between you.' : R === 'size' ? `You were ${how.replace(',', '')}. Lower is smaller.` : `You were ${how} ${where}.`}`;
  }
  if (cause === 'camera') return x.trail ? `Trail camera on a tree, ${d} m.` : `Camera ${x.at ? x.at + ', ' : ''}${d} m.`;
  if (cause === 'heat') return x.bird ? (f.cover > .7 ? 'The big bird saw you warm. No roof over you.' : 'The big bird saw you warm through thin trees.') : car ? `The warm engine, from ${d} m.` : `Your heat, from ${d} m.`;
  if (cause === 'radio') return `Two bearings on your ${x.what || 'radio'}.`;
  if (cause === 'sound') return `Heard ${({ shot: 'the shot', crack: 'the shot', glass: 'glass break', explosion: 'the blast', engine: 'an engine', groan: 'you groan', body: 'him fall', saw: 'the saw', chop: 'the axe', door: 'the door', bang: 'the bang', trip: 'the bang', crash: 'the crash', horn: 'the horn', tree: 'a tree come down', hammer: 'hammering', drag: 'something dragged', voice: 'your voice', creak: 'a board creak', snap: 'a branch break', stone: 'a stone', knock: 'knocking', whistle: 'a whistle', brush: 'you in the brush' })[x.kind] || (!x.kind || /^(foot|steps?|run|walk|cloth|breath|crawl)$/.test(x.kind) ? x.floor ? 'you on ' + x.floor : 'your steps' : 'a noise')}, ${d} m.`;
  if (cause === 'scent') return x.trackOnly ? 'The dog has your track. Water breaks it.' : `The wind carried you to the dog, ${d} m.`;
  if (cause === 'dog') return `The farm dog gave you away. It likes to eat, and it cannot smell you against the wind.`;
  if (cause === 'bird') return `A ${x.animal || 'jay'} gave you away.`;
  if (cause === 'body') return `They found ${x.name || 'him'}.`;
  if (cause === 'silent') return `${x.name || 'He'} missed his check-in.`;
  if (cause === 'van') return 'They found the van.';
  if (cause === 'lamp') return `Your light, from ${d} m.`;
  if (cause === 'glint') return `The sun on your glass, ${d} m.`;
  if (cause === 'told') return `${x.name || 'He'} woke up and talked.`;
  if (cause === 'sign') return ({ blood: 'They found your blood.', track: 'They found your tracks.', door: 'Somebody saw the open door.', broken: `They found ${x.what || 'what you broke'}.`, moved: 'Something was not where he left it.', fire: 'They saw the fire.', wreck: `They found ${x.what || 'the wreck'}.` })[x.kind] || 'They found a sign of you.';
  return 'They know you are here.';
}
