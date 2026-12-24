# Ray tracing (Options: "Ray tracing", off by default)

`src/render/rays.*`, `shaders/rays_*`, `src/rhi/accel.*`. The switch gives the same pictures in one of two ways; which one is asked at the start (`accel::can()`), and Options says it in words (`render::raysAre()`).

**Whatever fails, the next simpler way goes on, with a WARN in the log: hardware, software, light grid.** Causes that are caught: no tier 1.1 or shader model 6.5, no room for the pool (needs 300 MB left of the budget besides), the machine refuses the shader, the pool, the targets or 30 worlds in a row. Nothing of this is made before the switch is on; switching off gives the shapes back.

What the Series X offers an app in developer mode: nobody has read it off a real machine. ARCHITECTURE.md says no rays. The loading page and the log show the tier. Until then: expect software there.

## Software
1. `light_paint.cs` (always on, also without the switch): one pixel in 64 leaves its base colour on the side of the .5 m cell it lies in. 128 x 32 x 128 cells x 6 sides x 4 bytes = 12.6 MB, a ring round the player. 3600 pixels a picture at 1440 lines. The light grid's bounce and all rays take their colours from there: red barns redden the grass beside them.
2. `rays_gi.cs`: one ray per pixel of half size (900 x 1600 at 1800 lines = 1.44 million), spread like light arrives. First 8 to 12 reads through the depth picture (the last lit picture gives the light, so light goes round many corners), then the box model (`tracePart` in ambient.hlsli): up to 32 cells of .5 m, empty room skipped by a distance field (`gap`, .5 MB), then 9 steps through the far boxes, then the sky.
3. `rays_calm.cs`: the mean of up to 40 pictures (younger half only at a new place, 3 while somebody shoots). 38 reads.
4. `rays_blur.cs`: 12 neighbours of the same plane. 37 reads.
`light_shade.cs` then takes ALL light from around from there; the corner darkening stays at 45 % for what is finer than half a pixel. Leaves and the hands keep the light grid. Mirrors reach roughness .5 instead of .34.
Memory: 41 bytes per four pixels, 60 MB at 1800 lines. Cost worked out from the counts: 2.5 to 4 ms at 1800 lines; the measured size of the picture steps down when that is too much.

Lamps in it: where a ray of light or a mirror meets a thing, the 12 strongest lamps are asked (with their shadow maps), torches too: a torch on a red wall reddens the room. The soft lamp that stands in for this without the switch goes down to a third.
Lamps without a map ask the box model whether a wall stands between them and the pixel (at most 14 cells, to 45 m): shots and fires do not shine through walls. Quality Ultra has that without the switch, too.

## Hardware
`accel.*`: a pool of 160 MB and 24 MB of scratch; shapes (bottom level) from the ONE vertex and index buffer, at the detail that is at most 12 mm off, without glass, leaves and parts with holes; at most 120,000 triangles sorted in a picture, the rest waits. The world (top level, at most 4096 things) is sorted anew each picture.
In it: everything drawn within 90 m that is larger than .6 % of its distance; people as capsules (their skin moves on the chip); trunks to 60 m as thin cylinders; the ground, 128 x 128 m in squares of 1 m, seen by rays from above only (its coarse shape may lie above a real floor), made anew after 14 m of way, 16 rows of heights a picture.
Leaves are not in it: 250,000 of them move. A ray asks the box model for leaves on its way to the wall it met.
`rays_hw.cs`, three modes: light from around (as in software, but real triangles), mirrors at half size up to roughness .5, and one ray per pixel to a random point of the sun, so shadows are sharp at the foot and soft far off. The darker of that ray and the sun maps counts: leaves are only in the maps.
Colour of a hit: the paint buffer, else the picture of its material.
On the test machine (rays by processor) about the farm: 487 things, 109 shapes, 17 MB.

## Tests
`--rays=1`; `--rayhw=0` keeps to software, `--rayhw=broken` acts as if the machine refused the shader. In lines for `tools/live.sh`: `rays=0`, `1` or `2` (software), `view=near` shows the traced light alone (times 2).
