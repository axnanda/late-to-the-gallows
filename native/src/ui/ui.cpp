// Which screen is up, what was pressed, settings, notes, loading. The screens themselves: menus.cpp, van.cpp, map.cpp, hud.cpp, ask.cpp.
#include "../photo/photo.h"
#if __has_include("../player/parts.h")   // the player's whole door
#define LF_BODY 1
#endif
#include "ui.h"
#include "kit.h"
#include "../guns/guns.h"
#include "../core/clock.h"
#include "../core/log.h"
#include "../hack/hack.h"
#include "../mission/mission.h"
#include "../player/player.h"
#include "../render/passes.h"
#include "../render/res.h"
#include "../snd/snd.h"
#include <array>
namespace ui {
Nav N; bool padSigns = true; f64 clock_ = 0; static Screen now = Screen::None, drawn = Screen::None; static std::vector<Screen> under; static f64 openedAt; static Settings S; static bool haveSettings, started; static Input left_; static std::vector<void (*)()> own; static f64 keepAt;
struct Repeat { f32 t = 0; bool down = false; bool go(bool d, f32 dt) { if (!d) { down = false; return false; } if (!down) { down = true; t = .38f; return true; } t -= dt; if (t <= 0) { t = .105f; return true; } return false; } }; static Repeat rep[4]; static u32 was; static std::bitset<256> wasKey; static bool swallow /* after a screen changed: buttons held then do nothing until let go */; static f32 menuHeld, viewHeld;
static void (*job)(); static const char* jobText; static int jobWait;
struct Note { std::string s; f64 until, from; }; static Note notes[3]; static u32 noteCount;
Settings& set() { return S; } const Settings& settings() { return S; } f32 since() { return f32(clock_ - openedAt); }
struct Kept { u32 magic, size; Settings s; }; constexpr u32 MAGIC = 0x3253464c;
#ifndef LF_BODY
static void apply() { auto& o = render::options(); static const f32 sc[] = {.5f, .667f, .75f, .834f}; i32 g = std::clamp(S.graphics, 0, 3); o.scale = sc[g]; o.shadows = o.forest = o.fog = o.post = g; o.reach = g > 2 ? 1.25f : 1; o.rays = S.rays; o.autoScale = S.autoScale; o.showTimes = S.times || plat::option("showtimes") != ""; snd::volume(S.volume, S.music); }
#else
static void apply() { auto& o = render::options(); static const f32 sc[] = {.5f, .667f, .75f, .834f}; i32 g = std::clamp(S.graphics, 0, 3); o.scale = sc[g]; o.shadows = o.forest = o.fog = o.post = g; o.reach = g > 2 ? 1.25f : 1; o.rays = S.rays; o.autoScale = S.autoScale; o.showTimes = S.times || plat::option("showtimes") != ""; snd::volume(S.volume, S.music); auto& p = player::options(); p.fov = S.bodycam ? 108 : S.fov; p.shake = S.shake; p.bodyCam = S.bodycam; p.invert = S.invert; p.padSpeed = 3.f * S.padSpeed; p.mouseSpeed = .0022f * S.mouseSpeed; }
#endif
static void readSettings() { // new settings are added at the end of the struct: a file of an older build is its beginning and still counts
    haveSettings = true; std::vector<u8> b; u32 h[2]; if (readFile(plat::info().write + "settings.bin", b) && b.size() >= sizeof h) { memcpy(h, b.data(), sizeof h); if (h[0] == MAGIC && h[1] >= 64 && h[1] <= sizeof(Settings) && b.size() == sizeof h + h[1]) memcpy((void*)&S, b.data() + sizeof h, h[1]); }
    if (S.made < 1) { S.made = 1; if (S.graphics == 2 && plat::info().console) S.graphics = 3; }   // Ultra came later than Full: whoever had the best there was gets the best there is, once
    if (auto o = plat::option("graphics"); !o.empty()) S.graphics = std::clamp(atoi(o.c_str()), 0, 3); if (auto o = plat::option("rays"); !o.empty()) S.rays = o != "0";   // for pictures: --graphics=3 --rays=1
    apply();
}
void keep() { apply(); keepAt = clk::now() + .6; }                      // written a moment later, once, so a held stick does not write a hundred files
Screen screen() { return now; }
static void change(Screen s) { if (s == now) return; now = s; openedAt = clock_; swallow = true; for (auto& r : rep) r = {0, true}; opened(s); }
void open(Screen s) { under.clear(); change(s); } void openFrom(Screen s) { under.push_back(now); change(s); } void close() { under.clear(); change(Screen::None); }
void goBack() { Screen s = Screen::None; if (!under.empty()) { s = under.back(); under.pop_back(); } sound("ui.back"); change(s); }
bool blocks() { switch (now) { case Screen::Title: case Screen::Loading: case Screen::Pause: case Screen::Options: case Screen::Ask: case Screen::Credits: case Screen::End: return true; default: return job != nullptr; } }
void later(void (*f)(), const char* what) { job = f; jobText = what; jobWait = 2; }
void onDraw(void (*f)()) { if (std::find(own.begin(), own.end(), f) == own.end()) own.push_back(f); }
void note(const char* t, f32 seconds) { for (u32 i = 0; i < noteCount; i++) if (notes[i].s == t) { notes[i].until = clock_ + seconds; return; } if (noteCount == 3) { std::rotate(notes, notes + 1, notes + 3); noteCount--; } notes[noteCount++] = {t, clock_ + seconds, clock_}; LOG("note: %s", t); }
const Input& rest(const Input& in) { // what the game may still have
    if (now == Screen::None && !swallow && !job) return in; left_ = {}; left_.pad.on = in.pad.on; left_.focused = in.focused; left_.padLast = in.padLast;
    if (now == Screen::None && swallow) { left_.pad.l = in.pad.l; left_.pad.r = in.pad.r; left_.mouse = in.mouse; for (u8 k : {'W', 'A', 'S', 'D'}) left_.keys[k] = in.keys[k]; }   // back in play: eyes and feet at once, buttons when they were let go
    else if (now == Screen::Map || now == Screen::Phone || now == Screen::Notebook) { left_.pad.l = in.pad.l; for (u8 k : {'W', 'A', 'S', 'D'}) left_.keys[k] = in.keys[k]; }
    return left_;
}
static void readNav(const Input& in, f32 dt) {
    N = {}; N.dt = dt; const Pad& p = in.pad; auto& k = in.keys; bool typing = now == Screen::Ask; u32 b = p.on ? p.buttons : 0; auto dead = [](V2 s) { f32 l = len(s); return l < .2f ? V2{} : s * ((l - .2f) / (.8f * l)); }; N.l = p.on ? dead(p.l) : V2{}; N.r = p.on ? dead(p.r) : V2{}; N.lt = p.on ? p.lt : 0; N.rt = p.on ? p.rt : 0; N.wheel = in.wheel; N.typed = in.typed;
    if (swallow) { bool any = b || p.lt > .3f || p.rt > .3f || k[KeyEnter] || k[KeyEsc] || k[KeyMouseL] || k[KeyMouseR]; if (!any) swallow = false; was = b; wasKey = k; if (any) { menuHeld = viewHeld = 0; return; } }
    auto hit = [&](u32 m) { return (b & m) && !(was & m); }; auto key = [&](u8 c) { return k[c] && !wasKey[c]; }; auto let = [&](u8 c) { return !typing && key(c); }; bool walk = now == Screen::Map || now == Screen::Phone || now == Screen::Notebook; V2 st = walk ? V2{} : p.on ? p.l : V2{};
    N.up = rep[0].go((b & PadUp) || st.y > .55f || k[KeyUp], dt); N.down = rep[1].go((b & PadDown) || st.y < -.55f || k[KeyDown], dt); N.left = rep[2].go((b & PadLeft) || st.x < -.6f || k[KeyLeft], dt); N.right = rep[3].go((b & PadRight) || st.x > .6f || k[KeyRight], dt);
    N.ok = hit(PadA) || key(KeyEnter) || (now != Screen::None && let(KeySpace)); N.back = hit(PadB) || key(KeyEsc); N.x = hit(PadX) || let('E'); N.xHeld = (b & PadX) || (!typing && k['E']); N.y = hit(PadY) || let('H'); N.lb = hit(PadLB) || let('Q') || (key(KeyTab) && k[KeyShift]); N.rb = hit(PadRB) || let('F') || (key(KeyTab) && !k[KeyShift]); N.menu = hit(PadMenu) || let('P'); N.view = hit(PadView) || let('N'); N.erase = key(KeyBack);
    static V2 lastPointer; static f64 pointerAt = -100; if (len(in.pointer - lastPointer) > .0005f && in.keys.any() + (in.mouse.x != 0 || in.mouse.y != 0)) pointerAt = clock_; if (in.mouse.x != 0 || in.mouse.y != 0) pointerAt = clock_; lastPointer = in.pointer; Rect f = full(); N.pointer = {f.x + in.pointer.x * f.w, f.y + in.pointer.y * f.h}; N.pointerMoved = !in.padLast && clock_ - pointerAt < 5; N.click = key(KeyMouseL); if (key(KeyMouseR) && now != Screen::None) N.back = true;
    was = b; wasKey = k; if (now == Screen::None && (b & PadView || k['N'])) viewHeld += dt; else if (now != Screen::None) viewHeld = -1;
}
static void inPlay(const Input& in) { // the few buttons that open something. Walking on: map, notebook and phone; standing still: pause and ask
    bool esc = in.keys[KeyEsc] && N.back; if (W.over || mission::now().phase == mission::Phase::Won || mission::now().phase == mission::Phase::Lost) { static f64 at; static bool seen; if (!seen) { seen = true; at = clock_; } if (clock_ - at > 3) { seen = false; open(Screen::End); } return; }
    if (N.menu || esc) { sound("ui.ok"); openFrom(Screen::Pause); return; } bool viewDown = in.pad.on && (in.pad.buttons & PadView); viewDown = viewDown || in.keys['N']; if (viewHeld > .45f) { viewHeld = -1; sound("ui.page"); openFrom(set().view ? Screen::Phone : Screen::Notebook); return; } if (!viewDown) { if (viewHeld > 0) { sound("ui.page"); openFrom(Screen::Map); viewHeld = 0; return; } viewHeld = 0; }
    if ((N.up && (in.pad.buttons & PadUp)) || (in.keys['T'] && !N.typed.empty()) || (in.keys['T'] && rep[0].down == false && N.dt > 0 && since() > .3f)) { sound("ui.page"); openFrom(Screen::Ask); }
}
static void drawNotes() { if (now == Screen::None && guns::wheel().open) { for (u32 i = 0; i < noteCount; i++) notes[i].until += N.dt; return; } f32 y = hack::deck().hand ? H_ - 436 : H_ - 156 /* above the Deck; above the line about the body */; f32 wide = 0; for (u32 i = 0; i < noteCount; i++) wide = std::max(wide, measure(notes[i].s.c_str(), 28, Font::Body, 760).x); static f32 up; f32 clear = y; if (now == Screen::None) for (V2 q : {spoken, taught}) if (96 + wide + 16 > q.x) clear = std::min(clear, q.y - 8); taught = {W_, H_}; up = ease(up, y - clear, 16, N.dt); y -= up; /* and above who speaks and what is taught */ const bool sights = now == Screen::None && player::me().aiming > .6f; /* over the sights nobody reads: what has stood long enough to be read goes */ for (int i = (int)noteCount - 1; i >= 0; i--) { auto& n = notes[i]; if (sights && clock_ - n.from > 4.5) n.until = std::min(n.until, clock_ + .5); f32 a = clampf(f32(n.until - clock_) * 2) * clampf(f32(clock_ - n.from) * 5); if (clock_ > n.until) { for (u32 j = (u32)i; j + 1 < noteCount; j++) notes[j] = notes[j + 1]; noteCount--; continue; } V2 m = measure(n.s.c_str(), 28, Font::Body, 760); y -= m.y + 8; f32 x = now == Screen::Title ? W_ - 96 - m.x : 96.f; /* the title has its words on the left */ shadow({x, y, m.x, m.y}, {0, 0, 0, .72f * a}, 22); text({x, y}, n.s.c_str(), 28, a_(INK, a), Font::Body, Align::Left, 760); } }
// --press=Down,A,RB,.,*View  presses pad buttons one after another once the game is loaded, one every --pace pictures (. waits, * holds): pictures of every screen from one run, with --every
static void pressed(Input& in) {
    static std::vector<std::string> l; static bool read; static u32 i, k, pace; if (!read) { read = true; pace = (u32)std::max(3, atoi(plat::option("pace", "10").c_str())); std::string o = plat::option("press"), w; for (char c : o + ",") if (c == ',') { if (!w.empty()) l.push_back(w); w.clear(); } else w += c; } if (i >= l.size()) return;
    static const struct { const char* n; u32 b; } NAMES[] = {{"A", PadA}, {"B", PadB}, {"X", PadX}, {"Y", PadY}, {"Up", PadUp}, {"Down", PadDown}, {"Left", PadLeft}, {"Right", PadRight}, {"LB", PadLB}, {"RB", PadRB}, {"Menu", PadMenu}, {"View", PadView}}; std::string_view w = l[i]; bool hold = w[0] == '*'; if (hold) w.remove_prefix(1); u32 n = hold ? pace * 2 - 2 : 1; in.pad.on = in.padLast = true; if (k < n) for (auto& e : NAMES) if (w == e.n) in.pad.buttons |= e.b; if (k == 0) LOG("press %s: screen %d", l[i].c_str(), (int)now); if (++k >= (hold ? pace * 2 : pace)) k = 0, i++;
}
static U2 outSize() { if (gpu::device()) return gpu::screen(); static const U2 o = [] { U2 u{1920, 1080}; sscanf(plat::option("size").c_str(), "%ux%u", &u.x, &u.y); return u; }(); return o; }
void step(const Input& real, f64 dt) {
    Input in = real; pressed(in);
    if (!haveSettings) readSettings(); clock_ += dt; padSigns = in.padLast; begin(outSize()); drawn = now; started = true; if (keepAt > 0 && clk::now() > keepAt) { keepAt = 0; Kept k{MAGIC, (u32)sizeof(Settings), S}; writeFile(plat::info().write + "settings.bin", {(const u8*)&k, sizeof k}); }
    if (job) { if (--jobWait < 0) { auto f = job; job = nullptr; f(); begin(outSize()); } else { hillStill(.25f); fade({full().x, H_ - 460, full().w, 460 + full().h - H_}, {.02f, .021f, .02f, 0}, {.02f, .021f, .02f, .92f}, true); text({96, H_ - 178}, jobText, 44, INK, Font::Bold); N = {}; return; } }
    static bool hadPad; bool lostPad = hadPad && !in.pad.on && in.padLast; hadPad = in.pad.on; if ((!in.focused || lostPad) && now == Screen::None && game::running() && plat::option("start") == "") openFrom(Screen::Pause);   // somebody pressed the guide button, or the pad's battery died
    readNav(in, f32(dt)); if (now == Screen::None && game::running()) { inPlay(in); if (now != Screen::None) { N = {}; N.dt = f32(dt); } }   // the button that opened a screen is used up: Menu opened the pause and closed it again in the same picture
    if (game::running() && (now == Screen::None || now == Screen::Ask || now == Screen::Pause)) hudStep(f32(dt));
    switch (now) { case Screen::None: if (photo::on()) photo::draw(); else if (game::running()) { for (auto f : own) f(); noClip(); hud(); subtitles(); drawNotes(); } break; case Screen::Title: sTitle(); drawNotes(); break; case Screen::Pause: sPause(); break; case Screen::Options: sOptions(); break; case Screen::Credits: sCredits(); break; case Screen::End: sEnd(); break; case Screen::Ask: sAsk(); break; case Screen::Van: sVan(); subtitles(); break; case Screen::Map: sMap(); subtitles(); break; case Screen::Notebook: sNotebook(); subtitles(); break; case Screen::Phone: sPhone(); subtitles(); break; case Screen::Loading: break; }
    noClip(); see();
}
void startDraw() { kitStart(); picture("hill"); picture("map"); creditsRead(); if (!haveSettings) readSettings(); }
void loading(gpu::Cmd& c, gpu::Tex to, f32 part, const char* what) { // the hill where the van stands; one line, one bar that only counts what is really there
    static f64 last = clk::now(); static f32 shown; f64 t = clk::now(); f32 dt = clampf(f32(t - last), 0, .1f); last = t; part = clampf(part); shown = std::max(shown, ease(shown, part, 9, dt)); if (part < shown - .5f) shown = part;
    begin({gpu::desc(to).w, gpu::desc(to).h}); Rect f = full(); rect(f, {.02f, .021f, .02f, 1}); f32 in = smooth(0, .7f, f32(t - 0)); if (u32 p = picture("hill")) { f32 k = std::max(f.w / 1600, f.h / 900), w = 900 * k, u = f.w / (1600 * k), v = f.h / w; image(f, p, {.80f, .80f, .80f, in}, {(1 - u) * .5f, (1 - v) * .5f, u, v}); }
    fade({f.x, f.y + f.h - 520, f.w, 520}, {.02f, .021f, .02f, 0}, {.02f, .021f, .02f, .92f}, true); text({96, H_ - 300}, "LIVE FREE", 104, INK, Font::Title); f32 y = H_ - 134; rect({96, y, W_ - 192, 3}, a_(INK, .22f)); rect({96, y, (W_ - 192) * shown, 3}, INK); text({96, y + 16}, what && *what ? what : "Loading", 28, DIM); if (plat::info().console) { auto& g = gpu::caps(); char h[96]; snprintf(h, sizeof h, "chip: level %x, ray tracing %u, mesh %u, shaders %x", g.featureLevel, g.rayTier, g.meshTier, g.shaderModel); text({96, y - 44}, h, 22, DIM); } /* what this console really offers: it decides how the light is made */ send(c, to);
}
void draw(gpu::Cmd& c, gpu::Tex to) { // before the first step of the interface the game is still loading: files, land, pipelines; each counts for what it really is
    if (started) { send(c, to); return; } f32 files = res::progress(), pipes = gpu::pipelinesWanted() ? f32(gpu::pipelinesReady()) / f32(gpu::pipelinesWanted()) : 1; char t[64]; if (files < 1) snprintf(t, sizeof t, "Reading files, %d %%", int(files * 100)); else if (pipes < 1) snprintf(t, sizeof t, "Preparing the picture, %u of %u", gpu::pipelinesReady(), gpu::pipelinesWanted()); else snprintf(t, sizeof t, "Laying out the valley");
    loading(c, to, files * .7f + pipes * .3f, t);
}
}
