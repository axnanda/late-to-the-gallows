# Effects (src/fx, shaders/fx_*, tools/fx, data/fx)

One pool of 65,536 particles on the chip, ten pipelines, one book of pictures, one sheet of marks.

## What happens in a picture
| pass | what | counted |
|---|---|---|
| births `fx_spawn.cs` | one dispatch per burst (at most 256 a picture); places come from two rings kept by the processor: 8,192 soft, 57,344 hard | 64 B per particle, no counters, no locks |
| life `fx_sim.cs` | only blocks of 64 that still hold somebody (list made by the processor) | 1 group per block; pool 4 MB |
| order `fx_sort.cs` | bitonic, 1,024 to 8,192 numbers of 32 bits (19 bits depth, 13 place) | 1 dispatch for 1,024; 4 for 2,048; 8 for 4,096; 13 for 8,192 |
| marks `fx_decal` | boxes in the g-buffer before light, ring of 2,048, the processor drops what is under 1.2 pixels | 12 triangles, 3 looks per pixel |
| half depth `fx_half.ps` | nearest / farthest of four in turn (chess board) | 4 loads per half pixel |
| smoke, fire `fx_soft` | half size, RGBA16F, premultiplied, sorted | 2 triangles; 4 looks + 1 load per pixel and layer |
| back to full `fx_merge.ps` | smooth where depth is smooth, else the neighbour of the same depth | 1 look + 5 loads |
| sparks, chips, leaves, drops `fx_hard` | full size, shapes from arithmetic, no texture | 2 triangles, 0 looks |
| rain `fx_rain.vs` | no memory: place = f(number, time) in three boxes round the eye ; dry under the 12 nearest roofs and in the player's car (12 box tests per corner) | 2 triangles x 9,000 x rain |

Nothing runs when nothing lives: no soft block = no sort, no half depth, no merge.
**No indirect draws.** `fx_soft` and `fx_hard` are drawn with a length the processor knows (living blocks x 64); the vertex shader asks the counter and puts what is not in use outside of the picture. The console never sees an indirect draw of ours.
**Nothing is new at the first shot.** During the first 12 pictures every pipeline of the effects is used once with a grain nobody sees; the cases (guns/cases.cpp) lie ready from the start.
**Every number is looked at by its bits** before it goes to the chip (`fine()` in fx.cpp): what is no number is not drawn.

## Why it looks real
* **Books are simulations.** `tools/fx/fluid.cpp` moves hot air on an 88 x 88 x 88 grid (stable fluids, corrected advection, kept whirls, swelling where it burns) and stores for each of 64 pictures how much light from six sides comes out towards the eye, plus opacity and heat. So smoke has a lit side, a dark side and a glowing edge against the sun, from any direction and from any lamp.
* **Light per particle, not per pixel.** `fx_sim.cs` sums sun (with four looks into the sun map), sky, ground and every lamp near into six colours along the picture's own axes; the pixel only does six multiply-adds. The number of lamps costs nothing per pixel. A muzzle flash or a fire is a lamp, so it lights its own smoke.
* **Restraint.** A flash lasts 1 to 2 ms, so two pictures at most (one could be missed at 30 a second), its light at night is a third of the true one (more is a white screen, many times a second with an automatic), and by day it is small and pale; what one sees by day is gas and dust. Sparks fly .5 s, not 3.
* **Wind** is the same as everywhere (constants `wind`), smoke takes 80 to 100 % of it.
* **Marks** change colour, shape and roughness before the light, so they are lit like the wall they are in. They stick to cars and loose things (stored in the frame of the body).

## Why it is quick on RDNA 2
* Groups of 64, buffers only (no typed reads from textures that are written, which the console lacks), work gathered so that one barrier separates births, life and sort.
* One indexed draw with one instance for thousands of quads, not one instance per quad: vertex waves are full.
* Smoke is a quarter of the pixels; RGBA16F with blending runs at half rate on RDNA 2, so the number of layers is what costs. 1224 lines inside: half size = 1088 x 612 = .67 M pixels; one full layer = 2.7 M looks.
* Texture steps are chosen per particle (no derivatives, no aniso). Books: BC7, 6 layers of 2048 x 2048 with steps = 32 MB; marks 11 MB; targets at 2560 x 1440: 11 MB; buffers 8 MB.

