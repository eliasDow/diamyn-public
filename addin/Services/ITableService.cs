using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Table detection and manipulation operations
    /// </summary>
    public interface ITableService
    {
        /// <summary>
        /// Detects tables on the current slide
        /// </summary>
        /// <returns>List of detected tables</returns>
        List<object> DetectTablesOnCurrentSlide();

        /// <summary>
        /// Gets detailed table information from the current slide
        /// </summary>
        /// <returns>List of table details</returns>
        List<object> GetTablesOnCurrentSlide();

        /// <summary>
        /// Updates an existing table with new data
        /// </summary>
        /// <param name="tableData">New table data</param>
        /// <param name="updateConfig">Update configuration</param>
        /// <returns>Update result</returns>
        object UpdateExistingTable(JToken tableData, JToken updateConfig);

        /// <summary>
        /// Gets available table styles
        /// </summary>
        /// <returns>List of available styles</returns>
        List<string> GetAvailableTableStyles();

        /// <summary>
        /// Applies a table style to a table
        /// </summary>
        /// <param name="table">PowerPoint table</param>
        /// <param name="styleName">Style name to apply</param>
        /// <returns>Style application result</returns>
        object ApplyTableStyle(dynamic table, string styleName);

        /// <summary>
        /// Extracts table data with formatting
        /// </summary>
        /// <param name="table">PowerPoint table</param>
        /// <returns>Table data with formatting</returns>
        object ExtractTableDataWithFormatting(dynamic table);

        /// <summary>
        /// Extracts basic table data
        /// </summary>
        /// <param name="table">PowerPoint table</param>
        /// <returns>Basic table data</returns>
        List<List<object>> ExtractTableData(dynamic table);
    }
}
