// --scenetest=N : a yard full of shapes and whatever models lie in the packs, to look at and to measure. --scenetest=model/<name> shows one model turning. Not used by the game.
#include "scene.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../core/rng.h"
#include "../land/land.h"
#include "../platform/platform.h"
namespace scene {
static std::vector<draw::Obj> moving; static std::vector<Pose> homes; static u32 tick; static draw::Obj single; static Pose home;
static u32 mat(u32 tint, f32 rough, f32 metal, u32 flags = 0, f32 glow = 0) { res::Material m{}; m.tint = tint; m.rough = rough; m.metal = metal; m.flags = flags; m.glowPower = glow; return res::material(m); }
void testScene(const View& v) {
    static std::string o = plat::option("scenetest"); if (o.empty()) return; f32 yaw = std::atan2(v.view.c[0].z, v.view.c[2].z); V3 ahead{-std::sin(yaw), 0, -std::cos(yaw)}, side{std::cos(yaw), 0, -std::sin(yaw)}; { V3 f = rot(draw::camera().at.q, {0, 0, -1}); (void)f; M4 i = inverse(v.view); ahead = norm(flat(-i.c[2].xyz())); side = norm(flat(i.c[0].xyz())); }
    if (tick++ == 0) {
        auto ground = [&](V3 p) { p.y = land::height(p.x, p.z); return p; }; if (o.rfind("model/", 0) == 0) { auto id = res::model(o.substr(6)); auto& m = res::get(id); f32 d = std::max(m.ball.r * 2.1f, .5f); home = {v.eye + ahead * d - V3{0, .12f * m.ball.r, 0}, {}}; single = draw::add(id, home); LOG("%s: %zu parts, %zu levels, %zu bones, %zu pieces, ball %.2f m, box %.2f %.2f %.2f", m.name.c_str(), m.parts.size(), m.lods.size(), m.bones.size(), m.pieces.size(), m.ball.r, m.box.hi.x - m.box.lo.x, m.box.hi.y - m.box.lo.y, m.box.hi.z - m.box.lo.z); return; }
        u32 n = (u32)atoi(o.c_str()); Rng r(7); const char* names[] = {"box", "ball", "cylinder", "cone", "capsule"}; u32 mats[] = {mat(0xff5a6e82, .8f, 0), mat(0xff3c4a5a, .9f, 0), mat(0xffb0b4b8, .35f, 1), mat(0xff2a3a86, .45f, 0), mat(0xff7a8a90, .7f, 0)}; std::vector<res::ModelId> ids; for (auto& f : pack::list("model/")) if (ids.size() < 60) ids.push_back(res::model(f.substr(6, f.size() - 10)));
        for (u32 i = 0; i < 25; i++) { V3 p = ground(v.eye + ahead * (5 + f32(i / 5) * 1.7f) + side * ((f32(i % 5) - 2) * 1.7f)) + V3{0, i % 5 == 4 ? .5f : .25f + .25f, 0}; auto x = draw::add(res::model(names[i % 5]), {p, {}}, i % 5 == 4 ? V3{.5f, .5f, .5f} : V3{1, 1, 1}, draw::Still); draw::swapMaterial(x, 0, mats[i / 5]); draw::look(x, {1, 1, 1, 0}, i / 5 == 4 ? 1.f : 0.f, i / 5 == 1 ? .8f : 0.f, 0, i / 5 == 3 ? .8f : 0.f); }
        for (u32 i = 0; i < n; i++) { V3 p = ground(v.eye + V3{(r.f() - .5f) * 300, 0, (r.f() - .5f) * 300}); if (dist(flat(p), flat(v.eye)) < 14) p = p + norm(flat(p - v.eye), {1, 0, 0}) * 14; f32 s = .3f + r.f() * 1.2f; auto id = ids.empty() || i % 2 ? res::model(names[i % 5]) : ids[(i / 2) % ids.size()]; Pose at{p + V3{0, i % 2 || ids.empty() ? s * .5f : 0, 0}, axisAngle({0, 1, 0}, r.f() * TAU)}; auto x = draw::add(id, at, i % 2 || ids.empty() ? V3{s, s, s} : V3{1, 1, 1}, i % 10 ? u32(draw::Still) : 0u); if (i % 10 == 0) { moving.push_back(x); homes.push_back(at); } }
        draw::Light l; l.p = ground(v.eye + ahead * 7) + V3{0, 2.2f, 0}; l.color = {400, 300, 190}; l.range = 14; draw::lamp(l); u32 pane = mat(0x30303030, .05f, 0, res::MatGlass); auto g = draw::add(res::model("box"), {ground(v.eye + ahead * 4 + side * 1.6f) + V3{0, 1, 0}, axisAngle({0, 1, 0}, .4f)}, {1, 1.4f, .01f}); draw::swapMaterial(g, 0, pane);
        auto h = draw::add(res::model("box"), Pose{}, {.06f, .09f, .4f}, draw::Hands); moving.push_back(h); homes.push_back({}); LOG("test: %u things", draw::count());
    }
    if (tick % 16 == 0) { auto& q = draw::stats(); LOG("test: %u objects, %u part draws seen, %u k triangles, culled on the %s", q.objects, q.drawn, q.triangles / 1000, indirectWorks() > 0 ? "chip" : "processor"); }
    f32 t = f32(tick) / 60; if (single) { draw::move(single, {home.p, axisAngle({0, 1, 0}, .6f + t * .5f)}); return; }
    for (size_t i = 0; i + 1 < moving.size(); i++) draw::move(moving[i], {homes[i].p + V3{0, .3f + .3f * std::sin(t * 3 + f32(i)), 0}, axisAngle({0, 1, 0}, t + f32(i)) * homes[i].q}); if (!moving.empty()) { M4 i = inverse(v.view); draw::move(moving.back(), Pose{i.c[3].xyz(), lookAlong(-i.c[2].xyz())} * Pose{{.14f, -.13f, -.45f}, {}}); }
    draw::ball(v.eye + ahead * 6 + V3{0, 1, 0}, .3f, {1, .3f, .2f, 1}); draw::text(v.eye + ahead * 6 + V3{0, 1.5f, 0}, "THING 42 M/S OK", {1, 1, 1, 1});
}
}
