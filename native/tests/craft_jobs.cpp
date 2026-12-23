#include "test.h"
#include "../src/core/clock.h"
#include "../src/core/jobs.h"
#include "../src/core/log.h"
#include "../src/core/rng.h"
#include <algorithm>
#include <array>
#include <memory>
#include <string>
#include <thread>
#include <vector>
#if defined(__SANITIZE_THREAD__)
constexpr int Hard = 1;
#else
constexpr int Hard = 10;
#endif
TEST("jobs: many tiny groups one after the other (no wake-up is lost)") { std::atomic<u32> n{0}; for (int k = 0; k < 2000 * Hard; k++) { jobs::Group g; for (int i = 0; i < 1 + k % 7; i++) g.run([&n] { n.fetch_add(1, std::memory_order_relaxed); }); if (k % 97 == 0) std::this_thread::sleep_for(std::chrono::microseconds(200)); g.wait(); } u32 want = 0; for (int k = 0; k < 2000 * Hard; k++) want += 1 + k % 7; EXPECT(n == want); }
TEST("jobs: more jobs than the queue holds") { std::atomic<u32> n{0}; jobs::Group g; for (int i = 0; i < 20000; i++) g.run([&n] { n++; }); g.wait(); EXPECT(n == 20000); EXPECT(g.done()); }
TEST("jobs: loops inside loops inside jobs") { std::atomic<u64> sum{0}; for (int k = 0; k < 20 * Hard; k++) { jobs::Group g; for (int i = 0; i < 6; i++) g.run([&sum] { jobs::each(40, 1, [&](u32 a, u32 b) { for (; a < b; a++) jobs::each(16, 2, [&](u32 c, u32 d) { sum += d - c; }); }); }); g.wait(); } EXPECT(sum == u64(20 * Hard) * 6 * 40 * 16); }
TEST("jobs: whoever waits does only its own work") { std::atomic<bool> foreign{false}, go{false}; jobs::Group longOnes; for (u32 i = 0; i < jobs::workers() + 8; i++) longOnes.run([&] { if (jobs::isMain()) foreign = true; while (!go) std::this_thread::yield(); }); std::atomic<u32> n{0}; jobs::Group mine; for (int i = 0; i < 100; i++) mine.run([&] { n++; }); mine.wait(); EXPECT(n == 100); EXPECT(!foreign); go = true; longOnes.wait(); }
TEST("jobs: background work leaves a worker free and all of it is done") { std::atomic<u32> now{0}, most{0}, done{0}; for (int i = 0; i < 40; i++) jobs::later([&] { u32 a = ++now, m = most; while (a > m && !most.compare_exchange_weak(m, a)) {} std::this_thread::sleep_for(std::chrono::milliseconds(1)); --now; ++done; }); f64 worst = 0; for (int i = 0; i < 30; i++) { f64 t = clk::now(); std::atomic<bool> ran{false}; jobs::Group g; g.run([&] { ran = true; }); while (!ran) std::this_thread::yield(); worst = std::max(worst, clk::now() - t); } for (int i = 0; i < 5000 && done < 40; i++) std::this_thread::sleep_for(std::chrono::milliseconds(1)); EXPECT(done == 40); EXPECT(most <= std::max(1u, jobs::workers() - 1)); printf("   quick job beside background work: worst %.3f ms\n", worst * 1e3); }
TEST("jobs: captured things are kept and let go before wait() returns") { auto p = std::make_shared<int>(5); std::atomic<int> sum{0}; { jobs::Group g; for (int i = 0; i < 200; i++) { std::string s = "a longer text, so that it lies on the heap"; g.run([p, s, &sum] { sum += *p + int(s.size() > 20); }); } g.wait(); EXPECT(p.use_count() == 1); } EXPECT(sum == 1200); }
TEST("jobs: a waiting thread that sleeps is woken") { for (int k = 0; k < 6; k++) { std::atomic<u32> n{0}; jobs::Group g; g.run([&] { std::this_thread::sleep_for(std::chrono::milliseconds(12)); for (int i = 0; i < 20; i++) g.run([&] { n++; }); }); g.wait(); EXPECT(n == 20); } }
TEST("jobs: called from several threads at once") { std::atomic<u32> n{0}; std::vector<std::thread> t; for (int k = 0; k < 4; k++) t.emplace_back([&] { for (int i = 0; i < 100 * Hard; i++) jobs::each(100, 7, [&](u32 a, u32 b) { n += b - a; }); }); for (auto& x : t) x.join(); EXPECT(n == u32(4 * 100 * Hard * 100)); }
TEST("jobs: a worker has room for deep calls") { std::atomic<u32> v{0}; jobs::Group g; g.run([&] { std::array<u8, 6 << 20> big; volatile u8* p = big.data(); for (size_t i = 0; i < big.size(); i += 4096) p[i] = 1; v = p[8192]; }); while (!g.done()) std::this_thread::yield(); EXPECT(v == 1 || jobs::workers() == 0); }
TEST("jobs: what a job costs") {
    std::atomic<u32> n{0}; f64 best = 1e9, loop = 1e9, empty = 1e9; for (int k = 0; k < 60; k++) { f64 a = clk::now(); { jobs::Group g; for (int i = 0; i < 1000; i++) g.run([&n] { n.fetch_add(1, std::memory_order_relaxed); }); g.wait(); } f64 b = clk::now(); jobs::each(6000, 1, [&](u32 x, u32 y) { if (y < x) n++; }); f64 c = clk::now(); for (int i = 0; i < 100; i++) jobs::each(6, 1, [&](u32, u32) {}); f64 d = clk::now(); best = std::min(best, b - a); loop = std::min(loop, c - b); empty = std::min(empty, d - c); }
    printf("   a job %.3f us, a piece of a loop %.3f us, a whole small loop %.2f us\n", best * 1e3, loop * 1e6 / 6000, empty * 1e4); if (Hard > 1) EXPECT(best * 1e3 < 2);
}
