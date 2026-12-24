// The men in the halls underneath (under.cpp), for men.cpp.
#pragma once
#include "crew.h"
namespace mind {
constexpr u32 UNDER = 3, UNDER_ROLE = 90;                               // Brain.role from here on: one of them
inline bool isUnder(const Brain& b) { return b.role >= UNDER_ROLE && b.role < UNDER_ROLE + UNDER; }
struct Sensed { f32 see = 0, ear = 0, dt = 0; V3 earAt; bool looked = false; };   // what his senses had in this step
u32 underCount(); bool underStart(u32 k, V3& at) /* where he begins; false: there are no such rooms */; void underStep(Man& m, Brain& b, const Sensed& o);
}
