# The wood (`src/forest`, `shaders/forest*`)

130,691 trees (about 600 stems a hectare in hardwoods), 93,337 saplings and bushes, 17,674 logs and stumps, and on top of them loose leaves, twigs, grass and ferns that are never stored.

## Data
| what | bytes | from |
|---|---|---|
| `forest-place.bin` | 5.7 MB (3.8 in the repository) | rules of the first version, run once in node: `tools/export/forest.mjs OLD OUT place` |
| `forest-mesh.bin` | 6.7 MB: 73 shapes, 3 levels, 222,148 corners of 20 bytes | tree generator of the first version: `... mesh`; cards cut to the outline of the leaves, 55 % of the card is left |
| `forest-floor.bin` | 4 MB: kind of wood, openness, path, litter every 2 m | same |
| pictures | 62 MB: leaves (the two boughs of white pine are drawn needle by needle: `tools/export/pine_spray.py`), bark (8 layers), ground sheet, trees far away (8 directions, 2 heights) | `tools/cook_forest.py` | Hemlock boughs in the same way: tools/export/hemlock_spray.py (own work; same cards, a fifth fewer filled points than the scan they replace). Maple, birch, oak and beech with leaves of their true size: tools/export/leaf_sprays.py (own work; three tenths fewer filled points than before). The pictures of trees far away are drawn from the same meshes and the same leaves (`tools/export/far_bake.py` + `.cpp`, own work: 8 directions, 2 heights, 36 samples a pixel; same sheets, same size): run it again when a sheet of leaves changes.

## Crowns (`tools/export/crowns.py`, own work)
The tree generator of the first version makes even crowns (`data/forest/mesh0.bin.xz`). `crowns.py` turns them into `data/forest/mesh.bin.xz`: clumps, holes, bare ends, an outline that is not round, layers of boughs for pines and hemlocks. It adds nothing: 196,602 triangles in all levels went down to 187,701. All levels go through the same fields of the same place, so they agree. Each card learns two numbers in the two bytes that were empty: its clump and how much wind that gets. In `placed()` (`shaders/forest.hlsli`) whole clumps let go by these and by the number of the tree, so no two trees of a shape have the same holes, and `keep` stays the share that hangs.
When crowns or leaf sheets change: `python3 tools/export/crowns.py data/forest/mesh0.bin.xz data/forest/mesh.bin.xz`, then `python3 tools/export/far_bake.py ASSETS WORK`, then copy `far.webp`, `far-n.webp`, `far.json` from WORK to `data/forest/` and cook `forest`. `far.json` holds sizes, places and outlines of the far pictures and the share of leaves drawn in them. The far shader takes out clumps of the same size and share as near by.
`--woodnear=.02` draws all trees as far pictures, `--woodnear=2` moves the near ones out: lay the two over each other to judge colour. Measured so (15.5 h, two views): greens 59 67 52 near against 58 71 55 far before the last small correction of colour, grey twigs 136 124 111 against 138 125 115.
Against the sun leaves glow (`against()` in `forest.hlsli`, near and far alike; needles do not): up to 2.5 times the light of the upper side and deeper in colour, only where the sun reaches them.
A leaf pixel costs a few sums more, no reads; a far pixel reads three pictures as before and makes three more soft noises.

A plant is 32 bytes on the chip and goes up once; only felled trees are sent again.

## One picture
1. **Which plants.** The processor finds squares of 32 m in view (4,096 balls). Then either the chip (`forest_cull.cs`, groups of 64 plants, near squares first: ball in view, box behind the depth of the last picture, level by distance) or the processor (`cullHere`, the twin, `--cpucull`) writes lists (the processor is the default): one number per plant, with 6 bits of how far a change of level has come. Both use the same rules (`choose`).
2. **Bark, then things on the ground, then leaves, then far pictures**, each level near to far. Bark and litter have no holes at all, so the early depth test works for them and for everything behind.
3. **Sun maps**: one level coarser per map, map 2 holds only far pictures turned to the sun, map 3 crowns of two triangles. Counted at (-300, 0), most in a picture: 134,000, 182,000, 56,000, 239,000 (the last in quarters).

