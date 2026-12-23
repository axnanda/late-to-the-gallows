#include "test.h"
#include "../src/render/json.h"
#include "../src/render/res.h"
TEST("scene: json of model heads") {
    auto j = json::read(R"([{"name":"a b","rest":[1,-2.5,3e1,0,0,0,1],"lods":[[0,2],[2,1]],"on":true,"none":null},{"name":"c"}])"); EXPECT(j.size() == 2); EXPECT(j[(size_t)0]["name"].str() == "a b"); NEAR(j[(size_t)0]["rest"][1].num(), -2.5, 1e-6); NEAR(j[(size_t)0]["rest"][2].num(), 30, 1e-6); EXPECT(j[(size_t)0]["lods"][1][(size_t)0].uns() == 2); EXPECT(j[(size_t)0]["on"].num() == 1); EXPECT(!j[(size_t)0]["none"]); EXPECT(!j[(size_t)1]["rest"]);
    for (const char* bad : {"[{", "{\"a\":", "[1,2", "x", "", "{1:2}", "[[[[", "\"open"}) (void)json::read(bad);   // must only come back
}
TEST("scene: a point is packed and read back") {
    auto un = [](u32 e) { f32 x = i16(e & 0xffff) / 32767.f, y = i16(e >> 16) / 32767.f, z = 1 - std::abs(x) - std::abs(y), t = clampf(-z); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t; return norm(V3{x, y, z}); };
    for (V3 n : {V3{0, 1, 0}, V3{0, 0, -1}, V3{.6f, -.64f, -.48f}, V3{-1, 0, 0}}) { auto v = res::vtx({1, 2, 3}, n, {.5f, -2}); V3 b = un(v.nrm); NEAR(dot(b, norm(n)), 1, 1e-4); NEAR(fromHalf(u16(v.uv)), .5, 1e-4); NEAR(fromHalf(u16(v.uv >> 16)), -2, 1e-3); EXPECT(v.col == ~0u); }
}
