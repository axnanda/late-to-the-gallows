// The constants of one picture: read by C++ (src/render/frame.cpp fills it) and by every shader (frame.hlsli). Only whole rows of four, so both sides agree.
#ifdef __cplusplus
#pragma once
#include "../src/core/math.h"
#define float4x4 M4
#define float4 V4
#define uint4 U4
struct FrameCB {
#else
cbuffer FrameCB : register(b1) {
#endif
    float4x4 view, proj, viewProj, invViewProj, prevViewProj, viewProjClean, invProj;     // viewProj carries the jitter; prevViewProj and viewProjClean do not
    float4 eye;            // xyz place, w = seconds (wraps after an hour)
    float4 prevEye;        // xyz, w = seconds of the last picture
    float4 size;           // xy inner size in pixels, zw = 1/size
    float4 outSize;        // xy, zw = 1/
    float4 jitter;         // xy this picture in uv, zw the last one
    float4 lens;           // x near, y tan(fovY/2), z aspect, w tan of the hands' view
    float4 sun;            // xyz TOWARDS the main light (sun, or moon by night), w = angular radius (.00465)
    float4 sunColor;       // rgb illuminance in lux at the ground, before clouds and trees; w = share that clouds let through now
    float4 light;          // x exposure (HDR = nits * x), y last picture's exposure, z 1/x, w how much of a night it is 0..1
    float4 skyUp;          // rgb mean light from above in nits, w unused : a cheap stand-in where the light grid is not read
    float4 skyDown;        // rgb mean light from the ground
    float4 wind;           // xy direction * speed m/s, z gust phase, w turbulence 0..1
    float4 wet;            // x wetness of the ground 0..1, y rain now 0..1, z puddles, w dew
    float4 fog;            // x density at the ground 1/m, y height falloff 1/m, z far end of the volume m, w phase g
    float4x4 sunMat[4];    // world -> uv and depth of the sun maps (already with *.5+.5)
    float4 sunRange;       // half width of each map in metres
    float4 sunTexel;       // metres per texel
    uint4 count;           // x picture number, y objects, z lamps, w debug view
    uint4 mesh;            // table numbers: x vertices, y indices, z materials, w skins
    uint4 tabA;            // x objects, y bones, z lamps, w lamp tiles
    uint4 tabB;            // x sun maps (T2D array), y soft sun mask, z corners (AO), w blue noise 128x128 rgba
    uint4 tabC;            // x sky view table, y haze volume (T3), z transmittance table, w clouds
    uint4 tabD;            // x light grid near (T3), y light grid far (T3), z depth pyramid, w last picture (hdrPrev)
    uint4 tabE;            // x height map R32F of the land, y ground kinds, z press map (feet, wheels), w forest roof map
    float4 landMap;        // x,y world corner of the height map, z 1/size in metres, w metres per texel
    float4 gridNear;       // xyz corner of the near light grid, w 1/cell
    float4 gridFar;        // xyz corner, w 1/cell (x,z; y cell is half)
    uint4 tabF;            // free for the parts: x land, y forest, z fx, w sky (each a table number of an own buffer)
    uint4 tabG;            // x depth in metres with four steps (light_metres.cs; from the g-buffer on), y light from what is near (half size, rgb nits exposed, a metres; from the lighting on; 0 = off), z bit 0 = the chip is short of time: mirrors with half the steps and only on what is smooth, no contact under lamps, clouds in longer steps; bits 1, 2 = how fine (render::Options.fine, frame.hlsli fineness(): 3 everything, 2 every mirror half size, far trees mostly from one direction, 1 mirrors in half the steps, clouds over the sky with 2 reads); w paint: true colours of the sides of the near box model (light_paint.cs, ambient.hlsli paintOf; 0 = not there)
    uint4 tabH;            // lamps: x their shadow maps (T2D array, LAMP_SLOTS), y buffer of the matrices, z its offset (80 bytes a slot, shaders/lamps.hlsli), w bit 0: the eye is under the ground (halls, cellars)
    float4 full;           // xy pixels the targets of inner size really have (they are made once, only their upper left part of size.xy is used), zw = size / full: multiply a uv by it before SAMPLING color, normal, misc, motion, hdr, depth, ao, sunShadow (Load needs nothing)
    float4 fullPrev;       // the same for the last picture (hdrPrev). Depth pyramid: see cull.hlsli
    float4 more;           // x moon share of the main light 0..1, y seconds since the last picture, z lines of the inner picture, w 1 = there is a last picture (0 after a cut)
};
#ifdef __cplusplus
#undef float4x4
#undef float4
#undef uint4
#endif
