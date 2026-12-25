# The halls under the farm

Three levels of rooms in the rock, made by `tools/farm_deep.py` (called by `tools/cook_farm.py`), known to the game through `src/deep`.

## Where things are
World axes, all rooms stand square to them; only the stair out of the farmhouse cellar has the yaw of the house. x before z, metres; y over the sea.

| level | floor | rooms |
|---|---|---|
| 1 shelter | 291.5 | pit (foot of the silo shaft), lockpass, lock (two steel doors), ringnorth / ringwest / ringeast / ringsouth / spine (corridors: a ring with a middle), dorm1, dorm2, canteen, kitchen, maproom, archive (locked), generator, sickbay, washroom, radio, office, cistern, cellarway, cellarfoot, coldpit, coldway, lobby1 |
| 2 works | 284.5 | lobby2, lowwest, lowspine, loweast, coldplant, assembly, nursery, pumps, gallery (windows into the quarry), icehead, fallwest, crawl (one metre high), falleast |
| 3 the deep | 272.5 | lobby3, turbine, liftway, turbineway, hall (the quarry, -112..-64 x 418..460, water at 272.0, bed 268.3), icetunnel (falls from level 2 to 3), icecave, quarryway, vault (locked), wayout (climbs 8 m), wellroom |

Ways in: `silohatch` (floor of the silo, ladder), `coldhatch` (cold house, ladder), the breach in the west wall of the farmhouse cellar behind the door `deephouse`. Way out: `deepwell`, a lid in the bushes above the brook at (-65.2, 505.5), bolted on the inside. Between the levels: `deep.stairs` (1-2), the freight lift (1-2-3), the ice shaft (ladder, 1-2), the ice tunnel (2-3), the stair behind the gallery (2-3).

## Making them
A room is an axis-aligned box of air (`d.room`), an opening between two rooms a thin box (`d.gate`, with a door or without). Lining, holes in walls, frames and doors come from which boxes touch. Furniture stands in `tools/farm_deep_rooms.py`, `furnish(d)`: `H = d.into('deep.canteen')` gives the toolbox `Hut` of `tools/farm_yard.py` with its frame on the middle of that room's floor, `H.pop()` gives it back; `H.boxnav()` tells guards and machines what to go round, `free()` keeps doors clear.
Shell parts carry the tags `foot` and `bed`: they hold themselves and nothing takes them away (`farm::Bedrock`).

Blocks in `data/world.lfw`: `DVOI` air, `DWLK` floors to walk on, `DWAL` what stands on them, `DHOL` holes in the ground, `DWET` the pool.

Beds, blankets, pillows, coats and painted letters have forms of their own (`tools/farm_soft.py`): a part with the tag `shape:mattress`, `shape:spread:thrown,0.15`, `shape:coat:cape`, `shape:say:S:DORMITORY 1` and so on is still one box for bodies and bullets, but is drawn as that. `H.bedding()` and `H.coat()` in `tools/farm_yard.py` put them down; `Room.text`, `board`, `plaque`, `warn` write (fonts S stencil, B signs, H a hand). `tools/farm_deep_more.py` is the last pass over all rooms: printed notices, books, labels, pipes under basins.

**Stone and ice of level 3** (`tools/farm_deep_stone.py`): the ice cave, the ice head and the quarry hall are not lined with plates. `cave()` works out every point of an ice face in space (melted hollows with sharp rims, swells, round corners, a roof that rises into a dome with ribs; round doorways it lies back to the wall), `quarry()` sets the walls and the roof from blocks (split along rows of drill holes, sawn, torn; dressed low down by the quays, ledges and gaps above, two pillars in the water). Kinds of parts: `icerock icicles spike pillar floe mound hoar block ghost`; every rock, chunk or cone of `ice` anywhere becomes a broken slab or an icicle. `stands(room, H, 1, 1, x, 0, z)` says how high the roof of a cave is at a place. Its pictures (`icewall`, `icefrost`, `quarryrun`) are drawn by `textures()`. `lamp_up()` puts a small lamp on the floor that lights the rock above it (kind `up` in `LITE`).

