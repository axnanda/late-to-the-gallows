// What every shader of a picture shares: constants, packing, noise, the way back from depth to the world.
// UNITS: metres, lux, nits (cd/m2). HDR targets are PRE-EXPOSED: colour = nits * light.x, so middle grey lands near .18 and 16-bit floats never overflow at noon.
#ifndef FRAME_HLSLI
#define FRAME_HLSLI
#include "bind.hlsli"
#include "frame_cb.h"
static const float PI = 3.14159265;
float sq(float x) { return x * x; } float3 toLin(float3 c) { return c * c; } float3 fromLin(float3 c) { return sqrt(saturate(c)); }   // base colour in the g-buffer: square root
float lum(float3 c) { return dot(c, float3(.2126, .7152, .0722)); }
float3 srgbToLin(float3 c) { return select(c < .04045, c / 12.92, pow(abs(c + .055) / 1.055, 2.4)); } float3 linToSrgb(float3 c) { return select(c < .0031308, c * 12.92, 1.055 * pow(abs(c), 1 / 2.4) - .055); }
float2 octWrap(float2 v) { return (1 - abs(v.yx)) * select(v.xy >= 0, 1.0, -1.0); }
float2 octEnc(float3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.z >= 0 ? n.xy : octWrap(n.xy); }                          // -1..1
float3 octDec(float2 e) { float3 n = float3(e, 1 - abs(e.x) - abs(e.y)); float t = saturate(-n.z); n.xy += select(n.xy >= 0, -t, t); return normalize(n); }
float3 decN(uint p) { return octDec(float2(int2(p << 16, p) >> 16) / 32767.0); }                                                   // res::Vtx.nrm
float4 decT(uint p) { return float4(octDec(float2(p & 0x7fff, (p >> 15) & 0x7fff) / 32767.0 * 2 - 1), p >> 31 ? -1 : 1); }         // res::Vtx.tan
float4 rgba8(uint c) { return float4(c & 255, (c >> 8) & 255, (c >> 16) & 255, c >> 24) / 255.0; }
float trueDepth(float d) { return d > .9 ? (d - .9) * 10 : d; }                                                                     // hands and what they hold are drawn into .9..1 (render/draw.cpp), so nothing of the world cuts them; nothing else comes so near
float3 worldAt(float2 uv, float depth) { depth = trueDepth(depth); float4 p = mul(invViewProj, float4(uv * float2(2, -2) + float2(-1, 1), depth, 1)); return p.xyz / p.w; }   // uv of this picture (with its jitter)
float viewZ(float depth) { return lens.x / max(trueDepth(depth), 1e-7); }                                                                    // metres along the view, endless view
float2 texUv(float2 uv) { return min(uv * full.zw, (size.xy - .5) / full.xy); } float2 texUvPrev(float2 uv) { return min(uv * fullPrev.zw, (fullPrev.xy * fullPrev.zw - .5) / fullPrev.xy); }   // for sampling a target of inner size: only its upper left part is filled
float2 toUv(float4 clip) { return clip.xy / clip.w * float2(.5, -.5) + .5; }
float2 motionOf(float3 now, float3 before) { return toUv(mul(prevViewProj, float4(before, 1))) - toUv(mul(viewProjClean, float4(now, 1))); }
uint hash(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ x >> 16; } float h01(uint x) { return (hash(x) >> 8) / 16777216.0; }
uint fineness() { return tabG.z >> 1 & 3; }   // 3 everything .. 0 the chip is short of time (render::Options.fine)
float ign(float2 p) { p += 5.588238 * (count.x & 63); return frac(52.9829189 * frac(dot(p, float2(.06711056, .00583715)))); }       // interleaved gradient noise, moves with time
float4 blue(uint2 p) { uint i = count.x; return T2[tabB.w].Load(int3((p + uint2(i * 47, i * 71)) & 127, 0)); }
float vnoise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f); uint2 k = uint2(int2(i)); float a = h01(k.x * 7919 ^ hash(k.y)), b = h01((k.x + 1) * 7919 ^ hash(k.y)), c = h01(k.x * 7919 ^ hash(k.y + 1)), d = h01((k.x + 1) * 7919 ^ hash(k.y + 1)); return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y); }
// ---- g-buffer (render/passes.h)
struct GOut { float4 color : SV_Target0; float4 normal : SV_Target1; float4 misc : SV_Target2; float2 motion : SV_Target3; float4 hdr : SV_Target4; };
struct Surf { float3 color; float3 n; float rough, metal, occl, thru /* light through, skin */, wet, heat; uint kind /* 0 usual 1 leaf 2 skin/cloth/hair */; float3 glow /* nits */; float2 motion; };
GOut pack(Surf s) { GOut o; o.color = float4(fromLin(s.color), s.occl); o.normal = float4(octEnc(s.n) * .5 + .5, s.rough, s.kind / 3.0); o.misc = float4(s.metal, s.thru, s.wet, s.heat); o.motion = s.motion; o.hdr = float4(s.glow * light.x, 1); return o; }
Surf unpackG(float4 c, float4 n, float4 m) { Surf s = (Surf)0; s.color = toLin(c.rgb); s.occl = c.a; s.n = octDec(n.xy * 2 - 1); s.rough = max(n.z, .045); s.kind = uint(n.a * 3 + .5); s.metal = m.r; s.thru = m.g; s.wet = m.b; s.heat = m.a; return s; }
#endif
