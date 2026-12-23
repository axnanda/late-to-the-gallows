// LENS: shaders of the picture chain, from the finished light of the scene to the screen. src/gfx/lens.js drives them.
// Order: DOWN x 9 -> GRID, GRID2 x 2, WIDE (what is bright and dark round every place) -> UP x 8 -> EXPOSE (+ how much of sun and lamps is seen) -> SOFT_A, SOFT_B (only when something is out of focus) -> FILM.
// Which reference each step follows: wiring/LENS.md. Every step is exactly neutral at strength 0.
import { DEPTH } from '../gfx.glsl.js';

// ---- light that the lens, or the eye, scatters. Every step mixes, none adds: no light is made, no threshold. ----
export const DOWN = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float first;
vec4 k(vec2 a, vec2 b, vec2 c, vec2 d) { return vec4((texture(src, vUv + a * px).rgb + texture(src, vUv + b * px).rgb + texture(src, vUv + c * px).rgb + texture(src, vUv + d * px).rgb) * .25, 1.); }
void main() {
  // the first halving, a quarter of the whole price: the smoothing over frames has calmed the picture already, so the middle and four corners do; single glints are held back by their own brightness
  if (first > .5) { vec3 s = vec3(0.); float t = 0.; for (int i = 0; i < 5; i++) { vec2 e = i > 3 ? vec2(0.) : vec2(i & 1, i >> 1) * 2. - 1.; vec3 c = texture(src, vUv + e * px).rgb; float w = (i > 3 ? 2. : 1.) / (1. + lumi(c) * .25); s += c * w; t += w; } o = vec4(max(s / t, 0.), 1.); return; }
  vec3 r = k(vec2(-1, -1), vec2(1, -1), vec2(-1, 1), vec2(1, 1)).rgb * .5 + (k(vec2(-2, -2), vec2(0, -2), vec2(-2, 0), vec2(0, 0)).rgb + k(vec2(2, -2), vec2(0, -2), vec2(2, 0), vec2(0, 0)).rgb + k(vec2(-2, 2), vec2(0, 2), vec2(-2, 0), vec2(0, 0)).rgb + k(vec2(2, 2), vec2(0, 2), vec2(2, 0), vec2(0, 0)).rgb) * .125; o = vec4(max(r, 0.), 1.); }`;
// The way up is laid over the finer picture with the blend's constant alpha: finer * (1 - a) + wider * a. So the whole always adds up to one, whatever share each width has.
export const UP = `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float few;
void main() {
  // the two largest steps cost as much as all the others ten times: four reads between the points in place of nine on them, nearly the same smooth hill
  if (few > .5) { vec3 r = vec3(0.); for (int i = 0; i < 4; i++) r += texture(src, vUv + (vec2(i & 1, i >> 1) - .5) * 1.1 * px).rgb; o = vec4(r * .25, 1.); return; }
  vec3 r = texture(src, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; r += texture(src, vUv + d * px).rgb; r += 2. * texture(src, vUv + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * px).rgb; } o = vec4(r / 16., 1.); }`;

// ---- what is bright and what is dark round each place ----
// 64 x 36 places, 16 steps of brightness (a stop and a bit each, -9 to +7), laid out four by four in one picture. r: sum of stops (+9), g: how much was counted.
const CELLS = `
const vec2 GS = vec2(64., 36.);
float stops(vec3 c) { return clamp(log2(max(lumi(c), 1e-6)) + 9., 0., 16.); }`;
export const GRID = CELLS + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), G = ivec2(GS), t = p / G; float s = float(t.y * 4 + t.x); vec2 u = vec2(p - t * G), r = vec2(0.);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { float l = stops(texture(src, (u + (vec2(x, y) + .5) / 3.) / GS).rgb), w = max(0., 1. - abs(l * .9375 - s)); r += vec2(l, 1.) * w; }
  o = vec4(r / 9., 0., 1.); }`;
// The second time (down) without the neighbouring steps, and the very wide mean goes along in blue: one read less for every point of the picture.
export const GRID2 = CELLS + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, wideTex; uniform vec2 dir;
void main() { ivec2 p = ivec2(gl_FragCoord.xy), G = ivec2(GS), t = p / G, u = p - t * G, d = ivec2(dir); int s = t.y * 4 + t.x; vec2 r = vec2(0.); float W[3] = float[3](6., 4., 1.);
  int Z = d.x; for (int z = -Z; z <= Z; z++) { int k = s + z; if (k < 0 || k > 15) continue; ivec2 b = ivec2(k & 3, k >> 2) * G; vec2 q = vec2(0.); for (int i = -2; i <= 2; i++) q += texelFetch(src, b + clamp(u + d * i, ivec2(0), G - 1), 0).rg * W[abs(i)]; r += q * (z == 0 ? 2. : 1.); }
  o = vec4(r / (d.x > 0 ? 64. : 32.), d.x > 0 ? 0. : texture(wideTex, (vec2(u) + .5) / GS).r, 1.); }`;
// The same without steps of brightness and very wide: a tenth of the picture to each side.
export const WIDE = CELLS + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src;
void main() { float s = 0., w = 0.; for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++) { vec2 d = vec2(x, y); float a = exp(-dot(d, d) * .085); s += stops(textureLod(src, clamp(vUv + d * .028 * vec2(1., 1.78), .004, .996), 0.).rgb) * a; w += a; } o = vec4(s / w, 0., 0., 1.); }`;

