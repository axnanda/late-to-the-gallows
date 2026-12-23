# Robots: where the shapes come from
WARDEN's machines are fictional. No maker's name, logo or colour scheme appears in the game, and none of the makers below has anything to do with it or endorses it.

| in the game | started from | licence, shipped beside the models | what was changed |
|---|---|---|---|
| humanoid (`biped`) | drives, limb and torso shells of `fourier_n1` in google-deepmind/mujoco_menagerie, made there from the public model of Fourier Intelligence | Apache License 2.0, `assets/models/robots/LICENSE-biped-Apache-2.0.txt` | **All files were changed.** Stretched to a taller and slimmer body, hidden faces taken out, thinned; its head, camera, hands and badge left out. Sensor head, neck, hands, chest armour, limb guards, battery, radio, aerial, lamps, cables, gaskets and the insides are ours. |
| scout (`hound`) | CAD meshes of `anybotics_anymal_c` in the same collection (derived there from ANYbotics' public description), "Copyright 2020, ANYbotics AG." | BSD 3-Clause, `LICENSE-hound-BSD-3.txt` | Thinned, badge and remote left out; sensor turret, feet, joint caps, looms, load rails, battery, radio bay, lamps, bumpers and aerial are ours. |
| mule and sentry gun (`mule`) | CAD meshes of the Warthog description (github.com/warthog-cpr/warthog), "Copyright 2021 Clearpath Robotics Inc.", and fenders, lamp and generator of clearpath_common, "Copyright (c) 2023, clearpathrobotics" | BSD 3-Clause, `LICENSE-mule-BSD-3.txt`, `LICENSE-mule-parts-BSD-3.txt` | Thinned; deck, rails, bull bar, winch, mast, turret, gun, sensor block, cases, straps, looms, insides and aerial are ours. |
| hunter and fibre flyers | gimbal parts and the plate layout of the x500 in PX4-gazebo-models, "Copyright (c) 2022, PX4 Autopilot for Drones" | BSD 3-Clause, `LICENSE-flyers-BSD-3.txt` | Gimbal thinned; plates, arms, motors, propellers, battery, spool and lamps drawn anew by our own scripts. |
| dock, operator's seat | nothing: drawn by our own scripts | ours | |

The materials (nine tiles of paint, metal, plastic, rubber, cloth, carbon, dirt and wear), the sheet of warning labels, the operator's screens, the numbers and the names on tape are painted by `tools/machines/*.py` and `tools/robots/stickers.py`. Printed letters were drawn with DejaVu fonts (Bitstream Vera licence, public domain changes); no font file is shipped.

Sizes and habits were checked against public data sheets; nothing was copied from them.

How it is made: see `tools/machines/README.md`.
