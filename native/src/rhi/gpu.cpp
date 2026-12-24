#include "gpu.h"
#include "d3d.h"
#include "../core/clock.h"
#include "../core/jobs.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../core/here.h"
#include "../platform/platform.h"
#include <algorithm>
#include <atomic>
#include <mutex>
#include <thread>
#include <unordered_map>
namespace gpu {
constexpr u32 FRAMES = 2, TABLE = 65536, VIEWS = 4096, STAMPS = 512; constexpr u64 TMP = 32ull << 20, STAGE = 32ull << 20, BACK = 1ull << 20;
#define HR(x) do { HRESULT hr_ = (x); if (FAILED(hr_)) [[unlikely]] { lost(#x, (u32)hr_); } } while (0)
#if defined(_WIN32)
constexpr u32 LIMIT = 3;    // seconds that the chip may take for anything. Longer means: it hangs, and after ten the whole console may
#else
constexpr u32 LIMIT = 150;  // a software chip takes its time
#endif
template <class T> static void rel(T*& p) { if (p) { p->Release(); p = nullptr; } }

struct FmtRow { DXGI_FORMAT view, res, depth; u8 bytes, block; };
static constexpr DXGI_FORMAT NO = DXGI_FORMAT_UNKNOWN;
static const FmtRow fmts[(int)Fmt::Count] = {
    {NO, NO, NO, 0, 1}, {DXGI_FORMAT_R8_UNORM, NO, NO, 1, 1}, {DXGI_FORMAT_R8G8_UNORM, NO, NO, 2, 1}, {DXGI_FORMAT_R8G8B8A8_UNORM, NO, NO, 4, 1}, {DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, NO, NO, 4, 1}, {DXGI_FORMAT_B8G8R8A8_UNORM, NO, NO, 4, 1},
    {DXGI_FORMAT_R10G10B10A2_UNORM, NO, NO, 4, 1}, {DXGI_FORMAT_R11G11B10_FLOAT, NO, NO, 4, 1}, {DXGI_FORMAT_R9G9B9E5_SHAREDEXP, NO, NO, 4, 1}, {DXGI_FORMAT_R16_FLOAT, NO, NO, 2, 1}, {DXGI_FORMAT_R16G16_FLOAT, NO, NO, 4, 1}, {DXGI_FORMAT_R16G16B16A16_FLOAT, NO, NO, 8, 1},
    {DXGI_FORMAT_R16_UNORM, NO, NO, 2, 1}, {DXGI_FORMAT_R16G16_UNORM, NO, NO, 4, 1}, {DXGI_FORMAT_R16G16_SNORM, NO, NO, 4, 1}, {DXGI_FORMAT_R16G16B16A16_UNORM, NO, NO, 8, 1}, {DXGI_FORMAT_R32_FLOAT, NO, NO, 4, 1}, {DXGI_FORMAT_R32G32_FLOAT, NO, NO, 8, 1}, {DXGI_FORMAT_R32G32B32A32_FLOAT, NO, NO, 16, 1},
    {DXGI_FORMAT_R32_UINT, NO, NO, 4, 1}, {DXGI_FORMAT_R32G32_UINT, NO, NO, 8, 1}, {DXGI_FORMAT_R32G32B32A32_UINT, NO, NO, 16, 1}, {DXGI_FORMAT_R8_UINT, NO, NO, 1, 1}, {DXGI_FORMAT_R16_UINT, NO, NO, 2, 1},
    {DXGI_FORMAT_BC1_UNORM, NO, NO, 8, 4}, {DXGI_FORMAT_BC1_UNORM_SRGB, NO, NO, 8, 4}, {DXGI_FORMAT_BC3_UNORM, NO, NO, 16, 4}, {DXGI_FORMAT_BC3_UNORM_SRGB, NO, NO, 16, 4}, {DXGI_FORMAT_BC4_UNORM, NO, NO, 8, 4}, {DXGI_FORMAT_BC5_UNORM, NO, NO, 16, 4}, {DXGI_FORMAT_BC6H_UF16, NO, NO, 16, 4}, {DXGI_FORMAT_BC7_UNORM, NO, NO, 16, 4}, {DXGI_FORMAT_BC7_UNORM_SRGB, NO, NO, 16, 4},
    {DXGI_FORMAT_R16_UNORM, DXGI_FORMAT_R16_TYPELESS, DXGI_FORMAT_D16_UNORM, 2, 1}, {DXGI_FORMAT_R32_FLOAT, DXGI_FORMAT_R32_TYPELESS, DXGI_FORMAT_D32_FLOAT, 4, 1}, {DXGI_FORMAT_R24_UNORM_X8_TYPELESS, DXGI_FORMAT_R24G8_TYPELESS, DXGI_FORMAT_D24_UNORM_S8_UINT, 4, 1},
};
FmtInfo info(Fmt f) { auto& r = fmts[(int)f]; return {r.bytes, r.block, r.depth != NO}; }
static DXGI_FORMAT viewFmt(Fmt f) { return fmts[(int)f].view; }
static DXGI_FORMAT resFmt(Fmt f) { return fmts[(int)f].res != NO ? fmts[(int)f].res : fmts[(int)f].view; }
static DXGI_FORMAT dsFmt(Fmt f) { return fmts[(int)f].depth; }

struct View { u32 key, at; };
struct Place { i32 heap = -1; u64 at = 0, size = 0; }; struct Dead { ID3D12Resource* r; Place place; };
struct TexRec { ID3D12Resource* r = nullptr; Place place; TexDesc d; u32 srv = 0, uav[15]{}, one[15]{}; St st[15]{}; std::vector<View> views; bool own = true, filled = false, noted = false; u64 bytes = 0; };
struct BufRec { ID3D12Resource* r = nullptr; Place place; BufDesc d; u32 srv = 0, uav = 0; St st = St::Common; u64 va = 0; bool filled = false; };
// Only read by shaders, written by the copy queue: rests in the state "common" (COMMON). The chip takes it out of there by itself when it is read and puts it back when the list has run; the copy queue takes textures in no other state.
static bool onlyRead(const TexDesc& d) { return !(d.use & (Target | Depth | Write)); }
struct PsoRec { GfxDesc g; std::string vs, ps, name; bool cs = false; std::atomic<ID3D12PipelineState*> p{nullptr}; std::atomic<bool> broken{false}; f32 ms = 0; u64 weight = 0; };
struct Chunk { ID3D12Resource* r; u8* p; u64 va; u32 srv; u64 size; std::atomic<u64> at{0}; };
struct Back { void (*f)(void*, std::span<const u8>); void* who; u32 at, size; };
struct Frame { ID3D12CommandAllocator* a = nullptr; u64 fence = 0; std::vector<Chunk*> tmp; std::atomic<u32> tmpNow{0}; std::vector<Dead> dead; std::vector<u32> deadNumbers, deadViews; ID3D12Resource* back = nullptr; u8* backP = nullptr; u32 backAt = 0; std::vector<Back> backs; ID3D12Resource* stamps = nullptr; u64* stampP = nullptr; struct Mark { const char* n; u32 depth, a, b; f64 from; f32 cpu; Work w; }; std::vector<Mark> marks; u32 nStamps = 0; };
struct Stage { ID3D12Resource* r; u8* p; u64 at = 0, fence = 0; };

static ID3D12Device* dev; static ID3D12CommandQueue *q, *cq; static ID3D12GraphicsCommandList* list; static ID3D12Fence *fence, *cfence; static std::atomic<u64> fenceNow; static u64 cfenceNow, frameNo; static bool fillAfterUse;   // the open list of copies writes over something that a picture may still be reading
static ID3D12DescriptorHeap *table, *rtvs, *dsvs; static u32 stepTable, stepRtv, stepDsv; static ID3D12RootSignature* root; static ID3D12CommandSignature *sigDraw, *sigRows, *sigDispatch; static ID3D12QueryHeap* stampHeap; static f64 stampMs;
// --count=1 (test machines): how many corners, triangles, pixels and compute threads each pass really costs. The same on every machine, so it says something about the console where a time of ours does not. Inner passes are cut out of the outer ones, for these questions cannot be nested
constexpr u32 SPANS = 512; static ID3D12QueryHeap* spanHeap; static ID3D12Resource* spanBack; static u32 nSpans, spanMark[SPANS]; static bool spanOpen, spanOn;
static std::mutex mx, fillMx, tmpMx; static std::vector<TexRec*> texs{nullptr}; static std::vector<BufRec*> bufs{nullptr}; static std::vector<u32> freeTex, freeBuf, freeNumbers, freeRtv, freeDsv; static u32 nextNumber = 1, nextRtv, nextDsv; static std::vector<PsoRec*> psos{nullptr}; static std::atomic<u32> psoReady{0}; static std::atomic<u64> used{0};
static Frame frames[FRAMES]; static Frame* F = frames; static Cmd cmd; static std::vector<D3D12_RESOURCE_BARRIER> pend; static std::vector<u32> bufsTouched, texsTouched; static Caps cap; static Surface* surface; static Tex backTex[4]; static std::vector<u32> passStack; static u32 psoBound;
static std::vector<Stage*> stages; static Stage* stage; static ID3D12GraphicsCommandList* fillList; static std::vector<std::pair<ID3D12CommandAllocator*, u64>> fillAllocs; static ID3D12CommandAllocator* fillAlloc; static std::vector<std::pair<ID3D12Resource*, u64>> bigStages;
static Work work; struct Hist { f32 v[120]{}; u32 n = 0; f32 avg = 0, cpu = 0; }; static std::unordered_map<std::string_view, Hist> hist; static std::vector<Time> lastTimes; static f32 lastMs;
static ID3D12GraphicsCommandList2* list2; static ID3D12Resource* crumbs; static volatile u32* crumbP;  struct Step { const char* name; bool end; u64 frame; }; static Step trail[256]; static u32 trailN; static bool skipNow; static u32 leftOut;   // where the chip is: numbers it writes itself while it works, and what they mean
static std::vector<PsoRec*> psoQueue; static u32 psoThreads;

// ---- when the chip is gone. No call of Direct3D may follow, not even a Release: the console's driver crashes on them. Say everything we know and end.
[[noreturn]] static void lost(const char* what, u32 code) {
    static std::atomic<bool> once{false}; if (once.exchange(true)) for (;;) std::this_thread::sleep_for(std::chrono::seconds(1));
    u32 why = dev ? (u32)dev->GetDeviceRemovedReason() : 0; WARN("GRAPHICS STOPPED: %s gave %08x, reason %08x (887a0006 hung, 887a0005 removed, 887a0007 reset, 887a0020 driver error, 8007000e out of memory); picture %llu, %.0f MB in use, %.0f of %.0f MB of the app", what, code, why, (unsigned long long)frameNo, used / 1048576., plat::memoryUsed() / 1048576., plat::memoryLimit() / 1048576.);
    if (crumbP) for (u32 f = 0; f < FRAMES; f++) { u32 in = crumbP[f * 2], out = crumbP[f * 2 + 1]; auto say = [](u32 n) { return n && trailN - n < 256 ? trail[n % 256].name : "-"; }; WARN("  list %u: the chip last began \"%s\"%s (%u), last finished \"%s\"%s (%u)", f, say(in), in && trail[in % 256].end ? " end" : "", in, say(out), out && trail[out % 256].end ? " end" : "", out); }
    // One line for whoever photographs the screen: the passes that had begun and not ended, and what the processor did meanwhile
    std::string head; if (crumbP) for (u32 f = 0; f < FRAMES; f++) { u32 in = crumbP[f * 2], out = crumbP[f * 2 + 1]; if (!in || in <= out || trailN - out >= 256) continue; std::string open; const char* before = out ? trail[out % 256].name : "nothing"; for (u32 k = out + 1, n = 0; k <= in && n < 5; k++) if (!trail[k % 256].end && strcmp(trail[k % 256].name, "frame")) { open += (open.empty() ? "" : ", ") + std::string(trail[k % 256].name); n++; } head += " Chip in: " + (open.empty() ? std::string("the end of ") + before : open) + "; last finished: " + before + "; picture " + std::to_string(trail[in % 256].frame) + "."; }
    if (head.empty()) head = crumbP ? " Chip: idle, nothing begun is open." : " Chip: no trail (crumbs=0)."; head += std::string(" Game: step \"") + here::part.load() + "\", recording \"" + here::pass.load() + "\"."; WARN("THE CHIP STOPPED.%s", head.c_str());
    std::string s; for (u32 i = trailN > 96 ? trailN - 95 : 1; i <= trailN && trailN; i++) { auto& x = trail[i % 256]; if (x.end) continue; s += " "; s += x.name; if (s.size() > 200) { WARN("  recorded:%s", s.c_str()); s.clear(); } } if (!s.empty()) WARN("  recorded:%s", s.c_str());
    FATAL("graphics (%s, %08x, %08x).%s", what, code, why, head.c_str());
}
void giveUp(const char* what) { lost(what, 0x887a0006); }
static void waitFor(ID3D12Fence* f, u64 v, const char* what) { // never without an end
    auto there = [&] { u64 n = f->GetCompletedValue(); if (n == ~0ull) lost(what, 0x887a0005); return n >= v; }; if (there()) return; f64 t = clk::now();
#if defined(_WIN32)
    thread_local HANDLE e = CreateEventExW(nullptr, nullptr, 0, EVENT_MODIFY_STATE | SYNCHRONIZE); f->SetEventOnCompletion(v, e); static const u32 most = plat::option("soft") == "1" ? 120 : LIMIT; for (u32 i = 0; i < most; i++) { WaitForSingleObjectEx(e, 1000, FALSE); if (there()) return; if (i < 3 || i % 10 == 0) WARN("the chip is slow: %s, %.1f s", what, clk::now() - t); }   // counted in tries, not by the clock: the program may have slept in between
#else
    for (u32 i = 0; clk::now() - t < LIMIT; i++) { if (there()) return; if (i < 200) std::this_thread::yield(); else std::this_thread::sleep_for(std::chrono::microseconds(100)); }
#endif
    lost(what, 0x887a0006);
}

static D3D12_CPU_DESCRIPTOR_HANDLE at(ID3D12DescriptorHeap* h, u32 i, u32 step) { D3D12_CPU_DESCRIPTOR_HANDLE c = d3d::cpuStart(h); c.ptr += u64(i) * step; return c; }
static u32 number() { std::lock_guard l(mx); if (!freeNumbers.empty()) { u32 n = freeNumbers.back(); freeNumbers.pop_back(); return n; } CHECK(nextNumber < TABLE, "the table of textures and buffers is full"); return nextNumber++; }
static D3D12_CPU_DESCRIPTOR_HANDLE slotOf(u32 n) { return at(table, n, stepTable); }
[[noreturn]] static void noRoom(HRESULT h, u64 size, const char* name);
static ID3D12Resource* committed(D3D12_HEAP_TYPE heap, const D3D12_RESOURCE_DESC& d, D3D12_RESOURCE_STATES s, const D3D12_CLEAR_VALUE* cv = nullptr, const char* name = "own memory") { D3D12_HEAP_PROPERTIES hp{heap, D3D12_CPU_PAGE_PROPERTY_UNKNOWN, D3D12_MEMORY_POOL_UNKNOWN, 0, 0}; ID3D12Resource* r = nullptr; HRESULT h = dev->CreateCommittedResource(&hp, D3D12_HEAP_FLAG_NONE, &d, s, cv, IID_PPV_ARGS(&r)); if (FAILED(h)) noRoom(h, d.Dimension == D3D12_RESOURCE_DIMENSION_BUFFER ? d.Width : u64(d.Width) * d.Height * 4, name); return r; }
// Textures that are only read, and all buffers, lie in heaps of 64 MB: making one there costs microseconds, on its own .7 ms and at least 64 KB. What is drawn into keeps memory of its own: the chip can press it together.
constexpr u64 HEAP = 64ull << 20, GRAIN = 65536; struct Gap { u64 at, size; }; struct Heap { ID3D12Heap* h; u64 size; bool buf; std::vector<Gap> free; }; static std::vector<Heap> heaps; static std::mutex heapMx; static u64 heapBytes;
static Place place(u64 size, bool buf, const char* name) {
    size = (size + GRAIN - 1) & ~(GRAIN - 1); std::lock_guard l(heapMx); i32 best = -1; size_t bestAt = 0; u64 bestLeft = ~0ull;
    for (size_t i = 0; i < heaps.size(); i++) if (heaps[i].buf == buf) for (size_t k = 0; k < heaps[i].free.size(); k++) { u64 n = heaps[i].free[k].size; if (n >= size && n - size < bestLeft) { best = (i32)i; bestAt = k; bestLeft = n - size; } }
    if (best < 0) { D3D12_HEAP_DESC d{}; d.SizeInBytes = std::max(size, HEAP); d.Properties.Type = D3D12_HEAP_TYPE_DEFAULT; d.Alignment = GRAIN; d.Flags = buf ? D3D12_HEAP_FLAG_ALLOW_ONLY_BUFFERS : D3D12_HEAP_FLAG_ALLOW_ONLY_NON_RT_DS_TEXTURES; ID3D12Heap* h = nullptr; HRESULT r = dev->CreateHeap(&d, IID_PPV_ARGS(&h)); if (FAILED(r) && d.SizeInBytes > size) { d.SizeInBytes = size; r = dev->CreateHeap(&d, IID_PPV_ARGS(&h)); } if (FAILED(r)) noRoom(r, d.SizeInBytes, name); heapBytes += d.SizeInBytes; best = (i32)heaps.size(); bestAt = 0; heaps.push_back({h, d.SizeInBytes, buf, {{0, d.SizeInBytes}}}); }
    auto& f = heaps[(size_t)best].free; Place p{best, f[bestAt].at, size}; if (f[bestAt].size == size) f.erase(f.begin() + (std::ptrdiff_t)bestAt); else { f[bestAt].at += size; f[bestAt].size -= size; } return p;
}
static void unplace(const Place& p) { if (p.heap < 0) return; std::lock_guard l(heapMx); auto& f = heaps[(size_t)p.heap].free; size_t i = 0; while (i < f.size() && f[i].at < p.at) i++; f.insert(f.begin() + (std::ptrdiff_t)i, {p.at, p.size}); if (i + 1 < f.size() && f[i].at + f[i].size == f[i + 1].at) { f[i].size += f[i + 1].size; f.erase(f.begin() + (std::ptrdiff_t)i + 1); } if (i && f[i - 1].at + f[i - 1].size == f[i].at) { f[i - 1].size += f[i].size; f.erase(f.begin() + (std::ptrdiff_t)i); } }
static ID3D12Resource* placed(const D3D12_RESOURCE_DESC& d, bool buf, Place& p, const char* name) { auto need = d3d::sizeOf(dev, d); if (need.SizeInBytes == ~0ull) FATAL("the chip cannot make %s", name); p = place(need.SizeInBytes, buf, name); ID3D12Heap* h; { std::lock_guard l(heapMx); h = heaps[(size_t)p.heap].h; } ID3D12Resource* r = nullptr; HRESULT x = dev->CreatePlacedResource(h, p.at, &d, D3D12_RESOURCE_STATE_COMMON, nullptr, IID_PPV_ARGS(&r)); if (FAILED(x)) noRoom(x, need.SizeInBytes, name); return r; }
static D3D12_RESOURCE_DESC bufDesc(u64 size, bool write = false) { D3D12_RESOURCE_DESC d{}; d.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER; d.Width = size; d.Height = d.DepthOrArraySize = d.MipLevels = 1; d.SampleDesc.Count = 1; d.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR; if (write) d.Flags = D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS; return d; }
static void rawSrv(ID3D12Resource* r, u64 size, u32 n) { D3D12_SHADER_RESOURCE_VIEW_DESC v{}; v.Format = DXGI_FORMAT_R32_TYPELESS; v.ViewDimension = D3D12_SRV_DIMENSION_BUFFER; v.Shader4ComponentMapping = D3D12_DEFAULT_SHADER_4_COMPONENT_MAPPING; v.Buffer.NumElements = u32(size / 4); v.Buffer.Flags = D3D12_BUFFER_SRV_FLAG_RAW; dev->CreateShaderResourceView(r, &v, slotOf(n)); }

const Caps& caps() { return cap; } ID3D12Device* device() { return dev; } ID3D12CommandQueue* queue() { return q; } u64 frameNumber() { return frameNo; } u64 bytesUsed() { return used; }

static void readCaps() {
    auto ask = [](D3D12_FEATURE f, auto& x) { return SUCCEEDED(dev->CheckFeatureSupport(f, &x, sizeof x)); };
    D3D_FEATURE_LEVEL lv[] = {D3D_FEATURE_LEVEL_12_2, D3D_FEATURE_LEVEL_12_1, D3D_FEATURE_LEVEL_12_0, D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0}; D3D12_FEATURE_DATA_FEATURE_LEVELS fl{countOf(lv), lv, D3D_FEATURE_LEVEL_11_0}; ask(D3D12_FEATURE_FEATURE_LEVELS, fl); cap.featureLevel = fl.MaxSupportedFeatureLevel;
    for (u32 m = 0x68; m >= 0x60; m--) { D3D12_FEATURE_DATA_SHADER_MODEL s{(D3D_SHADER_MODEL)m}; if (ask(D3D12_FEATURE_SHADER_MODEL, s)) { cap.shaderModel = s.HighestShaderModel; break; } }
    D3D12_FEATURE_DATA_D3D12_OPTIONS o{}; ask(D3D12_FEATURE_D3D12_OPTIONS, o); cap.bindingTier = o.ResourceBindingTier; cap.typedLoad = o.TypedUAVLoadAdditionalFormats;
    D3D12_FEATURE_DATA_D3D12_OPTIONS1 o1{}; ask(D3D12_FEATURE_D3D12_OPTIONS1, o1); cap.waveMin = o1.WaveOps ? o1.WaveLaneCountMin : 0; cap.waveMax = o1.WaveLaneCountMax;
    D3D12_FEATURE_DATA_D3D12_OPTIONS4 o4{}; if (ask(D3D12_FEATURE_D3D12_OPTIONS4, o4)) cap.int16 = o4.Native16BitShaderOpsSupported; D3D12_FEATURE_DATA_D3D12_OPTIONS5 o5{}; if (ask(D3D12_FEATURE_D3D12_OPTIONS5, o5)) cap.rayTier = o5.RaytracingTier; D3D12_FEATURE_DATA_D3D12_OPTIONS7 o7{}; if (ask(D3D12_FEATURE_D3D12_OPTIONS7, o7)) cap.meshTier = o7.MeshShaderTier; D3D12_FEATURE_DATA_D3D12_OPTIONS12 o12{}; if (ask(D3D12_FEATURE_D3D12_OPTIONS12, o12)) cap.enhancedBarriers = o12.EnhancedBarriersSupported;
    D3D12_FEATURE_DATA_ARCHITECTURE ar{}; if (ask(D3D12_FEATURE_ARCHITECTURE, ar)) cap.uma = ar.UMA;
    LOG("graphics: feature level %x, shader model %x, binding tier %u, waves %u-%u, ray tracing %u, mesh %u, one memory %d, 16-bit %d, typed reads %d, new barriers %d", cap.featureLevel, cap.shaderModel, cap.bindingTier, cap.waveMin, cap.waveMax, cap.rayTier, cap.meshTier, cap.uma, cap.int16, cap.typedLoad, cap.enhancedBarriers);
}
static Chunk* chunk(u64 size) { auto* c = new Chunk; c->size = size; c->r = committed(D3D12_HEAP_TYPE_UPLOAD, bufDesc(size), D3D12_RESOURCE_STATE_GENERIC_READ); D3D12_RANGE none{0, 0}; HR(c->r->Map(0, &none, (void**)&c->p)); c->va = c->r->GetGPUVirtualAddress(); c->srv = number(); rawSrv(c->r, size, c->srv); return c; }
bool start(ID3D12Device* useThis) {
    dev = useThis; if (!dev && FAILED(D3D12CreateDevice(nullptr, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&dev)))) return false; if (useThis) dev->AddRef(); readCaps(); if (cap.bindingTier < 3) WARN("binding tier %u: the shaders expect 3", cap.bindingTier);
    D3D12_COMMAND_QUEUE_DESC qd{}; HR(dev->CreateCommandQueue(&qd, IID_PPV_ARGS(&q))); qd.Type = D3D12_COMMAND_LIST_TYPE_COPY; HR(dev->CreateCommandQueue(&qd, IID_PPV_ARGS(&cq))); HR(dev->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&fence))); HR(dev->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&cfence)));
    D3D12_DESCRIPTOR_HEAP_DESC hd{D3D12_DESCRIPTOR_HEAP_TYPE_CBV_SRV_UAV, TABLE, D3D12_DESCRIPTOR_HEAP_FLAG_SHADER_VISIBLE, 0}; HR(dev->CreateDescriptorHeap(&hd, IID_PPV_ARGS(&table))); hd = {D3D12_DESCRIPTOR_HEAP_TYPE_RTV, VIEWS, D3D12_DESCRIPTOR_HEAP_FLAG_NONE, 0}; HR(dev->CreateDescriptorHeap(&hd, IID_PPV_ARGS(&rtvs))); hd.Type = D3D12_DESCRIPTOR_HEAP_TYPE_DSV; HR(dev->CreateDescriptorHeap(&hd, IID_PPV_ARGS(&dsvs)));
    stepTable = dev->GetDescriptorHandleIncrementSize(D3D12_DESCRIPTOR_HEAP_TYPE_CBV_SRV_UAV); stepRtv = dev->GetDescriptorHandleIncrementSize(D3D12_DESCRIPTOR_HEAP_TYPE_RTV); stepDsv = dev->GetDescriptorHandleIncrementSize(D3D12_DESCRIPTOR_HEAP_TYPE_DSV);
    auto sig = pack::get("shader/root.sig"); HR(dev->CreateRootSignature(0, sig.bytes.data(), sig.bytes.size(), IID_PPV_ARGS(&root)));
    D3D12_INDIRECT_ARGUMENT_DESC a[2]{}; a[0].Type = D3D12_INDIRECT_ARGUMENT_TYPE_CONSTANT; a[0].Constant = {0, 0, 1}; a[1].Type = D3D12_INDIRECT_ARGUMENT_TYPE_DRAW_INDEXED; D3D12_COMMAND_SIGNATURE_DESC sd{sizeof(DrawArg), 2, a, 0}; HR(dev->CreateCommandSignature(&sd, root, IID_PPV_ARGS(&sigDraw))); a[0] = {}; a[0].Type = D3D12_INDIRECT_ARGUMENT_TYPE_DRAW_INDEXED; sd = {sizeof(DrawRow), 1, a, 0}; HR(dev->CreateCommandSignature(&sd, nullptr, IID_PPV_ARGS(&sigRows))); a[0] = {}; a[0].Type = D3D12_INDIRECT_ARGUMENT_TYPE_DISPATCH; sd = {12, 1, a, 0}; HR(dev->CreateCommandSignature(&sd, nullptr, IID_PPV_ARGS(&sigDispatch)));
    D3D12_QUERY_HEAP_DESC qh{D3D12_QUERY_HEAP_TYPE_TIMESTAMP, STAMPS * FRAMES, 0}; HR(dev->CreateQueryHeap(&qh, IID_PPV_ARGS(&stampHeap))); u64 hz = 1; q->GetTimestampFrequency(&hz); stampMs = 1e3 / f64(hz);
    for (auto& f : frames) { HR(dev->CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_DIRECT, IID_PPV_ARGS(&f.a))); f.tmp.reserve(64); /* never moves: others read it while it grows */ f.tmp.push_back(chunk(TMP)); f.back = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(BACK), D3D12_RESOURCE_STATE_COPY_DEST); HR(f.back->Map(0, nullptr, (void**)&f.backP)); f.stamps = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(STAMPS * 8), D3D12_RESOURCE_STATE_COPY_DEST); HR(f.stamps->Map(0, nullptr, (void**)&f.stampP)); }
    HR(dev->CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_DIRECT, frames[0].a, nullptr, IID_PPV_ARGS(&list))); HR(list->Close()); cmd.l = list; F = &frames[0];
    D3D12_FEATURE_DATA_D3D12_OPTIONS3 o3{}; if (plat::option("crumbs", plat::info().console ? "1" : "0") == "1" && SUCCEEDED(dev->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS3, &o3, sizeof o3)) && o3.WriteBufferImmediateSupportFlags & D3D12_COMMAND_LIST_SUPPORT_FLAG_DIRECT && SUCCEEDED(list->QueryInterface(IID_PPV_ARGS(&list2)))) { crumbs = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(4096), D3D12_RESOURCE_STATE_COPY_DEST); HR(crumbs->Map(0, nullptr, (void**)&crumbP)); LOG("graphics: the chip notes where it is"); }
    return true;
}
void waitIdle() { flushFills(); if (!q) return; HR(q->Signal(fence, ++fenceNow)); waitFor(fence, fenceNow, "waiting for all pictures"); waitFor(cfence, cfenceNow, "waiting for all copies"); }
void stop() { waitForPipelines(); waitIdle(); }

