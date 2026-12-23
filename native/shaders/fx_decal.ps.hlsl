// A mark changes colour, shape and roughness of the surface BEFORE it is lit, so it is lit like the rest. The alpha channels of the g-buffer stay as they are (write mask).
#include "fx.hlsli"
#include "fx_decal.hlsli"
cbuffer K : register(b0) { uint list, atlasC, atlasN, from; };
struct O { float4 color : SV_Target0; float4 normal : SV_Target1; float4 misc : SV_Target2; };
[RootSignature(ROOT)] O main(DecalV i) {
    float3 p = worldAt(i.pos.xy * size.zw, T2[fxTex.x].Load(int3(i.pos.xy, 0)).x), d = p - i.at.xyz, z = cross(i.x.xyz, i.y.xyz); float2 u = float2(dot(d, i.x.xyz), dot(d, i.y.xyz)) / i.at.w; float h = dot(d, z) / i.x.w; if (any(abs(u) >= 1) || abs(h) >= 1) discard;
    float3 gn = normalize(cross(ddy(p), ddx(p))); float face = abs(dot(gn, z)); float3 N = dot(gn, z) < 0 ? -gn : gn; N = normalize(lerp(N, z, .25));
    float4 du = float4(ddx(d), 0) ; float px = length(du.xyz) / i.at.w * 128; float lod = clamp(log2(max(px, 1e-3)), 0, 4); float mg = .5 / 256 * exp2(lod); float2 q = clamp(u * float2(.5, -.5) + .5, mg, 1 - mg), t = (q + float2(i.t.x & 7, i.t.x >> 3)) / 8;
    float4 c = T2[atlasC].SampleLevel(sClamp, t, lod), n = T2[atlasN].SampleLevel(sClamp, t, lod); float a = c.a * i.y.w * smoothstep(.25, .55, face) * saturate((1 - abs(h)) * 4); if (a < .01) discard;
    float2 b = n.xy * 2 - 1; float3 w = normalize(i.x.xyz * b.x + i.y.xyz * b.y + N * sqrt(saturate(1 - dot(b, b)))); O o; o.color = float4(fromLin(srgbToLin(c.rgb)), a); o.normal = float4(octEnc(w) * .5 + .5, n.z, a * n.w); o.misc = float4(i.t.y == 1 ? .8 : 0, 0, i.t.y == 5 ? .6 : i.t.y == 8 ? .5 : 0, a); return o;
}
