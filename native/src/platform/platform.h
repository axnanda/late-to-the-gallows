// What the machine gives the game, and what the game gives the machine. Two hosts: uwp.cpp (Xbox, Windows) and linux.cpp (pictures, bots and tests without a screen).
#pragma once
#include "../core/math.h"
#include <bitset>
#include <string>
#include <vector>
enum PadButton : u32 { PadA = 1, PadB = 2, PadX = 4, PadY = 8, PadUp = 16, PadDown = 32, PadLeft = 64, PadRight = 128, PadLB = 256, PadRB = 512, PadL3 = 1024, PadR3 = 2048, PadMenu = 4096, PadView = 8192 };
struct Pad { V2 l, r /* -1..1, y up, dead zone not yet removed */; f32 lt = 0, rt = 0; u32 buttons = 0; bool on = false; };
enum Key : u8 { KeyNone = 0, KeyMouseL = 1, KeyMouseR = 2, KeyMouseM = 4, KeyBack = 8, KeyTab = 9, KeyEnter = 13, KeyShift = 16, KeyCtrl = 17, KeyAlt = 18, KeyEsc = 27, KeySpace = 32, KeyLeft = 37, KeyUp = 38, KeyRight = 39, KeyDown = 40 /* letters and digits: 'A'..'Z', '0'..'9'; F1 = 112 */ };
struct Input { Pad pad; std::bitset<256> keys; V2 mouse /* moved since the last frame, in pixels */, pointer /* 0..1 */; f32 wheel = 0; std::string typed; bool focused = true, padLast = true /* the pad was used last: show its signs */; };
struct Rumble { f32 low = 0, high = 0, lt = 0, rt = 0; };                 // the two big motors and the two in the triggers
namespace plat {
struct Info { std::string data, write /* folders, with / at the end */, machine; bool console = false; u32 threads = 4; };
const Info& info(); void rumble(const Rumble& r); u64 memoryUsed(); u64 memoryLimit(); std::string option(const char* name, const char* otherwise = "");   // --name=value on Linux, a line of <write>/options.txt on the console
void askText(const char* title, const std::string& now, void (*done)(void*, const std::string&), void* who);      // the console's keyboard
void quit();
void status(const char* what, f32 part = 0);                                                                     // where we are ("loading the wood", .4): status.txt on the console, for whoever looks in from outside
}
// The game, called by the host. Everything on the main thread except sound().
namespace app {
bool ready();                                                                 // everything is loaded and all pipelines are made
void start();                                  // graphics, packs and threads are ready; must return quickly: loading goes on in frame()
void frame(const Input& in, f64 dt);           // one picture: gpu::begin() ... gpu::end()
void sound(f32* stereo, u32 frames);           // 48000 a second, on the sound thread; never waits, never allocates
void suspend(); void resume(); void stop();
}