Trunks close up: while loading, `rounder()` splits the edges of the nearest level that bend round a thick stem (over 7 cm, under 6 m) and pushes the new points out onto the round: 24 sides in place of 12. Counted from the data: about 15,000 triangles more in all shapes together, some 500 (4 to 9 in a hundred) for a tree near by, none further off; under 1 MB of memory, not a byte in the packs.
Turf: between the tufts of a meadow stands short grass, close (34 places a square metre, to 7 m) and thinner to 18 m; counted for a view of 85 degrees across on nothing but meadow: about 1,500 + 1,450 pieces of 10 triangles (66 within 2.5 m), 59 KB sent a picture. The steps of quality thin it like all that lies on the floor; test machines show four tenths of it.
Far leaves: from 1.5 texels a pixel on a grain of one to two pixels that sticks to the twig is added to the cut (`fray` in `forest.hlsli`, about twenty sums per leaf pixel, no reads), else crowns are smooth lumps. 

Change of level: no screen dither. Each leaf card has its own number; while one level goes its cards vanish one by one and the same share of the other comes. Bark changes once in the middle, where it is 2 to 3 pixels wide.

Wind: trunk, bough and leaf swing on top of each other in the vertex shader; the same function runs again with the time and gust of the last picture, so the motion vector is exact. The gust is the same as `sky::wind()`.

Floor: a fixed grid in the world; the number of the square decides what lies there. What grows in a tile of 4 m is worked out when the tile comes into reach and kept (12.6 MB, taken once; `Grow` in forest_small.cpp); a picture only chooses from it by distance and lays down what was trodden: 1.8 to 3.7 ms for the whole circle on one core of our test machine with Ultra, where it took 13 to 27. A tile is planted anew when a ring begins or ends in it, when the ground under it changed, and when somebody dug there. Rings: leaves to 9 m (.17 m apart) and to 24 m, twigs 17 m, grass 50 m (.42 m apart from 12 m on), ferns 42 m. Nothing pops in: size grows from zero in the outer fifth of a ring.

Game side: `near` = squares of 8 m, `cover` = trunks exactly plus a veil of brush in squares of 2 m, `roof` = squares of 4 m. Measured on a busy test machine: 60 m of sight costs 1.3 to 5 microseconds. Leaves hide 20 % at 10 m, 49 % at 30 m, 77 % at 60 m.

## Falling trees (`fell.cpp`, `bite.cpp`)
`forest::fell(id, push, height, by)` cuts a tree at a height; saw, axe, blast, heavy guns and cars all come through it (`src/matter/things.cpp`). At most 6 fall at once, others wait their turn; 240 may lie, then the oldest places are used again.

- **Hits** (`forest::bite`): every blade, round and bumper takes a share out of the trunk at the height it hits, all tools into one account; at 1 it falls there. A stem of 30 cm is worth 1, others `(r / .15)^1.45`; a round counts by `shotWork` (push times width), a blow by `blowWork`, the saw .05 every tenth of a second. Men's and machines' rounds count .35. Up to 4 bites a tree, 160 in all, not saved. From .45 on the trunk creaks.

  | from the trigger, 3 m away (tests) | 16 cm | 30 cm | 50 cm |
  |---|---|---|---|
  | bolt rifle | 2 rounds, 1.4 s | 5 rounds, 5.5 s | |
  | carbine | | 9 | |
  | quiet pistol | | 11 | |
  | shotgun | | 4 | |
  | axe | | 4 blows | 8 blows, 9 s |
  | chain saw | | 2.2 s | |
  | .50 rifle | | | 3 |

