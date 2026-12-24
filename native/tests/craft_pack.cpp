#include "test.h"
#include "../src/core/clock.h"
#include "../src/core/jobs.h"
#include "../src/core/pack.h"
#include "../src/core/rng.h"
#include <algorithm>
#include <cstdio>
#include <cstring>
// A small, simple LZ4 writer, only to have something to read back
static std::vector<u8> squeeze(const std::vector<u8>& in) {
    std::vector<u8> o; std::vector<i64> last(1 << 16, -1); size_t n = in.size(), a = 0, i = 0;
    auto put = [&](size_t lit, size_t match, size_t off) { u32 l = u32(std::min<size_t>(lit, 15)), m = match ? u32(std::min<size_t>(match - 4, 15)) : 0; o.push_back(u8(l << 4 | m)); auto more = [&](size_t x) { for (x -= 15; x >= 255; x -= 255) o.push_back(255); o.push_back(u8(x)); }; if (l == 15) more(lit); o.insert(o.end(), in.begin() + i64(a), in.begin() + i64(a + lit)); if (match) { o.push_back(u8(off)); o.push_back(u8(off >> 8)); if (m == 15) more(match - 4); } };
    while (i + 12 < n) { u32 v; memcpy(&v, &in[i], 4); u32 h = (v * 2654435761u) >> 16; i64 c = last[h]; last[h] = i64(i); if (c >= 0 && i - size_t(c) < 65536 && !memcmp(&in[size_t(c)], &in[i], 4)) { size_t k = 4; while (i + k + 5 < n && in[size_t(c) + k] == in[i + k]) k++; put(i - a, k, i - size_t(c)); i += k; a = i; } else i++; }
    put(n - a, 0, 0); return o;
}
static std::vector<u8> sample(Rng& r, size_t n, int kind) { std::vector<u8> v(n); for (size_t i = 0; i < n; i++) v[i] = kind == 0 ? u8(r.u()) : kind == 1 ? u8(i / 700) : kind == 2 ? u8("the forest at night "[i % 20]) : i > 40 && r.chance(.93f) ? v[i - 1 - (i / 512) % 40] : u8(r.below(9)); return v; }
TEST("pack: LZ4 blocks come back as they were") { Rng r(7); for (int kind = 0; kind < 4; kind++) for (size_t n : {size_t(1), size_t(5), size_t(17), size_t(64), size_t(1000), size_t(70001), size_t(400000)}) { auto a = sample(r, n, kind), z = squeeze(a); std::vector<u8> b(n + 64, 0xcd); EXPECT(pack::unpack(z, {b.data(), n})); EXPECT(!memcmp(a.data(), b.data(), n)); bool clean = true; for (size_t i = n; i < b.size(); i++) clean &= b[i] == 0xcd; EXPECT(clean); } }
TEST("pack: broken data never writes past the end") { Rng r(9); auto a = sample(r, 6000, 3), z = squeeze(a); bool clean = true; u32 taken = 0; for (int k = 0; k < 4000; k++) { auto y = z; for (u32 i = 0, c = 1 + r.below(5); i < c; i++) y[r.below((u32)y.size())] = u8(r.u()); if (r.chance(.3f)) y.resize(1 + r.below((u32)y.size() - 1)); std::vector<u8> b(a.size() + 64, 0xcd); taken += pack::unpack(y, {b.data(), a.size()}); for (size_t i = a.size(); i < b.size(); i++) clean &= b[i] == 0xcd; } EXPECT(clean); EXPECT(taken < 4000); }
TEST("pack: speed of unpacking") { Rng r(3); auto a = sample(r, 8 << 20, 3), z = squeeze(a); std::vector<u8> b(a.size()); f64 best = 1e9; for (int i = 0; i < 8; i++) { f64 t = clk::now(); EXPECT(pack::unpack(z, b)); best = std::min(best, clk::now() - t); } printf("   %.0f MB/s from %.0f %%\n", f64(a.size()) / 1e6 / best, 100. * f64(z.size()) / f64(a.size())); }
static u8 part_[4];
TEST("pack: everything there can be read, from several threads, whole and in parts") {
    auto names = pack::list(""); std::atomic<u64> bytes{0}; std::atomic<u32> bad{0}; f64 t = clk::now();
    jobs::each((u32)names.size(), 1, [&](u32 a, u32 b) { for (; a < b; a++) { auto f = pack::find(names[a]); size_t n = f.bytes.size(); if (!f && pack::size(names[a])) { bad++; continue; } if (n != pack::size(names[a])) bad++; bytes += n; for (size_t k : {size_t(1), size_t(32), size_t(5000), size_t(65536)}) if (k <= n) { std::vector<u8> h(k); if (!pack::into(names[a], 0, h.data(), k) || memcmp(h.data(), f.bytes.data(), k)) bad++; }  if (n > 100) { u8 part[64]; size_t at = (n * 7 / 11) - 32; if (!pack::into(names[a], at, part, 64) || memcmp(part, f.bytes.data() + at, 64)) bad++; } if (pack::into(names[a], n, part_ + 0, 1)) bad++; } });
    t = clk::now() - t; EXPECT(bad == 0); if (names.size()) printf("   %zu files, %.0f MB in %.2f s\n", names.size(), f64(bytes) / 1e6, t);
}
#if !defined(_WIN32)
TEST("pack: no file view is ever used, a file read once stays right after all others were read") {   // a console gives about 1 GiB of views in all: the packs must not need one
    auto names = pack::list(""); if (names.empty()) return; auto first = pack::find(names[0]); std::vector<u8> was(first.bytes.begin(), first.bytes.end()); u64 before = pack::bytesRead(); size_t n = 0;
    for (size_t i = 0; i < names.size(); i += std::max<size_t>(1, names.size() / 200)) { auto f = pack::find(names[i]); n += f.bytes.size(); } EXPECT(pack::bytesRead() > before || !n); EXPECT(std::equal(was.begin(), was.end(), first.bytes.begin(), first.bytes.end()));
    u32 views = 0; if (FILE* m = fopen("/proc/self/maps", "r")) { char line[1024]; while (fgets(line, sizeof line, m)) views += strstr(line, ".pack") != nullptr; fclose(m); } EXPECT(views == 0);
}
#endif
