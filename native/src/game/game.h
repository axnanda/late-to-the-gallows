// The step of the game, 60 a second, and the order in which the parts take their turn. Each part: void start() once, void step() per step, void show(f32 part) once per picture (0..1 between the last two steps), save/load.
#pragma once
#include "../platform/platform.h"
#include "events.h"
#include "../core/log.h"
#include "../core/pack.h"
#include <vector>
struct Out { std::vector<u8> b; template <class T> void put(const T& v) { static_assert(std::is_trivially_copyable_v<T>); auto* p = (const u8*)&v; b.insert(b.end(), p, p + sizeof(T)); } void put(const std::string& s) { put((u32)s.size()); b.insert(b.end(), s.begin(), s.end()); } template <class T> void all(const std::vector<T>& v) { put((u32)v.size()); auto* p = (const u8*)v.data(); b.insert(b.end(), p, p + v.size() * sizeof(T)); } };
struct In { std::span<const u8> b; size_t at = 0; bool bad = false; template <class T> T get() { T v{}; if (at + sizeof(T) > b.size()) { bad = true; return v; } memcpy(&v, b.data() + at, sizeof(T)); at += sizeof(T); return v; } std::string text() { u32 n = get<u32>(); if (at + n > b.size()) { bad = true; return {}; } std::string s((const char*)b.data() + at, n); at += n; return s; } template <class T> void all(std::vector<T>& v) { u32 n = get<u32>(); if (at + size_t(n) * sizeof(T) > b.size()) { bad = true; return; } v.resize(n); if (n) memcpy(v.data(), b.data() + at, n * sizeof(T)); at += n * sizeof(T); } };
namespace game {
void startMission(u32 seed, Hard hard); bool running();
void showHill(u32 seed, Hard hard); bool hill(); void hillStep(); bool takeHill(Hard hard);   // the title: the evening is made, but only sky, ground and wood live in it and running() is false. takeHill: this very evening begins, nothing is made twice (false: made for another difficulty)
void readControls(const Input& in, f32 dt, f32 padSpeed, f32 mouseSpeed, bool invert);
void step(const Input& in); f32 stepMs(); f32 worstStepMs();                           // game.cpp calls every part in order
std::vector<u8> save(); bool load(std::span<const u8> b); void askSave(const char* why);
struct Cost { const char* name; f32 ms, worst = 0; }; const std::vector<Cost>& costs();
}
// Controls after dead zones, repeats and key bindings: one place, so pad and keys mean the same (player/controls.cpp)
struct Act { bool down = false, pressed = false, released = false; f32 held = 0; };   // held: seconds; after release: how long it was held
struct Controls { V2 move, look /* radians this step */; f32 aim = 0, fire = 0; Act fireA, aimA, left, leftUse, hands, climb, crouch, swap, run, strike, ask, body, nextL, nextR, dark /* both bumpers */, map, menu, lean; f32 leanX = 0; bool padLast = true; Act reload /* R, or X with nothing to do: player/ sets it before guns look */, lie, lamp /* the hand lamp */, phone; i32 pick = -1 /* keys 1..4: long, side, Deck, empty; one step */; };
extern Controls C;                                                  // for the player; menus read ui's own
