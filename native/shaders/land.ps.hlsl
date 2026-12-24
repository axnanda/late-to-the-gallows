// What the ground looks like: up to twelve scanned materials at true scale, chosen by the maps of the land, torn at their edges by noise, the higher grain of one lying over the lower grain of the other.
#include "land.hlsli"
struct Lay { float3 c; float r; float2 n; float h; };
static const float SIZE[13] = {2.0, 1.5, 2.0, 3.0, 2.0, 2.51, 2.0, 1.3, 2.9, 1.8, 3.0, 3.15, 230};
Lay read(uint k, float2 uv, float2 dx, float2 dy, float turn, float2 shift) {
    float s, c; sincos(turn, s, c); float2x2 R = float2x2(c, -s, s, c); float3 u = float3(mul(R, uv) + shift, k); float4 a = TA[tColor].SampleGrad(sWrap, u, mul(R, dx), mul(R, dy)), b = TA[tRelief].SampleGrad(sWrap, u, mul(R, dx), mul(R, dy));
    Lay o; o.c = a.rgb; o.r = a.a; float2 n = float2(b.r * 2 - 1, 1 - b.g * 2); o.n = mul(n, R); o.h = b.b; return o;                      // the normal is turned back; y of the picture runs along +z
}
// The same picture never lies twice the same way: a slow noise picks one of many places and turns; where two meet the higher grain wins (a second read only there).
Lay layer(uint k, float2 p, float2 dx, float2 dy, float pick) {
    float z = 1 / SIZE[k]; p *= z; dx *= z; dy *= z; float i = floor(pick), f = pick - i; float3 a = float3(h01(uint(i + 64) * 31 + k * 977), h01(uint(i + 64) * 57 + k * 131 + 5), h01(uint(i + 64) * 91 + k * 17 + 9)), b = float3(h01(uint(i + 65) * 31 + k * 977), h01(uint(i + 65) * 57 + k * 131 + 5), h01(uint(i + 65) * 91 + k * 17 + 9));
    bool two = f > .38 && f < .62; float3 q = f < .62 ? a : b; Lay o = read(k, p, dx, dy, q.z * 6.283, q.xy); if (two) { Lay r = read(k, p, dx, dy, b.z * 6.283, b.xy); f = (f - .38) / .24; f = smoothstep(.25, .75, f + (r.h - o.h) * .8 * (1 - abs(f * 2 - 1))); o.c = lerp(o.c, r.c, f); o.r = lerp(o.r, r.r, f); o.n = lerp(o.n, r.n, f); o.h = lerp(o.h, r.h, f); } return o;
}
// The woods on the hills beyond the map, late in October: bare hardwoods grey as smoke, oaks russet, beeches tan, pine and hemlock nearly black. One crown is a dome in a square of 8 m; far off, where a crown is smaller
// than a pixel, a dome stands for a group of them: hills keep their grain to the horizon, as in a photograph. Two sizes of nine squares each, about 300 sums a pixel, only here.
struct Crown { float3 c; float3 n; float o; };
Crown crowns(float2 xz, float size, float stand, float dry, uint salt) {
    float2 q = xz / size, c = floor(q); float best = -9; uint id = 0; float2 at = 0; float R = 1;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { float2 e = c + float2(x, y); uint k = hash(uint(int(e.x)) * 7919 ^ hash(uint(int(e.y)) + salt)); float2 o = e + .5 + (float2(k & 1023, (k >> 10) & 1023) / 1023 - .5) * .8 - q; float r = .52 + .28 * ((k >> 20) & 255) / 255.0, h = 1 - dot(o, o) / (r * r) + .35 * ((k >> 12) & 255) / 255.0; if (h > best) { best = h; id = k; at = -o / r; R = r; } }
    float a = h01(id), b = h01(id + 71), lit = saturate(best); bool green = a < stand; Crown o; float3 bare = lerp(float3(.082, .070, .060), float3(.125, .108, .094), b), oak = lerp(float3(.105, .058, .030), float3(.165, .092, .044), b), tan_ = lerp(float3(.150, .108, .060), float3(.205, .150, .080), b);
    float k = h01(id + 13); o.c = green ? lerp(float3(.014, .024, .014), float3(.030, .046, .022), b) : k < .54 + .3 * dry ? bare : k < .90 ? oak : k < .985 ? tan_ : float3(.21, .155, .05); o.n = float3(at.x, green ? .75 : 1.25, at.y); o.o = lerp(green ? .22 : .42, 1, lit); return o;
}
// Rings of rain drops on standing water: one drop at a time in each square of 18 cm, two sheets of squares; each ring runs outward for three quarters of a second and fades. More rain, more squares take part.
float2 rings(float2 xz, float time, float rain) {
    float2 o = 0; for (uint k = 0; k < 2; k++) { float2 q = xz / .18 + k * .5, c = floor(q); uint id = hash(uint(int(c.x)) * 7919 ^ hash(uint(int(c.y)) + 31 * k)); float t = time * 1.33 + h01(id), life = frac(t); uint d = hash(id + uint(t)); if (h01(d) > .15 + rain * .75) continue; float2 at = q - c - (.35 + .30 * float2(h01(d + 1), h01(d + 2))); float l = length(at), r = life * .42, w = l - r; o += at / max(l, .02) * cos(w * 60) * exp(-w * w * 420) * (1 - life) * smoothstep(.5, .38, l); }
    return o; }
