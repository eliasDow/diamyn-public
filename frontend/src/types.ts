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
    tagChatData?: TagChatSemanticData;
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
  hostRevision?: string;
  shapeId: number;
  shapeName?: string;
  slideId?: number;
  slideIndex?: number;
  originalText: string;
  suggestedText: string;
  confidence?: number;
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

export interface TagChatTableCell {
  rowIndex: number;
  colIndex: number;
  value: string;
  oldValue?: string;
  citation?: string;
}

export interface TagChatTable {
  cells: TagChatTableCell[];
  rowCount: number;
  colCount: number;
  metadata: {
    hostRevision?: string;
    tagName: string;
    slideIndex?: number;
    slideId?: number;
    shapeType?: string;
    shapeId?: number;
  };
}

export interface TagChatChart extends Omit<TagChatTable, "cells"> {
  excelCells: TagChatTableCell[];
}

export interface TagChatSemanticData {
  summary: string;
  tables: TagChatTable[];
  charts: TagChatChart[];
  textRefinements: TextRefinement[];
  schemaVersion: number;
  hasUpdates: boolean;
  updatedTagsCount: number;
  totalChanges: number;
}
