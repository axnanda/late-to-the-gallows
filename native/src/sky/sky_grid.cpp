// The light grid: the box model of wood and buildings (filled here on the workers, sent up when it changes) and the marching order on the chip (shaders/sky_grid.cs.hlsl).
// Trees come from forest::near, everything that never moves from rays through the physics world. Nothing else has to be told: a wall that falls is gone at the next filling.
#include "sky_in.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../forest/forest.h"
#include "../game/events.h"
#include "../phys/phys.h"
#include "../render/passes.h"
#include "../../shaders/frame_cb.h"
#include "../../shaders/sky_info.h"
#include <memory>
namespace sky {
using namespace gpu;
constexpr u32 FX = 256, FY = 16, NX_ = 128, NY_ = 32; constexpr f32 CELL = .5f, FC = 8, FCY = 4;
struct Crown { V3 p; f32 r, h, crown; bool green; };
static std::vector<Crown> around; static std::vector<forest::Tree> got; static u32 treesSeen;   // the trees near the box, asked anew at every filling: a felled one is gone
static u32 gather = 0; static std::vector<u8> farBox, nearBox, solid; static V3 nearAt{1e9f, 0, 0}, wantAt; static u32 rayAt; static bool filling, wantNear, farDirty; static jobs::Group work; static std::atomic<bool> nearReady{false}; static u32 again = 0;
static Pso pGrid; static Tex tNearBox, tFarBox, tOpen[2], tLight[2], tFarOpen, tFarLight; static u32 cut /* 1 on the console, 2 or 4 when a processor draws */; static u32 shown, sliceN, sliceF, farRounds; static bool nearGood, farGood, nearSent; static V3 cornerMade[2]; static f32 nearOn;
static u8 code(f32 x) { return (u8)(255 * clampf(std::sqrt(std::max(0.f, x))) + .5f); }
void gridReset() { work.wait(); around.clear(); around.reserve(2048); got.reserve(2048); treesSeen = 0; gather = 0; farBox.assign(size_t(FX) * FX * FY * 4, 0); solid.assign(NX_ * NX_ * NY_, 0); nearBox.assign(solid.size() * 4, 0); nearAt = {1e9f, 0, 0}; filling = wantNear = farDirty = false; nearReady = false; sliceF = 0; farRounds = 0; nearGood = false; }
static f32 lowHeight(f32 x, f32 z) { u32 a = (u32)clampf((x - LAND_CORNER) / LOW_M, 0, LOW - 1), b = (u32)clampf((z - LAND_CORNER) / LOW_M, 0, LOW - 1); return lowMap[b * LOW + a].x; }
static V3 leaf(const Crown& c, u32 k) { f32 v = .75f + .5f * (hash32(k) & 255) / 255.f; return c.green ? V3{.045f, .06f, .028f} * v : V3{.15f, .12f, .09f} * v /* mostly bare twigs and a last few faded leaves */; }
static void addFar(const Crown& c, u32 k) {                            // the crown as 24 lumps of leaf
    Rng r(k * 77ull + 5); constexpr u32 N = 24; f32 low = c.green ? .12f : .36f, len_ = c.h * (1 - low), vol = c.green ? PI * c.crown * c.crown * len_ / 3 : PI * c.crown * c.crown * len_ * 2 / 3, ext = c.green ? .42f : .085f, each = ext * vol / N / (FC * FC * FCY); V3 col = leaf(c, k);
    for (u32 i = 0; i < N; i++) { f32 u = r.f(), y, rad; if (c.green) { y = 1 - std::cbrt(u); rad = c.crown * (1 - y); } else { y = r.f(); rad = c.crown * std::sqrt(std::max(0.f, 1 - sq(2 * y - 1))); } f32 a = r.f() * TAU, d = rad * std::sqrt(r.f()), x = c.p.x + std::cos(a) * d, z = c.p.z + std::sin(a) * d, h = c.p.y + c.h * low + y * len_ - lowHeight(x, z); i32 ix = i32((x + 1024) / FC), iz = i32((z + 1024) / FC), iy = i32(h / FCY); if (ix < 0 || iz < 0 || iy < 0 || ix >= (i32)FX || iz >= (i32)FX || iy >= (i32)FY) continue; u8* t = &farBox[((size_t(iz) * FY + iy) * FX + ix) * 4]; f32 old = sq(t[3] / 255.f) * 2, now = old + each, w = each / now; for (int q = 0; q < 3; q++) t[q] = code(mix(sq(t[q] / 255.f), col[q], w)); t[3] = code(std::min(now, 1.5f) / 2); }
}
static void compose() {                                                // solid things and the trees around, on a worker
    V3 c0 = wantAt; for (size_t i = 0; i < solid.size(); i++) { u8* t = &nearBox[i * 4]; if (solid[i]) { bool earth = solid[i] == 2; t[0] = code(earth ? .135f : .2f); t[1] = code(earth ? .108f : .165f); t[2] = code(earth ? .075f : .125f); t[3] = 255; } else t[0] = t[1] = t[2] = t[3] = 0; }
    auto put = [&](i32 x, i32 y, i32 z, f32 ext, V3 col) { if (x < 0 || y < 0 || z < 0 || x >= (i32)NX_ || y >= (i32)NY_ || z >= (i32)NX_) return; u8* t = &nearBox[((size_t(z) * NY_ + y) * NX_ + x) * 4]; if (t[3] >= 230) return; f32 old = sq(t[3] / 255.f) * 2, now = old + ext, w = ext / now; for (int q = 0; q < 3; q++) t[q] = code(mix(sq(t[q] / 255.f), col[q], w)); t[3] = std::min<u8>(code(std::min(now, 1.5f) / 2), 225); };
    for (const Crown& c : around) {
        u32 id = hash32(i32(c.p.x * 8), i32(c.p.z * 8)); V3 q = (c.p - c0) * (1 / CELL); f32 r = c.crown / CELL, low = c.green ? .12f : .36f, y0 = q.y + c.h * low / CELL, y1 = q.y + c.h / CELL; if (q.x < -r || q.z < -r || q.x > NX_ + r || q.z > NX_ + r) continue; V3 col = leaf(c, id);
        for (i32 y = std::max(0, (i32)q.y); y < std::min((i32)NY_, (i32)y1); y++) put((i32)q.x, y, (i32)q.z, std::min(1.4f, 2 * c.r / (CELL * CELL)), {.11f, .095f, .08f});
        for (i32 y = std::max(0, (i32)y0); y < std::min((i32)NY_, (i32)y1); y++) { f32 k = (y + .5f - y0) / (y1 - y0), rad = c.green ? r * (1 - k) : r * std::sqrt(std::max(0.f, 1 - sq(2 * k - 1))); if (k < 0 || rad < .5f) continue; for (i32 z = (i32)std::floor(q.z - rad); z <= (i32)(q.z + rad); z++) for (i32 x = (i32)std::floor(q.x - rad); x <= (i32)(q.x + rad); x++) if (sq(x + .5f - q.x) + sq(z + .5f - q.z) < rad * rad) { u32 h = hash32(x + i32(c0.x) * 2, z + i32(c0.z) * 2, (u32)y >> 1); put(x, y, z, (c.green ? .5f : .18f) * ((h & 3) ? 1.25f : .25f), col); } }
    }
    nearReady = true;
}
// One row of rays through the box: everything that stands is marked where a ray meets it, going in and coming out.
static void row(u32 k) {
    V3 c = wantAt; u32 axis; V3 a, d; f32 length; if (k < NX_ * NX_) { axis = 1; a = c + V3{(k % NX_ + .5f) * CELL, NY_ * CELL + 6, (k / NX_ + .5f) * CELL}; d = {0, -1, 0}; length = NY_ * CELL + 10; } else if ((k -= NX_ * NX_) < NX_ * NY_) { axis = 0; a = c + V3{0, (k / NX_ + .5f) * CELL, (k % NX_ + .5f) * CELL}; d = {1, 0, 0}; length = NX_ * CELL; } else { k -= NX_ * NY_; axis = 2; a = c + V3{(k % NX_ + .5f) * CELL, (k / NX_ + .5f) * CELL, 0}; d = {0, 0, 1}; length = NX_ * CELL; }
    for (int n = 0; n < 24 && length > .02f; n++) { phys::RayHit h = phys::ray(a, a + d * length, phys::World); if (!h) return; V3 q = (h.at + d * .06f - c) * (1 / CELL); bool earth = h.mat == phys::Mat::Earth || h.mat == phys::Mat::Rock; if (h.mat != phys::Mat::Glass && h.mat != phys::Mat::WoodLive && q.x >= 0 && q.y >= 0 && q.z >= 0 && q.x < NX_ && q.y < NY_ && q.z < NX_) solid[((size_t)q.z * NY_ + (size_t)q.y) * NX_ + (size_t)q.x] = earth ? 2 : 1; if (axis == 1 && earth) { for (i32 y = std::min((i32)q.y, (i32)NY_ - 1); y >= 0; y--) if (q.x >= 0 && q.z >= 0 && q.x < NX_ && q.z < NX_) solid[((size_t)q.z * NY_ + y) * NX_ + (size_t)q.x] = 2; return; } f32 on = h.dist + .3f; a = a + d * on; length -= on; }
}
void gridStep() {
    if (farBox.empty()) gridReset();
    if (gather < 1024) { f64 t0 = clk::now(); for (; gather < 1024; gather++) {   /* all at once, in the first step, while the picture is still dark: in pieces the wood stood in open light for the first seconds, and in every short test picture */  f32 x = -1024 + (gather % 32 + .5f) * 64, z = -1024 + (gather / 32 + .5f) * 64; got.clear(); forest::near({x, 0, z}, 46, got); for (auto& t : got) if (std::abs(t.p.x - x) <= 32 && std::abs(t.p.z - z) <= 32 && t.standing) { addFar({t.p, t.radius, t.height, t.crown, t.evergreen}, t.id); treesSeen++; } } if (gather == 1024) { farDirty = true; again = 1; LOG("light grid: %u trees, %.0f ms", treesSeen, (clk::now() - t0) * 1e3); } }
    ev::each<Blast>([](const Blast& b) { if (dist2(b.at, nearAt) < 90 * 90) again = 60; }); if (again && --again == 0) { wantNear = true; again = 1500 /* and every 25 s, for what fell in between */; }
    V3 e = render::view().eye, at{std::floor((e.x - NX_ * CELL / 2) / 8 + .5f) * 8, std::floor((e.y - 5) / 2) * 2, std::floor((e.z - NX_ * CELL / 2) / 8 + .5f) * 8}; bool moved = std::abs(at.x - nearAt.x) > 6 || std::abs(at.z - nearAt.z) > 6 || std::abs(at.y - nearAt.y) > 3;
    if (filling && rayAt == NONE) { if (nearReady) { nearReady = false; filling = false; nearAt = wantAt; nearSent = false; } return; }
    if (!filling && (moved || wantNear)) { wantNear = false; filling = true; wantAt = at; rayAt = 0; std::fill(solid.begin(), solid.end(), u8(0)); got.clear(); around.clear(); forest::near(at + V3{32, 5, 32}, 54, got); for (auto& t : got) if (t.standing) around.push_back({t.p, t.radius, t.height, t.crown, t.evergreen}); }
    if (filling) { constexpr u32 ALL = NX_ * NX_ + 2 * NX_ * NY_; u32 n = std::min(ALL - rayAt, nearGood ? 384u : 4096u), from = rayAt; jobs::each(n, 96, [&](u32 a, u32 b) { for (u32 i = a; i < b; i++) row(from + i); }); rayAt += n; if (rayAt >= ALL) { rayAt = NONE; work.run(compose); } }
}
void gridStart() {
    pGrid = pso("sky_grid.cs"); cut = caps().waveMax >= 32 || plat::option("grid") == "full" ? 1 : 2; auto vol = [](u32 x, u32 y, u32 z, Fmt f, u32 use, const char* n) { return make(TexDesc{x, y, z, 1, f, use | Volume, {}, n}); }; u32 k = cut;
    tNearBox = vol(NX_, NY_, NX_, Fmt::RGBA8, 0, "box near"); tFarBox = vol(FX, FY, FX, Fmt::RGBA8, 0, "box far"); for (int i = 0; i < 2; i++) { tOpen[i] = vol(NX_ / k, NY_ / k, NX_ / k, Fmt::RGBA16f, Write, "grid near open"); tLight[i] = vol(NX_ / k, NY_ / k, NX_ / k, Fmt::RGBA16f, Write, "grid near light"); } tFarOpen = vol(FX / k, FY / k, FX / k, Fmt::RGBA16f, Write, "grid far open"); tFarLight = vol(FX / k, FY / k, FX / k, Fmt::RGBA16f, Write, "grid far light");
}
static bool sendNow; static V3 boxAt;
void gridSend() {                                                      // before the numbers go up
    { static f32 was = 0; if (std::abs(W.hour - was) > .1f) { farGood = nearGood = false; sliceF = 0; sliceN = NONE; } was = W.hour; }   // hours passed at once: what the grids hold of the evening sun is a thousand times brighter than moonlight and lay as an orange glow over the night
    if (farDirty) { farDirty = false; fill(tFarBox, farBox); farGood = false; farRounds = 1; } else if (farRounds == 1) { farRounds = 2; sliceF = 0; }
    if (!nearSent && !filling && nearAt.x < 1e8f) { nearSent = true; sendNow = true; fill(tNearBox, nearBox); return; } if (sendNow) { sendNow = false; boxAt = nearAt; sliceN = 0; cornerMade[shown ^ 1] = nearAt; } else if (sliceN == NONE && boxAt.x == nearAt.x && nearAt.x < 1e8f) { sliceN = 0; cornerMade[shown ^ 1] = boxAt; }
}
void gridInfo(SkyInfo& i) {
    u32 k = shown; i.tab3 = {srv(tOpen[k]), srv(tLight[k]), srv(tFarOpen), srv(tFarLight)}; i.tab4.x = boxAt.x == nearAt.x && nearSent && !sendNow ? srv(tNearBox) : 0; i.tab4.y = farRounds >= 2 ? srv(tFarBox) : 0; nearOn = nearGood ? std::min(1.f, nearOn + .05f) : 0; i.gridOn = {nearOn, farGood ? 1.f : 0.f, boxAt.x, boxAt.y}; i.nearAt = v4(cornerMade[k], boxAt.z);
}
void gridRun(Cmd& c) {
    if (farRounds < 2) return; struct K { u32 toOpen, toLight, first, isNear, x, y, z, pad; V4 box; }; c.read({tFarBox, tNearBox});
    { u32 n = FX / cut, slices = farGood ? 4 : n; c.write({tFarOpen, tFarLight}); c.use(pGrid); K k{uav(tFarOpen), uav(tFarLight), sliceF, 0, n, FY / cut, n, 0, {boxAt.x, boxAt.y, boxAt.z, 1 / (NX_ * CELL)}}; c.push(k); c.dispatch(n / 8, FY / cut / 4, std::max(1u, slices / 4)); c.read({tFarOpen, tFarLight}); sliceF += slices; if (sliceF >= n) { sliceF = 0; farGood = true; } }
    if (sliceN == NONE || boxAt.x != nearAt.x || !nearSent || sendNow || nearAt.x > 1e8f) return; u32 b = shown ^ 1, n = NX_ / cut, slices = nearGood ? std::max(4u, n / 16) : n; V3 at = cornerMade[b]; c.write({tOpen[b], tLight[b]}); c.use(pGrid); K k{uav(tOpen[b]), uav(tLight[b]), sliceN, 1, n, NY_ / cut, n, 0, {at.x, at.y, at.z, 1 / (NX_ * CELL)}}; c.push(k); c.dispatch(n / 8, NY_ / cut / 4, slices / 4); c.read({tOpen[b], tLight[b]}); sliceN += slices;
    if (sliceN >= n) { shown = b; nearGood = true; sliceN = NONE; }
}
void gridNumbers(FrameCB& f) { V3 a = cornerMade[shown]; f.gridNear = {a.x, a.y, a.z, 1 / CELL}; f.gridFar = {-1024, 0, -1024, 1 / FC}; f.tabD.x = srv(tOpen[shown]); f.tabD.y = srv(tFarOpen); }
}
