// ABOUTME: Central export file for state management services
// ABOUTME: Provides unified access to all state-related functionality

export {
  $chatMessages,
  $conversations,
  $currentConversationId,
  $currentConversationTitle,
  $files,
  $isLoading,
  $selectedFiles,
  $selectedTab,
  // Selectors
  $tags,
  $userWorkspaceId,
  // Component utilities
  StoreMixin,
  addChatMessage,
  addConversation,
  addFile,
  addTag,
  // Core store
  appStore,
  clearCache,
  clearChatMessages,
  getApiCache,
  invalidateApiCache,
  invalidateApiCacheByPattern,
  isApiCacheValid,
  // Persistence
  loadPersistedState,
  removeConversation,
  removeFile,
  removeTag,
  resetStore,
  // Cache utilities
  setApiCache,
  setChatMessages,
  setConversations,
  setCurrentConversation,
  setFiles,
  setLoading,
  setSelectedFiles,
  setSelectedTab,
  setTags,
  // Actions
  setUserWorkspaceId,
  updateConversation,
  updateFile,
  updateTag,
  useChatActions,
  useConversationActions,
  useFileActions,
  // Action groups
  useTagActions,
  // Types
  type AppState,
  type ChatMessage,
  type Conversation,
  type File,
  type Tag,
} from "../store.js";
export { CacheManager } from "./cache.js";
