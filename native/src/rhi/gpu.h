// The graphics chip as the rest of the game sees it. Small on purpose: textures, buffers, pipelines, one command list per frame.
//
// BINDLESS: every texture and buffer has a number (srv/uav) in ONE big table. Shaders get numbers in their constants and look things up themselves (shaders/bind.hlsli).
// STATES are tracked: say what you are going to do with a thing (c.read / c.write / c.target ...) and the barriers are placed for you, gathered before the next draw or dispatch.
// PIPELINES are made at the start by worker threads, all of them, before the first picture. Never during play. We aim for fewer than 60.
// Rows of a frame: gpu::begin() -> Cmd& -> passes, each inside { GPU_PASS(c, "name"); ... } -> gpu::end(). Times per pass come back two frames later (gpu::times()).
#pragma once
#include "../core/math.h"
#include "../core/types.h"
#include <string>
#include <string_view>
#include <initializer_list>
#include <vector>
struct ID3D12GraphicsCommandList; struct ID3D12Resource; struct ID3D12Device; struct ID3D12CommandQueue;
namespace gpu {
enum class Fmt : u8 { None, R8, RG8, RGBA8, RGBA8s, BGRA8, RGB10A2, R11G11B10, RGB9E5, R16f, RG16f, RGBA16f, R16, RG16, RG16s, RGBA16, R32f, RG32f, RGBA32f, R32u, RG32u, RGBA32u, R8u, R16u, BC1, BC1s, BC3, BC3s, BC4, BC5, BC6H, BC7, BC7s, D16, D32, D24S8, Count };
struct FmtInfo { u8 bytes, block; bool depth; };                   // bytes per pixel, or per 4x4 block if block == 4
FmtInfo info(Fmt f);
struct Tex { u32 id = 0; explicit operator bool() const { return id != 0; } bool operator==(const Tex&) const = default; };
struct Buf { u32 id = 0; explicit operator bool() const { return id != 0; } bool operator==(const Buf&) const = default; };
struct Pso { u32 id = 0; explicit operator bool() const { return id != 0; } };
enum Use : u32 { Target = 1, Depth = 2, Write = 4 /* a compute shader or pixel shader writes it */, Cube = 8, Volume = 16, Args = 32 /* holds arguments of indirect draws */, Readback = 64 };
struct TexDesc { u32 w = 1, h = 1, d = 1 /* layers, or depth of a Volume */, mips = 1; Fmt fmt = Fmt::RGBA8; u32 use = 0; V4 clear{}; const char* name = "?"; };
struct BufDesc { u64 size = 0; u32 use = 0; const char* name = "?"; };

// ---- starting and ending (the platform does this)
struct Surface { virtual ~Surface() = default; virtual ID3D12Resource* back(u32 i) = 0; virtual u32 current() = 0; virtual void present() = 0; u32 w = 0, h = 0, count = 3; Fmt fmt = Fmt::RGB10A2; };
struct Caps { char name[128]; u32 featureLevel, shaderModel, bindingTier, waveMin, waveMax, rayTier, meshTier; bool uma, typedLoad, int16, enhancedBarriers; u64 budget, dedicated; };
bool start(ID3D12Device* useThis = nullptr);                       // null: makes the default device
const Caps& caps(); ID3D12Device* device(); ID3D12CommandQueue* queue();
void setSurface(Surface* s); Tex backBuffer(); U2 screen();
void waitIdle(); void stop(); [[noreturn]] void giveUp(const char* what);   // the chip does not answer: log where it was, end the program

// ---- things
Tex make(const TexDesc& d); Buf make(const BufDesc& d);
void drop(Tex t); void drop(Buf b);                                 // really freed when no frame uses it any more
const TexDesc& desc(Tex t); const BufDesc& desc(Buf b);
u32 srv(Tex t); u32 srvMip(Tex t, u32 mip); u32 srv(Buf b); u32 uav(Tex t, u32 mip = 0); u32 uav(Buf b);   // numbers for the shaders. Buffers are byte-addressed (ByteAddressBuffer)
u64 address(Buf b);
u64 bytesUsed();                                                   // all textures and buffers together
struct UsedBy { const char* name; u64 bytes; }; std::vector<UsedBy> biggest(u32 n);

// ---- filling at loading time or in the background; any thread. The data is copied at once. Visible to the shaders from the next begin() on.
void fill(Tex t, std::span<const u8> allMips, u32 layer = 0);       // mips one after the other, rows packed tightly, as tools/pack.py writes them
void fill(Buf b, std::span<const u8> bytes, u64 at = 0);
Buf makeFilled(std::span<const u8> bytes, const char* name, u32 use = 0);
void flushFills();                                                  // sends them off; begin() does it too

// ---- pipelines
enum class Blend : u8 { Off, Alpha, Add, Premul, Multiply, Min, Max };
enum class Cull : u8 { Back, Front, None };
enum class Cmp : u8 { Off, GreaterEqual, Equal, Always, Greater, LessEqual };   // depth is reversed: GreaterEqual is the normal one
struct GfxDesc { const char* vs = nullptr; const char* ps = nullptr; Fmt rt[8] = {}; Fmt ds = Fmt::None; Cmp depth = Cmp::GreaterEqual; bool depthWrite = true; Cull cull = Cull::Back; Blend blend[8] = {}; f32 slopeBias = 0; i32 bias = 0; bool lines = false, points = false, wire = false, clipDepth = true; u8 mask = 15; const char* name = nullptr; bool rows = false /* the vertex shader gets  uint row : ROW  out of the buffer given with c.rows(): one number per instance, counted from firstInstance */; };
Pso pso(const GfxDesc& d);                                         // vs, ps: names of files in shaders/, without ending: "forest.vs" -> pack "shader/forest.vs"
Pso pso(const char* cs);                                           // a compute shader
u32 remake(bool (*changed)(const std::string&));                  // tools (--live): makes pipelines again whose shader files have changed
void waitForPipelines(); void startPipes(); u32 pipelinesWanted(); u32 pipelinesReady();
struct PsoTime { const char* name; f32 ms; }; std::vector<PsoTime> slowestPipelines(u32 n); std::vector<const char*> refused();   // those that the driver did not take: they draw nothing

// ---- memory that lives for this frame only: constants, instance lists, vertices of the interface
struct Tmp { void* p; u64 va; u32 srv; u32 at; template <class T> T* as() { return static_cast<T*>(p); } };  // shader: tables[srv].Load(at)
Tmp tmp(u64 size, u32 align = 256);
template <class T> Tmp tmp(const T& v) { Tmp t = tmp(sizeof(T)); memcpy(t.p, &v, sizeof(T)); return t; }
template <class T> Tmp tmp(std::span<const T> v) { Tmp t = tmp(v.size_bytes() + 4, 16); memcpy(t.p, v.data(), v.size_bytes()); return t; }

// ---- the frame
enum class St : u16 { Common, Read /* any shader */, Write, Target, Depth, DepthRead /* tested and read by shaders at once */, CopyFrom, CopyTo, Args, Present, Index };
struct Cmd {
    ID3D12GraphicsCommandList* l = nullptr;
    Cmd& to(Tex t, St s, i32 mip = -1); Cmd& to(Buf b, St s);
    Cmd& read(std::initializer_list<Tex> t) { for (auto x : t) to(x, St::Read); return *this; }
    Cmd& write(std::initializer_list<Tex> t) { for (auto x : t) to(x, St::Write); return *this; }
    Cmd& read(std::initializer_list<Buf> t) { for (auto x : t) to(x, St::Read); return *this; }
    Cmd& write(std::initializer_list<Buf> t) { for (auto x : t) to(x, St::Write); return *this; }
    void again(Buf b); void again(Tex t);                          // two writes one after the other to the same thing: the second waits for the first
    void barriers();                                               // sends what has gathered (draw and dispatch do it)
    void targets(std::initializer_list<Tex> color, Tex depth = {}, u32 slice = 0, bool depthReadOnly = false, u32 mip = 0);  // sets the viewport too
    void clear(Tex t, u32 slice = 0); void clear(Tex t, V4 c, u32 slice = 0); void clearBuf(Buf b, u32 value = 0);
    void viewport(f32 x, f32 y, f32 w, f32 h, f32 z0 = 0, f32 z1 = 1); void scissor(i32 x, i32 y, i32 w, i32 h);
    void use(Pso p);
    void frame(const Tmp& c) { frameVa(c.va); } void pass(const Tmp& c) { passVa(c.va); }   // constant buffers b1 and b2
    void frameVa(u64 va); void passVa(u64 va);
    template <class T> void push(const T& v, u32 at = 0) { static_assert(sizeof(T) % 4 == 0 && sizeof(T) <= 96); push(&v, sizeof(T) / 4, at); }  // up to 24 numbers, b0
    void push(const void* p, u32 dwords, u32 at);
    void dispatch(u32 x, u32 y = 1, u32 z = 1);
    void dispatchFor(u32 w, u32 h, u32 g = 8) { dispatch((w + g - 1) / g, (h + g - 1) / g, 1); }
    void dispatchIndirect(Buf args, u64 at);
    void index(Buf b, u64 at = 0, bool wide = true); void indexTmp(const Tmp& t, u32 bytes, bool wide);
    void draw(u32 vertices, u32 instances = 1); void drawIndexed(u32 indices, u32 instances = 1, u32 firstIndex = 0, i32 baseVertex = 0, u32 firstInstance = 0);
    // Rows of DrawArg (one number for the shader in b0[0], then the draw); count read from a buffer, at most max.
    void drawMany(Buf args, u64 at, u32 max, Buf count, u64 countAt);
    // The quick way on this chip: rows of DrawRow, nothing but the draw; what belongs to an instance comes through ROW (GfxDesc.rows).
    void rows(Buf b, u64 at = 0); void rowsTmp(const Tmp& t, u32 bytes); void drawRows(Buf args, u64 at, u32 max, Buf count, u64 countAt);
    void copy(Tex to, Tex from); void copySlice(Tex to, u32 slice, Tex from, u32 fromSlice);   // one whole layer (the only way depth can be copied)
    void copy(Buf to, u64 toAt, Buf from, u64 fromAt, u64 size); void copyTmp(Buf to, u64 toAt, const Tmp& from, u64 size);
    void begin(const char* name); void end();
};
struct DrawArg { u32 number, indices, instances, firstIndex; i32 baseVertex; u32 firstInstance; };   // 24 bytes
struct DrawRow { u32 indices, instances, firstIndex; i32 baseVertex; u32 firstInstance; };                 // 20 bytes
Cmd& begin(); void end(); u64 frameNumber();
struct Pass : NoCopy { Cmd& c; Pass(Cmd& c, const char* n) : c(c) { c.begin(n); } ~Pass() { c.end(); } };
#define GPU_PASS(c, name) gpu::Pass LF_CAT(gpass_, __LINE__)(c, name)
void noIndirect();                                                     // from now on indirect draws and runs are left out with a warning: no console has shown yet that it can do them (scene, when it culls on the processor)
struct Work { u32 draws, points /* indices and vertices sent, in thousands when shown */, runs /* of compute shaders */, stops /* places where the chip waits for itself */, changes /* of state, inside these */; };   // the same on every machine: tools/speed.sh compares them
struct Time { const char* name; u32 depth; f32 ms, avg, worst, cpu = 0 /* ms the main thread took to record it, smoothed */; Work work{}; };    // worst: of the last 120 frames
struct Counted { const char* name; u32 depth; u64 corners = 0, triangles = 0, shown = 0 /* triangles after clipping */, pixels = 0, threads = 0; };
void countNext(); std::vector<Counted> counted();                      // test machines, --count=1: counts what each pass of the next picture costs (without its inner passes); ask for it after end() of that picture
const std::vector<Time>& times(); f32 frameMs();                      // the whole frame on the chip
// Reads a small buffer or a picture back, a few frames later: tests, exposure, picking. The function is called on the main thread.
void readBack(Cmd& c, Buf b, u64 at, u32 size, void (*f)(void*, std::span<const u8>), void* who);
std::vector<u8> readNow(Tex t, u32 mip = 0);                         // stops everything and waits: tests and screenshots only. Rows packed tightly.
}
