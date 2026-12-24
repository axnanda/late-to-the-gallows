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
    {"Bird",   14,   1.2f, .40f,  22,   26,   .3f,  3.0f, {160, 160, 160}, {60, 60, 60}, 160, 0, 0, 12, .1f, 60, 110, 300},
    {"Hornet", 1.6f, .17f, .14f, 8, 17,  4.0f, 16,   {0, 42, 42},  {0, 62, 62},  16, 0, 0, .045f, 0, 60, 10, 160}};
inline const Spec& specOf(Type t) { return SPEC[(u32)t]; } inline bool flies(Type t) { return t >= Type::Hunter; } inline bool wheels(Type t) { return t == Type::Mule || t == Type::Sentry; }
struct Level { u8 count[8]; u8 riders, pictures, hands, pods, tubes /* how many of the hands, hunters and dogs are armed; sentries all are */, air /* hornets up at once */; f32 stay, warn /* s a sentry speaks first */, tell /* s of red lamp before anybody else fires or leaps */, free /* s of Hunt until weapons are free */, pause /* x the time between bursts */, ring /* m: how near they push */; };
constexpr Level LEVELS[] = {{{9, 4, 3, 2, 3, 0, 1, 2}, 2, 2, 3, 1, 1, 1, .85f, 5, 1.7f, 7, 1.5f, 13}, {{16, 10, 4, 5, 6, 2, 1, 4}, 3, 4, 7, 3, 3, 1, 1, 4, 1.1f, 4, 1.15f, 10}, {{17, 11, 4, 5, 7, 2, 1, 6}, 4, 5, 10, 4, 4, 2, 1.1f, 3, .8f, 2, 1, 8}, {{17, 11, 4, 5, 7, 2, 1, 8}, 5, 6, 12, 5, 5, 2, 1.1f, 2.5f, .6f, 1, .85f, 7}};
// The attack drone: how long it hovers and screams before it comes, how fast, how hard it can turn (m/s2: a step to the side beats it), how old its picture is, how often it tries, how big the blast, s between two of them
struct Stinger { f32 warn, speed, turn, late; u8 tries; f32 kg, gap; };
constexpr Stinger STING[] = {{2.6f, 11, 13, .28f, 1, .035f, 70}, {1.9f, 13, 17, .22f, 2, .06f, 45}, {1.5f, 15, 21, .16f, 2, .09f, 30}, {1.2f, 16.5f, 24, .12f, 3, .12f, 24}};
struct Arm { const char* spec; u8 mag, spare, burst; f32 gap, pause, reload, reach; };   // by Kit. spare 0: back to the rack when it is empty
constexpr Arm ARMS[] = {{"", 0, 0, 0, 0, 0, 0, 0}, {"guard", 30, 3, 3, .10f, 1.3f, 2.8f, 90}, {"guard", 40, 0, 4, .09f, 2.6f, 0, 45}, {"", 2, 0, 1, 0, 24, 0, 34}, {"machine", 200, 0, 7, .10f, 1.2f, 0, 160}, {"", 1, 0, 1, 0, 0, 0, 0}};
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
