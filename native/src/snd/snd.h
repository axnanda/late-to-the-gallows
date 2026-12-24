// Sound: our own mixer at 48 kHz (head model for headphones, plain stereo for a TV), distance, air, walls, wood, echo of the valley. snd::mix is called on the sound thread.
#pragma once
#include "../game/game.h"
namespace snd {
void load(); void startGame(); void step(); void mix(f32* stereo, u32 frames); void pause(bool on); void volume(f32 all, f32 music);
struct Voice { u32 v = 0; explicit operator bool() const { return v != 0; } };
// name: a recording or a family of takes (step_leaves): list in tools/cook_sound.py. How loud a kind of sound is, is known there; gain 1 = as loud as such a thing is
struct Play { V3 at; f32 gain = 1, pitch = 1, near_ = 1 /* metres at full loudness, if that is more than usual for this sound */; Id by; bool inHead = false, loop = false; f32 from = 0; u32 bus = 0 /* 0 world, 1 interface, 2 music, 3 voice, 4 yourself, 5 air around you, 6 a bang: comes by itself for shots, blasts, crashes */;
    f32 delay = 0 /* s */, vary = .03f /* of the pitch */, cut = 0 /* Hz, 0 = by distance */, thin = 0 /* Hz: nothing below it: radio, horn */, wet = 1 /* how much the room answers */, pan = 0 /* -1..1, only inHead */, db = 0 /* instead of the usual loudness; 0 = usual */, fade = 0 /* s to come up */, pri = 0; bool open = false /* nothing stands in between */, lag = true /* comes at the speed of sound */; };
Voice play(std::string_view name, const Play& p);                      // or a machine that is made while it sounds: "synth.saw" "synth.atv" "synth.tractor" "synth.truck" "synth.v8": tune(v, 0, rpm, load 0..1) every step
 void move(Voice v, V3 at, V3 vel = {}); void set(Voice v, f32 gain, f32 pitch); void tune(Voice v, f32 cut /* 0 = by distance */, f32 a = 0, f32 b = 0, f32 c = 0); void stop(Voice v, f32 fade = .05f); bool playing(Voice v); bool has(std::string_view name);
void ears(const Pose& head, V3 vel, f32 deaf /* 0..1: after a blast */, f32 under /* 0..1: water */, f32 indoors);   // optional: without it the sound follows player::eyes()
void headphones(bool on);                                             // off (television): plain stereo
void say(Id who, V3 at, std::string_view key, f32 gain = 1);          // a line of speech, with its text for the interface: text(key)
const char* text(std::string_view key);
f32 masking(V3 p);                                                    // 0..1 how much wind, brook, rain and engines there cover quiet sounds: ears of enemies and of the player
struct State { f32 ms /* of the sound thread for 10 ms of sound */, worst, peak, squeeze; u32 voices, asked, dropped; const char* room; }; State state();
}