// ---- the eye, or the meter of the camera ----
// EYES: light adaptation, the only place where it happens. Point 0: r: exposure now, g: how bright it is, b: the slow part (stops), a: the camera's hunting.
// Eyes: into the light 63 % in .4 s. Into the dark the pupil gives 1.2 stops in a second and a half, the rest comes in twelve seconds, and one bright lamp takes it away again. shut: how much a roof takes (1 open sky .. 3.2).
// The body camera: strong, sure of itself and late: it waits until it is .35 stop wrong, then runs there and a little too far.
// LENS: point 1: r: how far bright and dark lie apart in the picture (stops, smoothed). Points 2 to 7: how much of the sun and of five lamps is seen, 0..1: branches, posts and people take their part away.
export const EXPOSE = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, prev; uniform float dt, shut, cam, asp; uniform vec4 lEye; uniform vec4 glP[6];
vec2 at(int x, int y) { return (vec2(x, y) + .5) / vec2(12., 8.); } float at1(vec2 u) { return log(clamp(lumi(textureLod(src, u, 0.).rgb), .004, 60.)); }
void seen(int i) { vec4 g = glP[i], p = texelFetch(prev, ivec2(i + 2, 0), 0); float want = 0.; ivec2 S = textureSize(depth, 0);
  if (g.z < 0.) want = -1. - g.z; else { for (int k = 0; k < 20; k++) { float r = sqrt((float(k) + .5) / 20.) * g.z, a = float(k) * 2.39996; vec2 u = g.xy + vec2(cos(a) / asp, sin(a)) * r; if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) continue; float d = texelFetch(depth, ivec2(u * vec2(S)), 0).r; want += (g.w > 0. ? ISSKY(d) || lin(d) > g.w : ISSKY(d)) ? .05 : 0.; } }
  float v = p.r; if (!(v >= 0.) || dt < 0.) v = want; o = vec4(v + (want - v) * (1. - exp(-max(dt, 0.) * 16.)), 0., 0., 1.); }
void main() { int me = int(gl_FragCoord.x); if (me > 1) { seen(me - 2); return; }
  if (me == 1) { float m = 0., q = 0., w = 0.; for (int y = 0; y < 8; y++) for (int x = 0; x < 12; x++) { float l = log(clamp(lumi(textureLod(src, at(x, y), 0.).rgb), .0004, 60.)); m += l; q += l * l; w += 1.; } m /= w; float r = min(sqrt(max(q / w - m * m, 0.)) * 1.4427, 4.), p = texelFetch(prev, ivec2(1, 0), 0).r; if (!(p > 0.) || dt < 0.) p = r; o = vec4(p + (r - p) * (1. - exp(-max(dt, 0.) * 3.)), 0., 0., 1.); return; }
  float s = 0., w = 0., wide = cam > .5 ? 9. : 5.; for (int y = 0; y < 8; y++) for (int x = 0; x < 12; x++) { vec2 u = at(x, y); float a = exp(-dot(u - vec2(.5, .42), u - vec2(.5, .42)) * wide) * (u.y < .66 || cam > .5 ? 1. : .5); s += a * min(at1(u), 1.0986); w += a; }
  float L = exp(s / w), e = clamp(pow(lEye.x / L, .64), lEye.y, lEye.z) * shut, t = log2(e); vec4 p = texelFetch(prev, ivec2(0), 0); bool fresh = !(p.r > 0.) || dt < 0.;
  if (cam > .5) { t = log2(clamp(pow(lEye.x / L, .95), lEye.y * .7, e * 1.6)) - .6 * smoothstep(.8, 1.8, texelFetch(prev, ivec2(1, 0), 0).r);           /* against a bright sky a body camera gives up some of the dark */
    if (fresh) { o = vec4(exp2(t), L, 0., 1.); return; }
    float x = log2(p.r), v = p.b, off = t - x, on = p.a > 1.5 ? (abs(off) < .06 && abs(v) < .2 ? 1. : 2.) : (abs(off) > .35 ? 2. : 1.); if (on > 1.5) v += (46. * off - 7. * v) * dt; else v *= exp(-9. * dt); v = clamp(v, -3.4, 3.4); o = vec4(exp2(x + v * dt), L, v, on); return; }
  if (fresh || p.a > 1.2) { o = vec4(e, L, t, 1.); return; }
  float a = p.b, f = log2(p.r) - a; a += (t - a) * (1. - exp(-dt * (t < a ? 2.5 : .083))); float g = clamp(t - a, 0., 1.2); f += (g - f) * (1. - exp(-dt * (g < f ? 2.5 : .67))); o = vec4(exp2(a + f), L, a, 1.); }`;
export const FOCUS = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D prev; uniform float k, focus;
void main() { ivec2 S = textureSize(depth, 0); float z = 3e4; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float d = texelFetch(depth, S / 2 + ivec2(x, y) * S / 60, 0).r; float l = ISSKY(d) ? 3e4 : lin(d); if (l > 1.6 || focus < 0.) z = min(z, l); }
  if (focus > 0.) z = focus; float i = 1. / z, p = texelFetch(prev, ivec2(0), 0).r; if (!(p > 0.) || k > .99) p = i; o = vec4(mix(p, i, k), 0., 0., 1.); }`;

