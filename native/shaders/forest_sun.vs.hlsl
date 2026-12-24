#define SUN
#include "forest_mesh.hlsli"
[RootSignature(ROOT)] MeshOut main(uint vid : SV_VertexID, uint inst : SV_InstanceID) { uint entry = BB[bufA.z].Load((listAt + inst) * 4), id = entry & 0xfffff; Plant t = plantAt(id); WoodV v = woodVertex(vid); Placed q = placed(t, v, id, entry, levelNow); if (mode.x >= 2 && (v.kind == 0 || v.kind >= 9) && frac(v.rnd * 3.7) > .62) q.gone = true;   /* maps 1 to 3 draw cards whole, without a pixel shader: fewer cards make the same shade */ MeshOut o; o.uv = float4(v.uv, v.kind, v.rnd); o.pos = q.gone ? AWAY : mul(vp, float4(q.p, 1)); return o; }
