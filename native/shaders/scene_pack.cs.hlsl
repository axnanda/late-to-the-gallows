// Turns the counters into rows of draws without gaps, one list per kind and view, and sets the counters back to nothing for the next picture.
#include "scene_cull.hlsli"
[RootSignature(ROOT)][numthreads(64, 1, 1)] void main(uint3 g : SV_GroupID, uint l : SV_GroupIndex) {
    uint p = g.x * 64 + l, v = g.y; if (p >= kPartsHigh) return; uint at = (v * MAX_PARTS + p) * 4, n = WB[kCounters].Load(at); if (!n) return; WB[kCounters].Store(at, 0); uint4 r = BB[kParts].Load4(p * 32), q = BB[kParts].Load4(p * 32 + 16); uint kind = q.z & 255; if (kind > 2 || !r.y) return;
    uint base = kind == 0 ? kBase0 : kind == 1 ? kBase1 : kBase2, slot; WB[kCounts].InterlockedAdd((v * 4 + kind) * 4, 1, slot); uint w = (v * MAX_PARTS + base + slot) * 20; WB[kArgs].Store4(w, uint4(r.y, n, r.x, 0)); WB[kArgs].Store(w + 16, v * MAX_LIST + q.x);   // gpu::DrawRow
    WB[kStats].InterlockedAdd(v * 16, n); WB[kStats].InterlockedAdd(v * 16 + 4, n * (r.y / 3)); WB[kStats].InterlockedAdd(v * 16 + 8, 1);
}
