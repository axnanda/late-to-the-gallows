#include "sky_in.h"
#include "../core/jobs.h"
#include "../deep/deep.h"
#include "../farm/farm.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../phys/phys.h"
#include "../../shaders/frame_cb.h"
#include "../render/draw.h"
#include "../render/passes.h"
static f32 h01(u32 x) { return (hash32(x) >> 8) * (1 / 16777216.f); }
static f32 vnoise(f32 x, f32 y) { f32 ix = std::floor(x), iy = std::floor(y); x -= ix; y -= iy; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); u32 kx = (u32)(i32)ix, ky = (u32)(i32)iy; f32 a = h01(kx * 7919u ^ hash32(ky)), b = h01((kx + 1) * 7919u ^ hash32(ky)), c = h01(kx * 7919u ^ hash32(ky + 1)), d = h01((kx + 1) * 7919u ^ hash32(ky + 1)); return mix(mix(a, b, x), mix(c, d, x), y); }   // same as vnoise in frame.hlsli
namespace sky {
State S; std::vector<u8> coverMap, deckMap, iceMap; std::vector<V2> lowMap;
// Gusts are hills in the wind that travel with it, 45 m long and 90 wide. shaders/ambient.hlsli has the same lines (gustAt).
f32 gust(V3 p) { f32 c = std::cos(W.weather.windDir), s = std::sin(W.weather.windDir), a = p.x * c + p.z * s - S.gustAt, b = p.z * c - p.x * s, n = vnoise(a / 45 + 512, b / 90 + 512) * .65f + vnoise(a / 17 + 700, b / 31 + 700) * .35f; return .35f + 2.6f * n * n; }
f32 cloudThick(f32 cover, f32 map) { return clampf((map - (1 - cover) * .92f + .35f * clampf((cover - .85f) * 6.7f) /* rain has no holes: as in ambient.hlsli and sky_cloud.cs */) * 3.2f); }
f32 coverAt(f32 x, f32 z) { f32 u = (x - S.drift.x) / COVER_M * COVER, v = (z - S.drift.y) / COVER_M * COVER, fu = std::floor(u), fv = std::floor(v); u32 a = u32(i32(fu)) & (COVER - 1), b = u32(i32(fv)) & (COVER - 1), a1 = (a + 1) & (COVER - 1), b1 = (b + 1) & (COVER - 1); u -= fu; v -= fv; const u8* m = coverMap.data(); return mix(mix(f32(m[b * COVER + a]), f32(m[b * COVER + a1]), u), mix(f32(m[b1 * COVER + a]), f32(m[b1 * COVER + a1]), u), v) / 255; }
f32 cloudShadow(V3 p) { f32 up = std::max(S.mainDir.y, .05f), k = (CLOUD_LOW + 150 - p.y) / up, t = cloudThick(W.weather.cloud, coverAt(p.x + S.mainDir.x * k, p.z + S.mainDir.z * k)); return mix(1.f, .55f, W.weather.deck) * mix(std::exp(-t * 3.6f), 0.f, smooth(.8f, 1.f, W.weather.cloud) * .9f); }
static f32 lattice(i32 x, i32 y, i32 nx, i32 ny, u32 k) { return h01(u32((x % nx + nx) % nx) * 7919u ^ hash32(u32((y % ny + ny) % ny) * 31u + k)); }
static f32 tile(f32 x, f32 y, i32 nx, i32 ny, u32 k) { x *= nx; y *= ny; f32 ix = std::floor(x), iy = std::floor(y); x -= ix; y -= iy; x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); i32 a = (i32)ix, b = (i32)iy; return mix(mix(lattice(a, b, nx, ny, k), lattice(a + 1, b, nx, ny, k), x), mix(lattice(a, b + 1, nx, ny, k), lattice(a + 1, b + 1, nx, ny, k), x), y); }
static f32 cells(f32 x, f32 y, i32 n, u32 k) { x *= n; y *= n; i32 a = (i32)std::floor(x), b = (i32)std::floor(y); f32 best = 9; for (i32 j = -1; j < 2; j++) for (i32 i = -1; i < 2; i++) { f32 px = a + i + lattice(a + i, b + j, n, n, k), py = b + j + lattice(a + i, b + j, n, n, k + 77); best = std::min(best, sq(px - x) + sq(py - y)); } return 1 - std::min(1.f, std::sqrt(best)); }
template <class F> static std::vector<u8> field(F at) {                // spread evenly, so that "cloud" is the share of sky that is covered
    std::vector<f32> f(COVER * COVER); jobs::each(COVER, 16, [&](u32 a, u32 b) { for (u32 y = a; y < b; y++) for (u32 x = 0; x < COVER; x++) f[y * COVER + x] = at(f32(x) / COVER, f32(y) / COVER); });
    std::vector<f32> s = f; std::sort(s.begin(), s.end()); f32 lo = s[s.size() / 200], hi = s[s.size() - s.size() / 200]; std::vector<u8> o(f.size());
    for (size_t i = 0; i < f.size(); i++) { f32 rank = f32(std::lower_bound(s.begin(), s.end(), f[i]) - s.begin()) / f32(s.size()); o[i] = (u8)(255 * clampf(mix((f[i] - lo) / (hi - lo), rank, .75f))); } return o;
}
void makeCover() {
    if (!coverMap.empty()) return;
    // heaps 700 to 1500 m wide in groups, few scraps between them: a sky of scraps looks like flakes of cotton
    coverMap = field([](f32 u, f32 v) { f32 a = u + (tile(u, v, 23, 23, 11) - .5f) * .012f, b = v + (tile(u, v, 23, 23, 12) - .5f) * .012f; return tile(u, v, 4, 4, 1) * .42f + tile(u, v, 9, 9, 2) * .2f + cells(a, b, 9, 3) * .52f + cells(a, b, 21, 4) * .26f + cells(a, b, 47, 5) * .10f + tile(u, v, 97, 97, 7) * .03f; });
    // small heaps high up, 200 to 400 m wide, in fields with ragged ends
    deckMap = field([](f32 u, f32 v) { f32 a = u + (tile(u, v, 13, 13, 21) - .5f) * .03f, b = v + (tile(u, v, 13, 13, 22) - .5f) * .03f; return tile(u, v, 3, 3, 31) * .45f + tile(u, v, 7, 7, 32) * .3f + cells(a, b, 37, 33) * .36f + cells(a, b, 71, 34) * .2f + tile(u, v, 150, 150, 35) * .06f; });
    // ice that falls out of the clouds is drawn out by the wind up there: noise twelve times longer than wide, bent by wide noise
    iceMap.resize(ICE * ICE * 2); jobs::each(ICE, 16, [&](u32 s, u32 e) { for (u32 y = s; y < e; y++) for (u32 x = 0; x < ICE; x++) { f32 u = f32(x) / ICE, v = f32(y) / ICE, b = v + (tile(u, v, 3, 3, 1) - .5f) * .16f + (tile(u, v, 7, 6, 2) - .5f) * .05f + (tile(u, v, 17, 15, 3) - .5f) * .010f, a = u + (tile(u, v, 4, 5, 4) - .5f) * .1f;
        f32 t = tile(a, b, 2, 14, 5) * .30f + tile(a, b, 5, 37, 6) * .27f + tile(a, b, 9, 83, 7) * .21f + tile(a, b, 17, 171, 8) * .14f + tile(a, b, 29, 331, 9) * .08f, g = tile(u, v, 3, 4, 10) * .5f + tile(a, b, 7, 11, 11) * .32f + tile(a, b, 17, 29, 12) * .18f; u8* o = &iceMap[(size_t(y) * ICE + x) * 2]; o[0] = (u8)(255 * clampf((t - .5f) * 1.9f + .5f)); o[1] = (u8)(255 * clampf((g - .5f) * 1.7f + .5f)); } });
}
void makeLow() {                                                       // ground every 8 m and how deep it lies under what surrounds it: mist gathers there
    lowMap.assign(LOW * LOW, {}); std::vector<f32> h(LOW * LOW), a(LOW * LOW), b(LOW * LOW);
    jobs::each(LOW, 16, [&](u32 s, u32 e) { for (u32 y = s; y < e; y++) for (u32 x = 0; x < LOW; x++) h[y * LOW + x] = land::height(LAND_CORNER + (x + .5f) * LOW_M, LAND_CORNER + (y + .5f) * LOW_M); });
    a = h; for (int pass = 0; pass < 2; pass++) { constexpr i32 R = 9; for (i32 y = 0; y < (i32)LOW; y++) for (i32 x = 0; x < (i32)LOW; x++) { f32 s = 0; for (i32 k = -R; k <= R; k++) s += a[y * LOW + std::clamp(x + k, 0, (i32)LOW - 1)]; b[y * LOW + x] = s / (2 * R + 1); } for (i32 y = 0; y < (i32)LOW; y++) for (i32 x = 0; x < (i32)LOW; x++) { f32 s = 0; for (i32 k = -R; k <= R; k++) s += b[std::clamp(y + k, 0, (i32)LOW - 1) * LOW + x]; a[y * LOW + x] = s / (2 * R + 1); } }
    for (u32 i = 0; i < LOW * LOW; i++) lowMap[i] = {h[i], smooth(.5f, 7.f, a[i] - h[i])};
}
static V2 lowAt(f32 x, f32 z) { if (lowMap.empty()) return {}; x = clampf((x - LAND_CORNER) / LOW_M - .5f, 0, LOW - 1.001f); z = clampf((z - LAND_CORNER) / LOW_M - .5f, 0, LOW - 1.001f); u32 a = (u32)x, b = (u32)z; x -= a; z -= b; const V2* p = &lowMap[b * LOW + a]; return (p[0] * (1 - x) + p[1] * x) * (1 - z) + (p[LOW] * (1 - x) + p[LOW + 1] * x) * z; }
static f32 baseFog() { return .00006f + .0045f * sq(W.weather.fog) + .0012f * W.weather.rain; }   // 1/m
static f32 mist() { f32 calm = 1 - smooth(1.5f, 6.f, W.weather.windSpeed); return (.0012f + .028f * W.weather.fog) * calm * (.45f + .55f * S.night) * (1 - W.weather.rain * .7f); }
void updateLight() {
    S.b = air::bodies(W.hour); f32 ph = S.b.moonFull; auto disc = [](f32 y, f32 r) { return smooth(-r, r, y); };
    S.sunLux = air::trueColor(air::through(air::EYE, std::max(S.b.sun.y, -.0021f)) * air::SUN_LUX) * disc(S.b.sun.y + .004f, .0048f); f32 moon = .33f * std::pow(ph, 1.6f) * 2.2f /* a little brighter than life: one has to play by it */; S.moonLux = air::through(air::EYE, std::max(S.b.moon.y, -.002f)) * V3{.95f, .985f, 1.045f} * (moon * MOON_SOFT) * disc(S.b.moon.y, .01f);
    f32 sl = dot(S.sunLux, {.2126f, .7152f, .0722f}); bool sun = sl > .35f; S.mainDir = sun ? S.b.sun : S.b.moon.y > 0 ? S.b.moon : V3{.3f, .9f, .2f}; if (S.mainDir.y < .015f) S.mainDir = norm(V3{S.mainDir.x, .015f, S.mainDir.z}); S.mainLux = sun ? S.sunLux : S.moonLux;
    S.night = smooth(-2.f, -9.f, std::asin(S.b.sun.y) * 180 / PI) ; if (S.b.sun.y > 0) S.night = 0;
    // the sun shines on a cloud at 8.5 km until it stands 3 degrees under the hills, and its light has gone twice through the thick air by then: red. After that the moon
    { static const f32 KM[3] = {1.9f, 4, 8.5f}; auto lamp = [&](V3 to, V3 lux, V3* o) { f32 sum = 0; for (int k = 0; k < 3; k++) { f32 r = air::EYE + KM[k], dip = std::sqrt(1 - sq(air::BOTTOM / r)), on = smooth(-dip - .013f, -dip + .0047f, to.y) * .72f + .28f * smooth(-dip - .040f, -dip + .0047f, to.y) /* light bent and scattered round the earth: the last red goes slowly */; o[k] = on > 0 ? air::trueColor(air::through(r, std::max(to.y, -dip + .0004f)) * lux) * on : V3{}; sum += o[k].x; } return sum; };
      S.cloudMoon = lamp(S.b.sun, air::SUN_LUX, S.cloudSun) < 1; S.cloudWay = S.b.sun; if (S.cloudMoon) { lamp(S.b.moon, V3{.95f, .985f, 1.045f} * (moon * MOON_SOFT), S.cloudSun); S.cloudWay = S.b.moon; for (V3& o : S.cloudSun) { f32 l = dot(o, {.2126f, .7152f, .0722f}); o = mix(o, V3{.90f, .98f, 1.17f} * l, .92f) /* a moon that sets is red, but nobody sees colour in so little light: clouds at two o'clock were dark red */; } } }
    // light from the whole sky: 64 directions, nine numbers
    air::Sh c{}; V3 moonOut = V3{.93f, .98f, 1.08f} * moon; constexpr u32 N = 64; f32 cover = W.weather.cloud; V3 fromSun = S.sunLux * std::max(S.b.sun.y, 0.f) + S.moonLux * std::max(S.b.moon.y, 0.f);
    auto basis = [](V3 d, f32 w[9]) { w[0] = .282095f; w[1] = .488603f * d.y; w[2] = .488603f * d.z; w[3] = .488603f * d.x; w[4] = 1.092548f * d.x * d.y; w[5] = 1.092548f * d.y * d.z; w[6] = .315392f * (3 * d.z * d.z - 1); w[7] = 1.092548f * d.x * d.z; w[8] = .546274f * (d.x * d.x - d.y * d.y); };
    for (u32 i = 0; i < N; i++) { f32 y = (i + .5f) / N, r = std::sqrt(1 - y * y), a = i * 2.39996323f; V3 d{r * std::cos(a), y, r * std::sin(a)}, L{.00025f, .0003f, .00042f} /* airglow, stars, far towns */; if (S.b.sun.y > -.33f) L += air::trueColor(air::skyLight(d, S.b.sun, 14) * air::SUN_LUX); if (S.b.moon.y > -.1f && S.b.sun.y < .02f) L += air::skyLight(d, S.b.moon, 12) * moonOut; f32 w[9]; basis(d, w); for (int k = 0; k < 9; k++) c.c[k] += L * (w[k] * TAU / N); }
    S.clear = c; V3 e = air::irradiance(c, {0, 1, 0}) + fromSun; V3 grey{dot(e, {.2126f, .7152f, .0722f}), 0, 0}; grey.y = grey.z = grey.x; V3 lit = mix(e, grey, .4f) * (mix(.62f, .50f, smooth(.3f, 1.f, cover)) / PI);   // brightness of clouds as seen from below
    f32 share = clampf(cover * .85f); air::Sh over{}; for (u32 i = 0; i < N; i++) { f32 y = (i + .5f) / N, r = std::sqrt(1 - y * y), a = i * 2.39996323f; V3 d{r * std::cos(a), y, r * std::sin(a)}; f32 w[9]; basis(d, w); for (int k = 0; k < 9; k++) over.c[k] += lit * ((1 + 2 * y) / 2 * w[k] * TAU / N); }
    f32 high = clampf(W.weather.ice * .28f + W.weather.deck * .45f) * (1 - share); V3 glow = S.cloudSun[2] * (W.weather.ice * .012f) + S.cloudSun[1] * (W.weather.deck * .03f); { f32 l = dot(glow, {.2126f, .7152f, .0722f}); glow = mix(glow, V3{l, l, l}, .45f) /* or the eye takes the red ground for the colour of the light, and the whole picture turns to the other side, green */; } air::Sh top{}; for (u32 i = 0; i < N; i++) { f32 y = (i + .5f) / N, r = std::sqrt(1 - y * y), a = i * 2.39996323f; f32 w[9]; basis({r * std::cos(a), y, r * std::sin(a)}, w); for (int k = 0; k < 9; k++) top.c[k] += glow * (w[k] * TAU / N); }   // red clouds after sunset light the land red
    for (int k = 0; k < 9; k++) S.all.c[k] = c.c[k] * (1 - share - high * .5f) + over.c[k] * share + top.c[k] * (1 - share);
    V3 E = air::irradiance(S.all, {0, 1, 0}); f32 pass = mix(1.f, .12f, cover); S.up = E * (1 / PI); S.down = (E * .55f + fromSun * (pass * .45f)) * V3{.135f, .108f, .075f} * (1 / PI);
    W.sunDir = S.mainDir; W.sunLux = sl; W.moonLux = dot(S.moonLux, {.2126f, .7152f, .0722f}); W.skyLux = dot(E, {.2126f, .7152f, .0722f});
}
static void asked(Weather& w) { f32 a, b, e, g, h, t; f32 ice = w.ice, deck = w.deck; int n = sscanf(plat::option("weather").c_str(), "%f,%f,%f,%f,%f,%f,%f,%f", &a, &b, &e, &g, &h, &t, &ice, &deck); w.ice = ice; w.deck = deck; if (n >= 5) w.cloud = a, w.rain = b, w.fog = e, w.windSpeed = g, w.wetness = h; if (n >= 6) w.tempC = t; }   // --weather=cloud,rain,fog,wind m/s,wet[,degrees[,ice[,deck]]] : for pictures
void start() { air::makeTables(); makeCover(); gridReset(); S = {}; asked(W.weather); S.goal = W.weather; /* --weather=cloud,rain,fog,wind m/s,wet : for pictures */ S.puddles = W.weather.wetness * .5f; Rng r(W.seed * 7919ull + 11); S.drift = {r.range(0, COVER_M), r.range(0, COVER_M)}; S.gustAt = r.range(0, 4000); updateLight(); }
// Where the wind has brought the clouds to when an evening begins: by chance, but so that who steps out where it starts (west road, looking east to the fuse pole) or stands on the hill of the title (looking south) sees them, and stands in the sun.
static const V3 STANDS[2] = {{-474, 290, 357}, {20, 460, -315}};
static void place() {
    f32 c = W.weather.cloud; if (c < .02f || c > .8f) return; Rng r(W.seed * 104729ull + 3); V2 best = S.drift; f32 least = 1e9f;
    for (int n = 0; n < 24; n++) { S.drift = {r.range(0, COVER_M), r.range(0, COVER_M)}; f32 off = 0; for (int k = 0; k < 2; k++) { V3 at = STANDS[k]; f32 seen = 0; for (int i = 0; i < 96; i++) { f32 a = (i % 12 - 5.5f) * .15f + (k ? 0 : PI / 2), d = 2200 + 700.f * f32(i / 12); seen += cloudThick(c, coverAt(at.x + std::sin(a) * d, at.z + std::cos(a) * d)) > .25f; } off += std::abs(seen / 96 - std::min(c * 1.25f, .6f)) + (1 - cloudShadow(at)) * .5f; } if (off < least) least = off, best = S.drift; }
    S.drift = best;
}
void setWeather(const Weather& w, f32 seconds) { S.goal = w; S.rate = seconds > .02f ? 1 / seconds : 60; if (seconds <= .02f) { asked(S.goal); W.weather = S.goal; S.puddles = S.goal.wetness * .5f; updateLight(); if (W.time == 0) place(); } }
void step() {
    if (lowMap.empty()) makeLow();
    Weather& w = W.weather; f32 dt = W.dt * W.worldSpeed / 4 /* the clock runs four times faster than life; when it is let run, so does the weather */; dt = std::max(dt, W.dt);
    if (S.rate > 0) { f32 k = 1 - std::exp(-3 * S.rate * dt); w.cloud = mix(w.cloud, S.goal.cloud, k); w.rain = mix(w.rain, S.goal.rain * (S.goal.rain > w.rain ? smooth(.70f, .88f, w.cloud) : 1.f) /* first the lid closes, then it rains: rain fell out of a broken sky into the sun; and it has stopped before the lid breaks */, S.goal.rain < w.rain ? std::min(k * 4, 1.f) : k); w.fog = mix(w.fog, S.goal.fog, k); w.ice = mix(w.ice, S.goal.ice, k); w.deck = mix(w.deck, S.goal.deck, k); w.windSpeed = mix(w.windSpeed, S.goal.windSpeed, k); w.windDir += wrapAngle(S.goal.windDir - w.windDir) * k; }
    w.tempC = ease(w.tempC, S.goal.tempC - S.night * mix(5.f, 1.5f, w.cloud) - w.rain * 1.2f, .02f, dt);   // clear nights grow cold
    f32 goal = w.rain > .02f ? 1 : S.goal.wetness; w.wetness = toward(w.wetness, goal, dt * (w.rain > .02f ? w.rain / 90 : .0006f)); S.puddles = toward(S.puddles, w.rain > .05f ? w.rain : w.wetness * .4f, dt * (w.rain > .05f ? .006f : .0012f));
    V2 d{std::cos(w.windDir), std::sin(w.windDir)}; S.gustAt += w.windSpeed * 1.25f * W.dt; S.drift = S.drift + d * ((6 + w.windSpeed * 1.8f) * dt);
    if (S.wait-- == 0) { S.wait = 14; updateLight(); }
    gridStep(); fill(render::constants());
}
void save(Out& o) { o.put(S.goal); o.put(S.rate); o.put(S.drift); o.put(S.gustAt); o.put(S.puddles); }
void load(In& i) { S.goal = i.get<Weather>(); S.rate = i.get<f32>(); S.drift = i.get<V2>(); S.gustAt = i.get<f32>(); S.puddles = i.get<f32>(); updateLight(); S.wait = 14; }
f32 lightAt(V3 p) {
    if (p.y < -1e8f) return 0; V3 head = p + V3{0, .4f, 0};
    if (deep::under(p)) { // in the halls there is no day: only what hangs there, and lamps in hands
        f32 lux = .02f, own = 0; static thread_local std::vector<draw::Light> l; const V3 LUM{.2126f, .7152f, .0722f}; for (auto& x : farm::lights()) { if (x.lit < .02f || x.dead) continue; V3 d = x.at - head; f32 r2 = std::max(len2(d), .04f); if (r2 > sq(x.range) || std::abs(d.y) > 7) continue; f32 r = std::sqrt(r2), c = x.cosOut < -.99f ? 1.f : sq(clampf((-dot(d, norm(x.dir)) / r - x.cosOut) / std::max(x.cosIn - x.cosOut, 1e-3f))), e = dot(x.candela, LUM) * x.lit * sq(clampf(1 - sq(r2 / sq(x.range)))) * c / r2; if (e < .05f || (r > .7f && !phys::clear(head, head + d * (1 - .45f / r)))) continue; lux += e; }
        l.clear(); draw::lampsAt(head, .08f, l); for (auto& x : l) { V3 d = x.p - head; f32 r2 = std::max(len2(d), .04f), r = std::sqrt(r2); if (x.cosOut < -.99f || (r > .7f && !phys::clear(head, head + d * (1 - .45f / r)))) continue; own += dot(x.color, LUM) * sq(clampf(1 - sq(r2 / sq(x.range)))) * sq(clampf((-dot(d, norm(x.dir)) / r - x.cosOut) / std::max(x.cosIn - x.cosOut, 1e-3f))) / r2; } return std::max(lux, own);
    }
    f32 main = dot(S.mainLux, {.2126f, .7152f, .0722f}) / (W.sunLux > .35f ? 1 : MOON_SOFT) /* the picture shows softer moonlight; eyes in the game are balanced for the old number */, roof = forest::roof(p), sky = W.skyLux * (1 - .72f * roof);
    if (phys::RayHit h = phys::ray(head, head + V3{0, 14, 0}, phys::World)) sky *= .12f;   // under a roof: what comes in by doors and gaps
    f32 direct = 0; if (main > .01f) { f32 c = cloudShadow(p); if (c > .01f && phys::clear(head, head + S.mainDir * 60)) direct = main * c * (1 - forest::cover(head, head + S.mainDir * 70)) * clampf(.35f + S.mainDir.y); }
    f32 lamps = 0; if (W.sunLux < 3000) { static thread_local std::vector<draw::Light> l; l.clear(); draw::lampsAt(head, .08f, l); for (auto& x : l) { V3 d = x.p - head; f32 r2 = std::max(len2(d), .04f), r = std::sqrt(r2); if (r > .7f && !phys::clear(head, head + d * (1 - .45f / r))) continue; f32 c = x.cosOut < -.99f ? 1.f : sq(clampf((-dot(d, norm(x.dir)) / r - x.cosOut) / std::max(x.cosIn - x.cosOut, 1e-3f))); lamps += dot(x.color, V3{.2126f, .7152f, .0722f}) * sq(clampf(1 - sq(r2 / sq(x.range)))) * c / r2; } }   // .45: the glass and the shade of the lamp itself
    return direct + sky + main * .02f * (1 - roof) + lamps;
}
f32 fogBetween(V3 a, V3 b) { f32 n = len(b - a); if (n < 1) return 0; f32 od = 0, h = mist(), base = baseFog(); for (int i = 0; i < 5; i++) { V3 p = mix(a, b, (i + .5f) / 5); V2 l = lowAt(p.x, p.z); od += base + h * l.y * std::exp(-std::max(p.y - l.x, 0.f) / 2.6f); } od *= n / 5; return 1 - std::exp(-od - W.weather.rain * n * .0011f); }
void fillNumbers(FrameCB& f) {
    const Weather& w = W.weather; f.sun = v4(S.mainDir, .00465f); f.sunColor = v4(S.mainLux, std::max(.002f, cloudShadow({f.eye.x, f.eye.y, f.eye.z}))); f.light.w = S.night; f.skyUp = v4(S.up, 0); f.skyDown = v4(S.down, 0);
    f.wind = {std::cos(w.windDir) * w.windSpeed, std::sin(w.windDir) * w.windSpeed, S.gustAt, clampf(w.windSpeed / 12)}; f.wet = {w.wetness, w.rain, S.puddles, clampf(S.night * (1 - w.windSpeed / 6)) * (1 - w.cloud * .6f) * smooth(2.5f, -1.5f, w.tempC)};   // w: hoar frost on what lies under the open sky
    f.fog = {baseFog(), 1 / 90.f, 240, .72f};
}
f32 mistNow() { return mist(); }
}
V3 wind(V3 p) { f32 g = sky::gust(p) * W.weather.windSpeed; return {g * std::cos(W.weather.windDir), 0, g * std::sin(W.weather.windDir)}; }
