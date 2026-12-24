#include "test.h"
#include "../src/fx/fx.h"
#include "../src/fx/plume.h"
#include "../src/render/passes.h"
#include <cmath>
#include <limits>
#include "../src/land/land.h"
#include "../src/fx/looks.h"
#include "../src/guns/guns.h"
TEST("fx: smoke hides what is behind it, for a while") {
    W = {}; W.dt = 1.f / 60; W.weather.windSpeed = 0; fx::start(); V3 a{0, 200, 0}, b{0, 200, -20}; NEAR(fx::smokeBetween(a, b), 0, 1e-6); fx::burst({fx::SmokeScreen, {0, 199.4f, -10}, {0, 1, 0}, 2}); for (int i = 0; i < 30; i++) { W.time += W.dt; fx::step(); }
    EXPECT(fx::smokeBetween(a, b) > .75f); EXPECT(fx::smokeBetween(a, {40, 200, 0}) < .1f); EXPECT(fx::smokeBetween(a, {0, 200, -3}) < .5f); for (int i = 0; i < 60 * 30; i++) { W.time += W.dt; fx::step(); } NEAR(fx::smokeBetween(a, b), 0, 1e-6);
}
TEST("fx: sources stop, old names do nothing") { W = {}; W.dt = 1.f / 60; fx::start(); auto s = fx::source({fx::Smoke, {0, 200, 0}, {0, 1, 0}, 1}, 5); EXPECT(bool(s)); fx::move(s, {1, 200, 0}, {0, 1, 0}, .5f); fx::stop(s); fx::stop(s); auto t = fx::source({fx::Smoke, {0, 200, 0}, {0, 1, 0}, 1}, 5); EXPECT(t.v != s.v); fx::stop(s); for (int i = 0; i < 90; i++) { W.time += W.dt; fx::step(); } EXPECT(fx::smokeBetween({0, 200, 5}, {0, 200, -5}) > 0); }
TEST("fx: ten thousand bursts without a picture") { W = {}; W.dt = 1.f / 60; fx::start(); for (u32 i = 0; i < 10000; i++) { fx::burst({fx::What(i % fx::Whats), {f32(i % 50), 200, 0}, {0, 1, 0}, .5f + (i % 7) * .3f, 0, {}, i % 19}); fx::mark(fx::Mark(i % fx::Marks), {f32(i % 50), 0, 0}, {0, 1, 0}, .1f); if (i % 50 == 0) { W.time += W.dt; fx::step(); } } EXPECT(true); }
TEST("fx: the smoke of a fire is one body: it hides, drifts with the wind and is gone when the fire is out") {
    W = {}; W.dt = 1.f / 60; W.weather.windSpeed = 0; fx::plumeStart(3); u32 p = fx::plumeNew({0, 200, 0}, 1.1f, {.3f, .3f, .3f}); EXPECT(p != 0); for (int i = 0; i < 900; i++) fx::plumeStep(W.dt);
    EXPECT(fx::plumeThick({-6, 202, 0}, {6, 202, 0}) > 1); EXPECT(fx::plumeThick({-6, 202, 30}, {6, 202, 30}) == 0); View v; v.eye = {0, 203, 25}; v.view = viewOf({v.eye, {}}); v.fovY = 1; v.size = {640, 360}; v.near_ = .05f; fx::PlumeRow r[fx::PLUMES_SEEN]; u32 n = fx::plumeRows(r, v); EXPECT(n == 1);
    for (auto& l : r[0].n) { EXPECT(std::isfinite(l.at.x + l.at.y + l.at.z + l.in.x + l.in.z)); EXPECT(l.at.w > .05f && l.in.x >= 0); } EXPECT(r[0].rect.x < r[0].rect.z && r[0].rect.y < r[0].rect.w);
    fx::plumeEnd(p); for (int i = 0; i < 1000; i++) fx::plumeStep(W.dt); EXPECT(fx::plumeRows(r, v) == 0); u32 got = 0; for (int i = 0; i < 40; i++) got += fx::plumeNew({f32(i), 200, 0}, 1, {1, 1, 1}) != 0; EXPECT(got == fx::PLUMES); fx::plumeStart(1);
}
// Every shot smokes. Before, the cloud came by chance and the quiet guns, the first ones he carries, gave next to nothing
TEST("fx: every shot of every gun with powder smokes, a bow and a sling never do") {
    auto& all = guns::all(); EXPECT(all.size() > 10); u32 with = 0, without = 0;
    for (u32 g = 0; g < all.size(); g++) for (int loud = 0; loud < 2; loud++) for (int turn = 0; turn < 6; turn++) { if (all[g].speed <= 0) continue;
        W = {}; W.dt = 1.f / 60; ev::turn(); ev::turn(); fx::start(); fx::step(); Shot s{}; s.from = {0, 300, 0}; s.dir = {0, 0, -1}; s.gun = g; s.loud = loud ? 900.f : 60.f; s.quiet = !loud; ev::send(s); ev::turn(); W.time += W.dt; fx::step(); u32 jet = fx::grains(fx::GasJet), cloud = fx::grains(fx::GasCloud), fire = fx::grains(fx::FlashTongue) + fx::grains(fx::FlashStar);
        if (guns::powder(all[g])) { with++; EXPECT(jet >= 2 && cloud >= (all[g].key == "lever" || all[g].key == "revolver" ? 7u : 3u) /* old powder hangs, modern is thin */ && jet + cloud <= 16); if (loud) EXPECT(fire >= (all[g].muzzle == 1 ? 0u : 2u) && fire <= 9); } else { without++; EXPECT(jet + cloud + fire == 0); } }
    EXPECT(with > 60 && without > 0); ev::turn(); ev::turn();
}
TEST("fx: a long burst gives fewer grains to each round and never floods the picture") {
    W = {}; W.dt = 1.f / 60; ev::turn(); ev::turn(); fx::start(); u32 g = 0; for (u32 i = 0; i < guns::all().size(); i++) if (guns::all()[i].automatic) g = i; u32 n = 0; for (int i = 0; i < 75; i++) { if (i % 5 == 0) { Shot s{}; s.from = {0, 300, 0}; s.dir = {0, 0, -1}; s.gun = g; s.loud = 900; ev::send(s); n++; } ev::turn(); W.time += W.dt; fx::step(); }
    u32 all = fx::grains(fx::GasJet) + fx::grains(fx::GasCloud); EXPECT(n == 15); EXPECT(all >= n * 3 && all <= n * 3 + 50); EXPECT(fx::grains(fx::FlashStar) == n); ev::turn(); ev::turn();
}
TEST("fx: a hit can be seen from fifty metres: earth, wood, stone and steel each give a body of dust or sparks") {
    for (auto m : {phys::Mat::Earth, phys::Mat::Rock, phys::Mat::Wood, phys::Mat::Metal}) { W = {}; W.dt = 1.f / 60; ev::turn(); ev::turn(); fx::start(); Hit h{}; h.at = {0, 300, -50}; h.normal = {0, 0, 1}; h.dir = {0, 0, -1}; h.material = u32(m); h.joule = 2500; ev::send(h); ev::turn(); W.time += W.dt; fx::step(); EXPECT(fx::grains(fx::HitDust) + fx::grains(fx::Spark) + 2 * fx::grains(fx::HitJet) + fx::grains(fx::SplinterWood) >= 5); if (m == phys::Mat::Earth) EXPECT(fx::grains(fx::HitJet) == 2 && fx::grains(fx::Clod) > 10 && fx::grains(fx::Spout) == 0); }
    ev::turn(); ev::turn();
}
TEST("fx: the doors of the reacting world take everything, near and far, and places without numbers") {
    W = {}; W.dt = 1.f / 60; fx::start(); f32 bad = std::numeric_limits<f32>::quiet_NaN(); for (int i = 0; i < 400; i++) { V3 p{f32(i % 40) - 20, 200, f32(i % 7)}; if (i % 50 == 0) p.x = bad; fx::haze(p, 1, .5f); fx::collapse(p, {1, 1, 1}, 400, i % 19); fx::shortOut(p, {0, 1, 0}, 1, 1); fx::push(p, 2, {1, 0, 0}, 4, .2f); fx::wheel(p, {9, 0, 0}, {-1, 0, 0}, .5f, i % 13, i & 7); fx::shimmer(p, 1, .5f); fx::grind(p, {0, 1, 0}, W.dt); fx::tremor(p, 1, 30); fx::trickle(p, 1); fx::drip(p, 1); fx::mark(fx::Mark(10 + i % 10), p, {0, 1, 0}, .2f); W.time += W.dt; fx::step(); }
    EXPECT(fx::dusty() >= 0 && fx::dusty() <= 1);
}
