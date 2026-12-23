#include "scene_surf.hlsli"
[RootSignature(ROOT)][earlydepthstencil] GOut main(Pix i, bool f : SV_IsFrontFace) { return pack(surfaceAt(i, f, false)); }
