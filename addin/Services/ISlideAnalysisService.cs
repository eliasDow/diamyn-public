using System.Collections.Generic;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Slide content analysis and text extraction operations
    /// </summary>
    public interface ISlideAnalysisService
    {
        /// <summary>
        /// Gets text content from the current slide
        /// </summary>
        /// <returns>List of text elements with metadata</returns>
        List<object> GetCurrentSlideText();

        /// <summary>
        /// Gets text content from a specific slide
        /// </summary>
        /// <param name="slideIndex">1-based slide index</param>
        /// <returns>List of text elements with metadata</returns>
        List<object> GetSlideText(int slideIndex);

        /// <summary>
        /// Gets formatting information from the current slide
        /// </summary>
        /// <returns>List of formatting elements</returns>
        List<object> GetCurrentSlideFormatting();

        /// <summary>
        /// Gets detailed text formatting for a specific text range
        /// </summary>
        /// <param name="textRange">PowerPoint text range</param>
        /// <returns>Detailed formatting information</returns>
        object GetDetailedTextFormatting(dynamic textRange);

        /// <summary>
        /// Gets the title of a slide
        /// </summary>
        /// <param name="slide">PowerPoint slide</param>
        /// <returns>Slide title</returns>
        string GetSlideTitle(dynamic slide);

        /// <summary>
        /// Gets the currently selected content (text, table, chart, etc.) with detailed formatting and slide metadata.
        /// </summary>
        /// <returns>Selected content object</returns>
        object GetSelectedContent();

        /// <summary>
        /// Gets all visible shapes for one or more slides, with detailed content and formatting.
        /// </summary>
        /// <param name="slideIndices">Optional list of slide indices to get</param>
        /// <param name="slideIds">Optional list of slide IDs to get</param>
        /// <returns>Array of slide objects</returns>
        object GetSelectedSlides(List<int> slideIndices = null, List<int> slideIds = null);

        /// <summary>
        /// Gets all table content from the current slide for indexing
        /// </summary>
        /// <returns>List of table elements with headers, data, and shape metadata</returns>
        List<object> GetCurrentSlideTables();

        /// <summary>
        /// Gets all table content from a specific slide for indexing
        /// </summary>
        /// <param name="slideIndex">1-based slide index</param>
        /// <returns>List of table elements with headers, data, and shape metadata</returns>
        List<object> GetSlideTables(int slideIndex);

        /// <summary>
        /// Gets all chart content from the current slide for indexing
        /// </summary>
        /// <returns>List of chart elements with type, series, and shape metadata</returns>
        List<object> GetCurrentSlideCharts();

        /// <summary>
        /// Gets all chart content from a specific slide for indexing
        /// </summary>
        /// <param name="slideIndex">1-based slide index</param>
        /// <returns>List of chart elements with type, series, and shape metadata</returns>
        List<object> GetSlideCharts(int slideIndex);
    }
}
