#include "body.h"
namespace wild {
static const char* const NAMES[] = {"wild/deer", "wild/crow", "wild/owl", "wild/hen", "", "", "", "", ""}; static const char* const FLIES[] = {"", "wild/crow_fly", "wild/owl_fly", "", "", "", "", "", ""}; static std::vector<Pose> bones; static std::vector<M34> skin;
static Quat euler(f32 x, f32 y = 0, f32 z = 0) { return axisAngle({1, 0, 0}, x) * axisAngle({0, 1, 0}, y) * axisAngle({0, 0, 1}, z); }
// Every bone turns about its own joint; parents come first in the file.
static void chain(const res::Model& m, std::span<const Quat> turn, V3 rootUp, std::vector<Pose>& out) { out.resize(m.bones.size()); for (size_t i = 0; i < m.bones.size(); i++) { auto& b = m.bones[i]; Pose own{b.rest.p, b.rest.q * (i < turn.size() ? turn[i] : Quat{})}; if (b.parent < 0) { own.p += rootUp; out[i] = own; } else out[i] = out[(size_t)b.parent] * own; } }
// Walking: four beats; running: bounds, both hind legs under, both front legs out, a long float. Feeding: the neck goes down in three joints.
void deerPose(const res::Model& m, const Gait& s, std::vector<Pose>& out) {
    static std::vector<Quat> q; q.assign(m.bones.size(), Quat{}); auto set = [&](const char* n, f32 x, f32 y = 0, f32 z = 0) { if (i32 i = m.bone(n); i >= 0) q[(size_t)i] = euler(x, y, z); };
    f32 run = clampf((s.v - 2.2f) / 3.5f), walk = clampf(s.v / .5f) * (1 - run), p = s.phase, breath = std::sin(s.t * 2.1f) * .006f; auto step = [&](f32 o) { return std::sin((p + o) * TAU); }; auto lift = [&](f32 o) { return std::max(0.f, std::cos((p + o) * TAU)); };
    struct Side { const char *f, *g, *h, *b, *c, *d, *e; f32 fore, hind, late; }; static const Side SIDES[] = {{"fL", "gL", "hL", "bL", "cL", "dL", "eL", 0, .75f, 0}, {"fR", "gR", "hR", "bR", "cR", "dR", "eR", .5f, .25f, .06f}};
    for (auto& k : SIDES) { f32 f = k.fore, h = k.hind, e = k.late; set(k.f, walk * step(f) * .34f + run * (step(e) * .95f + .15f)); set(k.g, -walk * lift(f) * .7f - run * lift(e + .05f) * 1.5f); set(k.h, walk * lift(f) * .5f + run * lift(e) * 1.1f); set(k.b, walk * step(h) * .30f + run * (step(.42f + e) * .85f - .1f)); set(k.c, -walk * lift(h) * .35f - run * lift(.42f + e) * .6f); set(k.d, walk * lift(h) * .55f + run * lift(.42f + e)); set(k.e, -walk * lift(h) * .35f - run * lift(.42f + e) * .7f); }
    f32 bound = run * std::max(0.f, std::sin(p * TAU + .6f)) * .42f, g = s.graze, a = s.alarm, chew = g * std::sin(s.t * 7.4f) * .03f, calm = (1 - a) * (1 - g) * (1 - run);
    set("root", run * std::sin(p * TAU + 2.2f) * .17f + g * .03f, 0, walk * step(0) * .02f); set("chest", run * std::sin(p * TAU + 1.2f) * .16f + g * .16f); set("neck", -g * 1.5f - calm * .24f + a * .12f - run * .35f, s.look * .4f); set("neck2", -g * .52f - calm * .16f + a * .08f - run * .25f + walk * step(.1f) * .03f, s.look * .35f); set("head", g * 1.02f + chew + calm * .34f + run * .5f - a * .1f, s.look * .4f); set("tail", -s.flag * 2.5f + (1 - s.flag) * (std::sin(s.t * 3.1f) > .93f ? .5f : 0.f), s.flag * std::sin(s.t * 13) * .35f);
    chain(m, q, {0, bound + walk * std::abs(step(.12f)) * .012f + breath - g * .02f, 0}, out);
}
static void birdPose(const res::Model& m, Beast k, const Gait& s, std::vector<Pose>& out) {
    static std::vector<Quat> q; q.assign(m.bones.size(), Quat{}); auto set = [&](const char* n, f32 x, f32 y = 0, f32 z = 0) { if (i32 i = m.bone(n); i >= 0) q[(size_t)i] = euler(x, y, z); }; f32 up = 0;
    if (s.wing > .4f) { f32 b = std::sin(s.phase * TAU), w = (k == Beast::Owl ? .55f : .75f) * s.wing, tip = std::sin(s.phase * TAU - 1.1f) * .6f; set("wingL", 0, 0, -b * w - .1f); set("wingR", 0, 0, b * w + .1f); set("tipL", 0, 0, -tip); set("tipR", 0, 0, tip); up = -b * .03f; }
    else { f32 nod = s.v > .1f ? std::sin(s.phase * TAU) * .16f : 0; set("root", -s.graze * .75f); set("head", s.graze * -.5f + nod, s.look + (k == Beast::Owl ? 0.f : std::sin(std::floor(s.t * 1.7f) * 12.9f) * .5f)); set("legL", s.v > .1f ? std::sin(s.phase * TAU) * .5f : 0); set("legR", s.v > .1f ? -std::sin(s.phase * TAU) * .5f : 0); }
    chain(m, q, {0, up, 0}, out);
}
void drop(Draw& d) { if (d.obj) ::draw::drop(d.obj); d = {}; }
void draw(Draw& d, Beast k, const Pose& at, f32 size, const Gait& g, bool on) {
    if (!on) { if (d.obj) ::draw::show(d.obj, false); return; } const char* n = g.wing > .4f && FLIES[(int)k][0] ? FLIES[(int)k] : NAMES[(int)k]; if (!n[0]) return; u32 m = res::model(n); if (!m) return;
    if (!d.obj) { d.obj = ::draw::add(m, at, {size, size, size}); d.model = m; ::draw::look(d.obj, {1, 1, 1, 0}, 0, 0, .95f); } else if (d.model != m) { ::draw::model(d.obj, m); d.model = m; }
    ::draw::show(d.obj, true); ::draw::move(d.obj, at, {size, size, size}); auto& M = res::get(m); if (M.bones.empty()) return; if (k == Beast::Deer) deerPose(M, g, bones); else birdPose(M, k, g, bones); skin.resize(bones.size()); for (size_t i = 0; i < bones.size(); i++) { M4 t = toM4(bones[i]); M4 inv; auto& r = M.bones[i].toBone.r; inv.c[0] = {r[0].x, r[1].x, r[2].x, 0}; inv.c[1] = {r[0].y, r[1].y, r[2].y, 0}; inv.c[2] = {r[0].z, r[1].z, r[2].z, 0}; inv.c[3] = {r[0].w, r[1].w, r[2].w, 1}; skin[i] = toM34(t * inv); } ::draw::skin(d.obj, skin);
}
}
