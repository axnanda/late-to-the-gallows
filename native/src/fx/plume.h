// The smoke over a fire is ONE body, not a heap of puffs: a chain of parcels that rise, are carried off by the wind (gusts included), take in air and grow. Its picture is marched through by shaders/fx_plume.ps.hlsl.
// Here is only the chain and what the chip gets of it: no drawing. fx.cpp steps it, fx_draw.inl draws it. docs/fx.md says what it costs.
#pragma once
#include "../core/math.h"
#include <span>
struct View;
namespace fx {
constexpr u32 PLUMES = 24, PARCELS = 30, LEVELS = 16, PLUMES_SEEN = 8;
struct PlumeNode { V4 at /* middle, radius */, in /* swallowed per metre, metres of smoke since the start (noise lies in it), reach of its ball round the ray, how old 0..1 */; };
struct PlumeRow { V4 rect /* of the picture, -1..1 */, axis /* the way it goes on the whole, between up and the wind: its places are counted along it; how far it reaches */, foot /* where it begins, nearest place along the view */, color /* share of light sent back, steps */, fire /* where it burns, half size of the flame */, glow /* candela of it, seed */; PlumeNode n[LEVELS]; }; static_assert(sizeof(PlumeRow) == 96 + LEVELS * 32);
void plumeStart(u32 seed);
u32 plumeNew(V3 at, f32 size, V3 color, f32 thick = 1);                             // 0 = none left. It goes on until plumeEnd; what is in the air then drifts away by itself
void plumeMove(u32 p, V3 at, f32 size); void plumeFire(u32 p, V3 at, V3 candela, f32 half); void plumeEnd(u32 p);
void plumeStep(f32 dt);
f32 plumeThick(V3 a, V3 b);                                          // how much smoke lies between two places (0 none, 1 = a third is seen through it)
u32 plumeRows(std::span<PlumeRow> out, const View& v);               // those that are seen, the far ones first
}
