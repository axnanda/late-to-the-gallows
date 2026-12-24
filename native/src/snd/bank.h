// The store of recordings (sound/bank, made by tools/cook_sound.py): all in memory, 16 bit or 4 bit. Families are takes of the same thing: step_leaves_1..8.
#pragma once
#include "../core/types.h"
#include <vector>
namespace snd {
struct Sound { u32 name, family, at, frames; u16 rate; u8 channels, format; u32 loops; f32 level /* dB */; u32 peak; };
constexpr u32 SPOKEN = 0x40000000u;                                     // sounds with this bit are sentences (speech/bank, words.h), decoded while they sound (spoken.h)
struct Family { u32 name, first, count; f32 db /* how loud it is at nearM */, nearM, farM, dull, pri, wet, doppler; u32 bus, placed; };
struct Bank {
    std::vector<u8> mem; const Sound* sounds = nullptr; const Family* families = nullptr; const char* names = nullptr; const u8* data = nullptr; u32 nSounds = 0, nFamilies = 0; const Sound* spoken = nullptr /* sentences: at, frames, peak = bytes */; const u8* spokenData = nullptr; u32 nSpoken = 0; bool there(u32 id) const { return id & SPOKEN ? (id & ~SPOKEN) < nSpoken : id < nSounds; } const Sound& of(u32 id) const { return id & SPOKEN ? spoken[id & ~SPOKEN] : sounds[id]; }
    void load(); u32 family(std::string_view name) const /* or one single take; NONE */; u32 take(std::string_view name) const; const char* nameOfSound(u32 i) const { return names + sounds[i].name; } const char* nameOfFamily(u32 i) const { return names + families[i].name; }
    void fetch(u32 sound, u32 channel, i64 from, u32 n, i16* out) const;   // any stretch, silence before and behind, loops go round. For the sound thread: no waiting, no memory
};
extern Bank bank;
}
