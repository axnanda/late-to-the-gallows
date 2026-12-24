// What the compound adds to data/world.lfw beside the buildings (tools/farm_yard.py): walls and floors for whoever walks (mind/nav.cpp), ground that is cleared of trees (forest), scanned furniture. A pack without these blocks gives empty lists.
#pragma once
#include "farm.h"
namespace farm {
struct WalkBox { f32 x, z, yaw, hx, hz, y0, y1; u32 flags; }; std::span<const WalkBox> walkBoxes();      // heights over the yard (298.9); flags as in mind/farm_data.inc
struct WalkFloor { f32 x, z, c, s, y, x0, x1, z0, z1; }; std::span<const WalkFloor> walkFloors();
struct Clearing { f32 x, z, yaw, hx, hz; bool has(f32 px, f32 pz) const { f32 c = std::cos(yaw), s = std::sin(yaw), a = px - x, b = pz - z; return std::abs(a * c - b * s) < hx && std::abs(a * s + b * c) < hz; } }; std::span<const Clearing> clearings();   // may be asked before farm::load()
// ---- scanned furniture: stands still until somebody shoots it, drives into it or blows it up; then it falls over like anything else, and what is hurt enough goes to pieces
void propsStart(); void propsStep(); void propsShow(f32 part); void propsSave(Out&); void propsLoad(In&); struct Parked { std::string_view model; Pose at; }; std::span<const Parked> parked();   // vehicles that stand on the ground of the compound: not furniture, mission/yard.cpp makes real ones of them
u32 propsStanding(); u32 propsMoved();
}
