#!/usr/bin/env bash
# Would the Windows compiler take our source? We have none here, so clang reads every file as Microsoft's compiler would: for x86_64-pc-windows-msvc, UWP family, with the real headers of the Windows SDK, C++/WinRT and Microsoft's library.
#   tools/check_windows.sh [file ...]        without a list: all of src/. Prints only what is wrong; reads only what has changed since it was last found good, by anybody.
#   tools/check_windows.sh --self              does the check itself still see mistakes?
# The headers come from tools/fetch.sh windows (into $LF_WIN, else $EXT/../ext-win).
here="$(cd "$(dirname "$0")/.." && pwd)"; cd "$here"; EXT="${EXT:?set EXT to the folder of tools/fetch.sh}"; WIN="${LF_WIN:-$EXT/../ext-win}"; [ -d "$WIN/msvc/rt" ] || { echo "no Windows headers: tools/fetch.sh windows"; exit 2; }
if [ $# = 0 ]; then set -- $(git ls-files -co --exclude-standard 'src/*.cpp' | grep -v platform/linux.cpp); fi
export F="--target=x86_64-pc-windows-msvc19.40 -fms-compatibility -fms-extensions -fexceptions -fcxx-exceptions -nostdinc -isystem $(clang -print-resource-dir)/include -isystem $WIN/msvc/stl -isystem $WIN/msvc/rt -isystem $WIN/sdk-links -isystem $WIN/cppwinrt -isystem $EXT/jolt -Isrc
 -DWIN32 -D_WINDOWS -DWINAPI_FAMILY=WINAPI_FAMILY_APP -D_ALLOW_COMPILER_AND_STL_VERSION_MISMATCH -D_MT -D_DLL -DNOMINMAX -DWIN32_LEAN_AND_MEAN -D_CRT_SECURE_NO_WARNINGS -DUNICODE -D_UNICODE -DNDEBUG -DJPH_USE_AVX2 -DJPH_USE_AVX -DJPH_USE_SSE4_1 -DJPH_USE_SSE4_2 -DJPH_USE_LZCNT -DJPH_USE_TZCNT -DJPH_USE_F16C -DJPH_USE_FMADD -DJPH_OBJECT_STREAM -DJPH_OBJECT_LAYER_BITS=16 -DJPH_USE_CPU_COMPUTE
 -std=c++20 -fsyntax-only -mavx2 -mfma -mf16c -mbmi -mlzcnt -mpopcnt -ferror-limit=20 -Wno-everything -Werror=format -Werror=vla-extension -Werror=vla -Werror=vla-cxx-extension -Werror=c99-extensions -Werror=gnu-conditional-omitted-operand -Werror=gnu-label-as-value -Werror=gnu-imaginary-constant -Werror=c++11-narrowing -Werror=reorder-init-list -Werror=c99-designator -Werror=gnu-statement-expression -Werror=gnu-case-range -Werror=zero-length-array -Werror=return-type"
if [ "$1" = --self ]; then n=$(clang++ $F tests/windows/bad.cpp 2>&1 | grep -c "error:"); [ "$n" -ge 13 ] && echo "the check sees all $n planted mistakes" && exit 0; echo "THE CHECK IS BLIND: only $n of 13 planted mistakes seen"; exit 1; fi
export STAMPS="$WIN/good"; mkdir -p "$STAMPS"; todo="$(python3 tools/msvc_words.py --new "$F" "$@")"; out=
run() { if [ -n "$NX" ] && [ -x "$NX/slot" ]; then slot "$@"; else "$@"; fi; }
if [ -n "$todo" ]; then out="$(printf '%s\n' "$todo" | run nice xargs -P "${JOBS:-2}" -L1 sh -c 'e="$(clang++ $F $1 2>&1 | grep -E "error:" | head -6)"; if [ -z "$e" ]; then : > "$STAMPS/$0"; else printf "%s\n" "$e"; fi' | sort -u)"; fi; [ -z "$out" ] || printf '%s\n' "$out"
python3 tools/msvc_words.py "$@" && [ -z "$out" ] && echo "Windows: $# files are fine ($(printf '%s' "$todo" | grep -c .) read again)"
