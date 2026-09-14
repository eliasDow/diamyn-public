namespace DiamynPowerPointAddIn
{
    partial class DiamynRibbon : Microsoft.Office.Tools.Ribbon.RibbonBase
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        public DiamynRibbon()
            : base(Globals.Factory.GetRibbonFactory())
        {
            InitializeComponent();
        }

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Component Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
            this.tab1 = this.Factory.CreateRibbonTab();
            this.diamynGroup = this.Factory.CreateRibbonGroup();
            this.btnToggleTaskPane = this.Factory.CreateRibbonButton();
            this.btnGetSlideText = this.Factory.CreateRibbonButton();
            this.btnDetectTables = this.Factory.CreateRibbonButton();
            this.btnAnalyzeFormatting = this.Factory.CreateRibbonButton();
            this.btnUploadSlideData = this.Factory.CreateRibbonButton();
            this.tab1.SuspendLayout();
            this.diamynGroup.SuspendLayout();
            this.SuspendLayout();
            //
            // tab1
            //
            this.tab1.ControlId.ControlIdType = Microsoft.Office.Tools.Ribbon.RibbonControlIdType.Office;
            this.tab1.ControlId.OfficeId = "TabHome";
            this.tab1.Groups.Add(this.diamynGroup);
            this.tab1.Label = "TabHome";
            this.tab1.Name = "tab1";
            //
            // diamynGroup
            //
            this.diamynGroup.Items.Add(this.btnToggleTaskPane);
            this.diamynGroup.Items.Add(this.btnGetSlideText);
            this.diamynGroup.Items.Add(this.btnDetectTables);
            this.diamynGroup.Items.Add(this.btnAnalyzeFormatting);
            this.diamynGroup.Items.Add(this.btnUploadSlideData);
            this.diamynGroup.Label = "Diamyn";
            this.diamynGroup.Name = "diamynGroup";
            //
            // btnToggleTaskPane
            //
            this.btnToggleTaskPane.Label = "Launch Assistant";
            this.btnToggleTaskPane.Image = global::DiamynPowerPointAddIn.Properties.Resources.diamyn_logo;
            this.btnToggleTaskPane.Name = "btnToggleTaskPane";
            this.btnToggleTaskPane.ControlSize = Microsoft.Office.Core.RibbonControlSize.RibbonControlSizeLarge;
            this.btnToggleTaskPane.ShowImage = true;
            this.btnToggleTaskPane.ShowLabel = true;
            this.btnToggleTaskPane.Click += new Microsoft.Office.Tools.Ribbon.RibbonControlEventHandler(this.btnToggleTaskPane_Click);

            //
            // DiamynRibbon
            //
            this.Name = "DiamynRibbon";
            this.RibbonType = "Microsoft.PowerPoint.Presentation";
            this.Tabs.Add(this.tab1);
            this.Load += new Microsoft.Office.Tools.Ribbon.RibbonUIEventHandler(this.DiamynRibbon_Load);
            this.tab1.ResumeLayout(false);
            this.tab1.PerformLayout();
            this.diamynGroup.ResumeLayout(false);
            this.diamynGroup.PerformLayout();
            this.ResumeLayout(false);

        }

        #endregion

        internal Microsoft.Office.Tools.Ribbon.RibbonTab tab1;
        internal Microsoft.Office.Tools.Ribbon.RibbonGroup diamynGroup;
        internal Microsoft.Office.Tools.Ribbon.RibbonButton btnToggleTaskPane;
        internal Microsoft.Office.Tools.Ribbon.RibbonButton btnGetSlideText;
        internal Microsoft.Office.Tools.Ribbon.RibbonButton btnDetectTables;
        internal Microsoft.Office.Tools.Ribbon.RibbonButton btnAnalyzeFormatting;
        internal Microsoft.Office.Tools.Ribbon.RibbonButton btnUploadSlideData;
    }
}
