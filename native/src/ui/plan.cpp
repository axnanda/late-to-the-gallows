// The plan of the halls: below the ground the paper map is of no use, so the hand draws a floor at a time. Rooms he has stood in are inked; once he has seen the table in the map room the rest is there too, in thin pencil.
#include "kit.h"
#include "../deep/deep.h"
#include "../deep/perils.h"
#include "../farm/farm.h"
#include "../player/player.h"
#include <iterator>
namespace ui {
namespace {
constexpr f32 FLOOR[4] = {0, 291.5f, 284.5f, 272.5f}; constexpr const char* TITLE[4] = {"", "1  The shelter", "2  The works", "3  The quarry"}; i32 shown = 0 /* 0 = the one he is on */;
constexpr struct { const char *room, *name; } NAME[] = {{"deep.pit", "Silo"}, {"deep.lock", "Lock"}, {"deep.dorm1", "Bunks A"}, {"deep.dorm2", "Bunks B"}, {"deep.canteen", "Canteen"}, {"deep.kitchen", "Kitchen"}, {"deep.maproom", "Map room"}, {"deep.archive", "Records"}, {"deep.generator", "Old diesel"}, {"deep.sickbay", "Sick room"}, {"deep.washroom", "Wash room"}, {"deep.radio", "Radio"}, {"deep.office", "Office"}, {"deep.cistern", "Cistern"}, {"deep.cellarfoot", "Farmhouse"}, {"deep.coldpit", "Cold house"}, {"deep.stairs", "Stairs"}, {"deep.liftshaft", "Lift"},
    {"deep.coldplant", "Cold plant"}, {"deep.assembly", "Assembly"}, {"deep.nursery", "Nursery"}, {"deep.pumps", "Pumps"}, {"deep.gallery", "Gallery"}, {"deep.icehead", "Ice shaft"}, {"deep.crawl", "The fall"}, {"deep.turbine", "Turbines"}, {"deep.hall", "Quarry"}, {"deep.icetunnel", "Ice, down"}, {"deep.icecave", "Ice cave"}, {"deep.vault", "Vault"}, {"deep.wayout", "To the brook"}, {"deep.wellroom", "Way out"}};
u32 floorOf(f32 y) { return y > 289.6f ? 1 : y > 282.5f ? 2 : 3; }
bool onFloor(const deep::Void& v, u32 f) { f32 F = FLOOR[f], lo = std::min(v.y0, v.y1), hi = std::max(v.y0, v.y1) + v.h; return lo <= F + (f == 3 ? 8.2f : .7f) && hi > F + 1 && (v.walk || !v.name.empty()); }
}
bool planWanted() { return deep::any() && deep::under(player::me().p); }
void planTurn(i32 by) { if (!by) { shown = 0; return; } i32 f = shown ? shown : (i32)floorOf(player::me().p.y); f += by; if (f < 1 || f > 3) { sound("ui.no"); return; } shown = f; sound("ui.page"); }
void drawPlan(Rect r, bool small) {
    const auto& P = player::me(); u32 here = floorOf(P.p.y), f = small || !shown ? here : (u32)shown; constexpr f32 X0 = -166, X1 = -60, Z0 = 340, Z1 = 510; bool table = deep::been("deep.maproom");
    f32 k = small ? r.w / 62 : std::min(r.w / (X1 - X0 + 6), (r.h - 40) / ((f == 3 ? Z1 : 422) - (f == 3 ? 376.f : Z0) + 6)); V2 c = small ? V2{P.p.x, P.p.z} : V2{(X0 + X1) / 2, f == 3 ? (376 + Z1) / 2 : (Z0 + 422) / 2}; auto on = [&](f32 x, f32 z) { return V2{r.x + r.w * .5f + (x - c.x) * k, r.y + r.h * .5f + 14 + (z - c.y) * k}; };
    clip(r); rect(r, {.58f, .57f, .49f, 1}); for (f32 g = 0; g < r.w; g += 10 * k) rect({r.x + g, r.y, 1, r.h}, {.2f, .3f, .32f, .13f}); for (f32 g = 0; g < r.h; g += 10 * k) rect({r.x, r.y + g, r.w, 1}, {.2f, .3f, .32f, .13f});
    constexpr V4 ink{.10f, .13f, .17f, .92f}, thin{.10f, .13f, .17f, .30f}, room{.80f, .77f, .67f, 1}, water{.25f, .38f, .44f, .9f}, red{.62f, .16f, .09f, .95f}; auto& V = deep::voids(); auto box = [&](const deep::Void& v, f32 e) { V2 a = on(v.x - v.hx, v.z - v.hz), b = on(v.x + v.hx, v.z + v.hz); return Rect{a.x - e, a.y - e, b.x - a.x + 2 * e, b.y - a.y + 2 * e}; };
    // walls first as one dark shape, then the air in them: that way doors open the wall by themselves
    for (auto& v : V) if (onFloor(v, f) && !v.name.empty() && deep::been(v.name)) rect(box(v, std::max(2.f, .3f * k)), ink);
    for (auto& v : V) if (onFloor(v, f) && !v.name.empty() && !deep::been(v.name) && table) { Rect b = box(v, 0); dashed({b.x, b.y}, {b.x + b.w, b.y}, 1.6f, thin, 7, 5); dashed({b.x + b.w, b.y}, {b.x + b.w, b.y + b.h}, 1.6f, thin, 7, 5); dashed({b.x, b.y + b.h}, {b.x + b.w, b.y + b.h}, 1.6f, thin, 7, 5); dashed({b.x, b.y}, {b.x, b.y + b.h}, 1.6f, thin, 7, 5); }
    auto seenBy = [&](const deep::Void& g) { for (auto& v : V) if (!v.name.empty() && deep::been(v.name) && std::abs(g.x - v.x) < g.hx + v.hx + .1f && std::abs(g.z - v.z) < g.hz + v.hz + .1f && onFloor(v, f)) return true; return false; };
    for (auto& v : V) if (onFloor(v, f) && (v.name.empty() ? seenBy(v) : deep::been(v.name))) { bool hall = v.name == "deep.hall"; rect(box(v, v.name.empty() ? 1.f : 0.f), hall ? water : v.name.find("ice") != v.name.npos ? V4{.70f, .78f, .79f, 1} : room); }
    if (f == 3 && deep::been("deep.hall")) if (auto* q = deep::pool()) for (auto& p : deep::patches()) if (p.layer == 3 && std::abs(p.x - q->x) < q->hx + 1 && std::abs(p.z - q->z) < q->hz + 1) { V2 a = on(p.x - p.hx, p.z - p.hz), b = on(p.x + p.hx, p.z + p.hz); rect({a.x, a.y, b.x - a.x, b.y - a.y}, room); }
    f32 size = small ? 17.f : 25.f; for (auto& v : V) { if (v.name.empty() || !onFloor(v, f)) continue; bool been = deep::been(v.name); if (!been && !table) continue; for (auto& n : NAME) if (v.name == n.room) { V2 q = on(v.x, v.z); text({q.x, q.y - size * .6f}, n.name, size, v.name == "deep.hall" ? V4{.86f, .86f, .80f, .9f} : been ? ink : thin, Font::Hand, Align::Mid); } }
    static constexpr struct { const char* spot; const char* room; farm::Feed feed; } SW[] = {{"deep.breaker.a", "deep.generator", farm::Feed::DeepA}, {"deep.breaker.b", "deep.pumps", farm::Feed::DeepB}, {"deep.breaker.c", "deep.turbine", farm::Feed::DeepC}, {"deep.breaker.d", "deep.icehead", farm::Feed::DeepD}};
    for (auto& s : SW) if (deep::been(s.room)) if (auto* p = farm::spot(s.spot); p && floorOf(p->at.y) == f) { V2 q = on(p->at.x, p->at.z); rect({q.x - 6, q.y - 6, 12, 12}, farm::power(s.feed) ? red : V4{.2f, .2f, .2f, .8f}); }   // the breakers: red = the section has current
    for (const char* w : {"deep.wet.a", "deep.wet.b"}) if (auto* p = farm::spot(w); p && floorOf(p->at.y) == f && deep::live(p->at) && dist(p->at, P.p) < 30) { V2 q = on(p->at.x, p->at.z); f32 s = small ? 8.f : 12.f; line({q.x + s * .4f, q.y - s}, {q.x - s * .3f, q.y + s * .1f}, 2.6f, red); line({q.x - s * .3f, q.y + s * .1f}, {q.x + s * .3f, q.y - s * .1f}, 2.6f, red); line({q.x + s * .3f, q.y - s * .1f}, {q.x - s * .4f, q.y + s}, 2.6f, red); }
    if (f == here) { V2 q = on(P.p.x, P.p.z), d{-std::sin(P.yaw), -std::cos(P.yaw)}; for (int i = 0; i < 3; i++) arc(q, 12, i * TAU / 3 - .05f, (i + 1) * TAU / 3 + .06f, 2.8f, red); line({q.x + d.x * 15, q.y + d.y * 15}, {q.x + d.x * 29, q.y + d.y * 29}, 3.2f, red); }
    if (!small) { text({r.x + 26, r.y + 18}, TITLE[f], 40, ink, Font::Hand); char t[64]; snprintf(t, sizeof t, "%u of %u rooms walked", deep::found(), deep::rooms()); text({r.x + r.w - 26, r.y + 24}, t, 26, ink, Font::Hand, Align::Right); if (deep::toCarry()) { snprintf(t, sizeof t, "%u of %u things found", deep::carried(), deep::toCarry()); text({r.x + r.w - 26, r.y + 54}, t, 26, ink, Font::Hand, Align::Right); } }
    noClip(); fade({r.x, r.y, r.w, 26}, {0, 0, 0, .20f}, {0, 0, 0, 0}, true); frame(r, {0, 0, 0, .35f}, 1.5f);
}
}
