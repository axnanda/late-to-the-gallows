"""Fine grain of real surfaces for close up: data/grain/<name>.webp (from 4K scans, tools/export/grain.py) -> tex/detail/g_<name>: normal in rg, roughness b, lightness a, all round a half.
As "detail" of a material; detailScale = metres of the material's tile / metres of the grain (data/grain/grain.json: oldwood .16, tin .30, rock .40, concrete .30, bark .20, oldpaint .16, rust .20, asphalt .45, mud .25, gravel .40). Grain of wood and bark runs along v."""
from pathlib import Path
from cooklib import *
INPUTS = ['data/grain/*']
def jobs(A): return ['all']
def one(job, out, assets, data): return [texture(out, 'detail/g_' + f.stem, np.asarray(Image.open(f)), 'plain') for f in sorted((Path(data) / 'grain').glob('*.webp'))]
