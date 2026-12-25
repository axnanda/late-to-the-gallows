// Loading of models, textures and materials, and room for models made while playing. File formats: tools/lf.py. How it works: docs/scene.md
#include "res.h"
#include "json.h"
#include "rows.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../platform/platform.h"
#include <deque>
#include <map>
#include <mutex>
#include <unordered_map>
namespace rows { Table<Part> parts; Table<ModelRow> models; Table<res::Material> materials; std::vector<u32> partBase; u32 kindCount[KINDS]; }
namespace res {
using namespace rows;
constexpr u32 MADE_VERTS = 2500000, MADE_INDEX = 5000000;                // room for what is made while playing: 70 MB + 20 MB (the farm's boards, broken pieces, sticks)
// ---- room inside a big buffer: first fit, neighbours grow together again
struct Room { std::map<u32, u32> free; void init(u32 at, u32 n) { free.clear(); if (n) free[at] = n; } u32 take(u32 n) { for (auto it = free.begin(); it != free.end(); ++it) if (it->second >= n) { u32 a = it->first, left = it->second - n; free.erase(it); if (left) free[a + n] = left; return a; } return NONE; } void give(u32 at, u32 n) { if (!n) return; auto it = free.emplace(at, n).first; if (auto nx = std::next(it); nx != free.end() && it->first + it->second == nx->first) { it->second += nx->second; free.erase(nx); } if (it != free.begin()) if (auto pr = std::prev(it); pr->first + pr->second == it->first) { pr->second += it->second; free.erase(it); } } };
static std::deque<Model> ms; static std::unordered_map<std::string, ModelId> byName; static std::vector<ModelId> freeModels; static std::vector<u32> freeParts; static u32 nextPart;
static gpu::Buf vb, sb, ib, mb; static bool hasRoom; static Room vRoom, iRoom; struct Made { u32 v = 0, nv = 0, i = 0, ni = 0; bool own = false; }; static std::vector<Made> made; struct Gone { u32 v, nv, i, ni; ModelId id; u32 part; u32 wait; }; static std::vector<Gone> gone;
struct TexIn { gpu::Tex t; u32 bytes; }; static std::unordered_map<std::string, TexIn> texs; static std::unordered_map<std::string, u32> matByName; static std::unordered_map<u64, u32> matByWhat; static std::unordered_map<std::string, int> told;
static std::atomic<u64> have; static u64 want; static std::atomic<u32> filesLeft; static gpu::Tex white, grey; static u32 greyMat;
static void tell(const char* what, std::string_view n) { std::string s(n); if (told[what + s]++ == 0) WARN("%s \"%s\" is not in the packs", what, s.c_str()); }
gpu::Buf vertices() { return vb; } gpu::Buf skins() { return sb; } gpu::Buf indices() { return ib; } gpu::Buf materials() { return mb; }
f32 progress() { return want ? f32(f64(have.load()) / f64(want)) : 1; } bool ready() { return filesLeft.load(std::memory_order_acquire) == 0; }

// ---- materials
static Material clean(Material m) { if (!m.tint) m.tint = ~0u; if (m.uvScale == 0) m.uvScale = 1; if (m.bump == 0) m.bump = 1; if (m.cut == 0) m.cut = .5f; if (m.rough == 0) m.rough = m.surf ? 1 : .7f; if (m.detailScale == 0) m.detailScale = 8; if (m.spec == 0) m.spec = 1; if (m.detail) m.flags |= MatDetail; return m; }
static u32 kindOf(const Material& m) { return m.flags & MatGlass ? Glass : m.flags & MatCut ? Cut : m.flags & (MatTwoSided | MatLeaf | MatHair) ? TwoSided : Solid; }
u32 material(const Material& m) { u32 id = (u32)rows::materials.v.size(); if (id >= MAX_MATERIALS) { WARN("more than %u materials", MAX_MATERIALS); return 0; } rows::materials.set(id, clean(m)); return id; }
Material materialOf(u32 id) { return id < rows::materials.v.size() ? rows::materials.v[id] : Material{}; }
void setMaterial(u32 id, const Material& m) { if (id < rows::materials.v.size()) rows::materials.set(id, clean(m)); }
u32 materialNamed(std::string_view n) { auto it = matByName.find(std::string(n)); if (it != matByName.end()) return it->second; tell("material", n); return greyMat; }
gpu::Tex tex(std::string_view n) { if (n.empty()) return {}; auto it = texs.find(std::string(n)); if (it != texs.end()) return it->second.t; tell("picture", n); return white; }
u32 texNumber(std::string_view n) { if (n.empty()) return 0; auto it = texs.find(std::string(n)); if (it != texs.end()) return gpu::srv(it->second.t); tell("picture", n); return 0; }
static u32 tint8(const json::Val& v) { if (!v) return ~0u; u32 r = 0; for (u32 i = 0; i < 4; i++) { f32 x = clampf(v[(size_t)i].num(1)); if (i < 3) x = std::sqrt(x); r |= u32(x * 255 + .5f) << (i * 8); } return r; }
static u32 materialFrom(const json::Val& j) {
    Material m{}; auto t = [&](const char* k) { auto s = j[k].s; if (j[k].kind != json::Val::Str || s.empty()) return 0u; return texNumber(s); };
    m.color = t("color"); m.normal = t("normal"); m.surf = t("surf"); m.glow = t("glow"); m.detail = t("detail"); m.tint = tint8(j["tint"]); m.rough = j["rough"].num(m.surf ? 1.f : .7f); m.metal = j["metal"].num(0); m.spec = j["spec"].num(1); m.flags = j["flags"].uns(0); m.detailScale = j["detailScale"].num(8); m.bump = j["bump"].num(1); m.glowPower = j["glowPower"].num(0); m.uvScale = j["uvScale"].num(1); m.cut = j["cut"].num(.5f); m.wrap = j["wrap"].num(0); m = clean(m);
    std::string name = j["name"].str("?"); u64 h = nameOf({(const char*)&m, sizeof m}) ^ nameOf(name); auto [it, fresh] = matByWhat.emplace(h, 0); if (!fresh) return it->second; it->second = material(m); matByName.emplace(name, it->second); return it->second;
}

// ---- models: the head of a file
static Pose poseFrom(const json::Val& v) { if (v.size() < 7) return {}; return {{v[0].num(), v[1].num(), v[2].num()}, norm(Quat{v[3].num(), v[4].num(), v[5].num(), v[6].num(1)})}; }
enum { VTX, SKN, IDX, LODS, PART, MATS, BONE, PNTS, CLIP, PIEC, KEYS, BALL, BLOCKS };
struct FileIn { ModelId id; std::string name, file; struct { size_t at = 0, n = 0; } b[BLOCKS]; std::vector<u8> small[BLOCKS]; json::Val mats, bones, points, clips, pieces; V3 lo, hi; Sphere ball; bool ok = false; u32 bytes = 0; std::span<const u8> data(u32 k) const { return small[k]; } };
static std::string_view text(std::span<const u8> b) { return {(const char*)b.data(), b.size()}; }
static void boundsOf(FileIn& f, std::span<const Vtx> v, std::span<const u32> ix) { // files made before BALL was in them; pieces lie in their own frames
    Box b; std::vector<u8> done(v.size()); auto* p = (const u32*)f.data(PART).data(); u32 np = u32(f.data(PART).size() / 12); std::vector<const json::Val*> of(np, nullptr); for (auto& x : f.pieces.v) { auto mark = [&](u32 a, u32 n) { for (u32 i = a; i < a + n && i < np; i++) of[i] = &x; }; auto& ls = x["lods"]; if (ls.size()) for (auto& l : ls.v) mark(l[(size_t)0].uns(), l[(size_t)1].uns()); else mark(x["first"].uns(), x["count"].uns()); }
    for (u32 k = 0; k < np; k++) { Pose at = of[k] ? poseFrom((*of[k])["rest"]) : Pose{}; for (u32 i = 0; i < p[k * 3 + 1] && p[k * 3] + i < ix.size(); i++) { u32 a = ix[p[k * 3] + i]; if (a >= v.size() || done[a]) continue; done[a] = 1; b.add(of[k] ? at * v[a].p : v[a].p); } } if (b.lo.x > b.hi.x) b = {{0, 0, 0}, {0, 0, 0}}; f.lo = b.lo; f.hi = b.hi; f.ball = {b.mid(), len(b.half())};
}
static void readHead(FileIn& f) { // on any thread: everything but the points and corners
    static const char* tag[BLOCKS] = {"VTX_", "SKN_", "IDX_", "LODS", "PART", "MATS", "BONE", "PNTS", "CLIP", "PIEC", "KEYS", "BALL"}; f.file = "model/" + f.name + ".lfm"; auto whole = pack::find(f.file) /* unpacked once here, once more for the body: holding all of them would take most of a gigabyte */; auto* h = whole.bytes.data(); size_t size = whole.bytes.size(); if (size < 24 || memcmp(h, "LFM1", 4)) return; u32 n; memcpy(&n, h + 4, 4); if (n > 32) return; size_t at = (8 + 8 * size_t(n) + 15) & ~size_t(15); if (at > size) return;
    for (u32 i = 0; i < n; i++) { u32 s; memcpy(&s, h + 12 + 8 * i, 4); if (at + s > size) return; for (u32 k = 0; k < BLOCKS; k++) if (!memcmp(h + 8 + 8 * i, tag[k], 4)) { f.b[k] = {at, s}; if (k > IDX) f.small[k].assign(h + at, h + at + s); } at += (size_t(s) + 15) & ~size_t(15); }
    f.ok = f.b[VTX].n && f.b[IDX].n && f.b[PART].n; f.bytes = u32(f.b[VTX].n + f.b[SKN].n + f.b[IDX].n); f.mats = json::read(text(f.data(MATS))); f.bones = json::read(text(f.data(BONE))); f.points = json::read(text(f.data(PNTS))); f.clips = json::read(text(f.data(CLIP))); f.pieces = json::read(text(f.data(PIEC)));
    if (f.small[BALL].size() >= 40) { f32 q[10]; memcpy(q, f.small[BALL].data(), 40); f.lo = {q[0], q[1], q[2]}; f.hi = {q[3], q[4], q[5]}; f.ball = {{q[6], q[7], q[8]}, q[9]}; }
    else if (f.ok) boundsOf(f, {(const Vtx*)(h + f.b[VTX].at), f.b[VTX].n / 28}, {(const u32*)(h + f.b[IDX].at), f.b[IDX].n / 4});
}
static u32 newPart() { if (!freeParts.empty()) { u32 p = freeParts.back(); freeParts.pop_back(); return p; } CHECK(nextPart < MAX_PARTS, "more parts of models than MAX_PARTS"); return nextPart++; }
static void rowOf(ModelId id) { // tells the chip where the model lies
    auto& m = ms[id]; ModelRow r{}; r.ball = v4(m.ball.p, m.ball.r); r.lo = m.box.lo; r.hi = m.box.hi; r.lods = (u32)std::min<size_t>(m.lods.size(), MAX_LODS); r.grow = !m.bones.empty() ? 1.35f : !m.pieces.empty() ? 1.25f : 1; for (u32 i = 0; i < r.lods; i++) r.lod[i] = {(partBase[id] + m.lods[i].firstPart) | m.lods[i].partCount << 20, m.lods[i].error}; rows::models.set(id, r);
}
static void count(u32 kind, int by) { kindCount[kind & 255] += (u32)by; }
static void bounds(Model& m, const Vtx* v, size_t n) { m.box = {}; for (size_t i = 0; i < n; i++) m.box.add(v[i].p); if (!n) m.box = {{0, 0, 0}, {0, 0, 0}}; m.ball.p = m.box.mid(); f32 r = 0; for (size_t i = 0; i < n; i++) r = std::max(r, dist2(v[i].p, m.ball.p)); m.ball.r = std::sqrt(r); }
static bool head(FileIn& f, u32& nv, u32& ns, u32& ni) {
    auto& m = ms[f.id]; if (!f.ok) { WARN("model %s cannot be read", f.name.c_str()); return false; }
    m.vertexCount = u32(f.b[VTX].n / 28); m.firstVertex = nv; if (f.b[SKN].n) { m.skinAt = ns; ns += m.vertexCount; } u32 i0 = ni; nv += m.vertexCount; ni += u32(f.b[IDX].n / 4);
    std::vector<u32> ids; for (auto& x : f.mats.v) ids.push_back(materialFrom(x)); auto* p = (const u32*)f.data(PART).data(); u32 np = u32(f.data(PART).size() / 12), p0 = nextPart; CHECK(p0 + np <= MAX_PARTS, "more parts of models than MAX_PARTS"); nextPart += np; partBase[f.id] = p0;
    for (u32 i = 0; i < np; i++) m.parts.push_back({p[i * 3] + i0, p[i * 3 + 1], p[i * 3 + 2] < ids.size() ? ids[p[i * 3 + 2]] : greyMat}); for (size_t i = 0; i + 12 <= f.data(LODS).size(); i += 12) { Lod l; memcpy(&l, f.data(LODS).data() + i, 12); m.lods.push_back(l); } if (m.lods.empty()) m.lods.push_back({0, np, 0});
    for (auto& x : f.bones.v) { Bone o; o.name = x["name"].str(); o.parent = x["parent"].whole(-1); o.rest = poseFrom(x["rest"]); auto& t = x["toBone"]; if (t.size() >= 12) for (u32 k = 0; k < 12; k++) (&o.toBone.r[0].x)[k] = t[(size_t)k].num(); m.bones.push_back(o); }
    for (auto& x : f.points.v) m.points.push_back({x["name"].str(), x["bone"].whole(-1), poseFrom(x["at"])});
    auto keys = f.data(KEYS); for (auto& x : f.clips.v) { Clip c; c.name = x["name"].str(); c.seconds = x["seconds"].num(); c.fps = x["fps"].num(30); c.loop = x["loop"].num() != 0; c.frames = x["frames"].uns(); size_t n = size_t(c.frames) * m.bones.size(), at = x["at"].uns(); if ((at + n * 7) * 4 <= keys.size()) { c.keys.resize(n); if (n) memcpy(c.keys.data(), keys.data() + at * 4, n * 28); } else { c.frames = 0; WARN("model %s: clip %s is cut short", f.name.c_str(), c.name.c_str()); } m.clips.push_back(std::move(c)); }
    auto& pieces = f.pieces; std::vector<u32> pieceOf(np, NONE); for (auto& x : pieces.v) { Piece q; q.name = x["name"].str(); q.parent = x["parent"].whole(-1); q.rest = poseFrom(x["rest"]); auto& bx = x["box"]; if (bx.size() >= 6) q.box = {{bx[0].num(), bx[1].num(), bx[2].num()}, {bx[3].num(), bx[4].num(), bx[5].num()}}; q.firstPart = x["first"].uns(); q.partCount = x["count"].uns(); u32 me = (u32)m.pieces.size(); auto mark = [&](u32 a, u32 n) { for (u32 i = a; i < a + n && i < np; i++) pieceOf[i] = me; }; auto& ls = x["lods"]; if (ls.size()) for (auto& l : ls.v) mark(l[(size_t)0].uns(), l[(size_t)1].uns()); else mark(q.firstPart, q.partCount); m.pieces.push_back(q); }
    if (!m.pieces.empty() && !(pieces.v[0].has("lods"))) for (size_t l = 1; l < m.lods.size(); l++) if (m.lods[l].partCount == m.lods[0].partCount) for (u32 k = 0; k < m.lods[l].partCount; k++) pieceOf[m.lods[l].firstPart + k] = pieceOf[m.lods[0].firstPart + k];
    if (!m.pieces.empty()) m.pieceOf.assign(pieceOf.begin(), pieceOf.end());
    for (u32 i = 0; i < np; i++) { u32 k = kindOf(rows::materials.v[m.parts[i].material]); rows::parts.set(p0 + i, {m.parts[i].firstIndex, m.parts[i].indexCount, m.parts[i].material, pieceOf[i], 0, m.skinAt == NONE ? 0 : m.skinAt - m.firstVertex, k | (m.skinAt != NONE ? 256u : 0) | (!m.pieces.empty() ? 512u : 0), f.id}); count(k, 1); }
    return true;
}
static void body(const FileIn& f, const Model& m, u32 firstIndex) { // on a worker
    auto file = pack::find(f.file); auto part = [&](u32 k) { return f.b[k].at + f.b[k].n <= file.bytes.size() ? file.bytes.subspan(f.b[k].at, f.b[k].n) : std::span<const u8>(); }; have += f.bytes;
    gpu::fill(vb, part(VTX), u64(m.firstVertex) * 28); if (f.b[SKN].n) gpu::fill(sb, part(SKN), u64(m.skinAt) * 8); auto d = part(IDX); std::vector<u32> t(std::min<size_t>(d.size() / 4, 1 << 18));
    for (size_t a = 0; a < d.size() / 4; a += t.size()) { size_t n = std::min(t.size(), d.size() / 4 - a); memcpy(t.data(), d.data() + a * 4, n * 4); for (size_t i = 0; i < n; i++) t[i] = std::min(t[i], m.vertexCount - 1) + m.firstVertex; gpu::fill(ib, {(const u8*)t.data(), n * 4}, (u64(firstIndex) + a) * 4); }
}

// ---- shapes that are always there
static u32 oct(V3 n) { f32 l = std::abs(n.x) + std::abs(n.y) + std::abs(n.z); n = n / l; f32 x = n.x, y = n.y; if (n.z < 0) { x = (1 - std::abs(n.y)) * (n.x >= 0 ? 1.f : -1.f); y = (1 - std::abs(n.x)) * (n.y >= 0 ? 1.f : -1.f); } return u32(u16(i16(std::lround(x * 32767)))) | u32(u16(i16(std::lround(y * 32767)))) << 16; }
static u32 octT(V3 n, bool left) { u32 a = oct(n); f32 x = i16(a & 0xffff) / 32767.f, y = i16(a >> 16) / 32767.f; return u32(std::lround((x * .5f + .5f) * 32767)) | u32(std::lround((y * .5f + .5f) * 32767)) << 15 | (left ? 1u << 31 : 0); }
Vtx vtx(V3 p, V3 n, V2 uv, V3 t, bool left, u32 col) { return {p, oct(norm(n)), octT(norm(t, {1, 0, 0}), left), u32(toHalf(uv.x)) | u32(toHalf(uv.y)) << 16, col}; }
struct Shape { std::vector<Vtx> v; std::vector<u32> i; void quad(V3 c, V3 x, V3 y) { V3 n = norm(cross(x, y)); u32 a = (u32)v.size(); for (int k = 0; k < 4; k++) { f32 sx = k == 1 || k == 2 ? 1.f : -1.f, sy = k > 1 ? 1.f : -1.f; v.push_back(vtx(c + x * sx + y * sy, n, {(sx * .5f + .5f) * 2 * len(x), (.5f - sy * .5f) * 2 * len(y)}, norm(x), false, ~0u)); } for (u32 k : {0u, 1u, 2u, 0u, 2u, 3u}) i.push_back(a + k); }
    void turn(std::span<const V2> line /* radius, height, from the bottom up */, std::span<const V2> nrm, u32 sides) { u32 a = (u32)v.size(), n = (u32)line.size(); for (u32 s = 0; s <= sides; s++) { f32 w = TAU * s / sides, c = std::cos(w), d = std::sin(w); for (u32 k = 0; k < n; k++) v.push_back(vtx({c * line[k].x, line[k].y, d * line[k].x}, {c * nrm[k].x, nrm[k].y, d * nrm[k].x}, {f32(s) / sides * 3, -line[k].y}, {d, 0, -c}, false, ~0u)); } for (u32 s = 0; s < sides; s++) for (u32 k = 0; k + 1 < n; k++) { u32 p = a + s * n + k, q = p + n; for (u32 x : {p, p + 1, q + 1, p, q + 1, q}) i.push_back(x); } } };
static Shape boxShape() { Shape s; f32 h = .5f; s.quad({0, 0, h}, {h, 0, 0}, {0, h, 0}); s.quad({0, 0, -h}, {-h, 0, 0}, {0, h, 0}); s.quad({h, 0, 0}, {0, 0, -h}, {0, h, 0}); s.quad({-h, 0, 0}, {0, 0, h}, {0, h, 0}); s.quad({0, h, 0}, {h, 0, 0}, {0, 0, -h}); s.quad({0, -h, 0}, {h, 0, 0}, {0, 0, h}); return s; }
static ModelId make(const char* name, std::span<const Vtx> v, std::span<const u32> idx, u32 mat, bool named);
static void shapes() {
    Shape b = boxShape(); u32 blue = material({0, 0, 0, 0, 0xffd8d8d8u, .75f, 0, 1, 0, 8, 0, 1, 0, 1, .5f, 0}); (void)make("box", b.v, b.i, blue, true);
    Shape p; p.quad({0, 0, 0}, {.5f, 0, 0}, {0, 0, -.5f}); (void)make("plane", p.v, p.i, blue, true);
    auto arc = [](Shape& s, f32 half, u32 n, u32 sides) { std::vector<V2> l, k; for (u32 i = 0; i <= n; i++) { f32 a = -PI / 2 + PI * i / n; V2 d{std::cos(a), std::sin(a)}; if (half > 0 && i == n / 2) { l.push_back({.5f, -half}); k.push_back({1, 0}); l.push_back({.5f, half}); k.push_back({1, 0}); continue; } l.push_back({d.x * .5f, d.y * .5f + (d.y > 0 ? half : -half)}); k.push_back(d); } s.turn(l, k, sides); };
    Shape o; arc(o, 0, 16, 32); (void)make("ball", o.v, o.i, blue, true); Shape c; arc(c, .5f, 16, 24); (void)make("capsule", c.v, c.i, blue, true);   // capsule: r .5, 2 m high
    auto disc = [](Shape& s, f32 y, bool up, u32 n) { u32 a = (u32)s.v.size(); s.v.push_back(vtx({0, y, 0}, {0, up ? 1.f : -1.f, 0}, {.5f, .5f}, {1, 0, 0}, false, ~0u)); for (u32 i = 0; i <= n; i++) { f32 w = TAU * i / n; s.v.push_back(vtx({std::cos(w) * .5f, y, std::sin(w) * .5f}, {0, up ? 1.f : -1.f, 0}, {std::cos(w) * .5f + .5f, std::sin(w) * .5f + .5f}, {1, 0, 0}, false, ~0u)); } for (u32 i = 0; i < n; i++) { u32 x = a + 1 + i, y2 = x + 1; for (u32 q : {a, up ? y2 : x, up ? x : y2}) s.i.push_back(q); } };
    Shape z; V2 side[2] = {{.5f, -.5f}, {.5f, .5f}}, out[2] = {{1, 0}, {1, 0}}; z.turn(side, out, 28); disc(z, .5f, true, 28); disc(z, -.5f, false, 28); (void)make("cylinder", z.v, z.i, blue, true);
    Shape k; V2 cs[2] = {{.5f, -.5f}, {.001f, .5f}}, co[2] = {{.894f, .447f}, {.894f, .447f}}; k.turn(cs, co, 28); disc(k, -.5f, false, 28); (void)make("cone", k.v, k.i, blue, true);
}

// ---- models made while playing
static void send(Made& d, Model& m, std::span<const Vtx> v, std::span<const u32> idx) {
    d = {vRoom.take((u32)v.size()), (u32)v.size(), iRoom.take((u32)idx.size()), (u32)idx.size(), true}; if (d.v == NONE || d.i == NONE) { if (hasRoom) WARN("no room for a made model: %u points", d.nv); /* a test without packs never made any room */ if (d.v != NONE) vRoom.give(d.v, d.nv); if (d.i != NONE) iRoom.give(d.i, d.ni); d = {}; d.own = true; m.firstVertex = m.vertexCount = 0; return; }
    m.firstVertex = d.v; m.vertexCount = d.nv; gpu::fill(vb, {(const u8*)v.data(), v.size_bytes()}, u64(d.v) * 28); static std::vector<u32> t; t.resize(idx.size()); for (size_t i = 0; i < idx.size(); i++) t[i] = std::min(idx[i], d.nv - 1) + d.v; gpu::fill(ib, {(const u8*)t.data(), t.size() * 4}, u64(d.i) * 4);
}
static ModelId make(const char* name, std::span<const Vtx> v, std::span<const u32> idx, u32 mat, bool named) {
    if (v.empty() || idx.empty()) return 0; ModelId id; if (!freeModels.empty()) { id = freeModels.back(); freeModels.pop_back(); } else { if (ms.size() >= MAX_MODELS) { WARN("more than %u models", MAX_MODELS); return 0; } id = (ModelId)ms.size(); ms.emplace_back(); made.resize(ms.size()); partBase.resize(ms.size()); }
    auto& m = ms[id]; m = {}; m.name = name; bounds(m, v.data(), v.size()); send(made[id], m, v, idx); if (mat >= rows::materials.v.size()) mat = greyMat; u32 p = newPart(); m.parts.push_back({made[id].i, made[id].ni, mat}); m.lods.push_back({0, 1, 0}); partBase[id] = p; u32 k = kindOf(rows::materials.v[mat]); rows::parts.set(p, {made[id].i, made[id].ni, mat, NONE, rows::parts.v.size() > p ? rows::parts.v[p].instBase : 0, 0, k, id}); count(k, 1); rowOf(id); if (named) byName[name] = id; return id;
}
ModelId build(const char* name, std::span<const Vtx> v, std::span<const u32> idx, u32 mat) { return make(name ? name : "made", v, idx, mat, false); }
void rebuild(ModelId id, std::span<const Vtx> v, std::span<const u32> idx) { if (!id || id >= ms.size() || !made[id].own) return; auto& m = ms[id]; Made d = made[id]; gone.push_back({d.v, d.nv, d.i, d.ni, 0, NONE, 3}); u32 p = partBase[id]; if (v.empty() || idx.empty()) { made[id] = {}; made[id].own = true; m.vertexCount = 0; } else { bounds(m, v.data(), v.size()); send(made[id], m, v, idx); } m.parts[0].firstIndex = made[id].i; m.parts[0].indexCount = made[id].ni; auto& r = rows::parts.v[p]; r.first = made[id].i; r.count = made[id].ni; rows::parts.touch(p); rowOf(id); }
void drop(ModelId id) { if (!id || id >= ms.size() || !made[id].own) return; Made d = made[id]; u32 p = partBase[id]; count(rows::parts.v[p].kind, -1); rows::parts.v[p].count = 0; rows::parts.v[p].kind = Solid; rows::parts.touch(p); gone.push_back({d.v, d.nv, d.i, d.ni, id, p, 3}); made[id] = {}; ms[id].lods[0].partCount = 0; rowOf(id); }
}
namespace rows { void frameDone() { using namespace res; for (size_t i = 0; i < gone.size();) { auto& g = gone[i]; if (--g.wait) { i++; continue; } if (g.nv) vRoom.give(g.v, g.nv); if (g.ni) iRoom.give(g.i, g.ni); if (g.part != NONE) freeParts.push_back(g.part); if (g.id) { ms[g.id] = {}; freeModels.push_back(g.id); } gone[i] = gone.back(); gone.pop_back(); } } }

