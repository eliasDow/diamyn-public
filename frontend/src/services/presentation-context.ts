// ABOUTME: Service for managing presentation-specific context to prevent data leakage
// ABOUTME: Provides unique identifiers for each PowerPoint window/presentation instance

/**
 * PresentationContextService manages presentation-specific identifiers
 * to isolate state between multiple PowerPoint windows.
 */
export class PresentationContextService {
  private static instance: PresentationContextService;
  private presentationId: string | null = null;
  private presentationName: string | null = null;
  private windowId: string;
  private isWebView2: boolean;

  private constructor() {
    // Detect WebView2 environment
    this.isWebView2 = typeof window.chrome?.webview !== "undefined";

    // Get or generate a persistent window ID
    this.windowId = this.getOrCreateWindowId();

    // For WebView2, try to get presentation info immediately
    if (this.isWebView2) {
      this.tryGetPresentationInfoSync();
    }
  }

  static getInstance(): PresentationContextService {
    if (!PresentationContextService.instance) {
      PresentationContextService.instance = new PresentationContextService();
    }
    return PresentationContextService.instance;
  }

  /**
   * Generate a unique window identifier
   */
  private generateWindowId(): string {
    // Use timestamp + random component for uniqueness
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `win-${timestamp}-${random}`;
  }

  /**
   * Get or create a persistent window ID for this browser tab/window
   * Uses different storage strategies for WebView2 vs browser environments
   */
  private getOrCreateWindowId(): string {
    if (this.isWebView2) {
      return this.getWebView2WindowId();
    } else {
      return this.getBrowserWindowId();
    }
  }

  /**
   * Get window ID for browser environment using sessionStorage
   */
  private getBrowserWindowId(): string {
    const SESSION_WINDOW_ID_KEY = "diamyn-window-id";

    // Try to get existing window ID from sessionStorage
    let windowId = sessionStorage.getItem(SESSION_WINDOW_ID_KEY);

    if (!windowId) {
      // Generate new window ID and store in sessionStorage
      windowId = this.generateWindowId();
      sessionStorage.setItem(SESSION_WINDOW_ID_KEY, windowId);
    } else {
    }

    return windowId;
  }

  /**
   * Get window ID for WebView2 environment using localStorage with presentation context
   */
  private getWebView2WindowId(): string {
    const WEBVIEW2_WINDOW_ID_KEY = "diamyn-webview2-window-id";

    // First, try to get presentation-specific ID if we have presentation info
    const storedPresentationInfo = localStorage.getItem(
      "diamyn-presentation-info",
    );
    if (storedPresentationInfo) {
      try {
        const parsedInfo = JSON.parse(storedPresentationInfo);
        if (parsedInfo.presentationPath || parsedInfo.presentationName) {
          const presentationId =
            parsedInfo.presentationPath || parsedInfo.presentationName;
          // Create a more stable hash from the file path
          const sanitizedId = this.createStableIdFromPath(presentationId);

          return sanitizedId;
        }
      } catch (error) {
        console.warn("Failed to parse stored presentation info:", error);
      }
    }

    // Fallback to localStorage-based window ID for WebView2
    let windowId = localStorage.getItem(WEBVIEW2_WINDOW_ID_KEY);

    if (!windowId) {
      // Generate new window ID and store in localStorage for WebView2
      windowId = this.generateWindowId();
      localStorage.setItem(WEBVIEW2_WINDOW_ID_KEY, windowId);
    } else {
    }

    return windowId;
  }

  /**
   * Create a stable ID from file path that's consistent across reloads
   */
  private createStableIdFromPath(filePath: string): string {
    // Extract filename and create a consistent hash-like ID
    const fileName = filePath.split(/[/\\]/).pop() || filePath;
    const pathHash = filePath.split("").reduce((hash, char) => {
      return ((hash << 5) - hash + char.charCodeAt(0)) & 0x7fffffff;
    }, 0);

    const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9-]/g, "-");
    return `ppt-${sanitizedFileName}-${pathHash.toString(36)}`;
  }

  /**
   * Try to get presentation info synchronously for WebView2 environment
   */
  private tryGetPresentationInfoSync(): void {
    if (!this.isWebView2) return;

    try {
      // Try to get cached presentation info from localStorage
      const storedInfo = localStorage.getItem("diamyn-presentation-info");
      if (storedInfo) {
        const parsedInfo = JSON.parse(storedInfo);
        if (parsedInfo.presentationPath || parsedInfo.presentationName) {
          this.setPresentationContext(
            parsedInfo.presentationPath || parsedInfo.presentationName,
            parsedInfo.presentationName,
          );

          return;
        }
      }

      // If no cached info, we'll wait for COM adapter to provide it
    } catch (error) {
      console.warn("Failed to restore presentation context:", error);
    }
  }

  /**
   * Set presentation context from COM or Office.js
   */
  setPresentationContext(
    presentationId: string | null,
    presentationName?: string,
  ): void {
    this.presentationId = presentationId;
    if (presentationName) {
      this.presentationName = presentationName;
    }

    // For WebView2, cache presentation info in localStorage
    if (this.isWebView2 && presentationId) {
      const presentationInfo = {
        presentationPath: presentationId,
        presentationName: presentationName,
        timestamp: Date.now(),
      };
      localStorage.setItem(
        "diamyn-presentation-info",
        JSON.stringify(presentationInfo),
      );

      // Update window ID to use presentation-based ID
      const stableId = this.createStableIdFromPath(presentationId);
      this.windowId = stableId;
    }
  }

  /**
   * Get the current presentation ID
   * Falls back to window ID if no presentation ID is available
   */
  getPresentationId(): string {
    return this.presentationId || this.windowId;
  }

  /**
   * Get the window ID (always unique per window)
   */
  getWindowId(): string {
    return this.windowId;
  }

  /**
   * Get presentation name if available
   */
  getPresentationName(): string | null {
    return this.presentationName;
  }

  /**
   * Create a storage key with presentation context
   */
  createStorageKey(baseKey: string): string {
    const presentationId = this.getPresentationId();
    return `${baseKey}-${presentationId}`;
  }

  /**
   * Create a cache key with presentation context
   */
  createCacheKey(resource: string, identifier: string): string {
    const presentationId = this.getPresentationId();
    return `${resource}:${identifier}:${presentationId}`;
  }

  /**
   * Check if a storage key belongs to current presentation context
   */
  isCurrentContextKey(key: string): boolean {
    const presentationId = this.getPresentationId();
    return key.endsWith(`-${presentationId}`);
  }

  /**
   * Clean up storage keys for current presentation context
   */
  cleanupPresentationStorage(): void {
    // Clean localStorage
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && this.isCurrentContextKey(key)) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach((key) => {
      localStorage.removeItem(key);
    });

    // Clean sessionStorage
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && this.isCurrentContextKey(key)) {
        sessionKeysToRemove.push(key);
      }
    }

    sessionKeysToRemove.forEach((key) => {
      sessionStorage.removeItem(key);
    });
  }

  /**
   * Reset the presentation context (useful for testing)
   */
  reset(): void {
    this.presentationId = null;
    this.presentationName = null;
    // Window ID is not reset as it should remain constant for the window lifetime
  }
}

// Export singleton instance getter for convenience
export const getPresentationContext = () =>
  PresentationContextService.getInstance();
