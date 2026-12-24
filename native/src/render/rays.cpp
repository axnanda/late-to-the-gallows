// The switch "Ray tracing". Two ways to the same pictures, chosen by asking the machine:
//   software: one ray per pixel of half size through the depth picture, the box model of the world and the sky (shaders/rays_gi.cs.hlsl, ambient.hlsli traceWorld);
//   hardware: the same from real triangles (shaders/rays_hw.cs.hlsl, rhi/accel.cpp), and besides mirrors and the sun's shadows.
// Whatever fails here is said in the log, and the next simpler way goes on: hardware, software, light grid. docs/rays.md
#include "rays.h"
#include "../../shaders/frame_cb.h"
#include "../core/log.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../platform/platform.h"
#include "../rhi/accel.h"
#include "scene.h"
#include <cstring>
namespace {
using namespace gpu;
Pso pGi, pCalm, pBlur; Tex raw, sum[2], many[2], calm, mirRaw, mir[2], mirMany[2], sunMade; U2 madeFor; u32 now; bool asked, fine, was, madeHard, soft /* tests: rays=2 */;
// ---- the hardware way
enum Hard : u8 { Unknown, No, Yes } hard = Unknown; accel::Shader hw; u32 failures;
constexpr f32 REACH = 90; constexpr u32 SIDE = 128, MOST_THINGS = 3000, MOST_TRUNKS = 900, POOL_MB = 160;   // metres; squares of the ground, a metre each
struct Shape { u32 id = accel::NOTHING, geo = 0, geos = 0, room = 0, mark = 0, wait = 0; }; std::vector<Shape> shapes; std::vector<U2> geoRows; std::vector<scene::RayThing> things; std::vector<accel::Stand> stands, trunks; std::vector<U2> rows; std::vector<forest::Tree> got;
u32 ground = accel::NOTHING, cylinder = accel::NOTHING, somebody = accel::NOTHING, turn, trunkWait; Buf groundPoints, groundCorners; std::vector<V3> groundNew; u32 groundRow = NONE; V3 groundAt{1e9f, 0, 0}, groundWant, trunksAt{1e9f, 0, 0}; Tmp rowTmp, geoTmp; bool worldThere;

bool made(U2 f, bool hardly) {                                        // targets only while the switch is on: 41 bytes per four pixels, 60 MB at 1800 lines; with hardware 75 MB more
    if (raw && madeFor.x == f.x && madeFor.y == f.y && madeHard == hardly) return true; for (Tex* t : {&raw, &sum[0], &sum[1], &many[0], &many[1], &calm, &mirRaw, &mir[0], &mir[1], &mirMany[0], &mirMany[1], &sunMade}) if (*t) { drop(*t); *t = {}; } madeFor = f; madeHard = hardly; u32 w = (f.x + 1) / 2, h = (f.y + 1) / 2;
    auto t = [&](Fmt m, const char* n) { return make(TexDesc{w, h, 1, 1, m, Write, {}, n}); }; raw = t(Fmt::RGBA16f, "rays raw"); calm = t(Fmt::RGBA16f, "rays calm"); for (int i = 0; i < 2; i++) { sum[i] = t(Fmt::RGBA16f, "rays sum"); many[i] = t(Fmt::R8, "rays many"); }
    if (hardly) { mirRaw = t(Fmt::RGBA16f, "ray mirrors raw"); for (int i = 0; i < 2; i++) { mir[i] = t(Fmt::RGBA16f, "ray mirrors"); mirMany[i] = t(Fmt::R8, "ray mirrors many"); } sunMade = make(TexDesc{f.x, f.y, 1, 1, Fmt::R8, Write, {}, "ray sun"}); } return raw && calm && sum[0] && sum[1] && many[0] && many[1];
}
void giveUpHard(const char* why) { WARN("ray tracing: %s; from now on in software", why); hard = No; worldThere = false; accel::stop(); shapes.clear(); geoRows.clear(); trunks.clear(); ground = cylinder = somebody = accel::NOTHING; groundAt = trunksAt = {1e9f, 0, 0}; groundRow = NONE; }
u32 stepOf(const res::Model& m) { u32 k = 0; for (u32 i = 1; i < m.lods.size(); i++) if (m.lods[i].error <= .012f) k = i; return k; }   // 12 mm off: at 45 mm the slits between the boards of a barn were closed
u32 markOf(const res::Model& m) { u32 h = 7; for (auto& p : m.parts) h = h * 31 + p.firstIndex * 7 + p.indexCount; return h; }
// The shape of a model, made when it is first seen; made models (broken walls, planks) change their triangles: then it is made anew
bool shapeOf(Cmd& c, u32 id, bool refresh) {
    if (id >= shapes.size()) shapes.resize(std::max<size_t>(id + 256, shapes.size() * 2)); auto& s = shapes[id]; auto& m = res::get(id); u32 mark = markOf(m); if (s.id != accel::NOTHING && s.mark == mark && !refresh) return true; if (s.id == accel::NOTHING && s.wait && s.mark == mark) { s.wait--; return false; }
    if (m.lods.empty() || !m.vertexCount) return false; auto& l = m.lods[stepOf(m)]; static std::vector<accel::Geo> g; static std::vector<U2> r; g.clear(); r.clear(); u64 vb = address(res::vertices()), ib = address(res::indices()); u32 all = u32(desc(res::vertices()).size / 28); Tmp turns{}; u32 turnsN = 0;
    for (u32 i = l.firstPart; i < l.firstPart + l.partCount && i < m.parts.size(); i++) { auto& p = m.parts[i]; u32 fl = scene::flagsOf(p.material); if (!p.indexCount || fl & (res::MatGlass | res::MatCut | res::MatLeaf | res::MatHair)) continue; u64 t = 0;
        if (i < m.pieceOf.size() && m.pieceOf[i] < m.pieces.size()) { const res::Piece* of = &m.pieces[m.pieceOf[i]]; if (of) { if (!turns.p) turns = tmp(u64(l.partCount) * 48, 16); M34 w = toM34(of->rest); memcpy(turns.as<u8>() + turnsN * 48, &w, 48); t = turns.va + turnsN * 48; turnsN++; } }
        g.push_back({vb, 28, all, ib + u64(p.firstIndex) * 4, p.indexCount / 3 * 3, t}); r.push_back({p.firstIndex, p.material}); }
    if (g.empty() || g.size() > 512) { s.mark = mark; s.wait = 4000; return false; }
    if (s.id != accel::NOTHING) { if (r.size() <= s.room && accel::again(c, s.id, g)) { s.mark = mark; s.geos = (u32)r.size(); std::copy(r.begin(), r.end(), geoRows.begin() + s.geo); return true; } if (s.mark == mark) return true; accel::drop(s.id); s.id = accel::NOTHING; }
    s.id = accel::shape(c, g, m.name.c_str()); s.mark = mark; if (s.id == accel::NOTHING) { s.wait = 20; return false; } if (r.size() > s.room) { s.geo = (u32)geoRows.size(); s.room = (u32)r.size(); geoRows.resize(geoRows.size() + r.size()); } s.geos = (u32)r.size(); std::copy(r.begin(), r.end(), geoRows.begin() + s.geo); return true;
}
void put(accel::Stand& o, V3 p, V3 size) { f32 m[12] = {size.x, 0, 0, p.x, 0, size.y, 0, p.y, 0, 0, size.z, p.z}; memcpy(o.m, m, 48); }
void groundRows(Cmd& c, V3 eye) {                                       // heights of 16 rows a picture, then the shape: 9 pictures for 128 x 128 m
    constexpr u32 N = SIDE + 1; if (!groundCorners) { std::vector<u32> ix; ix.reserve(SIDE * SIDE * 6); for (u32 z = 0; z < SIDE; z++) for (u32 x = 0; x < SIDE; x++) { u32 a = z * N + x; for (u32 k : {a, a + 1, a + N, a + 1, a + N + 1, a + N}) ix.push_back(k); } groundCorners = makeFilled({(const u8*)ix.data(), ix.size() * 4}, "rays ground corners"); groundPoints = make(BufDesc{N * N * 12, Write, "rays ground points"}); groundNew.resize(N * N); return; }
    if (groundRow == NONE) { if (dist2(flat(eye), flat(groundAt)) < 14 * 14) return; groundWant = {std::floor(eye.x) - SIDE / 2, 0, std::floor(eye.z) - SIDE / 2}; groundRow = 0; }
    for (u32 k = 0; k < 16 && groundRow < N; k++, groundRow++) for (u32 x = 0; x < N; x++) { f32 px = groundWant.x + f32(x), pz = groundWant.z + f32(groundRow); groundNew[groundRow * N + x] = {px, land::height(px, pz) - .03f, pz}; }
    if (groundRow < N) return; Tmp t = tmp(u64(N) * N * 12, 16); memcpy(t.p, groundNew.data(), size_t(N) * N * 12); c.copyTmp(groundPoints, 0, t, u64(N) * N * 12); c.read({groundPoints, groundCorners}); accel::Geo g{address(groundPoints), 12, N * N, address(groundCorners), SIDE * SIDE * 6}; if (ground == accel::NOTHING) ground = accel::shape(c, {&g, 1}, "the ground"); else if (!accel::again(c, ground, {&g, 1})) return; groundRow = NONE; groundAt = eye;
}
}
namespace render {
const char* raysAre() {
    if (hard == Yes) return "This machine has rays of its own: light from around, corners, mirrors and the sun's shadows from the real shapes of things."; if (hard == Unknown && accel::can()) return "This machine says it has rays of its own. If they do not work, they run in software.";
    return "This machine has no rays of its own for us. They run in software: light from around and corners through a model of the world in boxes.";
}
}
namespace rays {
void start() { pGi = pso("rays_gi.cs"); pCalm = pso("rays_calm.cs"); pBlur = pso("rays_blur.cs"); auto& k = caps(); bool may = accel::can() && plat::option("rayhw", "1") != "0"; if (!may) hard = No; LOG("ray tracing: the machine says tier %u.%u, shader model %x: %s", k.rayTier / 10, k.rayTier % 10, k.shaderModel, may ? "rays in hardware will be tried when the option is switched on" : "rays run in software"); }
bool on() {
    static const bool live = plat::option("live") != ""; bool want = render::options().rays != 0; if (live) if (auto o = plat::option("rays"); !o.empty()) want = o != "0"; if (!want) { if (was) { if (hard == Yes) { accel::stop(); shapes.clear(); geoRows.clear(); trunks.clear(); ground = cylinder = somebody = accel::NOTHING; groundAt = trunksAt = {1e9f, 0, 0}; groundRow = NONE; worldThere = false; hard = Unknown; } } was = false; return false; }   // tools/live.sh: rays=0, 1 or 2 (software) in a line of places
    if (!asked) { asked = fine = true; for (auto* n : refused()) if (!strncmp(n, "rays_", 5)) { fine = false; WARN("ray tracing stays off: %s was not taken", n); } }   // the light of before is always there
    if (fine && hard == Unknown) { if (!hw) hw = accel::shader(plat::option("rayhw") == "broken" /* tests: as if the machine did not take it */ ? "rays_none.cs" : "rays_hw.cs"); if (hw && accel::start(POOL_MB)) { hard = Yes; failures = 0; LOG("ray tracing: the machine's own rays, %u MB for shapes", POOL_MB); } else { hard = No; WARN("ray tracing: the machine's own rays cannot be used; they run in software"); } }
    if (fine && !was) LOG("ray tracing is on (%s)", hard == Yes ? "hardware" : "software"); was = fine; return fine;
}
bool hardware() { return !soft && was && hard == Yes && worldThere; }
Tex shown() { return was ? calm : Tex{}; } Tex mirrors() { return hardware() ? mir[now] : Tex{}; }
void gather(Cmd& c, const View& v) {
    worldThere = false; if (soft || !was || hard != Yes) return; GPU_PASS(c, "rays gather"); accel::newPicture(); c.read({res::vertices(), res::indices()}); stands.clear(); rows.clear(); turn++;
    groundRows(c, v.eye); if (cylinder == accel::NOTHING) { u32 k = res::model("cylinder"); if (shapeOf(c, k, false)) cylinder = shapes[k].id; } if (somebody == accel::NOTHING) { u32 k = res::model("capsule"); if (shapeOf(c, k, false)) somebody = shapes[k].id; }
    scene::rayThings(v.eye, REACH, things); std::sort(things.begin(), things.end(), [](auto& a, auto& b) { return a.far_ - a.r * 4 < b.far_ - b.r * 4; }); u32 fresh = things.empty() ? 0 : turn / 4 % (u32)things.size();   // every fourth picture the shape of one thing near by is made again: walls that lost boards keep their number of corners
    for (u32 i = 0; i < things.size() && stands.size() < MOST_THINGS; i++) { auto& t = things[i]; if (t.r < t.far_ * .006f) continue; accel::Stand o; o.number = (u32)rows.size(); o.mask = 1;
        if (t.walks) { if (somebody == accel::NOTHING) continue; put(o, {t.at.r[0].w, t.at.r[1].w + .88f, t.at.r[2].w}, {.42f, .88f, .42f}); o.shape = somebody; rows.push_back({0, 3}); stands.push_back(o); continue; }
        if (!shapeOf(c, t.model, i == fresh && turn % 4 == 0)) continue; memcpy(o.m, &t.at, 48); o.shape = shapes[t.model].id; rows.push_back({shapes[t.model].geo, 0}); stands.push_back(o); }
    if (cylinder != accel::NOTHING) { if (dist2(trunksAt, v.eye) > 8 * 8 || trunkWait-- == 0) { trunkWait = 90; trunksAt = v.eye; got.clear(); trunks.clear(); forest::near(v.eye, 60, got); for (auto& t : got) if (t.standing && trunks.size() < MOST_TRUNKS) { accel::Stand o; o.shape = cylinder; o.mask = 2; f32 h = t.height * .55f; put(o, t.p + V3{0, h * .5f - .2f, 0}, {t.radius * 1.15f, h, t.radius * 1.15f}); /* thinner than the trunk, which tapers: what is drawn must not lie inside of it */ trunks.push_back(o); } }
        for (auto& t : trunks) { if (stands.size() >= accel::MOST - 2) break; accel::Stand o = t; o.number = (u32)rows.size(); rows.push_back({shapes[res::model("cylinder")].geo, 1}); stands.push_back(o); } }
    if (ground != accel::NOTHING) { accel::Stand o; put(o, {}, {1, 1, 1}); o.number = (u32)rows.size(); o.shape = ground; o.mask = 4; o.oneSided = true; rows.push_back({0, 2}); stands.push_back(o); }
    if (stands.empty()) return; rowTmp = tmp<U2>(std::span<const U2>(rows)); geoTmp = tmp<U2>(std::span<const U2>(geoRows)); if (!accel::world(c, stands)) { if (++failures > 30) giveUpHard("the world could not be sorted for rays"); return; } failures = 0; worldThere = true;
    static u32 told; if (turn == 120 || (turn > 120 && told < 3 && turn % 3600 == 0)) { told++; u32 n = 0; for (auto& s : shapes) n += s.id != accel::NOTHING; LOG("ray tracing: %zu things stand in it (%zu trunks), %u shapes, %.1f MB", stands.size(), trunks.size(), n, accel::used() / 1048576.); }
}
struct Hw { V2 n; u32 mode, metres, normal, misc, dst, mask, things, thingsAt, geos, geosAt; };
static void ask(Cmd& c, const View& v, const In& in, u32 mode, Tex to, Tex mask, U2 size) { Hw k{{f32(size.x), f32(size.y)}, mode, srv(in.metres), srv(in.normal), srv(in.misc), uav(to), mask ? srv(mask) : 0, rowTmp.srv, rowTmp.at, geoTmp.srv, geoTmp.at}; c.write({to}); accel::run(c, hw, &k, sizeof k / 4, v.cb, (size.x + 7) / 8, (size.y + 7) / 8); }
Tex sun(Cmd& c, const View& v, const In& in, Tex mask) { if (!hardware() || !made(in.full, true) || !sunMade) return {}; GPU_PASS(c, "rays to the sun"); c.read({in.metres, in.normal, in.misc, mask}); ask(c, v, in, 2, sunMade, mask, v.size); c.read({sunMade}); return sunMade; }
struct Calm { u32 raw, metres, normal, motion, old, oldMany, dst, many; V2 n; u32 most; f32 spread; u32 mirror; };
Tex around(Cmd& c, const View& v, const In& in) {
    static V3 eyeWas; static u32 since; since = dist(v.eye, eyeWas) > 6 ? 0 : since + 1; eyeWas = v.eye; u32 most = std::clamp(since / 2, 6u, 40u);   // the first pictures at a place know little yet: while it is new only the younger half of them counts, or their light stays for seconds
    bool h = hardware(); if (!made(in.full, hard == Yes)) { fine = was = false; WARN("ray tracing stays off: no room for its pictures"); return {}; } GPU_PASS(c, "rays"); U2 half{(v.size.x + 1) / 2, (v.size.y + 1) / 2}; V2 n{f32(half.x), f32(half.y)}; u32 a = now ^= 1, b = a ^ 1; c.read({in.metres, in.normal, in.misc, in.motion});
    { GPU_PASS(c, "rays sent"); if (h) ask(c, v, in, 0, raw, {}, half); else { c.write({raw}); c.use(pGi); struct { V2 n; u32 metres, normal, dst; } k{n, srv(in.metres), srv(in.normal), uav(raw)}; c.push(k); c.dispatchFor(half.x, half.y); } if (h) ask(c, v, in, 1, mirRaw, {}, half); }
    { GPU_PASS(c, "rays calmed"); bool flash = draw::flashed(); c.read({raw, sum[b], many[b]}); c.write({sum[a], many[a]}); if (h) { c.read({mirRaw, mir[b], mirMany[b]}); c.write({mir[a], mirMany[a]}); } c.use(pCalm); c.push(Calm{srv(raw), srv(in.metres), srv(in.normal), srv(in.motion), srv(sum[b]), srv(many[b]), uav(sum[a]), uav(many[a]), n, flash ? 3u : most, 1, 0}); c.dispatchFor(half.x, half.y);
      if (h) { c.push(Calm{srv(mirRaw), srv(in.metres), srv(in.normal), srv(in.motion), srv(mir[b]), srv(mirMany[b]), uav(mir[a]), uav(mirMany[a]), n, flash ? 2u : 8u, .25f, 1}); c.dispatchFor(half.x, half.y); c.read({mir[a]}); }
      c.read({sum[a], many[a]}); c.write({calm}); c.use(pBlur); struct { u32 src, raw, metres, normal, many, dst; V2 n; } q{srv(sum[a]), srv(raw), srv(in.metres), srv(in.normal), srv(many[a]), uav(calm), n}; c.push(q); c.dispatchFor(half.x, half.y); c.read({calm}); }
    return calm;
}
}
