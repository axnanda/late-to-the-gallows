#include "inner.h"
namespace matter { Answer Ans; static bool have; void askStart() { have = false; } void askStep() {} void ask(const std::string&) { have = true; Ans = {}; Ans.says = "Not yet."; } const Answer* answer() { return have ? &Ans : nullptr; } bool doStep(u32) { return false; } const Wheels& wheels() { static Wheels w; return w; } std::string wheelWish(u32, u32, u32) { return {}; } }
