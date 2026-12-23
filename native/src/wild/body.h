// The shapes of the animals (models from tools/cook_wild.py) and how they move. Only wild.cpp reads this.
#pragma once
#include "wild.h"
#include "../render/draw.h"
namespace wild {
struct Gait { f32 v = 0, phase = 0, graze = 0, alarm = 0, flag = 0, look = 0, t = 0, wing = 0 /* birds: 0 folded, 1 flies */; };
struct Draw { ::draw::Obj obj; u32 model = 0; };
void drop(Draw& d); void draw(Draw& d, Beast k, const Pose& at, f32 size, const Gait& g, bool on);
void deerPose(const res::Model& m, const Gait& g, std::vector<Pose>& out /* model space, one per bone */);
}
