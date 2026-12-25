// The picture after the light. Order: prepare, resolve (inner -> output size), glare down and up, meter, light grid, eye, tiles of motion, near blur, film, sights. Sources and counted costs: docs/post.md
#include "post.h"
#include "../../shaders/frame_cb.h"
#include "../../shaders/post_cb.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/rng.h"
#include "../deep/deep.h"
#include "../farm/farm.h"
#include "../game/events.h"
#include "../platform/platform.h"
#include "../player/player.h"
#include "../render/draw.h"
#include "../render/passes.h"
#include "../ui/ui.h"
#include <algorithm>
#include <vector>
namespace post {
using namespace gpu;
constexpr u32 STEPS = 6, GX = 64, GY = 36, GZ = 32, EYE_BYTES = 96 + 128 * 4;
static Look L; static Options O; Look& look() { return L; } Options& options() { return O; }
static struct { Pso prepare, resolve, down, up, meter, eye, grid, tiles, softA, softB, film, filmX, sight; } P;
static struct { Tex history[2], lock[2], nearZ[2], motion, note, down[STEPS], up[STEPS - 1], gridA, gridB, wideA, wideB, after[2], tiles, softA, softB, noise; Buf eye; } T;
static U2 outNow, fullNow, lastSize; static V2 lastJit; static f32 lastE = 0, clock_ = 0, dropClock = 0, pulse = 0, shockNow = 0, painNow = 0, strengthWas = 100; static bool have, smokeKnown = true, newBuf; static u32 pic;
static struct Told { f32 now = 0, mean = 0, wide = 0, high = 0, bleach = 0; bool ok = false; } E;   // what the chip told us, two or three pictures old
f32 exposure() { return E.ok ? std::exp2(E.now) : 0; } f32 meanNits() { return E.ok ? std::exp2(E.mean) : 100; }

// Blue noise: white noise, again and again without its slow part and spread evenly over 0..1. Everybody may use it: frame.hlsli blue(), render::constants().tabB.w
static Tex makeNoise() {
    constexpr int N = 128; std::vector<u8> px(N * N * 4); jobs::each(4, 1, [&](u32 from, u32 to) { for (u32 ch = from; ch < to; ch++) {
        std::vector<f32> v(N * N), q(N * N); std::vector<u32> order(N * N); Rng r(77 + ch); for (auto& x : v) x = r.range(0, 1); f32 g[4] = {.40f, .24f, .055f, .005f};
        for (int turn = 0; turn < 7; turn++) { for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) { f32 s = 0; for (int k = -3; k <= 3; k++) s += v[size_t(y * N + ((x + k) & (N - 1)))] * g[std::abs(k)]; q[size_t(y * N + x)] = s; }
            for (u32 i = 0; i < N * N; i++) order[i] = i; std::vector<f32> h(N * N); for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) { f32 s = 0; for (int k = -3; k <= 3; k++) s += q[size_t(((y + k) & (N - 1)) * N + x)] * g[std::abs(k)]; h[size_t(y * N + x)] = v[size_t(y * N + x)] - s; }
            std::sort(order.begin(), order.end(), [&](u32 a, u32 b) { return h[a] != h[b] ? h[a] < h[b] : a < b; }); for (u32 i = 0; i < N * N; i++) v[order[i]] = (f32(i) + .5f) / f32(N * N); }
        for (u32 i = 0; i < N * N; i++) px[i * 4 + ch] = (u8)(v[i] * 255.99f); } });
    Tex t = make(TexDesc{N, N, 1, 1, Fmt::RGBA8, 0, {}, "blue noise"}); fill(t, px); return t;
}
Tex picture() { return T.history[pic & 1]; }
void startDraw() {
    if (plat::option("body") == "1") O.view = 1;   // for pictures: the camera on the chest
    P.prepare = pso("post_prepare.cs"); P.resolve = pso("post_resolve.cs"); P.down = pso("post_down.cs"); P.up = pso("post_up.cs"); P.meter = pso("post_meter.cs"); P.eye = pso("post_eye.cs"); P.grid = pso("post_grid.cs"); P.tiles = pso("post_tiles.cs"); P.softA = pso("post_softa.cs"); P.softB = pso("post_softb.cs");
    GfxDesc g; g.vs = "full.vs"; g.rt[0] = screen().x ? desc(backBuffer()).fmt : Fmt::RGB10A2; g.depth = Cmp::Off; g.depthWrite = false; g.cull = Cull::None; g.ps = "post_film.ps"; g.name = "film"; P.film = pso(g); g.ps = "post_filmx.ps"; g.name = "film, hurt or camera"; P.filmX = pso(g); g.ps = "post_sight.ps"; g.blend[0] = Blend::Alpha; g.name = "sight"; P.sight = pso(g); if (!T.noise) { T.noise = makeNoise(); render::constants().tabB.w = srv(T.noise); }
}
static void sizes(U2 out, U2 full) {
    if (out.x == outNow.x && out.y == outNow.y && full.x == fullNow.x && full.y == fullNow.y) return; outNow = out; fullNow = full; have = false;
    auto n = [](Tex& t, u32 w, u32 h, Fmt f, const char* name, u32 d = 1, u32 use = Write) { if (t) drop(t); t = make(TexDesc{std::max(1u, w), std::max(1u, h), d, 1, f, use, {}, name}); };
    for (int i = 0; i < 2; i++) { n(T.history[i], out.x, out.y, Fmt::RGBA16f, "history"); n(T.lock[i], out.x, out.y, Fmt::R8, "thin things"); n(T.nearZ[i], full.x, full.y, Fmt::R16f, "near distance"); n(T.after[i], GX * 2, GY * 2, Fmt::R16f, "afterimage"); }
    n(T.motion, full.x, full.y, Fmt::RG16f, "near motion"); n(T.note, full.x, full.y, Fmt::RGBA8, "upscaler notes"); n(T.tiles, (full.x + 31) / 32, (full.y + 31) / 32, Fmt::RG16f, "motion tiles"); n(T.softA, out.x / 2, out.y / 2, Fmt::RGBA16f, "near blur a"); n(T.softB, out.x / 2, out.y / 2, Fmt::RGBA16f, "near blur b");
    for (u32 i = 0; i < STEPS; i++) { u32 w = (out.x / 4 + (1 << i) - 1) >> i, h = (out.y / 4 + (1 << i) - 1) >> i; n(T.down[i], w, h, Fmt::R11G11B10, "glare down"); if (i + 1 < STEPS) n(T.up[i], w, h, Fmt::R11G11B10, "glare up"); }
    if (!T.gridA) { n(T.gridA, GX, GY, Fmt::RG16f, "light grid", GZ, Write | Volume); n(T.gridB, GX, GY, Fmt::RG16f, "light grid soft", GZ, Write | Volume); n(T.wideA, GX, GY, Fmt::R16f, "wide mean"); n(T.wideB, GX, GY, Fmt::R16f, "wide mean soft"); T.eye = make(BufDesc{EYE_BYTES, Write, "eye"}); newBuf = true; }
}
static void told(void*, std::span<const u8> b) { auto f = [&](u32 at) { f32 v; memcpy(&v, b.data() + at, 4); return v; }; auto u = [&](u32 at) { u32 v; memcpy(&v, b.data() + at, 4); return v; }; if (b.size() < 48 || !isNumber(f(0))) return; E.now = f(0); E.mean = f(8); E.wide = f(12); E.high = f(32); E.bleach = f32(u(40)) / 1000; E.ok = true; static const bool say = !plat::option("eyelog").empty(); if (say && b.size() >= 84) LOG("eye: %.2f stops, mean %.2f, light red/green %.2f blue/green %.2f stops, times %.3f %.3f %.3f, sun seen %.2f", E.now, E.mean, f(60), f(64), f(68), f(72), f(76), f(80)); smokeKnown = u(44) < GX * GY * 64 * 6 / 10; }
// The body tells the eye. Everything eases in and out here, so nobody has to think about it.
static void body(f32 dt) {
    if (!L.own) {
        auto& me = player::me(); f32 lost = clampf((4300 - me.blood) / 1700); if (me.strength < strengthWas - .5f) painNow = std::max(painNow, clampf((strengthWas - me.strength) / 35, .25f, 1)); strengthWas = me.strength; painNow = ease(painNow, 0, .55f, dt);
        L.pale = ease(L.pale, lost, .8f, dt); L.breathless = ease(L.breathless, std::max(smooth(.38f, .0f, me.breath) * .8f, lost * .9f), 1.5f, dt); L.dazed = ease(L.dazed, clampf(me.dazed), 3, dt); L.drops = ease(L.drops, O.view == 1 || ui::settings().bodycam ? W.weather.rain * .7f : 0.f, .5f, dt); L.pain = painNow; L.cold = ease(L.cold, smooth(35.5f, 33.f, me.coreC), .3f, dt);
        L.lids = ease(L.lids, me.dead ? 1.f : me.down ? .45f + .15f * std::sin(clock_ * .9f) : 0.f, me.dead ? .8f : 1.6f, dt);
    }
    ev::each<Blast>([&](const Blast& b) { f32 d = std::max(1.f, dist(b.at, render::view().eye)); shockNow = std::max(shockNow, clampf(std::cbrt(std::max(b.kg, .01f)) * 3.2f / d - .08f)); }); shockNow = std::max(shockNow, L.shock); L.shock = 0; shockNow = ease(shockNow, 0, 5, dt); if (shockNow < .003f) shockNow = 0;
}
// How quickly the eye gets used to the dark, times its own ten seconds. In the second and a half after a cut (a start, a loaded evening, another place) rooms, lamps and the light grid still arrive, and what stood there before was often brighter: it follows at once,
// or a room below stays black for half a minute. In the halls it goes five times as fast as on the meadow: one has come down stairs that were dark already.
static f32 eyeRate(bool cut, f32 below, f32 dt) { static f32 since = 0; since = cut ? 0 : std::min(since + dt, 10.f); return since < 1.5f ? 2000.f : mix(1.f, 5.f, below); }
void run(Cmd& c, const View& v, Shots& s) {
    f32 dt = clampf(render::constants().more.y, 0, .1f); if (dt <= 0) dt = 1 / 60.f; clock_ = std::fmod(clock_ + dt, 3600.f); dropClock += dt; pic++; if (!s.final_) s.final_ = backBuffer(); U2 out{desc(s.final_).w, desc(s.final_).h}, full{desc(s.hdr).w, desc(s.hdr).h}; sizes(out, full); body(dt);
    u32 a = pic & 1, b = a ^ 1; bool cut = v.cut || !have, cam = O.view == 1 || ui::settings().bodycam; f32 w = f32(v.size.x), h = f32(v.size.y), W = f32(out.x), H = f32(out.y); V2 jit{v.jitter.x / w, v.jitter.y / h}; f32 day = E.ok ? smooth(-3, 3, E.mean) : 1;
    // ---- what this picture needs
    f32 aim = L.own ? 0 : player::me().aiming, focus = L.focus > 0 ? L.focus : aim > .05f ? .9f : 0 /* the front sight stays clear, stock and hands do not */, soft = focus > 0 ? L.nearSoft * (L.focus > 0 ? 1 : aim) : 0; f32 lensK = 0; if (L.aperture > 0 && L.focus > 0) { f32 fl = .012f / std::tan(v.fovY * .5f); lensK = .5f * fl * fl / L.aperture / .024f * 1080; soft = 1; } bool tube = L.night > .002f || L.heat > .002f || render::options().night || render::options().thermal, whole = tube && L.scope.z <= 0, sight = tube || (L.glass > .002f && L.scope.z > 0);
    pulse = .5f + .5f * std::sin(clock_ * TAU * mix(1.2f, 2.4f, L.breathless)); bool hurt = L.pale + L.breathless + L.dazed + L.pain + L.lids + L.cold + L.water + L.drops + shockNow > .01f || E.bleach > .004f || cam;
    f32 shutter = cam ? mix(1 / 48.f, 1 / 400.f, day) : 1 / 180.f, share = clampf(shutter / dt, 0, 1) * O.blur; bool streaks = share > .01f && !cut;
    PostCB K{}; K.toPrev = v.prevViewProj * v.invViewProj; K.inS = {w, h, 1 / w, 1 / h}; K.outS = {W, H, 1 / W, 1 / H}; V2 f{f32(full.x), f32(full.y)}, ls = have ? V2{f32(lastSize.x), f32(lastSize.y)} : V2{w, h}, lj = have ? lastJit : jit; K.uvS = {w / f.x, h / f.y, ls.x / f.x, ls.y / f.y}; K.uvMax = {(w - .5f) / f.x, (h - .5f) / f.y, (ls.x - .5f) / f.x, (ls.y - .5f) / f.y}; K.jit = {jit.x, jit.y, lj.x, lj.y};
    f32 ty = std::tan(v.fovY * .5f), up = H / h; K.cam = {ty * W / H, ty, v.near_, W / H}; K.expo = {v.exposure, have && lastE > 0 ? v.exposure / lastE : 1, dt, cut ? 1.f : 0.f}; render::constants().tabB.w = srv(T.noise); K.up = {up, 1 / std::clamp(8 * up * up, 8.f, 64.f), O.most, smokeKnown ? 1.f : 0.f};
    bool wheel = player::me().inCar && !player::me().third; f32 noon = smooth(400, 5000, ::W.sunLux + ::W.skyLux) * (1 - deep::closed(v.eye)) /* day outside, wherever he stands; under the farm there is none */; static f32 roof = 0; { const auto* r = farm::room(v.eye); f32 want = !r ? 0.f : r->sound == "house" || r->sound == "trailer" ? .25f : 1.f; roof = cut ? want : ease(roof, want, 1.2f, dt); } f32 in = roof * noon /* dark boards round him by day: the meter sees the door and the gaps and leaves the rest black, the eye does not */; K.meter = {.12f, .94f, O.shade * (mix(.34f, .20f, day) + (.20f * day - .12f) * in) /* shade is opened a little, as a good camera does, not more: sun and shade five to one is what makes a wood in October; at night so that one can still walk */ * (cam ? .5f : 1), (.52f - .30f * day) * O.shade * (cam ? .5f : 1)}; K.eye = {O.bright + L.stops + (.62f * day - .50f) * in, cam ? 1.f : 0.f, eyeRate(cut, deep::closed(v.eye), dt), 1};
    K.lens = {(cam ? .20f : .018f) * O.bend, (cam ? .055f : .034f) * O.glare, cam ? .55f : .28f, ((cam ? .05f : .008f) + (1 - day) * (cam ? .10f : .035f)) * O.grain}; K.blur = {streaks ? share : 0, cam ? 48.f : 26.f, lensK > 0 ? lensK : soft * 3.4f, focus > 0 ? 1 / focus : 0};
    K.body = {L.pale, L.breathless, L.dazed, L.pain}; K.body2 = {L.lids, pulse, L.cold, shockNow}; K.wet = {L.drops, dropClock, L.water, noon}; K.dirt = {cam ? clampf(L.mud) : 0.f, 0, 0, 0}; K.scope = L.scope; K.glass = {L.scope.z > 0 ? L.glass : 0, f32(L.glassKind), L.eyeOff.x, L.eyeOff.y}; K.sight = {std::max(L.night, render::options().night ? 1.f : 0.f), std::max(L.heat, render::options().thermal ? 1.f : 0.f), L.blackHot ? 1.f : 0.f, std::clamp(L.lines, 120.f, 1080.f)};
    Fmt ff = desc(s.final_).fmt; K.time = {clock_, f32(pic & 0xffff), .55f * O.sharp, ff == Fmt::RGB10A2 ? 1023.f : 255.f}; K.cur = {1.6473f, .96064f, 1.17593f, .25374f}; K.col = {.12f, 1.f, .5f, 1.f};
    { auto& C = render::constants(); V3 d{C.sun.x, C.sun.y, C.sun.z}; V4 p = v.viewProjClean * V4{v.eye.x + d.x * 1000, v.eye.y + d.y * 1000, v.eye.z + d.z * 1000, 1}; f32 night = C.light.w; K.sunAt = {}; K.sunGlare = {0, 0, 0, wheel ? mix(1.0f, 1.9f, day) * (cam ? .5f : 1.f) : 0};   // the sun and the lens (film)
      if (p.w > 0 && night < .5f && d.y > -.02f) { V2 u{p.x / p.w * .5f + .5f, .5f - p.y / p.w * .5f}; f32 off = std::max(std::abs(u.x - .5f), std::abs(u.y - .5f)); if (off < .5f) { K.sunAt = {u.x, u.y, v.fovY * 180 / PI, 1}; f32 k = .8f * (1 - night * 2); K.sunGlare = {C.sunColor.x * k, C.sunColor.y * k, C.sunColor.z * k, K.sunGlare.w}; } } }
    K.tA = {srv(s.hdr), srv(s.depth), srv(s.motion), srv(s.misc)}; K.tB = {srv(s.color), srv(s.normal), srv(T.history[b]), srv(T.lock[b])}; K.tC = {srv(T.motion), srv(T.note), srv(T.nearZ[b]), srv(T.history[a])}; K.tD = {srv(T.up[0]), srv(T.gridB), srv(T.eye), srv(T.after[a])}; K.tE = {soft > .01f ? srv(T.softB) : 0, srv(T.tiles), srv(T.wideB), srv(T.noise)};
    K.join = O.join; K.join2 = O.join2; K.join3 = O.join3; K.join3.z = draw::flashed() ? 1.f : 0.f; u64 cb = tmp(K).va; auto use = [&](Pso p) { c.use(p); c.passVa(cb); };
    c.read({s.hdr, s.depth, s.motion, s.misc, s.color, s.normal}); if (!have) { c.read({T.history[b], T.lock[b], T.nearZ[b], T.after[b]}); }
    if (newBuf) { c.clearBuf(T.eye); c.again(T.eye); newBuf = false; }
    { GPU_PASS(c, "prepare"); c.read({T.nearZ[b]}).write({T.motion, T.note, T.nearZ[a]}); use(P.prepare); c.push(U4{uav(T.motion), uav(T.note), uav(T.nearZ[a]), 0}); c.dispatchFor(v.size.x, v.size.y); }
    { GPU_PASS(c, "put together"); c.read({T.motion, T.note, T.history[b], T.lock[b]}).write({T.history[a], T.lock[a]}); use(P.resolve); c.push(U4{uav(T.history[a]), uav(T.lock[a]), 0, 0}); c.dispatchFor(out.x, out.y); }
    { GPU_PASS(c, "glare"); c.read({T.history[a]});
        for (u32 i = 0; i < STEPS; i++) { Tex from = i ? T.down[i - 1] : T.history[a], to = T.down[i]; auto& d = desc(to); auto& q = desc(from); c.read({from}).write({to}); if (!i) use(P.down); struct { u32 src, dst, first, pad; V2 px, size; } k{srv(from), uav(to), i == 0, 0, {1.f / f32(q.w), 1.f / f32(q.h)}, {f32(d.w), f32(d.h)}}; c.push(k); c.dispatchFor(d.w, d.h); }
        for (i32 i = STEPS - 2; i >= 0; i--) { Tex wide = i == (i32)STEPS - 2 ? T.down[STEPS - 1] : T.up[i + 1], to = T.up[i]; auto& d = desc(to); auto& q = desc(wide); c.read({wide, T.down[i]}).write({to}); if (i == (i32)STEPS - 2) use(P.up); static const f32 share_[] = {.46f, .46f, .44f, .42f, .40f}; struct { u32 fine, wide, dst; f32 share; V2 px, size; } k{srv(T.down[i]), srv(wide), uav(to), share_[i], {1.f / f32(q.w), 1.f / f32(q.h)}, {f32(d.w), f32(d.h)}}; c.push(k); c.dispatchFor(d.w, d.h); }
        c.read({T.up[0]}); }
    { GPU_PASS(c, "eye"); c.read({T.down[0], T.after[b]}).write({T.gridA, T.wideA, T.after[a]}).write({T.eye}); use(P.meter); struct { u32 src, grid, buf, after, old, wide; f32 cab; } k{srv(T.down[0]), uav(T.gridA), uav(T.eye), uav(T.after[a]), srv(T.after[b]), uav(T.wideA), player::me().inCar ? .2f : 1.f /* at the wheel he looks at the road: the dark cab round him counts next to nothing, or it bleaches the wood outside */}; c.push(k); c.dispatch(GX, GY);
        c.read({T.history[a]}).again(T.eye); use(P.eye); struct { u32 buf, src; V2 at, r; f32 in; } q{uav(T.eye), srv(T.history[a]), {K.sunAt.x, K.sunAt.y}, {.00465f / (2 * ty * W / H), .00465f / (2 * ty)}, K.sunAt.w}; c.push(q); c.dispatch(1);
        c.read({T.gridA, T.wideA, T.after[a]}).write({T.gridB, T.wideB}); use(P.grid); c.push(U4{srv(T.gridA), uav(T.gridB), srv(T.wideA), uav(T.wideB)}); c.dispatch(GX / 4, GY / 4, GZ / 4); readBack(c, T.eye, 0, 96, told, nullptr); }
    if (streaks) { GPU_PASS(c, "motion tiles"); c.write({T.tiles}); use(P.tiles); c.push(U4{uav(T.tiles), 0, 0, 0}); c.dispatchFor(desc(T.tiles).w, desc(T.tiles).h); }
    if (soft > .01f) { GPU_PASS(c, "near blur"); auto& d = desc(T.softA); struct { u32 a; f32 behind; V2 size; } ka{uav(T.softA), lensK, {f32(d.w), f32(d.h)}}; c.write({T.softA}); use(P.softA); c.push(ka); c.dispatchFor(d.w, d.h); c.read({T.softA}).write({T.softB}); struct { u32 a, b; V2 size; } kb{srv(T.softA), uav(T.softB), ka.size}; use(P.softB); c.push(kb); c.dispatchFor(d.w, d.h); c.read({T.softB}); }
    { GPU_PASS(c, "film"); c.read({T.gridB, T.wideB, T.tiles, T.motion, T.after[a]}).read({T.eye}); c.targets({s.final_}); if (!whole) { use(hurt ? P.filmX : P.film); c.draw(3); } if (sight) { use(P.sight); c.draw(3); } }
    if (E.ok) render::setExposure(std::exp2(E.now)); lastE = v.exposure; lastSize = v.size; lastJit = jit; have = true;
}
}
