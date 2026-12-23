#define SUN
#include "forest_far.hlsli"
[RootSignature(ROOT)] void main(FarOut i) { if (T2[texB.x].Sample(sClamp, i.mix_.x > .5 ? i.uv.zw : i.uv.xy).a < farCut(i.mix_.y)) discard; }
