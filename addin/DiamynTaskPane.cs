using System;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Threading.Tasks;
using System.Threading;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System.Drawing; // Added for Font and Point
using System.Diagnostics;
using DiamynPowerPointAddIn.Services;
using System.Collections.Generic; // Added for List
using System.Linq; // Added for OrderBy
using System.Data.OleDb; // Added for Windows Search

namespace DiamynPowerPointAddIn
{
    public partial class DiamynTaskPane : UserControl, IDisposable
    {
        private readonly AsyncLocal<string> _bridgeRequestId = new AsyncLocal<string>();
        private Uri _appUri;
        private bool _disposed = false;
        private WebView2 webView;
        private PowerPointService powerPointService;
        private ISlideAnalysisService slideAnalysisService;
        private ILoggingService loggingService;
        private IConfigurationService configurationService;
        private IChartService chartService;

        // Dictionary to store captured chart states for revert functionality
        // Key format: "{slideId}_{shapeId}"
        private Dictionary<string, object> _capturedChartStates = new Dictionary<string, object>();
        // Track when each chart state was captured for cleanup purposes
        private Dictionary<string, DateTime> _chartStateCapturedTimes = new Dictionary<string, DateTime>();
        // Maximum age for chart states (10 minutes) to prevent memory leaks
        private readonly TimeSpan _chartStateMaxAge = TimeSpan.FromMinutes(10);
        // Maximum number of chart states to store
        private const int MaxChartStates = 50;

        public DiamynTaskPane()
        {
            try
            {
                // Get services from the service container
                loggingService = ServiceContainer.Instance.GetService<ILoggingService>();
                configurationService = ServiceContainer.Instance.GetService<IConfigurationService>();
                powerPointService = ServiceContainer.Instance.GetService<PowerPointService>();
                slideAnalysisService = ServiceContainer.Instance.GetService<ISlideAnalysisService>();
                chartService = ServiceContainer.Instance.GetService<IChartService>();

                loggingService.LogInformation("DiamynTaskPane constructor called");
                InitializeComponent();

                loggingService.LogInformation("PowerPointService initialized with new architecture");

                InitializeWebView();
            }
            catch (Exception ex)
            {
                // Fallback to old approach if services fail
                System.Diagnostics.Debug.WriteLine($"Service initialization failed: {ex.Message}");
                LogMessage("DiamynTaskPane constructor called (fallback)");
                InitializeComponent();
                // Fallback: create services manually if service container fails
                var fallbackLoggingService = new LoggingService();
                var fallbackConfigurationService = new ConfigurationService();
                var fallbackFormattingService = new FormattingService(fallbackLoggingService);
                var fallbackPowerPointInteropService = new PowerPointInteropService(fallbackLoggingService);
                var fallbackTableService = new TableService(fallbackPowerPointInteropService, fallbackLoggingService, fallbackFormattingService);
                var fallbackSlideAnalysisService = new SlideAnalysisService(fallbackPowerPointInteropService, fallbackLoggingService, fallbackFormattingService, fallbackTableService);

                powerPointService = new PowerPointService(
                    fallbackPowerPointInteropService,
                    fallbackSlideAnalysisService,
                    fallbackTableService,
                    fallbackFormattingService,
                    fallbackLoggingService,
                    fallbackConfigurationService);
                slideAnalysisService = fallbackSlideAnalysisService;
                LogMessage("PowerPointService initialized (fallback)");
                InitializeWebView();
            }
        }

