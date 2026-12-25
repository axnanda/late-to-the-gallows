// WARDEN and its people. Everything it knows came in as a CLAIM over a LINK from a teller (DESIGN.md 7, 8). Senses (sense.cpp) are the only code that looks at the player.
//   nav.cpp    the way from here to there        sense.cpp  the law of signs       warden.cpp  claims, alarm, theory, search, pictures, learning
//   men.cpp    people: jobs, nerve, fight, call  show.cpp   their bodies on the screen     lines.h  every sentence: key -> text
#pragma once
#include "../game/game.h"
namespace mind {
enum class Says : u8 { Person, Warm, Noise, Help, Clear, Order, Fault }; enum class Theory : u8 { None, Deer /* only the end of a look */, Hunter, Thief, Fault /* only the end of a look */, Saboteur, Two };
struct Claim { u32 teller; Says says; V3 at; f32 radius, sure; f64 time; Id about; u32 order = 0; bool lie = false; };
enum class NodeKind : u8 { Eye, Body, Seat, Man, Gate, Lamp, Relay, Core }; enum class NodeState : u8 { Fine, Asked, Doubted /* three empty looks: switched off until the technician has stood at it */, Lost, Dead };
struct Node { u32 id; NodeKind kind; Id body; V3 at; bool power = true; f32 trust = 90 /* 100 - 33 per strike, only to show */; NodeState state = NodeState::Fine; const char* name; u8 strikes = 0; f64 stateAt = 0; };
enum class LinkType : u8 { Radio, Cable, Thread, Voice }; struct Bead { Claim c; f32 t /* 0..1 along the way */, seconds; bool held = false; f32 heldFor = 0; };
struct Arrived { u32 link; Claim c; };                                  // event: a bead came to its end (mind sends it; hack and sound read it)
struct Link { u32 id, a, b; LinkType type; f32 quality = 1; bool alive = true; std::vector<Bead> beads; };
std::vector<Node>& nodes(); std::vector<Link>& links(); Node* nodeOf(Id body); u32 addNode(const Node& n); u32 addLink(u32 a, u32 b, LinkType t);   // hack builds the graph (mind makes a small one of its own when there is none); mind runs the beads: t += dt / seconds unless held, at 1 it is believed
Link* linkOf(u32 node);                                                // the link its claims leave by (first living one)
void tell(const Claim& c);                                             // from a teller: starts a bead on its link; arrives at WARDEN when the bead does. seconds: man 1.9 (by level), body 1.2, eye .8
void lookedEmpty(u32 teller, V3 at); void lookedTrue(u32 teller, V3 at);   // a look at a claim's place ended: strikes for the teller (3 = switched off) and for the place (2 = ordinary for 15 min)
bool ordinary(V3 at); u8 placeStrikes(V3 at);
Theory theory(); f32 guess(V3& at) /* its best idea where you are; returns how sure */; f32 attention(Id who, char& why /* e ear h n m */) /* 0..1: somebody is noticing you: for the arc on the screen. who = the player: the strongest of all */; const char* told() /* why you were seen, one line */; const char* toldLast() /* the same, up to five minutes old: for the end */;
struct Notice { Id who; V3 at; f32 k /* 0..1 */; char why /* e eye, a ear, h heat, n nose, m mast */; }; u32 notices(Notice* out, u32 most);   // everybody who is noticing you now, strongest first: for the arcs
void noticed(Id who, V3 at, char why, f32 k, const char* line = nullptr);   // robots and hack report their own noticing here, so the arcs know it. line: one sentence, kept until the next
f32 belief(f32 x, f32 z); struct Peak { V3 at; f32 k; }; const Peak* peaks(u32& n); u32 searching(V3& at, f32& r) /* where they look for him now, as their voices say it: 0 nowhere, 1 somebody goes to a noise, 2 an area is searched, 3 he has just been seen there */;   // where WARDEN thinks you may be: the grid (8 m) and its best places
bool mast(); void mast(bool stands);                                   // without the mast there is no WARDEN on the air: only voices (25 m) and feet
bool drawn();                                                          // weapons are free: he hurt somebody, fired, was seen with a weapon after the short challenge, or ran from it. It does not run out; only when they have caught him it begins anew
void standDown();                                                      // they hold him and think it is over: no guards for his sake, no search, the officer is over at the house for some minutes
bool lost(f64& since);                                                 // nobody knows where he is: seconds since somebody last saw him
enum class Job : u8 { Gate, House, Wall, Inside, Tech, Officer, Rider, Truck, Watch }; enum class Do : u8 { Routine, Look, Search, Call, Hold, Go, Cork, Wait, Take, Retreat, Carry, Mend, Talk, Warm, Flee, GiveUp, Sit, Ride, Down, Held, Errand /* something is not as it was: he sees to it */, Post /* stands where the plan put him and watches one way */, Sweep /* one of a line that walks through an area */ };
enum class Arm : u8 { None, Carbine, Shotgun, Marksman, Pistol };        // what he carries: by role
struct Man { Id id; V3 p; f32 yaw; bool alive = true, down = false, tied = false, inside = false; f32 nerve = 80, sure = 0; u8 job /* Job */; const char* name; Alarm knows = Alarm::Calm; u32 friendOf; V3 goal; i32 seat = -1; Id car;
    V3 v; Do doing = Do::Routine; f32 stance = 0 /* 0 stands, 1 crouched, 2 lies */, aim = 0 /* 0..1 gun up */, pitch = 0, head = 0 /* yaw of the head against the body */, blood = 100, hurtLeg = 0, hurtArm = 0; bool lamp = false, armed = true, phone = false; u32 node = NONE; Id carries, heldBy; f32 calling = 0 /* 0..1 of his call */; u32 who = 0 /* people::Who of his drawn body */; V3 seen /* where he last saw you */; f64 seenAt = -99; Arm arm = Arm::Carbine; };
const char* weaponOf(Id man) /* key of guns::Spec, "" = none */;
const std::vector<Man>& men(); Man* man(Id i); u32 standing(); bool liesThere();   // he is down and does not shoot

void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
void hurt(Id man, i32 bone, f32 joule, V3 at, V3 dir, Id by); void grab(Id man, Id by) /* from behind: he is yours, his call dies with it */; void letGo(Id man, bool tied); void frighten(V3 at, f32 how, f32 radius);
// ---- answers.cpp: what they do differently once one of his small tools has been seen through (gear::seenThrough)
f32 flyHigher() /* metres their small drones stay further up: there are nets */; bool deafToYou() /* one voice too many was a box: WARDEN takes no bearing on you */; bool talksOver() /* it talks without a pause, so that no short word gets through; it hears less itself */; f32 keenEars() /* x the ears of machines: he has no warmth, so they listen */; bool tellsColdSpots(); const char* answer() /* the last one, for tests */;
bool trip(Id man);                                                     // a wire at his shins: he lies there for a few seconds, awake and loud
void hush(Id man, f32 seconds);                                        // his radio is held or blinded: no call leaves; when patience ends he shouts
// the way from here to there on foot, for everybody who walks: corners of a path over ground, round trees, through doors. Asked in one step, answered in a later one. Main thread only; pts stay valid until dropWay
struct Way { std::vector<V3> pts; bool ready = false, found = false; }; u32 findWay(V3 a, V3 b, f32 radius, bool quiet /* prefers cover */); const Way* way(u32 h); void dropWay(u32 h); bool openLine(V3 a, V3 b, f32 r); void blockWay(V3 p, f32 r, bool on); void tellGrid(f32 x, f32 z, i32 r);
V3 standAt(V3 p, f32 r);                                               // the nearest place a body can stand
struct Sense { f32 range /* m at which an upright man in the sun is just seen */, fovDeg, warmth /* m */, ears /* x a man's */, nose; bool night; f32 base = 1.2f /* s until sure at best: man 1.2, ridden machine .6, WARDEN .4 */; };
f32 sees(Id who, V3 eye, V3 dir, const Sense& s) /* how fast it becomes sure, per second; 0 = nothing. Safe on jobs */; f32 hears(V3 ear, f32 keen, V3& where) /* 0 nothing, 1 and more: heard; the loudest sound of the last step that was not made by their own */;
f32 feelsWarmth(V3 eye, f32 range, V3& where) /* 0..1 */; f32 smells(V3 nose, f32 keen) /* 0..1, down the wind */; V3 playerSeenAt() /* where the player's middle is: only for whoever sees him */;
}
