# The console program (and the same for a Windows PC). Included by CMakeLists.txt under MSVC. Only LiveFree.exe is made here; tools/package.ps1 puts the package together by hand, so that every step of it can be read.
if(NOT CMAKE_SYSTEM_NAME STREQUAL "WindowsStore")
  message(FATAL_ERROR "Configure with -DCMAKE_SYSTEM_NAME=WindowsStore -DCMAKE_SYSTEM_VERSION=10.0 : tools/package.ps1 does it")
endif()
add_executable(LiveFree WIN32 src/platform/uwp.cpp)
target_link_libraries(LiveFree PRIVATE lf WindowsApp.lib d3d12.lib dxgi.lib dxguid.lib xaudio2.lib)
target_compile_options(lf PUBLIC /Zi /Ob3 /Gw /Gy)
target_link_options(LiveFree PRIVATE /DEBUG:FULL /OPT:REF /OPT:ICF /INCREMENTAL:NO /STACK:8388608 "/MAP:${CMAKE_BINARY_DIR}/LiveFree.map")
set_target_properties(LiveFree PROPERTIES
  VS_WINDOWS_TARGET_PLATFORM_MIN_VERSION 10.0.17763.0
  VS_GLOBAL_GenerateAppxPackageOnBuild false
  VS_GLOBAL_AppxPackageSigningEnabled false
  VS_GLOBAL_AppxBundle Never)
