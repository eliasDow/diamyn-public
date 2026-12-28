using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json;

namespace DiamynPowerPointAddIn.Services
{
    // Only messages from this exception are safe to display in the task pane.
    internal sealed class ReviewException : Exception
    {
        public ReviewException(string message) : base(message) { }
    }

    internal sealed class ShapeSnapshot
    {
        public string Revision { get; }
        public string[][] Values { get; }

        public ShapeSnapshot(string deck, int slideId, int shapeId, string kind, string[][] values)
        {
            ValidateGrid(values);
            Values = values;
            // Slide order is deliberately absent. Moving a slide preserves its identity.
            Revision = Fingerprint(JsonConvert.SerializeObject(new { deck, slideId, shapeId, kind, values }));
        }

        public static string Fingerprint(string value)
        {
            using (var sha = SHA256.Create())
                return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(value)));
        }

        public static void ValidateSize(int rows, int columns)
        {
            if (rows < 1 || columns < 1 || (long)rows * columns > 10000)
                throw new ReviewException("Select a grid with between 1 and 10,000 cells.");
        }

        private static void ValidateGrid(string[][] grid)
        {
            if (grid == null || grid.Length == 0 || grid[0] == null)
                throw new ReviewException("No values were provided.");
            ValidateSize(grid.Length, grid[0].Length);
            if (grid.Any(row => row == null || row.Length != grid[0].Length ||
                row.Any(value => value == null || value.Length > 10000)))
                throw new ReviewException("Check the row lengths and cell values before updating.");
        }

        // Validate every cell before the first COM write, including a possible resize.
        public List<(int row, int column, string value)> Changes(string revision, string[][] proposed)
        {
            if (revision != Revision)
                throw new ReviewException("The presentation or tagged content changed. Tag it again and refresh the proposal.");

            ValidateGrid(proposed);
            if (proposed.Length < Values.Length || proposed[0].Length < Values[0].Length)
                throw new ReviewException("This update would remove rows or columns.");

            var changes = new List<(int, int, string)>();
            for (int row = 0; row < proposed.Length; row++)
            {
                for (int column = 0; column < proposed[row].Length; column++)
                {
                    var value = proposed[row][column];
                    if (row < Values.Length && column < Values[row].Length && value == Values[row][column])
                        continue;
                    changes.Add((row, column, value));
                }
            }
            return changes;
        }
    }
}
