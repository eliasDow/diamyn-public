using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Office.Core;
using Newtonsoft.Json.Linq;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn.Services
{
    // A pane belongs to one document window, even when another presentation has focus.
    internal sealed class PowerPointSession
    {
        private readonly PowerPoint.DocumentWindow window;
        private readonly string unsavedId = Guid.NewGuid().ToString("N");
        private readonly string deck;

        public PowerPointSession(PowerPoint.DocumentWindow window)
        {
            this.window = window;
            deck = DeckId();
        }

        private string DeckId()
        {
            var presentation = window.Presentation;
            return string.IsNullOrEmpty(presentation.Path)
                ? unsavedId
                : ShapeSnapshot.Fingerprint(presentation.FullName);
        }

        public bool IsCurrentDeck => DeckId() == deck;

        private void CheckWindow()
        {
            if (window.Application.ActiveWindow != window)
                throw new ReviewException("Return to the presentation where you opened this pane.");
            if (!IsCurrentDeck)
                throw new ReviewException("The presentation was saved under a different name. Reopen the pane and tag the shape again.");
        }

        public object PresentationInfo()
        {
            return new { name = window.Presentation.Name, fileHash = deck };
        }

        public object SelectedContent()
        {
            CheckWindow();
            var selection = window.Selection;
            if (selection.Type != PowerPoint.PpSelectionType.ppSelectionShapes &&
                selection.Type != PowerPoint.PpSelectionType.ppSelectionText)
                throw new ReviewException("Select a table, chart, or text box on a slide.");

            var slide = window.View.Slide as PowerPoint.Slide;
            if (slide == null) throw new ReviewException("Select a slide in Normal view.");

            var shapes = new List<object>();
            foreach (PowerPoint.Shape shape in selection.ShapeRange)
            {
                var kind = Kind(shape);
                if (kind == null) continue;
                string[][] values;
                if (kind == "table") values = ReadTable(shape.Table);
                else if (kind == "chart") values = ChartWorksheet.Read(shape.Chart);
                else values = TextGrid(shape.TextFrame.TextRange.Text);

                var snapshot = new ShapeSnapshot(deck, slide.SlideID, shape.Id, kind, values);
                shapes.Add(new
                {
                    slideId = slide.SlideID,
                    slideIndex = slide.SlideIndex,
                    shapeId = shape.Id,
                    shapeType = kind,
                    hostRevision = snapshot.Revision,
                    content = kind == "text" ? values[0][0] : null,
                    contentRows = kind == "text" ? null : values.Select((row, rowIndex) => new
                    {
                        rowIndex,
                        cells = row.Select((value, columnIndex) => new { columnIndex, value })
                    }),
                    chartType = kind == "chart" ? shape.Chart.ChartType.ToString() : null
                });
            }
            if (shapes.Count == 0) throw new ReviewException("Select a table, chart, or text box.");
            return new
            {
                slideMetadata = new { slideId = slide.SlideID, slideIndex = slide.SlideIndex, title = slide.Name },
                shapes
            };
        }

        private static string Kind(PowerPoint.Shape shape)
        {
            if (shape.HasTable == MsoTriState.msoTrue) return "table";
            if (shape.HasChart == MsoTriState.msoTrue) return "chart";
            if (shape.HasTextFrame == MsoTriState.msoTrue) return "text";
            return null;
        }

        private PowerPoint.Shape FindTarget(int slideId, int shapeId, string kind)
        {
            if (slideId <= 0 || shapeId <= 0)
                throw new ReviewException("Missing slide or shape ID. Tag the shape again.");

            PowerPoint.Slide slide;
            try
            {
                slide = window.Presentation.Slides.FindBySlideID(slideId);
            }
            catch (COMException)
            {
                throw new ReviewException("The tagged slide is unavailable. Refresh the tag.");
            }
            if (slide != null)
                foreach (PowerPoint.Shape shape in slide.Shapes)
                    if (shape.Id == shapeId && Kind(shape) == kind) return shape;

            throw new ReviewException("The tagged shape is unavailable. Tag the shape again.");
        }

        public object Apply(string kind, JObject data)
        {
            CheckWindow();
            var slideId = (int?)data["slideId"] ?? 0;
            var shapeId = (int?)data["shapeId"] ?? 0;
            var revision = (string)data["hostRevision"];
            var shape = FindTarget(slideId, shapeId, kind);
            ShapeSnapshot Snapshot(string[][] values) => new ShapeSnapshot(deck, slideId, shapeId, kind, values);

            if (kind == "text")
            {
                var text = (string)data["text"];
                if (string.IsNullOrWhiteSpace(text)) throw new ReviewException("The replacement text is empty.");
                var range = shape.TextFrame.TextRange;
                var changes = Snapshot(TextGrid(range.Text)).Changes(revision, TextGrid(text));
                if (changes.Count > 0) FormattedText.Update(shape.TextFrame, text);
            }
            else
            {
                var proposed = data["values"]?.ToObject<string[][]>();
                if (kind == "chart")
                    ChartWorksheet.Update(shape.Chart, Snapshot, revision, proposed);
                else
                {
                    var table = shape.Table;
                    var changes = Snapshot(ReadTable(table)).Changes(revision, proposed);
                    for (int row = table.Rows.Count; row < proposed.Length; row++) table.Rows.Add();
                    for (int col = table.Columns.Count; col < proposed[0].Length; col++) table.Columns.Add();
                    foreach (var cell in changes)
                        FormattedText.Update(table.Cell(cell.row + 1, cell.column + 1).Shape.TextFrame, cell.value);
                }
            }
            return new { success = true };
        }

        private static string[][] TextGrid(string text) => new[] { new[] { text } };

        private static string[][] ReadTable(PowerPoint.Table table)
        {
            int rows = table.Rows.Count, columns = table.Columns.Count;
            ShapeSnapshot.ValidateSize(rows, columns);
            var values = new string[rows][];
            for (int row = 0; row < rows; row++)
            {
                values[row] = new string[columns];
                for (int column = 0; column < columns; column++)
                    values[row][column] = table.Cell(row + 1, column + 1).Shape.TextFrame.TextRange.Text;
            }
            return values;
        }
    }
}
