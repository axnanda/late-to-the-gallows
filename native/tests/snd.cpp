#include "test.h"
#include "../src/snd/desk.h"
#include <vector>
using namespace snd;
static bool ready() { static bool once = [] { snd::load(); return true; }(); (void)once; return bank.nSounds > 0; }
static f32 level(const std::vector<f32>& x, int c) { f64 s = 0; for (size_t i = (size_t)c; i < x.size(); i += 2) s += f64(x[i]) * x[i]; return 10 * std::log10(f32(s / f64(x.size() / 2)) + 1e-12f); }
static std::vector<f32> render(f32 seconds) { std::vector<f32> x(size_t(seconds * 48000) * 2); mixer::run(x.data(), u32(x.size() / 2)); return x; }
static mixer::Cmd start(const char* n, u32 slot, f32 l, f32 r) { mixer::Cmd c; c.slot = (u16)slot; c.gen = 1; u32 f = bank.family(n); c.sound = f == NONE ? bank.take(n) : bank.families[f].first; c.w.left = l; c.w.right = r; return c; }
TEST("snd: every recording can be read, none is silent or broken") {
    if (!ready()) return; std::vector<i16> b(4800); for (u32 i = 0; i < bank.nSounds; i++) { auto& s = bank.sounds[i]; EXPECT(s.frames > 40 && (s.rate == 44100 || s.rate == 48000 || s.rate == 32000)); i32 top = 0; for (u32 at = 0; at < s.frames; at += 4800) { bank.fetch(i, 0, at, 4800, b.data()); for (i16 v : b) top = std::max(top, std::abs(i32(v))); } if (top < 60) testFail(__FILE__, __LINE__, "%s is silent", bank.nameOfSound(i)); }
}
TEST("snd: a stretch read in pieces is the same") { if (!ready()) return; u32 s = bank.families[bank.family("wind_hard")].first; std::vector<i16> a(5000), b(5000); bank.fetch(s, 1, -100, 5000, a.data()); for (u32 at = 0; at < 5000; at += 333) bank.fetch(s, 1, i64(at) - 100, std::min(333u, 5000 - at), b.data() + at); EXPECT(a == b); }
TEST("snd: left is left, loud never clips, the end is told") {
    if (!ready()) return; mixer::reset(); mixer::All a; a.room.wet = 0; mixer::post(a); mixer::post(start("quad", 3, .4f, .1f)); auto x = render(.5f); EXPECT(level(x, 0) > level(x, 1) + 9); EXPECT(!mixer::over(3, 1)); mixer::Cmd c; c.op = mixer::Stop; c.slot = 3; c.gen = 1; c.fade = .02f; mixer::post(c); render(.1f); EXPECT(mixer::over(3, 1)); x = render(.3f); EXPECT(level(x, 0) < -90);
    mixer::reset(); for (u32 i = 0; i < 40; i++) mixer::post(start("shot_at20", i, 1.5f, 1.5f)); x = render(1); f32 pk = 0; for (f32 v : x) pk = std::max(pk, std::fabs(v)); EXPECT(pk <= 1 && pk > .5f); mixer::reset();
}
TEST("snd: what is quiet is lifted, what is loud is not, silence frees every voice") {
    if (!ready()) return; mixer::reset(); mixer::All a; a.room.wet = 0; mixer::post(a); for (u32 i = 0; i < mixer::SLOTS; i++) mixer::post(start("generator", i, .0001f, .0001f)); render(1); EXPECT(mixer::meter().lift > 3.f);
    mixer::Cmd c; c.op = mixer::Silence; mixer::post(c); render(.1f); bool all = true; for (u32 i = 0; i < mixer::SLOTS; i++) all = all && mixer::over(i, 1); EXPECT(all);
    for (u32 i = 0; i < 60; i++) mixer::post(start("generator", i, 1.5f, 1.5f)); render(1); EXPECT(mixer::meter().lift < 1.6f); mixer::reset();
}
TEST("snd: 96 voices within the time") { if (!ready()) return; mixer::reset(); const char* n[] = {"v8_low_2", "quad", "fire_l", "generator", "servo", "brook_l"}; for (u32 i = 0; i < 96; i++) { auto c = start(n[i % 6], i, .02f, .03f); c.w.cut = 5000; c.w.lateL = 3; c.w.lateR = 20; c.w.sideR = .4f; c.w.wet = .01f; mixer::post(c); } render(1); EXPECT(mixer::meter().voices == 96); EXPECT(mixer::meter().ms < 6); mixer::reset(); }
