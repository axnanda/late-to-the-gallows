#include "test.h"
#include "../src/forest/forest.h"
#include <cmath>
TEST("forest: trodden grass lies away from you and stands up again") {
    f64 was = W.time; W.time = 100; V3 p{-812.3f, 0, 611.7f}; EXPECT(forest::trod(p.x, p.z).much == 0);
    forest::press(p, .4f, .55f, {1, 0, 0}); EXPECT(forest::trod(p.x, p.z).much < .05f) /* it goes down in a fifth of a second */; W.time += .3; auto a = forest::trod(p.x, p.z); EXPECT(a.much > .4f && a.x > .3f && std::abs(a.z) < .05f); EXPECT(forest::trod(p.x + 3, p.z).much == 0);
    forest::press(p, .4f, .55f, {1, 0, 0}); W.time += .3; EXPECT(forest::trod(p.x, p.z).much > a.much);                       // walked twice: flatter
    W.time = 100 + 100; f32 mid = forest::trod(p.x, p.z).much; EXPECT(mid > .05f); W.time = 100 + 500; EXPECT(forest::trod(p.x, p.z).much == 0);
    forest::press(p, 5, 1); W.time += .3; auto e = forest::trod(p.x + 2, p.z), w = forest::trod(p.x - 2, p.z); EXPECT(e.x > .5f && w.x < -.5f);                    // a blast: outward
    EXPECT(forest::trod(p.x + 102.4f, p.z).much == 0);                                                         // the square wraps around, the place does not
    W.time = was;
}
#include "../src/core/pack.h"
#include "../src/core/clock.h"
#include "../src/forest/forest_small.h"
#include "../src/land/land.h"
#include <algorithm>
#include <cstdlib>
#include <ctime>
#include <cstring>
TEST("forest: what lies at your feet stays within its budget") {
    if (auto* d = getenv("LF_DATA")) pack::open(d); auto m = pack::find("data/forest-mesh.bin"); if (!m || !pack::has("data/forest-place.bin")) return; land::load(); forest::load(); forest::start();
    u32 h[4]; memcpy(h, m.bytes.data(), 16); std::vector<forest::Kind> kinds(h[1]); memcpy((void*)kinds.data(), m.bytes.data() + 16, h[1] * sizeof(forest::Kind)); auto v = m.bytes.subspan(16 + h[1] * sizeof(forest::Kind)); std::vector<u8> vb(v.begin(), v.begin() + h[2] * 20); std::vector<u32> ix(h[3]); memcpy(ix.data(), v.data() + h[2] * 20, h[3] * 4); size_t had = vb.size(), hadIx = ix.size();
    f64 t = clk::now(); forest::grown(kinds, vb, ix); printf("     grown in %.1f ms: %zu KB of corners, %zu triangles\n", (clk::now() - t) * 1e3, (vb.size() - had) / 1024, (ix.size() - hadIx) / 3); for (size_t i = hadIx; i < ix.size(); i++) EXPECT(ix[i] < vb.size() / 20);
    for (u32 k = forest::FIRST_GROWN; k < forest::FIRST_GROWN + forest::GROWN; k++) for (auto& q : kinds[k].lod) EXPECT(q[0] + q[1] <= ix.size() && q[2] + q[3] <= ix.size() && q[1] + q[3] > 0);
    struct { const char* name; V3 p; } at[] = {{"meadow", {-128, 0, 352}}, {"beech wood", {-300, 0, 0}}, {"oak wood", {-120, 0, 40}}, {"edge", {-150, 0, 330}}, {"road", {16, 0, -316}}, {"yard", {-58, 0, 388}}};
    for (auto& a : at) for (f32 far_ : {1.f, 1.25f}) { a.p.y = land::height(a.p.x, a.p.z) + 1.65f; u32 n[forest::SMALL * 2]; f64 cold = 1e9, ms = 1e9; for (int k = 0; k < 4; k++) { W.time += 60; std::clock_t c0 = std::clock(); forest::countSmall(a.p, 1, far_, n); std::clock_t c1 = std::clock(); forest::countSmall(a.p, 1, far_, n); std::clock_t c2 = std::clock(); cold = std::min(cold, (c1 - c0) * 1e3 / CLOCKS_PER_SEC); ms = std::min(ms, (c2 - c1) * 1e3 / CLOCKS_PER_SEC); } u32 things = 0, solid = 0, cut = 0; for (u32 b = 0; b < forest::SMALL * 2; b++) { auto* q = kinds[58 + b / 2].lod[b & 1]; things += n[b]; solid += n[b] * (q[1] / 3); cut += n[b] * (q[3] / 3); }
        f32 share = 95.f / 360; printf("     %-10s reach %.2f: %6u things, %7u triangles solid + %7u cut out in a view of 95 degrees; the whole circle on one core: %.1f ms, the first time %.1f\n", a.name, far_, u32(things * share), u32(solid * share), u32(cut * share), ms, cold); EXPECT((solid + cut) * share < 1500000); EXPECT(things * share < 60000); }
}
TEST("land: rings on a puddle live two seconds, and only in the wet") {
    f64 was = W.time; f32 wet = W.weather.wetness; W.time = 5000; V4 o[8]; auto n = [&] { u32 k = 0; land::ringsFor(o); for (auto& q : o) k += q.w > 0; return k; };
    W.weather.wetness = .1f; land::ring({1, 0, 2}, 1); EXPECT(n() == 0); W.weather.wetness = .9f; land::ring({1, 0, 2}, 1); land::ring({1.05f, 0, 2}, 1); EXPECT(n() == 1); for (int i = 0; i < 20; i++) land::ring({f32(i), 0, 9}, 1); EXPECT(n() == 8);
    W.time += 2; EXPECT(n() == 0); W.time = was; W.weather.wetness = wet;
}
