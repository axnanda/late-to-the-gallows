#include "test.h"
#include "../src/photo/photo.h"
TEST("photo: without an evening there is nothing to photograph, and the game keeps its input") { Input in; in.pad.on = true; in.pad.buttons = PadL3 | PadR3; bool ate = false; for (int i = 0; i < 90; i++) ate |= photo::step(in, 1 / 60.); EXPECT(!ate && !photo::on()); }
