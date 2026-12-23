// Bark and leaves of near trees, bushes, logs: the same vertex shader for all four pipelines
#include "forest.hlsli"
struct MeshOut { float4 pos : SV_Position; float4 uv : TEXCOORD0 /* uv, kind, own number */;
#ifndef SUN
    float4 n : TEXCOORD1 /* normal, occlusion */; float4 at : TEXCOORD2 /* place, height above the foot */; nointerpolation float4 tint : TEXCOORD3 /* w: wood or leaf share of the sky */; float3 before : TEXCOORD4;
#endif
};
