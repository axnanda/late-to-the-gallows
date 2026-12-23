#!/usr/bin/env bash
# Everything that must hold before a hand-over, parts at the same time:  tools/check.sh BUILD_FOLDER [parts: build names tests rules shots menus valid same save monkey]
#   One line per part; what is wrong stands below it. Logs and pictures: BUILD_FOLDER/check/.   Exit code 0 = all well.
#   build   compiles (program, tests, bench, shaders; a shader warning is an error)         tests   lf_tests
#   rules   compiled shaders against what the Series X cannot do; at most 60 pipelines       shots   three places, 5 pictures each, with the checks of the Direct3D layer (VKD3D_DEBUG=warn)
#   menus   the title and every page of the menus, one picture each                          valid   one picture with the Vulkan checking layers (apt: vulkan-validationlayers)
#   names   two types of one name                                                         monkey   8 minutes of a player that presses anything, another seed every time
#   same    same seed, same input = same game (20 s)                                         save    save in the middle, load, go on
here="$(cd "$(dirname "$0")/.." && pwd)"; b="${1:?tools/check.sh BUILD_FOLDER [parts]}"; shift; EXT="${EXT:?}"; o="$b/check"; mkdir -p "$o"; slot="$([ -n "$NOSLOT" ] || command -v slot || true)"; want=" ${*:-build names tests rules shots menus valid same save monkey} "; rm -f "$o"/*.result; began=$(date +%s)
export VK_ICD_FILENAMES="${VK_ICD_FILENAMES:-$(ls /usr/share/vulkan/icd.d/lvp* | head -1)}" LP_NUM_THREADS="${LP_NUM_THREADS:-2}"
game() { local n=$1 t=$2; shift 2; VKD3D_DEBUG=${DBG:-warn} $slot timeout "$t" "$b/livefree" --data="$b/run" --write="$o/w-$n" "$@" > "$o/$n.log" 2>&1; local r=$?; [ $r = 0 ] || echo "ended with $r: $(grep -E " X |STOP" "$o/$n.log" | head -2 | cut -c1-200)"; }
layer() { grep -hE ":(warn|err|fixme):|(Validation Error|VUID)" "$@" 2>/dev/null | sed -E 's/^[^ ]*:(warn|err|fixme):/\1 /; s/0x[0-9a-f]+/N/g; s/[0-9a-f]{6,}/N/g' | grep -vE "$(paste -sd'|' "$here/tools/check.known")" | sort | uniq -c | sort -rn | head -"${1:+12}" | cut -c1-260; }
p_tests() { LF_DATA="$b/run" $slot timeout 110 "$b/lf_tests" > "$o/tests.log" 2>&1; local r=$?; grep -vE "^ok|^ *[0-9.]+ (  )?[A-Za-z]" "$o/tests.log" | grep -E "FAIL|^   |STOP|tests," | tail -20; [ $r = 0 ] || echo "BAD tests ended with $r"; }
p_rules() { python3 "$here/tools/shader_rules.py" "$b/data" --dxc="$EXT/dxc/bin/dxc" | grep -v "^look at" ; }
p_shots() { local i=0; for at in 20,-315,0 -80,340,180 -131,380,0; do i=$((i + 1)); game shot$i 100 --start=play --at=$at --hour=16.6 --size=480x270 --frames=5 --times --shot="$o/shot$i.png"; done; layer "$o"/shot?.log | sed 's/^/BAD /'; n=$(grep -hoE "[0-9]+ pipelines" "$o/shot1.log" | head -1); [ "${n%% *}" -le 60 ] 2>/dev/null || echo "BAD $n: at most 60"; echo "$n"; for i in 1 2 3; do [ -s "$o/shot$i.png" ] || echo "BAD no picture $i"; done; }
p_menus() { rm -f "$o"/menu*.png; game menus 110 --start=play --screen=all --size=640x360 --frames=100 --every=8 --from=6 --shot="$o/menu.png"; layer "$o/menus.log" | sed 's/^/BAD /'; echo "$(grep -c " page " "$o/menus.log") pages, $(ls "$o"/menu-*.png 2>/dev/null | wc -l) pictures"; }
p_valid() { [ -e /usr/share/vulkan/explicit_layer.d/VkLayer_khronos_validation.json ] || { echo "no Vulkan checking layers here"; return; }; VKD3D_CONFIG=vk_debug DBG=err game valid 110 --start=play --at=-80,340,180 --size=320x180 --frames=3 --shot="$o/valid.png"; layer "$o/valid.log" | sed 's/^/BAD /'; }
p_same() { $slot timeout 110 "$b/lf_bench" same --minutes=0.33 --at=-60,340,180 --data="$b/run" --write="$o/w-same" 2>&1 | tail -20; }
p_save() { $slot timeout 110 "$b/lf_bench" saveload --minutes=0.2 --at=-60,340,180 --data="$b/run" --write="$o/w-save" 2>&1 | tail -20; }
p_names() { python3 "$here/tools/same_names.py" "$here/src" | sed 's/^SAME/BAD SAME/'; }
p_monkey() { "$here/tools/monkey.sh" "$b" --minutes=8 --seeds="$((RANDOM % 9000 + 100))" | sed 's/^FELL/BAD FELL/; s/^TIME/BAD TIME/'; }
one() { local n=$1 t=$(date +%s) r; r="$("p_$n" 2>&1)"; local k="ok  "; echo "$r" | grep -qE "^(BAD|BROKEN|FAIL)|ended with|Segmentation|Aborted" && k=BAD; { printf '%s %-6s %3d s  %s\n' "$k" "$n" $(($(date +%s) - t)) "$(echo "$r" | tail -1 | cut -c1-150)"; [ "$k" = BAD ] && echo "$r" | head -24 | cut -c1-240 | sed 's/^/        /'; } > "$o/$n.result"; cat "$o/$n.result"; }
if [[ "$want" == *" build "* ]]; then t=$(date +%s); if r="$($slot timeout 170 "$here/tools/build.sh" "$b" all 2>&1)" && ! grep -qE "broken [1-9]| error" <<< "$r"; then echo "ok   build  $(($(date +%s) - t)) s  $(grep -c "warning:" <<< "$r") warnings"; else echo "BAD  build"; grep -E "error|broken|undefined" <<< "$r" | head -12 | cut -c1-240; exit 1; fi; fi
for n in names tests rules shots menus valid same save monkey; do [[ "$want" == *" $n "* ]] && one $n & done; wait
echo "check: $(($(date +%s) - began)) s, $(cat "$o"/*.result 2>/dev/null | grep -c ^BAD) bad"; ! grep -q ^BAD "$o"/*.result 2>/dev/null
