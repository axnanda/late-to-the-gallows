// The voice of what gives way. Every crack, groan, slide and landing is told once as an event (game/events.h, Wreck) for dust and ears, and gets its sound here: wood groans, tin rattles, brick rumbles. Few at a time, the loudest first come.
#include "inner.h"
#include "bits.h"
#include "../land/land.h"
#include "../mind/mind.h"
#include "../platform/platform.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../cars/cars.h"
#include "../snd/snd.h"
namespace matter {
namespace {
struct Tremble { f32 k = 0, t = 9; } tremble; f64 lastOf[7][3]; f32 busy;
u32 familyOf(u32 m) { switch ((Mat)m) { case Mat::Sheet: case Mat::Metal: return 1; case Mat::Brick: case Mat::Concrete: case Mat::Rock: case Mat::Glass: return 2; default: return 0; } }
void sound(const char* n, V3 at, f32 gain, f32 pitch, f32 delay = 0) { snd::Play p; p.at = at; p.gain = gain; p.pitch = pitch; p.vary = .14f; p.delay = delay; snd::play(n, p); }
}
void ruinStart() { tremble = {}; busy = 0; for (auto& a : lastOf) for (auto& b : a) b = -99; }
void shake(V3 at, f32 kg, f32 v) { f32 k = clampf(std::sqrt(kg * std::max(v, 1.f)) / 90) * clampf(1 - dist(at, player::me().p) / 26); if (k < .06f) return; if (tremble.t > .5f || k > tremble.k) tremble = {k, 0}; plat::rumble({k * .7f, k * .3f, 0, 0}); }
void ruinStep() { busy = std::max(0.f, busy - W.dt); if (tremble.t < .7f) { f32 e = std::exp(-tremble.t * 5.5f) * tremble.k; player::kick(.014f * e * std::sin(tremble.t * 58), .009f * e * std::sin(tremble.t * 43 + 1), 0); tremble.t += W.dt; } }
void wreck(const Wreck& w) {
    if (!isPlace(w.at)) return; ev::send(w); f32 d = dist(w.at, player::me().p); if (d > 260) return; u32 f = familyOf(w.material); f32 big = clampf(std::cbrt(w.mass) / 7, .12f, 1.6f); static constexpr f32 again[7] = {.35f, .06f, .25f, .07f, .30f, .20f, .10f}; if (W.time - lastOf[w.what][f] < again[w.what] && big < 1) return; if (busy > 1.2f && w.what != Wreck::GivesWay) return; lastOf[w.what][f] = W.time; busy += .12f; f32 deep = clampf(1.35f - .38f * big, .6f, 1.4f);
    switch (w.what) {
    case Wreck::Creak: sound(f == 1 ? "creak_metal" : big > .55f ? "creak_big" : "creak_wood", w.at, .55f + .8f * big, deep); if (big > .7f) sound("trunk_creak", w.at, .6f * big, deep * .9f, .25f); break;
    case Wreck::Crack: sound(f == 1 ? "creak_metal" : f == 2 ? "break_stone_s" : big > .5f ? "break_wood_m" : "break_wood_s", w.at, .4f + .6f * big, deep); break;
    case Wreck::GivesWay: sound(f == 1 ? "sheet_l" : f == 2 ? "break_stone_l" : "break_wood_l", w.at, .6f + .6f * big, deep); if (big > .5f) sound(f == 1 ? "creak_metal" : "creak_big", w.at, .8f * big, deep * .92f, .06f); break;
    case Wreck::Lands: sound(f == 1 ? w.mass > 12 ? "sheet_l" : "sheet_m" : f == 2 ? big > .6f ? "stone_l" : "stone_m" : big > .6f ? "wood_l" : "wood_m", w.at, clampf(.25f + .10f * w.speed + .5f * big, .2f, 1.8f), deep); if (big > .55f && w.speed > 3) { sound("body_l", w.at, .7f * big, deep * .8f); sound(f == 1 ? "debris_metal" : f == 2 ? "debris_stone" : "debris_wood", w.at, .8f * big, 1, .16f); shake(w.at, w.mass, w.speed); } break;
    case Wreck::Buckles: sound(big > .4f ? "sheet_l" : "sheet_m", w.at, .5f + .5f * big, deep); sound("creak_metal", w.at, .4f, 1.1f, .08f); break;
    case Wreck::Swings: sound(f == 1 ? "creak_metal" : "creak_wood", w.at, .5f + .4f * big, deep * 1.1f, .15f); break;
    case Wreck::Crumbles: sound(big > .5f ? "break_stone_l" : "break_stone_s", w.at, .4f + .6f * big, deep); sound("debris_stone", w.at, .35f + .5f * big, 1, .12f); break; }
}
// something heavy strikes somebody: a roof on a guard, a wall on the player, a beam on a car
bool falls(Id who, V3 at, V3 dir, f32 mass, f32 v, f32 impulse, Id by) {
    f32 E = std::min(.5f * mass * v * v, sq(impulse) / (2 * std::max(mass, .1f))); if (v < 2.2f || E < 40) return false; E = std::min(E, 1400.f); switch (kindOf(who)) { case Kind::Person: mind::hurt(who, -1, E, at, dir, by); break; case Kind::Robot: case Kind::Drone: case Kind::Dog: robots::hurt(who, -1, E, at, dir, by); break; case Kind::Player: player::hurt(at.y > player::me().p.y + 1.45f ? player::Zone::Head : player::Zone::Chest, std::min(E * .45f, 420.f), at, dir, by); player::shove(flat(dir) * std::min(v, 5.f)); break; case Kind::Car: cars::struck(who, at, dir, std::min(.5f * mass * v * v, 9000.f), by); break; default: return false; } return true;
}
}
