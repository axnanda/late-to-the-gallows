// What the sky tells every shader, once per picture: buffer number tabF.w. Read by C++ (src/sky/sky_draw.cpp) and HLSL. Whole rows of four only.
#ifdef __cplusplus
#pragma once
#include "../src/core/math.h"
#define float4 V4
#define uint4 U4
#endif
struct SkyInfo {
    float4 sunOut, moonOut;      // rgb lux outside the air; moonOut.w lit part of the moon
    float4 sunDir, moonDir;      // towards them
    float4 sh[9];                // light from the upper half incl. clouds, nine numbers per colour (lux-ish, not exposed)
    float4 star[3];              // world direction -> direction among the stars
    float4 cloud;                // x share of the sky covered, y lower edge m, z upper edge m, w metres one repeat of the cloud map is wide
    float4 drift;                // xy metres the clouds have moved, z share that is even grey, w how much of picture B
    float4 domeA, domeB;         // xy metres since the picture was made (wind - eye), z its exposure, w 1 = there
    float4 haze;                 // x mist strength 1/m, y its height m, z start of the volume m, w log(end / start)
    float4 cloudLit;             // rgb brightness of cloud undersides, nits
    uint4 tab;                   // x light through the air, y many-times scattered, z cloud map, w coarse ground (height, hollow)
    uint4 tab2;                  // x dome A, y dome B, z cloud noise (T3), w last haze volume (T3)
    uint4 tab3;                  // x near grid: openness, y near grid: light, z far grid: openness, w far grid: light (all T3; 0 = not there)
    uint4 tab4;                  // x density near (T3), y density far (T3), z haze volume before summing, w picture number of the haze
    float4 gridOn;               // x near grid is good 0..1, y far grid is good 0..1, zw corner x and y of the near box model
    float4 nearAt;               // corner of the near grid that is shown, w corner z of the near box model
    uint4 hazeN;                 // cells of the haze volume
};
#ifdef __cplusplus
#undef float4
#undef uint4
#endif
