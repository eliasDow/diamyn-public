export interface AuthCredentials {
  username: string;
  password: string;
}

export interface AttachedTag {
  id: string;
  name: string;
  associatedFileIds: string[];
  filesExpanded: boolean;
}

export interface ChatMessage {
  role: "user" | "llm";
  content: {
    text: string;
    citations?: Map<string, number> | null;
    textRefinements?: TextRefinement[];
    tagChatData?: TagChatSemanticData; // Semantic data for tag-chat responses
  };
  timestamp?: Date;
  type?: "text" | "file" | "system";
  fileInfo?: {
    name: string;
    size: number;
    type: string;
    extension: string;
    gcsUrl?: string;
  };
  attachedTags?: AttachedTag[];
}

export interface CellData {
  value: string;
  citation: string | null;
}

export interface AutoCompleteResponse {
  suggestions: CellData[][];
}

export interface TextRefinement {
  shapeId: number;
  shapeName?: string; // Optional for tag-chat API compatibility
  slideId?: number; // From tag-chat API
  slideIndex?: number; // From tag-chat API
  originalText: string;
  suggestedText: string;
  confidence?: number; // Optional for tag-chat API compatibility
  reasoning: string;
}

export interface TextRefinementResponse {
  refinements: TextRefinement[];
  summary?: string;
}

export interface ApiResponse {
  suggestions: CellData[][] | string;
  error?: string;
}

export interface FileUpload {
  file: File;
  name: string;
  size: number;
  uploading?: boolean;
  uploaded?: boolean;
  gcsUrl?: string;
  error?: string;
}

export interface TableContext {
  data: string[][];
  selection?: string;
}

export interface ToastOptions {
  message: string;
  type?: "info" | "success" | "error";
  duration?: number;
}

// Semantic data structures for tag-chat storage (Firestore-friendly)
export interface TagChatTableCell {
  rowIndex: number;
  colIndex: number;
  value: string;
  oldValue?: string; // For tracking changes
  citation?: string; // Citation for this cell change
}

export interface TagChatTable {
  cells: TagChatTableCell[]; // Flattened instead of nested arrays
  rowCount: number;
  colCount: number;
  metadata: {
    tagName: string;
    slideIndex?: number;
    slideId?: number;
    shapeType?: string;
    shapeId?: number;
  };
}

export interface TagChatTextDiff {
  oldValue: string;
  newValue: string;
  citation?: string;
  shapeId?: number;
  slideId?: number;
  slideIndex?: number;
}

export interface TagChatChart {
  // Chart-specific fields
  chartType: string;
  // Original series data from COM event
  series?: Array<{
    name: string;
    values: string[];
  }>;
  // Updated series data from API response (stored but not displayed in UI)
  updatedSeries?: Array<{
    name: string;
    values: string[];
    citation?: string;
  }>;
  // Unified table structure (same as TagChatTable) for rendering
  rowCount: number;
  colCount: number;
  seriesCount: number;
  maxPointsPerSeries: number;
  seriesPoints: Array<{
    seriesIndex: number;
    pointIndex: number;
    seriesName: string;
    value: string | number;
    citation?: string;
    oldValue?: string | number;
  }>;
  excelCells: Array<{
    rowIndex: number;
    colIndex: number;
    value: string | number;
    worksheetName: string;
    citation?: string;
    oldValue?: string | number;
  }>;
  excelRowCount: number;
  excelColCount: number;
  worksheetNames: string[];
  ranges: string[];
  metadata: {
    tagName: string;
    slideIndex?: number;
    slideId?: number;
    shapeType?: string;
    shapeId?: number;
    title?: string;
    width?: number;
    height?: number;
    alternativeText?: string;
  };
}

export interface TagChatSemanticData {
  summary: string;
  tables: TagChatTable[];
  charts: TagChatChart[];
  textDiffs: TagChatTextDiff[]; // Text changes with diff data
  textRefinements: TextRefinement[];
  schemaVersion: number;
  hasUpdates: boolean;
  updatedTagsCount: number;
  totalChanges: number;
}