## In the game (`src/deep/deep.h`)
Ask with the whole place, not with x and z: `deep::under(p)`, `deep::ground(x, z, y)`, `deep::water(x, z, y)`, `deep::in(p)` (which room). Above the ground they answer what `land::` answers.
Ways: `deep::way`, `deep::clear`, `deep::nearest` on a grid of half metres. `mind::findWay` uses them by itself; a way from above to below ends at the nearest ladder, guards climb there (`men.cpp`, onLadder) and open the hatch. Machines do not climb: they hunt on the side they are on.
Power by section: `farm::Feed::DeepA` (shelter), `DeepB` (works; also the lift), `DeepC` (quarry hall, turbines), `DeepD` (ice, tunnels). `farm::power(feed, on)`; saved with the farm.
`deep::closed(eye)` is 1 where nothing of the day is in the picture: ground, wood, sun maps, clouds in mirrors and weather sounds are left out there. The halls are drawn only for an eye that can be near them (`farm.cpp`, showDeep).
What there is to do (`src/deep/story.cpp`, places from `story()` in the rooms' tool): breakers `deep.breaker.a` to `.d`, one for each section; keys `deep.key.archive`, `deep.key.vault`; papers `deep.read.*`; and `deep.core`: when the pumps have stood still for a minute its memory can be pulled, every machine on the hill stops, and whoever then leaves the valley gets the end card "Nobody home" (`deep::mindOut()` in `src/mission`). The old aims stay as they are.
Walls, floors and rock wear scans by the tag `skin:<name>` (`skin()` in `farm_deep.py`); without these pictures they are plain concrete and stone.
Saved: rooms seen, where the lift was sent, the last safe place. The doors, the lift among them, are saved with the farm.

## Who lives there (`src/deep/dwellers.cpp`, `src/mind/under.cpp`)
- **The hooks of the nursery**: 4 to 8 bodies by difficulty, on the spots `deep.hook.0..7` (an older pack without them: they stand between the rows). They hardly see, they hear. Noise, his lamp in their faces, shots, and current that comes back fill one measure (`State::stir`); at half of it a head moves, at 1 the nearest one wakes: amber eyes, red eyes, it lets go, walks to what it heard. Then a pause (14 to 4 s) and at most 2 to 4 at once. Creeping keeps them asleep. Section B without power: nobody wakes, and those that are up stop where they stand after six seconds. Forty quiet seconds and they sleep again.
- **The gallery**: one with a rifle walks to and fro, stops at the glass, looks for noises, goes for whoever it sees.
- **The quarry hall**: 1 to 3 sentries. Wading, a lamp, a splash and the lift arriving turn them there.
- **Two or three men** (Halloran, Pruitt, Vance): rounds on level 1, the third on level 2. They walk fast past the nursery and run for the second dormitory when something is awake. They warn, then fire.
- **Alarm**: whoever is sure of him below calls `deep::raise`. After 14 seconds those above know (search, men at the hatches), but only while section A has power: the wire runs there. A hunt above makes the sentries watch the lift, stirs the hooks and takes the lift up.
- **The core**: touching it while the pumps run starts the fight (stages: see "Awake" at the end); first the dogs come, then the hooks and the light goes, then the rifles; the third tray after that ends it. Without a fight: throw breaker B, wait a minute, pull its memory.
- Fixed tables (16 machines, 3 men), saved with the game. While he is not below everybody sleeps after 40 seconds and nothing is worked out. Machines below are ordinary ones of `robots/` with `below` set: no radio, no node in the graph, nobody above counts on them.

## Perils, finds, the plan (`src/deep/perils.cpp`, `tools/farm_deep_perils.py`, `src/ui/plan.cpp`)
- Bad air fills `deep.fallwest` and `deep.crawl` (the collapsed stretch). It takes the breath in about 15 s, makes him cough (heard 18 m away), and burns at once when somebody fires inside, at a blast within 9 m or a fire at its edge; then it is gone for four minutes. The fan in `deep.falleast` clears it in 22 s if section D has power. The mask from the lock gives 150 s of breath, the filter at the fan 200 s more. `deep::badAir(p)`.
- Live water: a pool in `deep.loweast` (section B) and one in `deep.quarryway` (section D), each with a torn cable that sparks as long as its section has power. It hurts him, and stops machines and men that run or hunt through it; on their rounds they step over the cable. A blast at the quarry's water with section C on makes the whole pool alive for nine seconds. `deep::live(p, e)`.
- Thirty finds (`deep.find.<id>`), among them a counter that ticks near machines and four proofs (list, tape, film, deed) which together give the evening's story two lines more.
- The place answers: a step more than his own, lamps that go out toward him or behind him, doors that shut, the hill settling, nine sentences out of the pipes. More often the deeper he is, never while they hunt him, never after the mind is out.
- Below the ground the map screen shows the plan of a floor (LB and RB change it): rooms he has been in, and all the others in thin dashes once he has seen the map room; breakers, live water, how many rooms and things he has found. The phone shows the same round him.

## Awake: how the halls fight
- **Light below** is the sum of the lamps that reach a man (`sky::lightAt`), not the sky. Leaves and trees of the hill above do not count.
- **Machines** walk along `deep::way` with one new way a step for all of them (`travelBelow` in robots.cpp), open the doors on it and squeeze past each other. A hook that cannot get to its hook within 20 s hangs where it is. Bent low and slowly he gets through the nursery, an arm away from them; upright he does not. Breaker B puts them all to sleep.
- **The three men** (under.cpp): a word first, then a place from which he is not seen while crouched, with one step beside it from where he sees; 3.3 s out, 1.9 s in. Who has lost him watches the corner, then goes there; the second man takes a way that arrives from another side (`lookForRound`). Then they search the rooms round the last place, each man others (`searchAt`), and go back to their rounds after 75 s.
- **The core** (dwellers.cpp): each tray begins a stage, and it holds the next one shut until the stage is over; then it is quiet for as long as he likes. 1 the dogs, 2 the light goes and the hooks come and listen while the black water bites now and then (them too), 3 the rifles in stuttering light. In all three the pipes knock above him: 1.6 s to go somewhere else. Cold (breaker B off, 60 s) it can be pulled in one go.
- **Doors** below swing away from whoever opens them, if there is room (`awayFrom` in farm.cpp).
- `--bot=below --act=creep,run,dark,man,noise,glass,water,core,cold,lift,home [--mortal=1] [--why=1]` plays all that and writes down who woke, saw, fired, hit and stood still. With `--nogpu=1` it takes seconds.
