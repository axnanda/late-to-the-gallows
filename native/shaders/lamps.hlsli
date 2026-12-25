// The lamps of this picture (src/render/scene.h LampRow, 64 bytes): Lamp l = lampAt(i), i < count.z. Their shape, their falloff, their shadows.
#ifndef LAMPS_HLSLI
#define LAMPS_HLSLI
#include "frame.hlsli"
#define LAMP_SLOTS 12
float landOver(float3 p) { if (!tabE.x) return -1; float2 q = (p.xz - landMap.xy) * landMap.z; return any(q <= 0) || any(q >= 1) ? -1 : T2[tabE.x].SampleLevel(sClamp, q, 0).x - p.y; }   // metres of earth over p; < 0: above the ground
struct Lamp { float3 p; float range; float3 color; float radius; float3 dir; float cosOut; float cosIn; uint shadow /* < LAMP_SLOTS: has a map */; float fog; uint id; uint kind /* bit 0 torch, bit 1 headlight, bit 2 hangs under the ground */; };
Lamp lampAt(uint i) { ByteAddressBuffer b = BB[tabA.z]; uint a = i * 64; float4 x = asfloat(b.Load4(a)), y = asfloat(b.Load4(a + 16)), z = asfloat(b.Load4(a + 32)); uint4 w = b.Load4(a + 48); Lamp l; l.p = x.xyz; l.range = x.w; l.color = y.xyz; l.radius = y.w; l.dir = z.xyz; l.cosOut = z.w; l.cosIn = asfloat(w.x); l.shadow = w.y & 255; l.kind = w.y >> 8; l.fog = asfloat(w.z); l.id = w.w; return l; }
// How a real torch throws its light (d = away from it). Not a disc with an edge: a hot middle that falls off like a bell, a wide corona round it, and far out the weak spill that comes past the reflector and ends in a soft, uneven rim.
// Faint rings and a slightly lopsided middle are the mirror's own marks. cosIn = half width of the hot middle, cosOut = end of the spill. 1.9 in the middle, .5 where the corona begins, .035 in the spill.
float torchShape(Lamp l, float3 d) {
    float c = dot(d, l.dir); if (c <= l.cosOut) return 0; float3 x = normalize(cross(l.dir, abs(l.dir.y) > .95 ? float3(1, 0, 0) : float3(0, 1, 0))), y = cross(x, l.dir); float2 q = float2(dot(d, x), dot(d, y)); float n = dot(q, q); q *= rsqrt(max(n, 1e-8));
    float two = q.x * q.x - q.y * q.y, twice = 2 * q.x * q.y, three = q.x * (4 * q.x * q.x - 3), five = two * three - twice * q.y * (3 - 4 * q.y * q.y);
    float r = sqrt(max(1 - c, 0) / max(1 - l.cosIn, 1e-5)); r *= 1 + (.045 * two + .03 * three + .02 * five) * saturate(r);
    float hot = 1.45 * exp(-r * r * 1.1), corona = .45 * exp(-r * r * .11), rim = (c - l.cosOut) / max(1 - l.cosOut, 1e-4) + .035 * two + .025 * five; float spill = .040 * sq(smoothstep(.0, .85, rim)) * (1 + .15 * sin(rim * 21) * smoothstep(.1, .3, rim)) /* it goes out slowly over 25 degrees: the ground at his feet has no edge */;
    return (hot + corona) * (1 + .055 * sin(r * 6.5) * exp(-r * .35)) + spill; }
// A headlight, dipped: wide to both sides, cut off just under the horizon, the cut rises to the right; a little stray light above it
float headShape(Lamp l, float3 d) {
    float3 x = normalize(cross(l.dir, float3(0, 1, 0))), y = cross(x, l.dir); float f = dot(d, l.dir); if (f <= .15) return 0; float a = dot(d, x) / f, e = dot(d, y) / f; float cut = .008 + .16 * saturate(a - .02) * step(a, .30) + .045 * step(.30, a) - .01 * saturate(-a), over = e - cut;
    float down = over > 0 ? exp(-sq(over / .010)) : exp(-sq(over / .13)) * .75 + .25 * exp(-sq(over / .35)), wide = .62 * exp(-sq(a / .16)) + .38 * exp(-sq(a / .55));
    return 1.7 * wide * down + .012 * saturate(1 - abs(a)) * saturate(1 - e * 1.5) * (f > .3); }
