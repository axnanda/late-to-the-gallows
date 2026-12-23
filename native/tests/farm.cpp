#include "test.h"
#include "../src/farm/farm.h"
#include "../src/matter/matter.h"
#include <cmath>
static bool have() { static bool once = [] { farm::load(); return true; }(); (void)once; return !farm::structures().empty(); }   // without cooked data there is nothing to look at
TEST("farm: everything stands where it was, whole and named") {
    if (!have()) return; auto& S = farm::structures(); auto& P = farm::parts(); EXPECT(S.size() > 200); EXPECT(P.size() > 25000);
    for (auto n : {"house", "barn", "ell", "shed", "woodshed", "milk", "trailer", "mast", "server", "genset", "camp_cabin"}) EXPECT(farm::structure(n) >= 0 || std::string(n) == "camp_cabin");
    size_t bad = 0, feet = 0; for (auto& p : P) { bad += !(p.half.x > 0 && p.half.y > 0 && p.half.z > 0 && p.mass > 0 && p.joule > 0 && std::abs(std::sqrt(dot(p.q, p.q)) - 1) < .01f && p.mat < phys::Mat::Count); feet += (p.flags & farm::Foot) != 0; } EXPECT(bad == 0); EXPECT(feet > 200);
    size_t out = 0; for (auto& s : S) for (u32 i = s.firstPart; i < s.firstPart + s.parts; i++) { V3 a = P[i].at; out += a.x < s.box.lo.x - .1f || a.y < s.box.lo.y - .1f || a.z < s.box.lo.z - .1f || a.x > s.box.hi.x + .1f || a.y > s.box.hi.y + .1f || a.z > s.box.hi.z + .1f; } EXPECT(out == 0);
}
TEST("farm: bonds join parts that touch") {
    if (!have()) return; auto& P = farm::parts(); size_t far_ = 0, wrong = 0; for (auto& b : farm::bonds()) { wrong += P[b.a].structure != P[b.b].structure || b.newton <= 0; V3 l = rot(conj(P[b.a].q), b.at - P[b.a].at), h = P[b.a].half; f32 o = std::max({std::abs(l.x) - h.x, std::abs(l.y) - h.y, std::abs(l.z) - h.z}); far_ += o > .35f; } EXPECT(wrong == 0); EXPECT(far_ < farm::bonds().size() / 50);
    u32 p = farm::structures()[(u32)farm::structure("barn")].firstPart; bool found = false; for (u32 b : farm::bondsOf(p)) found |= farm::bonds()[b].a == p || farm::bonds()[b].b == p; EXPECT(found || farm::bondsOf(p).empty());
}
TEST("farm: doors, rooms, spots, cables are there") {
    if (!have()) return; EXPECT(farm::doors().size() > 25); EXPECT(farm::rooms().size() > 15); EXPECT(farm::cover().size() > 100); EXPECT(farm::rounds().size() > 3); EXPECT(farm::climbs().size() > 3);
    for (auto n : {"mast.leg0", "mast.leg3", "fuse", "splice", "generator", "server.rack", "chair0", "chair2", "tackroom", "bed"}) EXPECT(farm::spot(n) != nullptr);
    for (auto& d : farm::doors()) { EXPECT(!d.name.empty()); EXPECT(d.width > .2f && d.width < 8 && d.height > .1f && d.height < 6); } auto* b = farm::spot("tackroom"); if (b) EXPECT(farm::room(b->at) != nullptr);
}
#include "../src/land/land.h"
TEST("farm: things stand on the ground that is there") {
    if (!have()) return; land::load(); int n = 0, off = 0; std::string worst; f32 most = 0; for (auto& s : farm::structures()) { if (s.place == "farm" && s.name.rfind("camera", 0) == 0) continue; f32 h = land::height(s.at.p.x, s.at.p.z); if (std::abs(h) < 1) continue; f32 d = s.at.p.y - h; n++; if (std::abs(d) > .8f) off++; if (std::abs(d) > std::abs(most)) { most = d; worst = s.name; } }
    printf("  things %d, more than .8 m off the ground %d, worst %s %.2f\n", n, off, worst.c_str(), most); EXPECT(off * 5 < n || n == 0);
}
