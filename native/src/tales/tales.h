// What an evening tells you, and what it will say about you: notes, talks you overhear (each with a true tip), rumours pencilled on the map, one act at each place on the hill, the old man in the sugarhouse, hints that come once in a life,
// the pages of the notebook (paper, silent) and of the phone (light, radio 1), the story with hour and place for the end card, and marks to earn.
#pragma once
#include "../game/game.h"
#include "../ui/ui.h"
namespace tales {
void start(); void step(); void save(Out&); void load(In&);
// ---- notes
struct Note { std::string text; f32 hour = 0; V3 at; u8 kind = 0 /* 0 yours, 1 overheard, 2 read or found, 3 radio */; }; const std::vector<Note>& notes(); void note(const std::string& text, u8 kind = 0, V3 at = {}); void learn(std::string_view tip); bool knows(std::string_view tip) /* "button", "lamp", "word"...: heard or read tonight */;
// ---- rumours: pencil rings on the map; they lie beside the truth until somebody or something confirms them
struct Rumour { std::string key, text; V3 ring; f32 r = 35; bool sure = false, done = false, live = true; }; const std::vector<Rumour>& rumours(); void confirm(std::string_view key); void lead(const char* key, const char* text, V3 at, bool live) /* one more ring on the map: called in start() of whoever knows of a place (mission/yard.cpp) */; void leadDone(std::string_view key);
// ---- the story of the evening: what happened, when, where. For the end card and the trace on the map
struct Line { std::string text; f32 hour = 0; V3 at; bool big = false; }; const std::vector<Line>& story(); void tell(const std::string& text, V3 at, bool big = false); std::vector<Line> best(u32 n = 12);
const std::vector<V3>& trace();                                        // where you walked, one point every 4 m
struct Mark { const char *key, *name, *how; bool tonight = false, ever = false; }; const std::vector<Mark>& marks();   // earned at the end (mission says Won) or as they happen; kept in <write>/marks.txt
// ---- notebook and phone. The interface owns the screen and the buttons; what stands on the pages is made here
struct Row { std::string text, side; bool act = false, ok = true, head = false; u32 code = 0; }; struct Page { std::string name; std::vector<Row> rows; };
bool distress(const std::string& wish); const char* kindWord(); bool realRecipe(const std::string& wish); const char* recipeWord();   // before any wish is worked on: matter::ask calls these two first (heart.cpp)
u32 pages(bool phone); const Page& page(bool phone, u32 i); void choose(bool phone, u32 page, u32 row); void draw(ui::Rect r, bool phone, u32 page, u32 row);
// ---- others ask
bool talking(Id who); bool converse(Id a, Id b) /* one of the conversations in talks.inc begins between these two now; from then on none begins by itself for five minutes. false: they are busy, or none fits */; void hushTalk();
bool roadCut();                                                        // the road to the farm is closed (dam or Narrows): their truck comes on foot
f32 roar(V3 p);                                                        // 0..1: the brook in flood covers sounds there
}
