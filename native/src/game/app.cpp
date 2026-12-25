// Called by the host: loading, the fixed step, the picture between two steps.
#include "../anim/people.h"
#include "../cars/cars.h"
#include "../farm/farm.h"
#include "../farm/extra.h"
#include "../forest/forest.h"
#include "../guns/guns.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../matter/matter.h"
#include "../mission/mission.h"
#include "../mission/yard.h"
#include "../mind/mind.h"
#include "../phys/phys.h"
#include "../photo/photo.h"
#include "../player/player.h"
#include "../render/rows.h"
#include "../sky/sky.h"
#include "../render/passes.h"
#include "../robots/robots.h"
#include "../snd/snd.h"
#include "../ui/ui.h"
#include "../wild/wild.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "bot.h"
#include "game.h"
#include "monkey.h"
#include "pace.h"
#include "sheet.h"
#include <ctime>
namespace app {
static game::Pace pace; static f64 pictures; static bool loaded; static jobs::Group load; static bool blind() { static bool b = !plat::option("nogpu").empty(); return b; }   // --nogpu: the whole game without a picture (bots, measuring)
// --by=man|robot|deer|crow|owl|hen,NUMBER,METRES,DEGREES ROUND HIM,HEIGHT,FOV: a camera that stands before somebody and looks at him (0 degrees = into his face). --meet=man|robot,NUMBER,METRES,DEGREES: the player himself stands there. For pictures and tests.
static bool who(const char* opt, f32* v, int n, V3& p, f32& yaw) {
    auto o = plat::option(opt); if (o.empty()) return false; bool man = !o.rfind("man", 0); auto c = o.find(','); f32 i = 0; if (c != o.npos) sscanf(o.c_str() + c + 1, "%f,%f,%f,%f,%f", &i, &v[0], n > 1 ? &v[1] : &i, n > 2 ? &v[2] : &i, n > 3 ? &v[3] : &i); u32 k = (u32)atoi(c != o.npos ? o.c_str() + c + 1 : "0");
    { static const char* const B[] = {"deer", "crow", "owl", "hen"}; for (int b = 0; b < 4; b++) if (!o.rfind(B[b], 0)) { u32 at = 0; const wild::Animal* f = nullptr; for (auto& a : wild::all()) if (int(a.kind) == b && !a.gone) { f = &a; if (at++ == k) break; } if (!f) return false; p = f->p; yaw = f->yaw; return true; } }
    if (man) { if (mind::men().empty()) return false; auto& m = mind::men()[k % mind::men().size()]; p = m.p; yaw = m.yaw; return true; } if (robots::all().empty()) return false; auto& r = robots::all()[k % robots::all().size()]; V3 f = rot(r.q, {0, 0, -1}); p = r.p; yaw = std::atan2(-f.x, -f.z); return true;
}
static void picturesOf() {
    V3 p; f32 yaw; f32 v[4] = {1, 0, 1.62f, 40}; if (!who("by", v, 4, p, yaw)) return; f32 a = yaw + v[1] * PI / 180; V3 at = p + V3{-std::sin(a), 0, -std::cos(a)} * v[0]; at.y = p.y + v[2]; draw::Camera c; c.at = {at, yawPitchRoll(a + PI, 0)}; c.fovY = v[3] * PI / 180; draw::camera(c);
}
// --gun=m4+glass --left=1 --third=1 --body=1 (body camera) --lamp=1 (his own lamp burns) --at=x,z,yaw: what is in his hands, and how he stands; may change between the places of a --places list. For pictures.
static void posed(const Input& in) {
    static std::string gun, at = plat::option("at"), left, third, body, lamp;
    if (auto l = plat::option("lamp"); l != lamp) { lamp = l; player::lamp(l == "1"); }
    static std::string halls; if (auto l = plat::option("halls"); l != halls) { halls = l; for (u32 k = 0; k < 4; k++) farm::power(farm::Feed((u32)farm::Feed::DeepA + k), l.empty() || l.find(char('a' + k)) != l.npos); }   // --halls=acd: which sections under the farm have current (a shelter, b works, c quarry, d ice; none: "-")
    if (auto l = plat::option("left"); l != left) { left = l; auto b = player::build(); b.left = l == "1"; player::setBuild(b); } if (auto t = plat::option("third"); t != third) { third = t; player::write().third = t == "1"; } if (auto b = plat::option("body"); b != body) { body = b; ui::set().bodycam = b == "1"; }
    if (auto a = plat::option("at"); a != at) { at = a; f32 x, z, yaw; f32 y = 0; if (int n = sscanf(a.c_str(), "%f,%f,%f,%f", &x, &z, &yaw, &y); n >= 3) player::teleport({x, n > 3 ? y /* over the sea: for the halls below */ : land::height(x, z), z}, yaw); }
    if (auto g = plat::option("gun"); g != gun) { gun = g; if (auto* s = guns::find(g.substr(0, g.find('+')))) { u32 k = s->place == 4 ? 0u : std::min(u32(s->place), 2u); guns::give(g, k); guns::need(k); for (int i = 0; i < 150; i++) { game::readControls(in, 1.f / 60, 2.6f, .0022f, false); game::step(in); } /* it is taken up and, with LT held by the script, aimed, before the next picture */ } }
}
bool ready() { return loaded; }
void start() {
    res::start(); if (!blind()) render::start(); load.run([] { land::load(); forest::load(); farm::load(); sky::ahead(); }); load.run([] { phys::load(); snd::load(); });
}
// --screen=Map opens that page; --screen=all turns them over, a new one every eight pictures (tools/check.sh: every page draws)
static void pages() { static const char* names[] = {"Loading", "Title", "Van", "None", "Pause", "Map", "Notebook", "Ask", "Options", "End", "Credits", "Phone"}; static const std::string want = plat::option("screen"); static u32 at, wait; if (want.empty() || at >= countOf(names)) return; if (want != "all") { for (; at < countOf(names); at++) if (want == names[at]) ui::open(ui::Screen(at)); return; } if (wait++ % 8 == 0) { if (++at < countOf(names)) { LOG("page %s", names[at]); ui::open(ui::Screen(at)); } else ui::close(); } }
// --fire=1: the player shoots at once, at the ground in front of him, with every gun he carries, then throws. For the try-outs on Windows, where one picture can take ten seconds.
static Input trigger(const Input& real) { static const bool on = plat::option("fire") != ""; if (!on || !loaded || !game::running() || ui::screen() != ui::Screen::None) return real; static f64 from = W.time; static u32 n; f64 t = W.time - from; auto every = [&](f64 s, f64 part) { return std::fmod(t, s) < s * part; }; Input in = real; n++; /* by the clock of the game: a slow picture holds four steps */
    in.pad.on = in.focused = true; in.pad.rt = every(.4, .5) ? 1.f : 0.f; in.pad.lt = every(3, .5) ? 1.f : 0.f; in.pad.r.y = t < .15 ? -1.f : 0.f; if (t > 2 && every(4, .05)) in.pad.buttons |= PadY; if (t > 2 && every(6, .05)) in.pad.buttons |= PadRB; if (n % 5 == 0) LOG("fire: picture %u, %.2f s", n, t); return in; }
void frame(const Input& real, f64 dt) {
    const Input in = loaded && monkey::on() ? monkey::hands(real, dt) : trigger(real);
    if (!loaded && blind()) load.wait();
    static u32 calm; if (!loaded && load.done() && (blind() || (res::ready() && gpu::pipelinesReady() == gpu::pipelinesWanted() && ++calm > 3))) /* three pictures say that everything is there, before the first heavy one */ { loaded = true; plat::status("playing", 1); jobs::laterAtMost(2); if (blind()) LOG("loaded after %.2f s, no picture", clk::now()); else LOG("loaded after %.2f s: %u pipelines, %.0f MB on the chip", clk::now(), gpu::pipelinesWanted(), gpu::bytesUsed() / 1048576.); if (bot::wanted()) { bot::begin(); ui::close(); } else if (auto now = plat::option("start"); now == "game" || now == "play" || monkey::on()) { game::startMission((u32)atoi(plat::option("seed", "1").c_str()), Hard::Hard); ui::close(); if (now == "play") { auto way = plat::option("way", "park"); if (mission::way(way)) mission::loadout().way = way; mission::leaveVan(); } auto at = plat::option("at"); f32 x, z, yaw; if (sscanf(at.c_str(), "%f,%f,%f", &x, &z, &yaw) == 3) player::teleport({x, land::height(x, z), z}, yaw); auto h = plat::option("hour"); if (!h.empty()) W.hour = (f32)atof(h.c_str()); { f32 v[2] = {40, 0}, y; V3 p; if (who("meet", v, 2, p, y)) { f32 a = y + v[1] * PI / 180; V3 q = p + V3{-std::sin(a), 0, -std::cos(a)} * v[0]; q.y = land::height(q.x, q.z); player::teleport(q, a + PI); } } } else { if (!blind() || plat::option("start") == "title") { u32 seed = (u32)atoi(plat::option("seed", "0").c_str()); game::showHill(seed ? seed : (u32)(std::time(nullptr) & 0xffffff) | 1, Hard(std::clamp(ui::settings().hard, 0, 3))); } ui::open(ui::Screen::Title); } }
    if (!loaded) plat::status("loading", res::progress());
    if (loaded) {
        if (!in.focused && game::running() && !bot::wanted() && ui::screen() == ui::Screen::None) ui::open(ui::Screen::Pause);   // back from the console's own menu, or from sleep
        { static f32 both; static bool done; both = (in.pad.buttons & (PadL3 | PadR3)) == (PadL3 | PadR3) ? both + (f32)dt : 0; if (both == 0) done = false; if (both > 1.5f && !done) { done = true; auto& o = render::options(); o.showTimes = !o.showTimes; } } /* both sticks pressed for a second and a half: the times on the screen */ if (game::running()) posed(in); pages(); bool still = photo::step(in, dt); ui::step(still ? Input{} : in, dt); pace.steps(dt * (game::running() ? guns::pace() : 1.f), [&] { if (game::running() && !still && (bot::wanted() || !ui::blocks())) { auto& o = ui::settings(); auto& mine = ui::rest(in); game::readControls(mine, 1.f / 60, 3.f * o.padSpeed, .0022f * o.mouseSpeed, o.invert); if (bot::wanted()) bot::steer(); game::step(mine); if (bot::wanted()) bot::after(); } else if (game::hill() && ui::blocks()) game::hillStep(); });
        { static int ahead = int(60 * atof(plat::option("ahead", "0").c_str())); if (game::running()) for (; ahead > 0; ahead--) game::step({}); }   // --ahead=SECONDS: so much is played at once before the first picture (what machines do takes a while, a picture here a second)
        static const bool shows = plat::option("shows") != ""; /* --nogpu --shows=1: without pictures too, so that the checkers see this half */ if (game::running() && (!blind() || shows)) { f32 part = pace.part(); phys::show(part); farm::show(part); farm::propsShow(part); cars::show(part); mission::show(part); yard::show(part); matter::show(part); robots::show(part); wild::show(part); mind::show(part); guns::show(part); people::show(part); player::show(part); hack::show(part); photo::show(); picturesOf(); } else if (game::hill() && !blind()) { f32 part = pace.part(); farm::show(part); farm::propsShow(part); cars::show(part); matter::show(part); ui::hillCamera(); }
    }
    if (loaded && game::running()) sheet::show(); if (loaded && monkey::on()) monkey::after();
    static f64 played; static const std::string hidden = plat::option("unseen"); bool unseen = false; if (loaded && !hidden.empty()) { played += dt; for (const char* c = hidden.c_str(); *c;) { f32 a, b; if (sscanf(c, "%f-%f", &a, &b) == 2) unseen |= played >= a && played < b; while (*c && *c != ',') c++; if (*c) c++; } }   // --unseen=0-6,7-12: these seconds of a --script are played without drawing them (a picture takes a second here); then pictures of what a pad has done
    unseen |= plat::option("blindly") == "1"; if (unseen) rows::frameDone(); else if (!blind()) render::frame(dt); else rows::frameDone(); /* made models are given back here too */ pictures++;
}
void sound(f32* s, u32 n) { jobs::quickFloats(); snd::mix(s, n); }
void suspend() { if (game::running()) { auto b = game::save(); writeFile(plat::info().write + "suspend.bin", b); } snd::pause(true); lg::flush(); }
void resume() { snd::pause(false); pace = {}; }
void stop() { load.wait(); if (plat::option("times") != "") { for (auto& x : gpu::times()) LOG("%*s%-14s %7.3f ms  worst %7.3f  processor %6.3f  draws %4u  thousand points %6u  runs %3u  stops %3u  changes %3u", int(x.depth * 2), "", x.name, x.avg, x.worst, x.cpu, x.work.draws, x.work.points / 1000, x.work.runs, x.work.stops, x.work.changes); for (auto& c : game::costs()) LOG("step %-14s %7.3f ms  worst %7.3f", c.name, c.ms, c.worst); if (game::running()) LOG("step %-14s %7.3f ms  worst %7.3f", "WHOLE", game::stepMs(), game::worstStepMs()); for (auto& p : gpu::slowestPipelines(8)) LOG("pipeline %s %.1f ms", p.name, p.ms); for (auto& b : gpu::biggest(12)) LOG("%7.1f MB %s", b.bytes / 1048576., b.name); } }
}
