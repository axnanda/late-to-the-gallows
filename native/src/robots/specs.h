// What each kind can do. Difficulty adds bodies and people, never sharper eyes. Numbers from the design (8) and the tested first version (teleop.js, robots.js).
#pragma once
#include "robots.h"
namespace robots {
struct Spec { const char* name; f32 kg, radius, tall, walk, run /* m/s: a loop's pace, the most */, turn /* rad/s */, accel, see[3], half[3] /* m and half angle in degrees: loop, WARDEN, ridden */, warmth, ears, nose, hours /* of clock on one battery */, backAt, charge /* s of play to be full again */, fly /* metres over the ground */, loud; };
constexpr Spec SPEC[] = {
    {"Hand",   62,   .30f, 1.80f, 1.2f, 5.0f, 2.6f, 4.0f, {18, 28, 32}, {35, 43, 50}, 0, .7f, 0, 2.0f, .55f, 45, 0, 15},
    {"Dog",    38,   .36f, .85f,  1.0f, 3.8f, 2.8f, 5.0f, {14, 20, 24}, {45, 45, 50}, 25, 1.2f, 1, 2.0f, .35f, 675, 0, 12},
    {"Mule",   240,  .62f, 1.20f, 1.2f, 2.4f, 1.2f, 2.2f, {10, 18, 24}, {29, 34, 40}, 0, .3f, 0, 4.0f, .40f, 45, 0, 30},
    {"Sentry", 410,  .62f, 1.35f, .8f,  2.2f, 1.2f, 2.0f, {26, 34, 60}, {20, 26, 34}, 0, .4f, 0, 4.0f, .30f, 45, 0, 40},
    {"Hunter", 2.1f, .27f, .20f,  6.0f, 15,   3.0f, 7.0f, {22, 30, 34}, {52, 52, 52}, 26, 0, 0, .27f, .25f, 480, 13, 120},
    {"Thread", 3.4f, .27f, .20f,  5.0f, 12,   2.6f, 6.0f, {0, 0, 40},   {0, 0, 52},   30, 0, 0, .33f, .20f, 480, 9, 120},
    {"Bird",   14,   1.2f, .40f,  22,   26,   .3f,  3.0f, {160, 160, 160}, {60, 60, 60}, 160, 0, 0, 12, .1f, 60, 110, 300}};
inline const Spec& specOf(Type t) { return SPEC[(u32)t]; } inline bool flies(Type t) { return t >= Type::Hunter; } inline bool wheels(Type t) { return t == Type::Mule || t == Type::Sentry; }
struct Level { u8 count[7]; u8 riders, pictures, armed; f32 stay, warn; };
constexpr Level LEVELS[] = {{{9, 4, 3, 2, 3, 0, 1}, 2, 2, 0, .85f, 6.5f}, {{16, 10, 4, 5, 6, 2, 1}, 3, 4, 2, 1, 5}, {{17, 11, 4, 5, 7, 2, 1}, 4, 5, 4, 1.1f, 4}, {{17, 11, 4, 5, 7, 2, 1}, 5, 6, 5, 1.1f, 3.5f}};
// The people in the chairs. What a rider's own hands do shows in the body.
struct Person { const char* name; f32 jump, stay, eyes /* how well he looks */, behind /* how often he looks behind things */, slow /* s before he fires */, sip /* every so many seconds: coffee that is not there */, phone; u32 likes; };
constexpr Person PEOPLE[] = {{"Dale", 5.0f, 14, 1.15f, .9f, 1.5f, 240, 0, 1 | 4}, {"Kay", 2.5f, 8, .85f, .3f, .6f, 0, 300, 2 | 16}, {"Micah", 3.0f, 9, .9f, .4f, 2.5f, 0, 0, 32 | 16}, {"Reese", 3.5f, 10, 1.0f, .5f, 1, 0, 0, 8}, {"Thib", 4.0f, 11, 1.0f, .6f, 3.5f, 0, 0, 1}};
constexpr u8 SEAT[] = {0, 0, 2, 1, 0};                               // trailer, trailer, blind, van, trailer
// What can be hit, by number of the physical shape. part, points, armour (joule/25 that do nothing)
struct PartSpec { const char* name; f32 hp, armour; Box box; }; std::span<const PartSpec> partsOf(Type t);
constexpr V3 FARM{-80, 0, 400}, MAST{-131, 0, 403}, BARN{-95, 0, 385}, TRAILER{-35, 0, 394}, LANDING{160, 0, 250};
inline V3 yard(f32 a, f32 b) { return {FARM.x + a * .72f - b * .694f, 0, FARM.z - a * .694f - b * .72f}; }   // the farm's own frame: a along the road to the north-east, b away from it to the north-west
constexpr const char* TAPES[] = {"CARL", "DENISE", "UNCLE RON", "MITTENS", "LEFTY", "MR. FRENCH", "GARY", "DOLLY", "TOAST", "BISCUIT", "NOT A DEER", "WAFFLES", "PICKLE", "NOT AGAIN", "WIDE LOAD", "BIG DEB", "BLACKFLY", "SKEETER"};
}
