// ABOUTME: Cache management utilities for API responses and optimistic updates
// ABOUTME: Provides centralized caching layer with automatic expiration and pattern-based invalidation

import {
  getApiCache,
  invalidateApiCache,
  invalidateApiCacheByPattern,
  isApiCacheValid,
  setApiCache,
} from "../store.js";

export interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

export class CacheManager {
  private static getCacheKey(type: string, identifier: string): string {
    return `${type}:${identifier}`;
  }

  // Generic cached fetch with optimistic updates
  static async fetchWithCache<T>(
    key: string,
    fetchFn: () => Promise<T>,
    forceRefresh = false,
  ): Promise<T> {
    // Check cache first
    if (!forceRefresh && isApiCacheValid(key)) {
      return getApiCache(key);
    }

    // Fetch fresh data

    try {
      const data = await fetchFn();
      setApiCache(key, data);
      return data;
    } catch (error) {
      console.error(`Failed to fetch ${key}:`, error);
      throw error;
    }
  }

  // Cached data fetchers
  static async getFiles(userWorkspaceId: string, forceRefresh = false) {
    const key = this.getCacheKey("files", userWorkspaceId);
    return this.fetchWithCache(
      key,
      async () => {
        const { fetchFiles } = await import("../api/files.js");
        return fetchFiles(userWorkspaceId);
      },
      forceRefresh,
    );
  }

  static async getTags(userWorkspaceId: string, forceRefresh = false) {
    const key = this.getCacheKey("tags", userWorkspaceId);
    return this.fetchWithCache(
      key,
      async () => {
        const { fetchTags } = await import("../api/tags.js");
        return fetchTags(userWorkspaceId);
      },
      forceRefresh,
    );
  }

  static async getConversations(limit: number = 50, forceRefresh = false) {
    const key = this.getCacheKey("conversations", limit.toString());
    return this.fetchWithCache(
      key,
      async () => {
        const { ConversationsApi } = await import("../api/conversations.js");
        return ConversationsApi.getConversations(limit);
      },
      forceRefresh,
    );
  }

  // Cache invalidation
  static invalidateFiles(userWorkspaceId: string) {
    const key = this.getCacheKey("files", userWorkspaceId);
    invalidateApiCache(key);
  }

  static invalidateTags(userWorkspaceId: string) {
    const key = this.getCacheKey("tags", userWorkspaceId);
    invalidateApiCache(key);
  }

  static invalidateConversations() {
    invalidateApiCacheByPattern("conversations:");
  }

  // Optimistic updates
  static async addTagOptimistically(userWorkspaceId: string, tagData: any) {
    const { addTag, setTags } = await import("../store.js");

    // Add to state immediately for instant UI feedback
    const optimisticTag = {
      ...tagData,
      id: `temp-${Date.now()}`, // Temporary ID
      isOptimistic: true,
    };
    addTag(optimisticTag);

    try {
      // Refresh tags from API in background
      const tags = await this.getTags(userWorkspaceId, true);
      setTags(tags);
    } catch (error) {
      console.error("Failed to refresh tags after optimistic update:", error);
      // Remove optimistic tag on error
      const { removeTag } = await import("../store.js");
      removeTag(optimisticTag.id);
      throw error;
    }
  }

  static async addFileOptimistically(userWorkspaceId: string, fileData: any) {
    const { addFile, setFiles } = await import("../store.js");

    // Add to state immediately for instant UI feedback
    const optimisticFile = {
      ...fileData,
      id: `temp-${Date.now()}`, // Temporary ID
      isOptimistic: true,
    };
    addFile(optimisticFile);

    try {
      // Refresh files from API in background
      const files = await this.getFiles(userWorkspaceId, true);
      setFiles(files);
    } catch (error) {
      console.error("Failed to refresh files after optimistic update:", error);
      // Remove optimistic file on error
      const { removeFile } = await import("../store.js");
      removeFile(optimisticFile.id);
      throw error;
    }
  }

  // Preload data for better UX
  static async preloadContentData(userWorkspaceId: string) {
    if (!userWorkspaceId) return;

    // Preload files and tags in parallel
    const [files, tags] = await Promise.allSettled([
      this.getFiles(userWorkspaceId),
      this.getTags(userWorkspaceId),
    ]);

    // Update state with preloaded data
    const { setFiles, setTags } = await import("../store.js");

    if (files.status === "fulfilled") {
      setFiles(files.value);
    }

    if (tags.status === "fulfilled") {
      setTags(tags.value);
    }
  }
}
