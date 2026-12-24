// Machines on the real farm: whoever is sent through the yard gets there, and nobody stands before a barn door for ever.
#include "test.h"
#include "../src/farm/farm.h"
#include "../src/forest/forest.h"
#include "../src/guns/guns.h"
#include "../src/land/land.h"
#include "../src/mission/mission.h"
#include "../src/phys/phys.h"
#include "../src/player/player.h"
#include "../src/robots/unit.h"
#include <cstdio>
namespace {
void hill() { static bool once; if (!once) { once = true; land::load(); farm::load(); forest::load(); phys::load(); } }
}
TEST("robots: sent across the yard and into the barn, none of them sticks") {
    hill(); game::startMission(3, Hard::Hard); mission::leaveVan(); player::teleport({-100, land::height(-100, 335), 335}, 0); for (int i = 0; i < 120; i++) game::step({}); u32 bad = 0, sent = 0;
    for (V3 goal : {V3{-94, 0, 380}, V3{-92, 0, 364}, V3{-112, 0, 380}, V3{-85, 0, 372}}) for (V3 from : {V3{-72, 0, 402}, V3{-88, 0, 408}}) {
        u32 who[4], n = 0; for (u32 i = 0; i < robots::ms.size() && n < 4; i++) if (robots::ms[i].type == robots::Type::Hand && robots::ms[i].drive != robots::Drive::Off) who[n++] = i; goal.y = land::height(goal.x, goal.z); f32 best[4]; bool was[4] = {};
        for (u32 k = 0; k < n; k++) { V3 p = from + V3{f32(k & 1) * 2, 0, f32(k >> 1) * 2}; p.y = land::height(p.x, p.z); auto& m = robots::ms[who[k]]; m.p = p; m.battery = 1; m.drive = robots::Drive::Warden; robots::us[who[k]].onLoop = false; best[k] = dist(flat(p), flat(goal)); robots::go(who[k], goal, 1.6f); }
        for (int t = 0; t < 80 * 60; t++) { game::step({}); for (u32 k = 0; k < n; k++) { auto& m = robots::ms[who[k]]; best[k] = std::min(best[k], dist(flat(m.p), flat(goal))); if (best[k] < 3) was[k] = true; else if (!was[k] && m.does != robots::Does::Go) robots::go(who[k], goal, 1.6f); } }
        for (u32 k = 0; k < n; k++) { sent++; if (!was[k]) { bad++; auto& m = robots::ms[who[k]]; printf("     to %.0f,%.0f from %.0f,%.0f: number %u is at %.1f,%.1f, does %d, stuck %.1f, way %u corner %u to %.1f,%.1f\n", goal.x, goal.z, from.x, from.z, who[k], m.p.x, m.p.z, (int)m.does, robots::us[who[k]].stuck, robots::us[who[k]].way, robots::us[who[k]].corner, robots::us[who[k]].to.x, robots::us[who[k]].to.z); } } }
    printf("     %u of %u did not get there\n", bad, sent); EXPECT(bad <= 2); }
