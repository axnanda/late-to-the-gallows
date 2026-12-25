// Host for the console and for a Windows PC: a UWP program (the only kind a console in developer mode runs) without XAML and without a browser.
// Everything here is written to be read in a log afterwards: we never see the console ourselves. Files in LocalState (Device Portal, File explorer, LocalAppData, LiveFree.Native...):
//   log.txt (this run), log-1.txt, log-2.txt (the runs before), status.txt (where it is now), options.txt (yours: one name=value per line; options-help.txt tells which).
#if defined(_WIN32)
#include "platform.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../core/here.h"
#include "../probe/probe.h"
#include "../rhi/d3d.h"
#include "../rhi/gpu.h"
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <exception>
#include <filesystem>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#include <d3d12sdklayers.h>
#include <gamingdeviceinformation.h>
#include <xaudio2.h>
#include <xmmintrin.h>
#include <pmmintrin.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.ApplicationModel.h>
#include <winrt/Windows.ApplicationModel.Activation.h>
#include <winrt/Windows.ApplicationModel.Core.h>
#include <winrt/Windows.Devices.Input.h>
#include <winrt/Windows.Gaming.Input.h>
#include <winrt/Windows.Graphics.Display.h>
#include <winrt/Windows.Graphics.Display.Core.h>
#include <winrt/Windows.Storage.h>
#include <winrt/Windows.System.h>
#include <winrt/Windows.System.Profile.h>
#include <winrt/Windows.UI.Core.h>
#include <winrt/Windows.UI.Input.h>
#include <winrt/Windows.UI.Popups.h>
#include <winrt/Windows.UI.Text.Core.h>
#include <winrt/Windows.UI.ViewManagement.h>
extern "C" IMAGE_DOS_HEADER __ImageBase;
namespace wf = winrt::Windows::Foundation; namespace wm = winrt::Windows::ApplicationModel; namespace wc = winrt::Windows::ApplicationModel::Core; namespace wu = winrt::Windows::UI::Core; namespace wv = winrt::Windows::UI::ViewManagement; namespace wg = winrt::Windows::Gaming::Input; namespace wt = winrt::Windows::UI::Text::Core;

// ---- what the game may ask
static std::map<std::string, std::string> opts; static plat::Info inf; static std::string version = "?"; static std::atomic<u64> memNow{0}, memMax{5120ull << 20}; static std::atomic<bool> over{false};
static std::mutex statusMx; static char stage[120] = "starting"; static f32 stagePart; static std::atomic<bool> stageNew{true}; static std::atomic<u32> beat{0}; static std::atomic<int> where{0} /* 1: waiting for the screen, 2: handing a picture over */; static std::atomic<f32> msAvg{0}, msWorst{0};
static std::mutex rumbleMx; static Rumble rumbleWant;
namespace plat {
const Info& info() { return inf; }
void rumble(const Rumble& r) { std::lock_guard l(rumbleMx); rumbleWant = r; }
u64 memoryUsed() { return memNow; } u64 memoryLimit() { return memMax; }
std::string option(const char* n, const char* o) { auto i = opts.find(n); return i == opts.end() ? o : i->second; }
void quit() { if (!opts.count("monkey")) over = true; /* the monkey presses "leave" too */ }
void status(const char* what, f32 part) { bool other; { std::lock_guard l(statusMx); other = strcmp(stage, what) != 0; snprintf(stage, sizeof stage, "%s", what); stagePart = part; } if (other) { stageNew = true; LOG("stage: %s", what); } }
}
static std::string utf8(const winrt::hstring& s) { return winrt::to_string(s); }
static void writeStatus(const char* extra = "") { // small, whole, readable while the game runs
    char s[120]; f32 p; { std::lock_guard l(statusMx); memcpy(s, stage, sizeof s); p = stagePart; } char t[1700]; int n = snprintf(t, sizeof t, "stage: %s\r\npart: %.0f %%\r\nseconds: %.1f\r\nversion: %s\r\nmachine: %s\r\npictures: %llu\r\npicture ms: %.2f average, %.2f worst\r\nchip ms: %.2f\r\nmemory MB: %.0f of %.0f\r\nstep: %s\r\npass: %s\r\nlast line: %s\r\n%s", s, p * 100, clk::now(), version.c_str(), inf.machine.c_str(), (unsigned long long)gpu::frameNumber(), msAvg.load(), msWorst.load(), gpu::frameMs(), memNow / 1048576., memMax / 1048576., here::part.load(), here::pass.load(), lg::tail(0), extra);
    writeFile(inf.write + "status.txt", {(const u8*)t, (size_t)std::clamp(n, 0, (int)sizeof t - 1)});
}
static void readOptions(const std::string& path) {
    std::vector<u8> b; if (!readFile(path, b)) return; std::string line; b.push_back('\n'); size_t i = b.size() > 3 && b[0] == 0xef && b[1] == 0xbb ? 3 : 0;
    for (; i < b.size(); i++) { if (b[i] != '\n') { if (b[i] != '\r') line += (char)b[i]; continue; } size_t a = line.find_first_not_of(" \t-"); if (a != line.npos && line[a] != '#') { std::string s = line.substr(a); s.erase(s.find_last_not_of(" \t") + 1); size_t e = s.find('='); std::string n = s.substr(0, e); n.erase(n.find_last_not_of(" \t") + 1); std::string v = e == s.npos ? "1" : s.substr(std::min(s.size(), s.find_first_not_of(" \t", e + 1))); opts[n] = v; LOG("option %s = %s", n.c_str(), v.c_str()); } line.clear(); }
}
static const char* help = "# Copy this file to options.txt, take away the # in front of what you want, start the game again.\r\n#probe=1          measures the console (also: hold View while it starts); result in probe.json\r\n#times=1          every pass with its time in the log\r\n#showtimes=1      times of chip and processor on the screen (also: press both sticks in for a second and a half)\r\n#chain=1440       screen of 2560x1440 instead of 3840x2160 (or 1080)\r\n#scale=.6         inner size of the picture\r\n#crumbs=0         the chip does not note where it is\r\n#latency=1        1: quickest to react, 2: steadier (usual)\r\n#start=play       straight into the wood, for tests\r\n#seed=5\r\n#monkey=1         presses anything, everywhere, until it falls over\r\n";

