// What can kill him in the halls, what is worth the way down, and what is simply wrong there: torn cables in standing water, bad air at the fall that burns once somebody fires in it, things to carry off, four proofs that belong together,
// and a place that answers: a step more than his own, lamps that go out toward him, doors that shut behind him, a voice in the pipes. Where it all stands: tools/farm_deep_perils.py. Breakers, keys, papers and the end: story.cpp.
#include "deep.h"
#include "perils.h"
#include "../core/rng.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../game/events.h"
#include "../guns/guns.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include "../tales/tales.h"
#include "../ui/ui.h"
#include <algorithm>
#include <bit>
#include <cstring>
#include <iterator>
namespace deep {
namespace {
struct Find { const char *id, *verb; f32 seconds; const char* got; };
constexpr Find FIND[] = {
    {"mask", "Take the mask", 1.5f, "A gas mask, rubber still soft, filter in its tin. Made for people who never came. It goes on by itself where the air is bad."},
    {"mask2", "Take the filter", 1, "Another filter. Somebody left it at the fan and went on without. That was not clever, or he did not get far."},
    {"med", "Take dressings", 1.5f, "Dressings, sealed in 1962. The wax held. So will they."},
    {"med2", "Take dressings", 1.5f, "A quarryman's tin: gauze, iodine, a holy card. You take the gauze."},
    {"tins", "Take the tins", 1.5f, "Hard candy and crackers, civil defence, best before nothing. They taste of tin and of sugar."},
    {"tins2", "Take the food", 1.5f, "Meat out of the ice. It has not aged a day. You try not to think about which day."},
    {"cells", "Take the cells", 1, "Fresh cells in a sixty-year-old radio room. So somebody still sits here."},
    {"cells2", "Take the cells", 1, "Cells for the plant's hand lamps. The labels say please return."},
    {"rounds", "Take the rounds", 1.5f, "Rounds, under a mattress, wrapped in a shift plan."}, {"rounds2", "Take the rounds", 1.5f, "Rounds from the bench where they try out hands. They let the hands count them."},
    {"rounds3", "Take the rounds", 1.5f, "Rounds in the turbine room. Whoever stood watch down here did not trust the noise."}, {"rounds4", "Take the rounds", 1.5f, "Rounds, and a tally on the lid: how many are left against how many of us."},
    {"dial", "Take the counter", 1.5f, "A yellow counter. It is not counting what it was built for: it ticks faster when one of the machines is near, wall or no wall."},
    {"roll", "Take the list", 1.5f, "The roll of names, with sums: who was paid to move away, and who was paid to say that nobody had. Ten pages. It goes into your coat."},
    {"tape", "Take the tape", 1.5f, "A reel, marked FIRST NIGHT. On the box in a hurry: it was already talking before we connected the voice."},
    {"film", "Take the film", 1.5f, "A film reel out of the gallery's cabinet: every man who sat in those chairs, and what the machine did with his hands after he had gone home."},
    {"deed", "Take the deed", 2, "The deed to the farm, the quarry and the brook. The buyer's name has been left open. The signature is there. It is very even."},
    {"gold", "Take the bars", 4, "Five small bars, no stamp. It paid for the valley with things like these. They are heavy, and nobody is ever going to ask for them."},
    {"plates", "Take the plates", 3, "Plates that were never issued. The good ones were kept down here, behind a lock, for a guest."},
    {"cord", "Take the cord", 1, "A coil of cord, dry, off a nail over the cistern."}, {"cord2", "Take the cord", 1, "Thirty metres of cord beside the lift. The liftman did not believe in the lift."},
    {"foil", "Take the foil", 1, "Foil from the cold pipes. What keeps cold in keeps you out of their warm eyes."}, {"strips", "Take the strips", 1, "Reflecting strips, the kind that show a machine a wall where there is none. They use them here to keep the new ones in."},
    {"noisebox", "Take the box", 2, "Off the assembly bench: a box that shouts on every channel. They need it to have a word among themselves."}, {"tag", "Take the eye", 2, "An eye without a body. It still says over the air that it is a man. You can use that."},
    {"earstone", "Take the stone", 1, "On the officer's shelf, a stone that listens. He used it on his own people."}, {"whisper", "Take the speaker", 1.5f, "A small speaker that whispers to one man. In the gallery they called it bedtime."},
    {"lunch", "Open the box", 2, "A quarryman's lunch box: a pipe, a letter to Ada, forty-one cents, and a drawing of this cave with one more way out of it than there should be: PAST THE WATER, UP, TO THE BROOK."},
    {"lamp", "Take the lamp", 1, "A hand lamp that has never been lit. Its box says: IN CASE OF THE WORST."}, {"pliers", "Take the pliers", 1, "Long pliers with red grips, for the pump cables."}};
constexpr u32 FINDS = (u32)std::size(FIND); static_assert(FINDS <= 32); constexpr u32 finder(std::string_view id) { for (u32 i = 0; i < FINDS; i++) if (id == FIND[i].id) return i; return 31; }
constexpr u32 PROOF = 1u << finder("roll") | 1u << finder("tape") | 1u << finder("film") | 1u << finder("deed"), DIAL = 1u << finder("dial"), MASK = 1u << finder("mask");
enum Told : u32 { ToldWet = 1, ToldGas = 2, ToldFire = 4, ToldProof = 8, ToldOut = 16, ToldGallery = 32, ToldMask = 64, ToldPool = 128 };
struct Dim { u32 light; f32 wait, dark; bool off; u8 pad[3]; };                          // a lamp that goes out after `wait` and comes back `dark` seconds later
struct State { u32 taken = 0, told = 0; f32 gas = 1 /* how thick the bad air stands: 0..1 */, filter = 0 /* s of clean breath */, quiet = 0 /* after it has burned: no new gas for so long */, pool = 0 /* s the quarry's water is alive */; u8 fan = 0, voice = 0, pad[2] = {}; Dim dim[8] = {}; }; State S;
struct Place { V3 at; bool there = false; }; Place find[FINDS], fan; const Void *crawl = nullptr, *fall = nullptr;
struct Wet { V3 at, end; f32 hx, hz; farm::Feed feed; bool there = false; f32 spark = 1; }; Wet wet[2];
f32 shockT, hazeT, coughT, clickT, oddT, rumbleT, dimT, walked, echoIn[2], tingleT; V3 echoAt; u32 oddLast; bool wasIn; std::vector<Id> list; Rng R(311);
void word(const char* t, V3 at, f32 s = 6) { ui::note(t, s); tales::note(t, 2, at); }
bool once(u32 t) { if (S.told & t) return false; S.told |= t; return true; }
void sound(std::string_view n, V3 at, f32 gain, f32 pitch, f32 wetness = 1.6f, f32 near_ = 1) { snd::Play q; q.at = at; q.gain = gain; q.pitch = pitch; q.wet = wetness; q.near_ = near_; q.open = true; snd::play(n, q); }
V3 middle(const Void& v, f32 up) { return {v.x, v.y0 + up, v.z}; }
bool inGas(V3 p) { return (crawl && crawl->has(p, .1f)) || (fall && fall->has(p, .1f)); }

// ---- things to carry off
void rounds() { auto* h = guns::held(); if (h && h->mag && guns::more(h->key, h->mag * 2)) return; guns::more("m4", 40) || guns::more("bolt", 12) || guns::more("pistol", 24); }
void take(const player::Offer& o) {
    u32 i = o.code; if (i >= FINDS || S.taken >> i & 1) return; std::string_view k = FIND[i].id; auto give = [](const char* key, u32 n) { mission::give(key, n); }; S.taken |= 1u << i; ev::send(Took{W.player, o.on});
    if (k == "mask") S.filter += 150; else if (k == "mask2") S.filter += 200; else if (k == "med" || k == "med2") give("dressings", k == "med" ? 3 : 2); else if (k == "tins" || k == "tins2") matter::give("jerky", 2); else if (k == "cells" || k == "cells2") give("cells", 2);
    else if (k.starts_with("rounds")) rounds(); else if (k == "plates") mission::wear(mission::loadout(), "plates"); else if (k.starts_with("cord")) give("cord", 1); else if (k == "foil" || k == "strips" || k == "noisebox" || k == "earstone" || k == "whisper" || k == "lamp" || k == "pliers") give(FIND[i].id, 1); else if (k == "tag") give("ghosttag", 1);
    else if (k == "lunch") tales::learn("wayout"); else if (k == "gold") tales::tell("You carried five bars out of a room nobody was meant to see", o.at);
    word(FIND[i].got, o.at, clampf(2 + f32(strlen(FIND[i].got)) / 17, 5, 11)); if ((S.taken & PROOF) == PROOF && once(ToldProof)) { tales::tell("You have all of it: the names, the voice, the film and the deed. This is what the farm was for", o.at, true); ui::note("The names, the voice, the film, the deed. Laid side by side they are enough. Now they only have to get out of here.", 9); }
}
void flipFan(const player::Offer& o) {
    if (!farm::power(farm::Feed::DeepD)) { ui::note("The switch goes over with nothing behind it. No current in this part.", 4); return; } S.fan ^= 1; sound("breaker", o.at, 1, .9f); ev::send(Noise{W.player, o.at, 24, Noise::Machine});
    word(S.fan ? "The fan drags itself round, coughs dust, and begins to pull. The fall breathes out." : "The fan runs down. The air stands still again.", o.at);
}

// ---- bad air at the fall: a sweet smell, then the knees. It leaves through the fan, it burns once, it comes back
void burnOff(V3 at, Id by) {
    f32 k = S.gas; S.gas = 0; S.quiet = 240; if (k < .25f) return; f32 kg = .35f + .6f * k; guns::explode(at, kg, 2, by); if (fall && crawl) { V3 b = dist2(at, middle(*fall, .6f)) > 9 ? middle(*fall, .6f) : middle(*crawl, .4f); guns::explode(b, kg * .7f, 2, by); }
    for (const Void* v : {fall, crawl}) if (v) for (int n = 0; n < 5; n++) { V3 p{v->x + R.range(-.9f, .9f) * v->hx, v->y0 + .3f, v->z + R.range(-.7f, .7f) * v->hz}; fx::burst({fx::Flame, p, {R.range(-.6f, .6f), 1, 0}, 1.3f}); }
    fx::tremor(at, .8f, 70); if (once(ToldFire)) tales::tell("You set the bad air at the fall on fire", at);
}
void gasStep(bool in_, V3 p) {
    if (!crawl) return; f32 dt = W.dt; bool pulls = S.fan && farm::power(farm::Feed::DeepD); S.quiet = std::max(0.f, S.quiet - dt); S.gas = pulls ? std::max(0.f, S.gas - dt / 22) : S.quiet > 0 ? S.gas : std::min(1.f, S.gas + dt / 100);
    if (S.gas > .25f) {                                                      // what sets it off
        V3 lit; Id by; bool go = false; ev::each<Shot>([&](const Shot& s) { if (inGas(s.from)) { go = true; lit = s.from; by = s.by; } }); ev::each<Blast>([&](const Blast& b) { if (dist2(b.at, middle(*crawl, .4f)) < 81) { go = true; lit = middle(*crawl, .4f); by = b.by; } }); if (!go && matter::fireNear(middle(*crawl, .4f), 5) > 900) { go = true; lit = middle(*crawl, .4f); by = W.player; }
        if (go) { burnOff(lit, by); return; }
    }
    if (!in_) return; f32 far_ = dist(p, middle(*crawl, .4f)); if (far_ > 20) return; if ((hazeT -= dt) <= 0 && S.gas > .1f) { hazeT = R.range(.7f, 1.5f); const Void& v = R.chance(.5f) && fall ? *fall : *crawl; fx::haze({v.x + R.range(-.9f, .9f) * v.hx, v.y0 + .35f, v.z + R.range(-.7f, .7f) * v.hz}, .35f * S.gas, .8f, {.86f, .90f, .55f, 1}); }
    const auto& P = player::me(); if (P.dead || S.gas < .15f || !inGas(p + V3{0, .4f, 0})) return; if (once(ToldGas)) word("Something sweet in the air here. The lamp has a ring round it. One spark would do.", p);
    if (S.taken & MASK && S.filter > 0) { f32 was = S.filter; S.filter = std::max(0.f, S.filter - dt * S.gas); if (once(ToldMask)) ui::note("You pull the mask over your face. Your own breath is very loud.", 5); if ((coughT -= dt) <= 0) { coughT = 2.6f; sound("cloth", p + V3{0, 1.4f, 0}, .5f, .55f, .3f); } if (was > 20 && S.filter <= 20) ui::note("The filter tastes of pennies. It is nearly done.", 5); if (S.filter <= 0) ui::note("The filter is done.", 4); return; }
    player::choke(dt * (1.f / 12 + S.gas / 15)); player::spend(dt * .10f); player::write().shake = std::max(P.shake, .35f * S.gas); if ((coughT -= dt) <= 0) { coughT = R.range(1.6f, 3.4f); sound("cough", p + V3{0, 1.4f, 0}, .9f, R.range(.92f, 1.05f), .6f); ev::send(Noise{W.player, p, 18, Noise::Voice}); }
}

// ---- water with a torn cable in it. The breaker of the section makes it plain water. It does not ask who stands there: whoever hunts him runs through it too
void struck(V3 at) { fx::shortOut(at + V3{0, .06f, 0}, {0, 1, 0}, .7f, .35f); sound(snd::has("spark") ? "spark" : "breaker", at, 1.1f, R.range(.8f, 1.2f), 1.2f); }
template <class F> void shockAll(F in, bool all) {      // machines and men that stand in it, a few times a second
    list.clear(); for (auto& m : robots::all()) if (m.does != robots::Does::Out && m.jammed <= 0 && (all || m.does == robots::Does::Hunt) && in(m.p) && list.size() < 12) list.push_back(m.id); for (Id i : list) { auto* m = robots::find(i); if (!m) continue; struck(m->p); robots::jam(i, 7); robots::hurt(i, -1, 700, m->p + V3{0, .3f, 0}, {0, 1, 0}, {}); }
    list.clear(); for (auto& m : mind::men()) if (m.alive && !m.down && (all || len(V2{m.v.x, m.v.z}) > 2.2f) && in(m.p) && list.size() < 12) list.push_back(m.id); for (Id i : list) if (auto* m = mind::man(i)) { struck(m->p); mind::hurt(i, -1, 900, m->p + V3{0, .4f, 0}, {0, 1, 0}, {}); }
}
void shockHim(V3 p, V3 from) {
    static const player::Zone Z[] = {player::Zone::LegL, player::Zone::Chest, player::Zone::LegR, player::Zone::Chest}; static u32 n = 0; auto z = Z[n++ & 3]; struck(p); player::hurt(z, 105, player::bodyPoint(z), {0, 1, 0}, {}); V3 d = p - from; d.y = 0; f32 l = std::sqrt(d.x * d.x + d.z * d.z); player::shove(l > .05f ? d * (1.3f / l) : V3{1.3f, 0, 0}); player::rumble(1, 1, .8f, .8f, .3f); player::write().shake = 1; ev::send(Noise{W.player, p, 20, Noise::Metal});
}
void wetStep(bool in_, V3 p) {
    f32 dt = W.dt; shockT -= dt; tingleT -= dt; S.pool = std::max(0.f, S.pool - dt); const auto& P = player::me(); bool body = !P.dead && !P.inCar, beat = shockT <= 0;
    for (auto& w : wet) {
        if (!w.there || !farm::power(w.feed)) continue; f32 d2 = dist2(w.at, p); if (in_ && d2 < 26 * 26 && (w.spark -= dt) <= 0) { w.spark = R.range(1.2f, 4.5f); fx::shortOut(w.end, {R.range(-.4f, .4f), 1, R.range(-.4f, .4f)}, R.range(.4f, .9f), R.range(.2f, .7f)); sound(snd::has("spark") ? "spark" : "breaker", w.end, .8f, R.range(.8f, 1.3f)); }
        auto in = [&](V3 q) { return std::abs(q.x - w.at.x) < w.hx && std::abs(q.z - w.at.z) < w.hz && std::abs(q.y - w.at.y) < .4f; }; if (beat) shockAll(in, false); if (!in_ || !body) continue;
        if (in(p)) { if (beat) { shockHim(p, w.at); if (once(ToldWet)) word("The water bites. There is a cable in it, and the cable is alive. A breaker somewhere feeds this.", p); } }
        else if (tingleT <= 0 && std::abs(p.x - w.at.x) < w.hx + 1.3f && std::abs(p.z - w.at.z) < w.hz + 1.3f && std::abs(p.y - w.at.y) < .5f) { tingleT = 14; player::rumble(.1f, .5f, 0, 0, .25f); ui::note("The hair on your arms stands up. Not the water. Not while it hisses.", 4); }
    }
    // the quarry itself: a charge or a burst of rounds at the lamps' lines, and for some seconds the whole pool is alive
    if (const Pool* q = pool(); q && (farm::power(farm::Feed::DeepC) || S.pool > 0)) {
        ev::each<Blast>([&](const Blast& b) { if (b.kg > .1f && std::abs(b.at.x - q->x) < q->hx + 3 && std::abs(b.at.z - q->z) < q->hz + 3 && b.at.y > q->bed - 1 && b.at.y < q->level + 5) S.pool = 9; });
        if (S.pool > 0) { auto in = [&](V3 a) { return std::abs(a.x - q->x) < q->hx && std::abs(a.z - q->z) < q->hz && a.y < q->level - .1f && a.y > q->bed - 1; }; if (coreStage() == 0 && once(ToldPool)) ui::note("The blast has torn the lines down. The black water crackles from wall to wall.", 5); if (beat) { shockAll(in, true); if (in_ && body && in(p)) shockHim(p, {q->x, 0, q->z}); if (in_) struck({q->x + R.range(-.9f, .9f) * q->hx, q->level, q->z + R.range(-.9f, .9f) * q->hz}); } }
    }
    if (beat) shockT = .55f;
}

// ---- the place answers. Not often, never while they shoot, and more the deeper he is. After the mind on the island is out it is only a cellar
constexpr const char* VOICE[] = {"pipe.0", "pipe.1", "pipe.2", "pipe.3", "pipe.4", "pipe.5", "pipe.6", "pipe.7", "pipe.8"};   // what it says stands in src/snd/words/warden.inc
constexpr u32 VOICES = (u32)std::size(VOICE);
bool dimLamp(u32 l, f32 wait, f32 dark) { for (auto& d : S.dim) if (d.dark > 0 && d.light == l) return false; for (auto& d : S.dim) if (d.dark <= 0) { d = {l, wait, dark, false, {}}; return true; } return false; }
void dimStep() { auto& L = farm::lights(); for (auto& d : S.dim) if (d.dark > 0) { if (d.light >= L.size()) { d = {}; continue; } if (d.wait > 0) { d.wait -= W.dt; continue; } if (!d.off) { if (!L[d.light].on || L[d.light].dead) { d = {}; continue; } d.off = true; farm::lightSwitch(d.light, false); sound("breaker", L[d.light].at, .35f, 1.7f, 2); } if ((d.dark -= W.dt) <= 0) { farm::lightSwitch(d.light, true); d = {}; } } }
u32 lampsNear(V3 p, f32 a, f32 b, V3 way, u32 (&out)[6]) {  // up to six lit lamps on his floor, farthest first; way: only those on that side (0 = all)
    auto& L = farm::lights(); f32 far_[6]; u32 n = 0; for (u32 i = 0; i < L.size(); i++) { auto& l = L[i]; if (!l.on || l.dead || l.lit < .3f || l.at.y < p.y || l.at.y > p.y + 6 || (l.feed != farm::Feed::DeepA && l.feed != farm::Feed::DeepB && l.feed != farm::Feed::DeepD)) continue; V3 d = l.at - p; d.y = 0; f32 q = std::sqrt(d.x * d.x + d.z * d.z); if (q < a || q > b || dot(d, way) < q * .5f * std::sqrt(dot(way, way))) continue;
        u32 k = n; if (n == 6) { if (q <= far_[5]) continue; k = 5; } else n++; while (k > 0 && far_[k - 1] < q) { far_[k] = far_[k - 1]; out[k] = out[k - 1]; k--; } far_[k] = q; out[k] = i; }
    return n;
}
void oddStep(V3 p) {
    const auto& P = player::me(); f32 dt = W.dt, v = std::sqrt(P.v.x * P.v.x + P.v.z * P.v.z); V3 look{-std::sin(P.yaw), 0, -std::cos(P.yaw)};
    // one step more than his own
    if (v > 1.1f && P.ground) { walked += dt; echoAt = p - look * 4.5f; } else if (v < .15f) { if (walked > 5 && R.chance(p.y < 280 ? .6f : p.y < 289 ? .4f : .2f)) { echoIn[0] = .38f; echoIn[1] = .92f; } walked = 0; }
    for (f32& e : echoIn) if (e > 0 && (e -= dt) <= 0) { sound(p.y > 280 ? "step_concrete" : "step_rock", nearest(echoAt, 3), &e == echoIn ? .8f : .5f, .82f, 2.2f); }
    if ((oddT -= dt) > 0 || W.alarm >= Alarm::Hunt || P.down || hotBelow() || awake()) return; oddT = p.y > 289 ? R.range(55, 120) : p.y > 280 ? R.range(38, 85) : R.range(28, 65); u32 what = R.below(5); if (what == oddLast) what = (what + 1) % 5; oddLast = what; u32 l[6];
    if (what == 0) { u32 n = lampsNear(p, 3, 26, look, l); for (u32 i = 0; i < n; i++) dimLamp(l[i], .55f * f32(i), 1.6f + .55f * f32(n - i) + R.range(0, .8f)); if (n > 2) for (u32 i = 0; i < n; i++) { snd::Play q; V3 a = farm::lights()[l[i]].at; q.at = {a.x, p.y, a.z}; q.delay = .55f * f32(i) + .2f; q.gain = .8f; q.pitch = .7f; q.wet = 2; q.open = true; snd::play("step_metal", q); } }     // something walks toward him under the lamps
    else if (what == 1) { u32 n = lampsNear(p, 2, 14, look * -1.f, l); for (u32 i = 0; i < n; i++) dimLamp(l[i], .05f * f32(i), R.range(4, 9)); }                                    // it gets dark behind him
    else if (what == 2) { auto& D = farm::doors(); for (u32 i = 0; i < D.size(); i++) { auto& d = D[i]; if (d.slides || d.locked || d.wedged || d.gone || d.open < .4f || d.goal < .4f || d.name.compare(0, 4, "deep") || d.name == "deepwell" || std::abs(d.at.y - p.y - 1) > 2) continue; V3 q = d.at - p; f32 r = dist(d.at, p); if (r < 4 || r > 20 || dot(q, look) > 0) continue; farm::openDoor(i, 0, {}, .35f); break; } }   // a door behind him shuts, slowly
    else if (what == 3) { fx::tremor(p, .10f + .10f * clampf((290 - p.y) / 18), 40); for (int i = 0; i < 4; i++) { V3 c = p + V3{R.range(-4, 4), 0, R.range(-4, 4)}; if (auto* q = in(c + V3{0, .5f, 0})) fx::trickle({c.x, std::min(q->y0 + q->h - .05f, c.y + 6), c.z}, .7f); } sound("creak_metal", p + V3{R.range(-14, 14), 4, R.range(-14, 14)}, 1.2f, .38f, 2.4f, 10); sound("thunder", p + V3{0, -20, 0}, .22f, .5f, 2, 20); }                        // the hill settles
    else if (S.voice < VOICES && p.y < 290) { V3 a = p + look * 2.5f + V3{0, 2, 0}; const char* key = VOICE[S.voice++]; sound("creak_metal", a, .25f, .6f, 2.4f); snd::say({}, a, key, .8f); if (const char* t = snd::text(key); t && *t) tales::note(t, 1, p); }
}
}
void perilsStart() {
    S = {}; auto put = [](Place& p, const std::string& n) { auto* s = farm::spot(n); p = {}; if (s) p = {s->at, true}; }; for (u32 i = 0; i < FINDS; i++) put(find[i], std::string("deep.find.") + FIND[i].id); put(fan, "deep.fan"); crawl = fall = nullptr; for (auto& v : voids()) if (v.name == "deep.crawl") crawl = &v; else if (v.name == "deep.fallwest") fall = &v;
    constexpr struct { const char* id; f32 hx, hz; farm::Feed feed; } POOLS[] = {{"a", 1.2f, 3, farm::Feed::DeepB}, {"b", 2.4f, 1.2f, farm::Feed::DeepD}}; for (u32 i = 0; i < 2; i++) { auto& w = wet[i]; w = {}; auto *s = farm::spot(std::string("deep.wet.") + POOLS[i].id), *e = farm::spot(std::string("deep.wetend.") + POOLS[i].id); if (s && e) w = {s->at, e->at, POOLS[i].hx, POOLS[i].hz, POOLS[i].feed, true, 1}; }
    shockT = hazeT = coughT = clickT = tingleT = dimT = walked = echoIn[0] = echoIn[1] = 0; oddT = 45; rumbleT = 0; oddLast = 9; wasIn = false; list.reserve(16);
}
void perilsStep(bool in_) {
    const auto& P = player::me(); V3 p = P.p; gasStep(in_, p); wetStep(in_, p); dimStep(); if (wasIn && !in_ && !P.dead && (S.taken & PROOF) == PROOF && once(ToldOut)) { tales::tell("You carried the proof out of the hill: names, voice, film and deed", p, true); ui::note("Air. You have it all under your coat, and it weighs nothing.", 6); } wasIn = in_; if (!in_ || P.dead || P.inCar) return;
    if (!mindOut()) oddStep(p); if (!(S.told & ToldGallery)) if (auto* v = in(p + V3{0, .5f, 0}); v && v->name == "deep.gallery" && farm::power(farm::Feed::DeepB) && once(ToldGallery)) word("On every screen in the row the same picture: a man in a long room, from behind. You lift a hand. So does he, a moment before.", p, 8);
    if (S.taken & DIAL && (clickT -= W.dt) <= 0) { f32 d = 20; for (auto& m : robots::all()) if (m.does != robots::Does::Out && std::abs(m.p.y - p.y) < 5) d = std::min(d, dist(m.p, p)); clickT = d < 20 ? .07f + d * d * .0042f * R.range(.5f, 1.5f) : R.range(1.5f, 4); if (d < 20) { snd::Play q; q.at = p; q.inHead = true; q.gain = .35f; q.pitch = 2.4f; q.bus = 4; snd::play("snip", q); } }
    if (P.down) return; auto close = [&](const Place& q, f32 r) { return q.there && std::abs(q.at.y - p.y - .8f) < 1.7f && sq(q.at.x - p.x) + sq(q.at.z - p.z) < r * r; };
    auto offer = [&](const char* verb, V3 at, f32 secs, u32 n, u32 code, void (*act)(const player::Offer&)) { player::Offer o; o.verb = verb; o.on = makeId(Kind::Structure, 0xd200 + n, 0x703); o.at = at; o.seconds = secs; o.code = code; player::offer(o, act); };
    for (u32 i = 0; i < FINDS; i++) if (!(S.taken >> i & 1) && close(find[i], 1.35f)) offer(FIND[i].verb, find[i].at, FIND[i].seconds, i, i, take); if (close(fan, 1.4f)) offer(S.fan ? "Stop the fan" : "Start the fan", fan.at, 1, 40, 0, flipFan);
}
void perilsSave(Out& o) { o.put(S); }
void perilsLoad(In& i) { S = i.get<State>(); S.voice = std::min<u8>(S.voice, (u8)VOICES); }
u32 carried() { return (u32)std::popcount(S.taken); } u32 toCarry() { u32 n = 0; for (auto& f : find) n += f.there; return n; } bool proof() { return (S.taken & PROOF) == PROOF; }
f32 badAir(V3 p) { return inGas(p) ? S.gas : 0; } void poolLive(f32 s) { S.pool = std::max(S.pool, s); } f32 poolNow() { return S.pool; } bool live(V3 p, f32 e) { for (auto& w : wet) if (w.there && farm::power(w.feed) && std::abs(p.x - w.at.x) < w.hx + e && std::abs(p.z - w.at.z) < w.hz + e && std::abs(p.y - w.at.y) < .6f) return true; return false; }
}
