# Post: from the lit picture to the screen

`src/post/post.cpp`, `shaders/post_*`. Input: the lit picture of inner size (1224 lines for a 4K screen, steps 900 to 1440), depth, motion. Output: the back buffer. 13 pipelines (10 compute, 3 pixel). Nothing is read from what is written (no typed UAV reads): history, lock and eye notes swap places every picture; only the byte buffer of the eye is read and written.

| Step | Size | Reads per pixel | Writes | What |
|---|---|---|---|---|
| prepare | inner, 2.66 M | 9 depth, 9 colour, 1 motion, 1 gather | 10 B | motion of the nearest of nine; hidden a picture ago (view distance expected against the farthest of four); thin ridges; smoke from hdr.a |
| put together | output, 8.29 M | 9 inner colours, 5 history, 1 lock, 2 notes, 1 motion | 9 B | samples weighted by distance in output pixels; box of the neighbours in YCoCg; locks for twigs and wires; at most 9 weights remembered (some 20 pictures), 2.2 in motion |
| glare | 1/4, then five halvings and back | 4, then 13; back 9 | 4 B | mixed, never added: 3.4 % of all light |
| eye | 64 x 36 groups | 64 samples each | small | 128 counters over 32 stops; light grid 64 x 36 x 32; afterimages 128 x 72; one group adapts |
| motion tiles | 1/32 | 144 | 4 B | fastest motion near each tile |
| near blur | 1/2, only when aiming or for a photograph | 5 + 44 | 16 B | three rings, near over far |
| film | output | 5 picture, 1 glare, 2 grid, 1 wide mean, 1 tile, 3 noise | back buffer once | lens, sharpening, local exposure, print, grain, dither |

Sum at 4K from 1224 lines: 53 M + 149 M + 116 M = 320 M reads, 27 + 75 + 33 = 135 MB written: 8 GB/s at 60 pictures. AMD measured FSR 2 (quality, to 4K) at 1.4 ms on an RX 6800 (60 units) and 2.0 ms on an RX 6700 XT (40 units, higher clock); the Series X lies between them, so 1.5 to 2 ms is to be expected for ours, which has two passes in place of FSR's five. **Not measured on the console.** Output of 1440 lines: 3.7 M in place of 8.3 M pixels, about half.

Memory at 4K: history 2 x 66 MB, locks 2 x 8, notes 15, motion 15, near distance 2 x 7, near blur 2 x 17, glare 6, grid .6: 230 MB. At 1440 lines out: 120 MB.

Why it is quick on RDNA 2: groups of 8 x 8 (one wave of 64), one store per lane at its own pixel; no groupshared except in the meter; small formats (R11G11B10 for glare, R8 locks); branches only on constants or on whole tiles without motion; the film is a pixel shader into the back buffer, so the screen is written once and stays compressed; noise from a 128 x 128 texture, because whole-number multiplications take four times as long.

Rounding: the chip cuts off when it stores small floats. History rounds by chance (blue noise), glare to the nearest step; otherwise a still picture gets darker every frame.

## The eye
Measured: mean of the stops between the darkest 12 % and the brightest 8 %, the ground counts more than the sky. Into the light 63 % in .4 s; into the dark the pupil gives 1.2 stops in 1.5 s, the rest comes with a time of 10 s. A place of 1 nit is shown one stop darker than by day, moonlight 2. If the brightest fortieth of the picture lies more than 2.3 stops over 1, a third of the excess is taken back, .75 of a stop at most; the upper cut is 89 %, so holes of the sky between trees do not make the wood dark. The first nine pictures after a cut are not adapted to but taken as they are (lamps, haze and mirrored light are gathered over several pictures; before, a scene began up to two stops wrong and took ten seconds to recover). Exposure happens on the chip in the same picture; the processor gets it two or three pictures later (`post::exposure()`) only to keep the numbers of the HDR picture in range.

For the first second and a half after a cut the eye also follows into the dark at once, and in the halls below it goes five times as fast as above (`eyeRate` in post.cpp). Before, a run or a loaded evening that began below stayed black: the first nine pictures were taken before the rooms had arrived, as daylight, and from there it crept down with a time of 10 s (by the formula 6.7 stops too dark at picture 15, 3.2 after five seconds). Worked out, not yet seen in a picture.

