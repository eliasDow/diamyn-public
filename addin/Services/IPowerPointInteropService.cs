using System;
using System.Collections.Generic;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Core PowerPoint COM interop operations
    /// </summary>
    public interface IPowerPointInteropService : IDisposable
    {
        /// <summary>
        /// Gets the active PowerPoint application instance
        /// </summary>
        PowerPoint.Application Application { get; }

        /// <summary>
        /// Gets the active presentation
        /// </summary>
        PowerPoint.Presentation ActivePresentation { get; }

        /// <summary>
        /// Gets the active window
        /// </summary>
        PowerPoint.DocumentWindow ActiveWindow { get; }

        /// <summary>
        /// Gets the current slide
        /// </summary>
        PowerPoint.Slide CurrentSlide { get; }

        /// <summary>
        /// Gets the current selection
        /// </summary>
        PowerPoint.Selection CurrentSelection { get; }

        /// <summary>
        /// Tests the connection to PowerPoint
        /// </summary>
        /// <returns>Connection test result</returns>
        object TestConnection();

        /// <summary>
        /// Gets presentation information, including a SHA256 file hash if the file is saved.
        /// </summary>
        /// <returns>Presentation details including file hash</returns>
        object GetPresentationInfo();

        /// <summary>
        /// Gets a specific slide by its index (1-based)
        /// </summary>
        /// <param name="slideIndex">The 1-based index of the slide</param>
        /// <returns>The PowerPoint slide or null if not found</returns>
        PowerPoint.Slide GetSlideByIndex(int slideIndex);

        /// <summary>
        /// Gets a specific slide by its ID
        /// </summary>
        /// <param name="slideId">The unique ID of the slide</param>
        /// <returns>The PowerPoint slide or null if not found</returns>
        PowerPoint.Slide GetSlideById(int slideId);
    }
}
