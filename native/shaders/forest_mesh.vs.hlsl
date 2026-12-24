#include "forest_mesh.hlsli"
#include "forest_bite.hlsli"
[RootSignature(ROOT)] MeshOut main(uint vid : SV_VertexID, uint inst : SV_InstanceID) {
    uint entry = BB[bufA.z].Load((listAt + inst) * 4), id = entry & 0xfffff; Plant t = plantAt(id); WoodV v = woodVertex(vid); Placed q = placed(t, v, id, entry, levelNow); MeshOut o = (MeshOut)0; bool leaf = v.kind == 0 || v.kind >= 9; uint code = (t.flags & 8) ? 2048 : 0;
    if ((t.flags & 4) && !leaf && hurt.z) { uint k = biteOf(id); /* FELL: trunks with bites are drawn by a pass of their own */
#ifdef BITTEN
        code += (k == 999 ? 0 : k + 1) * 16;
#else
        if (k != 999) q.gone = true;
#endif
    }
    if (q.gone) { o.pos = AWAY; return o; }
    o.pos = mul(vp, float4(q.p, 1)); o.uv = float4(v.uv, leaf ? v.kind : v.kind + code, frac(v.rnd + t.own)); float3 n = q.n;
    if (leaf && !isDead(t.kind)) { float3 rn = q.out_; n = normalize(lerp(dot(n, rn) < 0 ? -n : n, rn, .45)); }
    float3 tint = t.tint; if (leaf && !v.leaf) tint = lerp(dot(tint, .333).xxx, tint, .2); if (!leaf && !isDead(t.kind)) tint = 1; if (leaf && !isDead(t.kind)) { uint who = q.who; float outer = saturate(length(q.p.xz - t.p.xz) / max(kinds[t.kind].z * t.s, .5)); if (t.kind < 46) tint = ownTint(tint, who, t.kind < 8); tint *= lerp(float3(.80, .86, .84), float3(1.14, 1.06, 1), saturate(.55 * outer + .45 * saturate(q.high / max(kinds[t.kind].x * t.s, 1)))); }   /* leaves in the sun turn first and pale, those inside stay dull */ tint *= lerp(1, .16, t.burnt); o.n = float4(n, q.cut > 0 ? q.cut : v.ao); o.at = float4(q.p, q.high); o.tint = float4(tint, t.sky); float4 c = mul(prevViewProj, float4(q.before, 1)); o.before = c.xyw; return o; }
