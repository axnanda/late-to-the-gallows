// The wood: trees with trunks you hide behind, crowns that hide you from above, undergrowth that makes noise and hides you. Placement is baked (data/forest.bin). Drawing: render/passes.h.
#pragma once
#include "../game/game.h"
namespace forest {
struct Tree { u32 id; V3 p; f32 radius, height, crown /* radius of the crown */; u8 kind /* species */; bool evergreen, standing; f32 lean; };
void load(); void start(); void step(); void save(Out&); void load(In&);
void near(V3 p, f32 r, std::vector<Tree>& out);                       // standing trunks
const Tree& tree(u32 id);
f32 cover(V3 a, V3 b);                                                // 0 = open, 1 = nothing seen from a to b through leaves, trunks and bushes; 60 m cost under 2 us
f32 roof(V3 p, bool evergreenOnly = false);                           // 0..1 how closed the crowns are above
f32 bush(V3 p);                                                       // 0..1 how deep in undergrowth: hides, slows, rustles
void fell(u32 id, V3 push, f32 atHeight, Id by = {});                 // it breaks there: tips over its cut, breaks or brushes its neighbours, hurts what is below, lies there as cover and in the way; a stump stays (fell.cpp)
bool bite(u32 id, V3 at, V3 dir, f32 work /* 1 = through a stem of 30 cm */, bool clean /* saw, axe */, Id by); f32 bitten(u32 id, f32 y) /* 0..1 how far it is there */; f32 shotWork(u32 gun, f32 joule); f32 blowWork(f32 joule); f32 stemWork(f32 radius); void shake(u32 id, f32 much) /* something heavy ran against it: leaves and boughs come down */;   // standing or lying: the wood shows it, at 1 it breaks there (bite.cpp)
bool comingDown(V3 at, V3& aside);                                     // a trunk is about to come down here, and which way is out
bool fellOn(V3 at, f32 r);                                             // true in the step in which a trunk has come down across this spot: lines, posts, fences
u32 falling(); bool lies(u32 id, V3& foot, V3& tip);                  // how many are on their way down; where a felled one lies
void press(V3 p, f32 r /* up to 9 m */, f32 much /* 0..1 = flat */, V3 dir = {} /* {} = away from p */);   // grass, ferns and sprouts lie down there and come up again in three to six minutes (forest_trod.cpp presses under feet, bodies, wheels and blasts by itself)
struct Trod { f32 much = 0, x = 0, z = 0; }; Trod trod(f32 x, f32 z);
void rub(V3 p, f32 r, f32 strength);                                  // something moves through: bushes bend, leaves fall
}
