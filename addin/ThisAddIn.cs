using System;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using MsoCTPDockPosition = Microsoft.Office.Core.MsoCTPDockPosition;
using Microsoft.Office.Tools;
using PowerPoint = Microsoft.Office.Interop.PowerPoint;

namespace DiamynPowerPointAddIn
{
    public partial class ThisAddIn
    {
        private void InternalStartup()
        {
            Startup += (sender, args) => Application.PresentationClose += RemovePanes;
            Shutdown += (sender, args) => Application.PresentationClose -= RemovePanes;
        }

        private void RemovePanes(PowerPoint.Presentation presentation)
        {
            foreach (var pane in CustomTaskPanes.Cast<CustomTaskPane>().ToArray())
            {
                var window = pane.Window as PowerPoint.DocumentWindow;
                if (window == null || window.Presentation == presentation)
                    CustomTaskPanes.Remove(pane);
            }
        }

        internal void ToggleTaskPane()
        {
            try
            {
                var window = Application.ActiveWindow;
                if (window == null) return;

                var pane = CustomTaskPanes.Cast<CustomTaskPane>()
                    .FirstOrDefault(item => item.Window == window);
                if (pane != null)
                {
                    if (((DiamynTaskPane)pane.Control).IsCurrentDeck)
                    {
                        pane.Visible = !pane.Visible;
                        return;
                    }
                    // Save As changed the workspace associated with this window.
                    CustomTaskPanes.Remove(pane);
                }

                pane = CustomTaskPanes.Add(new DiamynTaskPane(window), "Diamyn", window);
                pane.DockPosition = MsoCTPDockPosition.msoCTPDockPositionRight;
                pane.Width = 400;
                pane.Visible = true;
            }
            catch (COMException)
            {
                MessageBox.Show("Open a presentation in Normal view and try again.", "Diamyn");
            }
        }
    }
}