// ---- things
template <class T> static u32 put(std::vector<T*>& v, std::vector<u32>& fr, T* r) { std::lock_guard l(mx); if (!fr.empty()) { u32 i = fr.back(); fr.pop_back(); v[i] = r; return i; } if (v.capacity() < 8192) v.reserve(8192); CHECK(v.size() < 8192, "too many textures or buffers"); v.push_back(r); return u32(v.size() - 1); }
static TexRec& T(Tex t) { ASSERT(t.id && t.id < texs.size() && texs[t.id]); return *texs[t.id]; } static BufRec& B(Buf b) { ASSERT(b.id && b.id < bufs.size() && bufs[b.id]); return *bufs[b.id]; }
const TexDesc& desc(Tex t) { return T(t).d; } const BufDesc& desc(Buf b) { return B(b).d; }
static u64 sizeOf(const TexDesc& d) { auto f = info(d.fmt); u64 n = 0; for (u32 m = 0; m < d.mips; m++) { u64 w = std::max(1u, d.w >> m), h = std::max(1u, d.h >> m), z = d.use & Volume ? std::max(1u, d.d >> m) : d.d; n += (w + f.block - 1) / f.block * ((h + f.block - 1) / f.block) * f.bytes * z; } return n; }
static void view(TexRec& t, u32 number, i32 mip) {
    D3D12_SHADER_RESOURCE_VIEW_DESC v{}; v.Format = viewFmt(t.d.fmt); v.Shader4ComponentMapping = D3D12_DEFAULT_SHADER_4_COMPONENT_MAPPING; u32 a = mip < 0 ? 0 : (u32)mip, n = mip < 0 ? t.d.mips : 1;
    if (t.d.use & Volume) { v.ViewDimension = D3D12_SRV_DIMENSION_TEXTURE3D; v.Texture3D = {a, n, 0}; } else if (t.d.use & Cube) { if (t.d.d > 6) { v.ViewDimension = D3D12_SRV_DIMENSION_TEXTURECUBEARRAY; v.TextureCubeArray = {a, n, 0, t.d.d / 6, 0}; } else { v.ViewDimension = D3D12_SRV_DIMENSION_TEXTURECUBE; v.TextureCube = {a, n, 0}; } }
    else if (t.d.d > 1) { v.ViewDimension = D3D12_SRV_DIMENSION_TEXTURE2DARRAY; v.Texture2DArray = {a, n, 0, t.d.d, 0, 0}; } else { v.ViewDimension = D3D12_SRV_DIMENSION_TEXTURE2D; v.Texture2D = {a, n, 0, 0}; } dev->CreateShaderResourceView(t.r, &v, slotOf(number));
}
Tex make(const TexDesc& d) {
    CHECK(d.w && d.h && d.d && d.mips && d.mips <= 15, "texture without a size: %s", d.name); auto* t = new TexRec; t->d = d; D3D12_RESOURCE_DESC r{}; r.Dimension = d.use & Volume ? D3D12_RESOURCE_DIMENSION_TEXTURE3D : D3D12_RESOURCE_DIMENSION_TEXTURE2D; r.Width = d.w; r.Height = d.h; r.DepthOrArraySize = (u16)d.d; r.MipLevels = (u16)d.mips; r.Format = resFmt(d.fmt); r.SampleDesc.Count = 1;
    if (!dev) { t->own = false; t->srv = 1; for (u32 m = 0; m < 15; m++) t->uav[m] = t->one[m] = 1; return {put(texs, freeTex, t)}; }   // no chip (--nogpu: bots, tests): things have a size and a name, nothing else
    if (d.use & Target) r.Flags |= D3D12_RESOURCE_FLAG_ALLOW_RENDER_TARGET; if (d.use & Depth) r.Flags |= D3D12_RESOURCE_FLAG_ALLOW_DEPTH_STENCIL; if (d.use & Write) r.Flags |= D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS;
    D3D12_CLEAR_VALUE cv{}; cv.Format = d.use & Depth ? dsFmt(d.fmt) : viewFmt(d.fmt); if (d.use & Depth) cv.DepthStencil.Depth = d.clear.x; else memcpy(cv.Color, &d.clear, 16);
    t->r = d.use & (Target | Depth | Write) ? committed(D3D12_HEAP_TYPE_DEFAULT, r, D3D12_RESOURCE_STATE_COMMON, d.use & (Target | Depth) ? &cv : nullptr, d.name) : placed(r, false, t->place, d.name); t->srv = number(); view(*t, t->srv, -1); t->bytes = sizeOf(d); used += t->bytes;
    if (d.use & Write) for (u32 m = 0; m < d.mips; m++) { D3D12_UNORDERED_ACCESS_VIEW_DESC u{}; u.Format = viewFmt(d.fmt); if (d.use & Volume) { u.ViewDimension = D3D12_UAV_DIMENSION_TEXTURE3D; u.Texture3D = {m, 0, std::max(1u, d.d >> m)}; } else if (d.d > 1) { u.ViewDimension = D3D12_UAV_DIMENSION_TEXTURE2DARRAY; u.Texture2DArray = {m, 0, d.d, 0}; } else { u.ViewDimension = D3D12_UAV_DIMENSION_TEXTURE2D; u.Texture2D = {m, 0}; } dev->CreateUnorderedAccessView(t->r, nullptr, &u, slotOf(t->uav[m] = number())); }
    if (d.mips > 1 && d.use & (Write | Target)) for (u32 m = 0; m < d.mips; m++) view(*t, t->one[m] = number(), (i32)m);
    return {put(texs, freeTex, t)};
}
Buf make(const BufDesc& d) {
    CHECK(d.size, "buffer without a size: %s", d.name); auto* b = new BufRec; b->d = d; b->d.size = (d.size + 255) & ~255ull; if (!dev) { b->srv = b->uav = 1; return {put(bufs, freeBuf, b)}; } if (d.use & Readback) { b->r = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(b->d.size), D3D12_RESOURCE_STATE_COPY_DEST); b->st = St::CopyTo; } else b->r = placed(bufDesc(b->d.size, d.use & Write), true, b->place, d.name);
    b->va = b->r->GetGPUVirtualAddress(); used += b->d.size; if (!(d.use & Readback)) { b->srv = number(); rawSrv(b->r, b->d.size, b->srv); if (d.use & Write) { D3D12_UNORDERED_ACCESS_VIEW_DESC u{}; u.Format = DXGI_FORMAT_R32_TYPELESS; u.ViewDimension = D3D12_UAV_DIMENSION_BUFFER; u.Buffer.NumElements = u32(b->d.size / 4); u.Buffer.Flags = D3D12_BUFFER_UAV_FLAG_RAW; b->uav = number(); dev->CreateUnorderedAccessView(b->r, nullptr, &u, slotOf(b->uav)); } }
    return {put(bufs, freeBuf, b)};
}
void drop(Tex x) { if (!x) return; TexRec* t = &T(x); if (!dev) { std::lock_guard l(mx); texs[x.id] = nullptr; freeTex.push_back(x.id); delete t; return; } used -= t->bytes; std::lock_guard l(mx); if (t->own) F->dead.push_back({t->r, t->place}); if (t->srv) F->deadNumbers.push_back(t->srv); for (u32 m = 0; m < 15; m++) { if (t->uav[m]) F->deadNumbers.push_back(t->uav[m]); if (t->one[m]) F->deadNumbers.push_back(t->one[m]); } for (auto& v : t->views) F->deadViews.push_back(v.at | (t->d.use & Depth ? 0x80000000u : 0)); texs[x.id] = nullptr; freeTex.push_back(x.id); delete t; }
void drop(Buf x) { if (!x) return; BufRec* b = &B(x); if (!dev) { std::lock_guard l(mx); bufs[x.id] = nullptr; freeBuf.push_back(x.id); delete b; return; } used -= b->d.size; std::lock_guard l(mx); F->dead.push_back({b->r, b->place}); if (b->srv) F->deadNumbers.push_back(b->srv); if (b->uav) F->deadNumbers.push_back(b->uav); std::erase(bufsTouched, x.id); bufs[x.id] = nullptr; freeBuf.push_back(x.id); delete b; }
u32 srv(Tex t) { return T(t).srv; } u32 srvMip(Tex t, u32 m) { auto& r = T(t); return r.d.mips > 1 ? r.one[m] : r.srv; } u32 srv(Buf b) { return B(b).srv; } u32 uav(Tex t, u32 m) { ASSERT(T(t).uav[m]); return T(t).uav[m]; } u32 uav(Buf b) { ASSERT(B(b).uav); return B(b).uav; } u64 address(Buf b) { return B(b).va; }
std::vector<UsedBy> biggest(u32 n) { std::vector<UsedBy> v; std::lock_guard l(mx); for (auto* t : texs) if (t && t->own) v.push_back({t->d.name, t->bytes}); for (auto* b : bufs) if (b) v.push_back({b->d.name, b->d.size}); std::sort(v.begin(), v.end(), [](auto& a, auto& b) { return a.bytes > b.bytes; }); if (v.size() > n) v.resize(n); return v; }
static void noRoom(HRESULT h, u64 size, const char* name) { WARN("no memory for %s (%.1f MB): %08x. In use: textures and buffers %.0f MB, heaps %.0f MB, the app %.0f of %.0f MB. The biggest:", name, size / 1048576., (unsigned)h, used / 1048576., heapBytes / 1048576., plat::memoryUsed() / 1048576., plat::memoryLimit() / 1048576.); for (auto& b : biggest(12)) WARN("%8.1f MB %s", b.bytes / 1048576., b.name); lost(name, (u32)h); }

