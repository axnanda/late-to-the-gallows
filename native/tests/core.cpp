#include "test.h"
#include "../src/core/jobs.h"
#include "../src/core/math.h"
#include "../src/core/nearest.h"
#include "../src/core/rng.h"
#include <algorithm>
#include <vector>
TEST("core: a loop in pieces does everything once") { std::vector<std::atomic<u32>> n(100003); for (int k = 0; k < 20; k++) jobs::each(100003, 64, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) n[i]++; }); bool ok = true; for (auto& x : n) ok &= x == 20; EXPECT(ok); }
TEST("core: groups inside groups finish") { std::atomic<u32> n{0}; jobs::Group g; for (int i = 0; i < 50; i++) g.run([&] { jobs::Group h; for (int k = 0; k < 20; k++) h.run([&] { n++; }); h.wait(); }); g.wait(); EXPECT(n == 1000); }
TEST("core: turning and matrices agree") { Rng r(1); for (int i = 0; i < 200; i++) { Pose p{{r.range(-9, 9), r.range(-9, 9), r.range(-9, 9)}, norm(Quat{r.gauss(), r.gauss(), r.gauss(), r.gauss()})}; V3 v{r.range(-3, 3), r.range(-3, 3), r.range(-3, 3)}, a = p * v, b = point(toM4(p), v), c = inverse(p) * a; NEAR(dist(a, b), 0, 1e-4); NEAR(dist(c, v), 0, 1e-4); M4 m = toM4(p, {2, 3, .5f}), one = m * inverse(m); NEAR(one.c[0].x + one.c[1].y + one.c[2].z + one.c[3].w, 4, 1e-3); } }
TEST("core: depth is reversed") { M4 p = perspective(1, 1.5f, .1f); auto z = [&](f32 d) { V4 c = p * V4{0, 0, -d, 1}; return c.z / c.w; }; NEAR(z(.1f), 1, 1e-5); NEAR(z(1000), 0, 1e-3); Frustum f = frustumOf(p); EXPECT(f.sees({{0, 0, -5}, .1f})); EXPECT(!f.sees({{0, 0, 5}, .1f})); EXPECT(f.sees({{0, 0, -90000}, 1})); EXPECT(!f.sees({{90, 0, -5}, 1})); Frustum o = frustumOf(ortho(10, 10, 1, 50)); EXPECT(o.sees({{9, 0, -20}, .1f})); EXPECT(!o.sees({{0, 0, -60}, 1})); EXPECT(!o.sees({{0, 0, 3}, 1})); }
TEST("core: half numbers") { for (f32 x : {0.f, 1.f, -2.5f, 65504.f, 6e-5f, .333f}) NEAR(fromHalf(toHalf(x)), x, std::abs(x) * .001f + 1e-7f); }
TEST("core: the nearest few of many, also when there are exactly as many as places") { Rng r(5); for (u32 many = 0; many < 40; many++) { Nearest<u32, 10> q; std::vector<std::pair<f32, u32>> all; for (u32 i = 0; i < many; i++) { f32 d = r.range(0, 100); q.add(d, i); all.push_back({d, i}); } std::sort(all.begin(), all.end()); EXPECT(q.n == std::min(many, 10u)); for (u32 i = 0; i < q.n; i++) EXPECT(q.at[i].v == all[i].second); } }