- **What one sees of it**: the bark surface stays, its pixel shader follows the ray into a wedge (blades) or a torn hole (rounds, cars) and leaves it on the far side where nothing is left (`forest_bite.hlsli`). Trunks with bites are drawn by a pass and pipeline of their own, so that all others keep their early depth. At most 96 rows of 64 bytes. Shadows do not show the hole.
- **Broken again**: rounds and blades divide a lying trunk (`breakLog`); the loose piece rolls. Not saved: after loading it lies there whole.
- **Boughs**: rounds through a crown, falls and cars shake them off (`dropBough`): small trees of the same kind, at most 72 of the 240 places, the oldest goes first.
- **Cars**: energy against `3e7 r^3` J; a van at 40 km/h fells 24 cm, at 60 km/h more; thick ones stand, get a bite and lose boughs.
- **Fall**: one body of 8 capsules in the physics, held at the edge of the cut on the side it falls to, slow at first, torn off the stump at about 55 to 70 degrees; the crown brakes in the air. Thin neighbours break where they are hit, thick ones shake and let it slide off. Down when it touches the ground or its upper part rests on something.
- **What is below** goes through its own hurt function: player, men, machines, cars (blows on the roof).
- **Men** hear it creak and jump aside, most in time (`comingDown`). `fellOn(at, r)` tells the mission when a trunk has come down across a line or a post.
- **Lying**: a body that does not move, cover for rays and for `cover`, a barrier for way finding where it is higher than .36 m. The stump stays, solid.
- **Picture**: the plant that stood there draws only what is below the cut; a second plant of the same model draws the rest, moved by a row of 112 bytes. What lies beyond the cut is pressed flat into its plane and gets rings, or long splinters where it broke.
- **Cost, counted**: 112 bytes per felled tree per picture (27 KB at most), 6 KB of bites and one draw for each bitten trunk in view, one pipeline, 7.7 KB more plants, one more test per lying trunk in `cover`, at most 6 moving bodies. Not measured on a console.
- **Pictures**: `--fell=x,z,dx,dz,n` fells the n nearest trees over 8 m, -n lays them down at once (test machines only); `--bite=x,z,NAME,n` gives the nearest one n hits of a gun, `axe` or `saw`; `log` breaks the trunk that lies there. Tests: `fell:`.

### What grows here since the owner's second round (`forest_grown.cpp`, `forest_small.cpp`, `forest_trod.cpp`)

16 shapes are made while the wood loads (35 KB, 1,772 triangles over both levels, about 10 ms), nothing in the packs: tall and low hay, turf and goldenrod as three to six bent cards out of one foot (pictures of `forest-ground3`), sedge from single blades, low domes of leaves, needles and moss so that the floor has height, sprouts of beech, maple, oak and hobblebush with sprays of the leaf atlas, two sizes of branches on the ground. Stalks two texels wide would grow together in the small steps of the picture: they use a finer step and are frayed.

They give way: whoever walks, lies or drives there, and a blast, presses them down (`press()`, `trod()`: 256 x 256 cells of 40 cm that wrap around the player, 786 KB, nothing saved; `--press=x,z,radius,how much[,dx,dz]` presses for pictures). Half pressed they are up again after about three minutes, flat after about six. Leaves lie flat and do not move with it. People who run throw up dry leaves, one small burst every 1.1 m.

Counted by `tests/forest_trod.cpp` (which also keeps the budget: under 1.5 M triangles and 60,000 things), on the console's path, in a view of 95 degrees, reach 1.0 / Ultra 1.25:

| place | things | triangles solid | triangles cut out by a picture |
|---|---|---|---|
| meadow | 17,500 / 24,200 | 74,000 / 103,000 | 147,000 / 196,000 |
| beech wood | 10,900 / 17,400 | 168,000 / 258,000 | 36,000 / 50,000 |
| yard | 17,600 / 26,300 | 55,000 / 74,000 | 152,000 / 222,000 |

The meadow is no lawn (`sward()` in `forest_small.cpp`): height, roughness, stalks laid by rain, rust and deer paths come from noises of several sizes, the slope, how open it is and the bushes near by. Three more shapes grow at load: plumes of goldenrod with seed heads, mullein, tussocks. Along the wood, on banks and round bushes stands more of them. Before that change the meadow had 77,000 + 163,000 triangles, the yard 58,000 + 180,000.

20 bytes a thing: up to 0.6 MB a picture. Choosing them takes 9 to 21 ms of one core of the test machine for the whole circle, so about a quarter of that for a view, shared out among the workers. Not measured on the console.

## Why this suits the Series X
- Vertices are fetched by number from one buffer: no input layouts, one index buffer, few pipeline changes (9 pipelines for drawing, 2 for culling).
- 64 plants = one group = one wave of 64.
- No typed UAV reads, no mesh shaders: two byte buffers and `InterlockedAdd`.
- Leaves are the dear part. `discard` stops early depth WRITES, but the test still refuses hidden pixels; near to far order and tight outlines keep the number of shaded, thrown away pixels low.

## Counted
Counted from the data with the rules of `choose` (camera at eye height, 60 degrees, 16:9, picture of 1224 lines, all trees in view, nothing hidden taken away):

