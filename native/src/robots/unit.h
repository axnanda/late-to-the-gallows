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
    f32 phase = 0, t = 0 /* in this doing */, senseT = 0, hearT = 0, need = 0, asked = 0, stay = 10, speed = 0, stop = .4f, face = 0; V3 goal, to, seen, heard, shove, wayGoal /* what the way was asked for */; f32 seenAge = 1e9f, heardAge = 1e9f, headT = 0; bool faces = false, onLoop = true, near_ = true;
    f32 hes = 0, hesT = 2, lookYaw = 0, lookPitch = 0, roamT = 0; V4 trunk[6]; u8 trunks = 0; f32 trunkT = 0, stuck = 0, pathT = 0, floorY = -1e9f, floorT = 0, ahead = 0 /* s that something stands in the way */; u32 way = 0; u8 corner = 0;
    Fall fall = Fall::No; f32 fallT = 0, tip = 0; bool netted = false; f32 link = 1, lostT = 0, sipT = 60, blindT = 0, warnT = 0, fireT = 0, calm = 0 /* s before it may ask or grab again */; u8 burst = 0; i8 bay = -1; u8 base = 0; u16 loop = 0; bool ordered = false, told = false; u8 what = 0; f32 spinV = 0; V3 spinAx; Id by;
    f32 hp[9] = {}; body::Step steps[4]; u8 nSteps = 0; f32 thud = 0; f32 carry = 0; V3 lastV; u8 spot = 0; f32 act = 0; bool pinned = false, parks = false; V3 park /* its own place to wait at without a link */; f32 tick = 0, sideT = 0, wayT = 0; V3 lastP;
    u8 rounds = 0, spare = 0; f32 reloadT = 0, kick = 0, tellT = 0, holdT = 0 /* stands still to fire */, quietT = 99 /* s since its last shot */; bool dry = false /* nothing left: to the rack */;      // arms.cpp
    V3 post; f32 postK = -9, postT = 0, bear = 0 /* from which side it comes: seen from him */, ring = 24, narrowT = 0; bool posted = false, sector = false;                                                 // wits.cpp
    body::Ctl swap; f32 swapT = 0 /* s: how it stood, seen from its place, when the near way of walking took over from the far one, or the other way */;
    u8 leap = 0 /* dog: 1 crouches, 2 in the air */; f32 leapT = 0, hop = 0, hopV = 0; V3 leapV;
    u8 stage = 0, tries = 0; f32 pt = 0, air = 0 /* s since it left the rack */, blinkT = 0, closest = 1e9f; V3 aim; bool blast_ = false, blocked = false;                                                // hornet.cpp
};
struct Rider { u8 chair = 0; Id on, next; f32 jump = 0, stay = 0, busy = 0, sip = 100, phone = 120, idle = 0; bool here = true; f32 tired = 0 /* 1: he needs a break */, fear = 0 /* 1: he tears the glasses off */, miss = 0 /* s until he may curse again */; };
extern std::vector<Machine> ms; extern std::vector<Unit> us; extern std::vector<Loop> loops; extern std::vector<phys::Body> solid;
// What all of them know together, as long as the mast carries it: where he was last, which way he went, whether they may shoot
struct Field { V3 last, lastV; f64 lastAt = -1e9, ringAt = 0; f32 ring = 24, hot = 0 /* s the alarm has stood at Hunt */, hornetT = 0, smokeT = 0, tickT = 0, mercy = 0 /* s without a new burst after a hit: time to get away */; bool free = false; u32 launched = 0, blasts = 0; }; extern Field F;   // WARDEN gives out new words: for three seconds nobody moves
struct Senses { f32 (*sees)(Id, V3, V3, const mind::Sense&); f32 (*hears)(V3, f32, V3&); f32 (*guess)(V3&); }; extern Senses senses;   // tests put their own here
inline u32 at(Id i) { u32 k = indexOf(i); Kind q = kindOf(i); return (q == Kind::Robot || q == Kind::Drone) && k >= 1 && k <= ms.size() && ms[k - 1].id == i ? k - 1 : NONE; }
f32 groundAt(f32 x, f32 z, f32 y); void setFloor(f32 y); void layLoops(Rng& r, std::vector<u8>& role);
u32 addBelow(Type t, V3 at, f32 yaw, bool sleeps) /* one more machine, for the halls; only from deep::dwellersPlace(). NONE: no room */; void standAt_(u32 i, V3 p, f32 yaw) /* put down there, on its feet */; void chase(u32 i, f32 dt) /* the hunt and the way there */; bool sleeper(u32 i) /* nothing is worked out for it */;
void nearer(u32 i, bool near_) /* from the far way of walking to the near one, or back, without a jump */; body::Ctl seenAs(u32 i, f32 part) /* as it is drawn, part 0..1 between two steps */; void moveOne(u32 i, f32 dt); void showReset();
// robots.cpp, for the files beside it
f32 yawTo(V3 a, V3 b); V3 fwd(f32 yaw); V3 right(f32 yaw); V3 onGround(V3 p); void does(u32 i, Does d); void go(u32 i, V3 p, f32 speed); void toLoop(u32 i); void out(u32 i, bool falls, V3 kick = {}); void lookAt(u32 i, V3 p); void travel(u32 i, f32 dt); void tell(u32 i, mind::Says s, V3 p, f32 radius, f32 sure, Id about = {}); void leaveBay(u32 i); f32 brisk(u32 i); f32 slowOf(u32 i) /* how long the one at the sticks takes to pull */; V3 himVel(); f32 himFast(); V3 himAgo(f32 s); bool mastUp(); bool fired() /* he has fired, hurt or burned: for this evening */; bool resting() /* he was just hit, or is getting up: nobody fires */;
enum { Jump, Clear, Contact, Thrown, LostIt, Warn, Busy, Bored, Tired, Panic, Missed }; void says(u32 i, u32 what);
// arms.cpp: who may shoot, and shooting
void armsStart(); void equip(u32 i, Kit k); void refill(u32 i); bool shoots(u32 i) /* it carries a gun that works and has something in it */; bool mayShoot(u32 i); void arms(u32 i, u32& aimers, f32 dt); void dog(u32 i, f32 dt) /* what follows from its leap */; void freedom(f32 dt);
// wits.cpp: where to stand, from which side, where to look for him
void field(f32 dt); void posts(u32 i, f32 dt) /* a place to fire from */; bool narrow(V3 p, f32 yaw, Id self, V3& out) /* a doorway */; void saw(u32 i, V3 at, V3 v); f32 lastSeen() /* s ago, by anybody who can say so */; V3 whereNow(u32 i) /* his last place and the way he went, spread among them */;
void trace(); void drill();   // drill.cpp: --drill=...
// hornet.cpp
void hornets(f32 dt); void hornetThink(u32 i, f32 dt); void hornetFly(Machine& m, Unit& u, const Spec& S, f32 dt) /* on any thread */; void hornetAfter(u32 i); bool launch(u32 i, V3 at); void hornetDown(u32 i, bool shot) /* it is out: does it go off? */; V3 nest(u32 slot); f32 nestYaw();
extern bool newWords; i32 threadNo(u32 i) /* 0 or 1 for the two on glass, else -1 */;
}
