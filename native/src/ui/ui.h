// The interface: sharp text and lines at output size, drawn by us. As little as possible on the screen; menus made for a pad. Drawing: render/passes.h.
// HOW IT RUNS: once per picture ui::step() reads the input and builds one list of quads (every screen is a plain function that asks and draws at once); ui::draw() sends that list to the chip as one draw.
#pragma once
#include "../game/game.h"
namespace ui {
enum class Screen : u8 { Loading, Title, Van /* loadout board, mirror, map, crates */, None /* playing */, Pause, Map, Notebook, Ask, Options, End, Credits, Phone };
Screen screen(); void open(Screen s); void close(); bool blocks() /* the game stands still */; void hillCamera() /* where the title looks from */;
void step(const Input& in, f64 dt);                                    // before the game's step; takes the input it uses
const Input& rest(const Input& in);                                    // what is left for the game: nothing under a menu, feet only while the map or the phone is up. app.cpp gives this to game::readControls
struct Settings { f32 padSpeed = 1, mouseSpeed = 1, fov = 90 /* degrees across, eyes */, shake = 1, volume = .9f, music = .7f, textSize = 1, hudSafe = 0 /* extra margin 0..1 */; i32 graphics = 2 /* 0 smooth, 1 balanced, 2 full, 3 ultra */; bool autoScale = true, invert = false, subtitles = true, why = true /* one line: why you were seen */, assist = true, holdAim = true, bodycam = false; i32 colour = 0 /* 0 usual, 1 red-green, 2 blue-yellow */, hard = 0 /* the first evening is a fair one */, view = 0; bool times = false; bool hints = true /* one button at a time, until it was used */; u32 taught = 0 /* which */, waysDone = 0, waysNew = 0, won = 0 /* evenings */; f32 fastest = 0 /* minutes */; i32 rays = 0 /* ray tracing */, made = 0 /* which build wrote it: see readSettings. New things only behind this one */; };
const Settings& settings();                                            // kept in <write>/settings.bin
Settings& set();                                                       // to change them from outside the menus: only for pictures
// drawing kit, usable by any part: during its step(), or in a function given to onDraw (called once per picture in play, under the menus)
struct Rect { f32 x, y, w, h; }; enum class Font : u8 { Body, Bold, Mono, Hand, Title }; enum class Align : u8 { Left, Mid, Right };
void rect(Rect r, V4 color, f32 round = 0); void frame(Rect r, V4 color, f32 width, f32 round = 0); f32 text(V2 at, const char* s, f32 size, V4 color, Font f = Font::Body, Align a = Align::Left, f32 wrap = 0); V2 measure(const char* s, f32 size, Font f = Font::Body, f32 wrap = 0); void image(Rect r, u32 tex, V4 tint = {1, 1, 1, 1}, Rect uv = {0, 0, 1, 1}); void arc(V2 c, f32 r, f32 a0, f32 a1, f32 width, V4 color); void line(V2 a, V2 b, f32 width, V4 color); void clip(Rect r); void noClip();
constexpr f32 W_ = 1920, H_ = 1080;                                     // everything is laid out on 1920 x 1080 and scaled; keep 5 % free at the edges (television)
void gameStep();                                                       // game.cpp, after all other parts: reads the events of the step (voices, hits)
void onDraw(void (*f)());                                              // a part that shows something of its own in play: scope aids, instruments
void note(const char* text, f32 seconds = 4);                          // one short line, bottom left
bool toScreen(V3 world, V2& at);                                      // false: behind you. at is in 1920 x 1080
}
