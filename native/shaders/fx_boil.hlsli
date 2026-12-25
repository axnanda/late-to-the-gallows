// The cloud of a blast as src/fx/boil.cpp writes it: 160 bytes
#ifndef FX_BOIL_HLSLI
#define FX_BOIL_HLSLI
#include "fx.hlsli"
#include "ambient.hlsli"
cbuffer K : register(b0) { uint rows, from; };
#define ROW 160
struct BoilV { float4 pos : SV_Position; nointerpolation uint at : TEXCOORD0; nointerpolation float3 sun : COLOR0, up : COLOR1, down : COLOR2; nointerpolation float4 hz : COLOR3; };
#endif
