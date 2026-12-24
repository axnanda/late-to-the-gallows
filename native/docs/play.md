# Camera and pace

**Steps and pictures** (`src/game/pace.h`). The game steps 60 times a second and runs a little ahead of the picture, never behind it: at even 60 or 30 pictures a second a picture shows the newest step itself, at uneven rates a mixture of the last two. Before, the remainder of an even rate was 0 and every picture showed the step before the newest.

**The camera in numbers** (`tests/view.cpp`, "camera:"), the same test with the old and the new code:

|60 / 30 pictures a second|Before|Now|
|---|---|---|
|The picture turns after the thumb, in pictures|2 / 1|1 / 1|
|Dip after a hop, mm|80 / 78|47 / 47|
|Still again after the ground, s|.58 / .53|.35 / .33|
|Two steps are alike (1 = a perfect wave)|.71 / .71|.65 / .66|
|Van at 14 m/s: the car nods at 3.4 degrees a second, the picture at|2.7 / 2.7|2.1 / 2.1|

The stick: dead zone .11, curve .30 r + .70 r2, 172 degrees a second at the rim, up to 1.6 times that when it is held right out for a third of a second, never with a sight at the eye; 28 % slower with the sight up. What the thumb asks for is reached within two or three steps. In the car the eyes come back to the road .9 s after the stick is let go.

**The start.** `mission::ways()`: two places near the farm where the van waits (`Way::van`), and six long ways from the summit. Every evening, every next night and every new try begins near the farm: "West road", 84 m from the fuse pole, or "Log landing", 44 m from the drones' pads when the power was already broken the night before. The summit has to be chosen on the board. `mission::goal()` is the place that the line at the top of the picture points to; `now().aim` is what it says.
