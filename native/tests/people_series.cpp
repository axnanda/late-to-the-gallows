// Movement in rows of pictures, without the game: writes down how a man stands at given times, tools/look_hands.py draws them in a second each.
//   LF_SERIES=FOLDER LF_SERIES_WHAT="walk:beck+gun/m4 turn:cole" LF_DATA=... lf_tests "people: series"      then  python3 tools/look_hands.py PACKS FOLDER/walk-*.txt OUT.jpg --size=240x400 --cols=8
#include "test.h"
#include "../src/anim/people.h"
#include "../src/core/pack.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <sstream>
namespace {
struct Row { const char* name; f32 from, to; int n; f32 turn, far_, high; };
const Row ROWS[] = {{"start", 0, .7f, 8, 90, 3.6f, 1.0f}, {"stop", 0, 1.05f, 8, 90, 3.6f, 1.0f}, {"turn", 0, 1.4f, 8, 20, 3.4f, 1.0f}, {"aim", 0, .7f, 8, 60, 2.8f, 1.15f}, {"hit", 0, .7f, 8, 70, 3.2f, 1.0f}, {"fall", 0, 1.8f, 8, 60, 4.2f, .8f}, {"drop", 0, 1.8f, 8, 60, 4.2f, .8f}, {"push", 0, 2.7f, 8, 60, 4.2f, .8f}, {"rise", 0, 2.7f, 8, 60, 4.2f, .8f}, {"reload", 0, 2.6f, 8, 35, 2.4f, 1.2f}, {"radio", 0, 1.4f, 8, -30, 2.4f, 1.2f}, {"run", 0, .7f, 8, 90, 3.8f, 1.0f}, {"walk", 0, 1.1f, 8, 90, 3.8f, 1.0f}, {"side", 0, 1.1f, 8, 10, 3.8f, 1.0f}, {"back", 0, 1.1f, 8, 90, 3.8f, 1.0f}, {"crouch", 0, 1.4f, 8, 60, 3.4f, .8f}, {"chair", 0, 4.0f, 8, 30, 2.2f, .85f}, {"stand", 0, 12.f, 8, 25, 3.2f, 1.0f}, {"calm", 0, .1f, 2, 25, 2.0f, 1.2f}, {"over", 0, .1f, 2, 75, 2.0f, 1.2f}};
}
TEST("people: series") {
    const char* to = getenv("LF_SERIES"); if (!to || !pack::has("model/gun/m4.lfm")) return; res::start(); const char* g_ = getenv("LF_SERIES_WHAT"); std::istringstream list(g_ ? g_ : "walk:beck+gun/m4"); std::string item;
    while (list >> item) {
        const size_t c = item.find(':'), p = item.find('+'); const std::string what = item.substr(0, c), who = item.substr(c + 1, p == item.npos ? item.npos : p - c - 1), gun = p == item.npos ? "" : item.substr(p + 1); const Row* row = nullptr; for (auto& r : ROWS) if (what == r.name) row = &r; if (!row) { printf("   no row %s\n", what.c_str()); continue; }
        W = {}; W.seed = 7; W.rng = Rng(7); people::start(); const u32 w = people::add(who, {}); const u32 m = gun.empty() ? 0 : res::model(gun); if (m) people::hold(w, m); Pose at; f32 yaw = 0; int shot = 0; const f32 lead = 4; const bool hunt = what == "aim" || what == "hit" || what == "reload" || what == "side" || what == "run"; W.alarm = hunt ? Alarm::Hunt : Alarm::Calm;
        for (int i = 0; shot < row->n && i < 2000; i++) {
            const f32 t = f32(i) / 60 - lead; anim::Walk k{}; k.hold = m ? 2 : 0; f32 v = 0, s = 0, want = 0; const f32 q = clampf(t / .35f);
            if (what == "start") v = t > 0 ? 1.4f * q : 0; else if (what == "stop") v = t > 0 ? 1.4f * (1 - q) : 1.4f; else if (what == "turn") want = t > 0 ? 2.1f : 0; else if (what == "aim") k.aim = t > 0 ? 1.f : 0.f; else if (what == "hit") { k.aim = 1; if (i == int(lead * 60) + 2) people::flinch(w, {.4f, 0, 1}, 1); } else if (what == "fall" || what == "rise" || what == "drop" || what == "push") { const bool up = what == "rise" || what == "push", front = what == "drop" || what == "push"; if (i == int(lead * 60) - (up ? 150 : 0)) people::fall(w, {.4f, .3f, front ? -2.4f : 1.6f}); if (up && i == int(lead * 60)) people::rise(w); }   /* fall, rise: on his back; drop, push: on his face */
            else if (what == "reload") people::reload(w, t > 0 ? clampf(t / 2.6f) : 0); else if (what == "radio") { if (t > 0) { people::act(w, "radio"); people::act(w, "talk"); } } else if (what == "run") v = 4.6f; else if (what == "walk") v = 1.4f; else if (what == "side") { s = 1.3f; k.aim = 1; } else if (what == "back") v = -1.1f; else if (what == "crouch") k.crouch = t > 0 ? 1.f : 0.f; else if (what == "chair") people::act(w, "sit");
            k.vel = {s, 0, -v}; f32 dy = wrapAngle(want - yaw); yaw += clampf(dy, -3.2f / 60, 3.2f / 60); at.q = axisAngle({0, 1, 0}, yaw); if (!people::fallen(w)) at.p += rot(at.q, k.vel) * (1.f / 60); W.dt = 1.f / 60; W.time += W.dt; people::pose(w, at, k); people::step();
            const f32 due = row->from + (row->to - row->from) * f32(shot) / f32(row->n - 1); if (t + 1e-4f < due) continue;
            people::show(1); FILE* o = fopen((std::string(to) + "/" + what + "-" + who + "-" + char('a' + shot) + ".txt").c_str(), "wb"); if (!o) { printf("   cannot write there\n"); return; } shot++;
            const f32 a = PI + row->turn * PI / 180; const Quat r = axisAngle({0, 1, 0}, a); V3 mid = people::feet(w).p; if (people::fallen(w)) { const V3 h = people::bone(w, people::Pelvis).p; mid = {h.x, mid.y, h.z}; } const V3 eye = mid + V3{0, row->high, 0} + rot(r, {0, 0, row->far_}); fprintf(o, "camera %.6g %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", 36 * PI / 180, eye.x, eye.y, eye.z, r.x, r.y, r.z, r.w); if (m) { const Pose g = people::gun(w); fprintf(o, "thing %s %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", res::get(m).name.c_str(), g.p.x, g.p.y, g.p.z, g.q.x, g.q.y, g.q.z, g.q.w); } fputs(people::sheet(w).c_str(), o); fclose(o);
        }
        people::drop(w);
    }
    W = {};
}
