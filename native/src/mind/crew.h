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
// What he does of his own accord when nothing is wrong (life.cpp): places come from farm::spots() by their kind, and from what the ground offers
enum class Bit : u8 { None, Warm, Smoke, Coffee, Lean, Stretch, Phone, Pee, Fix, Haul, Eat, Sit, Sleep, Cards, View, Chat, Relief /* takes over a post */, Home /* back indoors */, False /* something that was nothing */, Count };
enum class Temper : u8 { Calm, Sour, Joker, Nervous, Silent, Hard };
enum class Gest : u8 { None, Warm, Shade, Wave, Beckon, Point, Stretch, Fold, Pockets, Hips, Pee, Wall, Scratch, Wipe, LampUp, Shrug, Tell, Cards, Sleep, Ear, Tool, Hammer, Carry, Rub, Radio, Startle, Count };   // names in comfort.cpp
enum class Thing : u8 { None, Mug, Cig, Phone, Bread, Lamp, Cards, Count };       // in the hand that does not fire
enum Need : u8 { Cold, Nicotine, Thirst, Bladder, Company, Rest, Hunger, Needs };
struct Life { Bit bit = Bit::None; u8 stage = 0 /* 0 goes there, 1 does it */, slot = 0; Gest gest = Gest::None, talkGest = Gest::None; Thing thing = Thing::None; i16 spot = -1; f32 t = 0, lasts = 0, nod = 0, shake = 0, talkT = 0; V3 at, from; f32 yaw = 0, up = 0; f32 need[Needs] = {}; f64 next = 0, falseAt = 0, askAt = -99; i32 with = -1; bool slung = false /* his gun hangs on his back, his hands are busy */, home = false /* he belongs indoors and is only out for a while */; u32 talk = 0;
    u8 wary = 0 /* how far he has got with noticing: 0 nothing, 1 the head has turned, 2 he stands still and looks, 3 he means to go */; f32 waryT = 0, peak = 0; V3 waryAt; f32 jumpy = 0 /* 0..1: what tonight has done to him */, press = 0 /* 0..1 how much fire he has had about his ears */, rage = 0 /* s he fights for a friend who fell */; f64 pairAt = -99, setAt = -99, shoutAt = -99; i32 pair = -1 /* who covers him while he moves */; bool moves = false, sits = false, warned = false; u8 crate = 0, routeNo = 255 /* only in a save */, sworn = 0 /* fight.cpp has him: 1 at a door, 2 pulls a wounded man, after.cpp: 3 */, seatNo = 0; bool ready = false, hasOut = false, safe = false /* lies behind something */; V3 out /* beside his cover, from where he sees */, dragTo; Id drags; f32 dragT = 0; f64 steadyAt = -99; u8 chore = 0; u16 choreNo = 0; f32 choreT = 0, spook = 0 /* s he fires at a shadow */; f64 spookAt = -999; Mood mood = Mood::Plain; f32 moodT = 0 /* s his face keeps it */; };
