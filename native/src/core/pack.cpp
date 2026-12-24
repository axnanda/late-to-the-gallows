#include "pack.h"
#include "log.h"
#include <algorithm>
#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <unordered_map>
#if defined(_WIN32)
#include <windows.h>
#else
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#endif
namespace pack {
struct Head { char magic[4]; u32 version, count, namesSize; u64 namesAt, pad; };               // "LFP1", 32 bytes
struct Entry { u64 name, at; u32 size, stored, nameAt, how; };                                // 32 bytes; how: 0 as it is, 1 LZ4 block
// Nothing is mapped. A console gave about 1 GiB of file views in all, our packs are 931 MiB, and nobody promises that the rest of the program needs none: so there is one way of reading, the same on every machine
// and in every test, and it needs no view. A file is read when somebody asks for it, straight into memory of its own that lives as long as the File does. Big textures and heads go through into().
#if defined(_WIN32)
using Handle = HANDLE; static const Handle Bad = INVALID_HANDLE_VALUE;
static bool readAt(Handle f, u64 at, void* to, size_t n) { // the handle is "overlapped", else reads of several threads would wait for each other
    HANDLE e = CreateEventExW(nullptr, nullptr, CREATE_EVENT_MANUAL_RESET, EVENT_ALL_ACCESS); if (!e) return false; bool ok = true;
    for (u8* d = (u8*)to; n && ok;) { OVERLAPPED o{}; o.Offset = DWORD(at); o.OffsetHigh = DWORD(at >> 32); o.hEvent = e; DWORD k = DWORD(std::min<size_t>(n, 4u << 20)), got = 0; if (!ReadFile(f, d, k, nullptr, &o) && GetLastError() != ERROR_IO_PENDING) ok = false; else ok = GetOverlappedResult(f, &o, &got, TRUE) && got; at += got; d += got; n -= got; }
    CloseHandle(e); return ok;
}
static Handle openFile(const std::filesystem::path& p, size_t& size) {
    CREATEFILE2_EXTENDED_PARAMETERS x{}; x.dwSize = sizeof x; x.dwFileAttributes = FILE_ATTRIBUTE_NORMAL; x.dwFileFlags = FILE_FLAG_OVERLAPPED;
    HANDLE f = CreateFile2(p.c_str(), GENERIC_READ, FILE_SHARE_READ, OPEN_EXISTING, &x); LARGE_INTEGER n{}; if (f != INVALID_HANDLE_VALUE && GetFileSizeEx(f, &n)) size = (size_t)n.QuadPart; return f;
}
#else
using Handle = int; static const Handle Bad = -1;
static bool readAt(Handle f, u64 at, void* to, size_t n) { for (u8* d = (u8*)to; n;) { ssize_t k = pread(f, d, std::min<size_t>(n, 4u << 20), (off_t)at); if (k <= 0) return false; at += (u64)k; d += k; n -= (size_t)k; } return true; }
static Handle openFile(const std::filesystem::path& p, size_t& size) { int f = ::open(p.c_str(), O_RDONLY); struct stat s; if (f >= 0 && !fstat(f, &s)) size = (size_t)s.st_size; return f; }
#endif
static std::atomic<u64> readBytes{0}; u64 bytesRead() { return readBytes; }
static bool readPart(Handle f, u64 at, void* to, size_t n) { readBytes += n; return readAt(f, at, to, n); }
struct Ref { Entry e; Handle file; };
static std::unordered_map<u64, Ref> all; static std::vector<std::string> names;
void open(const std::string& folder) {
    std::vector<std::filesystem::path> files; std::error_code ec; for (auto& f : std::filesystem::directory_iterator(folder, ec)) if (f.path().extension() == ".pack") files.push_back(f.path()); std::sort(files.begin(), files.end());
    for (auto& p : files) {
        size_t size = 0; Handle f = openFile(p, size); Head h{}; std::vector<u8> top; bool ok = f != Bad && size >= sizeof h && readAt(f, 0, &h, sizeof h) && !memcmp(h.magic, "LFP1", 4) && sizeof h + u64(h.count) * sizeof(Entry) <= size && h.namesAt + h.namesSize <= size;
        if (ok) { top.resize(size_t(h.count) * sizeof(Entry) + h.namesSize + 1); ok = readAt(f, sizeof h, top.data(), size_t(h.count) * sizeof(Entry)) && (!h.namesSize || readAt(f, h.namesAt, top.data() + size_t(h.count) * sizeof(Entry), h.namesSize)); }
        if (!ok) { WARN("pack %s cannot be read", p.string().c_str()); continue; }
        auto* e = (const Entry*)top.data(); auto* text = (const char*)(e + h.count); for (u32 i = 0; i < h.count; i++) { if (e[i].at + e[i].stored > size || e[i].nameAt >= h.namesSize || (!e[i].how && e[i].size > e[i].stored)) { WARN("pack %s is cut short", p.string().c_str()); break; } if (!all.count(e[i].name)) names.emplace_back(text + e[i].nameAt); all[e[i].name] = {e[i], f}; }
        LOG("pack %s: %u files, %.1f MB", p.filename().string().c_str(), h.count, size / 1048576.);
    }
    std::sort(names.begin(), names.end());
}
template <bool Part> static bool lz4(std::span<const u8> in, std::span<u8> out) { // Part: only the beginning is wanted; done as soon as out is full
    const u8 *s = in.data(), *se = s + in.size(); u8 *d = out.data(), *de = d + out.size(); u8* const d0 = d;
    auto more = [&](size_t& n) { u8 b; do { if (s >= se) return false; b = *s++; n += b; } while (b == 255); return true; };
    for (;;) {
        if (s >= se) return false; u32 t = *s++; size_t n = t >> 4;
        if (n < 15 && se - s > 18 && de - d > 48) { memcpy(d, s, 16); d += n; s += n; } // the usual short piece: no calls, a few bytes too many are written over later
        else { if (n == 15 && !more(n)) return false; if (Part && n >= size_t(de - d)) { if (size_t(de - d) > size_t(se - s)) return false; memcpy(d, s, size_t(de - d)); return true; } if (n > size_t(se - s) || n > size_t(de - d)) return false; if (n) memcpy(d, s, n); d += n; s += n; if (s == se) return d == de; if (se - s < 2) return false; }
        u32 off = s[0] | u32(s[1]) << 8; s += 2; n = t & 15; if (!off || off > size_t(d - d0)) return false; const u8* m = d - off;
        if (n < 15 && off >= 16 && de - d > 32) { memcpy(d, m, 16); memcpy(d + 16, m + 16, 2); d += n + 4; continue; }
        if (n == 15 && !more(n)) return false; n += 4; if (n > size_t(de - d)) { if (!Part) return false; n = size_t(de - d); }
        while (n) { size_t k = std::min(n, size_t(d - m)); memcpy(d, m, k); d += k; n -= k; }   // a pattern that repeats: what is there doubles each time
        if (Part && d == de) return true;
    }
}
bool unpack(std::span<const u8> in, std::span<u8> out) { return lz4<false>(in, out); }
size_t size(std::string_view name) { auto it = all.find(nameOf(name)); return it == all.end() ? 0 : it->second.e.size; }
bool into(std::string_view name, size_t from, void* to, size_t n) {
    auto it = all.find(nameOf(name)); if (it == all.end() || from + n > it->second.e.size) return false; Ref& r = it->second; if (!r.e.how) return readPart(r.file, r.e.at + from, to, n);
    if (from + n <= 1 << 16) { size_t want = from + n, most = std::min<size_t>(r.e.stored, want + want / 255 + 64); std::unique_ptr<u8[]> z(new u8[most]), o(new u8[want]); if (!readPart(r.file, r.e.at, z.get(), most) || !lz4<true>({z.get(), most}, {o.get(), want})) return false; memcpy(to, o.get() + from, n); return true; }   // the head of a file: no need to unpack all of it
    File f = find(name); if (!f) return false; memcpy(to, f.bytes.data() + from, n); return true;
}
File find(std::string_view name) {
    auto it = all.find(nameOf(name)); if (it == all.end()) return {}; Ref& r = it->second; const Entry& e = r.e;
    std::shared_ptr<u8[]> m(new u8[e.size + 16]); if (!e.how) { if (!readPart(r.file, e.at, m.get(), e.size)) { WARN("pack: %.*s cannot be read", (int)name.size(), name.data()); return {}; } return {{m.get(), e.size}, m}; } std::unique_ptr<u8[]> z(new u8[e.stored]); if (!readPart(r.file, e.at, z.get(), e.stored) || !unpack({z.get(), e.stored}, {m.get(), e.size})) { WARN("pack: %.*s is broken", (int)name.size(), name.data()); return {}; } return {{m.get(), e.size}, m};
}
File get(std::string_view name) { File f = find(name); if (!f) FATAL("the file %.*s is missing in the packs", (int)name.size(), name.data()); return f; }
bool has(std::string_view name) { return all.count(nameOf(name)) != 0; }
std::vector<std::string> list(std::string_view start) { std::vector<std::string> r; for (auto it = std::lower_bound(names.begin(), names.end(), start); it != names.end() && it->compare(0, start.size(), start) == 0; ++it) r.push_back(*it); return r; }
}
bool readFile(const std::string& path, std::vector<u8>& out) { FILE* f = fopen(path.c_str(), "rb"); if (!f) return false; fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET); out.resize(n > 0 ? (size_t)n : 0); bool ok = fread(out.data(), 1, out.size(), f) == out.size(); fclose(f); return ok; }
bool writeFile(const std::string& path, std::span<const u8> b) { std::string t = path + ".new"; FILE* f = fopen(t.c_str(), "wb"); if (!f) return false; bool ok = fwrite(b.data(), 1, b.size(), f) == b.size(); ok &= fclose(f) == 0; if (!ok) return false; std::error_code ec; std::filesystem::rename(t, path, ec); return !ec; }
