// Living faces: what a face shows (calm, afraid, in pain ...), a mouth that forms sounds, lids, brows. And the small bones on which gear hangs. For models with more than the 57 bones of everybody (tools/cook_folk.py). Numbers only, any thread.
#pragma once
#include "../core/math.h"
#include "rig.h"
#include <span>
#include <string_view>
namespace anim {
enum class Feel : u8 { Calm, Puzzled, Afraid, Angry, Pain, Glad, Tired, Sad, Tense, Dead, Count };
enum class Mouth : u8 { Rest, A, E, I, O, U, M /* m b p: shut */, F /* f v */, S /* s z t d */, L /* l n r */, W /* w sh ch */, Count };
struct Look; const Look* lookOf(std::string_view who);                  // how this face stands in every expression; none = no such face
constexpr int FACE_FIRST = 57, FACE_COUNT = 23, HANG_FIRST = 80, HANG_COUNT = 4, ALL_BONES = 84;
struct Face {
    const Look* look = nullptr; Feel feel = Feel::Calm; f32 feelK = 1; f32 open = 0; Mouth shape = Mouth::Rest; f32 told = 9 /* seconds since somebody gave the mouth a sound */; bool talking = false /* no sounds are given: he makes some up */;
    f32 w[34] = {}; f32 t = 0, syl = 0, sylLen = .2f, gap = 0, amp = 0; Mouth cur = Mouth::Rest; f32 side = 1 /* which half of his face moves first */; f32 tw = 0, twK = 0; int twS = 0; Rng rng{7};
    void begin(std::string_view who, u32 seed); void step(f32 dt, const Rig& r); void lay(const Rig& r, std::span<const V3> bind, std::span<Pose> out /* ALL_BONES, in his own space: 22, 25, 26 and 57.. are written */) const;
};
struct Hang { V3 at, v; f32 x = 0, z = 0, vx = 0, vz = 0; bool fresh = true; void step(f32 dt, V3 world, f32 len); };   // a weight on a short strap: angles against straight down, in the world
}
