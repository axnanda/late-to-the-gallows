// The cloud of a blast is ONE body that boils: a cap that climbs and rolls over itself like a ring of smoke, the stem it draws up, a skirt of dust that runs out along the ground. Marched through by shaders/fx_boil.ps.hlsl.
// Here is only how it moves and grows; fx.cpp starts and steps it, fx_draw.inl draws it. docs/fx.md says what it costs.
#pragma once
#include "../core/math.h"
#include <span>
struct View;
namespace fx {
constexpr u32 BOILS = 10, BOILS_SEEN = 5;
struct Boil {
    V3 at;                      // where it began, on the ground (or the middle of a puff in the air)
    f32 ground = 0;             // height of the ground there
    f32 wide = 2;               // radius of the cap when the blow is over, m
    f32 rise = 4;               // m/s at first
    f32 lift = 1;               // m/s that its heat keeps up
    f32 hot = 0;                // 0 = dust only, 1 = burning fuel
    f32 burns = .3f;            // seconds until its fire is out
    f32 skirt = 4;              // how far the dust runs along the ground, m (0 = none)
    f32 stem = .4f;             // share of the cap's radius (0 = none)
    f32 life = 8, thick = 1;    // seconds; how much smoke
    V3 soot{.045f, .040f, .036f}, soil{.10f, .083f, .064f};   // share of light sent back
    f32 soiled = .5f;           // 0 = all soot, 1 = all dust
    Pose room; V3 roomHalf{};   // in a room it fills the room and no more: the walls hold it. No size = under the open sky
};
struct BoilRow { V4 rect /* of the picture */, cap /* middle, radius */, foot /* where the stem stands, its radius m */, soot /* colour, how thick per metre */, soil /* colour, how much of it */, heat /* 0..1, how far it has rolled, steps, seed */, skirt /* radius, height, how thick, nearest place along the view */, form /* 0 ball .. 1 mushroom, how old 0..1, height of the ground, seconds */, lo, hi /* the box that holds it, in a frame that is turned with the room: cos, sin in w */; };
static_assert(sizeof(BoilRow) == 160);
void boilStart(u32 seed);
void boil(const Boil& b);
void boilStep(f32 dt);
u32 boilRows(std::span<BoilRow> out, const View& v);   // those that are seen, the far ones first
}
