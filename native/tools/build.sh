#!/usr/bin/env bash
# Linux build:  tools/build.sh BUILD_FOLDER [livefree|lf_tests|lf_bench|all]     needs EXT=<folder made by tools/fetch.sh>
# SAN=address | undefined | thread  tools/build.sh BUILD_FOLDER lf_bench         the same with a sanitizer, in BUILD_FOLDER/san-<which>
set -e; here="$(cd "$(dirname "$0")/.." && pwd)"; b="$1"; EXT="${EXT:?set EXT to the folder of tools/fetch.sh}"
export CCACHE_BASEDIR="$here" CCACHE_NOHASHDIR=1; if [ -n "$SAN" ]; then b="$b/san-$SAN"; mkdir -p "$b"; ln -sfn ../run "$b/run"; else python3 "$here/tools/shaders.py" "$b/data" --dxc="$EXT/dxc/bin/dxc"; mkdir -p "$b/run"; python3 "$here/tools/pack.py" "$b/run/z-shaders.pack" "$b/data" > /dev/null; fi
[ -f "$b/build.ninja" ] || cmake -S "$here" -B "$b" -G Ninja -DLF_EXT="$EXT" -DLF_SAN="$SAN" -DCMAKE_CXX_COMPILER_LAUNCHER=ccache > "$b.cmake.log" 2>&1 || { tail -30 "$b.cmake.log"; exit 1; }
python3 "$here/tools/same_names.py" "$here/src" | grep "^SAME" || true   # two types of one name: stopped the game on the Xbox once
nice ninja -C "$b" "${2:-all}" -j "${JOBS:-3}" 2>&1 | grep -v "^\[" | grep -v "ninja: Entering" || true; [ "${PIPESTATUS[0]}" = 0 ]
