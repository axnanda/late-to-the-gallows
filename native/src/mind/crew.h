// The inside of the people: what each one carries in his head, and what men.cpp, search.cpp, change.cpp and lamps.cpp share. Nobody outside mind/ includes this.
#pragma once
#include "inner.h"
#include "../anim/people.h"
#include "../phys/phys.h"
namespace mind {
// What a man has taken upon himself besides his job (Do::Errand). He walks there, does it with busy hands, and goes back; a sight of the player ends it at once.
enum class Task : u8 { None, Shut /* a door that stood shut */, Wake, Bind /* a wound */, Restart /* a machine somebody switched off */, Uncover /* a coat on a camera */, Lamp /* it is dark there */, Post /* somebody is not where he should be */, Trail /* blood */, Walk /* once round out there */ };
struct Hole { V3 at /* the place that hides something */, stand /* where one stands to see behind it */; f32 r = 0; u8 kind = 0; };   // kinds: search.cpp
// What the plan in common (hunt.cpp) asks of him
enum class Duty : u8 { None, Base /* fires from cover, holds him down */, Flank, Cork /* his way out */, Rifle /* high, far, with the long gun */, Ring /* one of the posts round him */, Line /* walks in the line */, Guard /* stands where he will want to go */, Back /* pulls back behind something */ };
struct Brain { // plain data only: saved as it stands
    u32 role = 0; const FarmRoute* route = nullptr; V3 post; f32 postYaw = 0; u8 at = 0; f32 wait = 0, habit = 0, busy = 0, lookT = 0, lookYaw = 0, stagger = 0; u32 way = NONE, way2 = NONE; V3 next; u16 wi = 0; V3 wayTo{1e9f, 0, 0}; f32 wayAge = 0, stuck = 0, bob = 0; V3 last; u8 fails = 0; f64 heardAt = -99, calledAt = -99, since = 0, roleAt = 0, huntedAt = -99, bodyT = -99; u8 heardN = 0; bool huh = false, out = false, gone = false, outside = false, sees = false; Id friendDown; f32 see = 0; u32 cover = NONE; V3 spot; bool atSpot = false, posted = false, missed = false, covered = false, drives = false; f64 answerAt = 0; f32 peek = 0, duck = 0, dodge = 0, breath = 0, run = 0 /* seconds of running in his legs: heavy from nine on, spent at 27 */, talk = 0 /* s that his mouth moves */; V3 dodgeTo, extra; Alarm was = Alarm::Calm; i32 team = -1;
    struct Aim { V3 e, v; f64 et = -99, glance = -99, sign = -99, signT = -99, last = -99, missUntil = -99, next = 0, eng = -99; f32 sx = 0, sy = 0, side = 1, climb = 0, on = 0, shake = 0; i32 left = 0, sides = 0; u32 n = 0; bool token = false; } aim; phys::Body body; people::Who who = 0; u32 act = 0; f32 stepAt = 0; bool back = false /* goes his round the other way */; f64 downAt = 0; Id door; u32 doorN = NONE;
    Task task = Task::None; Id taskOn; u32 taskNo = NONE; V3 taskAt; f32 taskT = 0 /* hands at work */; f64 taskSince = 0; f64 lookTill = 0 /* sent to look: until then */;
    Hole hole; bool hasHole = false; f32 holeT = 0; u8 looked = 0 /* places seen behind in this area */; u16 mag = 30; u8 cans = 0, can = 0 /* guns::Thrown */; f32 reload = 0 /* s until it is full again */, throwT = 0; f64 notHere = -99;
    Duty duty = Duty::None; V3 foeAt /* where he thought him when he chose his cover */, dAt /* where the plan wants him */, dFace /* what he watches there */; f64 dSince = 0; i8 slot = -1; bool inPlace = false; f32 blindT = 0 /* s in his place without a line to him */; i32 mate = -1; f64 sawAt = -99 /* he had him in his eyes, without a break since sawSince */, sawSince = -99; V3 sawV; const char* then_ = nullptr; f64 thenAt = 0 /* what he says next */; f64 aloneAt = -999; bool bound = false /* his wound is dressed */; f32 trip = 0 /* seconds he still lies there after a wire */; f32 chase = 0 /* seconds he has been after him */; f64 spentTill = -99 /* until then he runs after nobody */; f64 underAt = -99 /* rounds beside him: he got down then */; bool officerSaid = false; f64 fearAt = -99; V3 wellAt /* where one of them saw or heard him last, sound and well */; u8 lured = 0 /* noises that were nothing, lately */; f64 luredAt = -999, askedAt = -999;
};
// men.cpp
Brain& brainOf(const Man& m); bool fit(const Man& m); f32 yawTo(V3 a, V3 b); V3 ahead(f32 yaw); bool goTo(Man& m, Brain& b, V3 goal, f32 speed, f32 close, bool quiet = false) /* true: he is there */; void turnTo(Man& m, f32 want, f32 rate); void faceWay(Man& m, f32 rate); void nerve(Man& m, f32 d); constexpr u32 Knock = 77; /* Claim.order of a noise that was no step: two who hear the same one are one report */ void callIn(Man& m, Brain& b, Says s, V3 at, f32 r, f32 sure, u32 what = 0); void wakeUp(Man& m, Brain& b); void later(Brain& b, const char* key, f32 seconds);
inline bool close(V3 a, V3 b, f32 r) { return dist2(a, b) < r * r; }
inline bool outside(const Man& m) { return fit(m) && !m.inside && !brainOf(m).gone && m.job != (u8)Job::Rider; }
void setRole(Man& m, Brain& b, Do d, const char* key);
// hunt.cpp: the plan in common
void wheels() /* somebody hears an engine that is none of theirs */; void huntStart(); void huntStep(); void huntSave(Out&); void huntLoad(In&); void huntShot(const Man& m) /* one of them has fired at him */; void sign(V3 at, bool now = false, const char* why = "something") /* while they search, something points to another place */; const char* planNow();
void suspectAt(V3 at, f32 r, f32 k); void sweepStep(Man& m, Brain& b, u32 k) /* his lane in the line (search.cpp) */;
// search.cpp: with method. One place after another that could hide a man, from the side where one sees behind it; nobody looks where a friend has looked and said so
void searchStart(); void searchStep(Man& m, Brain& b, u32 k); void searchDone(V3 at) /* the search is over */; void hidLike(V3 at) /* he vanished here: what kind of place was it? */; void listenNow(); bool listening(); void searchSave(Out&); void searchLoad(In&); u32 lookedBehind() /* places, for tests */;
// change.cpp: what is not as it was
void changeStart(); void changeStep(); void theirDoor(u32 d) /* a man of theirs opens it: that is no news */; bool give(Man& m, Task t, V3 at, Id on = {}, u32 no = NONE); void taskStep(Man& m, Brain& b, u32 k); void bodySeen(Man& m, Man& f) /* he stands before a friend who lies there */; void changeSave(Out&); void changeLoad(In&); u32 changes() /* that nobody has seen yet */;
// lamps.cpp: the light in their hands
void lampsStart(); void lampsShow();
// plan.cpp: what WARDEN does about what you did
void planStart(); void planStep(); bool postTired(); bool planPost(u32 have, V3& at) /* where the men it sends out stand tonight */; void contact(V3 at) /* a person was sure of him, fresh */; void planSave(Out&); void planLoad(In&);
// answers.cpp: what they do about his small tools
void answerStart(); void answerStep(); void answerSave(Out&); void answerLoad(In&); bool careful() /* there are wires in the wood: slowly */; bool nothingNew(const Claim& c) /* something warm beside his apples */; bool lies(Man& m, Brain& b) /* he has fallen over a wire */;
const char* byPlace(V3 at) /* "He is by the barn." */; const char* wentWay(V3 v) /* "He went north." */; void sheathe() /* nobody has fired at them, as far as they care: they take his arm again */; void orderTo(Id who, V3 at, u32 what = 0);
}
