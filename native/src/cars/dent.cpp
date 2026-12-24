// Sheet metal that gives way: every type stands in the valley once, so its own net is bent and sent to the chip again. The untouched net is kept for the next evening.
#include "full.h"
#include "../core/pack.h"
#if __has_include("../render/json.h")
#include "../render/json.h"
#define CARS_JSON 1
#endif
namespace cars {
struct Shell { std::vector<res::Vtx> now, whole; std::vector<u8> piece /* 255: glass, wheels, needles: never bent */; u32 first = 0; bool bent = false; u32 owner = NONE; };
static std::unordered_map<u32, Shell> shells;
static V3 unpackN(u32 n) { f32 x = i16(n & 0xffff) / 32767.f, y = i16(n >> 16) / 32767.f, z = 1 - std::abs(x) - std::abs(y); if (z < 0) { f32 a = x; x = (1 - std::abs(y)) * (a >= 0 ? 1.f : -1.f); y = (1 - std::abs(a)) * (y >= 0 ? 1.f : -1.f); } return norm(V3{x, y, z}); }
static u32 packN(V3 n) { f32 s = std::abs(n.x) + std::abs(n.y) + std::abs(n.z); f32 x = n.x / s, y = n.y / s; if (n.z < 0) { f32 a = x; x = (1 - std::abs(y)) * (a >= 0 ? 1.f : -1.f); y = (1 - std::abs(a)) * (y >= 0 ? 1.f : -1.f); } auto q = [](f32 v) { return u32(u16(i16(std::lround(clampf(v, -1, 1) * 32767)))); }; return q(x) | q(y) << 16; }
static void send(Shell& s, u32 a, u32 b) { if (b > a) gpu::fill(res::vertices(), {(const u8*)(s.now.data() + a), size_t(b - a) * sizeof(res::Vtx)}, u64(s.first + a) * sizeof(res::Vtx)); }
void shellStart(u32 i) {
    Full& f = fulls()[i]; f.dents.clear(); if (f.box || !f.model) return; auto it = shells.find(f.model); if (it != shells.end()) { auto& s = it->second; if (s.bent) { s.now = s.whole; send(s, 0, (u32)s.now.size()); s.bent = false; } if (s.owner == NONE) s.owner = i; return; }
#ifdef CARS_JSON
    auto& m = res::get(f.model); auto file = pack::find("model/" + m.name + ".lfm"); if (!file || file.bytes.size() < 16 || !m.vertexCount) return; auto* d = file.bytes.data(); u32 n; memcpy(&n, d + 4, 4); size_t at = (8 + 8 * size_t(n) + 15) & ~size_t(15); std::span<const u8> vtx, idx, part, piec; for (u32 k = 0; k < n && n < 64; k++) { u32 size; memcpy(&size, d + 12 + 8 * k, 4); if (at + size > file.bytes.size()) return; std::span<const u8> b{d + at, size}; if (!memcmp(d + 8 + 8 * k, "VTX_", 4)) vtx = b; else if (!memcmp(d + 8 + 8 * k, "IDX_", 4)) idx = b; else if (!memcmp(d + 8 + 8 * k, "PART", 4)) part = b; else if (!memcmp(d + 8 + 8 * k, "PIEC", 4)) piec = b; at += (size + 15) & ~size_t(15); }
    if (vtx.size() / 28 != m.vertexCount) return; Shell s; s.first = m.firstVertex; s.owner = i; s.whole.resize(m.vertexCount); memcpy(s.whole.data(), vtx.data(), vtx.size()); s.now = s.whole; s.piece.assign(m.vertexCount, 255); std::vector<u8> of(part.size() / 12, 255); auto js = json::read(std::string_view{(const char*)piec.data(), piec.size()}); u32 q = 0;
    for (auto& x : js.v) { std::string name = q < m.pieces.size() ? m.pieces[q].name : std::string(); bool stiff = name.starts_with("hub") || name.starts_with("glass") || name == "windshield" || name.starts_with("needle") || name == "steer" || name == "cab" || name == "rear" || q > 250; if (!stiff) { auto& ls = x["lods"]; auto mark = [&](u32 a, u32 c) { for (u32 k = a; k < a + c && k < of.size(); k++) of[k] = (u8)q; }; if (ls.size()) for (auto& l : ls.v) mark(l[(size_t)0].uns(), l[(size_t)1].uns()); else mark(x["first"].uns(), x["count"].uns()); } q++; }
    auto* ix = (const u32*)idx.data(); size_t ni = idx.size() / 4; for (size_t p = 0; p < of.size(); p++) if (of[p] != 255) { u32 r[3]; memcpy(r, part.data() + p * 12, 12); for (size_t k = r[0]; k < size_t(r[0]) + r[1] && k < ni; k++) if (ix[k] < s.piece.size()) s.piece[ix[k]] = of[p]; } shells.emplace(f.model, std::move(s));
#endif
}
static f32 lump(V3 p, f32 k) { return std::sin(p.x * 11 * k + p.z * 7 * k + 1.3f) * std::sin(p.y * 13 * k - p.x * 5 * k) * .6f + std::sin(p.z * 23 * k + p.y * 17 * k) * .4f; }
void dent(u32 i, V3 at, V3 dir, f32 depth, f32 r) { // own frame; dir: which way the metal goes
    Full& f = fulls()[i]; if (depth < .012f) return; if (f.dents.size() < 24) f.dents.push_back({at, dir, depth, r}); auto it = shells.find(f.model); if (it == shells.end() || it->second.owner != i) return; Shell& s = it->second; auto& m = res::get(f.model); s.bent = true; u32 a = NONE, last = 0;
    for (u32 k = 0; k < s.now.size(); k++) { u32 p = s.piece[k]; if (p == 255 || p >= m.pieces.size()) continue; auto& v = s.now[k]; const Pose& rest = m.pieces[p].rest; V3 q = rest * v.p, o = rest * s.whole[k].p, d = q - at; f32 e = len2(d) / (r * r); if (e >= 1) continue; f32 w = sq(1 - e), l = lump(o, 1), push = depth * w * (.78f + .42f * l); V3 to = q + dir * push + V3{lump(o, 1.7f), lump(o, 2.1f), lump(o, 1.3f)} * (depth * w * .16f); V3 off = to - o; if (f32 t = len(off); t > .60f) to = o + off * (.60f / t);
        V3 n = rot(rest.q, unpackN(v.nrm)), grad = d * (-4 * (1 - e) / (r * r) * depth); n = norm(n - grad * dot(dir, n) + V3{lump(o, 2.3f), lump(o, 1.9f), lump(o, 2.7f)} * (.55f * w * clampf(depth * 7)), n); Pose inv = inverse(rest); v.p = inv * to; v.nrm = packN(rot(inv.q, n)); u32 g = v.col >> 8 & 0xff; g = u32(f32(g) * (1 - .5f * w * clampf(depth * 8))); v.col = (v.col & ~0xff00u) | g << 8; if (a != NONE && k - last > 256) { send(s, a, last + 1); a = NONE; } if (a == NONE) a = k; last = k; }
    if (a != NONE) send(s, a, last + 1);
}
// 196 kJ (2 t at 50 km/h) are half a metre round a tree; more energy never less, and never past the engine
f32 crush(f32 joule) { return .8f * (1 - std::exp(-.07f * std::sqrt(std::max(joule, 0.f) / 1000))); }
f32 rebound(f32 v) { return v <= 0 ? 0 : v * .32f / (1 + v * .32f); }
f32 trunkJoule(f32 r) { return 3e7f /* the same number stands in matter::chop */ * r * r * r; }
// Own frame. at: on the skin, dir: level, into the car. What lies before the trunk is pushed back as far as the trunk comes in, beside it the metal trails in a curve; behind it everything is folded into what is left of the zone
void wrap(u32 i, V3 at, V3 dir, f32 depth, f32 r) {
    Full& f = fulls()[i]; if (depth < .02f) return; depth = std::min(depth, .75f); if (f.dents.size() < 24) f.dents.push_back({at, dir, depth, r}); auto it = shells.find(f.model); if (it == shells.end() || it->second.owner != i) return; Shell& s = it->second; auto& m = res::get(f.model); s.bent = true; u32 a = NONE, last = 0; V3 side = norm(cross({0, 1, 0}, dir)); f32 L = .75f + depth * 1.1f, trail = .16f + depth * .42f; r = std::max(r, .05f);
    auto in = [&](f32 b) { b = std::fabs(b); f32 d = b < r ? depth - r + std::sqrt(r * r - b * b) : (depth - r) * std::exp(-(b - r) / trail); if (depth < r && b >= r) d = 0; return std::max(d, 0.f); };
    for (u32 k = 0; k < s.now.size(); k++) { u32 p = s.piece[k]; if (p == 255 || p >= m.pieces.size()) continue; auto& v = s.now[k]; const Pose& rest = m.pieces[p].rest; V3 q = rest * v.p, o = rest * s.whole[k].p, d = q - at; f32 x = dot(d, dir), b = dot(d, side); if (x > L || x < -.5f) continue; f32 D = in(b); if (D < .004f) continue; f32 w = clampf(1 - std::max(x, 0.f) / L), slope = (in(b + .01f) - D) / .01f, fold = std::sin(PI * clampf(x / L)) * D, l = lump(o, 1); bool lid = m.pieces[p].name == "hood";
        V3 to = q + dir * (D * w) + V3{0, fold * (lid ? .62f : .10f), 0} + V3{lump(o, 1.7f), lump(o, 2.1f) * .7f, lump(o, 1.3f)} * (D * .10f * std::sin(PI * clampf(.15f + x / L))) + side * (b > 0 ? 1.f : -1.f) * (fold * .10f * l); V3 off = to - o; if (f32 t = len(off); t > .80f) to = o + off * (.80f / t); V3 n = rot(rest.q, unpackN(v.nrm)); f32 na = dot(n, dir); n = norm(n - (side * (slope * w) - dir * (D / L)) * (na / std::max(.25f, 1 - D / L)) + V3{lump(o, 2.3f), lump(o, 1.9f), lump(o, 2.7f)} * (.9f * clampf(D * 2.5f) * (.3f + w * .7f)), n);
        Pose inv = inverse(rest); v.p = inv * to; v.nrm = packN(rot(inv.q, n)); u32 g = v.col >> 8 & 0xff; g = u32(f32(g) * (1 - .6f * w * clampf(D * 4))); v.col = (v.col & ~0xff00u) | g << 8; if (a != NONE && k - last > 256) { send(s, a, last + 1); a = NONE; } if (a == NONE) a = k; last = k; }
    if (a != NONE) send(s, a, last + 1);
}
void shellStop() { for (auto& [id, s] : shells) s.owner = NONE; }
}
