// The game's files. Everything the game reads lies in <data>/*.pack, made by tools/pack.py: a head, a sorted list of names, then the contents (16-byte aligned, some compressed with LZ4).
//   auto f = pack::get("shader/lit.cs");  f.bytes   -> valid as long as f (or a copy of it) lives: keep the File, not only the bytes
#pragma once
#include "types.h"
#include <string>
#include <vector>
#include <memory>
namespace pack {
struct File { std::span<const u8> bytes; std::shared_ptr<void> keep; explicit operator bool() const { return bytes.data() != nullptr; } template <class T> std::span<const T> as(size_t from = 0) const { return {reinterpret_cast<const T*>(bytes.data() + from), (bytes.size() - from) / sizeof(T)}; } std::string_view text() const { return {reinterpret_cast<const char*>(bytes.data()), bytes.size()}; } };
void open(const std::string& folder);                       // every *.pack in it; a later one wins, so a small one can replace single files
File get(std::string_view name);                            // stops the program if it is missing
File find(std::string_view name);                           // empty if it is missing. Call both from workers where you can: they read the whole file from the disk, about 1 GB/s; for only the head of a file use into()
bool into(std::string_view name, size_t from, void* to, size_t bytes);   // a part of a file straight to where it is needed (an upload buffer, for example): the quickest way for big textures. Of files stored compressed only the first 64 KB come cheaply (heads); the rest costs unpacking all
size_t size(std::string_view name);                         // 0 if it is missing
u64 bytesRead();                                            // what has come from the disk so far
bool unpack(std::span<const u8> in, std::span<u8> out);     // one LZ4 block; false if it is broken or does not fill out exactly
bool has(std::string_view name);
std::vector<std::string> list(std::string_view start);      // names that begin like this, sorted
}
// Loose files, for settings and saves in the write folder
bool readFile(const std::string& path, std::vector<u8>& out); bool writeFile(const std::string& path, std::span<const u8> bytes);
