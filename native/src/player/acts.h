// What a row in the tables of the hands is made of: acts.cpp (common ones, and all about guns) and acts_body.cpp (his body: doors, healing, climbing, eating, throwing, paper and screens). A row is found by its name, the body's own table first.
#pragma once
#include "motion.h"
#include <span>
namespace player {
namespace rows {
using G = anim::Grip;
enum In : u8 { Home /* where the hand belongs: on the gun, or hanging */, E /* before his eyes */, Th /* at the thing: x right, y up, z back to him */, Bo /* his own body: below the eyes, whichever way he looks up or down */ };
enum How : u8 { Soft, Hit, Stay };
struct Key { f32 u = 0; In in = Home; V3 p, d{0, 0, -1}, n{0, -1, 0}; G f = G::Rest; How how = Soft; };
struct Thing_ { const char* model = nullptr; int role = 1; f32 from = 0, to = 1; V3 off, turn; f32 size = 1; };
struct Act_ { const char* name; f32 secs; u8 flags; f32 la, lb, down /* the eyes: radians down */, side; Thing_ thing; Key a[9] /* the hand that fires, or the free one */, b[9] /* the other */; };
constexpr V3 L_(V3 v) { return {-v.x, v.y, v.z}; }
constexpr V3 Ahead{-.16f, .10f, -1}, Up{-.08f, 1, -.16f}, Cross{-.88f, .28f, -.38f}, Low{-.12f, -.80f, -.60f}, Dip{-.15f, -.35f, -.90f};   // where fingers point (right hand)
constexpr V3 In_{-1, 0, .05f}, Dn{0, -1, 0}, Away{0, .06f, -1}, Me{-.12f, .12f, 1}, Sky{-.10f, 1, .15f}, Slant{-.72f, -.66f, .10f};     // where the palm looks
}
std::span<const rows::Act_> bodyActs();                                 // acts_body.cpp
void actAim(V3 at) /* the thing under his hand has moved: the act goes along */;
void bodyActsStart(); void bodyThink(bool busy) /* once a step after the others; busy: somebody else keeps his hands already */; void bodyDoor(u32 door, std::string_view verb, V3 at) /* a hand on the leaf, and it goes with it */;
std::string_view bodyFor(std::string_view verb, std::string_view what, f32 seconds, bool& one) /* the act for the word of an offer; empty: ask actFor() */; std::string_view tendAct(int zone, std::string_view usual) /* splint, needle, or what is usual */;
// ---- places in the world for hands without a table: touch.cpp lays them (0 left, 1 right). k 0..1 how much
struct Lay { f32 k = 0; V3 p, palm, along; anim::Grip grip = anim::Grip::Rest; f32 fast = 12; };
bool layEdge(Lay* w) /* over a wall or up on something: each hand on the edge that is really there. false: none found */; void layCrawl(Lay* w, f32 yaw, bool gun, f32 dt); void layWade(Lay* w, f32 yaw, bool gun, f32 dt); void layGround(Lay* w, f32 yaw, bool gun, f32 dt) /* steep ground, a hard landing */;
}
