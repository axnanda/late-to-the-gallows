// Between the frames of buildings and src/farm, which owns their picture and their bodies while they stand.
#pragma once
#include "inner.h"
#include "../fx/wounds.h"
namespace matter {
struct Adopt { Pose at; V3 half; Mat mat; f32 mass, joule; bool foot, pane, loose; u32 farm; }; struct AdoptBond { u32 a, b; f32 newton; V3 at; };
void frameRoom(size_t nodes, size_t bonds); void frameAdopt(u32 building, const char* name, std::span<const Adopt> parts, std::span<const AdoptBond> bonds); void frameGuyed(u32 building); void frameTopple(u32 building, f32 foot /* height above which it breaks off */, V3 to);
void frameBreakLoose(u32 building, const Pose& moved, V3 v, V3 at, V3 dir, f32 joule, Id by); void farmTake() /* once, as soon as the farm is there */; void farmReset(); void farmStep() /* mast, guy wires, cables */; void farmRemove(u32 part); u32 farmLook(u32 part) /* its material, NONE = unknown */; void farmDoorStruck(i32 part, V3 at, V3 dir, f32 joule, Id by, bool bullet) /* a lock gives way, a leaf flies open */; void farmLoose(i32 part, V3 at, V3 dir, f32 joule) /* a crate, a drum: breaks as a whole */;
constexpr u32 BuildsPerStep = 6;                                       // pictures made in one step (each .05 to .2 ms): the longest queue of rubble must not make the step long
fx::Host hostAt(Id on, V3 at, V3& grain);                              // what carries a hole there: a board of the farm, one of ours, a thing, a car. grain: along its length
void frameUnhinge(std::span<const u32> parts, std::span<const Pose> where, const V3* hangs /* on this point; null = falls */, V3 push);   // a door leaf off its hinges, in one piece
u32 bondsLeft(u32 part);                                              // nails and screws that still hold it
u32 partDrawn(u32 part, draw::Obj* out /* 4 */, Pose& at, Pose& in /* from the board's frame into the model's */, bool& turned);   // a board that is no longer the farm's: by itself or in a falling heap. For fx/wounds.cpp
}
