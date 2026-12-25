// How the hands move, for whatever they do that is not written in the grips of a gun: tables of places and moments (acts.cpp), one common way from the pose that is there into the next one (Flow), and what a hand does with nothing in it.
// All of it is written for a right-handed man, before his eyes: x right, y up, -z ahead, metres. The left-handed one is his mirror picture. Role 1 = the hand that fires, 0 = the other.
#pragma once
#include "parts.h"
#include "../anim/rig.h"
namespace player {
struct Palm { V3 p, d{0, 0, -1}, n{0, -1, 0}; f32 along = .07f, out = .03f; anim::Fingers f{}; };   // the middle of the palm lies on p, the fingers point along d, the palm looks along n
Palm blend(const Palm& a, const Palm& b, f32 k); void fingers(Palm& h, anim::Grip g, f32 k = 1);
Palm through(const Palm* four, const f32* moments, bool hitA, bool hitB, f32 u) /* the curve from the second to the third of four places */;
// The one common blend: whatever a hand is told to do from now on, it starts where it is and as fast as it is, and is where it should be after `secs`. Nothing ever snaps
struct Flow { Palm last; V3 off, offV, turn, turnV, v; f32 fing[5][5] = {}; u32 what = 0; f32 w = 20; bool on = false; Palm go(const Palm& want, u32 what_, f32 dt, f32 secs = .24f); void forget() { on = false; } };
// ---- acts
constexpr u8 One = 1 /* the free hand does it; the gun stays in the other */, Loop = 2 /* goes round between la and lb as long as somebody keeps it */, Quick = 4 /* starts at once, however it was */;
void actsStart(); void actsStep(f32 dt); bool actInCar() /* sitting in a car, a hand of his is at something of his own: the phone, a drink. That hand is laid by acts.cpp, not by the car */; void actsThink() /* once a step: what he is about asks for its hands by itself */;
void actBegin(std::string_view name, V3 at = {}, f32 secs = 0, f32 from = 0); void actKeep(std::string_view name, V3 at = {}, f32 u = -1); void actStop(); bool acting(); bool actFree() /* the act under way leaves the gun where it is */; f32 actLoad() /* 0..1 the gun is held by one hand */; V2 actGaze() /* the eyes go there first: radians right, up */;
bool actPalm(int role, const Palm& home, bool gun, Palm& out) /* where that hand is wanted now; false: it stays at home */; u32 actNumber(); const char* actName(); f32 actDone();
void actsShow(u32 him, bool gun, bool first) /* once a picture, after the gun: props, and both hands when they hold no gun */; void actNow(int role, const Palm& eye) /* as laid at last: props hang on it */; std::string_view actFor(std::string_view verb, f32 seconds, bool& one) /* which act belongs to the word of an offer */;
Pose canon(const Pose& p) /* mirrored if he is left-handed */; inline V3 canon(V3 v) { return who.left ? V3{-v.x, v.y, v.z} : v; }
const Palm& laidPalm(int role); Palm hangingPalm(int role) /* a hand with nothing to do, before his eyes */; f32 armsWork() /* 0..1: he runs, or is in the air */;
struct PropShown { u32 model = 0; Pose at; }; bool propAt(u32 i, PropShown& p) /* for tests and pictures */;
}