// ---- the start: all heads now, all contents on the workers
namespace res {
struct TexHead { char magic[4]; u32 fmt, w, h, d, mips, flags, bytes; };
static u32 lessTex(const TexHead& h) { static const u32 less = (u32)std::atoi(plat::option("lesstex").c_str()); return h.flags & 2 || h.mips < 5 || std::min(h.w, h.h) < 512 ? 0 : std::min(less, 2u); }   // --lesstex=1: without the finest step, for tests: a third of the memory, so that several games fit on one machine
void start() {
    f64 t0 = clk::now(); if (vb) return; u8 one[4] = {255, 255, 255, 255}, mid[4] = {140, 140, 140, 255}; white = gpu::make(gpu::TexDesc{1, 1, 1, 1, gpu::Fmt::RGBA8, 0, {}, "white"}); gpu::fill(white, one); grey = gpu::make(gpu::TexDesc{1, 1, 1, 1, gpu::Fmt::RGBA8, 0, {}, "grey"}); gpu::fill(grey, mid);
    greyMat = material({0, 0, 0, 0, 0xffa8a8a8u, .8f, 0, 1, 0, 8, 0, 1, 0, 1, .5f, 0}); matByName["grey"] = greyMat; ms.emplace_back(); made.emplace_back(); partBase.push_back(0);
    auto names = pack::list("tex/"); struct Job { std::string file; gpu::Tex t; TexHead h; }; std::vector<Job> ts(names.size()); static std::vector<std::string> keep; keep.reserve(names.size() + 16); u64 bytes = 0; for (auto& n : names) keep.push_back(n);
    jobs::each((u32)names.size(), 8, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) { auto& j = ts[i]; j.file = names[i]; size_t size = pack::size(names[i]); if (size < sizeof(TexHead) || !pack::into(names[i], 0, &j.h, sizeof(TexHead)) /* only the head: the contents are read once, later, on a worker */) { WARN("%s is empty", names[i].c_str()); continue; } auto& h = j.h; if (memcmp(h.magic, "LFT1", 4) || !h.w || !h.h || h.fmt >= (u32)gpu::Fmt::Count || h.w > 16384 || h.h > 16384 || !h.mips || h.mips > 15 || size < sizeof(TexHead) + h.bytes) { WARN("%s cannot be read", names[i].c_str()); continue; } u32 cut = lessTex(h); j.t = gpu::make(gpu::TexDesc{h.w >> cut, h.h >> cut, std::max(1u, h.d), h.mips - cut, (gpu::Fmt)h.fmt, (h.flags & 1 ? gpu::Cube : 0u) | (h.flags & 2 ? gpu::Volume : 0u), {}, keep[i].c_str()}); } });
    for (auto& j : ts) if (j.t) { std::string n = j.file.substr(4); if (n.size() > 4) n.resize(n.size() - 4); texs[n] = {j.t, j.h.bytes}; bytes += j.h.bytes; }
    auto mn = pack::list("model/"); std::vector<FileIn> all, fs; u32 nv = 0, ns = 0, ni = 0; for (auto& n : mn) if (n.size() > 10 && n.compare(n.size() - 4, 4, ".lfm") == 0) { FileIn f; f.name = n.substr(6, n.size() - 10); all.push_back(std::move(f)); }
    jobs::each((u32)all.size(), 4, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) readHead(all[i]); });
    for (auto& f : all) { if (ms.size() >= MAX_MODELS) break; f.id = (ModelId)ms.size(); ms.emplace_back(); made.emplace_back(); partBase.push_back(0); ms[f.id].name = f.name; if (head(f, nv, ns, ni)) { byName[f.name] = f.id; bytes += f.bytes; fs.push_back(std::move(f)); } }
    for (auto& f : fs) { ms[f.id].box = {f.lo, f.hi}; ms[f.id].ball = f.ball; rowOf(f.id); }
    vb = gpu::make(gpu::BufDesc{u64(nv + MADE_VERTS) * 28, 0, "vertices"}); sb = gpu::make(gpu::BufDesc{std::max<u64>(ns, 1) * 8, 0, "skins"}); ib = gpu::make(gpu::BufDesc{u64(ni + MADE_INDEX) * 4, 0, "indices"}); mb = gpu::make(gpu::BufDesc{u64(MAX_MATERIALS) * 64, gpu::Write, "materials"}); vRoom.init(nv, MADE_VERTS); iRoom.init(ni, MADE_INDEX); hasRoom = true;
    { Shape b = boxShape(); auto& m = ms[0]; m.name = "missing"; bounds(m, b.v.data(), b.v.size()); send(made[0], m, b.v, b.i); made[0].own = false; u32 p = newPart(); m.parts.push_back({made[0].i, made[0].ni, greyMat}); m.lods.push_back({0, 1, 0}); partBase[0] = p; rows::parts.set(p, {made[0].i, made[0].ni, greyMat, NONE, 0, 0, Solid, 0}); count(Solid, 1); rowOf(0); }
    shapes(); want = bytes; filesLeft = u32(fs.size()); for (auto& j : ts) if (j.t) filesLeft++;
    for (auto& f : fs) { u32 at = NONE; for (auto& p : ms[f.id].parts) at = std::min(at, p.firstIndex); auto* q = new FileIn(std::move(f)); jobs::later([q, at, m = &ms[q->id]] { body(*q, *m, at); delete q; filesLeft--; }); }
    for (auto& j : ts) if (j.t) jobs::later([n = j.file, t = j.t, h = j.h] { auto f = pack::find(n); auto d = f.bytes.subspan(sizeof(TexHead), h.bytes); u32 layers = h.flags & 2 ? 1 : std::max(1u, h.d); for (u32 l = 0; l < layers; l++) { size_t off = 0; for (u32 m = 0; m < lessTex(h); m++) { auto fi = gpu::info((gpu::Fmt)h.fmt); off += size_t(((h.w >> m) + fi.block - 1) / fi.block) * (((h.h >> m) + fi.block - 1) / fi.block) * fi.bytes; } gpu::fill(t, d.subspan(size_t(h.bytes / layers) * l + off, h.bytes / layers - off), l); } have += h.bytes; filesLeft--; });
    LOG("models %zu, pictures %zu, materials %zu, %.1f MB to read, %u k points, %u k corners; heads took %.2f s", fs.size(), texs.size(), rows::materials.v.size(), bytes / 1048576., nv / 1000, ni / 1000, clk::now() - t0);
}
ModelId model(std::string_view n) { auto it = byName.find(std::string(n)); if (it != byName.end()) return it->second; if (!n.empty()) tell("model", n); return 0; }
const Model& get(ModelId id) { return ms[id < ms.size() ? id : 0]; }
}
