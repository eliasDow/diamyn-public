using Microsoft.Office.Core;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn.Services
{
    internal static class FormattedText
    {
        public static void Update(PowerPoint.TextFrame frame, string value)
        {
            var before = frame.TextRange.Text;
            var after = value.Replace("\r\n", "\r").Replace('\n', '\r');
            if (before.Length == 0)
            {
                // New cells inherit the table style from PowerPoint.
                frame.TextRange.Text = after;
                return;
            }

            foreach (var edit in TextEdits.Between(before, after))
            {
                var range = frame.TextRange;
                // Office offsets start at one. Insertion has no original span.
                if (edit.length == 0)
                {
                    if (edit.start == 0) range.InsertBefore(edit.value);
                    else range.Characters(edit.start, 1).InsertAfter(edit.value);
                    continue;
                }

                var target = range.Characters(edit.start + 1, edit.length);
                if (edit.value.Length == 0)
                {
                    target.Delete();
                    continue;
                }

                // Capture values before mutation. A live Font reference would
                // follow the replacement, losing the original run's appearance.
                var source = target.Characters(1, 1).Font;
                var name = source.Name;
                var size = source.Size;
                var bold = source.Bold;
                var italic = source.Italic;
                var underline = source.Underline;
                var baseline = source.BaselineOffset;
                var color = source.Color;
                var rgb = color.RGB;
                bool themed = color.Type == MsoColorType.msoColorTypeScheme;
                var theme = themed ? color.ObjectThemeColor : MsoThemeColorIndex.msoNotThemeColor;
                var brightness = themed ? color.Brightness : 0;

                target.Text = edit.value;
                var font = frame.TextRange.Characters(edit.start + 1, edit.value.Length).Font;
                // Preserve theme inheritance when PowerPoint already matched the style.
                if (font.Name != name) font.Name = name;
                if (font.Size != size) font.Size = size;
                if (font.Bold != bold) font.Bold = bold;
                if (font.Italic != italic) font.Italic = italic;
                if (font.Underline != underline) font.Underline = underline;
                if (font.BaselineOffset != baseline) font.BaselineOffset = baseline;
                var applied = font.Color;
                if (themed && (int)theme > 0)
                {
                    if (applied.Type != MsoColorType.msoColorTypeScheme || applied.ObjectThemeColor != theme)
                        applied.ObjectThemeColor = theme;
                    if (applied.Brightness != brightness) applied.Brightness = brightness;
                }
                else if (applied.RGB != rgb) applied.RGB = rgb;
            }

            if (frame.TextRange.Text != after)
                throw new ReviewException("PowerPoint changed the text during the update. Inspect the slide before retrying.");
        }
    }
}
