// What the files of mind/ share among themselves. Nobody else includes this.
#pragma once
#include "mind.h"
#include "../robots/robots.h"
namespace mind {
struct FarmBox { f32 x, z, yaw, hx, hz, y0, y1; u8 flags; }; struct FarmDoor { const char* id; const char* of; f32 x, z, y, w, nx, nz; }; struct FarmPost { const char* id; f32 x, z, yaw; }; struct FarmRoute { const char* id; u32 n; struct P { f32 x, z, wait, yaw; } p[12]; };
struct FarmFloor { f32 x, z, c, s, y, x0, x1, z0, z1; }; struct FarmCover { f32 x, z, r; u8 high; }; struct FarmSpot { const char* id; f32 x, z, y; };
constexpr f32 YARD = 298.9f;                                              // height of the yard the tables are measured from
std::span<const FarmBox> boxes(); std::span<const FarmDoor> doors(); std::span<const FarmPost> posts(); std::span<const FarmRoute> routes(); std::span<const FarmCover> covers(); V3 spotAt(const char* id, V3 other); const FarmPost* postAt(const char* id);
bool shaftNear(V3 a, V3 b, V3& top, V3& foot) /* the ladder between above and below that is the least way round */; f32 floorAt(f32 x, f32 z);                                                // land or the floor of a building
// nav.cpp
void navStart(); void navBegin() /* first in the step: collects the finished ways, changes the grid */; void navEnd() /* last: sends new questions to the workers */; bool stands(f32 x, f32 z); f32 cellCost(f32 x, f32 z); f64 navSeconds(); void navCount(u32& cells, u32& tiles) /* opened since the last call */;
void wallGone(V3 at, f32 r);                                              // a piece of wall broke: is there a way through now?
void navSave(Out&); void navLoad(In&);
// sense.cpp
void senseStart(); void senseStep(); void senseShare() /* the loudest sound, the signs of the player: once per step */; struct Seen { bool on = false; f32 height = 1.7f, visible = 0, heat = 0, loud = 0, smell = 0, radio = 0; V3 head, mid, feet, v; Id car; f32 stance = 0; bool weapon = false; }; void pretend(const Seen* s) /* tests: these signs instead of the player's */; const Seen& body() /* only sense.cpp and the aim of who sees him */;
struct Heard { V3 at; f32 loud; u8 what; Id by; }; std::span<const Heard> sounds() /* of the step before, that mean something */; f32 earAt(V3 ear, f32 keen, const Heard& h);
const char* whyLine(char why, f32 d);
// warden.cpp
void wardenStart(); void wardenStep(); void seenBy(Man* m, V3 at) /* a person is sure of him right now */; void shotHeard(V3 at, bool blast); void bodyFound(Id of, V3 at, Id by); f64 seenLast(); V3 seenWhere(); const char* placeName(V3 at); bool may(const char* key, Id who, f32 gap) /* not said by him within gap seconds */; void say(Id who, V3 at, const char* key, f32 gap = 6, f32 loud = 25); void wardenSays(const char* key, f32 gap = 6); void clearView(V3 at, f32 yaw, f32 range, f32 half) /* somebody looked there and saw nothing */; f64 looking(V3& at) /* the claim they look at now */; void setAlarm(Alarm a); void wardenSave(Out&); void wardenLoad(In&); void drew() /* he fired, hurt or aimed: weapons free */; void met(Man* m, V3 at) /* somebody is sure of him and looks at him now: the challenge, then fire */; bool known() /* tonight an intruder has been seen: never "calm" again */; f64 firstMet() /* when the first of them was sure of him; below 0: nobody yet */; f64 heardLast(V3& at) /* his last shot or blast */;
// men.cpp
void menStart(); void menStep(); std::vector<Man>& crew(); void menSave(Out&); void menLoad(In&); u32 menCount(); void callOut(V3 at, Alarm knows, f32 range, Id by);
Rng& dice(); void ownGraph() /* core = node 0, mast = node 1, then a node and a radio link for each man; hack and robots add theirs */; bool gone(const Man& m);
}
