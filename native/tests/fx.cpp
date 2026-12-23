#include "test.h"
#include "../src/fx/fx.h"
#include "../src/land/land.h"
TEST("fx: smoke hides what is behind it, for a while") {
    W = {}; W.dt = 1.f / 60; W.weather.windSpeed = 0; fx::start(); V3 a{0, 200, 0}, b{0, 200, -20}; NEAR(fx::smokeBetween(a, b), 0, 1e-6); fx::burst({fx::SmokeScreen, {0, 199.4f, -10}, {0, 1, 0}, 2}); for (int i = 0; i < 30; i++) { W.time += W.dt; fx::step(); }
    EXPECT(fx::smokeBetween(a, b) > .75f); EXPECT(fx::smokeBetween(a, {40, 200, 0}) < .1f); EXPECT(fx::smokeBetween(a, {0, 200, -3}) < .5f); for (int i = 0; i < 60 * 30; i++) { W.time += W.dt; fx::step(); } NEAR(fx::smokeBetween(a, b), 0, 1e-6);
}
TEST("fx: sources stop, old names do nothing") { W = {}; W.dt = 1.f / 60; fx::start(); auto s = fx::source({fx::Smoke, {0, 200, 0}, {0, 1, 0}, 1}, 5); EXPECT(bool(s)); fx::move(s, {1, 200, 0}, {0, 1, 0}, .5f); fx::stop(s); fx::stop(s); auto t = fx::source({fx::Smoke, {0, 200, 0}, {0, 1, 0}, 1}, 5); EXPECT(t.v != s.v); fx::stop(s); for (int i = 0; i < 90; i++) { W.time += W.dt; fx::step(); } EXPECT(fx::smokeBetween({0, 200, 5}, {0, 200, -5}) > 0); }
TEST("fx: ten thousand bursts without a picture") { W = {}; W.dt = 1.f / 60; fx::start(); for (u32 i = 0; i < 10000; i++) { fx::burst({fx::What(i % fx::Whats), {f32(i % 50), 200, 0}, {0, 1, 0}, .5f + (i % 7) * .3f, 0, {}, i % 19}); fx::mark(fx::Mark(i % fx::Marks), {f32(i % 50), 0, 0}, {0, 1, 0}, .1f); if (i % 50 == 0) { W.time += W.dt; fx::step(); } } EXPECT(true); }
