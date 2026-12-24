// Things that happened, told to whoever wants to know. ev::send(Shot{...}) from anywhere in the step; ev::each<Shot>([](const Shot& s){...}) in the same or the next step (events live for two steps). No subscriptions, no callbacks, no order to remember.
#pragma once
#include "world.h"
#include <vector>
#include <mutex>
struct Shot { Id by; V3 from, dir; u32 gun; f32 loud /* metres it carries on a still night */; bool quiet; };
struct Hit { Id by, on; V3 at, normal, dir; f32 joule, depth; u32 material /* phys::Mat */; i32 bone = -1; u32 gun = 0; bool cut = false /* the hole is cut out by fx/wounds.h: no picture of one is laid over it */; };
struct Blast { Id by; V3 at; f32 kg /* strength, comparable */; f32 fire; };
struct Noise { Id by; V3 at; f32 loud /* metres it carries on a still night */; enum What : u8 { Step, Bush, Voice, Metal, Glass, Wood, Engine, Shot, Blast, Splash, Machine, Horn, Fall, Tool } what; };
struct Broke { Id what; V3 at; u32 material; f32 mass; Id by; };
// Buildings and heavy things that give way, for dust, sound and ears. at and half: the piece (a box, world axes), dir: where it goes, speed: m/s. src/matter/ruin.cpp plays the sounds of it itself; whoever makes dust listens here
struct Wreck { enum What : u8 { Creak /* it carries too much: a warning, a trickle of dust */, Crack /* one part breaks */, GivesWay /* a whole piece lets go */, Lands /* and comes down */, Buckles /* tin folds */, Swings /* it hangs on its last nail */, Crumbles /* stone, plaster */ } what; V3 at, half{.2f, .2f, .2f}, dir{0, -1, 0}; u32 material = 0 /* phys::Mat */; f32 mass = 1, speed = 0; Id by; };
struct Down { Id who; Id by; V3 at; bool dead; };
enum class Mood : u8 { Plain, Quiet /* under his breath, close */, Joke, Bored, Cold, Annoyed, Tense, Afraid, Angry, Hurt, Shout, Radio, Tired, Sad, Warm /* friendly */, Count };   // how it is said: snd picks voice, pace and strength, ui the look of the caption
struct Said { Id who; V3 at; const char* key /* text and sound: "huh", "contact", ... */; f32 loud = 25; Mood mood = Mood::Plain; Id to {} /* whom he talks to; empty = nobody or everybody */; u32 talk = 0 /* number of the conversation it belongs to, 0 = none */; };
struct Lied { u32 device; Id by; bool proven; };                   // hacking: a machine was told something false
struct Took { Id by; Id what; };
struct Leg { u32 leg; };                                            // a leg of WARDEN is broken (mission)
struct Flashlight { Id who; bool on; };
namespace ev {
template <class E> struct Box2 { std::vector<E> now, last; std::mutex m; static Box2& get(); };
void onTurn(void (*f)()); void turn();                              // once per step, by game.cpp
template <class E> Box2<E>& Box2<E>::get() { static Box2* b = [] { auto* x = new Box2; x->now.reserve(256); x->last.reserve(256); onTurn([] { auto& y = get(); std::lock_guard l(y.m); y.last.swap(y.now); y.now.clear(); }); return x; }(); return *b; }
template <class E> void send(const E& e) { auto& b = Box2<E>::get(); std::lock_guard l(b.m); b.now.push_back(e); }
template <class E, class F> void each(F&& f) { auto& b = Box2<E>::get(); for (size_t i = 0; i < b.last.size(); i++) f(b.last[i]); }   // what was sent during the step before: everybody sees everything exactly once
}
