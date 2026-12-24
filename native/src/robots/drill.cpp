// For pictures and for trying things: --drill=line (one of each fighting kind stands in a row before him and does nothing) or --drill=hand|dog|sentry|pod|hornet[,METRES[,HOW MANY]] (they come for him at once, weapons free). Never in a game without that option.
#include "unit.h"
#include "../land/land.h"
#include "../player/player.h"
#include <cstdio>
namespace robots {
static void bring(u32 i, V3 p, f32 yaw) { Machine& m = ms[i]; Unit& u = us[i]; leaveBay(i); m.p = onGround(p); if (flies(m.type)) m.p.y += m.type == Type::Hornet ? 4.f : 3.f; m.yaw = yaw; m.q = axisAngle({0, 1, 0}, yaw); m.v = {}; u.mv.p = m.p; u.mv.yaw = yaw; u.g.ready = false; u.onLoop = false; u.goal = u.to = u.lastP = m.p; m.battery = 1; u.floorY = m.p.y - land::height(m.p.x, m.p.z); }
void drill() {
    static std::string o; static u32 n; static i32 ids[8]; static bool asked; if (!asked) { asked = true; o = plat::option("drill"); } if (o.empty() || W.inVan) return; n++; const auto& me = player::me(); f32 far_ = 24; u32 many = 1; auto c = o.find(','); if (c != o.npos) sscanf(o.c_str() + c + 1, "%f,%u", &far_, &many); std::string k = o.substr(0, c); static const Kit K[] = {Carbine, Smoker, Heavy, Pod, Charge}; static const char* name[] = {"hand", "dog", "sentry", "pod", "hornet"};
    if (n == 1) { for (i32& x : ids) x = -1; for (u32 q = 0, at_ = 0; q < 5 && at_ < 8; q++) { if (k != "line" && k != name[q]) continue; u32 got = 0; for (u32 i = 0; i < ms.size() && got < (k == "line" ? 1 : many) && at_ < 8; i++) if (ms[i].kit == K[q]) { got++; V3 p = me.p + fwd(me.yaw) * (k == "line" ? 7.f : far_) + right(me.yaw) * (k == "line" ? (f32(q) - 2) * 2.2f : (f32(got) - f32(many) * .5f - .5f) * 6.f); bring(i, p, k == "line" ? me.yaw + PI : yawTo(p, me.p)); ids[at_++] = (i32)i; LOG("drill: machine %u is a %s", i, specOf(ms[i].type).name); } } }
    if (k == "line") { for (i32 x : ids) if (x >= 0) { Machine& m = ms[(u32)x]; m.drive = Drive::Warden; m.does = Does::Guard; m.sure = 0; Unit& u = us[(u32)x]; u.ordered = true; u.what = 3; u.t = 0; u.stay = 99; u.goal = u.to = u.lastP; u.seenAge = 99; if (m.type == Type::Hornet) { m.does = Does::Go; u.stage = 3; u.air = 5; u.pt = 1; u.speed = 0; } } return; }
    W.alarm = std::max(W.alarm, Alarm::Hunt); F.free = true; F.hot = 100; F.last = me.p; F.lastAt = W.time; if (n == 2) for (i32 x : ids) if (x >= 0) { if (k == "hornet") { ms[(u32)x].does = Does::Rack; launch((u32)x, me.p); us[(u32)x].stage = 3; us[(u32)x].pt = 0; F.hornetT = 1e9f; } else order(ms[(u32)x].id, me.p, 6); }
}
}