| place | near | middle | lean | far pictures | triangles |
|---|---|---|---|---|---|
| deep hardwoods (-300, 0) | 88 | 291 | 912 | 24,058 | 1.16 M |
| edge of a hemlock hollow (-120, -60) | 51 | 148 | 730 | 30,049 | 0.87 M |
| road by the van (20, -300) | 1 | 54 | 194 | 58,952 | 0.50 M |

A tree: 2,000 to 10,800 triangles near (mostly 4,000 to 6,000), about 1,000 to 1,500 in the middle, 150 to 1,400 lean, 6 as a picture (one eight-sided outline). Draws on the processor's path: one per kind and level that is in view, at most 174 for bark, 174 for leaves, 30 for the floor, 1 for pictures, the same again per sun map. On the chip's path: 3 calls per view.

Bytes sent per picture: lists 4 bytes per plant in view (about 0.1 MB for the camera), floor 20 bytes per leaf or tuft.

Texture reads per pixel: bark 2 (8 to 1 anisotropic), leaf 2 (the second only behind the cut), far picture 3, floor 1. Sun maps 1 to 3 read none for near trees: cards are drawn whole and 38 % of them left out; that this gives the same shade is an estimate, not measured. The widest map draws far trees as solid crowns, a fifth smaller, for the same reason.

## Shrubs, dead boughs, bark (24 December)
Broken shrubs are in the save (`brushSave`, `brushLoad`: 4 bytes each, after the felled trees). When the eye stands in a shrub, stems close to it grow thin and bend round it (`parted()` in `forest.hlsli`, only within 1.24 m), and sprays nearer than 1.3 m go one after the other.

118,500 shrubs of fourteen kinds (`forest_brush.cpp`: tall and low blueberry, witch hazel, hobblebush, juniper, raspberry canes, meadowsweet, beech clumps, hemlock and spruce bushes, winterberry, bare brush, scrub oak, young maples) are planted while the wood loads, one place every 1.9 m deciding for itself: along the road, along field walls, where the wood opens, in clumps on the meadow, among the trees. Nothing in the packs. Why there were none: the table that turned kinds of wood into plants had no entry for blueberry and bramble, and left the middle storey out near the road, the van and on open ground.

- Shape: three levels, 700 to 3,600 triangles near (to 9 + 2.5 x height m), 220 to 510 in the middle, 6 to 110 to the end of sight (80 + 42 x height, at most 175 m; x 1.25 with Ultra, x .7 and x .45 on the two lower steps of the forest). No far pictures.
- `forest::cover(eye, point)` contains them, in squares of 2 m with two densities: thick below 1 m, thin at the height of a standing man's eyes. `forest::bush(p)`: how deep in brush. `press(p, r, 1, dir)` breaks them (wheels, blasts, trunks): they lie down, burst leaves, are heard and hide less.
- `PARKED` in `forest_brush.cpp` names the places where the van may wait and keeps them free; `tests/forest_brush.cpp` checks road, doors, rounds and van.
- No two trees alike: `ownOf` in `forest.hlsli` lets each crown grow to one side, hang or rise, and the stem wander, from the number of the tree; `ownTint` gives each its colour, inner leaves stay duller. Meshes, sun maps and far pictures use the same.
- `forest_boughs.cpp`: dry lower boughs on 23 kinds (at most 900 triangles on a tree near by, none beyond the middle level); `unfold` leads the bark once round the stem (it ran half way round and back, so that 69 stems were mirror images of themselves).

Counted by `--count=1` at 960 x 540 with Ultra's trees (`--fullforest=2`), all passes of the forest without sun maps, triangles / pixels, without (`--woodparts=31`) and with shrubs and dead boughs:

| place | without | with |
|---|---|---|
| among pines, a trunk before the eye (-62, 305) | 1,455,000 / 513,000 | 1,607,000 / 650,000 |
| deep hardwoods (-300, 0) | 1,100,000 / 410,000 | 1,137,000 / 429,000 |
| edge of the wood (-128, 330) | 1,077,000 / 694,000 | 1,173,000 / 757,000 |

Bark reads one texel more (the mean of its picture, for the furrows). Not measured on the console.

