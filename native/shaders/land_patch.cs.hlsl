// A square of new heights (a crater), and the normals of it. The heights come with a rim of one more all round.
#include "bind.hlsli"
cbuffer K : register(b0) { uint h, n, src, at, x, y, w, rows; };
float g(int2 p) { return asfloat(BB[src].Load(at + (p.y * w + p.x) * 4)); }
[RootSignature(ROOT)] [numthreads(8, 8, 1)] void main(uint2 i : SV_DispatchThreadID) {
    if (i.x + 2 >= w || i.y + 2 >= rows) return; int2 p = i + 1; W2[h][i + uint2(x, y)] = g(p); float2 s = float2(g(p - int2(1, 0)) - g(p + int2(1, 0)), g(p - int2(0, 1)) - g(p + int2(0, 1))) * .5; W2[n][i + uint2(x, y)] = float4(s / sqrt(dot(s, s) + 1), 0, 0);
}
