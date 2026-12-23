#include "bank.h"
#include "../core/log.h"
#include "../core/pack.h"
#include <algorithm>
#include <unordered_map>
namespace snd {
Bank bank; static std::unordered_map<u64, u32> famOf, takeOf; static_assert(sizeof(Sound) == 32 && sizeof(Family) == 48);
static const i32 STEP[89] = {7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767};
static i16 DIFF[89][16]; static u8 NEXT[89][16]; // the difference and the next step for every step and code
void Bank::load() {
    for (int s = 0; s < 89; s++) for (int c = 0; c < 16; c++) { i32 v = (STEP[s] >> 3) + (c & 1 ? STEP[s] >> 2 : 0) + (c & 2 ? STEP[s] >> 1 : 0) + (c & 4 ? STEP[s] : 0); static const i32 mv[8] = {-1, -1, -1, -1, 2, 4, 6, 8}; DIFF[s][c] = (i16)std::clamp(c & 8 ? -v : v, -32768, 32767); NEXT[s][c] = (u8)std::clamp(s + mv[c & 7], 0, 88); }
    auto f = pack::find("sound/bank"); if (!f || f.bytes.size() < 32 || memcmp(f.bytes.data(), "LFS1", 4)) { WARN("no sounds: sound/bank is missing (tools/cook_sound.py)"); nSounds = nFamilies = 0; return; }
    mem.assign(f.bytes.begin(), f.bytes.end()); auto* h = (const u32*)mem.data(); if (u64(h[5]) + h[6] > mem.size() || u64(h[3]) + h[4] > mem.size() || 32ull + 32ull * h[1] + 48ull * h[2] > mem.size()) { WARN("sound/bank is broken"); return; } // a copy: a page of a mapped file may have to come from the disc, and the sound thread cannot wait
    sounds = (const Sound*)(mem.data() + 32); families = (const Family*)(mem.data() + 32 + 32 * h[1]); names = (const char*)mem.data() + h[3]; data = mem.data() + h[5]; nSounds = h[1]; nFamilies = h[2]; famOf.clear(); takeOf.clear();
    for (u32 i = 0; i < nFamilies; i++) famOf[nameOf(nameOfFamily(i))] = i;
    for (u32 i = 0; i < nSounds; i++) takeOf[nameOf(nameOfSound(i))] = i;
    LOG("sound: %u recordings in %u families, %.0f MB", nSounds, nFamilies, mem.size() / 1048576.);
}
u32 Bank::family(std::string_view n) const { auto i = famOf.find(nameOf(n)); return i == famOf.end() ? NONE : i->second; }
u32 Bank::take(std::string_view n) const { auto i = takeOf.find(nameOf(n)); return i == takeOf.end() ? NONE : i->second; }
static void block4(const u8* b, u32 from, u32 to, i16* out) { // samples from..to of one block of 128
    i32 p = (i16)(b[0] | b[1] << 8); u32 s = std::min<u32>(b[2], 88); b += 4; for (u32 i = 0; i < to; i++) { u32 c = i & 1 ? b[i >> 1] >> 4 : b[i >> 1] & 15; p += DIFF[s][c]; p = p < -32768 ? -32768 : p > 32767 ? 32767 : p; s = NEXT[s][c]; if (i >= from) *out++ = (i16)p; }
}
void Bank::fetch(u32 id, u32 ch, i64 from, u32 n, i16* out) const {
    const Sound& s = sounds[id]; i64 len = s.frames; if (ch >= s.channels) ch = 0; const u8* d = data + s.at + (s.format ? size_t((s.frames + 127) / 128) * 68 : size_t(s.frames) * 2) * ch;
    while (n) {
        if (s.loops) { from %= len; if (from < 0) from += len; } else if (from < 0) { u32 k = (u32)std::min<i64>(n, -from); memset(out, 0, k * 2); out += k; from += k; n -= k; continue; } else if (from >= len) { memset(out, 0, n * 2); return; }
        u32 k = (u32)std::min<i64>(n, len - from); if (!s.format) memcpy(out, d + from * 2, k * 2); else { u32 a = u32(from & 127); k = std::min(k, 128 - a); block4(d + (from >> 7) * 68, a, a + k, out); } out += k; from += k; n -= k;
    }
}
}
