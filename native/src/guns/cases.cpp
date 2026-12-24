// Empty cases: thrown out to the right, they tumble, land, ring on stone and boards and say nothing on leaves. They lie there for a minute: a rider could count them. Shape made here, 8 sides, two kinds: brass with a neck, red shell with a brass foot (one colour).
#include "own.h"
#include "../render/draw.h"
namespace guns {
using phys::Mat;
struct Case { V3 p, v, w; Quat q; f32 t = 0, wide = .005f, tall = .05f; u8 hops = 0; bool red = false, lies = false, used = false, rolls = false; }; constexpr u32 Most = 40; static Case cases[Most]; static u32 nextCase, awake; static Rng dice{5};
// how much of its speed a case keeps when it falls on this, and how fast rolling dies away (m/s in a second)
struct Floor { f32 back, slow; }; static Floor floorOf(Mat m, bool soft) { if (soft) return {.16f, 9}; switch (m) { case Mat::Sheet: case Mat::Metal: return {.56f, .55f}; case Mat::Concrete: case Mat::Brick: case Mat::Rock: case Mat::Glass: return {.48f, .7f}; case Mat::Wood: case Mat::Board: case Mat::WoodLive: return {.34f, .8f}; case Mat::Rubber: case Mat::Plastic: return {.40f, 1.6f}; default: return {.42f, 1.1f}; } }
f32 caseBounce(phys::Mat m) { return floorOf(m, m == Mat::Earth || m == Mat::Hay || m == Mat::Cloth).back; }
struct Look { res::ModelId model = 0; draw::Obj obj[Most]; bool shown[Most] = {}; }; static Look looks[2]; static bool made;

static u32 packN(V3 n) { n = n / (std::fabs(n.x) + std::fabs(n.y) + std::fabs(n.z)); V2 o = n.z >= 0 ? V2{n.x, n.y} : V2{(1 - std::fabs(n.y)) * (n.x >= 0 ? 1.f : -1.f), (1 - std::fabs(n.x)) * (n.y >= 0 ? 1.f : -1.f)}; return (u32)(u16)(i16)std::lround(o.x * 32767) | (u32)(u16)(i16)std::lround(o.y * 32767) << 16; }
static res::ModelId shape(const char* name, std::span<const V2> line /* along z, radius */, u32 tint, f32 rough, f32 metal) {
    std::vector<res::Vtx> v; std::vector<u32> i; auto put = [&](V3 p, V3 n, f32 occ) { v.push_back({p, packN(n), 16383u | 32767u << 15, 0, (u32)(occ * 255) | 0xff000000u}); }; constexpr int S = 8;
    for (size_t k = 0; k + 1 < line.size(); k++) { V2 a = line[k], b = line[k + 1]; f32 dz = b.x - a.x, dr = b.y - a.y, l = std::hypot(dz, dr); u32 at = (u32)v.size(); for (int s = 0; s <= S; s++) { f32 g = f32(s) / S * TAU, x = std::cos(g), y = std::sin(g); V3 n = norm(V3{x * dz / l, y * dz / l, -dr / l}); put({x * a.y, y * a.y, a.x}, n, 1); put({x * b.y, y * b.y, b.x}, n, 1); } for (int s = 0; s < S; s++) { u32 o = at + s * 2; for (u32 q : {0u, 2u, 1u, 1u, 2u, 3u}) i.push_back(o + q); } }
    u32 c = (u32)v.size(); f32 z0 = line.front().x, r0 = line.front().y; put({0, 0, z0}, {0, 0, -1}, 1); for (int s = 0; s <= S; s++) { f32 g = f32(s) / S * TAU; put({std::cos(g) * r0, std::sin(g) * r0, z0}, {0, 0, -1}, 1); } for (u32 s = 0; s < S; s++) { i.push_back(c); i.push_back(c + s + 2); i.push_back(c + s + 1); }
    u32 d = (u32)v.size(); f32 z1 = line.back().x, r1 = line.back().y; put({0, 0, z1 - .06f}, {0, 0, 1}, .05f); for (int s = 0; s <= S; s++) { f32 g = f32(s) / S * TAU; put({std::cos(g) * r1, std::sin(g) * r1, z1}, {0, 0, 1}, .3f); } for (u32 s = 0; s < S; s++) { i.push_back(d); i.push_back(d + s + 1); i.push_back(d + s + 2); }   // the open mouth, dark
    res::Material m{}; m.tint = tint; m.rough = rough; m.metal = metal; m.spec = .5f; m.uvScale = 1; m.detailScale = 1; m.cut = .5f; return res::build(name, v, i, res::material(m));
}
void casesStart() {
    for (auto& l : looks) for (u32 i = 0; i < Most; i++) { if (l.obj[i]) draw::drop(l.obj[i]); l.obj[i] = {}; l.shown[i] = false; } for (auto& c : cases) c = {}; nextCase = awake = 0; dice = Rng(W.seed * 13ull + 5);
    if (!made) { made = true; static const V2 brass[] = {{-.5f, .93f}, {-.47f, 1}, {-.44f, 1}, {-.42f, .86f}, {-.40f, .97f}, {.28f, .92f}, {.36f, .66f}, {.5f, .64f}}, shell[] = {{-.5f, 1.05f}, {-.46f, 1.08f}, {-.45f, 1}, {.46f, 1}, {.5f, .96f}}; looks[0].model = shape("made/case", brass, 0xff5cb4e0, .32f, 1); looks[1].model = shape("made/shell", shell, 0xff2828a8, .45f, 0); }
    for (auto& l : looks) if (l.model) for (auto& o : l.obj) { o = draw::add(l.model, {}, {.005f, .005f, .05f}, draw::NoShadow); draw::show(o, false); }   // all of them lie ready, unseen: nothing is made at the first shot
}
void eject(const Spec& s, V3 at, Quat gun, V3 with, u32 n) {
    if (s.gram <= 0 || s.launcher || s.speed < 200 || s.feed == Feed::Crank || s.once) return; for (; n; n--) { Case& c = cases[nextCase++ % Most]; c = {}; c.used = true; c.p = at; c.v = with + rot(gun, {dice.range(1.6f, 2.7f), dice.range(1.1f, 2.f), dice.range(-.2f, .9f)}); c.w = {dice.range(-22, 22), dice.range(-9, 9), dice.range(-22, 22)}; c.q = gun; bool wide = s.bore > 17 && s.bore < 19.5f; c.red = wide; c.wide = wide ? .0102f : clampf(s.bore * .00074f, .0045f, .016f); c.tall = wide ? .066f : s.hands == 1 ? s.bore * .0022f : clampf(s.bore * .0072f, .036f, .12f); awake++; }
}
void casesStep(f32 dt) {
    if (!awake) return; awake = 0; for (auto& c : cases) if (c.used && !c.lies) { awake++; c.t += dt;
        if (c.rolls) { // round and light: down the slope or across the boards, until it has no speed left or the edge comes
            V3 a = c.p + V3{0, .02f, 0}, b = c.p - V3{0, .04f + c.wide, 0}, at, n; Mat m = Mat::None; bool on = false; if (auto h = ask.ray(a, b, phys::World | phys::Moving, W.player)) { at = h.at; n = h.normal; m = h.mat; on = true; } else if (ask.ground(a, b, at, n, m)) on = true; if (!on) { c.rolls = false; c.hops = 2; continue; }
            V3 axis = norm(rot(c.q, {0, 0, 1}) - n * dot(rot(c.q, {0, 0, 1}), n), {1, 0, 0}), way = cross(axis, n); f32 v = dot(c.v, way) + dot(V3{0, -9.81f, 0}, way) * .5f * dt, slow = floorOf(m, m == Mat::Earth || m == Mat::Hay).slow * dt; v = v > 0 ? std::max(0.f, v - slow) : std::min(0.f, v + slow); c.v = way * v; V3 to = at + n * c.wide + way * (v * dt); if (std::fabs(v) < .02f || c.t > 14 || ask.ray(c.p, c.p + way * (v * dt + (v > 0 ? .012f : -.012f)), phys::World | phys::Moving, W.player)) { c.rolls = false; c.lies = true; c.p = at + n * c.wide; continue; } c.q = norm(axisAngle(axis, v * dt / c.wide) * c.q); c.p = to; continue; }
        c.v.y -= 9.81f * dt; V3 to = c.p + c.v * dt; f32 w = len(c.w); if (w > .01f) c.q = norm(axisAngle(c.w * (1 / w), w * dt) * c.q); V3 at, n; Mat m = Mat::None; bool met = false; if (auto h = ask.ray(c.p, to, phys::World | phys::Moving, W.player)) { at = h.at; n = h.normal; m = h.mat; met = true; } else if (ask.ground(c.p, to, at, n, m)) met = true;
        if (!met) { c.p = to; if (c.t > 6) c.used = false; continue; } f32 hit = -dot(c.v, n); bool soft = m == Mat::Earth || m == Mat::Hay || m == Mat::Cloth || m == Mat::Flesh || m == Mat::Water; const char* rings = soft ? "case_dirt" : m == Mat::Wood || m == Mat::Board || m == Mat::WoodLive ? "case_wood" : "case_rock"; if (m == Mat::Earth) { auto g = land::spot(at.x, at.z).kind; if (g == land::Rock || g == land::Asphalt || g == land::Gravel) { soft = g == land::Gravel; rings = "case_rock"; } else if (g == land::Leaves) rings = "case_leaves"; }
        if (c.hops < (soft ? 1 : 2) && hit > .6f && m != Mat::Water) { sound(c.wide > .0125f ? "case_at20" : c.red && !soft ? "case_hull" : rings, at, clampf(hit / 3, .3f, 1), std::pow(.05f / c.tall, .15f) * dice.range(.95f, 1.05f)); if (c.hops == 0 && !soft) noise(at, 7, Noise::Metal, W.player); }
        c.hops++; V3 t = c.v - n * dot(c.v, n); if (m == Mat::Water) { c.used = false; continue; } Floor fl = floorOf(m, soft); if (soft || c.hops > 6 || hit < .35f) { c.lies = true; c.p = at + n * c.wide; V3 along = norm(rot(c.q, {0, 0, 1}) - n * dot(rot(c.q, {0, 0, 1}), n), {1, 0, 0}); c.q = lookAlong(along * -1.f); if (!soft) { c.rolls = true; c.lies = false; c.v = t * .8f; } } else { c.v = t * .72f + n * (hit * fl.back * dice.range(.8f, 1.15f)); c.w = c.w * .7f + cross(n, t) * 8.f; c.p = at + n * (c.wide + .002f); } }
}
void casesShow(f32 part) {
    f32 back = (1 - part) * W.dt; for (u32 k = 0; k < 2; k++) { auto& l = looks[k]; if (!l.model) continue; for (u32 i = 0; i < Most; i++) { auto& c = cases[i]; bool on = c.used && c.red == (k == 1); if (on) { Pose p{c.lies ? c.p : c.p - c.v * back, c.q}; V3 size{c.wide, c.wide, c.tall}; if (!l.obj[i]) continue; if (!l.shown[i]) { draw::show(l.obj[i], true); draw::jump(l.obj[i], p); draw::move(l.obj[i], p, size); } else if (!c.lies || c.t < 7) { draw::move(l.obj[i], p, size); if (c.lies) c.t = 7; } } else if (l.shown[i]) draw::show(l.obj[i], false); l.shown[i] = on; } }
}
u32 casesMoving() { u32 n = 0; for (auto& c : cases) n += c.used && !c.lies; return n; }
u32 casesLying() { u32 n = 0; for (auto& c : cases) n += c.used; return n; }
}
