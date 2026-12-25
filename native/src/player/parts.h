// Inside of player/: what its files share. Nobody else includes this.
#pragma once
#include "player.h"
#include "../anim/people.h"
#include "../forest/forest.h"
#include "../land/land.h"
#include "../guns/guns.h"
namespace player {
inline V3 ahead(f32 yaw) { return {-std::sin(yaw), 0, -std::cos(yaw)}; } inline V3 rightOf(f32 yaw) { return {std::cos(yaw), 0, -std::sin(yaw)}; }
struct Spr { f32 x = 0, v = 0; f32 step(f32 to, f32 w, f32 z, f32 dt) { for (int i = 0; i < 2; i++) { f32 h = dt * .5f; v += (w * w * (to - x) - 2 * z * w * v) * h; x += v * h; } return x; } };

// ---- what the legs, eyes and hands ask of the world. The real one, or a small one in the tests.
struct World_ {
    phys::WalkState (*walk)(V3 v, bool jump, f32 dt); void (*place)(V3 feet); void (*size)(f32 h); bool (*fits)(f32 h);
    phys::RayHit (*ray)(V3 a, V3 b);                                   // solid things and ground and trunks, not him, not people
    land::Spot (*spot)(f32 x, f32 z); f32 (*height)(f32 x, f32 z); f32 (*level)(f32 x, f32 z); f32 (*bush)(V3 p);
};
extern World_ real, *world;

// ---- legs (move.cpp)
enum class Mode : u8 { Walk, Slide, Over /* a wall, a log, up on something */, Swim, Climb /* ladder, tree */, Seat, Down };
struct Wants { V2 move; f32 yaw = 0; bool run = false, jump = false, crouch = false, lie = false; f32 lean = 0, aim = 0, slow = 1; bool still = false; f32 carry = 0, drag = 0; bool divesDown = false; f32 dark = 0; };
struct Over { V3 from, to; f32 t = 0, time = .5f, up = 0, top = 0, speed = 0, eye0 = 1.66f; V3 dir; bool hop = false; f32 k = 0; };
struct Gait_ {
    Mode mode = Mode::Walk; V3 p, v; f32 stance = 0, want = 0, eye = 1.66f, lean = 0, leanV = 0, speed = 0; bool run = false, tired = false, ground = true, under = false; f32 grade = 0, depth = 0, brush = 0, phase = 0, noise = 0, effort = 0, stun = 0, air = 0, top = 0, hop = 0, grab = 0, rise = 0, wish = 0, tripT = 0, tripK = 0, tripDir = 1, landT = 0, land = 0 /* one step */, fell = 0, stroke = 0, blocked = 0, slideT = 0, slideV = 0, slideDrag = 5, safe = 0, idle = 0, stay = 0, slip = 0, rollT = 0, thrown = 0; V3 stayAt; i32 foot = 0; bool stepped = false /* one step */, lowRoof = false; Over over; land::Spot spot{}; phys::Mat on = phys::Mat::Earth; V3 groundN{0, 1, 0};
    struct { V3 at; f32 yaw = 0, y0 = 0, y1 = 0, r = .1f, y = 0, v = 0, rung = 0, t = 0; bool tree = false; V3 top, from; } climb;
};
extern Gait_ L;
void legsStart(V3 p); void legsStep(const Wants& w, f32 dt); void legsPlace(V3 p); void stumble(f32 k, f32 dir); bool climbOver(const Wants& w, f32 most); void holdOn(V3 at, f32 yaw, f32 y0, f32 y1, V3 top, bool tree, f32 r); void letGo(f32 push); f32 tall(f32 stance);

// ---- the thumb's help (assist.cpp)
void steadyStart(); V2 steady(V2 look, f32 dt) /* what the stick asked for -> what the eyes turn */; f32 steadyShare(f32 off, f32 size);

// ---- body (body.cpp)
struct Body {
    struct Hole { f32 leak = 0 /* 0..4 */, top = 0, k = 1 /* share that still runs */, sev = 0, held = 0, strap = 0, shut = 0, age = 0; u8 care = 0; bool bone = false, any = false, bruise = false; } hole[7];
    f32 shock = 0, loan = 0, hot = 0, pain = 0, downT = 0, idle = 0, lull = 0, ring = 0, winded = 0, fear = 0 /* 0..1: they are after him. Fear runs: longer, a little faster, through brush */, strain = 0, drip = 0, groan = 12, choke = 0, bloodPts = 100, heatPts = 0 /* warmth that was given and is not yet in him */, armL = 0, mudDry = 0, wade = 0, still = 0, last = 99, gate[4]{}; f32 gateT[4]{}; i32 grit = 1, plates = 0, helmet = 0, dressings = 2, sleeves = 2, cold = 0; f32 tend = 0, tendNeed = 0; i32 tendOn = -1; f32 runLeft = 99;
    // what it does to the rest: 1 = nothing
    f32 walk = 1, sway = 1, reload = 1, steady = 1, wind = 1, limp = 0, limpSide = 0, step = 1, hands = 1, faint = 0, leak = 0, bpm = 72, heat = 1; bool canRun = true, one = false; u32 seed = 1;
};
extern Body B; extern Traits T; extern Build who; extern State S; extern Rng rng; extern std::string line;
void bodyStart(); void bodyStep(f32 dt); void fall(f32 metres, bool roll); void tendStep(bool hold, f32 dt); f32 strength(); void fitBody(); extern f32 loadIs /* tests: carry just this; -1 = what the loadout weighs */; void signsStep(f32 dt); extern Signs G; extern f32 loudNow;

// ---- head (eyes.cpp)
struct Head_ { V3 p; f32 pitch = 0, yaw = 0, roll = 0, fov = 0, breath = 0, lung = 0, bobX = 0, bobY = 0, gait = 0; V3 hand; f32 handRoll = 0; Spr sy, spitch, sroll, sland, sx, sz, syaw; f32 floor = 0, gap = 0; bool fresh = true; };
extern Head_ H; void headStep(f32 dt); void headKick(f32 pitch, f32 yaw, f32 roll, f32 y, f32 x, f32 z);

// ---- gun and hands (hold.cpp)
struct Hold { Pose in /* gun in the eye's space */, at /* world */, was; Pose handR, handL; Spr sp[6]; f32 aim = 0, tuck = 0, run = 0, low = 0, swayT = 0, sx = 0, sy = 0, rest = 0, restT = 0, wall = 9, wallT = 0, arms = 1, viewUp = 0, viewSide = 0, up = 0, breathHeld = 0; f32 rec[6] = {}, push[6] = {} /* the blow of a shot: where the gun is thrown, and where the hands let it go to */, drift[2] = {}, jolt = 0, easy = 0 /* 0..1 nothing is the matter: carried lower */, calmT = 0, check = 0 /* he looks into the magazine: 0..1 */, magOut = 0, look = 0 /* he turns it in his hands: 0..1 */, lookK = 1, fidT = 12, slide = 0, wade = 0, air = 0, one = 0; u64 met = 0 /* guns he has looked at */; f32 feeds = 0 /* he pushes rounds in one by one: the gun stays up between them */, top = 0, topNear = 0; bool rested = false, seen = false /* drawn in this picture */; u32 model = 0; Pose shown; V3 bore{0, 0, -1}; f32 yaw0 = 0, pitch0 = 0; }; extern Hold W_;
// ---- the line of the sight (sights.cpp)
struct Sighting { V3 bead{}; bool beaded = false; /* the dot of paint on the front post of iron sights, gun space */ Pose line /* gun space: a point of the sight, -Z along the line of sight */; f32 relief = .22f /* from the eye to that point */; u8 kind = 0 /* 0 iron, 1 dot, 2 glass, 3 smart, 4 heat */; bool tube = false; V3 lens; f32 lensR = 0; Pose part, end; u32 partModel = 0, endModel = 0; }; extern Sighting Si; Pose ironLine(std::string_view model, Pose rear, V3 front);
void sightOf(const guns::Spec* s, u32 model, u8 fitted, u8 muzzle, bool hand); f32 throughGlass(); void sightStart(); void sightShow(const Pose& gun, bool on);
void holdStart(); void holdStep(f32 dt, f32 yawRate, f32 pitchRate); void holdAct(f32 dt); f32 slowBy(); void handsStart(); void handsShow(u32 him, const guns::Spec* s, u32 model, const Pose& gun, bool seen) /* hands.cpp: both hands and what is between the fingers, before people::gunAt */; void partShown(const char* part, const Pose& off); bool partAt(u32 i, const char*& part, Pose& off) /* the i-th of them, for tests and pictures */; bool handsKnown(); bool magWay(const guns::Spec& s, std::string_view work, f32 u, f32 secs, u32 model, Pose& off) /* where the magazine is while it is changed */; void handsRest() /* no gun in them in this picture */; f32 touches(int side, V3& at, V3& palm, V3& along, anim::Grip& grip) /* what touch.cpp wants of the left (0) or right hand, world; 0..1 */; void touchStart(); void habitShow(int what) /* for pictures: this idle habit now */; f32 habitNod() /* his eyes sink to what his hands do */; void touchShow(u32 him, f32 yaw, bool gun) /* touch.cpp: what the free hands lie on, and what sticks to them */; const people::Stains& stains(); void stainsPut(const people::Stains& s); V3 handGoes(int h) /* gun space, 0 = left; as last shown */; const guns::Spec* specNow(); void holdShow(const Pose& gun);

// ---- hands that do things (work.cpp)
inline void eat(Act& a) { a.pressed = a.released = false; }   /* used up: it stays down until it is let go */ extern bool crouchUsed; extern bool handsSpent;   /* X has just got him into a car or out of it: it does nothing more until it is let go */
struct Doing_ { std::string_view verb; V3 at; f32 k = 0 /* 0..1 done */, seconds = 0; }; bool workNow(Doing_& d) /* what lies under his hands; what is done at once is shown for half a second */; void workStart(); void workStep(f32 dt); extern Id carried; extern f32 workSlow; extern bool workStill;

// ---- the picture (view.cpp)
struct Moment { Pose cam, eye, in /* gun in the eye's space */, lamp /* hand lamp, the same */, feet; f32 fov = 1; Id car; };   // all that is seen of him at the end of one step. In a car cam and eye are places in the car's own frame. A picture is the mixture of two moments, all of it with the same part, laid onto the car where the car is drawn
struct View { f32 k = 0 /* 0 eyes .. 1 behind */, side = 1, s = 1, dist = 2.6f, up = 0, bodyYaw = 0, h = 1.5f, r = .42f, fov = 1.02f, freeT = 0; bool cut = true, sights = true; V3 piv, mark; f32 far_ = 300; Pose cam /* world */, eyeWas, seen /* his eyes as this picture has them (from behind: where they would be) */; Moment was, now; bool loose = false; Quat tilt; f32 tiltK = 0 /* the head still as it was tilted when he came out of a car: it rights itself, it does not snap upright */; }; extern View Vw;
f32 zoomNow(); u32 him_(); bool isFresh(); void viewStart(); void viewStep(f32 dt); void viewShow(f32 part); void seatEye() /* eyes() in a car, for this step */;
extern struct Motion { f32 shake = 1; bool bodyCam = false; f32 bend = 1; } motion;
}