// ---- filling: a copy queue of its own
static void openFill() {
    if (fillAlloc) return; u64 done = cfence->GetCompletedValue(); for (auto it = fillAllocs.begin(); it != fillAllocs.end(); ++it) if (it->second <= done) { fillAlloc = it->first; fillAllocs.erase(it); fillAlloc->Reset(); break; }
    if (!fillAlloc) HR(dev->CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_COPY, IID_PPV_ARGS(&fillAlloc))); if (!fillList) HR(dev->CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_COPY, fillAlloc, nullptr, IID_PPV_ARGS(&fillList))); else HR(fillList->Reset(fillAlloc, nullptr));
}
static void sendFill() { if (!fillAlloc) return; HR(fillList->Close()); ID3D12CommandList* ls[] = {fillList}; if (fillAfterUse && fenceNow) HR(cq->Wait(fence, fenceNow)); /* every picture handed over so far has finished with the old bytes */ fillAfterUse = false; cq->ExecuteCommandLists(1, ls); HR(cq->Signal(cfence, ++cfenceNow)); fillAllocs.push_back({fillAlloc, cfenceNow}); fillAlloc = nullptr; if (stage) { stage->fence = cfenceNow; stage = nullptr; } u64 done = cfence->GetCompletedValue(); for (size_t i = 0; i < bigStages.size();) { if (!bigStages[i].second) bigStages[i].second = cfenceNow; if (bigStages[i].second <= done) { bigStages[i].first->Release(); bigStages.erase(bigStages.begin() + (long)i); } else i++; } }
static u32 fillAge;
void flushFills() { std::lock_guard l(fillMx); if (!cq) return; sendFill(); if (++fillAge == 1200 && !stages.empty()) { u64 done = cfence->GetCompletedValue(); size_t n = std::erase_if(stages, [&](Stage* s) { if (s->fence > done) return false; s->r->Release(); delete s; return true; }); LOG("graphics: %u loading blocks given back", (u32)n); } }
struct Room { ID3D12Resource* r; u8* p; u64 at; };
static Room room(u64 size) { // under fillMx
    openFill(); if (size > STAGE / 2) { auto* r = committed(D3D12_HEAP_TYPE_UPLOAD, bufDesc(size), D3D12_RESOURCE_STATE_GENERIC_READ); u8* p; HR(r->Map(0, nullptr, (void**)&p)); bigStages.push_back({r, 0}); return {r, p, 0}; }
    if (stage) { u64 a = (stage->at + 511) & ~511ull; if (a + size <= STAGE) { stage->at = a + size; return {stage->r, stage->p + a, a}; } sendFill(); openFill(); }
    for (;;) { u64 done = cfence->GetCompletedValue(); for (auto* s : stages) if (s->fence <= done) { stage = s; break; } if (stage) break; if (stages.size() < 4) { auto* s = new Stage; s->r = committed(D3D12_HEAP_TYPE_UPLOAD, bufDesc(STAGE), D3D12_RESOURCE_STATE_GENERIC_READ); HR(s->r->Map(0, nullptr, (void**)&s->p)); stages.push_back(s); stage = s; break; } u64 first = ~0ull; for (auto* s : stages) first = std::min(first, s->fence); waitFor(cfence, first, "waiting for a copy"); }
    stage->fence = ~0ull; stage->at = size; return {stage->r, stage->p, 0};
}
static void touch(std::span<const u8> b) { [[maybe_unused]] volatile u8 x = 0; for (size_t i = 0; i < b.size(); i += 4096) x = b[i]; }   // the disk is read here, before the lock: the picture never waits for it
void fill(Buf b, std::span<const u8> bytes, u64 to) { if (bytes.empty()) return; touch(bytes); auto& r = B(b); CHECK(to + bytes.size() <= r.d.size, "%s: more bytes than it holds", r.d.name); if (!dev) return; std::lock_guard l(fillMx); fillAfterUse |= r.filled; for (u64 a = 0; a < bytes.size();) { u64 n = std::min<u64>(bytes.size() - a, STAGE / 2); Room m = room(n); memcpy(m.p, bytes.data() + a, n); fillAfterUse |= r.filled; fillList->CopyBufferRegion(r.r, to + a, m.r, m.at, n); a += n; } r.filled = true; }
// One step of a texture out of a block of upload memory. rows(): how its bytes lie in the file and in that block
struct Rows { u32 w, h, z, bh; u64 row, pitch, size, tight; };
static Rows rowsOf(const TexDesc& d, u32 m) { auto f = info(d.fmt); u32 w = std::max(1u, d.w >> m), h = std::max(1u, d.h >> m), z = d.use & Volume ? std::max(1u, d.d >> m) : 1, bw = (w + f.block - 1) / f.block, bh = (h + f.block - 1) / f.block; u64 row = u64(bw) * f.bytes, pitch = (row + 255) & ~255ull; return {bw * f.block, bh * f.block, z, bh, row, pitch, pitch * bh * z, row * bh * z}; }
static void lay(u8* to, const u8* from, const Rows& k) { for (u64 y = 0; y < u64(k.bh) * k.z; y++) memcpy(to + y * k.pitch, from + y * k.row, k.row); }
static void copyIn(ID3D12GraphicsCommandList* l, const TexRec& t, u32 m, u32 layer, ID3D12Resource* from, u64 at, const Rows& k) { D3D12_TEXTURE_COPY_LOCATION d{}, s{}; d.pResource = t.r; d.Type = D3D12_TEXTURE_COPY_TYPE_SUBRESOURCE_INDEX; d.SubresourceIndex = m + layer * t.d.mips; s.pResource = from; s.Type = D3D12_TEXTURE_COPY_TYPE_PLACED_FOOTPRINT; s.PlacedFootprint.Offset = at; s.PlacedFootprint.Footprint = {resFmt(t.d.fmt), k.w, k.h, k.z, (u32)k.pitch}; l->CopyTextureRegion(&d, 0, 0, 0, &s, nullptr); }
// What shaders or draws also write is not in the state "common" once it has been used, and the copy queue may not touch it then: such bytes go in through the list of the picture, in the right place among everything else. Seldom (a new mission makes the ground again), so it takes memory of its own.
struct Late { Tex x; u32 layer, mips; ID3D12Resource* r; }; static std::vector<Late> lates; static std::mutex lateMx; static bool recording;
static void putIn(const Late& a) { if (texs[a.x.id]) { cmd.to(a.x, St::CopyTo); cmd.barriers(); auto& t = T(a.x); u64 at = 0; for (u32 m = 0; m < a.mips; m++) { Rows k = rowsOf(t.d, m); copyIn(cmd.l, t, m, a.layer, a.r, at, k); at = (at + k.size + 511) & ~511ull; } cmd.to(a.x, St::Read); } std::lock_guard l(mx); F->dead.push_back({a.r, {}}); }
static void fillLate(Tex x, TexRec& t, std::span<const u8> bytes, u32 layer) {
    u64 need = 0, from = 0; u32 mips = 0; for (; mips < t.d.mips; mips++) { Rows k = rowsOf(t.d, mips); if (from == bytes.size() && mips) break; CHECK(from + k.tight <= bytes.size(), "%s: the file is too short for step %u", t.d.name, mips); from += k.tight; need = ((need + 511) & ~511ull) + k.size; }
    Late a{x, layer, mips, committed(D3D12_HEAP_TYPE_UPLOAD, bufDesc(need), D3D12_RESOURCE_STATE_GENERIC_READ, nullptr, t.d.name)}; u8* p; HR(a.r->Map(0, nullptr, (void**)&p)); u64 at = 0; from = 0; for (u32 m = 0; m < mips; m++) { Rows k = rowsOf(t.d, m); lay(p + at, bytes.data() + from, k); from += k.tight; at = (at + k.size + 511) & ~511ull; }
    if (jobs::isMain() && recording) putIn(a); else { std::lock_guard l(lateMx); lates.push_back(a); }
}
void fill(Tex x, std::span<const u8> bytes, u32 layer) {
    if (!dev) return; touch(bytes); auto& t = T(x); bool rests = true; for (u32 m = 0; m < t.d.mips; m++) rests &= t.st[m] == St::Common; if (!rests) return fillLate(x, t, bytes, layer);
    std::lock_guard l(fillMx); fillAge = 0; u64 from = 0; for (u32 m = 0; m < t.d.mips; m++) { Rows k = rowsOf(t.d, m); if (from == bytes.size() && m) break; CHECK(from + k.tight <= bytes.size(), "%s: the file is too short for step %u", t.d.name, m); Room r = room(k.size); fillAfterUse |= t.filled; lay(r.p, bytes.data() + from, k); from += k.tight; copyIn(fillList, t, m, layer, r.r, r.at, k); }
    t.filled = true;
}
Buf makeFilled(std::span<const u8> bytes, const char* name, u32 use) { Buf b = make(BufDesc{std::max<u64>(4, bytes.size()), use, name}); fill(b, bytes); return b; }

