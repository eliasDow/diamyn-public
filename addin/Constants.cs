namespace DiamynPowerPointAddIn
{
    /// <summary>
    /// Application constants
    /// </summary>
    public static class Constants
    {
        /// <summary>
        /// Application name
        /// </summary>
        public const string ApplicationName = "Diamyn PowerPoint Assistant";

        /// <summary>
        /// Application version
        /// </summary>
        public const string ApplicationVersion = "1.0.0";

        /// <summary>
        /// Default task pane width
        /// </summary>
        public const int DefaultTaskPaneWidth = 400;

        /// <summary>
        /// Default HTTP timeout in seconds
        /// </summary>
        public const int DefaultHttpTimeoutSeconds = 30;

        /// <summary>
        /// Default log retention days
        /// </summary>
        public const int DefaultLogRetentionDays = 7;

        /// <summary>
        /// Default maximum log file size in MB
        /// </summary>
        public const int DefaultMaxLogFileSizeMB = 10;

        /// <summary>
        /// WebView2 user data folder name
        /// </summary>
        public const string WebView2UserDataFolder = "DiamynWebView2";

        /// <summary>
        /// Configuration file name
        /// </summary>
        public const string ConfigFileName = "config.json";

        /// <summary>
        /// Log file name pattern
        /// </summary>
        public const string LogFileNamePattern = "diamyn-addin-{0:yyyy-MM-dd}.log";

        /// <summary>
        /// Default backend URL
        /// </summary>
        public const string DefaultBackendUrl = "https://your-backend-url.com";

        /// <summary>
        /// Default task pane dock position
        /// </summary>
        public const string DefaultTaskPaneDockPosition = "Right";

        /// <summary>
        /// Default log level
        /// </summary>
        public const string DefaultLogLevel = "Information";

        /// <summary>
        /// Message types for WebView2 communication
        /// </summary>
        public static class MessageTypes
        {
            public const string TestMessage = "TEST_MESSAGE";
            public const string TestPowerPointApi = "TEST_POWERPOINT_API";
            public const string GetSlideText = "GET_SLIDE_TEXT";
            public const string GetSlideFormatting = "GET_SLIDE_FORMATTING";
            public const string DetectTables = "DETECT_TABLES";
            public const string EditSlide = "EDIT_SLIDE";
            public const string GetPowerPointDataForUpload = "GET_POWERPOINT_DATA_FOR_UPLOAD";
            public const string GetSelectedContent = "GET_SELECTED_CONTENT";
            public const string InsertAtSelection = "INSERT_AT_SELECTION";
            public const string UpdateTable = "UPDATE_TABLE";
            public const string UpdateTextShape = "UPDATE_TEXT_SHAPE";
            public const string GetPresentationInfo = "GET_PRESENTATION_INFO";
        }

        /// <summary>
        /// Configuration keys
        /// </summary>
        public static class ConfigKeys
        {
            public const string BackendUrl = "BackendUrl";
            public const string BackendUsername = "BackendUsername";
            public const string BackendPassword = "BackendPassword";
            public const string LogLevel = "LogLevel";
            public const string EnableDebugLogging = "EnableDebugLogging";
            public const string WebView2UserDataFolder = "WebView2UserDataFolder";
            public const string TaskPaneWidth = "TaskPaneWidth";
            public const string TaskPaneDockPosition = "TaskPaneDockPosition";
            public const string HttpTimeoutSeconds = "HttpTimeoutSeconds";
            public const string MaxLogFileSizeMB = "MaxLogFileSizeMB";
            public const string LogRetentionDays = "LogRetentionDays";
        }

        /// <summary>
        /// Error messages
        /// </summary>
        public static class ErrorMessages
        {
            public const string PowerPointNotAvailable = "PowerPoint application is not available";
            public const string NoActivePresentation = "No active presentation found";
            public const string NoActiveSlide = "No active slide found";
            public const string WebView2NotAvailable = "WebView2 Runtime is not available";
            public const string ConfigurationLoadFailed = "Failed to load configuration";
            public const string ServiceNotRegistered = "Service is not registered";
            public const string InvalidConfiguration = "Invalid configuration value";
        }

        /// <summary>
        /// File extensions
        /// </summary>
        public static class FileExtensions
        {
            public const string Json = ".json";
            public const string Log = ".log";
            public const string Config = ".config";
        }

        /// <summary>
        /// Directory names
        /// </summary>
        public static class DirectoryNames
        {
            public const string DiamynAddIn = "DiamynAddIn";
            public const string Config = "Config";
            public const string Logs = "Logs";
            public const string Temp = "Temp";
        }
    }
}
