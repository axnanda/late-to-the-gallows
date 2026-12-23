# Drawing of all models: `src/render/res.cpp`, `draw.cpp`, `shaders/scene_*`

**In one line.** Everything given to `draw::add` lies in one table on the chip. Each picture only what changed is copied there; a compute shader decides for every view (picture, hands, sun maps) which objects are seen and how fine, and writes one draw per *part of a model*, however many objects share it.

## Path of a picture
1. `prepare`: rows of objects, bones, models, parts and materials that changed go up in one copy each (`scene_put.cs`, 64 rows per group). An object that has moved is sent once more when it rests, so its last pose is right and its motion is zero.
2. `scene_cull.cs`: one lane per object, one line of groups per view. Alive and wanted by this view (flags) -> ball against six planes -> size on the screen (under 1.2 pixels: not drawn, 1.6 texels in sun maps) -> box against the depth pyramid of the last picture, at the place where the object was then -> coarsest level whose error is under .8 pixel (1 texel in the sun) -> object number into the list of every part.
3. `scene_pack.cs`: counters into rows without gaps, one list per kind (solid, two-sided, cut-out) and view, with a count.
4. `gbuffer`: hands first in depth .9 to 1 with their own angle and near plane (2 cm), then the picture: at most 6 indirect draws. `shadow`: at most 3 per map. `glass`: chosen and sorted by the processor (few).
- The vertex shader reads everything itself: number of the point -> 28 bytes; `ROW`, one number per instance from the input assembler (object | part << 15) -> object (128 bytes) -> up to 4 bones, now and in the last picture.
- **Fallback.** `--cpucull` (or a line in options.txt) does steps 2 and 3 on the processor and draws one by one, with the same shaders. The game also begins like this: it draws a box with an indirect draw into a 32 x 32 map, reads it back, and lets the chip take over only if the box is there. If the program dies in that very moment, the next start does not try again (`indirect.txt`).

## Why it is quick on this chip
- Vertices are fetched in the shader: AMD advises it for indirect draws, and RDNA has no other vertex fetch anyway. No vertex buffer changes, no pipeline changes between models: 10 pipelines for everything.
- One draw per part instead of one per object: thousands of props become a few hundred draws; the command processor is never the limit. A row holds nothing but the draw (20 bytes, `gpu::DrawRow`): no root constant changes inside a call, which the command processor runs fastest; what an instance is comes through one stream of numbers (`GfxDesc.rows`, `c.rows`, `c.drawRows`). This form is also the plainest one a driver can be asked for.
- Groups of 64 fit the 64-lane waves; no reads from textures through unordered views; no 16-bit types.
- Solid things have no `discard`: depth is tested before the pixel shader runs. Holes only in the cut-out list. Their edge is one pixel wide and dithered over time (`holeAt`), mips keep the covered share (tools/lf.py), so far wire and leaves neither vanish nor crawl.
- The hands are nearest and drawn first: what they cover costs nothing afterwards.

## Counted costs
| What | How much |
|---|---|
| Rows of an object | 128 bytes; 4 MB for 32,768 |
| Lists, counters, draw rows of 12 views | 12.6 + 1.6 + 7.9 MB |
| Bones | 48 bytes each, two sets: 3.1 MB for 65,536 |
| Geometry made while playing | room for 2.5 M points and 5 M corners: 90 MB |
| Cull | per object and view about 180 operations, 256 bytes read; 3,000 objects x 6 views = 18,000 lanes = 280 waves: under .05 ms [counted] |
| Pack | 1 lane per part row and view |
| Point | 28 + 32 + 128 bytes read (caches hold the last two), about 120 operations, 2 x 4 bones for skinned |
| Pixel | colour, normal, surface: 3 reads at up to 8x; + detail nearer than 12 m; 64 + 8 bytes from tables; noise only where wear, dirt, mud or soot is |
| Written | 5 targets, 24 bytes per pixel with depth |

## Measured (software chip, 4 busy processors: only good for right or wrong, not for the console's speed)
- Heads of 669 models and 628 pictures: 1.2 to 2.2 s (24.4 M corners, 5.1 M points, 1,046 MB of contents, which follow in the background). Everything there after 8.4 to 10.7 s, 1,241 MB on the chip.
- A row with a root constant drew nothing on this chip; a row with nothing but the draw did (228 of 1,024 points of the test map). The game found out both by itself.
- Yard with 166 objects: 256 part draws seen, 46 k triangles, culled on the chip. Yard with 2,000 more: drawn on the processor path.
- Not measured yet: the console. `--times` there shows "rows", "cull", "things", "sun".

## Rules for users
- Vertex colour: white = nothing. r baked occlusion, g wear, b clean 1 .. 0 dirty and mossy, a lightness of this one board.
- Pieces: points in the piece's own frame, `rest` and `draw::piece` in model space; a child that was never placed follows its parent.
- `Still` things that move, come or go make the cached sun maps be drawn again (`scene::rowsChanged`).
- No mirrored scale (negative numbers).

## Sources
- AMD, [RDNA Performance Guide](https://gpuopen.com/performance/): indirect draws, vertex fetch, waves, root signature order.
- AMD, [RDNA 3: beyond the current gen](https://gpuopen.com/presentations/2023/RDNA3_Beyond-the-current-gen-v4.pdf): what may stand in a command signature.
- U. Haar, S. Aaltonen, [GPU-Driven Rendering Pipelines](https://advances.realtimerendering.com/s2015/aaltonenhaar_siggraph2015_combined_final_footer_220dpi.pdf), SIGGRAPH 2015: culling on the chip, depth of the last picture, lists per view.
- I. Castano, [Computing Alpha Mipmaps](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/): keeping the covered share.
- C. Wyman, M. McGuire, Hashed Alpha Testing, 2017 ([NVIDIA](https://research.nvidia.com/labs/rtr/tag/alpha-testing/)): noise instead of a hard edge.
- Microsoft, [Indirect Drawing](https://microsoft.github.io/DirectX-Specs/d3d/IndirectDrawing.html).
