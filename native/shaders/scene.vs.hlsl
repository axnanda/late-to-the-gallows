#include "scene.hlsli"
[RootSignature(ROOT)] Pix main(uint vi : SV_VertexID, uint row : ROW) {
    PartRow p = partAt(row >> 15); uint oi = row & 0x7fff; Obj o = objAt(oi); Vtx v = vertexAt(vi); float3 a = v.p, b = v.p, n = v.n, t = v.t.xyz; float fold = 0; uint mat = p.material;
    if (o.boneNow != ~0u) {
        if (p.kind & 256) { uint4 ids; float4 w; skinOf(vi, p.skinDelta, ids, w); M34 m = blend(o.boneNow, ids, w); a = mulP(m, v.p); n = mulN(m, n); t = mulN(m, t); fold = smoothstep(.05, .50, 1 - dot(m.r[0].xyz, cross(m.r[1].xyz, m.r[2].xyz))); /* between two bones that bend by w the mixed matrix shrinks: 4 w0 w1 sin2(w/2) */ b = o.bonePrev == o.boneNow ? a : mulP(blend(o.bonePrev, ids, w), v.p); }
        else if (p.piece != ~0u) { M34 m = boneAt(o.boneNow + p.piece); a = mulP(m, v.p); n = mulN(m, n); t = mulN(m, t); b = o.bonePrev == o.boneNow ? a : mulP(boneAt(o.bonePrev + p.piece), v.p); }
    }
    if (o.swap != ~0u) { ByteAddressBuffer s = BB[dSwaps]; uint4 from = s.Load4(o.swap * 32), to = s.Load4(o.swap * 32 + 16); [unroll] for (int k = 0; k < 4; k++) if (from[k] == mat) { mat = to[k]; break; } }
    M34 now, prev; now.r = o.now; prev.r = o.prev; float3 s2 = now.r[0].xyz * now.r[0].xyz + now.r[1].xyz * now.r[1].xyz + now.r[2].xyz * now.r[2].xyz;   // squared size along each own axis
    float3 w1 = mulP(now, a), w0 = mulP(prev, b); Pix q; q.pos = mul(vNow, float4(w1, 1)); q.nrm = float4(normalize(mulN(now, n / max(s2, 1e-12))), v.col.r); q.tan = float4(normalize(mulN(now, t)), v.t.w * (1 + fold)) /* the size of w: how much the joint bends here */; q.uv = float4(v.uv, v.col.g > .999 && v.col.b > .999 ? 0 : v.col.g, 1 - v.col.b); q.pale = v.col.a; q.local = (o.flags & OBJ_SKINNED) ? v.p : a /* dirt stays where it is on somebody who moves */;
    q.now = mul(vClean, float4(w1, 1)).xyw; q.prev = mul(vPrev, float4(w0, 1)).xyw; q.id = uint3(oi, mat, o.flags);
#ifdef TORN
    q.rest = v.p; q.piece = p.piece;
#endif
    return q;
}
