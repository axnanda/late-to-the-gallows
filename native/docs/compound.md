# The compound round the farm

`tools/farm_yard.py` builds everything that stands round the old farm and hands it to `tools/cook_farm.py`: parts and bonds like the old houses, so every board of it breaks, burns and falls. `Hut` is the toolbox (walls with windows and doors, roofs, floors, ladders, catwalks, furniture), one function per house: `hangar silo tower motorpool workshop coldhouse chapel bunkhouse kennel greenhouse`, then the fence, the checkpoint, the junk yard, the cable trench.

A house also says how it is walked in (`WALL`, `FLOR` -> src/mind/nav.cpp), where no trees grow (`CLEA` -> src/forest/forest.cpp), what scanned furniture stands in it (`PROP` -> src/farm/extra.cpp, models from `tools/cook_yard.py`), and names its spots: `find.*`, `read.*`, `yard.*` (src/mission/yard.cpp), `warm sit lean ...` (guards), `fx.*` (drops, sparks), `deep.*` (lids to what lies below).

| Quiet way in | Loud way in |
|---|---|
| drain under the south fence, by the wrecks | the checkpoint in the east |
| cable trench from the line in the north to the cold house | the west gate |
| holes in the fence, a stretch that lies down | over the roofs: silo, hangar, tower, workshop |

What a thing is good for: silo key and cold key open the lids; store card and truck key open the store and the strongbox; the two halves of the stop code end every walking machine from the red box in the workshop; the code book lets him call a drill from the desk in the chapel or send the watch to the wrecks from the tower's radio; the bell draws everybody to the steeple; two fuses burn out the drones' racks; stopping the fans of the cold house lets go of the lid in its floor; the kennel's remote lays the dogs down for five minutes.
Four leads a night are rings on the map (`tales::lead`).
