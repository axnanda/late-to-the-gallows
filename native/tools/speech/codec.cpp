// The writing side of src/snd/spoken.h, for tools/speech/say.py (ctypes):  g++ -O3 -march=native -shared -fPIC -std=c++20 -o codec.so tools/speech/codec.cpp
// speech_encode(samples, n, out, room) -> bytes; speech_decode for checks; speech_count(...) gathers how often every sign comes, speech_tables prints src/snd/spoken.inc from it.
#include "../../src/snd/spoken.h"
#ifdef COUNTING                                                          // the first time: there are no tables yet
namespace spoken { const uint16_t LINES[CTX][SYMS + 1]{}, LOUD[ECTX][ESYMS + 1]{}; const Turn turn; const float POWER[64]{}; }
#else
#include "../../src/snd/spoken.cpp"
#endif
#include <cstdio>
#include <vector>
using namespace spoken; static double lines[CTX][SYMS], loud_[ECTX][ESYMS];
struct Writer { std::vector<uint8_t> o; uint32_t low = 0, range = 0xffffffffu; void settle() { while ((low ^ (low + range)) < (1u << 24) || (range < (1u << 16) && ((range = (0u - low) & 0xffff), true))) { o.push_back(low >> 24); range <<= 8; low <<= 8; if (!range) range = 0xffffffffu; } }
    void symbol(const uint16_t* cum, int a) { range >>= 12; low += cum[a] * range; range *= uint32_t(cum[a + 1] - cum[a]); if (!range) range = 1; settle(); } void bit(int b) { range >>= 1; if (b) low += range; settle(); } void bits(int v, int n) { while (n--) bit(v >> n & 1); } void end() { for (int i = 0; i < 4; i++) { o.push_back(low >> 24); low <<= 8; } } };
static float pw(int e) { return std::pow(10.f, e * .1f); }
template <class Put> static void walk(const int16_t* x, int n, Put&& put) {
    int frames = n / N + 2; int16_t was[N]{}, q[N]; uint8_t loud[BANDS]{}, e[BANDS]; bool first = true; for (int f = 0; f < frames; f++) {
        float in[2 * N], X[N]; for (int i = 0; i < 2 * N; i++) { int k = (f - 1) * N + i; in[i] = k >= 0 && k < n ? x[k] : 0; } forward(in, X); memset(q, 0, sizeof q);
        for (int b = 0; b < BANDS; b++) { double s = 0; for (int k = EDGE[b]; k < EDGE[b + 1]; k++) s += X[k] * X[k]; s = std::sqrt(s / (EDGE[b + 1] - EDGE[b])); e[b] = (uint8_t)std::clamp((int)std::lround(10 * std::log10(s + 1e-3)), 0, 50); if (e[b] < 9) e[b] = 0; }
        for (int b = 0; b < BANDS; b++) { int d = e[b] - guess(e, loud, b, first), z = d > 0 ? 2 * d - 1 : -2 * d; put.loud(loudContext(b, first), std::min(z, ESYMS - 1), e[b]); }
        for (int b = 0; b < BANDS; b++) { int s = fine(e[b], b); if (!drawn(e[b], s)) continue; float inv = 1 / pw(s); for (int k = EDGE[b]; k < EDGE[b + 1]; k++) { int m = (int)std::floor(std::fabs(X[k]) * inv + .36f); m = std::min(m, 500); put.line(context(q, was, k, e[b], s), m, X[k] < 0); q[k] = (int16_t)(X[k] < 0 ? -m : m); } }
        memcpy(was, q, sizeof was); memcpy(loud, e, sizeof loud); first = false; } }
extern "C" {
void speech_count(const int16_t* x, int n) { struct P { void loud(int c, int s, int) { loud_[c][s]++; } void line(int c, int m, bool) { lines[c][std::min(m, SYMS - 1)]++; } } p; walk(x, n, p); }
void speech_tables(const char* path) { FILE* f = fopen(path, "w"); fprintf(f, "// how often each sign comes, counted by tools/speech/codec.cpp; cumulative, of 4096\nnamespace spoken {\n"); auto out = [&](const char* name, double* t, int c, int s) { fprintf(f, "const uint16_t %s[%d][%d] = {\n", name, c, s + 1); for (int i = 0; i < c; i++) { double sum = 0; std::vector<int> v(s); for (int k = 0; k < s; k++) sum += t[i * s + k] + .02; int total = 0, big = 0; for (int k = 0; k < s; k++) { v[k] = std::max(1, (int)std::lround((t[i * s + k] + .02) / sum * (4096 - s))); total += v[k]; if (v[k] > v[big]) big = k; } v[big] += 4096 - total; fprintf(f, "{0"); int a = 0; for (int k = 0; k < s; k++) fprintf(f, ", %d", a += v[k]); fprintf(f, "},\n"); } fprintf(f, "};\n"); }; out("LINES", &lines[0][0], CTX, SYMS); out("LOUD", &loud_[0][0], ECTX, ESYMS); fprintf(f, "}\n"); fclose(f); }
#ifndef COUNTING
int speech_encode(const int16_t* x, int n, uint8_t* out, int room) { Writer w; struct P { Writer& w; void loud(int c, int s, int e) { w.symbol(LOUD[c], s); if (s == ESYMS - 1) w.bits(e, 6); } void line(int c, int m, bool neg) { int s = std::min(m, SYMS - 1); w.symbol(LINES[c], s); if (s == SYMS - 1) { int r = m - s + 1, k = 0; while ((2 << k) <= r) k++; for (int i = 0; i < k; i++) w.bit(1); if (k < 9) w.bit(0); w.bits(r - (1 << k), k); } if (m) w.bit(neg); } } p{w}; walk(x, n, p); w.end(); if ((int)w.o.size() > room) return 0; memcpy(out, w.o.data(), w.o.size()); return (int)w.o.size(); }
void speech_decode(const uint8_t* in, int bytes, int n, int16_t* out) { static Mouth m; m.open(in, bytes, n); for (int i = 0; i < n; i += 240) m.fetch(i, std::min(240, n - i), out + i); }
#endif
}
