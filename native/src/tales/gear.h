// What you take down the hill besides guns: small tools with one use, one trace, one way to fail and one friend. No tool opens anything: it changes what somebody hears, sees or believes, and WARDEN can read each of them afterwards.
//   LB goes through what the left hand holds: first what guns/ has in the pouch, then these. RB uses it; RB held uses it TOGETHER with its friend, if you brought that one.
// Analog: ground ear, wire telephone, dog whistle, shaving mirror, foil strips, two eyes, kitchen timer, apples, warm coat, foil and wool, mist net. Digital: listening stone, ghost tag, whisper box, green pen, echo lamp, noise box, cooled suit, remote pedal, remote trigger, phone. And pliers: a wire at the height of a shin.
#pragma once
#include "../game/game.h"
namespace gear {
enum Which : u8 { Groundear, Wirephone, Whistle, Mirror, Strips, Twoeyes, Timer, Apples, Warmcoat, Foil, Mistnet, Earstone, Ghosttag, Whisper, Pen, Echo, Noisebox, Coolsuit, Pedal, Trigger, Phone, Pliers, Kinds };
struct About { const char *key, *hand /* its name in the hand */; const char* friend_ /* key of the kit it works with, "" = none */; bool digital, stays /* it is set down and can be picked up again */; f32 uses /* how often one set of cells does it, 0 = needs none */; }; const About& about(u32 k);
void none() /* nothing of these in the left hand */; void input();                                                          // before every other part's step: takes LB and RB out of C while one of these is in the left hand
void start(); void step(); void save(Out&); void load(In&); void show();
i32 now();                                                             // which one the left hand holds, -1 = something of guns/
bool have(u32 k); f32 battery(u32 k) /* 0..1 */; bool use(u32 k, bool with /* its friend */);   // use: as RB does; false = it did not work, and a line on the screen says why
// ---- what others ask
f32 cool() /* x your warmth: foil over you, the cooled suit */; f32 hum() /* metres it is heard, all the time */; f32 radio() /* 0..10 more that you send */; f32 chaff(V3 p) /* 0..1: foil strips hang in the air there, no bearing is right */; bool hears(V3 mouth) /* one of your ears stands near enough to these words */;
// ---- for whoever answers them (FOES): an event for each use, and how often it has been seen through tonight
struct Used { u8 kind; bool with; V3 at; Id on; }; u32 seenThrough(u32 k); void understood(u32 k, V3 at) /* somebody found it or saw what it was */;
struct Put { u8 kind = 0; bool live = false, with = false, rang = false; V3 at; f32 yaw = 0; Id on; f64 since = 0, next = 0; f32 found = 0, left = 0; u16 count = 0; }; std::span<const Put> puts();   // what stands about: found by whoever walks by within 3 m and sees something
struct Mark { V3 at; f64 till = 0; bool pinned = false; }; std::span<const Mark> marks();   // bodies the echo lamp has shown
}