GOut hills(Surf s, float3 P, float2 dx, float2 dy, Texture2D<float4> NT, float4 n1) {
    float2 xz = P.xz; float4 n0 = NT.Sample(sWrapSoft, xz / 1700 + .13), n4 = NT.Sample(sWrapSoft, xz / 560 + .57); float3 N = farNormal(xz); float shade = -N.z;                                 // north sides hold the hemlock and spruce, hollows too
    float stand = smoothstep(.40, .66, n0.g * .34 + n4.b * .38 + n1.g * .28 + shade * .35 + (P.y - 480) * .0007) * .86 + .05, dry = smoothstep(.35, .7, n4.r * .6 + n0.b * .4 + (P.y - 420) * .001);
    float foot = sqrt(max(length(dx), length(dy)) * max(1e-3, min(length(dx), length(dy)))), l = max(0, log2(foot * 2.2 / 8)), i = floor(l), f = smoothstep(.2, .8, l - i); Crown a = crowns(xz + (n1.rb - .5) * 9, 8 * exp2(i), stand, dry, 11), b = a; if (f > .01) b = crowns(xz + (n1.rb - .5) * 9, 16 * exp2(i), stand, dry, 77);
    float3 c = lerp(a.c, b.c, f), n = normalize(lerp(a.n, b.n, f)); float o = lerp(a.o, b.o, f); c *= .72 + .56 * n1.b; s.color = c; s.n = normalize(N * 1.1 + float3(n.x, n.y * .4, n.z)); s.rough = .95; s.occl = o; s.kind = 1; s.thru = .12; return pack(s);
}
[RootSignature(ROOT)] GOut main(float4 sp : SV_Position, float3 P : P, float inside : I) {
    float2 xz = P.xz, dx = ddx(xz), dy = ddy(xz); float D = distance(P, eye.xyz); Surf s = (Surf)0; s.motion = motionOf(P, P); s.heat = 0; Texture2D<float4> NT = T2[tNoise];
    float4 n1 = NT.Sample(sWrapSoft, xz / 190), n2 = NT.Sample(sWrapSoft, xz / 29 + .37), n3 = NT.Sample(sWrapSoft, xz / 6.3 + .71), n5 = NT.Sample(sWrapSoft, xz / 1.4 + .19);
    if (inside < .5) return hills(s, P, dx, dy, NT, n1);
    float2 muv = (xz + 1024) / 2048; float4 A = T2[tKindsA].Sample(sClamp, muv), B = T2[tKindsB].Sample(sClamp, muv); float2 nt = T2[tNormal].Sample(sClamp, (xz + 1024.5) / 2049).rg; float3 G = normalize(float3(nt.x, sqrt(saturate(1 - dot(nt, nt))), nt.y));
    float rs = roadAt(xz), as_ = abs(rs), near5 = smoothstep(60, 20, D), ed = (n3.g - .5) * .30 + (n5.g - .5) * .30 * near5 + (n2.r - .5) * .16, wetG = wet.x, away = smoothstep(20, 110, D);   // far off nobody sees which grain wins: there the edges between materials are soft mixtures, not coast lines
    // ---- which materials, how much of each
    float grass = smoothstep(.35 - .17 * away, .65 + .17 * away, A.y + ed), rock = smoothstep(.35, .62, A.w + ed * .8), mud = smoothstep(.30, .62, A.z + ed), needle = smoothstep(.30 - .1 * away, .70 + .1 * away, A.x + ed), leafy = 1 - grass, bare = smoothstep(.22, .55, B.x + ed * .7), moss = smoothstep(.55, .80, B.z + ed * 1.1 + (n2.b - .5) * .3), gravel = smoothstep(.3, .6, B.y + ed * .6), damp = B.w;
    float mixl = smoothstep(.44, .74, n1.g * .6 + n2.b * .3 + n3.r * .2), mat = smoothstep(.42, .76, damp * .55 + n2.g * .45 + (n3.b - .5) * .4), green = smoothstep(.24, .86, n1.b * .4 + n2.r * .35 + n3.b * .25 + (n5.b - .5) * .30 * near5);   // green blades stand among the dry ones over a stride or two; no islands
    float w[12] = (float[12])0; w[0] = leafy * (1 - needle) * (1 - mixl) * (1 - mat); w[1] = leafy * needle; w[2] = leafy * (1 - needle) * mixl * (1 - mat) * .8; w[3] = leafy * (1 - needle) * mat; w[4] = grass * lerp(.80, .40, green); w[5] = grass * lerp(.56, .92, green);   // October: dead stalks over what is still green, one through the other
    w[6] = 0; w[7] = mud; w[8] = gravel; w[9] = 0; w[10] = moss * .95; w[11] = bare;
    { float k = (1 - w[7] * .9) * (1 - w[10] * .75) * (1 - w[11] * .8) * (1 - w[8] * .9); for (int i = 0; i < 6; i++) w[i] *= k; w[10] *= 1 - mud; }
    // ---- the yard of the farm: packed earth, mud, gravel, leaves in the lee, at 25 cm
    float2 yp = xz - yard.xy, yq = float2(yp.x * .72 - yp.y * .694, -yp.x * .694 - yp.y * .72) + float2(62, 46); float2 yuv = yq * yard.zw; float puddly = 0;
    if (yard.z > 0 && all(yuv > 0) && yuv.x < .96875 && yuv.y < 1) { float4 y = T2[tYard].Sample(sClamp, yuv); float fine = (n5.g - .5) * .44 * near5 + (n3.b - .5) * .3, b = smoothstep(.36, .56, y.r + fine), m = b * smoothstep(.34, .6, y.g + (n5.r - .5) * .5), g = smoothstep(.3, .55, y.b + (n5.b - .5) * .5), l = smoothstep(.36, .6, y.a + (n5.r - .5) * .5) * (1 - .55 * b);
        for (int i = 0; i < 12; i++) w[i] *= 1 - max(b * .95, l * .8); w[0] = max(w[0], l); w[11] = max(w[11], b * (1 - m) * (1 - .5 * g)); w[6] = max(w[6], g * .8 * (1 - .6 * m)); w[7] = max(w[7], m); puddly = m * .5; }
    // ---- the town road: packed gravel, a crown with grass and leaves, loose stones at the sides, a ditch
    float3 rf = 0; float2 form = 0; if (as_ < 7) {
        float on = smoothstep(2.9, 2.3, as_ + ed * .9), side = smoothstep(1.6, 2.3, as_ + ed) * on, lv = on * smoothstep(.50, .74, n3.r * .55 + n2.g * .45 + side * .30 - .22 * exp(-sq((as_ - .8) / .35)) + (n5.b - .5) * .2), ditch = exp(-sq((as_ - 4.9) / .9)) * smoothstep(.42, .62, n2.r * .6 + n3.b * .4);
        for (int i = 0; i < 12; i++) w[i] *= 1 - on; w[6] = max(w[6], on * (1 - lv) * (.55 + .45 * side)); w[11] = max(w[11], on * (1 - lv) * (1 - side) * .8); w[0] += lv * .8; w[3] += lv * .3 + ditch * .6; w[7] = max(w[7], ditch * .5);
        rf = as_ < 3.2 ? roadForm(rs, xz) : 0; if (as_ < 3.2 && D < 40) { float q = .10; form = float2(roadForm(roadAt(xz + float2(q, 0)), xz + float2(q, 0)).x - rf.x, roadForm(roadAt(xz + float2(0, q)), xz + float2(0, q)).x - rf.x) / q * smoothstep(40, 20, D); } }
    for (int j = 0; j < 12; j++) w[j] *= 1 - rock; w[9] = rock;
    // ---- read what is there: a material that cannot reach a thirtieth of the strongest is not read
    float top = 0; for (int i1 = 0; i1 < 12; i1++) top = max(top, w[i1]); float sharp = 3.4 / (.16 + .45 * smoothstep(12, 140, D)), least = lerp(max(.04, top - .40), top * .12, away), ws = 0, hh = 0, rr = 0; float2 nn = 0; float3 col = 0; float grain = 1 + .35 * smoothstep(8, 60, D);
    [loop] for (uint i2 = 0; i2 < 12; i2++) { [branch] if (w[i2] > least) {
        float2 p = xz, px = dx, py = dy; float4 pl = 0; bool wall = i2 == 9 && G.y < .80 + (n3.a - .5) * .1; if (wall) { bool x = abs(G.x) > abs(G.z); p = x ? P.zy : P.xy; px = ddx_coarse(p); py = ddy_coarse(p); if (x) { px = float2(dx.y, ddx(P.y)); py = float2(dy.y, ddy(P.y)); } else { px = float2(dx.x, ddx(P.y)); py = float2(dy.x, ddy(P.y)); } }
        Lay l = layer(i2, p, px * grain, py * grain, (i2 < 6 ? n2.r + n1.g : n2.b * 1.4) * 6 + i2 * 3); float q = max(lerp(exp((w[i2] - top + (l.h - .5) * .55 * min(w[i2] * 4, 1)) * sharp), w[i2] / top, away), 1e-4); ws += q; col += l.c * q; rr += l.r * q; nn += (wall ? l.n * .6 : l.n) * q; hh += l.h * q; } }
    col /= ws; rr /= ws; nn /= ws; hh /= ws; float lf = saturate(w[0] + w[1] + w[2] + w[3]), gf = saturate(w[4] + w[5]), dT = smoothstep(130, 30, D);
    { float hi = max(0, lum(col) - .11) * lf; col /= 1 + hi * 2; col = lerp(col, lum(col) * float3(1.26, .97, .66), .30 * lf) * lerp(1, .68, lf); { float gl = lum(col); col = lerp(col, lerp(gl.xxx, col, .50) * lerp(float3(1.12, .92, .66), float3(.80, .77, .60), green) * .72, gf); } rr = lerp(rr, max(rr, .84), lf); nn *= 1 - .15 * lf; }                          // dry leaves are dull: no chalk, no gloss
    // ---- slow changes of tone and hue: real ground is never one colour
    float tone = .74 + .28 * n1.b + .22 * n2.r + (n3.b - .5) * .34 * smoothstep(3, 14, D) + (n5.r - .5) * .18; col *= tone; col *= lerp(1, lerp(float3(.93, .97, 1.05), float3(1.08, .98, .84), smoothstep(.3, .7, n1.g * .55 + n2.g * .45)), max(lf, gf * .6)); col = lerp(col, lum(col) * float3(1.10, 1.0, .78), .12 * lf);
    // ---- leaves and thatch lie in heaps and hollows a hand to a stride wide: light and dark of their own, and a slope for the light. Seen to 60 m, where the grain of the scans is long gone: a floor without it is a sheet
    float2 heapN = 0; float soft_ = max(lf, gf * .8) * (1 - rock); if (soft_ > .02 && D < 70) { float fade = smoothstep(70, 30, D) * soft_; const float q = .06; float2 a = xz / .83 + n2.rg * .7, b = xz / 2.7 + .31; float h0 = NT.Sample(sWrapSoft, a).g * .45 + NT.Sample(sWrapSoft, b).r * .55, hx = NT.Sample(sWrapSoft, a + float2(q / .83, 0)).g * .45 + NT.Sample(sWrapSoft, b + float2(q / 2.7, 0)).r * .55, hz = NT.Sample(sWrapSoft, a + float2(0, q / .83)).g * .45 + NT.Sample(sWrapSoft, b + float2(0, q / 2.7)).r * .55;
        heapN = clamp((float2(hx, hz) - h0) / q * .16, -.7, .7) * fade; float low = smoothstep(.56, .34, h0); col *= lerp(1, lerp(1.16, .50, low), fade); col = lerp(col, lum(col) * float3(1.12, .98, .74), low * .4 * fade * lf); }
    col *= lerp(1, saturate(.46 + 1.05 * hh), max(lf, gf * .7) * lerp(.35, .75, smoothstep(40, 6, D))); col *= 1 - .18 * rf.z; col = lerp(col, col * float3(.80, .78, .80), damp * .35 * lf);
    // ---- water. Dry ground is dull, always: threads, crumbs and grit, never a skin. Rain does three things, one after the other: the ground drinks and darkens (soak), then water stands in the hollows (stand, wet.z), and only while it rains or
    // just has rained a film lies on it that mirrors (film). Mud on a dry day is dark and dull. No mirror without rain.
    rr = max(rr, lerp(.84, .70, rock)); float soak = wetG, stand = saturate(wet.z * 1.6 - .04), film = smoothstep(.55, .95, soak) * (1 - .55 * lf) * (1 - .8 * gf), flatG = smoothstep(.05, .012, 1 - G.y), hollow = n3.b * .55 + n2.b * .45;
    float level = mud * .35 + puddly * .5 + damp * .12 + rf.y * .40 + rf.z * .14 + stand * 1.05 - hh * .45 - .82 - .35 * lf + (hollow - .5) * .8, pool = smoothstep(.02, .10, level) * smoothstep(.02, .14, stand) * flatG * dT * (1 - rock) * (1 - .85 * gf), por = saturate((rr - .3) / .5);
    float W = saturate(max(soak * .95, max(max(mud, puddly * 1.6) * lerp(.45, .85, smoothstep(.1, .5, soak)), damp * .45)) * (.75 + .5 * (1 - hh))); col *= lerp(1, lerp(.72, .50, por), max(W * .85, pool)); rr = lerp(rr, lerp(.42, .60, por), film * .8);
    float rim = smoothstep(-.18, .02, level) * smoothstep(.02, .14, stand) * flatG * dT * (1 - pool) * (1 - rock); col *= 1 - .25 * rim; rr = lerp(rr, .62, rim * .5); col = lerp(col, col * .35 + float3(.010, .008, .005), pool); rr = lerp(rr, .05 + .06 * mud, pool);
    // ---- hoar frost on a clear, still, cold night: on grass and on what lies under open sky, first on what stands up; hardly any under the crowns
    if (wet.w > .01) { float ice = wet.w * (1 - pool) * smoothstep(.95, .35, hh * -.6 + .9 - .35 * n3.g) * lerp(.10, 1, saturate(gf + .5 * w[6] + .5 * rock)) * smoothstep(.25, .6, n2.g * .5 + n1.r * .5 + .25 * wet.w); col = lerp(col, float3(.50, .53, .56), saturate(ice) * .24); rr = lerp(rr, .62, saturate(ice)); }
    // ---- stains the game left
    if (stainMap.w > 0) { float2 su = (xz - stainMap.xy) * stainMap.z; if (all(su > .004) && all(su < .996)) { float4 t = T2[tStain].Sample(sClamp, su); float e = (hh - .5) * .5; float bl = smoothstep(.25, .6, t.r + e * step(.05, t.r)), so = smoothstep(.15, .7, t.g + e * step(.05, t.g)), pr = t.b; col = lerp(col, float3(.030, .004, .003) * (.6 + hh), bl * .85); rr = lerp(rr, .32, bl * .6); col = lerp(col, float3(.010, .009, .008) * (.7 + hh), so * .92); rr = lerp(rr, .95, so); col *= 1 - .35 * pr; nn *= 1 - .6 * pr; col = lerp(col, float3(.012, .010, .008), t.a * .8); rr = lerp(rr, .18, t.a * .8); } }
    // ---- the normal: the land's own, the ruts', the grain's
    float nk = lerp(1.15, .7, smoothstep(10, 80, D)); nn = nn * nk * (1 - pool) + form - heapN * (1 - pool); float3 T = normalize(float3(G.y, -G.x, 0)), Bt = cross(T, G); s.n = normalize(G + T * nn.x + Bt * nn.y); if (pool > .3 && wet.y > .03 && D < 24) { float2 g = rings(xz, eye.w, wet.y) * .16 * smoothstep(24, 12, D) * pool; s.n = normalize(s.n + float3(g.x, 0, g.y)); } if (dot(s.n, normalize(eye.xyz - P)) < 0) s.n = normalize(s.n + normalize(eye.xyz - P) * .2);
    s.color = clamp(col, .004, .8); s.rough = saturate(rr); s.occl = lerp(1, saturate(.30 + 1.05 * hh), dT * .9) * lerp(1, .8, gf * .4); s.wet = max(pool, film * .6); return pack(s);
}
