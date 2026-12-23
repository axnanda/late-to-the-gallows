# The machines: from parts to machines.bin
`NH=<work folder with the downloads> python pack.py [biped hound mule hunter fibre dock rig]` writes `assets/models/robots/machines.bin` (only the named ones are made again; the rest comes from `$NH/machines/out/*.low.pkl`). `python grain.py` paints the nine material tiles and the label sheet, `python grain.py labels` the sheet alone. `python view.py biped out.jpg 2,3` draws a clay preview.

- `geo.py` small shapes (plates with holes, screws, plugs, cables, louvres, lenses, the sprung aerial); `cadin.py` reads and thins makers' parts and keeps their fine normals; `mats.py` the table of materials; `biped.py hound.py mule.py flyers.py places.py` the machines; `pack.py` bones, three levels, labels, leaves, hit boxes.
- Licences and sources: `assets/CREDITS-robots.md`. Bones, pivots and the order of the types are still those of `tools/robots/pack.py`.
- Dress bits (group in geometry): 1 cover plate, 2 guards, 3 relay box, 4 thermal camera, 6 load, 8 to 10 leaves, 12 insides (shown when the cover is off).
