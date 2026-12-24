// Everything that was given to draw::add: kept in rows on the chip, culled and sorted there, drawn with a few indirect draws. How it works: docs/scene.md
#include "scene.h"
#include "rows.h"
#include "../../shaders/frame_cb.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../platform/platform.h"
#include <atomic>
#include <map>
namespace draw {
using namespace rows;
struct Thing {                                                         // what we know about an object here; the chip has a row of 128 bytes
    M34 at, shown; res::ModelId model = 0; u32 flags = 0, life = 0; V3 scale{1, 1, 1}; Pose pose; V3 mid; f32 size = 0; bool alive = false, on = true, fresh = true, settle = false; std::atomic<u8> dirty{0}; u8 bonesNew = 0, bonesHalf = 0;
    u32 boneAt = NONE, boneN = 0; std::vector<M34> bones; std::vector<Pose> pieces; std::vector<u8> placed; u32 tint = 0, look = 0, swap = NONE;
};
static std::vector<Thing> things(MAX_OBJECTS); static std::vector<ObjRow> rowsOf(MAX_OBJECTS); static std::vector<u32> freeThings; static u32 high = 0, alive = 0, stillChanged = 1; static std::vector<u32> changed(MAX_OBJECTS), again; static std::atomic<u32> nChanged{0};
struct Room { std::map<u32, u32> free; u32 take(u32 n) { for (auto it = free.begin(); it != free.end(); ++it) if (it->second >= n) { u32 a = it->first, left = it->second - n; free.erase(it); if (left) free[a + n] = left; return a; } return NONE; } void give(u32 at, u32 n) { if (!n || at == NONE) return; auto it = free.emplace(at, n).first; if (auto nx = std::next(it); nx != free.end() && it->first + it->second == nx->first) { it->second += nx->second; free.erase(nx); } if (it != free.begin()) if (auto pr = std::prev(it); pr->first + pr->second == it->first) { pr->second += it->second; free.erase(it); } } };
static Room boneRoom{{{0, MAX_BONES}}}, listRoom{{{0, MAX_LIST}}}; struct Region { u32 base = NONE, cap = 0, used = 0, parts = 0, firstPart = NONE; bool glass = false; }; static std::vector<Region> regions; static Table<SwapRow> swaps; static std::vector<u32> freeSwaps;
static Camera cam; static Stats st{};
static void touch(u32 i) { if (!things[i].dirty.exchange(1, std::memory_order_acq_rel)) changed[nChanged.fetch_add(1, std::memory_order_relaxed)] = i; }
static Thing* thing(Obj o) { u32 i = (o.id & 0xffff) - 1; return o.id && i < MAX_OBJECTS && things[i].alive && things[i].life == o.id >> 16 ? &things[i] : nullptr; } static u32 numberOf(const Thing* t) { return u32(t - things.data()); }
static void place(u32 model, u32 want) { // room for `want` objects of this model in the lists of every view
    if (model >= partBase.size()) return;                                  // nothing was made ready to draw (tests, the bench): objects are still counted
    if (model >= regions.size()) regions.resize(std::max<size_t>(model + 1, 256)); auto& r = regions[model]; u32 base = partBase[model], n = (u32)res::get(model).parts.size(); if (r.firstPart == base && r.parts == n && r.cap >= want && (!n || parts.v[base].instBase == r.base)) return;
    listRoom.give(r.base, r.cap * r.parts); u32 cap = 4; while (cap < want) cap *= 2; if (!n) n = 1; r.base = listRoom.take(cap * n); if (r.base == NONE) { WARN("the lists of objects are full (model %s)", res::get(model).name.c_str()); r.cap = 0; r.firstPart = NONE; return; } r.cap = cap; r.parts = n; r.firstPart = base; r.glass = false; for (u32 k = 0; k < n; k++) { parts.v[base + k].instBase = r.base + k * cap; if ((parts.v[base + k].kind & 255) == Glass) r.glass = true; parts.touch(base + k); }
}
static u32 pack8(f32 a, f32 b, f32 c, f32 d) { auto q = [](f32 x) { return u32(clampf(x) * 255 + .5f); }; return q(a) | q(b) << 8 | q(c) << 16 | q(d) << 24; }
static void freeBones(Thing& t) { if (t.boneAt != NONE) boneRoom.give(t.boneAt, t.boneN * 2); t.boneAt = NONE; t.boneN = 0; t.bones.clear(); t.pieces.clear(); t.placed.clear(); }
static void setModel(Thing& t, res::ModelId m) {
    if (t.model < regions.size() && t.alive && regions[t.model].used) regions[t.model].used--; auto& mm = res::get(m); if (&mm == &res::get(0)) m = 0; t.model = m; if (m >= regions.size()) regions.resize(m + 256); regions[m].used++; place(m, regions[m].used); freeBones(t); u32 n = !mm.bones.empty() ? (u32)mm.bones.size() : (u32)mm.pieces.size();
    if (n) { t.boneAt = boneRoom.take(n * 2); if (t.boneAt == NONE) WARN("no room for the bones of %s", mm.name.c_str()); else { t.boneN = n; t.bones.assign(n, M34{}); t.bonesNew = 2; t.bonesHalf = 0; if (mm.bones.empty()) { t.pieces.resize(n); t.placed.assign(n, 0); for (u32 i = 0; i < n; i++) t.bones[i] = toM34(mm.pieces[i].rest); } } } t.size = mm.ball.r;
}
Obj add(res::ModelId m, const Pose& at, V3 scale, u32 fl) {
    u32 i; if (!freeThings.empty()) { i = freeThings.back(); freeThings.pop_back(); } else { if (high >= MAX_OBJECTS) { WARN("more than %u objects", MAX_OBJECTS); return {}; } i = high++; }
    auto& t = things[i]; t.life = (t.life + 1) & 0xffff; t.alive = false; t.flags = fl & 0xffff; t.on = true; t.fresh = true; t.settle = false; t.pose = at; t.scale = scale; t.tint = t.look = 0; t.swap = NONE; setModel(t, m); t.alive = true; t.at = t.shown = toM34(at, scale); alive++; if (fl & Still) stillChanged++; touch(i); return {(i + 1) | t.life << 16};
}
void move(Obj o, const Pose& at) { if (auto* t = thing(o)) { t->pose = at; t->at = toM34(at, t->scale); touch(numberOf(t)); } }
void move(Obj o, const Pose& at, V3 s) { if (auto* t = thing(o)) { t->pose = at; t->scale = s; t->at = toM34(at, s); touch(numberOf(t)); } }
void jump(Obj o, const Pose& at) { if (auto* t = thing(o)) { move(o, at); t->fresh = true; if (t->flags & Still) stillChanged++; } }
void drop(Obj o) { if (auto* t = thing(o)) { if (t->flags & Still) stillChanged++; if (regions[t->model].used) regions[t->model].used--; freeBones(*t); if (t->swap != NONE) { freeSwaps.push_back(t->swap); t->swap = NONE; } t->alive = false; alive--; u32 i = numberOf(t); touch(i); freeThings.push_back(i); } }
void show(Obj o, bool on) { if (auto* t = thing(o)) if (t->on != on) { t->on = on; t->fresh = true; if (t->flags & Still) stillChanged++; touch(numberOf(t)); } }
void flags(Obj o, u32 f) { if (auto* t = thing(o)) if (t->flags != (f & 0xffff)) { if ((t->flags | f) & Still) stillChanged++; t->flags = f & 0xffff; touch(numberOf(t)); } }
void model(Obj o, res::ModelId m) { if (auto* t = thing(o)) if (t->model != m) { if (t->flags & Still) stillChanged++; setModel(*t, m); touch(numberOf(t)); } }
void skin(Obj o, std::span<const M34> b) { if (auto* t = thing(o)) if (t->boneN && t->pieces.empty()) { memcpy(t->bones.data(), b.data(), std::min<size_t>(b.size(), t->boneN) * sizeof(M34)); t->bonesNew = 2; touch(numberOf(t)); } }
void piece(Obj o, u32 p, const Pose& at) { if (auto* t = thing(o)) if (p < t->pieces.size()) { t->pieces[p] = at; t->placed[p] = 1; t->bonesNew = 2; touch(numberOf(t)); } }
void look(Obj o, V4 c, f32 wet, f32 mud, f32 heat, f32 burnt) { if (auto* t = thing(o)) { u32 a = pack8(std::sqrt(clampf(c.x)), std::sqrt(clampf(c.y)), std::sqrt(clampf(c.z)), c.w), b = pack8(wet, mud, heat, burnt); if (a != t->tint || b != t->look) { t->tint = a; t->look = b; touch(numberOf(t)); } } }
void swapMaterial(Obj o, u32 part, u32 mat) {
    auto* t = thing(o); if (!t) return; auto& m = res::get(t->model); if (part >= m.parts.size()) return; if (t->swap == NONE) { if (!freeSwaps.empty()) { t->swap = freeSwaps.back(); freeSwaps.pop_back(); } else if (swaps.v.size() < MAX_SWAPS) t->swap = (u32)swaps.v.size(); else { WARN("more than %u objects with changed materials", MAX_SWAPS); return; } swaps.set(t->swap, {{NONE, NONE, NONE, NONE}, {0, 0, 0, 0}}); }
    u32 from = m.parts[part].material; auto r = swaps.v[t->swap]; for (u32 k = 0; k < 4; k++) if (r.from[k] == from || r.from[k] == NONE) { r.from[k] = from; r.to[k] = mat; break; } swaps.set(t->swap, r); touch(numberOf(t));
}
// ---- lamps
struct LampIn { Light l; bool alive = false; u32 life = 0, slot = NONE; }; static std::vector<LampIn> lampsIn; static std::vector<u32> freeLamps; struct Flash { Light l; f32 left, all; }; static std::vector<Flash> flashes; static std::vector<scene::LampRow> lampRows;
static LampIn* lampOf(Lamp h) { u32 i = (h.id & 0xffff) - 1; return h.id && i < lampsIn.size() && lampsIn[i].alive && lampsIn[i].life == h.id >> 16 ? &lampsIn[i] : nullptr; }
Lamp lamp(const Light& l) { u32 i; if (!freeLamps.empty()) { i = freeLamps.back(); freeLamps.pop_back(); } else { i = (u32)lampsIn.size(); if (i >= 4096) return {}; lampsIn.push_back({}); } auto& x = lampsIn[i]; x.l = l; x.alive = true; x.slot = NONE; x.life = (x.life + 1) & 0xffff; return {(i + 1) | x.life << 16}; }
void set(Lamp h, const Light& l) { if (auto* x = lampOf(h)) x->l = l; } void lampsAt(V3 p, f32 lux, std::vector<Light>& out) { for (auto& x : lampsIn) if (x.alive) { const Light& l = x.l; V3 d = p - l.p; f32 r2 = std::max(len2(d), 1e-4f); if (r2 >= l.range * l.range) continue; f32 r = std::sqrt(r2), w = sq(clampf(1 - sq(r2 / sq(l.range)))), c = l.cosOut < -.99f ? 1.f : sq(clampf((dot(d, norm(l.dir)) / r - l.cosOut) / std::max(l.cosIn - l.cosOut, 1e-3f))); if (dot(l.color, V3{.2126f, .7152f, .0722f}) * w * c / r2 >= lux) out.push_back(l); } }
void drop(Lamp h) { if (auto* x = lampOf(h)) { x->alive = false; freeLamps.push_back((h.id & 0xffff) - 1); } }
static i32 flashSeen = 0; bool flashed() { return flashSeen > 0; }
void flash(const Light& l, f32 s) { if (flashes.size() < 64) flashes.push_back({l, std::max(s, .001f), std::max(s, .001f)}); }
static void gatherLamps(const View& v, f32 dt) {
    lampRows.clear(); auto put = [&](const Light& l, f32 k, u32 slot, u32 id) { f32 e = std::max(l.color.x, std::max(l.color.y, l.color.z)) * k; if (!(e > 0) || !v.frustum.sees({l.p, l.range})) return; if (!isPlace(l.p) || !isPlace(l.dir) || !isNumber(e) || !isNumber(l.range)) /* one lamp at no place fills all the haze with light: white pictures at night */ { static u32 told; if (told++ < 5) WARN("a lamp (%u) stands at no place", id); return; } scene::LampRow r{l.p, l.range, l.color * k, l.radius, norm(l.dir), l.cosOut, std::max(l.cosIn, l.cosOut + .001f), slot, l.fog, id}; lampRows.push_back(r); };
    flashSeen = flashes.empty() ? std::max(flashSeen - 1, 0) : 2;
    for (size_t i = 0; i < lampsIn.size(); i++) if (auto& x = lampsIn[i]; x.alive) put(x.l, 1, x.slot, u32(i + 1) | x.life << 16); for (size_t i = 0; i < flashes.size();) { auto& f = flashes[i]; put(f.l, sq(f.left / f.all), NONE, 0); f.left -= dt; if (f.left <= 0) { flashes[i] = flashes.back(); flashes.pop_back(); } else i++; }
    auto worth = [&](const scene::LampRow& r) { f32 d = std::max(dist(r.p, v.eye), .5f); return (r.color.x + r.color.y + r.color.z) / (d * d) * (r.id ? 1.f : 4.f) * std::min(1.f, sq(r.range * 6 / d)); }; std::sort(lampRows.begin(), lampRows.end(), [&](auto& a, auto& b) { return worth(a) > worth(b); }); if (lampRows.size() > 256) lampRows.resize(256); st.lamps = (u32)lampRows.size();
}
// ---- our own marks
struct Mark { V3 a, b; u32 col; f32 left; }; static std::vector<Mark> marks; static u32 col8(V4 c) { return pack8(c.x, c.y, c.z, c.w); }
void line(V3 a, V3 b, V4 c, f32 s) { if (marks.size() < 100000) marks.push_back({a, b, col8(c), s}); }
void ball(V3 p, f32 r, V4 c, f32 s) { for (int k = 0; k < 3; k++) for (int i = 0; i < 16; i++) { auto at = [&](int j) { f32 a = TAU * j / 16, x = std::cos(a) * r, y = std::sin(a) * r; return p + (k == 0 ? V3{x, y, 0} : k == 1 ? V3{x, 0, y} : V3{0, x, y}); }; line(at(i), at(i + 1), c, s); } }
static u16 glyph(char ch) { // 16 strokes: a letter is a set of bits
    // bit: 0 top left, 1 top right, 2 right upper, 3 right lower, 4 bottom right, 5 bottom left, 6 left lower, 7 left upper, 8 middle left, 9 middle right, 10 centre upper, 11 centre lower, 12 diagonal upper left, 13 diagonal upper right, 14 diagonal lower left, 15 diagonal lower right
    static const u16 d[] = {0x60ff, 0x200c, 0x0377, 0x023f, 0x038c, 0x03bb, 0x03fb, 0x6003, 0x03ff, 0x03bf}; static const u16 l[] = {0x03cf, 0x0e3f, 0x00f3, 0x0c3f, 0x03f3, 0x03c3, 0x02fb, 0x03cc, 0x0c33, 0x007c, 0xa1c0, 0x00f0, 0x30cc, 0x90cc, 0x00ff, 0x03c7, 0x80ff, 0x83c7, 0x03bb, 0x0c03, 0x00fc, 0x60c0, 0xc0cc, 0xf000, 0x3800, 0x6033};
    if (ch >= '0' && ch <= '9') return d[ch - '0']; if (ch >= 'a' && ch <= 'z') ch = char(ch - 32); if (ch >= 'A' && ch <= 'Z') return l[ch - 'A']; switch (ch) { case '-': return 0x0300; case '+': return 0x0f00; case '/': return 0x6000; case '_': return 0x0030; case '=': return 0x0330; case '*': return 0xff00; case '.': case ',': return 0x0800 | 1u << 15; case ':': return 0x0c00; case '(': return 0xa000; case ')': return 0x5000; case '%': return 0x6084; case '\'': return 0x0400; default: return 0; }
}
void text(V3 p, const char* s, V4 c) {
    static const f32 seg[16][4] = {{0, 6, 2, 6}, {2, 6, 4, 6}, {4, 6, 4, 3}, {4, 3, 4, 0}, {4, 0, 2, 0}, {2, 0, 0, 0}, {0, 0, 0, 3}, {0, 3, 0, 6}, {0, 3, 2, 3}, {2, 3, 4, 3}, {2, 6, 2, 3}, {2, 3, 2, 0}, {0, 6, 2, 3}, {4, 6, 2, 3}, {0, 0, 2, 3}, {2, 3, 4, 0}}; f32 d = std::max(dist(p, cam.at.p), .3f), k = d * std::tan(cam.fovY * .5f) * .0045f; V3 x = rot(cam.at.q, {1, 0, 0}) * k, y = rot(cam.at.q, {0, 1, 0}) * k; size_t n = strlen(s); p -= x * (n * 3.f);
    for (; *s; s++, p += x * 6) { u16 g = glyph(*s); for (int i = 0; i < 16; i++) if (g >> i & 1) line(p + x * seg[i][0] + y * seg[i][1], p + x * seg[i][2] + y * seg[i][3], c); }
}
void camera(const Camera& c) { cam = c; } const Camera& camera() { return cam; } u32 count() { return alive; } const Stats& stats() { return st; }
}

