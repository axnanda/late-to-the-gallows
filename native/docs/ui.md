# The interface

**What.** Every screen is a plain function that asks and draws at once (`src/ui/*.cpp`). `ui::step()` runs once per picture, before the game's steps, and fills one list of quads on the processor; `ui::draw()` copies the list into this frame's memory and sends it as **one draw with one pipeline** at output size, after everything else. Under a menu the game gets only what the menu leaves (`ui::rest`): nothing in the van, feet only while the map, notebook or phone is up, buttons held while a menu closes count for nothing until they are let go.

**One quad** is 64 bytes: box, uv or centre, two colours, kind and texture number, three numbers, clip box. The vertex shader makes six corners from `SV_VertexID` (no vertex buffer, no instances of four corners: a wave of 64 lanes holds ten quads instead of one); clipping is `SV_ClipDistance`, so no state changes. The pixel shader works out a distance for each kind (rounded box, frame, letter, picture, line with dashes, arc, soft shadow) and turns it into one pixel of soft edge. That is sharp at 720, 1440 and 2160 lines alike without multisampling. Colours are mixed as the screen shows them, premultiplied.

**Letters.** `tools/ui_font.py` draws each glyph at 640 pixels per em, takes the true distance to the edge and stores it at 80 pixels per em with 8 pixels to each side: 551 glyphs of four faces with 4,862 kerning pairs, 2048 x 1216, BC4 with four levels = 1.65 MB. One channel is enough because the faces have rounded corners: at 4K a 60 pixel letter is off by less than half a pixel at its corners. Under 34 pixels letters get .06 pixel more weight.

**Counted** by `tests/ui.cpp` (it writes the numbers into its log; one quad = 2 triangles; one sample per pixel for letters and pictures, none for the rest; every screen is one draw)

|Screen|Quads|Triangles|
|---|---|---|
|In play, nothing going on|0|0, no draw at all|
|Pause|89|178|
|End card (no evening behind it)|135|270|
|Ask|269|538|
|Options|301|602|
|Credits|790|1,580|

Not measured yet: van board, map, notebook and phone with a real evening, and the words in play. The list holds 12,000 quads and counts what does not fit (`ui::lost()`, 0 in the test). The time on the console is not measured either.

In play nothing covers the whole picture (a full cover at 4K is .23 ms on this chip: 8.3 million pixels through the blending units); only menus do, and there the game stands still or the van does.
Memory: 2 MB letters, 1.4 MB still, 5.6 MB map, 750 KB list on the processor. No texture, pipeline or file is made after loading.

**For a television at 3 m.** Smallest text 25 units of 1080 (27 and more for sentences), margin 5 %, a further margin and size of words in Options, meaning never by colour alone, two colour sets for other eyes, focus always visible, everything reachable and leavable by pad: `tests/ui.cpp` walks through all screens.

**The title** looks at the real hill: when all is loaded, `game::showHill()` makes an evening of the last chosen difficulty, but only sky, ground and wood live in it (`game::hillStep()`), nothing is saved from it, and `ui::hillCamera()` drifts beside the van. Choosing the same difficulty begins that very evening (`game::takeHill()`), so nothing is made twice. "Go back further" lists the three evenings that are kept, the newest first.

**Looking at it without a chip.** `livefree --nogpu --start=title --see=8 --seefrom=7 --pace=8 --press=A,A,RB,...` writes the list of quads of every 8th picture (`see-00007.quads`) with the real evening behind it, `tools/ui_see.py OUT.png see-*.quads [--behind=picture.jpg] [--cols=2 --wide=960]` draws them by the rules of the pixel shader. `--bot=quiet --see=600` shows the words in play of a whole mission in seconds. The things that turn in the van are models, not quads: they are missing there.

**Files**: `data/ui/font.png`, `font.bin` (made by hand with the tool), `map.jpg` (drawn once by the first version from the ground's real heights: `tools/export/ui_map.js`), `credits.txt` and `licences.txt` (names, and the licence texts that must travel with the game; `tools/ui_credits.py`, which also writes `docs/CREDITS.md`, every list whole); `tools/cook_ui.py` makes the pack.

**Sources**
- C. Green, Valve: Improved Alpha-Tested Magnification for Vector Textures and Special Effects, SIGGRAPH 2007: letters as distances. https://cdn.akamai.steamstatic.com/apps/valve/2007/SIGGRAPH2007_AlphaTestedMagnification.pdf
- B. Bilodeau, AMD: Vertex Shader Tricks, GDC 2014: corners from the vertex number, data from a buffer. https://www.slideshare.net/slideshow/vertex-shader-tricks-bill-bilodeau/33085509
- Xbox Accessibility Guideline 101, text display: 26 pixels at 1080, 52 at 4K, scalable. https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/101