// ---- pipelines
// One pipeline that the console's driver refuses must not take the game with it: what it would draw stays away, and the log says so. In tests it stops.
static void noPipeline(PsoRec* p, HRESULT h) { if (FAILED(dev->GetDeviceRemovedReason())) lost(p->name.c_str(), (u32)h); if (!plat::info().console) FATAL("pipeline %s: %08x", p->name.c_str(), (unsigned)h); WARN("PIPELINE REFUSED: %s: %08x. It is left out", p->name.c_str(), (unsigned)h); p->broken.store(true, std::memory_order_release); psoReady++; }
static pack::File shaderOf(const std::string& n) { static const std::string live = plat::option("live"); if (!live.empty()) { auto v = std::make_shared<std::vector<u8>>(); if (readFile(live + "/shader/" + n, *v) && !v->empty()) return {*v, v}; } return pack::get("shader/" + n); }   // --live=folder (Linux, while working on shaders): loose files before the pack
static void build(PsoRec* p) {
    if (!dev) { psoReady++; return; } f64 t = clk::now(); ID3D12PipelineState* o = nullptr; if (plat::info().console) LOG("pipeline %s", p->name.c_str());   // if the console's driver falls over one, the log names it
    if (p->cs) { auto c = shaderOf(p->name); D3D12_COMPUTE_PIPELINE_STATE_DESC d{}; d.pRootSignature = root; d.CS = {c.bytes.data(), c.bytes.size()}; HRESULT h = dev->CreateComputePipelineState(&d, IID_PPV_ARGS(&o)); if (FAILED(h)) return noPipeline(p, h); }
    else {
        const GfxDesc& g = p->g; auto v = shaderOf(p->vs); pack::File f; if (!p->ps.empty()) f = shaderOf(p->ps); D3D12_GRAPHICS_PIPELINE_STATE_DESC d{}; d.pRootSignature = root; d.VS = {v.bytes.data(), v.bytes.size()}; if (f) d.PS = {f.bytes.data(), f.bytes.size()};
        static const D3D12_INPUT_ELEMENT_DESC rowIn{"ROW", 0, DXGI_FORMAT_R32_UINT, 0, 0, D3D12_INPUT_CLASSIFICATION_PER_INSTANCE_DATA, 1}; if (g.rows) d.InputLayout = {&rowIn, 1}; d.SampleMask = ~0u; d.SampleDesc.Count = 1; d.PrimitiveTopologyType = g.points ? D3D12_PRIMITIVE_TOPOLOGY_TYPE_POINT : g.lines ? D3D12_PRIMITIVE_TOPOLOGY_TYPE_LINE : D3D12_PRIMITIVE_TOPOLOGY_TYPE_TRIANGLE; auto& r = d.RasterizerState; r.FillMode = g.wire ? D3D12_FILL_MODE_WIREFRAME : D3D12_FILL_MODE_SOLID; r.CullMode = g.cull == Cull::Back ? D3D12_CULL_MODE_BACK : g.cull == Cull::Front ? D3D12_CULL_MODE_FRONT : D3D12_CULL_MODE_NONE; r.FrontCounterClockwise = TRUE; r.DepthBias = g.bias; r.SlopeScaledDepthBias = g.slopeBias; r.DepthClipEnable = g.clipDepth;
        static const D3D12_COMPARISON_FUNC cmp[] = {D3D12_COMPARISON_FUNC_ALWAYS, D3D12_COMPARISON_FUNC_GREATER_EQUAL, D3D12_COMPARISON_FUNC_EQUAL, D3D12_COMPARISON_FUNC_ALWAYS, D3D12_COMPARISON_FUNC_GREATER, D3D12_COMPARISON_FUNC_LESS_EQUAL}; d.DepthStencilState.DepthEnable = g.ds != Fmt::None && g.depth != Cmp::Off; d.DepthStencilState.DepthFunc = cmp[(int)g.depth]; d.DepthStencilState.DepthWriteMask = g.depthWrite ? D3D12_DEPTH_WRITE_MASK_ALL : D3D12_DEPTH_WRITE_MASK_ZERO; d.DSVFormat = dsFmt(g.ds);
        d.BlendState.IndependentBlendEnable = TRUE; for (u32 i = 0; i < 8; i++) { auto& b = d.BlendState.RenderTarget[i]; b.RenderTargetWriteMask = g.mask; b.BlendOp = b.BlendOpAlpha = D3D12_BLEND_OP_ADD; b.LogicOp = D3D12_LOGIC_OP_NOOP; b.SrcBlend = b.SrcBlendAlpha = D3D12_BLEND_ONE; b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_ZERO; b.BlendEnable = g.blend[i] != Blend::Off;
            switch (g.blend[i]) { case Blend::Alpha: b.SrcBlend = D3D12_BLEND_SRC_ALPHA; b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_INV_SRC_ALPHA; break; case Blend::Premul: b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_INV_SRC_ALPHA; break; case Blend::Add: b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_ONE; break; case Blend::Multiply: b.SrcBlend = D3D12_BLEND_ZERO; b.DestBlend = D3D12_BLEND_SRC_COLOR; b.SrcBlendAlpha = D3D12_BLEND_ZERO; b.DestBlendAlpha = D3D12_BLEND_SRC_ALPHA; break; case Blend::Min: b.BlendOp = b.BlendOpAlpha = D3D12_BLEND_OP_MIN; b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_ONE; break; case Blend::Max: b.BlendOp = b.BlendOpAlpha = D3D12_BLEND_OP_MAX; b.DestBlend = b.DestBlendAlpha = D3D12_BLEND_ONE; break; default: break; }
            if (g.rt[i] != Fmt::None) { d.RTVFormats[i] = viewFmt(g.rt[i]); d.NumRenderTargets = i + 1; } }
        HRESULT h = dev->CreateGraphicsPipelineState(&d, IID_PPV_ARGS(&o)); if (FAILED(h)) return noPipeline(p, h);
    }
    p->ms = f32((clk::now() - t) * 1e3); p->p.store(o, std::memory_order_release); psoReady++;
}
static void buildAll() { for (;;) { PsoRec* r; { std::lock_guard l(mx); if (psoQueue.empty()) { psoThreads--; return; } auto i = std::max_element(psoQueue.begin(), psoQueue.end(), [](auto* a, auto* b) { return a->weight < b->weight; }); r = *i; psoQueue.erase(i); } build(r); } }   // two threads: more only stand in each other's way in the console's driver
static Pso add(PsoRec* r) { u32 id; bool more = false; { u64 n = 0; for (auto& s : {r->cs ? r->name : r->vs, r->ps}) if (!s.empty()) n += pack::find("shader/" + s).bytes.size(); r->weight = n + (r->name.rfind("ui", 0) == 0 ? 1ull << 32 : 0); }   // the interface first, it shows the loading; then the big ones
    { std::lock_guard l(mx); if (psos.capacity() < 512) psos.reserve(512); CHECK(psos.size() < 512, "far too many pipelines"); psos.push_back(r); id = u32(psos.size() - 1); psoQueue.push_back(r); if (psoThreads < 2) psoThreads++, more = true; } if (more) jobs::later(buildAll); return {id}; }