// ---- Microsoft's checker of Direct3D (option layer=1, or 2 for the shaders too, only on a PC): what it says goes into our log, each kind twice at most
static std::atomic<ID3D12InfoQueue*> checker{nullptr}; static std::mutex checkerMx;
static void checkerSays() {
    auto* q = checker.load(); if (!q || !checkerMx.try_lock()) return; static std::map<int, u32> seen; std::vector<u8> b;
    for (UINT64 n = q->GetNumStoredMessages(), i = 0; i < n; i++) { SIZE_T size = 0; if (FAILED(q->GetMessage(i, nullptr, &size)) || !size) continue; b.resize(size); auto* m = (D3D12_MESSAGE*)b.data(); if (FAILED(q->GetMessage(i, m, &size)) || m->Severity > D3D12_MESSAGE_SEVERITY_WARNING || seen[(int)m->ID]++ >= 2) continue; std::string s(m->pDescription, m->DescriptionByteLength ? m->DescriptionByteLength - 1 : 0); for (size_t a = 0; a < s.size() && a < 1100; a += 220) WARN("%s %d %s: %s", a ? "   " : "D3D12", (int)m->ID, m->Severity == D3D12_MESSAGE_SEVERITY_WARNING ? "warning" : "ERROR", s.substr(a, 220).c_str()); }
    q->ClearStoredMessages(); checkerMx.unlock();
}
// ---- when something goes wrong: say it, then end. No dump, no destructors: the console's driver does not survive them after a hang.
static std::atomic<bool> ending{false};
[[noreturn]] static void die(u32 code) { TerminateProcess(GetCurrentProcess(), code); for (;;) Sleep(1000); }
static void stopped(const char* text) { if (ending.exchange(true)) for (;;) Sleep(1000); checkerSays(); std::string s = "STOPPED: " + std::string(text) + "\r\n"; { std::lock_guard l(statusMx); snprintf(stage, sizeof stage, "stopped"); } writeStatus(s.c_str()); lg::flush(); die(3); }
// Whose code is that? The name a library gives itself in its own table of exports, read from memory: most calls for this are not open to apps. Every read stays inside pages that are there.
static std::string whose(const void* at) {
    MEMORY_BASIC_INFORMATION m{}; if (!VirtualQuery(at, &m, sizeof m) || m.Type != MEM_IMAGE) return "no library"; auto* b = (const u8*)m.AllocationBase; char o[120];
    auto there = [&](size_t i, size_t n) { MEMORY_BASIC_INFORMATION q{}; return VirtualQuery(b + i, &q, sizeof q) && q.State == MEM_COMMIT && q.AllocationBase == b && !(q.Protect & (PAGE_NOACCESS | PAGE_GUARD)) && b + i + n <= (const u8*)q.BaseAddress + q.RegionSize; };
    if (b == (const u8*)&__ImageBase) snprintf(o, sizeof o, "LiveFree+%llx", (long long)((const u8*)at - b)); else { const char* name = "a library"; if (there(0, sizeof(IMAGE_DOS_HEADER))) { auto* d = (const IMAGE_DOS_HEADER*)b; if (d->e_magic == IMAGE_DOS_SIGNATURE && there(d->e_lfanew, sizeof(IMAGE_NT_HEADERS64))) { auto* n = (const IMAGE_NT_HEADERS64*)(b + d->e_lfanew); auto& x = n->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXPORT]; if (x.VirtualAddress && there(x.VirtualAddress, sizeof(IMAGE_EXPORT_DIRECTORY))) { u32 w = ((const IMAGE_EXPORT_DIRECTORY*)(b + x.VirtualAddress))->Name; if (w && there(w, 64)) name = (const char*)b + w; } } } snprintf(o, sizeof o, "%.60s+%llx", name, (long long)((const u8*)at - b)); }
    return o;
}
static LONG WINAPI crashed(EXCEPTION_POINTERS* e) {
    static std::atomic<bool> once{false}; if (once.exchange(true)) for (;;) Sleep(1000); auto* r = e->ExceptionRecord; if (r->ExceptionCode == EXCEPTION_STACK_OVERFLOW) { WARN("CRASH: the stack is full, thread %u", (unsigned)GetCurrentThreadId()); stopped("stack full"); } const u8* base = (const u8*)&__ImageBase; auto off = [&](const void* p) { return (long long)((const u8*)p - base); };
    WARN("CRASH: %08x at LiveFree+%llx, thread %u%s", (unsigned)r->ExceptionCode, off(r->ExceptionAddress), (unsigned)GetCurrentThreadId(), jobs::isMain() ? " (main)" : ""); char say[300]; snprintf(say, sizeof say, "crash %08x at LiveFree+%llx in step \"%s\", pass \"%s\"%s, scene %u", (unsigned)r->ExceptionCode, off(r->ExceptionAddress), here::part.load(), here::pass.load(), jobs::isMain() ? "" : " (on another thread)", here::scene.load()); if (r->ExceptionCode == EXCEPTION_ACCESS_VIOLATION && r->NumberParameters >= 2) WARN("  %s address %llx", r->ExceptionInformation[0] ? "writing to" : "reading from", (unsigned long long)r->ExceptionInformation[1]);
    void* a[40]; USHORT n = RtlCaptureStackBackTrace(0, 40, a, nullptr); std::string s; char t[40]; for (USHORT i = 0; i < n; i++) { snprintf(t, sizeof t, " %llx", off(a[i])); s += t; } WARN("  calls (LiveFree+, see LiveFree.map):%s", s.c_str()); std::string w = whose(r->ExceptionAddress), last = w.substr(0, w.find('+')); WARN("  it fell in %s", w.c_str()); s.clear(); for (USHORT i = 0; i < n; i++) { std::string x = whose(a[i]), who = x.substr(0, x.find('+')); if (who != last || i == 0) s += " " + x, last = who; } WARN("  libraries on the way:%s", s.c_str()); stopped(say); return EXCEPTION_EXECUTE_HANDLER;
}
[[noreturn]] static void uncaught() { try { if (auto e = std::current_exception()) std::rethrow_exception(e); WARN("ended without an exception"); } catch (const winrt::hresult_error& e) { WARN("EXCEPTION of Windows: %08x %s", (unsigned)e.code(), utf8(e.message()).c_str()); } catch (const std::exception& e) { WARN("EXCEPTION: %s", e.what()); } catch (...) { WARN("EXCEPTION of unknown kind"); } stopped("exception"); die(4); }

