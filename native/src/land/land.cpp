// What the ground is: heights on a 1 m grid (2049 x 2049) and a 36 m grid out to 14 km, kinds, water, roads, brooks, stones. No drawing here (land_draw.cpp).
#include "land_data.h"
#include "../core/jobs.h"
#include "../game/events.h"
#include "../deep/deep.h"
namespace land {
static std::vector<f32> H, far_, wat, lo8[9], hi8[9]; static std::vector<u8> K, op, rk; static u32 fn = 0, ver = 0, stainN = 0; static f32 hLo = 0, hHi = 1, top = 0; static pack::File fileH; static std::vector<Changed> touched;
static std::vector<Road> rd; static std::vector<Line> ln; static std::vector<Brook> br; static std::vector<Pond> pd; static std::vector<Bridge> bg; static std::vector<Stone> st; static std::vector<Solid> so; static std::vector<u32> soAt, soIn; static std::vector<f32> roadD;
static std::vector<Changed> now, send; static std::vector<Dug> dug; struct DigRec { V3 p; f32 r, d; }; static std::vector<DigRec> digRec; static std::vector<Stain> sta; constexpr u32 STAINS = 4096;
const std::vector<f32>& map() { return H; } const std::vector<f32>& farMap() { return far_; } u32 farN() { return fn; } u32 mapVersion() { return ver; } std::vector<Changed>& toSend() { return send; } const std::vector<Dug>& dugs() { return dug; } const std::vector<Stain>& stains() { return sta; } u32 stainsEver() { return stainN; }
const std::vector<Road>& roads() { return rd; } const std::vector<Line>& lines() { return ln; } const std::vector<Brook>& brooks() { return br; } const std::vector<Pond>& ponds() { return pd; } const std::vector<Bridge>& bridges() { return bg; } const std::vector<Stone>& stones() { return st; } const std::vector<Solid>& solids() { return so; } const std::vector<Changed>& changed() { return now; }
// a grid of n x n points over -half..half, read smoothly
template <class T> static f32 grid(const std::vector<T>& a, u32 n, u32 parts, u32 part, f32 half, f32 x, f32 z) {
    f32 u = clampf((x + half) / (2 * half) * f32(n - 1), 0, f32(n - 1) - .001f), v = clampf((z + half) / (2 * half) * f32(n - 1), 0, f32(n - 1) - .001f); u32 i = u32(u), j = u32(v); f32 f = u - f32(i), g = v - f32(j); const T* p = &a[(size_t(j) * n + i) * parts + part]; size_t s = size_t(n) * parts;
    return (f32(p[0]) * (1 - f) + f32(p[parts]) * f) * (1 - g) + (f32(p[s]) * (1 - f) + f32(p[s + parts]) * f) * g;
}
static f32 inner(f32 x, f32 z) { f32 u = clampf(x + HALF, 0, 2047.999f), v = clampf(z + HALF, 0, 2047.999f); u32 i = u32(u), j = u32(v); f32 f = u - f32(i), g = v - f32(j); const f32* p = &H[size_t(j) * N + i]; return (p[0] * (1 - f) + p[1] * f) * (1 - g) + (p[N] * (1 - f) + p[N + 1] * f) * g; }
f32 bed(f32 x, f32 z) {
    if (H.empty()) return 300; f32 q = std::max(std::abs(x), std::abs(z)); if (!(q < 1023)) return fn && q < 1e6f ? grid(far_, fn, 1, 0, FAR_HALF, x, z) : 300; if (q > 983 && fn) { f32 w = (1023 - q) / 40; return grid(far_, fn, 1, 0, FAR_HALF, x, z) * (1 - w) + inner(x, z) * w; } return inner(x, z);
}
static bool onBridge(f32 x, f32 z, f32& y) { for (auto& b : bg) if (b.kind == 2) { f32 dx = x - b.p.x, dz = z - b.p.z; if (dx * dx + dz * dz > 100) continue; f32 c = std::cos(b.yaw), s = std::sin(b.yaw); if (std::abs(dx * c - dz * s) <= b.width / 2 && std::abs(dx * s + dz * c) <= b.length / 2) { y = b.y; return true; } } return false; }
f32 height(f32 x, f32 z) { f32 y; return onBridge(x, z, y) ? y : bed(x, z); }
V3 normal(f32 x, f32 z) { f32 y; if (onBridge(x, z, y)) return {0, 1, 0}; return norm(V3{bed(x - .6f, z) - bed(x + .6f, z), 1.2f, bed(x, z - .6f) - bed(x, z + .6f)}); }
f32 roadDist(f32 x, f32 z) { return roadD.empty() ? 32.f : std::abs(grid(roadD, 1025, 1, 0, HALF, x, z)); }
f32 open(f32 x, f32 z) { return op.empty() || std::max(std::abs(x), std::abs(z)) > HALF ? 0.f : grid(op, 1025, 1, 0, HALF, x, z) / 255; }
V3 rocky(f32 x, f32 z) { if (rk.empty()) return {}; f32 k = 1020.f; return V3{grid(rk, 256, 3, 0, k, x, z), grid(rk, 256, 3, 1, k, x, z), grid(rk, 256, 3, 2, k, x, z)} / 255; }
f32 waterLevel(f32 x, f32 z) { if (wat.empty() || std::max(std::abs(x), std::abs(z)) > 1023) return -1e9f; return wat[size_t(std::lround(z + HALF)) * N + size_t(std::lround(x + HALF))]; }
Spot spot(f32 x, f32 z) {
    Spot s{Leaves, 0, 0, .6f, .3f, 0, W.weather.tempC}; if (K.empty()) return s; bool in = std::max(std::abs(x), std::abs(z)) < 1023; f32 y; if (onBridge(x, z, y)) { s.kind = Boards; s.loud = .55f; s.soft = .1f; s.road = 1; return s; }
    s.kind = in ? Kind(K[size_t(std::lround(z + HALF)) * N + size_t(std::lround(x + HALF))]) : Leaves; f32 d = roadDist(x, z); s.road = 1 - smooth(1.9f, 3.0f, d); f32 l = waterLevel(x, z), b = bed(x, z); s.water = l > b ? l - b : 0; if (s.kind == Water && s.water <= .01f) s.kind = Mud; if (s.water > .03f) s.kind = Water;
    static const f32 loud[Kinds] = {1.f, .32f, .30f, .38f, .10f, .28f, .72f, .22f, .15f, .85f, .5f, .55f, .3f}, soft[Kinds] = {.30f, .35f, .30f, .28f, .6f, .75f, .12f, 0, 0, 1, .6f, .1f, .7f}, holds[Kinds] = {.9f, .9f, .8f, .8f, .8f, 1, .5f, .6f, .5f, 1, 1, .6f, .8f};
    s.wet = s.kind == Water ? 1.f : clampf(W.weather.wetness * holds[s.kind] + (s.kind == Mud ? .5f : 0) + rocky(x, z).y * .15f); f32 dry = s.kind == Leaves || s.kind == Needles || s.kind == Field ? .68f : .2f; s.loud = loud[s.kind] * (1 - dry * smooth(.15f, .8f, s.wet)); s.soft = clampf(soft[s.kind] + .25f * s.wet * (s.kind == Mud || s.kind == Field || s.kind == Grass ? 1 : 0)); s.warmthC = W.weather.tempC + (s.kind == Water ? 2.f : s.kind == Rock || s.kind == Asphalt ? 1.5f : 0); return s;
}
// ---- the highest and lowest ground of squares of 8, 16, 32 ... 2048 m
static void squares(i32 i0, i32 j0, i32 i1, i32 j1) {
    i0 = std::clamp(i0, 0, 255); j0 = std::clamp(j0, 0, 255); i1 = std::clamp(i1, 0, 255); j1 = std::clamp(j1, 0, 255);
    for (i32 j = j0; j <= j1; j++) for (i32 i = i0; i <= i1; i++) { f32 a = 1e9f, b = -1e9f; for (i32 y = 0; y <= 8; y++) { const f32* p = &H[size_t(j * 8 + y) * N + size_t(i * 8)]; for (i32 x = 0; x <= 8; x++) { a = std::min(a, p[x]); b = std::max(b, p[x]); } } lo8[0][size_t(j * 256 + i)] = a; hi8[0][size_t(j * 256 + i)] = b; }
    for (u32 l = 1; l <= 8; l++) { i32 m = 256 >> l; i0 >>= 1; j0 >>= 1; i1 >>= 1; j1 >>= 1; for (i32 j = j0; j <= j1; j++) for (i32 i = i0; i <= i1; i++) { f32 a = 1e9f, b = -1e9f; for (i32 q = 0; q < 4; q++) { size_t k = size_t((j * 2 + (q >> 1)) * m * 2 + i * 2 + (q & 1)); a = std::min(a, lo8[l - 1][k]); b = std::max(b, hi8[l - 1][k]); } lo8[l][size_t(j * m + i)] = a; hi8[l][size_t(j * m + i)] = b; } }
}
MinMax bounds(f32 x, f32 z, f32 size) {
    if (H.empty()) return {299, 301}; if (x >= -HALF && z >= -HALF && x + size <= HALF && z + size <= HALF && std::max({std::abs(x), std::abs(x + size), std::abs(z), std::abs(z + size)}) <= 976) { u32 l = 0; while (8 << l < size && l < 8) l++; f32 s = f32(8 << l); i32 m = 256 >> l, i = i32((x + HALF) / s), j = i32((z + HALF) / s); size_t k = size_t(std::min(j, m - 1) * m + std::min(i, m - 1)); return {lo8[l][k], hi8[l][k]}; }
    MinMax r{1e9f, -1e9f}; i32 n = std::clamp(i32(size / 36) + 1, 2, 12); for (i32 j = 0; j <= n; j++) for (i32 i = 0; i <= n; i++) { f32 y = bed(clampf(x + size * f32(i) / f32(n), -FAR_HALF, FAR_HALF), clampf(z + size * f32(j) / f32(n), -FAR_HALF, FAR_HALF)); r.lo = std::min(r.lo, y); r.hi = std::max(r.hi, y); } f32 more = size / f32(n) * .35f + 14; return {r.lo - more, r.hi + more};
}
void normalAt(u32 i, u32 j, i16 o[2]) { u32 a = i ? i - 1 : 0, b = std::min(i + 1, N - 1), c = j ? j - 1 : 0, d = std::min(j + 1, N - 1); f32 x = (H[size_t(j) * N + a] - H[size_t(j) * N + b]) / f32(b - a), z = (H[size_t(c) * N + i] - H[size_t(d) * N + i]) / f32(d - c), l = 1 / std::sqrt(x * x + z * z + 1); o[0] = i16(x * l * 32767); o[1] = i16(z * l * 32767); }
// ---- a line against the ground: whole squares above which it passes are jumped over, then metre by metre
bool ray(V3 a, V3 b, V3& hit) {
    if (H.empty() || deep::under(a)) return false; V3 d = b - a; f32 L = std::sqrt(d.x * d.x + d.z * d.z); if (L < 1e-3f) { f32 y = bed(a.x, a.z); if (a.y >= y && b.y < y) { hit = {a.x, y, a.z}; return true; } return false; }
    f32 t = 0, dt = .5f / L, g = a.y - bed(a.x, a.z), was = 0; if (g < 0) { hit = a; return true; }
    for (u32 n = 0; t < 1 && n < 20000; n++) {
        V3 p = a + d * t; f32 q = std::max(std::abs(p.x), std::abs(p.z)); f32 step = dt;
        if (q < 960) { for (i32 l = 4; l >= 0; l -= 2) { f32 s = f32(8 << l); i32 m = 256 >> l, i = i32((p.x + HALF) / s), j = i32((p.z + HALF) / s); f32 x0 = f32(i) * s - HALF, z0 = f32(j) * s - HALF, tx = d.x > 0 ? (x0 + s - p.x) / d.x : d.x < 0 ? (x0 - p.x) / d.x : 1e9f, tz = d.z > 0 ? (z0 + s - p.z) / d.z : d.z < 0 ? (z0 - p.z) / d.z : 1e9f, out = std::min(tx, tz) + 1e-3f * dt, y = std::min(p.y, p.y + d.y * std::min(out, 1 - t)); if (y > hi8[l][size_t(j * m + i)]) { step = std::max(out, 1e-3f * dt); break; } } }
        else if (d.y >= 0 && p.y > top + 700) return false; else step = std::max(dt, dt * std::min(30.f, g * .5f));
        was = t; t = std::min(1.f, t + step); p = a + d * t; g = p.y - bed(p.x, p.z);
        if (g < 0) { f32 u = was, v = t; for (int i = 0; i < 14; i++) { f32 m = (u + v) / 2; V3 r = a + d * m; if (r.y < bed(r.x, r.z)) v = m; else u = m; } hit = a + d * v; hit.y = bed(hit.x, hit.z); return !deep::hole(hit.x, hit.z, hit.y); }   // through a hatch into the halls
    }
    return false;
}
static f32 rough(i32 i, i32 j, u32 s) { u32 h = u32(i) * 374761393u + u32(j) * 668265263u + s * 144269u; h = (h ^ h >> 13) * 1274126177u; return f32((h ^ h >> 16) & 0xffff) / 65535.f - .5f; }
static void hole(V3 p, f32 r, f32 depth) {
    r = std::max(.9f, r); if (std::max(std::abs(p.x), std::abs(p.z)) > 960 || H.empty()) return; f32 R = r * 1.7f; i32 i0 = i32(std::ceil(p.x + HALF - R)), i1 = i32(std::floor(p.x + HALF + R)), j0 = i32(std::ceil(p.z + HALF - R)), j1 = i32(std::floor(p.z + HALF + R));
    for (i32 j = j0; j <= j1; j++) for (i32 i = i0; i <= i1; i++) { f32 q = std::hypot(f32(i) - HALF - p.x, f32(j) - HALF - p.z) / r * (1 + rough(i, j, 77) * .16f); f32& h = H[size_t(j) * N + size_t(i)]; if (q < 1) { h -= depth * (1 - q * q) * (1 - .35f * q * q); if (q < .8f && K[size_t(j) * N + size_t(i)] != Rock) K[size_t(j) * N + size_t(i)] = Mud; } if (q > .7f && q < 1.65f) h += depth * .22f * std::sin((q - .7f) / .95f * PI) * (.8f + rough(i, j, 78) * .5f); }
    squares((i0 >> 3) - 1, (j0 >> 3) - 1, (i1 >> 3) + 1, (j1 >> 3) + 1); Changed c{f32(i0) - HALF, f32(j0) - HALF, f32(i1) - HALF, f32(j1) - HALF}; if (now.size() < now.capacity()) now.push_back(c); if (send.size() < send.capacity()) { send.push_back(c); touched.push_back(c); } else if (!send.empty()) { auto& e = send.back(); e = {std::min(e.x0, c.x0), std::min(e.z0, c.z0), std::max(e.x1, c.x1), std::max(e.z1, c.z1)}; }
    if (dug.size() == dug.capacity() && !dug.empty()) dug.erase(dug.begin()); dug.push_back({p.x, p.z, r});
}
void dig(V3 p, f32 r, f32 d) { if (!(r > 0)) return; if (digRec.size() < digRec.capacity()) digRec.push_back({p, r, d}); hole(p, r, d); }
void stain(V3 p, f32 r, u32 what, f32 turn) { stainN++; Stain s{p.x, p.z, std::max(r, .05f), turn, what}; if (sta.size() < STAINS) sta.push_back(s); else sta[(stainN - 1) % STAINS] = s; }
// ---- loading
static void unpack() { auto q = fileH.as<u16>(32); H.resize(size_t(N) * N); f32 k = (hHi - hLo) / 65535; jobs::each(N, 128, [&](u32 a, u32 b) { for (size_t i = size_t(a) * N; i < size_t(b) * N; i++) H[i] = hLo + f32(q[i]) * k; });
    // the road runs over its culverts: the trench that was dug under it is closed between the two mouths
    for (auto& b : bg) if (b.kind != 2) { f32 c = std::cos(b.yaw), s = std::sin(b.yaw); auto across = [&](f32 along) { f32 w = 0; for (i32 i = -1; i <= 1; i++) w += inner(b.p.x + f32(i) * .8f * c + along * s, b.p.z - f32(i) * .8f * s + along * c); return w / 3; }; f32 e = b.length / 2 + 1.6f, y0 = std::max(across(-e), b.y - 1.2f), y1 = std::max(across(e), b.y - 1.2f);
        for (i32 j = i32(b.p.z) - 9; j <= i32(b.p.z) + 9; j++) for (i32 i = i32(b.p.x) - 9; i <= i32(b.p.x) + 9; i++) { f32 dx = f32(i) - b.p.x, dz = f32(j) - b.p.z, a = std::abs(dx * c - dz * s), l = dx * s + dz * c; if (a > b.width / 2 || std::abs(l) > e) continue; f32 t = (l + e) / (2 * e), y = mix(y0, y1, t); y = std::max(y, mix(y, b.y, smooth(1, .2f, std::abs(l) / e))) - .10f * smooth(2.2f, b.width / 2, a); size_t k = size_t(j + 1024) * N + size_t(i + 1024); H[k] = std::max(H[k], y); if (!wat.empty() && wat[k] < H[k]) wat[k] = -1e9f; } }
    // the toe of the barn's ramp lay before the small back door, a step of a metre in a passage as wide as a man: it is trimmed to a slope, 1.4 m from the wall
    for (i32 j = 374; j <= 388; j++) for (i32 i = -110; i <= -100; i++) { f32 dx = f32(i) + 103.87f, dz = f32(j) - 381.32f, a = -.735f * dx + .68f * dz /* along the wall, away from the ramp */, o = -.68f * dx - .735f * dz /* out from the wall */; if (o < -.4f || o > 5 || a < -1.6f || a > 5) continue; f32& h = H[size_t(j + 1024) * N + size_t(i + 1024)]; h = std::min(h, std::max(299.14f, 299.14f + 1.1f * std::max(0.f, o - 1.4f) + 2.5f * std::max(0.f, -a - .3f) + .8f * std::max(0.f, a - 3.5f))); }
    // under the plank bridge to the barn's upper door the bank ends below the planks: its edge stood up through them in four humps
    for (i32 j = 372; j <= 382; j++) for (i32 i = -108; i <= -96; i++) { f32 dx = f32(i) + 94.574f, dz = f32(j) - 384.88f, x = -.7199f * dx + .6941f * dz, o = -.6941f * dx - .7199f * dz /* out from the middle of the barn */; if (std::abs(x) > 3.3f || o < 9 || o > 12.45f) continue; f32& h = H[size_t(j + 1024) * N + size_t(i + 1024)]; h = std::min(h, 299.2f + (o < 11.35f ? 2.45f : 2.66f)); }
    for (u32 l = 0; l <= 8; l++) { size_t m = 256u >> l; lo8[l].resize(m * m); hi8[l].resize(m * m); } squares(0, 0, 255, 255); top = hi8[8][0]; ver++; }
void load() {
    if (!pack::has("data/land.height")) { WARN("the ground is missing: a flat one at 300 m"); return; }
    fileH = pack::get("data/land.height"); auto hd = fileH.as<f32>(); CHECK(fileH.as<u32>()[1] == N); hLo = hd[4]; hHi = hd[5];
    { auto f = pack::get("data/land.water"); auto q = f.as<u16>(); wat.resize(q.size()); f32 k = (hHi - hLo) / 65534; for (size_t i = 0; i < q.size(); i++) wat[i] = q[i] ? hLo + f32(q[i] - 1) * k : -1e9f; }
    { auto f = pack::get("data/land.far"); fn = f.as<u32>()[1]; auto v = f.as<f32>(); f32 a = v[4], k = (v[5] - a) / 65535; auto q = f.as<u16>(32); far_.resize(size_t(fn) * fn); for (size_t i = 0; i < far_.size(); i++) far_[i] = a + f32(q[i]) * k; }
    { auto f = pack::get("data/land.kinds"); K.assign(f.bytes.begin(), f.bytes.end()); } { auto f = pack::get("data/land.open"); op.assign(f.bytes.begin(), f.bytes.end()); } { auto f = pack::get("data/land.rock"); rk.assign(f.bytes.begin(), f.bytes.end()); }
    { auto f = pack::get("data/land.places"); auto v = f.as<f32>(); size_t i = 0; u32 n = u32(v[i++]); for (u32 k = 0; k < n; k++, i += 7) pd.push_back({v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], v[i + 5], v[i + 6]}); n = u32(v[i++]); for (u32 k = 0; k < n; k++, i += 8) bg.push_back({{v[i], v[i + 5], v[i + 1]}, v[i + 2], v[i + 3], v[i + 4], v[i + 5], v[i + 6], u32(v[i + 7])}); }
    unpack();
    { auto f = pack::get("data/land.lines"); auto v = f.as<f32>(); size_t i = 0; u32 n = u32(v[i++]); for (u32 k = 0; k < n; k++) { Line l; l.kind = u32(v[i]); l.width = v[i + 1]; u32 m = u32(v[i + 2]); i += 3; for (u32 q = 0; q < m; q++, i += 2) l.p.push_back({v[i], v[i + 1]}); if (l.kind < 2) { Road r; r.width = l.width; r.kind = l.kind ? Mud : Gravel; for (auto p : l.p) r.line.push_back({p.x, height(p.x, p.y), p.y}); rd.push_back(std::move(r)); } ln.push_back(std::move(l)); } }
    { roadD.assign(1025 * 1025, 32.f); for (auto& r : rd) if (r.kind == Gravel) for (size_t s = 0; s + 1 < r.line.size(); s++) { V3 a = r.line[s], b = r.line[s + 1]; f32 ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez; if (L2 < 1e-6f) continue; i32 i0 = std::max(0, i32((std::min(a.x, b.x) - 32 + HALF) / 2)), i1 = std::min(1024, i32((std::max(a.x, b.x) + 32 + HALF) / 2) + 1), j0 = std::max(0, i32((std::min(a.z, b.z) - 32 + HALF) / 2)), j1 = std::min(1024, i32((std::max(a.z, b.z) + 32 + HALF) / 2) + 1); for (i32 j = j0; j <= j1; j++) for (i32 i = i0; i <= i1; i++) { f32 x = f32(i) * 2 - HALF - a.x, z = f32(j) * 2 - HALF - a.z, t = clampf((x * ex + z * ez) / L2), d = std::hypot(x - ex * t, z - ez * t); f32& o = roadD[size_t(j) * 1025 + size_t(i)]; o = std::min(o, d); } } }
    { auto f = pack::get("data/land.brooks"); auto v = f.as<f32>(); size_t i = 0; u32 n = u32(v[i++]); for (u32 k = 0; k < n; k++) { Brook b; u32 m = u32(v[i++]); b.line.resize(m); memcpy(b.line.data(), &v[i], size_t(m) * sizeof(Brook::P)); i += size_t(m) * 9; br.push_back(std::move(b)); } }
    { auto f = pack::get("data/land.stones"); auto v = f.as<f32>(); st.resize(v.size() / 16); for (size_t k = 0; k < st.size(); k++) { auto* a = &v[k * 16]; st[k] = {u32(a[0]), {a[1], a[2], a[3]}, {a[4], a[5], a[6], a[7]}, {a[8], a[9], a[10]}, a[11], a[12], a[13], a[14], a[15]}; } }
    { auto f = pack::get("data/land.solids"); auto v = f.as<f32>(); so.resize(v.size() / 6); for (size_t k = 0; k < so.size(); k++) { auto* a = &v[k * 6]; so[k] = {a[0], a[1], a[2], a[3], a[4], i32(a[5])}; } auto cell = [](const Solid& s) { return u32(clampf((s.z + HALF) / 8, 0, 255)) * 256 + u32(clampf((s.x + HALF) / 8, 0, 255)); }; soAt.assign(65537, 0); for (auto& s : so) soAt[cell(s) + 1]++; for (u32 i = 0; i < 65536; i++) soAt[i + 1] += soAt[i]; auto at = soAt; soIn.resize(so.size()); for (u32 k = 0; k < so.size(); k++) soIn[at[cell(so[k])]++] = k; }
    now.reserve(64); send.reserve(256); touched.reserve(256); dug.reserve(512); digRec.reserve(1024); sta.reserve(STAINS); LOG("ground: %.1f to %.1f m, %zu stones, %zu solids, %zu brooks", hLo, hHi, st.size(), so.size(), br.size());
}
void solidsNear(V3 p, f32 r, std::vector<u32>& out) { if (soAt.empty()) return; auto c = [](f32 v) { return u32(clampf((v + HALF) / 8, 0, 255)); }; for (u32 j = c(p.z - r - 4); j <= c(p.z + r + 4); j++) for (u32 i = c(p.x - r - 4); i <= c(p.x + r + 4); i++) for (u32 k = soAt[j * 256 + i]; k < soAt[j * 256 + i + 1]; k++) { auto& s = so[soIn[k]]; if (sq(s.x - p.x) + sq(s.z - p.z) < sq(r + s.r)) out.push_back(soIn[k]); } }
static void putBack() { u32 v = ver; if (!digRec.empty()) { unpack(); if (v) ver = v; auto f = pack::get("data/land.kinds"); std::copy(f.bytes.begin(), f.bytes.end(), K.begin()); } digRec.clear(); dug.clear(); sta.clear(); send = touched; touched.clear(); /* the chip gets back the squares that were dug */ now.clear(); stainN = 0; }
void start() { putBack(); } void step() { ringsStep();
    static size_t old = 0; now.erase(now.begin(), now.begin() + (std::ptrdiff_t)std::min(old, now.size())); old = now.size();        // what was dug stays in the list for one whole round of steps: everybody sees it, before and after us
    ev::each<Blast>([](const Blast& b) { f32 h = height(b.at.x, b.at.z), up = b.at.y - h; if (up > 1.2f || up < -1) return; f32 r = .85f * std::cbrt(std::max(b.kg, .01f)) * (1 - .4f * std::max(up, 0.f)); stain({b.at.x, h, b.at.z}, r * 1.6f, 2, b.at.x); if (r > .8f) dig({b.at.x, h, b.at.z}, std::min(r * 1.25f, 3.f), std::min(r * .32f, .8f)); });
    ev::each<Down>([](const Down& d) { if (d.dead) stain(d.at, .42f, 0, d.at.z); });
}
void save(Out& o) { o.all(digRec); o.all(sta); o.put(stainN); } void load(In& in) { putBack(); std::vector<DigRec> d; in.all(d); in.all(sta); stainN = in.get<u32>(); if (in.bad) { sta.clear(); return; } sta.reserve(STAINS); for (auto& r : d) dig(r.p, r.r, r.d); now.clear(); }
void heights(std::vector<f32>& o, u32& n, f32& c, V3& k) { if (H.empty()) { n = 2; c = 2048; k = {-1024, 0, -1024}; o.assign(4, 300.f); return; } n = N; c = 1; k = {-1024, 0, -1024}; o = H; }
}
