// The layer of shrubs: is it there where the player passes, does it hide, does it give way, does it stay out of roads and doors, and what does it cost to draw
#include "test.h"
#include "../src/core/pack.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest_small.h"
#include "../src/forest/wood.h"
#include "../src/land/land.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
namespace {
bool ready() { static bool ok = [] { if (auto* d = getenv("LF_DATA")) pack::open(d); if (!pack::has("data/forest-place.bin") || !pack::has("data/land.height")) return false; land::load(); forest::load(); farm::load(); forest::start(); return true; }(); return ok && forest::brushes() > 0; }
u32 within(V3 c, f32 r, f32 least) { u32 n = 0; for (u32 i = 0; i < forest::brushes(); i++) { V3 p; f32 R, H; bool on; if (forest::brushAt(i, p, R, H, on) && on && H > least && std::hypot(p.x - c.x, p.z - c.z) < r) n++; } return n; }
}
TEST("forest: shrubs stand where the evening begins, along the road, and not on it") {
    if (!ready()) return; for (V3 q : {V3{-474, 0, 357}, V3{195, 0, 270}}) { u32 n = within(q, 60, .5f); printf("     %u within 60 m of the van at %.0f, %.0f\n", n, q.x, q.z); EXPECT(n > 90); EXPECT(within(q, 6, 0) == 0); } u32 van = within({20, 0, -315}, 60, .5f), all = 0, onRoad = 0, byRoad = 0; for (u32 i = 0; i < forest::brushes(); i++) { V3 p; f32 R, H; bool on; if (!forest::brushAt(i, p, R, H, on) || !on) continue; all++; f32 d = land::roadDist(p.x, p.z); onRoad += d < 4; byRoad += d < 14; EXPECT(std::abs(p.y - land::height(p.x, p.z)) < .2f); }
    printf("     %u shrubs, %u within 60 m of the van, %u by the road\n", all, van, byRoad); EXPECT(van > 90); EXPECT(byRoad > 600); EXPECT(onRoad == 0); EXPECT(all < forest::MOST_BRUSH);
    for (auto& d : farm::doors()) EXPECT(within(d.at, 1.5f, 0) == 0); for (auto& r : farm::rounds()) for (auto& q : r.at) EXPECT(within(q, .7f, 0) == 0);
}
TEST("forest: who crouches behind a shrub is hidden, and it hides no more when it is broken") {
    if (!ready()) return; u32 tried = 0, hidden = 0, deep = 0, thick = 0, thickHid = 0; for (u32 i = 0; i < forest::brushes() && tried < 300; i += 97) { V3 p; f32 R, H; bool on; if (!forest::brushAt(i, p, R, H, on) || !on || H < 1.1f || R < .8f) continue; tried++; V3 man = p + V3{0, .55f, 0}, eye{p.x + 14, 0, p.z}; eye.y = std::max(p.y + 1.62f, land::height(eye.x, eye.z) + 1.62f); f32 hid = forest::cover(eye, man); u32 k = ((forest::wood().plants[forest::wood().firstBrush + i].b >> 16) & 255) - forest::FIRST_BRUSH; bool dense = k == forest::BlueTall || k == forest::BlueLow || k == forest::Juniper || k == forest::HobbleWide || k == forest::BeechClump || k == forest::HemlockBush || k == forest::SpruceBush || k == forest::OakScrub; hidden += hid > .45f; thick += dense; thickHid += dense && hid > .60f; deep += forest::bush(p) > .5f; }
    printf("     %u of %u hide half or more of a man who crouches in them, of %u thick ones %u hide him well; %u rustle\n", hidden, tried, thick, thickHid, deep); EXPECT(hidden > tried * 7 / 10); EXPECT(thick > 60 && thickHid > thick * 8 / 10); EXPECT(deep > tried * 9 / 10);
    for (u32 i = 0; i < forest::brushes(); i++) { V3 p; f32 R, H; bool on; if (!forest::brushAt(i, p, R, H, on) || !on || H < 1.4f || within(p, 5, 0) > 1) continue; f32 was = forest::bush(p); forest::press(p, 1, 1, {1, 0, 0}); W.dt = 1.f / 60; for (int k = 0; k < 90; k++) forest::brushStep(); EXPECT(forest::brushAt(i, p, R, H, on) && !on); EXPECT(forest::bush(p) < was * .8f); break; }
    { u32 fell = 0, met = 0, side = 0; for (u32 t = 500; t < forest::brushes() && met < 30; t += 3001) { V3 c; f32 R0, H0; bool on; if (!forest::brushAt(t, c, R0, H0, on) || !on) continue; met++; forest::start(); forest::press(c + V3{5, 0, 0}, 8, .8f, {16, 0, 0}); /* a trunk of 16 m whose middle lies 5 m beside this shrub */ forest::brushAt(t, c, R0, H0, on); fell += (forest::wood().plants[forest::wood().firstBrush + t].b & 255) != 0;
        for (u32 i = 0; i < forest::brushes(); i++) { V3 p; f32 R, H; if ((forest::wood().plants[forest::wood().firstBrush + i].b & 255) == 0) continue; forest::brushAt(i, p, R, H, on); side += std::abs(p.z - c.z) > .75f + .5f * R || std::abs(p.x - c.x - 5) > 9 + R; } }
      printf("     a trunk that comes down on a shrub breaks it: %u of %u; %u broken beside it\n", fell, met, side); EXPECT(met >= 20 && fell == met); EXPECT(side == 0); }
    forest::start(); u32 broken = 0; for (u32 i = 0; i < forest::brushes(); i++) broken += (forest::wood().plants[forest::wood().firstBrush + i].b & 255) != 0; EXPECT(broken == 0);
}
TEST("forest: shrubs keep within their budget of triangles") {
    if (!ready()) return; std::vector<forest::Kind> K; std::vector<u8> v; std::vector<u32> ix; forest::brushShapes(K, v, ix); for (u32 k = forest::FIRST_BRUSH; k < K.size(); k++) { auto& q = K[k]; printf("     kind %2u: H %.2f R %.2f, triangles %u+%u  %u+%u  %u+%u\n", k - forest::FIRST_BRUSH, q.H, q.R, q.lod[0][1] / 3, q.lod[0][3] / 3, q.lod[1][1] / 3, q.lod[1][3] / 3, q.lod[2][1] / 3, q.lod[2][3] / 3); EXPECT((q.lod[0][1] + q.lod[0][3]) / 3 < 3600); EXPECT((q.lod[2][1] + q.lod[2][3]) / 3 < 260); }
    struct { const char* name; V3 p; } at[] = {{"van", {20, 0, -315}}, {"road", {60, 0, -250}}, {"edge", {-128, 0, 330}}, {"beech wood", {-300, 0, 0}}, {"meadow", {-128, 0, 352}}, {"yard", {-58, 0, 388}}};
    for (auto& a : at) { u32 most = 0, most0 = 0, things = 0; for (int s = 0; s < 8; s++) { f32 yaw = f32(s) * TAU / 8; u32 t = 0, t0 = 0, n = 0; for (u32 i = 0; i < forest::brushes(); i++) { V3 p; f32 R, H; bool on; forest::brushAt(i, p, R, H, on); f32 dx = p.x - a.p.x, dz = p.z - a.p.z, d = std::hypot(dx, dz); if (d > 220 || (d > 3 && std::abs(wrapAngle(std::atan2(dx, dz) - yaw)) > .80f)) continue; u32 k = (forest::wood().plants[forest::wood().firstBrush + i].b >> 16) & 255, l = d < 9 + 2.5f * H ? 0 : d < 24 + 7 * H ? 1 : d < std::min(175.f, 80 + 42 * H) * 1.25f ? 2 : 3; if (l == 3) continue; u32 q = (K[k].lod[l][1] + K[k].lod[l][3]) / 3; t += q; if (!l) t0 += q; n++; } if (t > most) most = t, most0 = t0, things = n; } printf("     %-10s most in a view of 92 degrees: %u shrubs, %u triangles, %u of them near\n", a.name, things, most, most0); EXPECT(most < 900000); }
}
TEST("forest: the bark of no stem is its own mirror image, and stems carry dead boughs") {
    if (!ready()) return; auto b = pack::get("data/forest-mesh.bin"); EXPECT(b.bytes.size() > 16); u32 h[4]; memcpy(h, b.bytes.data(), 16); std::vector<forest::Kind> K(h[1]); memcpy((void*)K.data(), b.bytes.data() + 16, h[1] * sizeof(forest::Kind)); auto s = b.bytes.subspan(16 + h[1] * sizeof(forest::Kind)); std::vector<u8> v(s.begin(), s.begin() + h[2] * 20); std::vector<u32> ix(h[3]); memcpy(ix.data(), s.data() + h[2] * 20, h[3] * 4);
    u32 n = forest::unfold(K, v, ix); EXPECT(n > 20); EXPECT(forest::unfold(K, v, ix) == 0);   // the second time nothing is left to mend
    std::vector<u32> had; for (u32 k = 0; k < 27; k++) had.push_back(K[k].lod[0][1]); forest::deadBoughs(K, v, ix); u32 with = 0; for (u32 k = 0; k < 27; k++) { u32 more = (K[k].lod[0][1] - had[k]) / 3; with += more > 60; EXPECT(more < 1200); } printf("     bark mended on %u, dead boughs on %u of 27 kinds\n", n, with); EXPECT(with >= 18); for (u32 i : ix) if (i >= v.size() / 20) { EXPECT(false); break; }
}
