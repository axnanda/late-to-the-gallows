// Our own small codec for speech: 24 kHz, one channel, about 22 kbit/s. Lapped transform of 256 (10.7 ms), 25 bands: how loud a band is is always sent (2 dB steps); how fine its lines are follows from that by whole numbers alone,
// so that both ends always agree; what is too quiet for lines becomes noise of the right loudness. Fixed tables (spoken.inc, counted once by tools/speech/codec.cpp), a range coder. Decoding one frame costs about ten microseconds: it runs on the sound thread, without memory of its own.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
namespace spoken {
constexpr int N = 256, BANDS = 25, CTX = 40, SYMS = 16, ECTX = 6, ESYMS = 32, RATE = 24000, KEEP = 2048;
constexpr int EDGE[BANDS + 1] = {0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 88, 100, 112, 124, 136, 156, 176, 196, 226, 256};
constexpr int COARSE[BANDS] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7};   // steps of 2 dB that the ear forgives up there
extern const uint16_t LINES[CTX][SYMS + 1], LOUD[ECTX][ESYMS + 1];                                       // cumulative, of 4096
inline int fine(int e, int b) { return 10 + (e * 5) / 8 + COARSE[b]; }                                     // the step of a band, in the same 2 dB steps as its loudness
inline bool drawn(int e, int s) { return e > 0 && s <= e + 2; }
inline int context(const int16_t* q, const int16_t* p, int k, int e, int s) { int a = 2 * (k > 0 ? std::abs(q[k - 1]) : 0) + (k > 1 ? std::abs(q[k - 2]) : 0) + 2 * std::abs(p[k]) + (k > 0 ? std::abs(p[k - 1]) : 0) + (k < N - 1 ? std::abs(p[k + 1]) : 0); static const uint8_t to[21] = {0, 1, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 8, 9}; return to[std::min(a, 20)] + 10 * std::clamp((e - s + 2) / 2, 0, 3); }
inline int guess(const uint8_t* now, const uint8_t* was, int b, bool first) { if (first) return b ? now[b - 1] : 20; return b ? std::clamp(was[b] + (now[b - 1] - was[b - 1]) * 5 / 8, 0, 50) : was[0]; }
inline int loudContext(int b, bool first) { return first ? 0 : b < 1 ? 1 : b < 10 ? 2 : b < 16 ? 3 : b < 21 ? 4 : 5; }
// the transform: folding, then a cosine transform (type 4) by a complex one of 128 points; the same way there and back
struct Turn { float win[2 * N], c[N / 2], s[N / 2], wr[64], wi[64]; uint8_t rev[128]; Turn() { const double P = 3.14159265358979323846; for (int i = 0; i < 2 * N; i++) win[i] = (float)std::sin(P * (i + .5) / (2 * N)); for (int i = 0; i < N / 2; i++) { double a = P * (4 * i + 1) / (4 * N); c[i] = (float)std::cos(a); s[i] = (float)std::sin(a); } for (int i = 0; i < 64; i++) wr[i] = (float)std::cos(2 * P * i / 128), wi[i] = (float)-std::sin(2 * P * i / 128); for (int i = 0; i < 128; i++) { int r = 0; for (int b = 0; b < 7; b++) r |= (i >> b & 1) << (6 - b); rev[i] = (uint8_t)r; } } };
extern const Turn turn;
inline void cosines(const float* x, float* y) {
    float re[128], im[128]; for (int n = 0; n < 128; n++) { float a = x[2 * n], b = x[N - 1 - 2 * n], c = turn.c[n], s = turn.s[n]; int j = turn.rev[n]; re[j] = a * c + b * s; im[j] = b * c - a * s; }
    for (int m = 1; m < 128; m <<= 1) { int st = 64 / m; for (int k = 0; k < m; k++) { float wr = turn.wr[k * st], wi = turn.wi[k * st]; for (int i = k; i < 128; i += 2 * m) { int j = i + m; float a = re[j] * wr - im[j] * wi, b = re[j] * wi + im[j] * wr; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b; } } }
    const float g = .0883883476f; /* root of 2 / N */ for (int k = 0; k < 128; k++) { float c = turn.c[k], s = turn.s[k]; y[2 * k] = (re[k] * c + im[k] * s) * g; y[N - 1 - 2 * k] = -(im[k] * c - re[k] * s) * g; }
}
inline void forward(const float* x, float* out) { float u[N]; const int H = N / 2; for (int n = 0; n < H; n++) { u[n + H] = x[n] * turn.win[n] - x[N - 1 - n] * turn.win[N - 1 - n]; u[n] = -x[3 * H - 1 - n] * turn.win[3 * H - 1 - n] - x[3 * H + n] * turn.win[3 * H + n]; } cosines(u, out); }
inline void back(const float* X, float* out) { float y[N]; const int H = N / 2; cosines(X, y); for (int n = 0; n < H; n++) out[n] = y[n + H] * turn.win[n]; for (int n = H; n < 3 * H; n++) out[n] = -y[3 * H - 1 - n] * turn.win[n]; for (int n = 3 * H; n < 2 * N; n++) out[n] = -y[n - 3 * H] * turn.win[n]; }
// the range coder, reading side (after Subbotin: no carry). Reading past the end gives zeros: a broken recording is a noise, never a fault
struct Reader { const uint8_t *p = nullptr, *e = nullptr; uint32_t low = 0, code = 0, range = 0xffffffffu; uint32_t byte() { return p < e ? *p++ : 0; } void open(const uint8_t* a, size_t n) { p = a; e = a + n; low = 0; range = 0xffffffffu; code = 0; for (int i = 0; i < 4; i++) code = code << 8 | byte(); }
    void settle() { while ((low ^ (low + range)) < (1u << 24) || (range < (1u << 16) && ((range = (0u - low) & 0xffff), true))) { code = code << 8 | byte(); range <<= 8; low <<= 8; if (!range) range = 0xffffffffu; } }
    int symbol(const uint16_t* cum, int n) { range >>= 12; uint32_t t = std::min<uint32_t>((code - low) / range, 4095); int a = 0; while (a < n - 1 && cum[a + 1] <= t) a++; low += cum[a] * range; range *= uint32_t(cum[a + 1] - cum[a]); if (!range) range = 1; settle(); return a; }
    int bit() { range >>= 1; int b = (code - low) >= range; if (b) low += range; settle(); return b; } int bits(int n) { int v = 0; while (n--) v = v << 1 | bit(); return v; } };
