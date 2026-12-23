// The one page: first a few words, then the web part (WebView2, the engine of Edge) over the whole screen.
//
//   Start            the game, from the files inside this package. Hold Y while it starts: the check page instead.
//   Files            way 1: the engine reads the package folder itself (SetVirtualHostNameToFolderMapping). If the page does not come that way,
//                    way 2: this app answers every request and names each kind of file itself (WebResourceRequested).
//   Controller       the page reads it by itself (Gamepad API). As long as it sees none although buttons are pressed, this app reads it and passes it on.
//   B                never leaves the app. The Xbox button does.
//   Trouble          a screen that says in plain words what happened. A starts again, Y opens the check page.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Threading.Tasks;
using Microsoft.UI.Xaml.Controls;
using Microsoft.Web.WebView2.Core;
using Windows.ApplicationModel;
using Windows.ApplicationModel.Core;
using Windows.Data.Json;
using Windows.Gaming.Input;
using Windows.Graphics.Display;
using Windows.Graphics.Display.Core;
using Windows.Storage;
using Windows.Storage.Streams;
using Windows.System;
using Windows.System.Display;
using Windows.System.Profile;
using Windows.UI.Core;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace LiveFree
{
    public sealed partial class MainPage : Page
    {
        private const string Host = "livefree.example";                    // .example never exists on the internet, so nothing is ever asked outside
        private const string Site = "https://" + Host + "/";
        private const string Game = Site + "game/index.html", Check = Site + "check/index.html";
        private static readonly Dictionary<string, string> Kinds = new Dictionary<string, string>
        {
            { "html", "text/html; charset=utf-8" }, { "js", "text/javascript; charset=utf-8" }, { "mjs", "text/javascript; charset=utf-8" }, { "css", "text/css; charset=utf-8" },
            { "json", "application/json" }, { "txt", "text/plain; charset=utf-8" }, { "bin", "application/octet-stream" }, { "glb", "model/gltf-binary" }, { "wasm", "application/wasm" },
            { "avif", "image/avif" }, { "webp", "image/webp" }, { "png", "image/png" }, { "jpg", "image/jpeg" }, { "jpeg", "image/jpeg" }, { "svg", "image/svg+xml" }, { "ico", "image/x-icon" },
            { "woff2", "font/woff2" }, { "mp3", "audio/mpeg" }, { "ogg", "audio/ogg" }, { "opus", "audio/ogg" }, { "wav", "audio/wav" }, { "m4a", "audio/mp4" }, { "mp4", "video/mp4" }, { "webm", "video/webm" },
        };

        private WebView2 web;
        private readonly DispatcherTimer beat = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(16) };
        private readonly DisplayRequest awake = new DisplayRequest();
        private bool wantCheck, here, trouble, pageSeesPad, byHand, asleep, small;
        private bool oldY;                                                 // Y may still be down from the press that asked for this start: it counts only after it has been let go
        private int run;                                                   // counts the starts: an answer that belongs to an old one is ignored
        private GamepadButtons before; private string told = ""; private DateTime rumbleEnd;
        private string died = "";                                          // why the engine stopped the last time: the next start of the game hears it once and may choose a smaller picture

        public MainPage()
        {
            InitializeComponent();
            Loaded += (s, e) => Start();
            beat.Tick += (s, e) => Beat(); beat.Start();
            SystemNavigationManager.GetForCurrentView().BackRequested += (s, e) => e.Handled = true;   // B belongs to the game
            CoreApplication.EnteredBackground += (s, e) => Sleep(true);
            CoreApplication.LeavingBackground += (s, e) => Sleep(false);
            CoreApplication.Resuming += async (s, e) => { Log.Write("woken up"); await Task.Delay(1500); await StillThere(); };
            try { awake.RequestActive(); } catch (Exception) { /* then the screen saver may come */ }
        }

        // ------------------------------------------------------------ starting
        private async void Start(bool check = false, bool hand = false)
        {
            var me = ++run; here = trouble = pageSeesPad = false; wantCheck = check; byHand = hand; told = "";
            Say("Live Free", "One moment. The game is being set up.", check ? "" : "Hold Y for the check page.", "");
            var limit = MemoryManager.AppMemoryUsageLimit / 1048576.0; var info = Facts(limit); small = limit < 1500;
            if (died != "") info["stopped"] = JsonValue.CreateStringValue(died); if (!check) died = "";
            Log.Write("facts " + info.Stringify());
            try
            {
                LetGo();
                // Sound without a click: a press on the controller does not count as one. The second switch is a known cure for text that
                // is missing after sleep on a Series S (jellyfin-xbox, their issue 126).
                var args = "--autoplay-policy=no-user-gesture-required";
                if (AnalyticsInfo.DeviceForm.IndexOf("Series S", StringComparison.OrdinalIgnoreCase) >= 0) args += " --disable-gpu-rasterization";
                Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", args);
                Environment.SetEnvironmentVariable("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF0D0D0A");
                var w = web = new WebView2 { HorizontalAlignment = HorizontalAlignment.Stretch, VerticalAlignment = VerticalAlignment.Stretch };
                Web.Children.Add(w);
                var made = w.EnsureCoreWebView2Async().AsTask();
                if (await Task.WhenAny(made, Task.Delay(60000)) != made) { if (me == run) Fail("The web part of the console did not start within a minute.", "EnsureCoreWebView2Async gave no answer"); return; }
                await made; if (me != run) return;
                var core = w.CoreWebView2; if (core == null) { Fail("The web part of the console did not start.", "no CoreWebView2"); return; }
                Log.Write("engine " + core.Environment.BrowserVersionString);

                var set = core.Settings; set.AreDefaultContextMenusEnabled = false; set.AreDevToolsEnabled = false; set.IsStatusBarEnabled = false; set.IsZoomControlEnabled = false;
                set.IsGeneralAutofillEnabled = false; set.IsPasswordAutosaveEnabled = false;
                // Inside an app the engine does not say that this is an Xbox. The game must know (it may not ask the graphics chip for its timer here).
                if (set.UserAgent.IndexOf("Xbox", StringComparison.OrdinalIgnoreCase) < 0) set.UserAgent += " Xbox";
                set.UserAgent += " LiveFreeApp/1";
                core.WebMessageReceived += (s, e) => { if (me == run) Heard(e); };
                core.ContentLoading += (s, e) => { if (me == run && !e.IsErrorPage) Show(); };      // the page shows its own progress from here on
                core.NavigationCompleted += (s, e) => { if (me == run) Arrived(e); };
                core.ProcessFailed += (s, e) => { if (me == run) Stopped(e); };
                core.NewWindowRequested += (s, e) => e.Handled = true;
                core.PermissionRequested += (s, e) => { if (e.PermissionKind != CoreWebView2PermissionKind.Autoplay) e.State = CoreWebView2PermissionState.Deny; };
                if (byHand) { core.AddWebResourceRequestedFilter(Site + "*", CoreWebView2WebResourceContext.All); core.WebResourceRequested += Serve; }
                else core.SetVirtualHostNameToFolderMapping(Host, "web", CoreWebView2HostResourceAccessKind.Allow);
                var script = await FileIO.ReadTextAsync(await Package.Current.InstalledLocation.GetFileAsync("web\\bridge.js"));
                await core.AddScriptToExecuteOnDocumentCreatedAsync("window.livefreeHost=" + info.Stringify() + ";\n" + script);
                if (me != run) return;
                if (!check) await Task.Delay(400);                          // time to have found the controller and the held button
                core.Navigate(wantCheck ? Check : Game);
            }
            catch (Exception e)
            {
                if (me != run) return;
                Fail("The web part of the console did not start.", e.Message.Trim() + " (0x" + e.HResult.ToString("X8") + ")");
            }
        }

        private void LetGo()
        {
            var w = web; web = null; if (w == null) return;
            Web.Children.Clear(); try { w.Close(); } catch (Exception) { /* it was gone already */ }
        }

        // What the page may want to know about the console.
        private JsonObject Facts(double limit)
        {
            var o = new JsonObject();
            void Put(string k, Func<IJsonValue> f) { try { o[k] = f(); } catch (Exception) { /* not known here */ } }
            Put("app", () => JsonValue.CreateStringValue("1"));
            Put("device", () => JsonValue.CreateStringValue(AnalyticsInfo.DeviceForm));
            Put("family", () => JsonValue.CreateStringValue(AnalyticsInfo.VersionInfo.DeviceFamily));
            Put("system", () => { var v = ulong.Parse(AnalyticsInfo.VersionInfo.DeviceFamilyVersion); return JsonValue.CreateStringValue((v >> 48) + "." + (v >> 32 & 0xFFFF) + "." + (v >> 16 & 0xFFFF) + "." + (v & 0xFFFF)); });
            Put("memory", () => JsonValue.CreateNumberValue(Math.Round(limit)));
            Put("type", () => JsonValue.CreateStringValue(limit < 1500 ? "app" : limit < 4500 ? "more memory, app's share of the graphics unit" : "game"));
            Put("cores", () => JsonValue.CreateNumberValue(Environment.ProcessorCount));
            Put("window", () => JsonValue.CreateStringValue(Window.Current.Bounds.Width + "x" + Window.Current.Bounds.Height + " at " + DisplayInformation.GetForCurrentView().RawPixelsPerViewPixel.ToString(CultureInfo.InvariantCulture)));
            Put("tv", () => { var m = HdmiDisplayInformation.GetForCurrentView().GetCurrentDisplayMode(); return JsonValue.CreateStringValue(m.ResolutionWidthInRawPixels + "x" + m.ResolutionHeightInRawPixels + " " + Math.Round(m.RefreshRate) + " Hz"); });
            return o;
        }

        // ------------------------------------------------------------ the page
        private void Arrived(CoreWebView2NavigationCompletedEventArgs e)
        {
            Log.Write("page " + (e.IsSuccess ? "here" : "not here: " + e.WebErrorStatus) + (byHand ? ", way 2" : ", way 1"));
            if (!e.IsSuccess) { if (!byHand && !here) Start(wantCheck, true); else if (!here) Fail("The game's files inside the app could not be opened.", e.WebErrorStatus.ToString()); return; }
            Show();
        }

        private void Show()
        {
            here = true; if (trouble) return; Words.Visibility = Visibility.Collapsed;
            web?.Focus(FocusState.Programmatic);                            // without this the keyboard and the controller stay outside the page
        }

        private async void Serve(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e)
        {
            var wait = e.GetDeferral();
            try
            {
                var path = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath).TrimStart('/'); if (path.Contains("..")) throw new ArgumentException(path);
                var file = await Package.Current.InstalledLocation.GetFileAsync("web\\" + path.Replace('/', '\\'));
                string kind; if (!Kinds.TryGetValue(path.Substring(path.LastIndexOf('.') + 1).ToLowerInvariant(), out kind)) kind = "application/octet-stream";
                e.Response = core.Environment.CreateWebResourceResponse(await file.OpenReadAsync(), 200, "OK", "Content-Type: " + kind + "\r\nCache-Control: no-cache");
            }
            catch (Exception x) { Log.Write("no file for " + e.Request.Uri + ": " + x.Message); e.Response = core.Environment.CreateWebResourceResponse(null, 404, "Not Found", "Content-Type: text/plain"); }
            finally { wait.Complete(); }
        }

        // Messages of web/bridge.js
        private async void Heard(CoreWebView2WebMessageReceivedEventArgs e)
        {
            JsonObject m; if (!JsonObject.TryParse(e.WebMessageAsJson, out m)) return;
            var text = m.GetNamedString("text", "");
            switch (m.GetNamedString("t", ""))
            {
                case "log": Log.Write("page: " + text); break;
                case "broken": if (!byHand) Start(wantCheck, true); else Fail("The game's files inside the app could not be opened.", text); break;   // the page is there, its program is not
                case "pad": pageSeesPad = true; Log.Write("the page reads the controller itself"); break;
                case "keyboard": try { InputPane.GetForCurrentView().TryShow(); } catch (Exception) { /* the engine shows it by itself, or a real keyboard is there */ } break;
                case "rumble": Shake(m.GetNamedNumber("strong", 0), m.GetNamedNumber("weak", 0), m.GetNamedNumber("ms", 0)); break;
                case "check": oldY = true; Start(true, byHand); break;
                case "game": oldY = true; Start(false, byHand); break;
                case "leave": await ApplicationView.GetForCurrentView().TryConsolidateAsync(); break;
            }
        }

        private void Tell(string json) { try { web?.CoreWebView2?.PostWebMessageAsJson(json); } catch (Exception) { /* between two pages */ } }

        // ------------------------------------------------------------ sleep and wake
        private void Sleep(bool on)
        {
            if (asleep == on) return; asleep = on; Log.Write(on ? "to the background" : "back in front");
            Tell("{\"sleep\":" + (on ? "true" : "false") + "}");
            try { if (on) awake.RequestRelease(); else { awake.RequestActive(); if (here && !trouble) web?.Focus(FocusState.Programmatic); } } catch (Exception) { /* counted wrongly: no harm */ }
        }

        private async Task StillThere()
        {
            var me = run; var core = web?.CoreWebView2; if (core == null || !here || trouble) return;
            try { var ask = core.ExecuteScriptAsync("1").AsTask(); if (await Task.WhenAny(ask, Task.Delay(8000)) == ask) { await ask; return; } } catch (Exception e) { Log.Write("after sleep: " + e.Message); }
            if (me == run && !trouble) Fail("The console slept, and the game did not wake up with it.", "no answer from the page");
        }

        // ------------------------------------------------------------ trouble, in plain words
        private void Stopped(CoreWebView2ProcessFailedEventArgs e)
        {
            Log.Write("stopped: " + e.ProcessFailedKind + ", " + e.Reason + ", code " + e.ExitCode + ", " + e.ProcessDescription + ", memory " + MemoryManager.AppMemoryUsage / 1048576 + " MB");
            if (trouble) return;                                            // the first cause stays on the screen
            var why = died = e.ProcessFailedKind + ", " + e.Reason + ", " + e.ExitCode; var memory = e.Reason == CoreWebView2ProcessFailedReason.OutOfMemory;
            switch (e.ProcessFailedKind)
            {
                case CoreWebView2ProcessFailedKind.GpuProcessExited: Fail(memory ? "The graphics unit ran out of memory." : "The part that draws the picture has stopped.", why); break;
                case CoreWebView2ProcessFailedKind.BrowserProcessExited: Fail("The web part of the console has stopped.", why); break;
                case CoreWebView2ProcessFailedKind.RenderProcessExited: Fail(memory ? "The game needed more memory than the console gives this app." : "The game has stopped.", why); break;
                default: break;                                              // small helpers come back by themselves; a slow page is not a dead one
            }
        }

        internal void Fail(string what, string why)
        {
            trouble = true; before = (GamepadButtons)uint.MaxValue; Log.Write("trouble: " + what + " " + why);   // a button that is still down from playing is no answer to this screen
            Tell("{\"sleep\":true}"); Quiet(run);                          // whatever still runs behind the words: keep the moment, be silent, then go
            var size = Math.Round(MemoryManager.AppMemoryUsageLimit / 1073741824.0, 1).ToString(CultureInfo.InvariantCulture);
            Say(what, small ? "This app runs as an App and gets only " + size + " GB of memory and a small share of the graphics unit. In Dev Home: highlight Live Free, press the View button, View details, App type, Game. If the console restarts by itself after that, set it back to App." : /* CONSOLE: the warning of READ-ME-FIRST belongs here too */ "Starting again often helps. If it does not, open the check page and take a photo of it.",
                "A   start again\nY   check page\nXbox button   leave", why + "\nMemory limit " + size + " GB. More is written in LocalState\\log.txt (Device Portal, File explorer).");
        }

        private async void Quiet(int me) { await Task.Delay(1500); if (me == run && trouble) LetGo(); }

        private void Say(string head, string body, string keys, string fine)
        {
            Head.Text = head; Body.Text = body; Keys.Text = keys; Fine.Text = fine; Words.Visibility = Visibility.Visible;
        }

        // ------------------------------------------------------------ the controller, 60 times a second
        private void Beat()
        {
            if (here && !trouble && (pageSeesPad || asleep) && rumbleEnd == default(DateTime)) return;
            var all = Gamepad.Gamepads; if (all.Count == 0) return;
            if (rumbleEnd != default(DateTime) && DateTime.UtcNow > rumbleEnd) { rumbleEnd = default(DateTime); foreach (var p in all) p.Vibration = new GamepadVibration(); }
            var r = all[0].GetCurrentReading(); foreach (var p in all) { var q = p.GetCurrentReading(); if (q.Buttons != GamepadButtons.None) { r = q; break; } }
            var hit = r.Buttons & ~before; before = r.Buttons; var y = (r.Buttons & GamepadButtons.Y) != 0; if (!y) oldY = false;
            if (trouble) { if ((hit & GamepadButtons.A) != 0) { oldY = true; Start(false, byHand); } else if ((hit & GamepadButtons.Y) != 0) Start(true, byHand); return; }
            if (!here) { if (y && !oldY && !wantCheck) { wantCheck = true; Keys.Text = "The check page comes next."; } return; }
            if (pageSeesPad || asleep) return;
            // In the order of the web's "standard" controller
            var b = new StringBuilder("{\"pad\":{\"b\":[");
            foreach (var k in new[] { GamepadButtons.A, GamepadButtons.B, GamepadButtons.X, GamepadButtons.Y, GamepadButtons.LeftShoulder, GamepadButtons.RightShoulder }) b.Append((r.Buttons & k) != 0 ? "1," : "0,");
            b.Append(N(r.LeftTrigger)).Append(',').Append(N(r.RightTrigger));
            foreach (var k in new[] { GamepadButtons.View, GamepadButtons.Menu, GamepadButtons.LeftThumbstick, GamepadButtons.RightThumbstick, GamepadButtons.DPadUp, GamepadButtons.DPadDown, GamepadButtons.DPadLeft, GamepadButtons.DPadRight }) b.Append((r.Buttons & k) != 0 ? ",1" : ",0");
            b.Append("],\"a\":[").Append(N(r.LeftThumbstickX)).Append(',').Append(N(-r.LeftThumbstickY)).Append(',').Append(N(r.RightThumbstickX)).Append(',').Append(N(-r.RightThumbstickY)).Append("]}}");
            var s = b.ToString(); if (s == told) return; told = s; Tell(s);
        }

        private static string N(double v) => Math.Round(v, 3).ToString(CultureInfo.InvariantCulture);

        private void Shake(double strong, double weak, double ms)
        {
            var v = new GamepadVibration { LeftMotor = Math.Min(1, strong), RightMotor = Math.Min(1, weak) }; foreach (var p in Gamepad.Gamepads) p.Vibration = v;
            rumbleEnd = DateTime.UtcNow.AddMilliseconds(Math.Min(2000, ms));
        }
    }
}
