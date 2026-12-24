// Inside src/forest only: what the game side (forest.cpp) and the drawing side (forest_draw.cpp) share.
#pragma once
#include "forest.h"
#include "../phys/phys.h"
#include <atomic>
namespace forest {
constexpr f32 HALF = 1024, CELL = 32; constexpr u32 GN = 64;          // plants lie sorted by cells of 32 m
// One plant as it lies in data/forest-place.bin (tools/export/forest.mjs)
struct Row { i16 x, z; u16 y, s; u8 yaw, girth, lean, dir, bow, keep, variant, species; u8 blue, green, red, biome; u16 radius, pad; }; static_assert(sizeof(Row) == 24);
struct DeadRow { i16 x, z; u16 y, s; u8 yaw, type, age, h, moss, biome, thrown, up; }; static_assert(sizeof(DeadRow) == 16);
// One plant as the chip reads it, 32 bytes
struct Plant { V3 p; f32 s; u32 a /* yaw, girth/100, lean/255, direction */, b /* bow, leaves kept, variant, char */, tint /* rgb /127.5, a = light from above */, c /* own number 0..255, height above which it is cut (dm), flags, biome */; }; static_assert(sizeof(Plant) == 32);
enum PlantFlag : u32 { Gone = 1, NoCrown = 2, Hurt = 4 /* FELL: has bites, see bite.cpp */, Torn = 8 /* FELL: broken, not sawn: its cut is a crown of splinters */ };
struct Cell { u32 first = 0, trees = 0, low = 0, firstLow = 0, firstBrush = 0, brush = 0; V3 mid{}; f32 r = 0; f32 top = 0; };
struct Variant { f32 H, lo, R, r; u32 lowPlant; };
struct Rub { V3 p; f32 r, strength; f64 at; V3 dir; };
struct Wood { std::vector<Plant> plants; std::vector<Cell> cells; std::vector<Variant> variants; u32 trees = 0, low = 0, dead = 0, firstBrush = 0; std::vector<u32> dirty; /* plants that changed */ std::vector<Rub> rubs; std::span<const u8> floor; /* 1024 x 1024 x 4, 2 m: kind of wood, openness, path, litter */ std::vector<u8> canopy; /* 512 x 512, 4 m: all, evergreen */ pack::File floorKeep; std::atomic<bool> loaded{false}; };
Wood& wood(); void trodStart(); void trodStep();                       // forest_trod.cpp
// Shrubs (forest_brush.cpp): plants behind the dead wood, sorted by cell; veilGive and veilTake (forest.cpp) put what one hides into the grid of cover() and take it out again
constexpr u32 MOST_BRUSH = 120000; void brushPlan(); void brushStart(); void brushStep(); void brushSave(Out&); void brushLoad(In&); void brushBreak(V3 p, f32 r, V3 dir /* {} = away */); u32 brushes(); bool brushAt(u32 i, V3& p, f32& r, f32& h, bool& stands); void veilGive(V3 p, f32 R, f32 H, f32 dense); void veilTake(V3 p, f32 R, f32 H, f32 dense);
// FELL (fell.cpp): what falls or lies: a place of its own for so many trees. Such a tree is drawn from its own model, everything above the cut, turned and moved; its foot stays where it stood as a plant that is cut
constexpr u32 DOWNS = 240, FALLS = 6 /* so many are on the way down at once, the rest waits its turn */;
struct Down { u32 tree = NONE; u8 state = 0 /* 0 free, 1 tips over the hinge, 2 loose, 3 lies */; Plant plant{}; Pose at /* the frame the tree stood in, where it is now */, shown /* in the last picture */; bool seen = false; f32 H = 1, cut = 0, rim = .1f, sway = 1; f32 g[4] = {} /* ground under foot, thirds and tip, against at.p.y */; f32 ax = 0, az = 0 /* along it, over its length on the ground */, side = 0 /* how the ground rises to its left */; phys::Body body; f32 top = 1e9f /* a piece of a trunk that broke again ends there */; bool bough = false; f32 age = 0, calm = 0; V3 vel, spin; f64 born = 0; };   // state 4: a piece that rolls, 5: a bough in the air, 6: a bough on the ground
Down* downs(); std::vector<u32>& downsChanged(); bool begun(u32 id, V3 push, f32 at, Id by); void fellStart(); void fellStep(); void fellSave(Out&); void fellLoad(In&); bool fellHides(V3 a, V3 b); void thinRoof(u32 id); void brushOf(V3 p, f32 r, f32 dense, f32 top);
// FELL (bite.cpp): what is taken out of a trunk before it falls or breaks. One row per bite and plant for the bark shader, 64 bytes
struct BiteRow { V3 at /* on the axis of the trunk */; f32 r; V3 up; f32 high; V3 out /* where its mouth looks */; f32 deep; u32 plant; f32 wide, seed; u32 kind /* 1 = clean: a wedge */; }; static_assert(sizeof(BiteRow) == 64); constexpr u32 BITEROWS = 96;
u32 biteRows(BiteRow* o, u32 most, V3 eye); void biteStart(); void crownStep(); V3 stemAt(const Plant& p, f32 H, f32 y); f32 stemThick(const Tree& t, f32 y); Down* logAt(u32 id, V3 at); bool breakLog(Down& d, f32 y, V3 dir, bool torn, Id by); void cleanCut(u32 id); void dropBough(u32 id, V3 at, V3 vel, f32 size);
}
