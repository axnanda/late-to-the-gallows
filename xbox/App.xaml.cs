// Live Free on an Xbox in Developer Mode: a window without borders that shows one web page.
using System;
using Windows.ApplicationModel.Activation;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace LiveFree
{
    public sealed partial class App : Application
    {
        public App()
        {
            InitializeComponent();
            // The controller goes to the game; it does not move a mouse pointer.
            RequiresPointerMode = ApplicationRequiresPointerMode.WhenRequested;
            UnhandledException += (s, e) =>
            {
                e.Handled = true;
                Log.Write("app error: " + e.Message + " " + e.Exception);
                ((Window.Current.Content as Frame)?.Content as MainPage)?.Fail("The app itself had an error.", e.Message);
            };
        }

        protected override void OnLaunched(LaunchActivatedEventArgs e)
        {
            var frame = Window.Current.Content as Frame;
            if (frame == null)
            {
                // One page pixel is one picture pixel (else the console doubles everything), and no empty band round the edge.
                var exact = ApplicationViewScaling.TrySetDisableLayoutScaling(true);
                var view = ApplicationView.GetForCurrentView();
                var edge = view.SetDesiredBoundsMode(ApplicationViewBoundsMode.UseCoreWindow);
                Log.Write("start: scaling off " + exact + ", to the edge " + edge);
                Window.Current.Content = frame = new Frame();
            }
            if (e.PrelaunchActivated) return;
            if (frame.Content == null) frame.Navigate(typeof(MainPage));
            Window.Current.Activate();
        }
    }
}
