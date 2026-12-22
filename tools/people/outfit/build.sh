#!/bin/bash
# Builds the pieces of assets/models/you. Needs python with bpy 4.x/5.x, numpy, scipy, numba, opencv, pillow (avif), node with meshoptimizer.
# WORK holds: hero/work, hero/out (made by the scripts), hero/dl/ph (Poly Haven cloth scans named in assets/CREDITS-people.md, 2k jpg), hero/dl/mh (MakeHuman base mesh, one target, default skeleton and weights),
# people/raw (rocketbox avatar as written by ../extract.mjs), people/av (its pictures), npm/node_modules/meshoptimizer.
set -e; cd "$(dirname "$0")"; : "${WORK:?set WORK}"; export WORK OUT="${OUT:-$(pwd)/../../../assets/models/you}"; PY=${PY:-python3}; x() { SC=$2 $PY -I export.py $1 60 64; }
$PY weave.py; $PY proxy.py; $PY blanks.py; $PY hand1.py; $PY hand2.py; $PY hand3.py; x hands-bare 1
i=1; for h in leather wool tac thin; do $PY glove$i.py; x hands-$h 1; i=$((i+1)); done
for t in canvas wool shell flannel cold; do $PY simt.py $t 2 norender; $PY tops.py $t; $PY topp.py $t; x top-$t 1; done
for t in canvas wool softshell; do $PY simp.py $t norender; $PY legs.py $t; x legs-$t .667; done
for t in pac hiker mocs; do $PY boots.py $t; x feet-$t .5; done
for t in belt rig plates; do $PY vests.py $t; x vest-$t .5; done
for t in beanie boonie headset helmet rig; do $PY heads.py $t; x head-$t .5; done
for t in ruck tech frame; do $PY packs.py $t; x pack-$t .667; done
for t in up down; do $PY hood.py $t; x hood-$t .5; done
$PY face.py; x face .5
