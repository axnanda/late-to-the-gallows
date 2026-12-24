// Smoke, fire, sparks, dust, splinters, leaves, rain, marks on surfaces, tracers. Simulated on the chip; a few big ones (smoke that hides, fire that burns) also exist for the game.
#pragma once
#include "../game/game.h"
namespace fx {
void start(); void step();
enum What : u32 { Muzzle, Tracer, Impact, Dust, Splinters, Sparks, Glass, Blood, Leaves, Smoke, SmokeScreen, Flame, Embers, Blast, Splash, Breath, Exhaust, Steam, Feathers, Litter, Port /* breath out of an open breech; size as Muzzle */, Thread /* one grain of the thread of smoke from a warm barrel; size 0..1 how hot */, Whizz /* a round has passed his head; size = m/s */, Haze /* dust that hangs: long under a roof, seconds in the wind */, Trickle_ /* dust and grit out of a joint above */, Drip_ /* one drop, its splash and ring where it lands */, Arc /* one crack of a short circuit, with light */, Grinder /* sparks of a disc: ask for it every .1 s */, Spray /* water fog and drops */, Mud /* clods and spots of mud */, SteamPipe /* a hard white jet out of a leak */, Whats };
struct Burst { What what; V3 at, dir{0, 1, 0}; f32 size = 1; u32 count = 0 /* 0 = as usual */; V4 color{}; u32 mat = 0; f32 seconds = 0; };
void lick(const Pose& at, V3 half, f32 high, f32 dt, V3 vel = {});   // flames on what burns: called a few times a second for each burning thing, dt = since the last call. They stand all over the box `half` (more on top), `high` metres. All fires together share a fixed number of flames a second
void burst(const Burst& b); void tracer(V3 a, V3 b, f32 speed, V4 color);   // grains: how many of a look (looks.h) were born since the start, for tests
u32 grains(u32 look);
void heat(V3 at, f32 hot);   // hot air over the muzzle of the player's gun, 0..1: called every step as long as it is so
struct Source { u32 v = 0; explicit operator bool() const { return v != 0; } }; Source source(const Burst& b, f32 perSecond /* 0: a Flame gives only its light, the flames come from lick() */); void move(Source s, V3 at, V3 dir, f32 strength = 1); void stop(Source s);   // fires, chimneys, exhausts. Smoke that goes on is ONE body in the wind (plume.h), lit by the nearest Flame source under it; color: share of light sent back, color.w how thick (1 = something burns)
enum Mark : u32 { HoleWood, HoleMetal, HoleGlass, HoleEarth, HoleStone, BloodMark, Soot, Scratch, MudMark, Crack, Marks /* those above have a picture; the ones below are worked out by the shader, no two alike */ = 10, PrintWet = 10, PrintMud, BloodDrip, BloodWipe, BloodPool, Glassy /* splinters on the floor */, WetSpot, DustFell /* plaster and dust */, MudSpat, OilDrip, BloodPrint /* a red sole; made by itself */, AllMarks }; void jet(V3 at, V3 vel, bool dark /* oil and fuel */, f32 r /* metres */);   // one step of a stream out of a hole
void mark(Mark m, V3 at, V3 normal, f32 size, Id on = {}, f32 turn = 0, f32 strength = 1);   // on: sticks to that body
// ---- the world reacts (world.inl). All of them may be called from any part of the step, near or far: what is too far does nothing
void push(V3 at, f32 r, V3 v, f32 outward /* m/s away from the middle */, f32 seconds);   // moves the air: smoke, dust, sparks and leaves go along, leaves that lie there fly up. At most twelve at once
void haze(V3 at, f32 much /* 1 = a brick wall that was hit hard */, f32 r, V4 tint = {1, 1, 1, 1});   // dust that hangs in the light and drifts to the next open door
void collapse(V3 at, V3 half, f32 kg, u32 mat);                       // something heavy came down: rolling dust, splinters, the floor covered, the ceiling near by trickles. Broke with more than 25 kg does it by itself
void tremor(V3 at, f32 strength /* 1 = a charge next door */, f32 reach);   // eyes, controller and the ceiling above him shake; blasts and heavy falls do it by themselves
f32 dusty();   // 0..1 how much dust hangs in the room where he is: for beams and motes
void trickle(V3 ceiling, f32 much); void drip(V3 from, f32 size);     // one thread of dust; one drop
void shortOut(V3 at, V3 dir, f32 size, f32 seconds);                  // a torn cable, a shot fuse box: bolts, blue light, sparks that hop, again and again until it is quiet. Lamps and power lines of the farm and broken robots do it by themselves
void grind(V3 at, V3 dir, f32 dt, f32 size = 1);                      // a disc on steel, every step while it cuts
void wheel(V3 at, V3 v, V3 back, f32 slip, u32 kind /* land::Kind */, u32 key);   // cars/show.cpp
void shimmer(V3 at, f32 high, f32 hot);                               // hot air over it, called every step as long as it is hot (at most eight)
void splat(f32 much, bool mud);                                       // on the lens of the body camera
f32 smokeBetween(V3 a, V3 b);                                         // 0..1 for eyes; warmth sees through most of it
}
