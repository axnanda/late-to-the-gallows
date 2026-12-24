#!/usr/bin/env python3
"""What has to be recorded: reads src/snd/words/*.inc and src/tales/*.inc and says who records what, most needed first.
Every way of saying something goes to some of the eight voices, so that each voice has its own few ways; nobody says his own name; "@name:" only that person."""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MEN = ['dunphy', 'brandt', 'amsden', 'pell', 'ortiz', 'rusk', 'colby', 'moody']
AT = {'tech': 'amsden', 'fitch': 'dunphy', 'grady': 'pell', 'dale': 'dunphy', 'reese': 'brandt', 'micah': 'amsden', 'kay': 'ortiz', 'thibodeau': 'pell', 'marsh': 'colby', 'hunter': 'dunphy', 'deputy': 'colby', 'jun': 'amsden', 'joy': 'ortiz', 'you': 'moody', **{m: m for m in MEN}}
WORDS = ['Maple', 'Lantern', 'Harrow', 'Tamarack', 'Kettle', 'Birch', 'Saddle', 'Granite']
OFTEN = {'huh', 'whatwas', 'steps', 'nothing', 'adeer', 'going', 'contact', 'calling', 'here', 'chk.clear', 'anyone', 'afraid', 'hurt', 'reload', 'challenge', 'sign', 'hurt.lie', 'shout.contact', 'reply.warden'}
def read(f): return open(os.path.join(ROOT, 'src', f), encoding='utf-8').read()
def s(x): return x.replace('\\"', '"')
STR = r'"((?:[^"\\]|\\.)*)"'
def rows(f): return [(k, how, s(v).split('|')) for k, how, v in re.findall(r'\{"([^"]+)", \'(.)\', ' + STR + r'\}', read('snd/words/' + f))]
def key(voice, how, text):                                    # the same number as snd::spokenKey (FNV-1a, 64 bit)
    h = 0xcbf29ce484222325
    for c in f'{voice}/{how}/{text}'.encode(): h = ((h ^ c) * 0x100000001b3) & 0xffffffffffffffff
    return h
def all_():
    want = {}; order = []
    def add(prio, voice, how, text):
        k = (voice, how, text)
        if k not in want: want[k] = prio; order.append(k)
        else: want[k] = min(want[k], prio)
    for f in ('barks.inc', 'warden.inc', 'people.inc', 'small.inc'):
        for n, (k, how, ways) in enumerate(rows(f)):
            if f == 'warden.inc' and k != 'parked':
                for i, w in enumerate(ways): add(.5 + .5 * (i > 0), 'warden', how, w)
                continue
            free = [w for w in ways if w[0] != '@']
            for w in ways:
                if w[0] == '@': who, t = w[1:].split(':', 1); add(0 if f == 'people.inc' else 1, AT[who], how, t)
            if not free: continue
            most = 3 if k in OFTEN else 2
            for v, m in enumerate(MEN):
                got = 0
                for i in range(len(free)):
                    w = free[(v + n + i * (len(MEN) if len(free) % len(MEN) else len(MEN) + 1) + i) % len(free)] if len(free) > most else free[i] if i < len(free) else None
                    if m.capitalize() in w or (m, how, w) in want: continue
                    add([0, 2, 4][got] + n * .002, m, how, w); got += 1
                    if got >= most: break
    talks = re.findall(r'\{"([^"]+)", ([\w| ]+), (nullptr|"[^"]*"), (nullptr|' + STR + r'), ' + STR + r'\}', read('tales/talks.inc'))
    for n, t in enumerate(talks):
        # four casts: two voices for the first, two for the second; walked round so that every pair gets its share
        a = [(n * 3) % 8, (n * 3 + 4) % 8]; b = [(n * 3 + 1 + n // 8 % 3) % 8, (n * 3 + 5 + n // 8 % 3) % 8]
        for l in s(t[5]).split('|'):
            who, text = int(l[0]), l[2:]
            for c in (0, 1):
                v = MEN[(b if who else a)[c]]
                for x in ([text.replace('{w}', w) for w in WORDS] if '{w}' in text else [text]): add(1 + 2 * c + n * .003, v, 't', x)
    for n, l in enumerate(re.findall(r'^\s*' + STR + ',$', read('tales/alone.inc'), re.M)):
        for part in s(l).split('|'):
            for c in range(2): add(1.5 + 2 * c, MEN[(n * 3 + c * 4) % 8], 't', part)
    if os.path.exists(os.path.join(ROOT, 'src/mind/chatter.inc')):                                      # {"key", "text", Mood::X, which of the speakers}; talks: {"id", {"name" or nullptr, ...}, ...}
        HOW = dict(Quiet='m', Sad='m', Afraid='f', Angry='r', Hurt='p', Shout='s', Radio='c'); topic = {}; c_ = read('mind/chatter.inc'); cast = {a: [None if x.strip() == 'nullptr' else x.strip().strip('"') for x in b.split(',')] for a, b in re.findall(r'\{"([^"]+)", \{([^}]*)\},', c_)}
        for k, x, mood, by in re.findall(r'\{\s*' + STR + r'\s*,\s*' + STR + r'\s*(?:,\s*(?:Mood::)?(\w+)\s*)?(?:,\s*(\d)\s*)?\}', c_):
            if '.' not in k: continue
            name = '.'.join(k.split('.')[:2]); n = topic.setdefault(name, len(topic)); by = int(by or 0); q = cast.get(name.split('.')[1]) or cast.get(name) or []; one = q[by] if by < len(q) else None; how = HOW.get(mood, 't')
            if one: add(.8, AT.get(one.lower().replace('the technician', 'tech'), one.lower()) if one.lower() not in MEN else one.lower(), how, s(x)); continue
            taken = [z.lower() for z in q if z]; free = [m for m in MEN if m not in taken and m.capitalize() not in x]; many = 2 if k.startswith('talk.') else 3
            for c in range(many): add(1.4 + c * 1.2 + n * .002, free[(n * 3 + by + c * 4) % len(free)], how, s(x))
    return sorted(order, key=lambda k: want[k])
if __name__ == '__main__':
    r = all_(); print(len(r), 'recordings,', sum(len(k[2]) for k in r), 'signs'); [print(m, sum(k[0] == m for k in r)) for m in MEN + ['warden']]; print(r[:3], r[-3:])
    if len(sys.argv) > 1: [print(hex(key(*k)), k) for k in r if sys.argv[1] in k[2]]
