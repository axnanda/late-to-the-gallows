# matter: things that break, burn and are used

Door: `src/matter/matter.h`. Files: `kinds.cpp` (what exists: one line per thing), `shapes.cpp` (its picture and solid), `things.cpp` (the pool: hits, breaking, hands), `fire.cpp`, `joins.cpp` (tie, nail, hang, light, cut, pour, wedge; traps, nets, nooses), `frame.cpp` (buildings), `farmlink.cpp` (the farm's buildings, mast, crates), `ask.cpp` (wishes in words: answers "Not yet.").

## Buildings
- Every board is a node, every nail a bond. In the farm the number of a node is the number of the part (`farm::parts()`). The farm keeps picture and collider while the board stands; `farm::remove()` takes them away, `farm::look()` says which material the pieces wear.
- A building costs nothing until something happens to it. Then one solve runs over up to a dozen steps (1,500 units of work a step): the cheapest way to the foundation for every part, loads and their leverage back along it, then judgement: no way to the ground = falls; more than it can carry, or too long an arm = cracks after .1 to 2 s with a groan, breaks where it is hit, and the loads look for another way.
- What loses its hold comes down in stages: the hurt place first, then outwards along the building, with a groan before it; neighbours stay tied to each other by a ball joint for a while, so a roof folds instead of dropping flat. Chunks and things together are at most 230 awake; a big chunk splits where it strikes.
- Broken pieces are nodes too (at most 3,600): torn edges stay on the nails next to them, halves of a stud stay in the wall, a board on its last nail swings and flaps in the wind. When their number grows too large, the small ones far away go first. They are in a saved game.
- Shapes of breaking (shatter.cpp): boards split along the grain with slivers, brick, stone, plaster and concrete fall into cells (concrete shows bars), tin is torn in its waves, glass gets a web first. A point of a mesh with alpha 1 to 9 of 255 is a fresh face: the shader shows the inside of its material.
- Small stuff (bits.cpp): 1,500 splinters, crumbs and slivers without physics bodies. They fall, come to rest, and feet, cars and blasts push them.
- What comes down hurts whoever is below (ruin.cpp, `falls`): men, machines, the player, cars. The event `Wreck` tells dust and sound what happened.
- At most `BuildsPerStep` pictures are made in one step; everything else waits its turn, in the same order every time.
- A blast is a wave over some steps, nearest boards first, each shades what is behind it.
- A car (or anything over 180 kg) spends its energy on the boards in front of it and keeps what is left.
- Mast: three legs per storey, three anchors with three wires each. It goes over with one leg left, with a leg and an anchor gone, or with one anchor left; it falls towards the missing leg and the wires that still pull. `farm::standing(mast)` is then false.
- Crates and drums of the farm move as a whole; wood comes apart when hit hard enough, steel does not.

- Doors (farmlink.cpp): the lock sits at the free edge at the height of a hand. One rifle shot or five of a pistol into it (2,600 joules in all) tear it out and the leaf springs open a hand wide; shots elsewhere only make holes. A locked door can be kicked in: three or four kicks, loud, the frame splits at the lock. A blast near bursts locks, a nearer one throws the leaf off its hinges.
- Fire (fire.cpp): a flame gives its heat along its whole height, so what lies at the foot of a tall fire catches too. Sticks and poles have edges for the physics: a crooked stick lies still on a slope.

## Nets and nooses
A net thrown at a machine or a man, or hung between two trees, holds what comes into it (`robots::net`). A cord between two posts, shorter than 1.9 m and lower than .5 m, is a noose.

## Try it
`livefree --start=play --blast=x,up,z,kg,second;...` sets off charges for a picture. `lf_tests matter` runs the rules, with farm.pack also the farm. Numbers of the tests are printed by them.

## Sheets, vessels, hinges, machines, lamps
- Sheets (frame.cpp): a round takes .4 to 2 percent of a sheet by its energy, more on small sheets, and cuts screws next to it. On its last two screws the sheet hangs and swings (at most 24), then it falls, bent, with all its holes.
- Vessels (leaks.cpp): drums, tanks, cans run out of every hole below the surface, as fast as the head of water presses, and stop at the height of the hole. At most 32 vessels, 96 holes.
- Hinges (farmlink.cpp): 900 joules at a hinge and it is off. On one hinge the leaf hangs askew, without any it falls.
- Machines (machines.cpp): craters go with the limb, plates fly off by the energy (a pistol never, a rifle now and then, a heavy gun every second time), a struck joint leaks and sparks for some seconds. At most 16 at once. What fails is decided in robots::hurt().
- Lamps (farm.cpp, jolt): a bulb indoors that is struck close by, or shaken by a blast or a car in the wall, swings on its cord and its light goes with it. At most 12.
- Cars (cars/harm.cpp, dent.cpp): the front gives way by `.8 (1 - exp(-.07 sqrt(kJ)))` metres and lies round the trunk or post; the body for physics gets the same hollow, so the car moves into it instead of bouncing off. A trunk breaks at `3e7 r^3` joules; what is left over the car keeps. `--crash=van,x,z,yaw,m/s` for pictures.
