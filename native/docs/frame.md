# The picture: order, light, shadows (src/render/frame.cpp, light.cpp, shaders/light_*)

## Order of one picture
constants -> sky tables, particles -> culling -> shadow maps (at most 2 sun maps + 2 lamp maps) -> g-buffer (hands and things, land, forest, decals) -> depth pyramid -> corners -> sun mask -> haze -> light -> sky -> water, glass, effects -> post -> interface.

## Sizes
Targets are allocated once for 1440 lines; the inner size (1440, 1332, 1224, 1080, 900 lines; start 1224) only changes the viewport, so a change costs nothing and never makes a texture. The size goes down after 4 pictures over the goal (`Options::targetMs`), up after 150 pictures 2.4 ms under it. The jitter has 8 x (output/inner)^2 places, 8 to 64.
Bytes at 1440 lines: colour 14, normal 14, misc 14, motion 14, depth 14, glow 28, two hdr 56, depth pyramid 5, depth in metres 19, corners 7, sun mask 3.5, sun maps 32, spare maps for the two far ones 16, lamp maps 16 = **253 MB** (MiB).

## Why it is quick on this chip (RDNA 2, 64 lanes, 11 TFLOP/s, 287 GB/s)
- Everything after the g-buffer that covers the whole picture is compute in groups of 8 x 8, which is one wave of 64 and writes one whole block of pixels (AMD's rule of thumb for RDNA). No helper lanes along triangle edges.
- After the g-buffer three groups of passes with no wait inside a group: pyramid steps 1 to 4 + metres + sun mask; pyramid steps 5 to 8 + corners; calm.
- No pass reads a writable texture. Every write target is another texture than the ones read.
- Depth pyramid: 8 steps in **two** dispatches (4 steps per group through group memory) instead of 8 dispatches with 8 waits. Sizes are whole multiples of 256 pixels, so no step has a rest and texel = pixel >> (step + 1).
- Corners: 12 depth reads per pixel (2 directions, 2 sides, 3 steps) from a small chain of depth in metres, so far reads stay in the texture cache; then 8 gathers. Intel measured 18 reads at 1.4 ms in 3840 x 2160 on an RTX 3070; at 2176 x 1224 and 12 reads that is about .3 to .4 ms here [calculated].
- Sun: map 0 (24 m) every picture, map 1 (80 m) every second, maps 2 (320 m) and 3 (2 km) in quarters, one quarter per picture at most, into a spare map that is copied over when it is whole: map 2 is new about every 9 pictures, map 3 every 64. Never more than two views per picture, and no picture pays for a whole far map (after a cut all four are drawn at once). Each map keeps the matrix it was drawn with, so an old map is still right, only not new. Unreal does the same with intervals per cascade. The light turns in steps of .03 degrees: between them texels stand still and edges do not crawl.
- Sun mask: 6 reads to find what throws the shadow, 12 compared reads to blur by the true width of the sun (9.3 mm per metre), only in maps 0 and 1; farther a texel is larger than the blur: 6 reads. Surfaces that look away from the sun read nothing. Then 10 reads towards the sun on the screen, up to 60 m, for grass and boots.
- Lamps: 64 at most. A tile of 32 x 32 pixels has 64 bits, a slice of depth has 64 bits; the lamps of a pixel are the AND of both (Drobot 2017; id Software uses the same idea in DOOM Eternal). The bits are worked out on the processor [time not measured], 24 kB per picture, no pass and no wait on the chip.
- Lamp shadows: 8 maps of 1024 x 1024, two drawn per picture at most: moved lamps first, then the oldest.
- Mirrors: 14 + 4 reads through the depth, only where roughness is under .3 (wet ground, paint, glass on the ground) and nearer than 120 m.

## Light
Rough things scatter with EON (keeps energy, looks flatter than Lambert at low sun: right for litter and soil). Mirror part: GGX, height-correlated Smith in Hammon's form, Turquin's factor for many bounces. Leaves let light through (albedo x (.95, .90, .55)). Skin: the edge of the shadow is wider in red. Wet: pores full of water darken the colour, then a film smooths it and lowers f0 to .022; surfaces only give `wet`, the light does the rest.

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
`--cam=X,METRES_ABOVE_GROUND,Z,YAW,PITCH,FOV`, `--view=color|normal|rough|motion|ao|shadow|light|depth|kind`, `--plain`, `--lines=N`, `--nojitter`.

## Sources
- [XeGTAO, Intel, MIT](https://github.com/GameTechDev/XeGTAO): order of passes, weights of the depth chain, times. Jimenez et al. 2016, Practical Real-Time Strategies for Accurate Indirect Occlusion: the arc integral and the colour of corners. Code here is our own.
- [AMD, RDNA performance guide](https://gpuopen.com/learn/rdna-performance-guide/) (search extract): 8 x 8 groups for full-screen compute; and [notes on Lou Kramer's talk](https://interplayoflight.wordpress.com/2020/05/23/optimizing-for-the-rdna-architecture-presentation-notes/): one-pass downsampling.
- [M. Drobot, Improved Culling for Tiled and Clustered Rendering, SIGGRAPH 2017](https://www.advances.realtimerendering.com/s2017/2017_Sig_Improved_Culling_final.pdf) (extract), [J. Geffroy et al., Rendering DOOM Eternal, 2020](https://advances.realtimerendering.com/s2020/RenderingDoomEternal.pdf) (extract).
- [Unreal, directional lights](https://dev.epicgames.com/documentation/unreal-engine/directional-lights-in-unreal-engine) (extract): cascades drawn every few frames, staggered.
- J. Portsmouth, P. Kutz, S. Hill, EON: a practical energy-preserving rough diffuse BRDF, 2025. E. Turquin, Practical multiple scattering compensation, 2019. E. Hammon, PBR diffuse for GGX+Smith, GDC 2017. J. Lekner, M. Dorf, Why some things are darker when wet, 1988. K. Narkowicz, ACES fit (CC0), only in the stand-in end pass.

**No number of milliseconds here was measured on the console.**

## What is not known yet
No time was ever measured on the console: every millisecond here is worked out or taken from others. `--times` prints the times of the passes. Seen in pictures with a software driver only (480 x 270); lamps with shadows, mirrors on wet ground and the heat picture were never looked at.
