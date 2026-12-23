// Every number that the doors of the game show, one after the other: f(door, index, field, value). For hashes (same seed = same game), for save and load, for the watch on NaN and on things that leave the world.
#pragma once
#include "../../src/cars/cars.h"
#include "../../src/game/game.h"
#include "../../src/guns/guns.h"
#include "../../src/hack/hack.h"
#include "../../src/matter/matter.h"
#include "../../src/mind/mind.h"
#include "../../src/mission/mission.h"
#include "../../src/phys/phys.h"
#include "../../src/player/player.h"
#include "../../src/robots/robots.h"
#include <algorithm>
namespace bench {
enum Door : u8 { DWorld, DPlayer, DGuns, DCars, DMatter, DMind, DLinks, DRobots, DHack, DMission, DBodies, Doors };
inline const char* const doorName[Doors] = {"world", "player", "guns", "cars", "matter", "mind", "links", "robots", "hack", "mission", "bodies"};
template <class F> void each(F&& f) {
    auto v3 = [&](Door d, u32 i, const char* x, const char* y, const char* z, V3 p) { f(d, i, x, f64(p.x)); f(d, i, y, f64(p.y)); f(d, i, z, f64(p.z)); };
    auto n = [&](Door d, u32 i, const char* name, auto v) { f(d, i, name, f64(v)); };
    { Rng r = W.rng; n(DWorld, 0, "time", W.time); n(DWorld, 0, "hour", W.hour); n(DWorld, 0, "worldSpeed", W.worldSpeed); n(DWorld, 0, "alarm", (int)W.alarm); n(DWorld, 0, "alarmAge", W.alarmAge); n(DWorld, 0, "rng", r.f()); n(DWorld, 0, "cloud", W.weather.cloud); n(DWorld, 0, "rain", W.weather.rain); n(DWorld, 0, "wind", W.weather.windSpeed); n(DWorld, 0, "windDir", W.weather.windDir); n(DWorld, 0, "wetness", W.weather.wetness); n(DWorld, 0, "sunLux", W.sunLux); n(DWorld, 0, "over", W.over); }
    { auto& s = player::me(); v3(DPlayer, 0, "p.x", "p.y", "p.z", s.p); v3(DPlayer, 0, "v.x", "v.y", "v.z", s.v); n(DPlayer, 0, "yaw", s.yaw); n(DPlayer, 0, "pitch", s.pitch); n(DPlayer, 0, "stance", s.stance); n(DPlayer, 0, "strength", s.strength); n(DPlayer, 0, "blood", s.blood); n(DPlayer, 0, "breath", s.breath); n(DPlayer, 0, "warmth", s.warmth); n(DPlayer, 0, "coreC", s.coreC); n(DPlayer, 0, "wet", s.wet); n(DPlayer, 0, "mud", s.mud); n(DPlayer, 0, "noise", s.noise); n(DPlayer, 0, "dazed", s.dazed); n(DPlayer, 0, "aiming", s.aiming); n(DPlayer, 0, "load", s.load); n(DPlayer, 0, "wounds", s.wounds.size()); n(DPlayer, 0, "inCar", s.inCar.v); n(DPlayer, 0, "dead", s.dead); n(DPlayer, 0, "held", s.held); }
    { auto& g = guns::mine(); n(DGuns, 0, "now", g.now); n(DGuns, 0, "raise", g.raise); n(DGuns, 0, "reload", g.reload); n(DGuns, 0, "wait", g.wait); for (u32 i = 0; i < 4; i++) { n(DGuns, i, "spec", g.slot[i].spec); n(DGuns, i, "inMag", g.slot[i].inMag); n(DGuns, i, "spare", g.slot[i].spare); n(DGuns, i, "heat", g.slot[i].heat); } u32 k = 0; for (auto& c : guns::charges()) { v3(DGuns, 100 + k, "charge.x", "charge.y", "charge.z", c.at); n(DGuns, 100 + k++, "fuse", c.fuse); } }
    { u32 k = 0; for (auto& c : cars::all()) { v3(DCars, k, "p.x", "p.y", "p.z", c.at.p); n(DCars, k, "q.x", c.at.q.x); n(DCars, k, "q.y", c.at.q.y); n(DCars, k, "q.z", c.at.q.z); n(DCars, k, "fuel", c.fuel); n(DCars, k, "engine", c.engine); n(DCars, k, "steer", c.steer); n(DCars, k, "on", c.on); n(DCars, k++, "doors", c.doorsOpen); } }
    { static std::vector<Id> ids; ids.clear(); matter::near({0, 0, 0}, 6000, ids); std::sort(ids.begin(), ids.end(), [](Id a, Id b) { return a.v < b.v; }); u32 k = 0; n(DMatter, 0, "things", ids.size()); for (Id i : ids) if (auto* t = matter::find(i)) { Pose p = t->body ? phys::pose(t->body) : Pose{}; n(DMatter, k, "id", t->id.v); v3(DMatter, k, "p.x", "p.y", "p.z", p.p); n(DMatter, k, "wet", t->wet); n(DMatter, k, "heatC", t->heatC); n(DMatter, k, "fire", t->fire); n(DMatter, k++, "health", t->health); } }
    { u32 k = 0; for (auto& m : mind::men()) { v3(DMind, k, "p.x", "p.y", "p.z", m.p); n(DMind, k, "yaw", m.yaw); n(DMind, k, "alive", m.alive); n(DMind, k, "down", m.down); n(DMind, k, "tied", m.tied); n(DMind, k, "nerve", m.nerve); n(DMind, k, "sure", m.sure); n(DMind, k, "knows", (int)m.knows); n(DMind, k++, "seat", m.seat); } V3 at{}; n(DMind, 1000, "guess", mind::guess(at)); n(DMind, 1000, "theory", (int)mind::theory()); }
    { u32 k = 0; for (auto& a : mind::nodes()) { v3(DLinks, k, "at.x", "at.y", "at.z", a.at); n(DLinks, k, "trust", a.trust); n(DLinks, k, "power", a.power); n(DLinks, k++, "state", (int)a.state); } k = 0; for (auto& l : mind::links()) { n(DLinks, 1000 + k, "quality", l.quality); n(DLinks, 1000 + k, "alive", l.alive); n(DLinks, 1000 + k, "beads", l.beads.size()); for (auto& b : l.beads) n(DLinks, 1000 + k, "bead.t", b.t); k++; } }
    { u32 k = 0; for (auto& m : robots::all()) { v3(DRobots, k, "p.x", "p.y", "p.z", m.p); v3(DRobots, k, "v.x", "v.y", "v.z", m.v); n(DRobots, k, "q.y", m.q.y); n(DRobots, k, "q.w", m.q.w); n(DRobots, k, "drive", (int)m.drive); n(DRobots, k, "battery", m.battery); n(DRobots, k, "health", m.health); n(DRobots, k++, "sure", m.sure); } }
    { auto& d = hack::deck(); n(DHack, 0, "up", d.up); n(DHack, 0, "battery", d.battery); n(DHack, 0, "link", d.link); n(DHack, 0, "lock", d.lock); n(DHack, 0, "patience", d.patience); n(DHack, 0, "power", d.power); n(DHack, 0, "clips", d.clips); }
    { auto& s = mission::now(); n(DMission, 0, "phase", (int)s.phase); n(DMission, 0, "legs", s.legs); n(DMission, 0, "hasDrive", s.hasDrive); n(DMission, 0, "hoursSigned", s.hoursSigned); n(DMission, 0, "night", s.night); n(DMission, 0, "away", s.away); }
    { static std::vector<phys::Body> bs; struct R { u32 owner; V3 p, v; }; static std::vector<R> r; bs.clear(); r.clear(); phys::around({0, 0, 0}, 6000, bs, phys::Moving | phys::Small); for (auto b : bs) r.push_back({phys::owner(b).v, phys::pose(b).p, phys::vel(b)}); std::sort(r.begin(), r.end(), [](const R& a, const R& b) { return a.owner != b.owner ? a.owner < b.owner : a.p.x != b.p.x ? a.p.x < b.p.x : a.p.z != b.p.z ? a.p.z < b.p.z : a.p.y < b.p.y; }); n(DBodies, 0, "moving", r.size()); u32 k = 0; for (auto& x : r) { n(DBodies, k, "owner", x.owner); v3(DBodies, k, "p.x", "p.y", "p.z", x.p); v3(DBodies, k++, "v.x", "v.y", "v.z", x.v); } }
}
struct Hashes { u64 h[Doors]; bool operator==(const Hashes& o) const { return !memcmp(h, o.h, sizeof h); } };
inline Hashes hashes() { Hashes a; for (auto& x : a.h) x = 1469598103934665603ull; each([&](Door d, u32, const char*, f64 v) { if (v == 0) v = 0; u64 b; memcpy(&b, &v, 8); a.h[d] = (a.h[d] ^ b) * 1099511628211ull; a.h[d] ^= a.h[d] >> 29; }); return a; }
struct Value { Door door; u32 index; const char* field; f64 v; };
inline std::vector<Value> values() { std::vector<Value> a; each([&](Door d, u32 i, const char* f, f64 v) { a.push_back({d, i, f, v}); }); return a; }
}
