// The ground, shared by its shaders: tables, heights, small shape, ruts. src/land/land_draw.cpp fills LandCB.
#ifndef LAND_HLSLI
#define LAND_HLSLI
#include "frame.hlsli"
cbuffer LandCB : register(b2) {
    uint tHeight, tNormal, tKindsA, tKindsB;       // R32F 2049; RG16s; RGBA8 needles grass mud rock; bare gravel moss damp
    uint tRoad, tYard, tNoise, tColor;             // R16 signed metres / 32 + .5; RGBA8 bare wet stone leaves; RGBA8 256; array colour + roughness
    uint tRelief, tFar, tFarN, tStain;             // array normal x, y, height; R32F far heights; far count; RGBA8 blood oil, soot, press, wet
    float4 yard;                                   // xy site, z 1/width, w 1/depth in metres
    float4 stainMap;                               // xy corner, z 1/size, w 1 = there is something
    float4 landMisc;                               // x half of the map, y half of the far map, z 1 = small shape on, w seconds
    float4 splash[8];                              // rings on puddles: x z of a step, a wheel, a bullet; seconds as in landMisc.w when it happened; strength, 0 = none
    float4 holeAt[4], holeTurn[4];                 // where the ground is open over the halls: middle x z, half x z; cos, sin, only ground lower than this, 1 = used
};
#ifndef OWN_DRAW
cbuffer Draw : register(b0) { uint tTiles, atTiles, lower, spare; float4x4 sunVP; };
struct Tile { float2 corner; float cell; float lo; };
Tile tileAt(uint i) { float4 a = asfloat(BB[tTiles].Load4(atTiles + i * 16)); Tile t; t.corner = a.xy; t.cell = a.z; t.lo = a.w; return t; }
#endif
float hAt(int2 i) { return T2[tHeight].Load(int3(clamp(i, 0, 2048), 0)).r; }
float hLinear(float2 p) { p = clamp(p + 1024, 0, 2047.99); int2 i = int2(p); float2 f = p - i; return lerp(lerp(hAt(i), hAt(i + int2(1, 0)), f.x), lerp(hAt(i + int2(0, 1)), hAt(i + 1), f.x), f.y); }
void cubic(float f, out float4 w) { w = float4(f * (-.5 + f * (1 - .5 * f)), 1 + f * f * (-2.5 + 1.5 * f), f * (.5 + f * (2 - 1.5 * f)), f * f * (-.5 + .5 * f)); }
float hSmooth(float2 p) { p = clamp(p + 1024, 0, 2047.99); int2 i = int2(p); float4 a, b; cubic(p.x - i.x, a); cubic(p.y - i.y, b); float r = 0; for (int y = 0; y < 4; y++) r += b[y] * dot(a, float4(hAt(i + int2(-1, y - 1)), hAt(i + int2(0, y - 1)), hAt(i + int2(1, y - 1)), hAt(i + int2(2, y - 1)))); return r; }
float farAt(int2 i) { return T2[tFar].Load(int3(clamp(i, 0, int(tFarN) - 1), 0)).r; }
float farSmooth(float2 p) { p = (p + landMisc.y) * (tFarN - 1) / (2 * landMisc.y); int2 i = int2(floor(p)); float4 a, b; cubic(p.x - i.x, a); cubic(p.y - i.y, b); float r = 0; for (int y = 0; y < 4; y++) r += b[y] * dot(a, float4(farAt(i + int2(-1, y - 1)), farAt(i + int2(0, y - 1)), farAt(i + int2(1, y - 1)), farAt(i + int2(2, y - 1)))); return r; }
void cubicD(float f, out float4 w) { w = float4(-.5 + f * (2 - 1.5 * f), f * (-5 + 4.5 * f), .5 + f * (4 - 4.5 * f), f * (-1 + 1.5 * f)); }          // its slope
float3 farNormal(float2 p) { float s = 2 * landMisc.y / (tFarN - 1); p = (p + landMisc.y) / s; int2 i = int2(floor(p)); float4 a, b, c, d; cubic(p.x - i.x, a); cubic(p.y - i.y, b); cubicD(p.x - i.x, c); cubicD(p.y - i.y, d); float2 g = 0; for (int y = 0; y < 4; y++) { float4 h = float4(farAt(i + int2(-1, y - 1)), farAt(i + int2(0, y - 1)), farAt(i + int2(1, y - 1)), farAt(i + int2(2, y - 1))); g += float2(b[y] * dot(c, h), d[y] * dot(a, h)); } return normalize(float3(-g.x, s, -g.y)); }   // 16 reads
float4 noiseL(float2 uv, float l) { return T2[tNoise].SampleLevel(sWrapSoft, uv, l); }
// The roof of the woods beyond the map: every texel of white noise is a tree of 8 m. lod grows with the cells of the grid, so that rings meet without cracks
float roofBumps(float2 p, float cell, float m) { float l = max(0, log2(cell / 8) + m); return (noiseL(p / 2048 + 64, l).a - .5) * 11 * pow(1.55, l); }
float4 kindsUv(float2 p, out float2 uv) { uv = (p + 1024) / 2048; return 0; }
float roadAt(float2 p) { return (T2[tRoad].SampleLevel(sClamp, (p + 1024) / 2048, 0).r - .5) * 32; }      // signed metres from the middle of the road
// What wheels did to the road: two lanes, holes here and there. x depth in metres (down), y how much of a hole, z lane 0..1
float3 roadForm(float s, float2 p) {
    float a = abs(s), wob = (noiseL(p / 23.0, 0).r - .5) * .34, lane = exp(-sq((a + wob - .80) / .30)), on = smoothstep(3.0, 2.2, a), n = noiseL(p / 11.3 + .3, 0).g, m = noiseL(p / 3.1 + .7, 0).b;
    float hole = smoothstep(.60, .80, n * .62 + m * .38 + lane * .06) * smoothstep(2.3, 1.7, a); return float3(on * (lane * (.022 + .05 * noiseL(p / 31.0, 0).b) + hole * .055 - .02 * smoothstep(.35, .0, a) * n), hole * on, lane * on);
}
// Small shape no map holds: lumps under the leaves, tussocks, ruts. Metres up. cell: size of the grid that asks, so nothing finer than it is added
float smallShape(float2 p, float cell, float4 A, float4 B) {
    float s = roadAt(p), off = smoothstep(2.4, 3.6, abs(s)), k = saturate(1.6 - cell * 2.2) * landMisc.z; if (k <= 0) return 0; float3 rf = abs(s) < 3.2 ? roadForm(s, p) : 0;
    float l0 = max(0, log2(cell * 256 / 2.9)), l1 = max(0, log2(cell * 256 / .83)); float a = noiseL(p / 2.9, l0).r - .5, b = noiseL(p / .83 + .31, l1).g - .5;
    float soft = 1 - .8 * max(B.x, A.w); float h = (a * .060 + b * .020) * soft * off * (1 - .5 * A.y); return (h - rf.x * landMisc.z) * k;
}
#endif
