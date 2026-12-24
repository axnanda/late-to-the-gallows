// The smoke over a fire: one rectangle that holds it, at the depth of its nearest part. Sun, sky and haze are looked up here, once for the whole plume.
#include "fx_plume.hlsli"
[RootSignature(ROOT)] PlumeV main(uint v : SV_VertexID, uint n : SV_InstanceID) {
    uint at = from + n * ROW; ByteAddressBuffer b = BB[rows]; float4 rect = asfloat(b.Load4(at)); float z = asfloat(b.Load(at + 44)); static const uint two[6] = {0, 1, 2, 2, 1, 3}; uint c = two[v]; float2 q = float2(c & 1 ? rect.z : rect.x, c >> 1 ? rect.w : rect.y);
    PlumeV o; float2 wide = q / float2(proj[0][0], proj[1][1]); o.pos = mul(viewProj, float4(eye.xyz + (fxFwd.xyz + fxCam.xyz * wide.x + fxUp.xyz * wide.y) * z, 1)); o.at = at;
    float3 low = asfloat(b.Load3(at + 96 + 2 * 32)), high = asfloat(b.Load3(at + 96 + 8 * 32)); o.sun = sunColor.rgb * sunColor.w * (sunAt(low) + sunAt(high)) * .5;
    float3 up = skyUp.rgb, down = skyDown.rgb; if (tabF.w) { SkyInfo s = skyInfo(); Open a = openAt(s, low), e = openAt(s, high); up *= (a.v + e.v) * .5; down = a.bounce + e.bounce; } o.up = up; o.down = down;
    float4 clip = mul(viewProj, float4(high, 1)); o.hz = tabF.w && clip.w > .1 ? hazeAt(saturate(toUv(clip)), lens.x / clip.w) : float4(0, 0, 0, 1); return o;
}
