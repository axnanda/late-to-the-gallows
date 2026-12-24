// The small stuff of a wreck: splinters, crumbs of brick and plaster, slivers of glass, scraps of tin, tufts of wool, chips. Hundreds of them, each a drawn thing of one of a few shared pictures, with a flight and a bounce of
// its own (no body in the physics). They stay where they fall until the pool needs their place; feet, cars and blasts push them about.
#pragma once
#include "inner.h"
namespace matter {
enum class Bit : u8 { Splinter, Long /* splinter as long as a hand */, Clay, Lime, Stone, Glass, Tin, Wool, Straw, Kinds };
void bitsStart(); void bitsStep(); void bitsShow(f32 part); u32 bits(); u32 bitsAwake();
void bitsOut(Bit what, V3 at, V3 dir /* most fly this way */, f32 speed, u32 count, V3 spread /* half a box they start in */, const Quat& turn = {}, f32 size = 1);
void bitsOf(Mat m, V3 at, V3 dir, f32 speed, u32 count, V3 spread, const Quat& turn = {}, f32 size = 1);   // what this stuff leaves
void bitsWake(V3 at, f32 r, V3 push);                                  // the floor has gone, or something swept them away
}
