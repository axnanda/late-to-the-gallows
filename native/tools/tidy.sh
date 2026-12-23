#!/usr/bin/env bash
# clang-tidy with the small set of .clang-tidy:  tools/tidy.sh BUILD_FOLDER [files of src; none: all]     needs a folder made by tools/build.sh
here="$(cd "$(dirname "$0")/.." && pwd)"; b="${1:?tools/tidy.sh BUILD_FOLDER [files]}"; shift; command -v clang-tidy > /dev/null || { echo "tidy: no clang-tidy here"; exit 0; }
mkdir -p "$b/tidy"; ninja -C "$b" -t compdb | sed 's/"command": "ccache /"command": "/; s/-fmax-errors=[0-9]*//' > "$b/tidy/compile_commands.json"; [ $# -gt 0 ] || mapfile -t files < <(find "$here/src" -name '*.cpp' ! -name uwp.cpp); [ $# = 0 ] || for f in "$@"; do files+=("$here/${f#"$here"/}"); done
printf '%s\n' "${files[@]}" | xargs -P "${JOBS:-2}" -n 4 nice clang-tidy --quiet -p "$b/tidy" --config-file="$here/.clang-tidy" 2> /dev/null | grep -E "(warning|error):" | sed "s#$here/##" | sort -u > "$b/tidy/said.txt"; cut -c1-260 "$b/tidy/said.txt"; echo "tidy: ${#files[@]} files, $(wc -l < "$b/tidy/said.txt") remarks"; [ ! -s "$b/tidy/said.txt" ]
