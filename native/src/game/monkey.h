// A player that presses anything, everywhere, for as long as you like:  livefree --monkey=SEED [--nogpu] [--minutes=10]     (on the console and on Windows: monkey=5 in options.txt)
// It is put where things can go wrong: before a man, a machine, a car, a wall, with any gun and load, in any body, in menus, in the van, dead, on a new evening, just after loading. The same seed plays the same evening: a fall can be repeated.
// The log names every scene before it begins, so its last line says what was being tried. Development tool: it never runs unless asked for. tools/monkey.sh starts many.
#pragma once
#include "game.h"
namespace monkey {
bool on(); Input hands(const Input& real, f64 dt) /* once a picture, before anything reads the input */; void after() /* once a picture, after the steps: are the numbers still numbers? */;
}