By day (sun and sky together over 400 to 5000 lux outside, `wet.w`) a dark room is shown .3 to .6 stops under grey, not as an evening, and the eye gets used to it three times as fast. At the wheel what is nearer than 1.8 m AND dark is lifted by up to 1.9 stops (`cabEv`; one read of the depth, only there); the wood outside is not touched. In the barn and the sheds (`farm::room`) .5 stops more by day (with .85 the faces of the men in there were white), a quarter of that in house and trailer: the meter sees the door and left the boards black. A moonlit night lies 1.65 stops under grey (2.7 before).
After dark the brightest fortieth of the picture counts more (up to 2.1 stops back): a torch, a fire or a lit wall is shown as it is and the dark round it is dark, not a white disc in grey.
Local exposure: what lies in deep shade is lifted up to a fifth of the way to grey by day (two fifths until the round of 24 December, 20:47: sun and shade in the wood were nearly alike), a third at night (in rooms a little more by day, a little less after dark, and rooms after dark are shown half a stop darker), what lies in the light is pressed by a fifth by day and half at night, each judged among what is about as bright (bilateral grid) and by the wide mean; only when bright and dark lie far apart; at night less than half.

By moonlight clouds and sky are as bright against the ground as at noon, and a night shown so looks like a dull day. So at night what is bright round about is pressed by .90 in place of .40 (never more than 2 stops: lamps and screens stay white), and what is under a few nits gets a cold blue tint.

Colour of the light: the meter divides what dull surfaces send back by their own colour (g-buffer; not the sky, not metal, not what is nearly black) and so knows the light that lies on the things in the picture (`post_meter.cs`). The eye follows it with a time of 1.4 s: half of the way between warm and blue, so an evening stays warm and shade cool, and 95 % of the way to green, where no light in nature goes (skylight and yellow grass together made white boards in shade cyan). By moonlight not at all (`post_eye.cs`). Until 24 December the number came from sun and sky of the whole place, wherever one stood. Cost: 147,000 samples a picture, 3 reads more each (depth, colour, misc), 3 numbers read once per pixel of the film. `--eyelog=1` prints what it sees.

The sun in the picture: its disc is held at 600 in the picture (its true light would be some 100,000), so the blurred glare hardly knew it and it stood in the sky as a small white dot. The eye looks at twelve points of the disc (clouds, leaves and walls cover it, evened out over 1/20 s); the film adds light round it that falls with the square of the angle: .8 x lux / (1 + degrees^2), about an eighth of what the human eye scatters (10 lux / degrees^2, CIE 1999), a good coated lens. About ten sums per pixel, only while the sun is in the picture.

