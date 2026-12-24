// The Deck and everything it can talk to. You never open a thing: you change what WARDEN believes. Listening is silent, speaking is loud (DESIGN.md 5 and 7). Works only on mind::nodes/links; acts of the hand change the same numbers.
// WHO DOES WHAT. hack: builds ALL nodes and links (also those of men and machines, on the first step and whenever one appears: find yours with mind::nodeOf(id)), says how good and alive a link is, holds beads, plays lies, delivers every Order bead that ends at a device and every lie. mind: starts beads in tell(), moves those not held (t += dt / seconds), at t = 1 sends ev Arrived and believes the claim; delivers true orders to bodies and men.
// A bead runs from the end that is its teller to the other end. Orders have WARDEN's end as teller and the receiver in `about`.
#pragma once
#include "../game/game.h"
#include "../mind/mind.h"
namespace hack {
// ---- the Deck in your hands
enum class Tape : u8 { None, Scene, SceneWithYou, Help, Clear, Order, Voice, Noise };
struct Reel { Tape kind = Tape::None; mind::Claim claim; u32 from = 0 /* node */; f32 life = 0 /* 1 = full, 0 = empty */, made = 0 /* W.time */; std::string label; mind::NodeKind of = mind::NodeKind::Body; u8 plays = 0; f32 lux = 0; };
struct Deck { bool up = false, wedged = false, dark = false; f32 battery = 1; u32 link = NONE /* the one you point at */; f32 lock = 0 /* 0..1 */; bool holding = false; f32 patience = 0 /* 1 = just caught, 0 = over */; Reel reel[5]; u32 slots = 3, now = 0; f32 power = 0 /* what you send out now, 0..10 */; Id seat /* machine you sit in */; std::vector<u32> near_ /* links in reach */; u32 clips = 3;
    bool hand = false /* the Deck is in the hands: no gun there */; f32 raise = 0 /* 0..1 */, listen = 0 /* seconds on this link */, playing = 0 /* seconds the running tape still has; 0 = none */; u32 fed = NONE /* link that gets the tape */; Pose wedge; f32 seatLeft = 0 /* seconds in the seat */; u8 clicks = 0 /* 1: a direction, 2: a place */; }; const Deck& deck();
void start(); void step(); void save(Out&); void load(In&); void show(f32 part) /* after player::show: the picture from the seat, the Deck in the hands */; bool has() /* the Deck is part of the loadout */; u32 lies() /* told this evening, believed or not */; u32 proven() /* of these, found out */; f32 bearing(V3& at) /* 0..1 how well they know where you send from; .3 = a direction, .8 = a place 22 m wide */;
void raise(bool on) /* the Deck into the hand, or away */; void input();                                                            // before every other part's step: while the Deck is up or you sit in a machine it takes its buttons out of C
bool changingWords();                                                    // WARDEN gives out new words: machines stand still for 3 s
// ---- what it says about what you point at: for the wrist and for the lines in the world (screen.cpp draws both with ui's kit; ui calls them inside its own drawing)
enum class LineState : u8 { Dim /* heard before */, Heard, Held, Fed, Asked, Burnt };
struct Line { u32 link; LineState state; f32 quality; const V3* pts; u32 count; f32 bead[4] /* 0..1 along pts */; u32 beads; bool mine /* the one you point at */; }; const std::vector<Line>& lines();
struct Wrist { char name[40] /* "Hand 9" */, what[96] /* what is said now */, also[64] /* "Also seen by: Camera 2" */, act[64] /* last thing that happened */; f32 quality /* 0..1 */, warn /* 0..1 */; }; const Wrist& wrist();
void drawWrist(f32 x, f32 y, f32 w, f32 h); void drawLines();
// ---- cues: every action has one sound, one light and one tremble. Sound, interface and rumble read these
struct Cue { enum What : u8 { Raise, Lower, Lock, Lose, Tick /* a bead starts */, Hold, Let /* it goes on, as if new */, Never /* its sender is down: it never arrives */, Over /* patience */, Catch, Nothing /* no tape there */, Play, Stop, Click /* a bearing */, Place /* two: they have a place */, Asked, Mistake, Proven, NewWords, Cut, Clip, Flat, Cover, SitDown, StandUp, Dark, Wedge } what; V3 at; u32 link = NONE; f32 how = 1; };
// ---- devices of the place: things others can see and break. Keys: mast core gate shutter horn phone cam1..cam5 trail lamp0..lamp6 box0..box7 pads log
enum class Dev : u8 { Core, Mast, Camera, Gate, Shutter, Lamp, Horn, Phone, Box, Pads, Trail, Log, Post, Seat, Bait };
struct Device { Id id; Dev kind; const char *key, *name; V3 at; f32 yaw = 0; u32 node = NONE, link = NONE; bool power = true, dead = false, clip = false, armed = false; f32 on = 1 /* lamp: light 0..1. gate, shutter: 0 shut, 1 open. camera, horn: 1 works */, want = 1, covered = 0 /* seconds the coat still hangs there */, fed = 0 /* seconds it still sees an old picture */, sure = 0 /* a camera: 0..1 */, turn = 0 /* camera: angle now. Post: turned */, mend = 0 /* seconds the technician has stood there */; f64 since = -1 /* out of order since */; };
void uncover(Id camera);                                                // somebody takes the coat off again
struct Told { const char* key; f32 want /* 0..1 */; bool lie; };           // event: an order reached a device (gate, shutter, lamps, horn). Whoever owns the thing moves it
struct Fix { V3 at; f32 radius = 0, k = 0; u32 heard = 0 /* 0, 1 a direction, 2 a place */; V3 from[3]; f64 when = -99; }; const Fix& fix();   // what WARDEN's receivers know of whatever sends
bool asksTwice(mind::NodeKind k);                                        // after a proven lie: claims of this kind of teller count half for 10 min
bool mindRead();                                                         // you have listened to the mast for 5 s: the map may show WARDEN's guess
const std::vector<Device>& devices(); const Device* find(std::string_view key); Device* find(Id id); f32 open(std::string_view key) /* 1 = open, lit; also 1 for what does not exist */;
u32 core(); u32 mast();                                                  // their nodes; builds the graph if it is not there yet (not before every part has started)
void cut(u32 link, V3 at); void cover(Id device, f32 seconds); void kill(Id device); void order(Id device, f32 want) /* true order by WARDEN: runs along the cable first */;
void clockTest(Id of, const char* key, V3 at) /* tests only */; bool flying() /* you see with a wasp's eye */; u32 waspsLeft(); bool send(Id man, V3 at) /* a calm man goes there and looks, as if he had thought of it himself; false = he does not */; void sit(Id machine, f32 seconds, bool chair) /* by Deck or in the real chair */; void stand(); void say(const Reel& r, u32 link) /* what PLAY does, for tests and bots */; bool catchTape(u32 link); void dark(bool on);
}
