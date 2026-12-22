#!/bin/sh
# Rebuilds every people asset. Needs node with three, and python with numpy, opencv, pillow.
# Usage: build.sh <node_modules> <python> <work dir with av/ anim/ (Rocketbox downloads)> <assets/models>
set -e; H=$(cd "$(dirname "$0")" && pwd); W=$3; mkdir -p "$W/raw" "$W/tex" "$W/pack"
node "$H/extract.mjs" "$1" "$W/av" "$W/anim" "$W/raw"
"$2" -I "$H/textures.py" "$W/av" "$W/raw" "$W/tex"
node "$H/clips.mjs" "$W/raw" "$W/pack"
"$2" -I "$H/encode.py" "$W/tex" "$4"
node "$H/mesh.mjs" "$1" "$W/raw" "$W/tex" "$W/pack" "$4/people.bin"
