// The interface: one list of quads, one pipeline, one draw. 64 bytes per quad (src/ui/kit.h: Quad); the pixel shader works from distances, so every edge is one pixel soft at any size.
#include "bind.hlsli"
cbuffer K : register(b0) { uint list, at, pad0, pad1; float2 toClip; };
struct Q { float4 pos : SV_Position; nointerpolation float4 box : A; nointerpolation float4 uv : B; nointerpolation float4 c0 : C; nointerpolation float4 c1 : D; nointerpolation float3 p : E; nointerpolation uint kt : F; };
struct QV { Q q; float4 cut : SV_ClipDistance0; };
