# The picture: order, light, shadows (src/render/frame.cpp, light.cpp, shaders/light_*)

## Order of one picture
constants -> sky tables, particles -> culling -> shadow maps (at most 2 sun maps + 2 lamp maps) -> g-buffer (hands and things, land, forest, decals) -> depth pyramid -> corners -> sun mask -> haze -> light -> sky -> water, glass, effects -> post -> interface.

## Sizes
Targets are allocated once for 1440 lines; the inner size (1440, 1332, 1224, 1080, 900 lines; start 1224) only changes the viewport, so a change costs nothing and never makes a texture. The size goes down after 4 pictures over the goal (`Options::targetMs`), up after 150 pictures 2.4 ms under it. The jitter has 8 x (output/inner)^2 places, 8 to 64.

### Lines are not the only lever: the ladder of the size chooser (src/render/size.h)
| Step | Lines | Quality | What the step takes away |
|---|---|---|---|
| 0 to 4 | 1800, 1620, 1440, 1332, 1224 | 3 | the first two only with Ultra; both begin with 1440 (Ultra) or 1224 lines |
| 5 | 1224 | 2 | every mirror at half size (paint and puddles too); two far trees in three from one direction instead of one in four |
| 6 | 1080 | 2 | lines |
| 7 | 1080 | 1 | mirrors in half the steps, clouds over the sky with 2 reads, half the drops |
| 8 | 900 | 1 | lines |
| 9 | 900 | 0 | mirrors only on what is smooth (under .16), no contact under lamps, clouds in long steps |

In the shaders: `fineness()` (frame.hlsli), 3 to 0. Below that `frame.cpp` leaves out the near light, then part of the wood, after four seconds each. `--fine=0..3` holds a quality to look at it. Each step changes one thing only, so that the chooser can learn what it is worth. Tried with made-up times (7200 evenings of five minutes, noise of 4 %): at most 6 changes in five minutes.

### What rain costs (counted from the code, not measured), 1224 lines, whole picture of wet ground
| | Before, reads per pixel | Now |
|---|---|---|
| mirrors (`light_mirror.cs`, half size, rougher than .12; `mirror.hlsli`): up to 18 reads of the depth and a ray of up to 41 steps through the box model | about 100 where something mirrors | about 25 + 4 |
| light grid inside the light (one look for both sides and the mirror) | up to 15 | 2 to 5 |
| clouds over the sky (`sky_apply`) | 12 per pixel of sky | as SKY draws them (up to 16); 2 from step 7 on |
| the drops (9,000) | 12 roofs + 3 to 7 reads each | the same for those before the eye; the others stop early |

What is rough never mirrors, wet or not (`filmRough` in light.hlsli: water fills the pores of earth, boards and leaves and lies as a film only on what is smooth), so in rain most of the ground asks for no mirror at all. Rays by hardware use the same line.

### What a picture really costs: `--count=1`
With `--places` or `tools/live.sh` every place also writes a table NAME.tsv: corners, triangles, triangles after clipping, pixels and compute threads of every pass, asked from the driver (pipeline statistics; inner passes are taken out of the outer ones). These numbers are the game's, not the machine's. With the console's trees (`--fullforest=1`), 960 x 540 = 518,400 pixels, 24 December, no sun maps of the wood:

| Pass | beech wood: triangles / pixels | meadow before the farm: triangles / pixels |
|---|---|---|
| things | 7,000 / 0 | 243,000 / 104,000 |
| land and stones | 486,000 / 592,000 | 737,000 / 272,000 |
| bark, leaves | 381,000 / 128,000 | 19,000 / 11,000 |
| floor: grass, litter, ferns | 332,000 / 193,000 | 400,000 / 292,000 |
| far trees | 181,000 / 3,000 | 92,000 / 46,000 |
| together | 1.39 M / 1.8 pixels drawn per pixel seen | 1.49 M / 1.4 |

