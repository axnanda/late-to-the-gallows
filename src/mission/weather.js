// The weather of the evening, from the seed. Drives the one wind everybody reads (ctx.state.wind), the picture (gfx.setWeather) and MATTER's sky.
//   ctx.weather {now:{cloud, rain, fog, wind 0..1, wet, frost, temp C}, kind, name, forecast(hours) -> [{in, text}], update(dt), set({...}, over s), gust 0..1, mask}
// Gusts: 4 to 7 s, every 25 to 50 s. You hear one 1.5 s before it is here: .coming 0..1, then the leaves move. state.wind.gust is the same number.
import { stream } from './seed.js';
import { sunAt } from '../clock.js';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, KEYS = ['cloud', 'rain', 'fog', 'wind', 'wet', 'frost', 'snow', 'snowcover'];          // WORLD: snow: how hard it comes down, snowcover: how much lies there
export const KINDS = {
  still:   { name: 'Clear and still',    says: 'Clear, no wind. Sound carries tonight, and so does warmth.', cloud: .12, rain: 0, fog: .08, wind: .12, wet: .05, gust: .25, temp: 7 },
  windy:   { name: 'Clear and windy',    says: 'Clear, with gusts out of the north-west. Move when the leaves move.', cloud: .25, rain: 0, fog: .03, wind: .55, wet: 0, gust: 1, temp: 9 },
  /* FILM: the first evening: rain has just gone through, a low sun under broken cloud, everything wet. Wind, gusts and air as in 'windy' */ clearing: { name: 'Clearing after rain', says: 'The rain went through at three. Clearing now, with gusts out of the north-west. Move when the leaves move.', cloud: .34, rain: 0, fog: .05, wind: .55, wet: .38, gust: 1, temp: 9 },
  gusts:   { name: 'Cloud and gusts',    says: 'Broken cloud and gusts. The light comes and goes.', cloud: .7, rain: 0, fog: .08, wind: .42, wet: .1, gust: .8, temp: 8 },
  drizzle: { name: 'Drizzle and fog',    says: 'Drizzle and low cloud. Wet leaves hold their tongue. Wool stays warm, down does not.', cloud: .97, rain: .3, fog: .42, wind: .16, wet: .8, gust: .2, temp: 6 },
};
/* BODY: only when you ask for them (mission/evening.js); then they stay all night */ Object.assign(KINDS, {
  fog:   { name: 'Thick fog',  says: 'Fog to the ground. Thirty metres and the world ends, for them too.', cloud: .9, rain: 0, fog: .85, wind: .05, wet: .6, gust: .1, temp: 5 },
  rain:  { name: 'Hard rain',  says: 'Hard rain. Nobody hears your feet, and you will be soaked to the skin.', cloud: 1, rain: .85, fog: .25, wind: .35, wet: 1, gust: .4, temp: 6 },
  storm: { name: 'A storm',    says: 'Half a gale and rain with it. Small drones stay on the ground, branches do not stay on the trees.', cloud: 1, rain: .7, fog: .12, wind: .95, wet: 1, gust: 1, temp: 7 },
  snow:  { name: 'Early snow', says: 'Snow, a month early. Every step you take is written down until morning.', cloud: .95, rain: 0, fog: .2, wind: .18, wet: .3, gust: .3, temp: -2, snow: .55, snowcover: .7 },
});
const ORDER = ['still', 'windy', 'gusts', 'drizzle'];
// What it turns into later. [from, to, line]
const TURN = { still: [['still', 'Cold after midnight, with frost and mist in the low ground.'], ['gusts', 'Clouding over late in the evening.']], windy: [['still', 'The wind drops after dark.'], ['gusts', 'Cloud coming in tonight.']], clearing: [['still', 'The wind drops after dark.'], ['gusts', 'Cloud coming in tonight.']], gusts: [['drizzle', 'Rain before midnight.'], ['windy', 'Clearing, and colder, later on.']], drizzle: [['gusts', 'The rain gives up around ten.'], ['drizzle', 'Wet all night.']] };
export function createWeather(ctx = {}, seed = 1) {
  const W = { now: {}, gust: 0, coming: 0, mask: 0 }, state = () => ctx.state ||= {}, wind = () => state().wind ||= { x: .8, z: .55, strength: .5 }; let r, want, from, back = null, gale = 1, over = 0, at = 0, next = 9, long = 5, amp = 1, pushT = 0, shown = {};
  W.start = (s = seed, hour = 16.33, asked = '') => {
    r = stream(s, 'weather'); W.kind = s === 1 ? 'clearing' : ORDER[Math.floor(r() * 4)]; const own = KINDS[asked] ? asked : '', turn = own ? [own, ''] : TURN[W.kind][Math.floor(r() * 2)]; if (own) { W.kind = own; r(); } const K = W.K = KINDS[W.kind]; W.name = K.name; W.says = K.says; W.turn = { at: 21 + r() * 2.5, to: turn[0], text: turn[1], done: !!own }; W.temp0 = K.temp + (r() - .5) * 3;
    const a = W.bearing = s === 1 ? 5.3 : r() * Math.PI * 2; W.dir = { x: Math.sin(a + Math.PI), z: -Math.cos(a + Math.PI) };        // bearing: where it comes from. dir: where it blows to
    from = {}; want = {}; for (const k of KEYS) W.now[k] = from[k] = want[k] = K[k] || 0; W.gusty = K.gust; at = over = 0; next = 6 + r() * 20; W.gust = W.coming = 0; pushT = 0; back = null; gale = 1; shown = {}; temp(hour); push(true); return W;
  };
  // Air cools from about ten at four in the afternoon to near freezing before dawn; cloud keeps it milder.
  const temp = h => { const night = clamp((4 - sunAt(h)) / 34), c = W.now.cloud; W.now.temp = W.temp0 - night * lerp(9, 3.5, c) - W.now.rain * 1.5; const s = clamp(Math.max(W.now.snow, W.now.snowcover * .6) * 4); if (s > 0) W.now.temp = lerp(W.now.temp, Math.min(W.now.temp, -1.5), s); };
  W.set = (o, secs = 20) => { for (const k of KEYS) { from[k] = W.now[k]; if (o[k] !== undefined) want[k] = clamp(o[k]); } at = 0; over = Math.max(.01, secs); return W; };
  // Rain, fog or wind asked for in MATTER's language (a mod, a wish): wind in metres a second there. After `keep` seconds the evening's own weather returns.
  function ask(o, secs = 20, keep = null) { const q = { ...o }, was = back?.o || { ...want }; delete was.snowcover; if (o.snow > .02) { q.cloud = Math.max(.85, o.cloud ?? 0); q.rain = o.rain ?? 0; if (o.fog === undefined) q.fog = Math.max(want.fog, .15 * o.snow); } if (o.wind !== undefined) { gale = Math.max(1, o.wind / 8); q.wind = o.wind / 8; } if (keep) back = { t: secs + keep, o: was }; else if (back) Object.assign(back.o, q); W.set(q, secs); }
  function push(all) { const n = W.now, o = {}; let ch = false; for (const k of KEYS) { o[k] = n[k]; if (Math.abs((shown[k] ?? -9) - n[k]) > .012) ch = true; } const m = ctx.matter; if (m?.hooks && !m.hooks.weather) m.hooks.weather = ask; if (m?.weather) m.weather.temp = n.temp; if (!ch && !all && Math.abs((shown.temp ?? -99) - n.temp) < .4) return; o.temp = n.temp; shown = { ...o }; ctx.gfx?.setWeather?.(o); if (m?.weather) for (const k of ['cloud', 'rain', 'fog', 'snow', 'snowcover']) m.weather[k] = n[k]; ctx.audio?.weather?.(o); }
  // Snow lies when it falls long enough: white after about three minutes of a thick fall. It goes with rain and in air above two degrees. What lies there is what one walks, drives and leaves prints on.
  const settle = dt => { const n = W.now; n.snowcover = want.snowcover = from.snowcover = clamp(n.snowcover + dt * (n.snow > .03 ? n.snow * .006 : -(n.rain * .004 + clamp((n.temp - 2) / 8) * .0012))); };
  const FLOOR = new Set(['leaves', 'grass', 'dirt', 'gravel', 'road', 'moss', 'needles', 'mud', 'slash', 'rock', 'tarmac', 'soil', 'trail']), T = ctx.terrain; if (T?.surface && !T.snowy) { T.snowy = true; const bare = T.surface; T.surface = (x, z) => { const s = bare.call(T, x, z), c = ctx.weather?.now?.snowcover || 0; return c > .25 && FLOOR.has(s) && c > .25 + .3 * (ctx.forest?.canopy?.(x, z) || 0) ? 'snow' : s; }; }
  ctx.events?.on?.('clock:leap', d => { if (ctx.weather === W && d?.seconds) settle(d.seconds / (ctx.clock?.rate || 4)); });
  W.update = (dt, h = ctx.clock?.hour ?? 17) => {
    const n = W.now; if (over > 0) { at = Math.min(over, at + dt); const k = at / over, e = k * k * (3 - 2 * k); for (const q of KEYS) n[q] = lerp(from[q], want[q], e); if (at >= over) over = 0; } if (back && (back.t -= dt) <= 0) { const o = back.o; back = null; gale = 1; W.set(o, 25); }
    // later in the evening it changes, over half an hour of the clock
    if (!W.turn.done && (h >= W.turn.at || h < 12)) { W.turn.done = true; const K = KINDS[W.turn.to]; W.gusty = K.gust; W.set({ cloud: K.cloud, rain: K.rain, fog: K.fog, wind: K.wind }, 450); }
    settle(dt); const night = h < 7.5 || h > 23.5; if (night && n.cloud < .5 && over <= 0) { want.frost = clamp((1.5 - n.temp) / 3); want.fog = Math.max(want.fog, .3 * clamp((7.6 - (h > 12 ? h - 24 : h)) / 3) * clamp(((h > 12 ? h - 24 : h) - 1) / 3)); for (const k of ['frost', 'fog']) n[k] += (want[k] - n[k]) * Math.min(1, dt * .01); }
    n.wet = clamp(n.wet + dt * (n.rain > .05 ? n.rain * .012 : -.0006 * (1 + n.wind * 2) * (1 - n.fog))); temp(h);
    next -= dt; W.coming = next < 1.5 && next > 0 ? 1 - next / 1.5 : 0; if (next <= -long) { next = 25 + r() * 25; long = 4 + r() * 3; amp = .6 + r() * .4; } const g = next < 0 ? Math.sin(Math.min(1, -next / long) * Math.PI) ** .7 * amp * W.gusty : 0; W.gust = g;
    const w = wind(), breathe = .5 + .5 * Math.sin((state().time || 0) * .23) * Math.sin((state().time || 0) * .071 + 1); w.x = W.dir.x; w.z = W.dir.z; w.gust = g; w.coming = W.coming; w.strength = clamp(n.wind * (.65 + .5 * breathe) + g * .6, 0, 1.15); { const k = 8 * w.strength * gale, a = ctx.wind ||= { x: 0, z: 0 }; a.x = w.x * k; a.z = w.z * k; }          // metres a second, for bullets, arrows, smoke
    W.mask = Math.max(n.rain > .05 ? .35 * clamp(n.rain * 3) : 0, .30 * g); if ((pushT -= dt) < 0) { pushT = .5; push(); }
  };
  // What is known about the hours ahead: [{in: hours, text}]
  W.forecast = (hours = 12) => { const h = ctx.clock?.hour ?? 16.3, L = [], d = (W.turn.at - h + 24) % 24; if (!W.turn.done && d <= hours) L.push({ in: d, text: W.turn.text }); return L; };
  W.save = () => ({ now: { ...W.now }, want: { ...want }, turn: { ...W.turn }, gusty: W.gusty, left: over > 0 ? Math.round(over - at) : 0 }); W.load = d => { if (!d) return; Object.assign(W.now, d.now); Object.assign(want, d.want); Object.assign(W.turn, d.turn); W.gusty = d.gusty; over = 0; back = null; gale = 1; if (d.left > 0) W.set({ ...want }, d.left); push(true); };
  W.start(seed); return W;
}
