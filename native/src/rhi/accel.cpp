#include "accel.h"
#include "d3d.h"
#include "../core/log.h"
#include "../core/pack.h"
#include "../platform/platform.h"
#include <algorithm>
#include <map>
namespace gpu { void ours(Cmd& c); u64 tableStart(); }                  // gpu.cpp: our own root signature again after somebody bound another one
namespace {
using namespace gpu;
constexpr u32 ALIGN = 256, WORK_TRIS = 120000; constexpr u64 SCRATCH = 24ull << 20;   // triangles sorted in one picture at most: some .5 ms worked out from published 200 to 300 million a second
struct Rec { u64 at = 0, size = 0; u32 tris = 0, left = 0 /* pictures until its room may be used again */; bool live = false; };
ID3D12Device5* dev5; ID3D12Resource *pool, *scratch; u64 poolSize, inUse, scratchAt; std::map<u64, u64> room; std::vector<Rec> recs; std::vector<u32> freeRecs; u32 work; u64 worldAt, worldSize, worldScratch; bool worldGood;
struct Pipe { ID3D12PipelineState* p = nullptr; ID3D12RootSignature* sig = nullptr; };
u64 take(u64 n) { n = (n + ALIGN - 1) & ~u64(ALIGN - 1); for (auto it = room.begin(); it != room.end(); ++it) if (it->second >= n) { u64 a = it->first, left = it->second - n; room.erase(it); if (left) room[a + n] = left; inUse += n; return a; } return ~0ull; }
void give(u64 at, u64 n) { n = (n + ALIGN - 1) & ~u64(ALIGN - 1); if (!n) return; inUse -= n; auto it = room.emplace(at, n).first; if (auto nx = std::next(it); nx != room.end() && it->first + it->second == nx->first) { it->second += nx->second; room.erase(nx); } if (it != room.begin()) if (auto pr = std::prev(it); pr->first + pr->second == it->first) { pr->second += it->second; room.erase(it); } }
ID3D12Resource* big(u64 size, D3D12_RESOURCE_STATES s) { D3D12_HEAP_PROPERTIES hp{D3D12_HEAP_TYPE_DEFAULT, D3D12_CPU_PAGE_PROPERTY_UNKNOWN, D3D12_MEMORY_POOL_UNKNOWN, 0, 0}; D3D12_RESOURCE_DESC d{}; d.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER; d.Width = size; d.Height = d.DepthOrArraySize = d.MipLevels = 1; d.SampleDesc.Count = 1; d.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR; d.Flags = D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS; ID3D12Resource* r = nullptr; HRESULT h = device()->CreateCommittedResource(&hp, D3D12_HEAP_FLAG_NONE, &d, s, nullptr, IID_PPV_ARGS(&r)); if (FAILED(h)) { WARN("ray tracing: no room for %.0f MB (%08x)", size / 1048576., (u32)h); return nullptr; } return r; }
ID3D12GraphicsCommandList4* list4(Cmd& c) { static ID3D12GraphicsCommandList* of; static ID3D12GraphicsCommandList4* l; if (of != c.l) { of = c.l; if (l) l->Release(); l = nullptr; if (FAILED(c.l->QueryInterface(IID_PPV_ARGS(&l)))) l = nullptr; } return l; }
void wait(Cmd& c, ID3D12Resource* r) { D3D12_RESOURCE_BARRIER b{}; b.Type = D3D12_RESOURCE_BARRIER_TYPE_UAV; b.UAV.pResource = r; c.l->ResourceBarrier(1, &b); }
D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_INPUTS inputs(std::span<const accel::Geo> g, std::vector<D3D12_RAYTRACING_GEOMETRY_DESC>& d, u32& tris) {
    d.assign(g.size(), {}); tris = 0; for (size_t i = 0; i < g.size(); i++) { auto& o = d[i]; auto& t = o.Triangles; o.Type = D3D12_RAYTRACING_GEOMETRY_TYPE_TRIANGLES; o.Flags = D3D12_RAYTRACING_GEOMETRY_FLAG_OPAQUE; t.Transform3x4 = g[i].turn; t.IndexFormat = DXGI_FORMAT_R32_UINT; t.VertexFormat = DXGI_FORMAT_R32G32B32_FLOAT; t.IndexCount = g[i].nCorners; t.VertexCount = g[i].nPoints; t.IndexBuffer = g[i].corners; t.VertexBuffer = {g[i].points, g[i].stride}; tris += g[i].nCorners / 3; }
    D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_INPUTS in{}; in.Type = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL; in.Flags = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_BUILD_FLAG_PREFER_FAST_TRACE; in.NumDescs = (UINT)d.size(); in.DescsLayout = D3D12_ELEMENTS_LAYOUT_ARRAY; in.pGeometryDescs = d.data(); return in;
}
bool sort(Cmd& c, const D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_INPUTS& in, u64 to, u64 need) {
    auto* l = list4(c); need = (need + 255) & ~255ull; if (!l || scratchAt + need > SCRATCH) return false; c.barriers(); D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_DESC b{}; b.Inputs = in; b.DestAccelerationStructureData = pool->GetGPUVirtualAddress() + to; b.ScratchAccelerationStructureData = scratch->GetGPUVirtualAddress() + scratchAt; l->BuildRaytracingAccelerationStructure(&b, 0, nullptr); scratchAt += need; return true;   // every build of a picture has its own piece of scratch, so they need not wait for each other
}
}
namespace accel {
bool can() { auto& k = caps(); return device() && k.rayTier >= 11 && (k.shaderModel >= 0x65 || !plat::info().console /* the test machine takes such shaders though it does not say so */); }
bool start(u32 mb) {
    if (pool) return true; if (!can() || (!dev5 && FAILED(device()->QueryInterface(IID_PPV_ARGS(&dev5))))) return false; poolSize = u64(mb) << 20; if (caps().budget && bytesUsed() + poolSize + SCRATCH + (300ull << 20) > caps().budget) { WARN("ray tracing: %.0f of %.0f MB are used: no room for its %u MB", bytesUsed() / 1048576., caps().budget / 1048576., mb + 24); return false; }
    pool = big(poolSize, D3D12_RESOURCE_STATE_RAYTRACING_ACCELERATION_STRUCTURE); scratch = pool ? big(SCRATCH, D3D12_RESOURCE_STATE_UNORDERED_ACCESS) : nullptr; if (!pool || !scratch) { stop(); return false; } room.clear(); room[0] = poolSize; inUse = 0; recs.clear(); freeRecs.clear(); worldGood = false;
    D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_INPUTS in{}; in.Type = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL; in.Flags = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_BUILD_FLAG_PREFER_FAST_BUILD; in.NumDescs = MOST; in.DescsLayout = D3D12_ELEMENTS_LAYOUT_ARRAY; D3D12_RAYTRACING_ACCELERATION_STRUCTURE_PREBUILD_INFO p{}; dev5->GetRaytracingAccelerationStructurePrebuildInfo(&in, &p);
    worldSize = p.ResultDataMaxSizeInBytes; worldScratch = p.ScratchDataSizeInBytes; if (!worldSize || worldScratch * 2 > SCRATCH) { WARN("ray tracing: the machine asks for %.1f MB to sort the world", worldScratch / 1048576.); stop(); return false; } worldAt = take(worldSize); if (worldAt == ~0ull) { stop(); return false; } return true;
}
void stop() { if (pool || scratch) waitIdle(); if (pool) pool->Release(); if (scratch) scratch->Release(); pool = scratch = nullptr; recs.clear(); freeRecs.clear(); room.clear(); inUse = 0; }
void newPicture() { scratchAt = 0; work = 0; for (u32 i = 0; i < recs.size(); i++) if (auto& r = recs[i]; r.left && !--r.left) { give(r.at, r.size); r = {}; freeRecs.push_back(i); } }
u32 shape(Cmd& c, std::span<const Geo> g, const char* name) {
    if (!pool || g.empty()) return NOTHING; static std::vector<D3D12_RAYTRACING_GEOMETRY_DESC> d; u32 tris; auto in = inputs(g, d, tris); if (!tris || (work && work + tris > WORK_TRIS)) return NOTHING; D3D12_RAYTRACING_ACCELERATION_STRUCTURE_PREBUILD_INFO p{}; dev5->GetRaytracingAccelerationStructurePrebuildInfo(&in, &p);
    if (!p.ResultDataMaxSizeInBytes || scratchAt + p.ScratchDataSizeInBytes + worldScratch + 512 > SCRATCH) return NOTHING; u64 at = take(p.ResultDataMaxSizeInBytes); if (at == ~0ull) { static u32 told; if (told++ < 3) WARN("ray tracing: no room for the shape of %s (%.1f MB)", name, p.ResultDataMaxSizeInBytes / 1048576.); return NOTHING; }
    if (!sort(c, in, at, p.ScratchDataSizeInBytes)) { give(at, p.ResultDataMaxSizeInBytes); return NOTHING; } work += tris; u32 id; if (!freeRecs.empty()) { id = freeRecs.back(); freeRecs.pop_back(); } else { id = (u32)recs.size(); recs.emplace_back(); } recs[id] = {at, p.ResultDataMaxSizeInBytes, tris, 0, true}; return id;
}
bool again(Cmd& c, u32 id, std::span<const Geo> g) {
    if (!pool || id >= recs.size() || !recs[id].live) return false; static std::vector<D3D12_RAYTRACING_GEOMETRY_DESC> d; u32 tris; auto in = inputs(g, d, tris); if (work && work + tris > WORK_TRIS) return false; D3D12_RAYTRACING_ACCELERATION_STRUCTURE_PREBUILD_INFO p{}; dev5->GetRaytracingAccelerationStructurePrebuildInfo(&in, &p); if (p.ResultDataMaxSizeInBytes > recs[id].size || scratchAt + p.ScratchDataSizeInBytes + worldScratch + 512 > SCRATCH) return false;
    if (!sort(c, in, recs[id].at, p.ScratchDataSizeInBytes)) return false; work += tris; return true;
}
void drop(u32 id) { if (id < recs.size() && recs[id].live) { recs[id].live = false; recs[id].left = 4; } }
bool world(Cmd& c, std::span<const Stand> s) {
    if (!pool) return false; u32 n = std::min<u32>((u32)s.size(), MOST); Tmp t = tmp(u64(std::max(n, 1u)) * sizeof(D3D12_RAYTRACING_INSTANCE_DESC), 256); auto* o = t.as<D3D12_RAYTRACING_INSTANCE_DESC>(); u32 k = 0; u64 base = pool->GetGPUVirtualAddress();
    for (u32 i = 0; i < n; i++) { auto& x = s[i]; if (x.shape >= recs.size() || !recs[x.shape].live) continue; bool sane = true; for (f32 v : x.m) sane &= isNumber(v); if (!sane) continue; D3D12_RAYTRACING_INSTANCE_DESC q{}; memcpy(q.Transform, x.m, 48); q.InstanceID = x.number & 0xffffff; q.InstanceMask = x.mask & 255; q.Flags = D3D12_RAYTRACING_INSTANCE_FLAG_FORCE_OPAQUE | (x.oneSided ? D3D12_RAYTRACING_INSTANCE_FLAG_NONE : D3D12_RAYTRACING_INSTANCE_FLAG_TRIANGLE_CULL_DISABLE); q.AccelerationStructure = base + recs[x.shape].at; o[k++] = q; }
    wait(c, pool); D3D12_BUILD_RAYTRACING_ACCELERATION_STRUCTURE_INPUTS in{}; in.Type = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL; in.Flags = D3D12_RAYTRACING_ACCELERATION_STRUCTURE_BUILD_FLAG_PREFER_FAST_BUILD; in.NumDescs = k; in.DescsLayout = D3D12_ELEMENTS_LAYOUT_ARRAY; in.InstanceDescs = t.va;
    worldGood = sort(c, in, worldAt, worldScratch); wait(c, pool); return worldGood;
}
u64 used() { return inUse; }
Shader shader(const char* name) {
    if (!can()) return {}; auto f = pack::find(std::string("shader/") + name); if (!f) { WARN("ray tracing: %s is not in the packs", name); return {}; } auto* p = new Pipe; HRESULT h = device()->CreateRootSignature(0, f.bytes.data(), f.bytes.size(), IID_PPV_ARGS(&p->sig));
    if (SUCCEEDED(h)) { D3D12_COMPUTE_PIPELINE_STATE_DESC d{}; d.pRootSignature = p->sig; d.CS = {f.bytes.data(), f.bytes.size()}; h = device()->CreateComputePipelineState(&d, IID_PPV_ARGS(&p->p)); } if (FAILED(h)) { WARN("ray tracing: the machine does not take %s (%08x)", name, (u32)h); if (p->sig) p->sig->Release(); delete p; return {}; } return {p};
}
void run(Cmd& c, Shader s, const void* numbers, u32 dwords, u64 frameVa, u32 x, u32 y) {
    if (!s || !worldGood) return; auto* p = (Pipe*)s.p; c.barriers(); auto* l = c.l; l->SetComputeRootSignature(p->sig); l->SetComputeRoot32BitConstants(0, dwords, numbers, 0); l->SetComputeRootConstantBufferView(1, frameVa); l->SetComputeRootConstantBufferView(2, frameVa); l->SetComputeRootDescriptorTable(3, D3D12_GPU_DESCRIPTOR_HANDLE{tableStart()}); l->SetComputeRootShaderResourceView(4, pool->GetGPUVirtualAddress() + worldAt); l->SetPipelineState(p->p); l->Dispatch(x, y, 1); ours(c); c.frameVa(frameVa);
}
}
