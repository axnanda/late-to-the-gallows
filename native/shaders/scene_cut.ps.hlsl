#include "scene_surf.hlsli"
[RootSignature(ROOT)] GOut main(Pix i, bool f : SV_IsFrontFace) { return pack(surfaceAt(i, f, true)); }
