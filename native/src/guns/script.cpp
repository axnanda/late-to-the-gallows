// --do=aim@0,fire@30,hip@60,reload@80: what the player's hands do, by the pictures since this was asked for (one step each). For pictures of a gun and of a shot: 0 ms is the step of the shot. "hold@30" keeps the trigger down (a burst), "off@50" lets go. "low@0,up@50" holds the button for lying down; "over@40" presses the one that changes between sights and shoulder. --mark=X,Z,UP: he looks at that place, so many metres over the ground.
// --trunk=RADIUS,METRES: he stands so many metres before the nearest trunk about that thick and looks at it at breast height; the pad of a --script does the rest (from the trigger to the falling tree in pictures).
#include "own.h"
#include "../forest/forest.h"
#include "../core/log.h"
#include <cstdio>
#include <cstdlib>
namespace guns {
namespace {
void press(Act& a, bool d) { a.pressed = d && !a.down; a.released = !d && a.down; a.held = d ? (a.pressed ? W.dt : a.held + W.dt) : a.released ? a.held : 0; a.down = d; }
struct Mine { std::string text; u32 tick = 0; bool aim = false, pull = false, low = false; Act aimA, fireA, lowA, overA; u32 shots = 0, since = 999; f32 from = 0, most = 0; } my;
}
static void trunk() {
    static const std::string o = plat::option("trunk"); static f64 since = -1; static u32 id; if (o.empty() || W.time < .1 || since == -2) return; f32 r = .15f, away = 3; sscanf(o.c_str(), "%f,%f", &r, &away);
    if (since == -1) { std::vector<forest::Tree> v; forest::near(player::me().p, 60, v); f32 b = 1e9f; const forest::Tree* t = nullptr; for (auto& x : v) if (x.standing && !x.evergreen && x.height > 9 && x.lean < .12f) { V3 e = x.p + norm(flat(player::me().p - x.p)) * (x.radius + away); bool open = true; for (auto& q : v) if (q.id != x.id && (dist(flat(q.p), flat(e)) < 2.2f || dist(flat(q.p), flat(mix(x.p, e, .5f))) < 1.2f || dist(flat(q.p), flat(x.p)) < 1)) open = false; if (!open) continue; f32 k = std::fabs(x.radius - r) * 200 + dist(flat(x.p), flat(player::me().p)) * .5f; if (k < b) b = k, t = &x; } since = -2; if (!t) return; id = t->id; V3 d = norm(flat(player::me().p - t->p)), at = t->p + d * (t->radius + away); at.y = land::height(at.x, at.z); player::teleport(at, std::atan2(d.x, d.z)); since = W.time; LOG("trunk %u: %.0f cm thick, %.1f m high at %.1f,%.1f", id, t->radius * 200, t->height, t->p.x, t->p.z); }
    if (W.time - since > .5) { since = -2; return; } auto t = forest::tree(id); V3 d = t.p + V3{0, 1.1f, 0} - player::eyes().p; auto& p = player::write(); p.yaw = std::atan2(-d.x, -d.z); p.pitch = std::atan2(d.y, std::hypot(d.x, d.z));
}
void scripted() {
    trunk();
    static const bool any = plat::option("do") != "" || plat::option("places") != ""; if (!any) return; std::string now = plat::option("do"); if (now != my.text) { my.text = now; my.tick = 0; my.aim = my.pull = my.low = false; } if (now.empty()) return;
    if (f32 x, z, up; sscanf(plat::option("mark").c_str(), "%f,%f,%f", &x, &z, &up) == 3) { auto& p = player::write(); V3 d = V3{x, land::height(x, z) + up, z} - player::eyes().p; if (my.tick < 2 || !rig.shots) { p.yaw = std::atan2(-d.x, -d.z); p.pitch = std::atan2(d.y, std::hypot(d.x, d.z)); } }
    bool once = false, load_ = false, over = false; for (const char* c = now.c_str(); *c;) { char w[16] = ""; u32 at = 0; if (sscanf(c, "%15[a-z]@%u", w, &at) == 2 && at == my.tick) { std::string_view k = w; if (k == "aim") my.aim = true; else if (k == "hip") my.aim = false; else if (k == "hold") my.pull = true; else if (k == "off") my.pull = false; else if (k == "low") my.low = true; else if (k == "up") my.low = false; else if (k == "fire") once = true; else if (k == "reload") load_ = true; else if (k == "over") over = true; } while (*c && *c != ',') c++; if (*c) c++; }
    { V3 f = rot(player::eyes().q, {0, 0, -1}); f32 up = std::asin(clampf(f.y, -1, 1)) * 57.2958f; if (rig.shots != my.shots) { my.shots = rig.shots; if (my.since > 60) { my.since = 0; my.most = 0; } } else if (my.since > 60) my.from = up; if (my.since <= 60) { my.most = std::max(my.most, up - my.from); if (my.since++ == 60 && held()) LOG("kick: %s lifts the view by %.1f degrees, %.1f are left after a second", held()->key.c_str(), my.most, up - my.from); } }
    my.tick++; C.aim = my.aim ? 1.f : 0.f; C.fire = my.pull || once ? 1.f : 0.f; press(my.aimA, my.aim); press(my.fireA, my.pull || once); C.aimA = my.aimA; C.fireA = my.fireA; press(my.lowA, my.low); if (my.lowA.down || my.lowA.released) C.crouch = my.lowA; press(my.overA, over); if (my.overA.down || my.overA.released) C.body = my.overA; if (load_) C.reload = {true, true, false, W.dt}; C.look = {}; C.move = {};
}
}
