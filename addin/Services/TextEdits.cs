using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace DiamynPowerPointAddIn.Services
{
    // PowerPoint stores font and paragraph attributes on text runs. Keep matching
    // words, numbers and paragraph marks in place, even when earlier values grow.
    internal static class TextEdits
    {
        private static readonly Regex Tokens = new Regex(
            @"[\p{L}\p{M}]+|\d+|[ \t]+|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]");

        // Return zero-based spans from right to left so offsets survive each write.
        public static IEnumerable<(int start, int length, string value)> Between(string before, string after)
        {
            if (before == after) yield break;

            var left = Tokens.Matches(before).Cast<Match>().ToArray();
            var right = Tokens.Matches(after).Cast<Match>().ToArray();
            int i = left.Length, j = right.Length;
            int oldEnd = before.Length, newEnd = after.Length;

            // Bound the longest common subsequence table for large text boxes.
            // For long rewrites, keep at least the common prefix and suffix.
            if ((long)i * j > 1000000)
            {
                int first = 0;
                while (first < Math.Min(i, j) && left[first].Value == right[first].Value) first++;
                while (i > first && j > first && left[i - 1].Value == right[j - 1].Value)
                {
                    oldEnd = left[--i].Index;
                    newEnd = right[--j].Index;
                }
                int offset = first == 0 ? 0 : left[first - 1].Index + left[first - 1].Length;
                yield return (offset, oldEnd - offset, after.Substring(offset, newEnd - offset));
                yield break;
            }

            var matches = new int[i + 1, j + 1];
            for (int a = 1; a <= i; a++)
                for (int b = 1; b <= j; b++)
                    matches[a, b] = left[a - 1].Value == right[b - 1].Value
                        ? 1 + matches[a - 1, b - 1]
                        : Math.Max(matches[a - 1, b], matches[a, b - 1]);

            while (i > 0 && j > 0)
            {
                var a = left[i - 1];
                var b = right[j - 1];
                if (a.Value != b.Value)
                {
                    if (matches[i - 1, j] >= matches[i, j - 1]) i--;
                    else j--;
                    continue;
                }
                int oldStart = a.Index + a.Length, newStart = b.Index + b.Length;
                if (oldStart != oldEnd || newStart != newEnd)
                    yield return (oldStart, oldEnd - oldStart, after.Substring(newStart, newEnd - newStart));
                oldEnd = a.Index;
                newEnd = b.Index;
                i--;
                j--;
            }
            if (oldEnd != 0 || newEnd != 0)
                yield return (0, oldEnd, after.Substring(0, newEnd));
        }
    }
}
