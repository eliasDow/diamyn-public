using System;
using System.IO;
using System.Diagnostics;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of centralized logging service
    /// </summary>
    public class LoggingService : ILoggingService
    {
        private readonly string _logFilePath;
        private readonly object _lockObject = new object();
        private readonly bool _enableDebugLogging;

        public LoggingService()
        {
            // Create log file in user's documents folder
            var documentsPath = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            var logDirectory = Path.Combine(documentsPath, "DiamynAddIn", "Logs");

            try
            {
                Directory.CreateDirectory(logDirectory);
            }
            catch (Exception)
            {
                // Fallback to temp directory if documents folder fails
                logDirectory = Path.Combine(Path.GetTempPath(), "DiamynAddIn", "Logs");
                Directory.CreateDirectory(logDirectory);
            }

            _logFilePath = Path.Combine(logDirectory, $"diamyn-addin-{DateTime.Now:yyyy-MM-dd}.log");

            // Enable debug logging in debug builds
            #if DEBUG
            _enableDebugLogging = true;
            #else
            _enableDebugLogging = false;
            #endif
        }

        public void LogDebug(string message, Exception exception = null)
        {
            if (_enableDebugLogging)
            {
                Log(LogLevel.Debug, message, exception);
            }
        }

        public void LogInformation(string message, Exception exception = null)
        {
            Log(LogLevel.Information, message, exception);
        }

        public void LogWarning(string message, Exception exception = null)
        {
            Log(LogLevel.Warning, message, exception);
        }

        public void LogError(string message, Exception exception = null)
        {
            Log(LogLevel.Error, message, exception);
        }

        public void LogCritical(string message, Exception exception = null)
        {
            Log(LogLevel.Critical, message, exception);
        }

        public void Log(LogLevel level, string message, Exception exception = null)
        {
            var logMessage = FormatLogMessage(level, message, exception);

            // Write to debug output
            Debug.WriteLine(logMessage);

            // Write to trace output
            Trace.WriteLine(logMessage);

            // Write to file
            WriteToFile(logMessage);
        }

        public bool IsEnabled(LogLevel level)
        {
            if (level == LogLevel.Debug)
            {
                return _enableDebugLogging;
            }
            return true;
        }

        private string FormatLogMessage(LogLevel level, string message, Exception exception)
        {
            var timestamp = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff");
            var levelString = level.ToString().ToUpper();
            var logMessage = $"[{timestamp}] [{levelString}] {message}";

            if (exception != null)
            {
                logMessage += $"\nException: {exception.Message}";
                logMessage += $"\nStack Trace: {exception.StackTrace}";

                if (exception.InnerException != null)
                {
                    logMessage += $"\nInner Exception: {exception.InnerException.Message}";
                }
            }

            return logMessage;
        }

        private void WriteToFile(string logMessage)
        {
            try
            {
                lock (_lockObject)
                {
                    File.AppendAllText(_logFilePath, logMessage + Environment.NewLine);
                }
            }
            catch (Exception ex)
            {
                // If we can't write to the log file, at least write to debug output
                Debug.WriteLine($"Failed to write to log file: {ex.Message}");
            }
        }

        /// <summary>
        /// Cleans up old log files (keeps last 7 days)
        /// </summary>
        public void CleanupOldLogs()
        {
            try
            {
                var logDirectory = Path.GetDirectoryName(_logFilePath);
                if (string.IsNullOrEmpty(logDirectory) || !Directory.Exists(logDirectory))
                {
                    return;
                }

                var cutoffDate = DateTime.Now.AddDays(-7);
                var logFiles = Directory.GetFiles(logDirectory, "diamyn-addin-*.log");

                foreach (var logFile in logFiles)
                {
                    var fileInfo = new FileInfo(logFile);
                    if (fileInfo.CreationTime < cutoffDate)
                    {
                        try
                        {
                            File.Delete(logFile);
                        }
                        catch (Exception ex)
                        {
                            Debug.WriteLine($"Failed to delete old log file {logFile}: {ex.Message}");
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                Debug.WriteLine($"Failed to cleanup old log files: {ex.Message}");
            }
        }
    }
}