In the driver's seat of the van on the road (16 h, Ultra's trees with shrubs, no sun maps of the wood): things 440,000 triangles / 847,000 pixels (the cab, 1.6 layers), land 789,000 / 88,000, bark and leaves 475,000 / 165,000, floor 136,000 / 4,000, far trees 257,000 / 22,000, panes 228,000 pixels; 2.6 M triangles in all with two sun maps. 789,000 triangles of land for 88,000 pixels is the worst exchange in any of these pictures, so that is the first place to look if the console ever asks for room. With shrubs the beech wood draws 26,000 triangles more in bark and leaves than in the table. Falling trees are not counted yet.

So a pixel is drawn less than twice. What the covered ground costs is mostly corners (300,000 to 690,000) and small triangles, which do not grow with the lines.

Bytes at 1440 lines: colour 14, normal 14, misc 14, motion 14, depth 14, glow 28, two hdr 56, depth pyramid 5, depth in metres 19, corners 7, near light 19, sun mask 3.5, sun maps 32, spare maps for the two far ones 16, lamp maps 16 = **272 MB** (MiB).

**Ultra** (Options, Graphics; what the console starts with; `render::Options.reach` 1.25). Seven sizes, 1800 and 1620 lines above the old ones, chosen by the same measured time; `Full` stops at 1440. Sun maps: four of 4096 (4 x 4 bytes x 16.8 M = 192 MB with the moving copy; 3072 = 108 MB when less than that is free), reaching 14, 56, 240 and 1400 m; 9 reads to seek what stands in the way and 18 to blur (Full 5 and 10), and the width of the blur follows the distance of what throws the shadow. Near light takes 7 steps instead of 4, so it sees twice as far. Haze 240 x 136 x 96 (75 MB instead of 21). Everything that stands about is drawn 1.25 times as far, small things until .55 of a pixel. At 1800 lines the targets take 425 MB instead of 272. **The safeguard:** when the picture has stayed at 1224 lines or less for some 300 pictures, the frame says so in the log and goes to the reaches, maps' reads and haze of Full while playing on. Counted, not measured, for the console: at 1800 lines (5.8 M pixels) every whole-picture pass costs (1800/1224) squared = 2.2 times what the table below says.

