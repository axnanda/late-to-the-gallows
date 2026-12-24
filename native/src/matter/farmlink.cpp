// The buildings of src/farm become frames here: every board a node, in farm's own order, so the number of a node is the number of the part. Farm keeps the picture and the bodies while they stand; what breaks is taken out there.
// Also what only the farm has: the mast on its guy wires, cables in a blast, crates and drums that move as a whole.
#include "frame.h"
#include "../cars/cars.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../platform/platform.h"
namespace matter {
bool withFarm = true;
static std::array<std::array<f32, 2>, 64> hingeHurt;                      // and its two hinges
static std::array<f32, 64> lockHurt;                                    // joules the lock of a door has taken
static bool taken = false, linked_ = false; static std::vector<Pose> placed;
struct Guy { u32 cable, foot; }; struct Mast { i32 of = -1; bool down = false; std::vector<Guy> guys; V3 anchor[3]; std::vector<std::pair<u32, u32>> legs /* part, storey */; u32 storeys = 0; f32 storey0 = 0, high = 3; }; static Mast mast; static u32 tick;
void farmReset() { taken = linked_ = false; tick = 0; lockHurt.fill(0); for (auto& h : hingeHurt) h = {}; }
// parts nobody nailed to anything hang on the nearest one, so that nothing stays in the air when the wall goes
static void nailLoners(const farm::Structure& s, std::vector<Adopt>& P, std::vector<AdoptBond>& B) {
    u32 n = (u32)P.size(); if (n < 2 || !s.bonds) return; std::vector<u32> up(n); for (u32 i = 0; i < n; i++) up[i] = i; auto root = [&](u32 i) { while (up[i] != i) i = up[i] = up[up[i]]; return i; }; std::vector<u8> feet(n, 0); auto join = [&](u32 a, u32 b) { a = root(a); b = root(b); if (a != b) { up[b] = a; feet[a] |= feet[b]; } }; for (u32 i = 0; i < n; i++) feet[i] = P[i].foot; for (auto& b : B) join(b.a, b.b);
    for (int pass = 0; pass < 2; pass++) for (u32 i = 0; i < n; i++) { u32 r = root(i); if (feet[r]) continue; u32 best = NONE; f32 bd = .3f; auto& a = P[i]; f32 ra = len(a.half); for (u32 k = 0; k < n; k++) { auto& q = P[k]; f32 reach = ra + len(q.half) + bd; if (dist2(a.at.p, q.at.p) > reach * reach || root(k) == r) continue; auto gap = [](const Adopt& u, V3 p) { V3 l = rot(conj(u.at.q), p - u.at.p); f32 d = 0; for (int z = 0; z < 3; z++) d += sq(std::max(0.f, std::fabs(l[z]) - u.half[z])); return std::sqrt(d); }; V3 l = rot(conj(q.at.q), a.at.p - q.at.p); for (int z = 0; z < 3; z++) l[z] = clampf(l[z], -q.half[z], q.half[z]); f32 d = gap(a, q.at * l) + (feet[root(k)] ? 0 : .05f); if (d < bd) { bd = d; best = k; } } if (best == NONE) continue; B.push_back({i, best, 700, (a.at.p + P[best].at.p) * .5f}); join(best, i); }
}
static void findMast() {
    mast = {}; auto& S = farm::structures(); mast.of = farm::structure("mast"); if (mast.of < 0) return; for (auto& c : farm::cables()) for (int e = 0; e < 2; e++) { u32 a = e ? c.to : c.from, b = e ? c.from : c.to; if (a != (u32)mast.of || b >= S.size() || S[b].name.rfind("guyfoot", 0) != 0) continue; u32 f = (u32)(S[b].name.back() - '0'); if (f > 2) continue; mast.guys.push_back({c.id, f}); mast.anchor[f] = S[b].at.p; }
    auto& s = S[(size_t)mast.of]; auto& P = farm::parts(); f32 lo = 1e9f; for (u32 i = s.firstPart; i < s.firstPart + s.parts; i++) if ((P[i].flags & farm::Holds) && !(P[i].flags & farm::Foot) && P[i].half.y > 1) lo = std::min(lo, P[i].at.y - P[i].half.y); for (u32 i = s.firstPart; i < s.firstPart + s.parts; i++) if ((P[i].flags & farm::Holds) && !(P[i].flags & farm::Foot) && P[i].half.y > 1) { mast.high = P[i].half.y * 2; u32 k = (u32)std::lround((P[i].at.y - P[i].half.y - lo) / mast.high); mast.legs.push_back({i, k}); mast.storeys = std::max(mast.storeys, k + 1); } mast.storey0 = lo; frameGuyed((u32)mast.of);
}
void farmTake() {
    if (taken) return;
    taken = true; if (!withFarm || plat::option("farmlink") == "off") return;
    auto& P = farm::parts(); auto& B = farm::bonds(); auto& S = farm::structures(); if (P.empty() || partCount()) return;   // somebody was first: then the numbers would not fit
    frameRoom(P.size() + 1200, B.size() + 3000); std::vector<Adopt> parts; std::vector<AdoptBond> bonds; u32 n = 0; placed.clear();
    for (auto& s : S) {
        parts.clear(); bonds.clear(); parts.reserve(s.parts); bonds.reserve(s.bonds); placed.push_back(s.at);
        for (u32 i = s.firstPart; i < s.firstPart + s.parts; i++) { auto& p = P[i]; parts.push_back({{p.at, p.q}, p.half, p.mat, p.mass, p.joule, (p.flags & farm::Foot) != 0 || s.loose, (p.flags & farm::Pane) != 0, s.loose, i}); }
        for (u32 i = s.firstBond; i < s.firstBond + s.bonds; i++) { auto& b = B[i]; bonds.push_back({b.a - s.firstPart, b.b - s.firstPart, b.newton, b.at}); }
        if (!s.loose) nailLoners(s, parts, bonds); frameAdopt(n++, s.name.c_str(), parts, bonds);
    }
    linked_ = true; findMast();
}
void farmPlace() {
    if (!linked_) return; static constexpr const char* other[][2] = {{"fuel_can", "fuelcan"}, {"beans", "foodtin"}, {"thermos", "jug"}, {"aidtin", "bandage"}, {"water", "jug"}, {"bottle_spirit", "bottle"}, {"crowbar", "pipe"}, {"sledge", "hammer"}, {"wedge", "brick"}}; u32 n = 0; for (auto& l : farm::loose()) { std::string_view k = l.kind; for (auto& o : other) if (k == o[0]) k = o[1]; if (!isKind(k)) continue; Pose p = l.at; f32 g = land::height(p.p.x, p.p.z); i32 r = kindRow(k); p.p.y = std::max(p.p.y, g) + kinds()[(size_t)r].size.y * .5f + .02f; if (add(k, p)) n++; } LOG("matter: %u small things put into the camps and sheds", n);
}
void farmRemove(u32 part) { farm::remove(part); }
u32 farmLook(u32 part) { return farm::look(part); }
// Doors: the lock sits at the free edge, at the height of a hand. Shots into it or one hard blow tear it out, and the leaf swings. A blast near throws leaves open.
static void doorBlow(u32 d, f32 joule, bool onLock, Id by) {
    if (d >= farm::doors().size() || d >= lockHurt.size()) return; auto& q = farm::doors()[d]; if (q.gone || q.wedged) return; V3 edge = q.at * 2.f - q.hinge; edge.y = q.at.y;
    if (q.locked) { if (!onLock && joule < 900) return; lockHurt[d] += joule * (onLock ? 1.f : .35f); if (lockHurt[d] < 2600) return; farm::lockDoor(d, false); fx::burst({fx::Sparks, edge, {0, 1, 0}, .7f}); fx::burst({fx::Splinters, edge, {0, .4f, 0}, .5f}); ev::send(Noise{by, edge, 60, Noise::Metal}); }
    else if (joule < 400) return;
    if (q.open < .1f) farm::openDoor(d, onLock ? .16f : clampf(joule / 5000, .2f, 1), by, 2.2f);
}
void farmDoorStruck(i32 part, V3 at, V3, f32 joule, Id by, bool bullet) {
    auto& P = farm::parts(); if (part < 0 || (size_t)part >= P.size() || !(P[(size_t)part].flags & farm::Leaf)) return; i32 d = farm::doorNear(at, 2.6f); if (d < 0) return; auto& q = farm::doors()[(size_t)d]; V3 edge = q.at * 2.f - q.hinge; bool lock = !q.slides && dist2(flat(at - edge), {}) < sq(.24f) && std::fabs(at.y - q.at.y) < .4f; if (!q.slides && !q.gone && (size_t)d < hingeHurt.size() && dist2(flat(at - q.hinge), {}) < sq(.20f)) { // a hinge: 900 J and it is off. On one the leaf hangs askew, without any it falls
        f32 y = (at.y - q.at.y) / std::max(q.height, .5f); if (std::fabs(y) > .12f) { auto& h = hingeHurt[(size_t)d]; int k = y > 0; if (h[k] < 900 && (h[k] += joule) >= 900) { static std::vector<u32> leaf; static std::vector<Pose> where; leaf.clear(); where.clear(); auto& S = farm::structures()[q.structure]; Pose turn = farm::frameOf((u32)part) * inverse(Pose{q.hinge, S.at.q}); u32 chunk = P[(size_t)part].chunk; for (u32 i = S.firstPart; i < S.firstPart + S.parts; i++) if (P[i].chunk == chunk && !(P[i].flags & farm::Gone) && partThere(i)) { leaf.push_back(i); where.push_back(turn * partPose(i)); }
            V3 hang{q.hinge.x, q.at.y + q.height * (k ? -.38f : .38f), q.hinge.z}; fx::burst({fx::Sparks, at, q.out, .8f, 0, {}, (u32)Mat::Metal}); ev::send(Noise{by, at, 70, Noise::Metal}); frameUnhinge(leaf, where, h[1 - k] < 900 ? &hang : nullptr, q.out * .4f); return; } } }
    if (bullet && !lock) return; doorBlow((u32)d, joule, lock, by);
}
void farmLoose(i32 part, V3 at, V3 dir, f32 joule) {
    auto& P = farm::parts(); if (part < 0 || (size_t)part >= P.size()) return; u32 b = P[(size_t)part].structure; auto& s = farm::structures()[b]; if (s.down || !s.loose || s.gone >= s.parts) return; f32 m = 0, soft = 0; for (u32 i = s.firstPart; i < s.firstPart + s.parts; i++) { m += P[i].mass; if (stuff(P[i].mat).how != Stuff::Dent) soft += P[i].mass; } if (soft < m * .5f || joule < std::max(60.f, m * 9)) return;
    Pose now = s.body && phys::alive(s.body) ? phys::pose(s.body) : s.at; V3 v = s.body ? phys::vel(s.body) : V3{}; phys::Body body = s.body; frameBreakLoose(b, now * inverse(placed[b]), v, at, dir, joule, {}); if (body) phys::drop(body);
}
static void mastStep() {
    if (mast.of < 0 || mast.down || mast.legs.empty()) return; auto& S = farm::structures(); auto& C = farm::cables(); auto& s = S[(size_t)mast.of]; V3 at = s.at.p; bool have[3] = {}, hadAny = !mast.guys.empty();
    for (auto& g : mast.guys) { if (g.cable >= C.size() || !C[g.cable].alive) continue; i32 f = farm::structure(g.foot == 0 ? "guyfoot0" : g.foot == 1 ? "guyfoot1" : "guyfoot2"); if (f >= 0 && S[(size_t)f].gone * 2 > S[(size_t)f].parts) { farm::cutCable(g.cable, mast.anchor[g.foot], {}); continue; } have[g.foot] = true; }
    if (tick % 3 == 0) for (auto& c : cars::all()) { V3 v = phys::vel(c.body); if (len2(v) < 8 || dist2(flat(c.at.p - at), {}) > 400) continue; for (auto& g : mast.guys) { auto& k = C[g.cable]; if (!k.alive) continue; V3 q = c.at.p + V3{0, 1, 0}; f32 t = alongSegment(q, k.a, k.b); if (V3 p = mix(k.a, k.b, t); dist(p, q) < 1.15f) { farm::cutCable(g.cable, p, c.id); phys::push(c.body, v * (-.06f * phys::mass(c.body)), q); } } }
    u32 anchors = have[0] + have[1] + have[2]; u32 count[16] = {}; V3 miss[16]{}; for (auto& [p, k] : mast.legs) if (k < 16) { if (!farm::gone(p)) count[k]++; else miss[k] += flat(farm::parts()[p].at - at); }
    for (u32 k = 0; k < std::min(mast.storeys, 16u); k++) { bool falls = count[k] <= 1 || (count[k] == 2 && hadAny && anchors < 3) || (hadAny && anchors <= 1); if (!falls) continue; V3 pull{}; for (int f = 0; f < 3; f++) if (have[f]) pull += norm(flat(mast.anchor[f] - at)); V3 to = pull * .8f + norm(miss[k], {}) * 1.2f; if (len2(to) < .02f) to = {std::cos(W.seed * 1.7f), 0, std::sin(W.seed * 1.7f)}; mast.down = true; frameTopple((u32)mast.of, mast.storey0 + mast.high * k + .02f, to); for (auto& g : mast.guys) if (g.cable < C.size() && C[g.cable].alive) farm::cutCable(g.cable, C[g.cable].a, {}); break; }
}
void farmStep() {
    if (!linked_) return; tick++; mastStep();
    ev::each<Hit>([](const Hit& h) { if (kindOf(h.on) != Kind::Structure || h.joule < 60) return; f32 k = h.joule / (h.joule + 2500); farm::jolt(h.at, h.dir * (1.2f + 2.f * k) + V3{h.normal.z, 0, h.normal.x} * .4f, .35f + 2.2f * k); });   // a round beside a hanging lamp, a car into the wall
    ev::each<Blast>([](const Blast& b) { f32 c = std::cbrt(std::max(b.kg, .01f)); for (auto& l : farm::lights()) if (!l.flood && dist2(l.at, b.at) < sq(16 * c)) farm::jolt(l.at, norm(l.at - b.at) * (5 * c / (1 + dist(l.at, b.at) * .4f)), .05f); auto& C = farm::cables(); for (u32 i = 0; i < C.size(); i++) { if (!C[i].alive) continue; f32 t = alongSegment(b.at, C[i].a, C[i].b); V3 p = farm::cableAt(C[i], t); if (dist2(p, b.at) < sq(1.5f * c)) farm::cutCable(i, p, b.by); }
        for (u32 i = 0; i < farm::doors().size(); i++) { auto& q = farm::doors()[i]; f32 d = std::max(dist(q.at, b.at), .4f); if (d < 7 * c) doorBlow(i, 2.1e5f * b.kg * .5f * q.width * q.height / (12.57f * d * d), false, b.by); }
        auto& S = farm::structures(); for (auto& s : S) { if (!s.loose || s.gone >= s.parts || !s.body) continue; f32 d = dist(s.at.p, b.at); if (d > 6 * c) continue; d = std::max(d - .3f, .3f); farmLoose((i32)s.firstPart, s.at.p, norm(s.at.p - b.at), 2.1e5f * b.kg * .3f / (12.57f * d * d)); } });
}
}
