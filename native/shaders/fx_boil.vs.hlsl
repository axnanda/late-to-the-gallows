// The cloud of a blast: one rectangle that holds it. Sun, sky, haze and the lamps near by are looked up here, once for the whole cloud.
#include "fx_boil.hlsli"
[RootSignature(ROOT)] BoilV main(uint v : SV_VertexID, uint n : SV_InstanceID) {
    uint at = from + n * ROW; ByteAddressBuffer b = BB[rows]; float4 rect = asfloat(b.Load4(at)), cap = asfloat(b.Load4(at + 16)); float z = asfloat(b.Load(at + 108)); static const uint two[6] = {0, 1, 2, 2, 1, 3}; uint c = two[v]; float2 q = float2(c & 1 ? rect.z : rect.x, c >> 1 ? rect.w : rect.y);
    BoilV o; float2 wide = q / float2(proj[0][0], proj[1][1]); o.pos = mul(viewProj, float4(eye.xyz + (fxFwd.xyz + fxCam.xyz * wide.x + fxUp.xyz * wide.y) * z, 1)); o.at = at;
    float3 high = cap.xyz + float3(0, cap.w * .8, 0); o.sun = sunColor.rgb * sunColor.w * (sunAt(high) + sunAt(cap.xyz) + sunAt(high + sun.xyz * cap.w)) / 3;
    float3 up = skyUp.rgb, down = skyDown.rgb; if (tabF.w) { SkyInfo s = skyInfo(); Open a = openAt(s, cap.xyz); up *= a.v; down = a.bounce * 2; } [loop] for (uint i = 0; i < fxN.x; i++) { float3 L, e = spotAt(i, high, L, false) / (4 * PI); up += e * (1 + L.y); down += e * (1 - L.y); } o.up = up; o.down = down;
    float4 clip = mul(viewProj, float4(cap.xyz, 1)); o.hz = tabF.w && clip.w > .1 ? hazeAt(saturate(toUv(clip)), lens.x / clip.w) : float4(0, 0, 0, 1); return o;
}
