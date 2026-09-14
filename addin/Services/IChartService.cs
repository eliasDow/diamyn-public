using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Interface for chart data manipulation operations
    /// </summary>
    public interface IChartService
    {
        /// <summary>
        /// Updates an existing chart with new worksheet data and series configuration.
        /// Always performs a full data replacement.
        /// </summary>
        /// <param name="shapeId">The shape ID of the chart to update</param>
        /// <param name="worksheetData">2D array containing the complete new data with headers</param>
        /// <param name="seriesConfig">Series configuration specifying which data to chart</param>
        /// <param name="slideId">Optional slide ID to find the chart on (preferred)</param>
        /// <param name="slideIndex">Optional 1-based slide index to find the chart on (fallback)</param>
        /// <returns>Result object indicating success/failure and updated chart information</returns>
        object UpdateChartData(int shapeId, JToken worksheetData, JToken seriesConfig, int? slideId = null, int? slideIndex = null);

        /// <summary>
        /// Captures the current state of a chart's data before an update.
        /// Used for revert functionality.
        /// </summary>
        /// <param name="shapeId">The shape ID of the chart</param>
        /// <param name="slideId">Optional slide ID to find the chart on (preferred)</param>
        /// <param name="slideIndex">Optional 1-based slide index to find the chart on (fallback)</param>
        /// <returns>Captured chart state including worksheet data, or error object</returns>
        object CaptureChartState(int shapeId, int? slideId = null, int? slideIndex = null);

        /// <summary>
        /// Restores a chart to a previously captured state.
        /// </summary>
        /// <param name="shapeId">The shape ID of the chart</param>
        /// <param name="capturedState">The previously captured chart state</param>
        /// <param name="slideId">Optional slide ID to find the chart on (preferred)</param>
        /// <param name="slideIndex">Optional 1-based slide index to find the chart on (fallback)</param>
        /// <returns>Result object indicating success/failure</returns>
        object RestoreChartState(int shapeId, object capturedState, int? slideId = null, int? slideIndex = null);

        /// <summary>
        /// Captures chart state and updates data in a single Excel session.
        /// This prevents Excel from appearing twice (once for capture, once for update).
        /// </summary>
        /// <param name="shapeId">The shape ID of the chart to update</param>
        /// <param name="worksheetData">2D array containing the complete new data with headers</param>
        /// <param name="seriesConfig">Series configuration specifying which data to chart</param>
        /// <param name="slideId">Optional slide ID to find the chart on (preferred)</param>
        /// <param name="slideIndex">Optional 1-based slide index to find the chart on (fallback)</param>
        /// <returns>Result object with update result and captured state for revert</returns>
        object CaptureAndUpdateChartData(int shapeId, JToken worksheetData, JToken seriesConfig, int? slideId = null, int? slideIndex = null);
    }
}
