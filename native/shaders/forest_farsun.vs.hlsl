#define SUN
#include "forest_far.hlsli"
[RootSignature(ROOT)] FarOut main(uint vid : SV_VertexID, uint inst : SV_InstanceID) { return farVertex(vid, inst); }
