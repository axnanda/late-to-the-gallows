#!/usr/bin/env python3
"""Finds two types (or inline functions, inline variables, templates) of the same full name in different files of src/.

The linker keeps ONE of them and uses it for both, without a word: the constructor of one runs on the memory of the other. That stopped the game on the Xbox once.
Types of one .cpp belong into an anonymous namespace:  namespace { struct List { ... }; }
    python3 tools/same_names.py [folder = src]        exit code 1 if there are any
    python3 tools/same_names.py --self                does it still see planted mistakes?
"""
import os, re, sys, collections
TOK = re.compile(r'//[^\n]*|/\*.*?\*/|R"([^(\s]*)\(.*?\)\1"|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])+\'|^[ \t]*#(?:\\\n|[^\n])*|[A-Za-z_]\w*|::|\d(?:[\w.]|\'(?=\w))*|\S', re.S | re.M)


def tokens(text):
    line, last, out = 1, 0, []
    for m in TOK.finditer(text):
        t = m.group(0); line += text.count('\n', last, m.start()); last = m.start()
        if t.startswith(('//', '/*', '#')) or (t.lstrip().startswith('#')): continue
        out.append((t, line))
    return out


def names(text):
    """yields (full name, kind, line, body) of what is defined at namespace level and has a name for the linker"""
    T = tokens(text); n = len(T); i = 0; stack = []          # stack of ('ns', name or None) or ('x',)
    def close(k):                                               # index after the bracket that opens at k
        a = T[k][0]; b = {'{': '}', '(': ')', '[': ']'}[a]; d = 0
        while k < n:
            if T[k][0] == a: d += 1
            elif T[k][0] == b:
                d -= 1
                if not d: return k + 1
            k += 1
        return n
    while i < n:
        t = T[i][0]
        if t == '}':
            if stack: stack.pop()
            i += 1; continue
        if t == 'namespace' or (t == 'inline' and i + 1 < n and T[i + 1][0] == 'namespace'):
            j = i + 1 + (t == 'inline'); name = ''
            while j < n and T[j][0] not in '{;=': name += T[j][0]; j += 1
            if j < n and T[j][0] == '{': stack.append(name or None); i = j + 1; continue
            while j < n and T[j][0] != ';': j += 1
            i = j + 1; continue
        if t == 'extern' and i + 2 < n and T[i + 1][0].startswith('"') and T[i + 2][0] == '{': stack.append(''); i += 3; continue
        # one declaration: up to ';' or a body
        j = i; head = []; body = None; angle = 0; end = None
        while j < n:
            u = T[j][0]
            if u == ';': end = j + 1; break
            if u in '([': k = close(j); head.append(u + ('' if k - j <= 2 else '..') + (')' if u == '(' else ']')); j = k; continue
            if u == '{':
                k = close(j); body = ' '.join(x[0] for x in T[j:k]); 
                init = '=' in head or (head and any(h[0] in '([' for h in head) is False and not any(h in ('struct', 'class', 'union', 'enum') for h in head))
                if init: head.append('{}'); j = k; body2 = body; continue
                end = k; break
            if u == '}': end = j; break
            head.append(u); j += 1
        if end is None: end = n
        path = [s for s in stack if s != '']
        if None not in path and head and end > i:
            full = lambda s: '::'.join(path + [s]); line = T[i][1]; h = head
            start = 0
            if h[0] == 'template':                              # template < ... >
                d = 0; k = 1
                while k < len(h):
                    d += (h[k] == '<') - (h[k] == '>'); k += 1
                    if not d: break
                start = k
            rest = h[start:]
            while rest and rest[0] in ('[]', '[..]', 'typedef', 'constexpr') and rest[0] != 'constexpr': rest = rest[1:]
            if 'friend' in rest[:1] or 'using' in rest[:1]: pass
            elif body is not None:
                k = next((q for q, w in enumerate(rest) if w in ('struct', 'class', 'union', 'enum')), None)
                func = any(w.startswith('(') for w in rest)
                if k is not None and not func:
                    r = rest[k + 1:]
                    while r and (r[0] in ('class', 'struct') or r[0].startswith(('[', '(')) or r[0] in ('alignas',)): r = r[1:]
                    while len(r) > 2 and r[1] == '::': r = [r[0] + '::' + r[2]] + r[3:]   # struct Rig::Goal
                    if r and re.match(r'[A-Za-z_]', r[0]) and not ('<' in r[1:2]): yield full(r[0]), 'type', line, body
                elif func and 'static' not in rest and ('inline' in rest or 'constexpr' in rest or start):
                    k = next(q for q, w in enumerate(rest) if w.startswith('('))
                    if k and re.match(r'[A-Za-z_]', rest[k - 1]) and '::' not in rest[k - 2:k - 1] and 'operator' not in rest: yield full(rest[k - 1]) + '()', 'function', line, body
            if body is None and 'inline' in rest and 'static' not in rest and '=' in rest: yield full(rest[rest.index('=') - 1]), 'variable', line, ' '.join(rest)
        i = max(end, i + 1)
        if body is not None and i < n and T[i][0] != ';' and any(w in ('struct', 'class', 'union', 'enum') for w in head) and not any(w.startswith('(') for w in head):   # } a, b;
            while i < n and T[i][0] != ';': i = close(i) if T[i][0] in '{([' else i + 1
            i += 1


def look(files):
    seen = collections.defaultdict(list)
    for f, text in files:
        for name, kind, line, body in names(text): seen[(name, kind)].append((f, line, body))
    bad = []
    for (name, kind), where in sorted(seen.items()):
        if len({w[0] for w in where}) > 1 and any(w[0].endswith('.cpp') for w in where):
            if kind == 'function' and len({w[2] for w in where}) == 1: continue
            bad.append(f"{name} ({kind}): " + ', '.join(f"{f}:{l}" for f, l, _ in where) + ('' if len({w[2] for w in where}) > 1 else '   (the same text today)'))
    return bad


def main():
    if '--self' in sys.argv:
        a = 'namespace a { struct S { int x; }; static int f() { return 1; } namespace { struct T { int q; }; } enum class E : int { A }; inline int g() { return 1; } struct K; }\nstruct Free { int a; } one;'
        b = '// struct S\nnamespace a { struct S final : B { int y; void m() { struct T {}; } }; int f2() { struct U { int a; }; return 0; } namespace { struct T { int z; }; } enum class E { B }; inline int g() { return 2; } }\nstruct Free { int b; };'
        got = look([('a.cpp', a), ('b.cpp', b)]); ok = [x.split(' ')[0] for x in got] == ['Free', 'a::E', 'a::S', 'a::g()']; print('\n'.join(got)); print('sees all planted mistakes' if ok else 'THE CHECK IS BLIND'); sys.exit(not ok)
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src'); files = []
    for d, _, fs in os.walk(root):
        for f in sorted(fs):
            if f.endswith(('.cpp', '.h')): p = os.path.join(d, f); files.append((os.path.relpath(p, os.path.dirname(os.path.abspath(root))), open(p, encoding='utf-8').read()))
    bad = look(files)
    for b in bad: print('SAME NAME: ' + b)
    print(f'same names: {len(files)} files, {len(bad)} found'); sys.exit(bool(bad))


main()
