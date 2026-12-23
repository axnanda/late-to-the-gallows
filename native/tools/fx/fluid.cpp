// Makes the picture books of smoke, fire and fireballs from small simulations of hot air. A development tool, not part of the game.
//   g++ -O3 -march=native -ffast-math -fopenmp tools/fx/fluid.cpp -o fluid && ./fluid puff|flame|ball OUT.raw [n] [out]
// Output: 64 pictures of `out` x `out` x 8 bytes: light from right, up, front, opacity | left, down, back, heat. The light values say how much of a light from that side leaves towards the eye (six-way lighting).
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
typedef float f; typedef std::vector<f> F;
static int X, Y, Z; static inline int I(int x, int y, int z) { return x + X * (y + Y * z); }
static inline int cl(int a, int b) { return a < 0 ? 0 : a >= b ? b - 1 : a; }
static inline f samp(const F& a, f x, f y, f z) { x = std::min(std::max(x, 0.f), X - 1.001f); y = std::min(std::max(y, 0.f), Y - 1.001f); z = std::min(std::max(z, 0.f), Z - 1.001f); int i = (int)x, j = (int)y, k = (int)z; f u = x - i, v = y - j, w = z - k; const f* p = &a[I(i, j, k)]; int d = X, e = X * Y; f a0 = p[0] + (p[1] - p[0]) * u, a1 = p[d] + (p[d + 1] - p[d]) * u, a2 = p[e] + (p[e + 1] - p[e]) * u, a3 = p[e + d] + (p[e + d + 1] - p[e + d]) * u; a0 += (a1 - a0) * v; a2 += (a3 - a2) * v; return a0 + (a2 - a0) * w; }
static uint32_t H(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; return x ^ x >> 16; }
static f hv(int x, int y, int z, int s) { return (H(x * 73856093 ^ y * 19349663 ^ z * 83492791 ^ s * 2654435761u) >> 8) / 8388608.f - 1; }
static f noise(f x, f y, f z, int s) { int i = (int)floorf(x), j = (int)floorf(y), k = (int)floorf(z); f u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); f r = 0; for (int c = 0; c < 8; c++) r += hv(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2), s) * ((c & 1) ? u : 1 - u) * ((c >> 1 & 1) ? v : 1 - v) * ((c >> 2) ? w : 1 - w); return r; }
static f fbm(f x, f y, f z, int s, int o = 4) { f a = 1, r = 0, n = 0; for (int i = 0; i < o; i++) { r += a * noise(x, y, z, s + i); n += a; a *= .5f; x *= 2.03f; y *= 2.03f; z *= 2.03f; } return r / n; }
int main(int c, char** v) {
    std::string what = v[1]; int n = c > 3 ? atoi(v[3]) : 80, S = c > 4 ? atoi(v[4]) : 256; bool puff = what == "puff", flame = what == "flame", ball = what == "ball"; X = Z = n; Y = n; if (flame) { X = Z = n * 5 / 8; }
    int N = X * Y * Z; F u(N), w(N), q(N), d(N), t(N), p(N), dv(N), a(N), b(N), e(N), g(N), h(N), cx(N), cy(N), cz(N), cm(N); f mx = (X - 1) * .5f, mz = (Z - 1) * .5f;
    int warm = flame ? 90 : 0, sub = flame ? 2 : puff ? 2 : 2, frames = 64, extra = flame ? 20 : 0; f L = n / 80.f; // speeds in cells per step
    std::vector<uint8_t> out(size_t(S) * S * 8 * frames); std::vector<f> keep(size_t(S) * S * 8 * (frames + extra));
    if (puff) for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { f px = (x - mx) / n, py = (y - Y * .5f) / n, pz = (z - mz) / n, r = sqrtf(px * px + py * py + pz * pz) + .075f * fbm(px * 5, py * 5, pz * 5, 3) + .05f * fbm(px * 13, py * 13, pz * 13, 9); int i = I(x, y, z); d[i] = std::min(1.f, std::max(0.f, (.2f - r) * 14)); t[i] = d[i] * .3f; f k = 1.6f * L; u[i] = k * fbm(px * 6, py * 6, pz * 6, 21) + px * 3.4f * L; w[i] = k * fbm(px * 6, py * 6, pz * 6, 41) + py * 3.4f * L; q[i] = k * fbm(px * 6, py * 6, pz * 6, 61) + pz * 3.4f * L; }
    if (ball) for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { f px = (x - mx) / n, py = (y - Y * .24f) / n, pz = (z - mz) / n; int i = I(x, y, z); f r = sqrtf(px * px + py * py + pz * pz) + .035f * fbm(px * 9, py * 9, pz * 9, 5) + .02f * fbm(px * 23, py * 23, pz * 23, 7); f s = std::min(1.f, std::max(0.f, (.10f - r) * 25)); d[i] = s * .9f; t[i] = s * 1.35f; f k = 2.6f * L * std::max(0.f, 1 - 2.2f * sqrtf(px * px + py * py + pz * pz)); u[i] = k * fbm(px * 8, py * 8, pz * 8, 21, 3); w[i] = k * fbm(px * 8, py * 8, pz * 8, 41, 3); q[i] = k * fbm(px * 8, py * 8, pz * 8, 61, 3); }
    int total = warm + (frames + extra) * sub;
    for (int step = 0; step < total; step++) {
        f T = step / f(total);
        if (flame) { f ti = step * .06f; for (int z = 0; z < Z; z++) for (int y = 1; y < 4 * L + 1; y++) for (int x = 0; x < X; x++) { f px = (x - mx) / n, pz = (z - mz) / n, r = sqrtf(px * px + pz * pz); f m = std::min(1.f, std::max(0.f, (.13f + .05f * fbm(px * 9 + 3, ti, pz * 9, 11) - r) * 10)) * std::min(1.f, std::max(0.f, .60f + 1.1f * fbm(px * 13, ti * 1.7f, pz * 13, 17))); int i = I(x, y, z); t[i] = std::max(t[i], m * 1.15f); d[i] = std::max(d[i], m * .22f); w[i] += m * .10f * L; u[i] += m * .3f * L * fbm(px * 11, ti * 2, pz * 11, 31); q[i] += m * .3f * L * fbm(px * 11, ti * 2, pz * 11, 37); } }
        // forces: hot air rises, whirls are kept alive
        f lift = flame ? .165f : puff ? .02f : .085f, eps = flame ? .28f : puff ? .20f : .16f; 
#pragma omp parallel for
        for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); cx[i] = .5f * (q[i + X] - q[i - X] - w[i + X * Y] + w[i - X * Y]); cy[i] = .5f * (u[i + X * Y] - u[i - X * Y] - q[i + 1] + q[i - 1]); cz[i] = .5f * (w[i + 1] - w[i - 1] - u[i + X] + u[i - X]); cm[i] = sqrtf(cx[i] * cx[i] + cy[i] * cy[i] + cz[i] * cz[i]); }
