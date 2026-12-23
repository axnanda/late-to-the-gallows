// Inside src/land only: what lies on the chip.
#pragma once
#include "../render/passes.h"
#include "../core/pack.h"
namespace land {
struct Chip { gpu::Tex height, normal, kindsA, kindsB, road, yard, noise, color, relief, farH, stain; V4 stainMap{}; }; extern Chip chip;
gpu::Tex picture(const char* name, const char* what); void bindLand(gpu::Cmd& c);
void startStains(); void drawStains(gpu::Cmd& c, V3 eye); void startWater(); void prepareWater(); void startStones(); void cullStones(gpu::Cmd& c, const View& v); void drawStones(gpu::Cmd& c, const View& v); void shadowStones(gpu::Cmd& c, const ShadowView& s);
}
