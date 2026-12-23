// Nets of triangles, used by tools/cooklib.py (one shared library with tools/texc.cpp). meshoptimizer by Arseny Kapoulkine (MIT) does the work.
#include "third/meshopt/meshoptimizer.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <thread>
#include <atomic>
#include <vector>
#if defined(_WIN32)
#define API extern "C" __declspec(dllexport)
#else
#define API extern "C"
#endif
// EXT_meshopt_compression: mode 0 ATTRIBUTES, 1 TRIANGLES, 2 INDICES; filter 0 none, 1 OCTAHEDRAL, 2 QUATERNION, 3 EXPONENTIAL
API int mesh_decode(uint8_t* out, size_t count, size_t stride, const uint8_t* in, size_t size, int mode, int filter) {
    int r = mode == 0 ? meshopt_decodeVertexBuffer(out, count, stride, in, size) : mode == 1 ? meshopt_decodeIndexBuffer(out, count, stride, in, size) : meshopt_decodeIndexSequence(out, count, stride, in, size); if (r) return r;
    if (filter == 1) meshopt_decodeFilterOct(out, count, stride); else if (filter == 2) meshopt_decodeFilterQuat(out, count, stride); else if (filter == 3) meshopt_decodeFilterExp(out, count, stride); return 0;
}
API int64_t mesh_weld(uint32_t* remap, const uint32_t* idx, size_t indices, const void* v, size_t count, size_t stride) { return (int64_t)meshopt_generateVertexRemap(remap, idx, indices, v, count, stride); }
API void mesh_order(uint32_t* idx, size_t indices, size_t count) { std::vector<uint32_t> t(idx, idx + indices); meshopt_optimizeVertexCache(idx, t.data(), indices, count); }
API int64_t mesh_fetch(uint32_t* remap, const uint32_t* idx, size_t indices, size_t count) { return (int64_t)meshopt_optimizeVertexFetchRemap(remap, idx, indices, count); }
API void mesh_tangents(float* out4, const uint32_t* idx, size_t indices, const float* p, const float* n, const float* uv, size_t count) { std::vector<float> t(indices * 4); meshopt_generateTangents(t.data(), idx, indices, p, count, 12, n, 12, uv, 8, 0); std::memcpy(out4, t.data(), t.size() * 4); }
// Fewer triangles that look the same: attr = normals, uv, colour with weights; lock: 1 = this corner stays. options: 1 keep the rim. error in metres. sloppy: when the shape itself may go
API int64_t mesh_simplify(uint32_t* out, const uint32_t* idx, size_t indices, const float* p, size_t count, const float* attr, const float* weights, size_t attrs, const uint8_t* lock, size_t target, float maxError, int options, int sloppy, float* error) {
    if (sloppy) return (int64_t)meshopt_simplifySloppy(out, idx, indices, p, count, 12, lock, target, maxError, error);
    return (int64_t)meshopt_simplifyWithAttributes(out, idx, indices, p, count, 12, attr, attrs * 4, weights, attrs, lock, target, maxError, (unsigned)options, error);
}
// How much sky every corner sees: rays against a fine grid of the triangles (quick and good enough for hollows). out 0..1
API void mesh_occlusion(float* out, const float* p, const float* n, size_t count, const uint32_t* idx, size_t indices, float reach, int rays, int threads) {
    float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f}; for (size_t i = 0; i < indices; i++) for (int c = 0; c < 3; c++) { lo[c] = std::min(lo[c], p[idx[i] * 3 + c]); hi[c] = std::max(hi[c], p[idx[i] * 3 + c]); }
    float ext = std::max({hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-4f}), cell = std::max(ext / 200, reach / 24); int D[3]; for (int c = 0; c < 3; c++) { lo[c] -= cell; D[c] = (int)((hi[c] - lo[c]) / cell) + 3; }
    std::vector<std::vector<uint32_t>> grid((size_t)D[0] * D[1] * D[2]); auto cellAt = [&](int x, int y, int z) -> size_t { return ((size_t)z * D[1] + y) * D[0] + x; };
    for (size_t t = 0; t < indices; t += 3) { int a[3], b[3]; for (int c = 0; c < 3; c++) { float q[3] = {p[idx[t] * 3 + c], p[idx[t + 1] * 3 + c], p[idx[t + 2] * 3 + c]}; a[c] = (int)((std::min({q[0], q[1], q[2]}) - lo[c]) / cell); b[c] = (int)((std::max({q[0], q[1], q[2]}) - lo[c]) / cell); }
        const float *A = p + idx[t] * 3, *B = p + idx[t + 1] * 3, *C = p + idx[t + 2] * 3; float u[3] = {B[0] - A[0], B[1] - A[1], B[2] - A[2]}, v[3] = {C[0] - A[0], C[1] - A[1], C[2] - A[2]}, N[3] = {u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]}; float R = .5f * cell * (std::fabs(N[0]) + std::fabs(N[1]) + std::fabs(N[2]));
        for (int z = a[2]; z <= b[2]; z++) for (int y = a[1]; y <= b[1]; y++) for (int x = a[0]; x <= b[0]; x++) { float m[3] = {lo[0] + (x + .5f) * cell - A[0], lo[1] + (y + .5f) * cell - A[1], lo[2] + (z + .5f) * cell - A[2]}; if (std::fabs(m[0] * N[0] + m[1] * N[1] + m[2] * N[2]) <= R * 1.001f) grid[cellAt(x, y, z)].push_back((uint32_t)t); } }
    std::atomic<size_t> next{0}; auto work = [&] { for (size_t s; (s = next.fetch_add(256)) < count;) for (size_t i = s; i < std::min(count, s + 256); i++) {
        const float *P = p + i * 3, *Q = n + i * 3; float T[3]; { float a[3] = {0, 1, 0}; if (std::fabs(Q[1]) > .9f) { a[0] = 1; a[1] = 0; } T[0] = a[1] * Q[2] - a[2] * Q[1]; T[1] = a[2] * Q[0] - a[0] * Q[2]; T[2] = a[0] * Q[1] - a[1] * Q[0]; float l = 1 / std::max(1e-6f, std::sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2])); for (float& x : T) x *= l; } float B[3] = {Q[1] * T[2] - Q[2] * T[1], Q[2] * T[0] - Q[0] * T[2], Q[0] * T[1] - Q[1] * T[0]};
        float free = 0; for (int r = 0; r < rays; r++) { float u = (r + .5f) / rays, ph = 2.39996323f * r + (float)(i * 2654435761u % 1000) * .00628f, sr = std::sqrt(u), cz = std::sqrt(1 - u), x = sr * std::cos(ph), y = sr * std::sin(ph); float d[3], o[3]; for (int c = 0; c < 3; c++) { d[c] = T[c] * x + B[c] * y + Q[c] * cz; o[c] = P[c] + Q[c] * cell * .12f + d[c] * cell * .05f; }
            float hit = reach; int at[3], st[3]; float tn[3], dt[3]; for (int c = 0; c < 3; c++) { at[c] = (int)((o[c] - lo[c]) / cell); st[c] = d[c] > 0 ? 1 : -1; dt[c] = std::fabs(d[c]) > 1e-9f ? cell / std::fabs(d[c]) : 1e30f; tn[c] = std::fabs(d[c]) > 1e-9f ? ((lo[c] + (at[c] + (d[c] > 0)) * cell) - o[c]) / d[c] : 1e30f; }
            for (float t = 0; t < hit;) { if (at[0] < 0 || at[1] < 0 || at[2] < 0 || at[0] >= D[0] || at[1] >= D[1] || at[2] >= D[2]) break;
                for (uint32_t f : grid[cellAt(at[0], at[1], at[2])]) { const float *A = p + idx[f] * 3, *Bb = p + idx[f + 1] * 3, *C = p + idx[f + 2] * 3; float e1[3], e2[3], s0[3]; for (int c = 0; c < 3; c++) { e1[c] = Bb[c] - A[c]; e2[c] = C[c] - A[c]; s0[c] = o[c] - A[c]; } float h[3] = {d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]}, a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (std::fabs(a) < 1e-14f) continue; float g = 1 / a, uu = g * (s0[0] * h[0] + s0[1] * h[1] + s0[2] * h[2]); if (uu < 0 || uu > 1) continue; float q[3] = {s0[1] * e1[2] - s0[2] * e1[1], s0[2] * e1[0] - s0[0] * e1[2], s0[0] * e1[1] - s0[1] * e1[0]}, vv = g * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (vv < 0 || uu + vv > 1) continue; float tt = g * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]); if (tt > cell * .02f && tt < hit) hit = tt; }
                int c = tn[0] < tn[1] ? (tn[0] < tn[2] ? 0 : 2) : (tn[1] < tn[2] ? 1 : 2); t = tn[c]; tn[c] += dt[c]; at[c] += st[c]; }
            free += hit >= reach ? 1 : (hit / reach) * (hit / reach); }
        out[i] = free / rays; } };
    std::vector<std::thread> t; for (int k = 1; k < threads; k++) t.emplace_back(work); work(); for (auto& x : t) x.join();
}
// LZ4 blocks (the plain format, https://github.com/lz4/lz4/blob/dev/doc/lz4_Block_format.md): slow to make, longest match of up to `tries` earlier places; read by src/core/pack.cpp
API int64_t lz4_pack(uint8_t* out, size_t room, const uint8_t* in, size_t n, int tries) {
    std::vector<int32_t> head(1 << 16, -1), prev(n ? n : 1); auto key = [&](size_t i) { uint32_t v; memcpy(&v, in + i, 4); return (v * 2654435761u) >> 16; }; size_t o = 0, lit = 0, i = 0, end = n > 12 ? n - 12 : 0, stop = n > 5 ? n - 5 : 0; auto put = [&](size_t i) { uint32_t k = key(i); prev[i] = head[k]; head[k] = (int32_t)i; };
    auto find = [&](size_t i, size_t& from) { size_t best = 0; int t = tries; for (int32_t c = head[key(i)]; c >= 0 && i - (size_t)c < 65536 && t-- > 0; c = prev[c]) { if (best && in[c + best] != in[i + best]) continue; size_t l = 0; while (i + l < stop && in[c + l] == in[i + l]) l++; if (l > best && l >= 4) { best = l; from = (size_t)c; if (i + l >= stop) break; } } return best; };
    auto put2 = [&](size_t lits, size_t from, size_t at, size_t len) -> bool { if (o + lits + lits / 255 + len / 255 + 16 > room) return false; uint8_t& t = out[o++]; t = uint8_t(std::min<size_t>(lits, 15) << 4); if (lits >= 15) { size_t r = lits - 15; for (; r >= 255; r -= 255) out[o++] = 255; out[o++] = (uint8_t)r; } memcpy(out + o, in + lit, lits); o += lits; if (!len) return true; uint32_t off = (uint32_t)(at - from); out[o++] = (uint8_t)off; out[o++] = (uint8_t)(off >> 8); size_t r = len - 4; t |= (uint8_t)std::min<size_t>(r, 15); if (r >= 15) { r -= 15; for (; r >= 255; r -= 255) out[o++] = 255; out[o++] = (uint8_t)r; } return true; };
    while (i < end) { size_t from = 0, l = find(i, from); put(i); if (l < 4) { i++; continue; } if (i + 1 < end) { size_t f2 = 0, l2 = find(i + 1, f2); if (l2 > l + 1) { i++; continue; } } if (!put2(i - lit, from, i, l)) return -1; for (size_t k = i + 1; k < i + l && k < end; k++) put(k); i += l; lit = i; }
    return put2(n - lit, 0, 0, 0) ? (int64_t)o : -1;
}
API int64_t lz4_open(uint8_t* d, size_t size, const uint8_t* s, size_t n) {
    size_t i = 0, o = 0; while (i < n) { uint32_t t = s[i++]; size_t l = t >> 4; if (l == 15) { uint8_t b; do { if (i >= n) return -1; b = s[i++]; l += b; } while (b == 255); } if (i + l > n || o + l > size) return -1; memcpy(d + o, s + i, l); i += l; o += l; if (i >= n) break; if (i + 2 > n) return -1; size_t off = s[i] | s[i + 1] << 8; i += 2; l = t & 15; if (l == 15) { uint8_t b; do { if (i >= n) return -1; b = s[i++]; l += b; } while (b == 255); } l += 4; if (!off || off > o || o + l > size) return -1; for (size_t k = 0; k < l; k++, o++) d[o] = d[o - off]; } return (int64_t)o;
}