// ---- the screen: 3840x2160, three pictures, never torn, never larger. Whatever the console refuses, the next smaller thing is tried.
struct Screen final : gpu::Surface {
    IDXGISwapChain3* chain = nullptr; HANDLE ready = nullptr; ID3D12Resource* r[3]{}; u32 late = 0; bool waitable = false;
    ID3D12Resource* back(u32 i) override { return r[i]; }
    u32 current() override { return chain->GetCurrentBackBufferIndex(); }
    void present() override { where = 2; HRESULT h = chain->Present(1, 0); where = 0; if (FAILED(h)) { WARN("Present gave %08x", (unsigned)h); gpu::giveUp("Present"); } }
    void wait() { if (!ready) return; where = 1; DWORD x = WaitForSingleObjectEx(ready, 1000, FALSE); where = 0; if (x != WAIT_OBJECT_0 && late++ < 20) WARN("the screen took no picture for a second (%u)", (unsigned)x); }
    bool open(IDXGIFactory4* f, IUnknown* window, U2 want) {
        U2 sizes[4] = {want, {2560, 1440}, {1920, 1080}, {0, 0}}; u32 latency = (u32)std::clamp(atoi(plat::option("latency", "2").c_str()), 1, 3); count = 3; fmt = gpu::Fmt::RGBA8;
        for (auto s : sizes) { if (!s.x || s.x > want.x) continue; for (UINT flags : {(UINT)DXGI_SWAP_CHAIN_FLAG_FRAME_LATENCY_WAITABLE_OBJECT, 0u}) {
            DXGI_SWAP_CHAIN_DESC1 d{}; d.Width = s.x; d.Height = s.y; d.Format = DXGI_FORMAT_R8G8B8A8_UNORM; d.SampleDesc.Count = 1; d.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT; d.BufferCount = count; d.Scaling = DXGI_SCALING_STRETCH; d.SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD; d.AlphaMode = DXGI_ALPHA_MODE_IGNORE; d.Flags = flags;
            IDXGISwapChain1* one = nullptr; HRESULT h = f->CreateSwapChainForCoreWindow(gpu::queue(), window, &d, nullptr, &one); if (FAILED(h)) { WARN("screen %ux%u%s refused: %08x", s.x, s.y, flags ? " with waiting" : "", (unsigned)h); continue; }
            h = one->QueryInterface(IID_PPV_ARGS(&chain)); one->Release(); if (FAILED(h)) { WARN("screen: no IDXGISwapChain3: %08x", (unsigned)h); return false; }
            if (flags) { h = chain->SetMaximumFrameLatency(latency); if (FAILED(h)) WARN("screen: latency %u: %08x", latency, (unsigned)h); ready = chain->GetFrameLatencyWaitableObject(); waitable = ready != nullptr; }
            for (u32 i = 0; i < count; i++) if (FAILED(h = chain->GetBuffer(i, IID_PPV_ARGS(&r[i])))) { WARN("screen: picture %u: %08x", i, (unsigned)h); return false; }
            w = s.x; this->h = s.y; LOG("screen %ux%u, %u pictures, %s, latency %u", w, this->h, count, waitable ? "waiting on its signal" : "waiting in Present", latency); return true; } }
        return false;
    }
};
static std::string adapterSaid; static IDXGIAdapter1* adapter;
static ID3D12Device* pickDevice(IDXGIFactory4* f) { // never the first best: a console without the right to its chip silently gives a software one
    ID3D12Device* best = nullptr; IDXGIAdapter1* a = nullptr;
    for (UINT i = 0; !best && f->EnumAdapters1(i, &a) != DXGI_ERROR_NOT_FOUND; i++) {
        DXGI_ADAPTER_DESC1 d{}; a->GetDesc1(&d); std::string n = utf8(winrt::hstring(d.Description)); bool soft = (d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) || (d.VendorId == 0x1414 && d.DeviceId == 0x8c); if (soft && plat::option("soft") == "1") { LOG("a software chip, as asked"); soft = false; }
        LOG("adapter %u: %s, vendor %04x, device %04x, own %.0f MB, shared %.0f MB, flags %x%s", i, n.c_str(), d.VendorId, d.DeviceId, d.DedicatedVideoMemory / 1048576., d.SharedSystemMemory / 1048576., (unsigned)d.Flags, soft ? ": software, not taken" : ""); adapterSaid += n + (soft ? " (software); " : "; ");
        if (!soft) { HRESULT h = D3D12CreateDevice(a, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&best)); if (FAILED(h)) { WARN("  no device: %08x", (unsigned)h); best = nullptr; } }
        if (best) { adapter = a; IDXGIAdapter3* a3 = nullptr; if (SUCCEEDED(a->QueryInterface(IID_PPV_ARGS(&a3)))) { for (auto g : {DXGI_MEMORY_SEGMENT_GROUP_LOCAL, DXGI_MEMORY_SEGMENT_GROUP_NON_LOCAL}) { DXGI_QUERY_VIDEO_MEMORY_INFO m{}; if (SUCCEEDED(a3->QueryVideoMemoryInfo(0, g, &m))) LOG("  memory %s: budget %.0f MB, in use %.0f MB", g ? "outside" : "of the chip", m.Budget / 1048576., m.CurrentUsage / 1048576.); } a3->Release(); } } else a->Release();
    }
    return best;
}

