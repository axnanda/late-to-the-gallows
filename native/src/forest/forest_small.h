// What lies at your feet, chosen anew for every picture (forest_small.cpp)
#pragma once
#include "../render/passes.h"
namespace forest {
struct Kind { f32 H, lo, R, r; u32 low; u32 lod[3][4]; }; static_assert(sizeof(Kind) == 68);   // a shape: height, crown base, crown and stem radius; per level first corner and count of what is solid, then of what is cut out by a picture
constexpr u32 FIRST_GROWN = 73;                                        // shapes made while loading (forest_grown.cpp), after those of data/forest-mesh.bin
enum Grown : u32 { HayTall, HayLow, Turf, Goldenrod, Sedge, HeapA, HeapB, HeapC, NeedleHeap, MossHeap, BeechSprout, MapleSprout, OakSprout, Hobble, BranchA, BranchB, Plumes, Mullein, Tussock, GROWN };
u32 unfold(std::vector<Kind>& kinds, std::vector<u8>& corners, std::vector<u32>& order);   // bark runs once round a stem, not half way and back
void limbs(std::vector<Kind>& kinds, std::vector<u8>& corners, std::vector<u32>& order);   // boughs for the two farther levels, so that no leaf hangs in the air (forest_boughs.cpp)
void deadBoughs(std::vector<Kind>& kinds, std::vector<u8>& corners, std::vector<u32>& order);   // dry lower boughs on the stems of living trees (forest_boughs.cpp)
void grown(std::vector<Kind>& kinds, std::vector<u8>& corners, std::vector<u32>& order);
// Shrubs (forest_brush.cpp): shapes made while loading like the grown ones, but placed once like the trees and drawn with them, to 170 m
enum Brush : u32 { BlueTall, BlueLow, Witch, HobbleWide, Juniper, Canes, Meadowsweet, BeechClump, HemlockBush, Winterberry, BareBrush, OakScrub, MapleBrush, SpruceBush, BRUSH };
constexpr u32 FIRST_BRUSH = FIRST_GROWN + GROWN; static_assert(FIRST_BRUSH + BRUSH <= 128, "kinds in shaders/forest_cb.h");
constexpr bool isBrush(u32 k) { return k >= FIRST_BRUSH; } constexpr bool isDead(u32 k) { return k >= 46 && k < 58; }     // dead: logs, stumps, slash
void brushShapes(std::vector<Kind>& kinds, std::vector<u8>& corners, std::vector<u32>& order);
constexpr u32 SMALL = 15 + GROWN;                                      // kinds 58..72 of data/forest-mesh.bin: 6 leaves, 3 twigs, 3 grasses, 2 ferns, blueberry; then the grown ones
constexpr bool stands(u32 k /* 0..SMALL */) { return k >= 9 && !(k >= 15 + HeapA && k <= 15 + MossHeap) && k != 15 + BranchA && k != 15 + BranchB; }   // the rest lies flat on the slope
struct Item { V3 p; u32 a /* slope x, slope z, turn, size/64 */, b /* colour /2, own number */; }; static_assert(sizeof(Item) == 20);
struct SmallSeen { gpu::Tmp items{}; struct { u32 at = 0, n = 0; } r[SMALL * 2]; u32 count = 0; };
void countSmall(V3 eye, f32 much, f32 farther, u32 (&n)[SMALL * 2]);     // what lies in the whole circle round `eye`, by kind and level: for the budget (tests/forest_trod.cpp)
void dugSmall(f32 x0, f32 z0, f32 x1, f32 z1);                         // the ground changed there: plant it anew
void scatter(SmallSeen& s, const View& v, f32 much, f32 zoom, f32 farther /* 1, Ultra 1.25 */);
}