extern const float POWER[64];                                              // 2 dB steps: POWER[e] = 10^(e/10)
// one mouth: plays one recording from front to back
struct Mouth {
    Reader r; const uint8_t* at = nullptr; size_t bytes = 0; uint32_t frames = 0, next = 0, seed = 1; bool first = true; int16_t was[N]; uint8_t loud[BANDS]; float over[N]; int16_t ring[KEEP]; int64_t made = 0;
    void open(const uint8_t* p, size_t n, uint32_t samples) { at = p; bytes = n; frames = samples / N + 2; next = 0; seed = 1; first = true; made = -N; memset(was, 0, sizeof was); memset(loud, 0, sizeof loud); memset(over, 0, sizeof over); memset(ring, 0, sizeof ring); r.open(p, n); }
    void frame() {
        float X[N]{}, x[2 * N]; int16_t q[N]{}; if (next < frames) {
            uint8_t e[BANDS]; for (int b = 0; b < BANDS; b++) { int g = guess(e, loud, b, first), d = r.symbol(LOUD[loudContext(b, first)], ESYMS); d = d == ESYMS - 1 ? r.bits(6) : std::clamp(g + ((d & 1) ? (d + 1) / 2 : -d / 2), 0, 50); e[b] = (uint8_t)std::min(d, 50); }
            for (int b = 0; b < BANDS; b++) { int s = fine(e[b], b), a = EDGE[b], z = EDGE[b + 1]; if (e[b] == 0) continue; float step = s < 64 ? POWER[std::max(s, 0)] : 0, sum = 0; int none = 0; if (drawn(e[b], s)) for (int k = a; k < z; k++) { int m = r.symbol(LINES[context(q, was, k, e[b], s)], SYMS); if (m == SYMS - 1) { int n = 0; while (n < 9 && r.bit()) n++; m += (1 << n) - 1 + r.bits(n); } if (m && r.bit()) m = -m; q[k] = (int16_t)m; if (m) { X[k] = (float)m * step; sum += X[k] * X[k]; } else none++; } else none = z - a;
                if (none) { float want = POWER[e[b]]; want = want * want * float(z - a) - sum; float g = want > 0 ? std::sqrt(want / float(none)) : 0; if (drawn(e[b], s)) g = std::min(g, step * .29f); /* what was too small for a line */ g *= .85f; for (int k = a; k < z; k++) if (!q[k]) { seed = seed * 1664525u + 1013904223u; X[k] = g * (float((seed >> 8) & 0xffff) * (3.46f / 65536) - 1.73f); } } }
            memcpy(loud, e, sizeof loud); memcpy(was, q, sizeof was); first = false; next++; }
        back(X, x); for (int i = 0; i < N; i++) { float v = over[i] + x[i]; ring[(made + i) & (KEEP - 1)] = (int16_t)std::clamp(v, -32767.f, 32767.f); over[i] = x[N + i]; } made += N;
    }
    void fetch(int64_t from, uint32_t n, int16_t* out) { if (from < made - KEEP + N) open(at, bytes, (frames - 2) * N); int guard = 0; while (made < from + (int64_t)n && guard++ < 4000) frame(); for (uint32_t i = 0; i < n; i++) out[i] = from + i < 0 ? 0 : ring[(from + i) & (KEEP - 1)]; }
};
}
