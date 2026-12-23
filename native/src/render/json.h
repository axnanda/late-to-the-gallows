// A small JSON reader for the heads of models and other data made by our own tools. Values keep pointers into the text: the text must live as long as they are read. No exceptions; a broken text gives empty values.
#pragma once
#include "../core/types.h"
#include <cstdlib>
#include <string>
#include <vector>
namespace json {
struct Val {
    enum Kind : u8 { Null, Bool, Num, Str, Arr, Obj } kind = Null; f64 n = 0; std::string_view s; std::vector<Val> v; std::vector<std::string_view> k;
    const Val& operator[](std::string_view key) const { static const Val none; for (size_t i = 0; i < k.size(); i++) if (k[i] == key) return v[i]; return none; }
    const Val& operator[](size_t i) const { static const Val none; return i < v.size() && kind == Arr ? v[i] : none; }
    size_t size() const { return v.size(); } explicit operator bool() const { return kind != Null; } bool has(std::string_view key) const { for (auto x : k) if (x == key) return true; return false; }
    f32 num(f32 otherwise = 0) const { return kind == Num || kind == Bool ? f32(n) : otherwise; } u32 uns(u32 otherwise = 0) const { return kind == Num || kind == Bool ? u32(n) : otherwise; } i32 whole(i32 otherwise = 0) const { return kind == Num ? i32(n) : otherwise; } std::string str(const char* otherwise = "") const { return kind == Str ? std::string(s) : std::string(otherwise); }
};
struct Reader {
    const char *p, *e; void blank() { while (p < e && (*p == ' ' || *p == '\n' || *p == '\t' || *p == '\r')) p++; }
    std::string_view text() { const char* a = ++p; while (p < e && *p != '"') p += *p == '\\' ? 2 : 1; std::string_view s(a, size_t((p < e ? p : e) - a)); if (p < e) p++; return s; }   // escapes stay as they are: our names have none
    Val value(int deep = 0) {
        blank(); Val r; if (p >= e || deep > 32) return r;
        if (*p == '{' || *p == '[') { bool o = *p++ == '{'; r.kind = o ? Val::Obj : Val::Arr; for (;;) { blank(); if (p >= e) break; if (*p == '}' || *p == ']') { p++; break; } if (*p == ',') { p++; continue; } if (o) { if (*p != '"') { p = e; break; } r.k.push_back(text()); blank(); if (p < e && *p == ':') p++; } const char* was = p; r.v.push_back(value(deep + 1)); if (p == was) { p = e; break; } } if (o) r.v.resize(r.k.size()); return r; }
        if (*p == '"') { r.kind = Val::Str; r.s = text(); return r; }
        if (*p == 't' || *p == 'f') { r.kind = Val::Bool; r.n = *p == 't'; p += *p == 't' ? 4 : 5; return r; } if (*p == 'n') { p += 4; return r; }
        char b[40]; size_t n = 0; while (p < e && n < 39 && (strchr("+-.eE", *p) || (*p >= '0' && *p <= '9'))) b[n++] = *p++; b[n] = 0; if (n) { r.kind = Val::Num; r.n = strtod(b, nullptr); } return r;
    }
};
inline Val read(std::string_view t) { Reader r{t.data(), t.data() + t.size()}; return r.value(); }
}
