// Inside src/snd: what the parts that make sounds (world.cpp, things.cpp, you.cpp, music.cpp) know of the desk (snd.cpp).
#pragma once
#include "snd.h"
#include "mixer.h"
#include "bank.h"
namespace snd {
using ::mix;
struct Ears { Pose at; V3 vel, right, up, ahead; f32 deaf = 0, under = 0, closed = 0 /* 0 outside .. 1 in a closed room */; bool set = false; }; extern Ears E;
extern Rng R;                                                          // only for sound: never disturbs the game
struct RoomKind { const char* name; mixer::Room r; f32 closed; }; extern mixer::Room roomNow; extern const char* roomName;
extern mixer::All desk;                                                // sent every step
Voice synth(u32 kind, const Play& p, f32 db, f32 nearM, f32 farM, f32 dull = .6f, f32 doppler = 1);
inline f32 lin(f32 db) { return std::pow(10.f, db * .05f); }
f32 between(V3 p, Id by);                                              // 0 nothing, 1 a hill
void bang(f32 k); void ring(f32 k); f32 dazed();                       // your ears
Voice hear(std::string_view name, V3 at, f32 gain = 1, f32 pitch = 1, f32 delay = 0, Id by = {});
Voice self(std::string_view name, f32 gain = 1, f32 pitch = 1, f32 delay = 0, f32 pan = 0);
// a sound that goes on as long as somebody says so every step: Keep k; k.play("generator", at, gain, pitch)
struct Keep { Voice v; u32 name = 0; f32 idle = 0; void play(const char* n, V3 at, V3 vel, f32 gain, f32 pitch = 1, Id by = {}, u32 bus = 0); void off(f32 fade = .2f) { if (v) { snd::stop(v, fade); v = {}; } } };
void startWorld(); void stepWorld(f32 dt); void startThings(); void stepThings(f32 dt); void startYou(); void stepYou(f32 dt); void startMusic(); void stepMusic(f32 dt);
}