// ---- out of focus ----
// soA: 1 / distance in focus (x < 0: ask FOCUS), points of 1080 a dioptre behind it, before it, most behind. soB: most before it, blades (0 round), how much the barrel cuts the discs toward the corners, turn of the blades.
const COC = `
uniform vec4 soA, soB; uniform sampler2D focTex; float sharpAt() { return soA.x < 0. ? texelFetch(focTex, ivec2(0), 0).r : soA.x; }
float coc(float z, float f) { float d = 1. / z - f; return d > 0. ? min(d * soA.z, soB.x) : max(d * soA.y, -soA.w); }     // + before, - behind what is sharp; radius in 1/1080 of the height
float zat(vec2 u) { ivec2 S = textureSize(depth, 0); float d = texelFetch(depth, clamp(ivec2(u * vec2(S)), ivec2(0), S - 1), 0).r; return ISSKY(d) ? 3e4 : lin(d); }
`;
export const SOFT_A = DEPTH + COC + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform vec2 px;
void main() { float f = sharpAt(), k[4], m = 0.; vec2 u[4]; for (int i = 0; i < 4; i++) { u[i] = vUv + (vec2(i & 1, i >> 1) - .5) * px; k[i] = coc(zat(u[i]), f); if (k[i] > m || m <= 0. && k[i] < m) m = k[i]; }
  vec3 c = vec3(0.); float w = 1e-4; for (int i = 0; i < 4; i++) { float a = max(0., 1. - abs(k[i] - m) * .5) + 1e-3; c += min(texture(src, u[i]).rgb, vec3(300.)) * a; w += a; } o = vec4(c / w, m); }`;
// Three rings of 6, 12 and 18, from the middle out, in the shape of the opening: a pupil is round, a lens has blades, and near the corners its barrel cuts a piece off every disc.
export const SOFT_B = DEPTH + COC + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src; uniform float asp;
float blade(float a) { if (soB.y < 3.) return 1.; float n = 6.28318 / soB.y; return mix(1., cos(n * .5) / cos(mod(a + soB.w, n) - n * .5), .75); }
void main() { vec4 me = texture(src, vUv); vec2 to = vec2(1. / asp, 1.) / 1080., c0 = (vUv - .5) * vec2(asp, 1.); float R = abs(me.a), most = max(soA.w, soB.x), near = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .4; near = max(near, textureLod(src, vUv + vec2(cos(a), sin(a)) * to * soB.x * (i % 2 == 0 ? .95 : .5), 0.).a); }
  R = clamp(max(R, near), 0., most); if (R < .6) { o = vec4(me.rgb, 0.); return; }
  float rot = ign(gl_FragCoord.xy) * 1.047; vec3 s = me.rgb; float w = 1., cov = smoothstep(.7, 2.4, me.a), all_ = 1.;
  for (int g = 1; g <= 3; g++) { int n = g * 6; for (int i = 0; i < n; i++) { float a = 6.28318 * float(i) / float(n) + rot / float(g), r = (float(g) - .15) / 2.85; vec2 e = vec2(cos(a), sin(a)) * blade(a); if (length(e * r + c0 * soB.z) > 1.02 + .0 * r) continue; r *= R; vec4 t = textureLod(src, vUv + e * r * to, 0.); float k = abs(t.a); if (t.a < 0.) k = min(k, max(abs(me.a), me.a > 0. ? k : 0.));      /* what lies behind does not run over what is sharp before it */
      float q = smoothstep(r - 1.2, r + 1.2, k); s += t.rgb * q; w += q; all_ += 1.; cov += q * smoothstep(.7, 2.4, t.a); } }
  o = vec4(s / w, min(1., cov / all_ * 1.7)); }`;

