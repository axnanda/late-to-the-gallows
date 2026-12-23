// Sorts up to 8,192 numbers (depth in the upper 19 bits, place in the lower 13), farthest first: bitonic, blocks of 1,024 inside a group, wider steps one dispatch each.
#include "bind.hlsli"
cbuffer K : register(b0) { uint buf, n, h, mode; };   // mode 0: sort blocks of 1024; 1: wide flip; 2: wide step; 3: finish blocks of 1024; 4: empty the list
#define L 1024
groupshared uint g[L];
void cs2(uint a, uint b) { uint x = g[a], y = g[b]; if (x > y) { g[a] = y; g[b] = x; } }
void flip(uint t, uint w) { uint q = t / (w / 2) * w, r = t % (w / 2); cs2(q + r, q + w - 1 - r); }
void stepTo(uint t, uint w) { uint q = t / (w / 2) * w, r = t % (w / 2); cs2(q + r, q + r + w / 2); }
void wide(uint a, uint b) { if (b >= n) return; uint x = WB[buf].Load(a * 4), y = WB[buf].Load(b * 4); if (x > y) { WB[buf].Store(a * 4, y); WB[buf].Store(b * 4, x); } }
[RootSignature(ROOT)][numthreads(512, 1, 1)] void main(uint3 id : SV_DispatchThreadID, uint3 gid : SV_GroupID, uint t : SV_GroupIndex) {
    if (mode == 4) { if (id.x < n) WB[buf].Store(id.x * 4, 0xffffffffu); return; }
    if (mode == 1) { uint q = id.x / (h / 2) * h, r = id.x % (h / 2); wide(q + r, q + h - 1 - r); return; }
    if (mode == 2) { uint q = id.x / (h / 2) * h, r = id.x % (h / 2); wide(q + r, q + r + h / 2); return; }
    uint at = gid.x * L; g[t * 2] = at + t * 2 < n ? WB[buf].Load((at + t * 2) * 4) : 0xffffffffu; g[t * 2 + 1] = at + t * 2 + 1 < n ? WB[buf].Load((at + t * 2 + 1) * 4) : 0xffffffffu; GroupMemoryBarrierWithGroupSync();
    if (mode == 0) { [loop] for (uint w = 2; w <= L; w *= 2) { flip(t, w); GroupMemoryBarrierWithGroupSync(); [loop] for (uint v = w / 2; v > 1; v /= 2) { stepTo(t, v); GroupMemoryBarrierWithGroupSync(); } } }
    else { [loop] for (uint v = L; v > 1; v /= 2) { stepTo(t, v); GroupMemoryBarrierWithGroupSync(); } }
    if (at + t * 2 < n) WB[buf].Store((at + t * 2) * 4, g[t * 2]); if (at + t * 2 + 1 < n) WB[buf].Store((at + t * 2 + 1) * 4, g[t * 2 + 1]);
}