Pso pso(const GfxDesc& d) { auto* r = new PsoRec; r->g = d; r->vs = d.vs; r->ps = d.ps ? d.ps : ""; r->name = d.name ? d.name : d.ps ? d.ps : d.vs; return add(r); }
Pso pso(const char* cs) { auto* r = new PsoRec; r->cs = true; r->name = cs; return add(r); }
u32 remake(bool (*changed)(const std::string&)) { u32 n = 0; waitIdle(); for (auto* p : psos) if (p && (p->cs ? changed(p->name) : changed(p->vs) || (!p->ps.empty() && changed(p->ps)))) { auto* old = p->p.exchange(nullptr); build(p); psoReady--; if (old) old->Release(); n++; } return n; }   // tools only: makes pipelines again whose shaders have changed
u32 pipelinesWanted() { return u32(psos.size() - 1); } u32 pipelinesReady() { return psoReady; } static Pso pClear; void startPipes() { if (!pClear) pClear = pso("clear.cs"); }   // the ones this layer needs itself
void waitForPipelines() { while (psoReady < pipelinesWanted()) std::this_thread::sleep_for(std::chrono::milliseconds(1)); }
std::vector<const char*> refused() { std::vector<const char*> v; std::lock_guard l(mx); for (auto* p : psos) if (p && p->broken) v.push_back(p->name.c_str()); return v; }
std::vector<PsoTime> slowestPipelines(u32 n) { std::vector<PsoTime> v; for (auto* p : psos) if (p) v.push_back({p->name.c_str(), p->ms}); std::sort(v.begin(), v.end(), [](auto& a, auto& b) { return a.ms > b.ms; }); if (v.size() > n) v.resize(n); return v; }