// ---- lens, film and print ----
export const FILM = DEPTH + CELLS + COC + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D src, bloomTex, expTex, softTex, heatTex, noiseTex, gridTex, grainTex; uniform vec2 size; uniform float time, exposure, sharp, aspect; uniform vec4 lEye; uniform vec3 lLift, lGain;
uniform vec4 eyeA, eyeB, eyeC, eyeD; uniform mat3 turn;      // EYES: A bend, softness of the edge (px), focus of near things (px for a dioptre), 1 / distance looked at. B lids 0..1, open time of the turn, white, dark. C smudge: x, y, strength, size. D camera: noise, seed of the blocks, fringe, dirt
// LENS: print_: contrast, its height, colour, falloff. glow: share of scattered light, red rim of film, softness of what is out of focus on or off, grain. loc: how far shade is lifted, light pressed, from how wide a picture on, hue kept. mood: the colours of shade and light for the hour
uniform vec4 print_, glow, loc; uniform vec3 moodA, moodB; uniform vec4 roll;                                       // roll: lines read one after another (x, y), out of breath, blast that runs through you
uniform vec4 glP[6], glC[6], glK; uniform int glN;                                                                  // sun and lamps in your face. P: where on the picture. C: light at the eye. K: law of the eye, its core, even veil, needles
uniform vec4 htA[4], htB[4]; uniform int htN; uniform vec4 drops, mud[5];                                            // heat over fire, barrel, exhaust. Water and mud on the glass of the body camera
#ifdef PLAIN
const float ads = 0., thermal = 0., night = 0., hurt = 0., wet = 0., zoomMask = 0.; const vec4 body = vec4(0.); const vec2 body2 = vec2(0.);            // SPEED: a healthy man with his bare eyes: nearly every frame. A third of the code
#else
uniform float ads, thermal, night, hurt, wet, zoomMask; uniform vec4 body; uniform vec2 body2;
#endif                              // body: pale, faint, daze, pain; body2: cold, pulse
const float FILM_GAIN = .80;                                                                                                   // FILM: with print_ this is the measured fall and rise of a real camera (research/photo.md no. 4)
vec3 agx(vec3 c) {
  c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * c; c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x = c * c, y = x * x; c = 15.5 * y * x - 40.14 * y * c + 31.96 * y - 6.868 * x * c + .4298 * x + .1191 * c - .00232;
  float l = lumi(c); c = pow(max(c, 0.), vec3(print_.x)) * print_.y; c = l + (c - l) * mix(print_.z, 1.15, lEye.w * smoothstep(.30, .58, l));                                        // the print: a little more contrast and colour than the flat curve
  c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c;
  c = pow(max(c, 0.), vec3(2.2)); return clamp(mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c, 0., 1.);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
// LENS: the curve turns fire and sunlit leaves yellow and the blue sky pale (their channels bend toward white one after another). Darkest and brightest channel stay as the curve made them, the one between goes back toward its place in the light that came in.
vec3 sameHue(vec3 was, vec3 c, float k) { float a = min(was.r, min(was.g, was.b)), b = max(was.r, max(was.g, was.b)), m = min(c.r, min(c.g, c.b)), M = max(c.r, max(c.g, c.b)); vec3 h = m + (M - m) * clamp((was - a) / max(b - a, 1e-5), 0., 1.); float l0 = lumi(c), l1 = max(lumi(h), 1e-5); return mix(c, min(h * mix(1., l0 / l1, .6), 1.), k * smoothstep(.02, .15, (b - a) / max(b, 1e-5))); }
// LENS: local exposure. How bright is it round here, among what is about as bright as this point (grid) and in general (wide)? What stands in the light is pressed a little; what stands in deep shade is lifted, mild shade hardly (at one stop under the middle a third of the way, at four stops three quarters): lifting all shade alike took the drawing out of grass and bark.
vec2 around(vec2 u, float l) { float s = clamp(l * .9375, 0., 14.999), a = floor(s); vec2 q = clamp(u, .5 / GS, 1. - .5 / GS); vec3 r = mix(texture(gridTex, (q + vec2(mod(a, 4.), floor(a * .25))) * .25).rgb, texture(gridTex, (q + vec2(mod(a + 1., 4.), floor((a + 1.) * .25))) * .25).rgb, s - a); return vec2(r.g > 1e-4 ? r.r / r.g : l, r.b); }          // x: among its like, y: in general
float local(float l, float near_, float wide, float e, float k) { float b = .6 * near_ + .4 * wide - 9. + e; return exp2(clamp(-(b < 0. ? loc.x * -b / (1.5 - b) : loc.y) * b, -2., 2.2) * k * smoothstep(-9.5, -7., l - 9. + e)); }
#if defined(TURN) || defined(CAM)
// EYES: streaks as long as a shutter is open, only in a fast turn or a fast drive, never on your hands. LENS: and on what flies or drives past: each such thing is a box that knows where it was a picture ago
uniform vec4 way, mvR[4], mvV[4]; uniform mat4 mvA[4], mvB[4]; uniform int mvN;
vec2 ran(vec2 uv, float z, out int who) { vec3 p = vpos(uv, z), w = turn * p + way.xyz; who = -1; for (int i = 0; i < 4; i++) { if (i >= mvN) break; if (any(lessThan(uv, mvR[i].xy)) || any(greaterThan(uv, mvR[i].zw))) { if (mvR[i].x < 5.) continue; } vec3 q = abs((mvB[i] * vec4(p, 1.)).xyz); if (max(q.x, max(q.y, q.z)) < 1.05) { who = i; w = (mvA[i] * vec4(p, 1.)).xyz; break; } } return w.z > -.05 ? vec2(0.) : uv - ((w.xy / -w.z / view4.xy - view4.zw) * .5 + .5); }
vec3 streak(vec3 c, vec2 uv, vec2 c0, inout float keen) {
  if (eyeB.y <= .001 && mvN == 0) return c; float z = zat(uv); if (z < 1.3) return c; int me, other = -1; vec2 m = ran(uv, z, me) * (me < 0 ? eyeB.y : mvR[me].x > 5. ? 0. : way.w); if (me >= 0) m *= mix(.35, 1., smoothstep(.02, .16, length(c0 * vec2(aspect, 1.))));      // what you look at stays clear
  float top = me < 0 && eyeB.y < .4 ? 24. : 40., k = size.y / 1080.; if (me < 0) for (int i = 0; i < 4; i++) { if (i >= mvN) break; if (mvR[i].x > 5. || mvV[i].z > z + 1. || any(lessThan(uv, mvR[i].xy)) || any(greaterThan(uv, mvR[i].zw))) continue; vec2 v = mvV[i].xy * way.w; if (length(v * size) > length(m * size)) { m = v; other = i; top = 40.; } }
  float l = length(m * size) / k; if (l > top) { m *= top / l; l = top; } if (l < .8) return c; vec3 a = vec3(0.); float w = 0., j = ign(gl_FragCoord.xy + 7.) - .5;
#ifdef RICH
  int n = rich > .5 ? 14 : 9;
#else
  const int n = 9;
#endif
  for (int i = 0; i < n; i++) { vec2 u = uv + m * ((float(i) + .5 + j) / float(n) - .5); float zz = zat(u), g = zz > 1.3 ? 1. : .02; vec3 t = textureLod(src, u, 0.).rgb; if (other >= 0) { int who; ran(u, zz, who); if (who != other) t = c; } a += t * g; w += g; } keen = 0.; return a / w; }
#endif
void main() {
  vec2 uv = vUv, px = 1. / size, c0 = uv - .5; float lens = 0.; vec2 asp = vec2(aspect, 1.); float rr = dot(c0 * asp, c0 * asp) * 4. / (aspect * aspect + 1.); c0 *= (1. + eyeA.x * rr) / (1. + eyeA.x); c0 += roll.xy * c0.y; uv = .5 + c0;      // EYES: the bend: the corner stays, the middle comes nearer. LENS: a small camera reads its lines one after another, so what stands leans while it turns
  if (zoomMask > .001) { vec2 a = c0 * vec2(aspect, 1.); lens = length(a) / .46; uv = .5 + c0 * (1. - .03 * zoomMask * lens * lens); }
#ifndef FAST
  // LENS: hot air bends what lies behind it, and only that
  if (htN > 0) { vec2 sh = vec2(0.); float zb = 1e9; for (int i = 0; i < 4; i++) { if (i >= htN) break; vec2 q = (uv - htA[i].xy) * asp / htA[i].zw; if (q.y < -.12 || q.y > 1.3 || abs(q.x) > 1.4) continue; float e = smoothstep(-.12, .06, q.y) * smoothstep(1.3, .2, q.y) * smoothstep(1., .25, abs(q.x) / (.45 + .55 * q.y)), t = time * htB[i].z; if (e < .01) continue;
      vec2 a = vec2((uv.x - htA[i].x) * aspect, uv.y - htA[i].y) / htB[i].w; vec2 n = textureLod(noiseTex, a * vec2(.42, .27) - vec2(0., t * .16), 1.).rg - .5 + (textureLod(noiseTex, a * vec2(1.1, .7) + vec2(.37, -t * .47), 1.).gr - .5) * .6; sh += n * vec2(1. / aspect, .6) * e * htB[i].x; zb = min(zb, htB[i].y); }
    if (dot(sh, sh) > 1e-10 && zat(uv + sh) > zb && zat(uv) > zb) { uv += sh; c0 += sh; } }
  // a blast's pressure runs through you: for a moment nothing stands still
  if (roll.w > .003) { float r = length(c0 * asp); uv += c0 * roll.w * .016 * sin(r * 26. - time * 95.); }
#endif
  float far_ = length(c0 * vec2(1., .8)), out_ = body.y * 1.15; vec2 seen2 = body.z > .01 ? vec2(sin(time * 1.7), cos(time * 1.3) * .6) * .012 * body.z : vec2(0.);
  vec3 c = texture(src, uv + seen2).rgb; if (body.z > .01) c = mix(c, texture(src, uv - seen2).rgb, .5);                  // a blow to the head: one sees double
#ifndef FAST
  if (body.y > .02) c = mix(c, texture(bloomTex, uv).rgb, clamp(out_ * smoothstep(.05, .5, far_ + out_ * .25) * .8, 0., .9));    // sight goes from the edge inward
  float keen = 1.;      // EYES: what has been softened here must not be sharpened against its hard neighbours afterwards: that drew a double line round the gun
  // LENS: what is out of focus comes from the half-size picture, as far as it is out of focus
  if (glow.z > .5) { float f = sharpAt(), k = abs(coc(zat(uv), f)); vec4 s = texture(softTex, uv); float a = max(smoothstep(.7, 2.4, k), smoothstep(.05, .6, s.a)); if (a > .004) { vec2 e = vec2(textureSize(softTex, 0)); e = .75 / e; s = s * .2 + .2 * (texture(softTex, uv + vec2(e.x, e.y * .4)) + texture(softTex, uv + vec2(-e.x, -e.y * .4)) + texture(softTex, uv + vec2(-e.x * .4, e.y)) + texture(softTex, uv + vec2(e.x * .4, -e.y))); c = mix(c, s.rgb, a); keen = 1. - a; } }
  // EYES: you look far, so your hands and the gun are a little soft, and they are soft over what lies behind them
  if (eyeA.z > .01 && glow.z < .5) { vec2 ds = vec2(textureSize(depth, 0)), q = vec2(size.y / size.x, 1.) * eyeA.z * 2.4 / 1080.; float zn = 0.; for (int i = 0; i < 5; i++) { vec2 e = i > 3 ? vec2(0.) : vec2(i & 1, i >> 1) * 2. - 1.; zn = max(zn, texelFetch(depth, clamp(ivec2((uv + e * q) * ds), ivec2(0), ivec2(ds) - 1), 0).r); }
#ifdef REV
    float z0 = lin(zn);
#else
    float z0 = 9.;
#endif
    if (z0 < 1.3) { vec3 a = c; float w = 1., rot = ign(gl_FragCoord.xy) * 6.283, R0 = min(6., eyeA.z * max(0., 1. / z0 - eyeA.w)); float here = lin(texelFetch(depth, ivec2(uv * ds), 0).r), mine = here < 1.3 ? eyeA.z * max(0., 1. / here - eyeA.w) : 0.;
      for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + .5) / 10.) * R0, t = float(i) * 2.39996 + rot; vec2 u = uv + vec2(cos(t), sin(t)) * r * vec2(size.y / size.x, 1.) / 1080.; float zz = lin(texelFetch(depth, clamp(ivec2(u * ds), ivec2(0), ivec2(ds) - 1), 0).r), k = zz < 1.3 ? eyeA.z * max(0., 1. / zz - eyeA.w) : 0., g = smoothstep(r - .7, r + .7, max(k, zz > here ? mine : 0.)); a += mix(c, texture(src, u).rgb, g); w += g; } c = a / 11.; keen = clamp(2. - w, 0., 1.); } }
