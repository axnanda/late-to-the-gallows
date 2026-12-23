// Work spread over the machine's threads. The console gives the game 3 cores (6 threads): the main thread, the sound thread and up to 5 workers.
//   jobs::Group g; g.run([&]{ ... }); g.run(...); g.wait();     // wait() does this group's own work and nothing else, so the main thread never catches a long foreign job
//   jobs::each(count, 64, [&](u32 from, u32 to){ ... });        // a loop in pieces of 64: make a piece worth 10 microseconds or more
// A job costs about .1 microseconds and allocates nothing if what it captures is plain data of up to 48 bytes (references, numbers); anything else goes to the heap: fine while loading.
// Workers have 8 MiB of stack. The main thread of the console has 1 MiB: no big arrays there, deep calls (Jolt, loaders) belong on workers.
#pragma once
#include "types.h"
#include <atomic>
#include <new>
#include <type_traits>
#include <utility>
namespace jobs {
struct Group;
struct Task { // a job, moved about as plain bytes
    void (*go)(void*) = nullptr; Group* g = nullptr; alignas(8) u8 b[48];
    Task() = default;
    template <class F> requires(!std::is_same_v<std::decay_t<F>, Task>) explicit Task(F&& f, Group* own = nullptr) : g(own) {
        using D = std::decay_t<F>;
        if constexpr (std::is_trivially_copyable_v<D> && std::is_trivially_destructible_v<D> && sizeof(D) <= sizeof b && alignof(D) <= 8) { ::new ((void*)b) D(std::forward<F>(f)); go = [](void* p) { (*std::launder(static_cast<D*>(p)))(); }; }
        else { D* d = new D(std::forward<F>(f)); memcpy(b, &d, sizeof d); go = [](void* p) { D* k; memcpy(&k, p, sizeof k); (*k)(); delete k; }; }
    }
};
template <class Sig> struct Ref; // a callable that is only used while its owner waits: no copy, no allocation
template <class... A> struct Ref<void(A...)> { void* o; void (*f)(void*, A...); template <class F> requires(!std::is_same_v<std::decay_t<F>, Ref>) Ref(F&& x) : o(const_cast<void*>(static_cast<const void*>(std::addressof(x)))), f([](void* p, A... a) { (*static_cast<std::remove_reference_t<F>*>(p))(a...); }) {} void operator()(A... a) const { f(o, a...); } };
void start(u32 workers); void stop(); u32 workers();
struct Group : NoCopy { std::atomic<u32> left{0}, queued{0}; template <class F> void run(F&& f) { put(Task(std::forward<F>(f), this)); } void wait(); bool done() const { return left.load(std::memory_order_acquire) == 0; } ~Group() { wait(); } void put(const Task& t); };
void each(u32 count, u32 piece, Ref<void(u32, u32)> f);
void laterTask(const Task& t); template <class F> void later(F&& f) { laterTask(Task(std::forward<F>(f))); }   // long background work (loading), in the order it was given; never more than laterAtMost() at a time, so quick work always finds a worker
void laterAtMost(u32 n);                      // while loading: all but one (the start value); while playing: 1 or 2
bool isMain(); u32 self();                    // self: 1..workers() on a worker, 0 on every other thread
void quickFloats();                           // numbers below 1e-38 count as 0 on this thread (they are up to 100 times slower); done for the workers and the caller of start()
}
