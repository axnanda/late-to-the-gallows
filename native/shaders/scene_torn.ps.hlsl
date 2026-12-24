#define TORN
#include "wounds.hlsli"
[RootSignature(ROOT)] GOut main(Pix i, bool f : SV_IsFrontFace) { Surf s = surfaceAt(i, f, true); wounds(s, i.rest, i.piece, i.id.x, i.pos.xy, i.pos.z); return pack(s); }
