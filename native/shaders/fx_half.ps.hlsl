// The depth at half size: nearest and farthest of four in turn, like a chess board, so that thin things and gaps both survive (Jansen & Bavoil, Opacity Mapping, 2011).
#include "bind.hlsli"
#include "full.hlsli"
cbuffer K : register(b0) { uint src, w, h; };
[RootSignature(ROOT)] float main(Full i) : SV_Depth { int2 p = int2(i.pos.xy), m = int2(w, h) - 1; Texture2D<float4> d = T2[src]; float a = d.Load(int3(min(p * 2, m), 0)).x, b = d.Load(int3(min(p * 2 + int2(1, 0), m), 0)).x, c = d.Load(int3(min(p * 2 + int2(0, 1), m), 0)).x, e = d.Load(int3(min(p * 2 + 1, m), 0)).x; return ((p.x ^ p.y) & 1) ? min(min(a, b), min(c, e)) : max(max(a, b), max(c, e)); }
