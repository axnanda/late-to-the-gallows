// Only the sky, with the shaders of the game and the clouds as large as on the console (1280 x 1280), without wood and farm: some seconds a picture. LF_SKY=folder lf_tests "sky shots"; LF_SKYLIST=file with lines  NAME HOUR YAW PITCH DEGREES cloud,rain,fog,wind,wet,degrees,ice,deck [seed [pictures [seconds of game a picture]]]
// Writes raw RGBA8 (the name says the size, as tests/post.cpp does) and prints the mean of the sky. LF_SKYSIZE=960x540: with 15 degrees of view that is a piece of a 4K picture as it is on the television.
#include "test.h"
#include "../shaders/frame_cb.h"
#include "../src/game/world.h"
#include "../src/post/post.h"
#include "../src/render/passes.h"
#include "../src/sky/sky_in.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <vector>
using namespace gpu;
namespace {
f32 halt(u32 i, u32 b) { f32 f = 1, r = 0; for (; i; i /= b) { f /= f32(b); r += f * f32(i % b); } return r; }
struct Line { std::string name; f32 hour = 17, yaw = 0, pitch = 10, fov = 60; Weather w; u32 seed = 1, n = 10; f32 each = 0; };
}
TEST("sky shots: pictures of the sky alone (LF_SKY)") {
    const char* to = getenv("LF_SKY"); const char* list = getenv("LF_SKYLIST"); if (!to || !list) return; std::vector<Line> all; { std::ifstream f(list); std::string l; while (std::getline(f, l)) { std::istringstream g(l); Line q; std::string w; if (l.empty() || l[0] == '#' || !(g >> q.name >> q.hour >> q.yaw >> q.pitch >> q.fov >> w)) continue; sscanf(w.c_str(), "%f,%f,%f,%f,%f,%f,%f,%f", &q.w.cloud, &q.w.rain, &q.w.fog, &q.w.windSpeed, &q.w.wetness, &q.w.tempC, &q.w.ice, &q.w.deck); q.w.windDir = .8f; g >> q.seed >> q.n >> q.each; all.push_back(q); } }
    if (!device() && !gpu::start()) return; testOption("live") = "1"; testOption("skysize") = getenv("LF_DOME") ? getenv("LF_DOME") : "1280"; post::startDraw(); sky::lowMap.assign(sky::LOW * sky::LOW, V2{350, 0}); sky::startDraw(); waitForPipelines(); U2 out{960, 540}; if (auto z = getenv("LF_SKYSIZE")) sscanf(z, "%ux%u", &out.x, &out.y);
    auto t = [](U2 z, Fmt f, u32 use, const char* n) { return make(TexDesc{z.x, z.y, 1, 1, f, use, {}, n}); }; Shots s; s.hdr = t(out, Fmt::RGBA16f, Target | Write, "k hdr"); s.depth = t(out, Fmt::D32, Depth, "k depth"); s.motion = t(out, Fmt::RG16f, Target, "k motion"); s.normal = t(out, Fmt::RGB10A2, Target, "k normal"); s.color = t(out, Fmt::RGBA8, Target, "k color"); s.misc = t(out, Fmt::RGBA8, Target, "k misc"); s.final_ = t(out, Fmt::RGBA8, Target, "k final");
    auto& K = render::constants(); Tex noSun = make(TexDesc{8, 8, CASCADES, 1, Fmt::D16, Depth, {}, "k no shadow"}); Buf none = make(BufDesc{65536, 0, "k nothing"}); K.tabB.x = srv(noSun); K.tabA = {srv(none), srv(none), srv(none), srv(none)}; K.tabG.w = srv(none); auto& L = post::look(); L = {}; L.own = true; u32 frame = 0;
    for (auto& q : all) {
        W = {}; W.seed = q.seed; W.hour = q.hour; W.dt = 1.f / 60; sky::start(); sky::setWeather(q.w, 0); W.worldSpeed = 30 /* a whole new picture of the clouds every eight frames in place of 32: after 40 frames they are as calm as in the game */; M4 last; f32 e = 0;
        for (u32 i = 0; i < q.n; i++) {
            if (q.each > 0 && i) { W.hour += q.each / 3600; for (u32 k = 0; k < 16; k++) sky::S.drift = sky::S.drift + V2{std::cos(q.w.windDir), std::sin(q.w.windDir)} * ((6 + q.w.windSpeed * 1.8f) * q.each / 16); sky::updateLight(); } frame++; View v; Pose cam{{20, 460, -315}, yawPitchRoll(q.yaw * PI / 180, q.pitch * PI / 180)}; v.size = v.outSize = out; v.near_ = .05f; v.fovY = q.fov * PI / 180; u32 j = frame % 8 + 1; V2 jp{halt(j, 2) - .5f, halt(j, 3) - .5f}, ju{jp.x / f32(out.x), jp.y / f32(out.y)}; v.jitter = jp; v.view = viewOf(cam); v.eye = v.prevEye = cam.p; M4 pr = perspective(v.fovY, f32(out.x) / f32(out.y), v.near_), pj = pr; pj.c[2].x = -2 * ju.x; pj.c[2].y = 2 * ju.y; v.proj = pj; v.viewProjClean = pr * v.view; v.viewProj = pj * v.view; v.invViewProj = inverse(v.viewProj); v.cut = i == 0; if (v.cut) last = v.viewProjClean; v.prevViewProj = last; last = v.viewProjClean; v.frame = frame; v.frustum = frustumOf(v.viewProjClean);
            f32 all_ = std::max(.02f, W.sunLux * std::max(W.sunDir.y, .02f) + W.skyLux), now = post::exposure(); v.exposure = i < 4 || now <= 0 ? PI / all_ : now; f32 old = e > 0 ? e : v.exposure; e = v.exposure;
            K.view = v.view; K.proj = v.proj; K.viewProj = v.viewProj; K.invViewProj = v.invViewProj; K.prevViewProj = v.prevViewProj; K.viewProjClean = v.viewProjClean; K.eye = K.prevEye = v4(v.eye, 1); f32 w = f32(out.x), h = f32(out.y); K.size = K.outSize = {w, h, 1 / w, 1 / h}; K.jitter = {ju.x, ju.y, ju.x, ju.y}; K.lens = {v.near_, std::tan(v.fovY * .5f), w / h, 1}; K.light = {e, old, 1 / e, K.light.w}; K.count = {frame, 0, 0, 0}; K.full = K.fullPrev = {w, h, 1, 1}; K.more = {0, 1 / 60.f, h, v.cut ? 0.f : 1.f}; K.tabG.z = 6; K.tabB.z = K.tabB.y = srv(s.misc); sky::fill(K);
            auto& c = begin(); c.to(noSun, St::Read); c.read({none}); v.cb = tmp(K).va; c.frameVa(v.cb); sky::prepare(c, v); for (Tex x : {s.color, s.normal, s.misc, s.motion, s.hdr}) { c.to(x, St::Target); c.clear(x); } c.clear(s.depth); sky::haze(c, v, s); sky::apply(c, v, s); post::run(c, v, s); gpu::end();
        }
        auto b = readNow(s.final_); f64 m[3]{}; for (size_t i = 0; i < b.size(); i += 4) for (int k = 0; k < 3; k++) m[k] += b[i + k]; for (f64& x : m) x /= f64(b.size() / 4); printf("     %s: mean %.0f %.0f %.0f, eye %.2f stops, sun %.1f lux, sky %.2f, moon %.3f\n", q.name.c_str(), m[0], m[1], m[2], std::log2(std::max(post::exposure(), 1e-9f)), W.sunLux, W.skyLux, W.moonLux); std::string p = std::string(to) + "/" + q.name + "." + std::to_string(out.x) + "x" + std::to_string(out.y) + ".raw"; if (FILE* f = fopen(p.c_str(), "wb")) { fwrite(b.data(), 1, b.size(), f); fclose(f); }
    }
    testOption("skysize") = ""; testOption("live") = "";
}
