import type { Tag as ApiTag, TagContent } from "./api/tag-chat.js";
import { atom, map } from "nanostores";
import { getPresentationContext } from "./presentation-context.js";
import { StorageService } from "./storage.js";

// Types
export interface Tag {
  id: string;
  name: string;
  label: string;
  color?: string;
  fileIds: string[];
  created: string;
  updated: string;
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

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: {
    text: string;
    citations?: Map<string, number> | null;
    textRefinements?: any[];
  };
  timestamp: string;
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

// Store state interface
export interface AppState {
  userWorkspaceId: string | null;
  selectedTab: "chat" | "content";
  tags: Tag[];
  files: File[];
  chatMessages: ChatMessage[];
  conversations: Conversation[];
  currentConversationId: string | null;
  currentConversationTitle: string;
  isLoading: boolean;
  selectedFiles: string[];
  cache: {
    lastApiCall: {
      files: number;
      tags: number;
      conversations: number;
    };
    cacheTimeout: number;
  };
}

// Initial state
const initialState: AppState = {
  userWorkspaceId: null,
  selectedTab: "chat",
  tags: [],
  files: [],
  chatMessages: [],
  conversations: [],
  currentConversationId: null,
  currentConversationTitle: "New Conversation",
  isLoading: false,
  selectedFiles: [],
  cache: {
    lastApiCall: {
      files: 0,
      tags: 0,
      conversations: 0,
    },
    cacheTimeout: 30000, // 30 seconds
  },
};

// Main app store
export const appStore = map<AppState>(initialState);

// Core Actions
export const setUserWorkspaceId = (id: string | null) => {
  appStore.setKey("userWorkspaceId", id);
  persistState();
};

export const setSelectedTab = (tab: "chat" | "content") => {
  appStore.setKey("selectedTab", tab);
  persistState();
};

// Conversation Actions
export const setConversations = (conversations: Conversation[]) => {
  appStore.setKey("conversations", conversations);
  updateCacheTimestamp("conversations");
  persistState();
};

export const addConversation = (conversation: Conversation) => {
  appStore.setKey("conversations", [
    ...appStore.get().conversations,
    conversation,
  ]);
  persistState();
};

export const updateConversation = (
  id: string,
  updates: Partial<Conversation>,
) => {
  const conversations = appStore
    .get()
    .conversations.map((conv) =>
      conv.id === id ? { ...conv, ...updates } : conv,
    );
  appStore.setKey("conversations", conversations);
  persistState();
};

export const removeConversation = (id: string) => {
  appStore.setKey(
    "conversations",
    appStore.get().conversations.filter((conv) => conv.id !== id),
  );
  persistState();
};

export const setCurrentConversation = (
  id: string | null,
  title: string = "New Conversation",
) => {
  appStore.setKey("currentConversationId", id);
  appStore.setKey("currentConversationTitle", title);
  persistState();
};

// Tags
export const setTags = (tags: Tag[]) => {
  appStore.setKey("tags", tags);
  updateCacheTimestamp("tags");
  persistState();
};

export const addTag = (tag: Tag) => {
  appStore.setKey("tags", [...appStore.get().tags, tag]);
  persistState();
};

export const updateTag = (id: string, updates: Partial<Tag>) => {
  const tags = appStore
    .get()
    .tags.map((tag) => (tag.id === id ? { ...tag, ...updates } : tag));
  appStore.setKey("tags", tags);
  persistState();
};

export const removeTag = (id: string) => {
  appStore.setKey(
    "tags",
    appStore.get().tags.filter((tag) => tag.id !== id),
  );
  persistState();
};

// Files
export const setFiles = (files: File[]) => {
  appStore.setKey("files", files);
  updateCacheTimestamp("files");
  persistState();
};

export const addFile = (file: File) => {
  appStore.setKey("files", [...appStore.get().files, file]);
  persistState();
};

export const updateFile = (id: string, updates: Partial<File>) => {
  const files = appStore
    .get()
    .files.map((file) => (file.id === id ? { ...file, ...updates } : file));
  appStore.setKey("files", files);
  persistState();
};

export const removeFile = (id: string) => {
  appStore.setKey(
    "files",
    appStore.get().files.filter((file) => file.id !== id),
  );
  persistState();
};

// Chat
export const setChatMessages = (messages: ChatMessage[]) => {
  appStore.setKey("chatMessages", messages);
  persistState();
};

export const addChatMessage = (message: ChatMessage) => {
  appStore.setKey("chatMessages", [...appStore.get().chatMessages, message]);
  persistState();
};

export const clearChatMessages = () => {
  appStore.setKey("chatMessages", []);
  persistState();
};

// UI
export const setLoading = (loading: boolean) => {
  appStore.setKey("isLoading", loading);
  persistState();
};

export const setSelectedFiles = (files: string[]) => {
  appStore.setKey("selectedFiles", files);
  persistState();
};

// Reset
export const resetStore = () => {
  const storageKey = getWorkspaceStorageKey();
  appStore.set(initialState);
  clearCache();
  StorageService.remove(storageKey);
};

// Selectors (for convenience)
export const $tags = atom(() => appStore.get().tags);
export const $files = atom(() => appStore.get().files);
export const $chatMessages = atom(() => appStore.get().chatMessages);
export const $conversations = atom(() => appStore.get().conversations);
export const $currentConversationId = atom(
  () => appStore.get().currentConversationId,
);
export const $currentConversationTitle = atom(
  () => appStore.get().currentConversationTitle,
);
export const $userWorkspaceId = atom(() => appStore.get().userWorkspaceId);
export const $selectedTab = atom(() => appStore.get().selectedTab);
export const $isLoading = atom(() => appStore.get().isLoading);
export const $selectedFiles = atom(() => appStore.get().selectedFiles);

// Action groups for convenience
export const useTagActions = () => ({
  setTags,
  addTag,
  updateTag,
  removeTag,
});

export const useFileActions = () => ({
  setFiles,
  addFile,
  updateFile,
  removeFile,
});

export const useChatActions = () => ({
  setChatMessages,
  addChatMessage,
  clearChatMessages,
});

export const useConversationActions = () => ({
  setConversations,
  addConversation,
  updateConversation,
  removeConversation,
  setCurrentConversation,
});

// Cache Management
const apiCache = new Map<string, { data: any; timestamp: number }>();

const updateCacheTimestamp = (key: "files" | "tags" | "conversations") => {
  const cache = appStore.get().cache;
  appStore.setKey("cache", {
    ...cache,
    lastApiCall: {
      ...cache.lastApiCall,
      [key]: Date.now(),
    },
  });
};

export const setApiCache = (key: string, data: any) => {
  // Add presentation context to cache keys
  const cacheKey = getPresentationContext().createCacheKey("cache", key);
  apiCache.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });
};

