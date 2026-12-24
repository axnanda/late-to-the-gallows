// --do=aim@0,fire@30,hip@60,reload@80: what the player's hands do, by the pictures since this was asked for (one step each). For pictures of a gun and of a shot: 0 ms is the step of the shot. "hold@30" keeps the trigger down (a burst), "off@50" lets go. --mark=X,Z,UP: he looks at that place, so many metres over the ground.
#include "own.h"
#include <cstdio>
#include <cstdlib>
namespace guns {
namespace {
void press(Act& a, bool d) { a.pressed = d && !a.down; a.released = !d && a.down; a.held = d ? (a.pressed ? W.dt : a.held + W.dt) : a.released ? a.held : 0; a.down = d; }
struct Mine { std::string text; u32 tick = 0; bool aim = false, pull = false; Act aimA, fireA; } my;
}
void scripted() {
    static const bool any = plat::option("do") != "" || plat::option("places") != ""; if (!any) return; std::string now = plat::option("do"); if (now != my.text) { my.text = now; my.tick = 0; my.aim = my.pull = false; } if (now.empty()) return;
    if (f32 x, z, up; sscanf(plat::option("mark").c_str(), "%f,%f,%f", &x, &z, &up) == 3) { auto& p = player::write(); V3 d = V3{x, land::height(x, z) + up, z} - player::eyes().p; if (my.tick < 2 || !rig.shots) { p.yaw = std::atan2(-d.x, -d.z); p.pitch = std::atan2(d.y, std::hypot(d.x, d.z)); } }
    bool once = false, load_ = false; for (const char* c = now.c_str(); *c;) { char w[16] = ""; u32 at = 0; if (sscanf(c, "%15[a-z]@%u", w, &at) == 2 && at == my.tick) { std::string_view k = w; if (k == "aim") my.aim = true; else if (k == "hip") my.aim = false; else if (k == "hold") my.pull = true; else if (k == "off") my.pull = false; else if (k == "fire") once = true; else if (k == "reload") load_ = true; } while (*c && *c != ',') c++; if (*c) c++; }
    my.tick++; C.aim = my.aim ? 1.f : 0.f; C.fire = my.pull || once ? 1.f : 0.f; press(my.aimA, my.aim); press(my.fireA, my.pull || once); C.aimA = my.aimA; C.fireA = my.fireA; if (load_) C.reload = {true, true, false, W.dt}; C.look = {}; C.move = {};
}
}
