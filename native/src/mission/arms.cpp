// Weapons that lie about: in the back of the van, beside those who fell, against the walls of the farm. X takes one, and what he carries in that place lies there instead.
#include "inside.h"
#include "../cars/cars.h"
#include "../farm/farm.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../phys/phys.h"
#include "../render/draw.h"
#include "../ui/ui.h"
namespace mission {
namespace {
enum class On : u8 { None, Van, Wall, Ground, Fallen };
struct Lies { On on = On::None; u32 turn = 0 /* the oldest of the fallen makes room */; guns::Handful h; Pose at /* in the van: its own frame */; };
constexpr u32 MOST = 64; constexpr f32 BED = .635f /* the floor of the van */, WALL = -.90f /* its wall of tools */; constexpr V3 TRAY{.16f, 1.0f, 2.65f} /* the tray that comes out between the back doors: middle, top, edge */;
Lies lie[MOST]; draw::Obj seen_[MOST]; u8 drawn_[MOST] /* 0 nothing made, 1 hidden, 2 shown */; u32 turns; bool told, laid; Loadout chosen; bool haveChosen;
enum Code : u32 { TakeIt = 0x4d0100, TakeRounds, LayDown };

const guns::Spec* specOf(const Lies& l) { return l.on != On::None && l.h.c.spec < guns::all().size() ? &guns::all()[l.h.c.spec] : nullptr; }
std::string_view board(std::string_view k) { static constexpr std::string_view also[][2] = {{"m4", "carbine"}, {"xbow", "crossbow"}, {"pipe", "longpipe"}, {"belt", "beltgun"}, {"at20", "the20"}, {"sling", "slingshot"}, {"wreck", "bar"}, {"gl", "forty"}}; for (auto& n : also) if (k == n[0]) return n[1]; return k; }   // the names of the board in the van
Pose vanAt() { auto* v = cars::find(cars::van()); return v ? v->at : Pose{}; }
Box boxOf(const guns::Spec& s) { if (auto id = s.model.empty() ? 0 : res::model(s.model)) { Box b = res::get(id).box; if (b.half().z > .04f && b.half().z < 2) return b; } Box b; b.add({-.03f, -.12f, -s.length * .7f}); b.add({.03f, .08f, s.length * .3f}); return b; }
// flat on its side at a height, the muzzle along yaw; upright against a wall, the muzzle up and a little to the wall
Pose flatAt(const guns::Spec& s, V3 p, f32 yaw) { Box b = boxOf(s); Quat q = axisAngle({0, 1, 0}, yaw) * axisAngle({0, 0, 1}, PI * .5f); V3 m = b.mid(); return {p + V3{0, b.half().x, 0} - rot(q, m), q}; }
Pose leanAt(const guns::Spec& s, V3 foot, f32 yaw) { Box b = boxOf(s); Quat q = axisAngle({0, 1, 0}, yaw) * axisAngle({1, 0, 0}, 1.44f); V3 f = rot(axisAngle({0, 1, 0}, yaw), {0, 0, -1}); f32 low = 1e9f, front = -1e9f; for (int i = 0; i < 8; i++) { V3 w = rot(q, {i & 1 ? b.hi.x : b.lo.x, i & 2 ? b.hi.y : b.lo.y, i & 4 ? b.hi.z : b.lo.z}); low = std::min(low, w.y); front = std::max(front, dot(w, f)); } return {foot - V3{0, low, 0} - f * front, q}; }

u32 freeOne() { u32 old = NONE; for (u32 i = 0; i < MOST; i++) { if (lie[i].on == On::None) return i; if (lie[i].on == On::Fallen && (old == NONE || lie[i].turn < lie[old].turn)) old = i; } return old; }
u32 put(On on, const guns::Handful& h, const Pose& at) { if (h.c.spec >= guns::all().size()) return NONE; u32 i = freeOne(); if (i == NONE) return NONE; lie[i] = {on, ++turns, h, at}; return i; }
Box about(const guns::Spec& s, const Pose& p) { Box b = boxOf(s), o; for (int i = 0; i < 8; i++) o.add(p * V3{i & 1 ? b.hi.x : b.lo.x, i & 2 ? b.hi.y : b.lo.y, i & 4 ? b.hi.z : b.lo.z}); return o; }
bool rackPlace(const guns::Spec& s, Pose& out) { // on the tray between the back doors, across; what is longer or finds no room hangs on the wall of tools; then the floor behind the tray
    auto room = [&](const Pose& p) { Box a = about(s, p); for (auto& l : lie) if (auto* o = l.on == On::Van ? specOf(l) : nullptr) { Box b = about(*o, l.at); if (a.lo.x < b.hi.x - .01f && b.lo.x < a.hi.x - .01f && a.lo.y < b.hi.y - .01f && b.lo.y < a.hi.y - .01f && a.lo.z < b.hi.z - .01f && b.lo.z < a.hi.z - .01f) return false; } out = p; return true; };
    V3 h = boxOf(s).half(); if (h.z < .60f) for (f32 z = TRAY.z - h.y; z - h.y > TRAY.z - .68f; z -= .03f) if (room(flatAt(s, {TRAY.x, TRAY.y, z}, PI * .5f))) return true;
    V3 m = boxOf(s).mid(); for (f32 y = 1.20f + h.y; y + h.y < 1.88f; y += .03f) if (room({V3{WALL + .015f + .2f * (y + h.y - 1.2f) /* the side leans in: the long guns stood out through it */ + h.x, y, std::max(2.42f - h.z, .22f + h.z)} - m, {}})) return true;
    for (int layer = 0; layer < 3; layer++) for (f32 x = -.36f + h.y; x + h.y < .36f; x += .04f) if (room(flatAt(s, {x, BED + .15f * f32(layer), 1.9f - h.z}, 0))) return true; return false;
}
void tidy() { // the board, the weight in the van and the hands say the same
    if (!S.bare) { auto& l = loadout(); auto& r = guns::mine(); for (u32 k = 0; k < 3; k++) { std::string_view n = r.slot[k].spec < guns::all().size() ? board(guns::all()[r.slot[k].spec].key) : std::string_view{}; if (std::string_view(l.gun[k]).substr(0, l.gun[k].find('+')) != n) l.gun[k] = n; } l.truck.clear(); for (auto& o : lie) if (o.on == On::Van) if (auto* s = specOf(o)) l.truck.emplace_back(board(s->key)); guns::agree(); }
    f32 kg = 0; for (auto& o : lie) if (o.on == On::Van) if (auto* s = specOf(o)) kg += s->kg; cars::carry(cars::van(), 0x726d61, kg, {0, .8f, 1.6f});
}
u32 slotFor(const guns::Spec& s) { auto& r = guns::mine(); if (s.place == 1) return 1; if (s.place == 2) return 2; return r.slot[0].spec == NONE ? 0 : r.slot[2].spec == NONE ? 2 : r.now == 2 ? 2 : 0; }
V3 where(const Lies& l) { Pose p = l.on == On::Van ? vanAt() * l.at : l.at; auto* s = specOf(l); return s ? p * boxOf(*s).mid() : p.p; }
bool sameRounds(const guns::Spec& a, const guns::Spec& b) { auto fam = [](const guns::Spec& s) { return s.key == "guard" || s.key == "smart" ? std::string_view("m4") : std::string_view(s.key); }; return a.tool == guns::Tool::None && !a.once && fam(a) == fam(b); }
i32 feeds(const Lies& l, const guns::Spec& s) { for (int k = 0; k < 3; k++) if (u32 n = guns::mine().slot[k].spec; n < guns::all().size() && sameRounds(s, guns::all()[n])) { u32 all_ = l.h.c.inMag; for (u32 x : l.h.spareOf) all_ += x; return all_ ? k : -1; } return -1; }

void actArms(const player::Offer& o) {
    u32 code = o.code & 0xffffff, i = o.code >> 24; auto& r = guns::mine(); V3 me = player::me().p; X.acts++; X.lastAct = code;
    if (code == LayDown) { if (r.now > 2) return; auto* s = guns::held(); Pose p; if (!s || !rackPlace(*s, p)) { ui::note("The van is full.", 3); return; } put(On::Van, guns::lift(r.now), p); u32 n = 3; for (u32 k = 0; k < 3; k++) if (r.slot[k].spec != NONE) { n = k; break; } guns::need(n); }
    else { if (i >= MOST) return; Lies& l = lie[i]; auto* s = specOf(l); if (!s || dist2(where(l), me) > 25) return;
        if (code == TakeRounds) { i32 k = feeds(l, *s); if (k < 0) return; bool one = guns::all()[r.slot[k].spec].key == s->key; r.spareOf[k][0] += l.h.c.inMag + (one ? l.h.spareOf[0] : l.h.spareOf[0] + l.h.spareOf[1]); if (one) for (int q = 1; q < 4; q++) r.spareOf[k][q] += l.h.spareOf[q]; l.h.c.inMag = 0; for (auto& x : l.h.spareOf) x = 0; }
        else { // one goes, one comes: what he carried lies where this one lay
            u32 k = slotFor(*s); guns::Handful mine = guns::lift(k), its = l.h; Lies was = l; Pose old = l.at; auto* m = mine.c.spec < guns::all().size() ? &guns::all()[mine.c.spec] : nullptr;
            if (m) { l.h = mine; if (was.on == On::Van) { l.on = On::None; Pose p; if (!rackPlace(*m, p)) p = old; l.on = On::Van; l.at = p; } else if (was.on == On::Wall) { V3 f = rot(old.q, {0, 0, -1}); (void)f; Box b = boxOf(*s), n = boxOf(*m); V3 a = old * V3{b.mid().x, b.mid().y, b.hi.z}, c = Pose{{}, old.q} * V3{n.mid().x, n.mid().y, n.hi.z}; l.at = {a - c, old.q}; } else l.at = flatAt(*m, where(was) - V3{0, boxOf(*s).half().x, 0}, 1.2f + f32(turns)); } else l = {};
            guns::stow(k, its); guns::need(k); }
        if (seen_[i]) { draw::drop(seen_[i]); seen_[i] = {}; drawn_[i] = 0; } }
    tidy(); ev::send(Noise{W.player, me + V3{0, .9f, 0}, 6, Noise::Metal});
}
void offerIt(const char* verb, const char* what, V3 at, u32 code, u32 i, f32 secs) { player::Offer o; o.verb = verb; o.what = what; o.on = makeId(Kind::Structure, 0xe000 + i + (code == TakeRounds ? MOST : 0)); o.at = at; o.seconds = secs; o.code = code | i << 24; player::offer(o, actArms); }

// ---- against the walls of the farm and the huts: who lives there has it there
struct Wall { const char *room, *of; const char* key[4]; };
const Wall WALLS[] = {{"parlor", "house", {"lever", "pump", "revolver"}}, {"mudroom", "house", {"wreck", "felling"}}, {"workshop", "shed", {"torch", "sledge"}}, {"woodshed", "shed", {"chainsaw", "felling"}}, {"machineshed", "shed", {"burner", "sledge"}}, {"loft", "barn", {"dmr", "belt"}}, {"barnfloor", "barn", {"gl", "pump"}}, {"rigs", "trailer", {"smart", "jamgun"}}, {"booth", "steel", {"dshot"}}, {"servers", "steel", {"auto12"}},
    {"camp", "cabin", {"bolt", "sling"}}, {"sugar", "house", {"hush", "pump"}}, {"landing", "trailer", {"six", "oneshot"}}, {"tower", "tower", {"fifty"}}, {"tow", "shed", {"xbow", "wreck"}}, {"bridge", "barn", {"pipe"}}};
bool lean(const farm::Room& r, const char* const* keys) { // a piece of free wall wide enough for all of them, no door beside it
    u32 n = 0; while (n < 4 && keys[n]) n++; f32 gap = .24f; V3 c = r.at.p; for (int side = 0; side < 4; side++) { V3 f = rot(r.at.q, side == 0 ? V3{1, 0, 0} : side == 1 ? V3{-1, 0, 0} : side == 2 ? V3{0, 0, 1} : V3{0, 0, -1}), a = {-f.z, 0, f.x}; f32 deep = side < 2 ? r.half.x : r.half.z, wide = side < 2 ? r.half.z : r.half.x;
        for (f32 along : {0.f, .5f, -.5f, .8f, -.8f, .25f, -.25f}) { f32 mid = along * std::max(0.f, wide - gap * f32(n) * .5f - .15f); f32 d[4]{}; V3 foot[4]; bool good = true; for (u32 k = 0; good && k < n; k++) { V3 p = c + a * (mid + (f32(k) - f32(n - 1) * .5f) * gap); auto fl = phys::ray(p + V3{0, -r.half.y + 1.1f, 0}, p + V3{0, -r.half.y - .7f, 0}, phys::World); if (!fl || fl.normal.y < .9f) { good = false; break; } p.y = fl.at.y; f32 h0 = 0, lo = 1e9f; for (f32 h : {.12f, .5f, .9f}) { auto w = phys::ray(p + V3{0, h, 0}, p + V3{0, h, 0} + f * (deep + .6f), phys::World); if (!w || std::abs(w.normal.y) > .3f) { good = false; break; } lo = std::min(lo, w.dist); h0 = std::max(h0, w.dist); } if (!good || h0 - lo > .06f || lo < .5f) { good = false; break; } d[k] = lo; foot[k] = p + f * (lo - .01f); auto near_ = phys::ray(foot[k] - f * .25f + V3{0, .8f, 0}, foot[k] - f * .25f + V3{0, .03f, 0}, phys::World); good = good && !(near_ && near_.at.y > p.y + .05f) && std::abs(d[k] - d[0]) < .06f && farm::doorNear(foot[k], 1.f) < 0; }
            if (!good) continue; f32 yaw = std::atan2(-f.x, -f.z); for (u32 k = 0; k < n; k++) if (auto* s = guns::find(keys[k])) put(On::Wall, guns::fresh(keys[k]), leanAt(*s, foot[k], yaw)); return true; } }
    return false;
}
void lay(V3 p, const char* key, f32 yaw) { auto* s = guns::find(key); if (!s) return; auto g = phys::ray(p + V3{0, 1.2f, 0}, p - V3{0, 1.6f, 0}, phys::World); V3 at = g ? g.at : V3{p.x, land::height(p.x, p.z), p.z}; put(On::Ground, guns::fresh(key), flatAt(*s, at + V3{0, .005f, 0}, yaw)); }
void furnish() { u32 bad = 0; for (auto& w : WALLS) for (auto& r : farm::rooms()) if (r.name == w.room && r.sound == w.of) { if (!lean(r, w.key)) { bad++; for (int k = 0; k < 4 && w.key[k]; k++) lay(r.at.p + rot(r.at.q, {f32(k) * .3f, 0, 0}) - V3{0, r.half.y - .3f, 0}, w.key[k], .4f + f32(k)); } break; } for (auto& s : farm::spots()) if (s.name == "ammoTruck.narrows") { lay(s.at + V3{1.6f, 0, 1.2f}, "at20", .3f); break; } if (bad) LOG("arms: %u rooms have no free wall, their things lie on the floor", bad); }
}
bool armsAct(const player::Offer& o) { u32 c = o.code & 0xffffff; if (c < TakeIt || c > LayDown) return false; actArms(o); return true; }
void armsStart() { for (u32 i = 0; i < MOST; i++) { lie[i] = {}; if (seen_[i]) draw::drop(seen_[i]); seen_[i] = {}; drawn_[i] = 0; } turns = 0; told = laid = false; }
void armsChosen(bool back) { if (back) { if (haveChosen) loadout() = chosen; } else { chosen = loadout(); haveChosen = true; } }
void armsOut() { // he gets out: what the board says lies in the back of the van now
    armsChosen(false); for (auto& l : lie) if (l.on == On::Van) l = {}; auto keys = loadout().truck; for (auto& k : keys) { if (k.empty()) continue; auto h = guns::fresh(k); Pose p; if (h.c.spec < guns::all().size() && rackPlace(guns::all()[h.c.spec], p)) put(On::Van, h, p); } tidy(); if (!plat::option("bay").empty()) cars::door(cars::van(), 2, true);   // --bay=1: for pictures
}
u32 armsLying(ArmsAt* out, u32 most) { u32 n = 0; for (u32 i = 0; i < MOST && n < most; i++) if (auto* s = specOf(lie[i])) out[n++] = {s, where(lie[i]), lie[i].on == On::Van}; return n; }
void armsStep() {
    if (!laid && !farm::rooms().empty()) { laid = true; furnish(); }
    ev::each<Down>([](const Down& d) { if (kindOf(d.who) != Kind::Person || d.who == W.player) return; auto* m = mind::man(d.who); if (!m || !m->armed) return; const char* key = mind::weaponOf(d.who); /* the one he carried */ auto* s = guns::find(key); if (!s) return; m->armed = false; f32 y = m->yaw; V3 p = m->p + rot(axisAngle({0, 1, 0}, y), {.45f, 0, -.55f}); auto g = phys::ray(p + V3{0, 1.1f, 0}, p - V3{0, 1.2f, 0}, phys::World); if (!g) return; put(On::Fallen, guns::fresh(key), flatAt(*s, g.at + V3{0, .008f, 0}, y + 1.9f)); });
    const auto& P = player::me(); if (P.dead || P.down || P.inCar || P.held) return; auto* van = cars::find(cars::van()); bool open_ = false; V3 inVan{0, 0, 99}; if (van) { inVan = inverse(van->at) * P.p; open_ = std::abs(inVan.x) < 1.7f && inVan.z > 1.2f && inVan.z < 4.4f && (std::abs(inVan.x) < .95f || inVan.z > 2.65f) /* not through its closed side */ && cars::isOpen(van->id, 2); }
    if (van && !told && P.p.y > 0 && len(flat(P.p - van->at.p)) < 14) for (auto& l : lie) if (l.on == On::Van) { told = true; if (!ui::settings().hints) ui::note("Your heavy guns and the saw lie in the open van.", 5); /* with hints on, the line with the button says it (ui/coach.cpp) */ break; }
    V3 eye = player::eyes().p, look = rot(player::eyes().q, {0, 0, -1}); bool any = false;
    for (u32 i = 0; i < MOST; i++) { auto* s = specOf(lie[i]); if (!s) continue; auto& l = lie[i]; if (l.on == On::Van && !open_) continue; V3 at = where(l); if (std::abs(at.y - P.p.y) > 2 || dist2(flat(at), flat(P.p)) > (l.on == On::Van ? 7.3f : 2.6f)) continue; any = true; if (feeds(l, *s) >= 0) offerIt("Take rounds", s->name.c_str(), at + V3{0, .05f, 0}, TakeRounds, i, .5f); bool has = false; for (int k = 0; k < 3; k++) has |= guns::mine().slot[k].spec == l.h.c.spec; if (!has) offerIt("Take", s->name.c_str(), at, TakeIt, i, .35f); }
    (void)any; if (auto* h = open_ ? guns::held() : nullptr) offerIt("Lay down", h->name.c_str(), eye + look * 3.2f, LayDown, 0, .35f);
}
void armsShow() {
    if (!gpu::device()) return; V3 eye = draw::camera().at.p; auto* v = cars::find(cars::van()); Pose van; if (v) van = cars::seatPose(v->id, 0) * inverse(Pose{cars::seats(v->type)[0].at, {}});
    for (u32 i = 0; i < MOST; i++) { auto* s = specOf(lie[i]); if (!s) { if (seen_[i]) draw::drop(seen_[i]); seen_[i] = {}; drawn_[i] = 0; continue; } bool rides = lie[i].on == On::Van; if (rides && !v) continue; Pose at = rides ? van * lie[i].at : lie[i].at; bool on = dist2(at.p, eye) < 60 * 60; if (!on && drawn_[i] != 2) continue; if (!seen_[i]) { if (s->model.empty()) continue; seen_[i] = draw::add(res::model(s->model), at); drawn_[i] = 2; } else if (rides) draw::move(seen_[i], at); if (on != (drawn_[i] == 2)) { draw::show(seen_[i], on); drawn_[i] = on ? 2 : 1; } }
}
void armsSave(Out& o) { o.put(told); o.put(laid); o.put(turns); u32 n = 0; for (auto& l : lie) n += l.on != On::None; o.put(n); for (auto& l : lie) if (l.on != On::None) { o.put(l.on); o.put(l.turn); o.put(l.h); o.put(l.at); } }
void armsLoad(In& i) { armsStart(); told = i.get<bool>(); laid = i.get<bool>(); turns = i.get<u32>(); u32 n = std::min(MOST, i.get<u32>()); for (u32 k = 0; k < n; k++) { lie[k].on = i.get<On>(); lie[k].turn = i.get<u32>(); lie[k].h = i.get<guns::Handful>(); lie[k].at = i.get<Pose>(); if (lie[k].h.c.spec >= guns::all().size()) lie[k] = {}; } if (S.phase != Phase::Van) armsChosen(false); }
}
