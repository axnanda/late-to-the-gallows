// Direct3D 12 on the console and on a Windows PC; on Linux the same calls go to vkd3d-proton and a software chip, for pictures and tests without a console.
// Only rhi/ and platform/ include this file. Everybody else uses gpu.h.
#pragma once
#if defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <d3d12.h>
#include <dxgi1_6.h>
#else
#include <algorithm>
#include <cmath>
#include <wsl/winadapter.h>
#include <directx/d3d12.h>
#include <dxguids/dxguids.h>
#undef min
#undef max
#endif
namespace d3d {
// Structs that a method returns travel differently on Windows and Linux; vkd3d keeps the Windows way. So these few calls go through here, by their place in the table.
#if defined(_WIN32)
inline D3D12_CPU_DESCRIPTOR_HANDLE cpuStart(ID3D12DescriptorHeap* h) { return h->GetCPUDescriptorHandleForHeapStart(); }
inline D3D12_GPU_DESCRIPTOR_HANDLE gpuStart(ID3D12DescriptorHeap* h) { return h->GetGPUDescriptorHandleForHeapStart(); }
inline D3D12_RESOURCE_ALLOCATION_INFO sizeOf(ID3D12Device* d, const D3D12_RESOURCE_DESC& r) { return d->GetResourceAllocationInfo(0, 1, &r); }
#else
template <class R> inline R slot(void* o, int n) { R r{}; (*(R * (***)(void*, R*))o)[n](o, &r); return r; }
inline D3D12_CPU_DESCRIPTOR_HANDLE cpuStart(ID3D12DescriptorHeap* h) { return slot<D3D12_CPU_DESCRIPTOR_HANDLE>(h, 9); }
inline D3D12_GPU_DESCRIPTOR_HANDLE gpuStart(ID3D12DescriptorHeap* h) { return slot<D3D12_GPU_DESCRIPTOR_HANDLE>(h, 10); }
inline D3D12_RESOURCE_ALLOCATION_INFO sizeOf(ID3D12Device* d, const D3D12_RESOURCE_DESC& r) { D3D12_RESOURCE_ALLOCATION_INFO i{}; void* o = d; (*(D3D12_RESOURCE_ALLOCATION_INFO * (***)(void*, D3D12_RESOURCE_ALLOCATION_INFO*, UINT, UINT, const D3D12_RESOURCE_DESC*))o)[25](o, &i, 0, 1, &r); return i; }
#endif
}