#pragma omp parallel for
        for (int z = 2; z < Z - 2; z++) for (int y = 2; y < Y - 2; y++) for (int x = 2; x < X - 2; x++) { int i = I(x, y, z); f gx = cm[i + 1] - cm[i - 1], gy = cm[i + X] - cm[i - X], gz = cm[i + X * Y] - cm[i - X * Y], l = 1 / (sqrtf(gx * gx + gy * gy + gz * gz) + 1e-4f); gx *= l; gy *= l; gz *= l; f k = eps * std::min(1.f, (d[i] + t[i]) * 6); u[i] += k * (gy * cz[i] - gz * cy[i]); w[i] += k * (gz * cx[i] - gx * cz[i]) + lift * L * t[i] - .012f * L * d[i] * (ball ? 1 : 0); q[i] += k * (gx * cy[i] - gy * cx[i]); }
        // no cell may gain or lose air, except where it is heated: the ball swells
#pragma omp parallel for
        for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); dv[i] = .5f * (u[i + 1] - u[i - 1] + w[i + X] - w[i - X] + q[i + X * Y] - q[i - X * Y]); if (ball) dv[i] -= std::min(1.f, t[i]) * (step < 12 ? .46f * (1 - step / 12.f) : 0) * (1 + 1.6f * fbm(x * 9.f / n, y * 9.f / n, z * 9.f / n, 77, 2)) + (step < 60 ? .010f * t[i] : 0); if (puff) dv[i] -= d[i] * .004f; if (flame) dv[i] -= .012f * t[i]; }
        for (int it = 0; it < 26; it++) for (int col = 0; col < 2; col++)
