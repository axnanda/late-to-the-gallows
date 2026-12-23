# The C++ itself: what we rely on, with sources

Rules that came out of reading and measuring; the numbers are ours unless a link stands behind them.

## The processor
- Three Zen 2 cores with two threads each are what a UWP game really gets: 1, 2, 4, 6 threads do 13.6, 27.5, 41.7, 42.8 units of whole-number work (design/d-xbox-rules.md). So the fifth and sixth thread add almost nothing for work in the caches; they only help where threads wait for memory. Make the work smaller first, spread it second.
- AVX2 and FMA are there; one 256-bit operation is one operation on Zen 2 (it was two on Zen 1). 64-byte cache lines, 32 KiB + 512 KiB per core. [AMD, Ryzen processor software optimization (2020)](https://gpuopen.com/wp-content/uploads/slides/GPUOpen_Let%E2%80%99sBuild2020_AMD%20Ryzen%E2%84%A2%20Processor%20Software%20Optimization.pdf)
- A load that overlaps a store which was just made with another width or place must wait for the store: do not write bytes and read the word back in a loop. [measurements](https://www.complang.tuwien.ac.at/anton/stwlf/), [Zen 2 numbers](https://gist.github.com/travisdowns/bc9af3a0aaca5399824cf182f85b9e9c)
- What several threads write lies on lines of its own (alignas(64)): the counters in `core/jobs.cpp`.
- Numbers below 1e-38 are up to 100 times slower. GCC's -ffast-math switches them off for the whole program, MSVC's /fp:fast does not: `jobs::quickFloats()` does it for every thread of ours. Fading values (`x *= .99f`) reach them within a minute.

## Data
- Look at the data and how often each field is read before writing a class; the usual cost is the cache miss, not the sum. [Mike Acton, Data-oriented design and C++, CppCon 2014](https://isocpp.org/blog/2015/01/cppcon-2014-data-oriented-design-and-c-mike-acton), [slides](https://www.slideshare.net/cellperformance/data-oriented-design-and-c)
- Never all against all: a grid or a sorted list, and the cheap test (distance squared) before the dear one (a ray). A root, a `sin`, an `exp` per element per step is worth a look when there are thousands.
- Work that need not be done every step is done for a slice of the elements per step (`(step + i) % n == 0`), never for all of them every nth step: the worst step counts, not the average.

## Threads
- One queue is enough for six threads if nothing long is done under its lock; this is also how Naughty Dog's first version worked (one shared queue, no stealing). [overview of such systems](https://alessandro-morio.github.io/files/BA2___Final.pdf), [Intel, Games task scheduler](https://www.intel.com/content/www/us/en/developer/articles/technical/games-task-scheduler.html)
- A piece of work should last 10 microseconds or more. A job costs .1 to .3 microseconds, waking a sleeping thread 5 to 50.
- Who waits works, but only on its own group. (Taking any job looks cleverer; then the main thread catches a job of 40 ms from the loader, on a stack of 1 MiB.)
- A state that others wait for is changed while the lock is held; the call to wake may follow after it.
- Do not use `std::shared_mutex`: slow, and Windows' own lock under it had a bug (STL issue 4448). [Raymond Chen's notes on it](https://devblogs.microsoft.com/oldnewthing/20241219-00/?p=110663)
- Never `sleep_for` in the step: on the console the shortest sleep can be 15 ms.

## Files
- Windows brings a mapped file in by 32 KiB, one piece after the other; big reads are several times quicker. [Raymond Chen, 2012](https://devblogs.microsoft.com/oldnewthing/20120601-00/?p=7483). `PrefetchVirtualMemory` would be the elegant answer, but the SDK does not allow it for UWP (memoryapi.h: desktop and system only). So `core/pack.cpp` reads a range once with `ReadFile`, 1 MiB at a time, before it gives the mapping out; if the console refuses the mapping, `find` reads into memory of its own. `pack::into` reads straight to where the bytes are wanted (an upload buffer), and the first 64 KiB of a compressed file without unpacking the rest: heads of pictures and models are read like this.
- Several threads reading through one handle wait for each other unless the handle was opened "overlapped".

## Jolt [Architecture.md](https://github.com/jrouwe/JoltPhysics/blob/master/Docs/Architecture.md)
- Bodies are added in batches (`AddBodiesPrepare`, `AddBodiesFinalize`), not one by one; else `OptimizeBroadPhase` afterwards.
- Taking a body away does not wake its neighbours: `ActivateBodiesInAABox`. `Body::SetLinearVelocity` does not wake either, `BodyInterface::SetLinearVelocity` does.
- During `Update` nobody may touch bodies; in callbacks bodies are read only, and the callbacks come from several threads in any order. The order of `GetActiveBodies` and of contacts differs from run to run: sort before the game's rules depend on it.
- Small fast things: `EMotionQuality::LinearCast`. A mesh has no inside.
- The same results every time need the same calls in the same order and the same state of the "small numbers are 0" switch on every thread.

## Handles over a restart
- A handle is a place and a counter. Whoever makes the table anew must not begin the counters anew: everybody else still holds the old handles and drops them in his own start, and then an old number names somebody's new thing. `phys.cpp` lets every run begin its counters where the last one did not (`born`), all places alike, because Jolt sorts by the whole number.

## MSVC against GCC
- Main thread of a UWP program: 1 MiB of stack; a thread made by `std::thread` gets what the program's head says, so workers are made by `_beginthreadex` with 8 MiB.
- `std::string` and `std::function` may point into themselves: never move them by `memcpy`. (`jobs::Task` keeps only plain data inside.)
- `long` has 32 bits, `wchar_t` 16, `char` is signed on both. `ssize_t`, `strcasecmp`, `M_PI`, `__builtin_*`, `asprintf`, case ranges and designated initialisers out of order are not there.
- `alignas(64)` things in a `std::vector` are fine since C++17.
- `static` variables inside functions take a lock on the first pass; not in inner loops.
