// Bullet holes, craters, dents and tears of drawn objects (src/fx/wounds.cpp writes the table, at most 3072). A pixel asks one cell of a hash (object, piece, 25 cm) and walks at most 20 of its wounds.
// A hole is a channel: along the look the ray goes down it; if it comes out at the back the pixel is not there, else the wall of the channel is shown. Dents, bent rims and craters turn the surface before it is lit.
#ifndef WOUNDS_HLSLI
#define WOUNDS_HLSLI
#include "scene_surf.hlsli"
#define WOUND_CELLS 256
#define WOUND_NODES (WOUND_CELLS + 16384 * 8)
#define WOUND_ROWS (WOUND_NODES + 32768 * 8)
static const float WCELL = .25f;
uint woundKey(uint o, int3 c) { uint k = hash(o); k = hash(k ^ uint(c.x + 4096)); k = hash(k ^ uint(c.y + 4096)); k = hash(k ^ uint(c.z + 4096)); return k ? k : 1; }
// the same direction in the world: place and rest place of neighbouring pixels say how the object is turned, whatever moves it
struct Turn { float3 lx, ly, ln, wx, wy, wn; float3 inv; };
Turn turnOf(float3 q, float3 P) { Turn t; t.lx = ddx(q); t.ly = ddy(q); t.wx = ddx(P); t.wy = ddy(P); t.ln = cross(t.lx, t.ly); t.wn = cross(t.wx, t.wy); t.ln *= rsqrt(max(dot(t.ln, t.ln), 1e-24f)); t.wn *= rsqrt(max(dot(t.wn, t.wn), 1e-24f)); return t; }
float2 inPlane(float3 v, float3 x, float3 y) { float a = dot(x, x), b = dot(x, y), c = dot(y, y), d = max(a * c - b * b, 1e-24f), e = dot(v, x), f = dot(v, y); return float2(e * c - f * b, f * a - e * b) / d; }
float3 toWorld(Turn t, float3 v) { float2 k = inPlane(v, t.lx, t.ly); return t.wx * k.x + t.wy * k.y + t.wn * dot(v, t.ln); }
float3 toRest(Turn t, float3 v) { float2 k = inPlane(v, t.wx, t.wy); return t.lx * k.x + t.ly * k.y + t.ln * dot(v, t.wn); }
void wounds(inout Surf s, float3 q, uint piece, uint obj, float2 pix, float zPix) {
    ByteAddressBuffer B = BB[NU(dFree)]; float3 P = worldAt(pix * size.zw, zPix); Turn t = turnOf(q, P); float px = max(length(t.lx), length(t.ly)); float3 toEye = normalize(eye.xyz - P);
    uint rings = B.Load(0); if (rings && s.metal > .1f) { [loop] for (uint k = 0; k < min(rings, 4u); k++) { float4 a = asfloat(B.Load4(16 + k * 32)); float2 b = asfloat(B.Load2(32 + k * 32)); float3 d = P - a.xyz; float r = length(d), age = eye.w - b.x; if (r < 2.2f && age >= 0 && age < .8f) s.n = normalize(s.n + d / max(r, .02f) * (a.w * exp(-age * 6 - r * 1.3f) * sin(r * 26 - age * 85))); } }
    int3 cell = int3(floor(q / WCELL)); uint key = woundKey(obj | ((piece + 1) & 255) << 16, cell), at = 0; [loop] for (uint p = 0; p < 8; p++) { uint2 h = B.Load2(WOUND_CELLS + ((key + p) & 16383) * 8); if (h.x == key) { at = h.y; break; } if (!h.x) break; }
    float gone = 0; float3 sum = 0; if (dot(t.wn, toEye) < 0) { t.wn = -t.wn; t.ln = -t.ln; } float3 look = -toRest(t, toEye);
    [loop] for (uint n = 0; n < 20 && at; n++) {
        uint2 node = B.Load2(WOUND_NODES + (at & 32767) * 8); at = node.y; uint a = WOUND_ROWS + (node.x & 4095) * 64; float4 r0 = asfloat(B.Load4(a)), r1 = asfloat(B.Load4(a + 16)), r2 = asfloat(B.Load4(a + 32)); uint2 r3 = B.Load2(a + 48);
        float3 d = r1.xyz, D = q - r0.xyz; float thick = r1.w, h = dot(D, d), R0 = r0.w; uint kind = r3.x & 15, bits = (r3.x >> 4) & 15; float room = .03f + R0; if (h < -room || h > thick + room) continue;
        if (kind == 6) { // blood in cloth: it creeps outwards from thread to thread, slower and slower, and a tongue of it runs down as he stands now
            float born = asfloat(B.Load(a + 56)), age = eye.w - born; if (age < -1) age += 3600; age = max(age, 0); float3 g6 = D - d * h, down = toRest(t, float3(0, -1, 0)); down -= d * dot(down, d); float sd = (r3.x >> 16) * .37f, n1 = noise3(q * 26 + sd), n2 = noise3(q * 90 + sd), n3 = noise3(q * 420); float R6 = r2.w * (.16f + .44f * (1 - exp(-age / 11))), run = r2.w * .42f * (1 - exp(-max(age - 2, 0) / 16)) * (.5f + n1);
            float al = dot(g6, down); g6 -= down * clamp(al, 0, run); float w6 = length(g6) / max(R6 * (1 - .45f * saturate(al / max(run, 1e-3f)) * step(0, al)), 1e-4f) + (n1 - .5f) * .75f + (n2 - .5f) * .35f + (n3 - .5f) * .22f; float m6 = smoothstep(1.05f, .78f, w6) * saturate(1 - abs(h - thick * .5f) / (thick * .5f + .02f) * .2f); if (m6 <= 0) continue;
            float core = smoothstep(.8f, .15f, w6), fresh = exp(-age / 240); float3 red = lerp(float3(.075f, .010f, .007f), float3(.16f, .010f, .008f), fresh); s.color = lerp(s.color, s.color * float3(.42f, .07f, .06f) + red * (.35f + .5f * core), m6 * .94f); s.rough = lerp(s.rough, lerp(.62f, .30f, core * fresh), m6); s.metal *= 1 - m6; continue; }
        float3 e = D - d * h; float thin = 1; if (bits & 2) { float l = clamp(dot(e, r2.xyz) / max(dot(r2.xyz, r2.xyz), 1e-8f), 0, 1); e -= r2.xyz * l; thin = 1 - .55f * sq(2 * l - 1); }   // a tear: a line instead of a point
        float along = kind == 1 ? dot(e, r2.xyz) : 0; bool enters = dot(t.ln, d) < 0; float3 g = e; if (kind == 1) g -= r2.xyz * along * (enters ? .35f : .72f);   // wood opens along its fibres
        float rho = length(g); if (rho > r2.w) continue; float3 u = e / max(length(e), 1e-5f); float seed = (r3.x >> 16) * .37f, na = noise3(u * 2.1f + seed), nb = noise3(u * 6.3f + seed * 1.7f), nc = noise3(q * 160 + seed); float wide = enters ? 1.f : kind == 0 ? 1.45f : kind == 1 ? 1.5f : kind == 2 ? 1.15f : 1.2f;
        float R = R0 * thin * wide * (1 + (na - .5f) * (enters ? .35f : .8f) + (nb - .5f) * (enters ? .2f : .75f)); if (kind == 1) R *= 1 + (noise3(float3((g + r2.xyz * along * .05f) * 300)) - .5f) * (enters ? .4f : .9f);
        float fade = saturate(R0 * 3 / max(px, 1e-6f)); bool through = (bits & 1) != 0; float hole = kind == 3 || (!through && kind != 1) ? 0 : saturate((R - rho) / max(px, 1e-6f) + .5f) * min(1, sq(2.4f * R / max(px, 1e-6f)));
        if (hole > 0) { // down the channel
            float c = dot(look, d) * (enters ? 1 : -1), deep = max(enters ? thick - h : h, 0); bool open = false; if (through && c > .03f) { float3 o = e + (look - d * dot(look, d)) * (deep / c); open = length(o) < R * (deep > .006f ? .92f : 1.6f); }
            if (open || (deep < .004f && through)) { gone = max(gone, hole); continue; }
            float3 wall = kind == 1 ? float3(.115f, .072f, .040f) * (.55f + .9f * nc) : kind == 2 ? s.color * (.45f + .3f * nc) : .035f; float into = saturate((R - rho) / R * 1.8f); s.color = lerp(s.color, wall * (1 - .75f * into), hole); s.occl *= 1 - .85f * hole * into; s.metal *= 1 - hole; s.rough = lerp(s.rough, .95f, hole); sum -= u * (.9f * hole * (1 - into)); continue; }
        float x = max(0, rho - (kind == 3 || (!through && kind != 1) ? 0 : R)) / R0; float side = 0; float3 col = s.color; float metal = s.metal, rough = s.rough, m = 0;
        if (kind == 0) { // sheet metal: pushed in where it enters, torn outwards where it leaves; the paint jumps off the rim
            float star = .5f + .5f * nb; if (through) { side = enters ? -1.15f * exp(-x * .85f) : 1.7f * exp(-x * (.8f + .9f * star)); m = smoothstep(enters ? 1.25f : 1.9f, enters ? .75f : .8f, x + (na - .5f) * 1.1f + (nc - .5f) * .5f); side -= (enters ? .17f : -.10f) * x * exp(-x * x * .05f); /* the sheet gives way far round the hole */ } else { side = -1.5f * x * exp(-x * x * .32f); m = smoothstep(.75f, .35f, x + (na - .5f) * .5f + (nc - .5f) * .4f) * .8f; }
            float edge = through ? smoothstep(.42f, .1f, x) : 0; col = lerp(.40f + .14f * nc, .62f, edge); metal = 1; rough = lerp(.42f, .24f, edge) + (nc - .5f) * .15f; float old = smoothstep(.9f, .5f, abs(x - 1.35f - (na - .5f) * 1.1f) * 1.6f) * .35f; s.color *= 1 - old * fade; s.occl *= 1 - .25f * exp(-x * 1.2f) * fade; if (enters && through) col *= lerp(.45f, 1, smoothstep(.0f, .22f, x)); }
        else if (kind == 1) { // wood: crushed at the entry, long pale splinters where it leaves
            float3 over = e - r2.xyz * along; float strip = noise3(over * 230 + r2.xyz * along * 28 + seed), len = enters ? 1.8f : 3.4f; m = smoothstep(len, len * .7f, x + (strip - .42f) * len * 2.4f) * (enters ? .85f : 1);   /* in strips along the grain, never a ring */ col = lerp(float3(.50f, .355f, .215f), float3(.66f, .52f, .36f), strip) * (enters ? .75f : 1) * lerp(.55f, 1, saturate(x * 2)); metal = 0; rough = .85f; side = (enters ? -.8f : .9f) * exp(-x * 1.3f) + (strip - .5f) * 1.2f * m; }
        else if (kind == 2) { // stone, brick, concrete: a bowl of fresh pale break, dust round it
            float w = rho / R; m = smoothstep(1.06f, .92f, w); float facet = noise3(q * 95 + seed) - .5f; side = m * (-1.05f * w - facet * 1.3f); float grey = lum(s.color); col = lerp(lerp(s.color, grey, .25f) * 1.35f + .05f, s.color * .5f, smoothstep(.38f, .1f, w)) * (.75f + .5f * nc); rough = .95f; metal = 0; s.occl *= 1 - .45f * m * (1 - w * .7f); float halo = smoothstep(2.1f, .95f, w + (na - .5f) * .8f) * (1 - m) * .4f; s.color = lerp(s.color, lerp(s.color, grey, .4f) * 1.2f + .06f, halo * fade); }
        else if (kind == 3) { // thick steel: a bright splash of lead in a shallow bowl
            float w = rho / R; m = smoothstep(1.25f, .7f, w + (nb - .5f) * .9f); side = -1.0f * w * exp(-w * w * 1.1f) + .5f * exp(-sq((w - 1.05f) * 5)); col = lerp(.50f, .22f, smoothstep(.2f, .9f, w)) * (.8f + .4f * nc); metal = 1; rough = .38f + .2f * nc; float streak = smoothstep(3.2f, 1, w + (nb - .5f) * 3.4f) * (1 - m) * .55f; s.color = lerp(s.color, .13f + .1f * nc, streak * fade); s.metal = lerp(s.metal, .8f, streak * .5f * fade); }
        else { side = -.7f * exp(-x * 1.4f); m = smoothstep(.8f, .2f, x) * .5f; col = s.color * .5f; rough = .95f; metal = 0; }
        m *= fade; s.color = lerp(s.color, col, m); s.metal = lerp(s.metal, metal, m); s.rough = lerp(s.rough, rough, m); s.wet *= 1 - .8f * m; sum += u * side * fade; }
    if (gone > ign(pix)) discard;
    if (dot(sum, sum) > 1e-6f) { float l = length(sum); if (l > 2.2f) sum *= 2.2f / l; s.n = normalize(s.n + toWorld(t, sum)); s.rough = sqrt(sqrt(saturate(sq(sq(s.rough)) + .02f * saturate(px * 200)))); }
}
#endif
