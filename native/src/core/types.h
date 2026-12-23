// Basic types and small helpers used by every file. C++20, no exceptions in the frame, no allocation in the frame unless a comment says why.
#pragma once
#include <cstdint>
#include <cstddef>
#include <cstring>
#include <span>
#include <string_view>
using u8 = uint8_t; using u16 = uint16_t; using u32 = uint32_t; using u64 = uint64_t;
using i8 = int8_t; using i16 = int16_t; using i32 = int32_t; using i64 = int64_t;
using f32 = float; using f64 = double;
constexpr u32 NONE = 0xffffffffu;
struct NoCopy { NoCopy() = default; NoCopy(const NoCopy&) = delete; NoCopy& operator=(const NoCopy&) = delete; };
template <class T, size_t N> constexpr u32 countOf(const T (&)[N]) { return (u32)N; }
template <class F> struct Defer { F f; ~Defer() { f(); } };
#define LF_CAT2(a, b) a##b
#define LF_CAT(a, b) LF_CAT2(a, b)
#define DEFER(...) Defer LF_CAT(defer_, __LINE__){[&] { __VA_ARGS__; }}
// 64-bit name of a string, the same at compile time and in the pack tool (FNV-1a)
constexpr u64 nameOf(std::string_view s) { u64 h = 0xcbf29ce484222325ull; for (char c : s) { h ^= (u8)c; h *= 0x100000001b3ull; } return h; }
[[noreturn]] void fatal(const char* file, int line, const char* fmt, ...);
#define FATAL(...) fatal(__FILE__, __LINE__, __VA_ARGS__)
#define CHECK(x, ...) do { if (!(x)) [[unlikely]] fatal(__FILE__, __LINE__, #x " " __VA_ARGS__); } while (0)
#if defined(NDEBUG) && !defined(LF_ASSERTS)
#define ASSERT(x) ((void)0)
#else
#define ASSERT(x) CHECK(x)
#endif