export const getApiCache = (key: string): any | null => {
  // Add presentation context to cache keys
  const cacheKey = getPresentationContext().createCacheKey("cache", key);
  const cached = apiCache.get(cacheKey);
  if (!cached) return null;

  const isExpired =
    Date.now() - cached.timestamp > appStore.get().cache.cacheTimeout;
  if (isExpired) {
    apiCache.delete(cacheKey);
    return null;
  }

  return cached.data;
};

export const isApiCacheValid = (key: string): boolean => {
  // Add presentation context to cache keys
  const cacheKey = getPresentationContext().createCacheKey("cache", key);
  const cached = apiCache.get(cacheKey);
  if (!cached) return false;
  return Date.now() - cached.timestamp <= appStore.get().cache.cacheTimeout;
};

export const invalidateApiCache = (key: string) => {
  // Add presentation context to cache keys
  const cacheKey = getPresentationContext().createCacheKey("cache", key);
  apiCache.delete(cacheKey);
};

export const invalidateApiCacheByPattern = (pattern: string) => {
  const keysToDelete: string[] = [];
  const presentationId = getPresentationContext().getPresentationId();
  for (const key of apiCache.keys()) {
    // Only invalidate keys for current presentation
    if (key.includes(pattern) && key.includes(presentationId)) {
      keysToDelete.push(key);
    }
  }
  keysToDelete.forEach((key) => apiCache.delete(key));
};

export const clearCache = () => {
  // Only clear caches for current presentation
  const presentationId = getPresentationContext().getPresentationId();
  const keysToDelete: string[] = [];
  for (const key of apiCache.keys()) {
    if (key.includes(presentationId)) {
      keysToDelete.push(key);
    }
  }
  keysToDelete.forEach((key) => apiCache.delete(key));
};

// Get workspace-specific storage key with presentation context
const getWorkspaceStorageKey = () => {
  const state = appStore.get();
  const workspaceId = state.userWorkspaceId;
  const baseKey = workspaceId
    ? `diamyn-app-state-${workspaceId}`
    : "diamyn-app-state-default";
  // Storage service will handle adding presentation context
  return baseKey;
};

// Persistence
const persistState = () => {
  try {
    const storageKey = getWorkspaceStorageKey();
    StorageService.set(storageKey, appStore.get());
  } catch (error) {
    console.error("Failed to persist state:", error);
  }
};

export const loadPersistedState = () => {
  try {
    // Try to load from workspace-specific key first, then fall back to default key
    const workspaceKey = getWorkspaceStorageKey();
    let persisted = StorageService.get<AppState>(workspaceKey);

    // If no workspace-specific state exists, try the default key (for backward compatibility)
    if (!persisted && workspaceKey !== "diamyn-app-state-default") {
      persisted = StorageService.get<AppState>("diamyn-app-state");
    }

    if (persisted) {
      // Merge with initial state to handle missing properties
      appStore.set({ ...initialState, ...persisted });
    }
  } catch (error) {
    console.error("Failed to load persisted state:", error);
  }
};

// Load persisted state for a specific workspace
export const loadPersistedStateForWorkspace = (workspaceId: string | null) => {
  try {
    const storageKey = workspaceId
      ? `diamyn-app-state-${workspaceId}`
      : "diamyn-app-state-default";
    const persisted = StorageService.get<AppState>(storageKey);

    if (persisted) {
      // Merge with initial state to handle missing properties, but keep the workspace ID
      appStore.set({
        ...initialState,
        ...persisted,
        userWorkspaceId: workspaceId,
      });
    } else {
      // If no persisted state, reset to initial state with the workspace ID
      appStore.set({ ...initialState, userWorkspaceId: workspaceId });
    }
  } catch (error) {
    console.error("Failed to load persisted state for workspace:", error);
    appStore.set({ ...initialState, userWorkspaceId: workspaceId });
  }
};

// Initialize persisted state on import
loadPersistedState();

// Utility for Lit components
export class StoreMixin {
  private unsubscribe?: () => void;

  protected subscribeToStore<T>(
    selector: (state: AppState) => T,
    callback: (value: T) => void,
  ) {
    this.unsubscribe = appStore.subscribe((state) => {
      const selectedValue = selector(state);
      callback(selectedValue);
    });
  }

  protected unsubscribeFromStore() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = undefined;
    }
  }

  disconnectedCallback() {
    this.unsubscribeFromStore();
  }
}