#if defined(TURN) || defined(CAM)
  c = streak(c, uv, c0, keen);
#endif
  if (sharp > .01 && keen > .01) { vec3 n = texture(src, uv + vec2(0., px.y)).rgb, s = texture(src, uv - vec2(0., px.y)).rgb, e = texture(src, uv + vec2(px.x, 0.)).rgb, w = texture(src, uv - vec2(px.x, 0.)).rgb, lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))); float a = sqrt(clamp(min(lumi(lo), 2. - min(lumi(hi), 2.)) / max(lumi(hi), 1e-3), 0., 1.)); c = clamp(c + (c * 4. - n - s - e - w) * a * sharp * keen * .25 * (1. - ads * .5), lo * .8, hi * 1.2);
#ifdef CAM
    { vec3 q = (c * 4. - n - s - e - w) * .16 * keen; c += clamp(q, -c * .35, c * .35 + .02); }                                                     // a cheap camera draws a line round everything
#endif
    float fade = eyeA.y * smoothstep(.45, 1.05, rr) * keen; if (fade > .01) c = mix(c, (n + s + e + w) * .2 + c * .2, min(fade, 1.)); }                       // EYES: the last third is a little softer
  vec4 ex4 = texelFetch(expTex, ivec2(0), 0); float ex = ex4.r;
#else
  float ex = 1.;
#endif
#ifdef CAM
  { float f = eyeD.z * rr; if (f > .01) { c.r += texture(src, uv + c0 * f * px.y).r - texture(src, uv).r; c.b += texture(src, uv - c0 * f * px.y).b - texture(src, uv).b; }
    vec2 q = (floor(gl_FragCoord.xy * 270. / size.y) + .5) / (270. / size.y) / size; vec3 k = texture(src, .5 + (q - .5) * (1. + eyeA.x * rr) / (1. + eyeA.x)).rgb; float l = lumi(c); c = max(vec3(0.), l + (mix(c, k * l / max(lumi(k), 1e-4), .7) - l) * mix(.9, .72, eyeD.x)); }     // colour in coarse steps
  const float GAIN = .62;                                                                                                       // EYES: the body camera's straight curve is set for this
#else
  const float GAIN = FILM_GAIN;
#endif
  vec3 raw = c; float g0 = lumi(c) * ex;
