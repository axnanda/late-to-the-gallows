// Inside src/land only: what the drawing needs from the data.
#pragma once
#include "land.h"
namespace land {
constexpr u32 N = 2049; constexpr f32 HALF = 1024, FAR_HALF = 14000;
const std::vector<f32>& map(); const std::vector<f32>& farMap(); u32 farN(); void normalAt(u32 i, u32 j, i16 out[2]);
struct MinMax { f32 lo, hi; }; MinMax bounds(f32 x, f32 z, f32 size);                 // lowest and highest ground of a square
struct Dug { f32 x, z, r; }; const std::vector<Dug>& dugs();                        // every crater of this mission
struct Stain { f32 x, z, r, turn; u32 what; }; const std::vector<Stain>& stains(); u32 stainsEver();
u32 mapVersion();                                                                  // goes up when the ground was put back or loaded: send everything again
std::vector<Changed>& toSend();                                                    // squares of heights the chip has not seen yet
}
