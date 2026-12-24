#include "forest_mesh.hlsli"
[RootSignature(ROOT)] MeshOut main(uint vid : SV_VertexID, uint inst : SV_InstanceID) {
    uint entry = BB[bufA.z].Load((listAt + inst) * 4), id = entry & 0x3ffff; Plant t = plantAt(id); WoodV v = woodVertex(vid); Placed q = placed(t, v, id, entry, levelNow); MeshOut o = (MeshOut)0; if (q.gone) { o.pos = AWAY; return o; }
    o.pos = mul(vp, float4(q.p, 1)); o.uv = float4(v.uv, v.kind, frac(v.rnd + t.own)); float3 n = q.n; bool leaf = v.kind == 0 || v.kind >= 9;
    if (leaf && t.kind < 46) { float3 rn = q.out_; n = normalize(lerp(dot(n, rn) < 0 ? -n : n, rn, .45)); }
    float3 tint = t.tint; if (leaf && !v.leaf) tint = lerp(dot(tint, .333).xxx, tint, .2); if (!leaf && t.kind < 46) tint = 1; tint *= lerp(1, .16, t.burnt); o.n = float4(n, q.cut > 0 ? q.cut : v.ao); o.at = float4(q.p, q.high); o.tint = float4(tint, t.sky); float4 c = mul(prevViewProj, float4(q.before, 1)); o.before = c.xyw; return o; }
