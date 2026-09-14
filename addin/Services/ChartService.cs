using System;
using System.Collections.Generic;
using System.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Excel = Microsoft.Office.Interop.Excel;
using Microsoft.Office.Core;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Strongly-typed result class for chart operations to avoid reflection-based success checking.
    /// </summary>
    public class ChartOperationResult
    {
        public bool Success { get; set; }
        public string Message { get; set; }

        public static ChartOperationResult Succeeded(string message = "Operation completed successfully")
        {
            return new ChartOperationResult { Success = true, Message = message };
        }

        public static ChartOperationResult Failed(string message)
        {
            return new ChartOperationResult { Success = false, Message = message };
        }
    }

    /// <summary>
    /// Implementation of chart data manipulation operations
    /// </summary>
    public class ChartService : IChartService
    {
        private readonly IPowerPointInteropService _powerPointService;
        private readonly ILoggingService _loggingService;

        // Maximum number of rows/columns to prevent memory issues
        private const int MaxWorksheetRows = 10000;
        private const int MaxWorksheetColumns = 256;

        /// <summary>
        /// Sanitizes exception messages to prevent leaking internal details to the UI.
        /// Logs the full exception internally while returning a safe user-facing message.
        /// </summary>
        private string SanitizeErrorMessage(string operation, Exception ex)
        {
            // Log the full exception details internally
            _loggingService.LogError($"Error in {operation}", ex);

            // Check for common known error types and return user-friendly messages
            if (ex is System.Runtime.InteropServices.COMException)
            {
                return $"Error in {operation}: PowerPoint or Excel operation failed. Please ensure the chart is accessible.";
            }
            if (ex is ArgumentException || ex is ArgumentNullException)
            {
                return $"Error in {operation}: Invalid input parameters provided.";
            }
            if (ex is InvalidOperationException)
            {
                return $"Error in {operation}: Operation not allowed in current state.";
            }
            if (ex is UnauthorizedAccessException)
            {
                return $"Error in {operation}: Access denied.";
            }

            // For other exceptions, return a generic message without internal details
            return $"Error in {operation}: An unexpected error occurred. Please try again.";
        }

        /// <summary>
        /// Attempts to hide the Excel application window with retry logic for COM stability.
        /// </summary>
        private void TryHideExcelWindow(Excel.Application excelApp, int maxRetries = 3)
        {
            for (int attempt = 1; attempt <= maxRetries; attempt++)
            {
                try
                {
                    excelApp.Visible = false;
                    excelApp.ScreenUpdating = false;
                    _loggingService.LogInformation("Excel window hidden successfully");
                    return;
                }
                catch (System.Runtime.InteropServices.COMException ex) when (attempt < maxRetries)
                {
                    _loggingService.LogWarning($"Attempt {attempt} to hide Excel window failed: {ex.Message}. Retrying...");
                    System.Threading.Thread.Sleep(100 * attempt); // Exponential backoff
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not hide Excel window after {attempt} attempts: {ex.Message}");
                    return;
                }
            }
        }

        /// <summary>
        /// Attempts to restore Excel screen updating with retry logic for COM stability.
        /// </summary>
        private void TryRestoreExcelScreenUpdating(Excel.Application excelApp)
        {
            try
            {
                excelApp.ScreenUpdating = true;
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Could not restore Excel screen updating: {ex.Message}");
            }
        }

        public ChartService(
            IPowerPointInteropService powerPointService,
            ILoggingService loggingService)
        {
            _powerPointService = powerPointService ?? throw new ArgumentNullException(nameof(powerPointService));
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
        }

        /// <summary>
        /// Validates and parses worksheet data from JToken input.
        /// </summary>
        private (List<List<object>> data, string error) ValidateAndParseWorksheetData(JToken worksheetData)
        {
            if (worksheetData == null)
            {
                return (null, "worksheetData is required");
            }

            if (worksheetData.Type != JTokenType.Array)
            {
                return (null, "worksheetData must be an array");
            }

            List<List<object>> newData;
            try
            {
                newData = worksheetData.ToObject<List<List<object>>>();
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Failed to parse worksheetData: {ex.Message}");
                return (null, "Invalid worksheetData format: must be a 2D array");
            }

            if (newData == null || newData.Count < 2)
            {
                return (null, "Invalid worksheet data: must have headers and at least one data row");
            }

            if (newData.Count > MaxWorksheetRows)
            {
                return (null, $"Worksheet data exceeds maximum rows ({MaxWorksheetRows})");
            }

            if (newData[0].Count > MaxWorksheetColumns)
            {
                return (null, $"Worksheet data exceeds maximum columns ({MaxWorksheetColumns})");
            }

            return (newData, null);
        }

        /// <summary>
        /// Validates and parses series configuration from JToken input.
        /// </summary>
        private (List<SeriesInfo> series, string error) ValidateAndParseSeriesConfig(JToken seriesConfig)
        {
            if (seriesConfig == null)
            {
                return (null, "seriesConfig is required");
            }

            if (seriesConfig.Type != JTokenType.Array)
            {
                return (null, "seriesConfig must be an array");
            }

            List<SeriesInfo> seriesArray;
            try
            {
                seriesArray = seriesConfig.ToObject<List<SeriesInfo>>();
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Failed to parse seriesConfig: {ex.Message}");
                return (null, "Invalid seriesConfig format");
            }

            if (seriesArray == null || seriesArray.Count == 0)
            {
                return (null, "Invalid series configuration: must specify at least one series");
            }

            // Validate each series has required properties
            foreach (var series in seriesArray)
            {
                if (string.IsNullOrWhiteSpace(series.name))
                {
                    return (null, "Each series must have a name");
                }
            }

            return (seriesArray, null);
        }

        public object UpdateChartData(int shapeId, JToken worksheetData, JToken seriesConfig, int? slideId = null, int? slideIndex = null)
        {
            try
            {
                _loggingService.LogInformation($"UpdateChartData started for shapeId: {shapeId}, slideId: {slideId}, slideIndex: {slideIndex}");

                // Validate and parse worksheet data
                var (newData, worksheetError) = ValidateAndParseWorksheetData(worksheetData);
                if (worksheetError != null)
                {
                    return new { success = false, message = worksheetError };
                }

                // Validate and parse series configuration
                var (seriesArray, seriesError) = ValidateAndParseSeriesConfig(seriesConfig);
                if (seriesError != null)
                {
                    return new { success = false, message = seriesError };
                }

                // Find chart on slide using helper method
                var (slide, chartShape, findError) = FindChartOnSlide(shapeId, slideId, slideIndex);
                if (findError != null)
                {
                    return new { success = false, message = findError };
                }

                var chart = chartShape.Chart;
                _loggingService.LogInformation($"Found chart: {chartShape.Id}, Type: {chart.ChartType}");

                // Update the chart's underlying worksheet (always full replacement)
                var updateResult = UpdateChartWorksheet(chart, newData);

                // Check if the update was successful using strongly-typed result
                if (!updateResult.Success)
                {
                    return new { success = false, message = updateResult.Message };
                }

                // Apply selective formatting to chart data labels (not worksheet cells)
                ApplyDataLabelFormatting(chart, seriesArray);

                return new
                {
                    success = true,
                    message = "Chart data updated successfully",
                    shapeId = chartShape.Id,
                    chartType = chart.ChartType.ToString(),
                    seriesCount = seriesArray.Count,
                    dataRows = newData.Count - 1,
                    updatedSeries = seriesArray.Select(s => s.name).ToList()
                };
            }
            catch (Exception ex)
            {
                return new { success = false, message = SanitizeErrorMessage("updating chart data", ex) };
            }
        }

        public object CaptureChartState(int shapeId, int? slideId = null, int? slideIndex = null)
        {
            PowerPoint.ChartData chartData = null;
            Excel.Workbook workbook = null;
            Excel.Worksheet worksheet = null;
            Excel.Application excelApp = null;
            Excel.Range usedRange = null;

            try
            {
                _loggingService.LogInformation($"CaptureChartState started for shapeId: {shapeId}, slideId: {slideId}, slideIndex: {slideIndex}");

                // Find chart on slide using helper method
                var (slide, chartShape, findError) = FindChartOnSlide(shapeId, slideId, slideIndex);
                if (findError != null)
                {
                    return new { success = false, message = findError };
                }

                var chart = chartShape.Chart;
                _loggingService.LogInformation($"Capturing state for chart: {chartShape.Id}, Type: {chart.ChartType}");

                // Access the chart's underlying Excel workbook
                chartData = chart.ChartData;
                chartData.Activate();
                workbook = chartData.Workbook;
                excelApp = workbook.Application;

                // Hide Excel window with retry logic
                TryHideExcelWindow(excelApp);

                worksheet = workbook.Worksheets[1] as Excel.Worksheet;
                if (worksheet == null)
                {
                    return new { success = false, message = "Could not access chart worksheet" };
                }

                // Read all data from used range
                usedRange = worksheet.UsedRange;
                var rowCount = usedRange.Rows.Count;
                var colCount = usedRange.Columns.Count;

                var capturedData = new List<List<object>>();
                for (int row = 1; row <= rowCount; row++)
                {
                    var rowData = new List<object>();
                    for (int col = 1; col <= colCount; col++)
                    {
                        Excel.Range cell = null;
                        try
                        {
                            cell = worksheet.Cells[row, col] as Excel.Range;
                            rowData.Add(cell.Value);
                        }
                        finally
                        {
                            if (cell != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(cell);
                            }
                        }
                    }
                    capturedData.Add(rowData);
                }

                _loggingService.LogInformation($"Captured chart state: {rowCount} rows, {colCount} columns");

                return new
                {
                    success = true,
                    worksheetData = capturedData,
                    rowCount = rowCount,
                    colCount = colCount,
                    chartType = chart.ChartType.ToString(),
                    capturedAt = DateTime.UtcNow.ToString("o")
                };
            }
            catch (Exception ex)
            {
                return new { success = false, message = SanitizeErrorMessage("capturing chart state", ex) };
            }
            finally
            {
                // Cleanup COM objects - order matters for embedded chart workbooks
                try
                {
                    // Release usedRange COM object first
                    if (usedRange != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(usedRange);
                        usedRange = null;
                    }

                    if (worksheet != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(worksheet);
                        worksheet = null;
                    }

                    // For embedded chart workbooks, DON'T call workbook.Close() - just release references
                    if (excelApp != null)
                    {
                        try
                        {
                            excelApp.Visible = false;
                            excelApp.ScreenUpdating = false;
                        }
                        catch (Exception hideEx)
                        {
                            _loggingService.LogWarning($"Excel hide warning: {hideEx.Message}");
                        }
                    }

                    if (workbook != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(workbook);
                        workbook = null;
                    }

                    if (excelApp != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(excelApp);
                        excelApp = null;
                    }

                    if (chartData != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(chartData);
                        chartData = null;
                    }

                    GC.Collect();
                    GC.WaitForPendingFinalizers();
                    GC.Collect();
                    GC.WaitForPendingFinalizers();

                    _loggingService.LogInformation("Chart workbook references released after capture");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not properly release chart workbook references: {ex.Message}");
                }
            }
        }

        public object RestoreChartState(int shapeId, object capturedState, int? slideId = null, int? slideIndex = null)
        {
            try
            {
                _loggingService.LogInformation($"RestoreChartState started for shapeId: {shapeId}");

                // Extract worksheet data from captured state
                // The captured state could be a dynamic object or a JToken depending on how it was stored
                List<List<object>> worksheetData;

                if (capturedState is JToken jToken)
                {
                    var stateObj = jToken as JObject;
                    if (stateObj == null || stateObj["worksheetData"] == null)
                    {
                        return new { success = false, message = "Invalid captured state: missing worksheetData" };
                    }
                    worksheetData = stateObj["worksheetData"].ToObject<List<List<object>>>();
                }
                else
                {
                    // Try to get worksheetData via reflection for anonymous types
                    var worksheetDataProp = capturedState.GetType().GetProperty("worksheetData");
                    if (worksheetDataProp == null)
                    {
                        return new { success = false, message = "Invalid captured state: missing worksheetData property" };
                    }
                    worksheetData = worksheetDataProp.GetValue(capturedState) as List<List<object>>;
                }

                if (worksheetData == null || worksheetData.Count == 0)
                {
                    return new { success = false, message = "Invalid captured state: worksheetData is empty" };
                }

                _loggingService.LogInformation($"Restoring chart with {worksheetData.Count} rows of data");

                // Find chart on slide using helper method
                var (slide, chartShape, findError) = FindChartOnSlide(shapeId, slideId, slideIndex);
                if (findError != null)
                {
                    return new { success = false, message = findError };
                }

                var chart = chartShape.Chart;

                // Create a minimal series info list (we don't need formatting for restore)
                var seriesInfo = new List<SeriesInfo>();
                if (worksheetData.Count > 0 && worksheetData[0].Count > 1)
                {
                    // Add series for each column after the first (category column)
                    for (int i = 1; i < worksheetData[0].Count; i++)
                    {
                        seriesInfo.Add(new SeriesInfo
                        {
                            name = worksheetData[0][i]?.ToString() ?? $"Series{i}",
                            values = new List<object>(),
                            newFormatting = null
                        });
                    }
                }

                // Use the existing UpdateChartWorksheet method to restore the data
                var result = UpdateChartWorksheet(chart, worksheetData);

                // Check if restore was successful using strongly-typed result
                if (result.Success)
                {
                    _loggingService.LogInformation("Chart state restored successfully");
                    return new
                    {
                        success = true,
                        message = "Chart reverted successfully",
                        shapeId = chartShape.Id,
                        rowsRestored = worksheetData.Count
                    };
                }
                else
                {
                    return new { success = false, message = result.Message };
                }
            }
            catch (Exception ex)
            {
                return new { success = false, message = SanitizeErrorMessage("restoring chart state", ex) };
            }
        }

        public object CaptureAndUpdateChartData(int shapeId, JToken worksheetData, JToken seriesConfig, int? slideId = null, int? slideIndex = null)
        {
            PowerPoint.ChartData chartData = null;
            Excel.Workbook workbook = null;
            Excel.Worksheet worksheet = null;
            Excel.Application excelApp = null;
            Excel.Range usedRange = null;

            try
            {
                _loggingService.LogInformation($"CaptureAndUpdateChartData started for shapeId: {shapeId}, slideId: {slideId}, slideIndex: {slideIndex}");

                // Validate and parse worksheet data using helper method
                var (newData, worksheetError) = ValidateAndParseWorksheetData(worksheetData);
                if (worksheetError != null)
                {
                    return new { success = false, message = worksheetError };
                }

                // Validate and parse series configuration using helper method
                var (seriesArray, seriesError) = ValidateAndParseSeriesConfig(seriesConfig);
                if (seriesError != null)
                {
                    return new { success = false, message = seriesError };
                }

                // Find chart on slide using helper method
                var (slide, chartShape, findError) = FindChartOnSlide(shapeId, slideId, slideIndex);
                if (findError != null)
                {
                    return new { success = false, message = findError };
                }

                var chart = chartShape.Chart;
                _loggingService.LogInformation($"Found chart: {chartShape.Id}, Type: {chart.ChartType}");

                // Open Excel workbook once for both capture and update
                chartData = chart.ChartData;
                chartData.Activate();
                workbook = chartData.Workbook;
                excelApp = workbook.Application;

                // Hide Excel window with retry logic
                TryHideExcelWindow(excelApp);

                worksheet = workbook.Worksheets[1] as Excel.Worksheet;
                if (worksheet == null)
                {
                    return new { success = false, message = "Could not access chart worksheet" };
                }

                // STEP 1: Capture current state (before update)
                usedRange = worksheet.UsedRange;
                var rowCount = usedRange.Rows.Count;
                var colCount = usedRange.Columns.Count;

                var capturedData = new List<List<object>>();
                for (int row = 1; row <= rowCount; row++)
                {
                    var rowData = new List<object>();
                    for (int col = 1; col <= colCount; col++)
                    {
                        Excel.Range cell = null;
                        try
                        {
                            cell = worksheet.Cells[row, col] as Excel.Range;
                            rowData.Add(cell.Value);
                        }
                        finally
                        {
                            if (cell != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(cell);
                            }
                        }
                    }
                    capturedData.Add(rowData);
                }

                _loggingService.LogInformation($"Captured chart state: {rowCount} rows, {colCount} columns");

                // Release usedRange from capture phase before update phase
                if (usedRange != null)
                {
                    System.Runtime.InteropServices.Marshal.ReleaseComObject(usedRange);
                    usedRange = null;
                }

                // STEP 2: Update worksheet data (in same session)
                for (int row = 0; row < newData.Count; row++)
                {
                    for (int col = 0; col < newData[row].Count; col++)
                    {
                        Excel.Range cell = null;
                        try
                        {
                            cell = worksheet.Cells[row + 1, col + 1] as Excel.Range;
                            cell.Value = newData[row][col];
                        }
                        finally
                        {
                            if (cell != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(cell);
                            }
                        }
                    }
                }

                // Clear extra rows/columns that are no longer needed
                usedRange = worksheet.UsedRange;
                if (usedRange != null && usedRange.Rows.Count > newData.Count)
                {
                    _loggingService.LogInformation($"Clearing extra rows. Old had {usedRange.Rows.Count} rows, new has {newData.Count} rows");
                    for (int row = newData.Count + 1; row <= usedRange.Rows.Count; row++)
                    {
                        Excel.Range rowRange = null;
                        try
                        {
                            rowRange = worksheet.Rows[row] as Excel.Range;
                            rowRange.Clear();
                        }
                        finally
                        {
                            if (rowRange != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(rowRange);
                            }
                        }
                    }
                }

                if (usedRange != null && usedRange.Columns.Count > newData[0].Count)
                {
                    _loggingService.LogInformation($"Clearing extra columns. Old had {usedRange.Columns.Count} cols, new has {newData[0].Count} cols");
                    for (int col = newData[0].Count + 1; col <= usedRange.Columns.Count; col++)
                    {
                        Excel.Range columnRange = null;
                        try
                        {
                            columnRange = worksheet.Columns[col] as Excel.Range;
                            columnRange.Clear();
                        }
                        finally
                        {
                            if (columnRange != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(columnRange);
                            }
                        }
                    }
                }

                // Force workbook calculation
                excelApp.Calculate();

                // Set the chart's data source range explicitly
                try
                {
                    int numRows = newData.Count;
                    int numCols = newData[0].Count;
                    string endCol = GetColumnLetter(numCols);
                    // Get actual worksheet name instead of assuming "Sheet1"
                    string worksheetName = worksheet.Name ?? "Sheet1";
                    string rangeAddress = $"{worksheetName}!$A$1:${endCol}${numRows}";

                    chart.SetSourceData(rangeAddress);
                    _loggingService.LogInformation($"Set chart source data range to {rangeAddress}");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not set chart source data range: {ex.Message}");
                }

                // Refresh chart
                try
                {
                    chart.Refresh();
                    _loggingService.LogInformation("Chart refreshed successfully");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Chart refresh warning: {ex.Message}");
                }

                // Apply selective formatting to chart data labels
                ApplyDataLabelFormatting(chart, seriesArray);

                // Deactivate the chart to ensure Excel doesn't pop up later
                try
                {
                    // Force PowerPoint to take focus back from the embedded object
                    chartShape.Select();
                    _loggingService.LogInformation("Chart shape selected to deactivate embedded Excel");
                }
                catch (Exception selectEx)
                {
                    _loggingService.LogWarning($"Could not select chart shape: {selectEx.Message}");
                }

                _loggingService.LogInformation("Chart data updated successfully in single session");

                return new
                {
                    success = true,
                    message = "Chart data updated successfully",
                    shapeId = chartShape.Id,
                    chartType = chart.ChartType.ToString(),
                    seriesCount = seriesArray.Count,
                    dataRows = newData.Count - 1,
                    updatedSeries = seriesArray.Select(s => s.name).ToList(),
                    // Include captured state for revert functionality
                    capturedState = new
                    {
                        success = true,
                        worksheetData = capturedData,
                        rowCount = rowCount,
                        colCount = colCount,
                        chartType = chart.ChartType.ToString(),
                        capturedAt = DateTime.UtcNow.ToString("o")
                    }
                };
            }
            catch (Exception ex)
            {
                return new { success = false, message = SanitizeErrorMessage("updating chart data", ex) };
            }
            finally
            {
                // Cleanup COM objects - order matters for embedded chart workbooks
                try
                {
                    // Release usedRange COM object first
                    if (usedRange != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(usedRange);
                        usedRange = null;
                    }

                    if (worksheet != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(worksheet);
                        worksheet = null;
                    }

                    // For embedded chart workbooks, DON'T call workbook.Close() - just release references
                    // Calling Close() on an embedded workbook can cause issues with PowerPoint's OLE handling
                    if (excelApp != null)
                    {
                        try
                        {
                            // Hide Excel and disable screen updating
                            excelApp.Visible = false;
                            excelApp.ScreenUpdating = false;
                        }
                        catch (Exception hideEx)
                        {
                            _loggingService.LogWarning($"Excel hide warning: {hideEx.Message}");
                        }
                    }

                    // Release workbook reference without closing (it's embedded in PowerPoint)
                    if (workbook != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(workbook);
                        workbook = null;
                    }

                    if (excelApp != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(excelApp);
                        excelApp = null;
                    }

                    // Release chart data COM object
                    if (chartData != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(chartData);
                        chartData = null;
                    }

                    // Double GC collection to ensure all COM objects are released
                    GC.Collect();
                    GC.WaitForPendingFinalizers();
                    GC.Collect();
                    GC.WaitForPendingFinalizers();

                    _loggingService.LogInformation("Chart workbook references released");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not properly release chart workbook references: {ex.Message}");
                }
            }
        }

        private PowerPoint.Slide FindSlide(int? slideId, int? slideIndex)
        {
            try
            {
                var presentation = _powerPointService.ActivePresentation;
                if (presentation == null)
                {
                    _loggingService.LogWarning("No active presentation");
                    return null;
                }

                // Try to find by slideId first (more reliable)
                if (slideId.HasValue)
                {
                    foreach (PowerPoint.Slide s in presentation.Slides)
                    {
                        if (s.SlideID == slideId.Value)
                        {
                            return s;
                        }
                    }
                    _loggingService.LogWarning($"Slide with ID {slideId} not found");
                }

                // Fall back to slideIndex (1-based)
                if (slideIndex.HasValue && slideIndex.Value > 0 && slideIndex.Value <= presentation.Slides.Count)
                {
                    return presentation.Slides[slideIndex.Value];
                }

                return null;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error finding slide", ex);
                return null;
            }
        }

        private PowerPoint.Shape FindChartShape(PowerPoint.Slide slide, int shapeId)
        {
            try
            {
                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.Id == shapeId && shape.Type == MsoShapeType.msoChart)
                    {
                        return shape;
                    }
                }
                return null;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error finding chart shape", ex);
                return null;
            }
        }

        /// <summary>
        /// Helper method to find a chart on a specific slide. Combines slide and chart finding logic.
        /// </summary>
        /// <param name="shapeId">The shape ID of the chart</param>
        /// <param name="slideId">Optional slide ID</param>
        /// <param name="slideIndex">Optional slide index (1-based)</param>
        /// <returns>A tuple containing the slide and chart shape, or an error message if not found</returns>
        private (PowerPoint.Slide slide, PowerPoint.Shape chartShape, string error) FindChartOnSlide(int shapeId, int? slideId = null, int? slideIndex = null)
        {
            try
            {
                // Find the correct slide
                PowerPoint.Slide slide = null;

                if (slideId.HasValue || slideIndex.HasValue)
                {
                    slide = FindSlide(slideId, slideIndex);
                    if (slide == null)
                    {
                        _loggingService.LogWarning($"Could not find slide with ID {slideId} or index {slideIndex}, falling back to current slide");
                        slide = _powerPointService.CurrentSlide;
                    }
                    else
                    {
                        _loggingService.LogInformation($"Found target slide: index {slide.SlideIndex}, ID {slide.SlideID}");
                    }
                }
                else
                {
                    _loggingService.LogWarning("No slideId or slideIndex provided, using current slide");
                    slide = _powerPointService.CurrentSlide;
                }

                if (slide == null)
                {
                    return (null, null, "No slide available");
                }

                // Find the chart shape on the slide
                var chartShape = FindChartShape(slide, shapeId);

                if (chartShape == null)
                {
                    return (slide, null, $"No chart found with shape ID {shapeId} on slide {slide.SlideIndex}");
                }

                return (slide, chartShape, null);
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error finding chart on slide", ex);
                return (null, null, $"Error finding chart: {ex.Message}");
            }
        }

        private ChartOperationResult UpdateChartWorksheet(PowerPoint.Chart chart, List<List<object>> newData)
        {
            PowerPoint.ChartData chartData = null;
            Excel.Workbook workbook = null;
            Excel.Worksheet worksheet = null;
            Excel.Application excelApp = null;
            Excel.Range usedRange = null;

            try
            {
                _loggingService.LogInformation("Updating chart worksheet with new data (full replacement)");

                // Access the chart's underlying Excel workbook
                chartData = chart.ChartData;
                chartData.Activate(); // Ensure the workbook is activated
                workbook = chartData.Workbook;
                excelApp = workbook.Application;

                // Hide Excel window with retry logic
                TryHideExcelWindow(excelApp);

                worksheet = workbook.Worksheets[1] as Excel.Worksheet;

                if (worksheet == null)
                {
                    return ChartOperationResult.Failed("Could not access chart worksheet");
                }

                // Update worksheet data without clearing ranges - this preserves chart data links
                for (int row = 0; row < newData.Count; row++)
                {
                    for (int col = 0; col < newData[row].Count; col++)
                    {
                        Excel.Range cell = null;
                        try
                        {
                            cell = worksheet.Cells[row + 1, col + 1] as Excel.Range;
                            cell.Value = newData[row][col];
                        }
                        finally
                        {
                            if (cell != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(cell);
                            }
                        }
                    }
                }

                // Clear extra rows/columns that are no longer needed
                usedRange = worksheet.UsedRange;
                if (usedRange != null && usedRange.Rows.Count > newData.Count)
                {
                    _loggingService.LogInformation($"Clearing extra rows. Old had {usedRange.Rows.Count} rows, new has {newData.Count} rows");
                    for (int row = newData.Count + 1; row <= usedRange.Rows.Count; row++)
                    {
                        Excel.Range rowRange = null;
                        try
                        {
                            rowRange = worksheet.Rows[row] as Excel.Range;
                            rowRange.Clear();
                        }
                        finally
                        {
                            if (rowRange != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(rowRange);
                            }
                        }
                    }
                }

                if (usedRange != null && usedRange.Columns.Count > newData[0].Count)
                {
                    _loggingService.LogInformation($"Clearing extra columns. Old had {usedRange.Columns.Count} cols, new has {newData[0].Count} cols");
                    for (int col = newData[0].Count + 1; col <= usedRange.Columns.Count; col++)
                    {
                        Excel.Range columnRange = null;
                        try
                        {
                            columnRange = worksheet.Columns[col] as Excel.Range;
                            columnRange.Clear();
                        }
                        finally
                        {
                            if (columnRange != null)
                            {
                                System.Runtime.InteropServices.Marshal.ReleaseComObject(columnRange);
                            }
                        }
                    }
                }

                // Force workbook calculation to ensure data is updated
                excelApp.Calculate();

                // Set the chart's data source range explicitly
                try
                {
                    int numRows = newData.Count;
                    int numCols = newData[0].Count;
                    string endCol = GetColumnLetter(numCols);
                    // Get actual worksheet name instead of assuming "Sheet1"
                    string worksheetName = worksheet.Name ?? "Sheet1";
                    string rangeAddress = $"{worksheetName}!$A$1:${endCol}${numRows}";

                    chart.SetSourceData(rangeAddress);
                    _loggingService.LogInformation($"Set chart source data range to {rangeAddress}");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not set chart source data range: {ex.Message}");
                }

                _loggingService.LogInformation("Chart data updated successfully");

                // Force chart refresh to reflect worksheet changes
                try
                {
                    // First refresh the chart data
                    chart.Refresh();
                    _loggingService.LogInformation("Chart refreshed successfully");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Chart refresh warning: {ex.Message}");
                }

                return ChartOperationResult.Succeeded("Chart worksheet updated successfully");
            }
            catch (Exception ex)
            {
                return ChartOperationResult.Failed(SanitizeErrorMessage("updating chart worksheet", ex));
            }
            finally
            {
                // Cleanup COM objects - order matters for embedded chart workbooks
                try
                {
                    // Release usedRange COM object first
                    if (usedRange != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(usedRange);
                        usedRange = null;
                    }

                    if (worksheet != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(worksheet);
                        worksheet = null;
                    }

                    // For embedded chart workbooks, DON'T call workbook.Close() - just release references
                    if (excelApp != null)
                    {
                        try
                        {
                            excelApp.Visible = false;
                            excelApp.ScreenUpdating = false;
                        }
                        catch (Exception hideEx)
                        {
                            _loggingService.LogWarning($"Excel hide warning: {hideEx.Message}");
                        }
                    }

                    if (workbook != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(workbook);
                        workbook = null;
                    }

                    if (excelApp != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(excelApp);
                        excelApp = null;
                    }

                    if (chartData != null)
                    {
                        System.Runtime.InteropServices.Marshal.ReleaseComObject(chartData);
                        chartData = null;
                    }

                    GC.Collect();
                    GC.WaitForPendingFinalizers();
                    GC.Collect();
                    GC.WaitForPendingFinalizers();

                    _loggingService.LogInformation("Chart workbook references released");
                }
                catch (Exception ex)
                {
                    _loggingService.LogWarning($"Could not properly release chart workbook references: {ex.Message}");
                }
            }
        }

        private class SeriesInfo
        {
            public string name { get; set; }
            public List<object> values { get; set; }
            public List<NewFormattingRule> newFormatting { get; set; }
        }

        private class NewFormattingRule
        {
            public int valuesIndex { get; set; }
            public string formatting { get; set; }
        }

        private enum DataOrientation
        {
            RowBased,    // Series names in first column of each row
            ColumnBased  // Series names in header row
        }

        private void ApplyDataLabelFormatting(PowerPoint.Chart chart, List<SeriesInfo> seriesArray)
        {
            try
            {
                _loggingService.LogInformation("Applying selective formatting to chart data labels");

                foreach (var seriesInfo in seriesArray)
                {
                    if (seriesInfo.newFormatting != null && seriesInfo.newFormatting.Count > 0)
                    {
                        _loggingService.LogInformation($"Applying {seriesInfo.newFormatting.Count} formatting rules to series: {seriesInfo.name}");

                        // Find the PowerPoint series by name
                        var seriesCollection = chart.SeriesCollection();
                        for (int i = 1; i <= seriesCollection.Count; i++)
                        {
                            try
                            {
                                var series = seriesCollection.Item(i);
                                if (series.Name.Equals(seriesInfo.name, StringComparison.OrdinalIgnoreCase))
                                {
                                    _loggingService.LogInformation($"Found PowerPoint series: {series.Name}");

                                    // Ensure the series has data labels
                                    if (!series.HasDataLabels)
                                    {
                                        series.HasDataLabels = true;
                                        _loggingService.LogInformation($"Enabled data labels for series: {series.Name}");
                                    }

                                    // Apply formatting to specific data points
                                    foreach (var formatRule in seriesInfo.newFormatting)
                                    {
                                        try
                                        {
                                            // valuesIndex is 1-based as per API
                                            var pointIndex = formatRule.valuesIndex;

                                            // Bounds checking: ensure pointIndex is within valid range
                                            var pointCount = series.Points().Count;
                                            if (pointIndex < 1 || pointIndex > pointCount)
                                            {
                                                _loggingService.LogWarning($"Skipping format rule: pointIndex {pointIndex} is out of bounds (series has {pointCount} points)");
                                                continue;
                                            }

                                            var dataLabel = series.DataLabels(pointIndex);

                                            // Unlink from source so custom formatting sticks
                                            dataLabel.AutoText = false;

                                            // Apply the custom number format
                                            dataLabel.NumberFormat = formatRule.formatting;

                                            _loggingService.LogInformation($"Applied format '{formatRule.formatting}' to data label at point {pointIndex} for series '{series.Name}'");
                                        }
                                        catch (Exception ex)
                                        {
                                            _loggingService.LogError($"Error formatting data label at point {formatRule.valuesIndex} for series {seriesInfo.name}: {ex.Message}");
                                        }
                                    }
                                    break; // Found the series, no need to continue
                                }
                            }
                            catch (Exception ex)
                            {
                                _loggingService.LogWarning($"Could not access series {i}: {ex.Message}");
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in ApplyDataLabelFormatting", ex);
            }
        }


        private int FindColumnByName(List<List<object>> data, string columnName)
        {
            if (data.Count == 0) return -1;

            var headers = data[0];
            for (int i = 0; i < headers.Count; i++)
            {
                var headerValue = headers[i]?.ToString();
                if (headerValue?.Equals(columnName, StringComparison.OrdinalIgnoreCase) == true)
                {
                    return i + 1; // Excel columns are 1-based
                }
            }

            return -1;
        }

        private string GetColumnLetter(int columnNumber)
        {
            string columnName = "";
            while (columnNumber > 0)
            {
                int modulo = (columnNumber - 1) % 26;
                columnName = Convert.ToChar(65 + modulo) + columnName;
                columnNumber = (columnNumber - modulo) / 26;
            }
            return columnName;
        }
    }
}
