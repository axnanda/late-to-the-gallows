#!/usr/bin/env bash
# Turns the calls of a fall ("CALLS:" in the output of livefree) into functions and lines:   tools/calls.sh PROGRAM < output
exe="${1:?program}"; grep -oE "$(basename "$exe")\([^)]*\) ?\[0x[0-9a-f]+\]|$(basename "$exe")\(\+0x[0-9a-f]+\)" | grep -oE "\+0x[0-9a-f]+\)" | tr -d '+)' | head -40 | xargs -r addr2line -Cfpie "$exe" | sed -E 's#/[^ ]*/(src|ext)/#\1/#; s/\(discriminator [0-9]+\)//' | cut -c1-200