## The game side (fx.h)
`burst()` once, `source()` for what goes on (fires, chimneys, exhausts), `tracer()`, `mark()`. Shot, Hit, Blast, Broke and Noise::Splash are answered by themselves: do not call burst for them again. `smokeBetween(a, b)` uses up to 256 soft balls that move with the same wind; it is the same every time for the same seed.
What a shot does (src/fx/shot.inl, guns/gas.cpp): the FIRE is one star that faces the eye and one to six tongues, never the same twice: `mouthOf` reads from the gun what sits on its muzzle (bare: a tongue ahead; flash hider: a small star of prongs; brake: two sheets to the sides; wide mouth; gap of the revolver: also out of both sides of the drum; can: none; tube: ahead and behind) and `flash()` emits for it. fx_hard.ps works the shapes out (no picture read), they live two pictures at most, and the lamp that goes with them lights hands, gun, ground and gas. At the player the fire stands before the gun as it is shown, kick included. The GAS is a fast thin jet and a cloud; looks with the flag `Shred` are stretched along their way and torn by one noise of the world (fx_soft.ps `tear`), so that grains which overlap share their holes and are one body and not balls: small and young fine shreds, grown wide ones. A brake blows to the sides, near the ground it lifts dust and leaves. With automatic fire each shot gives fewer grains (tests/fx.cpp counts them). After a burst a thread of smoke rises from the warm barrel and hot air bends what lies behind it (fx_heat.ps). How much smoke belongs to the powder (`smoky`): modern rifles 3 grains of cloud, the old hunting guns 7. The lamp of the flash counts .3 for torn gas, or the gas right before the muzzle is a white lump. The flash and smoke of somebody else grow with his distance (up to 5 and 2.2 times) and stay a picture longer; a third of his rounds glow. A HIT: earth ONE torn jet (`HitJet`, two pictures of the book of thrown earth, slim, each of another width and lean, torn by the noise of the world into strings and grains that fall) with clods and a low skirt of dust, water the same as a white column (`WaterJet`), out of walls a thin jet that is gone in .4 s (`Spout`), wood pale splinters and little dust, steel a white star, sparks and embers, stone and brick chips and dust of their own colour, glass splinters, flesh little. The jet is drawn larger far off. A round that passes the player within a few metres leaves a streak (`Whizz`, sent by guns/flight.cpp) and a pale arc in the picture towards where it came from (ui/hud.cpp `passed`).
Pictures: `play --start=play --fx=blast|ball|fire|screen|smoke|hits|shot|leaves|steam|marks|bottle|burner|puddle|hay|drum --fxat=METRES`; `--fx=hit --fxon=earth|water|wood|board|brick|rock|metal [--fxj=JOULE]` shows one hit once.
`hdr.a` keeps how much of a pixel is effect (0 = none): the upscaler trusts old pictures less there.

## Sources (ideas, no code taken)
* Six-way lighting: Unity, "Realistic smoke lighting with 6-way lighting in VFX Graph", 2023 https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph
* Depth collisions and sorting on the chip: AMD GPUParticles11 https://gpuopen.com/learn/gpuparticles11-directx-11-sdk-sample/ ; G. Thomas, "Holy smoke! Faster particle rendering using DirectCompute" https://www.slideshare.net/slideshow/holy-smoke-faster-particle-rendering-using-direct-compute-by-gareth-thomas/35656271
* Half size and nearest depth: J. Jansen, L. Bavoil, "Opacity Mapping" 2011 https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/OpacityMappingSDKWhitePaper.pdf ; I. Cantlay, GPU Gems 3 ch. 23 https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles
* RDNA performance guide https://gpuopen.com/performance/
* How long a flash is seen (visible part 1 to 2 ms): https://arxiv.org/pdf/1410.6025
* J. Stam, "Stable Fluids" 1999; A. Selle and others, "An unconditionally stable MacCormack method" 2008; R. Fedkiw and others, "Visual simulation of smoke" 2001 (the simulation of the books)

