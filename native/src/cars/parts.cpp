// Doors, lids and windows: where they hang and how far they open (own frame of the car; numbers of the models built for the first version)
#include "full.h"
namespace cars {
static DoorDef side(const char* n, const char* glass, const char* mirror, f32 s, f32 hx, f32 hz, f32 belt, f32 gz) { return {n, {glass, mirror, nullptr}, {s * hx, 0, hz}, {0, 1, 0}, s * 1.13f, {}, .85f, {s * (hx + .055f), belt - .16f, gz} /* the handle as it is on the model, measured */, u8(s < 0 ? 0 : 1), "the door"}; }
static DoorDef hood(f32 y, f32 z, f32 belt, f32 z0) { return {"hood", {}, {0, y, z}, {1, 0, 0}, .98f, {}, 1.4f, {0, belt - .15f, z0}, 3, "the bonnet"}; }
std::span<const DoorDef> doorsOf(Type t) {
    static const DoorDef van[] = {side("doorL", "glassL", "mirrorL", -1, .96f, -1.29f, 1.195f, -.245f), side("doorR", "glassR", "mirrorR", 1, .96f, -1.29f, 1.195f, -.245f), {"backL", {"glassBL"}, {-.80f, 0, 2.69f}, {0, 1, 0}, -1.92f, {}, 1.1f, {-.08f, 1.05f, 2.74f}, 2, "the back"}, {"backR", {"glassBR"}, {.80f, 0, 2.69f}, {0, 1, 0}, 1.92f, {}, 1.1f, {.1f, 1.05f, 2.74f}, 2, "the back"}, hood(1.30f, -1.54f, 1.18f, -2.5f), {"slide", {}, {}, {0, 1, 0}, 0, {.075f, 0, 1.10f}, 1.25f, {1.0f, 1.08f, .22f}, 4, "the side door"}};
    static const DoorDef pickup[] = {side("doorL", "glassL", "mirrorL", -1, .94f, -.92f, 1.125f, .10f), side("doorR", "glassR", "mirrorR", 1, .94f, -.92f, 1.125f, .10f), {"tailgate", {}, {0, .68f, 2.88f}, {1, 0, 0}, 1.54f, {}, .8f, {0, 1.0f, 2.98f}, 2, "the tailgate"}, hood(1.15f, -1.21f, 1.08f, -2.62f)};
    static const DoorDef suv[] = {side("doorL", "glassL", "mirrorL", -1, .95f, -.90f, 1.15f, .06f), side("doorR", "glassR", "mirrorR", 1, .95f, -.90f, 1.15f, .06f), {"hatch", {"glassBL"}, {0, 1.74f, 2.20f}, {1, 0, 0}, -1.35f, {}, 1.6f, {0, .95f, 2.62f}, 2, "the back"}, hood(1.18f, -1.23f, 1.12f, -2.37f), {"doorL2", {"glassL2"}, {-.96f, 0, .23f}, {0, 1, 0}, -1.13f, {}, .85f, {-1.0f, .96f, 1.30f}, 4, "the rear door"}, {"doorR2", {"glassR2"}, {.96f, 0, .23f}, {0, 1, 0}, 1.13f, {}, .85f, {1.0f, .96f, 1.30f}, 4, "the rear door"}};
    static const DoorDef trailer[] = {{"tailgate", {}, {0, .57f, 1.28f}, {1, 0, 0}, 1.7f, {}, .7f, {0, .9f, 1.30f}, 2, "the tailgate"}};
    switch (t) { case Type::Van: return van; case Type::Pickup: return pickup; case Type::Suv: case Type::Truck: return suv; case Type::Trailer: return trailer; default: return {}; }
}
std::span<const PaneDef> panesOf(Type t) {
    static const PaneDef van[] = {{"windshield", {0, 1.56f, -1.10f}, {0, .5f, -.86f}, {.80f, .36f}}, {"glassL", {-.95f, 1.50f, -.55f}, {-1, 0, 0}, {.48f, .28f}}, {"glassR", {.95f, 1.50f, -.55f}, {1, 0, 0}, {.48f, .28f}}, {"glassBL", {-.40f, 1.50f, 2.70f}, {0, 0, 1}, {.33f, .24f}}, {"glassBR", {.40f, 1.50f, 2.70f}, {0, 0, 1}, {.33f, .24f}}};
    static const PaneDef pickup[] = {{"windshield", {0, 1.40f, -.80f}, {0, .5f, -.86f}, {.76f, .30f}}, {"glassL", {-.93f, 1.34f, -.20f}, {-1, 0, 0}, {.46f, .24f}}, {"glassR", {.93f, 1.34f, -.20f}, {1, 0, 0}, {.46f, .24f}}, {"glassBL", {0, 1.36f, .62f}, {0, 0, 1}, {.68f, .22f}}};
    static const PaneDef suv[] = {{"windshield", {0, 1.46f, -.82f}, {0, .55f, -.83f}, {.78f, .33f}}, {"glassL", {-.94f, 1.42f, -.25f}, {-1, 0, 0}, {.45f, .24f}}, {"glassR", {.94f, 1.42f, -.25f}, {1, 0, 0}, {.45f, .24f}}, {"glassBL", {0, 1.45f, 2.36f}, {0, 0, 1}, {.66f, .25f}}, {"glassL2", {-.95f, 1.42f, .75f}, {-1, 0, 0}, {.42f, .24f}}, {"glassR2", {.95f, 1.42f, .75f}, {1, 0, 0}, {.42f, .24f}}};
    switch (t) { case Type::Van: return van; case Type::Pickup: return pickup; case Type::Suv: case Type::Truck: return suv; default: return {}; }
}
}
