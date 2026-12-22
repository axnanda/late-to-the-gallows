// The sky in numbers, no graphics card needed: where the sun and the moon stand, what the air does to their light,
// and how bright every direction of the sky is. src/light.js turns this into textures and uniforms; it also runs in node.
const PI = Math.PI, RAD = PI / 180, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---- where things stand: 24 October 2031 by default, 43.9 N 72.1 W, clock hours are Eastern Daylight Time ----
export const PLACE = { lat: 43.9, lon: -72.1, zone: -4, year: 2031, month: 10, day: 24 };
const julian = (y, m, d) => { if (m <= 2) { y--; m += 12; } const a = Math.floor(y / 100); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + 2 - a + Math.floor(a / 4) - 1524.5; };
const horizon = (ra, dec, T, D, out) => { // right ascension, declination (radians) -> azimuth from north through east, elevation; our axes: x east, z south
  const lst = (280.46061837 + 360.98564736629 * D + PLACE.lon) * RAD, H = lst - ra, la = PLACE.lat * RAD, se = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H), el = Math.asin(clamp(se, -1, 1)), az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.cos(H) * Math.sin(la));
  const deg = el / RAD, lift = deg > -2 ? 1.02 / Math.tan((deg + 10.3 / (deg + 5.11)) * RAD) / 60 * RAD : 0, e = el + lift; out.el = e / RAD; out.az = ((az / RAD) + 360) % 360; out.x = Math.sin(az) * Math.cos(e); out.y = Math.sin(e); out.z = -Math.cos(az) * Math.cos(e); return out; };
export function sunAt(hour, day = 0, out = {}) {
  const D = julian(PLACE.year, PLACE.month, PLACE.day + day) + (hour - PLACE.zone) / 24 - 2451545, g = (357.529 + .98560028 * D) * RAD, q = 280.459 + .98564736 * D, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * D) * RAD;
  out.lon = L; return horizon(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), Math.asin(Math.sin(e) * Math.sin(L)), 0, D, out);
}
export function moonAt(hour, day = 0, out = {}) {                                                                 // main terms of the lunar theory, good to about a third of a degree
  const D = julian(PLACE.year, PLACE.month, PLACE.day + day) + (hour - PLACE.zone) / 24 - 2451545, T = D / 36525, Lp = 218.3165 + 481267.8813 * T, d = (297.8502 + 445267.1115 * T) * RAD, M = (357.5291 + 35999.0503 * T) * RAD, m = (134.9634 + 477198.8676 * T) * RAD, F = (93.2721 + 483202.0175 * T) * RAD;
  const lon = (Lp + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * d - m) + .658 * Math.sin(2 * d) + .214 * Math.sin(2 * m) - .186 * Math.sin(M) - .114 * Math.sin(2 * F)) * RAD, lat = (5.128 * Math.sin(F) + .281 * Math.sin(m + F) + .278 * Math.sin(m - F) + .173 * Math.sin(2 * d - F)) * RAD, e = (23.439 - 3.6e-7 * D) * RAD;
  const ra = Math.atan2(Math.sin(lon) * Math.cos(e) - Math.tan(lat) * Math.sin(e), Math.cos(lon)), dec = Math.asin(Math.sin(lat) * Math.cos(e) + Math.cos(lat) * Math.sin(e) * Math.sin(lon)); horizon(ra, dec, T, D, out);
  const s = sunAt(hour, day, {}), c = Math.cos(lat) * Math.cos(lon - s.lon); out.el -= .95 * Math.cos(out.el * RAD); { const e2 = out.el * RAD, a = out.az * RAD; out.x = Math.sin(a) * Math.cos(e2); out.y = Math.sin(e2); out.z = -Math.cos(a) * Math.cos(e2); }
  out.lit = (1 - c) / 2; out.waxing = Math.sin(lon - s.lon) > 0; return out;                                        // lit: share of the disc in sunlight
}
export const starTurn = (hour, day = 0) => { const D = julian(PLACE.year, PLACE.month, PLACE.day + day) + (hour - PLACE.zone) / 24 - 2451545; return (280.46061837 + 360.98564736629 * D + PLACE.lon) * RAD; };   // local sidereal angle

