using System;
using System.Collections.Generic;
using System.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Excel = Microsoft.Office.Interop.Excel;
using Microsoft.Office.Core;
using Newtonsoft.Json;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of slide content analysis and text extraction operations
    /// </summary>
    public class SlideAnalysisService : ISlideAnalysisService
    {
        private readonly IPowerPointInteropService _powerPointService;
        private readonly ILoggingService _loggingService;
        private readonly IFormattingService _formattingService;
        private readonly ITableService _tableService; // Added ITableService

        public SlideAnalysisService(
            IPowerPointInteropService powerPointService,
            ILoggingService loggingService,
            IFormattingService formattingService,
            ITableService tableService) // Added tableService to constructor
        {
            _powerPointService = powerPointService ?? throw new ArgumentNullException(nameof(powerPointService));
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
            _formattingService = formattingService ?? throw new ArgumentNullException(nameof(formattingService));
            _tableService = tableService ?? throw new ArgumentNullException(nameof(tableService)); // Initialize tableService
        }

        public List<object> GetCurrentSlideText()
        {
            _loggingService.LogInformation("GetCurrentSlideText started");
            var textElements = new List<object>();

            try
            {
                _loggingService.LogInformation("Getting current slide...");
                var slide = _powerPointService.CurrentSlide;
                _loggingService.LogInformation($"Slide obtained, shape count: {slide?.Shapes?.Count ?? 0}");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    _loggingService.LogInformation($"Processing shape: {shape.Name} (ID: {shape.Id}, Type: {shape.Type})");

                    if (shape.HasTextFrame == MsoTriState.msoTrue &&
                        shape.TextFrame.HasText == MsoTriState.msoTrue)
                    {
                        _loggingService.LogInformation($"Shape has text frame with text");
                        var textRange = shape.TextFrame.TextRange;

                        var textElement = new
                        {
                            shapeId = shape.Id,
                            shapeName = shape.Name,
                            shapeType = shape.Type.ToString(),
                            text = textRange.Text,
                            left = shape.Left,
                            top = shape.Top,
                            width = shape.Width,
                            height = shape.Height,
                            paragraphCount = textRange.Paragraphs().Count,
                            characterCount = textRange.Length
                        };

                        textElements.Add(textElement);
                        _loggingService.LogInformation($"Added text element: {textElement.text?.Length ?? 0} characters");
                    }
                    else
                    {
                        _loggingService.LogInformation($"Shape does not have text frame or text");
                    }
                }

                _loggingService.LogInformation($"GetCurrentSlideText completed, found {textElements.Count} text elements");
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in GetCurrentSlideText", ex);
                textElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide text: {ex.Message}"
                });
            }

            return textElements;
        }

        public List<object> GetCurrentSlideFormatting()
        {
            var formattingElements = new List<object>();

            try
            {
                var slide = _powerPointService.CurrentSlide;

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    if (shape.HasTextFrame == MsoTriState.msoTrue &&
                        shape.TextFrame.HasText == MsoTriState.msoTrue)
                    {
                        var textRange = shape.TextFrame.TextRange;
                        var font = textRange.Font;

                        // Get paragraph-level formatting
                        var paragraphFormatting = new List<object>();
                        for (int i = 1; i <= textRange.Paragraphs().Count; i++)
                        {
                            var paragraph = textRange.Paragraphs(i, 1);
                            paragraphFormatting.Add(new
                            {
                                paragraphIndex = i,
                                text = paragraph.Text,
                                alignment = paragraph.ParagraphFormat.Alignment.ToString(),
                                bulletType = paragraph.ParagraphFormat.Bullet.Type.ToString(),
                                indentLevel = paragraph.IndentLevel,
                                spaceAfter = paragraph.ParagraphFormat.SpaceAfter,
                                spaceBefore = paragraph.ParagraphFormat.SpaceBefore,
                                fontName = paragraph.Font.Name,
                                fontSize = paragraph.Font.Size,
                                bold = paragraph.Font.Bold == MsoTriState.msoTrue,
                                italic = paragraph.Font.Italic == MsoTriState.msoTrue,
                                underline = paragraph.Font.Underline == MsoTriState.msoTrue,
                                fontColor = _formattingService.GetColorInfo(paragraph.Font.Color)
                            });
                        }

                        formattingElements.Add(new
                        {
                            shapeId = shape.Id,
                            shapeName = shape.Name,
                            shapeType = shape.Type.ToString(),
                            // Shape-level formatting
                            position = new { left = shape.Left, top = shape.Top },
                            size = new { width = shape.Width, height = shape.Height },
                            fillColor = _formattingService.GetShapeFillColor(shape),
                            lineColor = _formattingService.GetShapeLineColor(shape),
                            // Text-level formatting
                            defaultFont = new
                            {
                                name = font.Name,
                                size = font.Size,
                                bold = font.Bold == MsoTriState.msoTrue,
                                italic = font.Italic == MsoTriState.msoTrue,
                                underline = font.Underline == MsoTriState.msoTrue,
                                color = _formattingService.GetColorInfo(font.Color)
                            },
                            paragraphs = paragraphFormatting
                        });
                    }
                    else
                    {
                        // Non-text shapes (images, charts, etc.)
                        formattingElements.Add(new
                        {
                            shapeId = shape.Id,
                            shapeName = shape.Name,
                            shapeType = shape.Type.ToString(),
                            position = new { left = shape.Left, top = shape.Top },
                            size = new { width = shape.Width, height = shape.Height },
                            fillColor = _formattingService.GetShapeFillColor(shape),
                            lineColor = _formattingService.GetShapeLineColor(shape),
                            hasText = false
                        });
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error extracting slide formatting", ex);
                formattingElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide formatting: {ex.Message}"
                });
            }

            return formattingElements;
        }

        public object GetDetailedTextFormatting(dynamic textRange)
        {
            try
            {
                var text = textRange.Text;
                var characterFormats = new List<object>();
                var paragraphFormats = new List<object>();

                // Get character-by-character formatting
                for (int i = 1; i <= text.Length; i++)
                {
                    try
                    {
                        var charRange = textRange.Characters(i, 1);
                        var font = charRange.Font;

                        characterFormats.Add(new
                        {
                            index = i - 1,
                            character = text[i - 1].ToString(),
                            fontName = font.Name,
                            fontSize = font.Size,
                            bold = font.Bold == MsoTriState.msoTrue,
                            italic = font.Italic == MsoTriState.msoTrue,
                            underline = font.Underline == MsoTriState.msoTrue,
                            color = _formattingService.GetColorInfo(font.Color),
                            superscript = font.Superscript == MsoTriState.msoTrue,
                            subscript = font.Subscript == MsoTriState.msoTrue
                        });
                    }
                    catch
                    {
                        // Use default formatting for problematic characters
                        characterFormats.Add(new
                        {
                            index = i - 1,
                            character = text[i - 1].ToString(),
                            fontName = "Calibri",
                            fontSize = 12.0f,
                            bold = false,
                            italic = false,
                            underline = false,
                            color = new { rgb = 0, type = "Automatic" },
                            superscript = false,
                            subscript = false
                        });
                    }
                }

                // Get paragraph-level formatting
                for (int p = 1; p <= textRange.Paragraphs().Count; p++)
                {
                    try
                    {
                        var paragraph = textRange.Paragraphs(p, 1);
                        var paragraphFormat = paragraph.ParagraphFormat;

                        paragraphFormats.Add(new
                        {
                            paragraphIndex = p - 1,
                            text = paragraph.Text,
                            alignment = paragraphFormat.Alignment.ToString(),
                            bulletType = paragraphFormat.Bullet.Type.ToString(),
                            bulletFont = paragraphFormat.Bullet.Font?.Name,
                            bulletCharacter = paragraphFormat.Bullet.Character,
                            indentLevel = paragraph.IndentLevel,
                            spaceAfter = paragraphFormat.SpaceAfter,
                            spaceBefore = paragraphFormat.SpaceBefore
                        });
                    }
                    catch
                    {
                        paragraphFormats.Add(new
                        {
                            paragraphIndex = p - 1,
                            text = "",
                            alignment = "Left",
                            bulletType = "None",
                            indentLevel = 0
                        });
                    }
                }

                return new
                {
                    characterFormats = characterFormats,
                    paragraphFormats = paragraphFormats,
                    textLength = text.Length,
                    paragraphCount = textRange.Paragraphs().Count
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error getting detailed formatting", ex);
                return new
                {
                    error = true,
                    message = $"Error getting detailed formatting: {ex.Message}"
                };
            }
        }

        public string GetSlideTitle(dynamic slide)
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

        private List<List<object>> ExtractTableDataFastFormatted(PowerPoint.Table table)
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
                        rowData.Add(new
                        {
                            text = cellText.Trim(),
                            hasImage = false
                        });
                    }
                    catch
                    {
                        rowData.Add(new
                        {
                            text = "",
                            hasImage = false
                        });
                    }
                }
                tableData.Add(rowData);
            }

            return tableData;
        }

        private List<List<string>> ExtractTableDataFast(PowerPoint.Table table)
        {
            var tableData = new List<List<string>>();

            for (int row = 1; row <= table.Rows.Count; row++)
            {
                var rowData = new List<string>();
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

        private (int row, int col, bool found) FindTableCellFromSelection(PowerPoint.Table table, PowerPoint.Selection selection)
        {
            try
            {
                PowerPoint.Shape cellShape = null;

                // First try to get the cell shape from shapeRange (when user clicks on table cell)
                if (selection.Type == PowerPoint.PpSelectionType.ppSelectionShapes && selection.ShapeRange.Count > 0)
                {
                    cellShape = selection.ShapeRange[1]; // First selected shape
                    _loggingService.LogInformation($"Found cell shape from shapeRange: ID {cellShape.Id}");
                }
                // Fallback: try to get from text selection
                else if (selection.Type == PowerPoint.PpSelectionType.ppSelectionText)
                {
                    var textFrame = selection.TextRange.Parent as PowerPoint.TextFrame;
                    cellShape = textFrame?.Parent as PowerPoint.Shape;
                    _loggingService.LogInformation($"Found cell shape from textRange: ID {cellShape?.Id ?? -1}");
                }

                if (cellShape != null)
                {
                    // Search through all table cells to find the matching shape
                    for (int row = 1; row <= table.Rows.Count; row++)
                    {
                        for (int col = 1; col <= table.Columns.Count; col++)
                        {
                            try
                            {
                                var cell = table.Cell(row, col);
                                if (cell.Shape.Id == cellShape.Id)
                                {
                                    _loggingService.LogInformation($"Found matching cell at row {row}, col {col}");
                                    return (row, col, true);
                                }
                            }
                            catch
                            {
                                continue;
                            }
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Error finding table cell from selection: {ex.Message}");
            }

            return (-1, -1, false);
        }

        private bool IsExcelOleChartShape(PowerPoint.Shape shape)
        {
            if (shape == null)
                return false;

            if (shape.Type != MsoShapeType.msoEmbeddedOLEObject && shape.Type != MsoShapeType.msoLinkedOLEObject)
                return false;

            try
            {
                var oleFormat = shape.OLEFormat;
                if (oleFormat == null)
                    return false;

                string typeName = string.Empty;
                try
                {
                    typeName = oleFormat.Object?.GetType()?.FullName ?? string.Empty;
                }
                catch
                {
                }

                var identifier = ($"{oleFormat.ProgID ?? string.Empty}{typeName}").ToLowerInvariant();
                return identifier.Contains("excel") && identifier.Contains("chart");
            }
            catch
            {
                return false;
            }
        }

        private object BuildLinkedChartPlaceholder(PowerPoint.Shape shape)
        {
            var metadata = new Dictionary<string, object>();

            try
            {
                metadata["shapeType"] = shape.Type.ToString();
            }
            catch
            {
            }

            try
            {
                var oleFormat = shape.OLEFormat;
                if (oleFormat != null)
                {
                    metadata["progId"] = oleFormat.ProgID ?? string.Empty;
                    try
                    {
                        metadata["typeName"] = oleFormat.Object?.GetType()?.FullName ?? string.Empty;
                    }
                    catch
                    {
                        metadata["typeName"] = string.Empty;
                    }
                }
            }
            catch
            {
            }

            try
            {
                var linkFormat = shape.LinkFormat;
                if (linkFormat != null)
                {
                    metadata["isLinked"] = true;
                    metadata["sourceFullName"] = linkFormat.SourceFullName ?? string.Empty;
                    metadata["autoUpdate"] = linkFormat.AutoUpdate;
                }
            }
            catch
            {
                metadata["isLinked"] = false;
            }

            return new
            {
                chartType = "LinkedExcelChart",
                series = new List<object>(),
                excelData = new
                {
                    worksheets = new List<object>(),
                    ranges = new List<string>(),
                    warning = "Linked Excel chart detected - detailed data requires explicit extraction on Windows host"
                },
                metadata = metadata
            };
        }

        private object ExtractChartExcelData(PowerPoint.Chart chart)
        {
            try
            {
                _loggingService.LogInformation("ExtractChartExcelData started");

                // Access the chart's underlying Excel workbook
                var chartData = chart.ChartData;
                var workbook = chartData.Workbook;

                var worksheets = new List<object>();
                var ranges = new List<string>();

                // Iterate through worksheets in the workbook
                foreach (Excel.Worksheet worksheet in workbook.Worksheets)
                {
                    // Get used range (data area) of the worksheet
                    var usedRange = worksheet.UsedRange;
                    if (usedRange != null)
                    {
                        // Add range info
                        ranges.Add($"{worksheet.Name}!{usedRange.Address}");

                        // Extract data as 2D array
                        var values = usedRange.Value;
                        var worksheetData = new List<List<object>>();

                        if (values is object[,] array2D)
                        {
                            int rows = array2D.GetLength(0);
                            int cols = array2D.GetLength(1);

                            // First pass: identify non-empty columns
                            var nonEmptyColumns = new HashSet<int>();
                            for (int i = 1; i <= rows; i++)
                            {
                                for (int j = 1; j <= cols; j++)
                                {
                                    var cellValue = array2D[i, j];
                                    if (cellValue != null && !string.IsNullOrWhiteSpace(cellValue.ToString()))
                                    {
                                        nonEmptyColumns.Add(j);
                                    }
                                }
                            }

                            // Second pass: build rows using only non-empty columns
                            for (int i = 1; i <= rows; i++)
                            {
                                var rowData = new List<object>();
                                bool hasNonEmptyCell = false;

                                foreach (int colIndex in nonEmptyColumns.OrderBy(x => x))
                                {
                                    var cellValue = array2D[i, colIndex];
                                    rowData.Add(cellValue ?? "");

                                    if (cellValue != null && !string.IsNullOrWhiteSpace(cellValue.ToString()))
                                    {
                                        hasNonEmptyCell = true;
                                    }
                                }

                                // Only add row if it has at least one non-empty cell
                                if (hasNonEmptyCell)
                                {
                                    worksheetData.Add(rowData);
                                }
                            }
                        }
                        else if (values != null)
                        {
                            // Single cell case
                            worksheetData.Add(new List<object> { values });
                        }

                        worksheets.Add(new
                        {
                            name = worksheet.Name,
                            data = worksheetData
                        });
                    }
                }

                return new
                {
                    worksheets = worksheets,
                    ranges = ranges
                };
            }
            catch (Exception ex)
            {
                _loggingService.LogWarning($"Failed to extract Excel data from chart: {ex.Message}");
                return new
                {
                    worksheets = new List<object>(),
                    ranges = new List<string>(),
                    error = "Failed to extract Excel data"
                };
            }
        }

        public object GetSelectedContent()
        {
            _loggingService.LogInformation("GetSelectedContent started");
            try
            {
                var selection = _powerPointService.CurrentSelection;
                if (selection == null || (selection.Type != PowerPoint.PpSelectionType.ppSelectionShapes && selection.Type != PowerPoint.PpSelectionType.ppSelectionText))
                {
                    return new { success = false, message = "No selection available" };
                }

                var slide = _powerPointService.CurrentSlide;
                var slideMetadata = new
                {
                    slideId = slide?.SlideID ?? -1,
                    slideIndex = slide?.SlideIndex ?? -1,
                    title = GetSlideTitle(slide)
                };

                // Precompute all image bounding boxes on the slide for overlap detection
                var imageRects = new List<(double left, double top, double right, double bottom, int shapeId)>();
                foreach (PowerPoint.Shape img in slide.Shapes)
                {
                    if (img.Type == MsoShapeType.msoPicture)
                    {
                        imageRects.Add((img.Left, img.Top, img.Left + img.Width, img.Top + img.Height, img.Id));
                    }
                }

                var shapes = new List<object>();

                if (selection.Type == PowerPoint.PpSelectionType.ppSelectionShapes)
                {
                    foreach (PowerPoint.Shape shape in selection.ShapeRange)
                    {
                        object content = null;

                        bool isTable = shape.HasTable == MsoTriState.msoTrue;
                        bool isChartShape = !isTable && (shape.Type == MsoShapeType.msoChart ||
                                                         shape.HasChart == MsoTriState.msoTrue ||
                                                         IsExcelOleChartShape(shape));

                        if (isTable)
                        {
                            var tableData = ExtractTableDataFastFormatted(shape.Table);
                            content = tableData;
                        }
                        else if (isChartShape)
                        {
                            try
                            {
                                PowerPoint.Chart chart = null;
                                try
                                {
                                    if (shape.HasChart == MsoTriState.msoTrue || shape.Type == MsoShapeType.msoChart)
                                    {
                                        chart = shape.Chart;
                                    }
                                }
                                catch (Exception chartAccessEx)
                                {
                                    _loggingService.LogWarning($"Error accessing PowerPoint chart: {chartAccessEx.Message}");
                                }

                                if (chart != null)
                                {
                                    var seriesList = new List<object>();

                                    // Safely extract series data with COM error handling
                                    try
                                    {
                                        var seriesCollection = chart.SeriesCollection();
                                        if (seriesCollection != null)
                                        {
                                            foreach (var seriesObj in seriesCollection)
                                            {
                                                try
                                                {
                                                    // Use dynamic to handle COM interface variations
                                                    dynamic series = seriesObj;
                                                    var points = new List<object>();

                                                    try
                                                    {
                                                        var pointsCollection = series.Points();
                                                        if (pointsCollection != null)
                                                        {
                                                            foreach (var pointObj in pointsCollection)
                                                            {
                                                                try
                                                                {
                                                                    dynamic point = pointObj;
                                                                    string pointValue = "";
                                                                    try { pointValue = point.DataLabel?.Text ?? ""; } catch { }
                                                                    if (string.IsNullOrEmpty(pointValue))
                                                                    {
                                                                        try { pointValue = point.DataLabel?.Formula ?? ""; } catch { }
                                                                    }
                                                                    points.Add(pointValue);
                                                                }
                                                                catch (Exception ex)
                                                                {
                                                                    _loggingService.LogWarning($"Error processing chart point: {ex.Message}");
                                                                    points.Add("");
                                                                }
                                                            }
                                                        }
                                                    }
                                                    catch (Exception ex)
                                                    {
                                                        _loggingService.LogWarning($"Error processing chart series points: {ex.Message}");
                                                    }

                                                    string seriesName = "";
                                                    try { seriesName = series.Name ?? ""; } catch { }

                                                    seriesList.Add(new { name = seriesName, values = points });
                                                }
                                                catch (Exception ex)
                                                {
                                                    _loggingService.LogWarning($"Error processing chart series: {ex.Message}");
                                                    seriesList.Add(new { name = "Unknown Series", values = new List<object>() });
                                                }
                                            }
                                        }
                                    }
                                    catch (Exception ex)
                                    {
                                        _loggingService.LogWarning($"Error accessing chart series collection: {ex.Message}");
                                    }

                                    // Extract Excel data from chart
                                    var excelData = ExtractChartExcelData(chart);

                                    string chartType = "Unknown";
                                    try { chartType = chart.ChartType.ToString(); } catch { }

                                    content = new {
                                        chartType = chartType,
                                        series = seriesList,
                                        excelData = excelData
                                    };
                                }
                                else
                                {
                                    content = BuildLinkedChartPlaceholder(shape);
                                }
                            }
                            catch (Exception ex)
                            {
                                _loggingService.LogError($"Error processing chart shape: {ex.Message}");
                                content = new {
                                    chartType = "Error",
                                    series = new List<object>(),
                                    excelData = new { worksheets = new List<object>(), ranges = new List<string>(), error = "Failed to process chart" },
                                    error = $"Chart processing failed: {ex.Message}"
                                };
                            }
                        }
                        else if (shape.HasTextFrame == MsoTriState.msoTrue && shape.TextFrame.HasText == MsoTriState.msoTrue)
                        {
                            content = shape.TextFrame.TextRange.Text;
                        }
                        else if (shape.Type == MsoShapeType.msoPicture)
                        {
                            // Enhanced image detection with detailed information
                            content = new
                            {
                                type = "image",
                                width = shape.Width,
                                height = shape.Height,
                                left = shape.Left,
                                top = shape.Top,
                                name = shape.Name,
                                alternativeText = shape.AlternativeText ?? ""
                            };
                        }
                        else
                        {
                            content = "";
                        }

                        string shapeType = "other";
                        if (isTable)
                            shapeType = "table";
                        else if (isChartShape)
                            shapeType = "chart";
                        else if (shape.HasTextFrame == MsoTriState.msoTrue && shape.TextFrame.HasText == MsoTriState.msoTrue)
                            shapeType = "text";
                        else if (shape.Type == MsoShapeType.msoPicture)
                            shapeType = "image";

                        shapes.Add(new
                        {
                            shapeId = shape.Id,
                            slideId = slide?.SlideID ?? -1,
                            slideIndex = slide?.SlideIndex ?? -1,
                            content = content,
                            shapeType = shapeType
                        });
                    }
                }
                else if (selection.Type == PowerPoint.PpSelectionType.ppSelectionText)
                {
                    var textRange = selection.TextRange;
                    PowerPoint.Shape parentShape = null;
                    string fullShapeText = null;
                    object fullShapeContent = null;
                    int parentShapeId = -1;
                    string shapeType = "text";


                    try
                    {
                        _loggingService.LogInformation("Attempting to traverse to parent shape from text selection");

                        // Check if this text selection is actually within a table by looking at the current selection
                        // Sometimes when user clicks on table cell text, PowerPoint reports it as shape selection
                        PowerPoint.Shape tableShape = null;
                        if (selection.ShapeRange?.Count > 0)
                        {
                            var selectedShape = selection.ShapeRange[1];
                            _loggingService.LogInformation($"Found shape in selection range: ID {selectedShape.Id}, HasTable: {selectedShape.HasTable}");

                            // Check if the selected shape has a table, or if its parent has a table
                            if (selectedShape.HasTable == MsoTriState.msoTrue)
                            {
                                tableShape = selectedShape;
                                _loggingService.LogInformation("Selected shape is a table shape");
                            }
                            else
                            {
                                // Check if this shape is part of a table (cell shape)
                                try
                                {
                                    // Look through all shapes on the slide to find tables and check if this shape is a cell
                                    foreach (PowerPoint.Shape slideShape in slide.Shapes)
                                    {
                                        if (slideShape.HasTable == MsoTriState.msoTrue)
                                        {
                                            var table = slideShape.Table;
                                            for (int row = 1; row <= table.Rows.Count; row++)
                                            {
                                                for (int col = 1; col <= table.Columns.Count; col++)
                                                {
                                                    try
                                                    {
                                                        var cell = table.Cell(row, col);
                                                        if (cell.Shape.Id == selectedShape.Id)
                                                        {
                                                            tableShape = slideShape;
                                                            _loggingService.LogInformation($"Selected shape is a table cell, parent table ID: {tableShape.Id}");
                                                            break;
                                                        }
                                                    }
                                                    catch { continue; }
                                                }
                                                if (tableShape != null) break;
                                            }
                                            if (tableShape != null) break;
                                        }
                                    }
                                }
                                catch (Exception ex)
                                {
                                    _loggingService.LogWarning($"Error checking for parent table: {ex.Message}");
                                }
                            }
                        }

                        // If we found a table, process it with cell detection
                        if (tableShape != null)
                        {
                            parentShape = tableShape;
                            parentShapeId = tableShape.Id;
                            shapeType = "table";

                            var table = tableShape.Table;
                            var tableData = ExtractTableDataFastFormatted(table);

                            // Detect which specific cell the user clicked on using the selection
                            var (selectedRow, selectedCol, cellFound) = FindTableCellFromSelection(table, selection);

                            _loggingService.LogInformation($"Table cell detection: Row {selectedRow}, Col {selectedCol}, Found: {cellFound}");

                            // Use the formatted table data directly for frontend compatibility
                            fullShapeContent = tableData;
                        }
                        else
                        {
                            // Fallback to original text range logic for non-table selections
                            // Level 1: TextRange -> TextFrame
                            var textFrame = textRange.Parent as PowerPoint.TextFrame;
                            if (textFrame != null)
                            {
                                _loggingService.LogInformation("Successfully got TextFrame parent");

                                // Level 2: TextFrame -> Shape
                                parentShape = textFrame.Parent as PowerPoint.Shape;
                                if (parentShape != null)
                                {
                                    _loggingService.LogInformation($"Successfully got Shape parent: ID {parentShape.Id}, Type {parentShape.Type}");

                                    parentShapeId = parentShape.Id;
                                    fullShapeText = parentShape.TextFrame.TextRange.Text;

                                    // Determine actual shape type and get full content
                                    if (parentShape.HasTable == MsoTriState.msoTrue)
                                    {
                                        shapeType = "table";
                                        var table = parentShape.Table;
                                        var tableData = ExtractTableDataFastFormatted(table);

                                        // Detect which specific cell the user clicked on
                                        var (selectedRow, selectedCol, cellFound) = FindTableCellFromSelection(table, selection);

                                        _loggingService.LogInformation($"Table cell detection: Row {selectedRow}, Col {selectedCol}, Found: {cellFound}");

                                        // Use the formatted table data directly for frontend compatibility
                                        fullShapeContent = tableData;
                                    }
                                    else if (parentShape.Type == MsoShapeType.msoChart)
                                {
                                    shapeType = "chart";
                                    var chart = parentShape.Chart;
                                    var seriesList = new List<object>();
                                    foreach (PowerPoint.Series series in chart.SeriesCollection())
                                    {
                                        var points = new List<object>();
                                        foreach (PowerPoint.Point point in series.Points())
                                        {
                                            points.Add(point.DataLabel?.Text ?? point.DataLabel?.Formula ?? "");
                                        }
                                        seriesList.Add(new { name = series.Name, values = points });
                                    }
                                    fullShapeContent = new { chartType = chart.ChartType.ToString(), series = seriesList };
                                }
                                    else if (parentShape.HasTextFrame == MsoTriState.msoTrue && parentShape.TextFrame.HasText == MsoTriState.msoTrue)
                                    {
                                        shapeType = "text";
                                        fullShapeContent = fullShapeText;
                                    }
                                    else
                                    {
                                        fullShapeContent = fullShapeText ?? "";
                                    }
                                }
                                else
                                {
                                    _loggingService.LogWarning("TextFrame.Parent is not a Shape");
                                }
                            }
                            else
                            {
                                _loggingService.LogWarning("TextRange.Parent is not a TextFrame");
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _loggingService.LogWarning($"Could not traverse to parent shape: {ex.Message}");
                        fullShapeContent = textRange.Text;
                    }

                    shapes.Add(new
                    {
                        shapeId = parentShapeId,
                        slideId = slide?.SlideID ?? -1,
                        slideIndex = slide?.SlideIndex ?? -1,
                        content = fullShapeContent ?? textRange.Text,
                        shapeType = shapeType
                    });
                }

                return new { slideMetadata, shapes };
            }
            catch (Exception ex)
            {
                _loggingService.LogError("GetSelectedContent failed", ex);
                return new { success = false, message = $"Failed to get selected content: {ex.Message}" };
            }
        }

        public object GetSelectedSlides(List<int> slideIndices = null, List<int> slideIds = null)
        {
            _loggingService.LogInformation("GetSelectedSlides started");
            try
            {
                var presentation = _powerPointService.ActivePresentation;
                if (presentation == null)
                {
                    return new { success = false, message = "No active presentation" };
                }

                var slidesToProcess = new List<PowerPoint.Slide>();
                var slideIdSet = new HashSet<int>(slideIds ?? new List<int>());
                var slideIndexSet = new HashSet<int>(slideIndices ?? new List<int>());

                // If no indices or ids provided, use current slide
                if ((slideIndices == null || slideIndices.Count == 0) && (slideIds == null || slideIds.Count == 0))
                {
                    var current = _powerPointService.CurrentSlide;
                    if (current != null)
                        slidesToProcess.Add(current);
                }
                else
                {
                    for (int i = 1; i <= presentation.Slides.Count; i++)
                    {
                        var slide = presentation.Slides[i];
                        if ((slideIndexSet.Count > 0 && slideIndexSet.Contains(slide.SlideIndex)) ||
                            (slideIdSet.Count > 0 && slideIdSet.Contains(slide.SlideID)))
                        {
                            slidesToProcess.Add(slide);
                        }
                    }
                }

                var result = new List<object>();
                foreach (var slide in slidesToProcess)
                {
                    var slideMeta = new
                    {
                        title = GetSlideTitle(slide),
                        slideIndex = slide.SlideIndex,
                        slideId = slide.SlideID,
                        shapeCount = slide.Shapes.Count
                    };
                    var shapes = new List<object>();
                    foreach (PowerPoint.Shape shape in slide.Shapes)
                    {
                        // Only visible shapes, exclude images (TODO: handle images in future)
                        if (shape.Visible != MsoTriState.msoTrue || shape.Type == MsoShapeType.msoPicture)
                        {
                            // TODO: Handle images in future
                            continue;
                        }
                        var shapeObj = new Dictionary<string, object>
                        {
                            ["type"] = shape.Type.ToString(),
                            ["name"] = shape.Name,
                            ["shapeId"] = shape.Id,
                            ["position"] = new { left = shape.Left, top = shape.Top, width = shape.Width, height = shape.Height },
                            ["zOrder"] = shape.ZOrderPosition,
                            ["rotation"] = shape.Rotation,
                            ["slideIndex"] = slide.SlideIndex
                        };
                        // Table
                        if (shape.HasTable == MsoTriState.msoTrue)
                        {
                            var tableData = ExtractTableDataFastFormatted(shape.Table);
                            shapeObj["content"] = new { data = tableData };
                            shapeObj["formatting"] = new { };
                        }
                        // Chart
                        else if (shape.Type == MsoShapeType.msoChart)
                        {
                            var chart = shape.Chart;
                            var chartType = chart.ChartType.ToString();
                            var seriesList = new List<object>();
                            foreach (PowerPoint.Series series in chart.SeriesCollection())
                            {
                                var points = new List<object>();
                                foreach (PowerPoint.Point point in series.Points())
                                {
                                    points.Add(point.DataLabel?.Text ?? point.DataLabel?.Formula ?? "");
                                }
                                seriesList.Add(new { name = series.Name, values = points });
                            }
                            shapeObj["content"] = new { chartType, series = seriesList };
                            shapeObj["formatting"] = new { /* Add chart formatting extraction if needed */ };
                        }
                        // Text
                        if (shape.HasTextFrame == MsoTriState.msoTrue && shape.TextFrame.HasText == MsoTriState.msoTrue)
                        {
                            var textRange = shape.TextFrame.TextRange;
                            shapeObj["content"] = new { text = textRange.Text };
                            shapeObj["formatting"] = GetDetailedTextFormatting(textRange);
                        }
                        shapes.Add(shapeObj);
                    }
                    result.Add(new { slide = slideMeta, shapes });
                }
                return result;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("GetSelectedSlides failed", ex);
                return new { success = false, message = $"Failed to get selected slides: {ex.Message}" };
            }
        }

        public List<object> GetCurrentSlideTables()
        {
            _loggingService.LogInformation("GetCurrentSlideTables started");
            var tableElements = new List<object>();

            try
            {
                var slide = _powerPointService.CurrentSlide;
                _loggingService.LogInformation($"Slide obtained, shape count: {slide?.Shapes?.Count ?? 0}");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    _loggingService.LogInformation($"Processing shape: {shape.Name} (ID: {shape.Id}, Type: {shape.Type}, HasTable: {shape.HasTable})");

                    if (shape.HasTable == MsoTriState.msoTrue)
                    {
                        try
                        {
                            var table = shape.Table;
                            var tableData = ExtractTableDataFastFormatted(table);

                            // Extract headers (assume first row contains headers)
                            var headers = new List<string>();
                            if (tableData.Count > 0)
                            {
                                foreach (var cell in tableData[0])
                                {
                                    if (cell is Dictionary<string, object> cellDict && cellDict.ContainsKey("text"))
                                    {
                                        headers.Add(cellDict["text"]?.ToString() ?? "");
                                    }
                                    else
                                    {
                                        headers.Add(cell?.ToString() ?? "");
                                    }
                                }
                            }

                            var tableElement = new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                shapeType = "table",
                                slideId = slide?.SlideID ?? -1,
                                slideIndex = slide?.SlideIndex ?? -1,
                                position = new {
                                    left = shape.Left,
                                    top = shape.Top,
                                    width = shape.Width,
                                    height = shape.Height
                                },
                                table = new
                                {
                                    headers = headers,
                                    data = tableData,
                                    rowCount = table.Rows.Count,
                                    columnCount = table.Columns.Count,
                                    // Generate a fingerprint for matching
                                    fingerprint = GenerateTableFingerprint(headers, tableData)
                                }
                            };

                            tableElements.Add(tableElement);
                            _loggingService.LogInformation($"Added table element with {tableData.Count} rows and {headers.Count} columns");
                        }
                        catch (Exception ex)
                        {
                            _loggingService.LogWarning($"Error processing table shape {shape.Id}: {ex.Message}");
                            tableElements.Add(new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                error = true,
                                message = $"Error extracting table: {ex.Message}"
                            });
                        }
                    }
                }

                _loggingService.LogInformation($"GetCurrentSlideTables completed, found {tableElements.Count} table elements");
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in GetCurrentSlideTables", ex);
                tableElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide tables: {ex.Message}"
                });
            }

            return tableElements;
        }

        public List<object> GetSlideTables(int slideIndex)
        {
            _loggingService.LogInformation($"GetSlideTables started for slide {slideIndex}");
            var tableElements = new List<object>();

            try
            {
                var presentation = _powerPointService.ActivePresentation;
                if (presentation == null || slideIndex < 1 || slideIndex > presentation.Slides.Count)
                {
                    _loggingService.LogWarning($"Invalid slide index {slideIndex} or no presentation");
                    return tableElements;
                }

                var slide = presentation.Slides[slideIndex];
                _loggingService.LogInformation($"Slide {slideIndex} obtained, shape count: {slide?.Shapes?.Count ?? 0}");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    _loggingService.LogInformation($"Processing shape: {shape.Name} (ID: {shape.Id}, Type: {shape.Type}, HasTable: {shape.HasTable})");

                    if (shape.HasTable == MsoTriState.msoTrue)
                    {
                        try
                        {
                            var table = shape.Table;
                            var tableData = ExtractTableDataFastFormatted(table);

                            // Extract headers (assume first row contains headers)
                            var headers = new List<string>();
                            if (tableData.Count > 0)
                            {
                                foreach (var cell in tableData[0])
                                {
                                    if (cell is Dictionary<string, object> cellDict && cellDict.ContainsKey("text"))
                                    {
                                        headers.Add(cellDict["text"]?.ToString() ?? "");
                                    }
                                    else
                                    {
                                        headers.Add(cell?.ToString() ?? "");
                                    }
                                }
                            }

                            var tableElement = new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                shapeType = "table",
                                slideId = slide.SlideID,
                                slideIndex = slide.SlideIndex,
                                position = new
                                {
                                    left = shape.Left,
                                    top = shape.Top,
                                    width = shape.Width,
                                    height = shape.Height
                                },
                                table = new
                                {
                                    headers = headers,
                                    data = tableData,
                                    rowCount = table.Rows.Count,
                                    columnCount = table.Columns.Count,
                                    fingerprint = GenerateTableFingerprint(headers, tableData)
                                }
                            };

                            tableElements.Add(tableElement);
                            _loggingService.LogInformation($"Successfully extracted table from shape {shape.Name} with {table.Rows.Count} rows and {table.Columns.Count} columns");
                        }
                        catch (Exception ex)
                        {
                            _loggingService.LogError($"Error extracting table from shape {shape.Name}: {ex.Message}", ex);
                        }
                    }
                }

                _loggingService.LogInformation($"GetSlideTables completed for slide {slideIndex}, found {tableElements.Count} table elements");
            }
            catch (Exception ex)
            {
                _loggingService.LogError($"Error in GetSlideTables for slide {slideIndex}", ex);
                tableElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide tables: {ex.Message}"
                });
            }

            return tableElements;
        }

        public List<object> GetSlideCharts(int slideIndex)
        {
            _loggingService.LogInformation($"GetSlideCharts started for slide {slideIndex}");
            var chartElements = new List<object>();

            try
            {
                var presentation = _powerPointService.ActivePresentation;
                if (presentation == null || slideIndex < 1 || slideIndex > presentation.Slides.Count)
                {
                    _loggingService.LogWarning($"Invalid slide index {slideIndex} or no presentation");
                    return chartElements;
                }

                var slide = presentation.Slides[slideIndex];
                _loggingService.LogInformation($"Slide {slideIndex} obtained, shape count: {slide?.Shapes?.Count ?? 0}");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    _loggingService.LogInformation($"Processing shape: {shape.Name} (ID: {shape.Id}, Type: {shape.Type})");

                    if (shape.Type == MsoShapeType.msoChart)
                    {
                        try
                        {
                            var chart = shape.Chart;
                            var seriesList = new List<object>();
                            var excelData = ExtractChartExcelData(chart);

                            // Safely extract series data with COM error handling
                            try
                            {
                                var seriesCollection = chart.SeriesCollection();
                                if (seriesCollection != null)
                                {
                                    foreach (var seriesObj in seriesCollection)
                                    {
                                        try
                                        {
                                            dynamic series = seriesObj;
                                            var values = new List<object>();

                                            try
                                            {
                                                var points = series.Points();
                                                if (points != null)
                                                {
                                                    foreach (var pointObj in points)
                                                    {
                                                        try
                                                        {
                                                            dynamic point = pointObj;
                                                            string pointValue = "";
                                                            try { pointValue = point.DataLabel?.Text ?? ""; } catch { }
                                                            if (string.IsNullOrEmpty(pointValue))
                                                            {
                                                                try { pointValue = point.DataLabel?.Formula ?? ""; } catch { }
                                                            }
                                                            values.Add(pointValue);
                                                        }
                                                        catch (Exception ex)
                                                        {
                                                            _loggingService.LogWarning($"Error processing chart point: {ex.Message}");
                                                            values.Add("");
                                                        }
                                                    }
                                                }
                                            }
                                            catch (Exception ex)
                                            {
                                                _loggingService.LogWarning($"Error processing series points: {ex.Message}");
                                            }

                                            seriesList.Add(new
                                            {
                                                name = series.Name ?? $"Series {seriesList.Count + 1}",
                                                values = values
                                            });
                                        }
                                        catch (Exception ex)
                                        {
                                            _loggingService.LogWarning($"Error processing series: {ex.Message}");
                                            seriesList.Add(new
                                            {
                                                name = $"Series {seriesList.Count + 1}",
                                                values = new List<string>()
                                            });
                                        }
                                    }
                                }
                            }
                            catch (Exception ex)
                            {
                                _loggingService.LogWarning($"Error accessing chart series collection: {ex.Message}");
                            }

                            // Get chart type and title safely
                            string chartType = "Unknown";
                            string chartTitle = "";
                            try {
                                chartType = chart.ChartType.ToString();
                                chartTitle = chart.ChartTitle?.Text ?? "";
                            } catch { }

                            var chartElement = new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                shapeType = "chart",
                                slideId = slide.SlideID,
                                slideIndex = slide.SlideIndex,
                                position = new
                                {
                                    left = shape.Left,
                                    top = shape.Top,
                                    width = shape.Width,
                                    height = shape.Height
                                },
                                chart = new
                                {
                                    chartType = chartType,
                                    title = chartTitle,
                                    series = seriesList,
                                    excelData = excelData,
                                    fingerprint = GenerateChartFingerprint(chartType, chartTitle, seriesList)
                                }
                            };

                            chartElements.Add(chartElement);
                            _loggingService.LogInformation($"Successfully extracted chart from shape {shape.Name} with {seriesList.Count} series");
                        }
                        catch (Exception ex)
                        {
                            _loggingService.LogError($"Error extracting chart from shape {shape.Name}: {ex.Message}", ex);
                        }
                    }
                }

                _loggingService.LogInformation($"GetSlideCharts completed for slide {slideIndex}, found {chartElements.Count} chart elements");
            }
            catch (Exception ex)
            {
                _loggingService.LogError($"Error in GetSlideCharts for slide {slideIndex}", ex);
                chartElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide charts: {ex.Message}"
                });
            }

            return chartElements;
        }

        public List<object> GetCurrentSlideCharts()
        {
            _loggingService.LogInformation("GetCurrentSlideCharts started");
            var chartElements = new List<object>();

            try
            {
                var slide = _powerPointService.CurrentSlide;
                _loggingService.LogInformation($"Slide obtained, shape count: {slide?.Shapes?.Count ?? 0}");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    _loggingService.LogInformation($"Processing shape: {shape.Name} (ID: {shape.Id}, Type: {shape.Type})");

                    if (shape.Type == MsoShapeType.msoChart)
                    {
                        try
                        {
                            var chart = shape.Chart;
                            var seriesList = new List<object>();
                            var excelData = ExtractChartExcelData(chart);

                            // Safely extract series data with COM error handling
                            try
                            {
                                var seriesCollection = chart.SeriesCollection();
                                if (seriesCollection != null)
                                {
                                    foreach (var seriesObj in seriesCollection)
                                    {
                                        try
                                        {
                                            dynamic series = seriesObj;
                                            var points = new List<object>();

                                            try
                                            {
                                                var pointsCollection = series.Points();
                                                if (pointsCollection != null)
                                                {
                                                    foreach (var pointObj in pointsCollection)
                                                    {
                                                        try
                                                        {
                                                            dynamic point = pointObj;
                                                            string pointValue = "";
                                                            try { pointValue = point.DataLabel?.Text ?? ""; } catch { }
                                                            if (string.IsNullOrEmpty(pointValue))
                                                            {
                                                                try { pointValue = point.DataLabel?.Formula ?? ""; } catch { }
                                                            }
                                                            points.Add(pointValue);
                                                        }
                                                        catch (Exception ex)
                                                        {
                                                            _loggingService.LogWarning($"Error processing chart point: {ex.Message}");
                                                            points.Add("");
                                                        }
                                                    }
                                                }
                                            }
                                            catch (Exception ex)
                                            {
                                                _loggingService.LogWarning($"Error processing chart series points: {ex.Message}");
                                            }

                                            string seriesName = "";
                                            try { seriesName = series.Name ?? ""; } catch { }

                                            seriesList.Add(new { name = seriesName, values = points });
                                        }
                                        catch (Exception ex)
                                        {
                                            _loggingService.LogWarning($"Error processing chart series: {ex.Message}");
                                            seriesList.Add(new { name = "Unknown Series", values = new List<object>() });
                                        }
                                    }
                                }
                            }
                            catch (Exception ex)
                            {
                                _loggingService.LogWarning($"Error accessing chart series collection: {ex.Message}");
                            }

                            string chartType = "Unknown";
                            string chartTitle = "";
                            try {
                                chartType = chart.ChartType.ToString();
                                chartTitle = chart.ChartTitle?.Text ?? "";
                            } catch { }

                            var chartElement = new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                shapeType = "chart",
                                slideId = slide?.SlideID ?? -1,
                                slideIndex = slide?.SlideIndex ?? -1,
                                position = new {
                                    left = shape.Left,
                                    top = shape.Top,
                                    width = shape.Width,
                                    height = shape.Height
                                },
                                chart = new
                                {
                                    chartType = chartType,
                                    title = chartTitle,
                                    series = seriesList,
                                    excelData = excelData,
                                    // Generate a fingerprint for matching
                                    fingerprint = GenerateChartFingerprint(chartType, chartTitle, seriesList)
                                }
                            };

                            chartElements.Add(chartElement);
                            _loggingService.LogInformation($"Added chart element: {chartType} with {seriesList.Count} series");
                        }
                        catch (Exception ex)
                        {
                            _loggingService.LogWarning($"Error processing chart shape {shape.Id}: {ex.Message}");
                            chartElements.Add(new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                error = true,
                                message = $"Error extracting chart: {ex.Message}"
                            });
                        }
                    }
                }

                _loggingService.LogInformation($"GetCurrentSlideCharts completed, found {chartElements.Count} chart elements");
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error in GetCurrentSlideCharts", ex);
                chartElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide charts: {ex.Message}"
                });
            }

            return chartElements;
        }

        private string GenerateTableFingerprint(List<string> headers, List<List<object>> data)
        {
            try
            {
                // Create a simple hash of headers and structure for matching
                var headerString = string.Join("|", headers);
                var structure = $"rows:{data.Count},cols:{headers.Count}";
                var content = headerString + ":" + structure;

                // Simple hash to create fingerprint
                return Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(content))
                    .Substring(0, Math.Min(16, Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(content)).Length));
            }
            catch
            {
                return $"table_{DateTime.Now.Ticks}";
            }
        }

        private string GenerateChartFingerprint(string chartType, string title, List<object> series)
        {
            try
            {
                // Create a simple hash of chart type, title, and series count for matching
                var content = $"{chartType}:{title}:series{series.Count}";

                // Simple hash to create fingerprint
                return Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(content))
                    .Substring(0, Math.Min(16, Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(content)).Length));
            }
            catch
            {
                return $"chart_{DateTime.Now.Ticks}";
            }
        }

        public List<object> GetSlideText(int slideIndex)
        {
            _loggingService.LogInformation($"GetSlideText started for slide {slideIndex}");
            var textElements = new List<object>();

            try
            {
                var presentation = _powerPointService.ActivePresentation;
                if (presentation == null || slideIndex < 1 || slideIndex > presentation.Slides.Count)
                {
                    _loggingService.LogWarning($"Invalid slide index {slideIndex} or no presentation");
                    return textElements;
                }

                var slide = presentation.Slides[slideIndex];
                _loggingService.LogInformation($"Slide {slideIndex} obtained, processing {slide?.Shapes?.Count ?? 0} shapes for text content");

                foreach (PowerPoint.Shape shape in slide.Shapes)
                {
                    try
                    {
                        if (shape.HasTextFrame == MsoTriState.msoTrue && shape.TextFrame.HasText == MsoTriState.msoTrue)
                        {
                            var textRange = shape.TextFrame.TextRange;

                            var textElement = new
                            {
                                shapeId = shape.Id,
                                shapeName = shape.Name,
                                shapeType = shape.Type.ToString(),
                                text = textRange.Text.Trim(),
                                left = shape.Left,
                                top = shape.Top,
                                width = shape.Width,
                                height = shape.Height,
                                paragraphCount = textRange.Paragraphs().Count,
                                characterCount = textRange.Length
                            };

                            textElements.Add(textElement);
                            _loggingService.LogInformation($"Added text shape: {shape.Name} with {textRange.Length} characters");
                        }
                    }
                    catch (Exception ex)
                    {
                        _loggingService.LogWarning($"Error processing text shape {shape.Name}: {ex.Message}");
                    }
                }

                _loggingService.LogInformation($"GetSlideText completed for slide {slideIndex}, found {textElements.Count} text shapes");
            }
            catch (Exception ex)
            {
                _loggingService.LogError($"Error in GetSlideText for slide {slideIndex}", ex);
                textElements.Add(new
                {
                    error = true,
                    message = $"Error extracting slide text: {ex.Message}"
                });
            }

            return textElements;
        }
    }
}
