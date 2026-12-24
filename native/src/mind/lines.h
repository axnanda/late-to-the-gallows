// Every sentence of WARDEN and its people: key -> what is said. The sound part may have recorded words under the same keys ("say/<key>"); until then a murmur with subtitles. What they say is what they do.
#pragma once
#include "mind.h"
#include <string_view>
namespace mind {
bool chatting(Id who) /* he is in one of the conversations of talk.cpp */;
const char* line(std::string_view key); const char* keyed(std::string_view key) /* the same key as a text that stays */; }
