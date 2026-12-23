#include "scene.hlsli"
struct Sh { float4 pos : SV_Position; float2 uv : A; nointerpolation uint mat : B; };
[RootSignature(ROOT)] void main(Sh i) { Mat m = materialAt(i.mat); if ((m.flags & MAT_CUT) && m.color) { float a = T2[NU(m.color)].SampleBias(sWrapSoft, i.uv * m.uvScale, -.5).a * rgba8(m.tint).w; if (a < m.cut) discard; } }
