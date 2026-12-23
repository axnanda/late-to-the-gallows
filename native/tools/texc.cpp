// Pictures for the chip, used by tools/cooklib.py (as a shared library, together with tools/meshc.cpp).
// Mips: colour is averaged as light, normals are averaged and made unit length again, roughness grows where the normals below it disagree (so far away nothing sparkles), holes keep their covered share.
// BC7 by bc7enc (Rich Geldreich, MIT or public domain); BC4, BC5 and BC6H by ourselves.
#include "third/bc7enc/bc7enc.h"
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <thread>
#include <vector>
#if defined(_WIN32)
#define API extern "C" __declspec(dllexport)
#else
#define API extern "C"
#endif
using u8 = uint8_t; using u16 = uint16_t; using u32 = uint32_t; using u64 = uint64_t;
template <class F> static void rows(int n, int threads, F f) {
    if (threads <= 1 || n < 8) { for (int i = 0; i < n; i++) f(i); return; }
    std::atomic<int> next{0}; std::vector<std::thread> t; for (int k = 0; k < threads; k++) t.emplace_back([&] { for (int i; (i = next++) < n;) f(i); }); for (auto& x : t) x.join();
}
// ---- BC4: one channel, 8 or 6 steps
static u64 bc4Pick(const float* v, int a, int b, float& err) {      // a > b: 8 steps; a <= b: 6 steps, 0 and 255
    float p[8]; p[0] = (float)a; p[1] = (float)b; if (a > b) for (int i = 1; i < 7; i++) p[i + 1] = (a * (7 - i) + b * i) / 7.f; else { for (int i = 1; i < 5; i++) p[i + 1] = (a * (5 - i) + b * i) / 5.f; p[6] = 0; p[7] = 255; }
    u64 r = (u64)a | (u64)b << 8; err = 0; for (int i = 0; i < 16; i++) { int k = 0; float e = 1e9f; for (int j = 0; j < 8; j++) { float d = (v[i] - p[j]) * (v[i] - p[j]); if (d < e) { e = d; k = j; } } err += e; r |= (u64)k << (16 + 3 * i); } return r;
}
static u64 bc4(const float* v, bool best) {
    float lo = 255, hi = 0, lo2 = 255, hi2 = 0; for (int i = 0; i < 16; i++) { lo = std::min(lo, v[i]); hi = std::max(hi, v[i]); if (v[i] > 1.5f && v[i] < 253.5f) { lo2 = std::min(lo2, v[i]); hi2 = std::max(hi2, v[i]); } }
    int a = (int)std::ceil(hi), b = (int)std::floor(lo); if (a == b) { if (a < 255) a++; else b--; } float e; u64 r = bc4Pick(v, a, b, e);
    auto better = [&](int x, int y) { x = std::clamp(x, 0, 255); y = std::clamp(y, 0, 255); if (x <= y) return false; float q; u64 s = bc4Pick(v, x, y, q); if (q < e) { e = q; r = s; a = x; b = y; return true; } return false; };
    if (e > 1) {
        for (int it = 0; it < (best ? 3 : 1); it++) {               // straight line through the chosen steps
            double aa = 0, ab = 0, bb = 0, av = 0, bv = 0; for (int i = 0; i < 16; i++) { int k = (int)(r >> (16 + 3 * i)) & 7; double t = k == 0 ? 0 : k == 1 ? 1 : (k - 1) / 7.0, s = 1 - t; aa += s * s; ab += s * t; bb += t * t; av += s * v[i]; bv += t * v[i]; }
            double det = aa * bb - ab * ab; if (std::fabs(det) < 1e-9) break; if (!better((int)std::lround((av * bb - bv * ab) / det), (int)std::lround((bv * aa - av * ab) / det))) break;
        }
        if (best) for (int go = 0; go < 4; go++) { bool any = false; for (int d : {1, -1}) { any |= better(a + d, b); any |= better(a, b + d); } if (!any) break; }
        if (hi2 >= lo2 && (lo < 1.5f || hi > 253.5f)) { int x = (int)std::floor(lo2), y = (int)std::ceil(hi2); float q; u64 s = bc4Pick(v, std::min(x, y), std::max(x, y), q); if (q < e) r = s; }
    } return r;
}
// ---- BC6H (unsigned): mode 11, one line of 16 steps with 10-bit ends. Smooth skies and probes need no more.
static u16 half(float f) { if (!(f > 0)) return 0; f = std::min(f, 65000.f); u32 x; std::memcpy(&x, &f, 4); int e = (int)(x >> 23) - 112; if (e <= 0) return (u16)(f * 16777216.f + .5f); return (u16)std::min<u32>(0x7bff, ((u32)e << 10 | (x >> 13 & 1023)) + (x >> 12 & 1)); }
static void bc6h(const float* rgb /* 16 x 3 */, u8* out) {
    float v[16][3]; for (int i = 0; i < 16; i++) for (int c = 0; c < 3; c++) v[i][c] = half(rgb[i * 3 + c]) * (64.f / 31.f);       // place on the chip's 16-bit line before its last step (x * 31 / 64)
    float m[3] = {}, d[3] = {1, 1, 1}; for (auto& p : v) for (int c = 0; c < 3; c++) m[c] += p[c] / 16; float C[6] = {}; for (auto& p : v) { float x = p[0] - m[0], y = p[1] - m[1], z = p[2] - m[2]; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
    for (int k = 0; k < 8; k++) { float n[3] = {C[0] * d[0] + C[1] * d[1] + C[2] * d[2], C[1] * d[0] + C[3] * d[1] + C[4] * d[2], C[2] * d[0] + C[4] * d[1] + C[5] * d[2]}; float l = std::sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); if (l < 1e-6f) break; for (int c = 0; c < 3; c++) d[c] = n[c] / l; }
    float lo = 1e30f, hi = -1e30f; for (auto& p : v) { float t = 0; for (int c = 0; c < 3; c++) t += (p[c] - m[c]) * d[c]; lo = std::min(lo, t); hi = std::max(hi, t); }
    float A[3], B[3]; for (int c = 0; c < 3; c++) { A[c] = m[c] + d[c] * lo; B[c] = m[c] + d[c] * hi; } static const int W[16] = {0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64}; int qa[3], qb[3], pick[16]; float bestE = 1e38f; int ba[3] = {}, bb[3] = {}, bp[16] = {};
    auto un = [](int q) { return q == 0 ? 0 : q == 1023 ? 65535 : ((q << 16) + 32768) >> 10; };
    for (int it = 0; it < 3; it++) {
        for (int c = 0; c < 3; c++) { qa[c] = std::clamp((int)std::lround((A[c] - 32) / 64), 0, 1023); qb[c] = std::clamp((int)std::lround((B[c] - 32) / 64), 0, 1023); }
        float P[16][3]; for (int k = 0; k < 16; k++) for (int c = 0; c < 3; c++) P[k][c] = (float)((un(qa[c]) * (64 - W[k]) + un(qb[c]) * W[k] + 32) >> 6);
        float E = 0; for (int i = 0; i < 16; i++) { float e = 1e38f; for (int k = 0; k < 16; k++) { float s = 0; for (int c = 0; c < 3; c++) { float x = P[k][c] - v[i][c]; s += x * x; } if (s < e) { e = s; pick[i] = k; } } E += e; }
        if (E < bestE) { bestE = E; std::memcpy(ba, qa, sizeof qa); std::memcpy(bb, qb, sizeof qb); std::memcpy(bp, pick, sizeof pick); }
        double aa = 0, ab = 0, b2 = 0, av[3] = {}, bv[3] = {}; for (int i = 0; i < 16; i++) { double t = W[pick[i]] / 64.0, s = 1 - t; aa += s * s; ab += s * t; b2 += t * t; for (int c = 0; c < 3; c++) { av[c] += s * v[i][c]; bv[c] += t * v[i][c]; } } double det = aa * b2 - ab * ab; if (std::fabs(det) < 1e-9) break; for (int c = 0; c < 3; c++) { A[c] = (float)((av[c] * b2 - bv[c] * ab) / det); B[c] = (float)((bv[c] * aa - av[c] * ab) / det); }
    }
    if (bp[0] & 8) { for (int c = 0; c < 3; c++) std::swap(ba[c], bb[c]); for (int& p : bp) p = 15 - p; }
    std::memset(out, 0, 16); int at = 0; auto put = [&](u32 x, int n) { for (int i = 0; i < n; i++, at++) out[at >> 3] |= (u8)((x >> i & 1) << (at & 7)); }; put(3, 5); for (int c = 0; c < 3; c++) put((u32)ba[c], 10); for (int c = 0; c < 3; c++) put((u32)bb[c], 10); for (int i = 0; i < 16; i++) put((u32)bp[i], i ? 4 : 3);
}
// ---- one level. kind: 0 BC7 of colours, 1 BC5 (r, g), 2 BC7 of plain numbers, 3 BC4 (r), 4 as it is (rgba8)
static size_t bytesOf(int w, int h, int kind) { return kind == 4 ? (size_t)w * h * 4 : (size_t)((w + 3) / 4) * ((h + 3) / 4) * (kind == 3 ? 8 : 16); }
static void level(const float* p /* rgba 0..255 */, int w, int h, int kind, int quality, int threads, u8* out) {
    if (kind == 4) { for (size_t i = 0; i < (size_t)w * h * 4; i++) out[i] = (u8)std::clamp(p[i] + .5f, 0.f, 255.f); return; }
    static const bool ready = (bc7enc_compress_block_init(), true); (void)ready; bc7enc_compress_block_params q; bc7enc_compress_block_params_init(&q); q.m_uber_level = quality > 2 ? 2 : quality > 1 ? 1 : 0; q.m_max_partitions = quality > 1 ? 64 : quality ? 24 : 6; if (kind == 2) { q.m_perceptual = false; for (auto& x : q.m_weights) x = 1; }
    int bw = (w + 3) / 4, bh = (h + 3) / 4, size = kind == 3 ? 8 : 16;
    rows(bh, threads, [&](int y) { for (int x = 0; x < bw; x++) { u8* o = out + ((size_t)y * bw + x) * size; float v[4][16]; for (int j = 0; j < 16; j++) { const float* s = p + ((size_t)std::min(h - 1, y * 4 + j / 4) * w + std::min(w - 1, x * 4 + j % 4)) * 4; for (int c = 0; c < 4; c++) v[c][j] = s[c]; }
        if (kind == 1) { u64 a = bc4(v[0], quality > 0), b = bc4(v[1], quality > 0); std::memcpy(o, &a, 8); std::memcpy(o + 8, &b, 8); } else if (kind == 3) { u64 a = bc4(v[0], quality > 0); std::memcpy(o, &a, 8); }
        else { u8 b[64]; for (int j = 0; j < 16; j++) for (int c = 0; c < 4; c++) b[j * 4 + c] = (u8)std::clamp(v[c][j] + .5f, 0.f, 255.f); bc7enc_compress_block(o, b, &q); } } });
}
API int64_t texc_size(int w, int h, int kind, int mips) { size_t n = 0; for (int m = 0; m < mips; m++) n += bytesOf(std::max(1, w >> m), std::max(1, h >> m), kind); return (int64_t)n; }
// src: rgba8. srgb: colours are averaged as light. cut > 0: holes keep their share at this value (0..1). normals: rg(b) is a direction. rough: rgba8 picture of the normals of the same size; the mips of channel g (roughness) grow with their spread
API void texc(const u8* src, int w, int h, int kind, int mips, int srgb, int normals, float cut, const u8* rough, int quality, int threads, u8* out) {
    static float lin[256]; static bool made = [] { for (int i = 0; i < 256; i++) { float x = i / 255.f; lin[i] = x <= .04045f ? x / 12.92f : std::pow((x + .055f) / 1.055f, 2.4f); } return true; }(); (void)made;
    size_t n = (size_t)w * h; std::vector<float> a(n * 4), b, show, na, nb; double share = 0;
    if (rough) { na.resize(n * 3); for (size_t i = 0; i < n; i++) { float x = rough[i * 4] / 127.5f - 1, y = rough[i * 4 + 1] / 127.5f - 1; na[i * 3] = x; na[i * 3 + 1] = y; na[i * 3 + 2] = std::sqrt(std::max(0.f, 1 - x * x - y * y)); } }
    for (size_t i = 0; i < n; i++) for (int c = 0; c < 4; c++) { u8 s = src[i * 4 + c]; a[i * 4 + c] = srgb && c < 3 ? lin[s] : normals && c < 3 ? s / 127.5f - 1 : s / 255.f; }
    if (normals) for (size_t i = 0; i < n; i++) { float* q = &a[i * 4]; q[2] = std::sqrt(std::max(0.f, 1 - q[0] * q[0] - q[1] * q[1])); }
    if (cut > 0) { size_t k = 0; for (size_t i = 0; i < n; i++) k += a[i * 4 + 3] > cut; share = (double)k / n; }
    for (int m = 0; m < mips; m++) {
        if (m) { int W = std::max(1, w >> 1), H = std::max(1, h >> 1); b.assign((size_t)W * H * 4, 0); if (rough) nb.assign((size_t)W * H * 3, 0);
            rows(H, threads, [&](int y) { for (int x = 0; x < W; x++) { float* o = &b[((size_t)y * W + x) * 4]; float wa = 0, col[3] = {}; for (int j = 0; j < 4; j++) { size_t s = (size_t)std::min(h - 1, y * 2 + j / 2) * w + std::min(w - 1, x * 2 + (j & 1)); const float* q = &a[s * 4]; float t = cut > 0 ? q[3] + 1e-3f : 1; wa += t; for (int c = 0; c < 3; c++) col[c] += q[c] * t; o[3] += q[3] * .25f; if (rough) for (int c = 0; c < 3; c++) nb[((size_t)y * W + x) * 3 + c] += na[s * 3 + c] * .25f; } for (int c = 0; c < 3; c++) o[c] = col[c] / wa; } });
            a.swap(b); if (rough) na.swap(nb); w = W; h = H; n = (size_t)w * h; }
        show.resize(n * 4); float gain = 1; if (cut > 0 && m && share > 0 && share < 1) { std::vector<float> v(n); for (size_t i = 0; i < n; i++) v[i] = a[i * 4 + 3]; size_t k = std::min(n - 1, (size_t)((1 - share) * n)); std::nth_element(v.begin(), v.begin() + (ptrdiff_t)k, v.end()); gain = std::min(4.f, cut / std::max(v[k], .02f)); }
        for (size_t i = 0; i < n; i++) { const float* q = &a[i * 4]; float* o = &show[i * 4];
            if (normals) { float l = std::sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]); l = l > 1e-6f ? 1 / l : 0; for (int c = 0; c < 3; c++) o[c] = (q[c] * l + 1) * 127.5f; o[3] = q[3] * 255; continue; }
            for (int c = 0; c < 3; c++) { float x = q[c]; o[c] = 255 * (srgb ? (x <= .0031308f ? x * 12.92f : 1.055f * std::pow(x, 1 / 2.4f) - .055f) : x); } o[3] = std::min(1.f, q[3] * gain) * 255;
            if (rough && m) { const float* v = &na[i * 3]; float l = std::sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); l = std::clamp(l, .3f, 1.f); float r = q[1], k2 = r * r, spread = std::min(.3f, .5f * (1 - l * l) / std::max(1e-3f, l * (3 - l * l))); o[1] = 255 * std::sqrt(std::min(1.f, std::sqrt(k2 * k2 + spread))); } }
        level(show.data(), w, h, kind, quality, threads, out); out += bytesOf(w, h, kind);
    }
}
API int64_t texc_size6(int w, int h, int mips) { size_t n = 0; for (int m = 0; m < mips; m++) n += (size_t)((std::max(1, w >> m) + 3) / 4) * ((std::max(1, h >> m) + 3) / 4) * 16; return (int64_t)n; }
API void texc6(const float* rgb, int w, int h, int mips, int threads, u8* out) {
    std::vector<float> a(rgb, rgb + (size_t)w * h * 3), b;
    for (int m = 0; m < mips; m++) { if (m) { int W = std::max(1, w >> 1), H = std::max(1, h >> 1); b.assign((size_t)W * H * 3, 0); for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) for (int j = 0; j < 4; j++) for (int c = 0; c < 3; c++) b[((size_t)y * W + x) * 3 + c] += .25f * a[((size_t)std::min(h - 1, y * 2 + j / 2) * w + std::min(w - 1, x * 2 + (j & 1))) * 3 + c]; a.swap(b); w = W; h = H; }
        int bw = (w + 3) / 4, bh = (h + 3) / 4; rows(bh, threads, [&](int y) { for (int x = 0; x < bw; x++) { float v[48]; for (int j = 0; j < 16; j++) std::memcpy(v + j * 3, &a[((size_t)std::min(h - 1, y * 4 + j / 4) * w + std::min(w - 1, x * 4 + j % 4)) * 3], 12); bc6h(v, out + ((size_t)y * bw + x) * 16); } }); out += (size_t)bw * bh * 16; }
}
