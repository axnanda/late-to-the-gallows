// What the files of hack/ share among themselves. Nobody else includes this.
//   graph.cpp  the devices, cables, boxes; how good every link is; cameras as eyes; orders to devices; acts of the hand (coat, clip, cut, log, marker post)
//   deck.cpp   the Deck in your hands: point, listen, hold, catch, play, wedge, ride      wasp.cpp  your own two small flyers      recorder.cpp  a voice without a radio      radio.cpp  who hears what you send
//   truth.cpp  contradictions, the look that follows, proven lies, what WARDEN learns, the bait      screen.cpp  wrist and lines
#pragma once
#include "hack.h"
#include "../cars/cars.h"
#include "../robots/robots.h"
#include "../render/draw.h"
namespace hack {
constexpr u32 MaxNodes = 160, MaxLinks = 224;
struct Wire { V3 p[8]; u32 n = 0; };
// what we remember of a link: the last thing said each way. A tape is made of this
struct Past { mind::Claim c; f64 t = -1e9; };
struct Extra { Past said, order, help, saw /* an eye saw you */; f64 heard = -1e9, burnt = -1e9 /* until then */; f32 reach = 0 /* 0..1 from the Deck, now */; bool voiceUsed = false, bait = false, mine = false /* I made it */; u32 box = NONE /* device: the wall box the cable runs through */; Wire w; u32 usedBy = 0 /* how many tapes it got */; u32 lastBeads = 0; };
struct Eye { f32 range = 0, cosHalf = 0; };
struct G { bool built = false; std::vector<Device> dev; std::vector<Extra> x; char names[MaxNodes][28]; u32 core = NONE, mast = NONE, scan = 0, sensed = 0, turn = 0; f64 nextGate = 0, gateShut = -1; f32 reading = 0; bool mindRead = false; bool night = false; Id hornCar; f64 hornTill = 0; }; extern G g;
struct Playing { Reel r; u32 link = NONE; f32 left = 0, power = 0; bool own = false /* a clip plays by itself */; V3 from; f32 age = 0; u32 robot = 0; };
struct Asking { u32 node = NONE, link = NONE; V3 at; f32 t = 0; Id checker; bool sent = false; V3 checkAt; f32 there = 0; };
struct T { std::vector<Playing> plays; std::vector<Asking> asks; u32 lies = 0 /* found out */, told = 0, mistakes = 0; f64 twice[8]{}; f64 words = -1e9 /* new words until */; u32 baitDev = NONE; f64 nextBait = 0; u32 threads = 0; }; extern T t;
extern Deck d;
u32 places(); V3 place(u32 i) /* the named places, y = 0 */; void build(); void graphStep(); void adopt(); Extra& ex(u32 link); mind::Node& node(u32 i); mind::Link& link(u32 i); u32 far_(const mind::Link& l) /* the end that is not WARDEN's */; const char* nameOfNode(u32 n); const char* whereIs(V3 p) /* "the woodpile" */; void moveBeads(); Device* deviceOf(u32 node); u32 linkOf(u32 node);
f32 through(V3 a, V3 b, f32 open, f32 leaves) /* 0..1 how well radio gets from a to b; reach in metres in the open and through leaves */; V3 pointAt(u32 link) /* where the Deck must point for it: body, clip, mast */; bool canPoint(u32 link);
bool viewOf(u32 node, V3& eye, V3& dir, f32& range, f32& cosHalf); bool covers(u32 node, V3 p) /* it would see somebody there */; bool alive(u32 node);
void truthStep(); void ask(u32 node, u32 link, V3 at); void arrived(const mind::Arrived& a); void prove(u32 node, u32 link, V3 at); u32 witness(u32 not_, V3 at) /* another eye that sees this place, NONE = nobody */;
void radioStart(); void radioStep(); void radioSave(Out&); void radioLoad(In&); void baitStep(); void makeBait(); void fixNow(V3 at); void linesStep(); void inform(const mind::Claim& c) /* WARDEN's own devices report: on the mast's cable, nearly there */; const Wrist& wr_();
void cue(Cue::What w, V3 at, u32 link = NONE, f32 how = 1); void act(const char* text) /* last line on the wrist */;
bool feed(const Reel& r, u32 link, f32 power, bool own); void stopPlay(u32 link); void wristStep(); void seatShow(f32 part); f32 hardly(f32 fair, f32 hard, f32 real);
void sentence(const mind::Claim& c, u32 from, char* out, size_t n);
Rng& dice();
bool bare(); bool waspsHere(); bool waspUp(); void waspStart(); void waspStep(const Controls& k); void waspShow(f32 part); void waspSave(Out&); void waspLoad(In&); bool waspLine(char* o, size_t n);
bool send(Id man, V3 at) /* he walks there and looks round, calm: a voice he knows, an order he believes */; void sentStep(); void sentStart();
void clockStart(); void clockStep(); void clockSave(Out&); void clockLoad(In&);
}
