using System;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Logging levels
    /// </summary>
    public enum LogLevel
    {
        Debug,
        Information,
        Warning,
        Error,
        Critical
    }

    /// <summary>
    /// Centralized logging service
    /// </summary>
    public interface ILoggingService
    {
        /// <summary>
        /// Logs a debug message
        /// </summary>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void LogDebug(string message, Exception exception = null);

        /// <summary>
        /// Logs an information message
        /// </summary>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void LogInformation(string message, Exception exception = null);

        /// <summary>
        /// Logs a warning message
        /// </summary>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void LogWarning(string message, Exception exception = null);

        /// <summary>
        /// Logs an error message
        /// </summary>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void LogError(string message, Exception exception = null);

        /// <summary>
        /// Logs a critical message
        /// </summary>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void LogCritical(string message, Exception exception = null);

        /// <summary>
        /// Logs a message with the specified level
        /// </summary>
        /// <param name="level">Log level</param>
        /// <param name="message">Message to log</param>
        /// <param name="exception">Optional exception</param>
        void Log(LogLevel level, string message, Exception exception = null);

        /// <summary>
        /// Checks if the specified log level is enabled
        /// </summary>
        /// <param name="level">Log level to check</param>
        /// <returns>True if the level is enabled</returns>
        bool IsEnabled(LogLevel level);
    }
}
