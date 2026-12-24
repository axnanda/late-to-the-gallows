// The halls under the farm (tools/farm_deep.py): where there is air in the rock, what one walks on down there, holes in the land, water, who may go where, the big lift, doors that open from one side only.
// Everything else in the game asks by x and z how high the ground is; below the ground that is the wrong floor. So: ask ground(p) / under(p) with the whole place.
#pragma once
#include "../game/game.h"
#include <span>
#include <string>
#include <vector>
namespace deep {
struct Void { std::string name; f32 x, z, c, s, hx, hz, y0, y1 /* floor at -hz and +hz */, h; bool walk; bool has(V3 p, f32 e = 0, f32 eUp = 0) const { f32 dx = p.x - x, dz = p.z - z, a = dx * c - dz * s, b = dx * s + dz * c; if (std::abs(a) > hx + e || std::abs(b) > hz + e) return false; f32 f = y0 + (y1 - y0) * clampf((b + hz) / (2 * hz)); return p.y > f - e - eUp && p.y < f + h + e; } };
struct Hole { f32 x, z, yaw, hx, hz, below /* only ground lower than this is taken away */; };
struct Patch { f32 x, z, c, s, hx, hz, y0, y1; u32 layer /* 1 shelter, 2 works, 3 the deep */; f32 at(f32 px, f32 pz) const { f32 b = (px - x) * s + (pz - z) * c; return y0 + (y1 - y0) * clampf((b + hz) / (2 * hz)); } bool in(f32 px, f32 pz, f32 e = 0) const { f32 dx = px - x, dz = pz - z; return std::abs(dx * c - dz * s) <= hx + e && std::abs(dx * s + dz * c) <= hz + e; } };
bool any();                                                          // the packs have halls below
const std::vector<Void>& voids(); std::span<const Hole> holes(); const std::vector<Patch>& patches();
const Void* in(V3 p, f32 e = 0);                                     // the room of air this place is in, null = none
bool under(V3 p);                                                    // below the ground, in a hall, a passage or a shaft (20 cm into the walls still count). Quick: may be asked thousands of times in a step
bool below(V3 p);                                                    // the same for whatever has got stuck in the rock near the halls: do not lift it up into the daylight
bool hole(f32 x, f32 z, f32 y, f32 e = 0);                           // is the ground of this height taken away here
f32 floor(V3 p);                                                     // what lies under this place down there (quays, landings); -1e9 = nothing
f32 ground(f32 x, f32 z, f32 y);                                     // land::height above, floor() below: for everybody who knows how high he is
f32 water(f32 x, f32 z, f32 y);                                      // level of the water for whoever is at this height: below only the pool of the quarry
f32 closed(V3 eye);                                                  // 0 under the sky .. 1 so deep that nothing of the day is seen: weather, forest, sun and clouds need not be drawn
struct Pool { f32 x, z, hx, hz, level, bed; }; const Pool* pool();
// ---- ways below: a grid of half metres on three floors, with stairs between them. Points of a way are places to walk to
bool way(V3 from, V3 to, std::vector<V3>& out, f32 r = .3f); bool clear(V3 a, V3 b); V3 nearest(V3 p, f32 reach = 4) /* free place next to it */;
// ---- who lives below (dwellers.cpp)
void dwellersPlace() /* robots::start asks for the machines of the halls */; void dwell(u32 machine, f32 dt) /* its thoughts, some times a second */; void dwellersStart(); void dwellersStep(bool in); void dwellersSave(Out&); void dwellersLoad(In&);
enum class Core : u8 { Cold /* nobody touched it: the silent way is open */, Wait /* it holds itself shut for now */, Open /* the next tray can be torn out */, Done }; Core coreState(); u32 coreStage() /* 0..3 */; void coreTorn(V3 at) /* he pulls while it is awake: the fight, a stage further */; u32 awake() /* of those on the hooks */; void raise(V3 at, bool sure) /* somebody below knows of him */; f32 dread(V3 at) /* 0..1: how near something walks that hung a moment ago */; bool hotBelow() /* they look for him down there */; V3 lastBelow();
// ---- the game's side
void load(); void start(); void step(); void save(Out&); void load(In&);
u32 liftAt() /* 1..3, 0 = between */; void callLift(u32 level, Id by); bool been(std::string_view room); u32 found() /* rooms seen */; u32 rooms(); bool mindOut() /* the thing on the island is dead: the optional big goal */;
}
