// LENS: the colours of the hour. What a colourist does to a day of film: small numbers, one film for the whole evening, no colour that was not in the light.
// Each row: shade, light = colour of the dark and of the bright parts (1 = as it is), contrast and the brightness that stays where it is, colour, and how much darker the hour is shown (stops). References: wiring/LENS.md no. 6.
const ROWS = {
  //        shade                 light                 contrast colour  stops
  noon:   [[1.000, 1.000, 1.000], [1.004, 1.000, .994], 1.00,   1.00,    0],       // photographs of these woods at noon: nothing to add
  low:    [[.985, 1.000, 1.022],  [1.022, 1.000, .966], 1.02,   1.03,    -.05],    // an hour before sunset: the shade is lit by the sky, the light by the sun. Both a little, never teal
  dusk:   [[.970, .998, 1.040],   [1.015, 1.000, .985], 1.06,   .97,     -.38],    // shown for the sky: men are black shapes against it, the ground goes
  blue:   [[.955, .996, 1.065],   [1.010, 1.000, .990], 1.05,   .92,     -.55],    // blue hour: cold from above, every lamp keeps its own colour
  night:  [[.965, .998, 1.045],   [1.000, 1.000, 1.000], 1.04,  1.00,    -.55],    // photographs at night: 57 to 87 % nearly black, ours had 52
  grey:   [[.998, 1.002, 1.006],  [.998, 1.000, 1.004], 1.03,   .95,     -.06],    // closed sky: light from everywhere, so the corners do the drawing
  rain:   [[.990, 1.002, 1.010],  [.997, 1.001, 1.002], 1.05,   .90,     -.06],    // rain: the grey air is in the picture already (mist, FILM); the print keeps wet wood black and the colour for lamps and what is close
  lamp:   [[.992, 1.000, 1.010],  [1.018, 1.000, .968], 1.00,   1.02,    0],       // a yard under sodium light: a colour of the lamp itself, so only what little a camera set to "daylight" adds
};
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, out = { shade: [1, 1, 1], light: [1, 1, 1], contrast: 1, pivot: .45, colour: 1, ev: 0, name: 'noon' };
// How much of each row now. el: height of the sun in degrees, C: the weather of light.js
export function weights(el, C = {}, lamps = 0) {
  const night = ss(-7, -13, el), blue = ss(-3, -6, el) * (1 - night), dusk = ss(1.5, -2, el) * (1 - night) * (1 - ss(-3, -6, el)), low = ss(16, 7, el) * (1 - ss(1.5, -2, el)), day = Math.max(0, 1 - night - blue - dusk - low), rain = ss(.08, .6, C.rain || 0), grey = ss(.6, .95, C.cloud || 0) * (1 - rain) * (1 - .6 * night), over = 1 - Math.max(rain * .75, grey * .8);
  return { noon: day * over, low: low * over, dusk: dusk * (1 - .55 * rain), blue: blue * (1 - .5 * rain), night: night * (1 - .35 * rain), grey, rain, lamp: Math.min(.6, lamps * (night + blue) * .6) };
}
export function mood(L, S) {
  const w = weights(L.sun?.el ?? 20, L.weather, L.lamps?.lit ? 1 : 0); let t = 0, top = 0; for (const k in w) t += w[k]; out.contrast = out.colour = out.ev = 0; out.shade.fill(0); out.light.fill(0);
  for (const k in w) { const a = w[k] / t, r = ROWS[k]; if (a > top) { top = a; out.name = k; } for (let i = 0; i < 3; i++) { out.shade[i] += r[0][i] * a; out.light[i] += r[1][i] * a; } out.contrast += r[2] * a; out.colour += r[3] * a; out.ev += r[4] * a; } return out;
}
export { ROWS };
