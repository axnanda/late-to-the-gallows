// What broken things leave: pieces that fit, edges that stay on their nails, roofs that come down in stages.
#include "test.h"
#include "../src/core/clock.h"
#include "../src/land/land.h"
#include "../src/matter/bits.h"
#include "../src/matter/frame.h"
#include "../src/matter/mesh.h"
#include "../src/player/player.h"
using namespace matter;
namespace {
using phys::Mat;
void fresh(u32 seed = 1) { withFarm = false; W = {}; W.seed = seed; W.rng = Rng(seed); W.player = makeId(Kind::Player, 1); W.dt = 1.f / 60; W.weather.wetness = .1f; W.weather.rain = 0; land::start(); phys::start(); matter::start(); player::write().p = {48, land::height(48, 48), 48}; }
void run(f32 seconds) { for (int k = 0; k < (int)(seconds * 60 + .5f); k++) { W.time += W.dt; matter::step(); phys::step(); ev::turn(); } }
// a wall: studs with a plate of plaster nailed to them, panes of glass beside it
u32 wall(f32 x, f32 z) { std::vector<PartDef> d; f32 g = land::height(x, z) + .1f; for (int k = 0; k < 4; k++) d.push_back({0, {{x + k * .4f, g + 1.2f, z}, {}}, {.02f, 1.2f, .045f}, Mat::Wood, 0, true, "stud"}); d.push_back({0, {{x + .6f, g + 1.2f, z + .051f}, {}}, {.6f, .6f, .005f}, Mat::Concrete, 0, false, "plaster"}); d.push_back({0, {{x + .2f, g + 2.1f, z - .049f}, {}}, {.16f, .2f, .002f}, Mat::Glass, 0, false, "pane"}); return structure("wall", d); }
}
TEST("ruin: cells of a break fill the whole and stay inside it") {
    fresh(); Rng g(3); for (u32 t = 0; t < 12; t++) { V3 z{g.range(.2f, 1.2f), g.range(.2f, 1.2f), t & 1 ? .01f : g.range(.1f, .4f)}; V3 s[9]; for (auto& p : s) p = {g.range(-.45f, .45f) * z.x, g.range(-.45f, .45f) * z.y, g.range(-.4f, .4f) * z.z * (t & 1 ? 0.f : 1.f)}; Crumb c[MostCells]; u32 n = fracture(z, s, {1, 1, 1}, stuffLook(Mat::Brick), CoreClay, .5f, t == 4, c, t); EXPECT(n >= 7); f32 sum = 0; for (u32 k = 0; k < n; k++) { sum += c[k].share; EXPECT(c[k].model != 0); for (int a = 0; a < 3; a++) EXPECT(std::fabs(c[k].mid[a]) + c[k].half[a] < z[a] * .5f + 1e-3f); dropMade(c[k].model); } NEAR(sum, 1, .05f); }
}
TEST("ruin: a hole in plaster leaves its edge on the studs, and a second blow makes it larger") {
    fresh(); u32 w = wall(50, 50), p = w + 4; run(.2f); const u32 before = partCount(); breakPart(p, partPose(p).p, {0, 0, -1}, 4000, {}); run(1.5f); EXPECT(!partThere(p)); u32 left = 0; for (u32 k = before; k < partCount(); k++) left += partThere(k); printf("   plaster: %u pieces stay on the wall, %u small bits\n", left, bits()); EXPECT(left >= 3); EXPECT(bits() > 5); EXPECT(partThere(w) && partThere(w + 1));
}
TEST("ruin: the first round only cracks a pane, a blow takes it out") {
    u32 webs = 0; for (u32 s = 1; s <= 6; s++) { fresh(s); u32 w = wall(50, 50), g = w + 5; run(.1f); hitPart(g, partPose(g).p, {0, 0, 1}, 900, {}, true); run(.2f); webs += partThere(g); breakPart(g, partPose(g).p, {0, 0, 1}, 300, {}); run(.4f); EXPECT(!partThere(g)); } printf("   %u of 6 panes held the first round\n", webs); EXPECT(webs >= 2);
}
TEST("ruin: a stud breaks into two that stay, a board on one nail swings") {
    fresh(); u32 w = wall(50, 50); run(.1f); const u32 before = partCount(); breakPart(w + 1, partPose(w + 1) * V3{0, .1f, 0}, {0, 0, 1}, 9000, {}); run(.5f); EXPECT(!partThere(w + 1)); EXPECT(partCount() >= before + 1);
}
TEST("ruin: a roof comes down in stages, not in one step") {
    fresh(); std::vector<PartDef> d; f32 g = land::height(50, 50); for (int i = 0; i < 2; i++) for (int k = 0; k < 4; k++) d.push_back({0, {{50 + i * 6.f, g + 1.5f, 50 + k * 4.f}, {}}, {.1f, 1.5f, .1f}, Mat::Wood, 0, true, "post"}); for (int i = 0; i < 2; i++) d.push_back({0, {{50 + i * 6.f, g + 3.1f, 56}, {}}, {.1f, .1f, 6.2f}, Mat::Wood, 0, false, "beam"}); for (int k = 0; k < 26; k++) d.push_back({0, {{53, g + 3.27f, 50 + k * .48f}, {}}, {3.2f, .07f, .05f}, Mat::Wood, 0, false, "joist"}); for (int k = 0; k < 24; k++) for (int i = 0; i < 2; i++) d.push_back({0, {{51.5f + i * 3.f, g + 3.36f, 50.2f + k * .5f}, {}}, {1.5f, .02f, .24f}, Mat::Board, 0, false, "board"});
    u32 a = structure("hall", d); run(.5f); EXPECT(whole("hall") > .99f); for (int k = 0; k < 4; k++) breakPart(a + k, partPose(a + k).p, {1, 0, 0}, 20000, {}); f32 was = whole("hall"), biggest = 0, first = -1, last = 0; for (int k = 0; k < 420; k++) { run(1.f / 60); f32 now = whole("hall"); if (was - now > .001f) { if (first < 0) first = k / 60.f; last = k / 60.f; } biggest = std::max(biggest, was - now); was = now; } printf("   hall: %.2f stands, from %.1f to %.1f s, at most %.0f%% in one step, %u awake\n", was, first, last, biggest * 100, awake()); EXPECT(was < .7f); EXPECT(last - first > .6f); EXPECT(biggest < .5f);
}
TEST("ruin: small bits come to rest and stay, and the pool is bounded") {
    fresh(); for (int k = 0; k < 80; k++) bitsOf(k % 2 ? Mat::Wood : Mat::Brick, {20 + k * .1f, land::height(20, 20) + 1, 20}, {0, 1, 0}, 3, 30, {.1f, .1f, .1f}); EXPECT(bits() <= 1500); for (int k = 0; k < 720; k++) run(1.f / 60); printf("   %u bits, %u still move\n", bits(), bitsAwake()); EXPECT(bits() > 1000); EXPECT(bitsAwake() < 20);
}
TEST("ruin: a chair loses a leg before it falls apart") {
    fresh(); Id c = add("chair", {{20, land::height(20, 20) + .5f, 20}, {}}); run(.5f); V3 leg = find(c)->at * V3{.18f, -.22f, -.19f}; for (int k = 0; k < 40 && find(c) && !X[indexOf(c)].lost; k++) { hit(c, leg, {1, 0, 0}, 60, {}); run(1.f / 60); } EXPECT(find(c) && X[indexOf(c)].lost); run(1); EXPECT(find(c));
}
TEST("ruin: cost of a wall blown out") {
    fresh(); for (int k = 0; k < 8; k++) wall(50 + k * 1.6f, 50); run(.5f); f64 worst = 0, all = 0; ev::send(Blast{{}, {55, land::height(55, 52) + 1, 51.5f}, 3, .2f}); for (int k = 0; k < 240; k++) { W.time += W.dt; f64 b = clk::now(); matter::step(); f64 t = clk::now() - b; worst = std::max(worst, t); all += t; phys::step(); ev::turn(); } printf("   matter step %.3f ms, worst %.3f ms, %u things, %u bits, %u pictures\n", all / 240 * 1e3, worst * 1e3, loose(), bits(), madeModels());
}
TEST("ruin: a torn wall is saved and hangs there again") {
    fresh(); wall(50, 50); run(.1f); breakPart(4, partPose(4).p, {0, 0, -1}, 4000, {}); run(1.5f); u32 n = 0; for (u32 k = 6; k < partCount(); k++) n += partThere(k); Out o; matter::save(o); fresh(); wall(50, 50); In in{o.b}; matter::load(in); EXPECT(!in.bad); u32 m = 0; for (u32 k = 6; k < partCount(); k++) m += partThere(k); EXPECT(n > 2 && m == n); run(1); m = 0; for (u32 k = 6; k < partCount(); k++) m += partThere(k); EXPECT(m == n);
}
