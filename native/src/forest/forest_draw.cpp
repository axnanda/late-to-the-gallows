// The picture of the wood. Plants lie in one buffer (32 bytes each, never sent again), shapes in one other. A picture needs only lists: which plant in which level.
// Lists are made either here on the processor, square by square from near to far (this file, cullHere), or on the chip against the depth of the last picture (forest_cull.cs.hlsl).
#include "wood.h"
#include "forest_small.h"
#include "../render/passes.h"
#include "../render/res.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../../shaders/forest_cb.h"
#include "../../shaders/frame_cb.h"
#include "../platform/platform.h"
#include <algorithm>
#include <cstring>
namespace forest {
using namespace gpu;
constexpr u32 KINDS = 58, LEVELS = 3, BUCKETS = KINDS * LEVELS + 1, PICTURES = KINDS * LEVELS;
struct Kind { f32 H, lo, R, r; u32 low; u32 lod[3][4]; }; static_assert(sizeof(Kind) == 68);
struct FarFile { f32 var[29][4], tile[29][4], shape[29][8]; };
static std::vector<Kind> kinds; static Buf plants, shapes, corners; static Tex own[7]; static ForestCB base{}; static bool made;
static SmallSeen small_; static Pso pSmall, pFern, pWood, pLeaf, pFar, pSunWood, pSunLeaf, pSunFar, pSunBlob;
struct Range { u32 at, n; };
struct Seen { Tmp cb, list, work; u32 groups = 0; bool chip = false; Range r[BUCKETS]; bool on = false; u32 triangles = 0; }; static Seen seen[1 + CASCADES + 2];   // the camera, the sun's four maps, two lamps with a shadow (no more are drawn in a picture)
constexpr u32 ROWS = BUCKETS + PICTURES, VIEWS = 1 + CASCADES + 2; static Buf rows, lists, pattern, rooms; static Pso pCull, pArgs; static u32 roomAll; static Range room[BUCKETS]; static u32 pictureIndex; static i32 chipSays = -1;   // culling on the chip: rows of indirect draws, five views one after the other
static const char* NAMES[7] = {"forest-leaf", "forest-leaf-n", "forest-bark", "forest-bark-n", "forest-far", "forest-far-n", "forest-ground"};
static bool slow() { // our test machines (Linux) draw on a processor: shorter distances, single texels, no leaves cut out in the sun maps
#ifdef _WIN32
    return false;
#else
    static const bool is = plat::option("fullforest") == ""; return is;
#endif
}
void startDraw() {
    const char *wood_ = slow() ? "forest_wood_lite.ps" : "forest_wood.ps", *leaf_ = slow() ? "forest_leaf_lite.ps" : "forest_leaf.ps", *far_ = slow() ? "forest_far_lite.ps" : "forest_far.ps", *little = slow() ? "forest_small_lite.ps" : "forest_small.ps";
    auto g = [](const char* vs, const char* ps, bool two, const char* n) { GfxDesc d; d.vs = vs; d.ps = ps; d.rt[0] = Fmt::RGBA8; d.rt[1] = Fmt::RGB10A2; d.rt[2] = Fmt::RGBA8; d.rt[3] = Fmt::RG16f; d.rt[4] = Fmt::RGBA16f; d.ds = Fmt::D32; d.cull = two ? Cull::None : Cull::Back; d.name = n; return pso(d); };
    auto s = [](const char* vs, const char* ps, const char* n) { GfxDesc d; d.vs = vs; d.ps = ps; d.ds = Fmt::D16; d.cull = Cull::None; d.slopeBias = -1.5f; d.bias = -1; d.clipDepth = false; d.name = n; return pso(d); };
    chipSays = plat::option("cpucull") != "" ? 0 : plat::option("gpucull") != "" ? 1 : -1; if (chipSays > 0) { pCull = pso("forest_cull.cs"); pArgs = pso("forest_args.cs"); }
    pWood = g("forest_mesh.vs", wood_, false, "forest wood"); pLeaf = g("forest_mesh.vs", leaf_, true, "forest leaf"); pFar = g("forest_far.vs", far_, true, "forest far"); pSmall = g("forest_small.vs", little, true, "forest floor"); pFern = g("forest_small.vs", leaf_, true, "forest ferns"); pSunWood = s("forest_sun.vs", nullptr, "forest sun wood"); pSunLeaf = s("forest_sun.vs", "forest_sun.ps", "forest sun leaf"); pSunFar = s("forest_farsun.vs", "forest_farsun.ps", "forest sun far"); pSunBlob = s("forest_farsun.vs", nullptr, "forest sun crowns");
}
static Tex readTex(const char* name) { // the picture itself, if nobody else has it
    auto f = pack::find(std::string("tex/") + name + ".lft"); if (!f || f.bytes.size() < 32) return {}; u32 h[8]; memcpy(h, f.bytes.data(), 32); Tex t = make(TexDesc{h[2], h[3], h[4], h[5], (Fmt)h[1], 0, {}, name}); size_t one = h[7] / std::max(1u, h[4]); for (u32 i = 0; i < h[4]; i++) fill(t, f.bytes.subspan(32 + i * one, one), i); return t;
}
static bool ready() {
    if (made) return true; auto& w = wood(); if (!w.loaded) return false; auto m = pack::find("data/forest-mesh.bin"), f = pack::find("data/forest-far.bin"); if (!m || !f) { static bool said; if (!said) WARN("the wood has no shapes"); said = true; return false; }
    u32 h[4]; memcpy(h, m.bytes.data(), 16); kinds.resize(h[1]); memcpy((void*)kinds.data(), m.bytes.data() + 16, h[1] * sizeof(Kind)); auto v = m.bytes.subspan(16 + h[1] * sizeof(Kind)); shapes = makeFilled(v.subspan(0, h[2] * 20), "forest shapes"); std::vector<u32> ix(h[3] + 18); memcpy(ix.data(), v.data() + h[2] * 20, h[3] * 4); for (u32 i = 0; i < 18; i++) ix[h[3] + i] = i; pictureIndex = h[3]; corners = makeFilled({(const u8*)ix.data(), ix.size() * 4}, "forest corners"); plants = makeFilled({(const u8*)w.plants.data(), w.plants.size() * sizeof(Plant)}, "forest plants"); w.dirty.clear();
    for (u32 i = 0; i < 7; i++) if (!res::texNumber(NAMES[i])) own[i] = readTex(NAMES[i]); auto* q = (const FarFile*)f.bytes.data(); for (u32 i = 0; i < 29; i++) { memcpy(&base.farVar[i], q->var[i], 16); memcpy(&base.farTile[i], q->tile[i], 16); memcpy(&base.farShape[i * 2], q->shape[i], 32); }
    for (u32 i = 0; i < kinds.size() && i < 96; i++) base.kinds[i] = {kinds[i].H, kinds[i].lo, kinds[i].R, kinds[i].r};
    // room for the lists of one view: never more than there are of a kind, near levels hold only what can stand that near
    u32 have[KINDS] = {}; for (auto& p : w.plants) if (((p.b >> 16) & 255) < KINDS) have[(p.b >> 16) & 255]++; static const u32 MOST[LEVELS] = {1500, 4000, 9000}; roomAll = 0; for (u32 b = 0; b < BUCKETS; b++) { u32 n = b == PICTURES ? w.trees : std::min(have[b % KINDS], MOST[b / KINDS]); room[b] = {roomAll, n}; roomAll += n; }
    std::vector<DrawArg> d(ROWS * VIEWS); for (u32 v_ = 0; v_ < VIEWS; v_++) for (u32 r = 0; r < ROWS; r++) { u32 b = r < BUCKETS ? r : r - BUCKETS, L = b / KINDS; auto& a = d[v_ * ROWS + r]; a = {(v_ * roomAll + room[b].at) | L << 28, v_ == 4 ? 6u : 18u, 0, pictureIndex, 0, 0}; if (b < PICTURES) { auto* q = kinds[b % KINDS].lod[L]; bool leaf = r >= BUCKETS; a.indices = q[leaf ? 3 : 1]; a.firstIndex = q[leaf ? 2 : 0]; } }
    pattern = makeFilled({(const u8*)d.data(), d.size() * sizeof(DrawArg)}, "forest rows, empty"); rooms = makeFilled({(const u8*)room, sizeof room}, "forest rooms"); rows = make(BufDesc{d.size() * sizeof(DrawArg), Write | Args, "forest rows"}); lists = make(BufDesc{u64(roomAll) * VIEWS * 4, Write, "forest lists"}); made = true; return true;
}
static u32 number(u32 i) { return own[i] ? srv(own[i]) : res::texNumber(NAMES[i]); }
static void refresh() { // plants that fell or were set on the ground again
    auto& w = wood(); if (w.dirty.empty()) return; if (w.dirty[0] == NONE) fill(plants, {(const u8*)w.plants.data(), w.plants.size() * sizeof(Plant)}); else for (u32 id : w.dirty) fill(plants, {(const u8*)&w.plants[id], sizeof(Plant)}, id * sizeof(Plant)); w.dirty.clear();
}
// ---- which plant in which level. `reach`: metres at which a level ends for this plant
struct Want { V3 eye; f32 d0, d1, d2, scale; const Frustum* f; bool sun; u32 least; bool picturesOnly; f32 minSize; f32 reach = 0; V3 from{}; bool crowns = false /* two triangles for a tree */; };
namespace { struct Pick { u32 bucket, entry; }; }
static void choose(const Plant& p, u32 id, const Want& w, std::vector<Pick>& out) {
    if (((p.c >> 16) & Gone)) return; u32 k = (p.b >> 16) & 255; auto& K = kinds[k]; f32 H = K.H * p.s, R = std::max(K.R * p.s, H * .3f); Sphere ball{p.p + V3{0, H * .5f, 0}, std::max(R, H * .5f) * 1.15f}; if (!w.f->sees(ball)) return;
    f32 d = dist(ball.p, w.eye) * w.scale, a, b, c; bool low = k >= 29; if (low) { c = k >= 46 ? (K.R > 4 ? 130.f : 80.f) : std::min(120.f, 40 + 18 * H); a = c * .17f; b = c * .5f; } else { f32 z = clampf(H / 18, .45f, 1.35f); a = w.d0 * z; b = w.d1 * z; c = w.d2 * z; }
    if (w.minSize > 0 && ball.r < w.minSize) return; if (w.reach > 0 && dist(ball.p, w.from) > w.reach + ball.r) return;
    if (w.picturesOnly) { if (!low) out.push_back({PICTURES, id}); return; }
    f32 ends[3] = {a, b, c}; u32 l = 0; while (l < 3 && d > ends[l]) l++; if (l == 3) { if (!low) out.push_back({PICTURES, id}); return; }
    f32 from = ends[l] * .86f; u32 L = std::max(l, w.least), next = std::max(l + 1, w.least); if (d > from && L != next && !(k >= 46 && next < 3)) { u32 f = std::clamp((u32)((d - from) / (ends[l] - from) * 62 + 1), 1u, 62u); out.push_back({L * KINDS + k, id | f << 18}); if (next < 3) out.push_back({next * KINDS + k, id | f << 18 | 1u << 24}); else if (!low) out.push_back({PICTURES, id | f << 18 | 1u << 24}); } else out.push_back({L * KINDS + k, id});
}
static void workFor(Seen& s, const Want& w) { // the chip gets groups of up to 64 plants, near squares first
    auto& W_ = wood(); struct C { f32 d; u32 cell; }; static std::vector<C> cells; static std::vector<U2> work; cells.clear(); work.clear(); for (u32 i = 0; i < W_.cells.size(); i++) { auto& c = W_.cells[i]; if (!(c.trees + c.low) || !w.f->sees({c.mid, c.r}) || (w.reach > 0 && dist(c.mid, w.from) > w.reach + c.r)) continue; cells.push_back({dist(c.mid, w.eye), i}); } std::sort(cells.begin(), cells.end(), [](auto& a, auto& b) { return a.d < b.d; });
    for (auto& q : cells) { auto& c = W_.cells[q.cell]; for (u32 k = 0; k < c.trees; k += 64) work.push_back({c.first + k, std::min(64u, c.trees - k)}); if ((q.d - c.r) * w.scale < 135 && !w.picturesOnly) for (u32 k = 0; k < c.low; k += 64) work.push_back({c.firstLow + k, std::min(64u, c.low - k)}); } s.groups = std::min<u32>((u32)work.size(), 65000); s.work = tmp(std::span<const U2>(work));
}
static void cullHere(Seen& s, const Want& w) {
    auto& W_ = wood(); struct C { f32 d; u32 cell; }; static std::vector<C> cells; cells.clear(); for (u32 i = 0; i < W_.cells.size(); i++) { auto& c = W_.cells[i]; if (!(c.trees + c.low) || !w.f->sees({c.mid, c.r}) || (w.reach > 0 && dist(c.mid, w.from) > w.reach + c.r)) continue; cells.push_back({dist(c.mid, w.eye), i}); } std::sort(cells.begin(), cells.end(), [](auto& a, auto& b) { return a.d < b.d; });
    static std::vector<Pick> parts[64]; u32 n = std::min<u32>(64, ((u32)cells.size() + 15) / 16); jobs::each(n, 1, [&](u32 from, u32 to) { for (u32 q = from; q < to; q++) { auto& o = parts[q]; o.clear(); u32 per = ((u32)cells.size() + n - 1) / std::max(1u, n); for (u32 i = q * per; i < std::min<u32>((q + 1) * per, (u32)cells.size()); i++) { auto& c = W_.cells[cells[i].cell]; for (u32 k = c.first; k < c.first + c.trees; k++) choose(W_.plants[k], k, w, o); if ((cells[i].d - c.r) * w.scale < 135 && !w.picturesOnly) for (u32 k = c.firstLow; k < c.firstLow + c.low; k++) choose(W_.plants[k], k, w, o); } } });
    u32 count[BUCKETS] = {}, all = 0; for (u32 q = 0; q < n; q++) for (auto& p : parts[q]) count[p.bucket]++; for (u32 b = 0; b < BUCKETS; b++) { s.r[b] = {all, count[b]}; all += count[b]; } s.list = tmp(std::max(1u, all) * 4, 16); u32* l = s.list.as<u32>(); u32 at[BUCKETS]; for (u32 b = 0; b < BUCKETS; b++) at[b] = s.r[b].at; for (u32 q = 0; q < n; q++) for (auto& p : parts[q]) l[at[p.bucket]++] = p.entry; for (auto& r : s.r) r.at += s.list.at / 4;
    s.triangles = s.r[PICTURES].n * (w.crowns ? 2 : 6); for (u32 b = 0; b < PICTURES; b++) { auto* q = kinds[b % KINDS].lod[b / KINDS]; s.triangles += (q[1] + q[3]) / 3 * s.r[b].n; }
}
static f32 msTrees, msFloor; static u32 lampSlice[2] = {NONE, NONE};
static bool part(u32 bit) { static const u32 m = (u32)std::atoi(plat::option("woodparts", "31").c_str()); return m & bit; }   // 1 bark, 2 floor, 4 leaves, 8 far, 16 sun maps: to find what is slow or wrong
static void prepare(Seen& s, const View& v, const ShadowView* sv, u32 number_) {
    const i32 map = sv ? sv->sun : -2;   // 0 near .. 3 far, -1 a lamp
    ForestCB c = base; auto& K = render::constants(); c.vp = sv ? sv->viewProj : v.viewProj; const Frustum& f = sv ? sv->frustum : v.frustum; for (u32 i = 0; i < 6; i++) c.planes[i] = f.p[i];
    f32 zoom = std::tan(v.fovY * .5f) / .5774f * clampf(1224.f / f32(std::max(1u, v.size.y)), .7f, 1.6f); Want w{v.eye, 34, 78, 150, zoom, &f, sv != nullptr, 0, false, 0}; f32 q = render::options().forest == 0 ? .6f : render::options().forest == 1 ? .8f : 1; if (slow()) q *= .4f; w.d0 *= q; w.d1 *= q; w.d2 *= q;
    if (sv) { w.scale = std::max(zoom, .8f); w.least = map < 1 ? 0 : map == 1 ? 1 : 2; w.picturesOnly = map >= 2; w.crowns = map == 3; w.minSize = sv->texel * 1.5f; if (map <= 0) w.d0 *= .35f, w.d1 *= .5f, w.d2 *= .42f; if (map == 1) w.d1 *= .28f, w.d2 *= .33f;   /* a far picture turned to the sun has texels of 10 cm: as fine as map 2 and half as fine as map 1, for 6 triangles instead of 150 to 1,400 */ if (map < 0) { w.least = 1; w.reach = sv->reach; w.from = sv->from; w.minSize = 0; } }
    f64 t0_ = clk::now(); s.chip = chipSays > 0; if (s.chip) workFor(s, w); else cullHere(s, w); if (!sv) msTrees = f32((clk::now() - t0_) * 1e3); c.bufA = {srv(plants), srv(shapes), s.chip ? srv(lists) : s.list.srv, 0}; c.viewer = v4(v.eye, sv ? 0.f : 1.f); c.chip = {uav(rows), uav(lists), srv(rooms), 0}; c.firstRow = number_ * ROWS; c.firstList = number_ * roomAll; c.least = w.least; c.picturesOnly = w.picturesOnly; u32 offset = 0; if (!sv) { t0_ = clk::now(); static const f32 MUCH[] = {.45f, .75f, 1}; scatter(small_, v, slow() ? .4f : MUCH[std::clamp(render::options().forest, 0, 2)], zoom); if (small_.count) { c.bufA.w = small_.items.srv; offset = small_.items.at; } msFloor = f32((clk::now() - t0_) * 1e3); } c.texA = {number(0), number(1), number(2), number(3)}; c.texB = {number(4), number(5), number(6), 0}; auto& W_ = wood(); u32 n = 0; for (auto& r : W_.rubs) if (n < 16 && dist2(r.p, v.eye) < 1600) { f32 t = (f32)(W.time - r.at); c.rubs[n] = v4(r.p, std::max(.3f, r.r)); c.rubV[n] = v4(norm(r.dir, {0, 0, 0}), r.strength * std::exp(-t * 2.4f)); n++; } c.mode = {!sv ? 0u : map == 3 ? 3u : map || slow() ? 2u : 1u, n, offset, (u32)W_.plants.size()};
    c.toEye = v4(sv ? norm(W.sunDir) : V3{}, 0); if (sv && W.moonLux > W.sunLux) c.toEye = v4(K.sun.xyz(), 0); c.lod = {w.d0, w.d1, w.d2, zoom}; f32 dt = clampf(K.eye.w - K.prevEye.w, 0, .1f); c.before = {K.eye.w - dt, K.wind.z - std::sqrt(K.wind.x * K.wind.x + K.wind.y * K.wind.y) * 1.25f * dt, w.minSize, 0}; s.cb = tmp(c); s.on = true;
}
void cull(Cmd& c, const View& v, const ShadowView* sv, u32 n) {
    for (auto& s : seen) s.on = false; static const bool shown = plat::option("nowood") == ""; if (!shown) return; f64 t0 = clk::now(); if (!ready()) return; static u32 first; first++; if (first == 1) LOG("wood: made ready in %.2f s", clk::now() - t0); refresh(); prepare(seen[0], v, nullptr, 0); lampSlice[0] = lampSlice[1] = NONE; u32 lamps = 0; if (render::options().shadows > 0) for (u32 i = 0; i < n; i++) if (sv[i].sun >= 0) prepare(seen[1 + sv[i].sun], v, &sv[i], 1 + sv[i].sun); else if (lamps < 2 && sv[i].reach > 0) { lampSlice[lamps] = sv[i].slice; prepare(seen[1 + CASCADES + lamps], v, &sv[i], 1 + CASCADES + lamps); lamps++; }
    if (first == 1) LOG("wood: lists of picture %u after %.3f s (camera %.1f ms, floor %.1f ms); pictures %u | %u %u %u %u, floor %u", first, clk::now() - t0, msTrees, msFloor, seen[0].r[PICTURES].n, seen[1].r[PICTURES].n, seen[2].r[PICTURES].n, seen[3].r[PICTURES].n, seen[4].r[PICTURES].n, small_.count);
    if (chipSays <= 0) return; GPU_PASS(c, "forest cull"); struct { u32 rows, pattern, at, count, stride, step, caps; } k{uav(rows), srv(pattern), 0, ROWS * VIEWS, ROWS, 0, srv(rooms)}; c.read({plants, pattern, rooms}); c.write({rows, lists}); c.use(pArgs); c.push(k); c.dispatch((k.count + 63) / 64); c.write({rows}); c.use(pCull);
    for (auto& s : seen) if (s.on && s.groups) { u32 p[2] = {s.work.srv, s.work.at}; c.push(p, 2, 0); c.passVa(s.cb.va); c.dispatch(s.groups); } c.write({rows}); c.use(pArgs); k.step = 1; c.push(k); c.dispatch((k.count + 63) / 64); c.read({lists});
    static u32 told; if (told++ == 20) readBack(c, rows, 0, ROWS * VIEWS * 24, [](void*, std::span<const u8> b) { auto* a = (const DrawArg*)b.data(); for (u32 v_ = 0; v_ < VIEWS; v_++) { u32 n[4] = {}, t = 0; for (u32 r = 0; r < ROWS; r++) { auto& q = a[v_ * ROWS + r]; t += q.indices / 3 * q.instances; if (r < BUCKETS) n[r == PICTURES ? 3 : r / KINDS] += q.instances; } LOG("wood on the chip, view %u: %u near, %u middle, %u lean, %u pictures, %u triangles", v_, n[0], n[1], n[2], n[3], t); } }, nullptr);
}
static void drawAll(Cmd& c, Seen& s, bool leaves) { u32 v = u32(&s - seen); c.drawMany(rows, (v * ROWS + (leaves ? BUCKETS : 0)) * 24, PICTURES, {}, 0); }
static void drawFar(Cmd& c, Seen& s) { if (s.chip) { c.drawMany(rows, (u32(&s - seen) * ROWS + PICTURES) * 24, 1, {}, 0); return; } auto& r = s.r[PICTURES]; if (!r.n) return; u32 p[2] = {r.at | 3u << 28, 0}; c.push(p, 2, 0); c.draw((&s == &seen[4] ? 6 : 18) * r.n); }
static void drawKinds(Cmd& c, Seen& s, bool leaves, u32 level) { if (s.chip) { if (!level) drawAll(c, s, leaves); return; } for (u32 k = 0; k < KINDS; k++) { auto& r = s.r[level * KINDS + k]; auto* l = kinds[k].lod[level]; u32 first = l[leaves ? 2 : 0], count = l[leaves ? 3 : 1]; if (!r.n || !count) continue; u32 p[2] = {r.at | level << 28, 0}; c.push(p, 2, 0); c.drawIndexed(count, r.n, first); } }
void gbuffer(Cmd& c, const View&) {
    auto& s = seen[0]; if (!s.on) return; u32 trees = s.triangles; c.read({plants, shapes}); c.use(pWood); c.passVa(s.cb.va); c.index(corners);
    if (part(1)) { GPU_PASS(c, "bark"); c.use(pWood); c.passVa(s.cb.va); for (u32 l = 0; l < LEVELS; l++) drawKinds(c, s, false, l); }
    if (small_.count && part(2)) { GPU_PASS(c, "floor"); for (u32 cut = 0; cut < 2; cut++) { c.use(cut ? pFern : pSmall); for (u32 k = 0; k < SMALL; k++) for (u32 l = 0; l < 2; l++) { auto& r = small_.r[k * 2 + l]; auto* q = kinds[k + 58].lod[l]; if (!r.n || !q[cut ? 3 : 1]) continue; u32 p[2] = {r.at | (k >= 9 ? 1u : 0u) << 28, 0}; c.push(p, 2, 0); c.drawIndexed(q[cut ? 3 : 1], r.n, q[cut ? 2 : 0]); trees += q[cut ? 3 : 1] / 3 * r.n; } } }
    if (part(4)) { GPU_PASS(c, "leaves"); c.use(pLeaf); for (u32 l = 0; l < LEVELS; l++) drawKinds(c, s, true, l); }
    if (part(8)) { GPU_PASS(c, "far trees"); c.use(pFar); drawFar(c, s); }
    static u32 told, most[CASCADES]; for (u32 i = 0; i < CASCADES; i++) if (seen[1 + i].on) most[i] = std::max(most[i], seen[1 + i].triangles); if (told++ == 17) { u32 n[4] = {}; for (u32 b = 0; b < PICTURES; b++) n[b / KINDS] += s.r[b].n; LOG("wood in view: %u near, %u middle, %u lean, %u pictures, %u small things, %u triangles; sun maps, most in a picture: %u %u %u %u; processor: trees %.2f ms, floor %.2f ms", n[0], n[1], n[2], s.r[PICTURES].n, small_.count, trees, most[0], most[1], most[2], most[3], msTrees, msFloor); }
}
void shadow(Cmd& c, const View&, const ShadowView& sv) {
    static const u32 maps = (u32)std::atoi(plat::option("woodsun", slow() ? "0" : "31").c_str()) /* which maps, 16 = lamps: a processor that draws takes minutes for them */; u32 k = sv.sun >= 0 ? sv.sun : sv.slice == lampSlice[0] ? CASCADES : sv.slice == lampSlice[1] ? CASCADES + 1 : NONE; if (k == NONE) return;
    auto& s = seen[1 + k]; bool cut = sv.sun <= 0; if (!s.on || !part(16) || !(maps >> std::min(k, 4u) & 1)) return; c.read({plants, shapes}); c.use(pSunWood); c.passVa(s.cb.va); c.index(corners); for (u32 l = 0; l < LEVELS; l++) drawKinds(c, s, false, l);
    if (cut && !slow()) c.use(pSunLeaf); for (u32 l = 0; l < LEVELS; l++) drawKinds(c, s, true, l); if ((slow() && sv.sun < 3) || sv.sun < 0) return; c.use(sv.sun < 3 ? pSunFar : pSunBlob); drawFar(c, s);   /* pictures in the sun maps: 60 million texels to test, nothing for a processor */
}
}
