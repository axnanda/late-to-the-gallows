// Sun maps, corners, lamps in tiles and the lighting pass. Used by frame.cpp only.
#pragma once
#include "passes.h"
#include "../../shaders/frame_cb.h"
namespace light {
constexpr gpu::Fmt fmtSun = gpu::Fmt::D16;
void start(); void level(i32 graphics) /* 0 to 3 = Ultra: sun maps are made anew, only when the choice changes */; void targets(U2 full);                                  // once, at the allocated size
void constants(const View& v, FrameCB& cb, bool cut);                 // before the constants go up: where the sun maps lie, table numbers
std::span<const ShadowView> shadowViews();                           // the maps (or halves of them) that are drawn in this picture
void sunMaps(gpu::Cmd& c, const View& v, void (*more)(gpu::Cmd&, const View&, const ShadowView&));   // calls land, scene, forest shadow(), then more()
void afterGbuffer(gpu::Cmd& c, const View& v, Shots& s);              // depth pyramid, corners, sun mask, lamp tiles
void shade(gpu::Cmd& c, const View& v, Shots& s, gpu::Tex to);        // the light itself: s.hdr (glow) -> to
void forget();                                                        // every cached map is drawn again
}
