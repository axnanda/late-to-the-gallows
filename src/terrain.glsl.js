// Shaders for src/terrain.js.
import { LAND_GLSL } from './land.glsl.js';
const LAND = 'float lSq(float x) { return x * x; }\n' + LAND_GLSL.replace(/pow\((\([^()]*\) \/ [\d.]+), 2\.\)/g, 'lSq($1)')
  // SPEED: the same noise (a grid of random numbers, eased between them) read from the white channel of uNoise: one read instead of four sines.
  .replace(/float lndN\(vec2 p\) \{[^\n]*\n/, 'float lndN(vec2 p) { vec2 f = fract(p); return textureLod(uNoise, (floor(p) + f * f * (3. - 2. * f) + .5) / 256., 0.).a; }\n');       // a power of a negative number is not defined on every chip
// iT (ENGINE): corner x, z and cell size of the tile being drawn
export const VERT = `
attribute vec3 iT; uniform highp sampler2D uHeight, uFarH; uniform float uFarN2; uniform vec3 uCam; varying vec4 vG; varying vec2 vFN;
float nearH(vec2 p) { p = clamp(p + 1024., 0., 2047.99); ivec2 i = ivec2(p); vec2 f = fract(p); return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }
float farAt(ivec2 i) { return texelFetch(uFarH, clamp(i, ivec2(0), ivec2(int(uFarN2) - 1)), 0).r; }
float farHt(vec2 p) { p = (p + 14000.) / (28000. / (uFarN2 - 1.)); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); // cubic, so ridges are round
  vec2 a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), c = f * (.5 + f * (2. - 1.5 * f)), d = f * f * (-.5 + .5 * f); float r = 0.;
  for (int y = 0; y < 4; y++) { float wy = y == 0 ? a.y : y == 1 ? b.y : y == 2 ? c.y : d.y; r += wy * (farAt(i + ivec2(-1, y - 1)) * a.x + farAt(i + ivec2(0, y - 1)) * b.x + farAt(i + ivec2(1, y - 1)) * c.x + farAt(i + ivec2(2, y - 1)) * d.x); } return r; }
vec3 groundVertex() {
  float cell = iT.z; vec2 o = iT.xy, g = position.xz, w = o + g * cell, e = abs(w - uCam.xz) / (cell * (cell > 6. ? 64. : 96.)); float m = smoothstep(.7, .94, max(e.x, e.y));
  g -= mod(g, 2.) * m; w = clamp(o + g * cell, -14000., 14000.);
  float q = max(abs(w.x), abs(w.y)), inside = clamp((1023. - q) / 40., 0., 1.), h = inside >= 1. ? nearH(w) : inside <= 0. ? farHt(w) : mix(farHt(w), nearH(w), inside);
  h += (1. - inside) * 12.; vG = vec4(w.x, h, w.y, inside); vFN = vec2(0.);
  if (inside < 1.) { float s = 28000. / (uFarN2 - 1.); vec2 a = (w + 14000.) / s; ivec2 b = ivec2(floor(a)); vec2 f = fract(a); float p = farAt(b), q = farAt(b + ivec2(1, 0)), r = farAt(b + ivec2(0, 1)), u = farAt(b + 1), l = farAt(b - ivec2(1, 0)), d = farAt(b - ivec2(0, 1)), m = farAt(b + ivec2(2, 0)), n = farAt(b + ivec2(0, 2)); vFN = -vec2(mix(mix(q - l, m - p, f.x), (u - r) * 2., f.y * .5), mix(mix(r - d, n - p, f.y), (u - q) * 2., f.x * .5)) / (2. * s); }
  return vec3(w.x, h, w.y);                                // outside the map the surface is the tops of the trees
}
`;

export const FRAG_PARS = `
#define LIT_ROUGH
#define OWN_WET
varying vec4 vG; varying vec2 vFN; uniform highp sampler2DArray uCol, uNrm; uniform highp sampler2D uRoad; uniform sampler2D uNormal, uMask, uNoise, uFloor; uniform vec2 uHave; uniform float uWet, uTime, mipBias; uniform vec3 uSunDir, uSunCol; uniform vec2 uCanopy;
float lumiG(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float gSun = 1., gSpec = 1.; vec3 gGlow = vec3(0.);
float gMir = 0.;                                                                       // LENS: how much of a mirror this place is (gfx/lens.glsl.js, MIRROR)
#ifdef RICH
float gPool = 0.;                                                                       // FILM, Console: still water here, .75 in alpha asks gfx.js for its mirror picture, which comes back as ltNear one picture later
#endif
#define SUN_EXTRA gSun
` + LAND + `
struct Lay { vec3 c; float r; vec2 n; float h; };
// One photo material, read at two shifted places chosen by slow noise so the tile never shows (after Inigo Quilez).
// SPEED: the two overlap in a narrow band only (sharper, and one read in three saved); far off (nf 0) normals and heights are their own average.
const vec4 FLAT_N = vec4(.5, .5, .47, 1.);
Lay layer(int k, vec2 uv, vec2 dx, vec2 dy, float nz, float nf) {
  Lay o; float l = float(k), i = floor(nz), f = nz - i; vec2 a = sin(vec2(3., 7.) * (i + l * 3.)) * 1.7, b = sin(vec2(3., 7.) * (i + 1. + l * 3.)) * 1.7;
#if LAYER_TWICE
  bool two = f > .37 && f < .63; vec2 p = f < .63 ? a : b; vec4 c0 = textureGrad(uCol, vec3(uv + p, l), dx, dy), n0 = nf > 0. ? mix(FLAT_N, textureGrad(uNrm, vec3(uv + p, l), dx, dy), nf) : FLAT_N;
  if (two) { vec4 c1 = textureGrad(uCol, vec3(uv + b, l), dx, dy), n1 = nf > 0. ? mix(FLAT_N, textureGrad(uNrm, vec3(uv + b, l), dx, dy), nf) : FLAT_N; f = (f - .37) / .26; f = smoothstep(.15, .85, f + (n1.b - n0.b) * .7 * (1. - abs(f * 2. - 1.))); c0 = mix(c0, c1, f); n0 = mix(n0, n1, f); }
#else
  vec4 c0 = textureGrad(uCol, vec3(uv + a, l), dx, dy), n0 = nf > 0. ? mix(FLAT_N, textureGrad(uNrm, vec3(uv + a, l), dx, dy), nf) : FLAT_N;
#endif
  o.c = c0.rgb; o.r = c0.a; o.n = vec2(n0.r * 2. - 1., 1. - n0.g * 2.); o.h = n0.b; return o; }
vec2 roadAt(vec2 p, out vec2 dir) { p = clamp((p + 1024.) * .5, 0., 1023.99); ivec2 i = ivec2(p); vec2 f = fract(p); vec2 a = texelFetch(uRoad, i, 0).rg, b = texelFetch(uRoad, i + ivec2(1, 0), 0).rg, c = texelFetch(uRoad, i + ivec2(0, 1), 0).rg, d = texelFetch(uRoad, i + ivec2(1, 1), 0).rg;
  dir = vec2(mix(b.x - a.x, d.x - c.x, f.y), mix(c.x - a.x, d.x - b.x, f.x)) * .5; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
// Rings of falling drops on standing water: two layers of cells, each with its own beat.
vec2 drops(vec2 p, float t) { vec2 s = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 5. : 7.3) + float(k) * 17.3, c = floor(q), f = fract(q) - .5; vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5453); f -= (h.xy - .5) * .6; float a = fract(t * 1.3 + h.z), d = length(f), w = (d - a * .55) * 26.; s += f / max(d, 1e-3) * sin(w) * exp(-w * w * .12) * (1. - a) * .5; } return s; }
// Autumn forest seen from far off: crowns painted from above, found by marching the view ray into them so they stand up.
void canopy(vec3 P, vec3 V, vec3 Ng, float dist, out vec3 c, out vec3 n, out float occ) {
  float drop = max(dot(V, Ng), .035), Hc = 13., tl = 1. / 230., lod = max(0., log2(dist * .0015 * 1024. * tl)); vec2 st = -V.xz * min(Hc / drop, 85.) * tl, uv = P.xz * tl; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), rh = 1., h = 0., ph = 0., prh = 1.; vec2 q = uv, pq = uv; float dr = min(1., 85. * drop / Hc);
  int steps = dist > 2600. ? CANOPY_STEPS / 2 : CANOPY_STEPS;                                                     // SPEED: a crown is smaller than a pixel out there
  for (int i = 0; i < steps; i++) { float s = (float(i) + j * .6 + .4) / float(steps); q = uv + st * s; rh = 1. - s * dr; h = textureLod(uNrm, vec3(q, 9.), lod).b * 1.02; if (h > rh) break; pq = q; prh = rh; ph = h; }
  float a = h - rh, b = prh - ph; q = mix(q, pq, clamp(a / max(a + b, 1e-3), 0., 1.));
  vec4 t = textureLod(uNrm, vec3(q, 9.), lod); c = textureLod(uCol, vec3(q, 9.), lod + .585).rgb; n = normalize(vec3(t.r * 2. - 1., .9, 1. - t.g * 2.)); occ = clamp(.25 + t.b * .95, 0., 1.);
}
`;

// Sets gC colour, gN normal, gR roughness, gA share of the light from all sides, gSun factor on the sun, gGlow light of its own (reflections, leaves lit through).
export const FRAG_GROUND = `
litPlace( vViewPosition );
#define LIT_DONE
vec3 gC = vec3(.1), gN = vec3(0., 1., 0.), gBase = gN; float gR = 1., gA = 1., gA2 = 1.;
{
  vec3 P = vG.xyz, V = normalize(cameraPosition - P); vec2 xz = P.xz, ddx = dFdx(xz), ddy = dFdy(xz); float D = distance(cameraPosition, P);
  vec4 n1 = texture(uNoise, xz / 190.), n2 = texture(uNoise, xz / 29. + .37), n3 = texture(uNoise, xz / 6.3 + .71), n4 = texture(uNoise, xz / 1700. + .13);
  bool map = max(abs(xz.x), abs(xz.y)) < 1022.; vec2 muv = (xz + 1025.) / 2050.; float asCanopy = 0., farA = 1., leafLit = 0.;
  if (map) { vec2 t = texture(uNormal, (xz + 1024.5) / 2049.).rg; gBase = normalize(vec3(t.x, sqrt(max(1. - dot(t, t), .05)), t.y)); }
  else { gBase = normalize(vec3(vFN.x, 1., vFN.y)); asCanopy = 1.; vec4 fs = farField(xz); gSun = fs.r; farA = fs.g; ltV = vec2(1., 0.); }
  gN = gBase;
  if (map) {
    vec4 m = texture(uMask, muv), fl = uHave.x > .5 ? texture(uFloor, (xz + 1024.) / 2048.) : vec4(0.), la = uHave.y > .5 ? landAt(xz) : vec4(12., 8., 0., 0.); float rd = m.r * 255. / 8., open = m.g, slope = 1. - gBase.y; vec2 rdir = vec2(0.); vec2 road = vec2(40., 0.); if (rd < 12.) road = roadAt(xz, rdir); float s = road.x, as = abs(s);
    float w[9]; for (int i = 0; i < 9; i++) w[i] = 0.;
    vec4 n5 = texture(uNoise, xz * .71 + .19); float near5 = smoothstep(60., 25., D), ed = (n3.g - .5) * .22 + (n2.r - .5) * .2 + (n5.g - .5) * .22 * near5, grass = uHave.x > .5 ? 1. - smoothstep(.25, .75, max(max(fl.r, fl.a), fl.b) + ed) : smoothstep(.36, .62, open + (n2.r - .5) * .55 + (n3.g - .5) * .25), rock = max(smoothstep(.20, .32, slope + (n2.g - .5) * .16 + (n3.r - .5) * .05) * smoothstep(3.5, 6., rd), smoothstep(.35, .7, la.a + ed * .6));
    float needle = uHave.x > .5 ? smoothstep(.12, 1., fl.r + ed * .9) : smoothstep(.54, .70, n1.r + (n3.b - .5) * .25), birch = smoothstep(.56, .72, n1.g + (n3.r - .5) * .35) * .85, green = smoothstep(.36, .86, n1.b * .5 + n2.b * .3 + n3.b * .2) * mix(.9, .42, smoothstep(.3, .8, open)), drift = smoothstep(.62, .8, n2.g * .55 + n3.g * .45);
    float leafy = max(1. - grass, drift * .7 * smoothstep(1., .55, open));
    w[1] = leafy * needle; w[2] = leafy * (1. - needle) * birch; w[0] = leafy - w[1] - w[2]; w[3] = (1. - leafy) * (1. - green); w[4] = (1. - leafy) * green;
    float wet = 0., rut = 0., dT = smoothstep(130., 30., D), mud = max(fl.b, la.b) * smoothstep(.1, .5, max(fl.b, la.b) + ed), shore = la.r, W = lWet.x * mix(1., .75, ltF.r);
    // an old track: two worn lanes with leaves between
    float tr = la.g, lane = exp(-(tr - .78) * (tr - .78) / .058);
    if (tr < 1.6) { mud = max(mud, lane * (.35 + .5 * n2.b) * step(3.5, rd)); rut = lane * .5; }
    if (shore < 2.) mud = max(mud, smoothstep(.9, .1, shore + (n3.r - .5) * .6));
    float brook = smoothstep(.3, -.2, shore) * smoothstep(.012, .03, slope); w[6] = brook * 1.2; mud *= 1. - brook * .85;                 // running water washes its bed clean: gravel; ponds stay black
    w[7] = mud; for (int i = 0; i < 5; i++) w[i] *= 1. - mud * .9; wet = mud * .55;
    vec2 form = vec2(0.); float bareY = 0.;
    // SURFACE: the yard. Packed earth where wheels and feet go, its edge ragged and as sharp as earth is; mud where they stand; gravel at the doors and under the eaves; leaves in the lee of the walls
    if (uHave.y > .5 && inYard(xz)) {
      vec4 yd = yardAt(xz); float fine = (n5.g - .5) * .44 * near5 + (n3.b - .5) * .30 + (n5.b - .5) * .20 * near5; bareY = smoothstep(.36, .56, yd.r + fine); float mire = bareY * smoothstep(.34, .60, yd.g + (n5.r - .5) * .5), stn = smoothstep(.30, .55, yd.b + (n5.b - .5) * .5), lee = smoothstep(.36, .60, yd.a + (n5.r - .5) * .5 + (n3.r - .5) * .3) * (1. - .55 * bareY);
      for (int i = 0; i < 5; i++) w[i] *= 1. - max(bareY * (.93 - .30 * smoothstep(.58, .72, n5.b * .6 + n3.g * .4)), lee * .8);
      w[0] = max(w[0], lee); w[5] = max(w[5], bareY * (1. - mire) * (1. - .4 * stn)); w[6] = max(w[6], stn * .75 * (1. - .6 * mire)); w[7] = max(w[7] * (1. - bareY), mire * 1.1); wet = max(wet, mire * .62); rut = max(rut, mire * .6);
      if (D < 45. && yd.r > .03) { float e = .14; form = vec2(yardAt(xz + vec2(e, 0.)).r - yd.r, yardAt(xz + vec2(0., e)).r - yd.r) * (.055 / e); }
    }
    float hole = 0., rh = 0.;
    if (as < 9.) { // the gravel road: LAND gives its shape, the same the wheels feel
      Road R = roadForm(s, road.y, xz, D); float on = R.on, lv = R.leaves * .92, verge = smoothstep(1.7, 2.3, as) * (1. - smoothstep(2.6, 3.6, as)); rut = max(rut, R.rut * on); hole = R.hole * on; rh = R.h * on;
      for (int i = 0; i < 9; i++) w[i] *= 1. - on; w[5] = on * (1. - R.loose * .75) * (1. - lv) * (1. - R.grassy); w[6] = max(w[6], (on * R.loose * .8 * (1. - lv) + verge * .4) * (1. - R.grassy)); w[0] += on * lv; w[4] += on * R.grassy;
      float ditch = exp(-(as - 5.4) * (as - 5.4)) * smoothstep(.46, .64, n2.r * .6 + texture(uNoise, xz / 61.).b * .4 + (n5.b - .5) * .22); w[7] = max(w[7], ditch * 1.05); for (int i = 0; i < 5; i++) w[i] *= 1. - ditch * .75;
      wet = max(wet, max(ditch * (.6 + .4 * n3.g), R.wet * on * .55) * uWet * 1.6); vec2 ax = rdir / max(length(rdir), 1e-3); form -= (ax * R.slope.x + vec2(-ax.y, ax.x) * R.slope.y) * on;
    }
    w[7] = max(w[7], m.b * 1.4); for (int i = 0; i < 5; i++) w[i] *= 1. - m.b;                                          // dug up
    for (int i = 0; i < 8; i++) w[i] *= 1. - rock; w[8] = rock;
    // read what is present, let the higher detail win where two materials meet
    float size[9] = float[9](1.5, 1.5, 1.3, 2.5, 2.4, 1.2, 2.1, 1.4, 1.9), soften = exp2(mipBias) * (1. + .12 * smoothstep(9., 70., D)), sharp = 3.2 / (.15 + .45 * smoothstep(12., 140., D)), floor_ = exp(.03 * sharp), ws = 0., hh = 0.; vec2 nn = vec2(0.); gC = vec3(0.); gR = 0.;
    vec3 gain[9] = vec3[9](vec3(1.47, 1.58, 1.68), mix(vec3(1.34, 1.30, 1.52), vec3(.95, .92, 1.04), smoothstep(.2, .7, ltF.g)), vec3(1.25, 1.36, 2.3), vec3(.44, .53, .44), vec3(.70, .96, .74), vec3(1.), vec3(1.), vec3(.8), vec3(1.));
    // SPEED: a layer that cannot reach a thirtieth of the strongest one, however high it stands, is not read at all
    float top = 0.; for (int i = 0; i < 9; i++) top = max(top, w[i]); float least = top + .044 - 3.4 / sharp, nf = smoothstep(66., 46., D);
    for (int i = 0; i < 9; i++) if (w[i] > .03 && w[i] + min(w[i] * 4., 1.) * .506 > least) {
      float k = 1. / size[i]; Lay l = layer(i, xz * k, ddx * k * soften, ddy * k * soften, (i < 5 ? n2.r + n1.g : n2.b * 1.4) * 6. + float(i), nf); float q = max(exp((w[i] + l.h * .55 * min(w[i] * 4., 1.)) * sharp) - floor_, 1e-4);
      ws += q; gC += l.c * gain[i] * q; gR += l.r * q; nn += l.n * q * (i == 0 ? 1.25 : i == 5 ? 1.3 : 1.); hh += l.h * q; }
    gC /= ws; gR /= ws; nn /= ws; hh /= ws; float lf = clamp((w[0] + w[2]) * 1.2, 0., 1.), soft_ = clamp(w[0] + w[1] + w[2] + w[3] * .8 + w[4] * .7, 0., 1.);
    // slow changes of tone and hue, the way real ground is never one colour: dull beech and oak here, fresh maple and birch there
    gC *= mix(1., clamp(lumiG(gC) / .145, .42, 1.9), .95 * mix(.45, 1., smoothstep(3., 16., D)) * lf);      /* smaller mips lose the light and dark of single leaves: give it back */
    float brk = (hh - .5) * .9;      // SURFACE: patches of tone end at blades and stones, not in a haze: the relief of the scan pushes their edges about
    float tone = .80 + .24 * n1.b + .16 * n2.r + (n2.a - .5) * .5 * smoothstep(6., 30., D); gC *= tone * mix(1., max(.44 + .60 * n3.b + .52 * n3.r, .25), smoothstep(5., 26., D) * (1. - .55 * smoothstep(60., 300., D))); gC *= mix(vec3(1.), mix(vec3(.94, .97, 1.04), vec3(1.10, .97, .78), smoothstep(.3, .7, n1.g * .6 + n2.g * .4)), lf); { float gr = clamp(w[5] + w[6], 0., 1.); gC = mix(gC, mix(vec3(lumiG(gC)), gC, .88) * vec3(1.10, 1.05, .97), gr); float gf = clamp((w[3] + w[4]) * 1.2, 0., 1.); gC *= mix(1., .62 + .46 * clamp(n3.a + brk * .8, 0., 1.) + .34 * n2.a, gf); gC = mix(vec3(lumiG(gC)), gC, 1. - .16 * gf); gC = mix(gC, gC * vec3(.82, 1.01, .77), gf * smoothstep(.48, .66, n2.g * .6 + n3.b * .4 + brk * .5) * .42); }                  // tufts and greener patches in the grass
    // WOODS: the open field. Pale straw over green aftermath in tussocks half a metre wide, dark between them; swaths of the September mowing with thin rows of old hay (LAND's mown); taller, paler and browner where the mower never came
    float fld = smoothstep(.45, .85, open) * smoothstep(3., 5., rd) * clamp((w[3] + w[4]) * 1.15 - .1, 0., 1.), dell = 0.;
    if (fld > .01) {
      vec2 mw = mown(xz, D); mat2 C = mat2(.8365, -.5480, .5480, .8365); vec2 st = vec2(1.9, .42); vec4 t5 = textureGrad(uNoise, xz * .43, ddx * .43, ddy * .43), t6 = textureGrad(uNoise, (C * xz) * st, (C * ddx) * st, (C * ddy) * st); float det = clamp(lumiG(gC) / (.118 * tone), .35, 2.2), nr = smoothstep(55., 9., D), lump = t5.r * .62 + t5.b * .38;
      float cl = smoothstep(18., 5., D); lump = mix(lump, .5, cl * .72); t5 = mix(t5, vec4(.5), cl * .75); t6 = mix(t6, vec4(.5), cl * .7);      // SURFACE: at one's feet the scan itself is the grass: the soft tussocks of the noise belong to the distance
      float hay = clamp(.62 + (t6.b - .5) * 1.0 * nr + (t6.r - .5) * .8 + (lump - .5 + brk * .4) * .8 + (n1.b - .5) * 1.1 + (n2.g - .5) * .9 + (det - 1.) * .30, 0., 1.); dell = smoothstep(.52, .30, lump + ((det - 1.) * .22 + (hh - .5) * .30) * nr) * nr;      /* SURFACE: the hollows end at blades, not in a haze */
      vec3 fc = mix(vec3(.112, .100, .062), mix(vec3(.158, .139, .083), vec3(.226, .201, .131), t6.g), hay); fc = mix(fc, fc * vec3(1.10, .94, .82), smoothstep(.55, .75, n2.b * .6 + n1.r * .4) * .6); fc = mix(fc, fc * vec3(.74, .98, .56), smoothstep(.52, .74, n1.b * .5 + n3.b * .3 + n2.g * .2) * .40);      // SURFACE: hay nobody cut, gone grey-gold; green only where it is damp
      fc *= vec3(1.035, 1., .97) * pow(det, .8) * (.82 + .36 * t5.a) * (.80 + .40 * n2.r) * (1. - .20 * dell) * mix(1., mw.x, .35); fc = mix(fc, vec3(.232, .213, .132) * mix(1., det, .6), mw.y * .2); fc = mix(fc, gC * (lumiG(fc) / max(lumiG(gC), 1e-3)), cl * .55); gC = mix(gC, fc, fld * .92); nn += (t5.gb - .5) * nr * fld;
      gC *= mix(vec3(1.), mix(vec3(.66, .56, .45), vec3(1.), smoothstep(6., 58., D)), fld);      // WOODS: under standing plants the ground is old thatch in their shade; where they end it takes their colour
    }
    gC = mix(gC, gC * vec3(1.08, .98, .88), (n4.r - .5) * 1.4 * (1. - w[5]));
    gC = mix(gC, vec3(.055, .072, .020) * (.6 + hh * 1.3), fl.g * .8 * smoothstep(.35, .6, n3.b * .6 + hh * .4) * dT); gC *= 1. - .22 * rut; gC *= 1. + clamp(rh * 5., -.35, .12) * dT;      // LAND: the form of the road shows in the shade too
    gC = mix(gC, vec3(.012, .011, .010) * (.7 + hh), m.a * .92 * smoothstep(.1, .4, m.a + ed)); gA2 = mix(.86, .52 + .62 * hh, dT) * (1. - .20 * dell * fld);
    nn += form * dT;
    // water: first the ground drinks and darkens, then the low places fill
    float pool = 0., damp = 0.;
    if (wet + lWet.x + lWet.w > .015) { float flatG = smoothstep(.05, .015, 1. - gBase.y), hollow = n3.b * .55 + n2.b * .45, level = wet * 1.05 - mud * .16 - hh * .8 - .26 + (n3.b - .5) * .7 + lWet.w * ((.7 * rut + 1.3 * hole) * smoothstep(.40, .62, hollow) + (.55 * w[5] + .9 * mud + .35 * w[6] + .16 * lf + .22 * (w[3] + w[4])) * smoothstep(.54, .72, hollow)) * 1.7, por = clamp((gR - .35) / .4, 0., 1.); pool = smoothstep(.04, .20, level) * flatG * dT; damp = clamp(max(wet * 1.4, W * (.75 + .25 * hh)), 0., 1.);
    gC *= mix(1., mix(.62, .50, por), max(damp * .9, pool)); gC = mix(vec3(lumiG(gC)), gC, 1. + .15 * damp * lf); gR = mix(mix(gR, mix(mix(.44, .60, por), .62, mud), damp * .85), .045 + .06 * mud, pool);      /* JOINS: rain stands in the hollows, not on the whole landing; trodden mud is dull */
    pool *= 1. - .85 * clamp((w[3] + w[4]) * 1.3 - .15, 0., 1.); { float rim = smoothstep(-.20, .02, level) * flatG * dT * (1. - pool) * (1. - .7 * clamp(w[3] + w[4], 0., 1.)); gC *= 1. - .34 * rim; gR = mix(gR, .55, rim * .6); }      /* SURFACE: no mirror under standing grass; the ground round a puddle is dark with water */ nn *= 1. - pool * .97; if (pool > .05 && lWet.y > .02 && D < 16.) nn += drops(xz, uTime) * pool * min(lWet.y * 1.6, 1.) * smoothstep(16., 8., D) * .35; }
    // frost sits on what sees the sky
    if (lWet.z > .005) { float fr = min(lWet.z, 1.) * (1. - ltF.r * .85) * (1. - pool) * smoothstep(.25, .75, hh + (n3.g - .5) * .5 + .2) * (1. - rut * .5); gC = mix(gC, vec3(.46, .50, .55), fr * (.22 + .30 * smoothstep(.45, .7, n3.b * .5 + n1.r * .5))); gR = mix(gR, .75, fr); }
    // WORLD: and snow, first in the hollows between the leaves, thinner under crowns, trodden in the ruts
    if (lWet.z > 1.) { float sn = smoothstep(.08, .62, (lWet.z - 1.) * 1.5 * (1. - ltF.r * .45) * (1. - rut * .45) - hh * .42 - (n3.g - .5) * .5 - (n2.b - .5) * .3) * (1. - pool); gC = mix(gC, vec3(.74, .77, .82) * (.93 + .12 * n3.b), sn); gR = mix(gR, .82, sn); nn *= 1. - sn * .72; }
    nn *= mix(.55, 1., dT); gN = normalize(gBase + vec3(nn.x, 0., nn.y)); if (pool > .5) gN = normalize(mix(gN, normalize(vec3(nn.x, 1., nn.y)), pool * .8));
    float gloss = clamp(w[5] + w[6] + w[7] + w[8] + damp + pool, 0., 1.); gR = clamp(gR * 1.05, .04, 1.); gSpec = mix(.35, 1., gloss) * (1. - .74 * damp * (1. - pool)); gA = gA2;                                                                                          // leaves and grass scatter light, they do not shine
    // A low sun does not graze a floor of curled leaves, it shines on their sides and through them.
    float nl = dot(gN, uSunDir), g0 = dot(gBase, uSunDir), toSun = max(dot(-V, normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.), rough_ = soft_ * (1. - pool), want = .20 * smoothstep(-.12, .10, g0) + .34 * max(g0, 0.) + .07 * toSun * smoothstep(-.1, .1, g0);
    want *= .72 + .56 * clamp((nl - g0) * 1.6 + .5, 0., 1.) ; if (nl < .06) { gN = normalize(gN + uSunDir * (.06 - nl) * rough_); nl = dot(gN, uSunDir); } gSun = mix(1., min(want / max(nl, .05), 7.), rough_ * step(.01, nl));
    // what wet leaves and puddles give back of the sky and the wood
    gMir = max(pool, damp * (w[5] + w[6]) * .5 * (1. - mud) * smoothstep(.35, .9, damp)) * step(D, 90.);
    if (damp + pool > .02) { vec3 R = reflect(-V, normalize(mix(gN, gBase, .35))); R.y = abs(R.y); float f = pow(1. - clamp(dot(V, gN), 0., 1.), 5.); vec3 e = mix(ambSet(R, 0.), ambSet(R, 1.) * .85, ltF.r * mix(1., .4, smoothstep(.15, .8, R.y)));
#ifdef RICH
      if (rich > .5) { gPool = pool * step(D, 60.); if (ltNear.w > .5) e = mix(e, ltNear.xyz / max(ltAo, .2), pool); }
#endif
      gGlow += e * (pool * (.022 + .95 * f) + (1. - pool) * damp * (.012 + .16 * f)) * ltAo; }
    float wood = smoothstep(.6, .15, open) * smoothstep(3., 9., rd); asCanopy = smoothstep(uCanopy.x, uCanopy.y, D) * wood;
  }
  if (asCanopy > .001) {
    vec3 c, n; float occ; canopy(P, V, gBase, D, c, n, occ);
    float hi = smoothstep(560., 880., P.y + (n1.r - .5) * 160.), con = smoothstep(.52, .66, n4.g * .6 + n1.b * .4); vec3 dark = vec3(.034, .046, .027) * (.6 + lumiG(c) * 7.); c = mix(c, dark, clamp(hi * .85 + con * .6, 0., .92)); c = mix(c, c * vec3(1.18, .9, .66), smoothstep(.45, .7, n1.g) * .55); c *= .72 + .5 * n4.b; c = max(mix(vec3(lumiG(c)), c, .92), 0.) * .78;
    float field = map ? 0. : smoothstep(.70, .76, n4.r * .75 + n1.g * .25) * smoothstep(.06, .025, 1. - gBase.y) * smoothstep(430., 330., P.y); vec3 hay = vec3(.25, .22, .115) * (.75 + .5 * n1.r); c = mix(c, hay, field); occ = mix(occ, 1., field); n = mix(n, vec3(0., 1., 0.), field); c *= mix(1., .72, lWet.x); c = mix(c, vec3(.5, .55, .62), lWet.z * field * .5);
    vec3 N = normalize(gBase * n.y + vec3(n.x, 0., n.z) * mix(1.1, .7, smoothstep(1500., 7000., D))); gC = mix(gC, c, asCanopy); gN = normalize(mix(gN, N, asCanopy)); gA = mix(gA, farA * occ, asCanopy); gR = mix(gR, 1., asCanopy); gSpec *= 1. - asCanopy;
    if (map) gSun = mix(gSun, 1., asCanopy);                                                                      // FILM: crowns are lit as crowns, not as a floor of leaves; on far land gSun is the shadow of the hills and stays
    float toS = max(dot(-V, normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.); gGlow = mix(gGlow, gC * uSunCol * ((.03 + .12 * toS * toS * toS) * gSun * ltF.a * occ * occ * (1. - field)), asCanopy);   // FILM: only toward the sun, and a third as much: photographed woods have .02 to .17 of the light of the sky above them. // sun coming through the leaves
  }
  gA2 = 1.;                                                                                                       // shade in the hollows takes light from all sides only, never the sun
}
`;
