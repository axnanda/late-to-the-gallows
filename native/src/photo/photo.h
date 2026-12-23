// Photo mode: the evening stands still, a camera on a long arm. From the pause menu ("Photo") or L3 + R3 held. Left stick moves, right stick looks, LT RT down and up, D-pad picks and changes: lens, focus, opening, light, roll; X hides the words, A takes the picture (on the console: the share button of the pad), B back.
#pragma once
#include "../game/game.h"
namespace photo {
bool on(); void open(); void close();
bool step(const Input& in, f64 dt);                                    // true: photo mode has eaten this input and the game stands still
void show();                                                           // after player::show: puts its camera
void draw();                                                           // the quiet row of words at the bottom, with ui's kit
struct Look { f32 focus = 0 /* metres, 0 = by itself */, opening = 0 /* 0 none .. 1 wide open */, light = 0 /* stops */; }; const Look& look();   // for post
}
