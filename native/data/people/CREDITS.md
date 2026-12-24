# Credits: people

data/people/people.xz and the pictures beside it were written by tools/export/people.mjs and tools/export/people_pack.py from the files named here (the first version's assets, folder assets/).

| Files | What | Author | Source | Licence |
|---|---|---|---|---|
| models/people.bin, people-guard*_*, people-officer_* | Avatars Delivery_Male_01, Military_Male_03, Military_Male_04, Police_Male_02, Police_Male_04 (meshes, rigs, photo textures), changed: recoloured, badges and lettering removed, repacked | Microsoft (Microsoft Rocketbox Avatar Library) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |
| models/people.bin (clips) | Walk, run and idle motion clips from the same library, resampled | Microsoft (Microsoft Rocketbox Avatar Library) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |
| models/people-detail.jpg | Cloth weave and mud tile | made for this game by tools/people/encode.py | | own work |
| models/people-ghillie.webp | Burlap strips drawn by tools/people/ghillie.py; the leaf sprays are the forest's rendered branches (see the forest credits) | made for this game | | own work |
| models/you/*.bin | What the player and the robot operators wear, piece by piece: hands, gloves, jackets, shirts, trousers, boots, belt, chest rig, plate carrier, hats, helmet, headsets, packs. Cut, simulated, modelled and painted by the scripts in tools/people/outfit | made for this game | | own work |
| models/you/hands-*.bin | Shape of the hands: MakeHuman base mesh and one target, changed | The MakeHuman team | https://github.com/makehumancommunity/makehuman | CC0 |
| the body under the clothes in models/you | Body measure: avatar Delivery_Male_01, changed | Microsoft (Microsoft Rocketbox Avatar Library) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |
| models/you/*.bin, weave.avif | Scanned cloth and leather laid over the pieces, recoloured: bi_stretch, brown_leather, caban, denim_fabric_05, fabric_leather_02, hessian_230, polar_fleece, terlenka | Poly Haven | https://polyhaven.com/textures | CC0 |
| models/people-heads/head-*.bin | 18 heads (avatars named below), changed: hair taken off the skin, pictures laid out anew | Microsoft (Microsoft Rocketbox Avatar Library) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |
| models/people-heads/hair*.bin (hair, beards) | Hair and beards of these avatars, changed: cut free, made to fit every head | Microsoft (Microsoft Rocketbox Avatar Library) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |
| models/people-heads/hair.bin (eyes) | Iris and white of the eye, from Vitruvian, changed | Sean Buckley, after Antonia Polygon by Olaf Delgado-Friedrichs | https://github.com/Upliner/CharMorph-vitruvian | CC0 |
| models/you/palm-bare (his own hands) | LibHand, the hand model and its photographed skin: turned, scaled, forearm made longer, new joints, new layout, evened light, nails, veins and creases added | Marin Saric | https://github.com/libhand/libhand | CC BY 3.0 |
| models/you/palm-bare (fine relief) | Height picture of the skin, from Vitruvian, laid over the hand | Sean Buckley, after Antonia Polygon by Olaf Delgado-Friedrichs | https://github.com/Upliner/CharMorph-vitruvian | CC0 |
| models/you/palm-wool, palm-leather, palm-tac, palm-thin | Gloves sewn over that hand (tools/hands/gloves.py) | the shape after LibHand by Marin Saric, all the rest our own work | https://github.com/libhand/libhand | CC BY 3.0 |
| models/people-shape.bin, the measures in src/people-shape.js | Body shapes, from its targets, changed: turned to our bones, thinned | The MakeHuman team | https://github.com/makehumancommunity/mpfb2 | CC0 |
| models/you/under.bin | Undershirt with a knitted collar, made by tools/people/heads/under.py | made for this game | | own work |

Avatars behind the heads: Delivery_Male_01, Male_Adult_03, 05, 11, 12, 13, 16, Medical_Male_03, Business_Male_02, 04, 07, Police_Male_07, Wood_Male_01, Female_Adult_02, 09, 11, 13, Business_Female_01. More hair and beards: Male_Adult_01, 02, 06, 08, 09, Sports_Male_03, Female_Adult_01. The names they have in the game are invented. The library asks for its paper to be named: Gonzalez-Franco et al., "The Rocketbox Library and the Utility of Freely Available Rigged Avatars", Frontiers in Virtual Reality 2020.

MIT notice for the Microsoft Rocketbox Avatar Library:

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Weaves of cloth and leather (assets/models/you/cloth-*.jpg, made by tools/export/cloth.py)
Scans from Poly Haven, https://polyhaven.com, all CC0. Photography "colormass", processing "Rico Cilliers"; brown_leather by "Rob Tuytel". Only normals, height, roughness and the grey light of the threads are used.
canvas = rough_linen, wool = poly_wool_herringbone, knit = knitted_fleece, nap = caban, cordura = hessian_380, leather = brown_leather, shell = stretch_poplin, fleece = polar_fleece, denim = denim_fabric_04
Pores, grain, strands and creases (people/stuff-skin, -pores, -hard, -strands, people/folds): own work, computed.