struct Brain { // plain data only: saved as it stands
    Life life;
    u32 role = 0; const FarmRoute* route = nullptr; V3 post; f32 postYaw = 0; u8 at = 0; f32 wait = 0, habit = 0, busy = 0, lookT = 0, lookYaw = 0, stagger = 0; u32 way = NONE, way2 = NONE; V3 next; u16 wi = 0; V3 wayTo{1e9f, 0, 0}; f32 wayAge = 0, stuck = 0, bob = 0; V3 last; u8 fails = 0; f64 heardAt = -99, calledAt = -99, since = 0, roleAt = 0, huntedAt = -99, bodyT = -99; u8 heardN = 0; bool huh = false, out = false, gone = false, outside = false, sees = false; Id friendDown; f32 see = 0; u32 cover = NONE; V3 spot; bool atSpot = false, posted = false, missed = false, covered = false, drives = false; f64 answerAt = 0; f32 peek = 0, duck = 0, dodge = 0, breath = 0, run = 0 /* seconds of running in his legs: heavy from nine on, spent at 27 */, talk = 0 /* s that his mouth moves */; V3 dodgeTo, extra; Alarm was = Alarm::Calm; i32 team = -1;
    struct Aim { V3 e, v; f64 et = -99, glance = -99, sign = -99, signT = -99, last = -99, missUntil = -99, next = 0, eng = -99; f32 sx = 0, sy = 0, side = 1, climb = 0, on = 0, shake = 0; i32 left = 0, sides = 0; u32 n = 0; bool token = false; } aim; phys::Body body; people::Who who = 0; f32 yawSeen = 0, yawV = 0; bool yawOn = false; /* how his drawn body turns, menShow() */ u32 act = 0; f32 stepAt = 0; bool back = false /* goes his round the other way */; f64 downAt = 0; Id door; u32 doorN = NONE;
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
// life.cpp: the evening of each one
struct Soul { const char* name; Temper temper; f32 smoke, coffee, phone, chat /* 0..1 how much he likes it */, brave /* -1 runs .. 1 goes first */; }; const Soul& soulOf(const Man& m);
void lifeStart(); void lifeStep() /* once a step: who relieves whom */; bool lifeOf(Man& m, Brain& b, u32 k) /* true: he is busy with himself, his job waits */; void lifeBreak(Man& m, Brain& b) /* whatever he was at: he drops it and has his gun again in under a second */; f32 lifeKeen(const Man& m, const Brain& b) /* x eyes and ears: who looks into a fire sees little */; bool wary(Man& m, Brain& b, u32 k, f32 dt) /* between nothing and sure: true while he stands and looks */; V3 barrel() /* the fire in the yard */;
// fight.cpp: two and two, fear and anger, doors, the wounded
void fightStart(); void fightStep(); bool fightOf(Man& m, Brain& b, u32 k); bool sworn(const Brain& b); bool someoneRuns(); void fightSave(Out&); void fightLoad(In&); void shoot(Man& m, Brain& b, bool blind); bool findCover(Man& m, V3 foe, f32 most, V3& out, V3 ref, f32 want = 22); u32 tickOf();
// tactics.cpp: they fall back by halves, walk behind machines, watch every way out of a house
void witsStart(); void witsStep(); bool witsOf(Man& m, Brain& b, u32 k); bool houseExit(V3 T, V3 from, u32 i, V3& at, V3& face);
// after.cpp: a farm that has seen something is another farm
void afterStart(); void afterStep(); bool drillOf(Man& m, Brain& b) /* somebody has told them that all this is a drill: they stand in the yard and grumble */; bool afterOf(Man& m, Brain& b) /* he puts up a lamp, locks a door */; void afterShow(); bool ownLock(u32 d) /* they locked it themselves: they have the key */; void afterSave(Out&); void afterLoad(In&);
// comfort.cpp: what they hold, wear on the back and stand around
void comfortStart(); void comfortShow(); bool slungNow(const Brain& b);
// talk.cpp: who talks with whom about what
enum TalkFlag : u32 { F_Cold = 1, F_Rain = 2, F_Dark = 4, F_Day = 8, F_Fire = 16, F_Relief = 32, F_After = 64, F_Lost = 128, F_Nomast = 256, F_Nopower = 512, F_Inside = 1024, F_Cards = 2048, F_Deep = 4096 };
void talkStart(); void talkStep(); u32 talkBegin(u32 a, u32 b, i32 c, u32 place) /* number of the conversation, 0 = nothing to say */; bool talking(u32 no); void talkEnd(u32 no); void talkSave(Out&); void talkLoad(In&); bool sayAny(Man& m, const char* family, f32 gap = 8, f32 loud = 0 /* 0: as its mood wants */, Id to = {}) /* one of several ways to say it */; Mood moodOf(std::string_view key); const char* spokenText(std::string_view key); const char* spokenKey(std::string_view key);
// lamps.cpp: the light in their hands
void lampsStart(); void lampsShow();
// plan.cpp: what WARDEN does about what you did
void planStart(); void planStep(); bool postTired(); bool planPost(u32 have, V3& at) /* where the men it sends out stand tonight */; void contact(V3 at) /* a person was sure of him, fresh */; void planSave(Out&); void planLoad(In&);
// answers.cpp: what they do about his small tools
void answerStart(); void answerStep(); void answerSave(Out&); void answerLoad(In&); bool careful() /* there are wires in the wood: slowly */; bool nothingNew(const Claim& c) /* something warm beside his apples */; bool lies(Man& m, Brain& b) /* he has fallen over a wire */;
const char* byPlace(V3 at) /* "He is by the barn." */; const char* wentWay(V3 v) /* "He went north." */; void sheathe() /* nobody has fired at them, as far as they care: they take his arm again */; void orderTo(Id who, V3 at, u32 what = 0);
}