#ifndef FAST
  vec3 bl = texture(bloomTex, uv).rgb; float share = glow.x + .10 * smoothstep(.7, 1.3, lens) * zoomMask, ga = 1., gb = 1.;
  if (loc.x + loc.y > .001) { float e = log2(ex * exposure * GAIN / .18), k = smoothstep(loc.z, loc.z + .8, texelFetch(expTex, ivec2(1, 0), 0).r); if (k > .003) { float l = stops(c), q = stops(bl); vec2 a = around(uv, l); ga = local(l, a.x, a.y, e, k); gb = local(q, q, a.y, e, k); } }      // the scattered light is pressed by its own brightness (it is as smooth as its surroundings, so nothing has to be read for it), or the glow of the sky would stand as a fringe on every dark window frame
  c = mix(c * ga, bl * gb, share);
  // LENS: the sun and lamps in your face. The picture holds only a sliver of their light; what the eye scatters of all of it falls with the square of the angle, and what covers the lamp takes it away
  if (glN > 0) { float fy = degrees(2. * atan(view4.y)); for (int i = 0; i < 6; i++) { if (i >= glN) break; float see = texelFetch(expTex, ivec2(i + 2, 0), 0).r; if (see < .004) continue; vec2 d = (vUv - glP[i].xy) * asp * fy; float q = dot(d, d), v = glK.x / (q + glK.y + 60. * (1. - see) * (1. - see) * .05) + glK.z;
      if (glK.w > .001 && q < 420.) { float a = atan(d.y, d.x) * .159155, n = textureLod(noiseTex, vec2(a * 2., see * .23 + float(i) * .31), 0.).b * .6 + textureLod(noiseTex, vec2(a * 5., see * .4 + .2), 0.).a * .4; v *= 1. + glK.w * (n - .5) * 2.4 * smoothstep(420., 30., q) * smoothstep(.15, 3., q); }
      c += glC[i].rgb * see * v; } }
#endif
  c *= GAIN * ex * exposure;
#ifndef FAST
#ifndef PLAIN
  // LENS: water and mud on the glass of the body camera, water on your own glasses. It is a centimetre before the lens, so each drop is a soft round spot that shows the whole picture upside down and small; mud is a soft shadow; dust shows only where light meets it
  if (drops.x > .004) { for (int k = 0; k < 2; k++) { float n = k == 0 ? 6. : 11.; vec2 g = (vUv * asp + vec2(k) * .37) * n; float col = floor(g.x), run = k == 0 ? 0. : time * .05 * (.4 + textureLod(noiseTex, vec2(col * .173, .3), 0.).a); g.y += run * n * step(.72, drops.x); vec2 id = floor(g); vec4 r = textureLod(noiseTex, id * .1371 + .19 + float(k) * .41, 0.); float born = fract(r.a * 7.31 + drops.y * (.6 + r.b)); vec2 q = fract(g) - .5 - (r.rg - .5) * .9; float R = (.10 + .26 * r.a) * (1. - .35 * born), m = smoothstep(R, R * .55, length(q)) * smoothstep(1., .75, born) * smoothstep(0., .04, born) * step(1. - drops.x * .62, textureLod(noiseTex, id * .0917 + .63, 0.).a);
      if (m > .003) { vec3 b = texture(bloomTex, clamp(uv - q / R * vec2(.16, .22), .01, .99)).rgb * GAIN * ex * exposure; c = mix(c, b * (1.08 - .5 * smoothstep(.4, 1., length(q) / R)), m * .86); } } }
#ifdef CAM
  for (int i = 0; i < 5; i++) { if (mud[i].w < .01) continue; vec2 q = (vUv - mud[i].xy) * asp / mud[i].z; float a = atan(q.y, q.x), n = textureLod(noiseTex, vec2(a * .3, mud[i].x + mud[i].z * 7.), 0.).r, m = smoothstep(1., .35, length(q) * (.8 + .7 * n)) * mud[i].w; c = mix(c, texture(bloomTex, uv).rgb * GAIN * ex * exposure * vec3(.13, .10, .07), m * .93); }
  if (drops.z > .004) { float d = textureLod(noiseTex, vUv * asp * 1.7, 0.).b, f = textureLod(noiseTex, vUv * asp * 6.1, 0.).b; c += max(texture(bloomTex, .5 + c0 * .6).rgb * GAIN * ex * exposure - .8, 0.) * drops.z * .05 * smoothstep(.45, .85, d * .6 + f * .5); }
#endif
#endif
#endif
  float v = dot(c0 * vec2(1., .85), c0 * vec2(1., .85)); c *= 1. - v * (print_.w + .5 * ads);                                      // lens falloff
  c *= 1. - clamp(smoothstep(.62 - out_ * .62, .80 - out_ * .45, far_ + body2.y * .02) * min(out_ * 1.6, 1.), 0., .97);
  c *= mix(lLift * moodA, lGain * moodB, smoothstep(.1, 1.6, lumi(c)));                                                                         // the weather's own tint, a few percent at most. LENS: and that of the hour
#ifndef FAST
  if (glow.y > .001) { float h = max(lumi(bl) * GAIN * ex * exposure - .9, 0.); c += vec3(1., .24, .04) * min(h, 6.) * glow.y * smoothstep(1.4, .3, lumi(c)); }           // LENS: film only: light that comes back from behind the film marks the red layer once more
