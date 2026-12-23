#define SUN
#include "forest_mesh.hlsli"
[RootSignature(ROOT)] void main(MeshOut i) { float a = i.uv.z < 5 ? T2[texA.x].Sample(sWrapSoft, i.uv.xy).a : T2[texB.z].Sample(sWrapSoft, i.uv.xy).a; if (a < .45) discard; }
