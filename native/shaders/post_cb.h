// The constants of the post passes, b2: filled by src/post/post.cpp, read by shaders/post_*.hlsl. Only whole rows of four.
#ifdef __cplusplus
#pragma once
#include "../src/core/math.h"
#define float4x4 M4
#define float4 V4
#define uint4 U4
struct PostCB {
#else
cbuffer PostCB : register(b2) {
#endif
    float4x4 toPrev;       // clip of this picture (jitter included) -> clip of the last one without jitter; w comes out as distance then / distance now
    float4 inS;            // xy inner size in pixels, zw 1/
    float4 outS;           // xy output size, zw 1/
    float4 uvS;            // uv -> uv of the textures of inner size (only their upper left part is used): xy now, zw last picture
    float4 uvMax;          // the largest such uv one may sample: xy now, zw last picture
    float4 jit;            // where a thing stands in the inner picture minus where it would stand without jitter, uv: xy now, zw last picture
    float4 cam;            // x tan(half width), y tan(half height), z near plane, w aspect
    float4 expo;           // x what the HDR picture has been multiplied with, y that / the last picture's, z seconds since the last picture, w 1 = forget everything
    float4 up;             // x output pixels per inner pixel, y 1 / length of the jitter row, z most samples remembered, w 1 = hdr.a tells smoke
    float4 meter;          // x lowest share counted, y highest share, z how far the shade is lifted, w how far the light is pressed (local exposure)
    float4 eye;            // x stops brighter or darker wished by the player, y 1 = body camera, z speed of getting used to the dark, w how well the eyes stand light (bleaching)
    float4 lens;           // x bend, y share of scattered light, z darker corners, w grain
    float4 blur;           // x share of the motion that the open shutter sees, y most pixels of 1080, z pixels of 1080 a dioptre for near things, w 1 / metres where the eye is focused
    float4 body;           // x pale (blood lost), y out of breath, z dazed, w pain
    float4 body2;          // x lids closed 0..1, y pulse 0..1 now, z cold, w pressure wave
    float4 wet;            // x drops on the glass, y their clock, z under water, w dirt on the lens
    float4 dirt;           // x mud on the lens of the body camera 0..1, yzw spare
    float4 scope;          // xy middle (uv), z radius (parts of the height), w softness of its edge; z = 0: the whole picture
    float4 sight;          // x night tube 0..1, y heat 0..1, z heat palette: 0 white hot, 1 black hot, w lines of the sensor
    float4 glass;          // x the eye is at a telescope 0..1, y 0 glass, 1 small screen, 2 heat, zw how far the eye is off its middle
    float4 time;           // x seconds, y picture number, z sharpening, w levels of the last picture's bits (255 or 1023)
    float4 cur;            // the print: x a, y d, z b, w c of  l^a / (l^(a*d) * b + c)
    float4 col;            // x crosstalk going in, y coming out, z hue kept, w share of colour
    float4 sunGlare;       // rgb light of the sun that the lens spreads, nits one degree away from its middle; w spare
    float4 sunAt;          // xy where the sun stands in the picture (uv), z degrees per height of the picture, w 0: not in it or not up
    float4 join;           // putting together: x box round the neighbours when still, y when moving (spreads), z samples remembered in motion, w sharpness of a sample's hill (output pixels)
    float4 join2;          // x at which speed (1 / output pixels) the box is tight, y how much of what does not fit is forgotten, z wide hill when nothing is known, w speed at which few samples are remembered
    float4 join3;          // x least weight of a new picture while things move, where no sample fell near (else edges get teeth), y hill of the smooth picture that is used there, z 1: a flash was lit in this picture or the last
    uint4 tA;              // x hdr, y depth, z motion, w misc
    uint4 tB;              // x color, y normal, z history (last), w lock (last)
    uint4 tC;              // x near motion, y notes (gone, smoke, thin), z near distance of the last picture, w put together (this picture)
    uint4 tD;              // x glare, y light grid (T3), z eye (BB), w afterimage
    uint4 tE;              // x near blur, y fastest motion per tile, z wide mean, w blue noise (128 x 128, rgba)
};
#ifdef __cplusplus
#undef float4x4
#undef float4
#undef uint4
#endif
