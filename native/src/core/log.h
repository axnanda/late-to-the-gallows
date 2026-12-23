// One log for everything: to the console on a computer, always to <write folder>/log.txt (fetch it through the Device Portal: File explorer, LocalAppData, LiveFree, LocalState).
#pragma once
#include "types.h"
#include <string>
namespace lg { // "log" is taken by <cmath>
void open(const std::string& path);           // called once by the platform
void line(char kind, const char* fmt, ...);   // any thread
const char* tail(u32 back);                   // the last 64 lines, for the screen: 0 = newest
void flush();
inline void (*atStop)(const char* text) = nullptr; // the host sets it: called by FATAL after the last line, does not return
}
#define LOG(...) lg::line(' ', __VA_ARGS__)
#define WARN(...) lg::line('!', __VA_ARGS__)
