#!/bin/bash
# Builds one or more vehicles: tools/vehicles/make.sh van pickup ...   PY = python with bpy, NODE_PATH = npm tools, VEH_TMP = a scratch folder
cd "$(dirname "$0")"; for t in "$@"; do $PY $t.py export && node pack.mjs $VEH_TMP/$t.glb ../../assets/models/vehicles/$t.glb $MM || echo "FAILED $t"; done
