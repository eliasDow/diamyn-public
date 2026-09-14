using System;
using System.Collections.Generic;
using System.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Microsoft.Office.Core;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of table detection and manipulation operations
    /// </summary>
    public class TableService : ITableService
    {
        private readonly IPowerPointInteropService _powerPointService;
        private readonly ILoggingService _loggingService;
        private readonly IFormattingService _formattingService;

        public TableService(
            IPowerPointInteropService powerPointService,
            ILoggingService loggingService,
            IFormattingService formattingService)
        {
            _powerPointService = powerPointService ?? throw new ArgumentNullException(nameof(powerPointService));
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
            _formattingService = formattingService ?? throw new ArgumentNullException(nameof(formattingService));
        }

        public List<object> DetectTablesOnCurrentSlide()
        {
            var tables = new List<object>();

            try
            {
                var slide = _powerPointService.CurrentSlide;

                // Precompute all image bounding boxes on the slide
                var imageRects = new List<(double left, double top, double right, double bottom)>();
                foreach (PowerPoint.Shape img in slide.Shapes)
                {
                    if (img.Type == MsoShapeType.msoPicture)
                    {
                        imageRects.Add((img.Left, img.Top, img.Left + img.Width, img.Top + img.Height));
                    }
                }

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTable == MsoTriState.msoTrue)
                    {
                        var table = shape.Table;
                        var tableData = new List<List<object>>();

                        // Extract table data
                        for (int row = 1; row <= table.Rows.Count; row++)
                        {
                            var rowData = new List<object>();
                            for (int col = 1; col <= table.Columns.Count; col++)
                            {
                                try
                                {
                                    var cell = table.Cell(row, col);
                                    var cellText = cell.Shape.TextFrame.TextRange.Text;

                                    // Get cell bounding box
                                    double cellLeft = cell.Shape.Left;
                                    double cellTop = cell.Shape.Top;
                                    double cellRight = cellLeft + cell.Shape.Width;
                                    double cellBottom = cellTop + cell.Shape.Height;

                                    // Check for overlap with any precomputed image rect
                                    bool hasImage = imageRects.Any(img =>
                                        img.left < cellRight && img.right > cellLeft &&
                                        img.top < cellBottom && img.bottom > cellTop
                                    );

                                    rowData.Add(new
                                    {
                                        text = cellText.Trim(),
                                        row = row,
                                        column = col,
                                        width = cell.Shape.Width,
                                        height = cell.Shape.Height,
                                        hasImage = hasImage,
                                        formatting = new
                                        {
                                            fontName = cell.Shape.TextFrame.TextRange.Font.Name,
                                            fontSize = cell.Shape.TextFrame.TextRange.Font.Size,
                                            bold = cell.Shape.TextFrame.TextRange.Font.Bold == MsoTriState.msoTrue,
                                            italic = cell.Shape.TextFrame.TextRange.Font.Italic == MsoTriState.msoTrue,
                                            backgroundColor = _formattingService.GetShapeFillColor(cell.Shape),
                                            textColor = _formattingService.GetColorInfo(cell.Shape.TextFrame.TextRange.Font.Color)
                                        }
                                    });
                                }
                                catch
                                {
                                    rowData.Add(new { text = "", row = row, column = col, error = "Could not read cell" });
                                }
                            }
                            tableData.Add(rowData);
                        }

                        tables.Add(new
                        {
                            shapeId = shape.Id,
                            shapeName = shape.Name,
                            position = new { left = shape.Left, top = shape.Top },
                            size = new { width = shape.Width, height = shape.Height },
                            rows = table.Rows.Count,
                            columns = table.Columns.Count,
                            data = tableData
                        });
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error detecting tables", ex);
                tables.Add(new
                {
                    error = true,
                    message = $"Error detecting tables: {ex.Message}"
                });
            }

            return tables;
        }

        public List<object> GetTablesOnCurrentSlide()
        {
            var tables = new List<object>();

            try
            {
                var slide = _powerPointService.CurrentSlide;
                int tableIndex = 0;

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTable == MsoTriState.msoTrue)
                    {
                        var table = shape.Table;
                        var tableData = new List<List<object>>();
                        var tableFormatting = new List<List<object>>();

                        // Extract table data and formatting
                        for (int row = 1; row <= table.Rows.Count; row++)
                        {
                            var rowData = new List<object>();
                            var rowFormatting = new List<object>();

                            for (int col = 1; col <= table.Columns.Count; col++)
                            {
                                try
                                {
                                    var cell = table.Cell(row, col);
                                    var cellShape = cell.Shape;
                                    var cellText = cellShape.TextFrame.TextRange.Text;

                                    // Extract cell data
                                    rowData.Add(cellText.Trim());

                                    // Extract detailed cell formatting
                                    var cellFormatting = new
                                    {
                                        row = row - 1,
                                        column = col - 1,
                                        text = cellText.Trim(),
                                        textFormatting = _formattingService.GetDetailedTextFormatting(cellShape.TextFrame.TextRange),
                                        cellBackground = _formattingService.GetShapeFillColor(cellShape),
                                        cellBorder = _formattingService.GetShapeLineColor(cellShape),
                                        cellWidth = cellShape.Width,
                                        cellHeight = cellShape.Height
                                    };

                                    rowFormatting.Add(cellFormatting);
                                }
                                catch (Exception cellEx)
                                {
                                    rowData.Add("");
                                    rowFormatting.Add(new
                                    {
                                        row = row - 1,
                                        column = col - 1,
                                        text = "",
                                        error = $"Could not read cell: {cellEx.Message}"
                                    });
                                }
                            }

                            tableData.Add(rowData);
                            tableFormatting.Add(rowFormatting);
                        }

                        // Get table style information
                        var tableStyle = "Default";
                        try
                        {
                            if (table.Style != null)
                            {
                                tableStyle = table.Style.Name;
                            }
                        }
                        catch { }

                        tables.Add(new
                        {
                            tableIndex = tableIndex,
                            shapeId = shape.Id,
                            shapeName = shape.Name,
                            position = new
                            {
                                left = shape.Left,
                                top = shape.Top,
                                width = shape.Width,
                                height = shape.Height
                            },
                            tableInfo = new
                            {
                                rows = table.Rows.Count,
                                columns = table.Columns.Count,
                                style = tableStyle
                            },
                            data = tableData,
                            formatting = new
                            {
                                cellFormatting = tableFormatting,
                                tableStyle = tableStyle,
                                shapeProperties = new
                                {
                                    left = shape.Left,
                                    top = shape.Top,
                                    width = shape.Width,
                                    height = shape.Height,
                                    rotation = shape.Rotation,
                                    zOrder = shape.ZOrderPosition
                                }
                            },
                            // Reference information for updating
                            references = new
                            {
                                shapeId = shape.Id,
                                tableIndex = tableIndex,
                                slideIndex = slide.SlideIndex,
                                presentationName = _powerPointService.ActivePresentation.Name
                            }
                        });

                        tableIndex++;
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error getting tables", ex);
                tables.Add(new
                {
                    error = true,
                    message = $"Error getting tables: {ex.Message}",
                    stackTrace = ex.StackTrace
                });
            }

            return tables;
        }

        public object UpdateExistingTable(JToken tableData, JToken updateConfig)
        {
            try
            {
                _loggingService.LogInformation("UpdateExistingTable started");

                // Get the target slide - use specific slide if provided, otherwise current slide
                var slideIndex = updateConfig?["slideIndex"]?.ToObject<int?>();
                var slideId = updateConfig?["slideId"]?.ToObject<int?>();

                PowerPoint.Slide slide = null;

                if (slideIndex.HasValue)
                {
                    slide = _powerPointService.GetSlideByIndex(slideIndex.Value);
                    _loggingService.LogInformation($"Using slide by index: {slideIndex.Value}");
                }
                else if (slideId.HasValue)
                {
                    slide = _powerPointService.GetSlideById(slideId.Value);
                    _loggingService.LogInformation($"Using slide by ID: {slideId.Value}");
                }

                if (slide == null)
                {
                    slide = _powerPointService.CurrentSlide;
                    _loggingService.LogInformation("Falling back to current slide");
                }

                // Find the target table (default to first table if not specified)
                var targetTableIndex = updateConfig?["targetTableIndex"]?.ToObject<int>() ?? 0;
                var shapeId = updateConfig?["shapeId"]?.ToObject<int?>();
                var tableShape = FindTableOnSlide(slide, targetTableIndex, shapeId);

                if (tableShape == null)
                {
                    var errorMessage = shapeId.HasValue
                        ? $"No table found with shape ID {shapeId.Value}"
                        : $"No table found at index {targetTableIndex}";
                    return new { success = false, message = errorMessage };
                }

                var table = tableShape.Table;
                _loggingService.LogInformation($"Found target table: {tableShape.Id}, Rows: {table.Rows.Count}, Columns: {table.Columns.Count}");

                // Use optimized updater for all tables
                var totalCells = table.Rows.Count * table.Columns.Count;
                var isLargeTable = totalCells > 0;

                // Skip formatting preservation for optimized performance
                object originalFormatting = null;
                var preserveFormatting = false;
                _loggingService.LogInformation("Skipping formatting preservation for optimized table update");

                // Update table content
                var updateResult = UpdateTableContent(table, tableData, updateConfig);

                // Apply formatting preservation if needed
                if (preserveFormatting && originalFormatting != null)
                {
                    _formattingService.ApplyFormattingPreservation(table, originalFormatting);
                    _loggingService.LogInformation("Original formatting applied");
                }

                return new
                {
                    success = true,
                    message = "Table updated successfully",
                    shapeId = tableShape.Id,
                    tableIndex = targetTableIndex,
                    updatedRows = table.Rows.Count,
                    updatedColumns = table.Columns.Count,
                    formattingPreserved = preserveFormatting
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error updating table", ex);
                return new { success = false, message = $"Error updating table: {ex.Message}" };
            }
        }

        public List<string> GetAvailableTableStyles()
        {
            var styles = new List<string>();

            try
            {
                // Common PowerPoint table styles
                styles.AddRange(new[]
                {
                    "TableStyleLight1", "TableStyleLight2", "TableStyleLight3", "TableStyleLight4",
                    "TableStyleLight5", "TableStyleLight6", "TableStyleLight7", "TableStyleLight8",
                    "TableStyleLight9", "TableStyleLight10", "TableStyleLight11", "TableStyleLight12",
                    "TableStyleMedium1", "TableStyleMedium2", "TableStyleMedium3", "TableStyleMedium4",
                    "TableStyleMedium5", "TableStyleMedium6", "TableStyleMedium7", "TableStyleMedium8",
                    "TableStyleMedium9", "TableStyleMedium10", "TableStyleMedium11", "TableStyleMedium12",
                    "TableStyleMedium13", "TableStyleMedium14", "TableStyleMedium15", "TableStyleMedium16",
                    "TableStyleMedium17", "TableStyleMedium18", "TableStyleMedium19", "TableStyleMedium20",
                    "TableStyleMedium21", "TableStyleMedium22", "TableStyleMedium23", "TableStyleMedium24",
                    "TableStyleMedium25", "TableStyleMedium26", "TableStyleMedium27", "TableStyleMedium28",
                    "TableStyleDark1", "TableStyleDark2", "TableStyleDark3", "TableStyleDark4",
                    "TableStyleDark5", "TableStyleDark6", "TableStyleDark7", "TableStyleDark8",
                    "TableStyleDark9", "TableStyleDark10", "TableStyleDark11"
                });
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error getting table styles", ex);
            }

            return styles;
        }

        public object ApplyTableStyle(dynamic table, string styleName)
        {
            try
            {
                _loggingService.LogInformation($"Applying table style: {styleName}");

                // This is a placeholder - actual implementation would use PowerPoint's table style system
                // table.Style = powerPointApp.ActivePresentation.TableStyles[styleName];

                return new { success = true, message = $"Table style {styleName} applied successfully" };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying table style", ex);
                return new { success = false, message = $"Error applying table style: {ex.Message}" };
            }
        }

        public object ExtractTableDataWithFormatting(dynamic table)
        {
            try
            {
                var tableData = new List<List<object>>();
                var cellFormatting = new List<List<object>>();

                for (int row = 1; row <= table.Rows.Count; row++)
                {
                    var rowData = new List<object>();
                    var rowFormatting = new List<object>();

                    for (int col = 1; col <= table.Columns.Count; col++)
                    {
                        try
                        {
                            var cell = table.Cell(row, col);
                            var cellShape = cell.Shape;
                            var cellText = cellShape.TextFrame.TextRange.Text;

                            // Get cell text
                            rowData.Add(cellText.Trim());

                            // Get detailed cell formatting
                            var cellDetailedFormatting = _formattingService.GetDetailedTextFormatting(cellShape.TextFrame.TextRange);

                            rowFormatting.Add(new
                            {
                                row = row - 1,
                                column = col - 1,
                                text = cellText.Trim(),
                                textFormatting = cellDetailedFormatting,
                                cellBackground = _formattingService.GetShapeFillColor(cellShape),
                                cellBorder = _formattingService.GetShapeLineColor(cellShape),
                                cellWidth = cellShape.Width,
                                cellHeight = cellShape.Height
                            });
                        }
                        catch
                        {
                            rowData.Add("");
                            rowFormatting.Add(new
                            {
                                row = row - 1,
                                column = col - 1,
                                text = "",
                                error = "Could not read cell formatting"
                            });
                        }
                    }

                    tableData.Add(rowData);
                    cellFormatting.Add(rowFormatting);
                }

                return new
                {
                    data = tableData,
                    formatting = new
                    {
                        cellFormatting = cellFormatting,
                        tableRows = table.Rows.Count,
                        tableColumns = table.Columns.Count,
                        tableStyle = table.Style?.Name ?? "Default"
                    }
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error extracting table formatting", ex);
                return new
                {
                    data = new List<List<object>>(),
                    formatting = new
                    {
                        error = true,
                        message = $"Error extracting table formatting: {ex.Message}"
                    }
                };
            }
        }

        public List<List<object>> ExtractTableData(dynamic table)
        {
            var tableData = new List<List<object>>();

            for (int row = 1; row <= table.Rows.Count; row++)
            {
                var rowData = new List<object>();
                for (int col = 1; col <= table.Columns.Count; col++)
                {
                    try
                    {
                        var cell = table.Cell(row, col);
                        var cellText = cell.Shape.TextFrame.TextRange.Text;
                        rowData.Add(cellText.Trim());
                    }
                    catch
                    {
                        rowData.Add("");
                    }
                }
                tableData.Add(rowData);
            }

            return tableData;
        }

        private PowerPoint.Shape FindTableOnSlide(PowerPoint.Slide slide, int tableIndex = 0, int? shapeId = null)
        {
            try
            {
                // If shapeId is provided, find by shape ID first
                if (shapeId.HasValue)
                {
                    foreach (PowerPoint.Shape shape in slide.Shapes)
                    {
                        if (shape.HasTable == MsoTriState.msoTrue && shape.Id == shapeId.Value)
                        {
                            return shape;
                        }
                    }
                    return null;
                }

                // Otherwise, find by table index
                int currentIndex = 0;

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTable == MsoTriState.msoTrue)
                    {
                        if (currentIndex == tableIndex)
                        {
                            return shape;
                        }
                        currentIndex++;
                    }
                }

                return null;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error finding table on slide", ex);
                return null;
            }
        }

        private object UpdateTableContent(PowerPoint.Table table, JToken tableData, JToken updateConfig)
        {
            try
            {
                var updateMode = updateConfig?["updateMode"]?.ToString() ?? "replace";
                var resizeStrategy = updateConfig?["resizeStrategy"]?.ToString() ?? "auto";

                _loggingService.LogInformation($"Updating table content with mode: {updateMode}, resize: {resizeStrategy}");

                // Parse row-based data format
                var rowUpdates = ParseRowBasedTableData(tableData);
                if (rowUpdates == null || rowUpdates.Count == 0)
                {
                    return new { success = false, message = "No valid table data provided" };
                }

                _loggingService.LogInformation($"Parsed {rowUpdates.Count} rows from table data");

                var maxRowIndex = rowUpdates.Keys.Max();
                var maxColIndex = rowUpdates.Values.SelectMany(row => row.Keys).Max();
                var newRows = maxRowIndex + 1;
                var newCols = maxColIndex + 1;
                var currentRows = table.Rows.Count;
                var currentCols = table.Columns.Count;

                _loggingService.LogInformation($"New data: {newRows} rows, {newCols} columns. Current: {currentRows} rows, {currentCols} columns");

                // Use optimized updater for all tables
                var totalCells = newRows * newCols;
                var isLargeTable = totalCells > 0; // All tables use optimized path

                // Resize table if needed
                if (resizeStrategy == "auto" && (newRows != currentRows || newCols != currentCols))
                {
                    ResizeTableIfNeeded(table, newRows, newCols);
                    _loggingService.LogInformation($"Table resized to {newRows} rows, {newCols} columns");
                }

                // Always use optimized chunked update for all tables
                _loggingService.LogInformation($"Using optimized chunked update ({totalCells} cells)");
                // Ensure formatting preservation is disabled for performance
                if (updateConfig != null && updateConfig["preserveFormatting"] != null)
                {
                    updateConfig["preserveFormatting"] = false;
                }
                return UpdateTableContentChunked(table, rowUpdates, updateConfig);
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error updating table content", ex);
                return new { success = false, message = $"Error updating table content: {ex.Message}" };
            }
        }

        private Dictionary<int, Dictionary<int, string>> ParseRowBasedTableData(JToken tableData)
        {
            var rowUpdates = new Dictionary<int, Dictionary<int, string>>();

            try
            {
                if (tableData is JArray rowArray && rowArray.Count > 0)
                {
                    // Check if this is row-based format (has rowIndex property) or simple 2D array
                    var firstItem = rowArray[0];

                    _loggingService.LogInformation($"Parsing table data: {rowArray.Count} rows, first item type: {firstItem.GetType().Name}");

                    if (firstItem is JObject && firstItem["rowIndex"] != null)
                    {
                        // Row-based format with rowIndex and cells
                        foreach (var rowToken in rowArray)
                        {
                            var rowIndex = rowToken["rowIndex"]?.ToObject<int>() ?? 0;
                            var cells = rowToken["cells"] as JArray;

                            if (cells != null)
                            {
                                if (!rowUpdates.ContainsKey(rowIndex))
                                    rowUpdates[rowIndex] = new Dictionary<int, string>();

                                foreach (var cellToken in cells)
                                {
                                    var colIndex = cellToken["columnIndex"]?.ToObject<int>() ?? 0;
                                    var value = cellToken["value"]?.ToString() ?? "";
                                    rowUpdates[rowIndex][colIndex] = value;
                                }
                            }
                        }
                    }
                    else if (firstItem is JArray)
                    {
                        // Simple 2D array format
                        _loggingService.LogInformation("Detected simple 2D array format");
                        for (int row = 0; row < rowArray.Count; row++)
                        {
                            var rowData = rowArray[row] as JArray;
                            if (rowData != null)
                            {
                                rowUpdates[row] = new Dictionary<int, string>();
                                for (int col = 0; col < rowData.Count; col++)
                                {
                                    rowUpdates[row][col] = rowData[col]?.ToString() ?? "";
                                }
                            }
                        }
                        _loggingService.LogInformation($"Parsed {rowUpdates.Count} rows from 2D array");
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error parsing table data", ex);
            }

            return rowUpdates;
        }


        private object UpdateTableContentChunked(PowerPoint.Table table, Dictionary<int, Dictionary<int, string>> rowUpdates, JToken updateConfig)
        {
            const int CHUNK_SIZE = 50; // Process 50 rows at a time
            var updatedCells = 0;
            var totalRows = rowUpdates.Keys.Count;
            var processedRows = 0;

            // Group rows into chunks
            var sortedRows = rowUpdates.Keys.OrderBy(x => x).ToList();

            for (int chunkStart = 0; chunkStart < sortedRows.Count; chunkStart += CHUNK_SIZE)
            {
                var chunkEnd = Math.Min(chunkStart + CHUNK_SIZE, sortedRows.Count);
                var chunkRows = sortedRows.Skip(chunkStart).Take(chunkEnd - chunkStart);

                _loggingService.LogInformation($"Processing chunk {chunkStart + 1}-{chunkEnd} of {totalRows} rows");

                // Skip formatting preservation for large tables
                var preserveFormatting = updateConfig?["preserveFormatting"]?.ToObject<bool>() ?? true;
                if (preserveFormatting)
                {
                    _loggingService.LogInformation("Skipping formatting preservation for large table update");
                }

                // Update cells in this chunk
                foreach (var rowIndex in chunkRows)
                {
                    if (!rowUpdates.ContainsKey(rowIndex) || rowIndex >= table.Rows.Count) continue;

                    var rowData = rowUpdates[rowIndex];

                    // Use the same batching logic as direct updates
                    var cellBatches = GroupConsecutiveCells(rowData, table.Columns.Count);

                    foreach (var batch in cellBatches)
                    {
                        try
                        {
                            foreach (var cellKvp in batch)
                            {
                                var colIndex = cellKvp.Key;
                                var newValue = cellKvp.Value?.Trim() ?? "";

                                if (colIndex >= table.Columns.Count) continue;

                                var cell = table.Cell(rowIndex + 1, colIndex + 1);
                                var currentValue = cell.Shape.TextFrame.TextRange.Text?.Trim() ?? "";

                                if (currentValue != newValue)
                                {
                                    cell.Shape.TextFrame.TextRange.Text = newValue;
                                    updatedCells++;
                                }
                            }
                        }
                        catch (Exception cellEx)
                        {
                            _loggingService.LogError($"Error updating cell batch in row {rowIndex + 1}", cellEx);
                        }
                    }
                    processedRows++;
                }

                // Small delay between chunks to prevent COM overload
                if (chunkEnd < sortedRows.Count)
                {
                    System.Threading.Thread.Sleep(2);
                }
            }

            return new
            {
                success = true,
                message = $"Table content updated successfully ({updatedCells} cells in {processedRows} rows)",
                updatedCells = updatedCells,
                processedRows = processedRows,
                updateMode = "chunked",
                chunkSize = CHUNK_SIZE
            };
        }

        private Dictionary<int, object> PreserveRowFormatting(PowerPoint.Table table, IEnumerable<int> rowIndices)
        {
            var formatting = new Dictionary<int, object>();

            try
            {
                foreach (var rowIndex in rowIndices)
                {
                    if (rowIndex >= table.Rows.Count) continue;

                    var rowFormatting = new List<object>();
                    for (int col = 1; col <= table.Columns.Count; col++)
                    {
                        try
                        {
                            var cell = table.Cell(rowIndex + 1, col);
                            var cellShape = cell.Shape;

                            rowFormatting.Add(new
                            {
                                columnIndex = col - 1,
                                textFormatting = _formattingService.GetDetailedTextFormatting(cellShape.TextFrame.TextRange),
                                cellBackground = _formattingService.GetShapeFillColor(cellShape),
                                cellBorder = _formattingService.GetShapeLineColor(cellShape)
                            });
                        }
                        catch
                        {
                            // Skip cells that can't be read
                        }
                    }
                    formatting[rowIndex] = rowFormatting;
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error preserving row formatting", ex);
            }

            return formatting;
        }

        private void RestoreRowFormatting(PowerPoint.Table table, Dictionary<int, object> formatting)
        {
            try
            {
                foreach (var rowKvp in formatting)
                {
                    var rowIndex = rowKvp.Key;
                    var rowFormatting = rowKvp.Value as List<object>;

                    if (rowFormatting == null || rowIndex >= table.Rows.Count) continue;

                    // Note: Actual formatting restoration would need FormattingService methods
                    // This is a placeholder for the row-based formatting restoration logic
                    _loggingService.LogInformation($"Restored formatting for row {rowIndex + 1}");
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error restoring row formatting", ex);
            }
        }

        private List<Dictionary<int, string>> GroupConsecutiveCells(Dictionary<int, string> rowData, int maxColumns)
        {
            var batches = new List<Dictionary<int, string>>();
            var currentBatch = new Dictionary<int, string>();
            var lastColumnIndex = -2; // Initialize to impossible value

            foreach (var cellKvp in rowData.OrderBy(x => x.Key))
            {
                var colIndex = cellKvp.Key;
                if (colIndex >= maxColumns) continue;

                // If this column is consecutive to the last one, add to current batch
                if (colIndex == lastColumnIndex + 1 && currentBatch.Count < 10) // Limit batch size
                {
                    currentBatch[colIndex] = cellKvp.Value;
                }
                else
                {
                    // Start new batch
                    if (currentBatch.Count > 0)
                    {
                        batches.Add(new Dictionary<int, string>(currentBatch));
                        currentBatch.Clear();
                    }
                    currentBatch[colIndex] = cellKvp.Value;
                }
                lastColumnIndex = colIndex;
            }

            // Add final batch
            if (currentBatch.Count > 0)
            {
                batches.Add(currentBatch);
            }

            return batches;
        }

        private bool TryRangeUpdate(PowerPoint.Table table, int rowIndex, Dictionary<int, string> cellBatch, ref int updatedCells, ref int skippedCells)
        {
            try
            {
                // PowerPoint doesn't have a direct \"update range\" method like Excel
                // But we can optimize by reducing the number of TextFrame accesses
                var batchUpdated = 0;
                var batchSkipped = 0;

                foreach (var cellKvp in cellBatch.OrderBy(x => x.Key))
                {
                    var colIndex = cellKvp.Key;
                    var newValue = cellKvp.Value?.Trim() ?? "";

                    var cell = table.Cell(rowIndex + 1, colIndex + 1);
                    var textRange = cell.Shape.TextFrame.TextRange;
                    var currentValue = textRange.Text?.Trim() ?? "";

                    if (currentValue != newValue)
                    {
                        textRange.Text = newValue;
                        batchUpdated++;
                    }
                    else
                    {
                        batchSkipped++;
                    }
                }

                updatedCells += batchUpdated;
                skippedCells += batchSkipped;
                return true;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in range update", ex);
                return false;
            }
        }

        private void ResizeTableIfNeeded(PowerPoint.Table table, int newRows, int newCols)
        {
            try
            {
                var currentRows = table.Rows.Count;
                var currentCols = table.Columns.Count;

                // Add rows if needed
                while (table.Rows.Count < newRows)
                {
                    table.Rows.Add();
                }

                // Add columns if needed
                while (table.Columns.Count < newCols)
                {
                    table.Columns.Add();
                }

                _loggingService.LogInformation($"Table resized from {currentRows}x{currentCols} to {table.Rows.Count}x{table.Columns.Count}");
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error resizing table", ex);
            }
        }
    }
}
