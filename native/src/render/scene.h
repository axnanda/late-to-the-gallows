// The drawing of everything that was given to draw::add (render/draw.cpp), as the picture (render/frame.cpp) calls it, in this order:
//   scene::startDraw()                      once, with the others: pipelines and buffers (it calls nothing of res::, res::start() has run)
//   scene::prepare(c, v, cb)                first in the picture, before anything is culled: copies what has changed to the chip and fills these fields of the frame constants:
//                                           mesh.xyzw, count.y (objects), count.z (lamps), tabA.x (objects), tabA.y (bones), tabA.z (lamps), lens.w. So: fill the rest of cb, call prepare, THEN gpu::tmp(cb).
//   scene::cull(c, v, s, sun, n)            compute: one list per view. Reads s.depthPrev (R32F, smallest = farthest of four, half size, steps down to 1x1; {} = no test) through v.prevViewProj
//   scene::gbuffer(c, v)                    targets color, normal, misc, motion, hdr + depth are set. Hands are drawn FIRST in their own depth range (.9..1), so land and forest behind them cost nothing
//   scene::shadow(c, v, sv)                 the same ShadowView that cull() was given (found by its matrix). sv.still: only things flagged Still; sv.moving: only the others; none of both: all
//   scene::glass(c, v, s)                   from fx::shine: targets are set (hdr + depth read only); sorted far to near
//   scene::debug(c, v, to, depth)           lines, balls and text of draw::line... over the finished picture; depth may be {}
// Formats it is built for: SceneFormats below. If a target gets another format, change it here only.
#pragma once
#include "passes.h"
struct FrameCB;
namespace scene {
constexpr gpu::Fmt fmtColor = gpu::Fmt::RGBA8, fmtNormal = gpu::Fmt::RGB10A2, fmtMisc = gpu::Fmt::RGBA8, fmtMotion = gpu::Fmt::RG16f, fmtHdr = gpu::Fmt::RGBA16f, fmtDepth = gpu::Fmt::D32, fmtSun = gpu::Fmt::D16 /* the sun maps */;
constexpr u32 MAX_VIEWS = 12;                                          // the picture + up to 11 shadow views (sun and lamps) per picture
void startDraw(); void prepare(gpu::Cmd& c, const View& v, FrameCB& cb);
void cull(gpu::Cmd& c, const View& v, const Shots& s, const ShadowView* shadows, u32 n);
void gbuffer(gpu::Cmd& c, const View& v); void shadow(gpu::Cmd& c, const View& v, const ShadowView& sv); void glass(gpu::Cmd& c, const View& v, Shots& s);
void debug(gpu::Cmd& c, const View& v, gpu::Tex to, gpu::Tex depth = {});
// Lamps: the brightest for this eye first, at most 256, flashes included. The same rows lie on the chip in buffer tabA.z, 64 bytes each (shaders/lamps.hlsli reads them). shadowSlot is for FRAME: write it with setShadow before prepare() if a lamp got a map.
struct LampRow { V3 p; f32 range; V3 color /* candela */; f32 radius; V3 dir; f32 cosOut; f32 cosIn; u32 shadowSlot /* bits 0 to 7: 255 = none; 8, 9: shape; 10: hangs under the ground */; f32 fog; u32 id /* draw::Lamp.id, 0 for a flash */; };
void testScene(const View& v);                                       // --scenetest=N or model/<name>
std::span<const LampRow> lamps(); void setShadow(u32 lampId, u32 slot); bool wantsShadow(u32 lampId);
u32 rowsChanged();                                                     // how many Still things came, went or changed since the last call: the cached sun maps must be drawn again
struct RayThing { u32 object, model; f32 far_, r; bool walks /* moved by bones: people */; M34 at; }; void rayThings(V3 eye, f32 reach, std::vector<RayThing>& out); u32 flagsOf(u32 material) /* res::MatFlag */;   // for rays.cpp: everything that is drawn within reach (not the hands), as of prepare()
bool hasHands(); i32 indirectWorks();                                 // do indirect DRAWS work on this machine? 1 yes, 0 no: cull on the processor, -1 not known yet (first pictures of a mission): cull on the processor. LAND, FOREST: please ask here instead of testing yourselves
}
