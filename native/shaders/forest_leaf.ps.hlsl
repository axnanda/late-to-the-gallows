#include "forest_mesh.hlsli"
[RootSignature(ROOT)] GOut main(MeshOut i, bool front : SV_IsFrontFace) {
    bool ground = i.uv.z > 5; float2 dx = ddx(i.uv.xy), dy = ddy(i.uv.xy); float4 t; if (ground) t = texel(T2[texB.z], sWrapSoft, i.uv.xy, dx, dy); else t = texel(T2[texA.x], sWrapSoft, i.uv.xy, dx, dy); if (t.a < .45) discard;
    Surf s = (Surf)0; float3 c = t.rgb * i.tint.rgb; float lf = leafy(t.rgb), g = needle(c); s.color = lerp(lerp(dot(c, float3(.3, .6, .1)).xxx, c, .6) * 1.35 + .012, leafAlbedo(c * (.82 + .36 * i.uv.w)), max(lf, smoothstep(.02, .12, g)));   /* bare twigs are wood, not dark leaves */ s.n = normalize(i.n.xyz); if (!ground) s.n = bumped(s.n, i.at.xyz, i.uv.xy, texel(T2[texA.y], sWrapSoft, i.uv.xy, dx, dy).xy, .75);
    if (!ground) s.n = normalize(s.n + float3(0, .45, 0));   /* a spray is needles and twigs with air between them, not a board: seen from below it still has light from above */
    float3 v = normalize(eye.xyz - i.at.xyz); if (dot(s.n, v) < -.35) s.n = normalize(s.n - 1.2 * v * dot(s.n, v));
    if (ground) { s.color = t.rgb * i.tint.rgb * (.5 + .5 * i.uv.w); lf = .6; } s.rough = .74; s.occl = i.n.w * i.tint.w; s.thru = max(lf * (1 - .82 * g) * .9, ground ? 0 : .42); s.kind = 1; s.wet = wet.x * .6; s.motion = toUv(float4(i.before.xy, 0, i.before.z)) - (i.pos.xy * size.zw - jitter.xy); return pack(s); }
