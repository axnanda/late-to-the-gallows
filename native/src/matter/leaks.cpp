// What stands in drums, tanks, cans and jugs runs out of every hole below its surface, as fast as what stands above the hole presses it out, and stops when the surface has sunk to the hole.
// At most 32 vessels and 96 holes; a vessel nobody has shot is not known here and costs nothing.
#include "../deep/deep.h"
#include "frame.h"
#include "../farm/farm.h"
#include "../fx/fx.h"
#include "../land/land.h"
#include "../player/player.h"
namespace matter {
namespace {
struct Vessel { Id thing; i32 farm = -1; f32 litres = 0, full = 1; Liquid what = Liquid::None; V3 half; Pose mid /* middle of the box in the frame of its body */; f32 due = 0, spent = 0; V3 lands; u32 seen = 0; bool on = false; }; struct Hole { u8 of = 0; bool on = false; V3 at, out; f32 r = 0; };
Vessel vessels[32]; Hole holes[96]; u32 nextHole, tick;
f32 dice(u32 x) { return f32(hash32(x) & 1023) / 1023.f; }
bool frameOf(const Vessel& v, Pose& p) { if (v.farm >= 0) { auto& s = farm::structures()[(size_t)v.farm]; if (s.gone * 2 > s.parts) return false; p = (s.body && phys::alive(s.body) ? phys::pose(s.body) : s.at) * v.mid; return true; } auto* t = find(v.thing); if (!t || t->fuel <= 0) return false; p = t->body && phys::alive(t->body) ? phys::pose(t->body) : t->at; return true; }
Vessel* vesselOf(Id on, V3 at) {
    if (auto* t = kindOf(on) == Kind::Thing ? find(on) : nullptr) { if (!(t->able & Holds) || t->fuel <= 0) return nullptr; for (auto& v : vessels) if (v.on && v.thing == on) return &v; for (auto& v : vessels) if (!v.on) { v = {}; v.on = true; v.thing = on; v.litres = t->fuel; v.full = std::max(t->fuel, kinds()[t->row].litres); v.what = t->liquid; v.half = t->size * .5f; return &v; } return nullptr; }
    if (kindOf(on) != Kind::Structure || !withFarm) return nullptr; u32 part = farm::partAt(at, .12f); if (part == NONE) return nullptr; u32 s = farm::parts()[part].structure; auto& S = farm::structures()[s]; bool fuel = S.name.find("fueltank") != std::string::npos, sap = S.name.find("sap_tank") != std::string::npos || S.name.find("trough") != std::string::npos || S.name.find("water") != std::string::npos, drum = S.name.find("drum") != std::string::npos && S.name.find("cable") == std::string::npos; if (!fuel && !sap && !drum) return nullptr;
    for (auto& v : vessels) if (v.on && v.farm == (i32)s) return &v; for (auto& v : vessels) if (!v.on) { Pose f = S.body && phys::alive(S.body) ? phys::pose(S.body) : S.at, in = inverse(f); Box b; for (u32 i = S.firstPart; i < S.firstPart + S.parts; i++) { auto& p = farm::parts()[i]; if (p.mat != Mat::Sheet && p.mat != Mat::Metal && p.mat != Mat::Plastic) continue; Pose l = inverse(S.at) * Pose{p.at, p.q}; for (int c = 0; c < 8; c++) b.add(l * V3{c & 1 ? p.half.x : -p.half.x, c & 2 ? p.half.y : -p.half.y, c & 4 ? p.half.z : -p.half.z}); } (void)in; v = {}; v.on = true; v.farm = (i32)s; v.half = b.half(); v.mid = {b.mid(), {}}; v.full = std::min(2000.f, v.half.x * v.half.y * v.half.z * 8 * 700); f32 k = dice(s * 7 + W.seed); v.litres = v.full * (drum ? (k < .35f ? 0 : .25f + .6f * k) : .55f + .35f * k); v.what = fuel ? Liquid::Fuel : drum ? (k > .7f ? Liquid::Oil : Liquid::Water) : Liquid::Water; return &v; } return nullptr;
}
}
void leaksStart() { for (auto& v : vessels) v = {}; for (auto& h : holes) h = {}; nextHole = tick = 0; }
bool leakAt(Id on, V3 at, V3 normal, f32 r) { auto* v = vesselOf(on, at); Pose p; if (!v || !frameOf(*v, p)) return false; Pose in = inverse(p); auto& h = holes[nextHole++ % std::size(holes)]; h = {u8(v - vessels), true, in * at, rot(in.q, norm(normal, {1, 0, 0})), clampf(r, .002f, .03f)}; return true; }
f32 leakFlow(f32 r, f32 head) { return head <= 0 ? 0 : 2 * 620 * PI * r * r * std::sqrt(19.6f * head); }   // litres a second; twice of what it is outside, an evening is short
f32 leakLitres(Id on, V3 at) { auto* v = vesselOf(on, at); return v ? v->litres : 0; }
void leaksStep() {
    tick++; V3 eye = player::me().p; bool any = false; for (auto& h : holes) any |= h.on; if (!any) return;
    for (u32 k = 0; k < std::size(holes); k++) { auto& h = holes[k]; if (!h.on) continue; auto& v = vessels[h.of]; Pose p; if (!v.on || !frameOf(v, p)) { h.on = false; continue; } if (v.farm < 0) if (auto* t = find(v.thing)) v.litres = t->fuel, v.what = t->liquid;
        f32 up = 0; for (int a = 0; a < 3; a++) { V3 e{}; e[a] = v.half[a]; up += std::fabs(rot(p.q, e).y); } V3 at = p * h.at, out = rot(p.q, h.out); f32 level = p.p.y - up + 2 * up * clampf(v.litres / v.full), head = level - at.y; if (head < .004f || v.litres <= .01f) continue;
        f32 l = std::min(v.litres, leakFlow(h.r, head) * W.dt); v.litres -= l; if (v.farm < 0) if (auto* t = find(v.thing)) { t->fuel = v.litres; if (t->fuel <= .01f) { t->fuel = 0; t->liquid = Liquid::None; } } f32 speed = .97f * std::sqrt(19.6f * head); V3 way = out * speed; if ((tick + k) % 2 == 0 && dist2(at, eye) < 60 * 60) fx::jet(at + out * .004f, way, v.what != Liquid::Water, h.r);
        f32 g = deep::ground(at.x, at.z, at.y), t = (way.y + std::sqrt(way.y * way.y + 19.6f * std::max(.02f, at.y - g))) / 9.8f; v.lands = at + flat(way) * t; v.spent += l; if ((v.due += W.dt) > 1) { v.due = 0; if (v.what != Liquid::None) spill(v.lands, v.what, v.spent); v.spent = 0; } }
}
}
