// How each kind of particle behaves and looks. One row per kind; the same 128 bytes lie on the chip (shaders/fx.hlsli, lookAt).
// Colours are the real share of light sent back (white smoke .8, dust of dry earth .35, oak leaf in October .12), glow is in nits.
#pragma once
#include "../core/math.h"
namespace fx {
enum LookFlag : u32 { Upright = 1, Hard = 2, Glow = 4, Flat = 8, Once = 16, Leafy = 32, Rest = 64, Shred = 128 /* long in its own direction and torn: gas, spouts */ };
enum Shape : u32 { Streak, Chip, Splinter, Shard, Leaf, Drop, Strip, Tongue, Star };
enum Book : u32 { Puff, Ball, Flames, Thrown };
struct Look { f32 drag, gravity, windShare, bounce /* below 0: falls through, 0: ends there */, size0, size1, grow, alpha, fadeIn, fadeOut; u32 book, flags; V3 color; f32 glow; f32 speed, speedVar, spread, life, lifeVar, spin, jitter, stretch /* s */, turb, turbScale, frames, thick; u32 shape; f32 cool, lift, sink; };
static_assert(sizeof(Look) == 128);
enum LookId : u32 { GunSmoke, GunGas, DustPuff, DustRing, DirtSmoke, Column, Screen, SteamPuff, BreathPuff, ExhaustPuff, FlashFire, Flame_, Ball_, BallSmoke, BloodMist, SplashMist, Spark, Ember, ChipWood, SplinterWood, Clod, Grit, ShardGlass, LeafDead, WaterDrop, BloodDrop, FeatherFall, PaperBit, TracerRound, NeedleBit, MetalBit, GasJet, GasCloud, PortGas, Wisp, HitDust, FlashTongue, FlashStar, Spout, Whiz, EarthJet, Arm, FireJet, Coal, Looks };
inline const Look looks[Looks] = {
    // drag grav wind bounce  size0 size1 grow alpha  fadeIn fadeOut book flags          colour              glow    speed var spread life var spin jitter stretch turb scale frames thick shape cool lift sink
    /* GunSmoke   */ {1.6f, 0, .8f, -1, .10f, 1.5f, .55f, .16f, .05f, .25f, Puff, Once, {.62f, .63f, .65f}, 0, 1.6f, .7f, .5f, 3.6f, .35f, .5f, .02f, 0, .55f, 1.3f, 1, .25f, 0, 0, .10f, 0},
    /* GunGas     */ {9, 0, .5f, -1, .06f, .75f, .4f, .30f, .02f, .15f, Puff, Once, {.60f, .60f, .60f}, 0, 9, .6f, .28f, .55f, .3f, 1, .01f, 0, .4f, 1.5f, .8f, .2f, 0, 0, .1f, 0},
    /* DustPuff   */ {2.6f, 0, .7f, -1, .12f, 1.3f, .45f, .34f, .02f, .15f, Puff, Once, {.34f, .29f, .22f}, 0, 2.4f, .8f, .55f, 2.4f, .4f, .6f, .05f, 0, .35f, .9f, 1, .3f, 0, 0, 0, .12f},
    /* DustRing   */ {1.9f, 0, .5f, -1, .5f, 4.6f, .45f, .42f, .01f, .2f, Puff, Flat | Once, {.36f, .31f, .24f}, 0, 11, .5f, .30f, 4.6f, .35f, .3f, .3f, 0, .5f, .4f, 1, .3f, 0, 0, .1f, .1f},
    /* DirtSmoke  */ {1.3f, 0, .7f, -1, .5f, 3.8f, .5f, .5f, .02f, .25f, Puff, Once, {.22f, .19f, .15f}, 0, 6, .7f, .6f, 5, .4f, .3f, .3f, 0, .6f, .4f, .9f, .3f, 0, 0, .25f, .1f},
    /* Column     */ {.9f, 0, 1, -1, .5f, 4.4f, .75f, .42f, .10f, .35f, Puff, Once, {.17f, .165f, .16f}, 0, .8f, .5f, .35f, 11, .25f, .22f, .15f, 0, .55f, .35f, .95f, .3f, 0, 0, 1.9f, 0},
    /* Screen     */ {1.2f, 0, .9f, -1, .5f, 5.2f, .5f, .62f, .04f, .45f, Puff, Once, {.78f, .78f, .77f}, 0, 2.2f, .6f, 1.1f, 15, .25f, .16f, .2f, 0, .45f, .3f, .8f, .35f, 0, 0, .12f, 0},
    /* Steam      */ {1.6f, 0, .9f, -1, .10f, 1.3f, .6f, .30f, .06f, .2f, Puff, Once, {.85f, .86f, .88f}, 0, 1.2f, .5f, .3f, 1.8f, .3f, .6f, .03f, 0, .5f, 1, 1, .3f, 0, 0, .9f, 0},
    /* Breath     */ {2.6f, 0, .8f, -1, .05f, .55f, .6f, .10f, .12f, .15f, Puff, Once, {.85f, .87f, .9f}, 0, 1.1f, .3f, .18f, 1.5f, .25f, .5f, .01f, 0, .25f, 1.6f, 1, .2f, 0, 0, .16f, 0},
    /* Exhaust    */ {2.2f, 0, .8f, -1, .08f, .9f, .6f, .10f, .08f, .15f, Puff, Once, {.55f, .56f, .6f}, 0, 1.4f, .4f, .25f, 1.6f, .35f, .5f, .02f, 0, .5f, 1.2f, 1, .25f, 0, 0, .25f, 0},
    /* FlashFire  */ {14, 0, 0, -1, .8f, 1.1f, .4f, 0, .001f, .3f, Ball, Once, {.5f, .45f, .4f}, 26000, 7, .5f, .22f, .032f, .3f, 0, .01f, 0, 0, 1, .22f, .1f, 0, 0, 0, 0},
    /* Flame      */ {6, 0, .05f, -1, 1, 1.06f, 1, .85f, .10f, .72f, Flames, Upright, {.050f, .045f, .040f}, 9000, 0, 0, .1f, 1.12f, .1f, 0, 1, 0, 0, 1, 31, .07f, 0, 0, 0, 0},
    /* Ball       */ {3.5f, 0, .5f, -1, .85f, 1.35f, .4f, .97f, .001f, .60f, Ball, Once, {.052f, .046f, .041f}, 34000, 2.2f, .8f, 1, 1.5f, .2f, .25f, .6f, 0, .4f, .5f, 1, .2f, 0, 1.1f, 1.6f, 0},
    /* BallSmoke  */ {1.1f, 0, .95f, -1, .9f, 5.2f, .5f, .62f, .04f, .25f, Puff, Once, {.062f, .056f, .050f}, 0, 3.6f, .8f, .8f, 11, .35f, .28f, .6f, 0, .8f, .35f, .9f, .3f, 0, 0, 1.3f, 0},
    /* BloodMist  */ {6, 0, .7f, -1, .05f, .42f, .45f, .30f, .02f, .1f, Puff, Once, {.20f, .012f, .010f}, 0, 2.6f, .7f, .5f, .38f, .3f, 1, .02f, 0, .3f, 2, 1, .2f, 0, 0, 0, .5f},
    /* SplashMist */ {3.5f, 0, .6f, -1, .1f, .8f, .5f, .22f, .02f, .15f, Puff, Once, {.8f, .82f, .85f}, 0, 2.4f, .6f, .6f, .7f, .3f, .6f, .05f, 0, .2f, 1, 1, .2f, 0, 0, 0, .8f},
    /* Spark      */ {1.1f, 9.8f, .1f, .42f, .0016f, .001f, 1, 1, 0, .6f, 0, Hard | Glow, {1, 1, 1}, 1.4e6f, 9, .85f, .75f, .55f, .6f, 0, .005f, .012f, .2f, 1, 1, 1, Streak, 1.5f, 0, 0},
    /* Ember      */ {2.5f, .6f, 1, .1f, .0035f, .0016f, 1, 1, .02f, .5f, 0, Hard | Glow, {1, .8f, .7f}, 1.6e5f, 1.2f, .7f, .6f, 2.6f, .6f, 0, .25f, .016f, 1.8f, .9f, 1, 1, Streak, 1.2f, 2.0f, 0},
    /* ChipWood   */ {1.4f, 9.8f, .25f, .22f, .014f, .014f, 1, 1, 0, .9f, 0, Hard | Rest, {.36f, .26f, .16f}, 0, 4.2f, .8f, .7f, 5, .4f, 22, .01f, 0, 0, 1, 1, .7f, Chip, 0, 0, 0},
    /* Splinter   */ {1.3f, 9.8f, .25f, .22f, .045f, .045f, 1, 1, 0, .9f, 0, Hard | Rest, {.45f, .33f, .20f}, 0, 4.6f, .8f, .6f, 6, .4f, 18, .01f, 0, 0, 1, 1, .16f, Splinter, 0, 0, 0},
    /* Clod       */ {.5f, 9.8f, .05f, .12f, .022f, .022f, 1, 1, 0, .9f, 0, Hard | Rest, {.075f, .055f, .038f}, 0, 4.4f, .8f, .5f, 4, .5f, 14, .02f, 0, 0, 1, 1, .85f, Chip, 0, 0, 0},
    /* Grit       */ {.8f, 9.8f, .1f, .25f, .010f, .010f, 1, 1, 0, .8f, 0, Hard, {.30f, .29f, .27f}, 0, 5, .85f, .7f, 1.4f, .5f, 20, .01f, .006f, 0, 1, 1, .8f, Streak, 0, 0, 0},
    /* Shard      */ {.6f, 9.8f, .02f, .22f, .02f, .02f, 1, .8f, 0, .9f, 0, Hard | Rest, {.65f, .72f, .72f}, 0, 2.6f, .8f, .7f, 5, .5f, 12, .05f, 0, 0, 1, 1, .9f, Shard, 0, 0, 0},
    /* LeafDead   */ {5.2f, 9.8f, .85f, 0, .085f, .085f, 1, 1, .01f, .93f, 0, Hard | Leafy | Rest, {.16f, .085f, .040f}, 0, 1.6f, .8f, .9f, 14, .35f, 3.4f, .1f, 0, .5f, .7f, 1, .95f, Leaf, 0, 0, 0},
    /* WaterDrop  */ {.5f, 9.8f, .1f, 0, .006f, .004f, 1, .55f, 0, .7f, 0, Hard, {.75f, .8f, .85f}, 0, 3.2f, .7f, .5f, .9f, .4f, 0, .02f, .010f, 0, 1, 1, 1, Streak, 0, 0, 0},
    /* BloodDrop  */ {.7f, 9.8f, .1f, 0, .007f, .005f, 1, .95f, 0, .8f, 0, Hard, {.12f, .006f, .005f}, 0, 3.4f, .8f, .45f, .9f, .4f, 0, .01f, .010f, 0, 1, 1, 1, Streak, 0, 0, 0},
    /* Feather    */ {7, 9.8f, .9f, 0, .05f, .05f, 1, 1, .01f, .9f, 0, Hard | Leafy | Rest, {.5f, .47f, .42f}, 0, 1.6f, .8f, .9f, 9, .4f, 3, .05f, 0, .5f, .9f, 1, .8f, Strip, 0, 0, 0},
    /* PaperBit   */ {6, 9.8f, .9f, 0, .04f, .04f, 1, 1, .01f, .9f, 0, Hard | Leafy | Rest, {.62f, .60f, .55f}, 0, 2.2f, .8f, .9f, 9, .4f, 5, .05f, 0, .5f, .9f, 1, .8f, Chip, 0, 0, 0},
    /* Tracer     */ {0, 0, 0, -1, .012f, .012f, 1, 1, 0, 1, 0, Hard | Glow, {1, 1, 1}, 2e7f, 1, 0, 0, 1, 0, 0, 0, .010f, 0, 1, 1, 1, Streak, 0, 0, 0},
    /* Needle     */ {4.5f, 9.8f, .8f, 0, .05f, .05f, 1, 1, .01f, .9f, 0, Hard | Leafy | Rest, {.12f, .10f, .045f}, 0, 1.4f, .8f, .9f, 9, .4f, 5, .05f, 0, .4f, .8f, 1, .06f, Splinter, 0, 0, 0},
    /* MetalBit   */ {.6f, 9.8f, .02f, .35f, .012f, .012f, 1, 1, 0, .9f, 0, Hard | Rest, {.42f, .42f, .43f}, 0, 5, .8f, .7f, 4, .5f, 26, .01f, 0, 0, 1, 1, .6f, Chip, 0, 0, 0},
    // what every shot leaves: the jet that is thrown out ahead, the cloud that stays and drifts, the breath out of the port, the thread that rises from a warm barrel; and the dust of a hit, made to be seen from fifty metres
    /* GasJet     */ {6.5f, 0, .7f, -1, .045f, .80f, .5f, .38f, .09f, .05f, Puff, Once | Shred, {.78f, .78f, .79f}, 0, 17, .85f, .15f, .50f, .4f, .8f, .004f, 2.6f, .8f, 1.7f, 1, .2f, 0, 0, .12f, 0},
    /* GasCloud   */ {2.4f, 0, 1, -1, .14f, 1.7f, .55f, .20f, .05f, .05f, Puff, Once | Shred, {.74f, .75f, .77f}, 0, 4.2f, .9f, .55f, 1.7f, .4f, .4f, .04f, 1.2f, .85f, 1.3f, 1, .25f, 0, 0, .14f, 0},
    /* PortGas    */ {5, 0, .6f, -1, .02f, .34f, .5f, .55f, .01f, .10f, Puff, Once | Shred, {.66f, .66f, .67f}, 0, 2.6f, .7f, .30f, .8f, .3f, .8f, .005f, 1.6f, .45f, 2, 1, .2f, 0, 0, .25f, 0},
    /* Wisp       */ {3, 0, .85f, -1, .012f, .15f, .7f, .55f, .04f, .10f, Puff, Once | Shred, {.68f, .69f, .71f}, 0, .12f, .6f, .5f, 1.5f, .3f, .4f, .002f, 2.2f, .30f, 3.2f, 1, .25f, 0, 0, .45f, 0},
    /* HitDust    */ {2.4f, 0, .85f, -1, .26f, 2.0f, .42f, .66f, .01f, .08f, Puff, Once | Shred, {.36f, .31f, .24f}, 0, 3.4f, .7f, .45f, 1.9f, .35f, .4f, .05f, 1, .45f, .8f, 1, .3f, 0, 0, .05f, .08f},
    // the flash: shapes worked out by fx_hard.ps. A tongue begins where it is born and is as long as its speed (m); a star faces the eye. Then the spout of dirt or water, and the air behind a round that passes
    /* FlashTongue*/ {0, 0, 0, -1, 1, 1, 1, 1, 0, 1, 0, Hard | Glow, {1, 1, 1}, 2.4e5f, 1, 0, 0, .033f, 0, 0, 0, 1, 0, 1, 1, 1, Tongue, 0, 0, 0},
    /* FlashStar  */ {0, 0, 0, -1, 1, 1, 1, 1, 0, 1, 0, Hard | Glow, {1, 1, 1}, 2.4e5f, 0, 0, 0, .033f, 0, 0, 0, 1, 0, 1, 1, 1, Star, 0, 0, 0},
    /* Spout      */ {3.2f, 4.5f, .4f, -1, .17f, 1.05f, .5f, .95f, .004f, .25f, Puff, Once | Shred, {.115f, .088f, .062f}, 0, 6.4f, .9f, .17f, 1.0f, .35f, .4f, .02f, 1.8f, .3f, 1.3f, 1, .25f, 0, 0, 0, 0},
    /* Whiz       */ {0, 0, 0, -1, .007f, .007f, 1, .30f, 0, .5f, 0, Hard, {.8f, .82f, .85f}, 0, 1, 0, 0, .045f, 0, 0, 0, .010f, 0, 1, 1, 1, Streak, 0, 0, 0},
    // a charge in the ground: the spikes of earth (their own book), arms of dust that shoot out of it one lump behind the other; burning drops of a jet; what still glows where it burned
    /* EarthJet   */ {8, 0, .15f, -1, 1, 1.05f, 1, 1, .001f, .66f, Thrown, Upright | Once, {.075f, .057f, .040f}, 0, 0, 0, .1f, 1.7f, .12f, 0, .3f, 0, 0, 1, 1, .12f, 0, 0, 0, 0},
    /* Arm        */ {4.6f, 1.5f, .6f, -1, .16f, 1.25f, .5f, .75f, .01f, .2f, Puff, Once | Shred, {.15f, .125f, .10f}, 0, 24, .97f, .05f, 1.9f, .35f, .6f, .02f, 1.6f, .35f, .7f, 1, .25f, 0, 0, 0, .1f},
    /* FireJet    */ {1.5f, 2.2f, .4f, -1, .14f, 1.2f, .7f, .55f, .02f, .5f, Ball, Once, {.05f, .045f, .04f}, 16000, 14, .25f, .07f, .72f, .25f, .8f, .02f, 0, .6f, .8f, .55f, .2f, 0, .4f, .8f, 0},
    /* Coal       */ {.8f, 9.8f, 0, 0, .020f, .014f, 1, 1, .01f, .35f, 0, Hard | Glow | Rest, {1, .75f, .6f}, 2600, .7f, .8f, .8f, 8, .5f, 5, .1f, 0, 0, 1, 1, .7f, Chip, 1.3f, 0, 0},
};
}