// ---- sound: a thread of its own that only feeds XAudio2 with pieces of 10 ms, four of them ahead
struct Sound final : IXAudio2EngineCallback, IXAudio2VoiceCallback {
    static constexpr u32 PIECE = 480, AHEAD = 4; IXAudio2* x = nullptr; IXAudio2MasteringVoice* master = nullptr; IXAudio2SourceVoice* voice = nullptr; HANDLE due = nullptr; std::thread t; std::atomic<bool> stop{false}, broken{false}, asleep{false}; std::mutex mx; std::atomic<u32> played{0}; u32 fails = 0; alignas(16) f32 data[AHEAD][PIECE * 2]{};
    void STDMETHODCALLTYPE OnProcessingPassStart() noexcept override {} void STDMETHODCALLTYPE OnProcessingPassEnd() noexcept override {} void STDMETHODCALLTYPE OnCriticalError(HRESULT) noexcept override { broken = true; SetEvent(due); }
    void STDMETHODCALLTYPE OnVoiceProcessingPassStart(UINT32) noexcept override {} void STDMETHODCALLTYPE OnVoiceProcessingPassEnd() noexcept override {} void STDMETHODCALLTYPE OnStreamEnd() noexcept override {} void STDMETHODCALLTYPE OnBufferStart(void*) noexcept override { played.fetch_add(1, std::memory_order_relaxed); } void STDMETHODCALLTYPE OnBufferEnd(void*) noexcept override { SetEvent(due); } void STDMETHODCALLTYPE OnLoopEnd(void*) noexcept override {} void STDMETHODCALLTYPE OnVoiceError(void*, HRESULT) noexcept override { broken = true; SetEvent(due); }
    void start() { due = CreateEventExW(nullptr, nullptr, 0, EVENT_MODIFY_STATE | SYNCHRONIZE); t = std::thread([this] { body(); }); }
    bool open() {
        std::lock_guard l(mx); broken = false; auto say = [&](const char* what, HRESULT h) { if (FAILED(h) && fails++ < 8) WARN("sound: %s: %08x", what, (unsigned)h); return SUCCEEDED(h); }; f64 t0 = clk::now();
        if (!say("XAudio2Create", XAudio2Create(&x, 0, XAUDIO2_DEFAULT_PROCESSOR))) return false; x->RegisterForCallbacks(this); if (!say("the way out", x->CreateMasteringVoice(&master, 2, 48000)) && !say("the way out, usual channels", x->CreateMasteringVoice(&master))) return false;
        WAVEFORMATEX f{}; f.wFormatTag = WAVE_FORMAT_IEEE_FLOAT; f.nChannels = 2; f.nSamplesPerSec = 48000; f.wBitsPerSample = 32; f.nBlockAlign = 8; f.nAvgBytesPerSec = 384000; if (!say("our voice", x->CreateSourceVoice(&voice, &f, XAUDIO2_VOICE_NOPITCH, 1.f, this))) return false; if (!say("starting", voice->Start())) return false;
        XAUDIO2_VOICE_DETAILS d{}; master->GetVoiceDetails(&d); LOG("sound: open after %.0f ms, %u channels at %u Hz, pieces of %u, %u ahead", (clk::now() - t0) * 1e3, d.InputChannels, d.InputSampleRate, PIECE, AHEAD); return true;
    }
    void close() { std::lock_guard l(mx); if (voice) voice->DestroyVoice(); if (master) master->DestroyVoice(); if (x) x->Release(); voice = nullptr; master = nullptr; x = nullptr; }
    void sleep(bool on) { std::lock_guard l(mx); asleep = on; if (!x) return; if (on) x->StopEngine(); else { HRESULT h = x->StartEngine(); if (FAILED(h)) { WARN("sound does not come back: %08x", (unsigned)h); broken = true; } } }
    void body() {
        SetThreadDescription(GetCurrentThread(), L"sound"); CoInitializeEx(nullptr, COINIT_MULTITHREADED); SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL); _MM_SET_FLUSH_ZERO_MODE(_MM_FLUSH_ZERO_ON); _MM_SET_DENORMALS_ZERO_MODE(_MM_DENORMALS_ZERO_ON); u32 next = 0; f64 slowest = 0, tellAt = clk::now() + 5; f32 peak = 0; bool first = true;
        while (!stop) {
            if (!open()) { close(); for (int i = 0; i < 20 && !stop; i++) Sleep(100); continue; }
            while (!stop && !broken) {
                XAUDIO2_VOICE_STATE s{}; voice->GetState(&s, XAUDIO2_VOICE_NOSAMPLESPLAYED);
                for (u32 k = s.BuffersQueued; k < AHEAD && !asleep; k++) { f32* p = data[next]; next = (next + 1) % AHEAD; f64 a = clk::now(); memset(p, 0, sizeof data[0]); app::sound(p, PIECE); slowest = std::max(slowest, clk::now() - a); for (u32 i = 0; i < PIECE * 2; i++) { u32 bits; memcpy(&bits, &p[i], 4); if ((bits >> 23 & 255) > 128) p[i] = 0; peak = std::max(peak, std::fabs(p[i])); } XAUDIO2_BUFFER b{}; b.AudioBytes = sizeof data[0]; b.pAudioData = (const BYTE*)p; if (FAILED(voice->SubmitSourceBuffer(&b))) { broken = true; break; } }
                if (first && played) { first = false; LOG("sound: the first piece is playing"); }
                if (clk::now() > tellAt) { XAUDIO2_PERFORMANCE_DATA d{}; x->GetPerformanceData(&d); LOG("sound: loudest %.3f, %u gaps, slowest piece %.2f ms of 10", peak, d.GlitchesSinceEngineStarted, slowest * 1e3); tellAt = clk::now() + 60; peak = 0; slowest = 0; }
                WaitForSingleObjectEx(due, 200, FALSE);
            }
            if (broken) WARN("sound: the way out is gone, trying again"); close();
        }
        CoUninitialize();
    }
};

// ---- our own list of controllers, kept by events: asking Windows for its list every picture is slow
struct Pads {
    std::mutex mx; std::vector<wg::Gamepad> all; wg::Gamepad now{nullptr}; Rumble sent; f64 sentAt = 0; bool strange = false;
    void add(const wg::Gamepad& g) { std::lock_guard l(mx); if (std::find(all.begin(), all.end(), g) == all.end()) all.push_back(g); LOG("controller: there are %u", (u32)all.size()); }
    void gone(const wg::Gamepad& g) { std::lock_guard l(mx); std::erase(all, g); if (now == g) now = nullptr; LOG("controller gone, %u left", (u32)all.size()); }
    void start() { wg::Gamepad::GamepadAdded([this](auto&&, const wg::Gamepad& g) { add(g); }); wg::Gamepad::GamepadRemoved([this](auto&&, const wg::Gamepad& g) { gone(g); }); for (auto g : wg::Gamepad::Gamepads()) add(g); }
    static Pad turn(const wg::GamepadReading& r) {
        using B = wg::GamepadButtons; static const std::pair<B, u32> m[] = {{B::A, PadA}, {B::B, PadB}, {B::X, PadX}, {B::Y, PadY}, {B::DPadUp, PadUp}, {B::DPadDown, PadDown}, {B::DPadLeft, PadLeft}, {B::DPadRight, PadRight}, {B::LeftShoulder, PadLB}, {B::RightShoulder, PadRB}, {B::LeftThumbstick, PadL3}, {B::RightThumbstick, PadR3}, {B::Menu, PadMenu}, {B::View, PadView}};
        Pad p; p.on = true; p.l = {(f32)r.LeftThumbstickX, (f32)r.LeftThumbstickY}; p.r = {(f32)r.RightThumbstickX, (f32)r.RightThumbstickY}; p.lt = (f32)r.LeftTrigger; p.rt = (f32)r.RightTrigger; for (auto& b : m) if ((r.Buttons & b.first) == b.first) p.buttons |= b.second; return p;
    }
    static bool touched(const Pad& p) { return p.buttons || p.lt > .1f || p.rt > .1f || std::fabs(p.l.x) > .3f || std::fabs(p.l.y) > .3f || std::fabs(p.r.x) > .3f || std::fabs(p.r.y) > .3f; }
    Pad read() { // the one that was touched last leads
        std::lock_guard l(mx); Pad out; for (auto& g : all) { try { Pad p = turn(g.GetCurrentReading()); if (!now || (g != now && touched(p) && !touched(out))) { if (now && now != g) still(); now = g; } if (g == now) out = p; } catch (const winrt::hresult_error& e) { if (!strange) WARN("controller: %08x", (unsigned)e.code()); strange = true; } } return out;
    }
    void still() { try { if (now) now.Vibration({}); } catch (...) {} sent = {}; }
    void shake(bool allowed) { // sent when it changes, thirty times a second at most
        Rumble w; { std::lock_guard l(rumbleMx); w = rumbleWant; } if (!allowed) w = {}; auto q = [](f32 v) { return std::round(clampf(v) * 32) / 32; }; w = {q(w.low), q(w.high), q(w.lt), q(w.rt)}; bool same = w.low == sent.low && w.high == sent.high && w.lt == sent.lt && w.rt == sent.rt, none = w.low + w.high + w.lt + w.rt == 0; if (same || (clk::now() - sentAt < .033 && !none)) return;
        std::lock_guard l(mx); if (!now) return; try { now.Vibration({w.low, w.high, w.lt, w.rt}); } catch (...) {} sent = w; sentAt = clk::now();
    }
};