namespace scene {
using namespace rows; using namespace draw;
static gpu::Buf objects, bones, modelRows, partRows, swapRows, counters, lists, args, counts, statsBuf; static gpu::Pso put, cullP, packP, solid, two, cut, shSolid, shCut, glassP, lineP; static bool cpu = true; static i32 works = -1 /* do indirect draws work on this machine? -1 not known yet */; static gpu::Tex testMap; static u32 kindBase[4], partsHigh;
struct Seen { M4 m; u32 view; bool still, moving; }; static Seen seen[MAX_VIEWS]; static u32 nSeen; static M4 handsNow, handsClean, handsPrev; static bool handsBefore; constexpr f32 HANDS_NEAR = .02f; struct Mats { M4 now, clean, prev; };
struct CullView { V4 plane[6]; V4 eye; f32 smallest, fine; u32 bits, must, mustNot, pad[3]; };
struct CpuDraw { u32 part, first, n, kind; }; static std::vector<CpuDraw> cpuDraws[MAX_VIEWS]; static std::vector<u32> cpuCount[MAX_VIEWS]; static gpu::Tmp cpuList; static u32 cpuListBytes; static std::vector<std::pair<f32, u32>> glassy; static i32 handThings; static std::vector<u32> glassThings; static std::vector<u8> inGlass(MAX_OBJECTS);
void startDraw() {
    if (plat::option("cpucull") != "" || (plat::info().console && plat::option("gpucull") == "")) { works = 0; gpu::noIndirect(); LOG("culling on the processor"); } /* on the console until it has been seen to work there: gpucull=1 tries it */ else { std::vector<u8> was; if (readFile(plat::info().write + "indirect.txt", was) && was.size() >= 6 && !memcmp(was.data(), "trying", 6)) { works = 0; WARN("the last start ended while indirect draws were tried: culling on the processor (delete indirect.txt to try again)"); } else testMap = gpu::make(gpu::TexDesc{32, 32, 1, 1, fmtSun, gpu::Depth, {}, "test of indirect draws"}); }
    objects = gpu::make(gpu::BufDesc{u64(MAX_OBJECTS) * 128, gpu::Write, "objects"}); bones = gpu::make(gpu::BufDesc{u64(MAX_BONES) * 48, gpu::Write, "bones"}); modelRows = gpu::make(gpu::BufDesc{u64(MAX_MODELS) * 128, gpu::Write, "model rows"}); partRows = gpu::make(gpu::BufDesc{u64(MAX_PARTS) * 32, gpu::Write, "part rows"}); swapRows = gpu::make(gpu::BufDesc{u64(MAX_SWAPS) * 32, gpu::Write, "swapped materials"});
    counters = gpu::make(gpu::BufDesc{u64(MAX_VIEWS) * MAX_PARTS * 4, gpu::Write, "draw counters"}); lists = gpu::make(gpu::BufDesc{u64(MAX_VIEWS) * MAX_LIST * 4, gpu::Write, "draw lists"}); args = gpu::make(gpu::BufDesc{u64(MAX_VIEWS) * MAX_PARTS * 20, gpu::Write | gpu::Args, "draw rows"}); counts = gpu::make(gpu::BufDesc{MAX_VIEWS * 16, gpu::Write | gpu::Args, "draw counts"}); statsBuf = gpu::make(gpu::BufDesc{MAX_VIEWS * 16, gpu::Write, "draw numbers"});
    put = gpu::pso("scene_put.cs"); if (works) { cullP = gpu::pso("scene_cull.cs"); packP = gpu::pso("scene_pack.cs"); } /* not made where they are never used: the console */ gpu::GfxDesc g; g.vs = "scene.vs"; g.ps = "scene.ps"; g.rt[0] = fmtColor; g.rt[1] = fmtNormal; g.rt[2] = fmtMisc; g.rt[3] = fmtMotion; g.rt[4] = fmtHdr; g.ds = fmtDepth; g.rows = true; g.name = "scene solid"; solid = gpu::pso(g); g.cull = gpu::Cull::None; g.name = "scene two-sided"; two = gpu::pso(g); g.ps = "scene_cut.ps"; g.name = "scene cut-out"; cut = gpu::pso(g);
    gpu::GfxDesc s; s.vs = "scene_shadow.vs"; s.ds = fmtSun; s.slopeBias = -1.5f; s.bias = -1; s.clipDepth = false; s.rows = true; s.name = "scene shadow"; shSolid = gpu::pso(s); s.ps = "scene_shadow.ps"; s.cull = gpu::Cull::None; s.name = "scene shadow cut-out"; shCut = gpu::pso(s);
    gpu::GfxDesc a; a.vs = "scene.vs"; a.ps = "scene_glass.ps"; a.rt[0] = fmtHdr; a.ds = fmtDepth; a.depthWrite = false; a.cull = gpu::Cull::None; a.blend[0] = gpu::Blend::Premul; a.rows = true; a.name = "scene glass"; glassP = gpu::pso(a);
    gpu::GfxDesc l; l.vs = "scene_line.vs"; l.ps = "scene_line.ps"; l.rt[0] = gpu::screen().x ? gpu::desc(gpu::backBuffer()).fmt : gpu::Fmt::RGB10A2; l.lines = true; l.cull = gpu::Cull::None; l.blend[0] = gpu::Blend::Alpha; l.depth = gpu::Cmp::Off; l.name = "scene lines"; lineP = gpu::pso(l);
}
static void tables(gpu::Cmd& c, gpu::Pso p) { u32 k[4] = {gpu::srv(modelRows), gpu::srv(partRows), gpu::srv(swapRows), 0}; c.use(p); c.push(k); }
template <class F> static void sendRows(gpu::Cmd& c, gpu::Buf to, u32 stride, std::span<const u32> ids, F f) { // f(place, number) writes one row
    if (ids.empty()) return; auto a = gpu::tmp<u32>(ids); auto b = gpu::tmp(u64(ids.size()) * stride + 16, 16); for (size_t i = 0; i < ids.size(); i++) f((u8*)b.p + i * stride, ids[i]); struct { u32 src, at, data, count, dst, stride; } k{a.srv, a.at, b.at, (u32)ids.size(), 0, stride}; c.write({to}); k.dst = gpu::uav(to); c.use(put);
    if (a.srv == b.srv) { c.push(k); c.dispatch((k.count + 63) / 64); } else { auto w = gpu::tmp(u64(ids.size()) * (stride + 4) + 64, 16); memcpy(w.p, a.p, ids.size() * 4); u32 off = (u32(ids.size()) * 4 + 15) & ~15u; memcpy((u8*)w.p + off, b.p, ids.size() * stride); k.src = w.srv; k.at = w.at; k.data = w.at + off; c.push(k); c.dispatch((k.count + 63) / 64); }   // both in one piece of passing memory
}
template <class T> static void sendTable(gpu::Cmd& c, Table<T>& t, gpu::Buf to) { if (t.dirty.empty()) return; sendRows(c, to, sizeof(T), t.dirty, [&](u8* p, u32 i) { memcpy(p, &t.v[i], sizeof(T)); }); for (u32 i : t.dirty) t.is[i] = 0; t.dirty.clear(); }
static void tryIndirect(gpu::Cmd& c);
void prepare(gpu::Cmd& c, const View& v, FrameCB& cb) {
    testScene(v); GPU_PASS(c, "rows"); rows::frameDone(); u32 n = nChanged.exchange(0); static std::vector<u32> ids, boneIds; static std::vector<M34> boneRows; ids.assign(changed.begin(), changed.begin() + n); for (u32 i : again) if (!things[i].dirty.exchange(1)) ids.push_back(i); again.clear(); boneIds.clear(); boneRows.clear();
    for (u32 i : ids) {
        auto& t = things[i]; t.dirty.store(0, std::memory_order_relaxed); auto& r = rowsOf[i]; bool hadHands = (r.flags & (LIVE | Hands)) == (LIVE | Hands); if (!t.alive) { r.flags = 0; r.boneNow = r.bonePrev = NONE; handThings -= hadHands; continue; } auto& reg = regions[t.model]; if (reg.firstPart != partBase[t.model] || reg.parts != res::get(t.model).parts.size()) place(t.model, reg.used);
        r.prev = t.fresh ? t.at : t.shown; r.now = t.at; bool moved = memcmp(&r.prev, &r.now, sizeof(M34)) != 0; t.shown = t.at; if (moved && t.flags & Still) stillChanged++; r.model = t.model; r.flags = (t.flags & 0xffff) | (t.on ? LIVE : 0) | (t.boneN ? t.pieces.empty() ? SKINNED : PIECES : 0); handThings += int((r.flags & (LIVE | Hands)) == (LIVE | Hands)) - int(hadHands); if (reg.glass && !inGlass[i]) { inGlass[i] = 1; glassThings.push_back(i); } r.tint = t.tint; r.look = t.look; r.swap = t.swap; r.seed = i * 2654435761u; bool more = moved;
        if (t.boneAt == NONE) r.boneNow = r.bonePrev = NONE; else { u32 old = t.boneAt + t.bonesHalf * t.boneN; if (t.bonesNew == 2) { auto& m = res::get(t.model); if (!t.pieces.empty()) for (u32 k = 0; k < t.boneN && k < m.pieces.size(); k++) { if (!t.placed[k]) { i32 q = m.pieces[k].parent; t.pieces[k] = q >= 0 && (u32)q < k ? t.pieces[(size_t)q] * (inverse(m.pieces[(size_t)q].rest) * m.pieces[k].rest) : m.pieces[k].rest; } t.bones[k] = toM34(t.pieces[k]); }
                t.bonesHalf ^= 1; u32 to = t.boneAt + t.bonesHalf * t.boneN; for (u32 k = 0; k < t.boneN; k++) { boneIds.push_back(to + k); boneRows.push_back(t.bones[k]); } r.boneNow = to; r.bonePrev = t.fresh ? to : old; t.bonesNew = 1; more = true; } else { r.boneNow = r.bonePrev = old; t.bonesNew = 0; } }
        t.fresh = false; if (more) again.push_back(i);                   // next time once more: then it stands still
    }
    sendTable(c, models, modelRows); sendTable(c, parts, partRows); sendTable(c, materials, res::materials()); sendTable(c, swaps, swapRows); sendRows(c, objects, 128, ids, [&](u8* p, u32 i) { memcpy(p, &rowsOf[i], 128); }); { u32 k = 0; sendRows(c, bones, 48, boneIds, [&](u8* p, u32) { memcpy(p, &boneRows[k++], 48); }); }
    partsHigh = (u32)parts.v.size(); u32 b = 0; for (u32 k = 0; k < KINDS; k++) { kindBase[k] = b; b += kindCount[k]; } c.read({objects, bones, modelRows, partRows, swapRows, res::materials(), res::vertices(), res::skins()});
    gatherLamps(v, clampf(cb.more.y > 0 ? cb.more.y : 1.f / 60, 0, .1f)); auto lt = gpu::tmp(std::max<size_t>(lampRows.size(), 1) * 64 + 64, 64); static gpu::Buf lampBuf = gpu::make(gpu::BufDesc{256 * 64, 0, "lamps"}); memcpy(lt.p, lampRows.data(), lampRows.size() * 64); if (!lampRows.empty()) c.copyTmp(lampBuf, 0, lt, lampRows.size() * 64); c.read({lampBuf});
    cb.mesh = {gpu::srv(res::vertices()), gpu::srv(res::indices()), gpu::srv(res::materials()), gpu::srv(res::skins())}; cb.count.y = high; cb.count.z = (u32)lampRows.size(); cb.tabA.x = gpu::srv(objects); cb.tabA.y = gpu::srv(bones); cb.tabA.z = gpu::srv(lampBuf); cb.lens.w = std::tan(cam.handsFov * .5f); st.objects = alive; if (works < 0) { c.frame(gpu::tmp(cb)); tryIndirect(c); }
}
// No indirect draw was ever seen to run on this console. So the first pictures are culled on the processor, a box is drawn into a small map with an indirect draw, the map is read back, and only if the object is in it the chip takes over.
static u32 testAt; static void note(const char* s) { writeFile(plat::info().write + "indirect.txt", {(const u8*)s, strlen(s)}); }
static void tryIndirect(gpu::Cmd& c) {
    if (works >= 0) return;
    if (testAt) { if (gpu::frameNumber() < testAt) return; auto px = gpu::readNow(testMap); u32 n = 0; for (size_t i = 0; i + 1 < px.size(); i += 2) n += px[i] || px[i + 1]; works = n >= 4 && n < 1024; cpu = !works; note(works ? "works" : "no"); if (works) LOG("indirect draws work here (%u of 1024 points): culling on the chip", n); else WARN("indirect draws do not work here (%u of 1024 points): culling on the processor", n); return; }
    if (!res::ready()) return; u32 model = res::model("box"), i = MAX_OBJECTS - 1 /* a row the lists never reach */, p = models.v[model].lod[0].parts & 0xfffff, at = 77 /* some drivers forget firstInstance */; note("trying"); ObjRow o{}; o.now = o.prev = toM34(Pose{{3, 2, 1}, {}}); o.model = model; o.boneNow = o.bonePrev = NONE; auto r = gpu::tmp(sizeof o, 16); memcpy(r.p, &o, sizeof o); c.copyTmp(objects, u64(i) * 128, r, 128); c.read({objects});
    M4 vp = ortho(1.2f, 1.2f, 0, 8) * viewOf({V3{3, 2, 1} + V3{2, 2, 2}, lookAlong(norm(V3{-1, -1, -1}))}); auto t = gpu::tmp(64, 16); u32 row[8] = {parts.v[p].count, 1, parts.v[p].first, 0, at /* gpu::DrawRow */, 0, 1 /* the count */, i | p << 15 /* the list */}; memcpy(t.p, row, 32); c.copyTmp(args, 0, t, 20); gpu::Tmp t2 = t; t2.at += 24; c.copyTmp(counts, 0, t2, 4); t2.at += 4; c.copyTmp(lists, at * 4, t2, 4);
    c.clear(testMap, V4{}); c.targets({}, testMap); c.index(res::indices()); c.pass(gpu::tmp(Mats{vp, {}, {}})); tables(c, shSolid); c.rows(lists); c.drawRows(args, 0, 4, counts, 0); testAt = (u32)gpu::frameNumber() + 1;
}
i32 indirectWorks() { return works; }
static CullView viewOfPicture(const View& v, bool hands) { CullView q{}; for (int i = 0; i < 6; i++) q.plane[i] = v.frustum.p[i]; f32 f = hands ? cam.handsFov : v.fovY; q.eye = v4(v.eye, f32(v.size.y) / (2 * std::tan(f * .5f))); bool best = render::options().forest > 2; q.smallest = hands ? 0 : best ? .8f : 1.2f; q.fine = hands ? .35f : best ? .55f : .8f; q.bits = hands ? 4 : v.cut ? 0 : 2; q.must = LIVE | (hands ? u32(Hands) : 0); q.mustNot = hands ? 0 : u32(Hands | ShadowOnly); return q; }
static CullView viewOfSun(const ShadowView& s) { CullView q{}; for (int i = 0; i < 6; i++) q.plane[i] = s.frustum.p[i]; q.plane[4] = {0, 0, 0, 1e30f} /* what stands between the sun and the map throws its shadow too */; bool flat = std::abs(s.viewProj.c[0].w) + std::abs(s.viewProj.c[1].w) + std::abs(s.viewProj.c[2].w) < 1e-6f; q.eye = {0, 0, 0, 1 / std::max(s.texel, 1e-4f)}; q.smallest = 1.6f; q.fine = 1; q.bits = flat ? 1 : 0; if (!flat) { M4 i = inverse(s.viewProj); V4 e = i * V4{0, 0, 1, 0}; q.eye = {e.x / e.w, e.y / e.w, e.z / e.w, 1 / std::max(s.texel, 1e-4f)}; } q.must = LIVE | (s.still ? u32(Still) : 0); q.mustNot = u32(Hands | NoShadow) | (s.moving ? u32(Still) : 0); return q; }
static void cullHere(const CullView& q, u32 view, std::vector<u32>& list) { // the same tests as shaders/scene_cull.cs.hlsl, without the depth pyramid
    auto& cnt = cpuCount[view]; cnt.assign(partsHigh, 0); static std::vector<std::pair<u32, u32>> pairs; pairs.clear(); bool all = q.bits & 4;
    for (u32 i = 0; i < high; i++) { auto& r = rowsOf[i]; if ((r.flags & q.must) != q.must || r.flags & q.mustNot) continue; auto& m = models.v[r.model]; auto& w = r.now; f32 sx = sq(w.r[0].x) + sq(w.r[1].x) + sq(w.r[2].x), sy = sq(w.r[0].y) + sq(w.r[1].y) + sq(w.r[2].y), sz = sq(w.r[0].z) + sq(w.r[1].z) + sq(w.r[2].z), s = std::sqrt(std::max(sx, std::max(sy, sz))), rad = m.ball.w * s * m.grow; V4 p{m.ball.x, m.ball.y, m.ball.z, 1}; V3 c{dot(w.r[0], p), dot(w.r[1], p), dot(w.r[2], p)};
        if (!all && !(r.flags & NoCull)) { bool out = false; for (auto& pl : q.plane) out |= dot(pl.xyz(), c) + pl.w < -rad; if (out) continue; } f32 per = q.bits & 1 ? q.eye.w : q.eye.w / std::max(dist(c, q.eye.xyz()) - rad, .05f); if (rad * 2 * per < q.smallest && !all) continue; u32 use = 0; for (u32 k = 1; k < m.lods; k++) if (m.lod[k].error * s * per <= q.fine) use = k; u32 p0 = m.lod[use].parts & 0xfffff, pn = m.lod[use].parts >> 20; for (u32 k = 0; k < pn; k++) { cnt[p0 + k]++; pairs.push_back({p0 + k, i}); } }
    auto& d = cpuDraws[view]; d.clear(); u32 base = (u32)list.size(); for (u32 p = 0; p < partsHigh; p++) if (cnt[p]) { u32 k = parts.v[p].kind & 255; d.push_back({p, base, cnt[p], k}); u32 n = cnt[p]; cnt[p] = base; base += n; } list.resize(base); for (auto& x : pairs) list[cnt[x.first]++] = x.second | x.first << 15;
    std::stable_sort(d.begin(), d.end(), [](auto& a, auto& b) { return a.kind < b.kind; });
}
void cull(gpu::Cmd& c, const View& v, const Shots&, const ShadowView* sh, u32 n) {
    CullView q[MAX_VIEWS]{}; q[0] = viewOfPicture(v, false); q[1] = viewOfPicture(v, true); n = std::min(n, MAX_VIEWS - 2); nSeen = n + 2; for (u32 i = 0; i < n; i++) { q[i + 2] = viewOfSun(sh[i]); seen[i + 2] = {sh[i].viewProj, i + 2, sh[i].still, sh[i].moving}; }
    // the hands: the same eye, an own angle and an own near plane
    M4 p = perspective(cam.handsFov, f32(v.size.x) / std::max(1u, v.size.y), HANDS_NEAR); handsPrev = handsClean; handsClean = p * v.view; p.c[2].x = v.proj.c[2].x; p.c[2].y = v.proj.c[2].y; handsNow = p * v.view; if (!handsBefore || v.cut) handsPrev = handsClean; handsBefore = true;
    if (cpu) { static std::vector<u32> list; list.clear(); u32 tris = 0, many = 0; for (u32 i = 0; i < nSeen; i++) cullHere(q[i], i, list); for (auto& d : cpuDraws[0]) { tris += d.n * parts.v[d.part].count / 3; many += d.n; } st.drawn = many; st.triangles = tris; cpuList = gpu::tmp<u32>(list); cpuListBytes = u32(list.size() * 4 + 4); return; }
    GPU_PASS(c, "cull"); static bool clean; if (!clean) { c.clearBuf(counters); clean = true; } auto zero = gpu::tmp(MAX_VIEWS * 32, 16); memset(zero.p, 0, MAX_VIEWS * 32); c.copyTmp(counts, 0, zero, MAX_VIEWS * 16); c.copyTmp(statsBuf, 0, zero, MAX_VIEWS * 16); c.write({counters, lists, args, counts, statsBuf}); auto views = gpu::tmp(sizeof q); memcpy(views.p, q, sizeof q);
    struct { u32 objects, models, parts, counters, list, args, counts, stats, views, high, a, b, base[4]; } k{gpu::srv(objects), gpu::srv(modelRows), gpu::srv(partRows), gpu::uav(counters), gpu::uav(lists), gpu::uav(args), gpu::uav(counts), gpu::uav(statsBuf), nSeen, partsHigh, 0, 0, {kindBase[0], kindBase[1], kindBase[2], kindBase[3]}};
    c.use(cullP); c.pass(views); c.push(k); c.dispatch((high + 63) / 64, nSeen); c.again(counters); c.use(packP); c.push(k); c.dispatch((partsHigh + 63) / 64, nSeen); c.read({lists}); c.to(args, gpu::St::Args); c.to(counts, gpu::St::Args);
    gpu::readBack(c, statsBuf, 0, 16, [](void*, std::span<const u8> b) { u32 x[4]; memcpy(x, b.data(), 16); st.drawn = x[0]; st.triangles = x[1]; }, nullptr);
}
static void drawView(gpu::Cmd& c, u32 view, u32 kind, gpu::Pso p) {
    if (!kindCount[kind]) return; tables(c, p);
    if (!cpu) { c.rows(lists); c.drawRows(args, (u64(view) * MAX_PARTS + kindBase[kind]) * 20, kindCount[kind], counts, (view * 4 + kind) * 4); return; }
    c.rowsTmp(cpuList, cpuListBytes); for (auto& d : cpuDraws[view]) if (d.kind == kind) c.drawIndexed(parts.v[d.part].count, d.n, parts.v[d.part].first, 0, d.first);
}
bool hasHands() { return handThings > 0; }
void gbuffer(gpu::Cmd& c, const View& v) {
    c.index(res::indices()); f32 w = (f32)v.size.x, h = (f32)v.size.y; if (hasHands()) { c.viewport(0, 0, w, h, .9f, 1); c.pass(gpu::tmp(Mats{handsNow, handsClean, handsPrev})); drawView(c, 1, Solid, solid); drawView(c, 1, TwoSided, two); drawView(c, 1, Cut, cut); c.viewport(0, 0, w, h); }
    c.pass(gpu::tmp(Mats{v.viewProj, v.viewProjClean, v.prevViewProj})); drawView(c, 0, Solid, solid); drawView(c, 0, TwoSided, two); drawView(c, 0, Cut, cut);
}
void shadow(gpu::Cmd& c, const View&, const ShadowView& s) { for (u32 i = 2; i < nSeen; i++) if (!memcmp(&seen[i].m, &s.viewProj, sizeof(M4)) && seen[i].still == s.still && seen[i].moving == s.moving) { c.index(res::indices()); c.pass(gpu::tmp(Mats{s.viewProj, {}, {}})); drawView(c, i, Solid, shSolid); drawView(c, i, TwoSided, shCut); drawView(c, i, Cut, shCut); return; } WARN("a sun map that cull() has not seen"); }
void glass(gpu::Cmd& c, const View& v, Shots&) { // few of them: chosen and sorted here, far ones first
    glassy.clear(); for (size_t j = 0; j < glassThings.size();) { u32 i = glassThings[j]; auto& r = rowsOf[i]; if (!things[i].alive || !regions[r.model].glass) { inGlass[i] = 0; glassThings[j] = glassThings.back(); glassThings.pop_back(); continue; } j++; if (!(r.flags & LIVE) || r.flags & ShadowOnly) continue; auto& m = models.v[r.model]; V4 p{m.ball.x, m.ball.y, m.ball.z, 1}; V3 at{dot(r.now.r[0], p), dot(r.now.r[1], p), dot(r.now.r[2], p)}; if (!(r.flags & Hands) && !v.frustum.sees({at, m.ball.w * 2})) continue; f32 d = dist(at, v.eye); if (d > 160 * render::options().reach && !(r.flags & Hands)) continue; glassy.push_back({r.flags & Hands ? 0 : d, i}); }
    if (glassy.empty()) return; std::sort(glassy.begin(), glassy.end(), [](auto& a, auto& b) { return a.first > b.first; }); static std::vector<std::pair<u32, u32>> panes; panes.clear(); u32 firstHand = NONE;
    for (auto& g : glassy) { auto& r = rowsOf[g.second]; auto& m = models.v[r.model]; if (r.flags & Hands && firstHand == NONE) firstHand = (u32)panes.size(); u32 p0 = m.lod[0].parts & 0xfffff, pn = m.lod[0].parts >> 20; for (u32 p = p0; p < p0 + pn; p++) if ((parts.v[p].kind & 255) == Glass && parts.v[p].count) panes.push_back({g.second, p}); } if (panes.empty()) return;
    auto t = gpu::tmp(panes.size() * 4 + 16, 16); for (size_t i = 0; i < panes.size(); i++) t.as<u32>()[i] = panes[i].first | panes[i].second << 15; c.index(res::indices()); tables(c, glassP); c.rowsTmp(t, u32(panes.size() * 4)); c.pass(gpu::tmp(Mats{v.viewProj, v.viewProjClean, v.prevViewProj}));
    for (u32 i = 0; i < panes.size(); i++) { if (i == firstHand) { c.pass(gpu::tmp(Mats{handsNow, handsClean, handsPrev})); c.viewport(0, 0, (f32)v.size.x, (f32)v.size.y, .9f, 1); } auto& r = parts.v[panes[i].second]; c.drawIndexed(r.count, 1, r.first, 0, i); } if (firstHand != NONE) c.viewport(0, 0, (f32)v.size.x, (f32)v.size.y);
}
void debug(gpu::Cmd& c, const View& v, gpu::Tex to, gpu::Tex depth) {
    if (marks.empty()) return; auto t = gpu::tmp(marks.size() * 32 + 16, 16); auto* p = t.as<f32>(); for (auto& m : marks) { memcpy(p, &m.a, 12); memcpy(p + 3, &m.col, 4); memcpy(p + 4, &m.b, 12); memcpy(p + 7, &m.col, 4); p += 8; } if (depth) c.read({depth}); c.targets({to}); c.frameVa(v.cb); c.use(lineP); struct { u32 src, at, depth, pad; f32 w, h; } k{t.srv, t.at, depth ? gpu::srv(depth) : 0, 0, (f32)gpu::desc(to).w, (f32)gpu::desc(to).h}; c.push(k); c.draw(u32(marks.size() * 2)); f32 dt = 1.f / 60; for (size_t i = 0; i < marks.size();) { marks[i].left -= dt; if (marks[i].left <= 0) { marks[i] = marks.back(); marks.pop_back(); } else i++; }
}
std::span<const LampRow> lamps() { return lampRows; } void setShadow(u32 id, u32 slot) { if (auto* x = lampOf({id})) x->slot = slot; } bool wantsShadow(u32 id) { auto* x = lampOf({id}); return x && x->l.shadow; }
u32 rowsChanged() { u32 r = stillChanged; stillChanged = 0; return r; }
}
