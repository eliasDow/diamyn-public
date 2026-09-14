using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Text and shape formatting operations
    /// </summary>
    public interface IFormattingService
    {
        /// <summary>
        /// Preserves table formatting
        /// </summary>
        /// <param name="table">PowerPoint table</param>
        /// <returns>Preserved formatting information</returns>
        object PreserveTableFormatting(dynamic table);

        /// <summary>
        /// Applies formatting preservation to a table
        /// </summary>
        /// <param name="table">PowerPoint table</param>
        /// <param name="originalFormatting">Original formatting to preserve</param>
        void ApplyFormattingPreservation(dynamic table, object originalFormatting);

        /// <summary>
        /// Applies text formatting preservation
        /// </summary>
        /// <param name="textRange">PowerPoint text range</param>
        /// <param name="originalFormatting">Original formatting</param>
        /// <param name="newText">New text content</param>
        void ApplyTextFormattingPreservation(dynamic textRange, object originalFormatting, string newText);

        /// <summary>
        /// Applies formatting to a text range
        /// </summary>
        /// <param name="textRange">PowerPoint text range</param>
        /// <param name="formatContext">Formatting context</param>
        /// <param name="newText">New text content</param>
        void ApplyFormattingToTextRange(dynamic textRange, object formatContext, string newText);

        /// <summary>
        /// Gets color information from a color format
        /// </summary>
        /// <param name="color">PowerPoint color format</param>
        /// <returns>Color information</returns>
        object GetColorInfo(dynamic color);

        /// <summary>
        /// Gets shape fill color
        /// </summary>
        /// <param name="shape">PowerPoint shape</param>
        /// <returns>Fill color information</returns>
        object GetShapeFillColor(dynamic shape);

        /// <summary>
        /// Gets shape line color
        /// </summary>
        /// <param name="shape">PowerPoint shape</param>
        /// <returns>Line color information</returns>
        object GetShapeLineColor(dynamic shape);

        /// <summary>
        /// Gets text formatting information
        /// </summary>
        /// <param name="textRange">PowerPoint text range</param>
        /// <returns>Text formatting details</returns>
        object GetTextFormatting(dynamic textRange);

        /// <summary>
        /// Gets detailed text formatting information
        /// </summary>
        /// <param name="textRange">PowerPoint text range</param>
        /// <returns>Detailed text formatting information</returns>
        object GetDetailedTextFormatting(dynamic textRange);
    }
}
