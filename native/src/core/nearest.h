// The N nearest of many, sorted, without a list on the heap. What is not filled is never read: a table with a counter of its own once read its last place before anything stood there, and the game fell.
#pragma once
#include "types.h"
#include <utility>
template <class T, u32 N> struct Nearest {
    struct One { f32 d = 0; T v{}; }; One at[N]; u32 n = 0;
    void add(f32 d, const T& v) { u32 k; if (n < N) k = n++; else if (d < at[N - 1].d) k = N - 1; else return; at[k] = {d, v}; for (; k > 0 && at[k - 1].d > at[k].d; k--) std::swap(at[k - 1], at[k]); }
    const One* begin() const { return at; } const One* end() const { return at + n; }
};
