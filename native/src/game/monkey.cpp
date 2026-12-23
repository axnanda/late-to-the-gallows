#include "monkey.h"
#include "../cars/cars.h"
#include "../core/clock.h"
#include "../core/here.h"
#include "../guns/guns.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../sky/sky.h"
#include "../ui/ui.h"
#include <cmath>
namespace monkey {
namespace {
enum class What : u8 { Fight, Robots, Blow, Farm, Cars, Walk, Wild, Menus, Save, Body, Pocket, Count }; const char* const names[] = {"fight", "robots", "blow things up", "farm", "cars", "walk", "wild", "menus", "save and load", "another body", "pockets"};
struct Scene { What what = What::Walk; f64 left = 0; u32 n = 0; Id at; bool turn = false; f32 far_ = 10; };
Rng R{1}; Scene s; Pad p; Input in; f64 whole; bool began; f32 hold; std::string gun; std::vector<u8> kept;
f32 yawTo(V3 from, V3 to) { return std::atan2(from.x - to.x, from.z - to.z); }
void stand(V3 q, V3 look) { q.y = land::height(q.x, q.z); player::teleport(q, yawTo(q, look)); }
bool where(Id i, V3& at) { if (auto* m = mind::man(i)) { at = m->p; return true; } if (auto* r = robots::find(i)) { at = r->p; return true; } if (auto* c = cars::find(i)) { at = c->at.p; return true; } return false; }
void before(V3 at, f32 far_) { f32 a = R.range(-PI, PI); stand(at + V3{std::sin(a) * far_, 0, std::cos(a) * far_}, at); }
void arm(bool loud) {
    auto& all = guns::all(); if (all.empty()) return; const guns::Spec* g = nullptr; for (int i = 0; i < 40; i++) { g = &all[R.below((u32)all.size())]; if (!loud || g->launcher || g->blast > 0 || g->fire > 0 || i > 30) break; } gun = g->key; if (R.chance(.5f)) gun += "+" + std::string(guns::sights()[R.below((u32)guns::sights().size())].key); if (R.chance(.4f)) gun += "+" + std::string(guns::muzzles()[R.below((u32)guns::muzzles().size())].key);
    u32 slot = g->place >= 3 ? R.below(3) : g->place; guns::give(gun, slot, 20 + R.below(200)); guns::need(slot);
}
void next() {
    s.n++; s.what = What(R.below((u32)What::Count)); s.left = R.range(4, 14); s.at = {}; s.turn = false; p = {}; p.on = true; gun.clear(); hold = 0;
    if (ui::blocks()) ui::close();
    if (!game::running() || W.over || player::me().dead || R.chance(.03f)) { u32 seed = R.below(1000) + 1; Hard h = Hard(R.below(4)); u32 k = R.below(4); LOG("monkey: scene %u: a new evening, seed %u, way %u", s.n, seed, k); if (k == 0 && game::running()) mission::restart(R.chance(.5f)); else game::startMission(seed, h); ui::close(); if (k != 1) mission::leaveVan(); else ui::open(ui::Screen::Van); if (R.chance(.4f)) W.hour = R.range(16, 24); }
    char more[160] = ""; bool inVan = ui::screen() == ui::Screen::Van; if (inVan) s.what = What::Menus;
    switch (s.what) {
    case What::Fight: { auto& m = mind::men(); if (m.empty()) break; auto& o = m[R.below((u32)m.size())]; s.at = o.id; s.far_ = R.range(1, 50); before(o.p, s.far_); arm(R.chance(.2f)); s.turn = true; snprintf(more, sizeof more, "man %u from %.0f m", indexOf(o.id), s.far_); break; }
    case What::Robots: { auto& m = robots::all(); if (m.empty()) break; auto& o = m[R.below((u32)m.size())]; s.at = o.id; s.far_ = R.range(1, 40); before(o.p, s.far_); arm(R.chance(.3f)); s.turn = true; snprintf(more, sizeof more, "machine %u, kind %u, from %.0f m", indexOf(o.id), (u32)o.type, s.far_); break; }
    case What::Blow: arm(true); if (R.chance(.6f)) stand({-80 + R.range(-60, 60), 0, 400 + R.range(-60, 60)}, {-80, 0, 400}); for (u32 i = R.below(4); i--;) { V3 at = player::me().p + V3{R.range(-14, 14), 0, R.range(-14, 14)}; at.y = land::height(at.x, at.z) + R.range(0, 2); f32 kg = R.range(.05f, 4); guns::explode(at, kg, R.range(0, 3), W.player); snprintf(more, sizeof more, "blast %.1f at %.0f,%.1f,%.0f", kg, at.x, at.y, at.z); } break;
    case What::Farm: stand({-80 + R.range(-50, 50), 0, 400 + R.range(-50, 50)}, {-80, 0, 400}); arm(R.chance(.5f)); break;
    case What::Cars: { auto& c = cars::all(); if (c.empty()) break; auto& o = c[R.below((u32)c.size())]; s.at = o.id; before(o.at.p, R.range(1.2f, 4)); if (R.chance(.6f)) player::enter(o.id, (i32)R.below(2)); else { arm(R.chance(.5f)); s.turn = true; } snprintf(more, sizeof more, "car %u, kind %u", indexOf(o.id), (u32)o.type); break; }
    case What::Save: kept = game::save(); s.left = R.range(1, 5); if (R.chance(.7f) && !kept.empty()) { LOG("monkey: loads what it has just saved"); if (!game::load(kept)) WARN("monkey: its own save does not load"); } break;
    case What::Body: { auto b = player::build(); b.height = R.range(1.52f, 2.03f); b.muscle = R.f(); b.fat = R.f(); b.left = R.chance(.5f); b.age = R.range(18, 70); player::setBuild(b); player::write().third = R.chance(.5f); arm(false); break; }
    case What::Walk: if (R.chance(.5f)) stand({R.range(-900, 900), 0, R.range(-900, 900)}, {-80, 0, 400}); break;
    default: break;
    }
    if (R.chance(.15f)) player::write().third = !player::me().third;
    if (R.chance(.05f)) { Weather w = W.weather; w.rain = R.f(); w.fog = R.f(); w.cloud = R.f(); w.windSpeed = R.range(0, 14); sky::setWeather(w, 0); }
    auto& m = player::me(); LOG("monkey: scene %u, %.1f min, hour %.2f: %s, %s%s%s, at %.0f,%.1f,%.0f%s", s.n, whole / 60, W.hour, names[(u32)s.what], more, gun.empty() ? "" : " with ", gun.c_str(), m.p.x, m.p.y, m.p.z, m.third ? ", from behind" : "");
}
}
bool on() { static const bool b = plat::option("monkey") != ""; return b; }
Input hands(const Input& real, f64 dt) {
    if (!began) { began = true; R = Rng((u32)atoi(plat::option("monkey").c_str()) * 7919ull + 17); } whole += dt; here::scene = s.n;
    if ((s.left -= dt) <= 0) next();
    if (ui::screen() == ui::Screen::Ask) ui::close();                    // not part of what it tries
    in = {}; in.focused = true; in.padLast = true; static const u32 play[] = {PadA, PadB, PadX, PadY, PadLB, PadRB, PadL3, PadR3, PadDown, PadLeft, PadRight}; const bool menu = ui::screen() != ui::Screen::None; f32 q = f32(dt * 60);
    auto maybe = [&](f32 aStep) { return R.chance(1 - std::pow(1 - aStep, q)); };
    if (hold > 0) hold -= (f32)dt; else p.buttons = 0; if (maybe(.05f)) { p.buttons = menu && R.chance(.2f) ? u32(PadUp) : play[R.below(countOf(play))]; if (R.chance(.15f)) p.buttons |= play[R.below(countOf(play))]; hold = R.chance(.7f) ? .05f : R.range(.2f, 2.5f); }
    if (maybe(.02f)) { f32 a = R.range(-PI, PI), l = R.chance(.3f) ? 0 : R.range(.2f, 1); p.l = {std::sin(a) * l, std::cos(a) * l}; } if (maybe(.03f)) p.r = R.chance(.5f) ? V2{} : V2{R.range(-1, 1), R.range(-.6f, .6f)}; if (maybe(.02f)) p.lt = R.chance(.5f) ? 1.f : R.f();
    const bool shoots = s.what == What::Fight || s.what == What::Robots || s.what == What::Blow || s.what == What::Farm || s.what == What::Cars; if (maybe(shoots ? .12f : .03f)) p.rt = p.rt > .5f ? 0.f : 1.f;
    if (s.what == What::Menus) { if (maybe(.01f)) p.buttons |= R.chance(.5f) ? PadMenu : PadView; if (maybe(.003f)) { static const ui::Screen go[] = {ui::Screen::Pause, ui::Screen::Map, ui::Screen::Notebook, ui::Screen::Options, ui::Screen::Phone, ui::Screen::Credits, ui::Screen::None}; if (ui::screen() != ui::Screen::Van) { auto g = go[R.below(countOf(go))]; if (g == ui::Screen::None) ui::close(); else ui::open(g); } } }
    if (s.what == What::Wild) { if (maybe(.2f)) p.buttons ^= 1u << R.below(14); if (!menu) p.buttons &= ~(u32)PadUp; if (maybe(.1f)) p.l = {R.range(-1.2f, 1.2f), R.range(-1.2f, 1.2f)}; if (maybe(.1f)) p.r = {R.range(-1, 1), R.range(-1, 1)}; if (maybe(.02f)) in.focused = false; hold = .1f; }
    if (s.what == What::Pocket && maybe(.05f)) { static const u32 pocket[] = {PadLeft, PadRight, PadLB, PadLB | PadRB, PadX, PadDown}; p.buttons = pocket[R.below(countOf(pocket))]; hold = R.range(.05f, 1.2f); }
    if (V3 at; s.turn && s.at && !menu && where(s.at, at)) { Pose e = player::eyes(); V3 d = at + V3{0, 1, 0} - e.p; f32 dy = wrapAngle(std::atan2(-d.x, -d.z) - player::me().yaw), dp = std::atan2(d.y, std::sqrt(d.x * d.x + d.z * d.z)) - player::me().pitch; p.r = {clampf(-dy * 3, -1, 1), clampf(dp * 3, -1, 1)}; if (maybe(.01f)) s.turn = false; }
    in.pad = p; in.pad.on = true; (void)real; return in;
}
void after() {
    if (!game::running()) return; auto nan = [](V3 v) { return !isNumber(v.x) || !isNumber(v.y) || !isNumber(v.z); };
    auto one = [&](const char* what, Id id, u32 kind, V3 p, V3 v) { CHECK(!nan(p) && !nan(v), "monkey: %s %u, kind %u, is nowhere: %g %g %g", what, indexOf(id), kind, p.x, p.y, p.z); static u32 told; if ((std::fabs(p.x) > 1100 || std::fabs(p.z) > 1100 || p.y < -150 || p.y > 1500) && told < 12) { told++; WARN("monkey: %s %u, kind %u, has left the world: %.0f %.0f %.0f, %.1f m/s, at %.2f s", what, indexOf(id), kind, p.x, p.y, p.z, len(v), W.time); } };
    auto& m = player::me(); one("the player", W.player, 0, m.p, m.v); CHECK(isNumber(m.yaw) && isNumber(m.pitch) && !nan(player::eyes().p), "monkey: his eyes are nowhere");
    for (auto& a : mind::men()) one("man", a.id, (u32)a.job, a.p, a.v); for (auto& a : robots::all()) one("machine", a.id, (u32)a.type, a.p, a.v), one("the eye of machine", a.id, (u32)a.type, isPlace(a.eye) ? a.p : a.eye, {}); for (auto& a : cars::all()) one("car", a.id, (u32)a.type, a.at.p, {});
}
}
