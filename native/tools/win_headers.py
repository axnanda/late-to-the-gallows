#!/usr/bin/env python3
"""For tools/fetch.sh windows: makes the headers of Windows readable on a system that tells large letters from small ones, and gives the old runtime headers what the new library asks of them."""
import os, re, sys
w, inc = sys.argv[1:3]
def link(dst, dirs, prefix=''):
    os.makedirs(dst, exist_ok=True); names, real = set(), {}
    for d in dirs:
        for r, _, fs in os.walk(d):
            for f in fs:
                p = os.path.join(r, f); rel = os.path.relpath(p, d); real.setdefault(rel.lower(), p); names.add(rel)
                if f.lower().endswith(('.h', '.inl')): names |= {m.replace('\\', '/') for m in re.findall(r'#\s*include\s*[<"]([^">]+)[>"]', open(p, errors='ignore').read())}
    for m in names | {x.lower() for x in names}:
        k = m[len(prefix):] if m.lower().startswith(prefix) else m; p = real.get(k.lower()); q = os.path.join(dst, prefix + k)
        if p and '..' not in k and not os.path.lexists(q): os.makedirs(os.path.dirname(q), exist_ok=True); os.symlink(p, q)
    return names, real
link(os.path.join(w, 'sdk-links'), [os.path.join(inc, d) for d in ('ucrt', 'shared', 'um', 'winrt')])
names, real = link(os.path.join(w, 'cppwinrt'), [os.path.join(inc, 'cppwinrt', 'winrt')], 'winrt/')
for m in names:  # a door that no other header names: its spelling is that of its inner file
    if m.lower().startswith('winrt/impl/') and m.endswith('.0.h'):
        p = real.get(m[11:-4].lower() + '.h'); q = os.path.join(w, 'cppwinrt', 'winrt', m[11:-4] + '.h')
        if p and not os.path.lexists(q): os.symlink(p, q)
rt = os.path.join(w, 'msvc', 'rt'); os.makedirs(rt, exist_ok=True); vc = os.path.join(w, 'dl', 'vc', 'lib', 'native', 'include')
for h in 'vcruntime vcruntime_new vcruntime_new_debug vcruntime_string vcruntime_exception vcruntime_typeinfo vcruntime_startup vadefs sal concurrencysal crtdefs eh excpt setjmp setjmpex limits stdint stdbool stdarg iso646 varargs use_ansi ammintrin typeinfo'.split():
    p = os.path.join(vc, h + '.h')
    if os.path.exists(p): open(os.path.join(rt, h + '.h'), 'w').write(open(p, errors='replace').read())
def put(name, before='', after=''):
    p = os.path.join(rt, name); t = open(p).read()
    if 'LF_COMPAT' not in t: open(p, 'w').write(before + t + after)
put('vcruntime.h', '''#pragma once
#define LF_COMPAT
#define _HAS_CXX17 1
#define _HAS_CXX20 1
#define _HAS_CXX23 0
#define _HAS_CXX26 0
#define _HAS_NODISCARD 1
#define _NODISCARD [[nodiscard]]
#define _MSVC_CONSTEXPR
#define _CRT_SATELLITE_1 __declspec(dllimport)
#define _CRT_SATELLITE_2 __declspec(dllimport)
#define _CRT_SATELLITE_ATOMIC_WAIT __declspec(dllimport)
#define _CRT_SATELLITE_CODECVT_IDS __declspec(dllimport)
#define _CRT_SATELLITE_CODECVT_IDS_NOIMPORT
#define _HAS_ALIGNED_NEW 1
''')
put('vcruntime_new.h', after='''
#ifndef LF_COMPAT_NEW
#define LF_COMPAT_NEW
namespace std { enum class align_val_t : size_t {}; }
void* operator new(size_t, std::align_val_t); void* operator new[](size_t, std::align_val_t); void operator delete(void*, std::align_val_t) noexcept; void operator delete[](void*, std::align_val_t) noexcept; void operator delete(void*, size_t, std::align_val_t) noexcept; void operator delete[](void*, size_t, std::align_val_t) noexcept;
void* operator new(size_t, std::align_val_t, std::nothrow_t const&) noexcept; void* operator new[](size_t, std::align_val_t, std::nothrow_t const&) noexcept;
#endif
''')
