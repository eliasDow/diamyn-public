using DiamynPowerPointAddIn.Services;
using Xunit;

public class ShapeSnapshotTests
{
    private static ShapeSnapshot Table(string amount = "100") =>
        new ShapeSnapshot("deck", 256, 7, "table", new[] { new[] { "Revenue", amount } });

    [Theory]
    [InlineData("other", 256, 7, "table")]
    [InlineData("deck", 257, 7, "table")]
    [InlineData("deck", 256, 8, "table")]
    [InlineData("deck", 256, 7, "chart")]
    public void IdenticalValuesDoNotAuthorizeAnotherTarget(string deck, int slide, int shape, string kind)
    {
        var tagged = Table();
        var actual = new ShapeSnapshot(deck, slide, shape, kind, tagged.Values);
        Assert.Throws<ReviewException>(() => actual.Changes(tagged.Revision, Table("120").Values));
    }

    [Fact]
    public void RejectsMissingOrStaleVersions()
    {
        var actual = Table("110");
        Assert.Throws<ReviewException>(() => actual.Changes(null, Table("120").Values));
        Assert.Throws<ReviewException>(() => actual.Changes(Table().Revision, Table("120").Values));
    }

    [Fact]
    public void WritesOnlyChangedAndAppendedCells()
    {
        var table = Table();
        var changes = table.Changes(table.Revision, new[] {
            new[] { "Revenue", "120" }, new[] { "Costs", "0" }
        });
        Assert.Equal(new[] { (0, 1, "120"), (1, 0, "Costs"), (1, 1, "0") }, changes);
        Assert.Empty(table.Changes(table.Revision, table.Values));
    }

    [Fact]
    public void RejectsInvalidOrShrinkingGridsBeforeAnyWrite()
    {
        var table = Table();
        foreach (var invalid in new[] {
            new string[0][], new[] { new[] { "100" } },
            new[] { new[] { "Revenue", "100" }, new[] { "Costs" } },
            new[] { new string[10001] }
        })
            Assert.Throws<ReviewException>(() => table.Changes(table.Revision, invalid));
    }
}