#pragma omp parallel for
            for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1 + ((y + z + col) & 1); x < X - 1; x += 2) { int i = I(x, y, z); f s = p[i - 1] + p[i + 1] + (y > 1 || puff ? p[i - X] : p[i]) + p[i + X] + p[i - X * Y] + p[i + X * Y] - dv[i]; p[i] += 1.65f * (s / 6 - p[i]); }
#pragma omp parallel for
        for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); u[i] -= .5f * (p[i + 1] - p[i - 1]); w[i] -= .5f * (p[i + X] - p[i - X]); q[i] -= .5f * (p[i + X * Y] - p[i - X * Y]); if (y <= 1 && !puff && w[i] < 0) w[i] = 0; }
        // everything rides on the air. Velocity: one step back; smoke and heat: corrected steps, which stay sharp
        auto ride = [&](F& s, bool sharp) {
#pragma omp parallel for
            for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int i = I(x, y, z); a[i] = samp(s, x - u[i], y - w[i], z - q[i]); }
            if (!sharp) { e.swap(a); return; }
#pragma omp parallel for
            for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int i = I(x, y, z); f back = samp(a, x + u[i], y + w[i], z + q[i]), r = a[i] + .5f * (s[i] - back); int bx = cl((int)(x - u[i]), X - 1), by = cl((int)(y - w[i]), Y - 1), bz = cl((int)(z - q[i]), Z - 1); f lo = 1e9f, hi = -1e9f; for (int k = 0; k < 8; k++) { f m = s[I(bx + (k & 1), by + (k >> 1 & 1), bz + (k >> 2))]; lo = std::min(lo, m); hi = std::max(hi, m); } e[i] = std::min(hi, std::max(lo, r)); }
        };
        ride(d, true); g = e; ride(t, true); h = e; ride(u, true); F nu = e; ride(w, true); F nw = e; ride(q, true); q = e; u.swap(nu); w.swap(nw); d = g; t = h;
        // the two halves of the grid must not drift apart
        const f fl = ball ? .3f : .14f;
        for (F* s : {&u, &w, &q}) {
#pragma omp parallel for
            for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); a[i] = (*s)[i] * (1 - fl) + fl / 6 * ((*s)[i - 1] + (*s)[i + 1] + (*s)[i - X] + (*s)[i + X] + (*s)[i - X * Y] + (*s)[i + X * Y]); }
#pragma omp parallel for
            for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) memcpy(&(*s)[I(1, y, z)], &a[I(1, y, z)], (X - 2) * sizeof(f));
        }
        f vd = puff ? .992f : .996f;
#pragma omp parallel for
        for (int i = 0; i < N; i++) { u[i] *= vd; w[i] *= vd; q[i] *= vd; if (flame) { t[i] = std::max(0.f, t[i] - .0095f / L - .008f * t[i]); d[i] *= .985f; } else if (ball) { f old = t[i]; t[i] = std::max(0.f, t[i] - (.0035f + .011f * t[i] * t[i])); d[i] += (old - t[i]) * .55f; d[i] *= step > 70 ? .990f : .999f; } else { t[i] *= .97f; d[i] *= .9945f; } }
        // edges are open
        for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int m = std::min(std::min(x, X - 1 - x), std::min(z, Z - 1 - z)); m = std::min(m, Y - 1 - y); if (puff) m = std::min(m, y); if (m < 6) { f k = m / 6.f; int i = I(x, y, z); d[i] *= .7f + .3f * k; t[i] *= .7f + .3f * k; } }
        if (step < warm || (step - warm) % sub) continue; int fr = (step - warm) / sub; if (fr >= frames + extra) break;
        // light: how much arrives in each cell from six sides. Light that is scattered on goes further than the straight one: two thirds of the depth count little
        f sig = (ball ? 34.f : flame ? 14.f : 26.f) / n; static F lt[6]; for (auto& l : lt) l.assign(N, 0); auto tr = [](f tau) { return .55f * expf(-tau) + .30f * expf(-.35f * tau) + .15f * expf(-.1f * tau); };
