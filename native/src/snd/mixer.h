// The mixer: runs on the sound thread, 48 kHz, blocks of up to 480. The game only talks to it through post(): a ring without locks. Nothing here waits or takes memory.
#pragma once
#include "../core/types.h"
namespace snd::mixer {
constexpr u32 SLOTS = 128, VOICES = 96;                               // at most VOICES sound at a time; the others are fading out
enum Bus : u8 { World, Ui, Music, Voice_, Body, Air, Bang, Buses };    // Body: yourself. Air: wind, rain: steps back after a bang. Bang: shots, blasts, crashes and what the hills give back of them: never lifted, and while it sounds everything else steps back
enum Synth : u32 { SynthEngine = 0x80000000u /* a rpm, b load 0..1, c which: enum Make */, SynthRotor /* a turns a second, b load */, SynthMotor /* a Hz, b load */ };   // instead of a recording: made while it sounds, from a, b, c. All come out at -12 dB (rms)
enum Make { MakeV8, MakeAtv, MakeTractor, MakeTruck, MakeSaw, Makes };
struct Where { f32 left = 1, right = 1 /* loudness at each ear */, cut = 20000 /* Hz: air, leaves, walls */, sideL = 1, sideR = 1 /* head shadow above 1 kHz: 2 = near ear, .1 = far ear, 1 = none */, lateL = 0, lateR = 0 /* samples, up to 40 */, back = 0 /* 0..1 behind you */, notch = 0 /* Hz: the outer ear, 0 = off */, thin = 0 /* Hz: nothing below it (radio, horn), 0 = off */, grit = 0 /* 0..1: a small loudspeaker driven too hard: radio, horn */, wet = 0, pitch = 1, a = 0, b = 0, c = 0 /* synths: rpm, load, ... */; };
struct Room { f32 seconds = .9f, bright = 3000 /* Hz */, low = 150, big = .5f /* 0..1: which of the two tanks */, wet = .2f; struct Tap { f32 ms, left, right, cut; } tap[8]{}; };
struct All { f32 deaf = 0, under = 0, indoors = 0, world = 1, air = 1, body = 1, ui = 1, music = .7f, voice = 1, all = .9f; bool stopped = false; Room room; };
enum Op : u8 { Start, Set, Stop, Everything, Silence };
struct Cmd { Op op = Start; u8 bus = World; u16 slot = 0; u32 gen = 0, sound = 0; f64 stamp = 0 /* seconds of the game's clock */; f32 delay = 0 /* s */, from = 0 /* s into the recording */, fade = 0; Where w; };
bool post(const Cmd& c);                                              // any thread; false if the ring is full
bool post(const All& a);
bool over(u32 slot, u32 gen);                                         // this voice has ended (or never began)
void run(f32* stereo, u32 frames);                                    // the sound thread
struct Meter { f32 ms = 0 /* for one block of 480, smoothed */, worst = 0, peak = 0, squeeze = 1 /* what the limiter does */, lift = 1 /* what the loudness curve does */, duck = 1 /* how far everything else has stepped back behind a bang */; u32 voices = 0; }; const Meter& meter();
void hush(f32 k);                                                     // sound thread only: the world down to k, interface and music stay (menus)
void reset();                                                         // tests: everything silent at once
}
