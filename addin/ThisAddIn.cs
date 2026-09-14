using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Xml.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Office = Microsoft.Office.Core;
using Microsoft.Office.Tools;
using DiamynPowerPointAddIn.Services;

namespace DiamynPowerPointAddIn
{
    public partial class ThisAddIn
    {
        private Dictionary<string, DiamynTaskPane> taskPanes;
        private Dictionary<string, CustomTaskPane> customTaskPanes;
        private ILoggingService loggingService;
        private IConfigurationService configurationService;

        private void ThisAddIn_Startup(object sender, System.EventArgs e)
        {
            try
            {
                // Initialize services
                loggingService = ServiceContainer.Instance.GetService<ILoggingService>();
                configurationService = ServiceContainer.Instance.GetService<IConfigurationService>();

                loggingService.LogInformation("ThisAddIn startup initiated");

                // Initialize task pane collections
                taskPanes = new Dictionary<string, DiamynTaskPane>();
                customTaskPanes = new Dictionary<string, CustomTaskPane>();

                loggingService.LogInformation("Task pane collections initialized");
            }
            catch (Exception ex)
            {
                // Fallback to basic initialization if services fail
                System.Diagnostics.Debug.WriteLine($"Service initialization failed: {ex.Message}");

                // Initialize task pane collections
                taskPanes = new Dictionary<string, DiamynTaskPane>();
                customTaskPanes = new Dictionary<string, CustomTaskPane>();
            }
        }

        private void ThisAddIn_Shutdown(object sender, System.EventArgs e)
        {
            try
            {
                loggingService?.LogInformation("ThisAddIn shutdown initiated");

                // Clean up all task panes
                if (customTaskPanes != null)
                {
                    foreach (var kvp in customTaskPanes)
                    {
                        if (kvp.Value != null)
                        {
                            this.CustomTaskPanes.Remove(kvp.Value);
                        }
                    }
                    customTaskPanes.Clear();
                    customTaskPanes = null;
                }

                if (taskPanes != null)
                {
                    foreach (var kvp in taskPanes)
                    {
                        kvp.Value?.Dispose();
                    }
                    taskPanes.Clear();
                    taskPanes = null;
                }

                // Dispose of service container
                ServiceContainer.Instance.Dispose();

                loggingService?.LogInformation("ThisAddIn shutdown completed");
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine($"Error during shutdown: {ex.Message}");
            }
        }

        private string GetCurrentWindowKey()
        {
            try
            {
                var application = Globals.ThisAddIn.Application;
                if (application?.ActivePresentation != null)
                {
                    return application.ActivePresentation.FullName;
                }
                return "default";
            }
            catch
            {
                return "default";
            }
        }

        private bool IsTaskPaneValid(CustomTaskPane taskPane)
        {
            if (taskPane == null)
                return false;

            try
            {
                // Try to access a property to check if the COM object is still valid
                var visible = taskPane.Visible;
                return true;
            }
            catch (System.Runtime.InteropServices.COMException)
            {
                return false;
            }
            catch (Exception)
            {
                return false;
            }
        }

        private void CleanupInvalidTaskPanes()
        {
            if (customTaskPanes == null || taskPanes == null)
                return;

            var invalidKeys = new List<string>();

            foreach (var kvp in customTaskPanes.ToList())
            {
                if (!IsTaskPaneValid(kvp.Value))
                {
                    invalidKeys.Add(kvp.Key);
                    loggingService?.LogInformation($"Removing invalid task pane for window: {kvp.Key}");
                }
            }

            foreach (var key in invalidKeys)
            {
                customTaskPanes.Remove(key);
                if (taskPanes.ContainsKey(key))
                {
                    taskPanes[key]?.Dispose();
                    taskPanes.Remove(key);
                }
            }
        }

        private CustomTaskPane GetOrCreateTaskPane(string windowKey)
        {
            // Clean up any invalid task panes first
            CleanupInvalidTaskPanes();

            if (!customTaskPanes.ContainsKey(windowKey) || !IsTaskPaneValid(customTaskPanes[windowKey]))
            {
                // Remove the existing invalid task pane if it exists
                if (customTaskPanes.ContainsKey(windowKey))
                {
                    try
                    {
                        if (taskPanes.ContainsKey(windowKey))
                        {
                            taskPanes[windowKey]?.Dispose();
                            taskPanes.Remove(windowKey);
                        }
                        customTaskPanes.Remove(windowKey);
                        loggingService?.LogInformation($"Removed invalid task pane for window: {windowKey}");
                    }
                    catch (Exception ex)
                    {
                        System.Diagnostics.Debug.WriteLine($"Error removing invalid task pane: {ex.Message}");
                    }
                }

                try
                {
                    var taskPane = new DiamynTaskPane();
                    var customTaskPane = this.CustomTaskPanes.Add(taskPane, Constants.ApplicationName);

                    var taskPaneWidth = configurationService?.GetInt(Constants.ConfigKeys.TaskPaneWidth, Constants.DefaultTaskPaneWidth)
                        ?? Constants.DefaultTaskPaneWidth;
                    customTaskPane.Width = taskPaneWidth;
                    customTaskPane.DockPosition = Microsoft.Office.Core.MsoCTPDockPosition.msoCTPDockPositionRight;

                    taskPanes[windowKey] = taskPane;
                    customTaskPanes[windowKey] = customTaskPane;

                    loggingService?.LogInformation($"Created task pane for window: {windowKey}");
                }
                catch (Exception ex)
                {
                    var taskPane = new DiamynTaskPane();
                    var customTaskPane = this.CustomTaskPanes.Add(taskPane, "Diamyn Assistant");
                    customTaskPane.Width = Constants.DefaultTaskPaneWidth;
                    customTaskPane.DockPosition = Microsoft.Office.Core.MsoCTPDockPosition.msoCTPDockPositionRight;

                    taskPanes[windowKey] = taskPane;
                    customTaskPanes[windowKey] = customTaskPane;

                    System.Diagnostics.Debug.WriteLine($"Created fallback task pane for window: {windowKey}, Error: {ex.Message}");
                }
            }

            return customTaskPanes[windowKey];
        }

