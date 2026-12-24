#!/usr/bin/env bash
# The game stays loaded and draws again whenever asked, with the shaders as they are now: seconds instead of a minute, and no loading for the others.   (needs env.sh)
#   LIVE="--size=640x360 --lines=360" tools/live.sh shot PLACES     PLACES: a file with lines   OUT.png PICTURES HOUR cam=... [view=near weather=... ...]   (names without / go to $B/live/NAME; what a line does not say stays as it was)
#   tools/live.sh stop                                              (it ends by itself after five idle minutes). T = seconds to wait at most; over 200 stands in the long queue
L=$B/live; mkdir -p $L; here="$(cd "$(dirname "$0")/.." && pwd)"
mine() { [ -e $L/pid ] && grep -qa "$B/livefree" /proc/$(cat $L/pid)/cmdline 2>/dev/null; }   # a number may have passed on to somebody else's program
stop() { mine && kill $(cat $L/pid); rm -f $L/pid; }
export L B
case "$1" in
  shot) python3 $here/tools/shaders.py $B/data --dxc=$DXC --jobs=2 || exit 1; awk -v L=$L 'NF{if($1 !~ /\//)$1=L"/"$1; print}' $2 > $L/list; [ -e $L/done ] && [ -n "$(find $L/done -mmin +4)" ] && stop; mine || stop
    slot timeout ${T:-195} bash -c 'alive() { [ -e $L/pid ] && grep -qa "$B/livefree" /proc/$(cat $L/pid)/cmdline 2>/dev/null; }; rm -f $L/done
      if alive; then cp $L/list $L/go.new; mv $L/go.new $L/go; else rm -f $L/go; ln -sfn $B/data/shader $L/shader; setsid $B/livefree --data=${RUN:-$B/run} --write=$L/w --start=play --cpucull=1 --places=$L/list --live=$L --times '"$LIVE"' > $L/log.txt 2>&1 9>&- & sleep 1; [ -e $L/pid ] && alive || pgrep -nf "^$B/livefree .*--live=$L" > $L/pid; fi
      while [ ! -e $L/done ]; do alive || exit 1; sleep .1; done' || { echo "not done"; tail -5 $L/log.txt; exit 1; };;
  stop) stop;;
esac
