// Every sentence, and who can say it how. The rows stand in words/*.inc (tools/speech records the same rows); the recordings in the pack speech/bank, found by voice, manner and words.
#pragma once
#include "../core/types.h"
#include "../game/game.h"
#include <vector>
namespace snd {
struct Person { const char *name, *base; f32 pitch; bool woman; }; const Person* personOf(const char* name); const Person* personOf(Id who);   // everybody who can speak: whose recordings, how much higher
struct Way { const char* text; const char* only /* a name in small letters, or null */; f64 last = -1e9; }; struct Row { const char* key; char how; std::vector<Way> ways; };
Row* rowOf(std::string_view key); const char* firstWay(std::string_view key) /* null: no such key */; const char* keyOf(std::string_view key) /* the same key as a text that stays */; void wordsStart();
char howOf(Mood m);
struct Clip { u32 id = 0 /* for the mixer */, frames = 0; const u8* mouth = nullptr; u32 mouths = 0; f32 seconds = 0; }; bool clip(const char* base, char how, std::string_view text, Clip& out); u32 clips();
bool nearClip(const Person* p, char how, std::string_view text, Clip& out) /* in the voice most like his that has it */; bool recorded(const char* text);
Way* choose(Row& r, char how, const Person* p, Clip& c, f64 now);                  // the way he has not used for longest; prefers those there is a recording of
void loadSpeech();
}
