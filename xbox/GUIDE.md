# Live Free on an Xbox: what is in this folder

A small Windows app (UWP, C#) that shows the packed game in WebView2, the engine of Edge. It is a test build for a console in Developer Mode, not for the Store.

- `MainPage.xaml.cs` starts the web part, hands over the files and the controller, and says in plain words what went wrong. Hold Y while it starts for the check page; hold Y there for the game.
- `web/check/` is a test page for the console: drawing speed, memory, controller. It never asks for the graphics chip's timer, because that crashes the graphics process on Xbox Series consoles (WebView2Feedback 4370).
- `../.github/workflows/xbox.yml` packs the game, builds and signs the app on a Windows machine of GitHub. Actions, *Xbox test package*, *Run workflow*. The result is the download `live-free-xbox`, kept for 14 days. READ-ME-FIRST.txt inside tells how to install it.

| package | asks for | another developer measured with a native program on a Series X, November 2026 [1] |
|---|---|---|
| `LiveFree.msix` | `expandedResources` | 11.25 TFLOP/s, 5.0 GB |
| `LiveFree-small.msix` | `hevcPlayback` | 1.85 TFLOP/s, 3.3 GB |
| (an ordinary app) | nothing | 1.86 TFLOP/s, 1.0 GB |

One run each; the switch "App type: Game" of Dev Home was not measured. **Whether a web page inside an app gets these shares too is not proven**: WebView2 draws and runs the page in processes of its own. The check page shows it.

**Danger:** in 2025 WebView2 in an app of the type Game made consoles crash; the person who reported it says it was gone in July 2026 [2]. If the console restarts or switches off while the game runs: stop, and use `LiveFree-small.msix` with the app type left on App.

**Not proven until somebody tries it on a console:** that the package builds, installs and starts, the speed of the game, that it fits into the memory, more than 1080p, the console's keyboard in the game, sound after sleep.

Sources: [1] github.com/Zorro92/xbox-console-profiler, docs/results.md [2] github.com/MicrosoftEdge/WebView2Feedback, issue 5404