// ---- the air (after Hillaire 2020; three colour bands, one height profile, light scattered many times as one term) ----
const RG = 6360, RT = 6460, BR = [5.802e-3, 13.558e-3, 33.1e-3], BO = [.65e-3, 1.881e-3, .085e-3], G = .78; let turb = 1;
const MS = () => 3.996e-3 * turb, MA = () => .44e-3 * turb;
const TA = 24, TM = 96, trans = new Float32Array(TA * TM * 3), SA = 10, SM = 24, multi = new Float32Array(SA * SM * 3);
const dens = h => [Math.exp(-h / 8), Math.exp(-h / 1.2), Math.max(0, 1 - Math.abs(h - 25) / 15)];
const exitT = (r, mu) => { const d = r * r * (mu * mu - 1) + RT * RT; return -r * mu + Math.sqrt(Math.max(d, 0)); }, groundT = (r, mu) => { const d = r * r * (mu * mu - 1) + RG * RG; return d < 0 || mu > 0 ? -1 : -r * mu - Math.sqrt(d); };
const muOf = m => { const v = m / (TM - 1) * 2 - 1; return Math.sign(v) * v * v * 1.0; }, mOf = mu => (Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2 * (TM - 1);
const aOf = a => { const v = a / (TA - 1); return v * v * 100; }, iOf = h => Math.sqrt(clamp(h / 100)) * (TA - 1);
function bakeTrans() {
  for (let a = 0; a < TA; a++) for (let m = 0; m < TM; m++) { const h = aOf(a), r = RG + h + 1e-3, mu = muOf(m), k = (a * TM + m) * 3; const L = exitT(r, mu), N = 48; let sR = 0, sM = 0, sO = 0, t0 = 0;
    for (let i = 0; i < N; i++) { const t1 = L * ((i + 1) / N) ** 2, t = (t0 + t1) / 2, hh = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG, d = dens(Math.max(hh, 0)), dt = t1 - t0; t0 = t1; sR += d[0] * dt; sM += d[1] * dt; sO += d[2] * dt; }
    const block = sm(-1, 1, (mu + Math.sqrt(Math.max(0, 1 - (RG / r) ** 2))) / .012);                                 // the edge of the earth, a little soft as the sun is a disc
    for (let c = 0; c < 3; c++) trans[k + c] = Math.exp(-(BR[c] * sR + (MS() + MA()) * sM + BO[c] * sO)) * block; }
}
const tv = [0, 0, 0];
function T(h, mu) { const a = clamp(iOf(h), 0, TA - 1.001), m = clamp(mOf(mu), 0, TM - 1.001), i = a | 0, j = m | 0, u = a - i, v = m - j, k = (i * TM + j) * 3, w = TM * 3; for (let c = 0; c < 3; c++) tv[c] = (trans[k + c] * (1 - v) + trans[k + 3 + c] * v) * (1 - u) + (trans[k + w + c] * (1 - v) + trans[k + w + 3 + c] * v) * u; return tv; }
function bakeMulti() {                                                                                             // light that has bounced twice and more, per unit of sun
  const N = 32, dirs = Array.from({ length: N }, (_, i) => { const y = 1 - (i + .5) * 2 / N, a = i * 2.39996, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; });
  for (let a = 0; a < SA; a++) for (let m = 0; m < SM; m++) { const h = (a / (SA - 1)) ** 2 * 60 + .02, r = RG + h, ms = m / (SM - 1) * 1.4 - .4, sx = Math.sqrt(Math.max(0, 1 - ms * ms)), L2 = [0, 0, 0], F = [0, 0, 0];
    for (const d of dirs) { const g = groundT(r, d[1]), L = g > 0 ? g : exitT(r, d[1]), S = 14; let tr = [1, 1, 1], t0 = 0; for (let i = 0; i < S; i++) { const t1 = L * ((i + 1) / S) ** 1.6, dt = t1 - t0, t = (t0 + t1) / 2; t0 = t1; const y = r + d[1] * t, x = d[0] * t, z = d[2] * t, rr = Math.sqrt(x * x + y * y + z * z), hh = Math.max(rr - RG, 0), D = dens(hh), mu = (sx * x + ms * y) / rr, q = T(hh, mu); for (let c = 0; c < 3; c++) { const sc = BR[c] * D[0] + MS() * D[1], ex = sc + MA() * D[1] + BO[c] * D[2], e = Math.exp(-ex * dt), w = (1 - e) / Math.max(ex, 1e-9) * tr[c] * sc; L2[c] += w * q[c] / (4 * PI) / N; F[c] += w / N; tr[c] *= e; } }
      if (g > 0) { const y = r + d[1] * g, x = d[0] * g, mu = (sx * x + ms * y) / RG, q = T(0, mu); for (let c = 0; c < 3; c++) L2[c] += tr[c] * q[c] * Math.max(mu, 0) * [.16, .13, .09][c] / PI / N; } }
    for (let c = 0; c < 3; c++) multi[(a * SM + m) * 3 + c] = L2[c] / (1 - F[c]); }
}
const mv = [0, 0, 0];
function Ms(h, mu) { const a = clamp(Math.sqrt(clamp(h / 60)) * (SA - 1), 0, SA - 1.001), m = clamp((mu + .4) / 1.4 * (SM - 1), 0, SM - 1.001), i = a | 0, j = m | 0, u = a - i, v = m - j, k = (i * SM + j) * 3, w = SM * 3; for (let c = 0; c < 3; c++) mv[c] = (multi[k + c] * (1 - v) + multi[k + 3 + c] * v) * (1 - u) + (multi[k + w + c] * (1 - v) + multi[k + w + 3 + c] * v) * u; return mv; }
export function setAir(t) { turb = t; bakeTrans(); bakeMulti(); } setAir(1);
const H0 = .35;                                                                                                    // we stand 350 m above the sea
// Colour of a beam from outside after crossing the air. el in degrees.
export function beam(el, out = [0, 0, 0]) { const q = T(H0, Math.sin(el * RAD)); out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; return out; }
// Light of the clear sky in one direction for a sun of strength 1 (irradiance outside the air). c = cosine to the sun, y = sine of elevation, sy = sine of the sun's elevation.
export function skyIn(y, c, sy, out, S = 14) {
  y = Math.max(y, .002); const r = RG + H0, L = exitT(r, y), pr = 3 / (16 * PI) * (1 + c * c), q = 1 + G * G - 2 * G * c, pm = 3 / (8 * PI) * (1 - G * G) * (1 + c * c) / ((2 + G * G) * q * Math.sqrt(q)); let t0 = 0, a = 1, b = 1, d = 1; out[0] = out[1] = out[2] = 0;
  for (let i = 0; i < S; i++) { const t1 = L * ((i + 1) / S) ** 2.2, dt = t1 - t0, t = t0 + dt * .5; t0 = t1; const R = Math.sqrt(r * r + t * t + 2 * r * y * t), h = Math.max(R - RG, 0), mu = (r * sy + t * c) / R, D0 = Math.exp(-h / 8), D1 = Math.exp(-h / 1.2), D2 = Math.max(0, 1 - Math.abs(h - 25) / 15), tt = T(h, mu), mm = Ms(h, mu);
    for (let k = 0; k < 3; k++) { const br = BR[k] * D0, bm = MS() * D1, ex = br + bm + MA() * D1 + BO[k] * D2, e = Math.exp(-ex * dt), tr = k ? k > 1 ? d : b : a; out[k] += tr * ((br * pr + bm * pm) * tt[k] + (br + bm) * mm[k]) * (1 - e) / Math.max(ex, 1e-9); if (k === 0) a *= e; else if (k === 1) b *= e; else d *= e; } }
  return out;
}
// The game's brightness of the open sky (a white card facing up reads this) against the height of the sun. The real fall is a million to one; eyes, screens and players cannot follow it.
const CURVE = [[-90, .034], [-18, .034], [-12, .05], [-9, .08], [-6, .145], [-4, .22], [-2, .33], [0, .45], [3, .62], [7, .82], [12.85, 1], [20, 1.12], [35, 1.3], [90, 1.4]];
export const skyLevel = el => { let i = 0; while (i < CURVE.length - 2 && el > CURVE[i + 1][0]) i++; const [a, x] = CURVE[i], [b, y] = CURVE[i + 1], t = clamp((el - a) / (b - a)); return Math.exp(Math.log(x) * (1 - t) + Math.log(y) * t); };
