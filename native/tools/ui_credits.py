#!/usr/bin/env python3
"""Thanks and licences for the credits screen:  ui_credits.py OLD_ASSETS EXT      writes data/ui/credits.txt (names, sources, licences), data/ui/licences.txt (full texts that must travel with the game) and docs/CREDITS.md (every list whole)."""
import glob, os, re, sys
A, E = sys.argv[1], sys.argv[2]; R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); rd = lambda p: open(p, encoding='utf-8', errors='replace').read()
out = ['# LIVE FREE', 'A game about an evening in Coos County, New Hampshire.', '', '# Built on', 'Jolt Physics, by Jorrit Rouwe. MIT.', 'DirectX headers, by Microsoft. MIT.', 'meshoptimizer, by Arseny Kapoulkine. MIT.', 'bc7enc, by Richard Geldreich, Jr. MIT.', '', '# Letters', 'National Park, by The National Park Project Authors. SIL Open Font License 1.1.', 'B612, by The B612 Project Authors. SIL Open Font License 1.1.', 'Covered By Your Grace, by Kimberly Geswein. SIL Open Font License 1.1.', '']
NAMES = {'arsenal': 'Heavy tools', 'audio': 'Sound', 'enemy': 'The other side', 'farm': 'The farm', 'forest': 'The woods', 'gear': 'Clothes and kit', 'guns': 'Guns', 'land': 'The ground', 'matter': 'Things', 'people': 'People', 'robots': 'Machines', 'sky': 'The sky', 'surface': 'Boards, tin and stone', 'vehicles': 'Cars', 'world': 'Places'}
LAW = r'^(MIT License|MIT notice|Permission is|in the Software|of this software|to use, copy|copies |IMPLIED|INCLUDING|LIABILITY|furnished|FITNESS|OUT OF|SOFTWARE|The above|THE SOFTWARE|Licence of the heavy|Copyright \(c\)|AUTHORS|WHETHER|Written by tools|Licences were read)'
def clean(t): t = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1', t); return re.sub(r'\s+', ' ', re.sub(r'\*\*|`', '', t)).strip()
whole = ['# Every source, whole', 'Put together by tools/ui_credits.py from the lists kept beside the source files. File names are those of the first version of the game; this version cooks the same files into packs.', '']
for f in sorted(glob.glob(A + '/CREDITS-*.md')):
    k = os.path.basename(f)[8:-3]; whole += ['', re.sub(r'(?m)^#', '##', rd(f)).strip(), '']
    if k not in NAMES: continue
    s, head = [], None
    for l in rd(f).splitlines():
        if not l.strip() or l.startswith('#'): head = None; continue
        if l.startswith('|'):
            c = [clean(x) for x in l.strip().strip('|').split('|')]
            if all(re.fullmatch(r'[-: ]*', x) for x in c): continue
            if head is None: head = [x.lower() for x in c]; continue
            t = ', '.join(x for h, x in zip(head, c) if x and not re.search(r'changed|used|sha|bytes|size|^file|note|what we did|^for$', h))
        else: t = clean(re.sub(r'^[-*] ', '', l))
        if re.search(LAW, t): continue
        t = re.sub(r', creativecommons\.org/(licenses|publicdomain)/\S+', '', re.sub(r'https?://', '', re.sub(r'assets/\S+', '', t))); t = re.sub(r'\s*\( are cut', ' are cut', t).replace(' .', '.')
        if re.search(r'CC|MIT|BSD|Apache|public domain|by |licen', t, re.I): s.append(t[:330] + ('' if len(t) <= 330 else '...'))
    if s: out += ['# ' + NAMES[k]] + s + ['']
out += ['Works under CC BY 3.0 and 4.0 were changed for this game; the licences stand at creativecommons.org/licenses/by/3.0 and by/4.0.', '']
law = ['# Licences in full', '']
def add(name, text):   # one paragraph per line: the screen wraps by itself
    law.extend(['# ' + name] + [' '.join(p.split()) for p in re.split(r'\n\s*\n', text.replace('\r', '')) if p.strip(' \n-=*#')] + [''])
mit = lambda who: who + '\n\n' + rd(E + '/jolt/LICENSE').split('\n', 1)[1]
add('Jolt Physics', rd(E + '/jolt/LICENSE')); add('DirectX headers', rd(E + '/dxh/LICENSE')); add('meshoptimizer', rd(R + '/tools/third/meshopt/LICENSE.md')); add('bc7enc', mit('MIT License. Copyright (c) 2020-2021 Richard Geldreich, Jr.')); add('Microsoft Rocketbox Avatar Library', mit('MIT License. Copyright (c) 2020 Microsoft')); add('The heavy rifle (m82)', mit('MIT License. Copyright (c) 2026 dmoney25632 and the TGF contributors')); add('Birch bark, as shipped in ez-tree', mit('MIT License. Copyright (c) 2024 Daniel Greenheck'))
for n, f in (('Scout robot', 'hound-BSD-3'), ('Mule robot', 'mule-BSD-3'), ('Mule robot, parts', 'mule-parts-BSD-3'), ('Flyers', 'flyers-BSD-3'), ('Humanoid robot', 'biped-Apache-2.0')): add(n, rd(f'{A}/models/robots/LICENSE-{f}.txt'))
for n, f in (('National Park', 'national-park'), ('B612', 'b612'), ('Covered By Your Grace', 'covered-by-your-grace')): add('Letters: ' + n, rd(f'{A}/fonts/OFL-{f}.txt'))
law += ['Thank you.']
for p, l in ((R + '/data/ui/credits.txt', out), (R + '/data/ui/licences.txt', law), (R + '/docs/CREDITS.md', whole)): open(p, 'w', encoding='utf-8').write('\n'.join(l) + '\n'); print(os.path.relpath(p, R), len(l), 'lines', sum(map(len, l)), 'letters')