## Fire, bright things at night (added)
* `fx_soft.ps`: glow of a fire is `heat^1.5` with a colour from red over orange to pale yellow; a ball of fire cools from its folds inwards (`exp(-frame * .019)`), so orange breaks through black soot. All smoke and fire stops softly at 6 times white (`o / sqrt(1 + (top / 6)^2)`), or at night a flame is a white rectangle.
* At night the lamps of a blast are 3 % (flash) and 1.5 % (ball) of the true strength: the eye is wide open and the true light made the whole picture white.
* `fxHalf.xy` is the half size that is drawn, `fxHalf.zw` one over the size of the TEXTURES, which are made for 1440 lines. `fx_merge.ps` has to use both: before, all smoke was taken from the wrong place as soon as the picture had fewer lines than its targets.
* A blast blackens walls within 2.3 m times its size (5 rays, once per blast).

## Holes, dents and craters (wounds.cpp, wounds.hlsli, scene_torn.*)
* A hole is no picture on top: the shader looks down the channel of the round and leaves the pixel out where it comes out at the back. The rim is bent (in at the entry, out in petals at the back), paint jumps off, the sheet gives way far round it. Kinds: sheet, wood, stone, thick steel, soft, glass. Two holes in a sheet that lie close tear into one.
* They are kept in the rest space of what carries them (part of the farm, board of matter, thing, car, limb of a machine) and go along when it falls. At most 3072; then the oldest goes.
* Counted cost: one buffer of about 0.65 MB; the table is written again only when something changed. Only objects with holes (at most 256 in view) are drawn with the second pipeline; there a pixel reads at most 8 cells and 20 holes, everywhere else nothing is added. Not measured on the console.
* Not there: the maps of the sun do not know the holes, so no spots of light fall through them onto the floor.
* `--shots=gun,x,up,z,tox,up,z,second[,n[,spread]];...` fires for a picture without a player; it works in the lines of `--places`, too.

**What this costs, counted and not measured on the console:** one shot has 2 to 9 grains of fire (full size, one look each into nothing: worked out, 32 hashes, for two pictures) and up to about 25 soft grains (the torn ones four calculated noises, 32 hashes, more than before), together at most a tenth of the half-size picture one to six layers deep: that is about .35 million half-size pixels at 2160 x 1224 for .3 s, one look into a book each (the flash none). Hot air: two draws in a rectangle of at most an eighth of the picture, half size and full size, 1 depth + 1 colour + 4 calculated noises; only while the barrel is hot, and not when `Options::fine` is 0. One pipeline pair more (fx heat, fx heat back), used once in the first pictures like all others. Nothing new is allocated: the bent picture goes into the smoke's own half-size target, which is free by then.


## Fire and blasts, made anew (tools/fx/blaze.cpp)
* **Three books of the four come from `tools/fx/blaze.cpp`** (`flame`, `ball`, `earth`; 64 pictures of 256 x 256 each; two to four minutes on two threads), then `tools/fx/books.py`, then cook `fx`. The puff stays with fluid.cpp. The pack grew by 11 MB (one book more), the picture book in memory by the same.
  * flame: points of gas leave the rims of patches on the ground, climb ever faster, are drawn together and shaken by whirls. How long a point burns belongs to where and when it left, so the ends stretch into tongues that tear off.
  * ball: fuel and soot as points thrown out in fists, stirred, painted into a grid and lit there. The skin cools first, orange is left in the folds. It has no up and down: it may be turned.
  * earth: three million grains on true paths (drag and weight worked out, no steps) in 34 jets of fifteen threads each, so it is a fan of spikes; a quarter of it is dust that hangs. Its first pictures lie closer in time (time = picture^1.6, played back with k^.625 in fx_sim.cs). Its foot is the foot of the picture.
* **Flames stand on what burns.** `fx::lick(pose, half, high, dt)` is called ten times a second for each single flame of src/matter/fire.cpp: things, boards of a building, a square metre of leaves, a puddle. The source `Flame` of a whole fire (perSecond 0) is then only its light and the nearest light of the smoke. All fires together share 120 flames a second (about 140 live at once); when more is asked each gets its share and the flames get larger.
* A flame picture lives 1.12 s x sqrt(size), starts anywhere in the first third of the book and plays quicker when small. The wind leans it over.
* **A blast** (`blast()` in fx.cpp) looks at where it happens. In the ground: spikes of earth (`EarthJet`), arms of dust, clods, a dust ring close to the ground, a third of a second of dirty fire. Fuel (fire > .25): ten balls that roll and climb and turn black, black smoke. In the air and small: metal bits, a puff. Counted for 1 kg: about 130 soft grains, for .3 s of them 12 cover more than a tenth of the picture.
* The smoke of a fire (fx_plume.ps) has one look more into the noise per step: whole billows stand out or are missing, so its outline is no tube; black and brown near the fire, grey higher up; its steps are scattered with the blue noise.
* A lamp wider than 15 cm (a fire) lights over small bumps and throws no contact shadow (light_shade.cs): one point close to the ground drew black stripes.
* Hot air also over the three nearest fires (`fx_heat.ps`, height in the constants), only within 45 x their size. Two draws each in the rectangle over the fire.
* `--burn=x,up,z,radius,second;...` sets on fire what lies there, for pictures.

