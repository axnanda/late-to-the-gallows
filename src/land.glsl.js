// What the ground shader has to know about land.js: how near water is, wheel tracks, mud, bare ledge, and the exact shape of a gravel road.
// Uniform: uLand (land.map, 2 m cells, linear). Needs nothing else. The washboard is the one the vehicles feel (src/vehicles/world.js).
export const LAND_GLSL = `
uniform sampler2D uLand;
// x metres to the edge of the nearest water (below 0: under it; 12 = far), y metres to the middle of the nearest old track (8 = none), z mud and standing water 0..1, w bare granite 0..1
vec4 landAt(vec2 xz) { vec4 t = texture(uLand, (xz + 1025.) * vec2(1. / 2050., .5 / float(textureSize(uLand, 0).y))); return vec4(t.r * 255. / 16. - 4., t.g * 255. / 32., t.b, t.a); }
// SURFACE: how the yard is used (farm/use.js): x bare and trodden, y mud, z gravel and washed stones, w blown leaves. 0 outside the farm; the picture lies below the 1025 rows of the hill.
bool inYard(vec2 xz) { vec2 q = xz - vec2(-80., 400.); return abs(q.x * .72 - q.y * .694) < 61.5 && abs(-q.x * .694 - q.y * .72 - 8.) < 53.5; }
vec4 yardAt(vec2 xz) { vec2 q = xz - vec2(-80., 400.), p = vec2(q.x * .72 - q.y * .694 + 62., -q.x * .694 - q.y * .72 + 46.) * 4., r = clamp(min(p, vec2(496., 432.) - p) * .125, 0., 1.); return textureLod(uLand, (vec2(0., 1025.) + clamp(p, vec2(.5), vec2(495.5, 431.5))) / vec2(textureSize(uLand, 0)), 0.) * min(r.x, r.y); }
float ldSq(float x) { return x * x; }                                                                                                                                                          // pow() of a negative number is not defined on every chip
struct Road { float on, rut, wash, loose, grassy, leaves, hole, wet, h; vec2 slope; };   // on: inside the gravel; h metres above the plain surface; slope: d h / d (side, along)
float lndN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 a = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
// Height of the road's own form at side metres from the middle, along metres down the road.
float roadShape(float s, float y, float far, vec3 slow, out float rut, out float wash, out float hole) {
  float a = abs(s), wob = (slow.x - .5) * .22, t = a - .80 - wob, two = slow.y - .5; rut = exp(-t * t / .045);
  float h = -.050 * s * s / 5. - .038 * rut * (.45 + 1.1 * slow.z) + .014 * exp(-ldSq((a - .8) / .42)) * two + .012 * exp(-ldSq((a - 1.55) / .3)) + .010 * exp(-s * s / .06) + (lndN(vec2(s * 1.9, y * .8)) - .5) * .022;
  float k = clamp(sin(y * .093) * 1.6 + sin(y * .031 + 1.) * .8 + .1, 0., 1.) * smoothstep(3., 2., a); wash = k * far; h += sin(y * 10.1 + s * .5) * .011 * wash * (.55 + .6 * rut);
  vec2 c = vec2(s + 20., y) / vec2(1.7, 3.1), i = floor(c); float r1 = fract(sin(dot(i, vec2(41.3, 289.1))) * 9713.7), r2 = fract(r1 * 57.31), r3 = fract(r1 * 911.7); vec2 d = (fract(c) - .5 - (vec2(r2, r3) - .5) * .5) * vec2(1.7, 3.1); float big = .20 + .28 * r3, on = step(.80, r1) * smoothstep(2.3, 1.7, a); hole = on * smoothstep(big, big * .35, length(d) + (lndN(vec2(s, y) * 5.) - .5) * .12); h -= hole * .075;
  return h; }
Road roadForm(float s, float y, vec2 xz, float D) {
  Road o; float a = abs(s), far = smoothstep(60., 25., D), r1, w1, h1, r2, w2, h2, e = .04; /* SPEED: slow changes along the road are asked once, not for each of the three heights */ vec3 slow = vec3(lndN(vec2(y * .11, s > 0. ? 3. : 7.)), lndN(vec2(y * .043, 11.)), lndN(vec2(y * .21, 5.))); o.h = roadShape(s, y, far, slow, o.rut, o.wash, o.hole); o.slope = D < 70. ? vec2(roadShape(s + e, y, far, slow, r1, w1, h1) - o.h, roadShape(s, y + e, far, slow, r2, w2, h2) - o.h) / e : vec2(-.02 * s, 0.);
  float edge = (lndN(xz * .9) - .5) * .8 + (lndN(xz * .23) - .5) * .7; o.on = 1. - smoothstep(1.95, 2.75, a + edge);
  float patchy = lndN(vec2(s * 1.1 + 9., y * .19)), bits = lndN(vec2(s * 4.7, y * 2.9)); o.loose = clamp(exp(-s * s / .10) * .75 + smoothstep(1.15, 1.75, a) * .8 - o.rut * 1.1 + (lndN(vec2(s * 2.2, y * .7)) - .5) * .9 + (patchy - .45) * 1.5 + (bits - .5) * .5, 0., 1.) * o.on;       // stones the wheels throw aside
  o.grassy = exp(-ldSq(s + (lndN(vec2(y * .6, 23.)) - .5) * .3) / .035) * smoothstep(.62, .85, lndN(vec2(y * .05, 21.))) * smoothstep(.42, .74, lndN(vec2(s * 5., y * 1.7)) * .6 + lndN(vec2(s * 2. + 5., y * .45)) * .4) * .55;                                                                                                                       // a green crown where few drive
  float wind = lndN(vec2(y * .16, 31. + sign(s) * 3.)); o.leaves = clamp(exp(-ldSq((a - 2.15 - .25 * wind) / .42)) * (.35 + 1.1 * wind) + exp(-s * s / .05) * smoothstep(.45, .8, lndN(vec2(y * .4, 41.))) * .5 + smoothstep(.60, .84, lndN(xz * .31 + 7.) * .55 + bits * .2 + lndN(xz * 1.3) * .25) * .6 - o.rut * .9 * smoothstep(.2, .7, lndN(vec2(y * .5, 61.))), 0., 1.);   // blown into rows along the edge and between the wheels
  o.loose *= 1. - o.grassy; o.wet = clamp(o.hole + o.rut * smoothstep(.62, .82, lndN(vec2(y * .067, 51.))), 0., 1.); return o; }
// A field that was mown in September: swaths 2.3 m wide, laid to and fro, with a thin row of old hay between two of them. x: tone (times the colour), y: straw 0..1. Fades out by itself.
vec2 mown(vec2 xz, float D) {
  float a = .58, bend = (lndN(xz * .011) - .5) * 9.; vec2 q = vec2(cos(a) * xz.x + sin(a) * xz.y + bend, -sin(a) * xz.x + cos(a) * xz.y); float u = q.x / 2.3, i = floor(u), f = fract(u) - .5, way = mod(i, 2.) * 2. - 1., near = smoothstep(160., 45., D);
  float row = exp(-ldSq((abs(f) - .5) / .09)) * smoothstep(.35, .7, lndN(vec2(i * 3.7 + step(0., f), q.y * .55))), tuft = lndN(vec2(q.x * 2.6, q.y * .9)) * .6 + lndN(q * 5.3) * .4, bare = smoothstep(.70, .86, lndN(xz * .17 + 31.) * .7 + tuft * .3);
  return vec2(1. + near * (way * .085 + (tuft - .5) * .42 * smoothstep(60., 12., D) + (lndN(vec2(i * 1.9, q.y * .12)) - .5) * .22 - bare * .22), clamp(row * .75 + bare * .35, 0., 1.) * near); }
`;
