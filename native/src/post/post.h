// The picture after the light: put together over time to full size, the eye (or the camera on the chest), the print. render/frame.cpp calls run(). Nobody has to call anything here: wounds, breath and aiming are read from player::me(). Whoever wants more sets look().
#pragma once
#include "../core/math.h"
namespace post {
struct Look {
    bool own = false;              // true: body fields below are set by the caller, not read from the player (tests, photo mode, death)
    f32 pale = 0, breathless = 0, dazed = 0, pain = 0, lids = 0 /* 1 = closed */, cold = 0;   // 0..1
    f32 shock = 0;                 // a blast's pressure, 0..1; fades by itself
    f32 water = 0;                 // eyes under water 0..1
    f32 drops = 0;                 // water on glasses or lens 0..1
    f32 mud = 0;                   // spots of mud on the lens of the body camera 0..1 (fx::splat)
    f32 focus = 0;                 // metres; > 0: near things in front of it get soft (aiming). 0: worked out from player::me().aiming
    f32 nearSoft = 1;              // 0 = never
    f32 aperture = 0;              // photo mode: f-number of a lens on a 24 mm high film; > 0: also what lies behind focus gets soft. 0 = the eye
    f32 stops = 0;                 // brighter or darker, for a photograph
    f32 night = 0, heat = 0;       // image of a night or heat sight, 0..1
    bool blackHot = false; f32 lines = 480;   // of the sensor
    f32 glass = 0;                 // the eye is at a telescope 0..1: dark round the scope circle, a cross in its middle (player/sights.cpp)
    i32 glassKind = 0;             // 0 glass, 1 small screen, 2 heat
    V2 eyeOff{};                   // how far the eye is off the middle: a shadow creeps in from the side (parts of the picture's height)
    V4 scope{};                    // xy middle of the round window (uv), z radius (parts of the picture's height; 0 = whole picture), w softness of its edge
};
Look& look();
struct Options { i32 view = 0 /* 0 eyes, 1 body camera */; f32 bright = 0 /* stops */, blur = 1, bend = 1, grain = 1, glare = 1, sharp = 1, shade = 1 /* local exposure */; V4 join{3, 1, 2.2f, 3.5f}, join2{.35f, 12, 1.6f, .8f}, join3{.8f, 2.2f, 0, 0}; f32 most = 9; /* how pictures are put together: shaders/post_cb.h */ }; Options& options();   // 0..1.5; the interface writes them
f32 exposure();                    // nits * this = picture; two or three pictures old. Also what the eye is used to: 0.18 / exposure() nits
f32 meanNits();                    // how bright it is where one looks
}
namespace gpu { struct Tex; }
namespace post { gpu::Tex picture();   // put together, output size, before the print, squashed: c / (1 + largest channel)
}