For pictures of a fire: `--burn=x,up,z,radius,second/...` sets on fire what lies there and shows it as it is after 25 s; `--wreck=pickup,fire=.7,at=X:Z:YAW` is a burning car. When a list of places jumps from night to day with the same camera the picture is black for seconds: that is the eye (afterimage of a whole bright field), no fault of the fire.
By night the one look into the smoke that shapes it goes towards the fire instead of the sun.

## Fire at night: why it was pale, and what is where now
* The film turns everything far over 1 to white. So a flame is held near 1 (`gl / 1.9` in fx_soft.ps): orange body, deep orange ends, yellow only where one looks through much of it; and it covers the flames behind it (alpha) instead of being added to them.
* The eye gets used to the colour of a lamp (post_eye.cs): at night it goes only a quarter of a stop towards firelight. Eyes in the dark see little colour (post_film.hlsli, `rods`): firelight is left out of that. Both made flames, faces and walls chalk.
* Soot lit by its own fire is held down (fx_sim.cs, all six colours of a grain together), coals and embers too: they were white squares.
* The smoke column (fx_plume.ps) spends its steps only on those of 32 pieces of the ray in which there is smoke. The number of steps is the same as before.
* A puddle burns with several flames side by side, at most .9 m + 1.5 x its half width high; no single flame is planned higher than 3.6 m.
* A charge: spikes 12.5 m x cube root of kg (below 1 kg: square root), 5 to 28 big clods whose way is worked out by the processor as well (at most 100 steps each, once), so dust jumps up where they come down; they bounce. Dust ring and dirt are torn by the noise of the world (32 hashes a pixel). Counted for 1 kg: about 190 soft grains before the clods land.
* Pictures: `--fx=bottle|burner|puddle|hay|drum` does what the game does with a thrown bottle, the brush burner, spilled fuel, three bales and a drum.

## The world reacts and moves (src/fx/world.inl)
What nobody has to call: it listens to Shot, Hit, Blast, Broke, Noise (Step, Fall, Splash), to lamps that die and lines that are cut, to cars, rotors, wounds and the weather.
| what | how | counted |
|---|---|---|
| **pushed air** (`push`, `fxPush`) | twelve balls of moving air: cars, rotors, blasts, muzzles, landings, an open door in the draught. All particles feel them; leaves that lie there wake up and fly again | up to 12 distances per living particle, once a picture |
| **steady lamps** (`spotAt`) | the ten strongest near by light smoke, dust, steam, drops and rain, with the shape of a torch or a headlight and cut by the shadows of the twelve lamps that have maps (shaders/lamps.hlsli); they shine strongest when one looks against them | 10 per particle, 1 look into a shadow map each where the lamp reaches; rain without shadows |
| **dust that hangs** (`haze`, looks HangIn, HangOut, Roll) | flag `Shaft`: the sun is asked for in every pixel, so beams of doors and boards stand in it; flag `Coarse`: tears of half a metre in the world, not in the picture. Under a roof the wind counts 3 %, and the next open door draws it out | one read of the sun map more per pixel of these grains; 1 to 9 grains a time |
| **collapse, tremor, trickle** | a wave along the floor, splinters, a dusty floor; the eyes shake (`player::kick`), the controller too, dust runs out of the ceiling above him for some seconds | at most 40 threads, one ray each |
| **blast in a room** | paper flies up in offices and houses, chaff in the barn; in the halls under the ground ten places of the ceiling trickle one after the other for three seconds. Under the ground there is no wind, no meadow to lie on, and his eyes count as used to the dark (`soilAt`, `eyeBelow`, `landOver` in fx_sim) | at most 110 small ones, once per blast; one look into the height map per living particle |
| **current** (`shortOut`) | bolts worked out in the pixel (fx_hard.ps `bolt`), a blue light for two pictures, fine sparks that go out at once, heavy ones that hop | 16 at once |
| **water** | crown, ring, sheets that tear, fog behind wheels; drops from eaves and crowns while it is wet, at the same few places in halls under the ground | one ray a drop |
| **soles** | who comes out of water, mud or blood leaves prints on hard floors, paler from step to step; wet ones dry in 90 s | one ray a step within 26 m |
| **blood** | haze and strings at the hit, drops where he goes, a pool that grows for 26 s where he lies | 24 people |
| **soaking cloth** (`soak`) | a wound of kind Blood in the table of wounds.cpp: it lies in the pose the clothes were cut in, creeps outwards for half a minute and runs down as he stands now; ten a man | the shader for torn things draws his clothes from the first hit on; per pixel only the blood in its own 25 cm cell |
| **wheels** (`wheel`) | by ground: spray and sheets, clods of mud, dust that rolls, leaves in the wake, smoke of tyres | |
| **air** | leaves that run in gusts, whirls, mist in hollows at dawn and dusk (flag `Lies`), moths at lamps, gnats in the last sun (fx_air.vs, no memory), breath | mist: at most about 50 grains |
| **lens** (`splat`) | mud on the lens of the body camera, rain washes it off | 3 cells a pixel, only then |

