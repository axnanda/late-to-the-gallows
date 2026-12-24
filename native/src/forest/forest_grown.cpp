// Shapes that grow here, by number, while the wood is loaded: tufts of dead grass and goldenrod, turf, sedge, heaps of leaves, seedlings, branches on the ground. Not a byte in the packs: the pictures are those of data/forest and assets/tex/forest-ground3.
// A tuft is three to five cards that lean out of one foot, each bent and cut to its picture, so none is ever seen from its edge alone; a heap is a low dome with a cut out edge, so the floor has height; stems, blades and branches are cut from triangles.
#include "grower.h"
#include "../core/log.h"
namespace forest {
void grown(std::vector<Kind>& kinds, std::vector<u8>& vs, std::vector<u32>& ix) {
    Grower g{kinds, {}, ix, {}, {}}; g.v.resize(vs.size() / 20); memcpy(g.v.data(), vs.data(), g.v.size() * 20); size_t had = g.v.size(), corners = ix.size();
    auto G = [](f32 x0, f32 y0, f32 x1, f32 y1, f32 w) { return Cut{x0 / 2048, y0 / 2048, x1 / 2048, y1 / 2048, w, w * (y1 - y0) / (x1 - x0)}; }; auto L = [](u32 x, u32 y) { return Cut{(f32(x) * 512 + 6) / 2048, (f32(y) * 512 + 6) / 4096, (f32(x) * 512 + 506) / 2048, (f32(y) * 512 + 506) / 4096, 1, 1}; };
    const Cut hayA = G(4, 1122, 508, 1534, .62f), hayB = G(516, 1066, 1020, 1534, .70f), turf = G(1028, 1358, 1532, 1534, .60f), rod = G(1540, 1096, 2044, 1534, .80f), oldA = G(1345, 0, 1559, 227, .34f), oldB = G(848, 775, 1045, 979, .32f), oldC = G(224, 781, 428, 993, .33f), oldD = G(1094, 997, 1350, 1275, .42f), needles = G(1024, 1792, 1280, 2048, .36f), moss = G(1284, 1791, 1539, 2047, .30f);
    const Cut maple = L(0, 4), yellow = L(1, 4), beech = L(1, 5), beechB = L(2, 5), hobble = L(0, 7), striped = L(1, 7), bare = L(2, 6), oak = L(0, 5);
    auto add = [&](Grown what, f32 H, f32 R, auto&& near_, auto&& far_) { u32 i = FIRST_GROWN + what; if (kinds.size() <= i) kinds.resize(i + 1); Kind k{}; k.H = H; k.R = R; k.r = .01f; k.low = 5; g.begin(900 + what * 17); near_(); g.end(k, 0); g.begin(900 + what * 17); far_(); g.end(k, 1); kinds[i] = k; };
    add(HayTall, .7f, .5f, [&] { g.tuft({&hayA, &hayB, &hayA}, 5, .10f, 1, 3, 11); }, [&] { g.tuft({&hayA, &hayB}, 3, .08f, 1.08f, 2, 11); });
    add(HayLow, .5f, .5f, [&] { g.tuft({&hayB, &hayA, &turf}, 5, .14f, .74f, 3, 11); }, [&] { g.tuft({&hayB, &hayA}, 3, .10f, .80f, 1, 11); });
    add(Turf, .25f, .4f, [&] { g.tuft({&turf}, 6, .20f, 1, 2, 11); }, [&] { g.tuft({&turf}, 4, .18f, 1.1f, 1, 11); });
    add(Goldenrod, .8f, .5f, [&] { g.tuft({&rod}, 4, .12f, 1, 3, 11); }, [&] { g.tuft({&rod}, 3, .10f, 1.05f, 1, 11); });
    add(Sedge, .3f, .35f, [&] { g.blades(46, .36f, .07f, .0020f, 4, 2.3f); }, [&] { g.blades(18, .36f, .08f, .0042f, 2, 2.0f); });
    add(HeapA, .05f, .2f, [&] { g.heap(oldA, .045f, 12, 3, 12); }, [&] { g.heap(oldA, .035f, 7, 1, 12); });
    add(HeapB, .05f, .2f, [&] { g.heap(oldC, .055f, 12, 3, 12); }, [&] { g.heap(oldB, .040f, 7, 1, 12); });
    add(HeapC, .05f, .25f, [&] { g.heap(oldD, .040f, 12, 3, 12); }, [&] { g.heap(oldD, .030f, 7, 1, 12); });
    add(NeedleHeap, .03f, .2f, [&] { g.heap(needles, .022f, 10, 2, 12); }, [&] { g.heap(needles, .015f, 6, 1, 12); });
    add(MossHeap, .06f, .2f, [&] { g.heap(moss, .065f, 12, 3, 13); }, [&] { g.heap(moss, .050f, 7, 1, 13); });
    add(BeechSprout, .8f, .5f, [&] { g.seedling(.78f, 9, .34f, {&beech, &beechB, &beech}, 5, true); }, [&] { g.seedling(.78f, 6, .38f, {&beech, &beechB}, 3, true); });
    add(MapleSprout, .6f, .4f, [&] { g.seedling(.55f, 6, .32f, {&striped, &yellow, &maple}, 5, true); }, [&] { g.seedling(.55f, 4, .36f, {&striped, &maple}, 3, true); });
    add(OakSprout, .5f, .4f, [&] { g.seedling(.48f, 6, .34f, {&oak, &bare, &oak}, 5, true); }, [&] { g.seedling(.48f, 4, .38f, {&oak}, 3, true); });
    add(Hobble, .7f, .5f, [&] { g.seedling(.70f, 7, .40f, {&hobble}, 5, true); }, [&] { g.seedling(.70f, 5, .44f, {&hobble}, 3, true); });
    add(BranchA, .15f, .8f, [&] { g.branch(1.5f, .017f, 7, 6, 2); }, [&] { g.branch(1.5f, .018f, 4, 3, 2); });
    add(BranchB, .12f, .5f, [&] { g.branch(.85f, .010f, 6, 5, 5); }, [&] { g.branch(.85f, .011f, 3, 3, 5); });
    // what mowers leave: golden rod and aster gone to seed on single stalks, a mullein, tussocks a stride wide that lean out to all sides
    const Cut plumeA = G(1722, 1106, 1782, 1300, .058f), plumeB = G(1782, 1116, 1858, 1310, .068f), plumeC = G(1950, 1100, 2016, 1300, .062f), spike = G(1640, 1250, 1700, 1500, .085f);
    add(Plumes, 1.15f, .45f, [&] { g.stalks(9, .38f, .62f, 1.18f, .0026f, {&plumeA, &plumeB, &plumeC}, 2, true, 11); }, [&] { g.stalks(5, .38f, .70f, 1.16f, .0062f, {&plumeA, &plumeB, &plumeC}, 1, false, 11); });
    add(Mullein, 1.5f, .25f, [&] { g.stalks(2, .10f, 1.15f, 1.6f, .011f, {&spike}, 3, true, 11); }, [&] { g.stalks(2, .10f, 1.15f, 1.6f, .013f, {&spike}, 1, false, 11); });
    add(Tussock, .7f, .6f, [&] { for (u32 i = 0; i < 7; i++) { f32 a = f32(i) * 2.39996f + g.r.range(-.3f, .3f); g.card({std::cos(a) * .12f, -.02f, std::sin(a) * .12f}, a, g.r.range(.12f, .5f), g.r.range(.5f, 1.15f), i % 3 ? hayB : hayA, g.r.range(.85f, 1.2f), 3, 11, g.r.chance(.5f)); } }, [&] { for (u32 i = 0; i < 4; i++) { f32 a = f32(i) * 1.7f; g.card({std::cos(a) * .10f, -.02f, std::sin(a) * .10f}, a, .28f, .7f, i & 1 ? hayB : hayA, 1.1f, 1, 11, i & 1); } });
    vs.resize(g.v.size() * 20); memcpy(vs.data(), g.v.data(), vs.size()); LOG("wood: %u shapes grown, %zu corners, %zu triangles", u32(GROWN), g.v.size() - had, (ix.size() - corners) / 3);
    brushShapes(kinds, vs, ix);
}
}
