using Microsoft.Office.Tools.Ribbon;

namespace DiamynPowerPointAddIn
{
    public partial class DiamynRibbon
    {
        private void btnToggleTaskPane_Click(object sender, RibbonControlEventArgs e)
        {
            Globals.ThisAddIn.ToggleTaskPane();
        }
    }
}