**Marks without a picture** (`Mark` from 10 on): prints, drops, wiped blood, pools, glass on the floor, wet spots, plaster, mud, oil are worked out by `own()` in fx_decal.ps.hlsl from their number; no two alike, no pack needed.
**Places that live by themselves:** a spot of the farm whose name begins with `fx.` and whose kind is drip, leak, steam, arc, dust, grind, flies or barrel.
Pictures: `--fx=haze|roll|arc|grind|splash|glass|mist|blood|wheel [--fxon=water|mud|leaves]|steampipe|down|prints`. Dust needs time: `--dt=.066`.
Nothing of it is saved: it is only seen.

## The cloud of a blast is one body (src/fx/boil.cpp, shaders/fx_boil.*)
Before, a blast was some twenty flat pictures: from the side one saw lumps, high up they drifted apart. Now each blast is ONE volume, worked out in the shader and marched at half size like the smoke of a fire:
* **Form** (`formAt`): a cap that is a ball at first and then a thick ring, a stem, a skirt of dust along the ground whose rim runs outwards. Slow sines bend it, so no two are alike. `boil.cpp` moves it: thrown out to three quarters in a tenth of a second, rises, takes the wind, takes in air and gets thinner.
* **Folds**: three looks into the noise of the clouds (64 cubed, two channels). The cap reads them in the coordinates of a ring that turns with `heat.y`, so it rolls over itself; the stem's climb, the skirt's run outwards. Where two parts meet, chance picks one place to read (blue noise, evened out over pictures); mixing the places made stripes.
* **Light**: sun with one look towards it (this fold, then the body), sky, ground, steady lamps near by (looked up once per cloud). Fire is deepest where a fold goes deep: the skin is soot first, orange stays in the folds, `heat.x` falls and it closes.
* **In a room** the marched box is the room (turned with it): dust fills it to the walls and never passes them.
* `Boil` says it all: how wide, how long it burns, how much earth is in it. `blast()` fills it for a charge, for fuel and for something small in the air; `collapse()` for what falls under the open sky and weighs over 220 kg. Blasts within a quarter of a second side by side are one cloud.
* Counted, not measured on the console: at most five clouds, 16 to 34 steps by how much of the picture they cover (up to twice as many short ones through nothing), 3 looks a step in the body and 2 towards the sun. A cloud that fills half the picture: about .33 M half-size pixels x some 12 steps with looks x 5 = 20 M looks. Grains saved: some 40 large soft ones a blast.
* Pictures: `--fx=blast|ball|drone --fxat=METRES`; in a list of places `pass=SECONDS` lets time go by without pictures (then grains stand still, the cloud goes on).
* What the light of a blast may do to dust (fx_sim.cs): held at 1.5 times its own colour, before it was four times: white lumps with hard edges in a room.
* The gas of a shot begins when its fire is over (.03 s): it used to hide the fire. Thin gas is drawn out into sheets and threads (fx_soft.ps, `sheet`).
