#include "game.h"
#include "../tales/gear.h"
#include "../anim/people.h"
#include "../cars/cars.h"
#include "../core/clock.h"
#include "../core/here.h"
#include "../deep/deep.h"
#include "../farm/farm.h"
#include "../farm/extra.h"
#include "../core/jobs.h"
#include "../forest/forest.h"
#include "../fx/fx.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../mission/yard.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../sky/sky.h"
#include "../snd/snd.h"
#include "../tales/tales.h"
#include "../wild/wild.h"
#include "../ui/ui.h"
#include <algorithm>
#include <atomic>
World W; Controls C;
namespace ev { static std::vector<void (*)()>& turns() { static std::vector<void (*)()> t; return t; } static std::mutex m; void onTurn(void (*f)()) { std::lock_guard l(m); turns().push_back(f); } void turn() { std::lock_guard l(m); for (auto f : turns()) f(); } }
namespace game {
static std::vector<Cost> cost; static Cost whole{"whole step", 0}; static bool on, onHill; static const char* wantSave;
struct PartOf { const char* name; void (*start)(); void (*step)(); void (*save)(Out&); void (*load)(In&); };
// The order matters: first the world, then who acts in it, then what follows from it. The wood starts before physics: every tree stands again, on the ground as it is, and physics takes the trunks from it.
static const PartOf parts[] = {
    {"sky", sky::start, sky::step, sky::save, sky::load}, {"land", land::start, land::step, land::save, land::load}, {"forest", forest::start, forest::step, forest::save, forest::load}, {"people begin", people::start, nullptr, nullptr, nullptr}, {"physics", phys::start, nullptr, nullptr, nullptr}, {"farm", farm::start, farm::step, farm::save, farm::load}, {"matter", matter::start, matter::step, matter::save, matter::load},
    {"furniture", farm::propsStart, farm::propsStep, farm::propsSave, farm::propsLoad},
    {"mission", mission::start, mission::step, mission::save, mission::load}, {"cars", cars::start, cars::step, cars::save, cars::load}, {"player", player::start, player::step, player::save, player::load}, {"guns", guns::start, guns::step, guns::save, guns::load}, {"hack", hack::start, hack::step, hack::save, hack::load},
    {"mind", mind::start, mind::step, mind::save, mind::load}, {"robots", robots::start, robots::step, robots::save, robots::load}, {"animals", wild::start, wild::step, wild::save, wild::load}, {"tales", tales::start, tales::step, tales::save, tales::load}, {"compound", yard::start, yard::step, yard::save, yard::load}, {"halls below", deep::start, deep::step, deep::save, deep::load}, {"people", nullptr, people::step, nullptr, nullptr}, {"physics step", nullptr, phys::step, nullptr, nullptr}, {"effects", fx::start, fx::step, nullptr, nullptr}, {"sound", snd::startGame, snd::step, nullptr, nullptr}, {"interface", nullptr, ui::gameStep, nullptr, nullptr},
};
void startMission(u32 seed, Hard hard) { W = {}; whole = {"whole step", 0}; W.seed = seed; W.rng = Rng(seed); W.hard = hard; W.player = makeId(Kind::Player, 1); onHill = false; cost.clear(); for (auto& p : parts) { cost.push_back({p.name, 0}); f64 a = clk::now(); here::set(p.name); if (p.start) p.start(); if (f64 s = clk::now() - a; s > .1) LOG("start of %s took %.2f s", p.name, s); } on = true; }
void showHill(u32 seed, Hard hard) { startMission(seed, hard); on = false; onHill = true; ev::turn(); } bool hill() { return onHill; } bool takeHill(Hard hard) { if (!onHill || W.hard != hard) return false; onHill = false; on = true; W.time = 0; return true; }
void hillStep() { W.dt = 1.f / 60; W.time += W.dt; sky::step(); land::step(); forest::step(); ev::turn(); }
bool running() { return on; } f32 stepMs() { return whole.ms; } f32 worstStepMs() { return whole.worst; } const std::vector<Cost>& costs() { return cost; } void askSave(const char* why) { wantSave = why; }
static void took(Cost& c, f64 since) { f32 ms = f32((clk::now() - since) * 1e3); c.ms += (ms - c.ms) * .1f; if (W.time > 1) c.worst = std::max(c.worst, ms); }   // the first second is left out: everything is touched for the first time
void step(const Input&) { if (!on || W.paused) return; f64 a0 = clk::now(); W.dt = 1.f / 60; W.time += W.dt; W.hour += W.dt * W.worldSpeed / 3600; W.alarmAge += W.dt; hack::input(); gear::input(); guns::input(); for (size_t i = 0; i < std::size(parts); i++) if (parts[i].step) { f64 a = clk::now(); here::set(parts[i].name); parts[i].step(); took(cost[i], a); } ev::turn(); here::set("between the steps"); took(whole, a0); if (wantSave) { const char* why = wantSave; wantSave = nullptr; mission::keep(save(), why); } }
// A save begins with a sum over all that follows and with the sizes of what the parts keep: a file cut short, a wrong byte or a save of another build is refused, not half believed (a crash there would come back at every start).
struct Head { u32 magic, layout; u64 sum; };
constexpr u32 LAYOUT = [] { u32 h = 11; for (size_t n : {sizeof(World), sizeof(mind::Man), sizeof(mind::Node), sizeof(robots::Machine), sizeof(player::State), sizeof(mission::State), sizeof(mission::Item), sizeof(cars::Car), sizeof(matter::Thing), sizeof(guns::Rig), sizeof(hack::Deck), std::size(parts)}) h = h * 31 + u32(n); return h; }();
static u64 sumOf(std::span<const u8> b) { u64 h = 0xcbf29ce484222325ull; size_t i = 0; for (; i + 8 <= b.size(); i += 8) { u64 v; memcpy(&v, b.data() + i, 8); h = (h ^ v) * 0x9e3779b97f4a7c15ull; h ^= h >> 32; } for (; i < b.size(); i++) h = (h ^ b[i]) * 0x100000001b3ull; return h; }
std::vector<u8> save() { Out o; o.put(Head{}); o.put(W); for (auto& p : parts) { u32 at = (u32)o.b.size(); o.put(u32(0)); if (p.save) p.save(o); u32 n = (u32)o.b.size() - at - 4; memcpy(o.b.data() + at, &n, 4); } Head h{0x3253464c, LAYOUT, sumOf(std::span<const u8>(o.b).subspan(sizeof(Head)))}; memcpy(o.b.data(), &h, sizeof h); return std::move(o.b); }
bool load(std::span<const u8> b) { In i{b}; Head h = i.get<Head>(); if (i.bad || h.magic != 0x3253464c || h.layout != LAYOUT || h.sum != sumOf(b.subspan(sizeof(Head)))) { WARN("this save is of another build or broken: not taken"); return false; } World w = i.get<World>(); if (i.bad) return false; startMission(w.seed, w.hard); W = w; bool whole = true; /* hack reads with a reader of its own: 0 */ for (auto& p : parts) { u32 n = i.get<u32>(); if (i.bad || i.at + n > b.size()) return false; In j{b.subspan(i.at, n)}; if (p.load && n) p.load(j); if (j.bad || (p.load && j.at && j.at != n)) { WARN("save: %s could not be read (%u of %u)", p.name, (u32)j.at, n); whole = false; } i.at += n; } if (!whole) startMission(w.seed, w.hard); /* a save of another build must not leave half an evening behind: that crashed */ return whole; }
}