// ---- the console's keyboard
struct Ask { void (*done)(void*, const std::string&) = nullptr; void* who = nullptr; std::wstring text, was; i32 a = 0, b = 0; wt::CoreTextEditContext ctx{nullptr}; wv::InputPane pane{nullptr}; winrt::event_token hiding{}; bool open = false; std::atomic<int> end{0} /* 1 taken, 2 given up */; };
static Ask ask;
namespace plat {
void askText(const char* title, const std::string& now, void (*done)(void*, const std::string&), void* who) {
    if (ask.open) return; try {
        ask.was = winrt::to_hstring(now); ask.text = ask.was; ask.done = done; ask.who = who; ask.end = 0; ask.a = ask.b = (i32)ask.text.size(); auto m = wt::CoreTextServicesManager::GetForCurrentView(); auto c = m.CreateEditContext(); ask.ctx = c; c.Name(winrt::to_hstring(title)); c.InputPaneDisplayPolicy(wt::CoreTextInputPaneDisplayPolicy::Manual); c.InputScope(wt::CoreTextInputScope::Text);
        auto part = [](wt::CoreTextRange r) { i32 n = (i32)ask.text.size(), a = std::clamp(r.StartCaretPosition, 0, n), b = std::clamp(r.EndCaretPosition, a, n); return std::pair<size_t, size_t>{(size_t)a, (size_t)(b - a)}; };
        c.TextRequested([part](auto&&, const wt::CoreTextTextRequestedEventArgs& e) { auto [a, n] = part(e.Request().Range()); e.Request().Text(winrt::hstring(ask.text.substr(a, n))); });
        c.SelectionRequested([](auto&&, const wt::CoreTextSelectionRequestedEventArgs& e) { e.Request().Selection({ask.a, ask.b}); });
        c.TextUpdating([part](auto&&, const wt::CoreTextTextUpdatingEventArgs& e) { auto [a, n] = part(e.Range()); std::wstring s(e.Text()); for (auto& ch : s) if (ch == L'\r' || ch == L'\n') { ask.end = 1; ch = L' '; } if (ask.end && s == L" ") s.clear(); ask.text.replace(a, n, s); auto sel = e.NewSelection(); i32 len = (i32)ask.text.size(); ask.a = std::clamp(sel.StartCaretPosition, 0, len); ask.b = std::clamp(sel.EndCaretPosition, 0, len); e.Result(wt::CoreTextTextUpdatingResult::Succeeded); });
        c.SelectionUpdating([](auto&&, const wt::CoreTextSelectionUpdatingEventArgs& e) { ask.a = e.Selection().StartCaretPosition; ask.b = e.Selection().EndCaretPosition; });
        c.LayoutRequested([](auto&&, const wt::CoreTextLayoutRequestedEventArgs& e) { e.Request().LayoutBounds().TextBounds({200, 200, 800, 40}); e.Request().LayoutBounds().ControlBounds({200, 200, 800, 40}); });
        ask.pane = wv::InputPane::GetForCurrentView(); ask.hiding = ask.pane.Hiding([](auto&&, auto&&) { if (!ask.end) ask.end = 1; }); c.NotifyFocusEnter(); ask.open = true; bool shown = ask.pane.TryShow(); LOG("keyboard asked for: %s", shown ? "shown" : "not shown"); if (!shown && inf.console) ask.end = 2;
    } catch (const winrt::hresult_error& e) { WARN("keyboard: %08x %s", (unsigned)e.code(), utf8(e.message()).c_str()); ask.open = true; ask.end = 2; }
}
}
static void askStep() { if (!ask.open || !ask.end) return; ask.open = false; try { if (ask.pane) { if (ask.hiding) ask.pane.Hiding(ask.hiding); ask.hiding = {}; ask.pane.TryHide(); } if (ask.ctx) ask.ctx.NotifyFocusLeave(); } catch (...) {} ask.ctx = nullptr; ask.pane = nullptr; if (ask.done) ask.done(ask.who, winrt::to_string(ask.end == 1 ? ask.text : ask.was)); }

