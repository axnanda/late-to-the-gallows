"""The scanned furniture of the compound: ../assets/models/yard/*.glb (tools/export/yard_models.py: Poly Haven, CC0) -> model/prop/<name>. Every model stands with the middle of its bottom on (0,0,0). Where they stand: tools/farm_yard.py; what they do when they are hit: src/farm/extra.cpp"""
import numpy as np
from pathlib import Path
from cooklib import *
from cook_props import model
INPUTS = ['assets/models/yard/*.glb']
BIG = {'sofa_03', 'covered_car', 'vintage_radio_transceiver', 'old_drill_press'}                       # looked at from close by
def jobs(A): text = Path(__file__).with_name('farm_yard.py').read_text(); return sorted(p.stem for p in (A / 'models/yard').glob('*.glb') if f"'{p.stem}'" in text)   # only what stands somewhere
def one(job, out, assets, data):
    g = glb(Path(assets) / 'models/yard' / (job + '.glb')); tri = sum(len(d['idx']) // 3 if np.ndim(d['idx']) == 1 else len(d['idx']) for o in g.nodes if o.mesh is not None for d in g.prims(o))
    P = np.concatenate([transform(o.world, d['pos']) for o in g.nodes if o.mesh is not None for d in g.prims(o)]); long_ = float(np.linalg.norm(P.max(0) - P.min(0)))
    first = min(1., (20000 if job in BIG else 8000) / max(1, tri)); return model(out, g, 'prop/' + job, g.nodes, 'prop/', 1024 if long_ > 2.4 or job in BIG else 512 if long_ > .62 else 256, lods=(first, first * .35, first * .1, first * .03))
