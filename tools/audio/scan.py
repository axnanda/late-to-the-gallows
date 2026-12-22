# Lists recordings: length, level, noise floor, brightness and where the hits are.   python scan.py 'pattern' ...
import sys, fnmatch; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
for k in sorted(FILES):
    if any(fnmatch.fnmatch(k, p) for p in sys.argv[1:]):
        try: x = load(k, 1, 0, 60)
        except Exception as e: print(k, e); continue
        if len(x) < 2000: print(k, 'EMPTY'); continue
        e = env(x, .02)[::441]; print(f'{k:30.30s} {len(x)/SR:6.2f}s pk{db(np.abs(x).max()):6.1f} fast{fast(x):6.1f} floor{db(np.percentile(e, 10)) - db(e.max()):6.1f} cen{cent(x):6.0f} at', [round(t, 2) for t in onsets(x)][:12])
