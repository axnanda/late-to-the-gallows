// Effects, the game side and the picture side. How it works and what it costs: docs/fx.md.
#include "../deep/deep.h"
#include "fx.h"
#include "looks.h"
#include "plume.h"
#include "boil.h"
#include "wounds.h"
#include "../anim/anim.h"
#include "../cars/cars.h"
#include "../farm/farm.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../core/clock.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../mind/mind.h"
#include "../post/post.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include "../phys/phys.h"
#include "../player/player.h"
#include "../render/draw.h"
#include "../render/passes.h"
#include "../render/scene.h"
#include <bit>
#include <cstring>
struct Wreck;   // game/events.h
namespace matter { void spill(V3 p, Liquid l, f32 litres); }   // inner.h: only for the pictures of --fx
namespace fx {
using phys::Mat;
constexpr u32 SOFT = 8192, POOL = 65536, BLOCKS = POOL / 64, EMITS = 256, SOURCES = 256, CLOUDS = 256, MARKS = 2048, LIGHTS = 16, QUADS = 24576;
struct Emit { u32 first, count, look, seed; V3 at; f32 radius; V3 dir; f32 speed; V3 vel; f32 life; V4 tint; f32 size, alpha, delay, delayVar; V3 line; f32 pad; }; static_assert(sizeof(Emit) == 112);
struct Glow1 { V3 p; f32 range; V3 color; f32 radius; f32 born, seconds; };
struct Src { Burst b; f32 perSecond = 0, acc = 0, strength = 1, age = 0; draw::Lamp lamp; bool on = false; u8 life = 1; u32 plume = 0; /* smoke that goes on is one body (plume.h) */ };
struct Cloud { V3 p, v; f32 r, grow, dens, age, life, warm; };
struct MarkAt { V3 at, n; f32 size, turn, born, strength; u8 mark, tile; Id on; V3 inAt, inN; f32 grows = 0 /* seconds until it has its size */, dries = 0 /* seconds until it is gone */; bool red = false; u32 seed = 0; };
static Emit emits[EMITS]; static u32 nEmits; static f64 blockEnd[BLOCKS]; static u32 headSoft, headHard; static f64 now, drawnAt; static Rng rng{7};
static Src srcs[SOURCES]; static Cloud clouds[CLOUDS]; static u32 nClouds; static MarkAt marks[MARKS]; static u32 markHead, markCount; static Glow1 glows[LIGHTS]; static u32 glowHead; static f32 breathIn, leafDue;

// ---------------------------------------------------------------- births
// Every number that goes to the chip is looked at by its bits (fast floats may leave out a comparison): one place without a number would spread through the light and the picture before it
static bool fine(f32 a) { return (std::bit_cast<u32>(a) & 0x7f800000) != 0x7f800000; }
static bool fine(V3 a) { return fine(a.x) && fine(a.y) && fine(a.z); }
struct More { V3 dir{0, 1, 0}; f32 radius = .05f, speed = 1, life = 1, size = 1, alpha = 1, delay = 0, delayVar = 0; V3 vel{}, line{}; V4 tint{1, 1, 1, 1}; };
static u32 given[Looks];
static void emit(LookId id, V3 at, u32 count, const More& m = {}) {
    if (!count || nEmits >= EMITS || !fine(at) || !fine(m.dir) || !fine(m.vel) || !fine(m.line) || !fine(m.speed) || !fine(m.size) || !fine(m.life) || !fine(m.radius) || !fine(m.alpha)) return; const Look& l = looks[id]; bool hard = l.flags & Hard; u32 lo = hard ? SOFT : 0, room = hard ? POOL - SOFT : SOFT; u32& head = hard ? headHard : headSoft; count = std::min(count, room / 8); given[id] += count;
    if (head + count > room) head = 0; u32 first = lo + head; head += count; f64 end = now + m.delay + m.delayVar + l.life * (1 + l.lifeVar) * m.life + .1; for (u32 b = first / 64; b <= (first + count - 1) / 64; b++) blockEnd[b] = std::max(blockEnd[b], end);
    emits[nEmits++] = {first, count, id, rng.u(), at, m.radius, norm(m.dir), m.speed, m.vel, m.life, m.tint, m.size, m.alpha, m.delay, m.delayVar, m.line, 0};
}
static void light(V3 p, V3 candela, f32 range, f32 seconds, f32 radius = .1f) { if (!fine(p) || !fine(candela) || !fine(range) || range <= 0) return; glows[glowHead++ % LIGHTS] = {p, range, candela, radius, (f32)now, seconds}; draw::Light l; l.p = p; l.range = range; l.color = candela; l.radius = radius; draw::flash(l, seconds); }
static void cloud(V3 p, f32 r, f32 grow, f32 dens, f32 life, f32 warm = 0, f32 up = 0) { if (nClouds < CLOUDS) clouds[nClouds++] = {p, {0, up, 0}, r, grow, dens, 0, life, warm}; }

static V4 hotAt; void heat(V3 at, f32 hot) { if (fine(at) && fine(hot)) hotAt = v4(at, clampf(hot)); }
u32 grains(u32 look) { return look < Looks ? given[look] : 0; }   // since the start; for tests
static V3 tintOf(u32 mat) { switch (Mat(mat)) { case Mat::Brick: return {1.12f, .88f, .82f}; case Mat::Concrete: case Mat::Rock: return {1.5f, 1.65f, 1.9f}; case Mat::Wood: case Mat::Board: case Mat::WoodLive: return {1.35f, 1.2f, 1}; case Mat::Glass: case Mat::Ice: return {2, 2.2f, 2.6f}; case Mat::Hay: return {1.5f, 1.35f, .8f}; case Mat::Paper: case Mat::Cloth: return {1.6f, 1.6f, 1.7f}; case Mat::Metal: case Mat::Sheet: case Mat::Rubber: case Mat::Plastic: return {.7f, .75f, .85f}; default: return {1, 1, 1}; } }
static bool eyeBelow;   // he is in the halls: his eyes are used to the dark, whatever the sun does above (set in worldStep)
static land::Spot soilAt(V3 p) { if (p.y < land::height(p.x, p.z) - 1.4f) { land::Spot s{}; s.kind = land::Rock; return s; } return land::spot(p.x, p.z); }   // under the ground there are floors, whatever grows and stands above
static f32 dryness() { return 1 - .8f * clampf(W.weather.wetness * 1.2f + W.weather.rain); }

// what a blow shakes out of the crowns above: leaves in the light, a moment later, slowly. Nothing under bare sky
static void shaken(V3 at, f32 r, u32 n, f32 late) {
    f32 full = forest::roof({at.x, land::height(at.x, at.z) + 1.2f, at.z}); if (full < .15f || !n) return; u32 k = std::max(1u, u32(f32(n) * std::min(full * 1.4f, 1.f))); f32 g = land::height(at.x, at.z);
    emit(LeafDead, {at.x, g + 6.5f, at.z}, k, {.dir = {0, -1, 0}, .radius = r, .speed = .35f, .life = 1.1f, .size = .95f, .delay = late, .delayVar = .9f, .tint = {1.6f, 1.35f, .85f, 1}}); emit(LeafDead, {at.x, g + 4.2f, at.z}, 1 + k / 2, {.dir = {0, -1, 0}, .radius = r * .7f, .speed = .3f, .life = .9f, .size = .8f, .delay = late, .delayVar = .7f});
}
// flames. Each is a picture book of 64 pictures that starts anywhere in its first third, lives about a second and overlaps with two or three others: so nothing repeats and nothing stands still
static f32 lickLeft, lickAsked, lickShare = 1;
void lick(const Pose& at, V3 half, f32 high, f32 dt, V3 vel) {
    if (!fine(at.p) || !fine(half) || !fine(high) || high < .04f || dt <= 0) return; high = std::min(high, 3.6f); half = {std::fabs(half.x), std::fabs(half.y), std::fabs(half.z)}; f32 area = half.x * half.z + half.y * std::max(half.x, half.z), seats = clampf(area * 4 / (.30f * high * high), 1.3f, 7), life = 1.12f * std::sqrt(high), want = 3.0f * seats / life * dt; lickAsked += want;
    f32 n = want * lickShare, big = std::min(1.45f, 1 / std::sqrt(std::max(lickShare, .1f))); u32 k = u32(n) + (rng.f() < n - std::floor(n)); for (u32 i = 0; i < std::min(k, 6u) && lickLeft >= 1; i++) { lickLeft -= 1; auto any = [&] { return at * V3{rng.range(-1, 1) * half.x, rng.range(-1, 1) * half.y, rng.range(-1, 1) * half.z}; }; V3 p = any(); if (V3 q = any(); q.y > p.y) p = q; f32 z = high * big * rng.range(.72f, 1.25f); emit(Flame_, p - V3{0, .085f * z, 0}, 1, {.radius = 0, .life = std::sqrt(z), .size = 1.45f * z, .alpha = rng.range(.75f, 1.f), .vel = vel, .tint = {rng.range(.75f, 1.15f), 1, 1, 1}}); }
    if (rng.f() < dt * (1.2f + 1.5f * high)) emit(Ember, at.p + V3{0, half.y + .3f * high, 0}, 1 + u32(2 * high), {.radius = .3f * high + half.x, .speed = .8f + .5f * high, .life = .8f + .3f * high, .delayVar = .3f}); if (rng.f() < dt * .7f) emit(Coal, at.p + V3{0, half.y, 0}, 2, {.radius = half.x + half.z, .size = .6f + .5f * rng.f()});
}
#include "shot.inl"
static bool smokeHangs() { return nClouds > 0; }
static Id carHot;
Source source(const Burst& b, f32 perSecond); void stop(Source s);
#include "world.inl"

static void blacken(V3 at, f32 s) { // black on walls and ceilings: on each wall one stain where it was closest, a pale one drawn upwards by the heat, and thin splashes farther off
    struct Wall { V3 at, n; f32 d; Id on; } w[4]; u32 n = 0; f32 far_ = 3.2f * s, turn = rng.f() * TAU; for (int k = 0; k < 14; k++) { f32 a = turn + TAU * k / 10; V3 d = k < 10 ? norm(V3{std::cos(a), .05f, std::sin(a)}) : k < 13 ? norm(V3{std::cos(a * 3), .9f, std::sin(a * 3)}) : V3{0, 1, 0}; auto h = phys::ray(at, at + d * far_, phys::World); if (!h || h.normal.y > .7f) continue; u32 q = 0; while (q < n && dot(w[q].n, h.normal) < .8f) q++; if (q == n) { if (n < 4) w[n++] = {h.at, h.normal, h.dist, h.owner}; } else if (h.dist < w[q].d) w[q] = {h.at, h.normal, h.dist, h.owner}; }
    for (u32 q = 0; q < n; q++) { auto& a = w[q]; if (auto h = phys::ray(at, at - a.n * far_, phys::World); h && dot(h.normal, a.n) > .8f) a = {h.at, h.normal, h.dist, h.owner}; f32 k = 1 - a.d / far_; bool wall = std::abs(a.n.y) < .5f; mark(Soot, a.at, a.n, (.8f + 1.5f * k) * s, a.on, rng.f() * TAU, clampf(.30f + .8f * k, 0, .95f)); if (k < .15f) continue;
        V3 along = wall ? norm(cross({0, 1, 0}, a.n), {1, 0, 0}) : V3{1, 0, 0}, up_ = wall ? V3{0, 1, 0} : V3{0, 0, 1}; mark(Soot, a.at + up_ * (.75f * s) + along * (rng.range(-1, 1) * .2f * s), a.n, (1.4f + 1.3f * k) * s, a.on, rng.f() * TAU, .22f + .30f * k); mark(Soot, a.at + along * (rng.range(-1, 1) * .9f * s) - up_ * (.2f * s), a.n, (.9f + .8f * k) * s, a.on, rng.f() * TAU, .15f + .25f * k); }
}
// The big clods of a charge: thrown high, each on its own way that is worked out here too, so that dust jumps up where and when it comes down
static void clods(V3 g, f32 s, f32 ss, V4 soil) {
    u32 n = u32(clampf(16 * s, 5, 28)); const Look& l = looks[Clod]; for (u32 i = 0; i < n; i++) {
        f32 a = rng.f() * TAU, flat_ = .12f + .75f * rng.f() * rng.f(), v0 = rng.range(9, 19) * ss, big = rng.range(5.5f, 11) * std::min(1.3f, .5f + .5f * s); V3 v{std::cos(a) * flat_ * v0, std::sqrt(std::max(.1f, 1 - flat_ * flat_)) * v0, std::sin(a) * flat_ * v0}, p = g; emit(Clod, g + V3{0, .1f, 0}, 1, {.radius = .2f * s, .speed = 0, .life = 1.3f, .size = big, .vel = v, .tint = {soil.x * .85f, soil.y * .85f, soil.z * .85f, 1}});
        f32 t = 0; for (int k = 0; k < 100; k++, t += .05f) { v = v * std::exp(-l.drag * .05f); v.y -= l.gravity * .05f; p += v * .05f; if (v.y < 0 && p.y < land::height(p.x, p.z)) break; }
        if (t < 5) { p.y = land::height(p.x, p.z) + .06f; emit(HitDust, p, 2, {.dir = {v.x * .1f, 1, v.z * .1f}, .radius = .05f, .speed = .45f, .life = .8f, .size = .035f * big, .alpha = .8f * dryness(), .delay = t, .tint = {soil.x * .75f, soil.y * .72f, soil.z * .68f, 1}}); emit(Clod, p, 4, {.dir = {0, 1, 0}, .radius = .05f, .speed = .5f, .size = .12f * big, .delay = t}); } }
}
// A blast is over before one has understood it: a flash of two pictures, arms of dust that shoot out, spikes of earth, a dirty ball of fire that its own soot swallows, smoke that the wind takes; clods still fall when all is over.
// What it looks like depends on where it was: a charge in the ground throws earth and shows hardly a flame; fuel makes a rolling ball that climbs, black on its skin; something small in the air (a drone) is a crack, a puff and falling bits.
static void blast(V3 at, f32 kg, f32 fire) {
    f32 s = std::cbrt(std::max(kg, .02f)), ss = std::sqrt(s), dry = dryness(); land::Spot sp = soilAt(at); f32 ground = land::height(at.x, at.z); if (at.y < ground - 1.4f) { auto h = phys::ray(at + V3{0, .2f, 0}, at - V3{0, 6, 0}, phys::World); ground = h ? h.at.y : at.y - .5f; dry = 1; } /* in a hall */ f32 up = at.y - ground; bool low = up < .8f + .9f * s, fuel = fire > .25f, wet = sp.kind == land::Water || sp.water > .1f; V3 g{at.x, low ? ground + .03f : at.y, at.z}, w = wind(at);
    V4 soil0 = sp.kind == land::Asphalt || sp.kind == land::Gravel || sp.kind == land::Rock ? V4{.20f, .19f, .175f, 1} : sp.kind == land::Leaves || sp.kind == land::Moss || sp.kind == land::Needles ? V4{.115f, .092f, .068f, 1} : V4{.145f, .118f, .088f, 1};   // dust in the air sends back more light than the earth it came from
    f32 night = 1 - smooth(20, 4000, daylight());   // the eye is wide open at night: the true light would only make the picture white
    light(at + V3{0, .4f, 0}, V3{1, .80f, .55f} * (2.5e6f * s * s * (1 - .9996f * night)), 40 + 45 * s, .07f, .3f * s); f32 burnt = fuel ? 1.5f * ss : .35f; light(at + V3{0, 1.2f * s, 0}, V3{1, .50f, .18f} * (2.2e5f * std::max(fire, .12f) * s * s * (1 - .998f * night)), 26 + 30 * s, burnt, .8f * s);
    // the flash: a torn star, not a disc
    emit(FlashFire, at + V3{0, .3f * s, 0}, 1, {.speed = 0, .life = 1.5f, .size = 6.5f * s}); emit(FlashFire, at + V3{0, .3f * s, 0}, 4, {.radius = .5f * s, .speed = .4f, .life = 1.2f, .size = 3.2f * s});
    // fire, soot and dust are ONE body that boils (boil.h): for a charge the fire lasts a third of a second, down in the dust; fuel rolls and climbs for seconds, black on its skin. In a room there is no space for it to roll: there it is grains, and what they leave hangs
    f32 ball = fuel ? 2.3f * s * (.55f + .75f * fire) : 1.7f * s; Under roof_ = roofOver(at); bool room = roof_.in || at.y < land::height(at.x, at.z) - 1.4f, walls = roof_.room != nullptr; V3 ground_{soil0.x, soil0.y, soil0.z};
    if (!room || walls) {
        Boil c; c.at = at; c.ground = ground; c.soil = ground_; c.hot = fuel ? 1.f : std::max(fire, .10f + .45f * clampf(1 - s)); c.life = fuel ? 9 + 5 * ss : 5.5f + 4.5f * ss;
        if (fuel) { c.wide = 1.25f * ball; c.rise = 6.0f * ss; c.lift = 3.4f * ss; c.burns = 2.3f * ss * (.6f + .5f * fire); c.skirt = low ? 2.6f * s : 0; c.stem = low ? .36f : 0; c.soiled = low ? .28f : 0; c.soot = {.034f, .030f, .027f}; c.thick = 1.35f; }
        else if (low) { c.wide = 1.75f * s; c.rise = 6.5f * ss; c.lift = 1.1f * ss; c.burns = .34f * ss; c.skirt = wet ? 0 : (3.4f * s + 1) * (.45f + .55f * dry); c.stem = .74f; c.soiled = wet ? .1f : .80f; c.soot = {.060f, .053f, .046f}; c.thick = 1.0f; }
        else { c.wide = 1.35f * s; c.rise = .8f; c.lift = .5f; c.burns = .22f * ss; c.skirt = up < 3 * s && !wet ? 2.2f * s * dry : 0; c.stem = 0; c.soiled = 0; c.soot = {.10f, .10f, .105f}; c.thick = .75f; }
        if (walls) { V3 h = roof_.room->half; f32 most = 1.1f * std::max(1.f, std::min(h.x, h.z)); c.room = roof_.room->at; c.roomHalf = h; c.ground = at.y - std::min(at.y - (c.room.p.y - h.y), 1.5f); c.wide = std::min(c.wide, most); c.skirt = std::min(std::max(c.skirt, 2.5f * s), 1.2f * most); c.rise *= .5f; c.lift = .25f; c.life = 9 + 4 * ss; c.soil = V3{.21f, .195f, .17f}; c.soiled = fuel ? .35f : .65f; c.thick *= .55f; }   // plaster, boards and what lay on the floor
        boil(c);
    } else if (fuel) { emit(Ball_, at + V3{0, .25f * ball, 0}, 5, {.radius = .42f * ball, .speed = 1.6f * s, .life = 1.7f * ss, .size = 1.25f * ball, .delayVar = .05f}); emit(Ball_, at + V3{0, .55f * ball, 0}, 5, {.radius = .60f * ball, .speed = 1.2f * s, .life = 1.7f * ss, .size = .95f * ball, .delay = .06f, .delayVar = .18f, .vel = {w.x * .4f, 1.0f * ss, w.z * .4f}}); } else emit(Ball_, at + V3{0, .2f * ball, 0}, 4, {.radius = .45f * ball, .speed = 2 * s, .life = .22f + .10f * s, .size = 1.15f * ball, .delayVar = .03f});
    emit(Spark, at, u32(70 * s), {.radius = .2f, .speed = 3.4f, .life = .9f, .size = 1.7f}); if (fire > .05f) { emit(Ember, at, u32(90 * s * fire), {.radius = s, .speed = 6, .life = 1.6f, .size = 1.6f, .delayVar = .5f}); emit(Coal, at, u32(30 * s * fire), {.radius = .6f * s, .speed = 9 * ss, .size = 1.2f}); }
    // arms: lumps on one straight way each, the quick ones ahead
    V4 soil = sp.kind == land::Asphalt || sp.kind == land::Gravel || sp.kind == land::Rock ? V4{1.7f, 1.9f, 2.3f, 1} : V4{1, 1, 1, 1}; u32 arms = u32(clampf(6 * s, 3, 11)); f32 turn = rng.f() * TAU; for (u32 i = 0; i < arms; i++) { f32 a = turn + TAU * (f32(i) + rng.f() * .8f) / f32(arms), high = low ? rng.range(.25f, 1.5f) : rng.range(-.8f, 1.2f); V3 d = norm(V3{std::cos(a), high, std::sin(a)}); emit(Arm, at, 7, {.dir = d, .speed = rng.range(.55f, 1.25f) * ss, .life = rng.range(.6f, 1.1f), .size = .85f * s, .tint = fuel ? V4{.45f, .45f, .47f, 1} : low ? soil : V4{1.4f, 1.5f, 1.8f, 1}}); }
    if (low) {
        if (!wet && !room) { f32 e = (fuel ? 7.f : 12.5f) * std::max(kg < 1 ? std::sqrt(kg) : s, .12f) * (1 - .5f * clampf(up / (.8f + .9f * s))); emit(EarthJet, g, 1, {.radius = 0, .life = ss, .size = e, .tint = soil}); emit(EarthJet, g, 2, {.radius = .3f * s, .life = .85f * ss, .size = .68f * e, .delayVar = .04f, .tint = soil}); }
        /* the ring: pressed out along the ground, over the grass, faster than a man runs */ emit(DustRing, g + V3{0, .12f * s, 0}, 44, {.radius = .3f * s, .speed = 1.9f * ss, .life = .9f, .size = .62f * s, .alpha = (.45f + .75f * dry) * (wet ? .2f : 1), .tint = {soil.x * .36f, soil.y * .34f, soil.z * .31f, 1}}); if (room && !walls) emit(DirtSmoke, g, 12, {.dir = {0, 1, 0}, .radius = .6f * s, .speed = 1.5f * ss, .life = 1.9f, .size = .85f * s, .alpha = .95f, .delay = .05f, .delayVar = .3f, .tint = {soil.x * .5f, soil.y * .47f, soil.z * .43f, 1}});
        if (room) { /* a floor of boards or stone: no earth flies, but splinters, grit and what lay on it */ emit(SplinterWood, g, u32(60 * s), {.radius = .3f * s, .speed = 1.7f * ss, .size = 1.6f, .delayVar = .03f}); emit(Grit, g, u32(90 * s), {.radius = .3f * s, .speed = 1.9f * ss, .size = 1.3f}); emit(PaperBit, g, u32(16 * s), {.radius = .8f * s, .speed = 2.2f * ss, .delayVar = .1f}); } else {
        emit(Clod, g, u32(170 * s), {.radius = .3f * s, .speed = 3.0f * ss, .size = 1.6f}); emit(Clod, g, u32(50 * s), {.dir = {0, 1, 0}, .radius = .3f * s, .speed = 3.4f * ss, .size = 4.0f}); } if (!wet && !room) clods(g, s, ss, soil); if (sp.kind == land::Grass || sp.kind == land::Field) emit(NeedleBit, g, u32(80 * s), {.radius = 1.2f * s, .speed = 4.5f * ss, .life = .5f, .size = 1.6f, .delayVar = .05f, .tint = {1, 1.2f, 1, 1}});
        if (sp.kind == land::Leaves || sp.kind == land::Moss || sp.kind == land::Needles) emit(LeafDead, g + V3{0, .3f, 0}, u32(90 * s), {.radius = 3 * s, .speed = 3.5f, .life = .5f, .delayVar = .12f});
        if (wet) { emit(WaterDrop, g, u32(300 * s), {.radius = s, .speed = 3, .size = 2}); emit(SplashMist, g, 20, {.radius = s, .speed = 3, .life = 2.4f, .size = 3 * s}); } else mark(Soot, g, land::normal(at.x, at.z), 1.7f * s, {}, rng.f() * TAU); }
    else emit(MetalBit, at, u32(clampf(30 * s, 8, 60)), {.radius = .15f, .speed = 1.6f, .size = 2.2f});
    // what stays: brown and thin after a charge, black and thick after fuel; it leaves with the wind
    if (!room || walls) {} else if (fuel) emit(BallSmoke, at + V3{0, .7f * ball, 0}, 12 + u32(8 * fire), {.radius = .55f * ball, .speed = .9f * s, .life = 1 + .5f * fire, .size = .66f * s * (1 + .5f * fire), .alpha = 1, .delay = .22f, .delayVar = .8f, .vel = {0, 1.8f * ss, 0}}); else emit(BallSmoke, at + V3{0, .5f * s, 0}, low ? 16 : 6, {.radius = .8f * s, .speed = s, .life = low ? 1.5f : .6f, .size = (low ? .62f : .55f) * s, .alpha = low ? .75f : .55f, .delay = .06f, .delayVar = low ? .8f : .35f, .tint = low ? V4{1.45f * soil.x, 1.3f * soil.y, 1.12f * soil.z, 1} : V4{1.5f, 1.6f, 1.8f, 1}});
    if (fire > .02f || kg > .06f) blacken(at, s);
    if (low) shaken(at, 7 * s, u32(70 * s), .05f);
    cloud(at + V3{0, .8f * s, 0}, 1.2f * s, .55f * s, 1.4f, 9 + 5 * fire, fire, .8f);
}

void burst(const Burst& b) {
    f32 s = b.size, ss = std::sqrt(std::max(s, .01f)); auto n = [&](f32 usual) { return b.count ? b.count : std::max(1u, u32(usual)); }; bool own = b.color.x + b.color.y + b.color.z > 0; auto T = [&](LookId id) { V3 c = looks[id].color; return own ? V4{b.color.x / c.x, b.color.y / c.y, b.color.z / c.z, 1} : V4{1, 1, 1, 1}; };
    // Burst.color is the colour the thing really has (share of light sent back)
    f32 life = b.seconds; V3 d = norm(b.dir);
    switch (b.what) {
    case Muzzle: gas(b.at, d, s, b.color.w > 0 ? Mouth::Can : s < .6f ? Mouth::Bare : Mouth::Hider, b.color.w > 0 ? .1f : 1, {}); break;   // size: 1 = rifle, .5 = pistol, 2 = heavy; color.w > 0 = quiet
    case Port: emit(PortGas, b.at, 2, {.dir = d, .size = .7f + .3f * ss, .alpha = life > 0 ? life : 1, .delayVar = .05f, .vel = player::me().v * .7f}); break;
    case Thread: emit(Wisp, b.at, 1, {.dir = d, .size = .7f + .6f * s, .alpha = clampf(s), .vel = player::me().v * .6f}); break;
    case Whizz: whizz(b.at, d, s); break;
    case Tracer: tracer(b.at, b.at + b.dir, 600, b.color); break;
    case Impact: impact(b.at, d, -d, Mat(b.mat), s, 2000 * s); break;
    case Dust: emit(DustPuff, b.at, n(4 * ss), {.dir = d, .radius = .15f * s, .speed = ss, .life = life > 0 ? life / 2.4f : 1, .size = s, .alpha = dryness(), .tint = own ? T(DustPuff) : v4(tintOf(b.mat), 1)}); break;
    case Splinters: emit(SplinterWood, b.at, n(14 * s), {.dir = d, .radius = .1f * s, .speed = ss, .size = ss, .tint = T(SplinterWood)}); emit(ChipWood, b.at, n(14 * s), {.dir = d, .radius = .1f * s, .speed = ss, .tint = T(ChipWood)}); emit(DustPuff, b.at, 2, {.dir = d, .speed = .6f, .life = .7f, .size = .6f * ss, .alpha = .5f, .tint = {1.35f, 1.2f, 1, 1}}); break;
    case Sparks: emit(Spark, b.at, n(16 * s), {.dir = d, .speed = ss, .size = ss}); emit(SparkFine, b.at, 4 + u32(14 * s), {.dir = d, .speed = ss}); emit(SparkBig, b.at, 1 + u32(3 * s), {.dir = d, .speed = .8f * ss}); if (s > .8f) light(b.at, V3{1, .6f, .3f} * (30 * s), 5, .08f); break;
    case Glass: glass(b.at, d, s, n(26 * s)); break;
    case Blood: emit(BloodMist, b.at, 2, {.dir = d, .size = ss}); emit(BloodDrop, b.at, n(12 * s), {.dir = d, .speed = ss}); break;
    case Leaves: emit(LeafDead, b.at, n(8 * s), {.dir = d, .radius = .4f * s, .speed = ss, .life = life > 0 ? life / 14 : .4f, .tint = T(LeafDead)}); break;
    case Smoke: emit(Column, b.at, n(2), {.dir = d, .radius = .3f * s, .speed = ss, .life = life > 0 ? life / 11 : 1, .size = s, .tint = T(Column)}); if (s > .5f) cloud(b.at, .6f * s, .32f * s, .5f / std::max(1.f, (f32)n(2)), life > 0 ? life : 9, .4f, 1.4f); break;
    case SmokeScreen: emit(Screen, b.at, n(9 * ss), {.dir = d, .radius = .5f * s, .speed = ss, .life = life > 0 ? life / 15 : 1, .size = .9f * ss, .tint = T(Screen)}); cloud(b.at + V3{0, .8f, 0}, 1.1f * s, .24f * s, 2.2f, life > 0 ? life : 14, 0); break;
    case Flame: if (life > 0 && life < 1) { for (int i = 0; i < 7; i++) emit(FireJet, b.at, 2, {.dir = d, .size = s * .85f, .delay = .019f * i /* the gun asks every .1 s and up to one picture later: spread evenly over that time, or the stream falls into lumps two metres apart */, .delayVar = .019f, .line = d * (21.f / 60)}); emit(Ember, b.at + d * 2.f, 3, {.dir = d, .radius = .4f, .speed = 7}); } /* a stream of fire */
        else { u32 k = life > 0 ? std::min(u32(life * 6), 40u) : n(1); emit(Flame_, b.at, k, {.radius = (life > 0 ? .55f : .20f) * s, .life = 1.2f * ss, .size = s * (life > 0 ? 1.1f : 1.45f), .delayVar = std::max(0.f, life - 1)}); if (life > 0) { emit(Flame_, b.at, 12, {.radius = .75f * s, .life = ss, .size = .95f * s, .delayVar = .5f}); /* it is a pool of fire at once */ light(b.at + V3{0, .7f * s, 0}, V3{1, .52f, .18f} * (280 * s), 10 + 8 * s, std::min(life, 2.5f), .4f * s); /* until the fire itself gives light */ emit(Ember, b.at, 40, {.radius = .3f, .speed = 3}); emit(Ball_, b.at + V3{0, .3f * s, 0}, 3, {.radius = .3f * s, .life = .5f, .size = .8f * s, .delayVar = .06f}); emit(Coal, b.at, 24, {.radius = .3f * s, .speed = 4, .size = 1.2f}); } } break;   // it splashes, then burns on the ground
    case Embers: emit(Ember, b.at, n(6 * s), {.dir = d, .radius = .4f * s, .speed = ss}); break;
    case Blast: if (b.color.w > 0) blast(b.at, s, b.color.w); else { emit(FlashFire, b.at, 3, {.speed = .2f, .life = 2, .size = 2.6f * s}); emit(HitDust, b.at, 7, {.dir = {0, 1, 0}, .radius = .15f, .speed = 1.6f * s, .life = 1.4f, .size = 1.1f * s, .tint = {2.1f, 2.4f, 3.1f, 1}}); emit(Spark, b.at, 40, {.speed = 1.8f, .life = .6f}); } break;   // color.w = 0: only a bang and light, no earth and no fire
    case Splash: emit(WaterDrop, b.at, n(40 * s), {.dir = {0, 1, 0}, .radius = .2f * s, .speed = ss, .size = 1.4f}); emit(WaterSheet, b.at, 3 + u32(9 * s), {.dir = {0, 1, 0}, .radius = .15f * s, .speed = .8f * ss, .size = ss}); crown(b.at, 5 * s); emit(SprayMist, b.at, 2, {.dir = {0, 1, 0}, .radius = .2f * s, .speed = .6f * ss, .size = ss, .alpha = .6f}); break;
    case Breath: emit(BreathPuff, b.at, n(2), {.dir = d, .size = ss, .delayVar = .5f, .tint = T(BreathPuff)}); break;
    case Exhaust: emit(ExhaustPuff, b.at, n(1), {.dir = d, .speed = ss, .size = ss, .tint = T(ExhaustPuff), }); break;
    case Steam: emit(SteamPuff, b.at, n(2), {.dir = d, .radius = .05f * s, .speed = ss, .size = ss, .tint = T(SteamPuff)}); break;
    case Haze: haze(b.at, s, .3f * s, own ? T(HangIn) : v4(tintOf(b.mat), 1)); break;
    case Trickle_: trickle(b.at, s); break;
    case Drip_: drip(b.at, s); break;
    case Arc: if (within(b.at, 80)) arc(b.at, d, s); break;
    case Grinder: if (within(b.at, 60)) { for (u32 i = 0; i < 5; i++) { f32 t = .02f * i; emit(SparkFine, b.at, 14, {.dir = d, .radius = .004f, .speed = 1.5f, .life = 1.2f, .size = 1.2f, .delay = t, .delayVar = .02f, .line = d * .08f}); emit(Spark, b.at, 8, {.dir = d, .radius = .004f, .speed = 1.15f * ss, .life = 1.1f, .size = .9f, .delay = t, .delayVar = .02f, .line = d * .10f}); } emit(SparkBig, b.at, 3, {.dir = d, .speed = 1.3f, .delayVar = .1f}); light(b.at + d * .08f, V3{1, .62f, .28f} * (mix(260.f, 18.f, 1 - smooth(20, 4000, daylight())) * s), 5, .10f, .03f); } break;
    case Spray: emit(SprayMist, b.at, n(2 + 2 * s), {.dir = d, .radius = .1f * s, .speed = ss, .size = ss}); emit(WaterDrop, b.at, 6 + u32(20 * s), {.dir = d, .radius = .1f * s, .speed = ss}); break;
    case Mud: emit(MudClot, b.at, n(14 * s), {.dir = d, .radius = .08f, .speed = ss, .size = .8f + .4f * s}); break;
    case SteamPipe: emit(SteamJet, b.at, n(2), {.dir = d, .radius = .01f, .speed = ss, .size = ss, .line = d * (.2f * ss), .tint = T(SteamJet)}); emit(SteamPuff, b.at + d * (.7f * ss), 1, {.dir = d, .radius = .1f, .size = .8f * ss, .alpha = .6f}); break;
    case Feathers: emit(FeatherFall, b.at, n(9 * s), {.dir = d, .radius = .2f, .speed = ss, .tint = T(FeatherFall)}); break;
    case Litter: emit(PaperBit, b.at, n(8 * s), {.dir = d, .radius = .2f, .speed = ss, .tint = T(PaperBit)}); emit(LeafDead, b.at, 3, {.dir = d, .radius = .3f, .life = .3f}); break;
    default: break; }
}
void jet(V3 at, V3 vel, bool dark, f32 r) { f32 v = len(vel), k = clampf(r * 200, .5f, 2); emit(WaterDrop, at, 2, {.dir = norm(vel), .radius = r * .5f, .speed = .06f, .life = 1.2f, .size = .85f * k, .vel = vel, .line = vel * (.5f / 60), .tint = dark ? V4{.30f, .24f, .16f, 1} : V4{1, 1, 1, 1}}); if (v > .5f && rng.chance(.2f)) emit(WaterDrop, at, 1, {.dir = norm(vel), .speed = .3f, .life = 1.2f, .size = .5f * k, .vel = vel * .8f, .tint = dark ? V4{.30f, .24f, .16f, 1} : V4{1, 1, 1, 1}}); }
void tracer(V3 a, V3 b, f32 speed, V4 color) { V3 d = b - a; f32 l = len(d); if (l < 1) return; V4 c = color.x + color.y + color.z > 0 ? color : V4{1, .35f, .12f, 1}; emit(TracerRound, a + d * std::min(.5f, speed * .0045f / l) /* its tail begins at the muzzle, not behind the man */, 1, {.dir = d, .radius = 0, .speed = speed, .life = l / speed, .size = 1, .tint = {c.x, c.y * 1.6f, c.z * 1.5f, 1}}); }

// ---------------------------------------------------------------- things that go on: fires, chimneys, exhausts
Source source(const Burst& b, f32 perSecond) { for (u32 i = 0; i < SOURCES; i++) if (!srcs[i].on) { u8 l = srcs[i].life; srcs[i] = {}; srcs[i].b = b; srcs[i].perSecond = perSecond; srcs[i].on = true; srcs[i].life = l; srcs[i].acc = perSecond > 0 ? 1.f : 0.f; /* it is there at once */ if (b.what == Flame) { draw::Light g; g.p = b.at; g.range = 8 + 8 * b.size; g.color = {1, .5f, .2f}; srcs[i].lamp = draw::lamp(g); } if (b.what == Smoke && fine(b.at)) { V3 c = b.color.x + b.color.y + b.color.z > 0 ? b.color.xyz() : looks[Column].color; srcs[i].plume = plumeNew(b.at, b.size, c, b.color.w > 0 ? b.color.w : 1); } return {(u32)l << 16 | (i + 1)}; } return {}; }
static Src* src(Source s) { u32 i = (s.v & 0xffff) - 1; return s.v && i < SOURCES && srcs[i].on && srcs[i].life == u8(s.v >> 16) ? &srcs[i] : nullptr; }
void move(Source s, V3 at, V3 dir, f32 strength) { if (Src* x = src(s)) { x->b.at = at; x->b.dir = dir; x->strength = strength; } }
void stop(Source s) { if (Src* x = src(s)) { if (x->lamp) draw::drop(x->lamp); x->lamp = {}; if (x->plume) plumeEnd(x->plume); x->plume = 0; x->on = false; x->life++; if (!x->life) x->life = 1; } }

// ---------------------------------------------------------------- marks
static bool poseOf(Id i, Pose& p, bool show) { if (kindOf(i) == Kind::Car) { if (auto* c = cars::find(i)) { p = show && c->body ? phys::shown(c->body) : c->at; return true; } return false; } if (kindOf(i) == Kind::Thing || kindOf(i) == Kind::Structure) if (auto* t = matter::find(i); t && t->body) { p = show ? phys::shown(t->body) : phys::pose(t->body); return true; } return false; }
void mark(Mark m, V3 at, V3 normal, f32 size, Id on, f32 turn, f32 strength) {
    if (!fine(at) || !fine(normal) || !fine(size) || size <= 0) return; MarkAt& k = marks[markHead]; markHead = (markHead + 1) % MARKS; markCount = std::min(markCount + 1, MARKS); k = {at, norm(normal), size, turn != 0 ? turn : rng.f() * TAU, (f32)now, strength, (u8)m, u8(m * 4 + rng.below(4)), {}, {}, {}, 0, 0, false, rng.u()}; Pose p; if (on && poseOf(on, p, false)) { k.on = on; Pose q = inverse(p); k.inAt = q * at; k.inN = rot(q.q, k.n); }
}
static void markOf(const Hit& h) {
    if (h.joule < 40 || h.cut) return; f32 s = .018f + .010f * std::sqrt(h.joule / 1000); switch (Mat(h.material)) { case Mat::Wood: case Mat::Board: case Mat::WoodLive: mark(HoleWood, h.at, h.normal, s * 2.2f, h.on); break; case Mat::Metal: case Mat::Sheet: mark(HoleMetal, h.at, h.normal, s * 1.7f, h.on); break; case Mat::Glass: case Mat::Ice: mark(HoleGlass, h.at, h.normal, .11f, h.on); break; case Mat::Rock: case Mat::Brick: case Mat::Concrete: mark(HoleStone, h.at, h.normal, s * 2.8f, h.on); break; case Mat::Earth: mark(HoleEarth, h.at, h.normal, s * 3, h.on); break;
    case Mat::Flesh: { V3 to = h.at + norm(h.dir + V3{0, -.25f, 0}) * 3; if (auto r = phys::ray(h.at + h.dir * .3f, to, phys::World | phys::Moving, h.on)) mark(BloodMark, r.at, r.normal, .16f + .14f * rng.f(), r.owner); else { V3 g{h.at.x + h.dir.x * .5f, 0, h.at.z + h.dir.z * .5f}; bool in = deep::under(h.at); g.y = deep::ground(g.x, g.z, h.at.y); mark(BloodMark, g, in ? V3{0, 1, 0} : land::normal(g.x, g.z), .14f + .1f * rng.f()); } break; }
    case Mat::Rubber: case Mat::Plastic: case Mat::Cloth: mark(HoleMetal, h.at, h.normal, s, h.on); break; default: break; }
}

// ---------------------------------------------------------------- the step
f32 smokeBetween(V3 a, V3 b) { f32 tau = 0; for (u32 i = 0; i < nClouds; i++) { const Cloud& c = clouds[i]; f32 k = c.age / c.life, r = c.r + c.grow * c.age / (1 + .12f * c.age); f32 u = alongSegment(c.p, a, b), d2 = dist2(c.p, a + (b - a) * u); if (d2 > 5 * r * r) continue; f32 in = clampf((dist(a, b) + .01f) / r); tau += c.dens * (1 - k * k) * std::exp(-d2 / (r * r * .7f)) * in * (u <= 0 || u >= 1 ? .6f : 1); } tau += plumeThick(a, b); return 1 - std::exp(-1.6f * tau); }
void start() { worldStart(); boilStart(7); carHot = {}; woundsStart(); firing = 0; hotAt = {}; lickLeft = 24; lickAsked = 0; lickShare = 1; for (auto& g : given) g = 0; nEmits = 0; nClouds = 0; markHead = markCount = 0; glowHead = 0; for (auto& g : glows) g = {}; for (auto& s : srcs) { if (s.lamp) draw::drop(s.lamp); u8 l = s.life; s = {}; s.life = u8(l + 1) ? u8(l + 1) : 1; } plumeStart(W.seed); for (auto& b : blockEnd) b = 0; now = drawnAt = W.time; rng = Rng(W.seed * 31 + 5); breathIn = 2; leafDue = 0; }
static void leavesFall(f32 dt) { // a leaf here and there, more in a gust
    V3 e = player::me().p; if (len2(e) == 0) e = draw::camera().at.p; if (deep::under(e)) return; f32 g = len(wind(e + V3{0, 10, 0})); leafDue += dt * (2.6f + 1.1f * g * g * .35f) * (1 - .6f * W.weather.rain); if (leafDue < 1) return; leafDue -= 1; leafDue = std::min(leafDue, 8.f); f32 a = rng.f() * TAU, r = 3 + 26 * std::sqrt(rng.f()); V3 p{e.x + std::cos(a) * r, 0, e.z + std::sin(a) * r}; if (forest::roof({p.x, land::height(p.x, p.z) + 1, p.z}) < .12f && land::spot(p.x, p.z).kind != land::Leaves) return; p.y = land::height(p.x, p.z) + rng.range(5, 13); f32 c = rng.f(); emit(LeafDead, p, 1, {.dir = {0, -1, 0}, .speed = .2f, .life = 1.2f, .size = rng.range(.7f, 1.15f), .tint = c < .5f ? V4{1, 1, 1, 1} : c < .8f ? V4{1.7f, 1.35f, .8f, 1} : V4{2.2f, 2.3f, 1.1f, 1}});
}
// the body of smoke follows its source, and the nearest fire under it lights it
static void fires(Src& s) {
    f32 z = s.b.size * std::pow(clampf(s.strength, .1f, 4), .7f); if (!fine(s.b.at)) return; plumeMove(s.plume, s.b.at, z); const Src* best = nullptr; f32 b = sq(2 + 1.5f * z); for (auto& f : srcs) if (f.on && f.b.what == Flame) if (f32 d = dist2(f.b.at, s.b.at); d < b) { b = d; best = &f; }
    if (!best) { plumeFire(s.plume, s.b.at, {}, .1f); return; } f32 y = best->b.size, flick = .84f + .1f * std::sin(best->age * 11.3f) * std::sin(best->age * 7.1f + 1) + .08f * std::sin(best->age * 23.7f + 2); plumeFire(s.plume, best->b.at + V3{0, .4f * y, 0}, V3{1, .47f, .16f} * (170 * y * y * flick * best->strength), .35f * y);
}
void step() {
    now = W.time; f32 dt = W.dt; woundsStep();
    for (u32 i = 0; i < nClouds;) { Cloud& c = clouds[i]; c.age += dt; if (c.age > c.life) { c = clouds[--nClouds]; continue; } c.p += (wind(c.p) * .85f + c.v * std::exp(-c.age * .15f)) * dt; i++; }
    plumeStep(dt); boilStep(dt); { constexpr f32 PerSecond = 120; lickShare += (std::min(1.f, PerSecond * dt / std::max(lickAsked, 1e-4f)) - lickShare) * std::min(1.f, dt * 2); lickAsked = 0; lickLeft = std::min(lickLeft + PerSecond * dt, 24.f); }   // all fires share so many flames a second
    for (auto& s : srcs) if (s.on) { s.age += dt; if (s.plume) { fires(s); continue; } s.acc += s.perSecond * s.strength * dt; if (s.acc >= 1) { Burst b = s.b; b.count = std::min(u32(s.acc), 8u); s.acc -= f32(u32(s.acc)); b.size *= s.b.what == Flame ? std::sqrt(clampf(s.strength, .05f, 2)) : 1; if (s.b.what == Flame) { b.count = 0; b.size *= rng.range(.75f, 1.2f); } burst(b); } if (s.lamp) { f32 f = .82f + .12f * std::sin(s.age * 11.3f) * std::sin(s.age * 7.1f + 1) + .1f * std::sin(s.age * 23.7f + 2); draw::Light l; f32 z = s.b.size; l.p = s.b.at + V3{.09f * z * std::sin(s.age * 9), (.70f + .10f * std::sin(s.age * 13.7f)) * z + .2f, .09f * z * std::sin(s.age * 8 + 1)}; l.range = 10 + 10 * z; l.color = V3{1, .47f, .16f} * (170 * z * z * f * s.strength); l.radius = .16f + .28f * z; l.shadow = true; l.fog = 1; /* what stands round a fire throws long shadows that dance */ draw::set(s.lamp, l); } }
    hotAt.w = std::max(0.f, hotAt.w - dt * .5f); firing *= std::exp(-dt * 1.4f); ev::each<Shot>([](const Shot& s) { static u32 told; if (told < 3 && plat::option("fire") != "") { told++; LOG("fire: shot %u at %.2f s of the evening", told, W.time); } if (s.gun >= guns::all().size()) return; auto& g = guns::all()[s.gun]; if (!guns::powder(g)) return;   // a bow and a sling have none
        f32 joule = .5f * g.gram * .001f * std::max(1.f, g.pellets) * g.speed * g.speed; bool own = s.by.v && s.by == W.player; Pose gun = own ? player::gun() : Pose{}; V3 from = own ? player::muzzle() : s.from, way = own ? rot(gun.q, {0, 0, -1}) : s.dir; /* the fire stands before the gun as it is seen now, already thrown up by the blow */
        gas(from, way, clampf(std::pow(joule / 3500, .4f), .55f, 2.4f), mouthOf(g, s), s.quiet ? .07f : clampf(.35f + g.flash, .5f, 2.f), s.by == W.player ? player::me().v * .7f : V3{}, smoky(g)); });
    ev::each<Hit>([](const Hit& h) { impact(h.at, h.normal, h.dir, Mat(h.material), clampf(std::pow(std::max(h.joule, 1.f) / 1800, .4f), .3f, 2.2f), h.joule); if (Mat(h.material) == Mat::WoodLive && h.joule > 500) shaken(h.at, 1.6f, 1 + u32(std::min(h.joule / 700, 6.f)), .25f); markOf(h); });
    ev::each<::Blast>([](const ::Blast& b) { blast(b.at, b.kg, b.fire); });
    ev::each<Broke>([](const Broke& b) { f32 s = clampf(std::cbrt(b.mass / 12), .25f, 2.5f); Mat m = Mat(b.material); if (m == Mat::Wood || m == Mat::Board || m == Mat::WoodLive) burst({Splinters, b.at, {0, 1, 0}, s}); else if (m == Mat::Glass) burst({Glass, b.at, {0, 1, 0}, s}); else if (m == Mat::Brick || m == Mat::Concrete || m == Mat::Rock) { burst({Dust, b.at, {0, 1, 0}, 1.4f * s, 0, {}, b.material}); emit(Grit, b.at, u32(20 * s), {.speed = .7f, .tint = v4(tintOf(b.material), 1)}); } else if (m == Mat::Sheet || m == Mat::Metal) burst({Sparks, b.at, {0, 1, 0}, .5f * s}); });
    ev::each<Noise>([](const Noise& n) { if (n.what == Noise::Splash && !(n.by == W.player && !player::me().dead)) burst({Splash, n.at, {0, 1, 0}, .5f}); });
    if (W.weather.tempC < 8 && player::me().inCar.v == 0 && !player::me().dead) { breathIn -= dt * (player::me().running ? 1.9f : 1); if (breathIn < 0) { breathIn = 3.6f; Pose e = player::eyes(); V3 f = rot(e.q, {0, 0, -1}); if (len2(e.p) > 0) emit(BreathPuff, e.p + rot(e.q, {0, -.09f, -.12f}), 3, {.dir = norm(f + V3{0, -.12f, 0}), .radius = .01f, .size = .8f, .alpha = .6f * clampf((9 - W.weather.tempC) / 9), .delayVar = .7f, .vel = player::me().v * .8f}); } }
    leavesFall(dt); worldStep(dt);
    if (auto t = plat::option("fx"); !t.empty()) { // --fx=blast etc: shows one effect again and again in front of the camera, for pictures
        static f32 due; static std::string was; static std::vector<Source> ours; auto src = [&](const Burst& b, f32 per) { ours.push_back(fx::source(b, per)); }; if (auto now = t + plat::option("cam") + plat::option("fxon") + plat::option("fxj"); now != was) { was = now; for (auto s : ours) fx::stop(s); ours.clear(); due = .1f; }
        due -= dt; if (due < 0) { const View& vw = render::view(); if (vw.frame < 2) return; V3 eye = vw.eye; f32 far_ = 6; if (auto o = plat::option("fxat"); !o.empty()) far_ = (f32)atof(o.c_str()); V3 f = norm({-vw.view.c[0].z, 0, -vw.view.c[2].z}, {0, 0, -1}), r{-f.z, 0, f.x}; auto at = [&](f32 side, f32 up) { V3 p = eye + f * far_ + r * side; p.y = land::height(p.x, p.z) + up; if (Floor fl = floorAt({p.x, eye.y, p.z}, 4); fl.hit) p.y = fl.at.y + up; return p; }; due = 1e9f;
            if (t == "blast") blast(at(0, .1f), 1, 0); if (t == "ball") blast(at(0, .5f), 1.5f, 1); if (t == "drone") blast(at(0, 4), .2f, .1f); auto grown = [&] { for (auto& s : srcs) if (s.on && s.plume) fires(s); for (int k = 0; k < 840; k++) plumeStep(1 / 60.f); }; if (t == "fire") { src({Flame, at(0, 0), {0, 1, 0}, 1.2f}, 4); src({Smoke, at(0, .6f), {0, 1, 0}, 1.1f}, 3); src({Embers, at(0, .5f), {0, 1, 0}, .6f}, 5); grown(); } if (t == "screen") src({SmokeScreen, at(0, .1f), {0, 1, 0}, 1}, 1); if (t == "smoke") { src({Smoke, at(0, .1f), {0, 1, 0}, 1}, 3); grown(); }
            if (t == "hits") { due = .8f; Mat ms[] = {Mat::Earth, Mat::Wood, Mat::Metal, Mat::Brick, Mat::Glass, Mat::Flesh, Mat::Water}; for (int i = 0; i < 7; i++) impact(at((i - 3) * .9f, .5f), norm(-f + V3{0, .4f, 0}), f, ms[i], 1, 1800); } if (t == "hit") { /* one, once: --fxon=earth|water|wood|board|brick|rock|metal, --fxj=JOULE */ static const std::pair<const char*, Mat> of[] = {{"earth", Mat::Earth}, {"water", Mat::Water}, {"wood", Mat::WoodLive}, {"board", Mat::Board}, {"brick", Mat::Brick}, {"rock", Mat::Rock}, {"metal", Mat::Metal}}; std::string on = plat::option("fxon"); f32 j = 3500; if (auto o = plat::option("fxj"); !o.empty()) j = (f32)atof(o.c_str()); f32 s = clampf(std::pow(std::max(j, 1.f) / 1800, .4f), .3f, 2.2f); for (auto& o : of) if (on == o.first) { bool low = o.second == Mat::Earth || o.second == Mat::Water; impact(at(0, low ? .02f : 1.1f), low ? V3{0, 1, 0} : -f, norm(f + V3{0, -.15f, 0}), o.second, s, j); } } if (t == "shot") { due = .12f; burst({Muzzle, at(-.3f, 1.5f), norm(r + f * .3f), 1}); } if (t == "leaves") { due = .5f; burst({Leaves, at(0, 1), {0, 1, 0}, 2}); } if (t == "soot") { blacken(at(0, .4f), 1); mark(Soot, at(0, 0), {0, 1, 0}, 1.7f); } if (t == "bottle") { V3 p = at(0, .05f); matter::ignite(p, 1.7f, 1); burst({Flame, p, {0, 1, 0}, 1.8f, 0, {}, 0, 6}); } if (t == "burner") { due = .1f; /* as src/guns/blast.cpp */ V3 p = at(-5, 1.3f); burst({Flame, p, norm(r * 14.f + wind(p) + V3{0, 1, 0}), 1.4f, 0, {}, 0, .5f}); } if (t == "puddle") { V3 p = at(0, .1f); matter::spill(p, matter::Liquid::Fuel, 9); matter::ignite(p, .5f, 1); } if (t == "hay") for (int i = 0; i < 3; i++) { V3 p = at(f32(i) * 1.3f - 1.3f, .4f); matter::add("haybale", {p, {}}); matter::ignite(p, .8f, 1); } if (t == "drum") { V3 p = at(0, .5f); ev::send(::Blast{{}, p, 2.5f, 1}); matter::spill(p, matter::Liquid::Fuel, 6); matter::ignite(p, 1.5f, 1); }
            if (t == "soak") { /* blood in the clothes of everybody who stands there; the log says where they are */ for (auto& m : mind::men()) { V3 fw{-std::sin(m.yaw), 0, -std::cos(m.yaw)}, rt{-fw.z, 0, fw.x}; const V3 where[] = {V3{0, 1.28f, 0} + rt * .08f, V3{0, 1.02f, 0} - rt * .06f, V3{0, .62f, 0} + rt * .11f}; for (auto& w : where) soak(m.id, m.p + w + fw * .12f, -fw, .9f); LOG("soak: %s at %.1f %.1f yaw %.0f", m.name ? m.name : "?", m.p.x, m.p.z, m.yaw * 180 / PI); } }
            if (t == "steam") src({Steam, at(0, .2f), {0, 1, 0}, 1}, 8); if (t == "haze") { due = 6; for (int i = -1; i < 2; i++) haze(at(f32(i) * 1.5f, 1.4f), 1.2f, .7f); } if (t == "roll") { due = 5; collapse(at(0, .3f), {1.2f, .3f, 1.2f}, 900, (u32)Mat::Brick); } if (t == "arc") { due = 2.2f; shortOut(at(0, 1.5f), -f, 1.2f, 2); } if (t == "grind") { due = 0; static u32 k; k++; grind(at(-.8f, 1), norm(r + V3{0, .25f, 0}), dt); } if (t == "splash") { due = .7f; burst({Splash, at(-1.2f, .02f), {0, 1, 0}, .8f}); crown(at(1.2f, .02f), 4); for (int i = 0; i < 5; i++) drip(at(-.6f + .3f * i, 2.2f), 1.2f); } if (t == "glass") { due = 4; glass(at(0, 1.6f), -f, 1.2f, 30); } if (t == "mist") { due = .12f; f32 a = rng.f() * TAU, z = 25 * rng.f(); emit(Mist_, at(0, 0) + f * z + V3{std::cos(a) * z, 0, std::sin(a) * z}, 1, {.radius = 0, .speed = 0, .alpha = 1}); } if (t == "blood") { due = 1.2f; Hit h{}; h.at = at(0, 1.3f); h.normal = -f; h.dir = norm(f + r * .8f); h.joule = 2600; h.material = (u32)Mat::Flesh; wounded(h); emit(BloodMist, h.at, 3, {.dir = h.dir, .size = 1}); } if (t == "wheel") { due = .06f; static f32 go; go += .06f * 9; V3 p = at(-4 + std::fmod(go, 8.f), 0); u32 k = plat::option("fxon") == "water" ? land::Water : plat::option("fxon") == "mud" ? land::Mud : plat::option("fxon") == "leaves" ? land::Leaves : land::Gravel; wheel(p, r * 11.f, r * -1.f, .35f, k, 1); } if (t == "steampipe") src({SteamPipe, at(-1, 1.2f), r, 1}, 20); if (t == "down") { due = .07f; shove(at(0, .1f), 2.4f, {0, -.4f, 0}, 5, 0, .14f, 0, 0x777); emit(StepDust, at(0, .1f), 1, {.dir = {rng.range(-1, 1), .2f, rng.range(-1, 1)}, .radius = .6f, .speed = 2, .size = 1.2f}); emit(LeafRun, at(0, .1f), 2, {.dir = {rng.range(-1, 1), .3f, rng.range(-1, 1)}, .radius = .5f, .speed = 1.6f}); } if (t == "prints") for (int i = 0; i < 24; i++) { V3 q = at((i % 10 - 4.5f) * .32f, 1.2f) + f * (f32(i / 10) * .6f - .7f); if (Floor fl = floorAt(q, 3); fl.hit) q = fl.at; mark(Mark(PrintWet + i % 10), q, {0, 1, 0}, i % 10 < 2 ? .16f : i % 10 == 2 ? .08f : .3f, {}, .001f); } if (t == "marks") for (int i = 0; i < 40; i++) mark(Mark(i / 4), at((i % 10 - 4.5f) * .45f, 0) + f * (f32(i / 10) * .6f - .9f), {0, 1, 0}, i / 4 == Soot ? .4f : .2f); } }
}
#include "fx_draw.inl"
}
