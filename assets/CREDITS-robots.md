# Robots: where the shapes come from
WARDEN's machines are fictional. No maker's name, logo or colour scheme appears in the game, and none of the makers below has anything to do with it or endorses it.

| in the game | started from | licence, shipped beside the models | what was changed |
|---|---|---|---|
| humanoid (`biped`) | CAD meshes of `apptronik_apollo` in google-deepmind/mujoco_menagerie, "Copyright [2024] [Apptronik]" | Apache License 2.0, `assets/models/robots/LICENSE-biped-Apache-2.0.txt` | **All files were changed.** Every part wrapped in a new closed skin, thinned, rounded and unwrapped anew; proportions of the shell parts altered; the head, face, neck cover, shoulder caps, chest armour, knee pads, back pack, radio, straps and antenna are ours; hands rebuilt with four fingers and a thumb; clothes, colours, dirt and stickers are ours. |
| scout (`hound`) | CAD meshes of `anybotics_anymal_c` in the same collection (derived there from ANYbotics' public description), "Copyright 2020, ANYbotics AG." | BSD 3-Clause, `LICENSE-hound-BSD-3.txt` | Thinned, rounded and unwrapped anew, handles and sensors of the original taken off; neck, head, ears, tail lamps, rails, battery, radio, tarp, leg guards, socks and repairs are ours. |
| mule (`mule`) | CAD meshes of the Warthog description (github.com/warthog-cpr/warthog), "Copyright 2021 Clearpath Robotics Inc." | BSD 3-Clause, `LICENSE-mule-BSD-3.txt` | Thinned, rounded and unwrapped anew; deck, rails, bull bar, winch, lamps, mast, turret, gun, cargo and repairs are ours. |
| hunter and fibre flyers, dock, operator's seat | nothing: drawn by our own scripts | ours | |

All pictures (colour, normal, roughness, dirt, labels, leaves, names on tape) are painted by `tools/robots/*.py`. Printed letters were drawn with DejaVu fonts (Bitstream Vera licence, public domain changes); no font file is shipped.

Sizes and habits were checked against public data sheets of tracked mules, wheeled research platforms and fibre-guided quads; nothing was copied from them.

How it is made: `gather.py` (clean, wrap, thin, unwrap) > `bake.py` (normals, shade, paint) > `pack.py` (bones, three levels, pictures). `check.py` draws a preview, `test.mjs` checks the motion.
