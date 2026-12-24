// Pictures and solids of things, made from the small words of kinds.cpp; boards that crack, shards, lumps. All models made during play come from here and are counted.
#include "inner.h"
#include "../farm/farm.h"
#include "../core/pack.h"
#include <cstdlib>
#include <cstring>
#include <map>
namespace matter {
using res::Vtx;
struct Look { const char *name, *tex; u32 tint; f32 rough, metal, metres /* per picture */; u32 flags; };
// what a surface looks like: the pictures are those of the farm (tools/cook_farm.py: tex/farm/<tex>_c, _n, _s), so a broken board is of the same wood as the wall and nothing lies twice in memory
static const Look looks[] = {
    {"oldwood", "oldwood", 0xffffffff, 1, 0, 1, 0}, {"pine", "pine", 0xffffffff, 1, 0, 1, 0}, {"plywood", "plywood", 0xffffffff, 1, 0, 1.2f, 0}, {"bark", "bark", 0xffffffff, 1, 0, 1, 0}, {"birch", "bark", 0xffd8e4ec, 1, 0, .8f, 0}, {"split", "endgrain", 0xffb8d8f0, 1, 0, .6f, 0}, {"leaves", "leaves", 0xffffffff, 1, 0, .8f, 0}, {"needles", "leaves", 0xff38583a, 1, 0, .6f, 0},
    {"hay", "hay", 0xffffffff, 1, 0, .42f, 0}, {"rope", "burlap", 0xff9fc4d8, 1, 0, .15f, 0}, {"burlap", "burlap", 0xffffffff, 1, 0, .45f, 0}, {"cloth", "cloth", 0xff5a666a, 1, 0, .5f, res::MatCloth}, {"tarp", "smooth", 0xff5a5040, .55f, 0, .5f, 0}, {"leather", "leather", 0xffffffff, 1, 0, .6f, 0},
    {"steel", "steel", 0xffa0a0a0, .7f, 1, 1, 0}, {"galv", "galv", 0xffffffff, 1, .75f, 1.2f, 0}, {"rust", "rust", 0xffffffff, 1, .35f, 1, 0}, {"paint", "smooth", 0xffffffff, 1, .1f, 1, 0}, {"whitepaint", "smooth", 0xffd8dcdc, 1, .1f, 1, 0}, {"redplastic", "smooth", 0xff20288c, .6f, 0, .5f, 0}, {"plastic", "smooth", 0xff1c1c1a, .6f, 0, .5f, 0}, {"whiteplastic", "smooth", 0xffc4ccd0, .5f, 0, .5f, 0}, {"card", "cloth", 0xff6c94b0, 1, 0, .8f, 0},
    {"rubber", "smooth", 0xff101012, .95f, 0, .5f, 0}, {"granite", "granite", 0xffffffff, 1, 0, 1.1f, 0}, {"brick", "brick", 0xffffffff, 1, 0, .9f, 0}, {"concrete", "concrete", 0xffffffff, 1, 0, 1.4f, 0}, {"soil", "soil", 0xffffffff, 1, 0, 1, 0}, {"glass", "smooth", 0x50ccd8d0, .08f, 0, 1, res::MatGlass}, {"apple", "smooth", 0xff24309a, .45f, 0, .2f, 0}, {"pumpkin", "smooth", 0xff1866c0, .55f, 0, .3f, 0}, {"charred", "bark", 0xff181818, 1, 0, 1, 0},
};
static u32 lookId[std::size(looks)]; static bool lookMade;
static f32 lookMetres(const char* n) { for (auto& l : looks) if (!strcmp(l.name, n)) return l.metres; return 1; }
u32 matNamed(const char* n) {
    if (!lookMade) { lookMade = true; for (size_t i = 0; i < std::size(looks); i++) { auto& l = looks[i]; std::string t = std::string("farm/") + l.tex; res::Material m{}; m.color = res::texNumber(t + "_c"); m.normal = res::texNumber(t + "_n"); m.surf = res::texNumber(t + "_s"); m.tint = l.tint; m.rough = l.rough; m.metal = l.metal; m.spec = .5f; m.flags = l.flags; m.bump = 1; m.uvScale = 1; m.detailScale = 1; m.wrap = 0; m.cut = .5f; lookId[i] = res::material(m); } }
    for (size_t i = 0; i < std::size(looks); i++) if (!strcmp(looks[i].name, n)) return lookId[i]; return lookId[0];
}
u32 stuffLook(Mat m) { switch (m) { case Mat::Wood: return matNamed("oldwood"); case Mat::Board: return matNamed("pine"); case Mat::WoodLive: return matNamed("bark"); case Mat::Rock: return matNamed("granite"); case Mat::Brick: return matNamed("brick"); case Mat::Concrete: return matNamed("concrete"); case Mat::Glass: return matNamed("glass"); case Mat::Sheet: return matNamed("galv"); case Mat::Metal: return matNamed("rust"); case Mat::Cloth: return matNamed("cloth"); case Mat::Hay: return matNamed("hay"); case Mat::Plastic: return matNamed("plastic"); case Mat::Rubber: return matNamed("rubber"); case Mat::Paper: return matNamed("card"); case Mat::Earth: return matNamed("soil"); default: return matNamed("oldwood"); } }
// --- meshes
static V2 oct(V3 n) { n = n / (std::fabs(n.x) + std::fabs(n.y) + std::fabs(n.z) + 1e-12f); if (n.z >= 0) return {n.x, n.y}; return {(1 - std::fabs(n.y)) * (n.x >= 0 ? 1.f : -1.f), (1 - std::fabs(n.x)) * (n.y >= 0 ? 1.f : -1.f)}; }
static u32 packN(V3 n) { V2 o = oct(n); return (u32)(u16)(i16)std::lround(o.x * 32767) | (u32)(u16)(i16)std::lround(o.y * 32767) << 16; }
static u32 packT(V3 t, bool minus) { V2 o = oct(t); return (u32)std::lround((o.x * .5f + .5f) * 32767) | (u32)std::lround((o.y * .5f + .5f) * 32767) << 15 | (minus ? 1u << 31 : 0); }
struct Mesh { std::vector<Vtx> v; std::vector<u32> i; f32 uv = 1;
    u32 vert(V3 p, V3 n, V3 t, V2 u, f32 occ = 1, f32 wear = 0) { V3 b = cross(n, t); (void)b; v.push_back({p, packN(n), packT(t, false), (u32)toHalf(u.x) | (u32)toHalf(u.y) << 16, (u32)(clampf(occ) * 255) | (u32)(clampf(wear) * 255) << 8 | 0xff000000u}); return (u32)v.size() - 1; }
    void quad(V3 a, V3 b, V3 c, V3 d, V3 n, V3 t, V2 at = {}, f32 occ = 1, f32 wear = 0) { V3 s = cross(n, t); auto uvOf = [&](V3 p) { return V2{at.x + dot(p, t) / uv, at.y + dot(p, s) / uv}; }; u32 k = vert(a, n, t, uvOf(a), occ, wear); vert(b, n, t, uvOf(b), occ, wear); vert(c, n, t, uvOf(c), occ, wear); vert(d, n, t, uvOf(d), occ, wear); bool flip = dot(cross(b - a, c - a), n) < 0; if (flip) for (u32 q : {0u, 2u, 1u, 0u, 3u, 2u}) i.push_back(k + q); else for (u32 q : {0u, 1u, 2u, 0u, 2u, 3u}) i.push_back(k + q); }
    void clear(f32 scale) { v.clear(); i.clear(); uv = scale; }
};
static Mesh M;                                                         // main thread only; keeps its room
static std::vector<u32> made; static u32 built; u32 madeModels() { return (u32)made.size(); } u32 builtNow() { return built; } void builtReset() { built = 0; }
static u32 finish(u32 material, bool count = true) { if (M.v.empty()) return 0; char n[32]; static u32 no; snprintf(n, sizeof n, "made/%u", no++); u32 id = res::build(n, M.v, M.i, material); built++; if (count && id) made.push_back(id); return id; }
void dropMade(u32 m) { if (!m) return; for (auto& x : made) if (x == m) { x = made.back(); made.pop_back(); res::drop(m); return; } }
// a box with a small worn edge: long side carries the grain (u along it)
static void box(V3 h, Pose at, V2 uvAt) {
    f32 c = std::min({.004f, h.x * .4f, h.y * .4f, h.z * .4f}); int longest = h.x >= h.y && h.x >= h.z ? 0 : h.y >= h.z ? 1 : 2; V3 g{}; g[longest] = 1;
    for (int ax = 0; ax < 3; ax++) for (int s = -1; s <= 1; s += 2) { V3 n{}; n[ax] = (f32)s; int u = (ax + 1) % 3, w = (ax + 2) % 3; V3 t = ax == longest ? V3{} : g; if (ax == longest) t[u] = 1; auto P = [&](f32 a, f32 b) { V3 p; p[ax] = h[ax] * s; p[u] = (h[u] - c) * a; p[w] = (h[w] - c) * b; return at * p; }; M.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), rot(at.q, n), rot(at.q, t), uvAt); }
    if (c > .0015f) for (int ax = 0; ax < 3; ax++) { int u = (ax + 1) % 3, w = (ax + 2) % 3; for (int a = -1; a <= 1; a += 2) for (int b = -1; b <= 1; b += 2) { V3 n{}; n[u] = (f32)a; n[w] = (f32)b; n = norm(n); V3 t{}; t[ax] = 1; auto P = [&](f32 l, bool first) { V3 p; p[ax] = (h[ax] - c) * l; p[u] = (h[u] - (first ? 0 : c)) * a; p[w] = (h[w] - (first ? c : 0)) * b; return at * p; }; M.quad(P(-1, true), P(1, true), P(1, false), P(-1, false), rot(at.q, n), rot(at.q, t), uvAt, 1, 1); } }
}
// something round along an axis; bend and knots for what has grown
static void tube(f32 length, f32 r, Pose at, u32 seed, bool grown, V2 uvAt) {
    int sides = r > .1f ? 14 : r > .02f ? 9 : 6, rings = grown ? std::max(3, (int)(length / .28f)) : 1; Rng g(seed + 7); V3 bend[24]; f32 rr[24]; rings = std::min(rings, 22); V3 off{}, d{}; for (int k = 0; k <= rings; k++) { f32 t = (f32)k / rings; if (grown) { d += V3{g.range(-1, 1), g.range(-1, 1), 0} * (length * .008f); off += d * .5f; } bend[k] = off; rr[k] = grown ? r * (1.15f - .45f * t) * g.range(.9f, 1.1f) : r; }
    if (grown) for (int k = 0; k <= rings; k++) bend[k] = bend[k] - bend[rings] * ((f32)k / rings);
    u32 base = (u32)M.v.size(); f32 around = TAU * r, us = std::max(1.f, std::round(around / M.uv)) / 1;
    for (int k = 0; k <= rings; k++) for (int s = 0; s <= sides; s++) { f32 a = TAU * s / sides, z = -length * .5f + length * k / rings; V3 n{std::cos(a), std::sin(a), 0}; f32 lump = grown ? 1 + .08f * std::sin(a * 3 + k * 1.7f) : 1; M.vert(at * (bend[k] + V3{n.x * rr[k] * lump, n.y * rr[k] * lump, z}), rot(at.q, n), rot(at.q, V3{0, 0, 1}), {uvAt.x + z / M.uv, uvAt.y + us * s / sides}); }
    for (int k = 0; k < rings; k++) for (int s = 0; s < sides; s++) { u32 a = base + k * (sides + 1) + s, b = a + 1, c = a + sides + 1, e = c + 1; for (u32 q : {a, b, e, a, e, c}) M.i.push_back(q); }
    for (int end = 0; end < 2; end++) { int k = end ? rings : 0; f32 z = end ? length * .5f : -length * .5f; V3 n = rot(at.q, V3{0, 0, end ? 1.f : -1.f}), t = rot(at.q, V3{1, 0, 0}); u32 c = M.vert(at * (bend[k] + V3{0, 0, z}), n, t, uvAt); for (int s = 0; s <= sides; s++) { f32 a = TAU * s / sides; V3 p{std::cos(a) * rr[k], std::sin(a) * rr[k], 0}; M.vert(at * (bend[k] + p + V3{0, 0, z}), n, t, {uvAt.x + p.x / M.uv, uvAt.y + p.y / M.uv}, .9f, 1); } for (int s = 0; s < sides; s++) { u32 a = c + 1 + s; if (end) { for (u32 q : {c, a, a + 1}) M.i.push_back(q); } else for (u32 q : {c, a + 1, a}) M.i.push_back(q); } }
}
static f32 bumpy(V3 n, u32 seed) { f32 s = 0, a = .5f; Rng g(seed); for (int k = 0; k < 5; k++) { V3 d = norm(V3{g.gauss(), g.gauss(), g.gauss()}); s += a * std::sin(dot(n, d) * (2.2f + k * 1.6f) + g.f() * 6); a *= .62f; } return s; }
static void lumpInto(V3 h, Pose at, u32 seed, f32 rough) {
    constexpr int U = 14, V = 8; u32 base = (u32)M.v.size(); auto P = [&](int a, int b) { f32 t = PI * b / V, p = TAU * (a % U) / U; V3 n{std::sin(t) * std::cos(p), std::cos(t), std::sin(t) * std::sin(p)}; f32 k = 1 + rough * bumpy(n, seed); V3 q = n * k; q.y = std::max(q.y, -.86f); return q * h; };
    for (int b = 0; b <= V; b++) for (int a = 0; a <= U; a++) { V3 p = P(a, b), n = b == 0 ? V3{0, 1, 0} : b == V ? V3{0, -1, 0} : norm(cross(P(a, b + 1) - P(a, b - 1), P((a + 1) % U, b) - P((a + U - 1) % U, b))); if (dot(n, p) < 0) n = -n; V3 t = norm(cross(V3{0, 1, 0}, n), {1, 0, 0}); M.vert(at * p, rot(at.q, n), rot(at.q, t), {(f32)a / U * TAU * h.x / M.uv, p.y / M.uv}); }
    for (int b = 0; b < V; b++) for (int a = 0; a < U; a++) { u32 i0 = base + b * (U + 1) + a, i1 = i0 + 1, i2 = i0 + U + 1, i3 = i2 + 1; for (u32 q : {i0, i1, i3, i0, i3, i2}) M.i.push_back(q); }
}
static void ring(f32 across, f32 thick, Pose at) { constexpr int U = 20, V = 8; f32 R = (across - thick) * .5f, r = thick * .5f; u32 base = (u32)M.v.size(); for (int a = 0; a <= U; a++) for (int b = 0; b <= V; b++) { f32 p = TAU * a / U, t = TAU * b / V; V3 out{std::cos(p), 0, std::sin(p)}, n = out * std::cos(t) + V3{0, std::sin(t), 0}; M.vert(at * (out * R + n * r), rot(at.q, n), rot(at.q, V3{-out.z, 0, out.x}), {p * R / M.uv, t * r / M.uv}); } for (int a = 0; a < U; a++) for (int b = 0; b < V; b++) { u32 i0 = base + a * (V + 1) + b, i1 = i0 + 1, i2 = i0 + V + 1, i3 = i2 + 1; for (u32 q : {i0, i1, i3, i0, i3, i2}) M.i.push_back(q); } }
// a board with one or two broken ends. The line of the break depends on the seed alone, so both halves of one break fit into each other
u32 board(V3 size, int axis, f32 jag0, f32 jag1, u32 seed0, u32 seed1, u32 material) {
    M.clear(1); V3 h = size * .5f; int wide = -1, thin = -1; for (int a = 0; a < 3; a++) if (a != axis) { if (wide < 0) wide = a; else thin = a; } if (h[wide] < h[thin]) std::swap(wide, thin);
    constexpr int N = 15; const f32 torn = std::min(1.f, h[thin] * 60) /* thick wood tears in long splinters, each side at another place */; auto off = [&](int k, int side, f32 jag, u32 seed) { if (jag <= 0) return 0.f; auto r = [&](u32 q) { return (hash32(seed * 31 + q) & 1023) / 1023.f - .5f; }; f32 slow = r((u32)k / 3 * 7 + 500) * .9f, spike = k % 2 ? r((u32)k * 13 + 900) + .15f : 0.f; return jag * (slow + spike * 1.3f + r((u32)(k * 7 + side)) * .7f * torn + .35f * std::sin(k * .8f + (f32)(seed % 31))); };
    V3 X0{}, Y0{}, Z0{}; X0[axis] = 1; Y0[wide] = 1; Z0[thin] = 1; auto P = [&](int k, int side, int end) { f32 w = -h[wide] + 2 * h[wide] * k / N; f32 l = end ? h[axis] + off(k, side, jag1, seed1) : -h[axis] + off(k, side, jag0, seed0); return X0 * l + Y0 * w + Z0 * (side ? h[thin] : -h[thin]); };
    f32 u = (f32)(seed0 % 97) * .13f;
    for (int k = 0; k < N; k++) { for (int s = 0; s < 2; s++) M.quad(P(k, s, 0), P(k, s, 1), P(k + 1, s, 1), P(k + 1, s, 0), Z0 * (s ? 1.f : -1.f), X0, {u, u}); for (int e = 0; e < 2; e++) { V3 a = P(k, 0, e), b = P(k, 1, e), c = P(k + 1, 1, e), d = P(k + 1, 0, e), n = norm(cross(b - a, d - a)); if (dot(n, X0) * (e ? 1 : -1) < 0) n = -n; M.quad(a, b, c, d, n, norm(Y0 - n * dot(Y0, n)), {u, 0}, .8f, 1); } }
    for (int e = 0; e < 2; e++) { int k = e ? N : 0; M.quad(P(k, 0, 0), P(k, 0, 1), P(k, 1, 1), P(k, 1, 0), Y0 * (e ? 1.f : -1.f), X0, {u, .3f}); }
    return finish(material);
}
u32 shard(V3 size, u32 seed, u32 material) { M.clear(1); V3 h = size * .5f; int thin = h.x < h.y && h.x < h.z ? 0 : h.y < h.z ? 1 : 2, u = (thin + 1) % 3, w = (thin + 2) % 3; Rng g(seed); int n = 3 + (int)g.below(3); V3 p[6]; f32 a0 = g.f() * TAU; for (int k = 0; k < n; k++) { f32 a = a0 + TAU * (k + g.range(-.25f, .25f)) / n, r = g.range(.7f, 1.1f); p[k] = {}; p[k][u] = std::cos(a) * h[u] * r; p[k][w] = std::sin(a) * h[w] * r; } V3 N{}, t{}; N[thin] = 1; t[u] = 1; V3 o = N * h[thin]; for (int s = 0; s < 2; s++) { V3 nn = s ? N : -N; u32 b = (u32)M.v.size(); for (int k = 0; k < n; k++) M.vert(p[k] + (s ? o : -o), nn, t, {p[k][u], p[k][w]}); for (int k = 1; k + 1 < n; k++) { bool f = dot(cross(p[k] - p[0], p[k + 1] - p[0]), nn) < 0; for (u32 q : {0, f ? k + 1 : k, f ? k : k + 1}) M.i.push_back(b + q); } } for (int k = 0; k < n; k++) { V3 a = p[k], b = p[(k + 1) % n], m = norm((a + b) * .5f); M.quad(a - o, b - o, b + o, a + o, m, norm(b - a), {}, 1, 1); } return finish(material); }
u32 lump(V3 size, u32 seed, u32 material) { M.clear(1); lumpInto(size * .5f, {}, seed, .28f); return finish(material); }
u32 boxModel(V3 half, u32 material) { M.clear(1); box(half, {}, {half.x, half.z}); return finish(material); }
// The picture the farm has of this sheet, cut finer and bent: a crease that runs from the blow, corners curled. bend 0 = as it was
u32 sheetModel(u32 farmPart, V3 half, u32 look, V3 at, f32 bend, u32 seed) {
    static farm::Shape S; if (farmPart != NONE) farm::shape(farmPart, S); if (farmPart == NONE || S.v.empty() || S.v.size() > 6000) return boxModel(half, look);
    M.clear(1); M.v.assign(S.v.begin(), S.v.end()); M.i.assign(S.i.begin(), S.i.end()); int thin = half.x < half.y && half.x < half.z ? 0 : half.y < half.z ? 1 : 2, u = (thin + 1) % 3, w = (thin + 2) % 3; f32 most = std::max(.16f, std::max(half[u], half[w]) * .24f);
    auto un = [](f32 x, f32 y) { V3 n{x, y, 1 - std::fabs(x) - std::fabs(y)}; f32 t = std::max(0.f, -n.z); n.x += n.x >= 0 ? -t : t; n.y += n.y >= 0 ? -t : t; return norm(n); }; auto nOf = [&](const Vtx& v) { return un((i16)(v.nrm & 0xffff) / 32767.f, (i16)(v.nrm >> 16) / 32767.f); };
    for (size_t t = 0; t + 2 < M.i.size() && M.i.size() < 18000;) { u32 q[3] = {M.i[t], M.i[t + 1], M.i[t + 2]}; int e = -1; f32 l = most * most; for (int k = 0; k < 3; k++) { f32 d = dist2(M.v[q[k]].p, M.v[q[(k + 1) % 3]].p); if (d > l) l = d, e = k; } if (e < 0) { t += 3; continue; } const Vtx a = M.v[q[e]], b = M.v[q[(e + 1) % 3]]; Vtx c = a; c.p = (a.p + b.p) * .5f; c.nrm = packN(norm(nOf(a) + nOf(b), nOf(a))); auto h = [](u32 x, u32 y, int s) { return (u32)toHalf((fromHalf((u16)(x >> s)) + fromHalf((u16)(y >> s))) * .5f) << s; }; c.uv = h(a.uv, b.uv, 0) | h(a.uv, b.uv, 16); u32 n = (u32)M.v.size(), o = q[(e + 2) % 3]; M.v.push_back(c); M.i[t] = q[e]; M.i[t + 1] = n; M.i[t + 2] = o; M.i.push_back(n); M.i.push_back(q[(e + 1) % 3]); M.i.push_back(o); }
    Rng g(seed * 7 + 3); f32 dir = g.range(-.9f, .9f), cs = std::cos(dir), sn = std::sin(dir), side = g.chance(.5f) ? 1.f : -1.f, curl = g.range(.5f, 1.2f) * side, len_ = std::max(half[u], half[w]); int cu = g.chance(.5f) ? 1 : -1, cw = g.chance(.5f) ? 1 : -1;
    auto off = [&](f32 a, f32 b) { f32 x = (a - at[u]) * cs + (b - at[w]) * sn, crease = std::sqrt(x * x + .0025f) / len_, c = std::max(0.f, (a * cu / std::max(half[u], .01f) + b * cw / std::max(half[w], .01f)) * .5f - .1f); f32 r2 = sq(a - at[u]) + sq(b - at[w]); return bend * (crease * side + 1.3f * curl * c * c - .5f * std::exp(-r2 * 12) + .06f * std::sin(a * 9 + dir * 5) * std::sin(b * 7)); };
    for (auto& v : M.v) { f32 a = v.p[u], b = v.p[w], z = off(a, b), du = (off(a + .02f, b) - z) / .02f, dw = (off(a, b + .02f) - z) / .02f; V3 n = nOf(v); n[u] -= du * n[thin]; n[w] -= dw * n[thin]; v.nrm = packN(norm(n, nOf(v))); f32 cos_ = 1 / std::sqrt(1 + du * du + dw * dw); v.p[thin] += z; v.p[u] = at[u] + (a - at[u]) * mix(1.f, cos_, .6f); v.p[w] = at[w] + (b - at[w]) * mix(1.f, cos_, .6f); }
    return finish(S.material ? S.material : look);
}
u32 chunkModel(std::span<const std::pair<V3, Pose>> parts, u32 material) { M.clear(1); f32 u = 0; for (auto& [h, at] : parts) box(h, at, {u += .37f, u * .7f}); return finish(material); }
u32 rodModel(f32 length, f32 d, u32 material, u32 seed) { M.clear(1); tube(length, d * .5f, {}, seed, true, {}); return finish(material); }
// --- scanned things that lie in the packs already (tools/cook_props.py, cook_guns.py: the kit): turned and scaled so that they fill the box the rules know
static const struct { const char *kind, *model; } worn[] = {{"barrel", "prop/drum"}, {"fuelcan", "prop/jerry"}, {"tyre", "prop/tyre"}, {"net", "kit/mistnet"}, {"foil", "kit/foil"}, {"bandage", "kit/bandage"}, {"radio", "kit/radio"}, {"flashlight", "kit/lamp"}, {"charge", "kit/charge"}, {"pliers", "kit/tools"}, {"axe", "gun/felling"}, {"genset", "prop/smallgen"}};
static bool wear(Kind_& k) {
    std::string file = std::string("thing/") + k.key; if (!pack::has("model/" + file + ".lfm")) { file.clear(); for (auto& w : worn) if (!strcmp(w.kind, k.key) && pack::has("model/" + std::string(w.model) + ".lfm")) file = w.model; } if (file.empty()) return false; u32 m = res::model(file); if (!m) return false;
    V3 have = res::get(m).box.half() * 2, mid = res::get(m).box.mid(); if (have.x < 1e-4f || have.y < 1e-4f || have.z < 1e-4f) return false; static const int order[6][3] = {{0, 1, 2}, {2, 1, 0}, {0, 2, 1}, {1, 0, 2}, {1, 2, 0}, {2, 0, 1}}; f32 best = 1e9f, scale = 1; int pick = 0;
    for (int o = 0; o < 6; o++) { f32 r[3], g = 1; for (int a = 0; a < 3; a++) { r[a] = k.size[a] / have[order[o][a]]; g *= r[a]; } g = std::cbrt(g); f32 off = o ? .2f : 0; for (f32 q : r) off += std::fabs(std::log(q / g)); if (off < best) { best = off; pick = o; scale = g; } }
    V3 e[3]; for (int a = 0; a < 3; a++) { e[order[pick][a]] = {}; e[order[pick][a]][a] = 1; } /* axis `order[a]` of the model lies along axis a of the thing */ if (dot(cross(e[0], e[1]), e[2]) < 0) e[2] = -e[2];
    Quat q = fromTo({1, 0, 0}, e[0]); V3 y = rot(q, {0, 1, 0}); f32 a = std::atan2(dot(cross(y, e[1]), e[0]), dot(y, e[1])); q = norm(axisAngle(e[0], a) * q); k.worn = true; k.fit = clampf(scale, .25f, 4); k.seat = {rot(q, mid * -k.fit), q}; k.models.push_back(m); return true;
}
// --- the words of a form
void buildKinds() {
    static bool done = false; for (auto& k : kinds()) {
        if (!done) { k.solid.clear(); }
        k.models.clear(); Box all; std::vector<std::pair<std::string, Mesh>> by; const char* s = k.form; std::vector<phys::Shape> solid;
        auto word = [&] { while (*s == ' ') s++; const char* a = s; while (*s && *s != ' ') s++; return std::string(a, s); }; auto num = [&] { return (f32)atof(word().c_str()); };
        auto into = [&](const std::string& look) { for (auto& b : by) if (b.first == look) { std::swap(M, b.second); return; } by.push_back({look, {}}); std::swap(M, by.back().second); M.clear(lookMetres(look.c_str())); }; auto back = [&](const std::string& look) { for (auto& b : by) if (b.first == look) std::swap(M, b.second); };
        while (*s) { std::string w = word(); if (w.empty()) break; if (w == ";") continue; phys::Shape p; f32 u = (f32)solid.size() * .37f;
            if (w == "b") { V3 z{num(), num(), num()}; V3 at{num(), num(), num()}; std::string l = word(); into(l); box(z * .5f, {at, {}}, {u, u}); back(l); p.t = phys::Shape::Box; p.half = z * .5f; p.at.p = at; all.add(at - z * .5f); all.add(at + z * .5f); }
            else if (w == "c") { f32 len = num(), d = num(); std::string a = word(); V3 at{num(), num(), num()}; std::string l = word(); Quat q = a == "x" ? axisAngle({0, 1, 0}, PI / 2) : a == "y" ? axisAngle({1, 0, 0}, PI / 2) : Quat{}; into(l); tube(len, d * .5f, {at, q}, 1, false, {u, u}); back(l); p.t = phys::Shape::Cylinder; p.r = d * .5f; p.half = {d * .5f, len * .5f, d * .5f}; p.at = {at, a == "x" ? axisAngle({0, 0, 1}, PI / 2) : a == "y" ? Quat{} : axisAngle({1, 0, 0}, PI / 2)}; V3 e = a == "x" ? V3{len, d, d} : a == "y" ? V3{d, len, d} : V3{d, d, len}; all.add(at - e * .5f); all.add(at + e * .5f); }
            else if (w == "r") { f32 len = num(), d = num(); u32 seed = (u32)num(); std::string l = word(); f32 turn = solid.empty() ? 0.f : (f32)seed * 1.3f; Pose at{{0, d * .8f * solid.size(), 0}, axisAngle({0, 1, 0}, len < .7f ? turn : 0)}; into(l); tube(len, d * .5f, at, seed, true, {u, u}); back(l); p.half = {d * .42f, len * .5f, d * .42f} /* edges, not a smooth round: a crooked stick lies still on a slope, a perfect cylinder rolls to the valley */; p.at = {at.p, at.q * axisAngle({1, 0, 0}, PI / 2)}; all.add(V3{-d, -d, -len} * .5f); all.add(V3{d, d, len} * .5f + at.p); }
            else if (w == "s") { V3 z{num(), num(), num()}; u32 seed = (u32)num(); std::string l = word(); into(l); lumpInto(z * .5f, {}, seed, k.mat == Mat::Flesh ? .04f : .2f); back(l); if (std::min({z.x, z.y, z.z}) > .7f * std::max({z.x, z.y, z.z})) { p.t = phys::Shape::Ball; p.r = (z.x + z.y + z.z) / 6; } else p.half = z * .45f; all.add(z * -.5f); all.add(z * .5f); }
            else if (w == "t") { f32 D = num(), d = num(); std::string l = word(); V3 at{num(), num(), num()}; into(l); ring(D, d, {at, {}}); back(l); p.t = phys::Shape::Cylinder; p.r = D * .5f; p.half = {D * .5f, d * .5f, D * .5f}; p.at.p = at; all.add(at - V3{D, d, D} * .5f); all.add(at + V3{D, d, D} * .5f); }
            else { WARN("matter: %s: unknown word %s", k.key, w.c_str()); break; }
            solid.push_back(p); }
        V3 mid = all.mid(); if (!done) { k.size = all.half() * 2; for (auto& p : solid) p.at.p = p.at.p - mid; k.solid = std::move(solid); }
        if (wear(k)) continue;                                              // a scanned one, if the packs have it
        for (auto& b : by) { std::swap(M, b.second); for (auto& v : M.v) v.p = v.p - mid; k.models.push_back(finish(matNamed(b.first.c_str()), false)); std::swap(M, b.second); }
    }
    done = true;
}
}
