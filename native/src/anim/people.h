// Drawn people. One person = one skeleton (57 bones, the same for everybody), a body with clothes, a head with hair, and what he holds.
//   auto p = people::add("guard", {pos, yaw});          // "guard", "officer", "rider", "farmer" take the next one of that kind; or a name: "wade", "ruth"...  "you" is the player's body
//   every step:  people::pose(p, {pos, yawQ}, walk);    // walk = how he moves (anim.h). Cheap: only remembers. The bones are worked out on the workers in people::step(), which game.cpp calls after minds, robots and player
//   people::act(p, "radio");  people::hold(p, gunModel);  people::look(p, eyesOfSomebody);  people::fall(p, push);
// Calls for DIFFERENT people may come from different jobs; add, drop and hold only from the main thread.
#pragma once
#include "anim.h"
#include "rig.h"
#include "face.h"
#include "../game/world.h"
#include "../render/draw.h"
#include <string>
namespace people {
using Who = u32;                                                       // 0 = nobody. A handle stays valid until drop
void start(); void step(); void show(f32 part);                        // game.cpp and app.cpp call these
Who add(std::string_view look, const Pose& feet); void drop(Who w); void clear();
void pose(Who w, const Pose& feet /* on the ground between the feet (sitting: under the hips, on the ground), turned by yaw only */, const anim::Walk& how); void jump(Who w, const Pose& feet) /* no motion blur between */;
// What the hands and the body do over the walking; k 0..1 blends, 0 ends it. Many may run at once.
// hands: radio phone type tool hammer pull drag push carry pickup pouch throw drink cup cold(rub) handsup startle point smoke, warm shade wave beckon stretch fold pockets hips pee wall scratch wipe lampup shrug tell cards ear | body: sit (on a chair, .46 m; feet pose = on the ground under the chair), drive (feet pose = the point of the seat where the hips are), floor (sits on the ground, hurt), sleep (on his back; feet pose = under the hips, the bed's height), tied, crank
void act(Who w, std::string_view what, f32 k = 1); void stopActs(Who w);
void talk(Who w, f32 open /* 0..1, how loud */, anim::Mouth shape = anim::Mouth{} /* none: made up here */);   // a sound of his speech, every step while he speaks: the jaw, the lips and the cheeks follow. .16 s without a word and the mouth is at rest. Who has no sounds at hand calls act(w, "talk", 1) and he makes them up
void feel(Who w, anim::Feel f, f32 k = 1);                            // what his face shows until told otherwise; pain after a hit and death come by themselves
void look(Who w, V3 at, f32 weight = 1);                               // eyes first, then head, then shoulders; weight 0 = looks where he goes
void reach(Who w, i32 side /* 0 left, 1 right */, V3 at, V3 palm, f32 k, V3 along = {} /* where the fingers point; 0 = away from the shoulder */, anim::Grip grip = anim::Grip::Open);   // a hand to a place in the world: door handles, wheels, a wound. palm: where the palm looks. k 0 lets go
void reachHow(Who w, i32 side, V3 elbow /* world: where the elbow points; 0 = as usual */, const f32 (&bend)[5] /* more bend, thumb to little finger */);   // right after reach()
using Board = anim::Rig::Board; void aboard(Who w, const Board& b) /* own frame of feet: hips, back and feet are led; k 0 = no longer */; Pose palm(Who w, i32 side) /* world: the middle of the palm as drawn last, +Y the way it looks, -Z along the fingers */;
void hold(Who w, res::ModelId gun, bool pistol = false);              // both hands on it; 0 = empty hands. Uses the points "grip.r"/"grip", "grip.l"/"fore", "mag", "sight", "muzzle", "butt" of the model if they exist; barrel along -Z
void palm(Who w, i32 side, const anim::Held::Given& world, f32 k);   // the same with every finger laid: middle of the palm, where the fingers point, where the palm looks. Player's own hands without a gun (player/acts.cpp)
struct Grasp { V3 at, along, palm; anim::Grip grip = anim::Grip::Hold; Pose thing; };   // where the hand is before the eyes (metres, x right, y up, -z ahead), where its fingers point, where its palm looks; how the thing lies round the middle of the fist
void carry(Who w, res::ModelId m, const Grasp& g, bool up);         // a thing that does not fire, in the hand that does not fire (a left-handed man's right): it comes up from the pocket and goes back there; the gun stays in the other hand. Call it every step while something is there; m 0 = nothing
f32 busyHand(Who w);  // 0..1: how far such a thing is up in his hand
Pose carried(Who w);                                                 // where that thing is, in the world, as of the last picture or step
void hands(Who w, const anim::Held::Given& left, const anim::Held::Given& right);   // where both hands lie on the gun he holds, gun space, for a right-handed man; k 0 = the rig finds a place itself. Before gunAt()
void gunAt(Who w, const Pose& gun /* world */, res::ModelId m, f32 reload = 0);   // the gun is laid and drawn by somebody else (the player's): both hands go to its grips. May be called again right before view(); m 0 = let go
void kick(Who w, f32 k = 1); void reload(Who w, f32 t /* 0..1, 0 = not */); void flinch(Who w, V3 dir, f32 k = 1);
void fall(Who w, V3 push /* m/s */, V3 at = {}); void rise(Who w) /* gets up by himself in about 2 s */; bool fallen(Who w); bool still(Who w) /* lies and does not move any more */; void drag(Who w, i32 bone, V3 to, f32 k) /* pulls a fallen one by a bone */;
void dirt(Who w, f32 wet, f32 mud, f32 heat = 1 /* 1 = 33 C skin */); struct Stains { f32 mud = 0, blood = 0, wet = 0, cold = 0, cuts = 0 /* scratches of thorns and bark on bare skin */; }; void stain(Who w, const Stains& hands) /* 0..1, on his hands and cuffs */; void visible(Who w, bool on);
// Where things are now, in the world (as of the last step)
Pose feet(Who w); Pose bone(Who w, i32 bone); Pose eyes(Who w); Pose muzzle(Who w); Pose gun(Who w); f32 height(Who w); bool stepped(Who w, i32 side) /* that foot landed in this step */; const anim::Body* body(Who w);
u32 onCloth(Who w, V3 at, V3 dir, V3& restAt, V3& restDir) /* a place on him, world -> the pose his clothes were cut in; the bone it lies on, ~0 = nobody */; u32 drawnBy(Who w, draw::Obj* out, u32 most);   // blood sticks there (src/fx/wounds.cpp)
enum class Part : u8 { Head, Chest, Belly, ArmL, ArmR, LegL, LegR, None }; Part hit(Who w, V3 from, V3 dir, f32 max, f32& at);   // a bullet against capsules round the bones; at = metres
// The player's own body. first: the camera is in his head: no head, collar and back are drawn (their shadow stays); arms are bent for exactly the camera and gun pose of this picture
struct Outfit { std::string head = "beanie", top = "wool", legs = "canvas", feet = "pac", hands = "wool", vest = "belt", pack = "ruck"; std::string face = "wes"; }; void dress(Who w, const Outfit& o);
void build(Who w, f32 height, f32 muscle /* 0..1 */, f32 fat /* 0..1 */);
void view(Who w, bool first, const Pose& camera);                      // from player::show(): the last word before the picture; the arms are bent again for this very camera
draw::Obj handsObj(Who w);
void noArms(Who w, bool on);                                            // his arms are not drawn (the eye is at a telescope); their shadow stays
std::string sheet(Who w);                                              // one line per drawn piece: name of the model, 12 numbers per bone; for tools/look_hands.py
enum Bone : i32 { Pelvis, Spine, Spine1, Spine2, Neck, Head, ClavL, ArmL, ForeL, HandL, ClavR, ArmR, ForeR, HandR, ThighL, CalfL, FootL, ToeL, ThighR, CalfR, FootR, ToeR, Jaw, EyeL, EyeR, LidL, LidR, FingersL = 27, FingersR = 42, Bones = 57 };
}
