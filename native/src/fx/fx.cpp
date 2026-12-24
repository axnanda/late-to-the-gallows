// Effects, the game side and the picture side. How it works and what it costs: docs/fx.md.
#include "fx.h"
#include "looks.h"
#include "plume.h"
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
#include "../phys/phys.h"
#include "../player/player.h"
#include "../render/draw.h"
#include "../render/passes.h"
#include <bit>
#include <cstring>
namespace fx {
using phys::Mat;
constexpr u32 SOFT = 8192, POOL = 65536, BLOCKS = POOL / 64, EMITS = 256, SOURCES = 256, CLOUDS = 256, MARKS = 2048, LIGHTS = 16, QUADS = 24576;
struct Emit { u32 first, count, look, seed; V3 at; f32 radius; V3 dir; f32 speed; V3 vel; f32 life; V4 tint; f32 size, alpha, delay, delayVar; V3 line; f32 pad; }; static_assert(sizeof(Emit) == 112);
struct Glow1 { V3 p; f32 range; V3 color; f32 radius; f32 born, seconds; };
struct Src { Burst b; f32 perSecond = 0, acc = 0, strength = 1, age = 0; draw::Lamp lamp; bool on = false; u8 life = 1; u32 plume = 0; /* smoke that goes on is one body (plume.h) */ };
struct Cloud { V3 p, v; f32 r, grow, dens, age, life, warm; };
struct MarkAt { V3 at, n; f32 size, turn, born, strength; u8 mark, tile; Id on; V3 inAt, inN; };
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
static f32 dryness() { return 1 - .8f * clampf(W.weather.wetness * 1.2f + W.weather.rain); }

// what a blow shakes out of the crowns above: leaves in the light, a moment later, slowly. Nothing under bare sky
static void shaken(V3 at, f32 r, u32 n, f32 late) {
    f32 full = forest::roof({at.x, land::height(at.x, at.z) + 1.2f, at.z}); if (full < .15f || !n) return; u32 k = std::max(1u, u32(f32(n) * std::min(full * 1.4f, 1.f))); f32 g = land::height(at.x, at.z);
    emit(LeafDead, {at.x, g + 6.5f, at.z}, k, {.dir = {0, -1, 0}, .radius = r, .speed = .35f, .life = 1.1f, .size = .95f, .delay = late, .delayVar = .9f, .tint = {1.6f, 1.35f, .85f, 1}}); emit(LeafDead, {at.x, g + 4.2f, at.z}, 1 + k / 2, {.dir = {0, -1, 0}, .radius = r * .7f, .speed = .3f, .life = .9f, .size = .8f, .delay = late, .delayVar = .7f});
}
static f32 firing;   // how many shots a second there are around: with automatic fire each one gives fewer grains, the cloud over the yard is the same
static void impact(V3 at, V3 n, V3 in, Mat m, f32 s, f32 joule) {
    if (joule > 250) { // what tells him that he hit, and what: a body of dust that stands for a second and drifts. Far off it is drawn larger than it is (up to twice at 60 m), or a true puff has six pixels there
        f32 far_ = clampf(dist(at, player::eyes().p) / 30, 1, 2), k = std::min(s, 1.7f) * far_; V3 o = norm(n * 1.6f + (in - n * (2 * dot(in, n))) * .5f, n); bool hard = m == Mat::Rock || m == Mat::Brick || m == Mat::Concrete, wood = m == Mat::Wood || m == Mat::Board || m == Mat::WoodLive, steel = m == Mat::Metal || m == Mat::Sheet; f32 a = hard ? 1.f : wood ? .75f : steel ? .35f : m == Mat::Hay ? .8f : 0.f; bool earth = !hard && !wood && !steel && m != Mat::Hay && m != Mat::Glass && m != Mat::Ice && m != Mat::Flesh && m != Mat::Water && m != Mat::Cloth && m != Mat::Paper && m != Mat::Rubber && m != Mat::Plastic; if (earth) { a = land::spot(at.x, at.z).water > .05f ? 0.f : 1.f; o = norm(o + V3{0, 1.4f, 0}); }
        if (a > 0) emit(HitDust, at, firing > 4 ? 2 : 5, {.dir = o, .radius = .10f * k, .speed = 1.05f * std::sqrt(k), .life = .8f + .2f * far_, .size = .62f * k * (steel ? .5f : 1), .alpha = a * (.35f + .65f * dryness()), .line = o * (.45f * k), .tint = v4(earth ? V3{.90f, .88f, .84f} : steel ? V3{1.5f, 1.7f, 2} : tintOf((u32)m), 1)});
        if (steel) { emit(Spark, at, u32(16 * s) + 6, {.dir = o, .speed = 1.25f * std::sqrt(s), .life = 1, .size = 1.5f * far_}); light(at + n * .06f, V3{1, .72f, .4f} * (clampf((W.sunLux + W.skyLux) * .9f, 25, 9000) * std::min(s, 1.5f)), 5, .06f); }
        if (wood) emit(ChipWood, at, 5, {.dir = o, .speed = 1.2f, .size = 1.5f * far_, .tint = {1.7f, 1.6f, 1.4f, 1}}); if (earth && a > 0) emit(Clod, at, 8, {.dir = norm(o + V3{0, .6f, 0}), .speed = 1.25f, .size = 1.5f * far_}); }
    V3 out = norm(n * 1.2f + (in - n * (2 * dot(in, n))) * .55f, n); f32 dry = dryness(); V4 t = v4(tintOf((u32)m), 1); f32 ss = std::sqrt(s);
    switch (m) {
    case Mat::Wood: case Mat::Board: case Mat::WoodLive: emit(SplinterWood, at, u32(5 * s) + 2, {.dir = out, .speed = ss, .size = .8f * ss}); if (s > .7f) emit(SplinterWood, at, 1 + u32(1.5f * s), {.dir = out, .speed = .8f * ss, .size = 2.1f * ss, .tint = m == Mat::WoodLive ? V4{1.5f, 1.45f, 1.3f, 1} : V4{1.1f, 1.1f, 1.1f, 1}}); /* a long one or two that one sees fly */ emit(ChipWood, at, u32(5 * s) + 2, {.dir = out, .speed = ss, .size = .8f, .tint = m == Mat::WoodLive ? V4{1.5f, 1.45f, 1.3f, 1} : V4{1, 1, 1, 1}}); emit(DustPuff, at, 3, {.dir = out, .radius = .02f, .speed = .9f * ss, .life = .8f, .size = .45f * ss, .alpha = .8f, .line = out * .08f, .tint = t}); break;
    case Mat::Metal: case Mat::Sheet: emit(Spark, at, u32((m == Mat::Metal ? 12 : 5) * s) + 1, {.dir = out, .speed = ss, .life = .8f}); emit(MetalBit, at, 1 + u32(s), {.dir = out, .size = .6f}); emit(GunSmoke, at, 1, {.dir = out, .speed = .3f, .life = .3f, .size = .25f, .alpha = .7f}); if (W.sunLux + W.skyLux < 60) light(at + n * .05f, {40 * s, 22 * s, 8 * s}, 4, .05f); break;
    case Mat::Rock: case Mat::Brick: case Mat::Concrete: emit(Grit, at, u32(14 * s) + 4, {.dir = out, .speed = ss, .tint = t}); emit(ChipWood, at, u32(3 * s) + 1, {.dir = out, .speed = 1.1f * ss, .size = .8f, .tint = {t.x * .8f, t.y, t.z * 1.5f, 1}}); emit(DustPuff, at, 3, {.dir = out, .radius = .03f, .speed = 1.2f * ss, .life = .8f, .size = .55f * ss, .alpha = .9f * dry + .1f, .tint = t}); if (m == Mat::Rock && rng.chance(.35f)) emit(Spark, at, 3, {.dir = out, .speed = .8f, .life = .5f}); break;
    case Mat::Glass: case Mat::Ice: emit(ShardGlass, at, u32(12 * s) + 6, {.dir = out, .radius = .06f}); emit(ShardGlass, at, u32(8 * s) + 4, {.dir = in, .radius = .06f, .speed = 1.6f, .size = .7f}); emit(DustPuff, at, 1, {.dir = out, .speed = .5f, .life = .3f, .size = .25f, .alpha = .25f, .tint = t}); break;
    case Mat::Flesh: emit(BloodMist, at, 2, {.dir = in, .speed = ss, .size = .7f * ss, .alpha = .6f}); emit(BloodDrop, at, u32(8 * s) + 3, {.dir = norm(in + V3{0, .25f, 0}), .speed = ss}); emit(BloodDrop, at, 3, {.dir = out, .speed = .5f}); break;
    case Mat::Water: emit(WaterDrop, at, u32(26 * s) + 8, {.dir = {0, 1, 0}, .speed = 1.2f * ss, .size = 1.3f}); emit(SplashMist, at, 2, {.dir = {0, 1, 0}, .speed = 1.6f * ss, .size = .5f * ss, .alpha = .45f, .line = V3{0, .5f * ss, 0}}); break;
    case Mat::Cloth: case Mat::Paper: emit(PaperBit, at, 3 + u32(3 * s), {.dir = out, .size = .5f}); emit(DustPuff, at, 1, {.dir = out, .speed = .5f, .life = .5f, .size = .3f, .alpha = .4f, .tint = t}); break;
    case Mat::Hay: emit(NeedleBit, at, 8 + u32(8 * s), {.dir = out, .speed = 1.4f, .tint = {3.4f, 3, 2.6f, 1}}); emit(DustPuff, at, 3, {.dir = out, .speed = ss, .life = .8f, .size = .5f, .alpha = .6f, .tint = t}); break;
    case Mat::Rubber: case Mat::Plastic: emit(ChipWood, at, 4, {.dir = out, .size = .6f, .tint = {.2f, .25f, .4f, 1}}); break;
    default: { // the forest floor: leaves jump, damp earth under them
        land::Spot sp = land::spot(at.x, at.z); bool leaves = sp.kind == land::Leaves || sp.kind == land::Needles || sp.kind == land::Moss; if (sp.kind == land::Water || sp.water > .05f) { impact(at, {0, 1, 0}, in, Mat::Water, s, joule); return; }
        emit(Clod, at, u32(9 * s) + 4, {.dir = norm(out + V3{0, 1, 0}), .speed = ss}); if (leaves) emit(sp.kind == land::Needles ? NeedleBit : LeafDead, at, u32(4 * s) + 2, {.dir = norm(out + V3{0, .8f, 0}), .radius = .15f, .speed = 1.3f * ss, .life = .35f, .size = .9f}); else if (sp.kind == land::Grass || sp.kind == land::Field) emit(NeedleBit, at, 5, {.dir = {0, 1, 0}, .life = .5f, .size = .8f, .tint = {1, 1.2f, 1, 1}});
        emit(DirtSmoke, at, 3, {.dir = norm(out + V3{0, 1.6f, 0}), .radius = .04f, .speed = .7f * ss, .life = .34f, .size = .22f * ss, .alpha = .6f + .4f * dry, .line = norm(out + V3{0, 2, 0}) * (.38f * ss)}); /* a spurt that stands for a moment, then the pale dust that drifts off */ emit(DustPuff, at, 2, {.dir = out, .speed = 1.2f * ss, .life = .9f, .size = .6f * ss, .alpha = .75f * dry, .tint = sp.kind == land::Gravel || sp.kind == land::Asphalt ? V4{1.2f, 1.3f, 1.5f, 1} : V4{.9f, .85f, .8f, 1}}); } }
}

static void blacken(V3 at, f32 s) { // black on walls and ceilings: on each wall one stain where it was closest, a pale one drawn upwards by the heat, and thin splashes farther off
    struct Wall { V3 at, n; f32 d; Id on; } w[4]; u32 n = 0; f32 far_ = 3.2f * s, turn = rng.f() * TAU; for (int k = 0; k < 14; k++) { f32 a = turn + TAU * k / 10; V3 d = k < 10 ? norm(V3{std::cos(a), .05f, std::sin(a)}) : k < 13 ? norm(V3{std::cos(a * 3), .9f, std::sin(a * 3)}) : V3{0, 1, 0}; auto h = phys::ray(at, at + d * far_, phys::World); if (!h || h.normal.y > .7f) continue; u32 q = 0; while (q < n && dot(w[q].n, h.normal) < .8f) q++; if (q == n) { if (n < 4) w[n++] = {h.at, h.normal, h.dist, h.owner}; } else if (h.dist < w[q].d) w[q] = {h.at, h.normal, h.dist, h.owner}; }
    for (u32 q = 0; q < n; q++) { auto& a = w[q]; if (auto h = phys::ray(at, at - a.n * far_, phys::World); h && dot(h.normal, a.n) > .8f) a = {h.at, h.normal, h.dist, h.owner}; f32 k = 1 - a.d / far_; bool wall = std::abs(a.n.y) < .5f; mark(Soot, a.at, a.n, (.8f + 1.5f * k) * s, a.on, rng.f() * TAU, clampf(.30f + .8f * k, 0, .95f)); if (k < .15f) continue;
        V3 along = wall ? norm(cross({0, 1, 0}, a.n), {1, 0, 0}) : V3{1, 0, 0}, up_ = wall ? V3{0, 1, 0} : V3{0, 0, 1}; mark(Soot, a.at + up_ * (.75f * s) + along * (rng.range(-1, 1) * .2f * s), a.n, (1.4f + 1.3f * k) * s, a.on, rng.f() * TAU, .22f + .30f * k); mark(Soot, a.at + along * (rng.range(-1, 1) * .9f * s) - up_ * (.2f * s), a.n, (.9f + .8f * k) * s, a.on, rng.f() * TAU, .15f + .25f * k); }
}
static void blast(V3 at, f32 kg, f32 fire) { // flash, ball, ring of dust, thrown earth, smoke that stays
    f32 s = std::cbrt(std::max(kg, .02f)), dry = dryness(); land::Spot sp = land::spot(at.x, at.z); f32 ground = land::height(at.x, at.z), up = at.y - ground; bool low = up < 1.5f + s; V3 g{at.x, low ? ground + .05f : at.y, at.z};
    f32 night = 1 - smooth(20, 4000, W.sunLux + W.skyLux);   // the eye is wide open at night: the true light would only make the picture white
    light(at + V3{0, .4f, 0}, V3{1, .78f, .5f} * (2.5e6f * s * s * (1 - .9996f * night)), 40 + 45 * s, .07f, .3f * s); if (fire > .05f) light(at + V3{0, 1.2f * s, 0}, V3{1, .52f, .2f} * (2.2e5f * fire * s * s * (1 - .998f * night)), 30 + 30 * s, 1.1f, .8f * s);
    u32 n = fire > .05f ? 7 + u32(5 * fire) : 2; f32 ball = fire > .05f ? 2.6f * s * (.5f + fire) : 1.3f * s; emit(Ball_, at + V3{0, ball * .18f, 0}, n, {.radius = ball * .85f, .speed = s, .life = fire > .05f ? .62f + .4f * s : .22f, .size = ball, .delayVar = .05f, .tint = {fire > .05f ? 1.f : .8f, 1, 1, 1}});
    emit(Spark, at, u32(50 * s), {.radius = .2f, .speed = 2.6f, .life = 1.2f, .size = 1.6f}); if (fire > .05f) emit(Ember, at, u32(90 * s * fire), {.radius = s, .speed = 5, .life = 1.4f, .size = 1.5f, .delayVar = .4f});
    if (low) { V4 tint = sp.kind == land::Asphalt || sp.kind == land::Gravel || sp.kind == land::Rock ? V4{1.15f, 1.25f, 1.4f, 1} : V4{.8f, .78f, .74f, 1}; emit(DustRing, g, 26, {.radius = .4f * s, .speed = s, .life = .9f, .size = .75f * s, .alpha = .45f + .5f * dry, .tint = tint}); emit(DirtSmoke, g, 14, {.radius = .4f * s, .speed = 1.7f * s, .size = .8f * s, .tint = tint}); emit(Clod, g, u32(120 * s), {.radius = .3f * s, .speed = 3 * std::sqrt(s), .size = 1.7f}); if (sp.kind == land::Leaves || sp.kind == land::Moss || sp.kind == land::Needles) emit(LeafDead, g + V3{0, .3f, 0}, u32(90 * s), {.radius = 3 * s, .speed = 3.5f, .life = .5f, .delayVar = .12f}); if (sp.kind == land::Water || sp.water > .1f) { emit(WaterDrop, g, u32(300 * s), {.radius = s, .speed = 3, .size = 2}); emit(SplashMist, g, 20, {.radius = s, .speed = 3, .life = 2.4f, .size = 3 * s}); } mark(Soot, g, land::normal(at.x, at.z), 1.7f * s, {}, rng.f() * TAU); }
    f32 stay = 1 + .7f * fire; emit(BallSmoke, at + V3{0, .5f * s, 0}, 12 + u32(10 * fire), {.radius = .9f * s, .speed = s, .life = stay, .size = .62f * s * stay, .alpha = .85f, .delay = .10f, .delayVar = .5f, .tint = fire > .05f ? V4{1, 1, 1, 1} : V4{2.4f, 2.2f, 2, 1}}); emit(DirtSmoke, g, 8, {.radius = 1.3f * s, .speed = .4f, .life = 3, .size = 1.3f * s, .alpha = .5f, .delay = .3f, .delayVar = .8f, .tint = {1.4f, 1.4f, 1.4f, 1}});
    if (fire > .02f || kg > .06f) blacken(at, s);
    if (low) shaken(at, 7 * s, u32(70 * s), .05f);
    cloud(at + V3{0, .8f * s, 0}, 1.2f * s, .55f * s, 1.4f, 9 + 5 * fire, fire, .8f);
}

// what a shot throws out in front. Every shot shows it: a jet that is gone in half a second, a cloud that stays between him and what he aims at and drifts off with the wind. s: 1 = rifle, .5 = pistol, 2 = heavy
static void gas(V3 at, V3 d, f32 s, bool quiet, f32 flash, V3 vel) {
    f32 ss = std::sqrt(std::max(s, .01f)), sky_ = W.sunLux + W.skyLux, dark = 1 - smooth(20, 4000, sky_); bool fast = firing > 3; firing += 1;
    emit(GasJet, at, fast ? 2 : 6, {.dir = d, .radius = .01f, .speed = ss * (quiet ? .45f : 1), .life = .85f + .15f * s, .size = ss * (quiet ? .7f : 1), .alpha = quiet ? .8f : 1, .vel = vel, .line = d * (.30f * ss)});
    emit(GasCloud, at + d * .15f, fast ? 1 : 8, {.dir = d, .speed = ss * (quiet ? .5f : 1), .size = ss * (quiet ? .62f : 1) * (fast ? 1.15f : 1), .alpha = (quiet ? .8f : 1) * (fast ? 1.5f : 1), .delayVar = .06f, .vel = vel, .line = d * (.9f * ss)});
    f32 g = land::height(at.x, at.z), h = at.y - g; if (!quiet && s > .3f && h > -.2f && h < 2.1f && d.y < .4f) { // the blast sweeps the ground before the muzzle: strongly when he lies, still seen when he stands
        V3 q = at + d * (.6f + .5f * h); q.y = land::height(q.x, q.z) + .05f; auto k = land::spot(q.x, q.z); f32 near_ = clampf(1.1f - h / 2.4f) * std::min(s, 1.6f); if (k.water <= 0 && at.y - q.y > -.3f) { u32 n = fast ? 1 : 3 + u32(2 * s);
            emit(HitDust, q, n, {.dir = norm(d + V3{0, .3f, 0}), .radius = .3f + .3f * h, .speed = .7f * ss, .life = 1, .size = (.45f + .35f * near_) * ss, .alpha = .85f * dryness() * near_, .delay = .012f * h, .delayVar = .05f, .tint = {.95f, .92f, .88f, 1}});
            if (k.kind == land::Leaves || k.kind == land::Moss) emit(LeafDead, q, u32((fast ? 3 : 9) * near_) + 1, {.dir = norm(d + V3{0, .8f, 0}), .radius = .4f + .3f * h, .speed = 1.5f * ss * near_, .life = .3f, .delay = .012f * h}); else if (k.kind == land::Needles || k.kind == land::Grass || k.kind == land::Field) emit(NeedleBit, q, u32((fast ? 3 : 8) * near_) + 1, {.dir = norm(d + V3{0, .7f, 0}), .radius = .35f + .3f * h, .speed = 1.6f * near_, .life = .4f, .size = .8f}); } }
    if (flash < .02f) return; f32 f = std::sqrt(flash) * ss;
    V4 glow{1.5f - .6f * dark, 1, 1, 1}; emit(FlashFire, at + d * (.05f * f), 1, {.dir = d, .speed = .3f, .life = 1.3f, .size = (.62f + .10f * dark) * f, .vel = vel, .tint = glow}); emit(FlashFire, at + d * (.10f * f), 3, {.dir = d, .radius = .01f, .speed = 1.4f, .life = 1.1f, .size = .34f * f, .vel = vel, .line = d * (.45f * f) /* a tongue, not a ball */, .tint = glow});   // two or three pictures long
    if (flash > .3f && !fast) emit(Spark, at, 3 + u32(4 * s), {.dir = d, .speed = 1.9f, .life = .22f, .size = .9f, .vel = vel});
    light(at + d * .12f, V3{1, .68f, .36f} * (clampf(sky_ * 2.2f, 60, 26000) * std::min(s, 2.f) * flash), 7 + 6 * ss, .055f, .05f);   // as bright as the day it stands in: hands, gun and the wood beside him light up, at noon and at night, and the eye is not blinded
}

void burst(const Burst& b) {
    f32 s = b.size, ss = std::sqrt(std::max(s, .01f)); auto n = [&](f32 usual) { return b.count ? b.count : std::max(1u, u32(usual)); }; bool own = b.color.x + b.color.y + b.color.z > 0; auto T = [&](LookId id) { V3 c = looks[id].color; return own ? V4{b.color.x / c.x, b.color.y / c.y, b.color.z / c.z, 1} : V4{1, 1, 1, 1}; };
    // Burst.color is the colour the thing really has (share of light sent back)
    f32 life = b.seconds; V3 d = norm(b.dir);
    switch (b.what) {
    case Muzzle: gas(b.at, d, s, b.color.w > 0, b.color.w > 0 ? .1f : 1, {}); break;   // size: 1 = rifle, .5 = pistol, 2 = heavy; color.w > 0 = quiet
    case Port: emit(PortGas, b.at, 2, {.dir = d, .size = .7f + .3f * ss, .alpha = life > 0 ? life : 1, .delayVar = .05f, .vel = player::me().v * .7f}); break;
    case Thread: emit(Wisp, b.at, 1, {.dir = d, .size = .7f + .6f * s, .alpha = clampf(s), .vel = player::me().v * .6f}); break;
    case Tracer: tracer(b.at, b.at + b.dir, 600, b.color); break;
    case Impact: impact(b.at, d, -d, Mat(b.mat), s, 2000 * s); break;
    case Dust: emit(DustPuff, b.at, n(4 * ss), {.dir = d, .radius = .15f * s, .speed = ss, .life = life > 0 ? life / 2.4f : 1, .size = s, .alpha = dryness(), .tint = own ? T(DustPuff) : v4(tintOf(b.mat), 1)}); break;
    case Splinters: emit(SplinterWood, b.at, n(14 * s), {.dir = d, .radius = .1f * s, .speed = ss, .size = ss, .tint = T(SplinterWood)}); emit(ChipWood, b.at, n(14 * s), {.dir = d, .radius = .1f * s, .speed = ss, .tint = T(ChipWood)}); emit(DustPuff, b.at, 2, {.dir = d, .speed = .6f, .life = .7f, .size = .6f * ss, .alpha = .5f, .tint = {1.35f, 1.2f, 1, 1}}); break;
    case Sparks: emit(Spark, b.at, n(16 * s), {.dir = d, .speed = ss, .size = ss}); if (s > .8f) light(b.at, V3{1, .6f, .3f} * (30 * s), 5, .08f); break;
    case Glass: emit(ShardGlass, b.at, n(26 * s), {.dir = d, .radius = .3f * s, .speed = ss}); break;
    case Blood: emit(BloodMist, b.at, 2, {.dir = d, .size = ss}); emit(BloodDrop, b.at, n(12 * s), {.dir = d, .speed = ss}); break;
    case Leaves: emit(LeafDead, b.at, n(8 * s), {.dir = d, .radius = .4f * s, .speed = ss, .life = life > 0 ? life / 14 : .4f, .tint = T(LeafDead)}); break;
    case Smoke: emit(Column, b.at, n(2), {.dir = d, .radius = .3f * s, .speed = ss, .life = life > 0 ? life / 11 : 1, .size = s, .tint = T(Column)}); if (s > .5f) cloud(b.at, .6f * s, .32f * s, .5f / std::max(1.f, (f32)n(2)), life > 0 ? life : 9, .4f, 1.4f); break;
    case SmokeScreen: emit(Screen, b.at, n(9 * ss), {.dir = d, .radius = .5f * s, .speed = ss, .life = life > 0 ? life / 15 : 1, .size = .9f * ss, .tint = T(Screen)}); cloud(b.at + V3{0, .8f, 0}, 1.1f * s, .24f * s, 2.2f, life > 0 ? life : 14, 0); break;
    case Flame: emit(Flame_, b.at, n(1), {.radius = .22f * s, .life = life > 0 ? life / .9f : 1, .size = s}); break;
    case Embers: emit(Ember, b.at, n(6 * s), {.dir = d, .radius = .4f * s, .speed = ss}); break;
    case Blast: blast(b.at, s, b.color.w); break;
    case Splash: emit(WaterDrop, b.at, n(40 * s), {.dir = {0, 1, 0}, .radius = .2f * s, .speed = ss, .size = 1.4f}); emit(SplashMist, b.at, 3, {.dir = {0, 1, 0}, .radius = .2f * s, .speed = ss, .size = ss}); break;
    case Breath: emit(BreathPuff, b.at, n(2), {.dir = d, .size = ss, .delayVar = .5f, .tint = T(BreathPuff)}); break;
    case Exhaust: emit(ExhaustPuff, b.at, n(1), {.dir = d, .speed = ss, .size = ss, .tint = T(ExhaustPuff), }); break;
    case Steam: emit(SteamPuff, b.at, n(2), {.dir = d, .radius = .05f * s, .speed = ss, .size = ss, .tint = T(SteamPuff)}); break;
    case Feathers: emit(FeatherFall, b.at, n(9 * s), {.dir = d, .radius = .2f, .speed = ss, .tint = T(FeatherFall)}); break;
    case Litter: emit(PaperBit, b.at, n(8 * s), {.dir = d, .radius = .2f, .speed = ss, .tint = T(PaperBit)}); emit(LeafDead, b.at, 3, {.dir = d, .radius = .3f, .life = .3f}); break;
    default: break; }
}
void jet(V3 at, V3 vel, bool dark, f32 r) { f32 v = len(vel), k = clampf(r * 200, .5f, 2); emit(WaterDrop, at, 2, {.dir = norm(vel), .radius = r * .5f, .speed = .06f, .life = 1.2f, .size = .85f * k, .vel = vel, .line = vel * (.5f / 60), .tint = dark ? V4{.30f, .24f, .16f, 1} : V4{1, 1, 1, 1}}); if (v > .5f && rng.chance(.2f)) emit(WaterDrop, at, 1, {.dir = norm(vel), .speed = .3f, .life = 1.2f, .size = .5f * k, .vel = vel * .8f, .tint = dark ? V4{.30f, .24f, .16f, 1} : V4{1, 1, 1, 1}}); }
void tracer(V3 a, V3 b, f32 speed, V4 color) { V3 d = b - a; f32 l = len(d); if (l < 1) return; V4 c = color.x + color.y + color.z > 0 ? color : V4{1, .35f, .12f, 1}; emit(TracerRound, a, 1, {.dir = d, .radius = 0, .speed = speed, .life = l / speed, .size = 1, .tint = {c.x, c.y * 2, c.z * 3, 1}}); }

// ---------------------------------------------------------------- things that go on: fires, chimneys, exhausts
Source source(const Burst& b, f32 perSecond) { for (u32 i = 0; i < SOURCES; i++) if (!srcs[i].on) { u8 l = srcs[i].life; srcs[i] = {}; srcs[i].b = b; srcs[i].perSecond = perSecond; srcs[i].on = true; srcs[i].life = l; if (b.what == Flame) { draw::Light g; g.p = b.at; g.range = 8 + 8 * b.size; g.color = {1, .5f, .2f}; srcs[i].lamp = draw::lamp(g); } if (b.what == Smoke && fine(b.at)) { V3 c = b.color.x + b.color.y + b.color.z > 0 ? b.color.xyz() : looks[Column].color; srcs[i].plume = plumeNew(b.at, b.size, c, b.color.w > 0 ? b.color.w : 1); } return {(u32)l << 16 | (i + 1)}; } return {}; }
static Src* src(Source s) { u32 i = (s.v & 0xffff) - 1; return s.v && i < SOURCES && srcs[i].on && srcs[i].life == u8(s.v >> 16) ? &srcs[i] : nullptr; }
void move(Source s, V3 at, V3 dir, f32 strength) { if (Src* x = src(s)) { x->b.at = at; x->b.dir = dir; x->strength = strength; } }
void stop(Source s) { if (Src* x = src(s)) { if (x->lamp) draw::drop(x->lamp); x->lamp = {}; if (x->plume) plumeEnd(x->plume); x->plume = 0; x->on = false; x->life++; if (!x->life) x->life = 1; } }

// ---------------------------------------------------------------- marks
static bool poseOf(Id i, Pose& p, bool show) { if (kindOf(i) == Kind::Car) { if (auto* c = cars::find(i)) { p = show && c->body ? phys::shown(c->body) : c->at; return true; } return false; } if (kindOf(i) == Kind::Thing || kindOf(i) == Kind::Structure) if (auto* t = matter::find(i); t && t->body) { p = show ? phys::shown(t->body) : phys::pose(t->body); return true; } return false; }
void mark(Mark m, V3 at, V3 normal, f32 size, Id on, f32 turn, f32 strength) {
    if (!fine(at) || !fine(normal) || !fine(size) || size <= 0) return; MarkAt& k = marks[markHead]; markHead = (markHead + 1) % MARKS; markCount = std::min(markCount + 1, MARKS); k = {at, norm(normal), size, turn != 0 ? turn : rng.f() * TAU, (f32)now, strength, (u8)m, u8(m * 4 + rng.below(4)), {}, {}, {}}; Pose p; if (on && poseOf(on, p, false)) { k.on = on; Pose q = inverse(p); k.inAt = q * at; k.inN = rot(q.q, k.n); }
}
static void markOf(const Hit& h) {
    if (h.joule < 40 || h.cut) return; f32 s = .018f + .010f * std::sqrt(h.joule / 1000); switch (Mat(h.material)) { case Mat::Wood: case Mat::Board: case Mat::WoodLive: mark(HoleWood, h.at, h.normal, s * 2.2f, h.on); break; case Mat::Metal: case Mat::Sheet: mark(HoleMetal, h.at, h.normal, s * 1.7f, h.on); break; case Mat::Glass: case Mat::Ice: mark(HoleGlass, h.at, h.normal, .11f, h.on); break; case Mat::Rock: case Mat::Brick: case Mat::Concrete: mark(HoleStone, h.at, h.normal, s * 2.8f, h.on); break; case Mat::Earth: mark(HoleEarth, h.at, h.normal, s * 3, h.on); break;
    case Mat::Flesh: { V3 to = h.at + norm(h.dir + V3{0, -.25f, 0}) * 3; if (auto r = phys::ray(h.at + h.dir * .3f, to, phys::World | phys::Moving, h.on)) mark(BloodMark, r.at, r.normal, .16f + .14f * rng.f(), r.owner); else { V3 g{h.at.x + h.dir.x * .5f, 0, h.at.z + h.dir.z * .5f}; g.y = land::height(g.x, g.z); mark(BloodMark, g, land::normal(g.x, g.z), .14f + .1f * rng.f()); } break; }
    case Mat::Rubber: case Mat::Plastic: case Mat::Cloth: mark(HoleMetal, h.at, h.normal, s, h.on); break; default: break; }
}

// ---------------------------------------------------------------- the step
f32 smokeBetween(V3 a, V3 b) { f32 tau = 0; for (u32 i = 0; i < nClouds; i++) { const Cloud& c = clouds[i]; f32 k = c.age / c.life, r = c.r + c.grow * c.age / (1 + .12f * c.age); f32 u = alongSegment(c.p, a, b), d2 = dist2(c.p, a + (b - a) * u); if (d2 > 5 * r * r) continue; f32 in = clampf((dist(a, b) + .01f) / r); tau += c.dens * (1 - k * k) * std::exp(-d2 / (r * r * .7f)) * in * (u <= 0 || u >= 1 ? .6f : 1); } tau += plumeThick(a, b); return 1 - std::exp(-1.6f * tau); }
void start() { woundsStart(); firing = 0; hotAt = {}; for (auto& g : given) g = 0; nEmits = 0; nClouds = 0; markHead = markCount = 0; glowHead = 0; for (auto& g : glows) g = {}; for (auto& s : srcs) { if (s.lamp) draw::drop(s.lamp); u8 l = s.life; s = {}; s.life = u8(l + 1) ? u8(l + 1) : 1; } plumeStart(W.seed); for (auto& b : blockEnd) b = 0; now = drawnAt = W.time; rng = Rng(W.seed * 31 + 5); breathIn = 2; leafDue = 0; }
static void leavesFall(f32 dt) { // a leaf here and there, more in a gust
    V3 e = player::me().p; if (len2(e) == 0) e = draw::camera().at.p; f32 g = len(wind(e + V3{0, 10, 0})); leafDue += dt * (1.2f + .9f * g * g * .35f) * (1 - .6f * W.weather.rain); if (leafDue < 1) return; leafDue -= 1; leafDue = std::min(leafDue, 4.f); f32 a = rng.f() * TAU, r = 3 + 26 * std::sqrt(rng.f()); V3 p{e.x + std::cos(a) * r, 0, e.z + std::sin(a) * r}; if (forest::roof({p.x, land::height(p.x, p.z) + 1, p.z}) < .12f && land::spot(p.x, p.z).kind != land::Leaves) return; p.y = land::height(p.x, p.z) + rng.range(5, 13); f32 c = rng.f(); emit(LeafDead, p, 1, {.dir = {0, -1, 0}, .speed = .2f, .life = 1.2f, .size = rng.range(.7f, 1.15f), .tint = c < .5f ? V4{1, 1, 1, 1} : c < .8f ? V4{1.7f, 1.35f, .8f, 1} : V4{2.2f, 2.3f, 1.1f, 1}});
}
// the body of smoke follows its source, and the nearest fire under it lights it
static void fires(Src& s) {
    f32 z = s.b.size * std::pow(clampf(s.strength, .1f, 4), .7f); if (!fine(s.b.at)) return; plumeMove(s.plume, s.b.at, z); const Src* best = nullptr; f32 b = sq(2 + 1.5f * z); for (auto& f : srcs) if (f.on && f.b.what == Flame) if (f32 d = dist2(f.b.at, s.b.at); d < b) { b = d; best = &f; }
    if (!best) { plumeFire(s.plume, s.b.at, {}, .1f); return; } f32 y = best->b.size, flick = .84f + .1f * std::sin(best->age * 11.3f) * std::sin(best->age * 7.1f + 1) + .08f * std::sin(best->age * 23.7f + 2); plumeFire(s.plume, best->b.at + V3{0, .4f * y, 0}, V3{1, .47f, .16f} * (170 * y * y * flick * best->strength), .35f * y);
}
void step() {
    now = W.time; f32 dt = W.dt; woundsStep();
    for (u32 i = 0; i < nClouds;) { Cloud& c = clouds[i]; c.age += dt; if (c.age > c.life) { c = clouds[--nClouds]; continue; } c.p += (wind(c.p) * .85f + c.v * std::exp(-c.age * .15f)) * dt; i++; }
    plumeStep(dt);
    for (auto& s : srcs) if (s.on) { s.age += dt; if (s.plume) { fires(s); continue; } s.acc += s.perSecond * s.strength * dt; if (s.acc >= 1) { Burst b = s.b; b.count = std::min(u32(s.acc), 8u); s.acc -= f32(u32(s.acc)); b.size *= s.b.what == Flame ? std::sqrt(clampf(s.strength, .05f, 2)) : 1; burst(b); } if (s.lamp) { f32 f = .82f + .12f * std::sin(s.age * 11.3f) * std::sin(s.age * 7.1f + 1) + .1f * std::sin(s.age * 23.7f + 2); draw::Light l; f32 z = s.b.size; l.p = s.b.at + V3{.05f * std::sin(s.age * 9), .35f * z, .05f * std::sin(s.age * 8 + 1)}; l.range = 8 + 9 * z; l.color = V3{1, .47f, .16f} * (170 * z * z * f * s.strength); l.radius = .2f * z; draw::set(s.lamp, l); } }
    hotAt.w = std::max(0.f, hotAt.w - dt * .5f); firing *= std::exp(-dt * 1.4f); ev::each<Shot>([](const Shot& s) { static u32 told; if (told < 3 && plat::option("fire") != "") { told++; LOG("fire: shot %u at %.2f s of the evening", told, W.time); } if (s.gun >= guns::all().size()) return; auto& g = guns::all()[s.gun]; if (!guns::powder(g)) return;   // a bow and a sling have none
        f32 joule = .5f * g.gram * .001f * std::max(1.f, g.pellets) * g.speed * g.speed; gas(s.from, s.dir, clampf(std::pow(joule / 3500, .4f), .55f, 2.4f), s.quiet, s.quiet ? .07f : clampf(.35f + g.flash, .5f, 2.f), s.by == W.player ? player::me().v * .7f : V3{}); });
    ev::each<Hit>([](const Hit& h) { impact(h.at, h.normal, h.dir, Mat(h.material), clampf(std::pow(std::max(h.joule, 1.f) / 1800, .4f), .3f, 2.2f), h.joule); if (Mat(h.material) == Mat::WoodLive && h.joule > 500) shaken(h.at, 1.6f, 1 + u32(std::min(h.joule / 700, 6.f)), .25f); markOf(h); });
    ev::each<::Blast>([](const ::Blast& b) { blast(b.at, b.kg, b.fire); });
    ev::each<Broke>([](const Broke& b) { f32 s = clampf(std::cbrt(b.mass / 12), .25f, 2.5f); Mat m = Mat(b.material); if (m == Mat::Wood || m == Mat::Board || m == Mat::WoodLive) burst({Splinters, b.at, {0, 1, 0}, s}); else if (m == Mat::Glass) burst({Glass, b.at, {0, 1, 0}, s}); else if (m == Mat::Brick || m == Mat::Concrete || m == Mat::Rock) { burst({Dust, b.at, {0, 1, 0}, 1.4f * s, 0, {}, b.material}); emit(Grit, b.at, u32(20 * s), {.speed = .7f, .tint = v4(tintOf(b.material), 1)}); } else if (m == Mat::Sheet || m == Mat::Metal) burst({Sparks, b.at, {0, 1, 0}, .5f * s}); });
    ev::each<Noise>([](const Noise& n) { if (n.what == Noise::Splash) burst({Splash, n.at, {0, 1, 0}, .5f}); });
    if (W.weather.tempC < 8 && player::me().inCar.v == 0 && !player::me().dead) { breathIn -= dt * (player::me().running ? 1.9f : 1); if (breathIn < 0) { breathIn = 3.6f; Pose e = player::eyes(); V3 f = rot(e.q, {0, 0, -1}); if (len2(e.p) > 0) emit(BreathPuff, e.p + rot(e.q, {0, -.09f, -.12f}), 3, {.dir = norm(f + V3{0, -.12f, 0}), .radius = .01f, .size = .8f, .alpha = .6f * clampf((9 - W.weather.tempC) / 9), .delayVar = .7f, .vel = player::me().v * .8f}); } }
    leavesFall(dt);
    if (auto t = plat::option("fx"); !t.empty()) { // --fx=blast etc: shows one effect again and again in front of the camera, for pictures
        static f32 due; static std::string was; static std::vector<Source> ours; auto src = [&](const Burst& b, f32 per) { ours.push_back(fx::source(b, per)); }; if (auto now = t + plat::option("cam"); now != was) { was = now; for (auto s : ours) fx::stop(s); ours.clear(); due = .1f; }
        due -= dt; if (due < 0) { const View& vw = render::view(); if (vw.frame < 2) return; V3 eye = vw.eye; f32 far_ = 6; if (auto o = plat::option("fxat"); !o.empty()) far_ = (f32)atof(o.c_str()); V3 f = norm({-vw.view.c[0].z, 0, -vw.view.c[2].z}, {0, 0, -1}), r{-f.z, 0, f.x}; auto at = [&](f32 side, f32 up) { V3 p = eye + f * far_ + r * side; p.y = land::height(p.x, p.z) + up; return p; }; due = 1e9f;
            if (t == "blast") blast(at(0, .3f), 1, 0); if (t == "ball") blast(at(0, .5f), 1.5f, 1); auto grown = [&] { for (auto& s : srcs) if (s.on && s.plume) fires(s); for (int k = 0; k < 840; k++) plumeStep(1 / 60.f); }; if (t == "fire") { src({Flame, at(0, 0), {0, 1, 0}, 1.2f}, 4); src({Smoke, at(0, 1.2f), {0, 1, 0}, 1.1f}, 3); src({Embers, at(0, .5f), {0, 1, 0}, .6f}, 5); grown(); } if (t == "screen") src({SmokeScreen, at(0, .1f), {0, 1, 0}, 1}, 1); if (t == "smoke") { src({Smoke, at(0, .1f), {0, 1, 0}, 1}, 3); grown(); }
            if (t == "hits") { due = .8f; Mat ms[] = {Mat::Earth, Mat::Wood, Mat::Metal, Mat::Brick, Mat::Glass, Mat::Flesh, Mat::Water}; for (int i = 0; i < 7; i++) impact(at((i - 3) * .9f, .5f), norm(-f + V3{0, .4f, 0}), f, ms[i], 1, 1800); } if (t == "shot") { due = .12f; burst({Muzzle, at(-.3f, 1.5f), norm(r + f * .3f), 1}); } if (t == "leaves") { due = .5f; burst({Leaves, at(0, 1), {0, 1, 0}, 2}); } if (t == "soot") { blacken(at(0, .4f), 1); mark(Soot, at(0, 0), {0, 1, 0}, 1.7f); } if (t == "steam") src({Steam, at(0, .2f), {0, 1, 0}, 1}, 8); if (t == "marks") for (int i = 0; i < 40; i++) mark(Mark(i / 4), at((i % 10 - 4.5f) * .45f, 0) + f * (f32(i / 10) * .6f - .9f), {0, 1, 0}, i / 4 == Soot ? .4f : .2f); } }
}
#include "fx_draw.inl"
}
