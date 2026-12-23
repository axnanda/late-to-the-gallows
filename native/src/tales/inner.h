// Only for src/tales. talks.cpp: what they say when they think nobody listens. acts.cpp: the places on the hill, Ken Lessard, the road. meet.cpp: who and what crosses your way. pages.cpp: notebook, phone, story, marks, hints.
#pragma once
#include "tales.h"
#include "../player/player.h"
#include "../snd/snd.h"
#include <cstdarg>
#include <cstdio>
namespace tales {
inline std::string strf(const char* f, ...) { char b[400]; va_list a; va_start(a, f); vsnprintf(b, sizeof b, f, a); va_end(a); return b; }
inline f32 far2(V3 a, V3 b) { return std::sqrt(sq(a.x - b.x) + sq(a.z - b.z)); }
const char* keep(const std::string& s);                                // words made tonight that sound and subtitles may point to for as long as the game runs
void say(Id who, V3 at, const char* words, f32 loud = 17); void hint(const char* id, const char* words, f32 seconds = 6) /* once in a life */;
const char* word();                                                    // tonight's word
void talksStart(); void talksStep(); void talksSave(Out&); void talksLoad(In&); u32 heardAll(); bool talking(Id who);
bool stepTo(V3& p, f32& yaw, V3 to, f32 speed, V3& v);                  // one step on foot round the trunks; true = he is there
void actsStart(); void actsStep(); void actsSave(Out&); void actsLoad(In&); bool ordersHeard(); bool kenFree(); const std::vector<V3>& roadUp() /* from the Narrows to the gate */; V3 gateAt();
void meetStart(); void meetStep(); void meetSave(Out&); void meetLoad(In&);
}
