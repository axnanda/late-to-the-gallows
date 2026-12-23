// Chooses for every plant of the squares in view: seen or not, and in which level. The same rules as choose() in src/forest/forest_draw.cpp: change both.
#include "forest.hlsli"
#include "cull.hlsli"
// b0: table number of the work list, where it begins (bytes). chip = rows, lists, caps
#define ROWS WB[chip.x]
#define LISTS WB[chip.y]
#define CAPS BB[chip.z]
void put(uint bucket, uint entry) { uint2 row = CAPS.Load2(bucket * 8); uint n; ROWS.InterlockedAdd((firstRow + bucket) * 24 + 8, 1, n); if (n < row.y) LISTS.Store((firstList + row.x + n) * 4, entry); }
[RootSignature(ROOT)] [numthreads(64, 1, 1)] void main(uint3 g : SV_GroupID, uint lane : SV_GroupIndex) {
    uint2 w = BB[number0].Load2(number1 + g.x * 8); if (lane >= w.y) return; uint id = w.x + lane; Plant t = plantAt(id); if (t.flags & 1) return;
    float4 K = kinds[t.kind]; float H = K.x * t.s, R = max(K.z * t.s, H * .3), r = max(R, H * .5) * 1.15; float3 p = t.p + float3(0, H * .5, 0); if (!ballInside(planes, p, r) || r < before.z) return; bool low = t.kind >= 29; float d = distance(p, viewer.xyz) * lod.w; float3 ends;
    if (low) { float c = t.kind >= 46 ? (K.z > 4 ? 130 : 80) : min(120, 40 + 18 * H); ends = float3(c * .17, c * .5, c); if (d > c) return; } else ends = lod.xyz * clamp(H / 18, .45, 1.35);
    if (viewer.w > 0 && low == false && d > 20 && boxHidden(p - float3(R, H * .5, R), p + float3(R, H * .5, R))) return; if (picturesOnly) { if (!low) put(174, id); return; }
    uint l = 0; if (d > ends.x) l = 1; if (d > ends.y) l = 2; if (d > ends.z) l = 3; if (l == 3) { if (!low) put(174, id); return; }
    float to = ends[l], from = to * .86; uint L = max(l, least), next = max(l + 1, least); if (d > from && L != next && !(t.kind >= 46 && next < 3)) { uint f = clamp(uint((d - from) / (to - from) * 62 + 1), 1, 62); put(L * 58 + t.kind, id | f << 18); if (next < 3) put(next * 58 + t.kind, id | f << 18 | 1u << 24); else if (!low) put(174, id | f << 18 | 1u << 24); } else put(L * 58 + t.kind, id); }
