using System;
using System.Collections.Generic;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Microsoft.Office.Core;
using Newtonsoft.Json;
using Office = Microsoft.Office.Core;
using System.IO;
using System.Security.Cryptography;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of PowerPoint COM interop operations
    /// </summary>
    public class PowerPointInteropService : IPowerPointInteropService
    {
        private readonly ILoggingService _loggingService;
        private PowerPoint.Application _powerPointApp;

        public PowerPointInteropService(ILoggingService loggingService)
        {
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
            _loggingService.LogInformation("PowerPointInteropService constructor called");
            try
            {
                _powerPointApp = Globals.ThisAddIn.Application;
                _loggingService.LogInformation("PowerPoint application reference obtained successfully");
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in PowerPointInteropService constructor", ex);
                throw;
            }
        }

        public PowerPoint.Application Application => _powerPointApp;

        public PowerPoint.Presentation ActivePresentation => _powerPointApp?.ActivePresentation;

        public PowerPoint.DocumentWindow ActiveWindow => _powerPointApp?.ActiveWindow;

        public PowerPoint.Slide CurrentSlide => ActiveWindow?.View?.Slide;

        public PowerPoint.Selection CurrentSelection => _powerPointApp?.ActiveWindow?.Selection;

        public object TestConnection()
        {
            _loggingService.LogInformation("TestConnection started");
            try
            {
                _loggingService.LogInformation("Getting active presentation...");
                var presentation = ActivePresentation;
                _loggingService.LogInformation($"Active presentation: {presentation?.Name ?? "null"}");

                _loggingService.LogInformation("Getting active window view...");
                var activeWindow = ActiveWindow;
                _loggingService.LogInformation($"Active window: {activeWindow != null}");

                _loggingService.LogInformation("Getting current slide...");
                var slide = CurrentSlide;
                _loggingService.LogInformation($"Current slide index: {slide?.SlideIndex ?? -1}");

                var result = new
                {
                    success = true,
                    presentationName = presentation?.Name ?? "No presentation",
                    slideIndex = slide?.SlideIndex ?? -1,
                    totalSlides = presentation?.Slides.Count ?? 0,
                    message = "PowerPoint connection successful"
                };

                _loggingService.LogInformation($"TestConnection successful: {JsonConvert.SerializeObject(result)}");
                return result;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("TestConnection failed", ex);
                return new
                {
                    success = false,
                    message = $"PowerPoint connection failed: {ex.Message}"
                };
            }
        }

        /// <summary>
        /// Gets presentation information, including a SHA256 hash of the filename (not content).
        /// </summary>
        /// <returns>Presentation details including filename hash</returns>
        public object GetPresentationInfo()
        {
            _loggingService.LogInformation("GetPresentationInfo started");
            try
            {
                var presentation = ActivePresentation;
                if (presentation == null)
                {
                    return new { success = false, message = "No active presentation" };
                }

                string fileHash = null;
                try
                {
                    var filename = presentation.Name ?? string.Empty;
                    if (!string.IsNullOrEmpty(filename))
                    {
                        using (var sha256 = SHA256.Create())
                        {
                            var hashBytes = sha256.ComputeHash(System.Text.Encoding.UTF8.GetBytes(filename));
                            fileHash = BitConverter.ToString(hashBytes).Replace("-", string.Empty).ToLowerInvariant();
                        }
                        _loggingService.LogInformation($"Computed SHA256 hash for filename '{filename}': {fileHash}");
                    }
                    else
                    {
                        _loggingService.LogInformation("Presentation filename is empty");
                    }
                }
                catch (Exception hashEx)
                {
                    _loggingService.LogWarning($"Failed to compute filename hash: {hashEx.Message}");
                }

                var slides = new List<object>();
                for (int i = 1; i <= presentation.Slides.Count; i++)
                {
                    var slide = presentation.Slides[i];
                    slides.Add(new
                    {
                        index = slide.SlideIndex,
                        title = GetSlideTitle(slide),
                        hasShapes = slide.Shapes.Count > 0,
                        shapeCount = slide.Shapes.Count
                    });
                }

                var result = new
                {
                    success = true,
                    name = presentation.Name,
                    path = presentation.Path,
                    fullName = presentation.FullName,
                    fileHash = fileHash,
                    slideCount = presentation.Slides.Count,
                    slides = slides
                };

                _loggingService.LogInformation($"GetPresentationInfo successful: {presentation.Name} with {presentation.Slides.Count} slides, filename hash: {fileHash}");
                return result;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("GetPresentationInfo failed", ex);
                return new { success = false, message = $"Failed to get presentation info: {ex.Message}" };
            }
        }

        private string GetSlideTitle(PowerPoint.Slide slide)
        {
            try
            {
                // Try to find a title placeholder
                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.PlaceholderFormat?.Type == PowerPoint.PpPlaceholderType.ppPlaceholderTitle)
                    {
                        return shape.TextFrame?.TextRange?.Text ?? "";
                    }
                }

                // Fallback: return first text shape content
                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTextFrame == MsoTriState.msoTrue &&
                        shape.TextFrame.HasText == MsoTriState.msoTrue)
                    {
                        return shape.TextFrame.TextRange.Text;
                    }
                }

                return $"Slide {slide.SlideIndex}";
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Error getting slide title for slide {slide.SlideIndex}", ex);
                return $"Slide {slide.SlideIndex}";
            }
        }

        public PowerPoint.Slide GetSlideByIndex(int slideIndex)
        {
            try
            {
                var presentation = ActivePresentation;
                if (presentation?.Slides?.Count >= slideIndex && slideIndex > 0)
                {
                    var slide = presentation.Slides[slideIndex];
                    _loggingService.LogInformation($"Successfully retrieved slide at index {slideIndex}");
                    return slide;
                }

                _loggingService.LogWarning($"Slide at index {slideIndex} not found. Total slides: {presentation?.Slides?.Count ?? 0}");
                return null;
            }
            catch (Exception ex)
            {
                _loggingService.LogError($"Error getting slide by index {slideIndex}", ex);
                return null;
            }
        }

        public PowerPoint.Slide GetSlideById(int slideId)
        {
            try
            {
                var presentation = ActivePresentation;
                if (presentation?.Slides != null)
                {
                    foreach (PowerPoint.Slide slide in presentation.Slides)
                    {
                        if (slide.SlideID == slideId)
                        {
                            _loggingService.LogInformation($"Successfully retrieved slide with ID {slideId} at index {slide.SlideIndex}");
                            return slide;
                        }
                    }
                }

                _loggingService.LogWarning($"Slide with ID {slideId} not found");
                return null;
            }
            catch (Exception ex)
            {
                _loggingService.LogError($"Error getting slide by ID {slideId}", ex);
                return null;
            }
        }

        public void Dispose()
        {
            _loggingService.LogInformation("PowerPointInteropService disposing");
            _powerPointApp = null;
        }
    }
}
