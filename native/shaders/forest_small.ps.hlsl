#include "forest_mesh.hlsli"
// no holes: the outline is cut from triangles
[RootSignature(ROOT)] GOut main(MeshOut i) {
    Surf s = (Surf)0; float2 uv = i.uv.xy, dx = ddx(uv), dy = ddy(uv); uint k = uint(i.uv.z + .5); float3 v = normalize(eye.xyz - i.at.xyz), n = normalize(i.n.xyz); if (dot(n, v) < 0) n = -n; s.rough = .86; s.kind = 1; s.thru = .15; float3 c;
    if (k == 0) { c = texel(T2[texA.x], sWrapSoft, uv, dx, dy).rgb; c = leafAlbedo(c * i.tint.rgb * (.74 + .5 * i.uv.w)); s.rough = .82; }
    else if (k == 10) { float h = 1 - uv.y; c = lerp(float3(.070, .052, .024), float3(.33, .262, .150), smoothstep(0, .85, h)) * i.tint.rgb * (.72 + .56 * i.uv.w); s.thru = .30 + .30 * h; n = normalize(i.n.xyz * .35 + float3(0, 1, 0)); s.rough = .90; }
    else if (k == 9) c = texel(T2[texB.z], sWrapSoft, uv, dx, dy).rgb * i.tint.rgb;
    else { c = texel(TA[texA.z], sWrap, float3(uv, k - 1), dx, dy).rgb; c = lerp(dot(c, float3(.3, .6, .1)).xxx, c, .7) * i.tint.rgb * (.6 + .5 * i.uv.w); s.kind = 0; s.thru = 0; }
    if (wet.w > .01) c = lerp(c, float3(.52, .55, .58), wet.w * (k == 10 ? .30 * (1 - uv.y * .6) : k == 0 ? .10 : .05));   /* hoar frost: the tips of the grass first */
    s.color = c; s.n = n; s.occl = i.n.w; s.wet = wet.x * .8; s.motion = toUv(float4(i.before.xy, 0, i.before.z)) - (i.pos.xy * size.zw - jitter.xy); return pack(s); }
