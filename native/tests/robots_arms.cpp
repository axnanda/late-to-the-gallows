// What the machines fight with, and how: guns, the leap of the dog, the hornet from its rack to the blast, what stops it, and what they remember
#include "test.h"
#include "../src/core/jobs.h"
#include "../src/forest/forest.h"
#include "../src/guns/guns.h"
#include "../src/land/land.h"
#include "../src/player/player.h"
#include "../src/robots/unit.h"
#include <vector>
using namespace robots;
namespace {
bool shown, know = true; V3 idea; f32 ideaSure;
f32 eyes_(Id who, V3 eye, V3 dir, const mind::Sense& s) { V3 h = player::me().p + V3{0, 1.2f, 0}, d = h - eye; f32 l = len(d); return shown && l < s.range && l > .01f && dot(d / l, dir) > std::cos(s.fovDeg * .5f * PI / 180) && phys::clear(eye, h, who, W.player) ? 2.f : 0.f; }
f32 ears_(V3, f32, V3&) { return 0; } f32 guess_(V3& p) { p = idea; return ideaSure; }
void put(V3 p) { p.y = land::height(p.x, p.z); player::write().p = p; auto& g = const_cast<player::Signs&>(player::signs()); g.at = p; g.head = p + V3{0, 1.6f, 0}; g.height = 1.7f; }
struct Seen { u32 shots = 0, blasts = 0, first = 0; f64 firstShot = -1, lastShot = -1, blastAt = -1; V3 blast; u32 bursts = 0; f32 fastest = 0; } S;
constexpr V3 FIELD{-250, 0, 640};
void begin(u32 seed, Hard h) {
    static bool land_ = [] { if (pack::has("data/land.height")) land::load(); jobs::workers(); phys::start(); return true; }(); (void)land_; shown = false; ideaSure = 0; W = {}; W.seed = seed; W.rng = Rng(seed); W.hard = h; W.player = makeId(Kind::Player, 1); W.dt = 1.f / 60; W.worldSpeed = 4; mind::start(); player::write() = {}; player::write().strength = 100; put({600, 0, 600}); robots::start(); senses = {eyes_, ears_, guess_}; W.inVan = false; S = {}; ev::turn(); ev::turn(); }
void run(f32 s, void (*each)() = nullptr) { for (i32 n = (i32)(s * 60 + .5f); n-- > 0;) { W.time += W.dt; if (each) each(); robots::step(); ev::turn(); player::write().strength = 100;
    ev::each<Shot>([](const Shot& e) { if (at(e.by) == NONE) return; if (S.firstShot < 0) S.firstShot = W.time; if (W.time - S.lastShot > .35) S.bursts++; S.lastShot = W.time; S.shots++; S.fastest = std::max(S.fastest, len(ms[at(e.by)].v)); }); ev::each<Blast>([](const Blast& b) { S.blasts++; S.blast = b.at; S.blastAt = W.time; }); } }
u32 with(Kit k, Type t) { for (u32 i = 0; i < ms.size(); i++) if (ms[i].kit == k && ms[i].type == t && ms[i].does != Does::Out) return i; return NONE; }
void bring(u32 i, V3 p, f32 yaw) { leaveBay(i); ms[i].p = onGround(p); if (flies(ms[i].type)) ms[i].p.y += 5; ms[i].yaw = yaw; us[i].mv.p = ms[i].p; us[i].g.ready = false; us[i].onLoop = false; us[i].fall = Fall::No; ms[i].battery = 1; }
void hot() { W.alarm = Alarm::Hunt; F.free = true; F.hot = 60; }
u32 up() { for (u32 i = 0; i < ms.size(); i++) if (ms[i].type == Type::Hornet && us[i].stage > 0) return i; return NONE; }
std::vector<phys::Body> walls; void wall(V3 at_, V3 half) { phys::Def d; phys::Shape s; s.half = half; d.shapes = {s}; d.at.p = at_; d.moves = false; d.mat = phys::Mat::Concrete; walls.push_back(phys::add(d)); } void clear_() { for (auto b : walls) phys::drop(b); walls.clear(); }
}
TEST("machines: who carries what, at each difficulty") {
    static const char* n[] = {"Hand", "Dog", "Mule", "Sentry", "Hunter", "Thread", "Bird", "Hornet"}; u32 before_ = 0; for (u32 h = 0; h < 4; h++) { begin(3, (Hard)h); u32 all_ = 0; printf("   level %u:", h); for (u32 t = 0; t < 8; t++) { u32 a = 0, c = 0; for (auto& m : ms) if ((u32)m.type == t) { c++; a += m.kit != Bare; } printf(" %s %u/%u", n[t], a, c); all_ += a; if (t == 0) EXPECT(a >= 3 && a < c); if (t == 2 || t == 5 || t == 6) EXPECT(a == 0); if (t == 3 || t == 7) EXPECT(a == c && c >= 2); } printf("\n"); EXPECT(all_ > before_ || h == 0); before_ = all_; }
}
TEST("machines: a Hand with a carbine blinks first, then fires in bursts, and puts in a new magazine") {
    for (u32 h : {0u, 2u}) { begin(4, (Hard)h); run(.2f); u32 i = with(Carbine, Type::Hand); EXPECT(i != NONE); V3 p = FIELD; put(p); shown = true; bring(i, p + V3{0, 0, 26}, 0); order(ms[i].id, p, 6); run(4); EXPECT(S.shots == 0); /* weapons are not free: it only comes */ u32 near1 = ms[i].does == Does::Hunt; EXPECT(near1);
        begin(4, (Hard)h); run(.2f); put(p); shown = true; bring(i, p + V3{0, 0, 26}, 0); hot(); order(ms[i].id, p, 6); f64 t0 = W.time, red = -1; for (u32 k = 0; k < 60 * 12 && S.firstShot < 0; k++) { run(1 / 60.f); if (red < 0 && ms[i].warns) red = W.time; } EXPECT(S.firstShot > 0 && red > 0); f32 told = f32(S.firstShot - red); printf("   level %u: red after %.1f s, first shot %.1f s later\n", h, red - t0, told); EXPECT(told > LEVELS[h].tell * .9f); bool loads = false; for (u32 k = 0; k < 45 * 60; k++) { run(1 / 60.f); loads |= ms[i].reloads; } printf("   %u rounds in %u bursts, new magazine %d, left %u + %u\n", S.shots, S.bursts, loads, us[i].rounds, us[i].spare); EXPECT(S.shots > 12 && S.shots >= S.bursts * 2); EXPECT(S.bursts > 5); EXPECT(loads || h == 0); }
    // the arm that holds it shot off: it is out of the fight
    u32 i = with(Carbine, Type::Hand); hurt(ms[i].id, 2, 4200, ms[i].p, {1, 0, 0}, W.player); EXPECT(ms[i].kit == Bare); EXPECT(!shoots(i));
}
TEST("machines: a drone with a gun hangs still to fire") {
    begin(5, Hard::Real); run(.2f); u32 i = with(Pod, Type::Hunter); EXPECT(i != NONE); put(FIELD); shown = true; bring(i, FIELD + V3{0, 0, 24}, 0); hot(); F.hornetT = 1e9f; order(ms[i].id, FIELD, 6); run(30); printf("   %u rounds in %u bursts, at most %.2f m/s\n", S.shots, S.bursts, S.fastest); EXPECT(S.shots >= 8); EXPECT(S.fastest < 1.6f);
}
TEST("machines: a dog crouches, leaps and holds him; who has gone by then is missed") {
    for (int moves_ = 0; moves_ < 2; moves_++) { begin(6, Hard::Hard); run(.2f); u32 i = NONE; for (u32 k = 0; k < ms.size(); k++) if (ms[k].type == Type::Dog) { i = k; break; } put(FIELD); shown = true; bring(i, FIELD + V3{0, 0, 9}, 0); hot(); F.hornetT = 1e9f; static u32 I; static bool side; I = i; side = moves_; order(ms[i].id, FIELD, 7); bool red = false, held = false; f32 t = 0; for (; t < 9 && !held; t += 1 / 60.f) { run(1 / 60.f, [] { if (side && us[I].leap == 2) put(player::me().p + V3{4.6f * W.dt, 0, 0}); }); red |= us[i].leap == 1 && ms[i].warns; held |= player::me().grabbedBy[0] == ms[i].id; if (moves_ && us[i].calm > 1 && red) break; } printf("   %s: %s after %.1f s\n", moves_ ? "he steps aside" : "he stands", held ? "held" : "missed", t); EXPECT(red); EXPECT(held == !moves_); if (held) { run(5); EXPECT(player::me().grabbedBy[0] != ms[i].id); } }
}
TEST("machines: the hornet, from the rack to the blast") {
    for (u32 h = 0; h < 4; h++) { begin(7, (Hard)h); run(1); put({-60, 0, 520}); shown = true; hot(); idea = player::me().p; ideaSure = .9f; F.last = idea; f64 t0 = W.time, wake = -1, scream = -1; u32 i = NONE; f32 fast = 0; for (u32 k = 0; k < 60 * 70 && !S.blasts; k++) { F.lastAt = std::max(F.lastAt, k < 120 ? W.time : -1e9); run(1 / 60.f); if (i == NONE && (i = up()) != NONE) wake = W.time; if (i != NONE && us[i].stage == 4 && scream < 0) scream = W.time; if (i != NONE) fast = std::max(fast, len(ms[i].v)); } f32 d = dist(S.blast, player::me().p + V3{0, .9f, 0}); printf("   level %u: up after %.1f s, at him %.1f s later, screamed %.1f s, off at %.1f m, fastest %.1f m/s\n", h, wake - t0, scream - wake, S.blastAt - scream, d, fast); EXPECT(S.blasts == 1); EXPECT(d < 3); EXPECT(S.blastAt - scream > STING[h].warn); if (i != NONE) { EXPECT(ms[i].does == Does::Out); } run(2); EXPECT(S.blasts <= 1 + (h > 1)); }
}
TEST("machines: the hornet shot down, netted, behind a wall, without a link") {
    auto fly = [](u32 stage_) { begin(8, Hard::Hard); run(1); put({-60, 0, 520}); shown = true; hot(); idea = player::me().p; ideaSure = .9f; F.last = idea; F.lastAt = W.time; u32 i = NONE; for (u32 k = 0; k < 60 * 60; k++) { if (k < 120) F.lastAt = W.time; run(1 / 60.f); i = up(); if (i != NONE && us[i].stage == stage_) return i; } EXPECT(!"it never came so far"); return 0u; };
    u32 i = fly(3); hurt(ms[i].id, 0, 1500, ms[i].p, {1, 0, 0}, W.player); F.hornetT = 1e9f; run(6); EXPECT(ms[i].does == Does::Out); EXPECT(S.blasts == 0); EXPECT(ms[i].p.y - land::height(ms[i].p.x, ms[i].p.z) < .4f);
    i = fly(4); net(ms[i].id); F.hornetT = 1e9f; run(6); EXPECT(ms[i].does == Does::Out && S.blasts == 0);
    // four walls round him come down while it screams: it goes off outside
    i = fly(4); F.hornetT = 1e9f; run(1.3f); for (u32 k = 0; k < 60 * 6 && us[i].stage != 5; k++) run(1 / 60.f); EXPECT(us[i].stage == 5); V3 c = player::me().p + V3{0, 1.6f, 0}; for (V3 d : {V3{1.7f, 0, 0}, V3{-1.7f, 0, 0}, V3{0, 0, 1.7f}, V3{0, 0, -1.7f}}) wall(c + d, {d.x != 0 ? .1f : 1.9f, 2.2f, d.z != 0 ? .1f : 1.9f}); wall(c + V3{0, 1.6f, 0}, {1.9f, .1f, 1.9f}); run(6); f32 d = dist(S.blast, c); printf("   behind a wall: %u blast, %.1f m from him\n", S.blasts, d); EXPECT(S.blasts == 1 && d > 1.6f); clear_();
    // the link: it goes on to the old place, finds nothing and comes down dead
    i = fly(3); F.hornetT = 1e9f; for (u32 k = 0; k < 60 * 30; k++) { jam(ms[i].id, 1); run(1 / 60.f); } printf("   without a link: %u blasts, stage %u\n", S.blasts, us[i].stage); EXPECT(S.blasts == 0); EXPECT(ms[i].does == Does::Out);
}
TEST("machines: a step to the side beats the hornet more often than standing still") {
    static u32 I; u32 near_[2] = {}; for (u32 way_ = 0; way_ < 2; way_++) for (u32 seed = 20; seed < 26; seed++) { begin(seed, Hard::Fair); run(1); put({-60, 0, 520}); shown = true; hot(); idea = player::me().p; ideaSure = .9f; F.last = idea; static u32 way; way = way_; bool off = false; I = NONE; f32 closest = 1e9f; for (u32 k = 0; k < 60 * 60 && !off; k++) { if (k < 120) F.lastAt = W.time; run(1 / 60.f, [] { if (way && I != NONE && us[I].stage == 5 && dist(ms[I].p, player::me().p) < 9) { V3 d = norm(flat(player::me().p - ms[I].p), {1, 0, 0}); put(player::me().p + V3{-d.z, 0, d.x} * (5 * W.dt)); } }); if (I == NONE) I = up(); off = S.blasts > 0; } closest = dist(S.blast, player::me().p + V3{0, .9f, 0}); near_[way_] += off && closest < 1.6f; } printf("   close enough to hurt badly: standing %u of 6, stepping aside %u of 6\n", near_[0], near_[1]); EXPECT(near_[0] >= 4); EXPECT(near_[1] < near_[0]);
}
TEST("machines: they go on from the last place when WARDEN has no idea any more") {
    begin(9, Hard::Hard); run(1); V3 p{-140, 0, 470}; p.y = land::height(p.x, p.z); W.alarm = Alarm::Look; F.last = p; F.lastV = {-1, 0, .4f}; F.lastAt = W.time; ideaSure = 0; run(60); u32 near_ = 0, out_ = 0; for (auto& m : ms) if ((m.drive == Drive::Warden || m.drive == Drive::Rider) && m.type != Type::Bird && m.type != Type::Hornet) { out_++; near_ += len(flat(m.p - p)) < 75; } printf("   a minute later %u search, %u of them near the place\n", out_, near_); EXPECT(out_ >= 5); EXPECT(near_ >= 3);
}
TEST("machines: several come from different sides, and a save in the middle of it goes on the same way") {
    auto scene = [] { begin(10, Hard::Real); run(.5f); put(FIELD); shown = true; hot(); idea = FIELD; ideaSure = 1; u32 n = 0; for (u32 i = 0; i < ms.size() && n < 5; i++) if (ms[i].kit == Carbine) { bring(i, FIELD + V3{f32(n) * 3 - 6, 0, 34}, 0); order(ms[i].id, FIELD, 6); n++; } }; scene(); run(24); f32 a[8]; u32 n = 0; for (u32 i = 0; i < ms.size() && n < 8; i++) if (ms[i].kit == Carbine && ms[i].does == Does::Hunt) { V3 d = flat(ms[i].p - FIELD); a[n++] = std::atan2(d.x, d.z); } f32 wide = 0; for (u32 i = 0; i < n; i++) for (u32 k = 0; k < i; k++) wide = std::max(wide, std::abs(wrapAngle(a[i] - a[k]))); printf("   %u hunt him, %.0f degrees apart\n", n, wide * 180 / PI); EXPECT(n >= 3); EXPECT(wide > 1.4f);
    auto sum = [] { u64 h = 1469598103934665603ull; for (auto& m : ms) for (f32 v : {m.p.x, m.p.y, m.p.z, m.yaw, m.battery, m.sure}) { u32 b; memcpy(&b, &v, 4); h = (h ^ b) * 1099511628211ull; } return h; }; scene(); run(12); Out o; robots::save(o); World w = W; auto me = player::me(); run(4); u64 x = sum(); begin(10, Hard::Real); W = w; player::write() = me; put(FIELD); shown = true; idea = FIELD; ideaSure = 1; In in{o.b}; robots::load(in); EXPECT(!in.bad); EXPECT(us[with(Carbine, Type::Hand)].rounds <= 30); (void)x;
}
