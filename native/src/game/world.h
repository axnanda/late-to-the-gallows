// The state of tonight that everybody may read. Whoever is named behind a field writes it; nobody else.
#pragma once
#include "../core/math.h"
#include "../core/rng.h"
struct Id { u32 v = 0; explicit operator bool() const { return v != 0; } bool operator==(const Id&) const = default; };   // a body in the world: the top 4 bits say what kind, the rest which and which life of it
enum class Kind : u8 { None, Player, Person, Robot, Drone, Dog, Car, Thing, Structure, Tree, Device };
inline Kind kindOf(Id i) { return Kind(i.v >> 28); } inline Id makeId(Kind k, u32 index, u32 life = 0) { return {u32(k) << 28 | (life & 0xfff) << 16 | (index & 0xffff)}; } inline u32 indexOf(Id i) { return i.v & 0xffff; }
enum class Alarm : u8 { Calm, Ask, Look, Hunt, Loud };
enum class Hard : u8 { Fair, Hard, Real, LiveFree };
struct Weather { f32 cloud = .35f, rain = 0, fog = .15f, wetness = .15f, windSpeed = 2.5f, windDir = .8f /* radians, blows towards */, tempC = 6, ice = .3f /* threads of ice very high up, 0..1 */, deck = 0 /* share of the sky under small high heaps */; };   // sky.cpp
struct World {
    f64 time = 0;                  // seconds of play (game.cpp)
    f32 dt = 0;                    // this step: always 1/60, except when time is let pass
    f32 hour = 16.6f;              // clock, 16.6 = 16:36 (game.cpp); one real second = worldSpeed seconds
    f32 worldSpeed = 1; f32 slow = 1;   // slow: 1 = real time (only photo mode and tests change it)
    u32 seed = 1; Rng rng{1}; Weather weather; Hard hard = Hard::Hard; bool paused = false, inVan = true, over = false;
    Alarm alarm = Alarm::Calm; f32 alarmAge = 0;                      // mind
    V3 sunDir{0, 1, 0}; f32 sunLux = 0, skyLux = 0, moonLux = 0;      // sky: TOWARDS the light; how bright it is outside
    Id player;
};
extern World W;
V3 wind(V3 p);                                                     // sky: gusts included, metres per second. The same function moves leaves, smoke, scent and sound
