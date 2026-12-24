// The sentences themselves stand in src/snd/words/*.inc (many ways for each occasion) and are chosen when they are spoken: src/snd/voice.cpp. Here only: does a key exist, and one way to say it.
#include "lines.h"
#include "../snd/words.h"
namespace mind {
const char* keyed(std::string_view key) { return snd::keyOf(key); }
const char* line(std::string_view key) { return snd::firstWay(key); }
}
