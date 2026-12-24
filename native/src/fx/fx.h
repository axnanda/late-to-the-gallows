// Smoke, fire, sparks, dust, splinters, leaves, rain, marks on surfaces, tracers. Simulated on the chip; a few big ones (smoke that hides, fire that burns) also exist for the game.
#pragma once
#include "../game/game.h"
namespace fx {
void start(); void step();
enum What : u32 { Muzzle, Tracer, Impact, Dust, Splinters, Sparks, Glass, Blood, Leaves, Smoke, SmokeScreen, Flame, Embers, Blast, Splash, Breath, Exhaust, Steam, Feathers, Litter, Port /* breath out of an open breech; size as Muzzle */, Thread /* one grain of the thread of smoke from a warm barrel; size 0..1 how hot */, Whizz /* a round has passed his head; size = m/s */, Whats };
struct Burst { What what; V3 at, dir{0, 1, 0}; f32 size = 1; u32 count = 0 /* 0 = as usual */; V4 color{}; u32 mat = 0; f32 seconds = 0; };
void lick(const Pose& at, V3 half, f32 high, f32 dt, V3 vel = {});   // flames on what burns: called a few times a second for each burning thing, dt = since the last call. They stand all over the box `half` (more on top), `high` metres. All fires together share a fixed number of flames a second
void burst(const Burst& b); void tracer(V3 a, V3 b, f32 speed, V4 color);   // grains: how many of a look (looks.h) were born since the start, for tests
u32 grains(u32 look);
void heat(V3 at, f32 hot);   // hot air over the muzzle of the player's gun, 0..1: called every step as long as it is so
struct Source { u32 v = 0; explicit operator bool() const { return v != 0; } }; Source source(const Burst& b, f32 perSecond /* 0: a Flame gives only its light, the flames come from lick() */); void move(Source s, V3 at, V3 dir, f32 strength = 1); void stop(Source s);   // fires, chimneys, exhausts. Smoke that goes on is ONE body in the wind (plume.h), lit by the nearest Flame source under it; color: share of light sent back, color.w how thick (1 = something burns)
enum Mark : u32 { HoleWood, HoleMetal, HoleGlass, HoleEarth, HoleStone, BloodMark, Soot, Scratch, MudMark, Crack, Marks }; void jet(V3 at, V3 vel, bool dark /* oil and fuel */, f32 r /* metres */);   // one step of a stream out of a hole
void mark(Mark m, V3 at, V3 normal, f32 size, Id on = {}, f32 turn = 0, f32 strength = 1);   // on: sticks to that body
f32 smokeBetween(V3 a, V3 b);                                         // 0..1 for eyes; warmth sees through most of it
}
