using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using DiamynPowerPointAddIn.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn
{
    public partial class DiamynTaskPane : UserControl
    {
        private readonly PowerPointSession session;
        private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
        private Uri app;

        internal bool IsCurrentDeck => session.IsCurrentDeck;

        internal DiamynTaskPane(PowerPoint.DocumentWindow window)
        {
            InitializeComponent();
            session = new PowerPointSession(window);
            Controls.Add(view);
            Load += OpenPane;
        }

        private async void OpenPane(object sender, EventArgs args)
        {
            Load -= OpenPane;
            var url = Environment.GetEnvironmentVariable("DIAMYN_APP_URL") ?? "http://localhost:3000";
            if (!Uri.TryCreate(url, UriKind.Absolute, out app) ||
                (app.Scheme != Uri.UriSchemeHttps && !(app.IsLoopback && app.Scheme == Uri.UriSchemeHttp)))
            {
                ShowError("Set DIAMYN_APP_URL to an HTTPS address or a local HTTP address.");
                return;
            }

            try
            {
                var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Diamyn", "WebView2");
                var environment = await CoreWebView2Environment.CreateAsync(null, profile);
                if (IsDisposed) return;
                await view.EnsureCoreWebView2Async(environment);
                if (IsDisposed) return;
                var browser = view.CoreWebView2;
                browser.NavigationStarting += (s, e) => e.Cancel = !TrustedOrigin(e.Uri);
                browser.WebMessageReceived += Receive;
                browser.Navigate(app.AbsoluteUri);
            }
            catch (Exception ex)
            {
                Debug.WriteLine(ex.GetType().Name);
                if (!IsDisposed) ShowError("Could not start the task pane. Check the WebView2 runtime and DIAMYN_APP_URL.");
            }
        }

        private bool TrustedOrigin(string source)
        {
            return Uri.TryCreate(source, UriKind.Absolute, out var uri)
                && uri.Scheme == app.Scheme && uri.Host == app.Host && uri.Port == app.Port;
        }

        private void ShowError(string message)
        {
            view.Visible = false;
            Controls.Add(new Label { Text = message, Dock = DockStyle.Fill, Padding = new Padding(16) });
        }

        private void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs args)
        {
            if (!TrustedOrigin(args.Source)) return;
            string requestId = null;
            object response;
            try
            {
                // Keep date-like cell labels as written in the presentation.
                var request = JsonConvert.DeserializeObject<JObject>(args.WebMessageAsJson,
                    new JsonSerializerSettings { DateParseHandling = DateParseHandling.None });
                requestId = (string)request?["requestId"];
                if (string.IsNullOrEmpty(requestId)) return;
                var (type, data) = Dispatch((string)request["type"], request["data"] as JObject ?? new JObject());
                response = new { requestId, type, data };
            }
            catch (ReviewException ex)
            {
                response = new { requestId, type = "ERROR", message = ex.Message };
            }
            catch (Exception ex)
            {
                Debug.WriteLine(ex.GetType().Name);
                response = new
                {
                    requestId,
                    type = "ERROR",
                    message = "PowerPoint could not complete the operation. Check the slide for partial changes before retrying."
                };
            }
            view.CoreWebView2.PostWebMessageAsJson(JsonConvert.SerializeObject(response));
        }

        private (string type, object data) Dispatch(string type, JObject data)
        {
            switch (type)
            {
                case "GET_PRESENTATION_INFO": return ("PRESENTATION_INFO", session.PresentationInfo());
                case "GET_SELECTED_CONTENT": return ("SELECTED_CONTENT", session.SelectedContent());
                case "UPDATE_TABLE": return ("TABLE_UPDATED", session.Apply("table", data));
                case "UPDATE_TEXT_SHAPE": return ("TEXT_SHAPE_UPDATED", session.Apply("text", data));
                case "INSERT_CHART_DATA": return ("CHART_DATA_INSERTED", session.Apply("chart", data));
                default: throw new ReviewException("Unsupported PowerPoint command.");
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (view.CoreWebView2 != null) view.CoreWebView2.WebMessageReceived -= Receive;
                components?.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
