#include "test.h"
#include "../src/core/pack.h"
#include "../src/deep/deep.h"
#include "../src/farm/farm.h"
#include "../src/land/land.h"
#include <set>
// The halls under the farm (tools/farm_deep.py): only with a pack that has them.
static bool have() { static bool once = [] { if (!pack::has("data/world.lfw") || !pack::has("data/land.height") || !deep::any()) return false; land::load(); farm::load(); deep::start(); return true; }(); return once; }
TEST("deep: every room has a floor, air over it and rock round it") {
    if (!have()) return; std::set<std::string> names; for (auto& v : deep::voids()) if (!v.name.empty()) names.insert(v.name); EXPECT(names.size() >= 40);
    for (auto& s : farm::spots()) if (s.kind == "deeproom") { V3 p = s.at + V3{0, 1, 0}; bool ok = deep::under(p) && deep::floor(p) > s.at.y - 5; if (!ok) printf("%s at %.1f %.1f %.1f: floor %.1f\n", s.name.c_str(), s.at.x, s.at.y, s.at.z, deep::floor(p)); EXPECT(ok); EXPECT(land::height(s.at.x, s.at.z) > s.at.y + 1.5f); }
}
TEST("deep: whoever walks gets from the shelter to every room") {
    if (!have()) return; auto* from = farm::spot("at.deep.spine"); EXPECT(from); if (!from) return; std::vector<V3> w; u32 bad = 0, n = 0;
    for (auto& s : farm::spots()) if (s.kind == "deeproom") { std::string r = s.name.substr(3); if (r == "deep.archive" || r == "deep.vault" /* locked */ || r == "deep.crawl" /* only on all fours */ || r == "deep.hall" /* water in the middle */) continue; n++; if (!deep::way(from->at, s.at, w)) { printf("no way to %s\n", r.c_str()); bad++; } } EXPECT(n > 30); EXPECT(bad == 0);
}
TEST("deep: above the ground nothing changes") {
    if (!have()) return; for (int i = 0; i < 4000; i++) { f32 x = -200 + 240 * (hash32(i) % 1000) / 1000.f, z = 280 + 240 * (hash32(i, 7) % 1000) / 1000.f, h = land::height(x, z); if (deep::hole(x, z, h, .3f)) continue; EXPECT(!deep::under({x, h + .1f, z}) || h < 299); if (h > 299.6f) { EXPECT(deep::ground(x, z, h + .1f) == h); EXPECT(deep::closed({x, h + 1.7f, z}) == 0); } }
}
