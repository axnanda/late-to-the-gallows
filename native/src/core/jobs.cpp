// One queue under one lock, short sleeps. Every decision (is there work, who sleeps, who looks around) is taken while the lock is held, so no wake-up can get lost.
#include "jobs.h"
#include "log.h"
#include <algorithm>
#include <condition_variable>
#include <deque>
#include <mutex>
#include <thread>
#include <vector>
#include <immintrin.h>
#if defined(_WIN32)
#include <windows.h>
#include <process.h>
#else
#include <pthread.h>
#endif
namespace jobs {
constexpr u32 N = 4096; constexpr size_t StackBytes = 8u << 20;
alignas(64) static std::mutex mx; static std::condition_variable work, finished;
static std::unique_lock<std::mutex> hold() { std::unique_lock l(mx, std::defer_lock); for (int i = 0; i < 64; i++) { if (l.try_lock()) return l; _mm_pause(); } l.lock(); return l; } // it is only ever held for some instructions: going to sleep for it would cost more
static Task ring[N]; static u32 head, tail;                                  // under mx: quick jobs, oldest at head; a hole has go == nullptr
static std::deque<Task> slow; static u32 slowNow, slowMost = ~0u, sleeping, looking; static bool ending; // under mx
alignas(64) static std::atomic<u32> pending{0};                              // quick jobs in the ring, for those who look without the lock
alignas(64) static std::atomic<u32> waiters{0};                              // threads asleep in Group::wait
static u32 count; static std::thread::id mainId; static thread_local u32 me;
#if defined(_WIN32)
static std::vector<HANDLE> pool;
#else
static std::vector<pthread_t> pool;
#endif
static void taken(const Task& t) { if (t.g) t.g->queued.store(t.g->queued.load(std::memory_order_relaxed) - 1, std::memory_order_relaxed); pending.store(pending.load(std::memory_order_relaxed) - 1, std::memory_order_relaxed); }
static bool takeFirst(Task& t) { while (head != tail) { Task& r = ring[head++ % N]; if (r.go) { t = r; taken(t); return true; } } return false; }
static bool takeOwn(Group* g, Task& t) { if (g->queued.load(std::memory_order_relaxed)) for (u32 i = tail; i != head; i--) { Task& r = ring[(i - 1) % N]; if (!r.go || r.g != g) continue; t = r; r.go = nullptr; taken(t); while (tail != head && !ring[(tail - 1) % N].go) tail--; return true; } return false; }
static void finish(Task& t) { t.go(t.b); if (Group* g = t.g; g && g->left.fetch_sub(1, std::memory_order_seq_cst) == 1 && waiters.load(std::memory_order_seq_cst)) { { std::lock_guard l(mx); } finished.notify_all(); } } // g may be gone after the subtraction
static bool maySlow() { return !slow.empty() && slowNow < std::max(1u, std::min(slowMost, count - 1)); }
static void body(u32 number) {
    me = number; quickFloats(); auto l = hold();
    for (;;) {
        Task t; bool isSlow = false;
        if (!takeFirst(t)) {
            if (maySlow()) { t = slow.front(); slow.pop_front(); slowNow++; isSlow = true; }
            else if (ending) return;
            else { // look around for some microseconds, then sleep
                if (looking < 2) { looking++; l.unlock(); for (int i = 0; i < 400 && !pending.load(std::memory_order_relaxed); i++) _mm_pause(); l = hold(); looking--; }
                if (head == tail && !maySlow() && !ending) { sleeping++; work.wait(l); sleeping--; }
                continue;
            }
        }
        bool more = sleeping && !looking && (head != tail || maySlow()); l.unlock(); if (more) work.notify_one(); // whoever takes work calls the next one if there is more
        finish(t); l = hold(); if (isSlow) slowNow--;
    }
}
void quickFloats() { _mm_setcsr(_mm_getcsr() | 0x8040); }
void start(u32 n) {
    mainId = std::this_thread::get_id(); quickFloats(); count = std::max(1u, n); ending = false; slowMost = ~0u;
    for (u32 i = 0; i < count; i++) {
#if defined(_WIN32)
        HANDLE h = (HANDLE)_beginthreadex(nullptr, (unsigned)StackBytes, [](void* p) -> unsigned { body((u32)(size_t)p); return 0; }, (void*)size_t(i + 1), STACK_SIZE_PARAM_IS_A_RESERVATION, nullptr); CHECK(h, "no thread"); SetThreadDescription(h, L"worker"); pool.push_back(h);
#else
        pthread_attr_t a; pthread_attr_init(&a); pthread_attr_setstacksize(&a, StackBytes); pthread_t h; CHECK(pthread_create(&h, &a, [](void* p) -> void* { body((u32)(size_t)p); return nullptr; }, (void*)size_t(i + 1)) == 0, "no thread"); pthread_attr_destroy(&a); pool.push_back(h);
#endif
    }
}
void stop() { // quick jobs are still done, later() ones that have not begun are dropped
    { std::lock_guard l(mx); ending = true; slow.clear(); } work.notify_all();
#if defined(_WIN32)
    for (HANDLE h : pool) { WaitForSingleObject(h, INFINITE); CloseHandle(h); }
#else
    for (pthread_t h : pool) pthread_join(h, nullptr);
#endif
    pool.clear(); count = 0;
}
u32 workers() { return count; } bool isMain() { return std::this_thread::get_id() == mainId; } u32 self() { return me; }
static void push(const Task& t, u32 n) { // the same job n times
    u32 put = 0, wake = 0; { auto l = hold(); while (put < n && tail - head < N) { ring[tail++ % N] = t; put++; } if (t.g) t.g->queued.fetch_add(put, std::memory_order_relaxed); pending.fetch_add(put, std::memory_order_relaxed); wake = std::min(sleeping, put > looking ? put - looking : 0); }
    if (wake > 1 && wake >= count) work.notify_all(); else while (wake--) work.notify_one();
    if (put < n) for (; put < n; put++) { Task k = t; finish(k); }           // the queue is full: do it here
}
void Group::put(const Task& t) { left.fetch_add(1, std::memory_order_relaxed); push(t, 1); if (waiters.load(std::memory_order_seq_cst)) { { std::lock_guard l(mx); } finished.notify_all(); } } // a sleeping owner may be the only one who can take it
void Group::wait() {
    for (int idle = 0; !done(); idle++) {
        Task t; bool got = false; if (queued.load(std::memory_order_relaxed)) { auto l = hold(); got = takeOwn(this, t); }
        if (got) { finish(t); idle = -1; } else if (idle < 512) _mm_pause(); else if (idle < 4096) std::this_thread::yield();
        else { auto l = hold(); waiters.fetch_add(1, std::memory_order_seq_cst); finished.wait(l, [&] { return left.load(std::memory_order_seq_cst) == 0 || (got = takeOwn(this, t)); }); waiters.fetch_sub(1, std::memory_order_relaxed); l.unlock(); if (got) { finish(t); idle = -1; } }
    }
}
void laterAtMost(u32 n) { { auto l = hold(); slowMost = std::max(1u, n); } work.notify_all(); }
void laterTask(const Task& t) { if (!count) { Task k = t; finish(k); return; } bool wake; { auto l = hold(); slow.push_back(t); wake = sleeping && maySlow(); } if (wake) work.notify_one(); }
void each(u32 n, u32 piece, Ref<void(u32, u32)> f) {
    if (!n) return; piece = std::max(1u, piece); if (n <= piece || !count) return f(0, n);
    struct Loop { alignas(64) std::atomic<u32> next{0}; alignas(64) u32 n, piece; Ref<void(u32, u32)> f; void go() { for (;;) { u32 a = next.fetch_add(piece, std::memory_order_relaxed); if (a >= n) return; f(a, std::min(n, a + piece)); } } } loop{{0}, n, piece, f};
    alignas(64) Group g; Loop* p = &loop; u32 k = std::min(count, (n - 1) / piece); g.left.store(k, std::memory_order_relaxed); push(Task([p] { p->go(); }, &g), k); p->go(); g.wait();
}
}
