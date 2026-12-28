using System;
using System.IO;
using System.Collections.Generic;
using Newtonsoft.Json;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of configuration management service
    /// </summary>
    public class ConfigurationService : IConfigurationService
    {
        private readonly string _configFilePath;
        private readonly Dictionary<string, object> _configuration;
        private readonly object _lockObject = new object();

        public ConfigurationService()
        {
            // Create config file in user's documents folder
            var documentsPath = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            var configDirectory = Path.Combine(documentsPath, "DiamynAddIn", "Config");

            try
            {
                Directory.CreateDirectory(configDirectory);
            }
            catch (Exception)
            {
                // Fallback to temp directory if documents folder fails
                configDirectory = Path.Combine(Path.GetTempPath(), "DiamynAddIn", "Config");
                Directory.CreateDirectory(configDirectory);
            }

            _configFilePath = Path.Combine(configDirectory, "config.json");
            _configuration = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);

            LoadDefaultConfiguration();
            LoadConfiguration();
        }

        public string GetString(string key, string defaultValue = null)
        {
            lock (_lockObject)
            {
                if (_configuration.TryGetValue(key, out var value))
                {
                    return value?.ToString() ?? defaultValue;
                }
                return defaultValue;
            }
        }

        public int GetInt(string key, int defaultValue = 0)
        {
            var stringValue = GetString(key);
            if (int.TryParse(stringValue, out var result))
            {
                return result;
            }
            return defaultValue;
        }

        public bool GetBool(string key, bool defaultValue = false)
        {
            var stringValue = GetString(key);
            if (bool.TryParse(stringValue, out var result))
            {
                return result;
            }
            return defaultValue;
        }

        public double GetDouble(string key, double defaultValue = 0.0)
        {
            var stringValue = GetString(key);
            if (double.TryParse(stringValue, out var result))
            {
                return result;
            }
            return defaultValue;
        }

        public void SetValue(string key, object value)
        {
            lock (_lockObject)
            {
                _configuration[key] = value;
            }
        }

        public bool HasKey(string key)
        {
            lock (_lockObject)
            {
                return _configuration.ContainsKey(key);
            }
        }

        public void Reload()
        {
            LoadConfiguration();
        }

        public void Save()
        {
            try
            {
                lock (_lockObject)
                {
                    var json = JsonConvert.SerializeObject(_configuration, Formatting.Indented);
                    File.WriteAllText(_configFilePath, json);
                }
            }
            catch (Exception ex)
            {
                throw new InvalidOperationException($"Failed to save configuration to {_configFilePath}", ex);
            }
        }

        private void LoadDefaultConfiguration()
        {
            _configuration["LogLevel"] = "Information";
            _configuration["EnableDebugLogging"] = false;
            _configuration["WebView2UserDataFolder"] = "DiamynWebView2";
            _configuration["TaskPaneWidth"] = 400;
            _configuration["TaskPaneDockPosition"] = "Right";
            _configuration["HttpTimeoutSeconds"] = 30;
            _configuration["MaxLogFileSizeMB"] = 10;
            _configuration["LogRetentionDays"] = 7;

        }

        private void LoadConfiguration()
        {
            try
            {
                if (File.Exists(_configFilePath))
                {
                    var json = File.ReadAllText(_configFilePath);
                    var loadedConfig = JsonConvert.DeserializeObject<Dictionary<string, object>>(json);

                    lock (_lockObject)
                    {
                        foreach (var kvp in loadedConfig)
                        {
                            _configuration[kvp.Key] = kvp.Value;
                        }
                    }
                }
                else
                {
                    // Create default configuration file
                    Save();
                }
            }
            catch (Exception ex)
            {
                // If loading fails, continue with default configuration
                System.Diagnostics.Debug.WriteLine($"Failed to load configuration: {ex.Message}");
            }
        }
    }
}
