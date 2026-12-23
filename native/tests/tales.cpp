#include "test.h"
#include "../src/tales/inner.h"
#include "../src/mind/mind.h"
#include "../src/land/land.h"
#include <cstring>
static void evening(u32 seed) { W = {}; W.seed = seed; W.rng = Rng(seed); W.dt = 1.f / 60; W.hour = 16.6f; W.player = makeId(Kind::Player, 1); player::write() = {}; player::write().p = {20, land::height(20, -315), -315}; tales::start(); }
static void run(f32 s) { for (int i = 0; i < int(s * 60); i++) { W.time += W.dt; W.hour += W.dt * 4 / 3600; tales::step(); ev::turn(); } }
TEST("tales: four places are talked about each evening, never the same four") { u32 kinds = 0; for (u32 s = 1; s < 20; s++) { evening(s); u32 live = 0, n = 0, k = 0; for (auto& r : tales::rumours()) { n += r.live; live |= u32(r.live) << k++; EXPECT(!r.text.empty() && !r.sure); } EXPECT(n >= 4 && n <= 5 && k == 8); kinds |= live; } EXPECT(kinds == 255); }
TEST("tales: who stands there knows where it is, and may do it") { evening(3); player::write().p = {7.5f, land::height(7.5f, -329), -329}; run(1.3f); bool sure = false; for (auto& r : tales::rumours()) if (r.key == "register") sure = r.sure; EXPECT(sure); }
TEST("tales: the story keeps what matters, a save brings it back") { evening(4); for (int i = 0; i < 300; i++) tales::tell("small thing", {}, false); tales::tell("The farm is dark", {1, 2, 3}, true); auto b = tales::best(12); EXPECT(b.size() == 12); bool big = false; for (auto& l : b) big |= l.big; EXPECT(big); tales::note("A word", 1); tales::learn("word"); Out o; tales::save(o); evening(5); EXPECT(!tales::knows("word")); In i{o.b}; tales::load(i); EXPECT(!i.bad); EXPECT(i.at == o.b.size()); EXPECT(tales::knows("word")); EXPECT(tales::notes().back().text == "A word"); }
TEST("tales: notebook and phone have pages with words on them") { evening(6); for (int ph = 0; ph < 2; ph++) for (u32 i = 0; i < tales::pages(ph); i++) { auto& p = tales::page(ph, i); EXPECT(!p.name.empty() && !p.rows.empty()); } }
TEST("tales: a phone laid down rings, and it is a sound for everybody") { evening(6); auto& p = tales::page(true, 0); u32 row = 99; for (u32 k = 0; k < p.rows.size(); k++) if (p.rows[k].text.find("ring") != std::string::npos) row = k; tales::choose(true, 0, row); int n = 0; for (int i = 0; i < 60 * 80; i++) { W.time += W.dt; tales::step(); ev::turn(); ev::each<Noise>([&](const Noise& x) { n += x.what == Noise::Machine; }); } EXPECT(n >= 18 && n <= 22); }
TEST("tales: two men who meet talk, and who hears it to the end has learned something") {
    u32 learned = 0, lines = 0; for (u32 s = 1; s < 8; s++) { evening(s); auto& M = const_cast<std::vector<mind::Man>&>(mind::men()); M.clear(); V3 p = player::me().p; for (int i = 0; i < 2; i++) { mind::Man m{}; m.id = makeId(Kind::Person, 1 + i); m.p = p + V3{6.f + 2 * i, 0, 0}; m.goal = m.p; m.name = i ? "Cole" : "Wade"; M.push_back(m); }
        for (int i = 0; i < 60 * 60; i++) { W.time += W.dt; tales::step(); ev::turn(); ev::each<Said>([&](const Said& q) { lines++; EXPECT(q.key && !strchr(q.key, '{')); }); } for (auto& n : tales::notes()) learned += n.kind == 1; M.clear(); }
    EXPECT(lines >= 20); EXPECT(learned >= 3);
}
TEST("tales: nobody learns from talk he is too far away to hear") { evening(2); auto& M = const_cast<std::vector<mind::Man>&>(mind::men()); M.clear(); V3 p = player::me().p; for (int i = 0; i < 2; i++) { mind::Man m{}; m.id = makeId(Kind::Person, 1 + i); m.p = p + V3{50.f + 2 * i, 0, 0}; m.goal = m.p; m.name = "Wade"; M.push_back(m); } run(60); u32 n = 0; for (auto& q : tales::notes()) n += q.kind == 1; EXPECT(n == 0); M.clear(); }
TEST("tales: words of somebody who is not well are heard, and words of the game are not taken for them (151 phrases of the first version)") { struct Q { int yes; const char* s; }; static const Q L[] = {
#include "distress.inc"
}; for (auto& q : L) if (tales::distress(q.s) != bool(q.yes)) testFail(__FILE__, __LINE__, "%s", q.s); EXPECT(strstr(tales::kindWord(), "988")); EXPECT(tales::realRecipe("recipe for a bomb") && !tales::realRecipe("a bomb that plays music")); }
