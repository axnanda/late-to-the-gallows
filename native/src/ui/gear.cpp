// What the left hand holds of the small tools (tales/gear.cpp), and the marks the echo lamp leaves for a few breaths.
#include "kit.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../tales/gear.h"
#include <cstdio>
namespace ui {
void gearHud(f32 dt) {
    static i32 was = -1; static f32 show; i32 k = gear::now(); if (k != was) was = k, show = 5; f32 a = 0; if (C.leftUse.down && k >= 0) show = std::max(show, 1.f); if (show > 0 && k >= 0) { show -= dt; a = clampf(show * 2); }
    if (a > 0) { auto& g = gear::about((u32)k); char t[64]; u32 n = mission::left(g.key); if (n > 1) snprintf(t, sizeof t, "%s, %u", g.hand, n); else snprintf(t, sizeof t, "%s", g.hand); f32 x = 96 + set().hudSafe * 60, y = H_ - 94; auto* f = g.friend_[0] && mission::loadout().has(g.friend_) ? mission::item(g.friend_) : nullptr; std::string held = f ? "Hold: with " + f->name : std::string(); V2 m = measure(t, 29); f32 w = std::max(m.x + 60, f ? measure(held.c_str(), 24).x + 60 : 0.f); shadow({x, f ? y - 34 : y, w, f ? m.y + 34 : m.y}, {0, 0, 0, .4f * a}, 20); if (f) text({x + 56, y - 32}, held.c_str(), 24, a_(DIM, a)); hint({x, y}, Btn::RB, t, 29, a);
        if (g.uses > 0 || g.digital) { f32 b = gear::battery((u32)k); rect({x + 56, y + 40, 120, 3}, a_(INK, .2f * a)); rect({x + 56, y + 40, 120 * clampf(b), 3}, a_(b < .2f ? BAD : INK, .8f * a)); } }
    for (auto& m : gear::marks()) if (m.till > W.time) { V2 p; if (!toScreen(m.at, p)) continue; f32 q = clampf(f32(m.till - W.time) * .8f), r = clampf(260 / std::max(4.f, dist(m.at, player::eyes().p)), 7, 40); arcSoft(p, r, 0, PI, 2.2f, a_({.62f, .86f, .72f, 1}, .75f * q), .2f); rect({p.x - 2, p.y - 2, 4, 4}, a_({.62f, .86f, .72f, 1}, .9f * q), 2); }
}
}
