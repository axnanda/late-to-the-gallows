# LIVE FREE, native: how it is built

C++20 and Direct3D 12, a UWP program for the Xbox Series X in developer mode. No browser, no JavaScript, no engine. One source, two hosts: `src/platform/uwp.cpp` (console, Windows) and `src/platform/linux.cpp` (pictures, bots and tests without a screen; Direct3D 12 through vkd3d-proton on a software chip).

## The machine
11 TFLOP/s, about 4 GB for everything (5 GB is the wall), 3 cores = 6 threads: main, sound, 4 workers. Feature level 11.0, shader model 6.4, waves of 64 lanes, bindless tier 3. NOT there: mesh shaders, ray tracing, 16-bit shader types, enhanced barriers, **reading from an RWTexture** (write only; read through T2/T3; atomics only in buffers), saved pipelines. A pipeline takes .17 s on average there, so: at most 60 for the whole game, all made at the start. Never create a pipeline, a big buffer or a texture during play.

## Budget of one picture (16.6 ms; aim 14.5 on the chip, 8 on the main thread)
Chip, at 2176x1224 inside, put together to 3840x2160 (steps 1440, 1332, 1224, 1080, 900 by measured time): culling .5, sun shadows 1.4, g-buffer land .8, forest 2.4, things .8, corners (AO) .8, sun mask 1.0, light 1.5, sky and haze 1.2, effects, glass, water .9, putting together and upscaling 1.8, eye and colour .8, interface .3.
Main thread and workers, all together per step: minds and senses 1.8, robots 1.0, physics 2.0, posing 1.2, player and guns .4, the rest .6; recording the picture 1.0.
Memory: textures and models 2.4 GB, targets .5, packs in memory and game .6, sound .15.

## Rules
1. **Everybody owns a folder.** `src/<part>/` with `<part>.h` as its door; shaders in `shaders/<part>_*.hlsl`; tests in `tests/<part>*.cpp`. Do not edit another part's files; ask for a change through the notes file, or, if it is small, obvious and additive (one new function in a door), do it and say so in the commit. The doors may grow; what is declared there keeps working.
2. **The step** (60 a second, `src/game/game.cpp`) is the game; **show(part)** only moves pictures. The same seed gives the same game: no clock, no rand() in the step. Heavy work goes on `jobs::`; the step must fit its budget also with everything alive.
3. **No allocation, no locks, no file reading in the step or the picture** once the mission runs. Reserve at start.
4. Events (`game/events.h`) tell what happened; whoever cares reads them in the next step. An explosion, for example, is ONE event: physics pushes, matter breaks, player and minds are hurt, effects and sound follow, each by itself.
5. **Units**: metres, seconds, kg, joule, lux, nits, degrees C. Y up, right-handed, looking along -Z. Yaw 0 looks to -Z (north is -Z), positive yaw turns left. World as in the first version of the game: x,z = -1024..1024; van at (20,-315), farm at (-80,400).
6. Shaders: `bind.hlsli` (one table: T2, T3, TC, TA, BB; W2, W3, WA, WB), `frame.hlsli` (constants, packing), `mesh.hlsli`. Root constants b0 (24 numbers), b1 frame, b2 own pass. `NU(i)` when a table number differs between pixels. Compute groups 8x8 or 64. Depth reversed. HDR is pre-exposed. sRGB only when writing the last picture; textures of colour are BC7s.
7. MSVC and GCC both compile it: standard C++20 only, no GNU extensions, no `__attribute__`, no variable-length arrays, braces in nested initialisers, `(size_t)` where signs mix, no names that windows.h steals (near, far, small, min, max, ERROR, IN, OUT, interface, DrawText, PlaySound, CreateFile...). Files are UTF-8 without BOM.
8. Exceptions: none thrown by us. RTTI: only Jolt. `ASSERT` for our mistakes, `CHECK` for what cannot go on, `WARN` for data that is wrong: the game must go on with a grey box rather than stop.
9. Look: a photograph, not a game. True sizes, true brightness (sun 40,000 to 90,000 lux, overcast 5,000, dusk 10, moon .2), colours measured from real things (leaf litter is dull brown, not orange), imperfection everywhere, nothing perfectly clean, straight, new or evenly spread. Dim beats bright, matte beats shiny.
10. Interface: 5 % margin, readable from 3 m on a TV, no text that explains what one sees.
11. No real instructions for weapons, explosives, incendiaries, jammers or intrusion anywhere: names, comments, texts. Game abstractions only. No private data, no names of AI models, in any file.
12. Licences: only our own work, or CC0, CC-BY, MIT, BSD, Apache with credit in `data/CREDITS.md` (assets of the first version keep their entries in ../assets/CREDITS-*.md). `guns2` by whodoyouvoodooo must not be used.

## Data
`tools/cook.py` turns `../assets` and `native/data` into packs (`src/core/pack.h`); formats in `tools/lf.py`. What the first version made in JavaScript (trees, farm, places, land plan) is exported ONCE by tools under `tools/export/` into `native/data/` (compact, committed); the exporters are development tools, not part of the game. Names: `model/<name>.lfm`, `tex/<name>.lft`, `sound/<name>`, `data/<name>`.