// ---- for accel.cpp (ray tracing), which binds a root signature of its own
u64 tableStart() { return d3d::gpuStart(table).ptr; } void ours(Cmd& c) { psoBound = 0; c.l->SetComputeRootSignature(root); c.l->SetComputeRootDescriptorTable(3, d3d::gpuStart(table)); }

// ---- for this frame only
Tmp tmp(u64 size, u32 align) {
    if (!dev) { static std::vector<u8> all(32 << 20); static std::atomic<u64> at; u64 n = (size + 511) & ~255ull; CHECK(n < all.size(), "too much passing memory at once"); u64 a; do a = at.fetch_add(n) % all.size(); while (a + n > all.size()); return {all.data() + ((a + 255) & ~255ull), 0, 1, (u32)a}; }
    for (;;) { u32 i = F->tmpNow.load(std::memory_order_acquire); Chunk* c = F->tmp[i]; u64 a = c->at.fetch_add(size + align, std::memory_order_relaxed); a = (a + align - 1) & ~u64(align - 1); if (a + size <= c->size) return {c->p + a, c->va + a, c->srv, (u32)a};
        std::lock_guard l(tmpMx); if (F->tmpNow.load() == i) { if (i + 1 >= F->tmp.size()) { CHECK(F->tmp.size() < 64, "passing memory without end"); F->tmp.push_back(chunk(std::max(TMP, size + align))); WARN("this frame needs more than %u MB of passing memory", (u32)(TMP >> 20) * (i + 1)); } F->tmpNow.store(i + 1, std::memory_order_release); } }
}
// ---- surface
void setSurface(Surface* s) { for (auto& t : backTex) if (t) { drop(t); t = {}; } surface = s; if (!s) return; for (u32 i = 0; i < s->count; i++) { auto* t = new TexRec; t->r = s->back(i); t->own = false; t->d = {s->w, s->h, 1, 1, s->fmt, Target, {}, "screen"}; t->srv = 0; backTex[i] = {put(texs, freeTex, t)}; } }
Tex backBuffer() { return surface ? backTex[surface->current()] : Tex{}; } U2 screen() { return surface ? U2{surface->w, surface->h} : U2{}; }

