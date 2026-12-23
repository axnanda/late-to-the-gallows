// Machines: hands (two legs), dogs, mules, sentries, hunters (small drones), threads (on a glass fibre), the big bird. A machine is either on a LOOP (exact, simple), driven by WARDEN, or RIDDEN by a person in a real chair; only a ridden one may hold or shoot.
#pragma once
#include "../game/game.h"
namespace robots {
enum class Type : u8 { Hand, Dog, Mule, Sentry, Hunter, Thread, Bird, Types }; enum class Drive : u8 { Loop, Warden, Rider, Lost, Player, Off };
enum class Does : u8 { Loop, Ask /* hand up: it waits for a mind */, Go, Look, Hunt, Hold /* has the player by the arm */, Guard, Dock /* on its way to the rack */, Charge, Rack /* spare, asleep */, Sit /* lost: waits */, Home /* lost: walks back */, Down /* fell, gets up */, Out /* off, broken, empty: lies or stands there */ };
struct Machine { Id id; Type type; V3 p, v; Quat q; Drive drive = Drive::Loop; Id rider; f32 battery = 1, health = 1; bool legs[4] = {true, true, true, true}; f32 sure = 0; u32 node = 0; bool blind = false, deaf = false; V3 look;
    f32 yaw = 0; Does does = Does::Loop; u8 number = 0; const char* tape = "" /* its name on tape: "TOAST" */; f32 motor = 0 /* 0..1.5: servos, wheels, rotors: how loud, how high */; bool raised = false, listens = false /* dog: stands with one foot up */, warns = false /* sentry: speaks its five seconds */; f32 jammed = 0; Id carries; V3 eye; };
const std::vector<Machine>& all(); Machine* find(Id i); u32 count(Drive d);
struct Chair { Id id; V3 at; f32 yaw; Id person /* mind::Man */; Id rides; bool taken = true; u8 who = 0 /* 0 Dale 1 Kay 2 Micah 3 Reese 4 Thib */; u8 place = 0 /* 0 trailer 1 van 2 blind */; V3 home; const char* name = ""; }; std::vector<Chair>& chairs();   // may be asked before start(): laid out by the seed
void start(); void step(); void show(f32 part); void save(Out&); void load(In&);
void hurt(Id m, i32 part, f32 joule, V3 at, V3 dir, Id by); void push(Id m, V3 impulse); void switchOff(Id m); void blind(Id m, bool on); void jam(Id m, f32 seconds);
void ride(Id m, Id who /* a person of a chair, W.player, or nobody = let go */); void order(Id m, V3 at, u8 what /* 0 look, 1 hold him, 2 follow, 3 guard, 4 home */); void steer(Id m, V2 move, V2 look, bool act) /* the player rides it */;
// more to ask and to do
void switchOn(Id m) /* the technician; or a Hand helps another up */; void net(Id m) /* caught whole: falls, cannot rise */; void soak(Id m) /* a dog in deep water */; void charge(Id m, bool on);
bool loopOf(Id m, std::vector<V3>& corners, f32& phase /* seconds into it */, f32& seconds /* one round */); V3 loopAt(Id m, f32 later /* s */);   // the pencil line on the map: exact as long as nobody disturbs it
struct Pictures { u32 used, all, riders; }; Pictures pictures();         // white lamps down the mast
Pose eye(Id m); V3 button(Id m) /* the red one on its back */; V3 muzzle(Id m); f32 link(Id m) /* 0..1 how good the radio is there */; bool lawful() /* true: only a ridden machine may hold or shoot */; bool drawn() /* the player has fired, hurt or burned: they may shoot */;
const std::vector<V3>& threadOf(Id m); bool cutThread(V3 at, f32 r) /* glass on the ground and in the branches */; void nearest(V3 p, f32 r, std::vector<Id>& out);
struct Pad { V3 at; f32 yaw; u8 place /* 0 barn 1 shed 2 landing */; Id on; bool works = true; }; std::vector<Pad>& pads();
}
