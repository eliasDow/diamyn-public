using System;
using System.Globalization;
using System.Text.RegularExpressions;

namespace DiamynPowerPointAddIn.Services
{
    internal static class ChartValues
    {
        private static readonly Regex Amount = new Regex(
            @"^[+-]?(?:(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]*)?|\.[0-9]+)$");

        public static object ToExcel(int row, int column, string value)
        {
            // Keep series headings and category labels literal, including leading
            // zeros and characters which Excel would interpret as formulas.
            if (row == 0 || column == 0) return "'" + value;

            var text = value.Trim();
            if (!Amount.IsMatch(text) ||
                !double.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var number) ||
                double.IsInfinity(number))
                throw new ReviewException("Chart series values must be finite numbers.");
            return number;
        }
    }
}
