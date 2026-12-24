// Inside the interface only: the list of quads, signs of pad and keys, menu input, colours.
#pragma once
#include "ui.h"
#include "../rhi/gpu.h"
namespace ui {
struct Quad { f32 box[4], uv[4]; u32 c0, c1, kindTex; f32 p0, p1, p2; u16 clip[4]; }; static_assert(sizeof(Quad) == 64);
constexpr u32 MAXQUADS = 12000;
void kitStart(); void creditsRead(); void begin(U2 out); void send(gpu::Cmd& c, gpu::Tex to); u32 quads(); u32 lost(); void see() /* --see=N: every N-th picture's list goes to <write>/see-00012.quads; tools/ui_see.py draws it without a chip */; bool fontReady(); Rect full() /* the whole picture in our units, wider or higher than 1920 x 1080 on other screens */;
void fade(Rect r, V4 a, V4 b, bool down, f32 round = 0); void shadow(Rect r, V4 c, f32 soft, f32 round = 0); void dashed(V2 a, V2 b, f32 width, V4 c, f32 on, f32 off); void arcSoft(V2 c, f32 r, f32 mid, f32 half, f32 width, V4 col, f32 soft); void imageRound(Rect r, u32 tex, V4 tint, Rect uv, f32 round);
u32 picture(const char* name) /* ui/<name>.lft: table number, 0 = missing */; V2 pictureSize(const char* name);
constexpr f32 LINE = 1.26f;                                             // line height, times the size
// colours: paper white on dark, one warm accent (trail blaze), nothing pure
constexpr V4 INK{.925f, .910f, .870f, 1}, DIM{.925f, .910f, .870f, .64f}, FAINT{.925f, .910f, .870f, .28f}, HAIR{.925f, .910f, .870f, .14f}, BLAZE{.898f, .557f, .224f, 1}, DARK{.050f, .052f, .048f, 1}, PANEL{.060f, .063f, .058f, .88f}, GOOD{.600f, .720f, .520f, 1}, BAD{.835f, .392f, .300f, 1}, PAPER{.870f, .845f, .770f, 1}, PENCIL{.200f, .200f, .210f, .92f};
constexpr V4 a_(V4 c, f32 a) { return {c.x, c.y, c.z, c.w * a}; }
// what was pressed since the last picture, with repeats for the directions
struct Nav { bool up = false, down = false, left = false, right = false, ok = false, back = false, x = false, y = false, lb = false, rb = false, menu = false, view = false; V2 l, r; f32 lt = 0, rt = 0, wheel = 0, dt = 0; bool xHeld = false; V2 pointer; bool pointerMoved = false, click = false; std::string typed; bool erase = false; };
extern Nav N; extern bool padSigns; extern f64 clock_;
enum class Btn : u8 { A, B, X, Y, LB, RB, LT, RT, LS, RS, L3, R3, View, Menu, DUp, DDown, DLeft, DRight, DPad };
f32 sign(V2 at, Btn b, f32 size, f32 alpha = 1);                       // the sign of a button (or its key), top left at `at`; returns its width
f32 hint(V2 at, Btn b, const char* what, f32 size = 28, f32 alpha = 1);   // sign and word; returns the width
struct Hint { Btn b; const char* what; }; void hints(std::initializer_list<Hint> l);   // bottom right, right aligned
bool hot(Rect r);                                                       // the pointer of a mouse is on it and moved lately
void sound(const char* name, f32 gain = .5f);                           // ui.move ui.ok ui.back ui.no ui.page ui.pencil
f32 since();                                                            // seconds since this screen opened
// screens, one function each, called once per picture
void sTitle(); void sPause(); void sOptions(); void sCredits(); void sEnd(); void sAsk(); void sVan(); void sMap(); void sNotebook(); void sPhone(); void hud(); void hudStep(f32 dt); void wheelHud(f32 dt) /* arms.cpp */; void leftRow(f32 dt); bool gunPicture(const char* key /* of guns::Spec */, Rect r, V4 c) /* its outline */; void gearHud(f32 dt) /* gear.cpp */; void coach(f32 dt) /* one line with one button, coach.cpp */; void coachMap() /* he has opened the map */; void waysCard(f32 x, f32 y) /* ways to win, on the last page */; void subtitles(); extern V2 spoken, taught; extern V2 whySaid; extern f32 lessonTop; /* left end and top of the lines of speech, and of the lesson with a button */ void opened(Screen s);
void openFrom(Screen s) /* back returns to the screen that is open now */; void goBack(); void later(void (*f)(), const char* what) /* shows the line, then runs f: things that take a second */; Settings& set(); void keep(); void drawMap(Rect r, V2 centre, f32 metresAcross, bool live, bool onWrist); bool planWanted(); void planTurn(i32 by); void drawPlan(Rect r, bool small) /* plan.cpp: the halls under the farm */;
// One line at a time over the picture: each kind says when it is on the screen, and begins only when no other is. A voice does not wait (it is heard now): the others give way to it and come back. Only what saves his life goes over everything.
enum class TextKind : u8 { Voice, Why, Goal, Lesson, Note, Kinds }; void shows(TextKind l); bool others(TextKind me) /* another one is on the screen now */;
void hillStill(f32 dark); extern const char* const HARD[4]; std::string clockText(f32 hour); bool anySave();
}
