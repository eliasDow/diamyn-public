import type { Tag as ApiTag, TagContent } from "./api/tag-chat.js";
import { map } from "nanostores";

export interface Tag {
  id: string;
  name: string;
  label: string;
  color?: string;
  fileIds: string[];
  createdAt?: string;
  updatedAt?: string;
  created?: string;
  updated?: string;
  content?: TagContent[];
  slideMetadata?: ApiTag["slideMetadata"];
  source?: string;
}

export interface File {
  id: string;
  name: string;
  url: string;
  gcsUrl?: string;
  extension: string;
  size: number;
  created: string;
  updated: string;
  replaced?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  created: string;
  updated: string;
  createdAt: string;
  userId: string;
  messageCount?: number;
}

export interface AppState {
  userWorkspaceId: string | null;
  selectedTab: "chat" | "content";
  tags: Tag[];
  files: File[];
  conversations: Conversation[];
  currentConversationId: string | null;
  currentConversationTitle: string;
  isLoading: boolean;
  selectedFiles: string[];
  filesLoaded: boolean;
}

const initialState: AppState = {
  userWorkspaceId: null,
  selectedTab: "chat",
  tags: [],
  files: [],
  conversations: [],
  currentConversationId: null,
  currentConversationTitle: "New Conversation",
  isLoading: false,
  selectedFiles: [],
  filesLoaded: false,
};

export const appStore = map<AppState>(initialState);

export function setUserWorkspaceId(id: string | null) {
  appStore.set({ ...initialState, userWorkspaceId: id });
}

export const setSelectedTab = (tab: "chat" | "content") => {
  appStore.setKey("selectedTab", tab);
};

export const setConversations = (conversations: Conversation[]) => {
  appStore.setKey("conversations", conversations);
};

export const setCurrentConversation = (
  id: string | null,
  title: string = "New Conversation",
) => {
  appStore.set({
    ...appStore.get(),
    currentConversationId: id,
    currentConversationTitle: title,
  });
};

export const setTags = (tags: Tag[]) => {
  appStore.setKey("tags", tags);
};

export const addTag = (tag: Tag) => {
  appStore.setKey("tags", [...appStore.get().tags, tag]);
};

export const updateTag = (id: string, updates: Partial<Tag>) => {
  const tags = appStore
    .get()
    .tags.map((tag) => (tag.id === id ? { ...tag, ...updates } : tag));
  appStore.setKey("tags", tags);
};

export const removeTag = (id: string) => {
  appStore.setKey(
    "tags",
    appStore.get().tags.filter((tag) => tag.id !== id),
  );
};

export const setFiles = (files: File[]) => {
  appStore.set({ ...appStore.get(), files, filesLoaded: true });
};

export const addFile = (file: File) => {
  appStore.setKey("files", [...appStore.get().files, file]);
};

export const updateFile = (id: string, updates: Partial<File>) => {
  const files = appStore
    .get()
    .files.map((file) => (file.id === id ? { ...file, ...updates } : file));
  appStore.setKey("files", files);
};

export const removeFile = (id: string) => {
  // Subscribers must see the new file list and tag links together.
  const state = appStore.get();
  appStore.set({
    ...state,
    files: state.files.filter((file) => file.id !== id),
    selectedFiles: state.selectedFiles.filter((key) => key !== id),
    tags: state.tags.map((tag) =>
      tag.fileIds?.includes(id)
        ? { ...tag, fileIds: tag.fileIds.filter((key) => key !== id) }
        : tag,
    ),
  });
};

export const setLoading = (loading: boolean) => {
  appStore.setKey("isLoading", loading);
};

export const setSelectedFiles = (files: string[]) => {
  appStore.setKey("selectedFiles", files);
};

export function resetStore() {
  appStore.set(initialState);
}
