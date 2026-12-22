// A small diary in the app's own folder (LocalState\log.txt). The Device Portal can fetch it: File explorer, LocalAppData, Live Free, LocalState.
using System;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Windows.Storage;

namespace LiveFree
{
    internal static class Log
    {
        private static readonly SemaphoreSlim One = new SemaphoreSlim(1);
        private static int lines;
        private static bool begun;

        public static async void Write(string text)
        {
            if (Interlocked.Increment(ref lines) > 2000) return;          // a page that complains every frame must not fill the console
            await One.WaitAsync();
            try
            {
                if (text.Length > 2000) text = text.Substring(0, 2000);
                var file = await ApplicationData.Current.LocalFolder.CreateFileAsync("log.txt", begun ? CreationCollisionOption.OpenIfExists : CreationCollisionOption.ReplaceExisting);
                begun = true;
                await FileIO.AppendTextAsync(file, DateTime.Now.ToString("HH:mm:ss.f ") + text.Replace("\n", " | ") + "\r\n");
            }
            catch (Exception) { /* no diary is no reason to stop the game */ }
            finally { One.Release(); }
        }
    }
}