When hours pass at once (the van's clock, held, a new evening) `render/frame.cpp` counts it as a cut, takes the brightness of the sky as the first guess for three pictures, and the light grid is made anew: its evening light was a thousand times brighter than moonlight and lay as an orange glow over the night.

## Sights
`src/player/sights.cpp` says where the line of sight lies on every gun, `post_sight.ps` draws what a telescope shows, the dot is drawn by the interface so that it stays sharp.
- Iron: the line goes through notch and post (points `sight` and `front`), not along the barrel. The eye stands 17 cm behind the grip (cheek on the stock), a pistol at arm's length, 46 cm.
- Dot: hangs far away on the line of the gun and is seen only while that line goes through the little window.
- Glass, small screen, heat: `look().glass` (0..1), `glassKind`, `eyeOff`, `scope`. While the eye is at the tube the camera goes with the barrel: the cross stands in the middle of the picture and the round goes there; the wandering moves the world, not the cross. Gun and near blur are left out. Dots under the cross stand two thousandths of the distance apart (20 cm at 100 m).
- Wandering turns the gun about the eye, so notch, post and round never part; recoil turns it about the shoulder.
- Proof: `lf_tests sight` fires every gun, right- and left-handed, and from behind over the shoulder.

Streaks of the open shutter take each pixel's own motion, not that of the nearest of nine: otherwise the background next to a near edge stays sharp in a fast turn and stands there like a hair.

## The print
l^a / (l^(a d) b + c) per layer, fitted to L* 2, 5, 17, 30, 50, 66, 82, 92, 95 for -4 to +4 stops (how a real camera falls and rises: `photo.md` of the first version). Each layer sees 12 % of the others before the curve, so bright colours go white the way film does; half of the turn of hue is taken back (evening sun does not become lemon yellow). The share of colour coming out is 1.0 since 24 December (1.10 x 1.02 before): grass whose light is 1.33 : 1 : .42 came out as 1 : .29 of blue in the middle tones and 1 : .21 in the dark ones, now .37 and .30 (worked out with the formula), and a contrast of 1.2 as on every screen makes .35 of it: wood, meadow and skin were painted, not photographed. Neutral: no tint in shade or light.

Chosen again on 23 December against AgX (T. Sobotka) and a fit of ACES, both read as numbers: AgX lifts the blacks and needs a second look on top, the ACES fit ends within two L* of ours. So the curve stayed; what changed is less lift in deep shade, lights pressed by .40, a little more colour. The pale pictures came from the light, not from the print: the light grid did not know the trees yet (docs/frame.md).

Single bright pixels: a point that stands alone no longer gets a lock in `prepare`, sharpening may only go 3 % of the room above the brightest neighbour, and a lone pixel under white is drawn towards its neighbours. Lamps and the sun on metal lie far over white and stay.

Teeth on the edges of trunks while walking (every second row kept what stood there before, because no sample fell near it): while things move such a pixel takes a smooth picture of the nine samples with a least weight (`join3`). Test world, 384 x 216 from 256 x 144, no photograph round it: standing 45.4 -> 45.6 dB, quick turn 40.8 -> 41.3, walking 40.4 -> 40.8, teeth 1.09 -> .99 of what the truth has.

Body camera: red and blue part a little towards the corners (2 reads more, only there).

## Tests
`lf_tests post`: 384 x 216 from 256 x 144, a photograph all round, 26 twigs, a moving ball, something close: distance to the truth (36 samples a pixel). `LF_POST=folder` writes pictures, `LF_LOOKS=1` all looks, `LF_SWEEP=abc` tries the numbers of the upscaler, `LF_PANO=file` 4096 x 2048 RGBA16F.

Measured on the software driver at 384 x 216 with a photographed wood (03:40 UTC): standing 33.8 dB against 26.0 for one picture simply made larger, turning and walking 29.7 against 26.3. The eye (run of 03:17 UTC, before the last change of local exposure, not repeated since): a grey wall ends at 110 of 255; eight times brighter it jumps to 223 and is at 139 after .7 s; ten times darker it starts at 24 and is at 37 after .7 s. Times on the console are NOT measured; everything above about milliseconds is counted or taken from AMD's own cards.

## Sources
- [FidelityFX Super Resolution 2](https://github.com/GPUOpen-Effects/FidelityFX-FSR2) (AMD, MIT): read in source: dilation, disocclusion, locks, rectification, length of the jitter row, times per card. No line copied; ideas credited in the shaders.
- [FidelityFX CAS](https://github.com/GPUOpen-Effects/FidelityFX-CAS) (AMD, MIT): sharpening limited by the room that the neighbours leave.
- Karis, *High Quality Temporal Supersampling*, SIGGRAPH 2014: squash before filtering, clip to the neighbours. (Slides known, page not reachable tonight.)
- Jimenez, [*Next Generation Post Processing in Call of Duty: Advanced Warfare*](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/), SIGGRAPH 2014: 13 reads down, mixed glare without threshold, streaks. (Read in extract.)
- [MiniEngine](https://github.com/microsoft/DirectX-Graphics-Samples/tree/master/MiniEngine) (Microsoft, MIT): histogram in groupshared memory, one byte buffer, exposure on the chip. Read in source.
- [Auto exposure and local exposure in Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine): percentages, speeds in stops (extract). Chen, Paris, Durand, *Real-time Edge-Aware Image Processing with the Bilateral Grid*, 2007.
- Test photographs: Poly Haven, CC0 (not in the repository).
