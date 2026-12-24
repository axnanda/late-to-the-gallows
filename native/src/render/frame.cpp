// The order of one picture, its constants and its targets. The light itself: light.cpp. Empty parts draw nothing; the picture is still complete.
#include "../deep/deep.h"
#include "light.h"
#include "rays.h"
#include "scene.h"
#include "size.h"
#include "../core/clock.h"
#include "../core/log.h"
#include "../game/game.h"
#include "../land/land.h"
#include "../sky/sky.h"
#include "../ui/ui.h"
namespace cars { bool camOf(const std::string& name, const float (&a)[6], Pose& out); }   // src/cars/show.cpp: pictures from inside a car
namespace render {
using namespace gpu;
void drawTimes(); static View V; static Shots S; static Options O; static FrameCB K; static U2 full, wantFull, was; static Tex litA, litB; static bool hasLand, hasSky, hasPost, plain, haveLast; static f32 wantExposure; static u32 debugView; static Pso pGround, pGroundSun, pEnd, pCopy; static V4 lastEye; static M4 lastVP;
constexpr auto& LINES = SizeChooser::LINES; static SizeChooser chooser;
Options& options() { return O; } const View& view() { return V; } Shots& shots() { return S; } bool loading() { return false; } FrameCB& constants() { return K; } void setExposure(f32 e) { if (e > 0 && isNumber(e)) wantExposure = e; }
static bool madePipes(void (*f)()) { u32 n = pipelinesWanted(); f(); return pipelinesWanted() > n; }
static bool live; static void chooseView() { static const char* names[] = {"", "color", "normal", "rough", "motion", "ao", "shadow", "light", "depth", "kind", "near", "open"}; auto w = plat::option("view"); debugView = 0; for (u32 i = 1; i < countOf(names); i++) if (w == names[i]) debugView = i; if (live) { if (auto f = plat::option("fine"); !f.empty()) O.fine = std::clamp(atoi(f.c_str()), 0, 3); O.fullMirrors = plat::option("mirrors") == "full"; if (auto l = plat::option("lines"); !l.empty()) O.scale = (f32)atof(l.c_str()); } }   // fine=, mirrors= and lines= too may change from place to place
void start() {
    startPipes(); hasLand = madePipes(land::startDraw); forest::startDraw(); hasSky = madePipes(sky::startDraw); fx::startDraw(); hasPost = madePipes(post::startDraw); ui::startDraw(); scene::startDraw(); light::start(); (void)hasSky; ui::onDraw(drawTimes);
    GfxDesc g; g.vs = "light_plain.vs"; g.ps = "light_plain.ps"; g.rt[0] = Fmt::RGBA8; g.rt[1] = Fmt::RGB10A2; g.rt[2] = Fmt::RGBA8; g.rt[3] = Fmt::RG16f; g.rt[4] = Fmt::RGBA16f; g.ds = Fmt::D32; g.cull = Cull::None; g.name = "plain"; plain = !hasLand || plat::option("plain") != "";
    if (plain) { pGround = pso(g); GfxDesc s; s.vs = "light_plain.vs"; s.ds = light::fmtSun; s.cull = Cull::None; s.slopeBias = -1.5f; s.bias = -1; s.clipDepth = false; s.name = "plain sun"; pGroundSun = pso(s); }
    GfxDesc e; e.vs = "full.vs"; e.ps = "light_end.ps"; e.rt[0] = screen().x ? desc(backBuffer()).fmt : Fmt::RGB10A2; e.depth = Cmp::Off; e.depthWrite = false; e.cull = Cull::None; e.name = "end"; chooseView(); live = plat::option("live") != ""; if (!hasPost || debugView || live) pEnd = pso(e);   // only for looking at single targets: a console does not wait for it

    if (auto l = plat::option("lines"); !l.empty()) { O.autoScale = false; O.scale = (f32)atof(l.c_str()); }
}
static U2 innerFor(U2 out, u32 lines) { lines = std::min(lines, out.y); return {std::min((u32(u64(out.x) * lines / out.y) + 1) & ~1u, out.x), lines}; }
static void makeTargets(U2 out) {
    wantFull = innerFor(out, LINES[chooser.top]); full = {(wantFull.x + 7) & ~7u, (wantFull.y + 7) & ~7u}; for (Tex* t : {&S.color, &S.normal, &S.misc, &S.motion, &S.depth, &S.hdr, &litA, &litB}) if (*t) { drop(*t); *t = {}; }
    auto t = [](Fmt f, u32 use, const char* n) { return make(TexDesc{full.x, full.y, 1, 1, f, use, {}, n}); };
    S.color = t(Fmt::RGBA8, Target, "g color"); S.normal = t(Fmt::RGB10A2, Target, "g normal"); S.misc = t(Fmt::RGBA8, Target, "g misc"); S.motion = t(Fmt::RG16f, Target, "g motion"); S.hdr = t(Fmt::RGBA16f, Target, "g glow"); S.depth = t(Fmt::D32, Depth, "depth"); litA = t(Fmt::RGBA16f, Target | Write, "hdr a"); litB = t(Fmt::RGBA16f, Target | Write, "hdr b"); light::targets(full); haveLast = false; LOG("targets: %u x %u for a screen of %u x %u, %.0f MB on the chip in all", full.x, full.y, out.x, out.y, bytesUsed() / 1048576.);
}
static f32 halton(u32 i, u32 b) { f32 f = 1, r = 0; for (; i; i /= b) { f /= f32(b); r += f * f32(i % b); } return r; }
static void chooseSize(U2 out) {
    { static bool once; if (!once) { once = true; if (plat::option("short") != "") O.fine = O.near_ = 0; if (auto f = plat::option("fine"); !f.empty()) O.fine = std::clamp(atoi(f.c_str()), 0, 3); O.fullMirrors = plat::option("mirrors") == "full"; } }   // short=1, fine=0..3: as if the chip had been short of time, to look at it
    u32 lines = LINES[chooser.step]; if (O.autoScale && out.y > 900) { u32 was = chooser.step; lines = chooser.choose(frameMs(), O.targetMs); O.fine = (i32)SizeChooser::FINE[chooser.step]; if (was != chooser.step && chooser.changes < 200) LOG("size: %u lines, quality %d of 3, the chip took %.1f ms", lines, O.fine, frameMs());
        if (O.forest > 2 && chooser.tooFar()) { O.forest = O.shadows = O.fog = O.post = 2; O.reach = 1; WARN("Ultra is too much here (%.1f ms at %u lines): the distances of Full from now on", frameMs(), lines); }   // the size of the targets and of the sun maps stays: nothing is made anew in the middle of play
        // Too slow even so: rather a plainer wood than a picture that jerks. A change in the menu brings the wood back, the coloured light comes back with the next start.
        if (chooser.tooMuch(O.targetMs)) { const char* what = O.near_ > 0 ? (O.near_ = 0, "coloured light from what is near") : O.forest > 1 ? (O.forest = 1, "some of the fine trees far away") : O.forest > 0 ? (O.forest = 0, "more of the fine trees far away, some small plants") : nullptr; if (what) WARN("the chip needs %.1f ms even at %u lines: left out from now on: %s", frameMs(), lines, what); } }
    else if (!O.autoScale) lines = O.scale > 4 ? (u32)O.scale : std::max(180u, u32(f32(out.y) * O.scale)); V.size = innerFor(out, std::min(lines, LINES[chooser.top]));
}
static f32 shut;   // 1 = in the halls under the farm, so deep that nothing of the world above is in the picture: it is not drawn
static void setView(f64 dt) {
    draw::Camera cam = draw::camera(); static bool own, asked; static std::string wish; static f32 at[6] = {0, 1.7f, 0, 0, 0, 60}, pan[2] = {}; if (auto o = plat::option("cam"); !asked || o + "|" + plat::option("by") != wish) { if (asked) haveLast = false; wish = o + "|" + plat::option("by"); asked = true; pan[0] = pan[1] = 0; sscanf(plat::option("pan").c_str(), "%f,%f", &pan[0], &pan[1]); own = sscanf(o.c_str(), "%f,%f,%f,%f,%f,%f", &at[0], &at[1], &at[2], &at[3], &at[4], &at[5]) >= 3; if (!own && len2(cam.at.p) == 0) { own = true; f32 x = 20, z = -315, yaw = 0; sscanf(plat::option("at").c_str(), "%f,%f,%f", &x, &z, &yaw); at[0] = x; at[2] = z; at[3] = yaw; } }
    if (own && plat::option("of") != "" && cars::camOf(plat::option("of"), at, cam.at)) { cam.fovY = at[5] * PI / 180; cam.cut = false; } else   // --of=van: --cam is in that car's own frame (metres above its ground)
    if (own) { at[3] += pan[0]; at[0] += std::sin(at[3] * PI / 180) * pan[1]; at[2] += std::cos(at[3] * PI / 180) * pan[1]; cam.at = {{at[0], (at[1] > 200 ? 0 /* a height over the sea: for the halls below */ : land::height(at[0], at[2])) + at[1], at[2]}, yawPitchRoll(at[3] * PI / 180, at[4] * PI / 180)}; cam.fovY = at[5] * PI / 180; cam.cut = false; }   // --cam=X,METRES ABOVE GROUND,Z,YAW,PITCH,DEGREES: a camera of its own for pictures; --pan=DEGREES TO TURN,METRES TO WALK in every picture: to look for what shimmers
    U2 out = screen(); V.outSize = out; chooseSize(out); V.frame++; static f32 hourWas = 0; static u32 settle = 0; bool jumped = std::abs(W.hour - hourWas) > .1f, late = std::abs(f32(std::fmod(W.time, 3600)) - lastEye.w) > .5f /* half a second without a picture: every leaf is elsewhere, and the last picture would only smear them */, cut = cam.cut || !haveLast || jumped || late /* hours passed at once (the van's clock, held, a new evening): nothing of the last picture's light holds */; hourWas = W.hour; settle = jumped ? 4 : settle ? settle - 1 : 0; V.cut = cut; f32 aspect = f32(out.x) / f32(out.y); V.near_ = std::max(.01f, cam.near_); V.fovY = clampf(cam.fovY, .02f, 2.6f);
    f32 r = f32(out.y) / f32(V.size.y); u32 phases = std::clamp(u32(8 * r * r + .5f), 8u, 64u), j = V.frame % phases + 1; V2 jp = plat::option("nojitter") != "" ? V2{} : V2{halton(j, 2) - .5f, halton(j, 3) - .5f}, ju{jp.x / f32(V.size.x), jp.y / f32(V.size.y)}, jOld{K.jitter.x, K.jitter.y};
    V.jitter = jp; V.view = viewOf(cam.at); M4 pr = perspective(V.fovY, aspect, V.near_), pj = pr; pj.c[2].x = -2 * ju.x; pj.c[2].y = 2 * ju.y; V.proj = pj; V.viewProjClean = pr * V.view; V.viewProj = pj * V.view; V.eye = cam.at.p;
    M4 ip; ip.c[0] = {1 / pr.c[0].x, 0, 0, 0}; ip.c[1] = {0, 1 / pr.c[1].y, 0, 0}; ip.c[2] = {0, 0, 0, 1 / V.near_}; ip.c[3] = {pj.c[2].x / pr.c[0].x, pj.c[2].y / pr.c[1].y, -1, 0}; V.invViewProj = toM4(cam.at) * ip;   // worked out by hand: exact far away
    if (cut) { lastVP = V.viewProjClean; lastEye = v4(V.eye, f32(std::fmod(W.time, 3600))); jOld = ju; } V.prevViewProj = lastVP; V.prevEye = lastEye.xyz(); V.frustum = frustumOf(V.viewProjClean);
    // ---- the light outside, unless sky fills it in
    f32 up = clampf(W.sunDir.y, .02f, 1), all = std::max(.02f, W.sunLux * up + W.skyLux); if (K.sunColor.w == 0) { V3 c = mix(V3{1.35f, .93f, .52f}, V3{1.06f, 1, .9f}, smooth(.05f, .5f, W.sunDir.y)); c = c / dot(c, V3{.2126f, .7152f, .0722f}); K.sunColor = v4(c * W.sunLux, 0); V3 s{.62f, 1.0f, 1.75f}; s = s / dot(s, V3{.2126f, .7152f, .0722f}); K.skyUp = v4(mix(s, {1, 1, 1}, W.weather.cloud) * (W.skyLux / PI), 0); K.skyDown = v4(V3{.115f, .095f, .065f} * (all / PI), 0); K.sun = v4(W.sunDir, .00465f); K.light.w = 1 - smooth(.5f, 400, W.sunLux + W.skyLux); }
    f32 e = wantExposure > 0 && !settle ? wantExposure : PI / all /* the chip's answer is three pictures old: after a jump of hours it still speaks of day, and moonlight counted in day's numbers has no blue left */, old = haveLast && !cut ? V.exposure : e; V.exposure = e; f32 tanY = std::tan(V.fovY * .5f), now = f32(std::fmod(W.time, 3600));
    K.view = V.view; K.proj = V.proj; K.viewProj = V.viewProj; K.invViewProj = V.invViewProj; K.prevViewProj = V.prevViewProj; K.viewProjClean = V.viewProjClean; K.invProj = ip; K.eye = v4(V.eye, now); K.prevEye = lastEye; f32 w = f32(V.size.x), h = f32(V.size.y); K.size = {w, h, 1 / w, 1 / h}; K.outSize = {f32(out.x), f32(out.y), 1.f / f32(out.x), 1.f / f32(out.y)}; K.jitter = {ju.x, ju.y, jOld.x, jOld.y};
    K.lens = {V.near_, tanY, aspect, std::tan(cam.handsFov * .5f)}; K.light = {e, old, 1 / e, K.light.w}; K.count.x = V.frame; K.count.w = debugView; if (auto b = res::vertices()) K.mesh.x = srv(b); if (auto b = res::indices()) K.mesh.y = srv(b); if (auto b = res::materials()) K.mesh.z = srv(b); if (auto b = res::skins()) K.mesh.w = srv(b);
    K.full = {f32(full.x), f32(full.y), w / f32(full.x), h / f32(full.y)}; K.fullPrev = haveLast ? V4{f32(full.x), f32(full.y), f32(was.x) / f32(full.x), f32(was.y) / f32(full.y)} : K.full; K.more = {W.moonLux > W.sunLux ? 1.f : 0.f, f32(dt), h, cut ? 0.f : 1.f}; K.tabD.w = haveLast && S.hdrPrev ? srv(S.hdrPrev) : 0;
    sky::fill(K); shut = deep::closed(V.eye); if (shut > 0) { f32 d = 1 - shut; for (V4* q : {&K.sunColor, &K.skyUp, &K.skyDown}) *q = v4(q->xyz() * d, q->w); }   // the day ends at the hatch
    light::constants(V, K, cut); was = V.size; lastVP = V.viewProjClean; lastEye = K.eye;
}
static void drawPlain(Cmd& c, const M4& m, bool sun) { struct { M4 m; f32 ground; u32 sun; } k{m, land::height(V.eye.x, V.eye.z), sun}; c.use(sun ? pGroundSun : pGround); c.push(k); c.draw(6); c.draw(36, 90); }
static void plainSun(Cmd& c, const View& v, const ShadowView& s) { scene::shadow(c, v, s); if (plain) drawPlain(c, s.viewProj, true); }
static void end3d(Cmd& c, u32 view) { c.read({S.color, S.normal, S.misc, S.motion, S.hdr, S.depth, S.ao, S.sunShadow}); c.targets({backBuffer()}); c.use(pEnd); struct { u32 t[8], view; } k{{srv(S.color), srv(S.normal), srv(S.misc), srv(S.motion), srv(S.hdr), srv(S.depth), srv(S.ao), srv(S.sunShadow)}, view}; c.push(k); c.draw(3); }
static void world(Cmd& c, f64 dt) {
    if (live) chooseView();
    static i32 levelWas = -1; if (i32 l = ui::settings().graphics; l != levelWas) { levelWas = l; chooser.setTop(l > 2 ? 0 : SizeChooser::FULL); light::level(l); sky::level(l); }   // a choice in the menu (or the start): only then targets and maps are made anew
    if (U2 out = screen(); !S.color || innerFor(out, LINES[chooser.top]).x != wantFull.x || innerFor(out, LINES[chooser.top]).y != wantFull.y) makeTargets(out);
    Tex glow = S.hdr, lit = V.frame & 1 ? litA : litB, last = V.frame & 1 ? litB : litA; S.hdrPrev = haveLast ? last : Tex{}; setView(dt); scene::prepare(c, V, K); V.cb = tmp(K).va; c.frameVa(V.cb); S.final_ = backBuffer(); if (haveLast) c.read({last}); auto sv = light::shadowViews();
    { GPU_PASS(c, "sky tables"); sky::prepare(c, V); } { GPU_PASS(c, "fx simulate"); fx::simulate(c, V); }
    { GPU_PASS(c, "culling"); { GPU_PASS(c, "land list"); if (shut < 1) land::cull(c, V); else land::cullBelow(c); } { GPU_PASS(c, "wood list"); if (shut < 1) forest::cull(c, V, sv.data(), (u32)sv.size()); } { GPU_PASS(c, "things list"); scene::cull(c, V, S, sv.data(), (u32)sv.size()); } }
    if (shut < 1) light::sunMaps(c, V, plainSun);
    { GPU_PASS(c, "g-buffer"); for (Tex t : {S.color, S.normal, S.misc, S.motion, glow}) c.to(t, St::Target); c.clear(S.depth); c.clear(S.motion); c.clear(glow); c.clear(S.normal); auto set = [&] { c.targets({S.color, S.normal, S.misc, S.motion, glow}, S.depth); c.viewport(0, 0, K.size.x, K.size.y); c.scissor(0, 0, (i32)V.size.x, (i32)V.size.y); c.frameVa(V.cb); };
        set(); { GPU_PASS(c, "things"); scene::gbuffer(c, V); } set(); { GPU_PASS(c, "land"); if (shut < 1) land::gbuffer(c, V); if (plain) drawPlain(c, V.viewProj, false); } set(); { GPU_PASS(c, "forest"); if (shut < 1) forest::gbuffer(c, V); } }
    { GPU_PASS(c, "decals"); fx::decals(c, V, S); c.frameVa(V.cb); }
    light::afterGbuffer(c, V, S); { GPU_PASS(c, "haze"); sky::haze(c, V, S); }
    light::shade(c, V, S, lit); S.hdr = lit; if (!O.thermal) { GPU_PASS(c, "sky"); sky::apply(c, V, S); }
    auto over = [&] { c.targets({S.hdr}, S.depth, 0, true); c.viewport(0, 0, K.size.x, K.size.y); c.scissor(0, 0, (i32)V.size.x, (i32)V.size.y); c.frameVa(V.cb); };
    { GPU_PASS(c, "water"); over(); land::water(c, V, S); } { GPU_PASS(c, "glass"); over(); scene::glass(c, V, S); } { GPU_PASS(c, "effects"); over(); fx::shine(c, V, S); }
    { GPU_PASS(c, "post"); if (hasPost) post::run(c, V, S); if (!hasPost) end3d(c, 0); if (debugView && debugView != 7) end3d(c, debugView); }
    scene::debug(c, V, backBuffer(), S.depth); S.hdr = glow; haveLast = true;
}
void countPicture();   // times.cpp
void frame(f64 dt) {
    countPicture();
    auto& c = begin(); if ((game::running() || game::hill()) && screen().x) world(c, dt); else { c.targets({backBuffer()}); c.clear(backBuffer(), {.02f, .025f, .03f, 1}); }
    { GPU_PASS(c, "interface"); c.targets({backBuffer()}); ui::draw(c, backBuffer()); } gpu::end();
}
}
