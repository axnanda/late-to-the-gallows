// Long checks of the whole game without pictures (tools/bench.sh runs them all). Each in its own process:
//   lf_bench WHAT --data=DIR --write=DIR [--seed=1] [--minutes=2] [--pad=walk|wild|still] [--bot=quiet|digital|loud: the player of game/bot.cpp instead] [--at=X,Z,YAW] [--workers=N] [any option of the game]
//     trace     plays and writes a hash of every door for every step to --out;  --dump=STEP also every number of that step
//     compare A B     the first step and door where two traces differ
//     same      two processes, same seed, same input, other number of threads, one with pictures shown between the steps: must be the same game
//     saveload  saves in the middle, goes on; loads, goes on: must be the same place, and nearly the same game
//     long      many minutes as fast as it goes: longest steps and whose they are, memory, NaN, things that leave the world
//     alloc     which lines take memory during the step (rule 3: none)
//     again     starts the mission 10 times: time and memory must not grow
//     mad       10 minutes of a pad gone mad, menus included, through app::frame
//     sleep     suspend and resume in the middle: must be the same game as without
//     torn      a save file cut short or with wrong bytes: must be refused or played, never a crash (a crash there would come back at every start)
// Last line of each: "OK ..." or "BAD ...". Exit code 0 or 1.
#include "doors.h"
#include "../../src/core/clock.h"
#include "../../src/core/jobs.h"
#include "../../src/core/log.h"
#include "../../src/core/pack.h"
#include "../../src/platform/platform.h"
#include "../../src/ui/ui.h"
#if __has_include("../../src/game/bot.h")
#include "../../src/game/bot.h"
#define LF_BOT 1
#endif
#include <cmath>
#include <cstdarg>
#include <sstream>
#include <cstdio>
#include <cstdlib>
#include <dlfcn.h>
#include <execinfo.h>
#include <filesystem>
#include <malloc.h>
#include <map>
#include <new>
#include <string>
#include <sys/wait.h>
#include <thread>
#include <time.h>
#include <unistd.h>
#include <vector>
// ---- memory: every operator new is counted; with `sites` on also who asked
#if defined(LF_SAN_address) || defined(LF_SAN_thread)
#define LF_NO_COUNT 1
#endif
static std::atomic<u64> news, newBytes; static std::atomic<bool> sites; static thread_local bool inside;
struct Site { void* pc[14]; int n; u64 count, bytes; }; static Site table[4096]; static u32 tableUsed; static std::atomic_flag tableLock;
static void seen(size_t size) {
    news.fetch_add(1, std::memory_order_relaxed); newBytes.fetch_add(size, std::memory_order_relaxed); if (!sites.load(std::memory_order_relaxed) || inside) return; inside = true;
    Site s{}; s.n = backtrace(s.pc, 14); while (tableLock.test_and_set(std::memory_order_acquire)) {}
    u32 k = 0; for (; k < tableUsed; k++) if (table[k].n == s.n && !memcmp(table[k].pc, s.pc, sizeof s.pc)) break; if (k == tableUsed && tableUsed < 4096) table[tableUsed++] = s; if (k < 4096) { table[k].count++; table[k].bytes += size; } tableLock.clear(std::memory_order_release); inside = false;
}
#if !defined(LF_NO_COUNT)
void* operator new(size_t n) { seen(n); void* p = malloc(n ? n : 1); if (!p) abort(); return p; }
void* operator new(size_t n, std::align_val_t a) { seen(n); void* p = aligned_alloc((size_t)a, (n + (size_t)a - 1) / (size_t)a * (size_t)a); if (!p) abort(); return p; }
void* operator new[](size_t n) { return operator new(n); } void* operator new[](size_t n, std::align_val_t a) { return operator new(n, a); }
void operator delete(void* p) noexcept { free(p); } void operator delete[](void* p) noexcept { free(p); } void operator delete(void* p, size_t) noexcept { free(p); } void operator delete[](void* p, size_t) noexcept { free(p); }
void operator delete(void* p, std::align_val_t) noexcept { free(p); } void operator delete[](void* p, std::align_val_t) noexcept { free(p); } void operator delete(void* p, size_t, std::align_val_t) noexcept { free(p); } void operator delete[](void* p, size_t, std::align_val_t) noexcept { free(p); }
#endif
// ---- the machine
static std::map<std::string, std::string> opts; static plat::Info inf; static u32 quits; static std::string self, what; static bool bad;
namespace plat { void status(const char*, f32) {}
const Info& info() { return inf; } void rumble(const Rumble&) {} void quit() { quits++; }
u64 memoryUsed() { FILE* f = fopen("/proc/self/statm", "r"); long a = 0, b = 0; if (f) { if (fscanf(f, "%ld %ld", &a, &b) != 2) b = 0; fclose(f); } return u64(b) * 4096; } u64 memoryLimit() { return 5120ull << 20; }
std::string option(const char* n, const char* o) { auto i = opts.find(n); return i == opts.end() ? o : i->second; }
void askText(const char*, const std::string& now, void (*done)(void*, const std::string&), void* who) { done(who, option("text", now.c_str())); }
}
static std::string opt(const char* n, const char* o = "") { return plat::option(n, o); }
static f64 cpu() { timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return f64(t.tv_sec) + t.tv_nsec * 1e-9; }
static f64 heapMB() { auto m = mallinfo2(); return f64(m.uordblks + m.hblkhd) / 1048576; }
static void say(bool ok, const char* fmt, ...) { char t[900]; va_list a; va_start(a, fmt); vsnprintf(t, sizeof t, fmt, a); va_end(a); printf("%s %-9s %s\n", ok ? "OK " : "BAD", what.c_str(), t); fflush(stdout); bad |= !ok; }
// ---- hands on the pad: the same for the same seed and step, whatever the machine does
struct Hand { Rng r; std::string kind; Pad p; f32 turn = 0; u32 next = 0;
    Hand(u32 seed, std::string k) : r(seed * 7919ull + 13), kind(std::move(k)) { p.on = true; }
    void step(u32 k, Input& in) {
        in.typed.clear(); in.mouse = {}; in.wheel = 0; static const u32 play[] = {PadA, PadB, PadX, PadY, PadLB, PadRB, PadL3, PadR3, PadUp, PadDown, PadLeft, PadRight};
        if (kind == "still") { in.pad = {}; in.pad.on = true; return; }
        if (kind == "wild") { if (r.chance(.12f)) p.l = {r.range(-1.2f, 1.2f), r.range(-1.2f, 1.2f)}; if (r.chance(.12f)) p.r = {r.range(-1, 1), r.range(-1, 1)}; if (r.chance(.08f)) p.lt = r.f(); if (r.chance(.08f)) p.rt = r.f(); if (r.chance(.25f)) p.buttons ^= 1u << r.below(14); if (r.chance(.02f)) in.keys.flip(r.below(256)); if (r.chance(.01f)) in.keys.reset(); if (r.chance(.05f)) in.mouse = {r.range(-90, 90), r.range(-90, 90)}; if (r.chance(.01f)) in.typed = r.chance(.5f) ? "make a rope ladder" : "\x01\xc3\xa4%s%n"; if (r.chance(.004f)) p.on = !p.on; in.padLast = p.on; in.pad = p; if (!p.on) in.pad = {}; return; }
        if (k >= next) { next = k + 20 + r.below(140); f32 a = r.range(-1.2f, 1.2f), s = r.chance(.2f) ? 0 : r.range(.4f, 1); p.l = {std::sin(a) * s, std::cos(a) * s}; turn = r.chance(.5f) ? r.range(-.5f, .5f) : 0; p.r = {turn, r.range(-.12f, .12f)}; p.buttons = 0; if (r.chance(.35f)) p.buttons |= play[r.below(12)]; p.lt = r.chance(.2f) ? 1.f : 0.f; p.rt = r.chance(.15f) ? 1.f : 0.f; }
        in.pad = p; }
};
static void mixStart(); static void begin(bool intoGame = true) {   // loads everything and stands in the forest
    if (opts.find("start") == opts.end()) opts["start"] = intoGame ? "play" : "title"; pack::open(inf.data); jobs::start((u32)std::max(1, atoi(opt("workers", "5").c_str()))); app::start(); Input in; in.pad.on = true; f64 t = clk::now(); std::string start = opt("start");
    for (u32 k = 0;; k++) { app::frame(in, 1. / 60); if (start == "title" ? ui::screen() == ui::Screen::Title || k > 900 : game::running()) break; if (clk::now() - t > 170) { say(false, "not loaded after 170 s"); std::_Exit(1); } std::this_thread::sleep_for(std::chrono::milliseconds(4)); }
    mixStart();
}
// The console mixes the sound on a thread of its own beside the game: so do we (--mix=0: not), as fast as the steps come here
static std::atomic<bool> mixOn; static std::atomic<u32> mixed, mixBad; static std::atomic<f32> mixPeak, mixLongest; static std::thread mixer_;
static void mixStart() { if (opt("mix", "1") == "0" || mixOn) return; mixOn = true; mixer_ = std::thread([] { std::vector<f32> d(960); while (mixOn) { f64 a = clk::now(); app::sound(d.data(), 480); mixLongest = std::max(mixLongest.load(), f32((clk::now() - a) * 1e3)); f32 top = mixPeak; for (f32 v : d) { if (!std::isfinite(v)) mixBad++; else top = std::max(top, std::fabs(v)); } mixPeak = top; mixed++; std::this_thread::sleep_for(std::chrono::microseconds(500)); } }); }
static void mixStop() { if (!mixOn) return; mixOn = false; mixer_.join(); if (what == "trace" && !mixBad) return; printf("   sound beside it: %u pieces of 10 ms, longest %.1f ms, loudest sample %.2f\n", mixed.load(), mixLongest.load(), mixPeak.load()); if (mixBad) say(false, "%u samples of sound are not numbers", mixBad.load()); }
static bool show_; static void showAll(f32 part) { static const std::string who = opt("only"); /* --only=mind: which part changes the game while it draws? */ auto on = [&](const char* n) { return who.empty() || who.find(n) != who.npos; }; if (on("cars")) cars::show(part); if (on("matter")) matter::show(part); if (on("robots")) robots::show(part); if (on("mind")) mind::show(part); if (on("guns")) guns::show(part); if (on("player")) player::show(part); }
static void one(Input& in) {
    if (ui::blocks()) ui::close(); game::readControls(in, 1.f / 60, 2.6f, .0022f, false);
#if defined(LF_BOT)
    static const bool b = bot::wanted(); if (b) bot::steer();
#endif
    game::step(in);
#if defined(LF_BOT)
    if (b) bot::after();
#endif
    if (show_) showAll(.37f);
}
static u32 minutes(const char* o) { return u32(atof(opt("minutes", o).c_str()) * 3600); }
static bool wrong(u32 k, u32& told) {   // numbers that cannot be
    bool any = false; bench::each([&](bench::Door d, u32 i, const char* f, f64 v) { bool nan = !std::isfinite(v), out = f[0] == 'p' && f[1] == '.' && ((f[2] == 'y') ? v < -150 || v > 1500 : std::fabs(v) > 1100); if (nan || out) { any = true; if (told++ < 12) printf("   step %u: %s[%u].%s = %g %s\n", k, bench::doorName[d], i, f, v, nan ? "is not a number" : "is outside the world"); } }); return any;
}
static int run(std::vector<std::string> a) { std::vector<char*> v; for (auto& s : a) v.push_back(s.data()); v.push_back(nullptr); pid_t p = fork(); if (!p) { execv(self.c_str(), v.data()); _exit(9); } int st = 0; waitpid(p, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 100 + WTERMSIG(st); }
static std::vector<std::string> more(std::initializer_list<std::string> first, std::initializer_list<const char*> without) { std::vector<std::string> a{self}; for (auto& s : first) a.push_back(s); for (auto& [k, v] : opts) { bool skip = false; for (auto w : without) skip |= k == w; if (!skip) a.push_back("--" + k + "=" + v); } return a; }
// ---- checks
static int trace() {
    show_ = opt("show") == "1"; begin(); Hand h((u32)atoi(opt("seed", "1").c_str()), opt("pad", "walk")); Input in; in.pad.on = true; std::string from = opt("load"); if (!from.empty()) { std::vector<u8> b; if (!readFile(from, b) || !game::load(b)) { say(false, "cannot load %s", from.c_str()); return 1; } }
    std::vector<u8> out; u32 steps = minutes("2"), told = 0; long dump = atol(opt("dump", "-1").c_str()), sleep = atol(opt("sleep", "-1").c_str()); auto put = [&] { auto x = bench::hashes(); auto* p = (const u8*)&x; out.insert(out.end(), p, p + sizeof x); }; put();
    auto dumpNow = [&] { FILE* f = fopen(opt("out").append(".txt").c_str(), "w"); if (!f) return; for (auto& v : bench::values()) fprintf(f, "%s[%u].%s %.9g\n", bench::doorName[v.door], v.index, v.field, v.v); fclose(f); }; if (dump == 0) dumpNow();
    for (u32 k = 1; k <= steps; k++) { h.step(k, in); if ((long)k == sleep) { app::suspend(); std::this_thread::sleep_for(std::chrono::milliseconds(120)); app::resume(); } one(in); put(); if ((long)k == dump) dumpNow(); if (k % 60 == 0) wrong(k, told); } if (told) say(false, "%u numbers that cannot be", told);
    return writeFile(opt("out"), out) ? bad : 1;
}
static bool firstDifference(const std::string& a, const std::string& b, u32& step, std::string& doors, u32& steps) {
    std::vector<u8> x, y; if (!readFile(a, x) || !readFile(b, y) || x.empty()) { doors = "a trace is missing"; step = 0; steps = 0; return true; } steps = u32(std::min(x.size(), y.size()) / sizeof(bench::Hashes)); auto* p = (const bench::Hashes*)x.data(); auto* q = (const bench::Hashes*)y.data();
    for (u32 i = 0; i < steps; i++) if (!(p[i] == q[i])) { step = i; for (u32 d = 0; d < bench::Doors; d++) if (p[i].h[d] != q[i].h[d]) doors += std::string(doors.empty() ? "" : ", ") + bench::doorName[d]; return true; } return x.size() != y.size();
}
static u32 differences(const std::string& a, const std::string& b, u32 most) { std::vector<u8> x, y; readFile(a, x); readFile(b, y); std::istringstream f(std::string(x.begin(), x.end())), g(std::string(y.begin(), y.end())); std::string l, m; u32 n = 0; while (std::getline(f, l) && std::getline(g, m)) if (l != m && n++ < most) printf("     %-34s | %s\n", l.c_str(), m.substr(m.find(' ') + 1).c_str()); return n; }
static int twice(const char* why, std::initializer_list<std::string> first, std::initializer_list<std::string> second) {
    std::string a = inf.write + what + "-a.trace", b = inf.write + what + "-b.trace"; auto play = [&](const std::string& out, std::initializer_list<std::string> how, long dump) { auto v = more({"trace", "--out=" + out, "--dump=" + std::to_string(dump), "--write=" + inf.write + (out == a ? "a/" : "b/")}, {"out", "dump", "write", "workers"}); v.insert(v.end(), how); return run(v); };
    std::filesystem::remove(a); std::filesystem::remove(b); int r = play(a, first, -1), q = play(b, second, -1); if (r > 1 || q > 1) { say(false, "a game ended with %d and %d", r, q); return 1; } u32 step = 0, steps = 0; std::string doors; if (!firstDifference(a, b, step, doors, steps)) { say(true, "%s: %u steps, all doors the same", why, steps - 1); return 0; }
    say(false, "%s: differ from step %u of %u on: %s", why, step, steps - 1, doors.c_str()); play(a, first, step); play(b, second, step); printf("   first | second at step %u:\n", step); u32 n = differences(a + ".txt", b + ".txt", 14); printf("   %u numbers differ%s\n", n, n ? "" : " (not again: it is a matter of luck, look for a race)"); return 1;
}
static std::vector<bench::Value> goOn(Hand h, u32 from, u32 n, std::vector<bench::Value>* first = nullptr) { Input in; in.pad.on = true; for (u32 k = 0; k < n; k++) { h.step(from + k, in); one(in); if (!k && first) *first = bench::values(); } return bench::values(); }
static u32 compare(const char* when, const std::vector<bench::Value>& a, const std::vector<bench::Value>& b, f64 near_) {
    u32 n = 0, told = 0; f64 worst[bench::Doors]{}; if (a.size() != b.size()) { printf("   %s: %zu numbers became %zu\n", when, a.size(), b.size()); n++; std::map<std::string, i64> c; for (auto& v : a) c[bench::doorName[v.door]]++; for (auto& v : b) c[bench::doorName[v.door]]--; for (auto& [k, v] : c) if (v) printf("     %s: %+lld\n", k.c_str(), -(long long)v); }
    size_t i = 0, j = 0; while (i < a.size() && j < b.size()) { auto &x = a[i], &y = b[j]; if (x.door != y.door || x.index != y.index || strcmp(x.field, y.field)) { if (x.door < y.door || (x.door == y.door && x.index <= y.index && a.size() > b.size())) i++; else j++; continue; } if (a.size() != b.size() && x.door == bench::DBodies) { i++; j++; continue; } /* one body more shifts the whole list */ f64 d = std::fabs(x.v - y.v), t = near_ * std::max(1., std::fabs(x.v) * .001); worst[x.door] = std::max(worst[x.door], d); if (!(d <= t)) { n++; if (told++ < 14) printf("   %s: %s[%u].%s was %g, is %g\n", when, bench::doorName[x.door], x.index, x.field, x.v, y.v); } i++; j++; }
    printf("   %s: %u differ. Largest:", when, n); for (u32 d = 0; d < bench::Doors; d++) if (worst[d] > near_) printf(" %s %.3g", bench::doorName[d], worst[d]); puts(""); return n;
}
static int saveload() {
    std::string file = opt("take"); u32 seed = (u32)atoi(opt("seed", "1").c_str()), mid = minutes("1"), then = 600; Hand h(seed, opt("pad", "walk")); if (file.empty()) begin(); Input in; in.pad.on = true; for (u32 k = 1; k <= mid; k++) { h.step(k, in); if (file.empty()) one(in); }
    if (file.empty()) { f64 t = clk::now(); auto blob = game::save(); f64 ms = (clk::now() - t) * 1e3; auto at0 = bench::values(); auto again = game::save(); writeFile(inf.write + "bench.sav", blob); printf("   save: %zu bytes, %.1f ms%s\n", blob.size(), ms, blob == again ? "" : ", two saves at once are not the same bytes (gaps between fields?)");
        std::vector<bench::Value> first; auto on = goOn(h, mid + 1, then, &first); t = clk::now(); if (!game::load(blob)) { say(false, "does not load"); return 1; } printf("   load: %.2f s\n", clk::now() - t); u32 a = compare("at once after loading", at0, bench::values(), 1e-3), b = compare("one step later", first, [&] { std::vector<bench::Value> f; auto x = goOn(h, mid + 1, then, &f); on.swap(x); /* on = after loading, x = went on */ compare("10 s later (information)", x, on, .05); return f; }(), .02); say(!a && !b, "%u numbers are not back after loading, %u after one step", a, b); }
    return bad;
}
static void stats(const std::vector<f32>& all, const char* n) { auto s = all; std::sort(s.begin(), s.end()); if (s.empty()) return; auto q = [&](f64 p) { return s[std::min(s.size() - 1, size_t(p * f64(s.size())))]; }; printf("   %s: half under %.2f ms, 95%% %.2f, 99%% %.2f, 99.9%% %.2f, longest %.2f\n", n, q(.5), q(.95), q(.99), q(.999), s.back()); }
static int longRun() {
    begin(); Hand h((u32)atoi(opt("seed", "1").c_str()), opt("pad", "walk")); Input in; in.pad.on = true; u32 steps = minutes("30"), told = 0; f64 limit = atof(opt("seconds", "900").c_str()), began = clk::now(), rssAt = 0, heapAt = 0; std::vector<f32> wall, busy; wall.reserve(steps); busy.reserve(steps); u64 newsAt = 0; std::vector<f32> was, sum, top; struct Long { f32 ms; u32 step; std::string who; }; std::vector<Long> longest; f64 lastSay = clk::now(); u32 k = 1, dead = 0;
    for (; k <= steps && clk::now() - began < limit; k++) {
        h.step(k, in); auto& c = game::costs(); was.resize(c.size()); sum.resize(c.size()); top.resize(c.size()); for (size_t i = 0; i < c.size(); i++) was[i] = c[i].ms; u64 n0 = news; f64 a = clk::now(), p = cpu(); one(in); f32 w = f32((clk::now() - a) * 1e3), b = f32((cpu() - p) * 1e3); wall.push_back(w); busy.push_back(b); if (k > 600) newsAt += news - n0;
        std::string who; f32 most = 0; for (size_t i = 0; i < c.size() && i < was.size(); i++) { f32 ms = (c[i].ms - was[i]) * 10 + was[i]; sum[i] += ms; top[i] = std::max(top[i], ms); if (ms > most) { most = ms; who = c[i].name; } }
        if (longest.size() < 12 || w > longest.back().ms) { char t[90]; snprintf(t, sizeof t, "%s %.1f", who.c_str(), most); longest.push_back({w, k, t}); std::sort(longest.begin(), longest.end(), [](auto& x, auto& y) { return x.ms > y.ms; }); if (longest.size() > 12) longest.pop_back(); }
        if (k == 1800) { rssAt = f64(plat::memoryUsed()) / 1048576; heapAt = heapMB(); } if (k % 30 == 0 && wrong(k, told) && told > 400) break; if (opts.count("bot")) continue; if (!dead && player::me().dead) { dead = k; printf("   the player is dead at minute %.1f\n", k / 3600.); } if (dead && k > dead + 600) { game::startMission(W.seed + 1, W.hard); mission::leaveVan(); dead = 0; }
        if (quits) break; if (clk::now() - lastSay > 20) { lastSay = clk::now(); printf("   minute %.1f of the game, %.0f s: %.0f MB, heap %.1f MB, at %.0f,%.0f alarm %d\n", k / 3600., clk::now() - began, plat::memoryUsed() / 1048576., heapMB(), player::me().p.x, player::me().p.z, (int)W.alarm); fflush(stdout); }
    }
    stats(wall, "step, by the clock"); stats(busy, "step, main thread working"); puts("   parts, mean and longest:"); auto& c = game::costs(); std::vector<size_t> o; for (size_t i = 0; i < c.size() && i < sum.size(); i++) o.push_back(i); std::sort(o.begin(), o.end(), [&](size_t a, size_t b) { return sum[a] > sum[b]; }); for (size_t i : o) if (sum[i] / f32(k) > .005f || top[i] > 1) printf("     %-14s %7.3f %8.2f\n", c[i].name, sum[i] / f32(k), top[i]);
    puts("   longest steps:"); for (auto& l : longest) printf("     %7.1f ms at step %u (%.1f min): %s\n", l.ms, l.step, l.step / 3600., l.who.c_str());
    f64 grow = k > 1800 ? heapMB() - heapAt : 0, rss = k > 1800 ? f64(plat::memoryUsed()) / 1048576 - rssAt : 0, min = std::max(1u, k - 1800) / 3600.; std::sort(busy.begin(), busy.end()); say(!told && grow / min < .5, "%.1f minutes in %.0f s; %u wrong numbers; heap %+.2f MB (%.3f a minute), process %+.1f MB; %.1f times operator new a step", (k - 1) / 3600., clk::now() - began, told, grow, grow / min, rss, f64(newsAt) / std::max(1u, k - 600)); return bad;
}
static int alloc() {
    begin(); Hand h((u32)atoi(opt("seed", "1").c_str()), opt("pad", "walk")); Input in; in.pad.on = true; void* t[4]; backtrace(t, 4); u32 warm = 600, steps = minutes("1"); for (u32 k = 1; k <= warm; k++) { h.step(k, in); one(in); } u64 n0 = news, b0 = newBytes; u32 with = 0; for (u32 k = 1; k <= steps; k++) { h.step(warm + k, in); u64 a = news; sites = true; one(in); sites = false; with += news != a; } u64 n = news - n0, by = newBytes - b0;
    std::sort(table, table + tableUsed, [](const Site& a, const Site& b) { return a.count > b.count; }); std::map<std::string, std::vector<u64>> lines; Dl_info di{}; dladdr((void*)&alloc, &di); std::vector<std::string> order;
    for (u32 i = 0; i < tableUsed && i < 160; i++) { char cmd[900]; int at = snprintf(cmd, sizeof cmd, "addr2line -Cfie %s", self.c_str()); for (int k = 2; k < table[i].n; k++) at += snprintf(cmd + at, sizeof cmd - (size_t)at, " %#zx", (size_t)((u8*)table[i].pc[k] - (u8*)di.dli_fbase - 1)); FILE* p = popen(cmd, "r"); char fn[600], ln[600]; std::string us; while (p && fgets(fn, sizeof fn, p) && fgets(ln, sizeof ln, p)) { std::string l = ln; auto s = l.find("/src/"); if (s == l.npos || l.find("/ext/") != l.npos || l.find("jobs.") != l.npos) continue; l = l.substr(s + 1); while (!l.empty() && (l.back() == '\n' || l.back() == ')')) l.pop_back(); auto d = l.find(" (disc"); if (d != l.npos) l.resize(d); std::string f = fn; f = f.substr(0, std::min(f.find('('), f.size())); while (!f.empty() && f.back() == '\n') f.pop_back(); if (f.size() > 60) f.resize(60); us = l + "  " + f; break; } if (p) pclose(p); if (us.empty()) us = "(elsewhere)"; auto& e = lines[us]; if (e.empty()) { e = {0, 0}; order.push_back(us); } e[0] += table[i].count; e[1] += table[i].bytes; }
    std::sort(order.begin(), order.end(), [&](auto& a, auto& b) { return lines[a][0] > lines[b][0]; }); for (size_t i = 0; i < order.size() && i < 30; i++) printf("   %8.2f a step %9.0f bytes a step  %s\n", f64(lines[order[i]][0]) / steps, f64(lines[order[i]][1]) / steps, order[i].c_str());
    say(n == 0, "%.1f times a step (%.0f bytes a step), in %u of %u steps, from %u places", f64(n) / steps, f64(by) / steps, with, steps, tableUsed); return bad;
}
static int again() {
    begin(); Hand h(1, "walk"); Input in; in.pad.on = true; f64 heap2 = 0, rss2 = 0, slow = 0; size_t num = 0; for (u32 i = 0; i < 10; i++) { f64 t = clk::now(); if (i % 2) mission::restart(i % 4 == 1); else { game::startMission(W.seed, W.hard); mission::leaveVan(); } f64 s = clk::now() - t; slow = std::max(slow, s); for (u32 k = 0; k < 120; k++) { h.step(k, in); one(in); } size_t n = bench::values().size(); f64 m = heapMB(), r = plat::memoryUsed() / 1048576.; printf("   start %u (%s): %.2f s, heap %.1f MB, process %.0f MB, %zu numbers\n", i + 1, i % 2 ? "restart" : "startMission", s, m, r, n); if (i == 3) heap2 = m, rss2 = r, num = n; if (i == 9) say(m - heap2 < 3 && slow < 3, "10 starts, slowest %.2f s; from the 4th to the 10th: heap %+.1f MB, process %+.1f MB, numbers %zu -> %zu", slow, m - heap2, r - rss2, num, n); } return bad;
}
static int mad() {
    begin(false); Hand h((u32)atoi(opt("seed", "1").c_str()), "wild"); Input in; in.pad.on = true; u32 steps = minutes("10"), told = 0, started = 0, inGame = 0; f64 limit = atof(opt("seconds", "300").c_str()), began = clk::now(), worst = 0; std::map<int, u32> seenAt; u32 k = 0; bool was = false;
    for (; k < steps && clk::now() - began < limit; k++) { h.step(k, in); f64 a = cpu(); app::frame(in, 1. / 60); worst = std::max(worst, cpu() - a); seenAt[(int)ui::screen()]++; bool on = game::running(); started += on && !was; was = on; inGame += on && !ui::blocks(); if (on && k % 60 == 0) wrong(k, told); if (k % 1200 == 1199 && !on) { game::startMission(k, Hard(h.r.below(4))); ui::close(); } if (k % 3000 == 2999) ui::close(); }
    printf("   screens seen:"); for (auto& [s, n] : seenAt) printf(" %d:%u", s, n); say(!told && k == steps, "%.1f minutes, %.0f%% of them playing, %u wrong numbers, %u times quit, longest picture %.0f ms", k / 3600., 100. * inGame / std::max(1u, k), told, quits, worst * 1e3); return bad;
}
static int torn() {
    begin(); Hand h(3, "walk"); Input in; in.pad.on = true; for (u32 k = 1; k <= 300; k++) { h.step(k, in); one(in); } auto good = game::save(); Rng r(5); u32 n = (u32)atoi(opt("tries", "40").c_str()), took = 0, told = 0; f64 slow = 0;
    for (u32 i = 0; i < n; i++) { auto b = good; std::string how; if (i % 3 == 0) { b.resize(r.below((u32)b.size())); how = "cut to " + std::to_string(b.size()); } else { u32 m = i % 3 == 1 ? 1 : 1 + r.below(200); how = std::to_string(m) + " bytes wrong"; for (u32 k = 0; k < m; k++) b[r.below((u32)b.size())] = (u8)r.u(); } printf("   try %u: %s\n", i, how.c_str()); fflush(stdout); f64 t = clk::now(); if (game::load(b)) { took++; for (u32 k = 0; k < 20; k++) { h.step(400 + k, in); one(in); } u32 q = 0; if (wrong(i, q)) told++; } slow = std::max(slow, clk::now() - t); }
    say(true, "%u broken saves of %zu bytes: %u loaded and played on, %u of these with impossible numbers, slowest %.1f s", n, good.size(), took, told, slow); return bad;
}
int main(int argc, char** argv) {
    self = std::filesystem::read_symlink("/proc/self/exe"); std::vector<std::string> plain; for (int i = 1; i < argc; i++) { std::string a = argv[i]; if (a.rfind("--", 0)) { plain.push_back(a); continue; } auto e = a.find('='); opts[a.substr(2, e == a.npos ? a.npos : e - 2)] = e == a.npos ? "1" : a.substr(e + 1); } what = plain.empty() ? "" : plain[0];
    auto slash = [](std::string s) { return s.empty() || s.back() == '/' ? s : s + "/"; }; inf.data = slash(opt("data", ".")); inf.write = slash(opt("write", "/tmp/lf_bench")); inf.machine = "bench"; inf.threads = 6; std::filesystem::create_directories(inf.write); opts["nogpu"] = "1"; int r = 2;
    if (what == "compare") { u32 s, n; std::string d; bool x = plain.size() < 3 || firstDifference(plain[1], plain[2], s, d, n); printf(x ? "differ from step %u on: %s\n" : "the same\n", s, d.c_str()); return x; }
    if (what != "same" && what != "sleep") lg::open(inf.write + "log.txt");
    if (what == "trace") r = trace(); else if (what == "same") r = twice("5 threads and sound, 1 thread with pictures, silent", {"--workers=5"}, {"--workers=1", "--show=1", "--mix=0"}); else if (what == "sleep") r = twice("with and without suspending", {"--workers=4"}, {"--workers=4", "--sleep=900"});
    else if (what == "saveload") r = saveload(); else if (what == "long") r = longRun(); else if (what == "alloc") r = alloc(); else if (what == "again") r = again(); else if (what == "mad") r = mad(); else if (what == "torn") r = torn(); else puts("lf_bench same | saveload | long | alloc | again | mad | torn | sleep | trace | compare   (see the top of tests/bench/bench.cpp)");
    mixStop(); r |= bad;
    lg::flush(); fflush(stdout); fflush(stderr); std::_Exit(r);
}
