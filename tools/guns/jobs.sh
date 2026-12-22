#!/bin/bash
# jobs.sh look|full name...   queue of model builds, one after the other; full also packs each finished one into the game's assets
NH=${NH:-work}; cd "$(dirname "$0")"; m=$1; shift; [ $m = full ] && m=nolook; A=${ASSETS:-assets/models}
for n in "$@"; do f=$n; arg=; case $n in m4|smart|hush|dmr) f=ar; arg=$n;; pump|dshot) f=sg; arg=$n;; gl) f=forty;; esac; echo "== $n"; rm -f $NH/guns/$n.ok; $NH/rig/heavy.sh $NH/v/bin/python $f.py $arg $m > $NH/guns/$n.log 2>&1 && touch $NH/guns/$n.ok; grep -v "overflow\|res3\[" $NH/guns/$n.log | tail -8
  if [ $m = nolook ] && grep -q "^wrote" $NH/guns/$n.log; then [ $n != kit ] && cp $NH/guns/out/$n.lite.glb $NH/guns/out-quick/$n.lite.glb; NODE_PATH=$NH/npm/node_modules nice node pack.mjs $NH/guns/out $A $n; mkdir -p $NH/guns/lite; NODE_PATH=$NH/npm/node_modules nice node pack.mjs $NH/guns/out-quick $A lite; ls -la $A/*$n.glb; fi; done; echo JOBS-DONE