#pragma omp parallel for
        for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) { f s = 0; for (int x = X - 1; x >= 0; x--) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[0][i] = tr(s); s += d[i] * sig * .5f; } s = 0; for (int x = 0; x < X; x++) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[1][i] = tr(s); s += d[i] * sig * .5f; } }
#pragma omp parallel for
        for (int z = 0; z < Z; z++) for (int x = 0; x < X; x++) { f s = 0; for (int y = Y - 1; y >= 0; y--) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[2][i] = tr(s); s += d[i] * sig * .5f; } s = 0; for (int y = 0; y < Y; y++) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[3][i] = tr(s); s += d[i] * sig * .5f; } }
#pragma omp parallel for
        for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { f s = 0; for (int z = Z - 1; z >= 0; z--) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[4][i] = tr(s); s += d[i] * sig * .5f; } s = 0; for (int z = 0; z < Z; z++) { int i = I(x, y, z); s += d[i] * sig * .5f; lt[5][i] = tr(s); s += d[i] * sig * .5f; } }
        // the eye looks from +z
        f* o = &keep[size_t(fr) * S * S * 8]; f view = flame ? Y : n;
#pragma omp parallel for schedule(dynamic, 4)
        for (int py = 0; py < S; py++) for (int px = 0; px < S; px++) { f x = mx + ((px + .5f) / S - .5f) * view, y = (1 - (py + .5f) / S) * Y - .5f; f T1 = 1, col[6] = {}, heat = 0; if (x > 0 && x < X - 1) for (f z = Z - 1.5f; z > 0; z -= .75f) { f de = samp(d, x, y, z), te = samp(t, x, y, z); if (de < .002f && te < .02f) continue; f al = 1 - expf(-std::max(0.f, de) * sig * .75f); f em = std::max(0.f, te - .12f); heat += T1 * em * em * (flame ? 1.5f : 2.6f) / n * 7; if (al > 1e-4f) for (int k = 0; k < 6; k++) col[k] += T1 * al * samp(lt[k], x, y, z); T1 *= 1 - al; if (T1 < .004f) break; } f ex = (px + .5f) / S - .5f, ey = (py + .5f) / S - .5f, er = flame ? fabsf(ex) : sqrtf(ex * ex + ey * ey), em2 = std::min(1.f, std::max(0.f, (.5f - er) / .13f)); if (flame) em2 *= std::min(1.f, (py + .5f) / S * 6) * std::min(1.f, (S - py - .5f) / S * 11); em2 = em2 * em2 * (3 - 2 * em2); T1 = 1 - (1 - T1) * em2; heat *= em2; f A = 1 - T1, inv = A > 1e-4f ? em2 / A : 0; f* r = o + (size_t(py) * S + px) * 8; r[0] = col[0] * inv; r[1] = col[2] * inv; r[2] = col[4] * inv; r[3] = A; r[4] = col[1] * inv; r[5] = col[3] * inv; r[6] = col[5] * inv; r[7] = heat; }
        if (fr % 16 == 0) { printf("%s picture %d\n", v[1], fr); fflush(stdout); }
    }
    for (int k = 0; k < extra; k++) for (size_t i = 0; i < size_t(S) * S * 8; i++) { f s = (k + .5f) / extra; f& r = keep[size_t(k) * S * S * 8 + i]; r = r * s + keep[size_t(frames + k) * S * S * 8 + i] * (1 - s); }   // the end runs over into the beginning
    for (size_t i = 0; i < out.size(); i++) { f z = keep[i]; if (i % 8 == 7) z = sqrtf(std::max(0.f, z) * .5f); out[i] = (uint8_t)std::min(255.f, std::max(0.f, z * 255 + .5f)); }
    FILE* o = fopen(v[2], "wb"); fwrite(out.data(), 1, out.size(), o); fclose(o);
}
