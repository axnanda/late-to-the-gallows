#include "extra.h"
#include "../core/pack.h"
#if __has_include("../deep/deep.h")
#include "../deep/deep.h"
#define HALLS_BELOW 1
#endif
#include "../fx/fx.h"
#include "../game/events.h"
#include "../land/land.h"
#include "../matter/bits.h"
#include "../matter/matter.h"
#include "../render/res.h"
#include <cstring>
namespace farm {
namespace {
// a block of data/world.lfw, by itself: the forest asks for it before farm::load() has run
std::span<const u8> block(const char* tag) {
    static const auto f = pack::find("data/world.lfw"); if (!f || f.bytes.size() < 8) return {}; const u8* b = f.bytes.data(); u32 n = 0; memcpy(&n, b + 4, 4); if (memcmp(b, "LFW1", 4) || n > 64 || 8 + size_t(n) * 8 > f.bytes.size()) return {}; size_t at = (8 + size_t(n) * 8 + 15) & ~size_t(15);
    for (u32 i = 0; i < n; i++) { u32 size = 0; memcpy(&size, b + 12 + i * 8, 4); if (at + size > f.bytes.size()) return {}; if (!memcmp(b + 8 + i * 8, tag, 4)) return {b + at, size}; at = (at + size + 15) & ~size_t(15); } return {};
}
template <class T> std::span<const T> table(const char* tag) { auto b = block(tag); return {(const T*)b.data(), b.size() / sizeof(T)}; }
struct DProp { u32 name; f32 x, y, z, yaw; };
struct Kind_ { res::ModelId model; V3 half{.2f, .2f, .2f}, mid{}; f32 mass = 10, health = 400; bool bodyless = false, hung = false, soft = false; const char* bits = "slat"; u32 nBits = 2; phys::Mat mat = phys::Mat::Metal; };
struct Prop { u32 kind = 0; Pose home, at, was; draw::Obj obj; phys::Body body; f32 health = 0; u8 state = 0 /* 0 stands, 1 moves by itself, 2 gone */, below = 2 /* 1 in the halls under the ground, 2 not asked yet */; bool far_ = false; };
std::vector<Kind_> kinds_; std::vector<std::string> names; std::vector<Prop> all; std::vector<Parked> wheels; u32 moved = 0;
struct Known { const char* name; f32 mass, health; phys::Mat mat; const char* bits; u32 n; bool hung; };
constexpr Known KNOWN[] = {   // what is not in here is steel of middling weight
    {"SchoolDesk_01", 12, 220, phys::Mat::Wood, "slat", 3, false}, {"SchoolChair_01", 5, 150, phys::Mat::Wood, "slat", 2, false}, {"Rockingchair_01", 8, 180, phys::Mat::Wood, "slat", 3, false}, {"spinning_wheel_01", 7, 140, phys::Mat::Wood, "slat", 3, false}, {"vintage_grandfather_clock_01", 40, 420, phys::Mat::Wood, "plank", 3, false}, {"dining_chair_02", 5, 150, phys::Mat::Wood, "slat", 2, false}, {"dining_table", 30, 480, phys::Mat::Wood, "plank", 3, false}, {"wooden_table_02", 18, 320, phys::Mat::Wood, "plank", 3, false}, {"painted_wooden_cabinet", 35, 460, phys::Mat::Wood, "plank", 3, false}, {"painted_wooden_cabinet_02", 42, 480, phys::Mat::Wood, "plank", 3, false}, {"painted_wooden_nightstand", 12, 220, phys::Mat::Wood, "slat", 3, false}, {"painted_wooden_stool", 3, 120, phys::Mat::Wood, "slat", 1, false}, {"folding_wooden_stool", 2, 90, phys::Mat::Wood, "slat", 1, false}, {"wooden_crate_01", 9, 200, phys::Mat::Wood, "slat", 3, false}, {"wooden_barrels_01", 40, 600, phys::Mat::Wood, "slat", 5, false}, {"wine_barrel_01", 38, 560, phys::Mat::Wood, "slat", 5, false}, {"wooden_bucket_01", 2, 90, phys::Mat::Wood, "slat", 1, false}, {"wooden_bucket_02", 2, 90, phys::Mat::Wood, "slat", 1, false}, {"Barrel_02", 9, 700, phys::Mat::Plastic, "", 0, false}, {"plastic_container", 4, 200, phys::Mat::Plastic, "", 0, false}, {"industrial_pastic_container", 3, 160, phys::Mat::Plastic, "", 0, false}, {"plastic_crate_03", 2, 90, phys::Mat::Plastic, "", 0, false}, {"plastic_jerrycan", 1.5f, 90, phys::Mat::Plastic, "", 0, false}, {"WetFloorSign_01", 1, 60, phys::Mat::Plastic, "", 0, false}, {"cassette_player", 1.2f, 50, phys::Mat::Plastic, "", 0, false}, {"plastic_thermos", .8f, 60, phys::Mat::Plastic, "", 0, false}, {"sofa_02", 52, 900, phys::Mat::Cloth, "rag", 3, false}, {"GreenChair_01", 24, 500, phys::Mat::Cloth, "rag", 2, false}, {"modern_arm_chair_01", 22, 480, phys::Mat::Cloth, "rag", 2, false}, {"vintage_suitcase", 6, 160, phys::Mat::Cloth, "rag", 1, false}, {"throw_pillows_01", 1, 60, phys::Mat::Cloth, "rag", 1, false}, {"life_jacket", 1.2f, 120, phys::Mat::Cloth, "rag", 1, false}, {"cement_bag", 25, 400, phys::Mat::Cloth, "", 0, false}, {"rock_face_01", 9000, 60000, phys::Mat::Rock, "", 0, false}, {"rock_face_02", 4000, 60000, phys::Mat::Rock, "", 0, false}, {"boulder_01", 1500, 60000, phys::Mat::Rock, "", 0, false}, {"namaqualand_boulder_02", 2400, 60000, phys::Mat::Rock, "", 0, false}, {"namaqualand_boulder_03", 5000, 60000, phys::Mat::Rock, "", 0, false}, {"namaqualand_boulder_04", 5000, 60000, phys::Mat::Rock, "", 0, false}, {"namaqualand_boulder_05", 500, 60000, phys::Mat::Rock, "", 0, false}, {"namaqualand_boulder_06", 400, 60000, phys::Mat::Rock, "", 0, false},
    {"wooden_picnic_table", 60, 900, phys::Mat::Wood, "plank", 4, false}, {"wooden_military_crate", 22, 420, phys::Mat::Wood, "slat", 4, false}, {"wooden_crate_02", 14, 260, phys::Mat::Wood, "slat", 4, false}, {"wooden_bookshelf_worn", 38, 480, phys::Mat::Wood, "plank", 4, false}, {"painted_wooden_bench", 16, 320, phys::Mat::Wood, "slat", 3, false}, {"painted_wooden_chair_01", 5, 150, phys::Mat::Wood, "slat", 2, false}, {"painted_wooden_shelves", 12, 240, phys::Mat::Wood, "slat", 3, false}, {"round_wooden_table_01", 28, 420, phys::Mat::Wood, "slat", 4, false},
    {"drawer_cabinet", 55, 600, phys::Mat::Wood, "slat", 5, false}, {"standing_chalkboard_01", 11, 200, phys::Mat::Board, "slat", 3, false}, {"sofa_03", 58, 900, phys::Mat::Cloth, "rag", 3, false}, {"vintage_day_bed", 40, 600, phys::Mat::Cloth, "rag", 2, false}, {"plastic_monobloc_chair_01", 3, 130, phys::Mat::Plastic, "", 0, false}, {"plastic_crate_01", 2, 90, phys::Mat::Plastic, "", 0, false}, {"plastic_crate_02", 2, 90, phys::Mat::Plastic, "", 0, false}, {"Television_01", 14, 60, phys::Mat::Glass, "pane", 1, false}, {"classic_laptop", 3, 50, phys::Mat::Plastic, "", 0, false}, {"boombox", 5, 80, phys::Mat::Plastic, "spring", 1, false}, {"vintage_radio_transceiver", 9, 120, phys::Mat::Plastic, "wire", 1, false}, {"vintage_microwave", 15, 260, phys::Mat::Sheet, "sheet", 1, false},
    {"seeding_tray_01", .6f, 25, phys::Mat::Plastic, "", 0, false}, {"potted_plant_04", 1.4f, 30, phys::Mat::Plastic, "", 0, false}, {"planter_box_01", 18, 160, phys::Mat::Wood, "slat", 2, false}, {"compost_bag_02", 22, 500, phys::Mat::Earth, "", 0, false}, {"trashbag", 5, 90, phys::Mat::Plastic, "rag", 1, false}, {"concrete_road_barrier_02", 1100, 60000, phys::Mat::Concrete, "block", 5, false}, {"covered_car", 1300, 20000, phys::Mat::Sheet, "sheet", 4, false}, {"barrel_stove", 48, 2500, phys::Mat::Metal, "", 0, false}, {"electric_stove", 45, 1800, phys::Mat::Sheet, "sheet", 2, false}, {"old_military_compressor", 160, 4000, phys::Mat::Metal, "pipe", 3, false}, {"old_drill_press", 70, 3000, phys::Mat::Metal, "", 0, false},
    {"dartboard", 4, 200, phys::Mat::Board, "", 0, true}, {"wall_clock", 1, 40, phys::Mat::Glass, "pane", 1, true}, {"hanging_picture_frame_01", 2, 60, phys::Mat::Glass, "pane", 1, true}, {"exterior_aircon_unit", 38, 1200, phys::Mat::Sheet, "sheet", 2, true}, {"clipboard", .3f, 20, phys::Mat::Board, "", 0, false}, {"office_notepads", .4f, 20, phys::Mat::Paper, "", 0, false}, {"modified_thermos", .9f, 120, phys::Mat::Metal, "", 0, false}, {"metal_toolbox", 9, 700, phys::Mat::Metal, "hammer", 1, false}, {"metal_tool_chest", 60, 2400, phys::Mat::Metal, "wrench", 2, false}, {"propane_tank", 16, 900, phys::Mat::Metal, "", 0, false}, {"korean_fire_extinguisher_01", 7, 300, phys::Mat::Metal, "", 0, false}};
Pose placed(const DProp& d) { return {V3{d.x, d.y, d.z}, axisAngle(V3{0, 1, 0}, d.yaw)}; }
void body(u32 i, bool moves) {
    auto& p = all[i]; auto& k = kinds_[p.kind]; if (p.body) phys::drop(p.body); p.body = {}; if (k.bodyless && !moves) return;
    phys::Def d; phys::Shape s; s.t = phys::Shape::Box; s.half = {std::max(.02f, k.half.x * .97f), std::max(.02f, k.half.y * .98f), std::max(.02f, k.half.z * .97f)}; s.at = {k.mid, Quat{}}; d.shapes.push_back(s); d.at = p.at; d.mat = k.mat; d.mass = moves ? k.mass : 0; d.moves = moves; d.owner = makeId(Kind::Structure, i, 0x700); d.small = moves && std::max({k.half.x, k.half.y, k.half.z}) < .16f; if (moves) { d.ownCom = true; d.com = k.mid - V3{0, k.half.y * .25f, 0}; } p.body = phys::add(d);
}
void loosen(u32 i, V3 at, V3 push) { // it stood: now it is a thing like others
    auto& p = all[i]; if (p.state == 2) return; if (p.state == 0) { if (moved >= 90) return; p.state = 1; p.was = p.at; moved++; draw::flags(p.obj, 0); body(i, true); } if (p.body) phys::push(p.body, push, at);
}
void shatter(u32 i, V3 dir, Id by) {
    auto& p = all[i]; if (p.state == 2) return; auto& k = kinds_[p.kind]; Pose at = p.state == 1 && p.body ? phys::pose(p.body) : p.at; V3 mid = at * k.mid; if (p.body) phys::drop(p.body); p.body = {}; draw::drop(p.obj); p.obj = {}; if (p.state == 1 && moved) moved--; p.state = 2; p.health = 0;
    f32 size = std::max({k.half.x, k.half.y, k.half.z}); bool wood = k.mat == phys::Mat::Wood || k.mat == phys::Mat::Board, glass = k.mat == phys::Mat::Glass; fx::burst({wood ? fx::Splinters : glass ? fx::Glass : fx::Sparks, mid, norm(dir * .4f + V3{0, 1, 0}), 1.f + size, 0, {}, (u32)k.mat}); fx::burst({fx::Dust, mid, {0, 1, 0}, .5f + size, 0, {}, (u32)k.mat}); matter::bitsOf(k.mat, mid, norm(dir * .6f + V3{0, .8f, 0}), 3, std::min(44u, 8 + u32(k.mass * .5f)), k.half * .7f, at.q);
    ev::send(Broke{makeId(Kind::Structure, i, 0x700), mid, (u32)k.mat, k.mass, by}); ev::send(Noise{by, mid, glass ? 26.f : 34.f, glass ? Noise::Glass : wood ? Noise::Wood : Noise::Metal});
    if (*k.bits && matter::isKind(k.bits)) for (u32 n = 0; n < k.nBits; n++) { V3 off{W.rng.range(-k.half.x, k.half.x), W.rng.range(-k.half.y * .5f, k.half.y), W.rng.range(-k.half.z, k.half.z)}; matter::add(k.bits, {mid + rot(at.q, off * .7f), at.q * axisAngle(V3{0, 1, 0}, W.rng.range(0, TAU))}, dir * W.rng.range(1.f, 3.5f) + V3{0, W.rng.range(1.f, 2.6f), 0}); }
}
void hurt(u32 i, f32 joule, V3 at, V3 dir, Id by) { if (i >= all.size() || all[i].state == 2) return; auto& p = all[i]; auto& k = kinds_[p.kind]; p.health -= joule; if (p.health <= 0) { shatter(i, dir, by); return; } f32 kick = std::sqrt(std::max(0.f, joule) * 2 * .012f); if (kick * 14 > k.mass * .25f || k.hung || joule > 900) loosen(i, at, dir * std::min(kick * 2.2f, k.mass * 3)); }
}
std::span<const WalkBox> walkBoxes() { return table<WalkBox>("WALL"); } std::span<const WalkFloor> walkFloors() { return table<WalkFloor>("FLOR"); } std::span<const Parked> parked() { return wheels; } std::span<const Clearing> clearings() { return table<Clearing>("CLEA"); }
void propsStart() {
    for (auto& p : all) { draw::drop(p.obj); if (p.body) phys::drop(p.body); } all.clear(); kinds_.clear(); names.clear(); wheels.clear(); moved = 0; auto rows = table<DProp>("PROP"); auto text = block("STRS"); if (rows.empty()) return; u32 lost = 0; all.reserve(rows.size());
    for (auto& r : rows) {
        if (r.name >= text.size()) continue; std::string n((const char*)text.data() + r.name); if (n.rfind("car/", 0) == 0 && (f32)r.y - land::height(r.x, r.z) < .5f) { wheels.push_back({std::string_view((const char*)text.data() + r.name), placed(r)}); continue; } u32 k = 0; while (k < names.size() && names[k] != n) k++;
        if (k == names.size()) {
            Kind_ q; q.model = res::model(n.find('/') == n.npos ? "prop/" + n : n); if (q.model) { auto& b = res::get(q.model).box; q.half = max3(b.half(), V3{.015f, .015f, .015f}); q.mid = b.mid(); } f32 vol = 8 * q.half.x * q.half.y * q.half.z; q.mass = clampf(vol * 160, 1, 1500); q.health = clampf(vol * 4000, 200, 40000); if (n.rfind("car/", 0) == 0) { q.mass = 1800; q.health = 60000; q.mat = phys::Mat::Sheet; q.bits = "sheet"; q.nBits = 4; } else if (n.rfind("robot/", 0) == 0) { q.mass = 45; q.health = 2600; q.bits = "wire"; q.nBits = 1; } else q.bits = "";
            for (auto& w : KNOWN) if (n == w.name) { q.mass = w.mass; q.health = w.health; q.mat = w.mat; q.bits = w.bits; q.nBits = w.n; q.hung = w.hung; } q.bodyless = false; kinds_.push_back(q); names.push_back(n); if (!q.model) lost++;
        }
        Prop p; p.kind = k; p.home = p.at = p.was = placed(r); p.health = kinds_[k].health; all.push_back(p);
    }
    for (u32 i = 0; i < all.size(); i++) { auto& p = all[i]; auto& k = kinds_[p.kind]; if (!k.model) { p.state = 2; continue; } p.obj = draw::add(k.model, p.at, {1, 1, 1}, draw::Still); body(i, false); }
    LOG("furniture: %zu pieces of %zu kinds, %u kinds without a model", all.size(), names.size(), lost);
}
void propsStep() {
    if (all.empty()) return;
    auto mine = [&](Id o) { return kindOf(o) == Kind::Structure && ((o.v >> 16) & 0xfff) == 0x700 && indexOf(o) < all.size(); };
    ev::each<Hit>([&](const Hit& h) { if (mine(h.on)) hurt(indexOf(h.on), h.joule, h.at, h.dir, h.by); });
    ev::each<Blast>([&](const Blast& b) { f32 r = 5.5f * std::cbrt(std::max(.01f, b.kg)); u32 most = 24; for (u32 i = 0; i < all.size() && most; i++) { auto& p = all[i]; if (p.state == 2) continue; auto& k = kinds_[p.kind]; V3 m = (p.state == 1 && p.body ? phys::pose(p.body) : p.at) * k.mid; f32 d = len(m - b.at); if (d > r) continue; f32 f = sq(1 - d / r); V3 dir = norm(m - b.at + V3{0, .35f * d + .1f, 0}); most--; p.health -= f * b.kg * 5200 * (k.half.x * k.half.y + k.half.y * k.half.z) * 4; if (p.health <= 0) shatter(i, dir, b.by); else if (f * b.kg * 900 > k.mass * 2) loosen(i, m, dir * std::min(k.mass * 9, f * b.kg * 1500)); } });
    for (auto& t : phys::touches()) { if (t.impulse < 45) continue; for (int e = 0; e < 2; e++) { phys::Body a = e ? t.b : t.a, o = e ? t.a : t.b; Id w = phys::owner(a); if (!mine(w)) continue; f32 v = e ? t.va : t.vb; if (v < 1.2f) continue; Id by = phys::owner(o); V3 n = t.normal * (e ? 1.f : -1.f); u32 i = indexOf(w); auto& k = kinds_[all[i].kind]; if (t.impulse > 260 && t.impulse > k.health * .35f) shatter(i, n * -1.f, by); else if (all[i].state == 0) loosen(i, t.at, n * -std::min(t.impulse * .3f, k.mass * 2)); } }
}
// furniture of the halls is drawn only for an eye that may see it, like the halls themselves (farm.cpp, showDeep)
static void showBelow() {
#ifdef HALLS_BELOW
    if (!deep::any()) return; V3 e = draw::camera().at.p; bool in = deep::under(e);
    for (auto& p : all) { if (p.state == 2 || !p.obj || !p.below) continue; if (p.below == 2) { p.below = deep::under(p.home.p + V3{0, .1f, 0}); if (!p.below) continue; } f32 dx = p.at.p.x - e.x, dz = p.at.p.z - e.z, d = dx * dx + dz * dz, up = std::abs(p.at.p.y - e.y); bool off = in ? d > 52 * 52 || up > 14 : d > 10 * 10 || up > 13; if (off != p.far_) { p.far_ = off; draw::show(p.obj, !off); } }
#endif
}
void propsShow(f32) { showBelow(); if (!moved) return; for (auto& p : all) if (p.state == 1 && p.body && p.obj) draw::move(p.obj, phys::shown(p.body)); }
u32 propsStanding() { u32 n = 0; for (auto& p : all) n += p.state == 0; return n; } u32 propsMoved() { return moved; }
void propsSave(Out& o) { u32 n = 0; for (auto& p : all) n += p.state != 0 || p.health < kinds_[p.kind].health; o.put((u32)all.size()); o.put(n); for (u32 i = 0; i < all.size(); i++) { auto& p = all[i]; if (!p.state && p.health >= kinds_[p.kind].health) continue; o.put(i); o.put(p.state); o.put(p.health); o.put(p.state == 1 && p.body ? phys::pose(p.body) : p.at); } }
void propsLoad(In& in) {
    u32 many = in.get<u32>(), n = in.get<u32>(); if (in.bad || many != all.size() || n > many) { in.bad = true; return; } propsStart();
    for (u32 q = 0; q < n && !in.bad; q++) { u32 i = in.get<u32>(); u8 s = in.get<u8>(); f32 h = in.get<f32>(); Pose at = in.get<Pose>(); if (i >= all.size() || s > 2) { in.bad = true; return; } auto& p = all[i]; if (!kinds_[p.kind].model) continue; p.health = h; if (s == 2) { if (p.body) phys::drop(p.body); p.body = {}; draw::drop(p.obj); p.obj = {}; p.state = 2; } else if (s == 1) { p.state = 1; p.at = at; moved++; draw::flags(p.obj, 0); body(i, true); draw::jump(p.obj, at); } }
}
}
