// Inside src/forest only: what the game side (forest.cpp) and the drawing side (forest_draw.cpp) share.
#pragma once
#include "forest.h"
#include <atomic>
namespace forest {
constexpr f32 HALF = 1024, CELL = 32; constexpr u32 GN = 64;          // plants lie sorted by cells of 32 m
// One plant as it lies in data/forest-place.bin (tools/export/forest.mjs)
struct Row { i16 x, z; u16 y, s; u8 yaw, girth, lean, dir, bow, keep, variant, species; u8 blue, green, red, biome; u16 radius, pad; }; static_assert(sizeof(Row) == 24);
struct DeadRow { i16 x, z; u16 y, s; u8 yaw, type, age, h, moss, biome, thrown, up; }; static_assert(sizeof(DeadRow) == 16);
// One plant as the chip reads it, 32 bytes
struct Plant { V3 p; f32 s; u32 a /* yaw, girth/100, lean/255, direction */, b /* bow, leaves kept, variant, char */, tint /* rgb /127.5, a = light from above */, c /* own number 0..255, height above which it is cut (dm), flags, biome */; }; static_assert(sizeof(Plant) == 32);
enum PlantFlag : u32 { Gone = 1, NoCrown = 2 };
struct Cell { u32 first = 0, trees = 0, low = 0, firstLow = 0; V3 mid{}; f32 r = 0; f32 top = 0; };
struct Variant { f32 H, lo, R, r; u32 lowPlant; };
struct Rub { V3 p; f32 r, strength; f64 at; V3 dir; };
struct Wood { std::vector<Plant> plants; std::vector<Cell> cells; std::vector<Variant> variants; u32 trees = 0, low = 0, dead = 0; std::vector<u32> dirty; /* plants that changed */ std::vector<Rub> rubs; std::span<const u8> floor; /* 1024 x 1024 x 4, 2 m: kind of wood, openness, path, litter */ std::vector<u8> canopy; /* 512 x 512, 4 m: all, evergreen */ pack::File floorKeep; std::atomic<bool> loaded{false}; };
Wood& wood();
}
