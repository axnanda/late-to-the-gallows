// Marks on surfaces: a box round each, drawn from inside, 36 corners
#include "fx.hlsli"
#include "fx_decal.hlsli"
cbuffer K : register(b0) { uint list, atlasC, atlasN, from; };
[RootSignature(ROOT)] DecalV main(uint v : SV_VertexID, uint n : SV_InstanceID) {
    static const uint corner[36] = {0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5}; uint c = corner[v]; ByteAddressBuffer b = BB[list]; uint o = from + n * 64;
    DecalV d; d.at = asfloat(b.Load4(o)); d.x = asfloat(b.Load4(o + 16)); d.y = asfloat(b.Load4(o + 32)); d.t = b.Load3(o + 48); float3 z = cross(d.x.xyz, d.y.xyz); float3 e = float3(c & 1, (c >> 1) & 1, c >> 2) * 2 - 1;
    d.pos = mul(viewProj, float4(d.at.xyz + d.x.xyz * e.x * d.at.w + d.y.xyz * e.y * d.at.w + z * e.z * d.x.w, 1)); return d;
}
