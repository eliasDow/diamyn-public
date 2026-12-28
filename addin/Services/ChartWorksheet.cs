using System;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices;
using Excel = Microsoft.Office.Interop.Excel;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn.Services
{
    internal static class ChartWorksheet
    {
        public static string[][] Read(PowerPoint.Chart chart)
        {
            return WithWorksheet(chart, sheet => ReadValues(sheet));
        }

        public static void Update(PowerPoint.Chart chart, Func<string[][], ShapeSnapshot> snapshot,
            string revision, string[][] proposed)
        {
            WithWorksheet(chart, sheet =>
            {
                var before = ReadValues(sheet);
                var changes = snapshot(before).Changes(revision, proposed)
                    .Select(edit => (edit.row, edit.column, value: ChartValues.ToExcel(edit.row, edit.column, edit.value)))
                    .ToArray();

                // Inspect the whole change set before touching the workbook.
                foreach (var change in changes)
                {
                    var cell = (Excel.Range)sheet.Cells[change.row + 1, change.column + 1];
                    try
                    {
                        if ((bool)cell.HasFormula)
                            throw new ReviewException("This update would overwrite a chart formula. Update the workbook directly.");
                    }
                    finally { Marshal.ReleaseComObject(cell); }
                }

                foreach (var change in changes)
                {
                    var cell = (Excel.Range)sheet.Cells[change.row + 1, change.column + 1];
                    try
                    {
                        // Existing points keep their own format. Extend the series
                        // format to new rows without copying values or formulas.
                        if (change.row >= before.Length && before.Length > 1 &&
                            change.column > 0 && change.column < before[0].Length)
                        {
                            var previous = (Excel.Range)sheet.Cells[before.Length, change.column + 1];
                            try { cell.NumberFormat = previous.NumberFormat; }
                            finally { Marshal.ReleaseComObject(previous); }
                        }
                        cell.Value2 = change.value;
                    }
                    finally { Marshal.ReleaseComObject(cell); }
                }

                if (before.Length != proposed.Length || before[0].Length != proposed[0].Length)
                {
                    var range = sheet.Range["A1"].Resize[proposed.Length, proposed[0].Length];
                    try { chart.SetSourceData($"'{sheet.Name.Replace("'", "''")}'!{range.Address}"); }
                    finally { Marshal.ReleaseComObject(range); }
                }
                chart.Refresh();
                return true;
            });
        }

        private static string[][] ReadValues(Excel.Worksheet sheet)
        {
            var range = sheet.UsedRange;
            try
            {
                if (range.Row != 1 || range.Column != 1)
                    throw new ReviewException("Chart data must start at A1.");
                int rows = range.Rows.Count, columns = range.Columns.Count;
                ShapeSnapshot.ValidateSize(rows, columns);
                object data = range.Value2;
                var cells = data as object[,];
                var result = new string[rows][];
                for (int row = 0; row < rows; row++)
                {
                    result[row] = new string[columns];
                    for (int column = 0; column < columns; column++)
                    {
                        object value = cells == null ? data : cells[row + 1, column + 1];
                        result[row][column] = Convert.ToString(value, CultureInfo.InvariantCulture);
                    }
                }
                return result;
            }
            finally { Marshal.ReleaseComObject(range); }
        }

        private static T WithWorksheet<T>(PowerPoint.Chart chart, Func<Excel.Worksheet, T> action)
        {
            var data = chart.ChartData;
            Excel.Workbook book = null;
            Excel.Worksheet sheet = null;
            try
            {
                if (data.IsLinked) throw new ReviewException("Only embedded chart data can be edited.");
                data.Activate();
                book = (Excel.Workbook)data.Workbook;
                if (book.Worksheets.Count != 1)
                    throw new ReviewException("Select a chart with a single embedded worksheet.");
                sheet = (Excel.Worksheet)book.Worksheets[1];
                return action(sheet);
            }
            finally
            {
                // PowerPoint owns the embedded workbook and the Excel application.
                if (sheet != null) Marshal.ReleaseComObject(sheet);
                if (book != null) Marshal.ReleaseComObject(book);
                Marshal.ReleaseComObject(data);
            }
        }
    }
}
