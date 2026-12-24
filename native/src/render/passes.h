// One picture, pass by pass. render/frame.cpp owns the order; every part draws itself through the functions below. Inner size (view.size) changes with the load; the interface is always sharp.
//
// G-BUFFER  color  RGBA8    rgb = square root of the base colour, a = baked occlusion
//           normal RGB10A2  rg = octahedral world normal *.5+.5, b = roughness, a = kind of surface: 0 usual, 1/3 leaf (light shines through), 2/3 skin/cloth/hair, 1 free
//           misc   RGBA8    r = metal, g = strength of light shining through or of the skin effect, b = wet 0..1, a = warmth for thermal sights
//           motion RG16f    where this point was in the last picture minus where it is now, in uv
//           hdr    RGBA16f  light the surface sends out itself; lighting is added here afterwards. 1.0 = 1 nit x exposure (see frame.hlsli: PRE-EXPOSED)
//           depth  D32      REVERSED: 1 near, 0 endless
#pragma once
#include "draw.h"
struct View { M4 view, proj, viewProj, invViewProj, prevViewProj /* all without jitter except proj/viewProj */, viewProjClean; V3 eye, prevEye; Frustum frustum; U2 size, outSize; V2 jitter /* in pixels */; f32 near_, fovY, exposure; u32 frame; u64 cb /* address of the frame constants: c.frameVa(v.cb) */; bool cut; };
struct Shots { gpu::Tex color, normal, misc, motion, hdr /* another texture before and after the light: always ask s.hdr */, depth, depthPrev /* pyramid of the farthest depth, R32F, 8 steps, texel = pixel >> (step + 1): test with boxHidden() of shaders/cull.hlsli. Last picture's until the g-buffer is done, then this one's */, ao, sunShadow /* R8, the sun's or moon's light that arrives, inner size */, hdrPrev /* last picture before post, for reflections */, final_ /* after post, output size, before the interface */; };
constexpr u32 CASCADES = 4;
struct ShadowView { M4 viewProj; Frustum frustum; gpu::Tex map /* array of CASCADES */; u32 slice; f32 texel /* metres per texel */; bool still /* only things that never move: cached */, moving /* only things that move */; i32 sun = -1 /* which of the sun's maps, 0 near .. 3 far; -1 a lamp's. slice is only the place in `map`, which can be the spare map */; f32 reach = 0 /* lamps: metres of light */; V3 from{} /* lamps: where it hangs */; };
struct FrameCB;
namespace render {
void start(); void frame(f64 dt); const View& view(); Shots& shots(); bool loading();     // frame() is the whole picture. While loading only ui::loading() is drawn
// The constants of the picture (shaders/frame_cb.h) stay between pictures: put your table numbers (tabC, tabD, tabE, tabF, landMap, grid...) and values (sunColor, skyUp, fog, wet, wind...) into constants() in startDraw(), step() or show(). frame() fills only: matrices, eye, size, outSize, jitter, lens, light, mesh, count, tabA, tabB, tabD.zw, full, and sun/sunColor/sky* from W as long as sunColor.w is 0.
FrameCB& constants(); void setExposure(f32 e);                       // post: nits * e = value in hdr; taken over by the next picture. Until the first call it is worked out from W.sunLux + W.skyLux
struct Options { f32 scale = .667f; bool autoScale = true; i32 shadows = 2, forest = 2, fog = 2, post = 2 /* 0 smooth, 1 balanced, 2 full, 3 ultra */; f32 reach = 1 /* how much farther plants, stones and things are drawn: 1.25 with Ultra */; i32 rays = 0 /* the switch Ray tracing: 1 on (src/render/rays.h) */; i32 near_ = 1 /* coloured light from what is near, .3 ms: 0 off */, fine = 3 /* 3 everything; 2 all mirrors at half size, far trees mostly from one direction; 1 mirrors in half the steps, clouds over the sky with 2 reads, short sun march; 0 mirrors only on what is smooth, no contact under lamps, clouds in long steps. The size chooser sets it (size.h) */; f32 targetMs = 14.5f; bool showTimes = false, thermal = false, night = false, fullMirrors = false /* every pixel asks for itself, to compare: --mirrors=full */; }; Options& options(); const char* raysAre();                              // one line for the menu: what the switch does on this machine
}
// ---- what the parts give (each in its own folder). gbuffer(): targets are set, c.frameVa is set; use View to cull. cull(): compute before it. shadow(): called per cascade and per piece of work.
namespace land { void startDraw(); void cull(gpu::Cmd&, const View&); void gbuffer(gpu::Cmd&, const View&); void shadow(gpu::Cmd&, const View&, const ShadowView&); void water(gpu::Cmd&, const View&, Shots&); }
namespace forest { void startDraw(); void cull(gpu::Cmd&, const View&, const ShadowView* shadows, u32 n); void gbuffer(gpu::Cmd&, const View&); void shadow(gpu::Cmd&, const View&, const ShadowView&); }
namespace sky { void level(i32 graphics) /* 3 = Ultra: finer haze */; void startDraw(); void prepare(gpu::Cmd&, const View&) /* tables, clouds, ambient light, haze volumes */; void haze(gpu::Cmd&, const View&, Shots&) /* fills the haze volume after the shadows */; void apply(gpu::Cmd&, const View&, Shots&) /* sky and haze over the lit picture */; }
namespace fx { void startDraw(); void simulate(gpu::Cmd&, const View&); void decals(gpu::Cmd&, const View&, Shots&) /* into the g-buffer */; void shine(gpu::Cmd&, const View&, Shots&) /* smoke, sparks, fire, glass, rain: over the lit picture */; }
namespace post { void startDraw(); void run(gpu::Cmd&, const View&, Shots&) /* put together over time, bring to full size, eye, lens, colour -> final_ */; }
namespace ui { void startDraw(); void draw(gpu::Cmd&, gpu::Tex to); void loading(gpu::Cmd&, gpu::Tex to, f32 part, const char* what); }
