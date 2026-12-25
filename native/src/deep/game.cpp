// What happens in the halls: the big lift that is called and rides, hatches that open from the inside, rooms seen, a hum behind the walls, drops in the ice, and nobody who falls out of the world.
#include "deep.h"
#include "perils.h"
#include "../core/rng.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../game/events.h"
#include "../land/land.h"
#include "../player/player.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
#include <algorithm>
#include <cstring>
#include <iterator>
namespace deep {
void waysMake(); void waysLocks(); void coreLightStart(); void coreLightStep(); /* core.cpp */ void roomLightStart(); void roomLightStep(); /* glow.cpp */ void storyStart(); void storyStep(bool in); void storySave(Out& o); void storyLoad(In& i);
namespace {
constexpr f32 L3 = 272.5f, LIFTX = -139, LIFTZ = 400; constexpr u32 MOST = 96; constexpr f32 STOP[4] = {0, 1, .6316f, 0};    // where the lift stands: its door goal at each level
struct State { u64 seen[2] = {}; u8 to = 1; u8 pads[7] = {}; f32 rest = 0, tick = 0; }; State S;
struct Stand { V3 at; bool there = false; }; Stand call[4]; i32 lift = -1; std::vector<std::string> names; std::vector<V3> middle; V3 good; f32 dropT = 3, creakT = 20; bool rode = false;
// breath of the place: mist that lies on black water, steam at the cold plant and the pumps, cold air out of the ice. Only the three nearest breathe
struct Breath { V3 at, dir; f32 size, rate, thick; bool power /* needs the pumps */; }; constexpr Breath BREATH[] = {{{-88, 272.7f, 433}, {.3f, .5f, 0}, 1.8f, 5, .16f, true}, {{-96, 272.3f, 446}, {.6f, .2f, .2f}, 2.6f, 4, .10f, false}, {{-78, 272.3f, 428}, {-.5f, .2f, .3f}, 2.6f, 4, .10f, false}, {{-70, 272.3f, 450}, {-.4f, .2f, -.4f}, 2.8f, 4, .10f, false}, {{-104, 272.3f, 424}, {.4f, .2f, .5f}, 2.6f, 4, .10f, false}, {{-161.5f, 273.4f, 441}, {-.4f, .1f, -.3f}, 1.8f, 4, .11f, false},
    {{-154.5f, 273.2f, 437}, {0, .1f, .5f}, 1.6f, 4, .10f, false} /* the tunnel breathes out over the ice */, {{-118, 284.9f, 386}, {.4f, .05f, .2f}, 2.2f, 4, .10f, true} /* cold that creeps from the chillers */, {{-86, 291.9f, 407}, {-.3f, .1f, 0}, 2, 3, .08f, false} /* the cistern */, {{-125, 272.9f, 426}, {.5f, .2f, 0}, 1.8f, 4, .11f, false}, {{-65.2f, 275, 470}, {0, .1f, -.4f}, 1.5f, 3, .08f, false} /* the draught that smells of leaves */};
fx::Source mist[std::size(BREATH)]; std::string roomSteam[2] = {"at.deep.pumps", "at.deep.coldplant"}; fx::Source steam[2]; Stand steamAt[2];
snd::Voice hum, run; f32 humG = 0; Rng R(77);
// what one hears through the walls before one sees it: each of the great machines, each with its own voice. The three nearest sound; without current they run down, and it is the silence that tells him
struct Noisy { V3 at; const char* name; f32 gain, pitch, near_, reach, cut; farm::Feed feed; bool own /* the thing on the island has a feed of its own */; };
constexpr Noisy NOISY[] = {{{-97, 286, 402}, "pump", 1.1f, .52f, 4, 44, 900, farm::Feed::DeepB, false}, {{-86, 286, 404}, "pump", .9f, .61f, 4, 40, 1100, farm::Feed::DeepB, false}, {{-118, 288, 380}, "fan", 1.2f, .55f, 4, 40, 1400, farm::Feed::DeepB, false}, {{-94, 288, 380}, "hum", .8f, .9f, 3, 26, 0, farm::Feed::DeepB, false},
    {{-119.5f, 293, 402}, "hum", .8f, .7f, 3, 24, 0, farm::Feed::DeepA, false}, {{-103, 294, 386}, "fan", .5f, .85f, 2, 18, 1800, farm::Feed::DeepA, false}, {{-125, 273.6f, 418}, "dam", .5f, .55f, 5, 50, 700, farm::Feed::DeepC, false}, {{-88, 272.4f, 432.6f}, "brook_l", .6f, .8f, 4, 45, 2600, farm::Feed::DeepB, false},
    {{-88, 274.5f, 440}, "hum", 1.6f, .42f, 6, 60, 0, farm::Feed::DeepC, true}};
struct Heard { snd::Voice v; f32 g = 0; }; Heard heard[std::size(NOISY)]; struct Buzz { snd::Voice v; V3 at; f32 g = 0; }; Buzz buzz; f32 buzzT = 0;
void quiet_() { for (auto& h : heard) { if (h.v) snd::stop(h.v); h = {}; } if (buzz.v) snd::stop(buzz.v); buzz = {}; buzzT = 0; }
void machines(V3 p, bool in_, f32 dt) {
    f32 d[std::size(NOISY)]; for (u32 i = 0; i < std::size(NOISY); i++) { auto& n = NOISY[i]; V3 q = n.at - p; q.y *= 2.2f /* a floor of rock between */; d[i] = in_ && (n.own ? !mindOut() : farm::power(n.feed)) && len(q) < n.reach ? len(q) / n.reach : 9.f; }
    for (u32 i = 0; i < std::size(NOISY); i++) { auto& n = NOISY[i]; auto& h = heard[i]; u32 before = 0; for (u32 k = 0; k < std::size(NOISY); k++) before += d[k] < d[i]; const f32 want = d[i] < 1 && before < 3 ? smooth(1.f, .55f, d[i]) : 0.f; h.g += (want - h.g) * std::min(1.f, dt * (want > h.g ? 1.2f : .7f));
        if (want > 0 && !h.v && snd::has(n.name)) { snd::Play q; q.at = n.at; q.loop = true; q.gain = .01f; q.pitch = n.pitch; q.near_ = n.near_; q.vary = 0; q.cut = n.cut; q.wet = 1.4f; q.fade = .5f; h.v = snd::play(n.name, q); } if (h.v) { if (h.g < .01f && want == 0) { snd::stop(h.v, .4f); h.v = {}; } else snd::set(h.v, n.gain * h.g, n.pitch * (want > 0 ? 1 : .55f + .45f * h.g)); } }
    // the tube over his head: worn ones are heard
    if ((buzzT -= dt) <= 0) { buzzT = .3f; const V3 e = p + V3{0, 1.6f, 0}; f32 best = 5.5f * 5.5f; buzz.g = 0; if (in_) for (auto& l : farm::lights()) if (l.lit > .5f && l.range > 11 && l.feed >= farm::Feed::DeepA) if (f32 q = dist2(l.at, e); q < best) best = q, buzz.at = l.at, buzz.g = .55f; if (buzz.g > 0 && !buzz.v && snd::has("buzz")) { snd::Play q; q.at = buzz.at; q.loop = true; q.gain = buzz.g; q.pitch = 1; q.near_ = 1; q.fade = .3f; buzz.v = snd::play("buzz", q); } else if (buzz.v && buzz.g <= 0) { snd::stop(buzz.v, .3f); buzz.v = {}; } else if (buzz.v) snd::move(buzz.v, buzz.at); }
}
constexpr struct { const char* room; const char* say; } FIRST[] = {
    {"deep.siloshaft", "A shaft under the grain. The rungs are worn bright, and not by farmers."}, {"deep.cellarfoot", "Behind the cellar wall, somebody dug. Behind the digging, somebody poured concrete."}, {"deep.coldpit", "Cold air falls past you into the dark."},
    {"deep.lock", "Two steel doors, never both open at once. They were afraid of the air."}, {"deep.spine", "Civil defence, the stencil says. It was made for four hundred people. Nobody came."}, {"deep.canteen", "The cups are still upside down on the shelf."},
    {"deep.generator", "The old diesel is cold. Something else feeds the lamps."}, {"deep.lobby2", "The concrete stops here. Below this they only cut the rock."}, {"deep.nursery", "They hang in a row, with their hands open."}, {"deep.gallery", "Glass, and behind the glass a black hall. A light moves on water."},
    {"deep.crawl", "The roof came down here. There is a way left, for somebody who does not mind."}, {"deep.icetunnel", "Ice, all the way down. The air has a taste of old winters."}, {"deep.hall", "The quarry. It was here before the farm, and it is much bigger than the farm."}, {"deep.wayout", "A draught, and it smells of leaves."}, {"deep.vault", "Everything they did not want on a wire."}};
void word(const char* t, f32 s = 6) { ui::note(t, s); }
i32 roomNo(std::string_view n) { for (u32 i = 0; i < names.size(); i++) if (names[i] == n) return (i32)i; return -1; }
const farm::Door* car() { return lift >= 0 && (size_t)lift < farm::doors().size() ? &farm::doors()[(size_t)lift] : nullptr; }
void ride(const player::Offer& o) { callLift(o.code, W.player); }
void bolt(const player::Offer& o) { if (o.code >= farm::doors().size()) return; farm::lockDoor(o.code, false); farm::openDoor(o.code, 1, W.player, .7f); word("The bolt is on this side. It stays open now."); }
}
u32 rooms() { return (u32)names.size(); } u32 found() { u32 n = 0; for (u32 i = 0; i < names.size() && i < MOST; i++) n += S.seen[i >> 6] >> (i & 63) & 1; return n; } bool been(std::string_view r) { i32 i = roomNo(r); return i >= 0 && i < (i32)MOST && (S.seen[i >> 6] >> (i & 63) & 1); }
u32 liftAt() { auto* d = car(); if (!d) return 0; for (u32 l = 1; l <= 3; l++) if (std::abs(d->open - STOP[l]) < .004f) return l; return 0; }
void callLift(u32 l, Id by) { if (lift < 0 || l < 1 || l > 3) return; if (!farm::power(farm::Feed::DeepB)) { word("Nothing. The lift has no power."); return; } S.to = (u8)l; farm::openDoor((u32)lift, STOP[l], by, 1); }
void load() { (void)any(); }
void start() {
    quiet_(); S = {}; good = {}; humG = 0; dropT = 3; rode = false; if (hum) snd::stop(hum); if (run) snd::stop(run); hum = run = {}; names.clear(); for (auto& c : call) c = {}; lift = -1; if (!any()) return;
    for (auto& v : voids()) if (!v.name.empty() && roomNo(v.name) < 0 && names.size() < MOST) names.push_back(v.name); lift = farm::door("deeplift"); for (u32 l = 1; l <= 3; l++) if (auto* s = farm::spot("deep.lift" + std::to_string(l))) call[l] = {s->at, true}; waysMake(); storyStart(); perilsStart(); dwellersStart(); coreLightStart(); roomLightStart();
    for (auto& m : mist) { fx::stop(m); m = {}; } for (u32 i = 0; i < 2; i++) { fx::stop(steam[i]); steam[i] = {}; steamAt[i] = {}; if (auto* s = farm::spot(roomSteam[i])) steamAt[i] = {s->at + V3{1.6f, .4f, 1.1f}, true}; }
}
void step() {
    if (names.empty()) return; const auto& P = player::me(); V3 p = P.p; f32 dt = W.dt; bool in_ = under(p); if ((S.tick -= dt) <= 0) { S.tick = .5f; waysLocks(); }
    auto offer = [&](const char* verb, const char* what, V3 at, f32 secs, u32 n, u32 code, void (*act)(const player::Offer&)) { player::Offer o; o.verb = verb; o.what = what; o.on = makeId(Kind::Structure, 0xe000 + n, 0x702); o.at = at; o.seconds = secs; o.code = code; player::offer(o, act); };
    storyStep(in_); perilsStep(in_); dwellersStep(in_); coreLightStep(); roomLightStep();
    // ---- the lift
    if (auto* d = car()) {
        bool moves = std::abs(d->open - d->goal) > .003f; f32 y = L3 + d->open * 19; bool on = std::abs(p.x - LIFTX) < 2 && std::abs(p.z - LIFTZ) < 3 && std::abs(p.y - y) < .6f; u32 now = liftAt();
        if (moves && !run) { snd::Play q; q.at = {LIFTX, y + 1, LIFTZ}; q.loop = true; q.gain = .8f; q.fade = .4f; run = snd::play(snd::has("hoist") ? "hoist" : "generator", q); } if (run) { snd::move(run, {LIFTX, y + 1, LIFTZ}); if (!moves) { snd::stop(run, .5f); run = {}; snd::Play q; q.at = {LIFTX, y, LIFTZ}; q.pitch = .6f; snd::play("hit_metal", q); ev::send(Noise{W.player, q.at, 30, Noise::Metal}); } }
        if (moves && (S.rest -= dt) <= 0) { S.rest = 1.6f; ev::send(Noise{{}, {LIFTX, y, LIFTZ}, 26, Noise::Machine}); }
        if (!P.dead && !P.down && !P.inCar) { V3 panel{LIFTX + 1.7f, y + 1.2f, LIFTZ + 2.3f}; if (on && !moves && now) { if (now < 3) offer("Ride", "down", panel, .4f, 1, now + 1, ride); if (now > 1) offer("Ride", "up", panel, .4f, 2, now - 1, ride); } else if (!on) for (u32 l = 1; l <= 3; l++) if (call[l].there && now != l && dist2(call[l].at, p) < 1.7f * 1.7f && !(moves && S.to == l)) offer("Call", "the lift", call[l].at + V3{0, 1.2f, 0}, .4f, 3 + l, l, ride); }
    }
    // ---- hatches: from below there is only a bolt
    if (in_ && !P.dead && !P.down) for (const char* n : {"silohatch", "coldhatch", "deepwell"}) if (i32 i = farm::door(n); i >= 0) { auto& d = farm::doors()[(size_t)i]; if (d.locked && !d.gone && sq(d.at.x - p.x) + sq(d.at.z - p.z) < 1.7f * 1.7f && p.y < d.at.y && p.y > d.at.y - 3.2f) offer("Draw", "the bolt", d.at, 1, 10, (u32)i, bolt); }
    // ---- rooms seen for the first time
    if (in_) if (auto* v = in(p + V3{0, .5f, 0}); v && !v->name.empty()) if (i32 i = roomNo(v->name); i >= 0 && !(S.seen[i >> 6] >> (i & 63) & 1)) { S.seen[i >> 6] |= 1ull << (i & 63); for (auto& f : FIRST) if (v->name == f.room) word(f.say); }
    // ---- nobody falls out of the world: whoever gets below the lowest floor stands again where he last stood
    if (in_ && P.ground && floor(p) > -1e8f && std::abs(floor(p) - p.y) < .5f) good = p; else if (!in_ && below(p) == false && p.y < land::height(p.x, p.z) - 9 && good.y > 1) { WARN("deep: %.1f %.1f %.1f is no place, back to %.1f %.1f %.1f", p.x, p.y, p.z, good.x, good.y, good.z); player::teleport(good + V3{0, .1f, 0}, P.yaw); }
    // ---- mist and steam
    { const bool on = farm::power(farm::Feed::DeepB); constexpr u32 M = std::size(BREATH), A = M + 2; f32 d[A]; auto of = [&](u32 i) { return i < M ? BREATH[i] : Breath{steamAt[i - M].at, {.1f, 1, 0}, .8f, 6, .2f, true}; };
        for (u32 i = 0; i < A; i++) { const Breath b = of(i); V3 q = b.at - p; q.y *= 3; d[i] = in_ && (on || !b.power) && (i < M || steamAt[i - M].there) && len(q) < (i < M ? 34.f : 16.f) ? len(q) : 1e9f; }
        for (u32 i = 0; i < A; i++) { u32 before = 0; for (u32 k = 0; k < A; k++) before += d[k] < d[i]; fx::Source& s = i < M ? mist[i] : steam[i - M]; const bool wanted = d[i] < 1e8f && before < 3; const Breath b = of(i); if (wanted && !s) s = fx::source({fx::Steam, b.at, b.dir, b.size, 0, {.72f, .78f, .82f, b.thick}}, b.rate); else if (!wanted && s) { fx::stop(s); s = {}; } } }
    machines(p, in_, dt);
    // ---- sound: a hum that has no place, water that drops where there is ice and rock
    f32 want = in_ ? .5f : 0; if (in_ && farm::power(farm::Feed::DeepC)) want += clampf((284 - p.y) / 12) * .7f; humG += (want - humG) * std::min(1.f, dt * .5f); if (humG > .02f && !hum) { snd::Play q; q.at = p; q.inHead = true; q.loop = true; q.bus = 5; q.gain = .01f; q.fade = 1; hum = snd::play(snd::has("deep_hum") ? "deep_hum" : "generator", q); } if (hum) { if (humG <= .02f) { snd::stop(hum, 1); hum = {}; } else { snd::set(hum, humG * .16f, .42f); snd::tune(hum, 210); } }
    if (in_ && (dropT -= dt) <= 0) { auto* v = in(p + V3{0, .5f, 0}); bool wet = v && (v->name.find("ice") != v->name.npos || v->name == "deep.hall" || v->name.find("way") != v->name.npos || v->name == "deep.cistern" || v->name == "deep.crawl"); dropT = wet ? R.range(.4f, 3.f) : R.range(5, 16); snd::Play q; f32 a = R.range(0, TAU), r = R.range(2, 11); q.at = p + V3{std::sin(a) * r, R.range(-.3f, 1.5f), std::cos(a) * r}; q.gain = R.range(.5f, 1.3f); q.pitch = R.range(.8f, 1.3f); q.wet = 1.8f; q.open = true; snd::play("drip", q); }
    if (in_ && (creakT -= dt) <= 0) { creakT = R.range(25, 80); f32 a = R.range(0, TAU); snd::Play q; q.at = p + V3{std::sin(a) * 24, R.range(-6, 3), std::cos(a) * 24}; q.pitch = R.range(.22f, .4f); q.gain = R.range(.3f, .8f); q.near_ = 14; q.wet = 2; q.open = true; snd::play("hit_metal", q); }   // steel, somewhere
}
void save(Out& o) { o.put(S); o.put(good); storySave(o); perilsSave(o); dwellersSave(o); }
void load(In& i) { S = i.get<State>(); good = i.get<V3>(); storyLoad(i); perilsLoad(i); waysLocks(); dwellersLoad(i); }
}
