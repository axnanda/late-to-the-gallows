#!/usr/bin/env bash
# Fetches the free libraries and tools, each at one fixed state, into a folder:   tools/fetch.sh FOLDER [what ...]
#   jolt     physics (MIT)                               the game needs it
#   dxc      shader compiler (Microsoft, for Linux)      for tools/shaders.py
#   dxh      DirectX-Headers (MIT)                       Linux only: Direct3D 12 without Windows
#   vkd3d    vkd3d-proton (LGPL), built here             Linux only: Direct3D 12 on Vulkan, for pictures and tests without a console (not part of the game)
#   windows  headers for tools/check_windows.sh          Linux only: reads our source as the Windows compiler would (into FOLDER/../ext-win or $LF_WIN)
#   game = jolt dxc      linux = jolt dxc dxh vkd3d      (nothing named: linux)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; to="$(mkdir -p "${1:?folder}" && cd "$1" && pwd)"; shift; [ $# -gt 0 ] || set -- linux
JOLT=84ee17ce03c6ee228032a8498f05fc9733f87121; DXH=656fef2c2310bf41060741887713670718917655; VKD3D=f5210c14b390d2d8000f5d234a3e4d97b3e6d415
DXC_URL=https://github.com/microsoft/DirectXShaderCompiler/releases/download/v1.8.2505.1/linux_dxc_2025_07_14.x86_64.tar.gz; DXC_SUM=f2213da1fc99dc8778c8823078e16ba97c7f80f86a1d4520ab1adf4b462bc48c
SDK=10.0.26100.9457; STL=vs-2022-17.10; VC=14.11.25547
get() { curl -fsSL --retry 4 --retry-delay 3 --connect-timeout 20 -o "$2" "$1"; }
at() { # at FOLDER URL COMMIT : one commit, without its history
  [ "$(git -C "$to/$1" rev-parse HEAD 2>/dev/null || true)" = "$3" ] && { echo "$1: there"; return; }
  rm -rf "${to:?}/$1"; git init -q "$to/$1"; git -C "$to/$1" remote add origin "$2"; for i in 1 2 3 4; do git -C "$to/$1" fetch -q --depth 1 origin "$3" && break; sleep $((i * 3)); done; git -C "$to/$1" -c advice.detachedHead=false checkout -q FETCH_HEAD; echo "$1: $3"; }
jolt() { at jolt https://github.com/jrouwe/JoltPhysics "$JOLT"; }
dxh() { at dxh https://github.com/microsoft/DirectX-Headers "$DXH"; }
dxc() { [ -x "$to/dxc/bin/dxc" ] && { echo "dxc: there"; return; }; get "$DXC_URL" "$to/dxc.tgz"; echo "$DXC_SUM  $to/dxc.tgz" | sha256sum -c --quiet; mkdir -p "$to/dxc"; tar xzf "$to/dxc.tgz" -C "$to/dxc"; LD_LIBRARY_PATH="$to/dxc/lib" "$to/dxc/bin/dxc" --version; }
vkd3d() { [ -f "$to/vkd3d/build.native/libs/d3d12core/libvkd3d-proton-d3d12core.so" ] && { echo "vkd3d: there"; return; }  # needs: meson ninja-build glslang-tools
  at vkd3d https://github.com/HansKristian-Work/vkd3d-proton "$VKD3D"; git -C "$to/vkd3d" submodule update -q --init --recursive --depth 1; (cd "$to/vkd3d" && meson setup --buildtype release -Denable_tests=false build.native > /dev/null && ninja -C build.native -j "${JOBS:-4}" | tail -1); }
windows() { # the Windows SDK, C++/WinRT and the C runtime from Microsoft's packages on nuget.org, Microsoft's library from GitHub: headers only, for reading, never shipped
  local w="${LF_WIN:-$to/../ext-win}" n=https://api.nuget.org/v3-flatcontainer; mkdir -p "$w/dl" "$w/msvc/src" "$w/sdk"; w="$(cd "$w" && pwd)"
  get "$n/microsoft.windows.sdk.cpp/$SDK/microsoft.windows.sdk.cpp.$SDK.nupkg" "$w/dl/sdk.zip"; unzip -q -o "$w/dl/sdk.zip" 'c/Include/*' -d "$w/sdk"
  get "$n/visualcpptools.community.vs2017layout/$VC/visualcpptools.community.vs2017layout.$VC.nupkg" "$w/dl/vc.zip"; unzip -q -o "$w/dl/vc.zip" 'lib/native/include/*.h' -d "$w/dl/vc"
  get "https://github.com/microsoft/STL/archive/refs/tags/$STL.tar.gz" "$w/dl/stl.tgz"; tar xzf "$w/dl/stl.tgz" -C "$w/msvc/src"; ln -sfn "$w/msvc/src/STL-$STL/stl/inc" "$w/msvc/stl"
  python3 -I "$here/win_headers.py" "$w" "$w"/sdk/c/Include/10.*; rm -rf "$w/dl"; echo "windows: headers in $w"; }
for w in "$@"; do case "$w" in game) jolt; dxc;; linux) jolt; dxc; dxh; vkd3d;; jolt|dxc|dxh|vkd3d|windows) "$w";; *) echo "what is $w?"; exit 2;; esac; done