## Why it is quick on this chip (RDNA 2, 64 lanes, 11 TFLOP/s, 287 GB/s)
- Everything after the g-buffer that covers the whole picture is compute in groups of 8 x 8, which is one wave of 64 and writes one whole block of pixels (AMD's rule of thumb for RDNA). No helper lanes along triangle edges.
- After the g-buffer three groups of passes with no wait inside a group: pyramid steps 1 to 4 + metres + sun mask; pyramid steps 5 to 8 + corners; calm.
- No pass reads a writable texture. Every write target is another texture than the ones read.
- Depth pyramid: 8 steps in **two** dispatches (4 steps per group through group memory) instead of 8 dispatches with 8 waits. Sizes are whole multiples of 256 pixels, so no step has a rest and texel = pixel >> (step + 1).
- Corners: 12 depth reads per pixel (2 directions, 2 sides, 3 steps) from a small chain of depth in metres, so far reads stay in the texture cache; then 8 gathers. The reads fill a word of 32 sectors per direction (visibility bitmask, Therrien et al. 2023): a post or a twig has a thickness and covers only its sectors, so light passes behind it and no dark rim stands round thin things. Intel measured 18 reads at 1.4 ms in 3840 x 2160 on an RTX 3070; at 2176 x 1224 and 12 reads that is about .3 to .4 ms here [calculated].
- Sun: map 0 (24 m) every picture, map 1 (80 m) every second, maps 2 (320 m) and 3 (2 km) in quarters, one quarter per picture at most, into a spare map that is copied over when it is whole: map 2 is new about every 9 pictures, map 3 every 64. Never more than two views per picture, and no picture pays for a whole far map (after a cut all four are drawn at once). Each map keeps the matrix it was drawn with, so an old map is still right, only not new. Unreal does the same with intervals per cascade. The light turns in steps of .03 degrees: between them texels stand still and edges do not crawl.
- Sun mask: 6 reads to find what throws the shadow, 12 compared reads to blur by the true width of the sun (9.3 mm per metre), only in maps 0 and 1; farther a texel is larger than the blur: 6 reads. Surfaces that look away from the sun read nothing. Then 10 reads towards the sun on the screen, up to 60 m, for grass and boots.
- Lamps: 64 at most. A tile of 32 x 32 pixels has 64 bits, a slice of depth has 64 bits; the lamps of a pixel are the AND of both (Drobot 2017; id Software uses the same idea in DOOM Eternal). The bits are worked out on the processor [time not measured], 24 kB per picture, no pass and no wait on the chip.
- Lamp shadows: 12 maps of 1024 x 1024 (24 MB), two drawn per picture at most: what moves and has waited longest first, lamps that hang still only every 8 to 60 pictures. Every lamp of the farm, every torch, robot's lamp and one headlight of each near car asks for one; the dozen brightest for the eye get it. The soft edge grows with the distance between thing and shadow (4 looks for the thing + 6 compared reads).
- Shapes of lamps (`shaders/lamps.hlsli`, `draw::Light::shape`): `Torch` = hot middle, corona, weak spill with an uneven rim; `Head` = dipped headlight, wide and cut off under the horizon; `Cone` = the plain one. Eyes in the game (`draw::lampsAt`) go by cosIn / cosOut as before, only the picture uses the shape. `Light::hot` is the cosine of the half width of the hot middle.
- His own torch has a second, soft lamp without a shadow in front of the place it hits (`player/view.cpp`): the light a wall sends back into the room. A third, very weak one above his eyes lights his own hands. Lamps with `fog` under .02 stand only for a bounce or a screen: they get no glow of their own in `sky_stars`.
- His own torch throws shadows from .62 m on (`light.cpp`, zn), so that his hands and barrel do not take a third of the picture away.
- Screens (`<structure>.screenN` in `farm::lights()`, always behind all other lamps, range under 5 m) never get a shadow map. The yard's floods have a warm weak twin on the pole line (`y-flood*.low`); one tube in six stutters.
- Lamps bounce: the light grid, traced light and mirrors ask the 12 strongest lamps where a ray meets a thing (`lampsOn` in ambient.hlsli); torches only for rays, the grid is a quarter of a second old.
- With quality 3 or traced light a lamp without a map is asked through the box model whether a wall stands between (`boxClear`, at most 14 cells), so lamps do not shine through walls.
- Dust in the light (`sky_motes.*`): 6000 grains (Ultra), 3000, none at quality 0, in a box that goes with the eye; seen only in sun or lamp light, in rooms and under trees. The haze is cut by the shadow maps of lamps, too.
- Under the ground: rooms (`farm::Room`) that lie under the land are cut out of the earth of the box model (`carve` in sky_grid.cpp); no sky comes there but through an open shaft. `tabH.w` bit 0 says that the eye is under the ground; only then the shaders ask the height of the land.
- Near light (`light_last`, `light_near`, `light_near2`): the last lit picture is carried into this one at a quarter of the size, half-size pixels look 16 times into it (up to 2.4 m, farther off 5 % of the distance) and take the light and colour of what they see; averaged over 12 neighbours and some 16 pictures. A red wall reddens the straw at its foot. Counted at 1224 lines: 166,000 texels x 7 reads + 666,000 x (48 + 27) = 51 M reads, 9 MB written; about .3 ms worked out from Intel's times for XeGTAO, **not measured**. Off: `render::options().near_ = 0`, or by itself when even the smallest inner size is too slow (frame.cpp, chooseSize); the corners then take 2 steps in place of 3. Then the old guess (colour of the surface in its own corners) comes back.
- Mirrors (`mirror.hlsli`): 14 + 4 reads through the depth, only where roughness is under .34 (wet ground, paint, glass) and nearer than 160 m. What the picture does not show comes from a ray through the box model of trees, walls and hills (`mirrorFar`, at most 21 steps, 6 of them with light), only then from the sky. Panes nearer than 1.4 to 2 m (a windscreen from inside) take only the sky.
- Contact of lamps: 8 reads towards the strongest lamp of a pixel, within 30 m, only where a lamp reaches.
- Traced light runs in compute, on depth and on the box model. Hardware rays only behind the switch "Ray tracing" and only when the machine says it can: docs/rays.md.

## Light
Rough things scatter with EON (keeps energy, looks flatter than Lambert at low sun: right for litter and soil). Mirror part: GGX, height-correlated Smith in Hammon's form, Turquin's factor for many bounces. Leaves let light through (albedo x (.95, .90, .55)). Skin: the edge of the shadow is wider in red. Wet: pores full of water darken the colour, then a film smooths it and lowers f0 to .022; surfaces only give `wet`, the light does the rest.

## The light grid (src/sky/sky_grid.cpp)
All trees are gathered once, on a worker while the game loads (`sky::ahead`, 130,000 in .2 to .4 s on one of our busy processors, not measured on the console); a new evening copies the result. After a jump of the clock the far grid is new after four pictures and the near one after four more (46 M reads a picture; it was 366 M in one), the cloud picture after eight. Until then what is there is scaled from the light of then to the light of now.

## Reads per pixel at 1224 lines (2.66 M pixels)
| Pass | Reads | Writes (bytes) |
|---|---|---|
| depth pyramid | 4 | 1.3 |
| depth in metres | 1 | 5.3 |
| corners + calm | 14 + 13 | 2 |
| sun mask | 2 + 28 (worst), 0 for faces turned away | 1 |
| light | 8 + sky's own + lamps | 8 |

## Culling for everybody
`shaders/cull.hlsli`: `boxHidden(lo, hi)` projects 8 corners with last picture's matrix, takes the step of the pyramid where the box covers at most 2 x 2 texels, reads 4. Says "not hidden" after a cut, for what crosses the eye's plane and for what lay outside the last picture.

## Looking
`--cam=X,METRES_ABOVE_GROUND,Z,YAW,PITCH,FOV`, `--view=color|normal|rough|motion|ao|shadow|light|depth|kind|near|open` (open: red sky seen, green sun let through, blue bounce, all from the light grid), `tools/live.sh` (the game stays loaded, shaders are read again: a picture in seconds), `--plain`, `--lines=N`, `--nojitter`, `--fine=0..3`, `--mirrors=full`, `--count=1` (see above).

## Sources
- [XeGTAO, Intel, MIT](https://github.com/GameTechDev/XeGTAO): order of passes, weights of the depth chain, times. Jimenez et al. 2016, Practical Real-Time Strategies for Accurate Indirect Occlusion: the arc integral and the colour of corners. Code here is our own.
- [AMD, RDNA performance guide](https://gpuopen.com/learn/rdna-performance-guide/) (search extract): 8 x 8 groups for full-screen compute; and [notes on Lou Kramer's talk](https://interplayoflight.wordpress.com/2020/05/23/optimizing-for-the-rdna-architecture-presentation-notes/): one-pass downsampling.
- [M. Drobot, Improved Culling for Tiled and Clustered Rendering, SIGGRAPH 2017](https://www.advances.realtimerendering.com/s2017/2017_Sig_Improved_Culling_final.pdf) (extract), [J. Geffroy et al., Rendering DOOM Eternal, 2020](https://advances.realtimerendering.com/s2020/RenderingDoomEternal.pdf) (extract).
- [Unreal, directional lights](https://dev.epicgames.com/documentation/unreal-engine/directional-lights-in-unreal-engine) (extract): cascades drawn every few frames, staggered.
- J. Portsmouth, P. Kutz, S. Hill, EON: a practical energy-preserving rough diffuse BRDF, 2025. E. Turquin, Practical multiple scattering compensation, 2019. E. Hammon, PBR diffuse for GGX+Smith, GDC 2017. J. Lekner, M. Dorf, Why some things are darker when wet, 1988. K. Narkowicz, ACES fit (CC0), only in the stand-in end pass.

**No number of milliseconds here was measured on the console.**

## What is not known yet
No time was ever measured on the console: every millisecond here is worked out or taken from others. `--times` prints the times of the passes. Seen in pictures with a software driver only (480 x 270); the heat picture was never looked at.
