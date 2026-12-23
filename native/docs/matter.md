# matter: things that break, burn and are used

Door: `src/matter/matter.h`. Files: `kinds.cpp` (what exists: one line per thing), `shapes.cpp` (its picture and solid), `things.cpp` (the pool: hits, breaking, hands), `fire.cpp`, `joins.cpp` (tie, nail, hang, light, cut, pour, wedge; traps, nets, nooses), `frame.cpp` (buildings), `farmlink.cpp` (the farm's buildings, mast, crates), `ask.cpp` (wishes in words: answers "Not yet.").

## Buildings
- Every board is a node, every nail a bond. In the farm the number of a node is the number of the part (`farm::parts()`). The farm keeps picture and collider while the board stands; `farm::remove()` takes them away, `farm::look()` says which material the pieces wear.
- A building costs nothing until something happens to it. Then one solve runs over up to a dozen steps (1,500 units of work a step): the cheapest way to the foundation for every part, loads and their leverage back along it, then judgement: no way to the ground = falls; more than it can carry, or too long an arm = cracks after .1 to 2 s with a groan, breaks where it is hit, and the loads look for another way.
- What falls comes down in chunks (at most 4 new ones a step, together with things at most 220 awake), a big one splits where it strikes, two or three boards become things.
- At most `BuildsPerStep` pictures are made in one step; everything else waits its turn, in the same order every time.
- A blast is a wave over some steps, nearest boards first, each shades what is behind it.
- A car (or anything over 180 kg) spends its energy on the boards in front of it and keeps what is left.
- Mast: three legs per storey, three anchors with three wires each. It goes over with one leg left, with a leg and an anchor gone, or with one anchor left; it falls towards the missing leg and the wires that still pull. `farm::standing(mast)` is then false.
- Crates and drums of the farm move as a whole; wood comes apart when hit hard enough, steel does not.

- Doors (farmlink.cpp): the lock sits at the free edge at the height of a hand. One rifle shot or five of a pistol into it (2,600 joules in all) tear it out and the leaf springs open a hand wide; shots elsewhere only make holes. A blast near bursts locks and throws leaves open.
- Fire (fire.cpp): a flame gives its heat along its whole height, so what lies at the foot of a tall fire catches too. Sticks and poles have edges for the physics: a crooked stick lies still on a slope.

## Nets and nooses
A net thrown at a machine or a man, or hung between two trees, holds what comes into it (`robots::net`). A cord between two posts, shorter than 1.9 m and lower than .5 m, is a noose.

## Try it
`livefree --start=play --blast=x,up,z,kg,second;...` sets off charges for a picture. `lf_tests matter` runs the rules, with farm.pack also the farm. Numbers of the tests are printed by them.
