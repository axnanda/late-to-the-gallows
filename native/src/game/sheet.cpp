// For us, not for players: every model on a grey wall high above the hill, in the same light as the game.
//   --start=game --sheet=gun/          all models whose names begin so, each made as big as its square (--page=N for the next ones, --cols=N squares a row)
//   --start=game --sheet=gun/m4 --near=.30 --aim=muzzle|0,.02,-.1    one model, seen from so many metres before the point (.30 = where the eye is over a gun)
//   --turn=DEG,TILT    how it is turned; --lod=N steps further away; --sky=0 stands it at the farm instead (--at=X,Z)
#include "../core/log.h"
#include "../land/land.h"
#include "../platform/platform.h"
#include "../render/draw.h"
#include "../core/pack.h"
#include "sheet.h"
namespace sheet {
bool wanted() { static bool w = !plat::option("sheet").empty(); return w; }
void show() {
    static bool made; static draw::Camera cam; if (!wanted()) return; if (made) { draw::camera(cam); return; } made = true;
    auto want = plat::option("sheet"); std::vector<std::string> names; auto num = [](const char* o, f32 d) { auto s = plat::option(o); return s.empty() ? d : (f32)atof(s.c_str()); }; auto all = pack::list("model/" + want); bool one = pack::has("model/" + want + ".lfm");
    if (one) names.push_back(want); else for (auto& n : all) if (n.size() > 10 && n.substr(n.size() - 4) == ".lfm") names.push_back(n.substr(6, n.size() - 10));
    f32 turn = 100, tilt = 12; sscanf(plat::option("turn").c_str(), "%f,%f", &turn, &tilt); u32 cols = (u32)num("cols", names.size() > 24 ? 8.f : names.size() > 12 ? 6.f : names.size() > 6 ? 4.f : 3.f), rows = std::max(1u, cols * 9 / 16 + (cols * 9 % 16 > 7)), page = (u32)num("page", 0), first = page * cols * rows;
    V3 at{num("x", 20), 0, num("z", -315)}; at.y = land::height(at.x, at.z) + num("up", 90); V3 look{0, 0, -1}; if (names.empty()) { LOG("sheet: no model begins with %s", want.c_str()); return; }
    Quat q = axisAngle({1, 0, 0}, tilt * PI / 180) * axisAngle({0, 1, 0}, turn * PI / 180); cam.cut = false;
    if (one) {
        auto& m = res::get(res::model(want)); V3 aim = (m.box.lo + m.box.hi) * .5f; f32 r = len(m.box.hi - m.box.lo) * .5f; auto a = plat::option("aim"); if (!a.empty()) { if (auto* p = m.point(a)) aim = p->at.p; else sscanf(a.c_str(), "%f,%f,%f", &aim.x, &aim.y, &aim.z); }
        cam.fovY = num("fov", 34) * PI / 180; f32 d = num("near", r / std::sin(cam.fovY * .5f) * .95f); cam.near_ = std::min(.05f, d * .2f); draw::add(res::model(want), {at + look * d - rot(q, aim), q}, {1, 1, 1}); draw::add(res::model("box"), {at + look * (d + r * 2.2f), {}}, {r * 14, r * 14, .1f * r}); cam.at = {at, {}}; draw::camera(cam);
        LOG("sheet: %s: %.3f x %.3f x %.3f m, %zu levels, %zu parts, %zu pieces, %zu points", want.c_str(), m.box.hi.x - m.box.lo.x, m.box.hi.y - m.box.lo.y, m.box.hi.z - m.box.lo.z, m.lods.size(), m.parts.size(), m.pieces.size(), m.points.size()); return;
    }
    cam.fovY = 30 * PI / 180; f32 cell = 1, h = f32(rows) * cell, d = h * .5f / std::tan(cam.fovY * .5f) * 1.02f; draw::add(res::model("box"), {at + look * (d + .75f), {}}, {40, 40, .1f});
    for (u32 i = 0; i < cols * rows && first + i < names.size(); i++) {
        auto id = res::model(names[first + i]); auto& m = res::get(id); V3 mid = (m.box.lo + m.box.hi) * .5f; f32 r = std::max(1e-3f, len(m.box.hi - m.box.lo) * .5f), s = .56f * cell / r; V3 p = at + look * d + V3{(f32(i % cols) - f32(cols - 1) * .5f) * cell, (f32(rows - 1) * .5f - f32(i / cols)) * cell, 0};
        draw::add(id, {p - rot(q, mid * s), q}, {s, s, s}); LOG("sheet: row %u place %u  %-24s %.2f x %.2f x %.2f m  %zu levels %zu pieces", i / cols + 1, i % cols + 1, names[first + i].c_str(), m.box.hi.x - m.box.lo.x, m.box.hi.y - m.box.lo.y, m.box.hi.z - m.box.lo.z, m.lods.size(), m.pieces.size());
    }
    LOG("sheet: %zu models, page %u of %zu", names.size(), page, (names.size() + cols * rows - 1) / (cols * rows)); cam.at = {at, {}}; draw::camera(cam);
}
}
