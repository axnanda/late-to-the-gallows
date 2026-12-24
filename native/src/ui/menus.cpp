// Title, pause, options, credits, end.
#if __has_include("../mission/inside.h")   // the evening's whole door
#define LF_EVENING 1
#endif
#include "../render/passes.h"
#include "kit.h"
#include "../photo/photo.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../hack/hack.h"
#include "../land/land.h"
#include "../render/draw.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include <algorithm>
#include <bit>
#include <ctime>
#ifdef LF_EVENING
#include <filesystem>
#endif
namespace ui {
const char* const HARD[4] = {"Fair", "Hard", "Real", "Live Free"};
static int tAt, tPage, pAt, oAt, oTab, eAt; static f32 cScroll, glow[24]; static bool sure;
std::string clockText(f32 h) { h = std::fmod(h + 48, 24.f); char t[16]; snprintf(t, sizeof t, "%02d:%02d", int(h), int(h * 60) % 60); return t; }
static bool fileThere(const char* n) { std::vector<u8> b; return readFile(plat::info().write + n, b) && b.size() > 64; }
#ifndef LF_EVENING
static int saveState = -1; bool anySave() { if (saveState < 0) saveState = fileThere("save.bin") || fileThere("suspend.bin"); return saveState > 0; }
#else
static int saveState = -1; bool anySave() { if (saveState < 0) saveState = !mission::slots().empty() || fileThere("suspend.bin"); return saveState > 0; }
static int newestSlot() { auto& l = mission::slots(); int best = -1; for (int i = 0; i < (int)l.size(); i++) if (best < 0 || l[(size_t)i].when > l[(size_t)best].when) best = i; return best; }
static bool suspendNewer(int slot) { if (slot < 0) return true; std::error_code e, g; auto& w = plat::info().write; auto a = std::filesystem::last_write_time(w + "suspend.bin", e), b = std::filesystem::last_write_time(w + mission::slots()[(size_t)slot].file, g); return !e && (g || a > b); }   // put to sleep by the console after the last save?
#endif
void opened(Screen s) { for (auto& g : glow) g = 0; if (s == Screen::Title) { tPage = 0; tAt = 0; saveState = -1; } if (s == Screen::Pause) { pAt = 0; sure = false; } if (s == Screen::Options) oAt = 0; if (s == Screen::Credits) cScroll = 0; if (s == Screen::End) { eAt = 0; saveState = -1; } }
static void walk(int& at, int n) { int was = at; if (N.up) at = (at + n - 1) % n; if (N.down) at = (at + 1) % n; if (at != was) sound("ui.move", .3f); }
// one line of a menu: grows a rule on its left when it is chosen
static bool row(int i, int& at, V2 p, f32 w, const char* label, f32 size = 44, bool on = true) {
    Rect r{p.x - 26, p.y - 4, w, size * LINE + 8}; if (hot(r) && at != i) { at = i; sound("ui.move", .3f); } bool f = at == i; f32& g = glow[i % 24]; g = ease(g, f ? 1.f : 0.f, 16, N.dt); rect({p.x - 26, p.y + 6, 4, (size * LINE - 8) * g}, BLAZE, 2); text({p.x + 8 * g, p.y}, label, size, a_(INK, on ? mix(.62f, 1, g) : .28f), Font::Bold); if (f && on && (N.ok || (N.click && hot(r)))) { return true; } return false;
}
void hillStill(f32 dark) { Rect f = full(); if (game::hill()) { rect(f, {.02f, .022f, .02f, dark}); return; } rect(f, {.03f, .031f, .03f, 1}); if (u32 p = picture("hill")) { f32 k = std::max(f.w / 1600, f.h / 900) * 1.04f, u = f.w / (1600 * k), v = f.h / (900 * k), d = std::sin(f32(clock_) * .035f) * .5f + .5f; image(f, p, {1 - dark, 1 - dark, 1 - dark, 1}, {(1 - u) * d, (1 - v) * .5f, u, v}); } }
static size_t evenings() {
#ifdef LF_EVENING
    return mission::slots().size();
#else
    return 0;
#endif
}
static bool stillInVan() { return mission::now().phase == mission::Phase::Van; }   // W.inVan is true at the wheel, too: a save made while he drives must not open the board
static void begin_() { Hard h = Hard(std::clamp(set().hard, 0, 3)); if (!game::takeHill(h)) game::startMission((u32)(std::time(nullptr) & 0xffffff) | 1, h); open(Screen::Van); }
static void theHill() { game::showHill((u32)(std::time(nullptr) & 0xffffff) | 1, Hard(std::clamp(set().hard, 0, 3))); open(Screen::Title); }   // an evening that is left is gone; the hill is there again
void hillCamera() { static const V4 at = [] { V4 v{26, -321, 1.5f, 149}; auto o = plat::option("hillcam"); sscanf(o.c_str(), "%f,%f,%f,%f", &v.x, &v.y, &v.z, &v.w); return v; }(); f32 t = f32(clock_) * .035f; draw::Camera c; V3 p{at.x + std::sin(t) * .35f, 0, at.y + std::cos(t * .8f) * .2f}; p.y = land::height(p.x, p.z) + at.z; c.at = {p, yawPitchRoll((at.w + std::sin(t * .6f) * 1.2f) * PI / 180, .02f)}; c.fovY = 42 * PI / 180; draw::camera(c); }
#ifndef LF_EVENING
static void goOn() { std::vector<u8> b; bool ok = (readFile(plat::info().write + "save.bin", b) && game::load(b)) || (readFile(plat::info().write + "suspend.bin", b) && game::load(b)); if (ok) { if (stillInVan()) open(Screen::Van); else close(); } else { open(Screen::Title); note("That evening could not be read."); } }
#else
static void goOn() { int k = newestSlot(); std::vector<u8> b; bool ok = suspendNewer(k) && readFile(plat::info().write + "suspend.bin", b) && game::load(b); if (!ok && k >= 0) ok = mission::loadSlot((u32)k); if (!ok) { /* the newest cannot be read: an older one may */ auto& s = mission::slots(); std::vector<u32> by((u32)s.size()); for (u32 i = 0; i < by.size(); i++) by[i] = i; std::sort(by.begin(), by.end(), [&](u32 a, u32 b_) { return s[a].when > s[b_].when; }); for (u32 i : by) if (!ok && (i32)i != k) ok = mission::loadSlot(i); } if (ok) { if (stillInVan()) open(Screen::Van); else close(); } else { open(Screen::Title); note("That evening could not be read."); } }
static u32 wantSlot; static void goThere() { if (!mission::loadSlot(wantSlot)) { open(Screen::Title); note("That evening could not be read."); } else if (stillInVan()) open(Screen::Van); else close(); }
static std::vector<u32> slotsByAge() { auto& s = mission::slots(); std::vector<u32> o(s.size()); for (u32 i = 0; i < o.size(); i++) o[i] = i; std::sort(o.begin(), o.end(), [&](u32 a, u32 b) { return s[a].when > s[b].when; }); return o; }
#endif
void sTitle() {
    Rect f = full(); hillStill(.06f); fade({f.x, f.y, 1100 - f.x, f.h}, {.025f, .027f, .025f, .86f}, {.025f, .027f, .025f, 0}, false); f32 in = smooth(0, .8f, since()); text({92, 150}, "LIVE FREE", 148, a_(INK, in), Font::Title); text({100, 336}, "Coos County, New Hampshire. October 2031.", 30, a_(DIM, in));
    if (tPage == 0) {
        bool sv = anySave(); const char* l[6]; int id[6], n = 0; if (sv) l[n] = "Go on", id[n++] = 0;        l[n] = "New evening", id[n++] = 1; if (evenings() > 1) l[n] = "Go back further", id[n++] = 5; l[n] = "Options", id[n++] = 2; l[n] = "Credits", id[n++] = 3; if (!plat::info().console) l[n] = "Quit", id[n++] = 4; tAt = std::min(tAt, n - 1); walk(tAt, n); f32 y = 520; for (int i = 0; i < n; i++, y += 72) if (row(i, tAt, {104, y}, 560, l[i], 48)) { sound("ui.ok"); if (id[i] == 0) later(goOn, "Going back up the hill"); if (id[i] == 1) { tPage = 1; tAt = set().hard; } if (id[i] == 2) openFrom(Screen::Options); if (id[i] == 3) openFrom(Screen::Credits); if (id[i] == 4) plat::quit(); if (id[i] == 5) { tPage = 2; tAt = 0; } break; } hints({{Btn::A, "Choose"}});
#ifdef LF_EVENING
    } else if (tPage == 2) { // the three evenings that are kept, the newest first
        auto o = slotsByAge(); auto& s = mission::slots(); int n = (int)o.size(); text({100, 452}, "Back to when?", 34, DIM); if (n) walk(tAt, n); f32 y = 520; for (int i = 0; i < n; i++, y += 72) { auto& q = s[o[(size_t)i]]; int legs = std::popcount(q.legs & 31u); static const char* num[] = {"nothing broken yet", "one leg broken", "two legs broken", "three legs broken", "four legs broken", "five legs broken"}; std::string t = clockText(q.hour) + ",  " + (q.night > 1 ? "night " + std::to_string(q.night) + ",  " : "") + num[legs]; int k = tAt == i ? 14 + i : -1; if (row(14 + i, k, {104, y}, 820, t.c_str(), 42)) { sound("ui.ok"); wantSlot = o[(size_t)i]; later(goThere, "Going back up the hill"); } if (k >= 0) tAt = i; }
        if (N.back) { sound("ui.back"); tPage = 0; tAt = 0; } hints({{Btn::A, "Go there"}, {Btn::B, "Back"}});
#endif
    } else {
        static const char* say[4] = {"Right for a first evening. More time to answer, softer blows, slower eyes.", "The evening as it was meant.", "They call faster and shoot better. The screen only shows who, not why.", "Nothing on the screen. One save, when you stop."}; text({100, 452}, "How hard?", 34, DIM); walk(tAt, 4); f32 y = 520; bool go = false; for (int i = 0; i < 4; i++, y += 72) { int k = tAt == i ? 8 + i : -1; if (row(8 + i, k, {104, y}, 560, HARD[i], 48)) go = true; if (k >= 0) tAt = i; } y += 14; text({104, y}, say[tAt], 30, INK, Font::Body, Align::Left, 760);
        if (go) { sound("ui.ok"); set().hard = tAt; keep(); later(begin_, "Up the hill"); } if (N.back) { sound("ui.back"); tPage = 0; tAt = anySave() ? 1 : 0; } hints({{Btn::A, "Begin"}, {Btn::B, "Back"}});
    }
}
static void toTitle() { later(theHill, ""); }
#ifndef LF_EVENING
static void lastSave() { goOn(); }
#else
static void lastSave() { mission::restart(false); if (stillInVan()) open(Screen::Van); else close(); }
#endif
void sPause() {
    Rect f = full(); f32 in = smooth(0, .16f, since()); rect(f, {.02f, .022f, .02f, .42f * in}); fade({f.x, f.y, 1000 - f.x, f.h}, {.025f, .027f, .025f, .90f * in}, {.025f, .027f, .025f, 0}, false); auto& m = mission::now(); text({96, 150}, "Paused", 84, INK, Font::Title); std::string l = clockText(W.hour) + (m.aim.empty() ? "" : ".  " + m.aim); text({100, 264}, l.c_str(), 30, DIM, Font::Body, Align::Left, 820);
#ifndef LF_EVENING
    bool sv = anySave(); if (!sure) { static const char* n[] = {"Go on", "Options", "Map", "Photo", "Back to the last save", "Leave this evening"}; walk(pAt, 6); if (!sv && pAt == 4) pAt = N.up ? 3 : 5; f32 y = 400; for (int i = 0; i < 6; i++, y += 72) if (row(i, pAt, {104, y}, 640, n[i], 46, i != 4 || sv)) { sound("ui.ok"); if (i == 0) goBack(); if (i == 1) openFrom(Screen::Options); if (i == 2) openFrom(Screen::Map); if (i == 3) { close(); photo::open(); } if (i == 4 && sv) later(lastSave, "Going back"); if (i == 5) { sure = true; pAt = 1; } break; } if (N.back || N.menu) goBack(); hints({{Btn::A, "Choose"}, {Btn::B, "Go on"}}); }
#else
    bool sv = mission::canGoBack() || newestSlot() >= 0; if (!sure) { static const char* n[] = {"Go on", "Options", "Map", "Photo", "Back to the last quiet moment", "Leave this evening"}; walk(pAt, 6); if (!sv && pAt == 4) pAt = N.up ? 3 : 5; f32 y = 400; for (int i = 0; i < 6; i++, y += 72) if (row(i, pAt, {104, y}, 640, n[i], 46, i != 4 || sv)) { sound("ui.ok"); if (i == 0) goBack(); if (i == 1) openFrom(Screen::Options); if (i == 2) openFrom(Screen::Map); if (i == 3) { close(); photo::open(); } if (i == 4 && sv) later(lastSave, "Going back"); if (i == 5) { sure = true; pAt = 1; } break; } if (N.back || N.menu) goBack(); hints({{Btn::A, "Choose"}, {Btn::B, "Go on"}}); }
#endif
    else { text({100, 420}, "Leave this evening? What happened since the last save is lost.", 34, INK, Font::Body, Align::Left, 700); walk(pAt, 2); pAt = std::min(pAt, 1); const char* n[] = {"Leave", "Stay"}; for (int i = 0; i < 2; i++) { int k = pAt == i ? 10 + i : -1; if (row(10 + i, k, {104, 560 + i * 72.f}, 640, n[i], 46)) { if (i == 0) { sound("ui.ok"); toTitle(); } else { sure = false; pAt = 5; } break; } } if (N.back) { sound("ui.back"); sure = false; pAt = 5; } hints({{Btn::A, "Choose"}, {Btn::B, "Stay"}}); }
}
// ---- options: five pages, left and right change the line that is chosen
static bool slider(f32& v, f32 lo, f32 hi, f32 stepBy, bool f, f32 x, f32 y, f32 w) { f32 was = v; if (f && N.left) v = std::max(lo, v - stepBy); if (f && N.right) v = std::min(hi, v + stepBy); v = std::round(v / stepBy) * stepBy; f32 k = clampf((v - lo) / (hi - lo)); rect({x, y + 21, w, 4}, a_(INK, .22f), 2); rect({x, y + 21, w * k, 4}, f ? BLAZE : a_(INK, .7f), 2); rect({x + w * k - 5, y + 10, 10, 26}, f ? INK : a_(INK, .7f), 3); return v != was; }
static bool pick(i32& v, std::initializer_list<const char*> names, bool f, f32 x, f32 y) { i32 was = v, n = (i32)names.size(); if (f && N.left) v = (v + n - 1) % n; if (f && (N.right || N.ok)) v = (v + 1) % n; auto* p = names.begin(); for (i32 i = 0; i < n; i++) { bool on = i == v; f32 w = measure(p[i], 30, Font::Bold).x; text({x, y}, p[i], 30, a_(INK, on ? 1.f : .36f), Font::Bold); if (on) rect({x, y + 40, w, 3}, f ? BLAZE : a_(INK, .5f), 1); x += w + 38; } return v != was; }
static bool flip(bool& v, bool f, f32 x, f32 y) { i32 k = v; if (pick(k, {"Off", "On"}, f, x, y)) { v = k != 0; return true; } return false; }
static const char* const KEYS[][3] = {{"Walk, lean at an edge while aiming", "Left stick", "W A S D, Q G"}, {"Look", "Right stick", "Mouse"}, {"Aim; hands empty: look closer", "LT", "M, right mouse"}, {"Fire; hands empty: push", "RT", "J, left mouse"}, {"Next thing in the left hand", "LB", "Tab"}, {"Use it; hold to see the throw", "RB", "F"}, {"Everything electric off or on", "LB and RB", "X"}, {"Work with your hands; reload", "X", "E, R"}, {"Last two weapons; hold: all you carry", "Y", "H"}, {"Jump, climb", "A", "Space"}, {"Crouch; hold to lie down", "B", "C"}, {"Run; aiming: hold your breath", "Left stick in", "Shift"}, {"Strike; aiming: other shoulder", "Right stick in", "Ctrl"}, {"Ask", "D-pad up", "T"}, {"Eyes or from behind; hold to tend yourself", "D-pad down", "V"}, {"Next load, next sight", "D-pad left, right", "L, K"}, {"Map; hold: notebook or phone", "View", "N"}, {"Pause", "Menu", "P, Esc"}};
void sOptions() {
    Rect f = full(); if (!game::running()) hillStill(.45f); rect(f, {.03f, .032f, .03f, game::running() ? .90f : .72f}); static const char* tabs[] = {"Picture", "View", "Hands", "Sound", "Controls"}; int was = oTab; if (N.lb) oTab = (oTab + 4) % 5; if (N.rb) oTab = (oTab + 1) % 5; f32 x = 96; text({92, 84}, "Options", 64, INK, Font::Title); x = 440; sign({x, 106}, Btn::LB, 25, .8f); x += 78; for (int i = 0; i < 5; i++) { f32 w = measure(tabs[i], 34, Font::Bold).x; Rect r{x - 10, 96, w + 20, 56}; if (hot(r) && N.click) oTab = i; text({x, 100}, tabs[i], 34, a_(INK, i == oTab ? 1.f : .45f), Font::Bold); if (i == oTab) rect({x, 150, w, 3}, BLAZE, 1); x += w + 48; } sign({x - 4, 106}, Btn::RB, 25, .8f); if (oTab != was) { oAt = 0; sound("ui.page", .3f); }
    auto& s = set(); int n = 0, i = 0; f32 y = 226; bool ch = false; const char* say = ""; f32 vx = 760; auto line_ = [&](const char* name, const char* what) { bool fo = oAt == i; Rect r{96, y - 8, 1728, 62}; if (hot(r) && oAt != i) { oAt = i; fo = true; } if (fo) { rect(r, a_(INK, .07f), 6); rect({96, y - 8, 4, 62}, BLAZE); say = what; } text({124, y + 2}, name, 30, a_(INK, fo ? 1.f : .72f)); i++; return fo; }; static const int counts[] = {6, 6, 5, 3, 1}; n = counts[oTab]; if (oTab < 4) walk(oAt, n);
    auto num = [&](const char* fmt, f32 v) { char t[32]; snprintf(t, sizeof t, fmt, v); text({vx + 660, y + 2}, t, 30, INK, Font::Mono); };
    if (oTab == 0) {
        bool fo = line_("Graphics", "Ultra: the finest picture and the longest view. If it ever moves unevenly, take Full, Balanced or Smooth."); ch |= pick(s.graphics, {"Smooth", "Balanced", "Full", "Ultra"}, fo, vx, y); y += 74; fo = line_("Ray tracing", render::raysAre()); { bool on = s.rays != 0; if (flip(on, fo, vx, y)) { s.rays = on; ch = true; } } y += 74; fo = line_("Keep it smooth", "When a picture takes too long, the next ones are drawn with fewer points for a moment. Text stays sharp."); ch |= flip(s.autoScale, fo, vx, y); y += 74; fo = line_("Colours", "Changes the few colours that carry a meaning."); ch |= pick(s.colour, {"Usual", "Red-green", "Blue-yellow"}, fo, vx, y); y += 74; fo = line_("Edge of the television", "Moves words away from the edge if your television cuts it off."); ch |= slider(s.hudSafe, 0, 1, .1f, fo, vx, y, 620); num("%.1f", s.hudSafe); y += 74; fo = line_("Show the times", "A small table for the people who build this."); ch |= flip(s.times, fo, vx, y);
    } else if (oTab == 1) {
        bool fo = line_("Field of view", "How much you see from left to right, in degrees. Wide sees more and makes far things smaller."); ch |= slider(s.fov, 70, 110, 1, fo, vx, y, 620); num("%.0f", s.fov); y += 74; fo = line_("Shake", "How much steps, shots and blasts move the picture."); ch |= slider(s.shake, 0, 1, .1f, fo, vx, y, 620); num("%.1f", s.shake); y += 74; fo = line_("Body camera", "The picture of a small camera on your chest: wide, bent, shaken."); ch |= flip(s.bodycam, fo, vx, y); y += 74; fo = line_("Tell me why I was seen", "One line under the arc: by what, and how far."); ch |= flip(s.why, fo, vx, y); y += 74; fo = line_("Size of words", "For a television far away."); ch |= slider(s.textSize, .9f, 1.4f, .1f, fo, vx, y, 620); num("%.1f", s.textSize); y += 74; fo = line_("Show me the buttons", "One line at the moment it helps, until you have done it once. Off and on again starts from the beginning."); if (flip(s.hints, fo, vx, y)) { ch = true; if (s.hints) s.taught = 0; }
    } else if (oTab == 2) {
        bool fo = line_("Stick speed", "How fast you turn with the right stick."); ch |= slider(s.padSpeed, .3f, 2, .05f, fo, vx, y, 620); num("%.2f", s.padSpeed); y += 74; fo = line_("Mouse speed", ""); ch |= slider(s.mouseSpeed, .3f, 2, .05f, fo, vx, y, 620); num("%.2f", s.mouseSpeed); y += 74; fo = line_("Up and down swapped", "Stick up looks down."); ch |= flip(s.invert, fo, vx, y); y += 74; fo = line_("Steady hand", "The stick turns slower while your sight is on somebody, and goes a little way with him while you steer."); ch |= flip(s.assist, fo, vx, y); y += 74; fo = line_("How hard", "Counts at once, in the middle of an evening too. Fair: more time to answer, softer blows, slower eyes."); if (game::running()) s.hard = (i32)W.hard; if (pick(s.hard, {HARD[0], HARD[1], HARD[2], HARD[3]}, fo, vx, y)) { ch = true; if (game::running()) W.hard = Hard(std::clamp(s.hard, 0, 3)); }
    } else if (oTab == 3) {
        bool fo = line_("Loudness", "A press of A plays a sound."); if (fo && N.ok) sound("ui.test", 1); ch |= slider(s.volume, 0, 1, .05f, fo, vx, y, 620); num("%.2f", s.volume); y += 74; fo = line_("Music", "Only at the title, the first look at the farm, and the end."); ch |= slider(s.music, 0, 1, .05f, fo, vx, y, 620); num("%.2f", s.music); y += 74; fo = line_("Subtitles", "Every voice, with who and from where."); ch |= flip(s.subtitles, fo, vx, y);
    } else { f32 yy = 210; for (auto& k : KEYS) { text({124, yy}, k[0], 26, a_(INK, .8f)); text({900, yy}, k[1], 26, INK, Font::Bold); text({1280, yy}, k[2], 26, a_(INK, .8f), Font::Bold); yy += 41; rect({124, yy - 5, 1500, 1}, HAIR); } }
    if (ch) { sound("ui.move", .3f); keep(); } text({124, 880}, say, 28, DIM, Font::Body, Align::Left, 1300); if (N.back || N.menu) goBack(); if (oTab < 4) hints({{Btn::DPad, "Change"}, {Btn::RB, "Next page"}, {Btn::B, "Back"}}); else hints({{Btn::RB, "Next page"}, {Btn::B, "Back"}});
}
static std::vector<std::string> thanks; static std::vector<f32> tall; void creditsRead() { if (!thanks.empty()) return; std::string all; for (const char* n : {"ui/credits.txt", "ui/licences.txt"}) if (auto t = pack::find(n)) all += std::string(t.text()) + "\n"; if (all.empty()) all = "# LIVE FREE\n\nThe list of thanks is missing from this copy."; size_t a = 0; while (a <= all.size()) { size_t b = all.find('\n', a); if (b == all.npos) b = all.size(); thanks.push_back(all.substr(a, b - a)); if (!thanks.back().empty() && thanks.back().back() == '\r') thanks.back().pop_back(); a = b + 1; } }
void sCredits() { // names first, then the licences whole; it rolls by itself, the stick rolls it faster
    Rect f = full(); if (!game::running()) hillStill(.5f); rect(f, {.03f, .032f, .03f, .84f}); creditsRead(); auto look = [](const std::string& l) { bool head = !l.empty() && l[0] == '#'; const char* s = l.c_str() + (head ? 1 : 0); while (*s == ' ') s++; return std::pair{s, head}; }; if (tall.size() != thanks.size()) { tall.clear(); for (auto& l : thanks) { auto [s, head] = look(l); tall.push_back(l.empty() ? 24 : measure(s, head ? 40.f : 28.f, head ? Font::Bold : Font::Body, 1200).y + (head ? 8 : 0)); } } f32 total = 0; for (f32 h : tall) total += h;
    cScroll += ((since() > 2 ? 42 : 0) - (N.l.y + N.r.y) * 1400) * N.dt - N.wheel * 90; if (N.down) cScroll += 320; if (N.up) cScroll -= 320; cScroll = clampf(cScroll, 0, std::max(0.f, total - 700)); f32 y = 200 - cScroll; clip({f.x, 90, f.w, 860}); for (size_t i = 0; i < thanks.size(); i++) { if (y > 960) break; if (y + tall[i] > 80 && !thanks[i].empty()) { auto [s, head] = look(thanks[i]); text({360, y}, s, head ? 40.f : 28.f, head ? INK : a_(INK, .8f), head ? Font::Bold : Font::Body, Align::Left, 1200); } y += tall[i]; } noClip(); if (N.back || N.ok) goBack(); hints({{Btn::DPad, "Move"}, {Btn::B, "Back"}});
}
#ifndef LF_EVENING
static void again() { mission::restart(false); W.over = false; open(Screen::Van); } static void nextNight() { mission::restart(true); W.over = false; open(Screen::Van); }
void sEnd() {
    Rect f = full(); rect(f, {.03f, .032f, .03f, .90f * smooth(0, .8f, since())}); auto& m = mission::now(); bool won = m.phase == mission::Phase::Won; bool mast = m.legs & mission::Mast, drive = m.hasDrive || (m.legs & mission::Drive); const char* head = won ? (mast && drive ? "Mast silent, drive out" : mast ? "The mast is silent" : "The drive is out") : player::me().dead ? "You did not come back" : "They have you";
    text({96, 110}, head, 78, INK, Font::Title); std::string l = clockText(W.hour) + ".  " + HARD[(int)W.hard] + (m.night > 1 ? ".  Night " + std::to_string(m.night) : ""); text({100, 214}, l.c_str(), 30, DIM);
    drawMap({1090, 130, 734, 734}, {-60, 60}, 1200, false, false); static const std::pair<u32, const char*> legs[] = {{mission::Power, "Power"}, {mission::Line, "Outside line"}, {mission::Wings, "Wings"}, {mission::Chairs, "Chairs"}, {mission::Nerve, "Nerve"}, {mission::Mast, "Mast"}, {mission::Drive, "Drive"}}; f32 y = 310; for (auto& p : legs) { bool d = m.legs & p.first || (p.first == mission::Drive && drive); text({124, y}, p.second, 32, a_(INK, d ? 1.f : .42f), d ? Font::Bold : Font::Body); if (d) { line({460, y + 20}, {470, y + 30}, 3, GOOD); line({470, y + 30}, {488, y + 8}, 3, GOOD); } y += 46; }
    y += 20; char t[96]; snprintf(t, sizeof t, "Lies told: %u.  Time: %d minutes.", hack::lies(), int(W.time / 60)); text({124, y}, t, 30, DIM); y = 780; const char* n[3]; int id[3], c = 0; if (won) { n[c] = "Another evening", id[c++] = 0; } else { n[c] = "Next night", id[c++] = 1; n[c] = "Try this evening again", id[c++] = 0; } n[c] = "Title", id[c++] = 2; walk(eAt, c); for (int i = 0; i < c; i++) if (row(i, eAt, {124, y + i * 62.f}, 640, n[i], 40)) { sound("ui.ok"); if (id[i] == 0) later(again, "Up the hill"); if (id[i] == 1) later(nextNight, "The next night"); if (id[i] == 2) toTitle(); break; } hints({{Btn::A, "Choose"}});
#else
static void again() { mission::restart(false); W.over = false; if (stillInVan()) open(Screen::Van); else close(); } static void nextNight() { mission::restart(true); W.over = false; open(Screen::Van); } static void anew() { game::startMission(W.seed + 1, W.hard); open(Screen::Van); }
void sEnd() { // what happened, drawn: where you went, where you were seen and why, each lie. Then what now
    Rect f = full(); rect(f, {.03f, .032f, .03f, .93f * smooth(0, .8f, since())}); auto& m = mission::now(); auto& c = mission::card(); bool won = m.phase == mission::Phase::Won; bool mast = m.legs & mission::Mast, drive = m.hasDrive || (m.legs & mission::Drive); std::string head = !c.head.empty() ? c.head : won ? (mast && drive ? "Mast silent, drive out" : mast ? "The mast is silent" : "The drive is out") : player::me().dead ? "You did not come back" : "They have you";
    text({96, 84}, head.c_str(), 74, INK, Font::Title); std::string l = clockText(W.hour) + ".  " + HARD[(int)W.hard] + (m.night > 1 ? ".  Night " + std::to_string(m.night) : "") + (c.line.empty() ? "" : ".  " + c.line); text({100, 186}, l.c_str(), 29, DIM, Font::Body, Align::Left, 900);
    drawMap({1184, 84, 640, 640}, {-60, 60}, 1250, false, false); waysCard(1150, 744); f32 y = 290; u32 n0 = 0; for (auto& d : c.did) { if (n0++ >= 7) break; rect({100, y + 17, 7, 7}, BLAZE, 3.5f); y += text({126, y}, d.c_str(), 29, INK, Font::Body, Align::Left, 940) + 6; }
    if (c.did.empty()) { static const std::pair<u32, const char*> legs[] = {{mission::Power, "Power"}, {mission::Line, "Outside line"}, {mission::Wings, "Wings"}, {mission::Chairs, "Chairs"}, {mission::Nerve, "Nerve"}, {mission::Mast, "Mast"}, {mission::Drive, "Drive"}}; for (auto& p : legs) { bool d = m.legs & p.first || (p.first == mission::Drive && drive); text({126, y}, p.second, 30, a_(INK, d ? 1.f : .42f), d ? Font::Bold : Font::Body); if (d) { line({420, y + 20}, {430, y + 30}, 3, GOOD); line({430, y + 30}, {448, y + 8}, 3, GOOD); } y += 44; } }
    char t[8][24]; const char* what[] = {"minutes", "times seen", "taken down", "killed", "lies found out", "shots"}; u32 v[] = {(u32)(c.minutes > 0 ? c.minutes : f32(W.time / 60)), c.seen, c.down, c.killed, std::max(c.lies, hack::lies()), c.shots}; f32 x = 100; for (int i = 0; i < 6; i++) { snprintf(t[i], sizeof t[i], "%u", v[i]); text({x, 640}, t[i], 46, INK, Font::Mono); text({x, 700}, what[i], 25, DIM); x += 172; }
    const char* n[4]; int id[4], k = 0; if (won) n[k] = "Another evening", id[k++] = 3; else { if (mission::canGoBack()) n[k] = "Back to the last quiet moment", id[k++] = 0; n[k] = "Next night", id[k++] = 1; } n[k] = "Title", id[k++] = 2; walk(eAt, k); eAt = std::min(eAt, k - 1); y = 790; for (int i = 0; i < k; i++) if (row(i, eAt, {126, y + i * 66.f}, 760, n[i], 42)) { sound("ui.ok"); if (id[i] == 0) later(again, "Going back"); if (id[i] == 1) later(nextNight, "The next night"); if (id[i] == 2) toTitle(); if (id[i] == 3) later(anew, "Up the hill"); break; } hints({{Btn::A, "Choose"}});
    // the numbers on the map, in words
    auto& st = mission::story(); y = 782; int no = 0, shown = 0; for (auto& q : st) { if (q.what == mission::Mark::Path) continue; no++; if (q.text.empty() || shown >= 5) continue; bool red = q.what == mission::Mark::Seen || q.what == mission::Mark::Hurt || q.what == mission::Mark::Held; if (!red && st.size() > 40) continue; shown++; std::string w = std::to_string(no) + "  " + clockText(q.hour) + "  " + q.text.c_str(); V2 z = measure(w.c_str(), 26); clip({1150, y, 674, 34}); text({1150, y}, w.c_str(), 26, red ? BLAZE : a_(INK, .85f)); noClip(); (void)z; y += 36; }
#endif
}
}
