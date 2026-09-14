export type { AttachedTag } from "../types.js";
// ABOUTME: Type definitions for chat-related interfaces and types
// ABOUTME: Shared across chat components and services for better type safety

import type {
  AttachedTag,
  ChatMessage,
  FileUpload as FileUploadType,
} from "../types.js";

export interface AttachedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  extension: string;
  gcsUrl?: string;
}

export interface AttachmentSummary {
  totalCount: number;
  tagCount: number;
  fileCount: number;
  summaryText: string;
}

export interface TagChatRequest {
  user_text: string;
  tags: TagData[];
  linked_files: LinkedFile[];
}

export interface TagData {
  id: string;
  name: string;
  content: any[];
  slideMetadata?: any;
}

export interface LinkedFile {
  id: string;
  name: string;
  gcsUrl: string;
}

export interface TagChatResponse {
  updated_tags?: UpdatedTag[];
  text_refinements?: TextRefinement[];
}

export interface UpdatedTag {
  name: string;
  content: ContentItem[];
}

export interface ContentItem {
  changes?: ChangeItem[];
}

export interface ChangeItem {
  rowIndex: number;
  columnIndex: number;
  oldValue: string;
  newValue: string;
  reason: string;
}

export interface TextRefinement {
  originalText: string;
  suggestedText: string;
  reasoning: string;
}

export interface MessageProcessingResult {
  success: boolean;
  messages: ChatMessage[];
  error?: string;
}

export interface ConversationState {
  conversationId: string | null;
  conversationTitle: string;
  inputValue: string;
  messages: ChatMessage[];
}

export interface AttachmentState {
  attachedFiles: AttachedFile[];
  attachedTags: AttachedTag[];
  allFiles: any[];
  allTags: any[];
}

export interface RetryContext {
  conversationId: string;
  userMessage: string;
  attachedFiles: FileUploadType[];
  attachedTags: AttachedTag[];
  timestamp: Date;
  error: string;
}
