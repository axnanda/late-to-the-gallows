// Tests:  TEST("jobs: every piece once") { EXPECT(x == 1); NEAR(a, b, .01f); }     lf_tests [part of a name] [--list]
#pragma once
#include "../src/core/types.h"
#include <string>
std::string& testOption(const char* name);                              // what plat::option gives in tests: testOption("drive") = "van,25"; empty again when the test is over
struct TestCase { const char* name; void (*f)(); TestCase* next; static TestCase*& first() { static TestCase* p; return p; } TestCase(const char* n, void (*g)()) : name(n), f(g), next(first()) { first() = this; } };
void testFail(const char* file, int line, const char* fmt, ...);
#define TEST_(id, name) static void id(); static TestCase LF_CAT(id, _case)(name, id); static void id()
#define TEST(name) TEST_(LF_CAT(test_, __COUNTER__), name)
#define EXPECT(...) do { if (!(__VA_ARGS__)) testFail(__FILE__, __LINE__, "%s", #__VA_ARGS__); } while (0)
#define NEAR(a, b, d) do { double a_ = double(a), b_ = double(b); if (!(a_ - b_ <= double(d) && b_ - a_ <= double(d))) testFail(__FILE__, __LINE__, "%s = %g, expected %g", #a, a_, b_); } while (0)