        public void ShowTaskPane()
        {
            try
            {
                var windowKey = GetCurrentWindowKey();
                var customTaskPane = GetOrCreateTaskPane(windowKey);
                if (customTaskPane != null && IsTaskPaneValid(customTaskPane))
                {
                    customTaskPane.Visible = true;
                    loggingService?.LogInformation($"Task pane shown for window: {windowKey}");
                }
            }
            catch (System.Runtime.InteropServices.COMException ex)
            {
                loggingService?.LogError($"COM Exception in ShowTaskPane: {ex.Message}");
                // Clear invalid task panes and retry once
                CleanupInvalidTaskPanes();
                try
                {
                    var windowKey = GetCurrentWindowKey();
                    var customTaskPane = GetOrCreateTaskPane(windowKey);
                    if (customTaskPane != null && IsTaskPaneValid(customTaskPane))
                    {
                        customTaskPane.Visible = true;
                        loggingService?.LogInformation($"Task pane shown after retry for window: {windowKey}");
                    }
                }
                catch (Exception retryEx)
                {
                    System.Diagnostics.Debug.WriteLine($"Failed to show task pane after retry: {retryEx.Message}");
                }
            }
            catch (Exception ex)
            {
                loggingService?.LogError($"Error in ShowTaskPane: {ex.Message}");
                System.Diagnostics.Debug.WriteLine($"Error in ShowTaskPane: {ex.Message}");
            }
        }

        public void HideTaskPane()
        {
            try
            {
                var windowKey = GetCurrentWindowKey();
                if (customTaskPanes.ContainsKey(windowKey) && IsTaskPaneValid(customTaskPanes[windowKey]))
                {
                    customTaskPanes[windowKey].Visible = false;
                    loggingService?.LogInformation($"Task pane hidden for window: {windowKey}");
                }
            }
            catch (System.Runtime.InteropServices.COMException ex)
            {
                loggingService?.LogError($"COM Exception in HideTaskPane: {ex.Message}");
                // Clean up invalid task panes
                CleanupInvalidTaskPanes();
            }
            catch (Exception ex)
            {
                loggingService?.LogError($"Error in HideTaskPane: {ex.Message}");
                System.Diagnostics.Debug.WriteLine($"Error in HideTaskPane: {ex.Message}");
            }
        }

        public void ToggleTaskPane()
        {
            try
            {
                var windowKey = GetCurrentWindowKey();
                var customTaskPane = GetOrCreateTaskPane(windowKey);
                if (customTaskPane != null && IsTaskPaneValid(customTaskPane))
                {
                    customTaskPane.Visible = !customTaskPane.Visible;
                    loggingService?.LogInformation($"Task pane toggled for window: {windowKey}, now visible: {customTaskPane.Visible}");
                }
            }
            catch (System.Runtime.InteropServices.COMException ex)
            {
                loggingService?.LogError($"COM Exception in ToggleTaskPane: {ex.Message}");
                // Clear invalid task panes and retry once
                CleanupInvalidTaskPanes();
                try
                {
                    var windowKey = GetCurrentWindowKey();
                    var customTaskPane = GetOrCreateTaskPane(windowKey);
                    if (customTaskPane != null && IsTaskPaneValid(customTaskPane))
                    {
                        customTaskPane.Visible = !customTaskPane.Visible;
                        loggingService?.LogInformation($"Task pane toggled after retry for window: {windowKey}, now visible: {customTaskPane.Visible}");
                    }
                }
                catch (Exception retryEx)
                {
                    System.Diagnostics.Debug.WriteLine($"Failed to toggle task pane after retry: {retryEx.Message}");
                }
            }
            catch (Exception ex)
            {
                loggingService?.LogError($"Error in ToggleTaskPane: {ex.Message}");
                System.Diagnostics.Debug.WriteLine($"Error in ToggleTaskPane: {ex.Message}");
            }
        }

        public DiamynTaskPane GetTaskPane()
        {
            try
            {
                var windowKey = GetCurrentWindowKey();
                GetOrCreateTaskPane(windowKey); // Ensure task pane exists
                return taskPanes.ContainsKey(windowKey) ? taskPanes[windowKey] : null;
            }
            catch (System.Runtime.InteropServices.COMException ex)
            {
                loggingService?.LogError($"COM Exception in GetTaskPane: {ex.Message}");
                // Clear invalid task panes and retry once
                CleanupInvalidTaskPanes();
                try
                {
                    var windowKey = GetCurrentWindowKey();
                    GetOrCreateTaskPane(windowKey);
                    return taskPanes.ContainsKey(windowKey) ? taskPanes[windowKey] : null;
                }
                catch (Exception retryEx)
                {
                    System.Diagnostics.Debug.WriteLine($"Failed to get task pane after retry: {retryEx.Message}");
                    return null;
                }
            }
            catch (Exception ex)
            {
                loggingService?.LogError($"Error in GetTaskPane: {ex.Message}");
                System.Diagnostics.Debug.WriteLine($"Error in GetTaskPane: {ex.Message}");
                return null;
            }
        }

        #region VSTO generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InternalStartup()
        {
            this.Startup += new System.EventHandler(ThisAddIn_Startup);
            this.Shutdown += new System.EventHandler(ThisAddIn_Shutdown);
        }

        #endregion
    }
}
