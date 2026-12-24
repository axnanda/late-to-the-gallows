// The sky on the chip: tables, haze, sky and haze over the picture. What it costs: docs/sky.md
#include "../deep/deep.h"
#include "sky_in.h"
#include "stars.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../game/game.h"
#include "../render/draw.h"
#include "../render/passes.h"
#include "../render/scene.h"
#include "../../shaders/frame_cb.h"
#include "../../shaders/sky_info.h"
namespace sky {
using namespace gpu;
static bool made, fine; static Pso pView, pHaze, pSum, pApply, pCloud, pStars, pMotes; static Buf stars; static u32 starCount; static Tex tDome[3], tNoise, tIce, tDeck; static Tex tView, tThrough, tMany, tCover, tLow, tHaze[2], tSum; static Buf info; static u32 hazeAt; static bool hazeFresh = true, lowSent; static SkyInfo I; static U4 hazeN{160, 90, 64, 0};
constexpr f32 Z0 = .8f, Z1 = 240;
constexpr f32 NIGHT_SKY = .12f;                                         // by moonlight the sky is as bright against the ground as at noon, and shown so a night is a day with a filter. Nobody sees it so: the picture of the sky (not the light it gives) is made darker
// the folded sky: two finished pictures that are shown, one in the making
struct Dome { V2 at, drift; f32 ex = 1; bool good = false; f32 lit = 1; /* how much light there was */ }; static Dome dome[3]; static u32 showA = 0, showB = 1, making = 2, row, side = 1280; static f32 blend; static u32 domeSeed; static bool domeHurry;
static f32 lightOnClouds() { auto& f = render::constants(); V3 s = f.sunColor.xyz(), u = f.skyUp.xyz(); return std::max(1e-6f, (s.x + s.y + s.z) * .1f + (u.x + u.y + u.z) * .33f); }
static std::vector<u8> cloudNoise() {                                  // 64^3, repeats: r lumps (Perlin cut by cells), g small cells. Made here in some 30 ms on the workers
    constexpr u32 N = 64; std::vector<u8> out(N * N * N * 2); auto at = [](i32 x, i32 y, i32 z, i32 n, u32 k) { x = (x % n + n) % n; y = (y % n + n) % n; z = (z % n + n) % n; return hash32(u32(x) * 7919u ^ hash32(u32(y) * 104729u ^ hash32(u32(z) * 31u + k))); };
    auto cells = [&](V3 p, i32 n, u32 k) { p = p * f32(n); i32 a = (i32)std::floor(p.x), b = (i32)std::floor(p.y), c = (i32)std::floor(p.z); f32 best = 4; for (i32 z = -1; z < 2; z++) for (i32 y = -1; y < 2; y++) for (i32 x = -1; x < 2; x++) { u32 h = at(a + x, b + y, c + z, n, k); V3 q{a + x + (h & 1023) / 1023.f, b + y + (h >> 10 & 1023) / 1023.f, c + z + (h >> 20 & 1023) / 1023.f}; best = std::min(best, len2(q - p)); } return 1 - std::min(1.f, std::sqrt(best)); };
    auto hills = [&](V3 p, i32 n, u32 k) { p = p * f32(n); i32 a = (i32)std::floor(p.x), b = (i32)std::floor(p.y), c = (i32)std::floor(p.z); f32 x = p.x - a, y = p.y - b, z = p.z - c; auto s = [](f32 t) { return t * t * t * (t * (t * 6 - 15) + 10); }; f32 u = s(x), v = s(y), w = s(z), r = 0; for (int i = 0; i < 8; i++) { int X = i & 1, Y = i >> 1 & 1, Z = i >> 2; u32 h = at(a + X, b + Y, c + Z, n, k) & 15; f32 dx = x - X, dy = y - Y, dz = z - Z, g1 = h < 8 ? dx : dy, g2 = h < 4 ? dy : h == 12 || h == 14 ? dx : dz; r += ((h & 1 ? -g1 : g1) + (h & 2 ? -g2 : g2)) * (X ? u : 1 - u) * (Y ? v : 1 - v) * (Z ? w : 1 - w); } return r; };
    jobs::each(N, 2, [&](u32 z0, u32 z1) { for (u32 z = z0; z < z1; z++) for (u32 y = 0; y < N; y++) for (u32 x = 0; x < N; x++) { V3 p{(x + .5f) / N, (y + .5f) / N, (z + .5f) / N}; f32 h = hills(p, 4, 1) * .55f + hills(p, 8, 2) * .3f + hills(p, 16, 3) * .15f, c4 = cells(p, 4, 4), c8 = cells(p, 8, 5), c16 = cells(p, 16, 6), w = c4 * .625f + c8 * .25f + c16 * .125f, a = remap(h * 1.1f + .5f, 0, 1, w * .75f, 1); size_t i = (size_t(z * N + y) * N + x) * 2; out[i] = (u8)(255 * clampf(a * 1.15f - .1f)); out[i + 1] = (u8)(255 * clampf((c8 * .625f + c16 * .25f + cells(p, 28, 7) * .125f) * 1.2f - .05f)); } });
    return out;
}
static std::vector<u8> halves(const std::vector<V3>& v) { std::vector<u8> b(v.size() * 8); auto* h = (u16*)b.data(); for (size_t i = 0; i < v.size(); i++) { h[i * 4] = toHalf(v[i].x); h[i * 4 + 1] = toHalf(v[i].y); h[i * 4 + 2] = toHalf(v[i].z); h[i * 4 + 3] = toHalf(1); } return b; }
static void makeHaze() { for (auto* t : {&tHaze[0], &tHaze[1], &tSum}) { if (*t) drop(*t); *t = make({hazeN.x, hazeN.y, hazeN.z, 1, Fmt::RGBA16f, Volume | Write, {}, t == &tSum ? "haze sum" : "haze"}); } hazeFresh = true; }
// Ultra: 240 x 136 x 96 cells of haze (3.1 million, 75 MB in three volumes) in place of 160 x 90 x 64: beams between trunks and through boards get edges
void level(i32 g) { bool f = g > 2; if (f == fine || !made || hazeN.x < 160) return; fine = f; hazeN = f ? U4{240, 136, 96, 0} : U4{160, 90, 64, 0}; makeHaze(); }
void startDraw() {
    made = true; pView = pso("sky_view.cs"); pHaze = pso("sky_haze.cs"); pSum = pso("sky_hazesum.cs"); pCloud = pso("sky_cloud.cs"); gridStart(); if (auto o = plat::option("skysize"); !o.empty()) side = std::max(64u, u32(atoi(o.c_str())) & ~31u); else if (caps().waveMax < 32) side = 384; if (caps().waveMax < 32 && plat::option("grid") != "full") hazeN = {80, 45, 32, 0};   // drawn by a processor: smaller
    for (auto& t : tDome) t = make({side, side, 1, 1, Fmt::RGBA16f, Write, {}, "clouds"}); tNoise = make({64, 64, 64, 1, Fmt::RG8, Volume, {}, "cloud noise"}); fill(tNoise, cloudNoise());
    GfxDesc g; g.vs = "full.vs"; g.ps = "sky_apply.ps"; g.rt[0] = Fmt::RGBA16f; g.depth = Cmp::Off; g.depthWrite = false; g.cull = Cull::None; g.blend[0] = Blend::Premul; g.mask = 7 /* a belongs to the upscaler */; g.name = "sky"; pApply = pso(g);
    GfxDesc h; h.vs = "sky_stars.vs"; h.ps = "sky_stars.ps"; h.rt[0] = Fmt::RGBA16f; h.ds = Fmt::D32; h.depthWrite = false; h.cull = Cull::None; h.blend[0] = Blend::Add; h.mask = 7; h.name = "stars"; pStars = pso(h); h.vs = "sky_motes.vs"; h.ps = "sky_motes.ps"; h.name = "dust in the light"; pMotes = pso(h);
    std::vector<V4> st; Rng r(77); auto put = [&](f32 ra, f32 de, f32 mag, f32 warm) { st.push_back({std::cos(de) * std::cos(ra), std::cos(de) * std::sin(ra), std::sin(de), std::floor(1000 * std::pow(10.f, -.4f * mag)) + clampf(warm, 0, .99f)}); };
    for (size_t i = 0; i < std::size(STARS); i += 4) put(STARS[i] * PI / 12, STARS[i + 1] * PI / 180, STARS[i + 2], STARS[i + 3]);
    V3 pole{std::cos(27.13f * PI / 180) * std::cos(12.857f * PI / 12), std::cos(27.13f * PI / 180) * std::sin(12.857f * PI / 12), std::sin(27.13f * PI / 180)}; for (int n = 0; n < 4200;) { f32 z = r.range(-1, 1), a = r.f() * TAU, c = std::sqrt(1 - z * z), b = std::abs(dot(V3{c * std::cos(a), c * std::sin(a), z}, pole)); if (r.f() > .22f + .78f * std::exp(-b * b * 14)) continue; put(a, std::asin(z), 6.3f - 2.8f * std::pow(r.f(), 3.2f), r.f() * .7f); n++; }   // the faint ones: as many as there are, thicker along the Milky Way
    starCount = (u32)st.size(); stars = makeFilled({(const u8*)st.data(), st.size() * sizeof(V4)}, "stars");
    tView = make({256, 128, 1, 1, Fmt::RGBA16f, Write, {}, "sky view"}); tThrough = make({air::TW, air::TH, 1, 1, Fmt::RGBA16f, 0, {}, "sky light through"}); tMany = make({air::MS, air::MS, 1, 1, Fmt::RGBA16f, 0, {}, "sky many"});
    u32 mips = 6; tCover = make({COVER, COVER, 1, mips, Fmt::R8, 0, {}, "sky clouds map"}); tLow = make({LOW, LOW, 1, 1, Fmt::RG32f, 0, {}, "sky low land"});
    makeHaze(); info = make(BufDesc{sizeof(SkyInfo), 0, "sky info"});
    air::makeTables(); makeCover(); fill(tThrough, halves(air::transTable())); fill(tMany, halves(air::manyTable()));
    auto withMips = [](const std::vector<u8>& from, u32 n, u32 ch, u32 mips) { std::vector<u8> all = from, last = from; for (u32 m = 1; m < mips; m++) { u32 k = n / 2; std::vector<u8> s(size_t(k) * k * ch); for (u32 y = 0; y < k; y++) for (u32 x = 0; x < k; x++) for (u32 q = 0; q < ch; q++) { auto g = [&](u32 i, u32 j) { return u32(last[(size_t(y * 2 + j) * n + x * 2 + i) * ch + q]); }; s[(size_t(y) * k + x) * ch + q] = u8((g(0, 0) + g(1, 0) + g(0, 1) + g(1, 1) + 2) / 4); } all.insert(all.end(), s.begin(), s.end()); last = std::move(s); n = k; } return all; };
    fill(tCover, withMips(coverMap, COVER, 1, mips)); tDeck = make({COVER, COVER, 1, mips, Fmt::R8, 0, {}, "sky small heaps"}); fill(tDeck, withMips(deckMap, COVER, 1, mips)); tIce = make({ICE, ICE, 1, 7, Fmt::RG8, 0, {}, "sky ice"}); fill(tIce, withMips(iceMap, ICE, 2, 7));
}
// Written every step; the picture's constants stay between pictures, so whatever is newest goes up.
void fill(FrameCB& f) {
    fillNumbers(f); if (!made) return; f.fog.z = Z1; f.tabC = {srv(tView), srv(tSum), srv(tThrough), 0}; f.tabF.w = srv(info); gridNumbers(f);
}
static void clouds(Cmd& c, const View& v) {
    u32 strip = std::max(8u, side / 32); auto begin = [&](u32 k) { dome[k] = {{v.eye.x, v.eye.z}, S.drift, v.exposure, false, lightOnClouds()}; row = 0; domeSeed += 977; };
    auto some = [&](u32 i, u32 rows) { c.write({tDome[i]}); c.use(pCloud); rows = std::min(rows, side - row); auto& d = dome[i]; struct { u32 to, row, side, seed; V2 at, drift; f32 ex, keep; V2 shift; u32 old; } k{uav(tDome[i]), row, side, domeSeed, d.at, d.drift, d.ex, 0, {}, 0}; if (auto& o = dome[showB]; i != showB && o.good && !domeHurry) k.keep = o.ex, k.shift = {d.drift.x - o.drift.x - (d.at.x - o.at.x), d.drift.y - o.drift.y - (d.at.y - o.at.y)}, k.old = srv(tDome[showB]); c.push(k); c.dispatchFor(side, rows); row += rows; if (row >= side) { d.good = true; c.read({tDome[i]}); } };
    if (static const bool again = !plat::option("live").empty(); again && v.cut) dome[showB].good = false;   // tools/live.sh: clouds as the changed shader makes them
    if (len(S.drift - dome[showB].drift) > 2000) dome[showB].good = false;   // a new evening: the clouds hang elsewhere, and the old ones were drawn out into streaks all over the sky
    if (!dome[showB].good) { domeHurry = false; begin(showB); some(showB, side); dome[showA].good = false; blend = 1; begin(making); return; }   // the first picture
    // Hours have passed at once: the new clouds take eight pictures (200,000 rays each instead of 1.6 million in one), and until then the old ones hang there in the light of now. Too old in shape by an hour, for an eighth of a second
    if (v.cut && std::abs(std::log(dome[showB].ex / v.exposure)) > 1) { f32 now = lightOnClouds(); for (u32 k : {showA, showB}) { auto& d = dome[k]; d.ex *= d.lit / now; d.lit = now; } domeHurry = true; begin(making); }
    if (domeHurry) { some(making, side / 8); if (row >= side) { domeHurry = false; std::swap(showB, making); dome[showA].good = false; blend = 1; begin(making); } return; }
    some(making, strip * (W.worldSpeed > 20 ? 4 : 1)); blend = f32(row) / f32(side); if (row >= side) { u32 a = showA; showA = showB; showB = making; making = a; blend = 0; begin(making); }
}
void prepare(Cmd& c, const View& v) {
    if (!lowSent && !lowMap.empty()) { lowSent = true; std::vector<u8> b(lowMap.size() * 8); memcpy(b.data(), lowMap.data(), b.size()); fill(tLow, b); }
    gridSend(); gridInfo(I); V3 moonOut = V3{.96f, .985f, 1.03f} * (.726f * std::pow(S.b.moonFull, 1.6f)); I.sunOut = v4(air::SUN_LUX, 0); I.moonOut = v4(moonOut * NIGHT_SKY, S.b.moonFull); I.sunDir = v4(S.b.sun, 0); I.moonDir = v4(S.b.moon, 0); const f32 day = 1 - deep::closed(v.eye); /* in the halls below the light of the sky ends */ for (int k = 0; k < 9; k++) I.sh[k] = v4(S.all.c[k] * day, 0);
    for (int k = 0; k < 3; k++) I.star[k] = v4(S.b.skyRow[k], 0); I.cloud = {W.weather.cloud, CLOUD_LOW, CLOUD_HIGH, COVER_M}; I.drift = {S.drift.x, S.drift.y, clampf(W.weather.cloud * .85f), I.drift.w}; I.haze = {mistNow(), 2.6f, Z0, std::log(Z1 / Z0)}; I.tab = {srv(tThrough), srv(tMany), srv(tCover), srv(tLow)};
    I.cloudLit = v4(S.up * mix(1.f, NIGHT_SKY, S.night), 0); I.tab2.z = srv(tNoise); I.tab5 = {srv(tIce), srv(tDeck), 0, 0}; { static V2 was, a, b; static f32 way = 0; V2 d = S.drift - was; f32 l = len(d); was = S.drift; if (l > 200) a = b = {}, l = 0, d = {}; f32 p0 = std::fmod(way / 260, 1.f), q0 = std::fmod(way / 260 + .5f, 1.f); way = std::fmod(way + l, 260 * 64.f); f32 p1 = std::fmod(way / 260, 1.f), q1 = std::fmod(way / 260 + .5f, 1.f); a = p1 < p0 ? V2{} : a + d; b = q1 < q0 ? V2{} : b + d; I.rag = {a.x, a.y, b.x, b.y}; I.high = {W.weather.ice, W.weather.deck, std::abs(2 * p1 - 1), 0}; } for (int k = 0; k < 3; k++) I.cloudSun[k] = v4(S.cloudSun[k] * (S.cloudMoon ? MOON_CLOUDS : 1.f), 0); I.cloudWay = v4(S.cloudWay, S.cloudMoon ? 1.f : 0.f); I.hazeN = {hazeN.x, hazeN.y, hazeN.z, I.hazeN.w};
    c.copyTmp(info, 0, tmp(I), sizeof(I)); c.read({info}); c.read({tThrough, tMany, tCover, tLow, tNoise, tIce, tDeck});
    c.write({tView}); c.use(pView); u32 to = uav(tView); c.push(to); c.dispatch(32, 16); c.read({tView}); clouds(c, v);
    auto show = [&](u32 k) { auto& d = dome[k]; return V4{S.drift.x - d.drift.x - (v.eye.x - d.at.x), S.drift.y - d.drift.y - (v.eye.z - d.at.y), d.ex, d.good ? 1.f : 0.f}; };
    I.domeA = show(showA); I.domeB = show(showB); I.drift.w = I.domeA.w > 0 ? blend : 1; I.tab2.x = srv(tDome[showA]); I.tab2.y = srv(tDome[showB]); gridInfo(I); c.copyTmp(info, 0, tmp(I), sizeof(I)); c.read({info});
}
void haze(Cmd& c, const View& v, Shots&) {
    { GPU_PASS(c, "light grid"); gridRun(c); }                            // here, not in prepare: it asks the sun maps of this picture where the sun shines
    bool fresh = hazeFresh || v.cut; hazeFresh = false; u32 a = hazeAt, b = hazeAt ^= 1; c.read({tHaze[a]}); c.write({tHaze[b]}); c.use(pHaze); struct { u32 to, old, fresh; } k{uav(tHaze[b]), srv(tHaze[a]), fresh ? 1u : draw::flashed() ? 2u : 0u /* after dark a flash must not stay in the air */}; c.push(k); c.dispatch((hazeN.x + 3) / 4, (hazeN.y + 3) / 4, (hazeN.z + 3) / 4);
    c.read({tHaze[b]}); c.write({tSum}); c.use(pSum); struct { u32 to, from; } q{uav(tSum), srv(tHaze[b])}; c.push(q); c.dispatch((hazeN.x + 7) / 8, (hazeN.y + 7) / 8); c.read({tSum});
}
void apply(Cmd& c, const View& v, Shots& s) {
    c.read({s.depth}); c.targets({s.hdr}); c.viewport(0, 0, f32(v.size.x), f32(v.size.y)); c.scissor(0, 0, (i32)v.size.x, (i32)v.size.y); c.frameVa(v.cb); { GPU_PASS(c, "sky full"); c.use(pApply); struct { u32 depth, sharp; } k{srv(s.depth), 1}; c.push(k); c.draw(3); }
    // dust that floats in beams of sun and lamps: more of it with Ultra, none when the chip is short of time
    if (u32 grains = render::options().fine < 1 ? 0u : caps().waveMax < 32 ? 2500u : render::options().fog > 2 || fine ? 6000u : 3000u) { c.targets({s.hdr}, s.depth, 0, true); c.viewport(0, 0, f32(v.size.x), f32(v.size.y)); c.scissor(0, 0, (i32)v.size.x, (i32)v.size.y); GPU_PASS(c, "dust in the light"); c.use(pMotes); struct { u32 seed; f32 wide; } k{4711, fine ? 6.f : 4.5f}; c.push(k); c.draw(6, grains); }
    if (deep::closed(v.eye) >= 1) return; bool night = S.b.sun.y < -.05f && W.weather.cloud < .97f; u32 lamps = S.b.sun.y < .10f ? (u32)std::min<size_t>(scene::lamps().size(), 256) : 0; if (!night && !lamps) return;
    c.read({stars}); c.targets({s.hdr}, s.depth, 0, true); c.viewport(0, 0, f32(v.size.x), f32(v.size.y)); c.scissor(0, 0, (i32)v.size.x, (i32)v.size.y); c.use(pStars); struct { u32 stars, lamps; } q{srv(stars), 0}; if (night) { GPU_PASS(c, "stars"); c.push(q); c.draw(6, starCount); }
    if (lamps) { GPU_PASS(c, "lamps far"); q.lamps = 1; c.push(q); c.draw(6, lamps); }                // every lamp in sight is a point of light with a glow round it, however far: from the hill one sees where they sit
}
}
