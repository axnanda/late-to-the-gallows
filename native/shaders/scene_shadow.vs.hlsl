// Shadows need the place only; the uv for holes.
#include "scene.hlsli"
struct Sh { float4 pos : SV_Position; float2 uv : A; nointerpolation uint mat : B; };
[RootSignature(ROOT)] Sh main(uint vi : SV_VertexID, uint row : ROW) {
    PartRow p = partAt(row >> 15); uint oi = row & 0x7fff; ByteAddressBuffer O = BB[tabA.x]; uint a = oi * 128; M34 now; now.r[0] = asfloat(O.Load4(a)); now.r[1] = asfloat(O.Load4(a + 16)); now.r[2] = asfloat(O.Load4(a + 32)); uint2 bs = O.Load2(a + 104);
    ByteAddressBuffer V = BB[mesh.x]; float3 v = asfloat(V.Load3(vi * 28)); uint uv = V.Load(vi * 28 + 20);
    if (bs.x != ~0u) { if (p.kind & 256) { uint4 ids; float4 w; skinOf(vi, p.skinDelta, ids, w); v = mulP(blend(bs.x, ids, w), v); } else if (p.piece != ~0u) v = mulP(boneAt(bs.x + p.piece), v); }
    Sh s; s.pos = mul(vNow, float4(mulP(now, v), 1)); s.uv = float2(f16tof32(uv), f16tof32(uv >> 16)); s.mat = p.material; return s;
}
