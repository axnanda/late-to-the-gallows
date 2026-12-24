// Watches the men of the hill through a real hunt, without pictures: who jumps from one pose to the next, whose feet slide, whose barrel goes through his own body. Only when asked:
//   LF_WATCH=SECONDS[,HOW FAR THE EYE IS] lf_tests "people: watch"        LF_WATCH_AT=NAME,SECOND,FOLDER writes eight sheets round that moment (for tools/look_hands.py)
#include "test.h"
#include "../src/anim/people.h"
#include "../src/core/pack.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest.h"
#include "../src/guns/guns.h"
#include "../src/land/land.h"
#include "../src/mind/crew.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/render/draw.h"
#include "../src/robots/unit.h"
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
using namespace mind;
namespace {
const guns::Spec* gunOf(const Man& m) { const char* k = weaponOf(m.id); return k && *k ? guns::find(k) : nullptr; }
f32 toLine(V3 p, V3 a, V3 b) { V3 d = b - a; f32 k = clampf(dot(p - a, d) / std::max(len2(d), 1e-6f)); return dist(p, a + d * k); }
struct Look { V3 q[6], v[6], root; V3 toe[2]; bool on[2] = {}; f32 yaw = 0, turned = 0; int n = 0; bool out = false; };
struct Bad { f32 how; std::string text; };
void note(std::vector<Bad>& v, f32 how, std::string t) { v.push_back({how, std::move(t)}); }
void worst(const char* what, std::vector<Bad>& v, u32 steps) { std::sort(v.begin(), v.end(), [](auto& a, auto& b) { return a.how > b.how; }); printf("  %s: %zu of %u\n", what, v.size(), steps); for (size_t i = 0; i < v.size() && i < 40; i++) printf("     %s\n", v[i].text.c_str()); }
}
TEST("people: watch a hunt") {
    const char* e = getenv("LF_WATCH"); if (!e || !pack::has("model/gun/m4.lfm")) return; f32 secs = 60, away = 10; sscanf(e, "%f,%f", &secs, &away); char who_[40] = ""; f32 when = 0; char to[300] = ""; if (const char* a = getenv("LF_WATCH_AT")) sscanf(a, "%39[^,],%f,%299s", who_, &when, to);
    res::start(); land::load(); forest::load(); farm::load(); std::vector<Bad> jumps, spins, slides, bores; u32 steps = 0; int written = 0; for (size_t whom = 0; whom < (*who_ ? 40 : 14); whom++) {   // the eye goes with one man after the other: who is far away moves in bigger steps
    W = {}; W.seed = 3; W.rng = Rng(3); W.hard = Hard::Hard; W.player = makeId(Kind::Player, 1); W.hour = 11; W.sunLux = 40000; W.worldSpeed = 1; people::start(); land::start(); phys::start(); forest::start(); farm::start(); ev::turn(); ev::turn(); player::write() = {};
    Seen P; P.on = true; P.visible = 1; P.weapon = true; pretend(&P); mind::start(); std::vector<Look> was(men().size());
    if (whom >= men().size()) break; if (*who_ && strcmp(who_, men()[whom].name)) continue;
    for (int i = 0; i < int(secs * 60); i++) {
        const f32 t = f32(i) / 60; V3 feet{-30 + 25 * std::sin(t * .11f), 0, 345 - 20 * std::cos(t * .07f)}; if (t < 6) feet = {600, 0, -400}; feet.y = land::height(feet.x, feet.z); P.feet = feet; P.mid = feet + V3{0, 1, 0}; P.head = feet + V3{0, 1.65f, 0}; P.visible = std::fmod(t, 24.f) < 15 ? 1.f : 0.f; player::write().p = feet;
        W.dt = 1.f / 60; W.time += W.dt; W.hour += W.dt / 3600; W.alarmAge += W.dt; mind::step(); phys::step(); farm::step(); draw::Camera c{}; c.at.p = men()[whom].p + V3{0, 1.5f, away}; draw::camera(c); people::step(); people::show(1); ev::turn();
        for (size_t k = 0; k < men().size(); k++) {
            if (k != whom) continue; const Man& m = men()[k]; Look& o = was[k]; const people::Who w = m.who ? m.who : brainOf(m).who; if (!w || brainOf(m).gone || m.car) { o.n = 0; continue; } const bool out = people::fallen(w); if (out != o.out) o.n = 0; o.out = out;
            if (*who_ && !strcmp(who_, m.name) && t >= when - .18f && written < 8 && (i % 3) == 0) { FILE* f = fopen((std::string(to) + "/w-" + char('a' + written++) + ".txt").c_str(), "wb"); if (f) { const Quat r = axisAngle({0, 1, 0}, m.yaw + PI + 1.1f); const V3 q = m.p + V3{0, 1, 0} + rot(r, {0, 0, 3.6f}); fprintf(f, "camera %.6g %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", 36 * PI / 180, q.x, q.y, q.z, r.x, r.y, r.z, r.w); if (m.armed) if (auto* g = gunOf(m)) { const Pose x = people::gun(w); fprintf(f, "thing %s %.6g %.6g %.6g %.6g %.6g %.6g %.6g\n", g->model.c_str(), x.p.x, x.p.y, x.p.z, x.q.x, x.q.y, x.q.z, x.q.w); } fputs(people::sheet(w).c_str(), f); fclose(f); } }
            static const i32 B[6] = {people::Pelvis, people::Head, people::HandL, people::HandR, people::FootL, people::FootR}; static const char* const N[6] = {"pelvis", "head", "left hand", "right hand", "left foot", "right foot"}; const Pose root = people::feet(w); V3 q[6], v[6]; for (int b = 0; b < 6; b++) { q[b] = people::bone(w, B[b]).p; v[b] = q[b] - o.q[b]; }
            char s[300]; snprintf(s, sizeof s, "%-9s %6.2f s  doing %u stance %.1f aim %.2f v %.1f reload %.1f calling %.1f", m.name, t, (u32)m.doing, m.stance, m.aim, len(m.v), brainOf(m).reload, m.calling); steps++;
            if (o.n > 1) for (int b = 0; b < 6; b++) if (f32 a = len(v[b] - o.v[b]); a > (b > 1 ? .07f : .035f)) { char x[380]; snprintf(x, sizeof x, "%s: %s %.0f cm in one step (%.0f up), his place %.0f and %.0f up", s, N[b], a * 100, (v[b] - o.v[b]).y * 100, len(flat(root.p - o.root)) * 100, (root.p.y - o.root.y) * 100); note(jumps, a, x); break; }
            if (*who_ && std::fabs(t - when) < .1f) printf("  %.2f  place %.2f %.2f %.2f yaw %.2f v %.1f  pelvis %.2f  hands %.2f %.2f %.2f , %.2f %.2f %.2f  feet %.2f %.2f %.2f | %.2f %.2f %.2f  ground %.2f %.2f  toes %.2f %.2f %.2f | %.2f %.2f %.2f\n", t, root.p.x, root.p.y, root.p.z, m.yaw, len(m.v), q[0].y - root.p.y, q[2].x - root.p.x, q[2].y - root.p.y, q[2].z - root.p.z, q[3].x - root.p.x, q[3].y - root.p.y, q[3].z - root.p.z, q[4].x - root.p.x, q[4].y - root.p.y, q[4].z - root.p.z, q[5].x - root.p.x, q[5].y - root.p.y, q[5].z - root.p.z, floorAt(q[4].x, q[4].z), floorAt(q[5].x, q[5].z), people::bone(w, people::ToeL).p.x - root.p.x, people::bone(w, people::ToeL).p.y - root.p.y, people::bone(w, people::ToeL).p.z - root.p.z, people::bone(w, people::ToeR).p.x - root.p.x, people::bone(w, people::ToeR).p.y - root.p.y, people::bone(w, people::ToeR).p.z - root.p.z);
            const f32 yaw = 2 * std::atan2(root.q.y, root.q.w), spin = wrapAngle(yaw - o.yaw) * 60; if (o.n > 1 && std::fabs(spin - o.turned) > 4.f) { char x[380]; snprintf(x, sizeof x, "%s: turns %.0f degrees a second, %.0f before", s, spin * 57.3f, o.turned * 57.3f); note(spins, std::fabs(spin - o.turned), x); } o.turned = spin;
            if (!out) for (int f = 0; f < 2; f++) { V3 z = people::bone(w, f ? people::ToeR : people::ToeL).p; const bool on = z.y - floorAt(z.x, z.z) < .021f && std::fabs(root.p.y - floorAt(root.p.x, root.p.z)) < .1f && m.stance < 1.2f; if (on && o.on[f] && o.n > 1) if (f32 d = len(flat(z - o.toe[f])); d > .02f) { char x[380]; snprintf(x, sizeof x, "%s: %s slides %.1f cm in a step", s, f ? "right" : "left", d * 100); note(slides, d, x); } o.on[f] = on; o.toe[f] = z; }
            if (!out && m.armed && gunOf(m)) { const Pose z = people::muzzle(w); const V3 h = people::bone(w, people::HandR).p, pe = q[0], ne = people::bone(w, people::Neck).p; f32 near_ = 9; const char* on = ""; for (f32 u = .45f; u <= 1; u += .11f) { const V3 y = mix(h, z.p, u); f32 a = toLine(y, pe, ne) - .11f; if (a < near_) near_ = a, on = "body"; a = dist(y, q[1]) - .09f; if (a < near_) near_ = a, on = "head"; for (int l = 0; l < 2; l++) { const V3 th = people::bone(w, l ? people::ThighR : people::ThighL).p, ca = people::bone(w, l ? people::CalfR : people::CalfL).p; a = std::min(toLine(y, th, ca) - .06f, toLine(y, ca, q[4 + l]) - .045f); if (a < near_) near_ = a, on = l ? "right leg" : "left leg"; } } if (near_ < -.01f) { char x[380]; snprintf(x, sizeof x, "%s: barrel %.0f cm in his %s", s, -near_ * 100, on); note(bores, -near_, x); } }
            for (int b = 0; b < 6; b++) o.q[b] = q[b], o.v[b] = v[b]; o.yaw = yaw; o.root = root.p; o.n++;
        }
    }
    people::clear(); }
    worst("jumps", jumps, steps); worst("spins", spins, steps); worst("slides", slides, steps); worst("barrels in the body", bores, steps); pretend(nullptr); people::clear(); W = {};
}
TEST("robots: watch a hunt") {   // the same for the machines: LF_WATCH=SECONDS[,how far he is from them at least]
    const char* e = getenv("LF_WATCH"); if (!e || !pack::has("model/gun/m4.lfm")) return; f32 secs = 60, away = 0; sscanf(e, "%f,%f", &secs, &away); char who_[40] = ""; f32 when = 0; if (const char* a = getenv("LF_WATCH_AT")) sscanf(a, "%39[^,],%f", who_, &when);
    using namespace robots; res::start(); land::load(); forest::load(); farm::load(); W = {}; W.seed = 3; W.rng = Rng(3); W.hard = Hard::Hard; W.player = makeId(Kind::Player, 1); W.hour = 11; W.sunLux = 40000; W.worldSpeed = 1; people::start(); land::start(); phys::start(); forest::start(); farm::start(); ev::turn(); ev::turn(); player::write() = {}; Seen P; P.on = true; P.visible = 1; P.weapon = true; pretend(&P); mind::start(); robots::start();
    struct Was { body::Ctl c; V3 p, v[7]; f32 yaw = 0, rate = 0; int n = 0; bool near_ = false; }; std::vector<Was> was(ms.size()); std::vector<Bad> jumps, spins, slides; u32 steps = 0;
    for (int i = 0; i < int(secs * 60); i++) {
        const f32 t = f32(i) / 60; V3 feet{-30 + 25 * std::sin(t * .11f), 0, 345 - 20 * std::cos(t * .07f)}; if (t < 6) feet = {600, 0, -400}; feet.y = land::height(feet.x, feet.z); P.feet = feet; P.mid = feet + V3{0, 1, 0}; P.head = feet + V3{0, 1.65f, 0}; P.visible = std::fmod(t, 24.f) < 15 ? 1.f : 0.f; player::write().p = feet + V3{away, 0, 0}; auto& g = const_cast<player::Signs&>(player::signs()); g.at = feet; g.head = P.head; g.height = 1.7f; g.visible = P.visible;
        W.dt = 1.f / 60; W.time += W.dt; W.hour += W.dt / 3600; W.alarmAge += W.dt; mind::step(); robots::step(); phys::step(); farm::step(); people::step(); ev::turn();
        for (u32 k = 0; k < ms.size(); k++) { const Machine& m = ms[k]; const Unit& u = us[k]; Was& o = was[k]; if (flies(m.type) || u.fall != Fall::No || u.leap == 2 || u.hop > 0) { o.n = 0; continue; } const body::Ctl c = seenAs(k, 1); steps++;
            const bool hand = m.type == Type::Hand, legs = hand || m.type == Type::Dog; const V3 now[7] = {c.pel, c.hand[0], c.hand[1], c.foot[0], c.foot[1], c.foot[2], c.foot[3]}, before[7] = {o.c.pel, o.c.hand[0], o.c.hand[1], o.c.foot[0], o.c.foot[1], o.c.foot[2], o.c.foot[3]}; static const char* const N[] = {"body", "right hand", "left hand", "foot 0", "foot 1", "foot 2", "foot 3"}; char s[300]; snprintf(s, sizeof s, "%u %s %6.2f s does %u drive %u v %.1f turn %.1f act %u aim %.1f %s", k, specOf(m.type).name, t, (u32)m.does, (u32)m.drive, len(m.v), u.mv.turn, (u32)u.mv.act, u.mv.aim, u.near_ != o.near_ ? "CHANGES near/far" : u.near_ ? "near" : "far");
            if (*who_ && atoi(who_) == int(k) && std::fabs(t - when) < .15f) printf("  place %s  %.2f %.2f %.2f yaw %.2f | pel %.2f %.2f %.2f | hands %.2f %.2f %.2f , %.2f %.2f %.2f | feet %.2f %.2f %.2f , %.2f %.2f %.2f\n", s, m.p.x, m.p.y, m.p.z, m.yaw, c.pel.x - m.p.x, c.pel.y - m.p.y, c.pel.z - m.p.z, c.hand[0].x - m.p.x, c.hand[0].y - m.p.y, c.hand[0].z - m.p.z, c.hand[1].x - m.p.x, c.hand[1].y - m.p.y, c.hand[1].z - m.p.z, c.foot[0].x - m.p.x, c.foot[0].y - m.p.y, c.foot[0].z - m.p.z, c.foot[1].x - m.p.x, c.foot[1].y - m.p.y, c.foot[1].z - m.p.z);
            for (int b = 0; b < 7; b++) { const V3 v = now[b] - before[b]; if (o.n > 1 && (b == 0 || (b < 3 ? hand : b < 5 ? legs : m.type == Type::Dog))) if (f32 a = len(v - o.v[b]); a > (b ? .07f : .035f)) { char x[400]; snprintf(x, sizeof x, "%s: %s %.0f cm in one step", s, N[b], a * 100); note(jumps, a, x); } if (o.n && legs && b >= 3 && b < (hand ? 5 : 7)) { const f32 y = groundAt(now[b].x, now[b].z, now[b].y); if (now[b].y - y < (hand ? .095f : .035f) && before[b].y - y < (hand ? .095f : .035f) && len(flat(v)) > .02f) { char x[400]; snprintf(x, sizeof x, "%s: %s slides %.1f cm", s, N[b], len(flat(v)) * 100); note(slides, len(flat(v)), x); } } o.v[b] = v; }
            const f32 rate = wrapAngle(m.yaw - o.yaw) * 60; if (o.n > 1 && std::fabs(rate - o.rate) > 2.5f) { char x[400]; snprintf(x, sizeof x, "%s: turns %.1f, %.1f before", s, rate, o.rate); note(spins, std::fabs(rate - o.rate), x); } o.rate = rate; o.yaw = m.yaw; o.c = c; o.near_ = u.near_; o.n++; }
    }
    worst("jumps", jumps, steps); worst("spins", spins, steps); worst("slides", slides, steps); pretend(nullptr); people::clear(); W = {};
}
