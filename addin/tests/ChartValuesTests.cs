using DiamynPowerPointAddIn.Services;
using Xunit;

public class ChartValuesTests
{
    [Theory]
    [InlineData(0, 2, "2025")]
    [InlineData(1, 0, "007")]
    [InlineData(2, 0, "=1+1")]
    public void HeadersAndCategoriesRemainLiteral(int row, int column, string label)
    {
        Assert.Equal("'" + label, ChartValues.ToExcel(row, column, label));
    }

    [Theory]
    [InlineData("-1,240.50", -1240.5)]
    [InlineData("0.182", 0.182)]
    public void SeriesValuesRemainNumeric(string value, double expected)
    {
        Assert.Equal(expected, ChartValues.ToExcel(1, 1, value));
    }

    [Theory]
    [InlineData("1,20")]
    [InlineData("=1+1")]
    [InlineData("Infinity")]
    [InlineData("18%")]
    public void RejectsAmbiguousSeriesValues(string value)
    {
        Assert.Throws<ReviewException>(() => ChartValues.ToExcel(1, 1, value));
    }
}