// light that arrives at p from l, in lux, before the cosine; L = direction towards the lamp
float3 lampLight(Lamp l, float3 p, out float3 L) {
    float3 d = l.p - p; float r2 = max(dot(d, d), sq(max(l.radius, .01))); float r = sqrt(r2); L = d / r; float w = sq(saturate(1 - sq(r2 / sq(l.range)))); if (w <= 0 || ((l.kind & 7) == 4 && l.cosOut < -.99 && p.y > l.p.y + (l.dir.y > 1 ? floor(l.dir.y / 512) / 16 : 2.5))) return 0;   // a lamp in a hall under the ground does not light the meadow above it; dir.y holds how far up its room goes (draw.cpp walls()): with 2.5 m for all, every high roof stayed a black lid
    if (!(l.kind & 3) && l.cosOut < -.99 && l.dir.y > 0 && (l.shadow >= LAMP_SLOTS || L.y < .32) /* no map, or beside it */) { float3 hi = floor(l.dir / 512), lo = l.dir - hi * 512; if (any(d * 16 > lo) || any(-d * 16 > hi)) return 0; }   // the walls of its room (draw.cpp, walls): what lies behind them is dark
    float c = l.kind & 1 ? torchShape(l, -L) : l.kind & 2 ? headShape(l, -L) : l.cosOut < -.99 ? 1 : sq(saturate((dot(-L, l.dir) - l.cosOut) / max(l.cosIn - l.cosOut, 1e-3))); return l.color * (w * c / (r2 + ((l.kind & 3) ? .10 : 0))); }   // a beam leaves a glass as wide as a hand, not a point: the sights right before it are lit, not white
// ---- shadows. A slot is 80 bytes: world -> map, then x near plane (0 = no map), y how far beside the surface one asks, z half width of the lamp in the map at one metre, w smallest difference
struct Slot { float4 r0, r1, r2, r3, info; };
Slot slotAt(uint slot) { ByteAddressBuffer b = BB[tabH.y]; uint a = tabH.z + slot * 80; Slot s; s.r0 = asfloat(b.Load4(a)); s.r1 = asfloat(b.Load4(a + 16)); s.r2 = asfloat(b.Load4(a + 32)); s.r3 = asfloat(b.Load4(a + 48)); s.info = asfloat(b.Load4(a + 64)); return s; }
bool inMap(Slot k, float3 q, out float3 at) { float4 h = k.r0 * q.x + k.r1 * q.y + k.r2 * q.z + k.r3; at = 0; if (k.info.x == 0 || h.w < .01) return false; float3 s = h.xyz / h.w; at = float3(s.xy * float2(.5, -.5) + .5, s.z); return all(abs(s.xy) < .985); }
// one read: for haze, dust, smoke
float lampLit(uint slot, float3 p) { if (slot >= LAMP_SLOTS || !tabH.x) return 1; float3 at; if (!inMap(slotAt(slot), p, at)) return 1; return TA[tabH.x].SampleCmpLevelZero(sShadow, float3(at.xy, slot), at.z * 1.004 + 2e-5); }
// Soft edge that grows with the distance between what throws the shadow and what it falls on: four looks for the thing, then `reads` compared ones as wide as the lamp is seen past it
float lampShadow(uint slot, float3 p, float3 n, float3 L, float noise, uint reads) {
    if (slot >= LAMP_SLOTS || !tabH.x) return 1; Slot k = slotAt(slot); float3 at; if (!inMap(k, p + (n + L) * k.info.y, at)) return 1; float need = at.z * 1.002 + k.info.w, tt = noise * 6.283, sn, cs; Texture2DArray<float4> maps = TA[tabH.x];
    float seek = clamp(k.info.z * at.z / k.info.x * 2.5, 1.5 / 1024, .03), sum = 0, m = 0; for (uint i = 0; i < 4; i++) { float r = sqrt((i + .5) / 4) * seek; sincos(i * 2.39996 + tt, sn, cs); float z = maps.SampleLevel(sPoint, float3(at.xy + float2(cs, sn) * r, slot), 0).x; if (z > need) { sum += z; m++; } }
    float wide = clamp(m > 0 ? k.info.z * max(sum / m - at.z, 0) / k.info.x : 0, 1.1 / 1024, .035), lit = 0;
    for (uint j = 0; j < reads; j++) { float r = sqrt((j + .5) / reads) * wide; sincos(j * 2.39996 + tt, sn, cs); lit += maps.SampleCmpLevelZero(sShadow, float3(at.xy + float2(cs, sn) * r, slot), need); } return lit / reads; }
#endif
