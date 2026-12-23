#!/usr/bin/env bash
# Numbers of speed for this state of the source, beside those of the last one:   tools/speed.sh BUILD_FOLDER [--keep]        --keep writes a line into docs/speed.tsv
#   What is sent to the chip (triangles, draws, runs, waits, memory) is the same on every machine: a change there is a change in the game. The ms of the processor are those of the machine that ran this, the lower of two runs; they say nothing about the console.
#   Nothing is drawn (nochip=1), so it takes a few seconds a place. Places: farm from the field, deep wood with the console's trees, the van. Times of the chip: only the console knows them (showtimes=1 there).
here="$(cd "$(dirname "$0")/.." && pwd)"; b="${1:?tools/speed.sh BUILD_FOLDER [--keep]}"; o="$b/speed"; mkdir -p "$o"; slot="$([ -n "$NOSLOT" ] || command -v slot || true)"; f="$here/docs/speed.tsv"; now="$(git -C "$here" rev-parse --short HEAD 2>/dev/null)$(git -C "$here" diff --quiet HEAD -- src shaders 2>/dev/null || echo +)"
run() { $slot timeout 100 "$b/livefree" --data="$b/run" --write="$o/w" --start=play --size=960x540 --lines=1224 --frames=400 --nochip=1 --cpucull=1 --fullforest=1 --times --seed=1 "--at=$2" > "$o/$1.$3.log" 2>&1 || echo "BAD  $1 ended with $?: $(grep -E ' X ' "$o/$1.$3.log" | head -1)"; }
for p in farm:-60,340,180 wood:-300,0,0 van:20,-315,0; do for i in 1 2; do run "${p%%:*}" "${p#*:}" $i; done; done
python3 -I - "$o" "$f" "$now" "${2:-}" <<'P'
import re, sys, os, time
o, f, now, keep = sys.argv[1:]; row = {'state': now, 'day': time.strftime('%Y-%m-%d')}
for p in ('farm', 'wood', 'van'):
    ms = {}
    for i in '12':
        t = open(f'{o}/{p}.{i}.log', errors='replace').read(); m = re.search(r'^\s*[\d.]+\s+frame\s.*processor\s+([\d.]+)\s+draws\s+(\d+)\s+thousand points\s+(\d+)\s+runs\s+(\d+)\s+stops\s+(\d+)', t, re.M); c = re.search(r'culling\s.*?processor\s+([\d.]+)', t); s = re.search(r'step WHOLE\s+([\d.]+)', t)
        if not m: print(f'BAD  {p}: no times in {o}/{p}.{i}.log'); sys.exit(1)
        for k, v in (('picture ms', m[1]), ('lists ms', c[1] if c else 0), ('step ms', s[1] if s else 0)): ms[k] = min(ms.get(k, 1e9), float(v))
    row.update({f'{p} thousand triangles': int(m[3]) // 3, f'{p} draws': int(m[2]), f'{p} runs': int(m[4]), f'{p} waits': int(m[5]), **{f'{p} {k}': v for k, v in ms.items()}})
old = [l.rstrip('\n').split('\t') for l in open(f)] if os.path.exists(f) else []; last = dict(zip(old[0], old[-1])) if len(old) > 1 else {}
for k, v in row.items():
    w = last.get(k); d = ''
    if w and isinstance(v, (int, float)) and float(w): r = float(v) / float(w) - 1; d = f'{w:>10}  {r:+6.0%}' + ('   MORE' if r > (.4 if 'ms' in k else .1) else '')
    print(f'{k:26} {v!s:>10}  {d}')
if keep == '--keep':
    if not old or old[0] != list(row): old = [list(row)] + ([] if not old else [[dict(zip(old[0], l)).get(k, '') for k in row] for l in old[1:]])
    old.append([str(v) for v in row.values()]); open(f, 'w').write('\n'.join('\t'.join(l) for l in old) + '\n')
P