## Mended after the owner's fire and wood round (24 December, evening)
- **Leaves without twigs in the middle distance.** The second and third size of a hardwood had lost its boughs, only the clumps of leaves stayed. `limbs()` (`forest_boughs.cpp`) takes the thick boughs of the first size over while loading: at most 48 on a tree of size two, 30 of size three (4 or 3 sides, bent only over 1.9 m), some 13,000 triangles in all shapes together. Thin bark is drawn at least .6 of a pixel wide (`forest_mesh.vs.hlsl`), and a frayed twig in a picture of leaves keeps its alpha (`forest_leaf.ps`, `forest_far.ps`).
- **Meadow and wood** meet in a belt of 8 m with tongues (`mead` in `land.ps`, `thin` in `forest_small.cpp`); hay and turf thin out and leaves lie out into the grass.
- **Green pipes low in shrub views** were sprout stems and striped maple close to the eye: no moss on sticks under a thumb's width (code bit 4096), stems within arm's reach grow thin.
- **Shadows.** Bare trees throw bare shadows in every map (the far ones too, `forest_farsun.ps`); the grid of the sun maps is counted from an anchor near the eye, so texels no longer crawl far from the middle of the map; between two maps both are read and mixed in a belt (`plain()` in `light_mask.cs`: 6 more reads, only in the belt). `--woodsun=7 --sunside=1024` shows tree shadows on a test machine.
- **Grass** goes down in .22 s instead of from one picture to the next; a blast bends grass and brush to 2.8 times the radius it lays flat, and throws leaves off a dry wood floor.
- `--nowood=1` leaves the grass and the trees out: the camouflage blotches of an open field and the smooth near hills in such pictures are the bare ground under them, not a fault of the game. The hills beyond the map keep their grain of crowns in full sun.

## Open
- Culling on the chip (`--gpucull=1`) made one good picture on a test machine, never one on a console; the processor's path is the default (about 1 ms on one core for the camera). When it is proven there, ask `scene::indirectWorks()`.
- The last sun map holds up to 120,000 trees, each a solid diamond of 2 triangles (239,000 counted at (-300, 0), made in quarters). Map 2 holds far pictures only. Every map and the two lamps with shadows have lists of their own.
- Nobody has measured the wood on a console yet: every time above is from a test machine without a graphics chip. The counts are from the data.
- A picture with everything as on the console (`--fullforest=1`) was seen with sun maps 0 and 1 only.
- Leaves in the g-buffer are drawn once with `discard`. A depth pass first, then `Equal` without `discard`, is worth a measurement on the console.
- No hero level: a trunk an arm's length away has 12 sides.
- Test machines draw on a processor and unpack BC7 by hand: `slow()` in `forest_draw.cpp` shortens distances, leaves far pictures out of the sun maps and reads single texels there. `--fullforest=1` switches this off. `--nowood=1`, `--woodparts=BITS`, `--woodsun=BITS` help to find what costs.

## Sources (known from search results only: this machine could not open the pages; gpuopen.com and guerrilla-games.com were closed to it)
- Sousa, *Vegetation Procedural Animation and Shading in Crysis*, GPU Gems 3 ch. 16: main bending plus detail bending with phases of object, branch and vertex: https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html
- Zioma, *GPU-Generated Procedural Wind Animations for Trees*, GPU Gems 3 ch. 6: https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch06.html
- Wohllaib, *Procedural Grass in Ghost of Tsushima*, GDC 2021 (overview): https://gdcvault.com/play/1027214/ ; a lecture that follows it (a compute pass places, culls and drops blades; 15 and 7 corners): https://projet.liris.cnrs.fr/origami/topics/gdl/gdl_talk_49/GDL26.03_2025.pdf
- Pettineo, *To Early-Z, or Not To Early-Z* (discard only makes the depth write conditional, the test can still come first): https://therealmjp.github.io/posts/to-earlyz-or-not-to-earlyz
- Wyman, McGuire, *Hashed Alpha Testing*, 2017: https://research.nvidia.com/sites/default/files/pubs/2017-02_Hashed-Alpha-Testing/Wyman2017Hashed.pdf
- Epic, *Impostor Baker* (hemisphere pictures for all Fortnite trees where Nanite is off): https://dev.epicgames.com/documentation/en-us/unreal-engine/impostor-baker-plugin-in-unreal-engine
