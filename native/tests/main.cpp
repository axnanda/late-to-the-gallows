#include "test.h"
#include "../src/core/clock.h"
#include "../src/core/jobs.h"
#include "../src/core/log.h"
#include "../src/core/pack.h"
#include "../src/platform/platform.h"
#include <cstdarg>
#include <cstdio>
#include <algorithm>
#include <cstdlib>
#include <vector>
static int fails; static plat::Info inf;
namespace plat { const Info& info() { return inf; } void rumble(const Rumble&) {} void quit() {} void status(const char*, f32) {} u64 memoryUsed() { return 0; } u64 memoryLimit() { return 5120ull << 20; } std::string option(const char*, const char* o) { return o; } void askText(const char*, const std::string& n, void (*d)(void*, const std::string&), void* w) { d(w, n); } }
void testFail(const char* file, int line, const char* fmt, ...) { char t[600]; va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a); fails++; printf("   %s:%d  %s\n", file, line, t); }
int main(int c, char** v) { // LF_DATA=folder with the packs, for tests that need real data
    std::vector<TestCase*> all; for (auto* t = TestCase::first(); t; t = t->next) all.push_back(t); std::reverse(all.begin(), all.end()); const char* want = c > 1 ? v[1] : ""; if (!strcmp(want, "--list")) { for (auto* t : all) puts(t->name); return 0; }
    if (const char* d = getenv("LF_DATA")) { inf.data = d; pack::open(d); } inf.write = "/tmp/"; jobs::start(3); int bad = 0, n = 0; for (auto* t : all) if (strstr(t->name, want)) { int f = fails; double a = clk::now(); t->f(); n++; bool ok = f == fails; bad += !ok; printf("%s %-60s %6.0f ms\n", ok ? "ok  " : "FAIL", t->name, (clk::now() - a) * 1e3); fflush(stdout); }
    printf("%d tests, %d failed\n", n, bad); jobs::stop(); return bad != 0;
}