        private void LogMessage(string message)
        {
            var logMessage = $"[{DateTime.Now:HH:mm:ss.fff}] DiamynTaskPane: {message}";
            Debug.WriteLine(logMessage);
            System.Diagnostics.Trace.WriteLine(logMessage);

            // Also log to a file for easier debugging
            try
            {
                var logPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), "diamyn-addin.log");
                File.AppendAllText(logPath, logMessage + Environment.NewLine);
            }
            catch (Exception ex)
            {
                Debug.WriteLine($"Failed to write to log file: {ex.Message}");
            }
        }

        /// <summary>
        /// Sanitizes exception messages to prevent leaking internal details to the frontend.
        /// Logs the full exception internally while returning a safe user-facing message.
        /// </summary>
        private string SanitizeErrorMessage(string operation, Exception ex)
        {
            // Log the full exception details internally
            LogMessage($"Error in {operation}: {ex.Message}");
            LogMessage($"Stack trace: {ex.StackTrace}");

            // Check for common known error types and return user-friendly messages
            if (ex is System.Runtime.InteropServices.COMException)
            {
                return $"Error in {operation}: PowerPoint operation failed. Please ensure PowerPoint is responding.";
            }
            if (ex is ArgumentException || ex is ArgumentNullException)
            {
                return $"Error in {operation}: Invalid input parameters provided.";
            }
            if (ex is InvalidOperationException)
            {
                return $"Error in {operation}: Operation not allowed in current state.";
            }
            if (ex is JsonException || ex is Newtonsoft.Json.JsonException)
            {
                return $"Error in {operation}: Invalid message format received.";
            }

            // For other exceptions, return a generic message without internal details
            return $"Error in {operation}: An unexpected error occurred. Please try again.";
        }

        private async void InitializeWebView()
        {
            LogMessage("InitializeWebView started");
            try
            {
                // Check if WebView2 Runtime is available
                if (!IsWebView2RuntimeAvailable())
                {
                    LogMessage("WebView2 Runtime not available, loading fallback interface");
                    LoadFallbackInterface();
                    return;
                }

                webView = new WebView2();
                webView.Dock = DockStyle.Fill;
                LogMessage("WebView2 created and docked");

                // Create a user data folder in the user's documents directory (more accessible)
                var userDataFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                    "DiamynWebView2"
                );

                try
                {
                    Directory.CreateDirectory(userDataFolder);
                    LogMessage($"WebView2 user data folder created: {userDataFolder}");
                }
                catch (Exception ex)
                {
                    LogMessage($"Failed to create user data folder: {ex.Message}");
                    // Fall back to temp directory if documents folder fails
                    userDataFolder = Path.Combine(Path.GetTempPath(), "DiamynWebView2");
                    Directory.CreateDirectory(userDataFolder);
                    LogMessage($"Using fallback user data folder: {userDataFolder}");
                }

                // Create WebView2 environment with user data folder
                LogMessage("Creating WebView2 environment...");
                var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
                LogMessage("WebView2 environment created successfully");

                // Initialize WebView2 with the environment
                LogMessage("Initializing WebView2...");
                await webView.EnsureCoreWebView2Async(env);
                LogMessage("WebView2 initialization completed");

                // Set up the JavaScript bridge for C# communication
                webView.CoreWebView2.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                webView.CoreWebView2.WebMessageReceived += CoreWebView2_WebMessageReceived;

                // Add navigation event handlers for debugging
                webView.CoreWebView2.NavigationStarting += CoreWebView2_NavigationStarting;
                webView.CoreWebView2.NavigationCompleted += CoreWebView2_NavigationCompleted;
                webView.CoreWebView2.DOMContentLoaded += CoreWebView2_DOMContentLoaded;

                LogMessage("WebView2 event handlers configured");

                // Enable developer tools in debug mode
                #if DEBUG
                webView.CoreWebView2.Settings.AreDevToolsEnabled = true;
                LogMessage("Developer tools enabled for debug mode");
                #endif

                // Add the webview to the task pane
                this.Controls.Add(webView);
                LogMessage("WebView2 added to task pane controls");

                // Load your Vite app - we'll serve it locally or embed it
                await LoadViteApp();
            }
            catch (Exception ex)
            {
                LogMessage($"Error in InitializeWebView: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                // Fallback to simple interface if WebView2 fails
                MessageBox.Show($"WebView2 initialization failed: {ex.Message}\nFalling back to simple interface.\n\nTo fix this issue, please install the Microsoft Edge WebView2 Runtime from:\nhttps://developer.microsoft.com/en-us/microsoft-edge/webview2/",
                    "Diamyn Add-in", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                LoadFallbackInterface();
            }
        }

        private bool IsWebView2RuntimeAvailable()
        {
            try
            {
                LogMessage("Checking if WebView2 Runtime is available...");

                // Use the same user data folder path as the main initialization
                var userDataFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                    "DiamynWebView2"
                );
                LogMessage($"Testing WebView2 with user data folder: {userDataFolder}");

                // Try to create a WebView2 environment to test availability
                var testTask = CoreWebView2Environment.CreateAsync(null, userDataFolder);
                testTask.Wait(TimeSpan.FromSeconds(5)); // Wait up to 5 seconds

                if (testTask.IsCompleted && !testTask.IsFaulted)
                {
                    LogMessage("WebView2 Runtime is available");
                    return true;
                }
                else
                {
                    if (testTask.Exception != null)
                    {
                        LogMessage($"WebView2 Runtime check exception: {testTask.Exception}");
                        if (testTask.Exception.InnerException != null)
                            LogMessage($"Inner exception: {testTask.Exception.InnerException}");
                        LogMessage($"Stack trace: {testTask.Exception.StackTrace}");
                    }
                    LogMessage("WebView2 Runtime is not available or failed to initialize");
                    return false;
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error checking WebView2 Runtime availability: {ex}");
                if (ex.InnerException != null)
                    LogMessage($"Inner exception: {ex.InnerException}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                return false;
            }
        }

        private void CoreWebView2_NavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            // Only the configured application origin receives the native bridge.
            e.Cancel = !IsTrustedAppOrigin(e.Uri);
        }

        private void CoreWebView2_NavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            LogMessage($"Navigation completed, Success: {e.IsSuccess}, Error: {e.WebErrorStatus}");
        }

        private void CoreWebView2_DOMContentLoaded(object sender, CoreWebView2DOMContentLoadedEventArgs e)
        {
            LogMessage($"DOM content loaded for: {e.NavigationId}");
        }

        private void LoadFallbackInterface()
        {
            LogMessage("Loading fallback interface");
            // Create a simple fallback interface without WebView2
            var panel = new Panel();
            panel.Dock = DockStyle.Fill;

            var titleLabel = new Label();
            titleLabel.Text = "Diamyn PowerPoint Assistant";
            titleLabel.Font = new Font("Segoe UI", 12, FontStyle.Bold);
            titleLabel.Location = new Point(10, 10);
            titleLabel.AutoSize = true;

            var testButton = new Button();
            testButton.Text = "Test PowerPoint Integration";
            testButton.Location = new Point(10, 50);
            testButton.Click += (s, e) => TestPowerPointIntegration();

            var statusLabel = new Label();
            statusLabel.Text = "WebView2 not available. Using fallback interface.";
            statusLabel.Location = new Point(10, 90);
            statusLabel.AutoSize = true;

            panel.Controls.Add(titleLabel);
            panel.Controls.Add(testButton);
            panel.Controls.Add(statusLabel);

            this.Controls.Add(panel);
            LogMessage("Fallback interface loaded");
        }

        private void TestPowerPointIntegration()
        {
            LogMessage("TestPowerPointIntegration called");
            try
            {
                var result = powerPointService.TestConnection();
                LogMessage($"PowerPoint test result: {result}");
                MessageBox.Show($"PowerPoint connection test: {result}", "Test Result",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                LogMessage($"PowerPoint test failed: {ex.Message}");
                MessageBox.Show($"Test failed: {ex.Message}", "Test Result",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private async Task LoadViteApp()
        {
            LogMessage("LoadViteApp started");
            try
            {
                var appUrl = Environment.GetEnvironmentVariable("DIAMYN_APP_URL") ?? "http://localhost:3000";
                _appUri = new Uri(appUrl, UriKind.Absolute);
                if (_appUri.Scheme != Uri.UriSchemeHttps &&
                    !(_appUri.Scheme == Uri.UriSchemeHttp && _appUri.IsLoopback))
                    throw new InvalidOperationException("DIAMYN_APP_URL must use HTTPS or loopback HTTP.");
                webView.CoreWebView2.Navigate(_appUri.AbsoluteUri);
            }
            catch (Exception ex)
            {
                LogMessage($"Error in LoadViteApp: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await LoadFallbackHtml();
            }
        }

        private bool IsTrustedAppOrigin(string source)
        {
            Uri candidate;
            return _appUri != null && Uri.TryCreate(source, UriKind.Absolute, out candidate)
                && candidate.Scheme == _appUri.Scheme
                && candidate.Host == _appUri.Host
                && candidate.Port == _appUri.Port;
        }

        private Task LoadFallbackHtml()
        {
            LogMessage("Loading fallback HTML");
            // Show fallback HTML if nothing else works
            var fallbackHtml = @"
            <!DOCTYPE html>
            <html>
            <head>
                <title>Diamyn Assistant</title>
                <style>
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; }
                    .container { max-width: 400px; margin: 0 auto; }
                    .status { background: #f0f0f0; padding: 15px; border-radius: 5px; margin-bottom: 20px; }
                    button { background: #0066cc; color: white; border: none; padding: 10px 20px; border-radius: 3px; cursor: pointer; margin: 5px; }
                    button:hover { background: #0056b3; }
                    .log { background: #f9f9f9; padding: 10px; border-radius: 3px; margin-top: 10px; font-family: monospace; font-size: 12px; max-height: 200px; overflow-y: auto; }
                    .error { color: #d32f2f; }
                    .success { color: #388e3c; }
                </style>
            </head>
            <body>
                <div class='container'>
                    <h2>Diamyn PowerPoint Assistant</h2>
                    <div class='status'>
                        <p>Add-in loaded successfully! Your Vite app will be integrated here.</p>
                        <p>Status: <span id='status'>Ready</span></p>
                        <p>Dev Server: <span id='devServerStatus'>Checking...</span></p>
                    </div>
                    <button onclick='testPowerPointAPI()'>Test PowerPoint Integration</button>
                    <button onclick='testWebViewBridge()'>Test WebView Bridge</button>
                    <button onclick='checkDevServer()'>Check Dev Server</button>
                    <div id='output'></div>
                    <div class='log' id='log'></div>
                </div>
                <script>
                    function log(message, type = 'info') {
                        const logDiv = document.getElementById('log');
                        const timestamp = new Date().toLocaleTimeString();
                        const className = type === 'error' ? 'error' : type === 'success' ? 'success' : '';
                        logDiv.innerHTML += '<span class=""' + className + '"">[' + timestamp + '] ' + message + '</span><br>';
                        logDiv.scrollTop = logDiv.scrollHeight;
                        console.log(message);
                    }

                    function testPowerPointAPI() {
                        log('Sending TEST_POWERPOINT_API message');
                        try {
                            window.chrome.webview.postMessage({
                                type: 'TEST_POWERPOINT_API',
                                data: {}
                            });
                            log('TEST_POWERPOINT_API message sent successfully', 'success');
                        } catch (error) {
                            log('Error sending TEST_POWERPOINT_API: ' + error.message, 'error');
                        }
                    }

                    function testWebViewBridge() {
                        log('Testing WebView bridge...');
                        try {
                            if (window.chrome && window.chrome.webview) {
                                log('WebView bridge is available', 'success');
                                document.getElementById('status').textContent = 'WebView bridge available';
                            } else {
                                log('WebView bridge not available', 'error');
                                document.getElementById('status').textContent = 'WebView bridge not available';
                            }
                        } catch (error) {
                            log('Error testing WebView bridge: ' + error.message, 'error');
                        }
                    }

                    async function checkDevServer() {
                        log('Checking dev server...');
                        try {
                            const response = await fetch('http://localhost:5173');
                            if (response.ok) {
                                log('Dev server is running and accessible', 'success');
                                document.getElementById('devServerStatus').textContent = 'Running';
                            } else {
                                log('Dev server responded with status: ' + response.status, 'error');
                                document.getElementById('devServerStatus').textContent = 'Error: ' + response.status;
                            }
                        } catch (error) {
                            log('Dev server not accessible: ' + error.message, 'error');
                            document.getElementById('devServerStatus').textContent = 'Not accessible';
                        }
                    }

                    window.chrome.webview.addEventListener('message', function(event) {
                        log('Received message from C#: ' + JSON.stringify(event.data), 'success');
                        const output = document.getElementById('output');
                        output.innerHTML += '<p><strong>Response:</strong> ' + JSON.stringify(event.data) + '</p>';
                    });

                    // Test bridge on page load
                    window.addEventListener('load', function() {
                        log('Page loaded, testing bridge...');
                        testWebViewBridge();
                        checkDevServer();
                    });

                    log('Fallback HTML loaded and script initialized', 'success');
                </script>
            </body>
            </html>";

            webView.CoreWebView2.NavigateToString(fallbackHtml);
            LogMessage("Fallback HTML loaded");
            return Task.CompletedTask;
        }

        private async void CoreWebView2_WebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!IsTrustedAppOrigin(e.Source)) return;
            var messageString = "";
            try
            {
                messageString = e.TryGetWebMessageAsString();
                // Use the string
            }
            catch (ArgumentException ex)
            {
                // Probably not a string message
                LogMessage(ex.Message);
                messageString = e.WebMessageAsJson;
                // Log or handle
            }

            // Payloads may contain financial data; log operation metadata only.

            try
            {
                var message = JsonConvert.DeserializeObject<JObject>(messageString);
                _bridgeRequestId.Value = message?["requestId"]?.ToString();
                var messageType = message?["type"]?.ToString();
                LogMessage($"Processing message type: {messageType}");

                switch (messageType)
                {
                    case "GET_SLIDE_TEXT":
                        LogMessage("Handling GET_SLIDE_TEXT");
                        if (message.ContainsKey("data") && message["data"] != null)
                        {
                            await HandleGetSlideText(message["data"]);
                        }
                        else
                        {
                            await HandleGetSlideText();
                        }
                        break;
                    case "GET_SLIDE_FORMATTING":
                        LogMessage("Handling GET_SLIDE_FORMATTING");
                        await HandleGetSlideFormatting();
                        break;
                    case "DETECT_TABLES":
                        LogMessage("Handling DETECT_TABLES");
                        await HandleDetectTables();
                        break;
                    case "EDIT_SLIDE":
                        LogMessage("Handling EDIT_SLIDE");
                        await HandleEditSlide(message["data"]);
                        break;
                    case "GET_POWERPOINT_DATA_FOR_UPLOAD":
                        LogMessage("Handling GET_POWERPOINT_DATA_FOR_UPLOAD");
                        await HandleGetPowerPointDataForUpload();
                        break;
                    case "GET_SELECTED_CONTENT":
                        LogMessage("Handling GET_SELECTED_CONTENT");
                        await HandleGetSelectedContent();
                        break;
                    case "INSERT_AT_SELECTION":
                        LogMessage("Handling INSERT_AT_SELECTION");
                        await HandleInsertAtSelection(message["data"]);
                        break;
                    case "UPDATE_TABLE":
                        LogMessage("Handling UPDATE_TABLE");
                        await HandleUpdateTable(message["data"]);
                        break;
                    case "UPDATE_TEXT_SHAPE":
                        LogMessage("Handling UPDATE_TEXT_SHAPE");
                        await HandleUpdateTextShape(message["data"]);
                        break;
                    case "INSERT_CHART_DATA":
                        LogMessage("Handling INSERT_CHART_DATA");
                        await HandleInsertChartData(message["data"]);
                        break;
                    case "GET_PRESENTATION_INFO":
                        LogMessage("Handling GET_PRESENTATION_INFO");
                        await HandleGetPresentationInfo();
                        break;
                    case "TEST_POWERPOINT_API":
                        LogMessage("Handling TEST_POWERPOINT_API");
                        await HandleTestPowerPointAPI();
                        break;
                    case "TEST_MESSAGE":
                        LogMessage("Handling TEST_MESSAGE");
                        await HandleTestMessage(message["data"]);
                        break;
                    case "GET_SELECTED_SLIDES":
                        LogMessage("Handling GET_SELECTED_SLIDES");
                        await HandleGetSelectedSlides(message["data"]);
                        break;
                    case "GET_SLIDE_TABLES":
                        LogMessage("Handling GET_SLIDE_TABLES");
                        if (message.ContainsKey("data") && message["data"] != null)
                        {
                            await HandleGetSlideTables(message["data"]);
                        }
                        else
                        {
                            await HandleGetSlideTables();
                        }
                        break;
                    case "GET_SLIDE_CHARTS":
                        LogMessage("Handling GET_SLIDE_CHARTS");
                        if (message.ContainsKey("data") && message["data"] != null)
                        {
                            await HandleGetSlideCharts(message["data"]);
                        }
                        else
                        {
                            await HandleGetSlideCharts();
                        }
                        break;
                    case "NAVIGATE_TO_SLIDE":
                        LogMessage("Handling NAVIGATE_TO_SLIDE");
                        await HandleNavigateToSlide(message["data"]);
                        break;
                    case "REVERT_CHART_UPDATE":
                        LogMessage("Handling REVERT_CHART_UPDATE");
                        await HandleRevertChartUpdate(message["data"]);
                        break;
                    case "ACCEPT_CHART_UPDATE":
                        LogMessage("Handling ACCEPT_CHART_UPDATE");
                        await HandleAcceptChartUpdate(message["data"]);
                        break;
                    case "SEARCH_AND_READ_LOCAL_FILE":
                        LogMessage("Handling SEARCH_AND_READ_LOCAL_FILE");
                        await HandleSearchAndReadLocalFile(message["data"]);
                        break;
                    default:
                        LogMessage($"Unknown message type: {messageType}");
                        await SendMessageToWeb(new { type = "ERROR", message = $"Unknown message type: {messageType}" });
                        break;
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error processing message: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("processing message", ex) });
            }
            finally
            {
                _bridgeRequestId.Value = null;
            }
        }

        private async Task HandleTestMessage(JToken data)
        {
            LogMessage("HandleTestMessage started");
            try
            {
                var message = data["message"]?.ToString();
                LogMessage($"Received TEST_MESSAGE with data: {message}");
                await SendMessageToWeb(new { type = "TEST_MESSAGE_RESPONSE", data = new { message = $"Received your TEST_MESSAGE: {message}" } });
            }
            catch (Exception ex)
            {
                LogMessage($"Error handling TEST_MESSAGE: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("handling TEST_MESSAGE", ex) });
            }
        }

        private async Task HandleGetSlideText()
        {
            LogMessage("HandleGetSlideText started");
            try
            {
                var slideText = powerPointService.GetCurrentSlideText();
                LogMessage($"Slide text retrieved: {slideText?.Count ?? 0} elements");
                await SendMessageToWeb(new { type = "SLIDE_TEXT", data = slideText });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide text: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide text", ex) });
            }
        }

        private async Task HandleGetSlideText(JToken data)
        {
            LogMessage("HandleGetSlideText (with slideIndex) started");
            try
            {
                int slideIndex = data?["slideIndex"]?.Value<int>() ?? 0;
                if (slideIndex > 0)
                {
                    LogMessage($"Getting text for slide {slideIndex}");
                    var textData = slideAnalysisService.GetSlideText(slideIndex);
                    LogMessage($"Slide {slideIndex} text retrieved: {textData?.Count ?? 0} elements");
                    await SendMessageToWeb(new { type = "SLIDE_TEXT", data = textData });
                }
                else
                {
                    // Fall back to current slide if no slideIndex provided
                    await HandleGetSlideText();
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide text: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide text", ex) });
            }
        }

        private async Task HandleGetSlideFormatting()
        {
            LogMessage("HandleGetSlideFormatting started");
            try
            {
                var formatting = powerPointService.GetCurrentSlideFormatting();
                LogMessage($"Slide formatting retrieved: {formatting?.Count ?? 0} elements");
                await SendMessageToWeb(new { type = "SLIDE_FORMATTING", data = formatting });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide formatting: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide formatting", ex) });
            }
        }

        private async Task HandleDetectTables()
        {
            LogMessage("HandleDetectTables started");
            try
            {
                var tables = powerPointService.DetectTablesOnCurrentSlide();
                LogMessage($"Tables detected: {tables?.Count ?? 0} elements");
                await SendMessageToWeb(new { type = "TABLES_DETECTED", data = tables });
            }
            catch (Exception ex)
            {
                LogMessage($"Error detecting tables: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("detecting tables", ex) });
            }
        }

        private async Task HandleEditSlide(JToken data)
        {
            LogMessage("HandleEditSlide started");
            try
            {
                var editType = data["editType"]?.ToString();
                var content = data["content"]?.ToString();
                var preserveFormatting = data["preserveFormatting"] != null ? data["preserveFormatting"].ToObject<bool>() : true;

                LogMessage($"Attempting to edit slide with type: {editType}, content: {content}, preserveFormatting: {preserveFormatting}");
                var result = powerPointService.EditCurrentSlide(editType, content, preserveFormatting);
                LogMessage($"Slide edited, result: {result}");
                await SendMessageToWeb(new { type = "SLIDE_EDITED", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error editing slide: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("editing slide", ex) });
            }
        }

        private async Task HandleGetPowerPointDataForUpload()
        {
            LogMessage("HandleGetPowerPointDataForUpload started");
            try
            {
                var slideText = powerPointService.GetCurrentSlideText();
                var tables = powerPointService.DetectTablesOnCurrentSlide();
                var formatting = powerPointService.GetCurrentSlideFormatting();
                var presentationInfo = powerPointService.GetPresentationInfo();

                LogMessage($"Retrieved PowerPoint data for upload. Slide text: {slideText?.Count ?? 0}, Tables: {tables?.Count ?? 0}, Formatting: {formatting?.Count ?? 0}, Presentation Info: {presentationInfo != null}");

                // Package all PowerPoint data for your Vite app's upload workflow
                var powerPointData = new
                {
                    slideText = slideText,
                    tables = tables,
                    formatting = formatting,
                    presentationInfo = presentationInfo,
                    timestamp = DateTime.UtcNow,
                    source = "PowerPoint COM Add-in"
                };

                await SendMessageToWeb(new { type = "POWERPOINT_DATA_FOR_UPLOAD", data = powerPointData });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting PowerPoint data for upload: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting PowerPoint data for upload", ex) });
            }
        }

        private async Task HandleGetSelectedContent()
        {
            LogMessage("HandleGetSelectedContent started");
            try
            {
                var selectedContent = slideAnalysisService.GetSelectedContent();
                LogMessage($"Selected content retrieved: {selectedContent != null}");
                await SendMessageToWeb(new { type = "SELECTED_CONTENT", data = selectedContent });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting selected content: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting selected content", ex) });
            }
        }

        private async Task HandleInsertAtSelection(JToken data)
        {
            LogMessage("HandleInsertAtSelection started");
            try
            {
                var content = data["content"]?.ToString();
                var contentType = data["contentType"] != null ? data["contentType"].ToString() : "text";
                var preserveFormatting = data["preserveFormatting"] != null ? data["preserveFormatting"].ToObject<bool>() : true;

                LogMessage($"Attempting to insert at selection with content: {content}, contentType: {contentType}, preserveFormatting: {preserveFormatting}");
                object formatContext = null;
                if (data["formatContext"] != null)
                {
                    formatContext = JsonConvert.DeserializeObject<object>(data["formatContext"].ToString());
                }

                // TODO: Implement InsertAtSelection in PowerPointService or create a new service
                var result = new { success = false, message = "InsertAtSelection not yet implemented in new architecture" };
                LogMessage($"Inserted at selection, result: {result}");
                await SendMessageToWeb(new { type = "INSERTED_AT_SELECTION", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error inserting at selection: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("inserting at selection", ex) });
            }
        }

        private async Task HandleUpdateTable(JToken data)
        {
            LogMessage("HandleUpdateTable started");
            try
            {
                var tableData = data["tableData"];
                var updateConfig = data["updateConfig"] as JObject ?? new JObject();

                // Add slide information from the data to the updateConfig if provided
                var slideId = data["slideId"]?.ToObject<int?>();
                var slideIndex = data["slideIndex"]?.ToObject<int?>();

                if (slideId.HasValue)
                {
                    updateConfig["slideId"] = slideId.Value;
                    LogMessage($"Adding slideId to updateConfig: {slideId.Value}");
                }

                if (slideIndex.HasValue)
                {
                    updateConfig["slideIndex"] = slideIndex.Value;
                    LogMessage($"Adding slideIndex to updateConfig: {slideIndex.Value}");
                }

                LogMessage($"Attempting to update table with new data: {(tableData as JArray)?.Count ?? 0} rows");
                var result = powerPointService.UpdateExistingTable(tableData, updateConfig);
                LogMessage($"Table updated, result: {result}");
                await SendMessageToWeb(new { type = "TABLE_UPDATED", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error updating table: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("updating table", ex) });
            }
        }

        private async Task HandleUpdateTextShape(JToken data)
        {
            LogMessage("HandleUpdateTextShape started");
            try
            {
                var targetShapeId = data["targetShapeId"]?.ToObject<int>();
                var textContent = data["textContent"]?.ToString();
                var updateConfig = data["updateConfig"];

                if (targetShapeId == null)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "targetShapeId is required" });
                    return;
                }

                if (string.IsNullOrEmpty(textContent))
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "textContent is required" });
                    return;
                }

                LogMessage($"Attempting to update text shape with ID: {targetShapeId}, text: {textContent}");
                var result = powerPointService.UpdateExistingTextShape(targetShapeId.Value, textContent, updateConfig);
                LogMessage($"Text shape updated, result: {result}");
                await SendMessageToWeb(new { type = "TEXT_SHAPE_UPDATED", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error updating text shape: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("updating text shape", ex) });
            }
        }

        private async Task HandleInsertChartData(JToken data)
        {
            LogMessage("HandleInsertChartData started");
            try
            {
                var shapeId = data["shapeId"]?.ToObject<int>();
                var slideId = data["slideId"]?.ToObject<int>();
                var slideIndex = data["slideIndex"]?.ToObject<int>();
                var worksheetData = data["worksheetData"];
                var series = data["series"];

                if (shapeId == null)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "shapeId is required" });
                    return;
                }

                if (worksheetData == null)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "worksheetData is required" });
                    return;
                }

                if (series == null)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "series is required" });
                    return;
                }

                LogMessage($"Attempting to capture and update chart with ID: {shapeId} on slide {slideIndex ?? slideId ?? 0}");

                // Use combined capture-and-update to avoid Excel appearing twice
                var result = chartService.CaptureAndUpdateChartData(shapeId.Value, worksheetData, series, slideId, slideIndex);
                LogMessage($"Chart data captured and updated, result: {result}");

                // Extract captured state and store it for revert functionality
                string chartStateKey = null;
                var responseData = new Dictionary<string, object>();

                // Copy properties from result to responseData
                if (result is IDictionary<string, object> resultDict)
                {
                    foreach (var kvp in resultDict)
                    {
                        // Don't include capturedState in the response - store it separately
                        if (kvp.Key != "capturedState")
                        {
                            responseData[kvp.Key] = kvp.Value;
                        }
                    }

                    // Extract and store captured state using helper method
                    if (resultDict.ContainsKey("capturedState"))
                    {
                        var effectiveSlideId = slideId ?? slideIndex ?? 0;
                        // Include GUID to make key unique per update operation (prevents stale state collisions)
                        chartStateKey = $"{effectiveSlideId}_{shapeId}_{Guid.NewGuid():N}";
                        StoreChartState(chartStateKey, resultDict["capturedState"]);
                    }
                }
                else
                {
                    // Use reflection to copy properties from anonymous type
                    foreach (var prop in result.GetType().GetProperties())
                    {
                        var propName = prop.Name;
                        var propValue = prop.GetValue(result);

                        // Don't include capturedState in the response - store it separately
                        if (propName != "capturedState")
                        {
                            responseData[propName] = propValue;
                        }
                        else if (propValue != null)
                        {
                            // Extract and store captured state using helper method
                            var effectiveSlideId = slideId ?? slideIndex ?? 0;
                            // Include GUID to make key unique per update operation (prevents stale state collisions)
                            chartStateKey = $"{effectiveSlideId}_{shapeId}_{Guid.NewGuid():N}";
                            StoreChartState(chartStateKey, propValue);
                        }
                    }
                }

                // Add chartStateKey if we captured state successfully
                if (!string.IsNullOrEmpty(chartStateKey))
                {
                    responseData["chartStateKey"] = chartStateKey;
                }

                await SendMessageToWeb(new { type = "CHART_DATA_INSERTED", data = responseData });
            }
            catch (Exception ex)
            {
                LogMessage($"Error updating chart data: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("updating chart data", ex) });
            }
        }

        private async Task HandleGetPresentationInfo()
        {
            LogMessage("HandleGetPresentationInfo started");
            try
            {
                var presentationInfo = powerPointService.GetPresentationInfo();
                LogMessage($"Presentation info retrieved: {presentationInfo != null}");
                await SendMessageToWeb(new { type = "PRESENTATION_INFO", data = presentationInfo });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting presentation info: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting presentation info", ex) });
            }
        }

        private async Task HandleTestPowerPointAPI()
        {
            LogMessage("HandleTestPowerPointAPI started");
            try
            {
                var testResult = powerPointService.TestConnection();
                LogMessage($"PowerPoint API test result: {testResult}");
                await SendMessageToWeb(new { type = "TEST_RESULT", data = testResult });
            }
            catch (Exception ex)
            {
                LogMessage($"PowerPoint API test failed: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = $"PowerPoint API test failed: {ex.Message}" });
            }
        }

        private async Task HandleGetSelectedSlides(JToken data)
        {
            LogMessage("HandleGetSelectedSlides started");
            try
            {
                List<int> slideIndices = null;
                List<int> slideIds = null;
                if (data != null)
                {
                    if (data["slideIndices"] != null)
                        slideIndices = data["slideIndices"].ToObject<List<int>>();
                    if (data["slideIds"] != null)
                        slideIds = data["slideIds"].ToObject<List<int>>();
                }
                var result = slideAnalysisService.GetSelectedSlides(slideIndices, slideIds);
                LogMessage($"Selected slides retrieved: {result != null}");
                await SendMessageToWeb(new { type = "SELECTED_SLIDES", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting selected slides: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting selected slides", ex) });
            }
        }

        private async Task HandleGetSlideTables()
        {
            LogMessage("HandleGetSlideTables started");
            try
            {
                var tables = slideAnalysisService.GetCurrentSlideTables();
                LogMessage($"Slide tables retrieved: {tables?.Count ?? 0} elements");
                await SendMessageToWeb(new { type = "SLIDE_TABLES", data = tables });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide tables: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide tables", ex) });
            }
        }

        private async Task HandleGetSlideTables(JToken data)
        {
            LogMessage("HandleGetSlideTables (with slideIndex) started");
            try
            {
                int slideIndex = data?["slideIndex"]?.Value<int>() ?? 0;
                if (slideIndex > 0)
                {
                    LogMessage($"Getting tables for slide {slideIndex}");
                    var tables = slideAnalysisService.GetSlideTables(slideIndex);
                    LogMessage($"Slide {slideIndex} tables retrieved: {tables?.Count ?? 0} elements");
                    await SendMessageToWeb(new { type = "SLIDE_TABLES", data = tables });
                }
                else
                {
                    // Fall back to current slide if no slideIndex provided
                    await HandleGetSlideTables();
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide tables: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide tables", ex) });
            }
        }

        private async Task HandleGetSlideCharts()
        {
            LogMessage("HandleGetSlideCharts started");
            try
            {
                var charts = slideAnalysisService.GetCurrentSlideCharts();
                LogMessage($"Slide charts retrieved: {charts?.Count ?? 0} elements");
                await SendMessageToWeb(new { type = "SLIDE_CHARTS", data = charts });
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide charts: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide charts", ex) });
            }
        }

        private async Task HandleGetSlideCharts(JToken data)
        {
            LogMessage("HandleGetSlideCharts (with slideIndex) started");
            try
            {
                int slideIndex = data?["slideIndex"]?.Value<int>() ?? 0;
                if (slideIndex > 0)
                {
                    LogMessage($"Getting charts for slide {slideIndex}");
                    var charts = slideAnalysisService.GetSlideCharts(slideIndex);
                    LogMessage($"Slide {slideIndex} charts retrieved: {charts?.Count ?? 0} elements");
                    await SendMessageToWeb(new { type = "SLIDE_CHARTS", data = charts });
                }
                else
                {
                    // Fall back to current slide if no slideIndex provided
                    await HandleGetSlideCharts();
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error getting slide charts: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("getting slide charts", ex) });
            }
        }

        private async Task HandleNavigateToSlide(JToken data)
        {
            LogMessage("HandleNavigateToSlide started");
            try
            {
                var slideIndex = data["slideIndex"]?.ToObject<int?>();
                var slideId = data["slideId"]?.ToObject<int?>();

                if (!slideIndex.HasValue && !slideId.HasValue)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "slideIndex or slideId is required" });
                    return;
                }

                LogMessage($"Attempting to navigate to slide - Index: {slideIndex}, ID: {slideId}");
                var result = powerPointService.NavigateToSlide(slideIndex, slideId);
                LogMessage($"Navigation result: {result}");
                await SendMessageToWeb(new { type = "SLIDE_NAVIGATED", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error navigating to slide: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("navigating to slide", ex) });
            }
        }

        private async Task HandleRevertChartUpdate(JToken data)
        {
            LogMessage("HandleRevertChartUpdate started");
            try
            {
                var chartStateKey = data["chartStateKey"]?.ToString();
                var shapeId = data["shapeId"]?.ToObject<int>();
                var slideId = data["slideId"]?.ToObject<int?>();
                var slideIndex = data["slideIndex"]?.ToObject<int?>();

                if (string.IsNullOrEmpty(chartStateKey))
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "chartStateKey is required for revert" });
                    return;
                }

                if (shapeId == null)
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "shapeId is required for revert" });
                    return;
                }

                // Look up the captured state
                if (!_capturedChartStates.TryGetValue(chartStateKey, out var capturedState))
                {
                    LogMessage($"No captured state found for key: {chartStateKey}");
                    await SendMessageToWeb(new {
                        type = "CHART_REVERT_ERROR",
                        data = new {
                            success = false,
                            message = "No captured state found. The chart state may have expired or was never captured.",
                            chartStateKey = chartStateKey
                        }
                    });
                    return;
                }

                LogMessage($"Restoring chart state for key: {chartStateKey}");
                var result = chartService.RestoreChartState(shapeId.Value, capturedState, slideId, slideIndex);

                // Check if restore was successful
                bool restoreSuccess = false;
                var resultDict = result as IDictionary<string, object>;
                if (resultDict != null && resultDict.ContainsKey("success"))
                {
                    restoreSuccess = Convert.ToBoolean(resultDict["success"]);
                }
                else
                {
                    var successProp = result?.GetType().GetProperty("success");
                    if (successProp != null)
                    {
                        restoreSuccess = Convert.ToBoolean(successProp.GetValue(result));
                    }
                }

                if (restoreSuccess)
                {
                    // Remove the captured state since it's been used
                    RemoveChartState(chartStateKey);
                    LogMessage($"Chart reverted successfully, removed state key: {chartStateKey}");
                }

                await SendMessageToWeb(new { type = "CHART_REVERTED", data = result });
            }
            catch (Exception ex)
            {
                LogMessage($"Error reverting chart update: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("reverting chart update", ex) });
            }
        }

        private async Task HandleAcceptChartUpdate(JToken data)
        {
            LogMessage("HandleAcceptChartUpdate started");
            try
            {
                var chartStateKey = data["chartStateKey"]?.ToString();

                if (string.IsNullOrEmpty(chartStateKey))
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "chartStateKey is required for accept" });
                    return;
                }

                // Simply remove the captured state - the update is now permanent
                bool wasRemoved = RemoveChartState(chartStateKey);

                if (wasRemoved)
                {
                    LogMessage($"Chart update accepted, cleared state key: {chartStateKey}");
                }
                else
                {
                    LogMessage($"No captured state found for key: {chartStateKey} (may have already been cleared)");
                }

                await SendMessageToWeb(new {
                    type = "CHART_UPDATE_ACCEPTED",
                    data = new {
                        success = true,
                        message = "Chart update accepted",
                        chartStateKey = chartStateKey,
                        stateWasCleared = wasRemoved
                    }
                });
            }
            catch (Exception ex)
            {
                LogMessage($"Error accepting chart update: {ex.Message}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("accepting chart update", ex) });
            }
        }

        private async Task HandleSearchAndReadLocalFile(JToken data)
        {
            LogMessage("HandleSearchAndReadLocalFile started");
            try
            {
                var fileName = data["fileName"]?.ToString();
                var fileExtension = data["fileExtension"]?.ToString();

                if (string.IsNullOrEmpty(fileName))
                {
                    await SendMessageToWeb(new { type = "ERROR", message = "fileName is required" });
                    return;
                }

                LogMessage($"Searching for local file using Windows Search: {fileName}");

                string foundFilePath = null;
                var allMatchingFiles = new List<string>();

                // Use Windows Search to find the file
                try
                {
                    allMatchingFiles = SearchFileUsingWindowsSearch(fileName);
                    LogMessage($"Windows Search found {allMatchingFiles.Count} match(es)");
                }
                catch (Exception ex)
                {
                    LogMessage($"Windows Search failed: {ex.Message}, falling back to directory search");
                    // Fall back to directory search if Windows Search fails
                    allMatchingFiles = FallbackDirectorySearch(fileName);
                }

                // Select the best match (most recently modified)
                if (allMatchingFiles.Count > 0)
                {
                    foundFilePath = allMatchingFiles
                        .OrderByDescending(f => {
                            try { return new FileInfo(f).LastWriteTimeUtc; }
                            catch { return DateTime.MinValue; }
                        })
                        .First();
                    LogMessage($"Selected file: {foundFilePath} (from {allMatchingFiles.Count} matches)");
                }

                if (foundFilePath == null)
                {
                    LogMessage($"File not found anywhere: {fileName}");
                    await SendMessageToWeb(new {
                        type = "LOCAL_FILE_RESULT",
                        data = new {
                            success = false,
                            found = false,
                            fileName = fileName,
                            message = $"File '{fileName}' not found on this computer",
                            searchedDirectories = new List<string> { "Windows Search Index" }
                        }
                    });
                    return;
                }

                // Read the file
                var fileInfo = new FileInfo(foundFilePath);
                var fileBytes = File.ReadAllBytes(foundFilePath);
                var base64Content = Convert.ToBase64String(fileBytes);

                LogMessage($"Successfully read file: {foundFilePath} ({fileInfo.Length} bytes)");

                await SendMessageToWeb(new {
                    type = "LOCAL_FILE_RESULT",
                    data = new {
                        success = true,
                        found = true,
                        fileName = fileInfo.Name,
                        filePath = foundFilePath,
                        fileSize = fileInfo.Length,
                        lastModified = fileInfo.LastWriteTimeUtc.ToString("o"),
                        contentBase64 = base64Content,
                        mimeType = GetMimeType(fileInfo.Extension)
                    }
                });
            }
            catch (Exception ex)
            {
                LogMessage($"Error searching/reading local file: {ex.Message}");
                LogMessage($"Stack trace: {ex.StackTrace}");
                await SendMessageToWeb(new { type = "ERROR", message = SanitizeErrorMessage("searching/reading local file", ex) });
            }
        }

        /// <summary>
        /// Uses Windows Search (indexing service) to find files by name.
        /// This is much faster than manual directory traversal.
        /// </summary>
        private List<string> SearchFileUsingWindowsSearch(string fileName)
        {
            var results = new List<string>();

            // Use Windows Search OLE DB provider
            var connectionString = "Provider=Search.CollatorDSO;Extended Properties='Application=Windows'";

            // Escape single quotes in filename for SQL query
            var escapedFileName = fileName.Replace("'", "''");

            // Query the Windows Search index for files with this exact name
            var query = $"SELECT System.ItemPathDisplay FROM SystemIndex WHERE System.FileName = '{escapedFileName}'";

            LogMessage($"Windows Search query: {query}");

            using (var connection = new OleDbConnection(connectionString))
            {
                connection.Open();
                using (var command = new OleDbCommand(query, connection))
                {
                    command.CommandTimeout = 30; // 30 second timeout
                    using (var reader = command.ExecuteReader())
                    {
                        while (reader.Read())
                        {
                            var path = reader.GetString(0);
                            if (!string.IsNullOrEmpty(path) && File.Exists(path))
                            {
                                results.Add(path);
                                LogMessage($"Windows Search found: {path}");
                            }
                        }
                    }
                }
            }

            return results;
        }

        /// <summary>
        /// Fallback directory search when Windows Search is unavailable.
        /// </summary>
        private List<string> FallbackDirectorySearch(string fileName)
        {
            var results = new List<string>();
            var searchDirectories = new List<string>
            {
                Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                Environment.GetFolderPath(Environment.SpecialFolder.Desktop),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads"),
            };

            // Add OneDrive folders
            var userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (!string.IsNullOrEmpty(userProfile) && Directory.Exists(userProfile))
            {
                try
                {
                    var oneDriveFolders = Directory.GetDirectories(userProfile, "OneDrive*");
                    searchDirectories.AddRange(oneDriveFolders);
                }
                catch { }
            }

            foreach (var baseDir in searchDirectories)
            {
                if (string.IsNullOrEmpty(baseDir) || !Directory.Exists(baseDir))
                    continue;

                try
                {
                    var matchingFiles = SearchForFileRecursive(baseDir, fileName, 5);
                    results.AddRange(matchingFiles);
                }
                catch { }
            }

            return results;
        }

        /// <summary>
        /// Recursively searches for a file by name in the given directory.
        /// </summary>
        private List<string> SearchForFileRecursive(string directory, string fileName, int maxDepth, int currentDepth = 0)
        {
            var results = new List<string>();

            if (currentDepth > maxDepth)
                return results;

            try
            {
                // Check for exact match in current directory
                var files = Directory.GetFiles(directory, fileName, SearchOption.TopDirectoryOnly);
                results.AddRange(files);

                // Search subdirectories
                if (currentDepth < maxDepth)
                {
                    foreach (var subDir in Directory.GetDirectories(directory))
                    {
                        try
                        {
                            var dirInfo = new DirectoryInfo(subDir);
                            if ((dirInfo.Attributes & FileAttributes.System) == FileAttributes.System ||
                                (dirInfo.Attributes & FileAttributes.Hidden) == FileAttributes.Hidden)
                            {
                                continue;
                            }
                            results.AddRange(SearchForFileRecursive(subDir, fileName, maxDepth, currentDepth + 1));
                        }
                        catch { }
                    }
                }
            }
            catch { }

            return results;
        }

        /// <summary>
        /// Gets the MIME type for a file extension.
        /// </summary>
        private string GetMimeType(string extension)
        {
            switch (extension.ToLowerInvariant())
            {
                case ".pdf": return "application/pdf";
                case ".doc": return "application/msword";
                case ".docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
                case ".xls": return "application/vnd.ms-excel";
                case ".xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                case ".ppt": return "application/vnd.ms-powerpoint";
                case ".pptx": return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
                case ".csv": return "text/csv";
                case ".txt": return "text/plain";
                case ".json": return "application/json";
                case ".xml": return "application/xml";
                default: return "application/octet-stream";
            }
        }

        private Task SendMessageToWeb(object message)
        {
            var envelope = JObject.FromObject(message);
            if (!string.IsNullOrEmpty(_bridgeRequestId.Value))
                envelope["requestId"] = _bridgeRequestId.Value;
            var json = envelope.ToString(Formatting.None);
            LogMessage($"Sending WebView2 response: {envelope["type"]}");
            // webView.CoreWebView2.PostWebMessageAsJson(json); // TODO: Utilize this and account for the new architecture in frontend
            webView.CoreWebView2.PostWebMessageAsString(json);
            return Task.CompletedTask;
        }

        public async Task SendMessageToWebPublic(object message)
        {
            await SendMessageToWeb(message);
        }

        /// <summary>
        /// Cleans up old chart states to prevent memory leaks.
        /// Removes states older than _chartStateMaxAge or if we exceed MaxChartStates.
        /// </summary>
        private void CleanupOldChartStates()
        {
            try
            {
                var now = DateTime.UtcNow;
                var keysToRemove = new List<string>();

                // Find expired states
                foreach (var kvp in _chartStateCapturedTimes)
                {
                    if (now - kvp.Value > _chartStateMaxAge)
                    {
                        keysToRemove.Add(kvp.Key);
                    }
                }

                // Remove expired states
                foreach (var key in keysToRemove)
                {
                    _capturedChartStates.Remove(key);
                    _chartStateCapturedTimes.Remove(key);
                    LogMessage($"Cleaned up expired chart state: {key}");
                }

                // If still over limit, remove oldest states
                while (_capturedChartStates.Count > MaxChartStates && _chartStateCapturedTimes.Count > 0)
                {
                    var oldest = _chartStateCapturedTimes.OrderBy(x => x.Value).First();
                    _capturedChartStates.Remove(oldest.Key);
                    _chartStateCapturedTimes.Remove(oldest.Key);
                    LogMessage($"Cleaned up oldest chart state to stay under limit: {oldest.Key}");
                }
            }
            catch (Exception ex)
            {
                LogMessage($"Error during chart state cleanup: {ex.Message}");
            }
        }

        /// <summary>
        /// Stores a chart state with timestamp for later cleanup.
        /// </summary>
        private void StoreChartState(string key, object state)
        {
            // Clean up old states first
            CleanupOldChartStates();

            // Store the new state with timestamp
            _capturedChartStates[key] = state;
            _chartStateCapturedTimes[key] = DateTime.UtcNow;
            LogMessage($"Chart state stored with key: {key} (total states: {_capturedChartStates.Count})");
        }

        /// <summary>
        /// Removes a chart state and its timestamp.
        /// </summary>
        private bool RemoveChartState(string key)
        {
            var removed = _capturedChartStates.Remove(key);
            _chartStateCapturedTimes.Remove(key);
            return removed;
        }

        /// <summary>
        /// Clears all captured chart states. Called during disposal.
        /// </summary>
        private void ClearAllChartStates()
        {
            _capturedChartStates.Clear();
            _chartStateCapturedTimes.Clear();
            LogMessage("All chart states cleared");
        }

        /// <summary>
        /// Releases all resources used by the DiamynTaskPane.
        /// </summary>
        protected override void Dispose(bool disposing)
        {
            if (!_disposed)
            {
                if (disposing)
                {
                    // Dispose designer components
                    if (components != null)
                    {
                        components.Dispose();
                    }

                    // Clear chart states to release memory
                    ClearAllChartStates();

                    // Dispose WebView2
                    if (webView != null)
                    {
                        try
                        {
                            webView.Dispose();
                        }
                        catch (Exception ex)
                        {
                            LogMessage($"Error disposing WebView2: {ex.Message}");
                        }
                        webView = null;
                    }

                    LogMessage("DiamynTaskPane disposed");
                }

                _disposed = true;
            }

            base.Dispose(disposing);
        }
    }
}
