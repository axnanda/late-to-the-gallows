// The player's hands on every gun, written down for tools/look_hands.py, which makes pictures of it without the game in two seconds each.
// A film: any of these with film=N:for=SECONDS writes N sheets one after the other; act=NAME plays a table of acts.cpp (at=.0,1.2,-.7 the thing), swap, look, check, throw, jump, slide
//   LF_HANDS=FOLDER LF_DATA=... lf_tests "hands: sheets"     LF_HANDS_GUNS="bolt m4 pistol", names: gun[+sight][:left][:hip|aim|run|third|reload=.4[:dry]|work=.4|strike=.4|down=-1.2]
#include "test.h"
#include "../src/anim/people.h"
#include "../src/core/log.h"
#include "../src/core/pack.h"
#include "../src/guns/own.h"
#include "../src/hack/hack.h"
#include "../src/mind/mind.h"
#include "../src/phys/phys.h"
#include "../src/player/motion.h"
#include <cstdio>
#include <cstdlib>
#include <sstream>
using namespace player; using guns::Doing;
namespace {
V3 P; land::Spot spot; f32 water = -1e9f, wallAt = 0 /* metres ahead of the start; 0: none */; int habitIs = 0;
World_ field{[](V3 v, bool, f32 dt) { phys::WalkState w; P += flat(v) * dt; P.y = 0; w.p = P; w.v = flat(v); w.ground = true; w.on = phys::Mat::Earth; return w; }, [](V3 p) { P = p; }, [](f32) {}, [](f32) { return true; }, [](V3 a, V3 b) { phys::RayHit h; const V3 d = b - a; if (wallAt > 0 && d.z < -1e-4f) { const f32 t = (-wallAt - a.z) / d.z; if (t >= 0 && t <= 1) { h.mat = phys::Mat::Concrete; h.at = a + d * t; h.normal = {0, 0, 1}; h.dist = len(d) * t; } } return h; }, [](f32, f32) { return spot; }, [](f32, f32) { return 0.f; }, [](f32, f32) { return water; }, [](V3) { return 0.f; }};
Input pad; void run(f32 secs) { for (int i = 0, n = int(secs * 60 + .5f); i < n; i++) { W.dt = 1.f / 60; W.time += W.dt; game::readControls(pad, W.dt, 2.6f, .0022f, false); player::step(); if (habitIs) habitShow(habitIs); guns::step(); people::step(); player::show(1); ev::turn(); } }
}
TEST("hands: sheets") {
    const char* to = getenv("LF_HANDS"); if (!to || !pack::has("model/gun/m4.lfm")) return; res::start(); const char* g_ = getenv("LF_HANDS_GUNS"); std::istringstream list(g_ ? g_ : "bolt m4 pistol pistol:left"); std::string item;
    while (list >> item) {
        if (item.starts_with("man=")) {   // man=erik+gun/m4:calm=6:alarm:turn=30:far=3:talk:walk=1.4   how somebody else stands, seen from the front
            auto cut = [&](size_t a) { return item.substr(a, item.find_first_of("+:", a) - a); }; std::string who = cut(4), opt = item + ":"; auto plus = item.find('+'); auto val = [&](const char* n, f32 o) { auto i = opt.find(std::string(":") + n + "="); return i == opt.npos ? o : (f32)atof(opt.c_str() + i + strlen(n) + 2); }; auto has = [&](const char* n) { return opt.find(std::string(":") + n) != opt.npos; };
            W = {}; W.seed = 7; W.rng = Rng(7); W.alarm = has("alarm") ? Alarm::Hunt : Alarm::Calm; people::start(); u32 w = people::add(who, {{0, 0, 0}, {}}); u32 m = plus == item.npos ? 0 : res::model(cut(plus + 1)); if (m) people::hold(w, m); anim::Walk k{}; k.hold = m ? 2 : 0; k.vel = {0, 0, -val("walk", 0)}; k.aim = has("aim") ? 1.f : 0.f; k.crouch = has("crouch") ? 1.f : 0.f; if (has("talk")) people::act(w, "talk");
            Pose at; for (int i = 0, n = int(val("calm", 3) * 60); i < n; i++) { W.dt = 1.f / 60; W.time += W.dt; at.p += k.vel * W.dt; if (has("hit") && i == n - int(val("hit", .1f) * 60)) people::flinch(w, {.4f, 0, 1}, 1); people::pose(w, at, k); people::step(); } people::show(1);
            std::string f = item.substr(4); for (auto& c : f) if (c == '/') c = '_'; FILE* o = fopen((std::string(to) + "/" + f + ".txt").c_str(), "wb"); if (!o) { printf("   cannot write %s\n", f.c_str()); return; }
            f32 yaw = PI + val("turn", 25) * PI / 180, d = val("far", 3), h = val("high", .98f); Quat q = axisAngle({0, 1, 0}, yaw); V3 eye = at.p + V3{0, h, 0} + rot(q, {0, 0, d}); fprintf(o, "camera %.6g %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", val("fov", 40) * PI / 180, eye.x, eye.y, eye.z, q.x, q.y, q.z, q.w); if (m) { Pose g = people::gun(w); fprintf(o, "thing %s %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", res::get(m).name.c_str(), g.p.x, g.p.y, g.p.z, g.q.x, g.q.y, g.q.z, g.q.w); } fputs(people::sheet(w).c_str(), o); fclose(o); people::drop(w); continue;
        }
        std::string gun = item.substr(0, item.find(':')), opt = item.substr(gun.size()) + ":"; auto has = [&](const char* n) { return opt.find(std::string(":") + n) != opt.npos; }; auto val = [&](const char* n, f32 o) { auto i = opt.find(std::string(":") + n + "="); return i == opt.npos ? o : (f32)atof(opt.c_str() + i + strlen(n) + 2); };
        W = {}; W.seed = 7; W.rng = Rng(7); W.player = makeId(Kind::Player, 1); W.inVan = false; pad = {}; pad.pad.on = true; C = {}; water = -1e9f; wallAt = 0; habitIs = 0; Build b; b.left = has("left"); setBuild(b); P = {}; people::start(); player::start(); world = &field; legsStart({0, 0, 0}); S.yaw = 0; S.pitch = 0; S.third = has("third"); Vw.sights = !has("shoulder"); spot = {land::Leaves, 0, 0, 1, .3f, 0, 6};
        guns::ask = {[](V3, V3, u32, Id) { return phys::RayHit{}; }, [](V3, V3, V3&, V3&, phys::Mat&) { return false; }, [](V3) { return -1e9f; }, [](V3, f32, std::vector<forest::Tree>& o) { o.clear(); }, [](V3) { return V3{}; }}; guns::start(); guns::give("", 0); const bool bare = gun == "none"; auto* s = guns::find(bare ? std::string_view("pistol") : std::string_view(gun).substr(0, gun.find('+'))); if (!s) { printf("   no gun %s\n", gun.c_str()); continue; }
        u32 place = std::min<u32>(s->place == 4 ? 0 : s->place, 2); guns::give(gun, place); guns::need(bare ? 3 : place); if (has("down")) S.pitch = val("down", -1); run(2.5f); S.pitch = val("down", 0); bool hip = has("hip") || has("run") || has("third"); if (!hip) pad.pad.lt = 1; if (has("run")) { pad.pad.l.y = 1; pad.pad.buttons |= PadL3; } if (has("aim")) pad.pad.lt = 1; if (has("crouch") || has("prone")) { pad.pad.buttons |= PadB; run(has("prone") ? .9f : .1f); pad.pad.buttons &= ~u32(PadB); } if (has("walk")) pad.pad.l.y = .5f; if (bare) { pad.pad.lt = 0; if (guns::rig.now < 4) guns::need(3); } if (has("wall")) wallAt = val("wall", .55f); if (has("swim")) { water = 1.9f; pad.pad.l.y = .8f; } if (has("crawl")) { pad.pad.buttons |= PadB; run(.9f); pad.pad.buttons &= ~u32(PadB); run(.8f); pad.pad.l.y = .8f; } if (has("ladder") || has("tree")) { holdOn({0, 0, -.35f}, 0, 0, 6, {0, 6, -1}, has("tree"), has("tree") ? .16f : .1f); pad.pad.l.y = .8f; } if (has("habit")) habitIs = (int)val("habit", 1);
        run(val("secs", 1.5f)); if (has("reload")) { f32 u = val("reload", .4f); pad.pad.lt = 0; if (guns::rig.now < 4) { guns::rig.slot[guns::rig.now].inMag = s->mag > 1 && !has("dry") ? 1 : 0; if (s->mag == 1 || has("dry")) guns::rig.chambered = false; } pad.pad.buttons |= PadX; for (int i = 0; i < 900 && guns::mine().reload < u; i++) { run(1.f / 60); if (i == 4) pad.pad.buttons = 0; } }
        for (const char* n : {"work", "strike"}) if (has(n)) {   // work=.4: he pulls once, and the picture is taken when the work after it (bolt, pump, blow) is so far
            const bool blow_ = n[0] == 's'; const f32 u = val(n, .4f); if (blow_) pad.pad.buttons |= PadR3; else pad.pad.rt = 1; for (int i = 0; i < 600; i++) { run(1.f / 60); if (i == 3) { pad.pad.buttons = 0; pad.pad.rt = 0; } if (guns::rig.doing != Doing::Nothing && guns::rig.done >= u) break; } }
        auto write = [&](const std::string& name) {
            player::show(1); u32 you = him_(); std::string f = std::string(to) + "/" + name + ".txt"; FILE* o = fopen(f.c_str(), "wb"); if (!o) { printf("   cannot write %s\n", f.c_str()); return; }
            auto pose = [&](const char* k, const std::string& n, const Pose& p) { fprintf(o, "%s %s %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", k, n.c_str(), p.p.x, p.p.y, p.p.z, p.q.x, p.q.y, p.q.z, p.q.w); }; pose("camera", std::to_string(Vw.fov), Vw.cam);
            if (W_.seen && throughGlass() < .9f) { pose("thing", res::get(W_.model).name, W_.shown); const char* pn; Pose po; for (u32 i = 0; partAt(i, pn, po); i++) pose("part", pn, po); if (Si.partModel) pose("thing", res::get(Si.partModel).name, W_.shown * Si.part); if (Si.endModel) pose("thing", res::get(Si.endModel).name, W_.shown * Si.end); }
            PropShown q; for (u32 i = 0; i < 2; i++) if (propAt(i, q)) pose("thing", res::get(q.model).name, q.at); fputs(people::sheet(you).c_str(), o); fclose(o); };
        if (has("film")) {
            const int n = std::max(1, int(val("film", 12))); const f32 secs = val("for", 2); std::string act; if (auto a = opt.find(":act="); a != opt.npos) act = opt.substr(a + 5, opt.find(':', a + 5) - a - 5); V3 at{0, 1.25f, -.62f}; if (auto a = opt.find(":at="); a != opt.npos) sscanf(opt.c_str() + a + 4, "%f,%f,%f", &at.x, &at.y, &at.z);
            if (has("swap")) guns::need(place == 1 ? 0 : 1); if (has("check")) pad.pad.buttons |= PadX; if (has("jump")) pad.pad.buttons |= PadA; if (has("look")) { W_.look = .001f; W_.lookK = 1; } if (has("throw")) { guns::rig.left = 0; guns::rig.pouch[0] = 3; } if (has("shot")) pad.pad.rt = 1;
            for (int k = 0; k < n; k++) { char b[8]; snprintf(b, sizeof b, "_%02d", k); write(item + b); for (int i = 0, m = std::max(1, int(secs / n * 60 + .5f)); i < m; i++) { if (!act.empty()) { if (act.starts_with("once-")) { if (k == 0 && i == 0) actBegin(act.substr(5), at); } else if (k < n * 3 / 4) actKeep(act, at, f32(k * m + i) / f32(n * m) * 1.05f); } pad.pad.buttons &= ~u32(PadRB); if (has("throw") && k < n / 2) pad.pad.buttons |= PadRB; run(1.f / 60); pad.pad.buttons &= ~u32(PadX | PadA); pad.pad.rt = 0; } } continue; }
        S.breath = 1; write(item);
    }
    guns::ask = guns::real; setBuild({}); W = {}; C = {}; player::start(); guns::start(); ev::turn(); ev::turn();
}
TEST("hands: what has flown is no longer on the gun") {
    if (!pack::has("model/gun/pipe.lfm")) return; res::start(); hack::start();   // another test may have left the Deck in his hands
    auto gone = [](const char* part) { const char* n; Pose o; for (u32 i = 0; partAt(i, n, o); i++) if (!strcmp(n, part)) return o.p.y < -100; return false; };
    for (const char* gun : {"pipe", "xbow"}) {
        W = {}; W.seed = 7; W.rng = Rng(7); W.player = makeId(Kind::Player, 1); W.inVan = false; pad = {}; pad.pad.on = true; C = {}; setBuild({}); P = {}; people::start(); player::start(); world = &field; legsStart({0, 0, 0}); S.yaw = 0; S.pitch = 0; S.third = false; spot = {land::Leaves, 0, 0, 1, .3f, 0, 6};
        guns::ask = {[](V3, V3, u32, Id) { return phys::RayHit{}; }, [](V3, V3, V3&, V3&, phys::Mat&) { return false; }, [](V3) { return -1e9f; }, [](V3, f32, std::vector<forest::Tree>& o) { o.clear(); }, [](V3) { return V3{}; }}; guns::start(); guns::give("", 0);
        auto* s = guns::find(gun); u32 place = std::min<u32>(s->place == 4 ? 0 : s->place, 2); guns::give(gun, place); guns::need(place); run(2.5f); auto& c = guns::rig.slot[guns::rig.now]; bool bow = s->key == "xbow";
        EXPECT(c.inMag > 0); if (bow) { EXPECT(!gone("round")); EXPECT(!gone("string1")); EXPECT(gone("string0")); } else { EXPECT(!gone("round_wall")); EXPECT(gone("round_hard")); EXPECT(gone("round_fog")); }
        c.inMag = 0; guns::rig.chambered = false; run(.1f);
        if (bow) { EXPECT(gone("round")); EXPECT(gone("string1")); EXPECT(!gone("string0")); } else { EXPECT(gone("round_wall")); EXPECT(gone("round_hard")); EXPECT(gone("round_fog")); }
    }
    guns::ask = guns::real; setBuild({}); W = {}; C = {}; player::start(); guns::start(); ev::turn(); ev::turn();
}
