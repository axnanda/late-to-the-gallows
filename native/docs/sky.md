# Sky, light from all sides, haze, weather

Folder `src/sky/`, shaders `sky_*`, door for others `shaders/ambient.hlsli` and `src/sky/sky.h`. Seven pipelines (view, clouds, light grid, haze, haze sum, sky over the picture, stars). Nothing is allocated after `startDraw()`. The costs below are COUNTED or estimated, not measured: no picture has been timed on the console yet.

| What | How | Counted work per picture |
|---|---|---|
| Sun, moon, stars | Almanac formulas for 24 October 2031, 43.9 N 71.5 W (`air::bodies`). Tested: noon height 34.3 degrees, sunset 17:48, moon 69 % lit, down at 01:54 | none |
| Clear sky | Light through the air 256 x 64 and many-times scattered light 32 x 32 are made ONCE on the processor: the air does not change, so two pipelines fewer. View table 256 x 128, 24 steps, sun and moon together | .8 M steps, 3 M reads, .25 MB written |
| Light for everybody | The processor samples 64 directions of the same sky every 15 steps and makes nine numbers per colour (P. Sloan's and R. Ramamoorthi's spherical harmonics). So the picture and the guards' eyes (`lightAt`) have the same light, without reading back from the chip | an estimated .1 ms every quarter second |
| Clouds | One folded picture of the whole sky, 1280 x 1280, in 32 strips, cross-faded with the one before. Cost does not depend on the view, turning quickly shows no holes; the wind moves the finished picture by parallax in between. Three kinds: heaps at 1.4 to 2.8 km (marched: 26 to 56 long steps, one read each in clear air, short ones in cloud, 80 at most in all, 5 to the light from each), small heaps at 4 km and threads of ice at 8.5 km (one sheet each, 2 reads), under a sky of rain dark rags at 600 m (2 reads) | 51,200 rays; 50 to 210 reads a ray counted on the processor with the same sums (most under a sky of rain), so 3 to 11 M |
| Cloud shadow | The same map of cover, one read (`cloudShadow`), and the same on the processor | 1 read per lit pixel |
| Clouds on the screen | `sky_apply.ps`: smooth curve (four reads for sixteen points) and the plain picture, together a little sharper than either; stirred by noise, so no squares show; rags of 30 to 3 m are eaten out of the edges at the fineness of the screen | 14 reads per pixel of open sky, 2 of them only at edges |
| A sky of rain | from a share of .85 on the cover closes (`cloudThick`, the same in `sky.cpp`, `ambient.hlsli`, `sky_cloud.cs`); the discs of sun and moon are cut by the square of what the cloud lets through | sums only |
| Light grid | 14 directions marched through a box model of trees and buildings. NEAR 128 x 32 x 128 cells of .5 m, 1/16 a picture into a hidden copy. FAR 256 x 16 x 256 cells of 8 x 4 x 8 m over the whole map, 1/64 a picture | 33,000 cells x 14 x 22 + 16,000 x 14 x 14 = 13 M reads |
| Haze | 160 x 90 x 64, steps grow by 9 %, .8 to 240 m; moving sample, 8 % new per picture (after dark, while something flashes, all new: nothing of a shot stays in the air); then one sum along the view. Behind 240 m: the closed formula for haze that thins with height, coloured by the sky at the horizon | .92 M cells x 6 reads, 14 MB written |
| Sky and haze over the picture | One triangle with blending; one depth read, 2 to 5 table reads | about 5 reads per pixel |

Memory: clouds 39 MB, ice and small heaps 3, haze 21, light grid 32, box model 6, distances to the next box .5, paint 12.6 (docs/rays.md), tables under 2.

## Why it is quick on this chip
- No typed reads from writable textures: every table is written in one pass and read in the next; grids and haze keep two copies and swap.
- Work is cut by TIME, not by the screen, so its cost is the same at 900 and at 1440 lines, and the same whichever way one looks.
- Groups of 8 x 8 (tables) and 4 x 4 x 4 / 8 x 4 x 4 (volumes): one full wave of 64 lanes each, one store per lane at the end.
- Tables are small enough for the caches; no read in a loop is anisotropic.

## Light: how it is meant
`ambient(p, n)` = (sky light from the side where the holes are) x (share of the sky seen from there) + one bounce. Beside a wall or under a hemlock it falls by itself. Trees come from `forest::near`, everything that stands still from rays through the physics world (24,000 rays when the player has gone 8 m, 384 a step on the workers), so a wall that has fallen lets light in at the next filling.
Colours of the air: the published numbers belong to 680, 550 and 440 nm; for red, green and blue of a screen we use values nearer to 610, 550 and 465 nm. Without that, dusk turned purple.
Moonlight is about twice as bright as in life: one has to play by it.

