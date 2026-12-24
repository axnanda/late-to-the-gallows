#include "mixer.h"
#include "bank.h"
#include "spoken.h"
#include "../core/clock.h"
#include "../core/log.h"
#include <bit>
#include "../core/math.h"
#include <atomic>
#include <immintrin.h>
namespace snd::mixer {
constexpr f32 RATE = 48000; constexpr u32 BLOCK = 480, HIST = 64;
// ---- the ring: many may write (each takes a ticket), one reads (after Vyukov's bounded queue)
template <class T, u32 N> struct Ring {
    struct Cell { std::atomic<u32> turn; T v; }; Cell c[N]; alignas(64) std::atomic<u32> head{0}; alignas(64) u32 tail = 0; Ring() { for (u32 i = 0; i < N; i++) c[i].turn.store(i, std::memory_order_relaxed); }
    bool put(const T& v) { u32 p = head.load(std::memory_order_relaxed); for (;;) { Cell& x = c[p & (N - 1)]; i32 d = i32(x.turn.load(std::memory_order_acquire) - p); if (d == 0) { if (head.compare_exchange_weak(p, p + 1, std::memory_order_relaxed)) { x.v = v; x.turn.store(p + 1, std::memory_order_release); return true; } } else if (d < 0) return false; else p = head.load(std::memory_order_relaxed); } }
    bool get(T& v) { Cell& x = c[tail & (N - 1)]; if (i32(x.turn.load(std::memory_order_acquire) - (tail + 1)) < 0) return false; v = x.v; x.turn.store(tail + N, std::memory_order_release); tail++; return true; }
};
static Ring<Cmd, 4096> ring; static Ring<All, 16> ringAll; static std::atomic<u32> ended[SLOTS]; static Meter mtr;
// A place without a number (0/0 somewhere in the game) must not reach the sound thread: there it would become an address. Such a command stays away
static bool sound_(const Cmd& c) { const Where& w = c.w; for (f32 v : {w.left, w.right, w.cut, w.sideL, w.sideR, w.lateL, w.lateR, w.back, w.notch, w.thin, w.wet, w.pitch, w.a, w.b, w.c, c.delay, c.from, c.fade}) if ((std::bit_cast<u32>(v) & 0x7f800000) == 0x7f800000) return false; /* by its bits: fast floats may leave out a comparison */ return w.lateL >= 0 && w.lateL <= 60 && w.lateR >= 0 && w.lateR <= 60; }
bool post(const Cmd& c) { if (!sound_(c)) { WARN("a sound without a place was left out (%u)", c.sound); return c.op == Set; } return ring.put(c); } bool post(const All& a) { return ringAll.put(a); }
bool over(u32 s, u32 g) { return i32(ended[s].load(std::memory_order_acquire) - g) >= 0; } const Meter& meter() { return mtr; }
// ---- small filters
struct Biquad { f32 b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0; void run(f32* x, u32 n) { f32 s1 = z1, s2 = z2; for (u32 i = 0; i < n; i++) { f32 v = x[i], y = b0 * v + s1; s1 = b1 * v - a1 * y + s2; s2 = b2 * v - a2 * y; x[i] = y; } z1 = s1; z2 = s2; }
    void low(f32 hz, f32 q = .6f) { f32 w = TAU * std::min(hz, 21000.f) / RATE, c = std::cos(w), al = std::sin(w) / (2 * q), k = 1 / (1 + al); b1 = (1 - c) * k; b0 = b2 = b1 * .5f; a1 = -2 * c * k; a2 = (1 - al) * k; }
    void high(f32 hz, f32 q = .7f) { f32 w = TAU * hz / RATE, c = std::cos(w), al = std::sin(w) / (2 * q), k = 1 / (1 + al); b1 = -(1 + c) * k; b0 = b2 = -b1 * .5f; a1 = -2 * c * k; a2 = (1 - al) * k; }
    void bell(f32 hz, f32 q, f32 dB) { f32 A = std::pow(10.f, dB / 40), w = TAU * hz / RATE, c = std::cos(w), al = std::sin(w) / (2 * q), k = 1 / (1 + al / A); b0 = (1 + al * A) * k; b1 = a1 = -2 * c * k; b2 = (1 - al * A) * k; a2 = (1 - al / A) * k; } };
// ---- one voice
struct Play { bool on = false, stopping = false, fresh = true; u32 gen = 0, sound = 0; u8 bus = 0; i64 wait = 0; f64 pos = 0; f32 step = 1, rate = 1; Where w, want; f32 fade = 1, fadeBy = 0; Biquad lp[2], pin[2], hp[2]; f32 hist[2][HIST]{}; f32 xL = 0, yL = 0, xR = 0, yR = 0, bk[2]{}; f32 s[24]{}; u32 seed = 1; };
static Play play[SLOTS]; static spoken::Mouth mouths[SLOTS]; /* who speaks: each sentence is unpacked while it sounds */ static All all, now; static f64 clockOff = 0; static bool synced; static i64 played; static f32 bus[Buses][2][BLOCK], wet[2][BLOCK];
alignas(32) static f32 srcL[HIST + BLOCK + 8], srcR[HIST + BLOCK + 8];
// a stretch of the recording at any speed: cubic (Hermite), eight at a time. p(i) = at + i * s0 + i * i * ds
static void resample(const i16* x, f32 at, f32 s0, f32 ds, u32 n, f32* out) {
    const __m256 k = _mm256_set1_ps(1 / 32768.f), half = _mm256_set1_ps(.5f), two = _mm256_set1_ps(2), c25 = _mm256_set1_ps(2.5f), c15 = _mm256_set1_ps(1.5f); __m256 i = _mm256_setr_ps(0, 1, 2, 3, 4, 5, 6, 7); const __m256 eight = _mm256_set1_ps(8), A = _mm256_set1_ps(at), S = _mm256_set1_ps(s0), D = _mm256_set1_ps(ds);
    for (u32 j = 0; j < n; j += 8, i = _mm256_add_ps(i, eight)) {
        __m256 p = _mm256_fmadd_ps(i, _mm256_fmadd_ps(i, D, S), A), fl = _mm256_floor_ps(p), t = _mm256_sub_ps(p, fl); __m256i q = _mm256_cvttps_epi32(fl), u = _mm256_i32gather_epi32((const int*)(const void*)x, q, 2), v = _mm256_i32gather_epi32((const int*)(const void*)(x + 2), q, 2);
        __m256 a = _mm256_cvtepi32_ps(_mm256_srai_epi32(_mm256_slli_epi32(u, 16), 16)), b = _mm256_cvtepi32_ps(_mm256_srai_epi32(u, 16)), c = _mm256_cvtepi32_ps(_mm256_srai_epi32(_mm256_slli_epi32(v, 16), 16)), d = _mm256_cvtepi32_ps(_mm256_srai_epi32(v, 16));
        __m256 c1 = _mm256_mul_ps(half, _mm256_sub_ps(c, a)), c2 = _mm256_sub_ps(_mm256_fmadd_ps(two, c, a), _mm256_fmadd_ps(c25, b, _mm256_mul_ps(half, d))), c3 = _mm256_fmadd_ps(c15, _mm256_sub_ps(b, c), _mm256_mul_ps(half, _mm256_sub_ps(d, a)));
        _mm256_storeu_ps(out + j, _mm256_mul_ps(k, _mm256_fmadd_ps(_mm256_fmadd_ps(_mm256_fmadd_ps(c3, t, c2), t, c1), t, b)));
    }
}
void synth(u32 kind, const Where& a, const Where& b, f32* st, u32& seed, f32* out, u32 n);   // synth.cpp
// add to a bus with a gain that slides
static void add(f32* to, const f32* x, f32 g0, f32 g1, u32 n) { const f32 d = (g1 - g0) / f32(n); __m256 i = _mm256_setr_ps(0, 1, 2, 3, 4, 5, 6, 7); const __m256 D = _mm256_set1_ps(d), G = _mm256_set1_ps(g0), e = _mm256_set1_ps(8); u32 j = 0; for (; j + 8 <= n; j += 8, i = _mm256_add_ps(i, e)) _mm256_storeu_ps(to + j, _mm256_fmadd_ps(_mm256_loadu_ps(x + j), _mm256_fmadd_ps(i, D, G), _mm256_loadu_ps(to + j))); for (; j < n; j++) to[j] += x[j] * (g0 + d * f32(j)); }
// one ear: comes late (a sliding, fractional delay), the head takes off the top or adds to it, then loudness. x[-HIST..] is the past
static void ear(const f32* x, f32 l0, f32 l1, f32 a0, f32 a1, f32& zx, f32& zy, f32 g0, f32 g1, u32 n, f32* to) {
    const f32 inv = 1 / f32(n), dl = (l1 - l0) * inv, da = (a1 - a0) * inv, dg = (g1 - g0) * inv; const f32 beta = 2 * 343 / .0875f, K = 2 * RATE, k = 1 / (K + beta), p = (beta - K) * k; f32 X = zx, Y = zy, late = l0, al = a0, g = g0; // Brown and Duda: H(s) = (alpha s + beta) / (s + beta)
    if (l0 == 0 && l1 == 0 && a0 == 1 && a1 == 1) { add(to, x, g0, g1, n); zx = x[n - 1]; zy = zx; return; }
    for (u32 i = 0; i < n; i++) { f32 r = f32(i) - late; i32 j = (i32)std::floor(r); f32 t = r - f32(j); const f32* q = x + j; f32 v = q[0] + t * (.5f * (q[1] - q[-1]) + t * (q[-1] - 2.5f * q[0] + 2 * q[1] - .5f * q[2] + t * (1.5f * (q[0] - q[1]) + .5f * (q[2] - q[-1])))); f32 y = ((al * K + beta) * v + (beta - al * K) * X) * k - p * Y; X = v; Y = y; to[i] += y * g; late += dl; al += da; g += dg; }
    zx = X; zy = Y;
}
static f32 bangWet = 0, restWet = 0;                                   // energy that bangs, and all the rest, have sent into the room lately
static void voice(u32 id, u32 n) {
    Play& v = play[id]; u32 off = 0; if (v.wait >= n) { v.wait -= n; if (v.stopping) { v.on = false; ended[id].store(v.gen, std::memory_order_release); } return; } off = (u32)v.wait; v.wait = 0; n -= off;
    const f32 k = v.fresh ? 1 : 1 - std::exp(-f32(n) / (RATE * .014f)); Where a = v.w; auto go = [&](f32 Where::*m) { v.w.*m += (v.want.*m - v.w.*m) * k; }; for (auto m : {&Where::left, &Where::right, &Where::sideL, &Where::sideR, &Where::lateL, &Where::lateR, &Where::back, &Where::wet, &Where::pitch, &Where::a, &Where::b, &Where::c}) go(m); v.w.cut *= std::pow(std::max(v.want.cut, 40.f) / std::max(v.w.cut, 40.f), k); v.w.notch = v.want.notch; v.w.thin = v.want.thin; v.w.grit = v.want.grit; if (v.fresh) a = v.w; const Where& b = v.w;
    f32 f0 = v.fade, f1 = clampf(v.fade + v.fadeBy * f32(n)); v.fade = f1; bool last = v.stopping && f1 <= 0; u32 chans = 1; f32* L = srcL + HIST; f32* R = srcR + HIST;
    if (v.sound & 0x80000000u) synth(v.sound, a, b, v.s, v.seed, L, n);
    else {
        const Sound& s = bank.of(v.sound); chans = s.channels; f32 r = f32(s.rate) / RATE, s0 = clampf(r * a.pitch, .02f, 5.5f), s1 = clampf(r * b.pitch, .02f, 5.5f), ds = (s1 - s0) / f32(2 * n); i64 base = (i64)std::floor(v.pos); f32 at = f32(v.pos - f64(base)); f64 went = f64(s0) * n + f64(ds) * n * n; u32 m = u32(at + went) + 12; static i16 tmp[BLOCK * 6 + 64]; m = std::min<u32>(m, BLOCK * 6 + 40);
        for (u32 c = 0; c < chans; c++) { if (v.sound & SPOKEN) mouths[id].fetch(base - 1, m, tmp); else bank.fetch(v.sound, c, base - 1, m, tmp); resample(tmp, at, s0, ds, n, c ? R : L); } // tmp[0] is the sample before
        v.pos += went; if (s.loops) { while (v.pos >= s.frames) v.pos -= s.frames; } else if (v.pos >= f64(s.frames) + 2) last = true;
    }
    memcpy(srcL, v.hist[0], sizeof v.hist[0]); if (chans > 1) memcpy(srcR, v.hist[1], sizeof v.hist[1]);
    f32 cut = std::sqrt(a.cut * b.cut); if (cut < 19000 || a.back > .01f || b.notch > 0 || v.lp[0].z1 != 0) { for (u32 c = 0; c < chans; c++) { f32* x = c ? R : L; v.lp[c].low(cut); v.lp[c].run(x, n); if (b.notch > 0) { v.pin[c].bell(b.notch, 1.6f, -9 * (1 - b.back)); v.pin[c].run(x, n); } if (b.back > .01f || a.back > .01f) { f32 q = 1 - std::exp(-TAU * 2600 / RATE), z = v.bk[c], h = 1 - .42f * b.back; for (u32 i = 0; i < n; i++) { z += (x[i] - z) * q; x[i] = z + (x[i] - z) * h; } v.bk[c] = z; } } }
    if (b.thin > 0) for (u32 c = 0; c < chans; c++) { v.hp[c].high(b.thin, .8f); v.hp[c].run(c ? R : L, n); }
    if (b.grit > 0) for (u32 c = 0; c < chans; c++) { f32* x = c ? R : L; const f32 g = 2 + 10 * b.grit, h = 1 / (1 + .62f * g * .3f); for (u32 i = 0; i < n; i++) { f32 y = x[i] * g; y = y / (1 + std::fabs(y)) * 1.15f; x[i] = x[i] + (y * h * .8f - x[i]) * std::min(1.f, b.grit * 1.6f); } }
    f32 (*to)[BLOCK] = bus[v.bus]; ear(L, a.lateL, b.lateL, a.sideL, b.sideL, v.xL, v.yL, a.left * f0, b.left * f1, n, to[0] + off); ear(chans > 1 ? R : L, a.lateR, b.lateR, a.sideR, b.sideR, v.xR, v.yR, a.right * f0, b.right * f1, n, to[1] + off);
    if (a.wet > 1e-5f || b.wet > 1e-5f) { f32 e = 0; for (u32 i = 0; i < n; i += 4) e += L[i] * L[i]; (v.bus == Bang ? bangWet : restWet) += e * b.wet * b.wet; f32 s0 = a.wet * f0, s1 = b.wet * f1, t0 = a.left + a.right + 1e-9f, t1 = b.left + b.right + 1e-9f; add(wet[0] + off, L, s0 * (.3f + 1.4f * a.left / t0), s1 * (.3f + 1.4f * b.left / t1), n); add(wet[1] + off, chans > 1 ? R : L, s0 * (.3f + 1.4f * a.right / t0), s1 * (.3f + 1.4f * b.right / t1), n); }
    memcpy(v.hist[0], srcL + n, sizeof v.hist[0]); if (chans > 1) memcpy(v.hist[1], srcR + n, sizeof v.hist[1]); v.fresh = false; if (last) { v.on = false; ended[id].store(v.gen, std::memory_order_release); }
}
// ---- the room: two tanks of eight delay lines (small: cabin, van. big: barn, wood, valley), mixed with a Hadamard matrix; early answers from the walls the game has measured
struct Tank { alignas(32) f32 ring[4096 * 8]{}; u32 at = 0; __m256 damp = _mm256_setzero_ps(); i32 len[8]; };
static Tank small_{.len = {211, 263, 317, 379, 433, 491, 557, 613}}, big_{.len = {1187, 1433, 1657, 1913, 2203, 2503, 2843, 3301}};
struct Pass { f32 r[1024]{}; u32 at = 0; u32 len; f32 step(f32 x) { u32 p = (at - len) & 1023; f32 d = r[p], y = d - .62f * x; r[at & 1023] = x + .62f * y; at++; return y; } }; static Pass spread[2][3] = {{{.len = 142}, {.len = 379}, {.len = 107}}, {{.len = 151}, {.len = 397}, {.len = 113}}};
static void tank(Tank& t, f32 rt, f32 bright, f32 (*in)[BLOCK], f32 g0, f32 g1, u32 n, f32 (*out)[BLOCK]) {
    alignas(32) f32 g[8]; alignas(32) i32 ofs[8]; for (int i = 0; i < 8; i++) g[i] = std::pow(10.f, -3 * f32(t.len[i]) / (RATE * std::max(rt, .05f))) * .35355339f; const __m256 G = _mm256_load_ps(g), q = _mm256_set1_ps(1 - std::exp(-TAU * bright / RATE)), sL = _mm256_setr_ps(.5f, 0, -.5f, .25f, .5f, -.25f, .5f, 0), sR = _mm256_setr_ps(0, .5f, .25f, -.5f, -.25f, .5f, 0, .5f), sg = _mm256_setr_ps(1, -1, 1, -1, 1, -1, 1, -1), sg2 = _mm256_setr_ps(1, 1, -1, -1, 1, 1, -1, -1), sg4 = _mm256_setr_ps(1, 1, 1, 1, -1, -1, -1, -1); __m256 z = t.damp; f32 dg = (g1 - g0) / f32(n);
    for (u32 i = 0; i < n; i++) {
        for (int k = 0; k < 8; k++) ofs[k] = i32(((t.at - t.len[k]) & 4095) * 8 + k); __m256 d = _mm256_i32gather_ps(t.ring, _mm256_load_si256((const __m256i*)ofs), 4); z = _mm256_add_ps(z, _mm256_mul_ps(_mm256_sub_ps(d, z), q));
        __m256 l = _mm256_mul_ps(z, sL), r = _mm256_mul_ps(z, sR); __m128 a = _mm_hadd_ps(_mm_add_ps(_mm256_castps256_ps128(l), _mm256_extractf128_ps(l, 1)), _mm_add_ps(_mm256_castps256_ps128(r), _mm256_extractf128_ps(r, 1))); a = _mm_hadd_ps(a, a); f32 e = g0 + dg * f32(i); out[0][i] += _mm_cvtss_f32(a) * e; out[1][i] += _mm_cvtss_f32(_mm_shuffle_ps(a, a, 1)) * e;
        __m256 h = _mm256_add_ps(_mm256_mul_ps(z, sg), _mm256_permute_ps(z, 0xb1)); h = _mm256_add_ps(_mm256_mul_ps(h, sg2), _mm256_permute_ps(h, 0x4e)); h = _mm256_add_ps(_mm256_mul_ps(h, sg4), _mm256_permute2f128_ps(h, h, 1)); h = _mm256_mul_ps(h, G);
        f32 x = in[0][i], y = in[1][i]; h = _mm256_add_ps(h, _mm256_setr_ps(x, y, x, y, -x, y, x, -y)); _mm256_store_ps(t.ring + (t.at & 4095) * 8, h); t.at++;
    }
    t.damp = z;
}
static f32 early[2][16384]; static u32 earlyAt; static Room rm[2]; static f32 rmFade = 1; static f32 tapZ[2][8], roomLow[2], tankIn[2][BLOCK], roomOut[2][BLOCK]; static f32 wetSmall, wetBig, rtNow = .9f, brNow = 3000;
static u32 quietFor = 0;
static void room(u32 n) {
    f32 pk = 0; for (u32 i = 0; i < n; i++) pk = std::max(pk, std::fabs(wet[0][i]) + std::fabs(wet[1][i])); quietFor = pk > 1e-6f ? 0 : quietFor + n; memset(roomOut, 0, sizeof roomOut); if (quietFor > 48000 * 5) return;
    if (rmFade >= 1 && memcmp(&rm[1], &now.room, sizeof(Room))) { rm[0] = rm[1]; rm[1] = now.room; memcpy(tapZ[0], tapZ[1], sizeof tapZ[0]); rmFade = 0; } f32 f0 = rmFade, f1 = std::min(1.f, rmFade + f32(n) / (RATE * .25f)); rmFade = f1;
    for (int c = 0; c < 2; c++) for (u32 i = 0; i < n; i++) early[c][(earlyAt + i) & 16383] = wet[c][i];
    for (int s = 0; s < 2; s++) { f32 g0 = s ? f0 : 1 - f0, g1 = s ? f1 : 1 - f1; if (g0 <= 0 && g1 <= 0) continue; for (int k = 0; k < 8; k++) { auto& t = rm[s].tap[k]; if (t.left + t.right <= 0) continue; u32 d = std::clamp(u32(t.ms * 48), 24u, 15000u); f32 q = 1 - std::exp(-TAU * t.cut / RATE), z = tapZ[s][k]; const f32* e = early[k & 1]; for (u32 i = 0; i < n; i++) { z += (e[(earlyAt + i - d) & 16383] - z) * q; f32 g = z * (g0 + (g1 - g0) * f32(i) / f32(n)); roomOut[0][i] += g * t.left; roomOut[1][i] += g * t.right; } tapZ[s][k] = z; } } earlyAt += n;
    for (int c = 0; c < 2; c++) for (u32 i = 0; i < n; i++) { f32 x = wet[c][i]; for (auto& p : spread[c]) x = p.step(x); tankIn[c][i] = x; }
    f32 k = 1 - std::exp(-f32(n) / (RATE * .12f)), ws = now.room.wet * (1 - now.room.big), wb = now.room.wet * now.room.big; rtNow += (now.room.seconds - rtNow) * k; brNow += (now.room.bright - brNow) * k; f32 s0 = wetSmall, b0 = wetBig; wetSmall += (ws - wetSmall) * k; wetBig += (wb - wetBig) * k;
    if (s0 + wetSmall > 1e-4f) tank(small_, rtNow, brNow, tankIn, s0, wetSmall, n, roomOut); if (b0 + wetBig > 1e-4f) tank(big_, rtNow, brNow, tankIn, b0, wetBig, n, roomOut);
    f32 q = 1 - std::exp(-TAU * now.room.low / RATE); for (int c = 0; c < 2; c++) { f32 z = roomLow[c]; for (u32 i = 0; i < n; i++) { z += (roomOut[c][i] - z) * q; roomOut[c][i] -= z; } roomLow[c] = z; }
}
// ---- the desk
static Biquad deafLp[2], waterLp[2], deafB[2], waterB[2]; static f32 step_ = 0 /* how loud the bang bus is, for the others to step back */; static f32 look[2][128], env = 0, body_ = 0, squeeze = 1, lift = 2, heard = -45; static u32 lookAt; static All was; static f32 dc[2], dcx[2];
static void take() {
    All a; while (ringAll.get(a)) all = a; Cmd c; while (ring.get(c)) {
        if (c.op == Silence) { for (u32 i = 0; i < SLOTS; i++) if (play[i].on) { play[i].on = false; ended[i].store(play[i].gen, std::memory_order_release); } continue; }
        if (c.slot >= SLOTS) continue; Play& v = play[c.slot];
        if (c.op == Start) {
            if (!(c.sound & 0x80000000u) && !bank.there(c.sound)) { ended[c.slot].store(c.gen, std::memory_order_release); continue; } u32 seed = c.gen * 2654435761u + c.slot * 97 + 1; v = Play{}; v.on = true; v.gen = c.gen; v.sound = c.sound; v.bus = c.bus < Buses ? c.bus : 0; v.want = v.w = c.w; v.seed = seed; if (!(c.sound & 0x80000000u)) { const Sound& s = bank.of(c.sound); v.pos = f64(c.from) * s.rate; if (c.sound & SPOKEN) mouths[c.slot].open(bank.spokenData + s.at, s.peak, s.frames); } if (c.fade > 0) { v.fade = 0; v.fadeBy = 1 / (c.fade * RATE); }
            // the game's steps come in lumps, the sound flows: shots keep the spacing of the game's clock, about 10 ms behind it
            f64 due = c.stamp * RATE + clockOff, best = f64(played) + 480; if (!synced || std::fabs(due - best) > 2400) { clockOff += best - due; due = best; synced = true; } else clockOff += (best - due) * .02; v.wait = std::max<i64>(0, i64(due) + i64(c.delay * RATE) - played); if (c.bus == Ui) v.wait = i64(c.delay * RATE);
        } else if (v.on && v.gen == c.gen) { if (c.op == Set) { f32 p = c.w.pitch; v.want = c.w; if (p <= 0) v.want.pitch = v.w.pitch; } else if (c.op == Stop && !v.stopping) { v.stopping = true; v.fadeBy = -1 / (std::max(c.fade, .002f) * RATE); } }
    }
}
static f32 hushWant = 1, hushNow = 1; void hush(f32 k) { hushWant = k; }
static void block(f32* out, u32 n) {
    memset(bus, 0, sizeof bus); memset(wet, 0, sizeof wet); take(); f32 k = 1 - std::exp(-f32(n) / (RATE * .05f)), h0 = hushNow; hushNow += (hushWant - hushNow) * (1 - std::exp(-f32(n) / (RATE * .15f))); was = now; auto go = [&](f32 All::*m) { now.*m += (all.*m - now.*m) * k; }; for (auto m : {&All::deaf, &All::under, &All::indoors, &All::world, &All::air, &All::body, &All::ui, &All::music, &All::voice, &All::all}) go(m); now.room = all.room; if (all.stopped) now.all += (0 - now.all) * .6f;
    u32 count = 0; for (u32 i = 0; i < SLOTS; i++) if (play[i].on) { voice(i, n); count++; } mtr.voices = count; room(n);
    // ears that are deaf or under water, for the world and for the bangs alike. Of the room's answer each gets the share it has sent
    const f32 g0 = was.world * (1 - .6f * was.deaf) * (1 - .55f * was.under), g1 = now.world * (1 - .6f * now.deaf) * (1 - .55f * now.under), lost = std::max(now.deaf, was.deaf), mineOf = bangWet / (bangWet + restWet + 1e-12f), keep = std::exp(-f32(n) / (RATE * (.12f + rtNow * .3f))); bangWet *= keep; restWet *= keep; static f32 mineWas = 0; const f32 m0 = mineWas, m1 = mineWas = mineOf;
    auto ears = [&](f32* w, Biquad& d, Biquad& u) { if (lost > .005f || d.z1 != 0) { d.low(20000 * std::pow(.045f, clampf(now.deaf)), .7f); d.run(w, n); if (lost < .005f && std::fabs(d.z1) < 1e-7f) d.z1 = 0; } if (now.under > .005f) { u.low(20000 * std::pow(.02f, clampf(now.under)), .9f); u.run(w, n); } };
    for (int c = 0; c < 2; c++) {
        f32* w = bus[World][c]; add(w, bus[Air][c], was.air, now.air, n); add(w, roomOut[c], 1 - m0, 1 - m1, n); add(w, bus[Voice_][c], was.voice, now.voice, n); ears(w, deafLp[c], waterLp[c]); f32* q = bus[Bang][c]; add(q, roomOut[c], m0, m1, n); ears(q, deafB[c], waterB[c]);
        f32 mixd[BLOCK]; memset(mixd, 0, n * 4); add(mixd, w, g0 * h0, g1 * hushNow, n); add(mixd, bus[Body][c], was.body * h0, now.body * hushNow, n); add(mixd, bus[Ui][c], was.ui, now.ui, n); add(mixd, bus[Music][c], was.music, now.music, n); f32 a0 = was.all, a1 = now.all, x1 = dcx[c], y1 = dc[c]; for (u32 i = 0; i < n; i++) { f32 x = mixd[i] * (a0 + (a1 - a0) * f32(i) / f32(n)), y = x - x1 + .9985f * y1; x1 = x; y1 = y; out[i * 2 + c] = y; } dcx[c] = x1; dc[c] = y1;
    }
    // The span of life is wider than a living room: a wood at noon is 60 dB below a rifle. What is quiet is lifted up to 8 dB. Bangs are left out of that: a lift that is still up when the shot begins presses its edge flat against the limiter, and a wood lifted too far leaves the shot nothing to stand out from
    { f32 e = 0; for (u32 i = 0; i < n * 2; i++) e += out[i] * out[i]; if (!(e < 1e9f)) e = 0; f32 dB = 10 * std::log10(e / f32(n * 2) + 1e-9f); heard += (dB - heard) * (dB > heard ? .55f : 1 - std::exp(-f32(n) / (RATE * .9f))); f32 want = std::pow(10.f, (1 + 7 * clampf((-22 - heard) / 24)) / 20), g = lift; lift += (want - lift) * (want < lift ? .7f : .03f); f32 dg = (lift - g) / f32(n), b0 = g0 * h0 * was.all, db = (g1 * hushNow * now.all - b0) / f32(n), down = std::exp(-1 / (RATE * .42f)), low = 1;
        // everything else steps back behind a bang, within a millisecond and up to 16 dB, and comes back in half a second. It is the silence round it that makes a shot big
        for (u32 i = 0; i < n; i++) { f32 k = f32(i), l = bus[Bang][0][i] * (b0 + db * k), r = bus[Bang][1][i] * (b0 + db * k), a = std::max(std::fabs(l), std::fabs(r)); if (!(a < 1e6f)) l = r = a = 0; a = std::min(a, 1.f); step_ = a > step_ ? step_ + (a - step_) * .06f : step_ * down; f32 q = 1 / (1 + 5.3f * step_); low = std::min(low, q); f32 h = (g + dg * k) * q; out[i * 2] = out[i * 2] * h + l; out[i * 2 + 1] = out[i * 2 + 1] * h + r; } mtr.lift = lift; mtr.duck = low; }
    // limiter, 2 ms ahead. Two watches: the edge of a shot (a thousandth of a second) may pass, only the soft knee rounds it; what stays loud is held 3 dB below that, or the edge has nothing to stand out from, and let go within a fifth of a second. Nothing ever clips
    f32 pk = 0; const f32 lim = .64f, edge = 1.25f, rel = std::exp(-1 / (RATE * .012f)), slow = std::exp(-1 / (RATE * .16f)), up = 1 - std::exp(-1 / (RATE * .006f)), att = 1 - std::exp(-1 / (RATE * .0005f)); for (u32 i = 0; i < n; i++) { f32 l = out[i * 2], r = out[i * 2 + 1], a = std::max(std::fabs(l), std::fabs(r)); if (!(a < 1e6f)) { l = r = a = 0; } env = std::max(a, env * rel); body_ = env > body_ ? body_ + (env - body_) * up : body_ * slow; f32 g = 1; if (body_ > lim) g = lim / body_ * (1 + .12f * std::log10(body_ / lim)); if (env * g > edge) g = edge / env; squeeze += (g - squeeze) * (g < squeeze ? att : .002f); u32 p = lookAt++ & 127, q = (lookAt - 1 - 96) & 127; look[0][p] = l; look[1][p] = r; for (int c = 0; c < 2; c++) { f32 y = look[c][q] * squeeze, s = std::fabs(y); if (s > .8f) y = std::copysign(.8f + .165f * std::tanh((s - .8f) / .165f), y); out[i * 2 + c] = y; pk = std::max(pk, std::fabs(y)); } }
    mtr.peak = std::max(pk, mtr.peak * .95f); mtr.squeeze = squeeze; played += n;
}
void run(f32* s, u32 frames) {
    _mm_setcsr(_mm_getcsr() | 0x8040); u32 left = frames; while (left) { u32 n = std::min(left, BLOCK); f64 a = clk::now(); block(s, n); f32 ms = f32((clk::now() - a) * 1e3 * BLOCK / n); mtr.ms += (ms - mtr.ms) * .02f; mtr.worst = std::max(mtr.worst * .9995f, ms); s += n * 2; left -= n; }
}
void reset() { for (auto& p : play) p.on = false; Cmd c; while (ring.get(c)) {} All a; while (ringAll.get(a)) {} for (u32 i = 0; i < SLOTS; i++) ended[i].store(0); synced = false; clockOff = 0; all = now = {}; env = body_ = 0; bangWet = restWet = step_ = 0; for (int c = 0; c < 2; c++) deafLp[c] = waterLp[c] = deafB[c] = waterB[c] = {}; squeeze = 1; lift = 2; heard = -45; memset(small_.ring, 0, sizeof small_.ring); memset(big_.ring, 0, sizeof big_.ring); memset(early, 0, sizeof early); memset(look, 0, sizeof look); mtr = {}; }
}
