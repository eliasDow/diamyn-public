using System;
using Microsoft.Office.Tools.Ribbon;
using DiamynPowerPointAddIn.Services;

namespace DiamynPowerPointAddIn
{
    public partial class DiamynRibbon
    {
        private void DiamynRibbon_Load(object sender, RibbonUIEventArgs e)
        {
            // Ribbon loaded successfully
        }

        private void btnToggleTaskPane_Click(object sender, RibbonControlEventArgs e)
        {
            Globals.ThisAddIn.ToggleTaskPane();
        }

        private void btnGetSlideText_Click(object sender, RibbonControlEventArgs e)
        {
            try
            {
                // Get PowerPointService from the service container
                var powerPointService = ServiceContainer.Instance.GetService<PowerPointService>();
                var slideText = powerPointService.GetCurrentSlideText();

                // Show the task pane if not visible
                Globals.ThisAddIn.ShowTaskPane();

                // The task pane will handle the slide text display
                System.Windows.Forms.MessageBox.Show($"Slide text extracted. Check the Diamyn task pane for details.",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                System.Windows.Forms.MessageBox.Show($"Error getting slide text: {ex.Message}",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Error);
            }
        }

        private void btnDetectTables_Click(object sender, RibbonControlEventArgs e)
        {
            try
            {
                // Get PowerPointService from the service container
                var powerPointService = ServiceContainer.Instance.GetService<PowerPointService>();
                var tables = powerPointService.DetectTablesOnCurrentSlide();

                // Show the task pane if not visible
                Globals.ThisAddIn.ShowTaskPane();

                System.Windows.Forms.MessageBox.Show($"Found {tables.Count} table(s) on the current slide. Check the Diamyn task pane for details.",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                System.Windows.Forms.MessageBox.Show($"Error detecting tables: {ex.Message}",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Error);
            }
        }

        private void btnAnalyzeFormatting_Click(object sender, RibbonControlEventArgs e)
        {
            try
            {
                // Get PowerPointService from the service container
                var powerPointService = ServiceContainer.Instance.GetService<PowerPointService>();
                var formatting = powerPointService.GetCurrentSlideFormatting();

                // Show the task pane if not visible
                Globals.ThisAddIn.ShowTaskPane();

                System.Windows.Forms.MessageBox.Show($"Slide formatting analyzed. Check the Diamyn task pane for details.",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                System.Windows.Forms.MessageBox.Show($"Error analyzing formatting: {ex.Message}",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Error);
            }
        }

        private void btnUploadSlideData_Click(object sender, RibbonControlEventArgs e)
        {
            try
            {
                // Show the task pane if not visible
                Globals.ThisAddIn.ShowTaskPane();

                // Trigger the hybrid upload workflow
                // The task pane will extract PowerPoint data and send it to the Vite app
                System.Windows.Forms.MessageBox.Show($"Slide data will be prepared for upload. Check the Diamyn task pane to proceed.",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                System.Windows.Forms.MessageBox.Show($"Error preparing slide data: {ex.Message}",
                    "Diamyn Assistant",
                    System.Windows.Forms.MessageBoxButtons.OK,
                    System.Windows.Forms.MessageBoxIcon.Error);
            }
        }

    }
}
