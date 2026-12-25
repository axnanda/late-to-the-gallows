// Host without a screen: draws into a texture, writes PNG files, plays input from a script, and can run as fast as the machine allows with a fixed step.
//   --places=FILE: many pictures in one run, one line each:  out.png frames hour option=value ...   (options cam and by, as on the command line); also out-1.png, the picture before the last one (tools/tour.py). pass=SECONDS: so much is played before the first picture without drawing (says the time per step)
//   livefree --data=DIR --write=DIR [--size=1280x720] [--frames=120] [--dt=0.0166667] [--shot=out.png] [--every=N] [--from=N] [--script=in.txt] [--wav=out.wav] [--nogpu] [any option the game reads]
// Script: lines "<second> <what>": "1.5 +A", "1.6 -A" (pad buttons A B X Y Up Down Left Right LB RB L3 R3 Menu View, or key:W), "2 L 0 1" (left stick), "2 R .3 0", "2 LT 1", "3 RT 0", "4 mouse 10 0", "9 quit".
#include "platform.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../core/here.h"
#include "../probe/probe.h"
#include "../rhi/d3d.h"
#include "../rhi/gpu.h"
#include "../sky/sky.h"
#include "../matter/matter.h"
#include "../deep/deep.h"
#include "../land/land.h"
#include "../game/game.h"
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <map>
#include <sstream>
#include <thread>
#include <csignal>
#include <execinfo.h>
#include <unistd.h>
#include <zlib.h>
static std::map<std::string, std::string> opts; static plat::Info inf; static bool over;
namespace plat {
const Info& info() { return inf; } void rumble(const Rumble&) {} void quit() { over = !opts.count("monkey"); /* it presses "leave" too */ } void status(const char*, f32) {}
u64 memoryUsed() { FILE* f = fopen("/proc/self/statm", "r"); long a = 0, b = 0; if (f) { if (fscanf(f, "%ld %ld", &a, &b) != 2) b = 0; fclose(f); } return u64(b) * 4096; } u64 memoryLimit() { return 5120ull << 20; }
std::string option(const char* n, const char* o) { auto i = opts.find(n); return i == opts.end() ? o : i->second; }
void askText(const char*, const std::string& now, void (*done)(void*, const std::string&), void* who) { done(who, option("text", now.c_str())); }
}
static bool png(const std::string& path, u32 w, u32 h, const u8* rgba) {
    std::vector<u8> raw; raw.reserve((w * 3 + 1) * h); for (u32 y = 0; y < h; y++) { raw.push_back(0); for (u32 x = 0; x < w; x++) for (int c = 0; c < 3; c++) raw.push_back(rgba[(y * w + x) * 4 + c]); }
    uLongf n = compressBound(raw.size()); std::vector<u8> z(n); compress2(z.data(), &n, raw.data(), raw.size(), 4); FILE* f = fopen(path.c_str(), "wb"); if (!f) return false; auto be = [](u8* p, u32 v) { p[0] = u8(v >> 24); p[1] = u8(v >> 16); p[2] = u8(v >> 8); p[3] = u8(v); };
    auto part = [&](const char* t, const u8* d, u32 l) { u8 b[4]; be(b, l); fwrite(b, 1, 4, f); fwrite(t, 1, 4, f); if (l) fwrite(d, 1, l, f); u32 c = (u32)crc32(0, (const u8*)t, 4); if (l) c = (u32)crc32(c, d, l); be(b, c); fwrite(b, 1, 4, f); };
    fwrite("\x89PNG\r\n\x1a\n", 1, 8, f); u8 h13[13]; be(h13, w); be(h13 + 4, h); h13[8] = 8; h13[9] = 2; h13[10] = h13[11] = h13[12] = 0; part("IHDR", h13, 13); part("IDAT", z.data(), (u32)n); part("IEND", nullptr, 0); return fclose(f) == 0;
}
struct Off : gpu::Surface { gpu::Tex t[3]; ID3D12Resource* r[3]{}; u32 n = 0; ID3D12Resource* back(u32 i) override { return r[i]; } u32 current() override { return n % count; } void present() override { n++; } };
// A fall says where: the part of the step, the pass, and the calls as offsets (tools/calls.sh turns them into lines)
static void fell(int sig) { signal(sig, SIG_DFL); fflush(stdout); char t[400]; int n = snprintf(t, sizeof t, "CRASH: signal %d%s; step \"%s\", pass \"%s\", scene %u\nCALLS:\n", sig, jobs::isMain() ? " on the main thread" : "", here::part.load(), here::pass.load(), here::scene.load()); if (n > 0 && write(2, t, (size_t)n)) {} void* a[48]; int k = backtrace(a, 48); backtrace_symbols_fd(a, k, 2); raise(sig); }
struct Step { f64 at; std::vector<std::string> w; };
int main(int argc, char** argv) {
#if !defined(LF_SAN_address) && !defined(LF_SAN_thread)
    { void* a[2]; backtrace(a, 2); for (int s : {SIGSEGV, SIGABRT, SIGFPE, SIGILL, SIGBUS}) signal(s, fell); }
#endif
    for (int i = 1; i < argc; i++) { std::string a = argv[i]; if (a.rfind("--", 0)) continue; auto e = a.find('='); opts[a.substr(2, e == a.npos ? a.npos : e - 2)] = e == a.npos ? "1" : a.substr(e + 1); }
    auto slash = [](std::string s) { return s.empty() || s.back() == '/' ? s : s + "/"; }; inf.data = slash(plat::option("data", ".")); inf.write = slash(plat::option("write", "/tmp/livefree")); inf.machine = "test machine"; std::filesystem::create_directories(inf.write); lg::open(inf.write + "log.txt");
    inf.threads = std::min(6u, std::max(2u, std::thread::hardware_concurrency())); pack::open(inf.data); jobs::start(u32(std::stoi(plat::option("workers", std::to_string(inf.threads - 1).c_str()))));
    Off s; if (sscanf(plat::option("size", "1280x720").c_str(), "%ux%u", &s.w, &s.h) != 2) s.w = 1280, s.h = 720; bool gfx = plat::option("nogpu").empty(); s.fmt = gpu::Fmt::RGBA8;
    if (gfx) { setenv("VKD3D_SHADER_CACHE_PATH", inf.write.c_str(), 0); if (!gpu::start()) FATAL("no graphics"); D3D12_HEAP_PROPERTIES hp{D3D12_HEAP_TYPE_DEFAULT, D3D12_CPU_PAGE_PROPERTY_UNKNOWN, D3D12_MEMORY_POOL_UNKNOWN, 0, 0}; D3D12_RESOURCE_DESC d{}; d.Dimension = D3D12_RESOURCE_DIMENSION_TEXTURE2D; d.Width = s.w; d.Height = s.h; d.DepthOrArraySize = d.MipLevels = 1; d.Format = DXGI_FORMAT_R8G8B8A8_UNORM; d.SampleDesc.Count = 1; d.Flags = D3D12_RESOURCE_FLAG_ALLOW_RENDER_TARGET; D3D12_CLEAR_VALUE cv{}; cv.Format = d.Format; for (auto& r : s.r) CHECK(SUCCEEDED(gpu::device()->CreateCommittedResource(&hp, D3D12_HEAP_FLAG_NONE, &d, D3D12_RESOURCE_STATE_COMMON, &cv, IID_PPV_ARGS(&r)))); gpu::setSurface(&s); }
    std::vector<Step> script; if (auto p = plat::option("script"); !p.empty()) { std::vector<u8> b; CHECK(readFile(p, b), "%s", p.c_str()); std::istringstream f(std::string(b.begin(), b.end())); std::string l; while (std::getline(f, l)) { std::istringstream g(l); Step t; std::string w; if (!(g >> t.at)) continue; while (g >> w) t.w.push_back(w); script.push_back(t); } }
    static const std::map<std::string, u32> names{{"A", PadA}, {"B", PadB}, {"X", PadX}, {"Y", PadY}, {"Up", PadUp}, {"Down", PadDown}, {"Left", PadLeft}, {"Right", PadRight}, {"LB", PadLB}, {"RB", PadRB}, {"L3", PadL3}, {"R3", PadR3}, {"Menu", PadMenu}, {"View", PadView}};
    static const std::map<std::string, u8> keyNames{{"Esc", KeyEsc}, {"Tab", KeyTab}, {"Enter", KeyEnter}, {"Shift", KeyShift}, {"Ctrl", KeyCtrl}, {"Alt", KeyAlt}, {"Space", KeySpace}, {"MouseL", KeyMouseL}, {"MouseR", KeyMouseR}, {"Up", KeyUp}, {"Down", KeyDown}, {"Left", KeyLeft}, {"Right", KeyRight}};
    bool probing = plat::option("probe") == "1"; if (probing) probe::start(); else app::start(); Input in; in.pad.on = true; f64 dt = std::stod(plat::option("dt", "0.016666667")), t = 0; long frames = std::stol(plat::option("frames", plat::option("bot").empty() && plat::option("monkey").empty() ? "60" : "99999999")), from = std::stol(plat::option("from", "0")), every = std::stol(plat::option("every", "0")); if (!plat::option("monkey").empty()) frames = long(std::stod(plat::option("minutes", "10")) * 60 / dt); size_t at = 0; std::string shot = plat::option("shot"), wav = plat::option("wav"); std::vector<f32> heard, piece; f64 soundDue = 0;
    auto told = [&](std::string path) { path.replace(path.size() - 3, 3, "tsv"); if (FILE* o = fopen(path.c_str(), "w")) { fprintf(o, "pass\tcorners\ttriangles\tafter clipping\tpixels\tthreads\n"); for (auto& c : gpu::counted()) fprintf(o, "%*s%s\t%llu\t%llu\t%llu\t%llu\t%llu\n", int(c.depth * 2), "", c.name, (unsigned long long)c.corners, (unsigned long long)c.triangles, (unsigned long long)c.shown, (unsigned long long)c.pixels, (unsigned long long)c.threads); fclose(o); } };   // --count=1: what each pass of the last picture of a place cost, in numbers that are the same on every machine
    auto save = [&](std::string path) { if (!gfx) return; u32 i = (s.n + s.count - 1) % s.count; gpu::setSurface(&s); auto num = [&](u32 k) { u32 keep = s.n; s.n = k; gpu::Tex b = gpu::backBuffer(); s.n = keep; return b; }; auto px = gpu::readNow(num(i)); if (!png(path, s.w, s.h, px.data())) WARN("cannot write %s", path.c_str()); else LOG("saved %s", path.c_str()); };
    struct Place { std::string shot; long n; f32 hour; std::vector<std::string> o; }; std::vector<Place> places; if (auto p = plat::option("places"); !p.empty()) { std::vector<u8> b; CHECK(readFile(p, b), "%s", p.c_str()); std::istringstream f(std::string(b.begin(), b.end())); std::string l, w; while (std::getline(f, l)) { std::istringstream g(l); Place q; if (!(g >> q.shot >> q.n >> q.hour)) continue; while (g >> w) q.o.push_back(w); places.push_back(q); } frames = 1 << 30; }
    size_t placeAt = 0; long placeK = 0;
    // --live=FOLDER (with --places): stays loaded after its pictures and waits for more. FOLDER/go: lines  =name value  (options) and lines of --places; shaders that have changed in FOLDER/shader are taken over. FOLDER/done says ready. Ends after five idle minutes. tools/live.sh does the rest
    const std::string live = plat::option("live"); static std::filesystem::file_time_type since = std::filesystem::file_time_type::clock::now(); static std::string liveAt; liveAt = live;
    auto nextPlaces = [&] { namespace fs = std::filesystem; std::error_code e; { std::vector<u8> one{'1'}; writeFile(live + "/done", one); } f64 from = clk::now(); while (!fs::exists(live + "/go", e)) { if (clk::now() - from > 300) return false; std::this_thread::sleep_for(std::chrono::milliseconds(100)); }
        std::vector<u8> b; readFile(live + "/go", b); fs::remove(live + "/go", e); places.clear(); placeAt = 0; std::istringstream f(std::string(b.begin(), b.end())); std::string l, w; while (std::getline(f, l)) { std::istringstream g(l); if (l[0] == '=') { std::string v; g >> w; std::getline(g >> std::ws, v); opts[w.substr(1)] = v; continue; } Place q; if (!(g >> q.shot >> q.n >> q.hour)) continue; while (g >> w) q.o.push_back(w); places.push_back(q); }
        auto now = fs::file_time_type::clock::now(); u32 n = gpu::remake([](const std::string& s) { std::error_code x; auto t = std::filesystem::last_write_time(liveAt + "/shader/" + s, x); return !x && t > since; }); since = now; LOG("live: %u pipelines made again, %u places", n, (u32)places.size()); return !places.empty(); };
    // --soundthread=1 (always with --monkey): the sound is mixed on a thread of its own as on the console, a piece of 10 ms about every millisecond, and thrown away. So the checkers of memory and threads see what a shot does to it
    std::atomic<bool> quiet{false}; std::thread ears; if (!probing && wav.empty() && plat::option("soundthread", plat::option("monkey").empty() ? "0" : "1") == "1") ears = std::thread([&] { static f32 out[960]; u32 bad = 0, n = 0; f64 slowest = 0; for (; !quiet; n++) { memset(out, 0, sizeof out); f64 a = clk::now(); app::sound(out, 480); slowest = std::max(slowest, clk::now() - a); for (f32 v : out) if (!(std::fabs(v) < 1e6f)) { if (bad++ < 5) WARN("sound: a piece without numbers in it"); break; } std::this_thread::sleep_for(std::chrono::milliseconds(1)); } LOG("sound: %u pieces of 10 ms, %u without numbers, slowest %.2f ms", n, bad, slowest * 1e3); });
    f64 began = clk::now(); long k = 0, loadedAt = 0; /* --from and --every count from the first picture of the loaded game */ for (; k < frames && !over; k++) {
        if (!places.empty() && game::running()) { auto& q = places[placeAt]; if (placeK == q.n - 1) { auto a = q.shot; a.insert(a.size() - 4, "-1"); save(a); if (plat::option("count") != "") gpu::countNext(); } if (placeK == q.n) { if (plat::option("count") != "") told(q.shot); save(q.shot); placeK = 0; if (++placeAt == places.size()) { if (live.empty() || !nextPlaces()) break; } } if (placeK == 0) { auto& r = places[placeAt]; opts.erase("cam"); opts.erase("by"); for (auto& o : r.o) if (auto e = o.find('='); e != o.npos) opts[o.substr(0, e)] = o.substr(e + 1); W.hour = r.hour; sky::setWeather(W.weather, 0);
                if (auto e = opts.find("pass"); e != opts.end()) { f64 secs = std::stod(e->second), worst = 0, all = 0; opts.erase(e); opts["blindly"] = "1"; int n = int(secs * 60); if (opts.count("holes")) for (auto& h : deep::holes()) LOG("hole at %.1f %.1f yaw %.2f half %.2f %.2f, below %.1f; land %.2f", h.x, h.z, h.yaw, h.hx, h.hz, h.below, land::height(h.x, h.z)); if (opts.count("holes")) for (f32 x = -66; x < -53; x += 1.5f) { std::string l; for (f32 z = 400; z < 415; z += 1.5f) { f32 g = land::height(x, z); auto hit = phys::ray({x, g + 1.2f, z}, {x, g - 30, z}, phys::World); char t[60]; snprintf(t, sizeof t, " %6.1f%c%c", hit ? hit.at.y - g : -99.f, deep::hole(x, z, g, 0) ? 'H' : '.', deep::below({x, g - 3, z}) ? 'v' : '.'); l += t; } LOG("floor x %.1f:%s", x, l.c_str()); } for (int i = 0; i < n; i++) { f64 a = clk::now(); app::frame(in, 1 / 60.); a = clk::now() - a; all += a; worst = std::max(worst, a); if (i % 60 == 59 || i == n - 1) { std::string dear; for (auto& c : game::costs()) if (c.ms > .3f) { char t[80]; snprintf(t, sizeof t, ", %s %.2f", c.name, c.ms); dear += t; } LOG("pass: to second %.1f: %.2f ms a step, longest %.2f%s", (i + 1) / 60.f, all * 1000 / (i % 60 + 1), worst * 1000, dear.c_str()); all = worst = 0; if (i == n - 1 || i % 300 == 299) LOG("pass: %s", matter::rubble().c_str()); } } opts.erase("blindly"); } } placeK++; }
        in.mouse = {}; in.typed.clear(); in.wheel = 0;
        for (; at < script.size() && script[at].at <= t; at++) { auto& w = script[at].w; if (w.empty()) continue; auto num = [&](size_t i) { return i < w.size() ? std::stof(w[i]) : 0.f; }; if (w[0] == "quit") over = true; else if (w[0] == "L") in.pad.l = {num(1), num(2)}; else if (w[0] == "R") in.pad.r = {num(1), num(2)}; else if (w[0] == "LT") in.pad.lt = num(1); else if (w[0] == "RT") in.pad.rt = num(1); else if (w[0] == "opt") opts[w[1]] = w.size() > 2 ? w[2] : ""; /* 3.5 opt third 1 : an option changes on the way */ else if (w[0] == "mouse") in.mouse = {num(1), num(2)}; else if (w[0] == "type") { for (size_t i = 1; i < w.size(); i++) in.typed += (i > 1 ? " " : "") + w[i]; }
            else if (w[0][0] == '+' || w[0][0] == '-') { bool d = w[0][0] == '+'; std::string n = w[0].substr(1); if (!n.rfind("key:", 0)) { n = n.substr(4); auto f = keyNames.find(n); in.keys[f != keyNames.end() ? f->second : (u8)n[0]] = d; in.padLast = false; } else if (auto f = names.find(n); f != names.end()) in.pad.buttons = d ? in.pad.buttons | f->second : in.pad.buttons & ~f->second; else WARN("script: %s?", n.c_str()); } else WARN("script: %s?", w[0].c_str()); }
        if (static const long sees = std::stol(plat::option("sees", "0")); sees > 0 && every > 0 && app::ready() && !probing) { const long d = k - loadedAt - from, q = d < 0 ? -d : (every - d % every) % every; opts["blindly"] = q < sees ? "1x" : "1"; }   // --sees=4 with --every=20: only the last four pictures before each one that is kept are drawn, the rest is played unseen
        if (probing) { if (!probe::frame(in, dt)) over = true; } else app::frame(in, dt); if (probing || app::ready()) t += dt; if (!probing && !app::ready()) { loadedAt = k + 1; if (clk::now() - began < 60) frames++; }    // --frames and the times of a script count from the moment all is loaded
        if (!wav.empty()) { soundDue += dt * 48000; u32 n = (u32)soundDue; soundDue -= n; piece.assign(n * 2, 0); app::sound(piece.data(), n); heard.insert(heard.end(), piece.begin(), piece.end()); }
        if (gfx && every > 0 && !shot.empty() && (probing || app::ready()) && k - loadedAt >= from && (k - loadedAt - from) % every == 0 && k + 1 < frames) { char n[40]; snprintf(n, sizeof n, "-%05ld.png", k - loadedAt); auto p = shot; if (p.size() > 4 && p.substr(p.size() - 4) == ".png") p.resize(p.size() - 4); save(p + n); }
    }
    f64 took = clk::now() - began; if (gfx && !shot.empty()) save(shot);
    if (!wav.empty()) { FILE* f = fopen(wav.c_str(), "wb"); if (f) { u32 n = u32(heard.size() * 2); u32 h[11] = {0x46464952, 36 + n, 0x45564157, 0x20746d66, 16, 0x00020001, 48000, 192000, 0x00100004, 0x61746164, n}; fwrite(h, 4, 11, f); for (f32 v : heard) { i16 s16 = i16(clampf(v, -1, 1) * 32767); fwrite(&s16, 2, 1, f); } fclose(f); } }
    quiet = true; if (ears.joinable()) ears.join(); if (!probing) app::stop(); if (gfx) gpu::stop(); LOG("%ld pictures in %.2f s (%.1f ms each)", k, took, k ? took * 1000 / f64(k) : 0.); jobs::stop(); lg::flush(); fflush(stdout); std::_Exit(0);
}