#endif
#ifdef CAM
  c *= 1.22; c = mix(c, c * c * (3. - 2. * min(c, 1.)), .25 * step(c, vec3(1.))); c = min(mix(c, .70 + .30 * (1. - exp(-(c - .70) / .30)), step(.70, c)), 1.);                                    // a straight curve that ends: white is white
  {
#else
  { vec3 in_ = c; c = agx(c); if (loc.w > .001) c = sameHue(in_, c, loc.w); }
  {
#endif
    float k = clamp(body.x * .75 + body.y * .4, 0., .9), g = lumi(c); c = mix(c, vec3(g), k); c *= mix(vec3(1.), vec3(.93, .98, 1.06), body2.x * .5); c = mix(c, c * vec3(1.12, .80, .76), body.w * (.10 + .25 * body2.y) * smoothstep(.2, .6, far_)); }     // bled out: grey; cold: a little blue; pain beats at the edge
#ifndef PLAIN
  if (roll.z > .003) { float e = smoothstep(.22, .72, far_ + .05 * body2.y), g = lumi(c); c = mix(c, vec3(g), e * roll.z * .55) * (1. - e * roll.z * (.42 + .25 * body2.y)); vec2 q = floor(vUv * asp * 46.); vec4 n = textureLod(noiseTex, (q + .5) / 256. + floor(time * 1.7 + textureLod(noiseTex, q * .0713, 0.).a) * .1373, 0.); float s = step(.9925, n.a) * smoothstep(.16, .03, length(fract(vUv * asp * 46.) - .5)); c += s * roll.z * roll.z * .22; }      // LENS: out of breath: the edge goes grey and dark in time with the heart, and a few sparks swim
#endif
  if (night > .001) { // image tube: one colour, starved of light, so it is made of sparks; lamps bloom into hard-edged discs; a round window with soft edges
#ifndef FAST
    float L0 = max(ex4.g, 1e-3); vec3 hb = texture(bloomTex, uv).rgb * 3.846;
#else
    float L0 = .06; vec3 hb = raw;
#endif
    vec3 near_ = vec3(.62, .34, .04); float gain = min(.30 / L0, 42.); vec2 e = c0 * vec2(aspect, 1.); float rad = length(e), s = dot(raw, near_), blur = smoothstep(.30, .50, rad);
    s = mix(s, dot(texture(src, uv + px * vec2(2.2, 1.)).rgb + texture(src, uv - px * vec2(2.2, 1.)).rgb + texture(src, uv + px * vec2(-1., 2.2)).rgb, near_) / 3., .45 + .55 * blur);                  // tubes are soft, softer at the rim
    s = s * gain + dot(hb, near_) * gain * .02 + smoothstep(1.2, 5., dot(hb, near_) * gain * .1) * .8;
    vec2 g = gl_FragCoord.xy * 1080. / size.y / 256.; float n = texture(noiseTex, g * .62 + fract(time * vec2(17.3, 11.9))).a * .6 + texture(noiseTex, g * .31 + fract(time * vec2(7.1, 23.7))).a * .4 - .5, starve = clamp(gain / 42., 0., 1.);
    s += n * (.05 + .50 * starve) * sqrt(max(s, .015) + .03); s += step(.9965, texture(noiseTex, g * .5 + fract(time * vec2(3.7, 5.3))).a) * .5 * starve; float hex = .97 + .03 * sin(e.x * 520.) * sin(e.x * 260. + e.y * 450.);
    float y = 1. - exp(-max(s, 0.) * 1.5); y = (.035 + .93 * y) * hex * smoothstep(.495, .470, rad) * (1. - .35 * rad * rad * 4.); c = mix(c, vec3(.60, .92, .86) * y * y * .9 + vec3(.02, .05, .04) * y, night); }
  if (thermal > .001) { // uncooled heat camera, white hot. It sees no light: only the pattern of things is taken from the picture (each point against its surroundings), so lamps and sun do not show. Coarse, grainy, sky black, sunlit and rough things a shade warmer than wet ground, warm bodies glow with a dark rim
    vec2 tr = vec2(384. * aspect * .5625, 384. * .5625) * (1. + .6 * zoomMask), q = uv * tr - .5, f = fract(q), tu = (floor(q) + .5 + f * f * (3. - 2. * f)) / tr, tp = 1. / tr; vec2 ds = vec2(textureSize(depth, 0));
    float amb = 0., sk = 0.; for (int k = 0; k < 4; k++) { vec2 u = clamp(tu + (vec2(k & 1, k >> 1) - .5) * tp * .6, 0., .999); float d = texelFetch(depth, ivec2(u * ds), 0).r; bool sy = ISSKY(d); float z = sy ? 3e4 : lin(d), a = lumi(texture(src, u).rgb), g0 = lumi(texture(bloomTex, u).rgb) * 3.846; a = a / max(a + g0 * .26, 1e-5); amb += sy ? .03 + .05 * (1. - clamp(u.y * 1.4, 0., 1.)) : mix(.16 + .42 * a, .33, smoothstep(40., 700., z)); sk += sy ? 1. : 0.; } amb *= .25;
    float h = texture(heatTex, tu).r, rim = 0.; for (int k = 0; k < 6; k++) { float a = float(k) * 1.0472; rim += texture(heatTex, tu + vec2(cos(a), sin(a)) * tp * 2.2).r / 6.; }
    vec2 cell = floor(uv * tr); float n = texture(noiseTex, cell / 256. + fract(time * vec2(7.3, 3.1))).a - .5, fix_ = texture(noiseTex, cell / 256.).a - .5, col = texture(noiseTex, vec2(cell.x / 256., .5)).a - .5, roll_ = texture(noiseTex, vec2(.5, cell.y / 256. + fract(time * .9))).a - .5;
    float t = mix(amb, .52 + .48 * h, smoothstep(.05, .3, h)); t += (h - rim) * .28; t += n * .055 + fix_ * .018 + col * .020 + roll_ * .014; c = mix(c, vec3(pow(clamp(t, 0., 1.), 2.)), thermal); }
  // LENS: grain has a size and no blotches (a fine blur minus a wide one), sits in the shade and the middle, dies in white, and multiplies: black stays black
  if (glow.w > .001) { float l = pow(lumi(c), .4545), g = texture(grainTex, gl_FragCoord.xy * 1080. / size.y / 256. * .92 + fract(time * vec2(13.7, 9.1))).r * 7.97 - 4., w = l < .13 ? mix(1., 1.65, l / .13) : l < .30 ? mix(1.65, 1., (l - .13) / .17) : l < .60 ? mix(1., .35, (l - .30) / .30) : .35 * (1. - (l - .60) / .40); c *= exp(g * max(w, 0.) * glow.w * (1. - max(thermal, night))); }
  vec3 s = srgb(min(c, 1.)); { float n = ign(gl_FragCoord.xy + floor(time * 60.) * vec2(5.588238, 3.7)) * 2. - 1.; s += sign(n) * (1. - sqrt(1. - abs(n))) / 255.; }                    // one step of dither, last of all, reckoned and not read: no rings in a night sky
#ifdef CAM
  { vec2 g = gl_FragCoord.xy * 540. / size.y; float n = texture(noiseTex, floor(g) / 256. + fract(time * vec2(11.3, 5.7))).a - .5, dk = 1. - smoothstep(.05, .45, lumi(s)); s += n * mix(.02, .085, eyeD.x) * (.4 + .6 * dk); float b = texture(noiseTex, floor(g / 8.) / 256. + eyeD.y).a - .5; s += b * .035 * dk * (.4 + eyeD.x); s = max(s, 0.); s = floor(s * 220. + .5) / 220.; }
#endif
  // EYES: what light leaves in the eye, then the lids
  if (eyeC.z > .003) { vec2 q = (vUv - .5 - eyeC.xy) * asp; float m = exp(-dot(q, q) / (eyeC.w * eyeC.w)) * eyeC.z; s = mix(s, s * vec3(.52, .60, .56) + vec3(.03, .07, .055), m); }
  s = mix(s, vec3(1., .99, .96), eyeB.z); s *= 1. - eyeB.w; if (eyeB.x > .002) { float y = vUv.y - .46, h = mix(.62, -.06, eyeB.x), a = abs(y + .05 * (vUv.x - .5) * (vUv.x - .5)); s *= mix(vec3(.05, .028, .02), vec3(1.), smoothstep(h + .10, h - .12, a)); }
  if (hurt > .001) { float e = smoothstep(.30, .72, length(c0 * vec2(1., .9)) + hurt * .10 + (texture(noiseTex, c0 * .35 + .5).r - .5) * .12); float m = lumi(s); s = mix(s, vec3(m), hurt * .6); s = mix(s, s * vec3(.42, .045, .03), e * hurt * .9); }
  if (zoomMask > .001) { float m = smoothstep(1., .93, lens) * (1. - .5 * smoothstep(.62, 1., lens)); s *= mix(1., m, zoomMask); }
  o = vec4(s, 1.);
}`;

// ---- mirrors ----
// LENS: wet road, puddles, car paint, window panes. Whoever draws something shiny leaves in the alpha of the picture how much of a mirror it is: 1 - .2 * k (a pool .8, plain things 1). At half size: a ray from the eye over the surface (its slope read from the distances round it), 20 steps outward, four back.
// What it meets is laid over the material by the law of Fresnel, and what the material had (its own sky) goes by as much and a little more. What it does not meet keeps the material's own sky, so nothing disappears at the edge of the picture.
export const MIRROR = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D cur; uniform float frame;
float dl(ivec2 p) { float d = texelFetch(depth, p, 0).r; return ISSKY(d) ? 3e4 : lin(d); }
void main() {
  ivec2 S = textureSize(depth, 0), p = min(ivec2(gl_FragCoord.xy) * 2 + ivec2(int(frame) & 1, (int(frame) >> 1) & 1), S - 1); vec4 c = texelFetch(cur, p, 0); float k = (1. - c.a) * 5.; o = vec4(0.); if (k < .04 || k > 1.05) return; float z = dl(p); if (z > 220.) return;
  vec2 px = 1. / vec2(S), uv = (vec2(p) + .5) * px; vec3 P = vpos(uv, z); int r = z < 14. ? 3 : 2; float l = dl(max(p - ivec2(r, 0), ivec2(0))), e = dl(min(p + ivec2(r, 0), S - 1)), b = dl(max(p - ivec2(0, r), ivec2(0))), t = dl(min(p + ivec2(0, r), S - 1)); vec2 q = px * float(r);
  vec3 dx = abs(l - z) < abs(e - z) ? P - vpos(uv - vec2(q.x, 0.), l) : vpos(uv + vec2(q.x, 0.), e) - P, dy = abs(b - z) < abs(t - z) ? P - vpos(uv - vec2(0., q.y), b) : vpos(uv + vec2(0., q.y), t) - P, n = normalize(cross(dx, dy)), up = vec3(0., 1., 0.) * viewM, V = normalize(P);
  float level = dot(n, up), j = ign(gl_FragCoord.xy + 5.588238 * frame), j2 = ign(gl_FragCoord.yx + 3.17 * frame + 41.); bool ground = level > .8; if (ground && k > .93) n = up; else if (dot(n, V) > -.02) return;
  // a wet road is a thousand small mirrors: it smears what stands behind it, most of all upward
  float rough = ground ? (1. - min(k * 1.25, 1.)) : .012; n = normalize(n + (vec3(j2, 0., j) - .5) * viewM * rough * .22); vec3 R = reflect(V, n); float cosV = clamp(-dot(V, n), 0., 1.), F = (ground ? .02 : .04) + .96 * pow(1. - cosV, 5.); F *= min(k * 1.25, 1.); if (F < .012 || dot(R, up) < -.4 && ground) return;
  float s0 = 0., s1 = .06 + .02 * z * (1. + j); vec3 hit = vec3(0.); float a_ = 0.;
  for (int i = 0; i < 20; i++) { vec3 a = P + R * s1; if (a.z > -.1) break; vec2 u = (a.xy / (-a.z * view4.xy) - view4.zw) * .5 + .5; if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) break; float over = -a.z - dl(ivec2(u * vec2(S)));
    if (over > 0. && over < (s1 - s0) * 1.6 + .1) { for (int m = 0; m < 4; m++) { float h = (s0 + s1) * .5; a = P + R * h; u = (a.xy / (-a.z * view4.xy) - view4.zw) * .5 + .5; if (-a.z > dl(ivec2(u * vec2(S)))) s1 = h; else s0 = h; } vec2 v = smoothstep(vec2(0.), vec2(.07), min(u, 1. - u)); a_ = min(v.x, v.y); hit = min(texelFetch(cur, ivec2(u * vec2(S)), 0).rgb, vec3(30.)); break; }
    s0 = s1; s1 = s1 * 1.3 + .05; }
  if (a_ <= 0.) return; o = vec4((hit * F - c.rgb * min(F * 1.6, .9)) * a_, 1.); }`;
export const MIRROR2 = DEPTH + `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D halfT;
void main() { vec2 q = gl_FragCoord.xy * .5 - .5; ivec2 b = ivec2(floor(q)), H = textureSize(halfT, 0) - 1; vec2 f = fract(q); vec3 s = vec3(0.); float w = 1e-3; for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); vec4 t = texelFetch(halfT, clamp(b + c, ivec2(0), H), 0); vec2 g = mix(1. - f, f, vec2(c)); float a = g.x * g.y; s += t.rgb * a; w += a; } if (dot(abs(s), vec3(1.)) < 1e-4) discard; o = vec4(s / w, 0.); }`;
