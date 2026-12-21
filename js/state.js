// Everything that is saved between docks, and the arithmetic of years.
import { START_YEAR, JOSIE_START, JOSIE_LAST, LETTERS, MISSING_LETTER, GEAR, PAPERS, PAPER_ORDER, LEADS_NEEDED, yearsBetween } from './story.js';

const KEY = 'late-to-the-gallows.v1', OPT = 'late-to-the-gallows.options';
export const fresh = () => ({
  v:1, started:false, year:START_YEAR, at:'tallow', money:300, owed:[],            // owed: papers in the brig, paid at the next dock
  gear:{ irons:0, shield:0, engine:0, line:0, plate:0 }, paint:0, hull:1,
  done:{},                       // paper id -> 'turn' | 'free' | 'dead'
  leads:[], bought:false, read:[], missing:false, tracking:'bascombe',
  metJosie:false, cass:false, shipDays:0, jumps:0, seen:{}, cleared:[], ended:null,
});
export let S = fresh();
export const options = { music:.7, sfx:.8, invert:false, difficulty:1, flashes:true, subtitles:1 };

export function reset(){ S = fresh(); return S; }
export function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
export function hasSave(){ try { const s = JSON.parse(localStorage.getItem(KEY)); return !!(s && s.started && !s.ended); } catch { return false; } }
export function load(){ try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v===1) S = { ...fresh(), ...s, gear:{ ...fresh().gear, ...s.gear } }; } catch {} return S; }
export function restore(o){ S = { ...fresh(), ...o }; return S; }
export function saveOptions(){ try { localStorage.setItem(OPT, JSON.stringify(options)); } catch {} }
try { Object.assign(options, JSON.parse(localStorage.getItem(OPT)) || {}); } catch {}

export const josieAge = (y = S.year) => Math.floor(JOSIE_START + y - START_YEAR);
export const josieAlive = (y = S.year) => josieAge(y) < JOSIE_LAST;
export const since = () => S.year - START_YEAR;
export const spend = years => { S.year += years; };
export const jumpYears = to => yearsBetween(S.at, to);
export const longOpen = () => S.leads.length + (S.bought ? 1 : 0) >= LEADS_NEEDED && !S.cass;
export const openPapers = () => PAPER_ORDER.filter(id => !S.done[id]);
export const money = n => '$' + Math.round(n).toLocaleString('en-US');

// Letters wait at every dock. She writes to all of them.
export function mail(){
  const a = Math.min(josieAge(), JOSIE_LAST - 1), out = [];
  LETTERS.forEach((l,i) => { if (l.age <= a && !S.read.includes(i)) out.push({ ...l, i }); });
  if (S.missing && !S.read.includes('m')) out.unshift({ ...MISSING_LETTER, i:'m' });
  return out;
}
export function payday(){          // called on docking: brig empties, money comes in
  const paid = S.owed.map(o => ({ ...o })); paid.forEach(o => S.money += o.pay); S.owed = []; return paid;
}
export const gearLevel = k => S.gear[k];
export const nextTier = k => GEAR[k].tiers[S.gear[k] + 1] || null;
export function settle(id, how, share = 1){   // how: turn, free, dead
  S.done[id] = how;
  if (how === 'turn') S.owed.push({ id, pay: Math.round(PAPERS[id].pay * share) });
  if (how === 'dead') S.owed.push({ id, pay: Math.round(PAPERS[id].pay * share / 3), dead:true });
  if (how === 'free') { if (!S.leads.includes(id)) S.leads.push(id); if (id === 'apostles') S.missing = true; }
  if (S.tracking === id) S.tracking = openPapers()[0] || null;
}
