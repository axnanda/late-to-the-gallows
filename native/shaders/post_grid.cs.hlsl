// Softens the light grid: 5 x 5 places, 3 stops. 74 thousand cells of 4 bytes.
#include "post.hlsli"
cbuffer K : register(b0) { uint src, dst, wide, oWide; };
[RootSignature(ROOT)][numthreads(4, 4, 4)] void main(uint3 id : SV_DispatchThreadID) { if (any(id >= uint3(CELLS))) return; static const float g[3] = {6, 4, 1}; float2 r = 0; Texture3D<float4> t = T3[src];
    [unroll] for (int z = -1; z <= 1; z++) { int k = int(id.z) + z; if (k < 0 || k > 31) continue; [unroll] for (int y = -2; y <= 2; y++) [unroll] for (int x = -2; x <= 2; x++) r += t.Load(int4(clamp(int2(id.xy) + int2(x, y), 0, int2(CELLS.xy) - 1), k, 0)).xy * (g[abs(x)] * g[abs(y)] * (z ? 1 : 2) / 1024.0); }
    W3[dst][id] = float4(r, 0, 0);
    if (id.z == 0) { float s = 0, w = 0; for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++) { float a = exp(-(x * x + y * y) * .085); s += T2[wide].Load(int3(clamp(int2(id.xy) + int2(x, y), 0, int2(CELLS.xy) - 1), 0)).x * a; w += a; } W2[oWide][id.xy] = s / w; } }   // and how bright it is there in general, a tenth of the picture to each side
