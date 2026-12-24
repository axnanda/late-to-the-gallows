# The ground (src/land)

What it does: answers for everybody (height, normal, what lies there, water, roads, rays, craters, stains) and draws ground, hills to 14 km, stones and walls, brooks and ponds.

## Data
- `tools/export/land.mjs` + `land_pack.py` take the land of the first version (USGS 3DEP heights, public domain, with our own brook beds, ditches, yard) to `data/land/*.xz` (6 MB). `tools/cook_land*.py` make `land.pack`.
- 2049 x 2049 heights at 1 m, 769 x 769 at 36 m for the far hills, maps of kinds at 1 m, signed distance to the road at 2 m, the farm yard at .25 m, 47,785 stones, 10 brooks, 4 ponds.
- Ten scanned grounds (Poly Haven, CC0) at their true size, 1.3 to 3.15 m a picture, and two floors of leaves of our own (layers 0 and 2, 2.0 m): `tools/export/land_litter.py` lays 4,600 leaves of maple, oak, beech and birch one on the other, each resting on what lies there, curled, faded; colour, normal, height and shade in the gaps come from that heap. The scans that lay there before showed leaves of other trees in pale scraps.
- Hills beyond the map (`hills()` in `land.ps.hlsl`): crowns of bare hardwoods, oaks, beeches and conifers worked out per pixel, two sizes of nine squares, no pictures of trees; counted 5 reads and about 300 sums a pixel, only for pixels beyond the map; `land.vs` lifts the far ground by the height of the wood.
- Hoar frost on grass and open ground from `wet.w` (clear, still night below about 1 degree).

## Questions
`height()` reads one float map with bilinear weights (the same numbers PHYS gets). `ray()` walks a pyramid of lowest and highest heights. Craters and stains are kept as a short list, so a saved game stays small and comes back the same.

## Drawing
1. **Ground.** 12 rings round the eye, 8 x 8 tiles each less the hole, a tile has 32 x 32 cells; cells .0625 m at the feet, twice as wide in every ring, 14 km out. One index buffer (6144 corners), one instanced draw, 16 bytes per tile. The vertex shader reads the height map (cubic up to .5 m cells, so slopes have no edges), adds small shape no map holds (lumps under the leaves, tussocks, ruts, holes) and slides every second point onto its neighbour towards the edge of its ring: no cracks, no popping. Idea: Losasso and Hoppe, geometry clipmaps; Asirvatham and Hoppe, GPU Gems 2 chapter 2 (constant index buffer, heights as a texture, blend at the edge).
2. **Skin.** Maps of kinds + torn edges by noise give 12 weights; only layers that can still show are read (two pictures each), blended by the height of their grain, so gravel stands out of mud and leaves lie in hollows. Against repetition a slow noise picks turn and place of each picture and only a narrow band reads twice (after I. Quilez, texture repetition, third way; M. Mikkelsen, hex-tiling, shows the dearer one). Steep rock is read from the side. Slow changes of tone, damp, puddles that fill the low grain first, stains.
3. **Stones.** 45 shapes in three grades. The processor walks 32 m squares, picks the grade by size on the screen and hands over one list; plain instanced draws (no indirect ones on this console).
4. **Water.** Ribbons and nets; light lost on the way through by colour (brown forest water), mirror of the sky where trees leave it open, two-phase flow for the ripples (A. Vlachos, water flow in Portal 2), foam, leaves at the edge.
5. **Sun maps.** The same rings, coarser: cells of at least three texels of the map.

## Why this is quick on the Series X
- No tessellation, no mesh shaders, no typed reads from writeable pictures, nothing indirect. RDNA culls about 4 triangles a clock before the pixel shader and dislikes triangles smaller than a few pixels (GPUOpen, RDNA Performance Guide): cells grow with distance so that a cell stays about 9 pixels wide at 1440 lines.
- Tiles are cut away on the processor with the lowest and highest height of each square.
- A normal place reads 3 maps, 4 noises and 2 to 3 layers x 2 pictures.

5. **Wet or dry.** Dry ground is dull: roughness .84 and more (rock .70), never a mirror. Rain does three things, one after the other: the ground drinks and darkens (`wet.x`), water stands in hollows and ruts (`wet.z`), and while `wet.x` is over .55 a thin film lies on it. `ready()` in `light.hlsli` keeps rough things (bark, boards, leaves, earth) from becoming mirrors when wet: roughness .56 at the least; only what is smooth when dry, and puddles, mirror. That also saves the search for mirrors (over .34 none is made).

6. **Heaps and hollows.** Leaves and thatch have light and dark of their own and a slope for the light at 0.8 and 2.7 m, to 70 m: three times two reads of the small noise, only there. **Rings** of rain drops on puddles: two sheets of 18 cm squares, sums only, only in standing water within 24 m while it rains.

## Counted (04:13, camera in the wood, 65 degrees high)
- Ground 217 tiles = 444,000 triangles in one draw; stones 369 = 166,000 triangles; water 79,786 triangles in 498 pieces over the whole map. 7 pipelines and 1 compute shader.
- Memory on the chip: heights 16 MB, normals 21, colours 17, reliefs 17, kinds 2 x 5, stones and their skins 25, stains 16. In the pack 101 MB. Since the ground is cooked at 2048 (`LAND_TEX`, was 1024): colours and reliefs 70 MB each, the pack 210 MB.
- Never measured on the console: the budget of 1.0 ms is a plan, not a result. If it is missed: draw the ground AFTER the wood (frame.cpp), fewer layers past 60 m, rings from .125 m (CELL0).

## Sources
- F. Losasso, H. Hoppe 2004, https://www.hhoppe.com/geomclipmap.pdf
- A. Asirvatham, H. Hoppe 2005, https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry
- AMD, RDNA Performance Guide, https://gpuopen.com/performance/
- M. Mikkelsen 2022, Practical Real-Time Hex-Tiling, https://jcgt.org/published/0011/03/05/
- I. Quilez, Texture repetition, https://iquilezles.org/articles/texturerepetition/
- Skins: Poly Haven (CC0): dry_decay_leaves and rocky_trail (Amal Kumar), forest_leaves_04, forest_leaves_02, brown_mud_03 (Rob Tuytel), leaves_forest_ground (Dario Barresi, Dimitrios Savva), forest_leaves_03 (Rob Tuytel, Dimitrios Savva), withered_grass, grass_ground (Charlotte Baglioni), river_small_rocks, forest_ground_04 (Rob Tuytel, Rico Cilliers), rock_boulder_dry (Dimitrios Savva, Rico Cilliers). Heights: USGS 3DEP (public domain).
