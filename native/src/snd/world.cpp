// The place you are in: wind by what it blows through, the brook, rain by what is over your head, small talk of the wood, the room around you, and how much of all that covers other sounds.
#include "../deep/deep.h"
#include "desk.h"
#include "../cars/cars.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../mission/mission.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include <atomic>
namespace snd {
f32 frost = 0; static f32 gust, leaf, open_, hem, slowT, openWant, hemWant, hush; static Keep beds[10], brook[2]; static f32 brookT, leafT, trunkT, dropT, birdT, nightT, farT, thunderT; bool animalsElsewhere = false;
enum Bed { WindOpen, WindHard, WindHem, WindGust, LeavesB, Quiet, RainLeaves, RainOpen, RainRoof, RainHood }; static const char* BED[10] = {"wind_open", "wind_hard", "wind_hem", "wind_gust", "leaves", "quiet", "rain_leaves", "rain_open", "rain_roof", "rain_hood"};
static void bed(Bed b, f32 g, f32 cut) { if (g < .004f) { beds[b].off(.8f); return; } static f32 was[10]; f32& w = was[b]; if (!beds[b].v) w = 0; w += (g - w) * .06f; beds[b].play(BED[b], {}, {}, w, 1, {}, 5); tune(beds[b].v, cut); }
static f32 strength(V3 w) { return clampf((len(w) - .8f) / 11); }
// ---- which room are you in: sixteen looks around, a few at a time. Volume, surface and what the walls are made of give the echo (Sabine), the nearest walls the first answers
struct Look { V3 dir; f32 d = 40; f32 soak = 1; bool hit = false; }; static Look looks[16]; static u32 lookN; static f32 closed, roomT; static mixer::Room inside;
static void roomAround(f32 dt) {
    V3 p = E.at.p; for (int k = 0; k < 2; k++) { u32 i = lookN++ % 16; Look& l = looks[i]; f32 a = f32(i % 10) / 10 * TAU + .2f; l.dir = i < 10 ? V3{std::sin(a), .04f, std::cos(a)} : i < 14 ? norm(V3{std::sin(f32(i) * TAU / 4), .9f, std::cos(f32(i) * TAU / 4)}) : V3{i == 14 ? .1f : -.1f, 1, 0}; auto h = phys::ray(p, p + l.dir * 40, phys::World | phys::Moving, player::me().inCar ? player::me().inCar : W.player); l.hit = (bool)h && h.mat != phys::Mat::Earth && kindOf(h.owner) != Kind::Tree && h.mat != phys::Mat::WoodLive; l.d = l.hit ? h.dist : 40; l.soak = !l.hit ? 1 : h.mat == phys::Mat::Hay || h.mat == phys::Mat::Cloth ? .55f : h.mat == phys::Mat::Metal || h.mat == phys::Mat::Sheet || h.mat == phys::Mat::Glass ? .07f : h.mat == phys::Mat::Concrete || h.mat == phys::Mat::Brick || h.mat == phys::Mat::Rock ? .05f : .13f; }
    if ((roomT -= dt) > 0) return; roomT = .2f; u32 walls = 0, top = 0; f32 w = 0, t = 0, soak = .35f; u32 n = 1; for (u32 i = 0; i < 16; i++) { auto& l = looks[i]; if (l.hit && l.d < 26) { if (i < 10) walls++, w += l.d; else top++, t += l.d; soak += l.soak; n++; } else { soak += .9f; n++; } }
    f32 shut = clampf((f32(walls) / 10 - .35f) / .5f) * clampf(f32(top) / 5); bool ride = (bool)player::me().inCar; if (ride) shut = .9f; if (W.inVan) shut = .8f; closed += (shut - closed) * .5f; E.closed = std::max(E.closed, closed); mixer::Room r;
    f32 roof = forest::roof(p); if (closed < .3f && !deep::under(p)) { f32 k = roof; r.seconds = mix(.8f, 1.05f, k); r.bright = mix(1800, mix(3400.f, 2100.f, hem), k); r.low = 160; r.big = 1; r.wet = mix(.07f, .21f, k); roomName = k > .4f ? hem > .5f ? "hemlocks" : "wood" : "open"; for (int i = 0; i < 6; i++) { f32 a = f32(hash32(i, 7) % 1000) / 1000 * PI, ms = 14 + 9.5f * f32(i * i) * .35f + f32(hash32(i, 9) % 90) / 10; r.tap[i] = {ms, .16f * k * (1 + std::cos(a)) / (1 + ms * .03f), .16f * k * (1 - std::cos(a)) / (1 + ms * .03f), 2600}; } }
    else {
        f32 rad = walls ? w / f32(walls) : 2.f, up = top ? t / f32(top) : 2.f; if (ride || W.inVan) rad = 1, up = .7f, soak = .3f * f32(n); rad = std::max(rad, .4f); f32 hgt = up + 1.6f, V = PI * rad * rad * hgt, S = TAU * rad * (rad + hgt); r.seconds = clampf(.161f * V / (S * clampf(soak / f32(n), .05f, .9f)), .12f, 2.6f); r.bright = clampf(5200 - rad * 260, 1800, 5200); r.low = rad > 4 ? 90.f : 150.f; r.big = clampf((rad - 2.2f) / 4); r.wet = .34f * closed + .08f; if (deep::under(p)) { r.seconds = clampf(r.seconds * 1.7f + .35f + rad * .12f, .5f, 5.5f); r.wet += .16f; r.low = 70; } roomName = ride || W.inVan ? "car" : deep::under(p) ? rad > 6 ? "cavern" : "bunker" : rad > 5 ? "hall" : "room";
        u32 k = 0; for (u32 i = 0; i < 10 && k < 8; i += 1) if (looks[i].hit && looks[i].d < 20) { f32 x = dot(looks[i].dir, E.right), g = .3f * (1 - looks[i].soak) / (1 + looks[i].d * .25f); r.tap[k++] = {std::max(1.2f, looks[i].d * 2 / .343f), g * (1 - x) * .7f, g * (1 + x) * .7f, 4200}; }
    }
    roomNow = r;
}
// ---- wind: a gust is heard in the crowns first and in the leaves at your feet a second and a half later
static void windAndRain(f32 dt) {
    V3 p = E.at.p, w0 = wind(p), up = p + V3{0, 14, 0} - norm(flat(w0), {1, 0, 0}) * 22; f32 base = strength(w0), ahead = std::max(base, strength(wind(up)) * .95f); gust += (ahead - gust) * std::min(1.f, dt * (ahead > gust ? 2.4f : .8f)); leaf += (base - leaf) * std::min(1.f, dt * 1.2f);
    if ((slowT -= dt) < 0) { slowT = .4f; f32 r = forest::roof(p), g = forest::roof(p, true); openWant = 1 - clampf(r * 1.3f); hemWant = r > .05f ? clampf(g / r) : 0; frost = clampf((1.2f - W.weather.tempC) / 4); } f32 ta = std::min(1.f, dt * .8f); open_ += (openWant - open_) * ta; hem += (hemWant - hem) * ta;
    f32 c = E.closed, in1 = 1 - c * .74f, cut = c > .05f ? 20000 * std::pow(.045f, c) : 0, w = gust, wood = 1 - open_, rain = clampf(W.weather.rain), k = in1 * (1 - rain * .4f);
    static f32 rock; rock += (deep::closed(p) - rock) * std::min(1.f, dt * 2); in1 *= 1 - rock; k *= 1 - rock; rain *= 1 - rock;   // under the farm there is no weather
    bed(WindOpen, open_ * (.22f + w * .95f) * k, cut); bed(WindHard, wood * (1 - hem) * (.16f + w * .95f) * k, cut); bed(WindHem, wood * hem * (.24f + w) * k, cut); bed(WindGust, std::pow(clampf((w - .5f) / .5f), 1.4f) * .95f * k * (1 - hem * .3f), cut); bed(LeavesB, (wood * .75f + .15f) * (.06f + leaf * leaf * 1.35f) * in1 * (1 - W.weather.wetness * .75f) * (1 - frost * .4f), cut); bed(Quiet, (1 - w * .7f) * in1 * .9f, 0);
    f32 g = rain > .01f ? std::pow(rain, .6f) : 0; auto& l = mission::loadout(); auto& sh = l.wear[player::Shell]; f32 hood = c < .3f && (sh.find("shell") != sh.npos || sh.find("rain") != sh.npos) ? 1.f : 0.f; bed(RainLeaves, g * wood * (1 - c) * .95f, 0); bed(RainOpen, g * (.35f + open_ * .65f) * (1 - c) * (1 - hood * .3f), 0); bed(RainRoof, g * c * 1.15f, 0); bed(RainHood, g * hood * .75f, 0);
}
// ---- the brook: feel for the nearest running water, a few directions at a time
static f32 flow(f32 x, f32 z) { f32 l = land::waterLevel(x, z); if (l < -1e8f || l < land::height(x, z) + .03f) return 0; f32 a = land::waterLevel(x + 4, z), b = land::waterLevel(x - 4, z), c = land::waterLevel(x, z + 4), d = land::waterLevel(x, z - 4), f = 0; for (f32 q : {a, b, c, d}) if (q > -1e8f) f = std::max(f, std::fabs(q - l)); return clampf(f / .12f, .12f, 1); }
struct Wet { V3 at; f32 d = 1e9f, f = 0; }; static Wet wets[24]; static u32 wetN; static f32 brookG[2];
static void water(f32 dt) {
    V3 p = E.at.p; const bool rock = deep::closed(p) > .5f; if ((brookT -= dt) < 0) { brookT = .12f; for (int k = 0; k < 3; k++) { u32 i = wetN++ % 24; f32 a = f32(i) / 24 * TAU; Wet& w = wets[i]; w.d = 1e9f; for (f32 r : {1.5f, 4.f, 8.f, 13.f, 20.f, 30.f, 44.f, 64.f}) { f32 x = p.x + std::sin(a) * r, z = p.z + std::cos(a) * r, f = flow(x, z); if (f > 0) { w = {{x, land::waterLevel(x, z), z}, r, f}; break; } } } }
    int a = -1, b = -1; auto far_ = [&](const Wet& w) { return w.d > 1e8f ? 1e9f : dist(w.at, p) / std::max(.2f, w.f); }; for (int i = 0; i < 24; i++) if (far_(wets[i]) < 200 && (a < 0 || far_(wets[i]) < far_(wets[a]))) a = i; if (a >= 0) for (int i = 0; i < 24; i++) if (far_(wets[i]) < 200 && dist2(wets[i].at, wets[a].at) > 80 && (b < 0 || far_(wets[i]) < far_(wets[b]))) b = i; static V3 at[2]; int q[2] = {a, b};
    for (int k = 0; k < 2; k++) { if (q[k] >= 0) { V3 t = wets[q[k]].at; at[k] = brookG[k] < .02f ? t : at[k] + (t - at[k]) * std::min(1.f, dt * 1.5f); } f32 want = q[k] >= 0 && !rock ? wets[q[k]].f * (k ? .7f : 1) : 0; brookG[k] += (want - brookG[k]) * std::min(1.f, dt * 1.2f); if (brookG[k] > .01f) brook[k].play(k ? "brook_l" : "brook_s", at[k], {}, brookG[k], k ? 1.06f : 1); else brook[k].off(.5f); }
}
static V3 somewhere(f32 a, f32 b, f32 y0, f32 y1) { f32 t = R.f() * TAU, d = R.range(a, b), x = E.at.p.x + std::cos(t) * d, z = E.at.p.z + std::sin(t) * d; return {x, land::height(x, z) + R.range(y0, y1), z}; }
static void talk(f32 dt) {
    if (deep::closed(E.at.p) > .3f) return;   // no owl, no leaf, no thunder down there
    f32 h = W.hour, night = h > 18.3f || h < 6.2f ? 1 : h > 17.6f ? (h - 17.6f) / .7f : h < 7 ? (7 - h) / .8f : 0, wood = 1 - open_, wet = W.weather.wetness, rain = W.weather.rain, storm = clampf(rain * 1.4f + gust * .25f); hush = std::max(0.f, hush - dt / 40); ev::each<Shot>([&](const Shot& s) { if (dist(s.from, E.at.p) < 500) hush = std::max(hush, s.quiet ? .4f : 1.f); }); ev::each<Blast>([&](const Blast&) { hush = 1; });
    if ((leafT -= dt) < 0) { leafT = R.range(.6f, 5) / (.5f + gust * 2); if (wood > .4f && rain < .4f) hear(R.chance(.12f) ? "acorn" : "leaf_fall", somewhere(2, 14, 0, .2f), R.range(.4f, 1)); }
    if ((trunkT -= dt) < 0) { trunkT = R.range(7, 26) / (.35f + gust * 1.9f); if (wood > .4f) hear(W.weather.tempC < -1 && gust < .5f ? "frost_pop" : R.chance(.75f) ? "trunk_creak" : "trunk_knock", somewhere(12, 70, 4, 11), R.range(.5f, 1)); }
    if (wet > .35f && E.closed < .3f && wood > .4f && (dropT -= dt) < 0) { dropT = R.range(.15f, 1.8f) / (.3f + wet); hear("drip", somewhere(1, 9, 0, .1f), R.range(.5f, 1.2f)); } if (W.weather.cloud > .85f && rain > .6f && (thunderT -= dt) < 0) { thunderT = R.range(40, 160); Play p; p.inHead = true; p.bus = 5; p.gain = R.range(.4f, 1); play("thunder", p); }
    if (animalsElsewhere) return; // src/wild plays them
    if ((birdT -= dt) < 0) { birdT = R.range(5, 17) * (1 + storm * 3); if (night < .5f && hush < .3f) { f32 r = R.f(); const char* n = r < .27f ? "chickadee" : r < .45f ? "crow" : r < .57f ? "nuthatch" : r < .67f ? "woodpecker" : r < .74f ? "jay" : r < .8f ? "jay_bell" : r < .87f ? "squirrel_chuck" : r < .92f ? "raven" : r < .96f ? "pileated" : "scurry"; bool fa = !strcmp(n, "crow") || !strcmp(n, "raven"); hear(n, fa ? somewhere(110, 480, 14, 30) : !strcmp(n, "scurry") ? somewhere(8, 26, 0, .3f) : somewhere(18, 75, 4, 13), R.range(.6f, 1) * (1 - hush)); } }
    if ((nightT -= dt) < 0) { nightT = R.range(70, 210); if (night > .4f && storm < .7f) { f32 r = R.f(); hear(r < .55f ? "owl" : r < .75f ? "coyotes" : r < .9f ? "thud_far" : "raven", r < .55f ? somewhere(130, 420, 9, 14) : somewhere(600, 1500, 5, 20)); } else if (night < .4f && R.chance(.22f)) hear("geese", somewhere(300, 700, 160, 260)); }
}
void startWorld() { gust = leaf = 0; open_ = openWant = .5f; hem = hemWant = 0; slowT = hush = 0; for (auto& b : beds) b = {}; for (auto& b : brook) b = {}; brookG[0] = brookG[1] = 0; for (auto& w : wets) w = {}; closed = 0; roomT = 0; for (auto& l : looks) l = {}; brookT = 0; leafT = 2; trunkT = 6; dropT = 3; birdT = 3; nightT = 40; farT = 60; thunderT = 30; mixer::Room r; roomNow = r; }
void stepWorld(f32 dt) { roomAround(dt); windAndRain(dt); water(dt); talk(dt); }
// ---- what covers quiet sounds. Only from the game's own state, so the same seed hears the same
static std::atomic<u64> wetCell[1024];
static f32 brookLoud(V3 p) { // 0..1 at this place; remembered per 6 m
    i32 x = (i32)std::floor(p.x / 6), z = (i32)std::floor(p.z / 6); u32 k = hash32(x, z, 5) | 1; auto& c = wetCell[k & 1023]; u64 v = c.load(std::memory_order_relaxed); if (u32(v >> 32) == k) return f32(u32(v)) / 65535; f32 X = (f32(x) + .5f) * 6, Z = (f32(z) + .5f) * 6, best = 0; for (f32 r : {0.f, 5.f, 11.f, 19.f, 32.f}) for (int i = 0; i < (r > 0 ? 10 : 1); i++) { f32 a = f32(i) * TAU / 10 + r; f32 f = flow(X + std::sin(a) * r, Z + std::cos(a) * r); if (f > 0) best = std::max(best, f * std::min(1.f, 4 / std::max(r, 4.f))); } c.store(u64(k) << 32 | u32(clampf(best) * 65535), std::memory_order_relaxed); return best;
}
f32 masking(V3 p) {
    f32 w = strength(wind(p)), r = forest::roof(p), e = sq(.10f + w * (.45f + r * .35f) * (1 - W.weather.wetness * .3f)) + sq(clampf(W.weather.rain) * .75f) + sq(brookLoud(p) * .6f); for (auto& c : cars::all()) if (c.on) { f32 d2 = std::max(dist2(c.at.p, p), 9.f); e += sq(.9f) * 9 / d2 * 4; } if (!(mission::now().legs & mission::Power)) if (auto* g = mission::place("generator")) { f32 d2 = std::max(dist2(g->at, p), 16.f); e += sq(.8f) * 16 / d2; } return clampf(std::sqrt(e));
}
}
