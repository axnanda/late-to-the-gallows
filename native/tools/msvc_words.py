#!/usr/bin/env python3
"""Things that GCC and clang take and the Microsoft compiler does not, found by reading: names of extensions, too long texts, and standard headers that are only there by luck."""
import hashlib, os, re, sys
BAD = [(r'__attribute__|__builtin_|__extension__|__PRETTY_FUNCTION__|__int128|\btypeof\b|__restrict__', 'GNU extension'), (r'\b(strcasecmp|strncasecmp|popen|usleep|gettimeofday|localtime_r|gmtime_r|strndup|asprintf|random)\s*\(', 'not on Windows'),
       (r'\b(ssize_t|uint|ulong|ushort)\b(?!\d)', 'type that is not on Windows'), (r'\bM_PI\b|\bM_SQRT', 'M_PI needs _USE_MATH_DEFINES: use core/math.h'), (r'#\s*include\s*<(unistd|sys/|dirent|pthread|bits/)', 'header of Linux'), (r'\bcase\s+[^:;]+\.\.\.', 'range of cases'), (r'\?:', 'a ?: b')]
NEED = {'algorithm': 'sort stable_sort partial_sort nth_element lower_bound upper_bound find find_if find_if_not any_of all_of none_of remove remove_if reverse shuffle fill fill_n copy copy_n copy_if rotate unique max_element min_element clamp min max count count_if partition equal_range make_heap push_heap pop_heap iter_swap transform generate minmax_element binary_search is_sorted for_each replace', 'cmath': 'sqrt cbrt exp log sin cos tan atan2 atan asin acos pow floor ceil round fmod hypot isfinite isnan lround sinf cosf sqrtf',
        'functional': 'function hash greater less plus', 'array': 'array', 'vector': 'vector', 'string': 'string to_string stoi stof stod stol getline', 'string_view': 'string_view', 'map': 'map multimap', 'unordered_map': 'unordered_map unordered_multimap', 'unordered_set': 'unordered_set', 'set': 'set multiset', 'deque': 'deque', 'queue': 'queue priority_queue', 'memory': 'unique_ptr shared_ptr make_unique make_shared', 'atomic': 'atomic atomic_flag memory_order_relaxed',
        'mutex': 'mutex lock_guard unique_lock scoped_lock recursive_mutex once_flag call_once', 'thread': 'thread this_thread jthread', 'condition_variable': 'condition_variable', 'numeric': 'accumulate iota gcd lcm', 'limits': 'numeric_limits', 'optional': 'optional nullopt', 'variant': 'variant visit', 'tuple': 'tuple tie make_tuple', 'bitset': 'bitset', 'span': 'span', 'chrono': 'chrono', 'bit': 'popcount countl_zero countr_zero bit_cast bit_width bit_ceil has_single_bit', 'sstream': 'stringstream istringstream ostringstream', 'fstream': 'ifstream ofstream', 'filesystem': 'filesystem', 'random': 'mt19937', 'initializer_list': 'initializer_list', 'utility': 'swap move forward exchange', 'complex': 'complex', 'iterator': 'back_inserter'}
GIVES = {'algorithm': ['utility'], 'string': ['string_view', 'initializer_list', 'utility'], 'vector': ['initializer_list', 'utility'], 'map': ['utility', 'tuple', 'initializer_list'], 'unordered_map': ['utility', 'initializer_list', 'vector'], 'functional': ['tuple', 'utility', 'vector', 'unordered_map'], 'mutex': ['thread', 'chrono', 'tuple', 'utility'], 'thread': ['chrono', 'tuple', 'utility'], 'condition_variable': ['mutex', 'chrono', 'utility'], 'memory': ['utility', 'atomic', 'tuple'], 'sstream': ['string'], 'fstream': ['string'], 'filesystem': ['string', 'vector', 'chrono'], 'array': ['utility'], 'deque': ['utility', 'initializer_list'], 'random': ['vector', 'string', 'cmath', 'algorithm'], 'set': ['utility'], 'queue': ['vector', 'deque', 'algorithm'], 'optional': ['utility'], 'variant': ['utility'], 'span': ['array', 'utility'], 'bitset': ['string'], 'complex': ['cmath'], 'tuple': ['utility'], 'numeric': [], 'atomic': ['utility']}
WHERE = {n: h for h, l in NEED.items() for n in l.split()}
memo = {}
def headers(p, seen):
    if p in seen or not os.path.exists(p): return set()
    seen.add(p); t = open(p, encoding='utf-8', errors='replace').read(); out = set(re.findall(r'#\s*include\s*<([a-z_/]+)(?:\.h)?>', t))
    for q in re.findall(r'#\s*include\s*"([^"]+)"', t):
        for base in (os.path.dirname(p), 'src'):
            f = os.path.normpath(os.path.join(base, q))
            if os.path.exists(f): out |= headers(f, seen); break
    return out
def key(p, flags): # the file, everything of ours that it includes, and the flags
    seen = set(); headers(p, seen); h = hashlib.sha1(flags.encode())
    for q in sorted(seen):
        if os.path.exists(q): h.update(open(q, 'rb').read())
    return h.hexdigest()
if sys.argv[1:2] == ['--new']:
    for p in sys.argv[3:]:
        k = key(p, sys.argv[2])
        if not os.path.exists(os.path.join(os.environ['STAMPS'], k)): print(k, p)
    sys.exit()
def strip(t): return re.sub(r'//[^\n]*|/\*.*?\*/', lambda m: '\n' * m[0].count('\n'), re.sub(r'"(?:\\.|[^"\\\n])*"', '""', t), flags=re.S)
n = 0
for p in sys.argv[1:]:
    raw = open(p, 'rb').read(); t = raw.decode('utf-8', 'replace'); jolt = 'Jolt/' in t
    if raw[:3] == b'\xef\xbb\xbf': print(f'{p}: starts with a BOM'); n += 1
    for m in re.finditer(r'"((?:\\.|[^"\\\n])*)"', t):
        if len(m[1]) > 16000: print(f'{p}:{t.count(chr(10), 0, m.start()) + 1}: text of {len(m[1])} characters in one piece (Microsoft: 16380)'); n += 1
    for m in re.finditer(r'R"(\w*)\((.*?)\)\1"', t, re.S):
        if len(m[2]) > 16000: print(f'{p}:{t.count(chr(10), 0, m.start()) + 1}: raw text of {len(m[2])} characters (Microsoft: 16380)'); n += 1
    s = strip(t)
    if p.endswith('.cpp') and '_WIN32' not in s and 'uwp.cpp' not in p and 'linux.cpp' not in p:
        for r, why in BAD:
            for m in re.finditer(r, s): print(f'{p}:{s.count(chr(10), 0, m.start()) + 1}: {m[0].strip()}: {why}'); n += 1
    have = headers(p, set())
    for h in list(have): have |= set(GIVES.get(h, []))
    miss = {}
    for m in re.finditer(r'\bstd::(\w+)', s):
        h = WHERE.get(m[1])
        if h and h not in have and not (h == 'cmath' and 'math' in have): miss.setdefault(h, m[1])
    for h, w in miss.items(): print(f'{p}: std::{w} wants #include <{h}>'); n += 1
sys.exit(1 if n else 0)
