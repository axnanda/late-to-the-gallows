// Aiming: with every gun, right- and left-handed, the line of the sight goes through the eye and the round lands where that line points; over the shoulder it lands on what the middle of the picture shows. A flat field with a wall 40 m away stands in for the world.
#include "test.h"
#include "../src/core/log.h"
#include "../src/guns/own.h"
#include "../src/player/parts.h"
#include "../src/core/pack.h"
#include "../src/render/res.h"
#include <cstdio>
#include <cstdlib>
using namespace player;
namespace range {
static constexpr f32 WALL = -40; static V3 P, hitAt; static bool hit_; static land::Spot sp;
static phys::RayHit wall(V3 a, V3 b) { phys::RayHit h; if (a.z > WALL && b.z <= WALL) { f32 t = (a.z - WALL) / (a.z - b.z); h.at = mix(a, b, t); h.normal = {0, 0, 1}; h.dist = dist(a, h.at); h.mat = phys::Mat::Concrete; h.owner = makeId(Kind::Structure, 1); } return h; }
static phys::RayHit bullet(V3 a, V3 b, u32, Id) { auto h = wall(a, b); if (h && dist(a, b) < 30 && !hit_) { hit_ = true; hitAt = h.at; } return h; }
static World_ field{[](V3 v, bool, f32 dt) { phys::WalkState w; P += flat(v) * dt; P.y = 0; w.p = P; w.v = flat(v); w.ground = true; w.on = phys::Mat::Earth; return w; }, [](V3 p) { P = p; }, [](f32) {}, [](f32) { return true; }, wall, [](f32, f32) { return sp; }, [](f32, f32) { return 0.f; }, [](f32, f32) { return -1e9f; }, [](V3) { return 0.f; }};
static Input pad; static void run(f32 secs) { for (int i = 0, n = int(secs * 60 + .5f); i < n; i++) { W.dt = 1.f / 60; W.time += W.dt; game::readControls(pad, W.dt, 2.6f, .0022f, false); player::step(); guns::step(); ev::turn(); } }
static void begin(const char* gun, bool left) {   // LF_GUNS=1 with LF_DATA: the real models with their real sights, otherwise places that fit any gun
    static bool once = [] { if (getenv("LF_GUNS") && pack::has("model/gun/m4.lfm")) res::start(); return true; }(); (void)once;
    W = {}; W.seed = 7; W.rng = Rng(7); W.player = makeId(Kind::Player, 1); W.inVan = false; pad = {}; pad.pad.on = true; C = {}; Build b; b.left = left; setBuild(b); player::start(); world = &field; legsStart({0, 0, 0}); S.yaw = 0; S.pitch = 0; hit_ = false; sp = {land::Leaves, 0, 0, 1, .3f, 0, 6};
    guns::ask = {bullet, [](V3, V3, V3&, V3&, phys::Mat&) { return false; }, [](V3) { return -1e9f; }, [](V3, f32, std::vector<forest::Tree>& o) { o.clear(); }, [](V3) { return V3{}; }}; guns::start(); guns::give("", 0); u32 place = 0; if (auto* s = guns::find(std::string_view(gun).substr(0, std::string_view(gun).find('+')))) place = std::min<u32>(s->place == 4 ? 0 : s->place, 2); guns::give(gun, place); guns::need(place); run(2.5f);
}
static void end() { guns::ask = guns::real; setBuild({}); W = {}; C = {}; player::start(); guns::start(); ev::turn(); ev::turn(); }
}
using namespace range;
TEST("sight: the line of the sight goes through the eye, and the round lands on it") {
    static const char* all[] = {"bolt", "bolt+dot", "bolt+glass", "bolt+smart", "bolt+heat", "lever", "lever+dot", "hush", "m4", "m4+glass", "smart", "dmr", "dmr+heat", "xbow", "xbow+glass", "pump", "dshot", "auto12", "belt", "pistol", "revolver", "at20", "fifty", "gl", "six", "oneshot", "pipe"};
    for (int left = 0; left < 2; left++) for (auto* g : all) {
        begin(g, left); if (!guns::held()) { printf("   %s: not in the hands\n", g); EXPECT(guns::held()); continue; } f32 kg = guns::held()->kg; if (kg > 12) L.stance = 2; pad.pad.lt = 1; run(3); EXPECT(me().aiming > .99f);
        Pose line = W_.in * Si.line; V3 d = rot(line.q, {0, 0, -1}), eye = line.p - d * (line.p.z / d.z); f32 off = std::hypot(eye.x, eye.y), turn = std::acos(clampf(dot(d, W_.bore), -1, 1)); if (off > .0008f || turn > .0004f) printf("   %s%s: sight %.1f mm beside the eye, %.2f mrad off the round\n", g, left ? " (left)" : "", off * 1e3f, turn * 1e3f); EXPECT(off < .0008f); EXPECT(turn < .0004f);
        if (Si.tube) { V3 c = rot(Vw.cam.q, {0, 0, -1}); f32 mid = std::acos(clampf(dot(c, aimDir()), -1, 1)); if (mid > .0005f) printf("   %s: the cross is %.2f mrad beside the round\n", g, mid * 1e3f); EXPECT(mid < .0005f); }
        auto& s = *guns::held(); if (s.speed < 140 || kg > 20 || s.launcher || s.once) continue; /* what flies in an arc or bursts has tests of its own */ hit_ = false; pad.pad.rt = 1; V3 want; bool shot = false; for (int i = 0; i < 90 && !hit_; i++) { V3 e = eyes().p, a = aimDir(); u32 n = guns::mine().shots; run(1.f / 60); if (!shot && guns::mine().shots != n) { shot = true; e = eyes().p; (void)a; want = e; } if (shot && want.z > WALL) { want = want + aimDir() * ((want.z - WALL) / -aimDir().z); } } pad.pad.rt = 0;
        if (!hit_) { printf("   %s: no hit (shots %u, why %u)\n", g, guns::mine().shots, guns::mine().why); EXPECT(hit_); continue; } f32 miss = std::hypot(hitAt.x - want.x, hitAt.y - want.y), room = .06f + 40 * std::max(s.spread, guns::mine().spread) * 3.2f + (s.load[0].sigma > 0 ? .5f : 0); if (!left || miss > room) printf("   %-10s %5.1f cm right %5.1f cm up at 40 m, room %.0f cm, eye %.0f cm behind the sight\n", g, (hitAt.x - want.x) * 100, (hitAt.y - want.y) * 100, room * 100, Si.relief * 100); EXPECT(miss < room);
    } end();
}
TEST("sight: over the shoulder the round lands on what the middle of the picture shows") {
    for (int left = 0; left < 2; left++) for (auto* g : {"bolt", "m4", "pistol", "dmr"}) { begin(g, left); S.third = true; Vw.sights = false; run(1); pad.pad.lt = 1; run(3); EXPECT(behind()); EXPECT(me().aiming > .99f); hit_ = false; pad.pad.rt = 1; V3 want; bool shot = false; for (int i = 0; i < 90 && !hit_; i++) { u32 n = guns::mine().shots; run(1.f / 60); if (!shot && guns::mine().shots != n) { shot = true; want = marked() + V3{W_.bore.x, W_.bore.y, 0} * dist(marked(), eyes().p); } } pad.pad.rt = 0; EXPECT(hit_); auto& s = *guns::held(); f32 miss = std::hypot(hitAt.x - want.x, hitAt.y - want.y), room = .07f + 40 * std::max(s.spread, guns::mine().spread) * 3.2f; printf("   %s%s: %.1f cm beside the middle of the picture at 40 m, room %.0f\n", g, left ? " (left)" : "", miss * 100, room * 100); EXPECT(miss < room); } end();
}