// ---- commands
static D3D12_RESOURCE_STATES states(St s) { switch (s) { case St::Read: return D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE | D3D12_RESOURCE_STATE_PIXEL_SHADER_RESOURCE; case St::Write: return D3D12_RESOURCE_STATE_UNORDERED_ACCESS; case St::Target: return D3D12_RESOURCE_STATE_RENDER_TARGET; case St::Depth: return D3D12_RESOURCE_STATE_DEPTH_WRITE; case St::DepthRead: return D3D12_RESOURCE_STATE_DEPTH_READ | D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE | D3D12_RESOURCE_STATE_PIXEL_SHADER_RESOURCE; case St::CopyFrom: return D3D12_RESOURCE_STATE_COPY_SOURCE; case St::CopyTo: return D3D12_RESOURCE_STATE_COPY_DEST; case St::Args: return D3D12_RESOURCE_STATE_INDIRECT_ARGUMENT | D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE; case St::Index: return D3D12_RESOURCE_STATE_INDEX_BUFFER | D3D12_RESOURCE_STATE_VERTEX_AND_CONSTANT_BUFFER | D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE | D3D12_RESOURCE_STATE_PIXEL_SHADER_RESOURCE; default: return D3D12_RESOURCE_STATE_COMMON; } }
static void change(ID3D12Resource* r, u32 sub, St a, St b) { D3D12_RESOURCE_BARRIER x{}; x.Type = D3D12_RESOURCE_BARRIER_TYPE_TRANSITION; x.Transition = {r, sub, states(a), states(b)}; pend.push_back(x); }
static void waitWrites(ID3D12Resource* r) { for (auto& p : pend) if (p.Type == D3D12_RESOURCE_BARRIER_TYPE_UAV && p.UAV.pResource == r) return; D3D12_RESOURCE_BARRIER x{}; x.Type = D3D12_RESOURCE_BARRIER_TYPE_UAV; x.UAV.pResource = r; pend.push_back(x); }
Cmd& Cmd::to(Tex x, St s, i32 mip) {
    auto& t = T(x); if (onlyRead(t.d)) { if (s == St::Read) { bool rests = true; for (u32 m = mip >= 0 ? (u32)mip : 0; m < (mip >= 0 ? (u32)mip + 1 : t.d.mips); m++) rests &= t.st[m] == St::Common; if (rests) return *this; } if (!t.noted) { t.noted = true; texsTouched.push_back(x.id); } } if (mip >= 0) { if (t.st[mip] == s) { if (s == St::Write) waitWrites(t.r); return *this; } u32 layers = t.d.use & Volume ? 1 : t.d.d; for (u32 i = 0; i < layers; i++) change(t.r, (u32)mip + i * t.d.mips, t.st[mip], s); t.st[mip] = s; return *this; }
    bool same = true; for (u32 m = 1; m < t.d.mips; m++) same &= t.st[m] == t.st[0]; if (same) { if (t.st[0] == s) { if (s == St::Write) waitWrites(t.r); return *this; } change(t.r, D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES, t.st[0], s); for (u32 m = 0; m < t.d.mips; m++) t.st[m] = s; } else for (u32 m = 0; m < t.d.mips; m++) if (t.st[m] != s) to(x, s, (i32)m); return *this;
}
Cmd& Cmd::to(Buf x, St s) { auto& b = B(x); if (b.st == s) { if (s == St::Write) waitWrites(b.r); return *this; } if (b.st == St::Common) bufsTouched.push_back(x.id); if (!(b.d.use & Readback)) { change(b.r, D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES, b.st, s); b.st = s; } return *this; }
void Cmd::again(Buf b) { waitWrites(B(b).r); } void Cmd::again(Tex t) { waitWrites(T(t).r); }
void Cmd::barriers() { if (!pend.empty()) { work.stops++; work.changes += (u32)pend.size(); l->ResourceBarrier((u32)pend.size(), pend.data()); pend.clear(); } }
static u32 rtvOf(Tex x, u32 mip, u32 slice) {
    auto& t = T(x); u32 key = mip | slice << 8; for (auto& v : t.views) if (v.key == key) return v.at; u32 n = freeRtv.empty() ? nextRtv++ : freeRtv.back(); if (!freeRtv.empty()) freeRtv.pop_back(); CHECK(n < VIEWS); D3D12_RENDER_TARGET_VIEW_DESC d{}; d.Format = viewFmt(t.d.fmt); if (t.d.use & Volume) { d.ViewDimension = D3D12_RTV_DIMENSION_TEXTURE3D; d.Texture3D = {mip, slice, 1}; } else if (t.d.d > 1) { d.ViewDimension = D3D12_RTV_DIMENSION_TEXTURE2DARRAY; d.Texture2DArray = {mip, slice, 1, 0}; } else { d.ViewDimension = D3D12_RTV_DIMENSION_TEXTURE2D; d.Texture2D = {mip, 0}; } dev->CreateRenderTargetView(t.r, &d, at(rtvs, n, stepRtv)); t.views.push_back({key, n}); return n;
}
static u32 dsvOf(Tex x, u32 slice, bool ro) { auto& t = T(x); u32 key = slice << 8 | (ro ? 1 : 0); for (auto& v : t.views) if (v.key == key) return v.at; u32 n = freeDsv.empty() ? nextDsv++ : freeDsv.back(); if (!freeDsv.empty()) freeDsv.pop_back(); CHECK(n < VIEWS); D3D12_DEPTH_STENCIL_VIEW_DESC d{}; d.Format = dsFmt(t.d.fmt); d.Flags = ro ? D3D12_DSV_FLAG_READ_ONLY_DEPTH : D3D12_DSV_FLAG_NONE; if (t.d.d > 1) { d.ViewDimension = D3D12_DSV_DIMENSION_TEXTURE2DARRAY; d.Texture2DArray = {0, slice, 1}; } else d.ViewDimension = D3D12_DSV_DIMENSION_TEXTURE2D; dev->CreateDepthStencilView(t.r, &d, at(dsvs, n, stepDsv)); t.views.push_back({key, n}); return n; }
void Cmd::targets(std::initializer_list<Tex> color, Tex depth, u32 slice, bool ro, u32 mip) {
    D3D12_CPU_DESCRIPTOR_HANDLE r[8], z{}; u32 n = 0; U2 s{}; for (Tex t : color) { to(t, St::Target, desc(t).mips > 1 ? (i32)mip : -1); r[n++] = at(rtvs, rtvOf(t, mip, slice), stepRtv); s = {std::max(1u, desc(t).w >> mip), std::max(1u, desc(t).h >> mip)}; } if (depth) { to(depth, ro ? St::DepthRead : St::Depth); z = at(dsvs, dsvOf(depth, slice, ro), stepDsv); if (!n) s = {desc(depth).w, desc(depth).h}; }
    barriers(); l->OMSetRenderTargets(n, n ? r : nullptr, FALSE, depth ? &z : nullptr); viewport(0, 0, (f32)s.x, (f32)s.y); scissor(0, 0, (i32)s.x, (i32)s.y);
}
void Cmd::clear(Tex t, u32 slice) { clear(t, desc(t).clear, slice); }
void Cmd::clear(Tex t, V4 c, u32 slice) { if (desc(t).use & Depth) { to(t, St::Depth); barriers(); l->ClearDepthStencilView(at(dsvs, dsvOf(t, slice, false), stepDsv), D3D12_CLEAR_FLAG_DEPTH, c.x, 0, 0, nullptr); } else { to(t, St::Target); barriers(); l->ClearRenderTargetView(at(rtvs, rtvOf(t, 0, slice), stepRtv), &c.x, 0, nullptr); } }
void Cmd::clearBuf(Buf b, u32 v) { startPipes(); to(b, St::Write); use(pClear); struct { u32 uav, words, value, pad; } k{uav(b), u32(desc(b).size / 4), v, 0}; push(k); dispatch((k.words + 255) / 256 > 65535 ? 65535 : (k.words + 255) / 256); again(b); }
void Cmd::viewport(f32 x, f32 y, f32 w, f32 h, f32 a, f32 b) { D3D12_VIEWPORT v{x, y, w, h, a, b}; l->RSSetViewports(1, &v); } void Cmd::scissor(i32 x, i32 y, i32 w, i32 h) { D3D12_RECT r{x, y, x + w, y + h}; l->RSSetScissorRects(1, &r); }
static bool csNow;
void Cmd::use(Pso p) { ASSERT(p.id); PsoRec* r = psos[p.id]; ID3D12PipelineState* s = r->p.load(std::memory_order_acquire); if (!s && !r->broken.load(std::memory_order_acquire)) { WARN("pipeline %s is wanted before it is ready", r->name.c_str()); while (!(s = r->p.load(std::memory_order_acquire)) && !r->broken.load(std::memory_order_acquire)) std::this_thread::sleep_for(std::chrono::milliseconds(1)); } csNow = r->cs; skipNow = !s || leftOut; if (!s) return; if (psoBound != p.id) { l->SetPipelineState(s); psoBound = p.id; } if (!r->cs) l->IASetPrimitiveTopology(r->g.points ? D3D_PRIMITIVE_TOPOLOGY_POINTLIST : r->g.lines ? D3D_PRIMITIVE_TOPOLOGY_LINELIST : D3D_PRIMITIVE_TOPOLOGY_TRIANGLELIST); }
void Cmd::frameVa(u64 va) { l->SetGraphicsRootConstantBufferView(1, va); l->SetComputeRootConstantBufferView(1, va); } void Cmd::passVa(u64 va) { l->SetGraphicsRootConstantBufferView(2, va); l->SetComputeRootConstantBufferView(2, va); }
void Cmd::push(const void* p, u32 n, u32 a) { ASSERT(n + a <= 24); if (csNow) l->SetComputeRoot32BitConstants(0, n, p, a); else l->SetGraphicsRoot32BitConstants(0, n, p, a); }
static bool indirectOff; void noIndirect() { indirectOff = true; } static bool refusedHere(const char* what) { if (!indirectOff) return false; static u32 told; if (told < 5) { told++; WARN("%s in pass \"%s\" is left out: no indirect work on this machine", what, here::pass.load()); } return true; }
void Cmd::dispatch(u32 x, u32 y, u32 z) { if (skipNow) return; barriers(); work.runs++; l->Dispatch(x, y, z); } void Cmd::dispatchIndirect(Buf a, u64 o) { if (skipNow || refusedHere("an indirect run")) return; to(a, St::Args); barriers(); l->ExecuteIndirect(sigDispatch, 1, B(a).r, o, nullptr, 0); }
void Cmd::index(Buf b, u64 o, bool wide) { to(b, St::Index); D3D12_INDEX_BUFFER_VIEW v{B(b).va + o, u32(B(b).d.size - o), wide ? DXGI_FORMAT_R32_UINT : DXGI_FORMAT_R16_UINT}; l->IASetIndexBuffer(&v); } void Cmd::indexTmp(const Tmp& t, u32 bytes, bool wide) { D3D12_INDEX_BUFFER_VIEW v{t.va, bytes, wide ? DXGI_FORMAT_R32_UINT : DXGI_FORMAT_R16_UINT}; l->IASetIndexBuffer(&v); }
void Cmd::draw(u32 v, u32 i) { if (skipNow) return; barriers(); work.draws++; work.points += v * i; l->DrawInstanced(v, i, 0, 0); } void Cmd::drawIndexed(u32 n, u32 i, u32 f, i32 b, u32 fi) { if (skipNow) return; barriers(); work.draws++; work.points += n * i; l->DrawIndexedInstanced(n, i, f, b, fi); }
void Cmd::rows(Buf b, u64 o) { to(b, St::Index); D3D12_VERTEX_BUFFER_VIEW v{B(b).va + o, u32(B(b).d.size - o), 4}; l->IASetVertexBuffers(0, 1, &v); } void Cmd::rowsTmp(const Tmp& t, u32 bytes) { D3D12_VERTEX_BUFFER_VIEW v{t.va, bytes, 4}; l->IASetVertexBuffers(0, 1, &v); }
void Cmd::drawRows(Buf args, u64 o, u32 max, Buf count, u64 co) { if (skipNow || !max || refusedHere("an indirect draw")) return; to(args, St::Args); if (count) to(count, St::Args); barriers(); l->ExecuteIndirect(sigRows, max, B(args).r, o, count ? B(count).r : nullptr, co); }
void Cmd::drawMany(Buf args, u64 o, u32 max, Buf count, u64 co) { if (skipNow || refusedHere("an indirect draw")) return; to(args, St::Args); if (count) to(count, St::Args); barriers(); l->ExecuteIndirect(sigDraw, max, B(args).r, o, count ? B(count).r : nullptr, co); }
void Cmd::copy(Tex a, Tex b) { to(a, St::CopyTo); to(b, St::CopyFrom); barriers(); l->CopyResource(T(a).r, T(b).r); } void Cmd::copy(Buf a, u64 ao, Buf b, u64 bo, u64 n) { to(a, St::CopyTo); to(b, St::CopyFrom); barriers(); l->CopyBufferRegion(B(a).r, ao, B(b).r, bo, n); }
void Cmd::copySlice(Tex a, u32 as, Tex b, u32 bs) { to(a, St::CopyTo); to(b, St::CopyFrom); barriers(); D3D12_TEXTURE_COPY_LOCATION d{}, s{}; d.pResource = T(a).r; s.pResource = T(b).r; d.Type = s.Type = D3D12_TEXTURE_COPY_TYPE_SUBRESOURCE_INDEX; d.SubresourceIndex = as * T(a).d.mips; s.SubresourceIndex = bs * T(b).d.mips; l->CopyTextureRegion(&d, 0, 0, 0, &s, nullptr); }
void Cmd::copyTmp(Buf a, u64 ao, const Tmp& t, u64 n) { to(a, St::CopyTo); barriers(); for (auto* c : F->tmp) if (c->srv == t.srv) l->CopyBufferRegion(B(a).r, ao, c->r, t.at, n); }
static void span(u32 mark) { if (!spanOn) return; if (spanOpen) list->EndQuery(spanHeap, D3D12_QUERY_TYPE_PIPELINE_STATISTICS, nSpans++); spanOpen = mark != NONE && nSpans < SPANS; if (spanOpen) { spanMark[nSpans] = mark; list->BeginQuery(spanHeap, D3D12_QUERY_TYPE_PIPELINE_STATISTICS, nSpans); } }
// --without=sky,water: these passes are recorded without their draws and runs, to find the one a machine stumbles over
static bool isLeftOut(const char* n) { static const std::string w = "," + plat::option("without") + ","; return w.size() > 2 && w.find("," + std::string(n) + ",") != std::string::npos; }
static void crumb(const char* n, bool end) { here::pass.store(end ? "between passes" : n, std::memory_order_relaxed); u32 k = ++trailN; trail[k % 256] = {n, end, frameNo}; if (!list2) return; u64 va = crumbs->GetGPUVirtualAddress() + u64(F - frames) * 8; D3D12_WRITEBUFFERIMMEDIATE_PARAMETER p[2] = {{va, k}, {va + 4, k}}; D3D12_WRITEBUFFERIMMEDIATE_MODE m[2] = {D3D12_WRITEBUFFERIMMEDIATE_MODE_MARKER_IN, D3D12_WRITEBUFFERIMMEDIATE_MODE_MARKER_OUT}; list2->WriteBufferImmediate(2, p, m); }
void Cmd::begin(const char* n) { crumb(n, false); if (leftOut || isLeftOut(n)) leftOut++, skipNow = true; if (F->nStamps + 2 > STAMPS) { passStack.push_back(NONE); return; } u32 a = F->nStamps++; barriers(); l->EndQuery(stampHeap, D3D12_QUERY_TYPE_TIMESTAMP, u32(F - frames) * STAMPS + a); passStack.push_back((u32)F->marks.size()); span((u32)F->marks.size()); F->marks.push_back({n, (u32)passStack.size() - 1, a, a, clk::now(), 0, work}); }
void Cmd::end() { if (leftOut) leftOut--, skipNow = leftOut > 0; u32 i = passStack.back(); passStack.pop_back(); crumb(i == NONE ? "?" : F->marks[i].n, true); if (i == NONE || F->nStamps >= STAMPS) return; span(passStack.empty() ? NONE : passStack.back()); u32 b = F->nStamps++; l->EndQuery(stampHeap, D3D12_QUERY_TYPE_TIMESTAMP, u32(F - frames) * STAMPS + b); F->marks[i].b = b; auto& m = F->marks[i]; m.cpu = f32((clk::now() - m.from) * 1e3); m.w = {work.draws - m.w.draws, work.points - m.w.points, work.runs - m.w.runs, work.stops - m.w.stops, work.changes - m.w.changes}; }

