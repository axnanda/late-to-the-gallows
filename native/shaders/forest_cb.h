// Constants of one view of the wood (src/forest/forest_draw.cpp fills them, shaders/forest*.hlsl read them). Whole rows of four only.
#ifdef __cplusplus
#pragma once
#include "../src/core/math.h"
#define float4x4 M4
#define float4 V4
#define uint4 U4
#define uint u32
struct ForestCB {
#else
cbuffer ForestCB : register(b2) {
#endif
    float4x4 vp;           // world -> clip of this view (camera with its jitter, or a sun map)
    float4 planes[6];      // of this view, for culling
    uint4 bufA;            // table numbers: x plants, y vertices, z list of what is drawn, w small things
    uint4 texA;            // leaf, leaf normals, bark (array), bark normals (array)
    uint4 texB;            // far pictures, their normals, ground sheet, w floor map (kind of wood, openness, path, litter)
    uint4 mode;            // x 1 = sun map, y number of rubs, z where the small things begin (bytes), w plants
    float4 toEye;          // sun maps: direction to the sun for the far pictures; w = metres per pixel at one metre
    float4 lod;            // metres at which 0 -> 1, 1 -> 2, 2 -> picture for a tree of 18 m; w = scale for zoom and picture size
    float4 before;         // x seconds, y gust phase of the last picture, z least radius in pixels, w 1 = test against the depth pyramid
    float4 viewer;         // xyz where the levels are measured from; w 1 = test against the depth of the last picture
    uint4 chip;            // culling on the chip: table numbers of rows, lists, room of each list
    uint firstRow, firstList, least, picturesOnly;   // this view's part of them; coarsest level allowed to be finer than
    float4 rubs[16];       // xyz place, w radius
    float4 rubV[16];       // xyz push, w strength now
    float4 kinds[128];      // H, crown base, crown radius, stem radius at size 1
    float4 farVar[32], farTile[32], farShape[64];   // far pictures: half width, middle height, half heights; tile; outline
    uint4 fell;            // FELL trees that fall or lie: x table number, y first byte, z number of the first such plant (0 = none), w how many
    uint4 hurt;            // FELL bites in trunks (forest_bite.hlsli): x table number, y first byte, z how many rows
};
#ifdef __cplusplus
#undef float4x4
#undef float4
#undef uint4
#undef uint
#endif
