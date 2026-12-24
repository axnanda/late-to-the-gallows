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
#include <cstring>
#include <mutex>
#include <vector>
#ifdef __linux__
#include <sys/wait.h>
#include <unistd.h>
#endif
#include <map>
std::string& testOption(const char* name) { static std::map<std::string, std::string> all; static std::mutex m; std::lock_guard l(m); return all[name]; }
static int fails; static plat::Info inf;
namespace plat { const Info& info() { return inf; } void rumble(const Rumble&) {} void quit() {} void status(const char*, f32) {} u64 memoryUsed() { return 0; } u64 memoryLimit() { return 5120ull << 20; } std::string option(const char* n, const char* o) { auto& t = testOption(n); return t.empty() ? o : t; } void askText(const char*, const std::string& n, void (*d)(void*, const std::string&), void* w) { d(w, n); } }
void testFail(const char* file, int line, const char* fmt, ...) { char t[600]; va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a); fails++; printf("   %s:%d  %s\n", file, line, t); }
static bool wanted(const char* name, const char* want) { for (;;) { const char* e = strchr(want, '|'); size_t n = e ? size_t(e - want) : strlen(want); if (std::string(name).find(std::string(want, n)) != std::string::npos) return true; if (!e) return false; want = e + 1; } }   // "one|another": parts of names, for tests that disturb each other
int main(int c, char** v) { // LF_DATA=folder with the packs, for tests that need real data
    std::vector<TestCase*> all; for (auto* t = TestCase::first(); t; t = t->next) all.push_back(t); std::reverse(all.begin(), all.end()); const char* want = c > 1 ? v[1] : ""; if (!strcmp(want, "--list")) { for (auto* t : all) puts(t->name); return 0; }
#ifdef __linux__
    if (!*want) { // all of them: every group (the word before the colon) in a process of its own. A group that loads the real land and farm must not change the ground under the next one
        auto group = [](const TestCase* t) { std::string g = t->name; size_t k = g.find(':'); return k == g.npos ? g : g.substr(0, k); }; std::vector<std::string> gs; for (auto* t : all) if (std::find(gs.begin(), gs.end(), group(t)) == gs.end()) gs.push_back(group(t)); int bad = 0; std::string which;
        for (auto& g : gs) { printf("== %s\n", g.c_str()); fflush(stdout); std::string only = g + ":"; pid_t p = fork(); if (p == 0) { execl("/proc/self/exe", v[0], only.c_str(), (char*)nullptr); _exit(9); } int st = 0; if (p < 0 || waitpid(p, &st, 0) != p || st) { bad++; which += " " + g; } }
        printf("%zu tests in %zu groups, %d groups failed%s\n", all.size(), gs.size(), bad, which.c_str()); return bad != 0;
    }
#endif
    if (const char* d = getenv("LF_DATA")) { inf.data = d; pack::open(d); } inf.write = "/tmp/"; jobs::start(3); int bad = 0, n = 0; for (auto* t : all) if (wanted(t->name, want)) { int f = fails; double a = clk::now(); t->f(); n++; bool ok = f == fails; bad += !ok; printf("%s %-60s %6.0f ms\n", ok ? "ok  " : "FAIL", t->name, (clk::now() - a) * 1e3); fflush(stdout); }
    printf("%d tests, %d failed\n", n, bad); jobs::stop(); return bad != 0;
}