Night: a night is not a dark day. The sky after dark is shown at .17 of its counted brightness (`NIGHT_SKY`), clouds keep .13 of the moon on their heads (`MOON_CLOUDS`) and are read with a wider footprint, so they lie dim and even; the moon's straight light is shown at .6 (`MOON_SOFT`), its shadows are softer in contrast. `lightAt` takes `MOON_SOFT` out again: the eyes of the guards get the same numbers as before. Cost: sums only.
Dusk: with the sun under the hills (1 to 8 degrees below, fading all the way: they stood peach coloured in the east until night fell) clouds are lit from the glow over the western horizon, taken from the same nine numbers of the sky and dimmed by the five reads towards the light that were made anyway. No read more.
Shape of a heap: `shape()` counts how many metres a point lies inside a hill of cloud over the flat base; lumps of 260 to 15 m are laid on that hill. So sides and heads are cauliflower and the base stays flat. The lumps lag a tenth behind the map while both drift: clouds change as they pass.
Light on clouds: the processor sends the sun as it stands at 1.9, 4 and 8.5 km (`S.cloudSun`). There it shines when the ground lies in the shadow of the earth, and red: threads of ice burn until about 18:05. Their share in the light on the ground is small and half grey, or the eye takes the red ground for the colour of the light and turns the picture green (seen at 17:57).
Which sky one gets: four weathers (`src/mission/places.cpp`), by chance from the seed, which is the clock. No row may be empty or plain (`tests/sky.cpp`). `place()` tries 24 places of the drift and takes the one with clouds in view and sun on the player where an evening starts.
Lamps seen from afar: the pipeline of the stars draws, once the sun is under .10, one more small quad for each lamp that is lit (256 at most, 3 to 46 pixels wide): the lamp keeps its flux when it is smaller than a pixel, has a glow, fades in the haze, a floodlight shows only from its bright side. Counted: 256 x 6 corners, no reads but the haze at the corners, no new pipeline.

Colour of low light: our three bands of air leave light that has gone through much of it up to .85 of a stop too green against a glowing body of the same red to blue: the band over the horizon after sunset was olive. `trueColor` (air.cpp, sky_air.hlsli, the same sums) takes most of what lies over the line of daylight away, luminance kept. The moon on clouds has nearly no colour.
Edges of clouds: what is finer than the cloud picture (one point covers five of a 4K screen) is made in `sky_apply.ps`: smooth curve, then drawn together, stirred by lumps laid over the DIRECTION one looks in. Laid over the flat base they became streaks. Two patterns take turns every 260 m of drift. Per pixel of sky that shows clouds: 2 reads of the noise and 4 of each cloud picture (8 while two are faded); 2 reads in all when `fine` is low. No new memory.
Undersides: `shape()` also gives the metres of cloud overhead; sky light falls off with them (330 m), so a belly is dark where the cloud is thick. No read more.
A closed lid (cloud over .78) covers the clear sky at the horizon too. Rain waits until the lid is .70 to .88 closed, and stops four times as fast as the lid breaks. Sun and moon fade on clouds over a wider band: `tests/sky.cpp`, "nothing jumps when the sun goes".
Looking at all this without the wood: `tests/sky_shots.cpp` (LF_SKY=folder, LF_SKYLIST=list) draws sky, haze and post with the cloud picture of 1280 that only the console has (a test machine takes 384).

## Sources
- S. Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique*, EGSR 2020; code (MIT): https://github.com/sebh/UnrealEngineSkyAtmosphere (constants and the table layout; opened)
- E. Bruneton, *Precomputed Atmospheric Scattering* (BSD): https://github.com/ebruneton/precomputed_atmospheric_scattering
- J. Patry, *Real-Time Samurai Cinema*, SIGGRAPH 2021: https://advances.realtimerendering.com/s2021/ (slides could not be opened from here; known from memory: folded cloud picture, sky visibility on a grid)
- A. Schneider, *The Real-time Volumetric Cloudscapes of Horizon Zero Dawn*, SIGGRAPH 2015: noise cut by finer noise, cone to the light
- B. Wronski, *Volumetric Fog*, SIGGRAPH 2014; S. Hillaire, *Physically Based and Unified Volumetric Rendering in Frostbite*, SIGGRAPH 2015: https://www.ea.com/frostbite/news/physically-based-unified-volumetric-rendering-in-frostbite (search extracts read)
- J. Meeus, *Astronomical Algorithms*; *Astronomical Almanac*, low-precision sun and moon

Order: the light grid runs at the start of `sky::haze` (after the sun maps, which its bounce asks). Lit cells: a solid cell sends back the colour the eye saw on it (paint), lit by sun map, sky and the grid of before. The near part is counted fully the first time and filled fast when the box has moved more than 40 m.

Dust: air that the light grid calls closed (seen sky under .6 of the open) is thicker: 13 per km more in rooms to about 40 m, up to 2 per km under crowns while the sun stands low (to about 50 m: farther off it turned an evening to sulphur), a fifth of it in rain. That makes the beams between boards and trunks; fields and roads stay clear. No extra reads (the grid was read there before).

Lamps in the haze: beams are cut by the shadow maps of the lamps (`lampLit`). A torch or a headlight is scattered by at least 2.2 per km near the eye, others by the air as it is; the air of rooms farther than 18 m gets no lamp light, because a cell there is as thick as the house and the light stood as fog before the wall.

Motes (`sky_motes.*`, drawn in `sky::apply`): up to 6000 grains in a box of 9 to 12 m that goes with the eye, each at its own place in the world. A grain is drawn only where the light grid says room or wood, and is as bright as the sun map and the nearest 24 lamps make it. No table of its own, no memory.

Where the bounce comes from: beside its colour the near grid keeps the mean direction of the light that came back (`tFrom`, 64 x 16 x 64 x 8 bytes, two copies = 1 MB). `bounceTo(o, n)` gives a side more or less of it: a lit floor lights the ceiling, a bright door the near side of a post.

Under the ground: cells of earth are solid, the boxes of `farm::Room` that lie more than 1 m under the land are cut out of them (`carve`). In there no light of the sky counts but what comes in through a shaft inside the near box.
