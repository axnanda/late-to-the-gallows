// One plume as src/fx/plume.cpp writes it: 96 bytes of row, then 16 places of 32 bytes along its way
#ifndef FX_PLUME_HLSLI
#define FX_PLUME_HLSLI
#include "fx.hlsli"
#include "ambient.hlsli"
cbuffer K : register(b0) { uint rows, from; };
#define LEVELS 16
#define ROW 608
#define SLANT 1.1   /* a steeper lean of one piece against the whole is a puff that got beside another: it stays round */
struct PlumeV { float4 pos : SV_Position; nointerpolation uint at : TEXCOORD0; nointerpolation float3 sun : COLOR0, up : COLOR1, down : COLOR2; nointerpolation float4 hz : COLOR3; };
#endif
