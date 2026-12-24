// What lies at your feet, chosen anew for every picture (forest_small.cpp)
#pragma once
#include "../render/passes.h"
namespace forest {
constexpr u32 SMALL = 15;                                              // kinds 58..72 of data/forest-mesh.bin: 6 leaves, 3 twigs, 3 grasses, 2 ferns, blueberry
struct Item { V3 p; u32 a /* slope x, slope z, turn, size/64 */, b /* colour /2, own number */; }; static_assert(sizeof(Item) == 20);
struct SmallSeen { gpu::Tmp items{}; struct { u32 at = 0, n = 0; } r[SMALL * 2]; u32 count = 0; };
void scatter(SmallSeen& s, const View& v, f32 much, f32 zoom, f32 farther /* 1, Ultra 1.25 */);
}
