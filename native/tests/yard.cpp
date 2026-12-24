#include "test.h"
#include "../src/core/pack.h"
#include "../src/farm/extra.h"
#include "../src/forest/forest.h"
#include "../src/land/land.h"
#include "../src/mind/mind.h"
#include "../src/mission/yard.h"
// The compound that was built round the old farm (tools/farm_yard.py): it needs a farm.pack cooked with it, an old one is left alone.
static bool have() { static bool once = [] { if (!pack::has("data/world.lfw") || !pack::has("data/land.height") || farm::walkBoxes().empty()) return false; land::load(); farm::load(); return true; }(); return once; }
TEST("compound: everything to find and to read lies somewhere") {
    if (!have()) return; yard::start(); EXPECT(yard::finds() >= 30); EXPECT(yard::papers() >= 35); EXPECT(farm::walkFloors().size() >= 8); EXPECT(farm::clearings().size() > 50);
    for (const char* d : {"hangarL", "hangarside", "silodoor", "silohatch", "coldhatch", "coldback", "motorstore", "chapelL", "bunkfront", "kennelback", "greennorth", "workshopdoor"}) { bool ok = farm::door(d) >= 0; if (!ok) printf("no door %s\n", d); EXPECT(ok); }
    for (const char* s : {"deep.silo", "deep.cold", "deep.house", "yard.rackpower", "yard.coldpower", "yard.kennel"}) EXPECT(farm::spot(s) != nullptr);
}
TEST("compound: walls and floors of the pack are whole numbers of sense") {
    if (!have()) return; for (auto& b : farm::walkBoxes()) { EXPECT(std::isfinite(b.x + b.z + b.yaw)); EXPECT(b.hx > 0 && b.hz > 0 && b.hx < 20 && b.hz < 20); EXPECT(b.y1 >= b.y0); } for (auto& f : farm::walkFloors()) { EXPECT(std::abs(f.c * f.c + f.s * f.s - 1) < .01f); EXPECT(f.x1 > f.x0 && f.z1 > f.z0); }
}
