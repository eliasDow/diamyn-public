using System;
using System.Collections.Generic;
using System.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;
using Microsoft.Office.Core;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace DiamynPowerPointAddIn.Services
{
    /// <summary>
    /// Implementation of text and shape formatting operations
    /// </summary>
    public class FormattingService : IFormattingService
    {
        private readonly ILoggingService _loggingService;

        public FormattingService(ILoggingService loggingService)
        {
            _loggingService = loggingService ?? throw new ArgumentNullException(nameof(loggingService));
        }

        public object PreserveTableFormatting(dynamic table)
        {
            try
            {
                var formatting = new
                {
                    tableStyle = table.Style?.Name ?? "Default",
                    cellFormatting = new List<List<object>>(),
                    columnWidths = new List<double>(),
                    rowHeights = new List<double>()
                };

                // Extract column widths
                for (int col = 1; col <= table.Columns.Count; col++)
                {
                    try
                    {
                        var cell = table.Cell(1, col);
                        formatting.columnWidths.Add(cell.Shape.Width);
                    }
                    catch
                    {
                        formatting.columnWidths.Add(100.0); // Default width
                    }
                }

                // Extract row heights
                for (int row = 1; row <= table.Rows.Count; row++)
                {
                    try
                    {
                        var cell = table.Cell(row, 1);
                        formatting.rowHeights.Add(cell.Shape.Height);
                    }
                    catch
                    {
                        formatting.rowHeights.Add(30.0); // Default height
                    }
                }

                // Extract cell formatting
                for (int row = 1; row <= table.Rows.Count; row++)
                {
                    var rowFormatting = new List<object>();

                    for (int col = 1; col <= table.Columns.Count; col++)
                    {
                        try
                        {
                            var cell = table.Cell(row, col);
                            var cellShape = cell.Shape;

                            rowFormatting.Add(new
                            {
                                row = row - 1,
                                column = col - 1,
                                textFormatting = GetDetailedTextFormatting(cellShape.TextFrame.TextRange),
                                cellBackground = GetShapeFillColor(cellShape),
                                cellBorder = GetShapeLineColor(cellShape)
                            });
                        }
                        catch
                        {
                            rowFormatting.Add(new
                            {
                                row = row - 1,
                                column = col - 1,
                                error = "Could not read cell formatting"
                            });
                        }
                    }

                    formatting.cellFormatting.Add(rowFormatting);
                }

                return formatting;
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error preserving table formatting", ex);
                return null;
            }
        }

        public void ApplyFormattingPreservation(dynamic table, object originalFormatting)
        {
            try
            {
                _loggingService.LogInformation("Applying preserved formatting to table");

                if (originalFormatting == null) return;

                // Use dynamic to access the preserved formatting
                dynamic formatting = originalFormatting;

                // Apply table style if available
                if (formatting.tableStyle != null && formatting.tableStyle != "Default")
                {
                    try
                    {
                        // Apply table style - this would need to be implemented based on PowerPoint's table styles
                        _loggingService.LogInformation($"Applying table style: {formatting.tableStyle}");
                    }
                    catch (Exception styleEx)
                    {
                        _loggingService.LogError("Could not apply table style", styleEx);
                    }
                }

                // Apply column widths if available
                if (formatting.columnWidths != null)
                {
                    try
                    {
                        for (int col = 1; col <= Math.Min(table.Columns.Count, formatting.columnWidths.Count); col++)
                        {
                            var cell = table.Cell(1, col);
                            cell.Shape.Width = formatting.columnWidths[col - 1];
                        }
                        _loggingService.LogInformation("Applied column widths");
                    }
                    catch (Exception widthEx)
                    {
                        _loggingService.LogError("Could not apply column widths", widthEx);
                    }
                }

                // Apply row heights if available
                if (formatting.rowHeights != null)
                {
                    try
                    {
                        for (int row = 1; row <= Math.Min(table.Rows.Count, formatting.rowHeights.Count); row++)
                        {
                            var cell = table.Cell(row, 1);
                            cell.Shape.Height = formatting.rowHeights[row - 1];
                        }
                        _loggingService.LogInformation("Applied row heights");
                    }
                    catch (Exception heightEx)
                    {
                        _loggingService.LogError("Could not apply row heights", heightEx);
                    }
                }

                // Apply cell formatting if available
                if (formatting.cellFormatting != null)
                {
                    try
                    {
                        for (int row = 0; row < Math.Min(table.Rows.Count, formatting.cellFormatting.Count); row++)
                        {
                            var rowFormatting = formatting.cellFormatting[row];
                            for (int col = 0; col < Math.Min(table.Columns.Count, rowFormatting.Count); col++)
                            {
                                var cell = table.Cell(row + 1, col + 1);
                                var cellFormatting = rowFormatting[col];

                                // Apply text formatting
                                ApplyCellTextFormatting(cell, cellFormatting);

                                // Apply cell background if available
                                if (cellFormatting.cellBackground != null)
                                {
                                    ApplyCellBackground(cell, cellFormatting.cellBackground);
                                }

                                // Apply cell border if available
                                if (cellFormatting.cellBorder != null)
                                {
                                    ApplyCellBorder(cell, cellFormatting.cellBorder);
                                }
                            }
                        }
                        _loggingService.LogInformation("Applied cell formatting");
                    }
                    catch (Exception cellEx)
                    {
                        _loggingService.LogError("Could not apply cell formatting", cellEx);
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying formatting preservation", ex);
            }
        }

        public void ApplyTextFormattingPreservation(dynamic textRange, object originalFormatting, string newText)
        {
            try
            {
                _loggingService.LogInformation("Applying preserved text formatting");

                if (originalFormatting == null) return;

                // Use dynamic to access the preserved formatting
                dynamic formatting = originalFormatting;

                // Apply character-level formatting if available
                if (formatting.characterFormats != null)
                {
                    try
                    {
                        var characterFormats = formatting.characterFormats.ToList();
                        var newTextLength = newText.Length;
                        var originalLength = characterFormats.Count;

                        for (int i = 0; i < newTextLength && i < textRange.Length; i++)
                        {
                            try
                            {
                                var formatIndex = Math.Min(i, originalLength - 1);
                                if (formatIndex >= 0 && formatIndex < characterFormats.Count)
                                {
                                    var charFormat = characterFormats[formatIndex];
                                    var charRange = textRange.Characters(i + 1, 1);
                                    var font = charRange.Font;

                                    // Apply font properties
                                    if (charFormat.fontName != null)
                                        font.Name = charFormat.fontName.ToString();
                                    if (charFormat.fontSize != null)
                                        font.Size = (float)charFormat.fontSize.ToObject<double>();
                                    if (charFormat.bold != null)
                                        font.Bold = charFormat.bold.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                                    if (charFormat.italic != null)
                                        font.Italic = charFormat.italic.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                                    if (charFormat.underline != null)
                                        font.Underline = charFormat.underline.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                                    if (charFormat.superscript != null)
                                        font.Superscript = charFormat.superscript.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                                    if (charFormat.subscript != null)
                                        font.Subscript = charFormat.subscript.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;

                                    // Apply text color if available
                                    if (charFormat.color != null)
                                    {
                                        ApplyColorToFont(font, charFormat.color);
                                    }
                                }
                            }
                            catch (Exception charEx)
                            {
                                _loggingService.LogError($"Error applying character formatting at index {i}", charEx);
                            }
                        }
                        _loggingService.LogInformation("Applied character-level formatting");
                    }
                    catch (Exception charEx)
                    {
                        _loggingService.LogError("Error applying character formatting", charEx);
                    }
                }

                // Apply paragraph-level formatting if available
                if (formatting.paragraphFormats != null)
                {
                    try
                    {
                        var paragraphFormats = formatting.paragraphFormats.ToList();

                        for (int p = 1; p <= textRange.Paragraphs().Count && p <= paragraphFormats.Count; p++)
                        {
                            try
                            {
                                var paragraph = textRange.Paragraphs(p, 1);
                                var paraFormat = paragraphFormats[p - 1];
                                var paragraphFormat = paragraph.ParagraphFormat;

                                // Apply paragraph properties
                                if (paraFormat.alignment != null)
                                {
                                    PowerPoint.PpParagraphAlignment alignmentEnum;
                                    if (Enum.TryParse<PowerPoint.PpParagraphAlignment>(paraFormat.alignment.ToString(), out alignmentEnum))
                                        paragraphFormat.Alignment = alignmentEnum;
                                }
                                if (paraFormat.indentLevel != null)
                                    paragraph.IndentLevel = paraFormat.indentLevel.ToObject<int>();
                                if (paraFormat.spaceAfter != null)
                                    paragraphFormat.SpaceAfter = (float)paraFormat.spaceAfter.ToObject<double>();
                                if (paraFormat.spaceBefore != null)
                                    paragraphFormat.SpaceBefore = (float)paraFormat.spaceBefore.ToObject<double>();

                                // Apply bullet formatting if available
                                if (paraFormat.bulletType != null && paraFormat.bulletType.ToString() != "None")
                                {
                                    try
                                    {
                                        paragraphFormat.Bullet.Type = PowerPoint.PpBulletType.ppBulletUnnumbered;
                                        if (paraFormat.bulletCharacter != null)
                                            paragraphFormat.Bullet.Character = paraFormat.bulletCharacter.ToObject<int>();
                                        if (paraFormat.bulletFont != null)
                                            paragraphFormat.Bullet.Font.Name = paraFormat.bulletFont.ToString();
                                    }
                                    catch (Exception bulletEx)
                                    {
                                        _loggingService.LogError("Error applying bullet formatting", bulletEx);
                                    }
                                }
                            }
                            catch (Exception paraEx)
                            {
                                _loggingService.LogError($"Error applying paragraph formatting at index {p}", paraEx);
                            }
                        }
                        _loggingService.LogInformation("Applied paragraph-level formatting");
                    }
                    catch (Exception paraEx)
                    {
                        _loggingService.LogError("Error applying paragraph formatting", paraEx);
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying text formatting preservation", ex);
            }
        }

        public void ApplyFormattingToTextRange(dynamic textRange, object formatContext, string newText)
        {
            try
            {
                var formatData = JsonConvert.SerializeObject(formatContext);
                var formatObj = JToken.Parse(formatData);
                var charFormats = formatObj["characterFormats"];
                var paraFormats = formatObj["paragraphFormats"];
                if (charFormats == null || paraFormats == null)
                {
                    return; // No valid formatting data
                }
                var characterFormats = charFormats.ToList();
                var paragraphFormats = paraFormats.ToList();

                var newTextLength = newText.Length;
                var originalLength = characterFormats.Count;

                for (int i = 0; i < newTextLength && i < textRange.Length; i++)
                {
                    try
                    {
                        var formatIndex = Math.Min(i, originalLength - 1);
                        if (formatIndex >= 0 && formatIndex < characterFormats.Count)
                        {
                            var charFormat = characterFormats[formatIndex];
                            var charRange = textRange.Characters(i + 1, 1);
                            var fontName = charFormat["fontName"];
                            if (fontName != null)
                                charRange.Font.Name = fontName.ToString();
                            var fontSize = charFormat["fontSize"];
                            if (fontSize != null)
                                charRange.Font.Size = (float)fontSize.ToObject<double>();
                            var bold = charFormat["bold"];
                            if (bold != null)
                                charRange.Font.Bold = bold.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                            var italic = charFormat["italic"];
                            if (italic != null)
                                charRange.Font.Italic = italic.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                            var underline = charFormat["underline"];
                            if (underline != null)
                                charRange.Font.Underline = underline.ToObject<bool>() ? MsoTriState.msoTrue : MsoTriState.msoFalse;
                        }
                    }
                    catch { }
                }

                for (int p = 1; p <= textRange.Paragraphs().Count && p <= paragraphFormats.Count; p++)
                {
                    try
                    {
                        var paragraph = textRange.Paragraphs(p, 1);
                        var paraFormat = paragraphFormats[p - 1];
                        var alignment = paraFormat["alignment"];
                        if (alignment != null)
                        {
                            if (Enum.TryParse<PowerPoint.PpParagraphAlignment>(alignment.ToString(), out var alignmentEnum))
                                paragraph.ParagraphFormat.Alignment = alignmentEnum;
                        }
                        var indentLevel = paraFormat["indentLevel"];
                        if (indentLevel != null)
                            paragraph.IndentLevel = indentLevel.ToObject<int>();
                        var spaceAfter = paraFormat["spaceAfter"];
                        if (spaceAfter != null)
                            paragraph.ParagraphFormat.SpaceAfter = (float)spaceAfter.ToObject<double>();
                        var spaceBefore = paraFormat["spaceBefore"];
                        if (spaceBefore != null)
                            paragraph.ParagraphFormat.SpaceBefore = (float)spaceBefore.ToObject<double>();
                    }
                    catch { }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Formatting application failed", ex);
            }
        }

        public object GetColorInfo(dynamic color)
        {
            try
            {
                return new
                {
                    rgb = color.RGB,
                    type = color.Type.ToString(),
                    objectThemeColor = color.ObjectThemeColor.ToString()
                };
            }
            catch
            {
                return new { rgb = -1, type = "Unknown", objectThemeColor = "Unknown" };
            }
        }

        public object GetShapeFillColor(dynamic shape)
        {
            try
            {
                if (shape.Fill.Visible == MsoTriState.msoTrue)
                {
                    return new
                    {
                        visible = true,
                        type = shape.Fill.Type.ToString(),
                        foregroundColor = GetColorInfo(shape.Fill.ForeColor),
                        backgroundColor = GetColorInfo(shape.Fill.BackColor)
                    };
                }
                return new { visible = false };
            }
            catch
            {
                return new { visible = false, error = "Could not read fill color" };
            }
        }

        public object GetShapeLineColor(dynamic shape)
        {
            try
            {
                if (shape.Line.Visible == MsoTriState.msoTrue)
                {
                    return new
                    {
                        visible = true,
                        weight = shape.Line.Weight,
                        foregroundColor = GetColorInfo(shape.Line.ForeColor),
                        backgroundColor = GetColorInfo(shape.Line.BackColor)
                    };
                }
                return new { visible = false };
            }
            catch
            {
                return new { visible = false, error = "Could not read line color" };
            }
        }

        public object GetTextFormatting(dynamic textRange)
        {
            try
            {
                return new
                {
                    fontName = textRange.Font.Name,
                    fontSize = textRange.Font.Size,
                    bold = textRange.Font.Bold == MsoTriState.msoTrue,
                    italic = textRange.Font.Italic == MsoTriState.msoTrue,
                    underline = textRange.Font.Underline == MsoTriState.msoTrue,
                    color = GetColorInfo(textRange.Font.Color)
                };
            }
            catch
            {
                return new { error = "Could not read text formatting" };
            }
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
                            color = GetColorInfo(font.Color),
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

        private void ApplyCellTextFormatting(PowerPoint.Cell cell, dynamic cellFormatting)
        {
            try
            {
                var textRange = cell.Shape.TextFrame.TextRange;
                var font = textRange.Font;

                if (cellFormatting.textFormatting != null)
                {
                    var textFormat = cellFormatting.textFormatting;

                    // Apply font properties
                    if (textFormat.fontName != null)
                        font.Name = textFormat.fontName;

                    if (textFormat.fontSize != null)
                        font.Size = textFormat.fontSize;

                    if (textFormat.bold != null)
                        font.Bold = textFormat.bold ? MsoTriState.msoTrue : MsoTriState.msoFalse;

                    if (textFormat.italic != null)
                        font.Italic = textFormat.italic ? MsoTriState.msoTrue : MsoTriState.msoFalse;

                    if (textFormat.underline != null)
                        font.Underline = textFormat.underline ? MsoTriState.msoTrue : MsoTriState.msoFalse;

                    // Apply text color if available
                    if (textFormat.textColor != null)
                    {
                        ApplyColorToFont(font, textFormat.textColor);
                    }
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying cell text formatting", ex);
            }
        }

        private void ApplyCellBackground(PowerPoint.Cell cell, dynamic backgroundInfo)
        {
            try
            {
                var shape = cell.Shape;

                if (backgroundInfo.rgb != null)
                {
                    var fill = shape.Fill;
                    fill.ForeColor.RGB = backgroundInfo.rgb;
                    fill.Visible = MsoTriState.msoTrue;
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying cell background", ex);
            }
        }

        private void ApplyCellBorder(PowerPoint.Cell cell, dynamic borderInfo)
        {
            try
            {
                var shape = cell.Shape;

                if (borderInfo != null && borderInfo.visible == true)
                {
                    var line = shape.Line;
                    line.Visible = MsoTriState.msoTrue;

                    if (borderInfo.weight != null)
                    {
                        line.Weight = borderInfo.weight;
                    }

                    if (borderInfo.foregroundColor != null && borderInfo.foregroundColor.rgb != null)
                    {
                        line.ForeColor.RGB = borderInfo.foregroundColor.rgb;
                    }
                }
                else if (borderInfo != null && borderInfo.visible == false)
                {
                    shape.Line.Visible = MsoTriState.msoFalse;
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying cell border", ex);
            }
        }

        private void ApplyColorToFont(PowerPoint.Font font, dynamic colorInfo)
        {
            try
            {
                if (colorInfo.rgb != null)
                {
                    font.Color.RGB = colorInfo.rgb;
                }
            }
            catch (Exception ex)
            {
                _loggingService.LogError("Error applying color to font", ex);
            }
        }
    }
}
