// Inside of robots/: one machine with everything it remembers. Plain memory, so it can be saved as it is.
#pragma once
#include "body.h"
#include "specs.h"
#include "../mind/mind.h"
#include "../phys/phys.h"
#include "../render/draw.h"
namespace robots {
struct Corner { V3 p; f32 wait = 0, face = 0, t = 0, d = 0, yaw = 0, back = 0; bool faces = false, behind = false /* looks round something there: Dale's habit */; };
struct Loop { Corner c[12]; u8 n = 0; f32 T = 1, pace = 1; void close(); void at(f32 phase, V3& p, f32& yaw, f32& v, f32& head) const; f32 nearest(V3 p, f32 from) const; };   // the same walk every round: a function of time and nothing else
enum class Fall : u8 { No, Falling, Lies, Rises, Tipped };
struct Unit {
    body::Move mv; body::Gait g; body::Ctl now, was; body::Doll doll; Rng rng;
    f32 phase = 0, t = 0 /* in this doing */, senseT = 0, hearT = 0, need = 0, asked = 0, stay = 10, speed = 0, stop = .4f, face = 0; V3 goal, to, seen, heard, shove; f32 seenAge = 1e9f, heardAge = 1e9f, headT = 0; bool faces = false, onLoop = true, near_ = true;
    f32 hes = 0, hesT = 2, lookYaw = 0, lookPitch = 0, roamT = 0; V4 trunk[6]; u8 trunks = 0; f32 trunkT = 0, stuck = 0, pathT = 0, floorY = -1e9f, floorT = 0, ahead = 0 /* s that something stands in the way */; u32 way = 0; u8 corner = 0;
    Fall fall = Fall::No; f32 fallT = 0, tip = 0; bool netted = false; f32 link = 1, lostT = 0, sipT = 60, blindT = 0, warnT = 0, fireT = 0, calm = 0 /* s before it may ask or grab again */; u8 burst = 0; i8 bay = -1; u8 base = 0; u16 loop = 0; bool armed = false, ordered = false, told = false; u8 what = 0; f32 spinV = 0; V3 spinAx; Id by;
    f32 hp[9] = {}; body::Step steps[4]; u8 nSteps = 0; f32 thud = 0; f32 carry = 0; V3 lastV; u8 spot = 0; f32 act = 0; bool pinned = false; f32 tick = 0, sideT = 0, wayT = 0; V3 lastP;
};
struct Rider { u8 chair = 0; Id on, next; f32 jump = 0, stay = 0, busy = 0, sip = 100, phone = 120, idle = 0; bool here = true; f32 tired = 0 /* 1: he needs a break */, fear = 0 /* 1: he tears the glasses off */, miss = 0 /* s until he may curse again */; };
extern std::vector<Machine> ms; extern std::vector<Unit> us; extern std::vector<Loop> loops; extern std::vector<phys::Body> solid;
extern bool newWords;   // WARDEN gives out new words: for three seconds nobody moves
struct Senses { f32 (*sees)(Id, V3, V3, const mind::Sense&); f32 (*hears)(V3, f32, V3&); f32 (*guess)(V3&); }; extern Senses senses;   // tests put their own here
inline u32 at(Id i) { u32 k = indexOf(i); Kind q = kindOf(i); return (q == Kind::Robot || q == Kind::Drone) && k >= 1 && k <= ms.size() && ms[k - 1].id == i ? k - 1 : NONE; }
f32 groundAt(f32 x, f32 z, f32 y); void setFloor(f32 y); void layLoops(Rng& r, std::vector<u8>& role);
void moveOne(u32 i, f32 dt); void showReset(); i32 threadNo(u32 i) /* 0 or 1 for the two on glass, else -1 */;
}
