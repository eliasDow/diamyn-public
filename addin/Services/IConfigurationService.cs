using System;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Configuration management service
    /// </summary>
    public interface IConfigurationService
    {
        /// <summary>
        /// Gets a string configuration value
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <param name="defaultValue">Default value if key not found</param>
        /// <returns>Configuration value</returns>
        string GetString(string key, string defaultValue = null);

        /// <summary>
        /// Gets an integer configuration value
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <param name="defaultValue">Default value if key not found</param>
        /// <returns>Configuration value</returns>
        int GetInt(string key, int defaultValue = 0);

        /// <summary>
        /// Gets a boolean configuration value
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <param name="defaultValue">Default value if key not found</param>
        /// <returns>Configuration value</returns>
        bool GetBool(string key, bool defaultValue = false);

        /// <summary>
        /// Gets a double configuration value
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <param name="defaultValue">Default value if key not found</param>
        /// <returns>Configuration value</returns>
        double GetDouble(string key, double defaultValue = 0.0);

        /// <summary>
        /// Sets a configuration value
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <param name="value">Configuration value</param>
        void SetValue(string key, object value);

        /// <summary>
        /// Checks if a configuration key exists
        /// </summary>
        /// <param name="key">Configuration key</param>
        /// <returns>True if key exists</returns>
        bool HasKey(string key);

        /// <summary>
        /// Reloads configuration from source
        /// </summary>
        void Reload();

        /// <summary>
        /// Saves configuration to persistent storage
        /// </summary>
        void Save();
    }
}
