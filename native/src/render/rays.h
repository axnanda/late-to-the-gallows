// Ray tracing as an option (Options, "Ray tracing"). light.cpp calls these. What the machine can do is asked once at the start. How it works: docs/rays.md
#pragma once
#include "passes.h"
namespace rays {
void start();                                                          // asks the machine; makes the pipelines
bool on();                                                             // the switch is on and everything that is needed is there
bool hardware();                                                       // on, and the machine's own rays are used
struct In { gpu::Tex metres, normal, misc, motion; U2 full /* size of the targets */; };
void gather(gpu::Cmd& c, const View& v);                              // hardware: what stands round the eye goes into the world that rays meet. Before the others, once per picture
gpu::Tex sun(gpu::Cmd& c, const View& v, const In& in, gpu::Tex mask);   // hardware: the mask of the sun made sharper; {} = keep the old one
gpu::Tex around(gpu::Cmd& c, const View& v, const In& in);            // all light that does not come straight from sun and lamps: rgb nits exposed (mean over the half ball), a metres. Half size
gpu::Tex mirrors();                                                   // hardware: what smooth surfaces show, made by around(); {} = none
gpu::Tex shown();                                                     // the same of the last picture, for the debug view; {} when off
}
