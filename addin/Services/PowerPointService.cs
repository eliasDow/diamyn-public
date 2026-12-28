using System;
using System.Collections.Generic;
using System.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Microsoft.Office.Core;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    public class PowerPointService : IDisposable
    {
        private readonly IPowerPointInteropService _powerPointInteropService;
        private readonly ISlideAnalysisService _slideAnalysisService;
        private readonly ITableService _tableService;
        private readonly IFormattingService _formattingService;
        private readonly ILoggingService _loggingService;
        private readonly IConfigurationService _configurationService;

        public PowerPointService(
            IPowerPointInteropService powerPointInteropService,
            ISlideAnalysisService slideAnalysisService,
            ITableService tableService,
            IFormattingService formattingService,
            ILoggingService loggingService,
            IConfigurationService configurationService)
        {
            _powerPointInteropService = powerPointInteropService ?? throw new ArgumentNullException(nameof(powerPointInteropService));
            _slideAnalysisService = slideAnalysisService ?? throw new ArgumentNullException(nameof(slideAnalysisService));
            _tableService = tableService ?? throw new ArgumentNullException(nameof(tableService));
            _formattingService = formattingService ?? throw new ArgumentNullException(nameof(formattingService));
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
            _configurationService = configurationService ?? throw new ArgumentNullException(nameof(configurationService));

        }

        #region Public API Methods (Maintains compatibility with existing code)

        public object TestConnection()
        {
            return _powerPointInteropService.TestConnection();
        }

        public List<object> GetCurrentSlideText()
        {
            return _slideAnalysisService.GetCurrentSlideText();
        }

        public List<object> GetCurrentSlideFormatting()
        {
            return _slideAnalysisService.GetCurrentSlideFormatting();
        }

        public List<object> DetectTablesOnCurrentSlide()
        {
            return _tableService.DetectTablesOnCurrentSlide();
        }

        public List<object> GetTablesOnCurrentSlide()
        {
            return _tableService.GetTablesOnCurrentSlide();
        }

        public object UpdateExistingTable(JToken tableData, JToken updateConfig)
        {
            return _tableService.UpdateExistingTable(tableData, updateConfig);
        }

        public object UpdateExistingTextShape(int targetShapeId, string textContent, JToken updateConfig)
        {
            try
            {
                _loggingService.LogInformation($"UpdateExistingTextShape started for shape ID: {targetShapeId}");

                // Get current slide
                var slide = _powerPointInteropService.CurrentSlide;

                // Find the target shape by ID
                PowerPoint.Shape targetShape = null;
                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.Id == targetShapeId)
                    {
                        targetShape = shape;
                        break;
                    }
                }

                if (targetShape == null)
                {
                    return new { success = false, message = $"No shape found with ID {targetShapeId}" };
                }

                if (targetShape.HasTextFrame != MsoTriState.msoTrue)
                {
                    return new { success = false, message = $"Shape {targetShapeId} does not have a text frame" };
                }

                _loggingService.LogInformation($"Found target text shape: {targetShape.Id}, Name: {targetShape.Name}");

                // Get original text and formatting
                var textRange = targetShape.TextFrame.TextRange;
                var originalText = textRange.Text;
                object originalFormatting = null;
                var preserveFormatting = updateConfig?["preserveFormatting"]?.ToObject<bool>() ?? true;

                if (preserveFormatting)
                {
                    originalFormatting = _formattingService.GetDetailedTextFormatting(textRange);
                    _loggingService.LogInformation("Text formatting preserved");
                }

                // Update text content
                var updateMode = updateConfig?["updateMode"]?.ToString() ?? "replace";
                string newText = textContent;

                switch (updateMode.ToLower())
                {
                    case "append":
                        newText = originalText + textContent;
                        break;
                    case "prepend":
                        newText = textContent + originalText;
                        break;
                    case "replace":
                    default:
                        newText = textContent;
                        break;
                }

                _loggingService.LogInformation($"Updating text with mode: {updateMode}. Original: '{originalText}', New: '{newText}'");
                textRange.Text = newText;

                // Apply formatting preservation if needed
                if (preserveFormatting && originalFormatting != null)
                {
                    _formattingService.ApplyTextFormattingPreservation(textRange, originalFormatting, newText);
                    _loggingService.LogInformation("Original text formatting applied");
                }

                return new
                {
                    success = true,
                    message = "Text shape updated successfully",
                    shapeId = targetShape.Id,
                    shapeName = targetShape.Name,
                    originalText = originalText,
                    newText = newText,
                    updateMode = updateMode,
                    formattingPreserved = preserveFormatting
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error updating text shape", ex);
                return new { success = false, message = $"Error updating text shape: {ex.Message}" };
            }
        }

        public object EditCurrentSlide(string editType, string content, bool preserveFormatting = true)
        {
            try
            {
                var slide = _powerPointInteropService.CurrentSlide;

                switch (editType.ToLower())
                {
                    case "add_text":
                        return AddTextToSlide(slide, content, preserveFormatting);

                    case "replace_text":
                        return ReplaceTextOnSlide(slide, content, preserveFormatting);

                    case "add_textbox":
                        return AddTextBoxToSlide(slide, content, preserveFormatting);

                    case "modify_table":
                        return ModifyTableOnSlide(slide, content, preserveFormatting);

                    default:
                        return new { success = false, message = $"Unknown edit type: {editType}" };
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error editing slide", ex);
                return new { success = false, message = $"Error editing slide: {ex.Message}" };
            }
        }

        public object GetPresentationInfo()
        {
            return _powerPointInteropService.GetPresentationInfo();
        }

        public object NavigateToSlide(int? slideIndex = null, int? slideId = null)
        {
            _loggingService.LogInformation($"NavigateToSlide started - Index: {slideIndex}, ID: {slideId}");
            try
            {
                var presentation = _powerPointInteropService.ActivePresentation;
                if (presentation == null)
                {
                    return new { success = false, message = "No active presentation" };
                }

                PowerPoint.Slide targetSlide = null;

                // Try to find slide by ID first, then by index
                if (slideId.HasValue)
                {
                    foreach (PowerPoint.Slide slide in presentation.Slides)
                    {
                        if (slide.SlideID == slideId.Value)
                        {
                            targetSlide = slide;
                            break;
                        }
                    }
                }
                else if (slideIndex.HasValue)
                {
                    if (slideIndex.Value >= 1 && slideIndex.Value <= presentation.Slides.Count)
                    {
                        targetSlide = presentation.Slides[slideIndex.Value];
                    }
                }

                if (targetSlide == null)
                {
                    return new {
                        success = false,
                        message = $"Slide not found - Index: {slideIndex}, ID: {slideId}, Total slides: {presentation.Slides.Count}"
                    };
                }

                // Navigate to the slide
                targetSlide.Select();
                _loggingService.LogInformation($"Successfully navigated to slide {targetSlide.SlideIndex}");

                return new {
                    success = true,
                    message = "Navigation successful",
                    slideIndex = targetSlide.SlideIndex,
                    slideId = targetSlide.SlideID,
                    slideTitle = _slideAnalysisService.GetSlideTitle(targetSlide)
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error navigating to slide", ex);
                return new { success = false, message = $"Navigation failed: {ex.Message}" };
            }
        }

        #endregion

        #region Private Helper Methods

        private object AddTextToSlide(PowerPoint.Slide slide, string content, bool preserveFormatting)
        {
            try
            {
                // Find the first text shape or create a new one
                PowerPoint.Shape targetShape = null;

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTextFrame == MsoTriState.msoTrue)
                    {
                        targetShape = shape;
                        break;
                    }
                }

                if (targetShape == null)
                {
                    // Create a new text box
                    targetShape = slide.Shapes.AddTextbox(
                        MsoTextOrientation.msoTextOrientationHorizontal,
                        50, 50, 600, 100);
                }

                // Add the text
                var textRange = targetShape.TextFrame.TextRange;
                if (textRange.Text.Trim() == "")
                {
                    textRange.Text = content;
                }
                else
                {
                    textRange.Text += "\n" + content;
                }

                return new { success = true, message = "Text added successfully", shapeId = targetShape.Id };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error adding text", ex);
                return new { success = false, message = $"Error adding text: {ex.Message}" };
            }
        }

        private object ReplaceTextOnSlide(PowerPoint.Slide slide, string content, bool preserveFormatting)
        {
            try
            {
                int replacedCount = 0;

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTextFrame == MsoTriState.msoTrue && shape.TextFrame.HasText == MsoTriState.msoTrue)
                    {
                        var textRange = shape.TextFrame.TextRange;
                        if (preserveFormatting)
                        {
                            // Preserve formatting by replacing text character by character
                            var originalFormatting = _formattingService.GetTextFormatting(textRange);
                            textRange.Text = content;
                            // Apply original formatting if needed
                        }
                        else
                        {
                            textRange.Text = content;
                        }
                        replacedCount++;
                    }
                }

                return new { success = true, message = $"Replaced text in {replacedCount} shape(s)", replacedShapes = replacedCount };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error replacing text", ex);
                return new { success = false, message = $"Error replacing text: {ex.Message}" };
            }
        }

        private object AddTextBoxToSlide(PowerPoint.Slide slide, string content, bool preserveFormatting)
        {
            try
            {
                var textBox = slide.Shapes.AddTextbox(
                    MsoTextOrientation.msoTextOrientationHorizontal,
                    100, 100, 400, 80);

                textBox.TextFrame.TextRange.Text = content;

                return new { success = true, message = "Text box added successfully", shapeId = textBox.Id };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error adding text box", ex);
                return new { success = false, message = $"Error adding text box: {ex.Message}" };
            }
        }

        private object ModifyTableOnSlide(PowerPoint.Slide slide, string content, bool preserveFormatting)
        {
            try
            {
                // Parse content as CSV or TSV and convert to the format expected by TableService
                var lines = content.Split('\n').Where(line => !string.IsNullOrWhiteSpace(line)).ToArray();
                if (lines.Length == 0) return new { success = false, message = "No table data provided" };

                // Convert to 2D array format for TableService
                var tableData = new JArray();
                foreach (var line in lines)
                {
                    var cells = line.Split('\t', ',');
                    var rowArray = new JArray();
                    foreach (var cell in cells)
                    {
                        rowArray.Add(cell.Trim());
                    }
                    tableData.Add(rowArray);
                }

                // Create update config
                var updateConfig = new JObject
                {
                    ["preserveFormatting"] = false, // Optimized path skips formatting
                    ["resizeStrategy"] = "auto",
                    ["updateMode"] = "replace"
                };

                // Use the optimized TableService to update the first table on the slide
                var result = _tableService.UpdateExistingTable(tableData, updateConfig);

                return result;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error modifying table", ex);
                return new { success = false, message = $"Error modifying table: {ex.Message}" };
            }
        }

        #endregion

        public void Dispose()
        {
            _loggingService.LogInformation("PowerPointService disposing");
            // The individual services handle their own disposal
        }
    }
}
