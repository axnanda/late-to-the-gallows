#include "log.h"
#include "clock.h"
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <mutex>
#if defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif
namespace lg {
#if defined(_WIN32)
constexpr bool EVERY = true;    // on the console the log is all we get: every line goes out at once
#else
constexpr bool EVERY = false;
#endif
static std::mutex mx; static FILE* file; static char ring[64][240]; static u32 at;
void open(const std::string& path) { std::lock_guard l(mx); if (file) fclose(file); file = fopen(path.c_str(), "wb"); }
static void put(char kind, const char* text) {
    std::lock_guard l(mx); char s[1400]; snprintf(s, sizeof s, "%9.3f %c %s\n", clk::now(), kind, text);
    snprintf(ring[at++ % 64], 240, "%.238s", text); if (file) { fputs(s, file); if (kind != ' ' || EVERY) fflush(file); }
#if defined(_WIN32)
    OutputDebugStringA(s);
#else
    fputs(s, kind == ' ' ? stdout : stderr);
#endif
}
void line(char kind, const char* fmt, ...) { char t[1300]; va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a); put(kind, t); }
const char* tail(u32 back) { return back < 64 && back < at ? ring[(at - 1 - back) % 64] : ""; }
void flush() { std::lock_guard l(mx); if (file) fflush(file); }
}
void fatal(const char* file, int line, const char* fmt, ...) {
    char t[1100]; va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a);
    lg::line('X', "STOP %s:%d %s", file, line, t); lg::flush(); if (lg::atStop) lg::atStop(t); std::abort();
}
