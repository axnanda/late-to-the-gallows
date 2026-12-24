"""What people say: the recordings come finished from tools/speech (say.py makes them, pack.py puts them in one file); here they are only taken along."""
import os, shutil
INPUTS = ['assets/audio/speech/*']
def cook(out, assets, data=None):
    f = os.path.join(assets, 'audio', 'speech', 'bank'); os.makedirs(os.path.join(out, 'speech'), exist_ok=True)
    if not os.path.exists(f): print('speech: no recordings under', assets, '- everybody murmurs'); return
    shutil.copy(f, os.path.join(out, 'speech', 'bank'))