static void retire(Frame& f) { // the chip has finished this one
    { std::lock_guard l(mx); for (auto& r : f.dead) { r.r->Release(); unplace(r.place); } freeNumbers.insert(freeNumbers.end(), f.deadNumbers.begin(), f.deadNumbers.end()); for (u32 v : f.deadViews) (v >> 31 ? freeDsv : freeRtv).push_back(v & 0x7fffffff); f.dead.clear(); f.deadNumbers.clear(); f.deadViews.clear(); }
    for (auto& b : f.backs) b.f(b.who, {f.backP + b.at, b.size}); f.backs.clear(); f.backAt = 0;
    if (!f.marks.empty()) { lastTimes.clear(); for (auto& m : f.marks) { f32 ms = m.b > m.a ? f32(f64(f.stampP[m.b] - f.stampP[m.a]) * stampMs) : 0; auto& h = hist[m.n]; h.v[h.n++ % 120] = ms; h.avg = h.n == 1 ? ms : h.avg + (ms - h.avg) * .05f; h.cpu = h.n == 1 ? m.cpu : h.cpu + (m.cpu - h.cpu) * .05f; f32 w = 0; for (f32 v : h.v) w = std::max(w, v); lastTimes.push_back({m.n, m.depth, ms, h.avg, w, h.cpu, m.w}); } lastMs = lastTimes[0].ms; } f.marks.clear(); f.nStamps = 0;
    for (auto* c : f.tmp) c->at = 0; f.tmpNow = 0;
}
Cmd& begin() {
    flushFills(); Frame& f = frames[frameNo % FRAMES]; { f64 t = clk::now(); waitFor(fence, f.fence, "waiting for the picture before last"); here::waited += (clk::now() - t) * 1e3; } F = &f; retire(f); HR(f.a->Reset()); HR(list->Reset(f.a, nullptr));
    for (u32 b : bufsTouched) if (bufs[b]) bufs[b]->st = St::Common; bufsTouched.clear(); recording = true; // buffers fall back to "common" when a list has run
    psoBound = 0; csNow = skipNow = false; list->SetDescriptorHeaps(1, &table); list->SetGraphicsRootSignature(root); list->SetComputeRootSignature(root); D3D12_GPU_DESCRIPTOR_HANDLE h = d3d::gpuStart(table); list->SetGraphicsRootDescriptorTable(3, h); list->SetComputeRootDescriptorTable(3, h); cmd.begin("frame"); if (!lates.empty()) { std::vector<Late> a; { std::lock_guard l(lateMx); a.swap(lates); } for (auto& x : a) putIn(x); } return cmd;
}
void end() {
    for (u32 i : texsTouched) if (texs[i]) { texs[i]->noted = false; cmd.to(Tex{i}, St::Common); } texsTouched.clear(); recording = false; Tex b = backBuffer(); if (b) cmd.to(b, St::Common); cmd.barriers(); cmd.end(); CHECK(passStack.empty(), "a pass was not ended"); if (F->nStamps) list->ResolveQueryData(stampHeap, D3D12_QUERY_TYPE_TIMESTAMP, u32(F - frames) * STAMPS, F->nStamps, F->stamps, 0); if (spanOn && nSpans) list->ResolveQueryData(spanHeap, D3D12_QUERY_TYPE_PIPELINE_STATISTICS, 0, nSpans, spanBack, 0);
    HR(list->Close()); flushFills(); u64 mine; { std::lock_guard l(fillMx); /* copies that are sent from now on wait for this picture, and it waits for none of them */ if (cfenceNow) HR(q->Wait(cfence, cfenceNow)); /* what this picture filled is there before it is drawn */ static const bool noChip = plat::option("nochip") != ""; /* everything is recorded, nothing is drawn: shows what the processor pays for a picture, on any machine */ ID3D12CommandList* ls[] = {list}; if (!noChip) q->ExecuteCommandLists(1, ls); mine = ++fenceNow; } if (surface) { f64 t = clk::now(); surface->present(); here::waited += (clk::now() - t) * 1e3; } HR(q->Signal(fence, mine)); F->fence = mine; frameNo++; if (HRESULT gone = dev->GetDeviceRemovedReason(); FAILED(gone)) [[unlikely]] lost("a look after the picture", (u32)gone);   // a chip that is gone says nothing by itself: fences go on, and nothing is drawn
}
void countNext() { if (!spanHeap) { D3D12_QUERY_HEAP_DESC d{D3D12_QUERY_HEAP_TYPE_PIPELINE_STATISTICS, SPANS, 0}; if (FAILED(dev->CreateQueryHeap(&d, IID_PPV_ARGS(&spanHeap)))) return; spanBack = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(SPANS * sizeof(D3D12_QUERY_DATA_PIPELINE_STATISTICS)), D3D12_RESOURCE_STATE_COPY_DEST); } spanOn = true; spanOpen = false; nSpans = 0; }
std::vector<Counted> counted() {
    std::vector<Counted> out; if (!spanOn) return out; spanOn = false; waitIdle(); for (auto& m : F->marks) out.push_back({m.n, m.depth}); D3D12_QUERY_DATA_PIPELINE_STATISTICS* p = nullptr; HR(spanBack->Map(0, nullptr, (void**)&p));
    for (u32 i = 0; i < nSpans; i++) if (spanMark[i] < out.size()) { auto& o = out[spanMark[i]]; o.corners += p[i].VSInvocations; o.triangles += p[i].CInvocations; o.shown += p[i].CPrimitives; o.pixels += p[i].PSInvocations; o.threads += p[i].CSInvocations; } spanBack->Unmap(0, nullptr); return out;
}
const std::vector<Time>& times() { return lastTimes; } f32 frameMs() { return lastMs; }
void readBack(Cmd& c, Buf b, u64 o, u32 n, void (*f)(void*, std::span<const u8>), void* who) { u32 a = (F->backAt + 15) & ~15u; if (a + n > BACK) { WARN("too much to read back in one frame"); return; } c.to(b, St::CopyFrom); c.barriers(); c.l->CopyBufferRegion(F->back, a, B(b).r, o, n); F->backAt = a + n; F->backs.push_back({f, who, a, n}); }
std::vector<u8> readNow(Tex x, u32 mip) {
    waitIdle(); auto& t = T(x); auto fi = info(t.d.fmt); u32 w = std::max(1u, t.d.w >> mip), h = std::max(1u, t.d.h >> mip), bw = (w + fi.block - 1) / fi.block, bh = (h + fi.block - 1) / fi.block; u64 row = u64(bw) * fi.bytes, pitch = (row + 255) & ~255ull; ID3D12Resource* r = committed(D3D12_HEAP_TYPE_READBACK, bufDesc(pitch * bh), D3D12_RESOURCE_STATE_COPY_DEST);
    ID3D12CommandAllocator* a; ID3D12GraphicsCommandList* l; HR(dev->CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_DIRECT, IID_PPV_ARGS(&a))); HR(dev->CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_DIRECT, a, nullptr, IID_PPV_ARGS(&l))); D3D12_RESOURCE_BARRIER b{}; b.Transition = {t.r, mip, states(t.st[mip]), D3D12_RESOURCE_STATE_COPY_SOURCE}; bool move = b.Transition.StateBefore != b.Transition.StateAfter; if (move) l->ResourceBarrier(1, &b);
    D3D12_TEXTURE_COPY_LOCATION d{}, s{}; s.pResource = t.r; s.Type = D3D12_TEXTURE_COPY_TYPE_SUBRESOURCE_INDEX; s.SubresourceIndex = mip; d.pResource = r; d.Type = D3D12_TEXTURE_COPY_TYPE_PLACED_FOOTPRINT; d.PlacedFootprint.Footprint = {resFmt(t.d.fmt), w, h, 1, (u32)pitch}; l->CopyTextureRegion(&d, 0, 0, 0, &s, nullptr); if (move) { std::swap(b.Transition.StateBefore, b.Transition.StateAfter); l->ResourceBarrier(1, &b); } HR(l->Close());
    ID3D12CommandList* ls[] = {l}; q->ExecuteCommandLists(1, ls); waitIdle(); u8* p; HR(r->Map(0, nullptr, (void**)&p)); std::vector<u8> out(row * bh); for (u32 y = 0; y < bh; y++) memcpy(out.data() + y * row, p + y * pitch, row); rel(r); rel(l); rel(a); return out;
}
}
