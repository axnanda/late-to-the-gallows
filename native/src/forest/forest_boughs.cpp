// Two things the shapes of data/forest/mesh.bin lack, mended while the wood loads.
// Bark: on most stems the picture of the bark ran half way round and back again, so that every trunk was its own mirror image about a line up the middle; unfold() leads it once round.
// Dead wood on living trees: a trunk in a dense stand carries its old lower boughs for decades, dry, grey, broken off at all lengths. The shapes in data/forest/mesh.bin have none, their stems are bare as poles up to the crown.
// Grown onto the two nearest levels while the wood loads.
#include "grower.h"
#include "../core/log.h"
#include <unordered_map>
#include <vector>
namespace forest {
namespace {
struct Ring { V3 mid; f32 r = 0; };
V3 normalOf(const Corner& a) { f32 x = std::max(-1.f, a.n[0] / 127.f), y = std::max(-1.f, a.n[1] / 127.f), z = 1 - std::abs(x) - std::abs(y), t = std::max(-z, 0.f); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; return norm(V3{x, y, z}); }
// where the stem runs: its middle and radius every half metre, read off the thickest corners of the bark
std::vector<Ring> stemOf(const Grower& g, const u32* lod) {
    constexpr u32 N = 48; std::vector<Ring> s(N); std::vector<u32> n(N, 0); auto bin = [](const Corner& c) { return u32(std::clamp(c.p[1] / 512, 0, 47)); }; u64 end = u64(lod[0]) + lod[1]; if (end > g.ix.size()) return {};
    for (u64 i = lod[0]; i < end; i++) { auto& c = g.v[g.ix[i]]; if (c.kind >= 1 && c.kind <= 8) s[bin(c)].r = std::max(s[bin(c)].r, c.rad / 16384.f); }
    for (u64 i = lod[0]; i < end; i++) { auto& c = g.v[g.ix[i]]; u32 b = bin(c); f32 r = c.rad / 16384.f; if (c.kind < 1 || c.kind > 8 || r < s[b].r * .8f) continue; V3 q = V3{c.p[0] / 2048.f, c.p[1] / 1024.f, c.p[2] / 2048.f} - normalOf(c) * r; s[b].mid = s[b].mid + q; n[b]++; }
    for (u32 b = 0; b < N; b++) if (n[b]) s[b].mid = s[b].mid * (1.f / f32(n[b]));
    for (u32 b = 1; b < N; b++) if (!n[b] || s[b].r < s[b - 1].r * .45f) s[b] = {s[b - 1].mid + V3{0, .5f, 0}, s[b - 1].r * .97f};   // a gap between two rings of the shape: straight on
    return s;
}
Ring at(const std::vector<Ring>& s, f32 y) { f32 f = std::clamp(y * 2 - .5f, 0.f, f32(s.size()) - 1.01f); u32 k = (u32)f; f -= f32(k); return {{mix(s[k].mid.x, s[k + 1].mid.x, f), y, mix(s[k].mid.z, s[k + 1].mid.z, f)}, mix(s[k].r, s[k + 1].r, f)}; }
}
u32 unfold(std::vector<Kind>& kinds, std::vector<u8>& vs, std::vector<u32>& ix) {
    std::vector<Corner> v(vs.size() / 20); memcpy(v.data(), vs.data(), v.size() * 20); const size_t had = v.size(); u32 mended = 0; auto P = [&](u32 i) { auto& c = v[i]; return V3{c.p[0] / 2048.f, c.p[1] / 1024.f, c.p[2] / 2048.f}; };
    std::vector<u32> up(had); struct Part { f32 lo = 9, hi = -9, r = 0; u32 n = 0, back = 0; }; std::vector<Part> part(had); std::vector<u8> side; std::unordered_map<u64, u32> made; auto top = [&](u32 a) { while (up[a] != a) a = up[a] = up[up[a]]; return a; };
    for (u32 k = 0; k < 29 && k < kinds.size(); k++) for (u32 l = 0; l < 3; l++) {
        auto* q = kinds[k].lod[l]; if (u64(q[0]) + q[1] > ix.size() || (l && q[0] == kinds[k].lod[l - 1][0])) continue; u32 from = q[0], n = q[1] / 3; bool ok = true; for (u32 i = 0; i < n * 3; i++) ok &= ix[from + i] < had; if (!ok) continue;
        for (u32 i = 0; i < n * 3; i++) up[ix[from + i]] = ix[from + i], part[ix[from + i]] = {}; for (u32 t = 0; t < n; t++) for (u32 j = 1; j < 3; j++) up[top(ix[from + t * 3 + j])] = top(ix[from + t * 3]);
        side.assign(n, 0); for (u32 t = 0; t < n; t++) { // a triangle whose picture is turned over lies on the way back
            u32 a = ix[from + t * 3], b = ix[from + t * 3 + 1], c = ix[from + t * 3 + 2]; V3 e1 = P(b) - P(a), e2 = P(c) - P(a); auto U = [&](u32 i) { return f32(v[i].uv[0]) * (8 / 65535.f); }; auto V = [&](u32 i) { return f32(v[i].uv[1]) * (34 / 65535.f); }; f32 u1 = U(b) - U(a), v1 = V(b) - V(a), u2 = U(c) - U(a), v2 = V(c) - V(a), det = u1 * v2 - v1 * u2; if (std::abs(det) < 1e-9f) continue; f32 way = dot(cross((e1 * v2 - e2 * v1) * (1 / det), (e2 * u1 - e1 * u2) * (1 / det)), normalOf(v[a]) + normalOf(v[b]) + normalOf(v[c])); side[t] = way < 0;
            auto& p = part[top(a)]; p.n++; p.back += side[t]; for (u32 i : {a, b, c}) { p.lo = std::min(p.lo, U(i)); p.hi = std::max(p.hi, U(i)); p.r = std::max(p.r, v[i].rad / 16384.f); } }
        made.clear(); for (u32 t = 0; t < n; t++) { auto p = part[top(ix[from + t * 3])]; if (p.r < .05f || p.back * 4 < p.n || p.back * 4 > p.n * 3 || p.hi - p.lo < .02f) continue; f32 half = p.hi - p.lo, much = half > .35f ? .5f / half : 1;   // once round is one whole picture where the stem is thick enough for it
            for (u32 j = 0; j < 3; j++) { u32 i = ix[from + t * 3 + j]; u64 key = u64(i) << 1 | side[t]; auto [it, fresh] = made.try_emplace(key, (u32)v.size()); if (fresh) { Corner c = v[i]; f32 u = f32(c.uv[0]) * (8 / 65535.f), d = (p.hi - u) * much; u = p.hi + (side[t] ? d : -d); c.uv[0] = (u16)std::clamp(std::lround(u * (65535 / 8.f)), 0l, 65535l); v.push_back(c); } ix[from + t * 3 + j] = it->second; } }
        mended += !made.empty();
    }
    vs.resize(v.size() * 20); memcpy(vs.data(), v.data(), vs.size()); LOG("wood: bark led once round on %u stems, %zu corners more", mended, v.size() - had); return mended;
}
void deadBoughs(std::vector<Kind>& kinds, std::vector<u8>& vs, std::vector<u32>& ix) {
    Grower g{kinds, {}, ix, {}, {}}; g.v.resize(vs.size() / 20); memcpy(g.v.data(), vs.data(), g.v.size() * 20); size_t had = ix.size(), more = 0, most = 0;
    for (u32 k = 0; k < 27 && k < kinds.size(); k++) {
        if (k == 24) continue; /* a dead trunk already */ auto& K = kinds[k]; bool green = k < 8 || k == 26, pine = k == 6 || k == 7; auto stem = stemOf(g, K.lod[0]); if (stem.empty()) continue; f32 from = green ? .9f : 1.7f, to = green ? std::max(K.lo, K.H * .30f) + 1.5f : K.lo * 1.05f; to = std::min(to, 14.f); if (to < from + 1) continue;
        for (u32 l = 0; l < 2; l++) {
            g.begin(7700 + k * 17); u32 n = green ? std::min(34u, u32((to - from) * (pine ? 3.6f : 5.f))) : std::min(12u, u32((to - from) * 1.15f)); f32 a = 0;
            for (u32 i = 0; i < n; i++) {
                f32 t = (f32(i) + g.r.f()) / f32(n), y = mix(from, to, t); if (pine) y = from + std::floor((y - from) / .62f) * .62f + g.r.range(-.04f, .04f); /* whorls: a ring of boughs for each year */ a += 2.4f + g.r.range(-.5f, .5f); Ring q = at(stem, y); if (q.r < .02f) continue;
                bool long_ = g.r.chance(green ? .30f + .45f * t : .30f); f32 L = long_ ? g.r.range(.7f, green ? 1.3f + 1.1f * t : 2.1f) : g.r.range(.07f, .42f), el = green ? g.r.range(-.35f, .30f) : g.r.range(0, .7f), droop = green ? g.r.range(.15f, .65f) : g.r.range(-.2f, .5f), r0 = std::min(q.r * .30f, .005f + .0062f * L + g.r.range(0, .005f)); f32 rnd = g.r.f(); u32 seedOf = (u32)(g.r.f() * 65535);
                if (l && !long_) continue; Rng own(seedOf * 31 + 7); V3 p[5]; u32 m = l ? 3 : long_ ? 4 : 2; f32 e = el, w = a; p[0] = q.mid + V3{std::cos(a), 0, std::sin(a)} * (q.r * .6f); f32 step = (L + q.r * .4f) / f32(m - 1); for (u32 j = 1; j < m; j++) { p[j] = p[j - 1] + V3{std::cos(w) * std::cos(e), std::sin(e), std::sin(w) * std::cos(e)} * step; e -= droop / f32(m - 1); if (!l) w += own.range(-.28f, .28f), e += own.range(-.14f, .14f); }
                g.tube(p, m, l ? r0 * 1.25f : r0, long_ ? r0 * .22f : r0 * .7f, 3, 5, .01f, .05f + .10f * L, rnd); if (l || !long_) continue;
                for (u32 b = 0, nb = 1 + u32(own.f() * (green ? 3 : 2.5f)); b < nb; b++) { u32 j = b % 3; f32 u = own.f(), side = (b & 1 ? 1.f : -1.f) * own.range(.45f, 1.05f), len_ = L * own.range(.14f, .42f), up = own.range(-.35f, .30f); V3 s[3]; s[0] = mix(p[j], p[j + 1], u); for (u32 c = 1; c < 3; c++) { s[c] = s[c - 1] + V3{std::cos(a + side), up, std::sin(a + side)} * (len_ * .5f); side += own.range(-.3f, .3f); up -= .12f; } g.tube(s, 3, r0 * .42f, r0 * .12f, 3, 5, .05f + .06f * L, .10f + .12f * L, rnd); }
            }
            auto* q = K.lod[l]; if (g.wood.empty() || u64(q[0]) + q[1] > ix.size()) continue; std::vector<u32> old(ix.begin() + q[0], ix.begin() + q[0] + q[1]); u32 a0 = (u32)ix.size(); ix.insert(ix.end(), old.begin(), old.end()); ix.insert(ix.end(), g.wood.begin(), g.wood.end()); q[0] = a0; q[1] = (u32)ix.size() - a0; more += g.wood.size() / 3; if (!l) most = std::max(most, g.wood.size() / 3);
        }
    }
    vs.resize(g.v.size() * 20); memcpy(vs.data(), g.v.data(), vs.size()); LOG("wood: dead boughs on the stems: %zu triangles in all shapes, at most %zu on a tree near by, %zu KB of order", more, most, (ix.size() - had) * 4 / 1024);
}
}
