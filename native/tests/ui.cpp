// Walks through every screen with a pad alone: everything can be reached and left, nothing overflows the list of quads.
#include "test.h"
#include "../src/core/log.h"
#include "../src/ui/kit.h"
#include "../src/ui/ui.h"
#include "../src/game/game.h"
#include "../src/land/land.h"
#include "../src/forest/forest.h"
#include "../src/phys/phys.h"
#include "../src/mission/mission.h"
using ui::Screen;
static Input in; static u32 most;
static void run(int n) { for (int i = 0; i < n; i++) { in.pad.on = in.padLast = true; ui::step(in, 1. / 60); most = std::max(most, ui::quads()); } }
static void count(const char* n) { LOG("ui: %s: %u quads, %u triangles", n, ui::quads(), ui::quads() * 2); }
static void press(u32 b) { in.pad.buttons |= b; run(2); in.pad.buttons &= ~b; run(3); }
static void fresh() { if (game::running()) game::startMission(1, Hard::Hard); }   // tests before this one may have left an evening that is over
TEST("ui: letters are measured, wrapped and kerned") {
    ui::begin({3840, 2160}); if (!ui::fontReady()) return; V2 a = ui::measure("Live free or die", 40), b = ui::measure("Live free or die", 80); NEAR(b.x, a.x * 2, .5f); V2 w = ui::measure("Live free or die", 40, ui::Font::Body, a.x * .6f); NEAR(w.y, a.y * 2, .1f); EXPECT(w.x <= a.x * .6f); EXPECT(ui::measure("\xe2\x80\x9chalf\xe2\x80\x9d", 40).x > ui::measure("half", 40).x); u32 n = ui::quads(); ui::text({0, 0}, "ab c", 30, {1, 1, 1, 1}); EXPECT(ui::quads() == n + 3);
}
TEST("ui: every menu opens and closes with the pad") {
    fresh(); W = {}; ui::open(Screen::Title); run(5); if (ui::anySave()) press(PadDown); press(PadA); press(PadB); EXPECT(ui::screen() == Screen::Title);
    ui::openFrom(Screen::Options); run(5); count("options"); for (int i = 0; i < 5; i++) { for (int k = 0; k < 6; k++) { press(PadDown); press(PadRight); press(PadLeft); } press(PadRB); } press(PadB); EXPECT(ui::screen() == Screen::Title);
    ui::openFrom(Screen::Credits); run(200); count("credits"); press(PadB); EXPECT(ui::screen() == Screen::Title);
    for (Screen s : {Screen::Map, Screen::Notebook, Screen::Phone, Screen::Ask, Screen::Pause}) { ui::close(); run(3); ui::openFrom(s); run(20); { static const char* const n[] = {"loading", "title", "van", "play", "pause", "map", "notebook", "ask", "options", "end", "credits", "phone"}; count(n[(int)s]); } for (u32 b : {PadDown, PadRight, PadUp, PadLeft, PadRB, PadLB, PadX}) { press(b); if (ui::screen() != s) break; } for (int i = 0; i < 4 && ui::screen() != Screen::None; i++) press(PadB); EXPECT(ui::screen() == Screen::None); }
    ui::open(Screen::Van); run(10); for (int i = 0; i < 60; i++) { static const u32 b[] = {PadDown, PadRight, PadA, PadUp, PadRB, PadA, PadLeft, PadX, PadB, PadDown}; press(b[i % 10]); while (ui::screen() != Screen::Van && ui::screen() != Screen::None) press(PadB); if (ui::screen() == Screen::None) ui::open(Screen::Van); }
#if __has_include("../src/mission/inside.h")
    ui::open(Screen::Van); run(10); for (int i = 0; i < 5; i++) { static const char* const n[] = {"van, tonight", "van, guns", "van, clothes", "van, kit", "van, you"}; count(n[i]); press(PadDown); press(PadDown); press(PadUp); EXPECT(ui::screen() == Screen::Van); press(PadRB); } bool may = mission::wrong(mission::loadout()).empty(); press(PadY); run(8); EXPECT(ui::screen() == (may ? Screen::None : Screen::Van));   // down the hill from any page
#endif
    ui::open(Screen::End); run(10); count("end"); press(PadDown); press(PadDown); EXPECT(ui::screen() == Screen::End); EXPECT(most < ui::MAXQUADS); EXPECT(ui::lost() == 0); ui::close();
}
TEST("ui: in play, Menu pauses and a second Menu goes on; View short is the map, long the notebook") {
    if (!game::running()) { land::load(); forest::load(); phys::load(); game::startMission(1, Hard::Hard); } fresh(); mission::leaveVan(); W.over = false; ui::close(); run(3); press(PadMenu); EXPECT(ui::screen() == Screen::Pause); EXPECT(ui::blocks()); press(PadMenu); EXPECT(ui::screen() == Screen::None);
    press(PadView); EXPECT(ui::screen() == Screen::Map); press(PadB); EXPECT(ui::screen() == Screen::None); in.pad.buttons = PadView; run(40); in.pad.buttons = 0; run(3); EXPECT(ui::screen() == Screen::Notebook || ui::screen() == Screen::Phone); press(PadB); EXPECT(ui::screen() == Screen::None);
}
TEST("ui: a held button does not leak into the game when a menu closes") {
    ui::close(); run(3); ui::openFrom(Screen::Map); run(3); in.pad.buttons = PadB; run(1); EXPECT(ui::screen() == Screen::None); EXPECT(ui::rest(in).pad.buttons == 0); in.pad.buttons = 0; run(2); in.pad.buttons = PadA; EXPECT(ui::rest(in).pad.buttons == PadA); in.pad.buttons = 0; run(2);
}
#if __has_include("../src/mission/inside.h")
#include "../src/guns/guns.h"
TEST("ui: the board gives what it shows: a gun in the long slot, a pouch, a heavy thing, all by pad") {
    auto& l = mission::loadout(); auto keep = l; l = {}; ui::open(Screen::Van); run(10); press(PadRB);                      // guns, long slot
    press(PadA); for (int i = 0; i < 3; i++) press(PadDown); press(PadA); EXPECT(!l.gun[0].empty()); EXPECT(guns::find(l.gun[0]) != nullptr && guns::find(l.gun[0])->place == 0); std::string first = l.gun[0]; press(PadUp); press(PadA); EXPECT(l.gun[0] != first); press(PadA); EXPECT(l.gun[0].empty());   // taken, changed, laid down
    press(PadB); for (int i = 0; i < 3; i++) press(PadDown); press(PadA); press(PadA); EXPECT(!l.gun[3].empty()); f32 kg = l.kg(); EXPECT(kg > 1.4f);
    press(PadB); press(PadDown); press(PadA); press(PadDown); press(PadA); EXPECT(l.truck.size() == 1 && guns::find(l.truck[0]) && guns::find(l.truck[0])->place == 4); EXPECT(l.wear[player::Vest].empty()); NEAR(l.kg(), kg, .01f);   // the rack stays in the van; "belt" is not the vest
    l = keep; ui::close(); run(3);
}
#endif
#include "../src/player/player.h"
TEST("ui: a button is shown until it was used once, and a won evening is kept") {
    fresh(); mission::leaveVan(); W.over = false; ui::close(); auto& s = ui::set(); auto was = s; s.hints = true; s.taught = 0; in = {}; W.time = 0; run(3); auto go = [&](int n) { for (int i = 0; i < n; i++) { W.time += 1. / 60; run(1); } }; go(960); /* the aim comes first, then the lesson */ u32 with = ui::quads(); s.taught = ~0u; go(40); EXPECT(with >= ui::quads() + 4); s.taught = 0;   // "Walk", with its sign
    EXPECT(!(s.taught >> 7 & 1)); player::write().stance = 1; for (int i = 0; i < 3; i++) run(1); EXPECT(s.taught >> 7 & 1); player::write().stance = 0; s.taught = ~0u; for (int i = 0; i < 700; i++) { W.time += 1. / 60; run(1); } EXPECT(s.taught == ~0u); s = was; ui::keep();
}
