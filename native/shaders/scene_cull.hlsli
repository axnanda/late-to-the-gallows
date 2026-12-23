#ifndef SCENE_CULL_HLSLI
#define SCENE_CULL_HLSLI
#define SCENE_COMPUTE
#include "mesh.hlsli"
#define MAX_PARTS 32768
#define MAX_LIST 262144
cbuffer K : register(b0) { uint kObjects, kModels, kParts, kCounters, kList, kArgs, kCounts, kStats, kViews, kPartsHigh, kPad0, kPad1, kBase0, kBase1, kBase2, kBase3; };
struct CullView { float4 plane[6]; float4 eye /* w: pixels per metre at 1 m, or per metre if flat */; float smallest /* pixels: less is not drawn */, fine /* pixels an error may measure */; uint bits /* 1 flat view (sun), 2 test against the last depth, 4 no test at all */, must, mustNot, pad0, pad1, pad2; };
cbuffer Views : register(b2) { CullView views[12]; };
#endif
