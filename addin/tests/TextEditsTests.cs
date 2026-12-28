using System.Linq;
using DiamynPowerPointAddIn.Services;
using Xunit;

public class TextEditsTests
{
    [Fact]
    public void LeavesTheLabelCurrencyUnitAndFootnoteInTheirOriginalRuns()
    {
        var changes = TextEdits.Between("Revenue: $100.00m¹", "Revenue: $125.00m¹");
        Assert.Equal((10, 3, "125"), Assert.Single(changes));
    }

    [Fact]
    public void SeparateAmountsDoNotRewriteInterveningWordsOrParagraphMarks()
    {
        var before = "Sales $90\rMargin 18%";
        var changes = TextEdits.Between(before, "Sales $120\rMargin 9%");
        Assert.Equal(new[] { (17, 2, "9"), (7, 2, "120") }, changes);
    }

    [Theory]
    [InlineData("12%", "12%")]
    [InlineData("", "Revenue")]
    [InlineData("Sales", "Net sales")]
    [InlineData("100", "$100.00")]
    [InlineData("£1,200", "£950")]
    [InlineData("10.0% (est.)", "11.2%")]
    [InlineData("Total: 2", "Total: 2 units")]
    [InlineData("Q1\rQ2\rQ3", "Q1\rQ3")]
    [InlineData("📈 Q1", "📊 Q2")]
    public void PatchesReconstructReviewedText(string before, string after)
    {
        var actual = TextEdits.Between(before, after).Aggregate(before, (text, edit) =>
            text.Remove(edit.start, edit.length).Insert(edit.start, edit.value));
        Assert.Equal(after, actual);
    }

    [Fact]
    public void LargeTextBoxesKeepUnchangedEndsWithoutAQuadraticAllocation()
    {
        var prefix = string.Concat(Enumerable.Repeat("label ", 2000));
        var changes = TextEdits.Between(prefix + "100 end", prefix + "120 end");
        Assert.Equal((prefix.Length, 3, "120"), Assert.Single(changes));
    }
}