// ---- the program
static std::string badEnd;   // how the run before ended, if it did not end well
struct App : winrt::implements<App, wc::IFrameworkViewSource, wc::IFrameworkView> {
    wu::CoreWindow window{nullptr}; Screen screen; Sound sound; Pads pads; std::thread watch; std::atomic<bool> visible{false}, asleep{false}; bool running = false, focused = true, back = false; Input in; V2 mouse{}; f32 wheel = 0; std::string typed; bool keyed = false;
    wc::IFrameworkView CreateView() { return *this; }
    void Initialize(const wc::CoreApplicationView& v) {
        v.Activated([this](auto&&, const wm::Activation::IActivatedEventArgs& a) { if (a.Kind() == wm::Activation::ActivationKind::Launch) if (auto l = a.try_as<wm::Activation::LaunchActivatedEventArgs>(); l && l.PrelaunchActivated()) { LOG("started ahead of time: not wanted"); wc::CoreApplication::Exit(); return; } wu::CoreWindow::GetForCurrentThread().Activate(); visible = true; });
        wc::CoreApplication::Suspending([this](auto&&, const wm::SuspendingEventArgs& a) { auto d = a.SuspendingOperation().GetDeferral(); goToSleep(); d.Complete(); });
        wc::CoreApplication::Resuming([this](auto&&, auto&&) { wakeUp(); });
        wc::CoreApplication::UnhandledErrorDetected([](auto&&, const wc::UnhandledErrorDetectedEventArgs& a) { try { a.UnhandledError().Propagate(); } catch (const winrt::hresult_error& e) { WARN("an error nobody took: %08x %s", (unsigned)e.code(), utf8(e.message()).c_str()); } });
    }
    void SetWindow(const wu::CoreWindow& w) {
        window = w; w.VisibilityChanged([this](auto&&, const wu::VisibilityChangedEventArgs& a) { visible = a.Visible(); LOG("window %s", a.Visible() ? "seen" : "hidden"); if (running) { if (a.Visible()) back = true; else { pads.shake(false); } sound.sleep(!a.Visible()); } });
        w.Activated([this](auto&&, const wu::WindowActivatedEventArgs& a) { focused = a.WindowActivationState() != wu::CoreWindowActivationState::Deactivated; if (!focused) { in.keys.reset(); pads.shake(false); } });
        w.Closed([](auto&&, auto&&) { over = true; });
        wu::SystemNavigationManager::GetForCurrentView().BackRequested([](auto&&, const wu::BackRequestedEventArgs& a) { a.Handled(true); });   // otherwise the B button leaves the game
        w.KeyDown([this](auto&&, const wu::KeyEventArgs& a) { key((int)a.VirtualKey(), true); }); w.KeyUp([this](auto&&, const wu::KeyEventArgs& a) { key((int)a.VirtualKey(), false); });
        w.CharacterReceived([this](auto&&, const wu::CharacterReceivedEventArgs& a) { u32 c = a.KeyCode(); if (ask.open || c < 32 || c == 127) return; wchar_t t[3]{}; if (c > 0xffff) { t[0] = (wchar_t)(0xd7c0 + (c >> 10)); t[1] = (wchar_t)(0xdc00 | (c & 0x3ff)); } else t[0] = (wchar_t)c; typed += winrt::to_string(t); });
        auto button = [this](auto&&, const wu::PointerEventArgs& a) { if (inf.console) return; auto p = a.CurrentPoint().Properties(); in.keys[KeyMouseL] = p.IsLeftButtonPressed(); in.keys[KeyMouseR] = p.IsRightButtonPressed(); in.keys[KeyMouseM] = p.IsMiddleButtonPressed(); keyed = true; }; w.PointerPressed(button); w.PointerReleased(button); w.PointerWheelChanged([this](auto&&, const wu::PointerEventArgs& a) { wheel += a.CurrentPoint().Properties().MouseWheelDelta() / 120.f; });
        w.PointerMoved([this](auto&&, const wu::PointerEventArgs& a) { auto p = a.CurrentPoint().Position(); auto b = window.Bounds(); in.pointer = {clampf(p.X / std::max(1.f, b.Width)), clampf(p.Y / std::max(1.f, b.Height))}; });
        auto may = [](const char* what, auto f) { try { f(); } catch (const winrt::hresult_error& e) { WARN("%s: %08x", what, (unsigned)e.code()); } };
        may("no mouse", [&] { winrt::Windows::Devices::Input::MouseDevice::GetForCurrentView().MouseMoved([this](auto&&, const winrt::Windows::Devices::Input::MouseEventArgs& a) { auto d = a.MouseDelta(); mouse.x += (f32)d.X; mouse.y += (f32)d.Y; if (std::abs(d.X) + std::abs(d.Y) > 3 && !inf.console) keyed = true; }); });
        may("no pointer to hide", [&] { w.PointerCursor(nullptr); }); may("edges of the screen", [&] { wv::ApplicationView::GetForCurrentView().SetDesiredBoundsMode(wv::ApplicationViewBoundsMode::UseCoreWindow); }); may("scaling", [&] { wv::ApplicationViewScaling::TrySetDisableLayoutScaling(true); });
    }
    void Load(const winrt::hstring&) {} void Uninitialize() {}
    void key(int k, bool down) { if (k < 0 || k > 255 || (k >= 195 && k <= 218)) return; /* those are the controller, pretending to be keys */ if (ask.open) { if (down && k == KeyEnter) ask.end = 1; if (down && k == KeyEsc) ask.end = 2; return; } in.keys[(size_t)k] = down; if (down) keyed = true; }
    void pump(bool wait) { window.Dispatcher().ProcessEvents(wait ? wu::CoreProcessEventsOption::ProcessOneAndAllPending : wu::CoreProcessEventsOption::ProcessAllIfPresent); }
    void goToSleep() { // five seconds at most. In this order: still, silent, saved, chip empty
        f64 t = clk::now(); LOG("going to sleep"); asleep = true; pads.shake(false); if (running) { sound.sleep(true); app::suspend(); } if (screen.chain) gpu::waitIdle(); plat::status("asleep", 1); writeStatus(); LOG("asleep after %.0f ms", (clk::now() - t) * 1e3); lg::flush();
    }
    void wakeUp() { LOG("awake again"); asleep = false; back = true; if (running) { sound.sleep(false); app::resume(); } plat::status("playing", 1); if (screen.chain) display(); }
    void display() { // slow to ask: only at the start and after sleep
        try { auto h = winrt::Windows::Graphics::Display::Core::HdmiDisplayInformation::GetForCurrentView(); if (!h) return; auto m = h.GetCurrentDisplayMode(); if (m) LOG("television: %ux%u, %.2f Hz, %u bits", m.ResolutionWidthInRawPixels(), m.ResolutionHeightInRawPixels(), m.RefreshRate(), m.BitsPerPixel()); std::string s; for (auto x : h.GetSupportedDisplayModes()) { char t[64]; snprintf(t, sizeof t, " %ux%u@%.0f%s", x.ResolutionWidthInRawPixels(), x.ResolutionHeightInRawPixels(), x.RefreshRate(), x.IsSmpte2084Supported() ? "h" : ""); if (s.find(t) == s.npos) s += t; } LOG("television can:%s", s.c_str()); } catch (const winrt::hresult_error& e) { LOG("no word from the television: %08x", (unsigned)e.code()); }
    }
    void tell(const wchar_t* text) { // for the few things that no picture of ours can say
        WARN("%s", winrt::to_string(text).c_str()); plat::status("needs you", 0); writeStatus(); try { bool done = false; winrt::Windows::UI::Popups::MessageDialog d(text, L"Live Free"); auto o = d.ShowAsync(); while (!over) { pump(false); if (o.Status() != wf::AsyncStatus::Started) { done = true; break; } Sleep(16); } (void)done; } catch (const winrt::hresult_error& e) { WARN("could not show it: %08x", (unsigned)e.code()); }
    }
    U2 wanted() {
        int o = atoi(plat::option("chain", "0").c_str()); if (inf.console) { GAMING_DEVICE_MODEL_INFORMATION g{}; HRESULT h = GetGamingDeviceModelInformation(&g); const char* n = "Xbox"; U2 s{1920, 1080}; if (SUCCEEDED(h)) switch ((u32)g.deviceId) { case 0x2F7A3DFF: n = "Xbox Series X"; s = {3840, 2160}; break; case 0xDE8A5661: n = "Xbox Series X devkit"; s = {3840, 2160}; break; case 0x1D27FABB: n = "Xbox Series S"; s = {2560, 1440}; break; default: n = "Xbox (older)"; } inf.machine = n; LOG("machine: %s (%08x, %08x)", n, (unsigned)h, (unsigned)g.deviceId); if (o == 1440) s = {2560, 1440}; if (o == 1080) s = {1920, 1080}; if (o == 2160) s = {3840, 2160}; return s; }
        inf.machine = "Windows PC"; auto b = window.Bounds(); f32 k = winrt::Windows::Graphics::Display::DisplayInformation::GetForCurrentView().LogicalDpi() / 96.f; return {std::clamp((u32)(b.Width * k), 640u, 3840u), std::clamp((u32)(b.Height * k), 360u, 2160u)};
    }
    void keepWatch() { // looks after the whole: memory, the status file, and whether anything still moves
        SetThreadDescription(GetCurrentThread(), L"watch"); CoInitializeEx(nullptr, COINIT_MULTITHREADED); SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_ABOVE_NORMAL); u32 last = 0, still = 0, n = 0, handing = 0; bool warned = false;
        while (!over) { Sleep(250); n++; checkerSays(); if (n % 4 == 0) { memNow = winrt::Windows::System::MemoryManager::AppMemoryUsage(); if (!warned && memNow + (400ull << 20) > memMax) { warned = true; WARN("memory is nearly full: %.0f of %.0f MB", memNow / 1048576., memMax / 1048576.); } }
            if (stageNew.exchange(false) || n % (beat > 1200 ? 40u : 8u) == 0) writeStatus();
            u32 b = beat; if (b != last || !visible || asleep) { if (still >= 32 && b != last) LOG("moving again after %.1f s", still / 4.); last = b; still = 0; handing = 0; continue; } still++; handing = where == 2 ? handing + 1 : 0;   // counted in looks, not by the clock: the program may have slept
            if (handing == 16 && plat::option("soft") != "1") gpu::giveUp("handing a picture to the screen does not end"); if (still == 32 || still == 120 || still == 480) WARN("the main thread has stood still for %.0f s, %s", still / 4., where == 1 ? "waiting for the screen" : "in the game"), WARN("  step \"%s\", pass \"%s\"", here::part.load(), here::pass.load()); }
    }
    void Run() {
        try { live(); } catch (...) { uncaught(); }
    }
    void live() {
        pump(false); plat::status("graphics", 0); IDXGIFactory4* factory = nullptr; HRESULT h = CreateDXGIFactory2(0, IID_PPV_ARGS(&factory)); if (FAILED(h)) FATAL("no DXGI: %08x", (unsigned)h);
        U2 size = wanted(); std::string layer = plat::option("layer"); if (!layer.empty()) { ID3D12Debug* d = nullptr; HRESULT x = D3D12GetDebugInterface(IID_PPV_ARGS(&d)); if (SUCCEEDED(x)) { d->EnableDebugLayer(); ID3D12Debug1* deep = nullptr; if (layer == "2" && SUCCEEDED(d->QueryInterface(IID_PPV_ARGS(&deep)))) { deep->SetEnableGPUBasedValidation(TRUE); deep->Release(); LOG("it also looks at what the shaders read and write"); } d->Release(); LOG("Microsoft's checker is on"); } else WARN("no checker: %08x", (unsigned)x); }
        ID3D12Device* dev = pickDevice(factory); if (dev && !layer.empty()) { ID3D12InfoQueue* iq = nullptr; if (SUCCEEDED(dev->QueryInterface(IID_PPV_ARGS(&iq)))) { iq->SetMessageCountLimit(4096); checker = iq; } } if (!dev) { tell((L"This console gave the game no graphics chip (" + std::wstring(winrt::to_hstring(adapterSaid)) + L"). In Dev Home, highlight Live Free Native, press View, App details, and set App type to Game. Then start it again.").c_str()); return; }
        pack::open(inf.data); if (!pack::has("shader/root.sig")) { tell(L"The game's files are missing from the package."); return; } if (!gpu::start(dev)) FATAL("the graphics do not start"); if (!screen.open(factory, winrt::get_unknown(window), size)) FATAL("no screen"); gpu::setSurface(&screen);
        for (int i = 0; i < 2; i++) { screen.wait(); auto& c = gpu::begin(); c.targets({gpu::backBuffer()}); c.clear(gpu::backBuffer(), {.012f, .013f, .012f, 1}); gpu::end(); pump(false); } LOG("first picture after %.2f s", clk::now());
        jobs::start(4); watch = std::thread([this] { keepWatch(); }); pads.start(); display(); if (!badEnd.empty() && inf.console) tell(winrt::to_hstring(badEnd).c_str());
        f64 until = clk::now() + .5; Pad p; while (clk::now() < until && !(p.buttons & PadView)) { pump(false); p = pads.read(); Sleep(10); } /* the first readings of a controller are often empty */ bool probing = plat::option("probe") == "1" || (p.buttons & PadView);
        if (memMax < (4ull << 30) && inf.console) tell(L"The console gives this program only a small share of its memory. In Dev Home, highlight Live Free Native, press View, App details, and set App type to Game. It goes on for now, but may stop.");
        if (probing) { LOG("measuring the machine"); plat::status("probe", 0); probe::start(); } else { plat::status("loading", 0); app::start(); sound.start(); } running = !probing; plat::option("times");
        const bool dark = plat::option("nogpu") != "";   // the whole game without pictures, as fast as it goes: a scripted player in the try-outs
        if (plat::option("bot") != "") { FILE* f = nullptr; (void)freopen_s(&f, (inf.write + "bot.txt").c_str(), "w", stdout); }   // what the scripted player tells
        f64 last = clk::now(), carry = 0; f32 worst = 0, sum = 0; u32 cnt = 0; f64 round = last;
        while (!over) {
            if (!visible || asleep) { pump(true); last = clk::now(); continue; }
            pump(false); if (!visible || asleep || over) continue; askStep(); if (!dark) { f64 t = clk::now(); screen.wait(); here::waited += (clk::now() - t) * 1e3; } beat++;
            f64 now = clk::now(), dt = now - last; last = now; sum += (f32)dt; worst = std::max(worst, (f32)dt); cnt++; if (now - round > 2) { msAvg = sum / (f32)cnt * 1e3f; msWorst = worst * 1e3f; if (worst > .1f && running) LOG("a slow picture: %.0f ms", worst * 1e3); sum = worst = 0; cnt = 0; round = now; }
            // The television shows whole steps of 1/60 s; the clock trembles around them. Give the game the steps and carry the rest along.
            dt = std::min(dt, .25); f64 whole = std::max(1., std::round(dt * 60)) / 60; if (std::fabs(dt - whole) < .004 && std::fabs(carry) < .012) { carry += dt - whole; dt = whole; } else { dt = std::max(0., dt + carry); carry = 0; }
            if (dark) dt = 1. / 60; Pad pad = pads.read(); if (Pads::touched(pad)) in.padLast = true; else if (keyed) in.padLast = false; keyed = false; bool quiet = !focused || ask.open || back; in.pad = quiet ? Pad{} : pad; if (quiet) in.pad.on = pad.on; in.focused = (focused && !back) || dark; back = false; in.mouse = mouse; in.wheel = wheel; in.typed.swap(typed); mouse = {}; wheel = 0; typed.clear();
            if (probing) { if (!probe::frame(in, dt)) over = true; } else { app::frame(in, dt); pads.shake(focused); }
        }
        LOG("ending"); pads.shake(false); sound.stop = true; if (sound.due) SetEvent(sound.due); if (sound.t.joinable()) sound.t.join(); if (running) { app::suspend(); app::stop(); } gpu::waitIdle(); if (watch.joinable()) watch.join(); plat::status("ended", 1); writeStatus(); LOG("ended"); lg::flush(); die(0);   // the packs, the chip and the threads go with the process
    }
};
int __stdcall wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
    winrt::init_apartment();
    try {
        inf.console = winrt::Windows::System::Profile::AnalyticsInfo::VersionInfo().DeviceFamily() == L"Windows.Xbox"; inf.threads = 6; auto slashes = [](std::string s) { std::replace(s.begin(), s.end(), '\\', '/'); return s; };
        inf.data = slashes(utf8(wm::Package::Current().InstalledLocation().Path())) + "/data/"; inf.write = slashes(utf8(winrt::Windows::Storage::ApplicationData::Current().LocalFolder().Path())) + "/";
        std::error_code ec; for (int i = 2; i > 0; i--) { std::string from = inf.write + (i == 1 ? "log.txt" : "log-1.txt"), to = inf.write + (i == 1 ? "log-1.txt" : "log-2.txt"); std::filesystem::remove(to, ec); std::filesystem::rename(from, to, ec); }
        lg::open(inf.write + "log.txt"); lg::atStop = stopped; SetUnhandledExceptionFilter(crashed); std::set_terminate(uncaught); auto v = wm::Package::Current().Id().Version(); version = std::to_string(v.Major) + "." + std::to_string(v.Minor) + "." + std::to_string(v.Build) + "." + std::to_string(v.Revision);
        memMax = winrt::Windows::System::MemoryManager::AppMemoryUsageLimit(); memNow = winrt::Windows::System::MemoryManager::AppMemoryUsage(); SYSTEM_INFO si{}; GetSystemInfo(&si); LOG("Live Free Native %s, built %s, %s; memory %.0f of %.0f MB; %u processors seen, 6 used", version.c_str(), __DATE__, inf.console ? "Xbox" : "Windows", memNow / 1048576., memMax / 1048576., (unsigned)si.dwNumberOfProcessors);
        std::vector<u8> old; if (readFile(inf.write + "status.txt", old)) { std::string s(old.begin(), old.end()); s = s.substr(0, s.find('\r')); LOG("the run before ended at: %s", s.c_str());
            // It did not end well: say why on the screen (nobody has to look for files), and start carefully this once: a smaller picture, and the processor chooses what is drawn.
            if (s != "stage: ended" && s != "stage: asleep" && s != "stage: needs you" && s != "stage: starting") {
                std::string all(old.begin(), old.end()), why; auto line = [&](const std::string& from, const char* k) { size_t a = from.find(k); if (a == from.npos) return std::string(); size_t b = from.find_first_of("\r\n", a); return from.substr(a, std::min<size_t>(b == from.npos ? from.size() - a : b - a, 600)); };
                for (const char* k : {"STOPPED: ", "stage: ", "seconds: ", "version: ", "pictures: ", "memory MB: ", "step: ", "pass: ", "last line: "}) if (auto l = line(all, k); !l.empty() && (l[0] != 'l' || why.rfind("STOPPED", 0))) why += l + "\n";
                std::vector<u8> lb; if (readFile(inf.write + "log-1.txt", lb)) { std::string t(lb.begin(), lb.end()); for (const char* k : {"calls (LiveFree+", "EXCEPTION", "PIPELINE REFUSED: ", "no memory for", "memory is nearly full", "recorded:"}) if (auto l = line(t, k); !l.empty()) why += l + "\n"; size_t e = t.find_last_not_of("\r\n"); if (e != t.npos) { size_t a = e; for (int n = 0; n < 4 && a; a--) if (t[a] == '\n') n++; why += t.substr(a ? a + 2 : 0, std::min<size_t>(e - a, 600)); } }
                badEnd = "Last time the game stopped by itself. Please take a photo of this:\n\n" + why + "\n\nThis start is a careful one, with a smaller picture."; opts["chain"] = "1080"; opts["cpucull"] = "1"; LOG("a careful start");
            } } writeFile(inf.write + "options-help.txt", {(const u8*)help, strlen(help)}); readOptions(inf.data + "options.txt"); readOptions(inf.write + "options.txt"); writeStatus();
        auto app = winrt::make<App>(); wc::CoreApplication::Run(app);
    } catch (...) { uncaught(); }
    return 0;
}
#endif
