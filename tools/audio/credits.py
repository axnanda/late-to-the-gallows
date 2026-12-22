# Writes assets/CREDITS-audio.md from what the build really used (out/_*.json "used") and where each recording came from (raw/meta.json).
import sys, json, glob, os, collections, re
T = sys.argv[1]; OUT = sys.argv[2]; meta = json.load(open(f'{T}/raw/meta.json')); used = set()
for f in glob.glob(f'{T}/out/_*.json'): used |= set(json.load(open(f))['used'])
OLD = [  # the first sound set of the game, all CC0 1.0: prefix, author, what, link
 ('cel_', 'bb', 'Novice Cello (Nov 2021): sustained and plucked cello notes', 'https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds'), ('v_', 'Kenney (kenney.nl)', 'Voiceover Pack', 'https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds'), ('kwoodhit|cloth|beltk', 'Kenney (kenney.nl)', 'Impact Sounds, RPG Audio', 'https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds'),
 ('rustle', 'qubodup', '20 rustles of dry leaves', 'https://opengameart.org/ (mirror github.com/zuujis-cc0)'), ('ws_', 'OpenGameArt contributor', '68 workshop sounds', 'https://opengameart.org/ (mirror github.com/zuujis-cc0)'), ('ai_', 'OpenGameArt contributor', 'computer voice lines', 'https://opengameart.org/ (mirror github.com/zuujis-cc0)'), ('estart', 'OpenGameArt contributor', 'car engine start 01 and 02', 'https://opengameart.org/ (mirror github.com/zuujis-cc0)'),
 ('gen|rnoise|eq|zip|map|hb|flareign|fsGravel', 'OpenGameArt contributors (qubodup, [kdd] and others)', 'generator loop, radio noise, equipment clicks, zipper, opening and closing a map, single heartbeat, flare ignition, steps on gravel', 'https://opengameart.org/ (mirror github.com/zuujis-cc0)'),
 ('crow', 'Q.K. (56233), nigelcoop (75162), pepv (188287)', 'crows', 'https://freesound.org/ (clips in ESC-50 marked CC0)'), ('dog', 'rickyjezz (122104), magnus589 (184575)', 'dogs', 'https://freesound.org/ (clips in ESC-50 marked CC0)'), ('engCI', 'jpkweli (154758)', 'engine idle', 'https://freesound.org/ (clip in ESC-50 marked CC0)'), ('br', 'movethemoon (205526), UncleSigmund (30709)', 'breathing', 'https://freesound.org/ (clips in ESC-50 marked CC0)'), ('crk', 'kyles (51805), tec studios (107117)', 'door hinge and creak', 'https://freesound.org/ (clips in ESC-50 marked CC0)')]
L = ['# Sound: where things come from', '', 'Written by tools/audio/credits.py from the build. All sound files (assets/audio/*.bin) are cut, layered, filtered and mixed from the recordings below and from sounds made by calculation for this game.', 'Licences were read at the source named in each line: the page or the licence list in the repository.', '']
by, cc0, old = collections.defaultdict(set), collections.defaultdict(set), collections.defaultdict(set); lost = []
for k in sorted(used):
    m = meta.get(k)
    if not m:
        o = next((o for o in OLD if re.match('(' + o[0] + ')', k)), None); (old[o[1:]].add(k) if o else lost.append(k)); continue
    lic = m['lic'].replace('CC-BY-', 'CC BY ').replace('CC-BY', 'CC BY').strip(); name = os.path.splitext(os.path.basename(m['path']))[0]
    (by if 'BY' in lic and 'CC0' not in lic else cc0)[(m['author'], m['src'], lic, m['repo'])].add(name)
L += ['## Recordings under Creative Commons Attribution (changed: cut, filtered, layered)', '']
for (a, s, l, r), n in sorted(by.items(), key=lambda x: (x[0][0].lower(), x[0][1])): L.append(f'- {a or "unknown"}: {s} . {l if re.search(chr(92) + "d", l) else l + " (version not stated by the pack; see the page)"}. By way of github.com/{r}')
L += ['', '## Recordings in the public domain (CC0 1.0), named out of thanks', '']
grp = collections.defaultdict(lambda: [set(), set()])
for (a, s, l, r), n in cc0.items():
    if 'freesound' in s: grp[('freesound', r)][0].add(f'{a} ({re.sub(r"[^0-9]", "", s.rstrip("/").split("/")[-1])})')
    else: grp[(a or 'OpenGameArt contributor', s)][0] |= n
for (a, s), (n, _) in sorted(grp.items(), key=lambda x: str(x[0]).lower()):
    L.append(f'- Freesound clips by way of github.com/{s}: ' + ', '.join(sorted(n, key=str.lower)) if a == 'freesound' else f'- {a}: {s} ({len(n)} recordings)')
for (a, w, u), n in sorted(old.items()): L.append(f'- {a}: {w}. {u}')
esc = sum(1 for k in used if meta.get(k, {}).get('repo') == 'karolpiczak/ESC-50')
L += ['', '## A note on ESC-50', '', f'{esc} of the recordings above are single Freesound clips taken from the ESC-50 collection (github.com/karolpiczak/ESC-50). The collection as a whole is published under CC BY-NC; its LICENSE file gives the licence of every clip separately, and only clips marked CC0 or CC BY there were used. Whoever wants to be free of any doubt can fetch the same clips from the Freesound pages named above and run the build again.', '',
      '## Made by calculation for this game', '', 'Engine under load at four speeds, electric drives, tyres, rotors, survey drone, servos and robot steps, radar and jammer tones, wind through hardwoods and hemlocks, brook, most bird calls (jay, chickadee, nuthatch, woodpeckers, owl, grouse), valley echoes, distant gunfire, bullet cracks, the guitar (plucked string model), piano and all music. Rooms and valleys are calculated in the browser.', '']
if lost: L += ['Not matched to a source: ' + ', '.join(lost), '']
open(OUT, 'w').write('\n'.join(L)); print(len(used), 'recordings,', len(by), 'CC BY sources,', len(cc0), 'CC0 sources; unmatched:', lost)
