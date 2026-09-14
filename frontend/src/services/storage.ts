import { getPresentationContext } from "./presentation-context.js";

export class StorageService {
  private static readonly AUTH_KEY = "diamynAuthHeader";
  private static readonly USE_PRESENTATION_ISOLATION = true; // Feature flag for easy rollback

  /**
   * Get a presentation-specific storage key
   */
  private static getWindowSpecificKey(baseKey: string): string {
    if (!this.USE_PRESENTATION_ISOLATION) {
      return baseKey;
    }
    return getPresentationContext().createStorageKey(baseKey);
  }

  static getAuth(): string | null {
    const key = this.getWindowSpecificKey(this.AUTH_KEY);
    const auth = localStorage.getItem(key);

    // Fallback to non-isolated key for backward compatibility
    if (!auth && this.USE_PRESENTATION_ISOLATION) {
      const legacyAuth = localStorage.getItem(this.AUTH_KEY);
      if (legacyAuth) {
        // Migrate to new key format
        this.setAuth(legacyAuth);
        localStorage.removeItem(this.AUTH_KEY);
      }
      return legacyAuth;
    }

    return auth;
  }

  static setAuth(authHeader: string): void {
    const key = this.getWindowSpecificKey(this.AUTH_KEY);
    localStorage.setItem(key, authHeader);
  }

  static clearAuth(): void {
    const key = this.getWindowSpecificKey(this.AUTH_KEY);
    localStorage.removeItem(key);
  }

  static get<T>(key: string): T | null {
    try {
      const windowKey = this.getWindowSpecificKey(key);
      let item = localStorage.getItem(windowKey);

      // Fallback to non-isolated key for backward compatibility
      if (
        !item &&
        this.USE_PRESENTATION_ISOLATION &&
        !key.includes(getPresentationContext().getPresentationId())
      ) {
        item = localStorage.getItem(key);
        if (item) {
          // Migrate to new key format
          this.set(key, JSON.parse(item));
          localStorage.removeItem(key);
        }
      }

      return item ? JSON.parse(item) : null;
    } catch {
      return null;
    }
  }

  static set<T>(key: string, value: T): void {
    try {
      const windowKey = this.getWindowSpecificKey(key);
      localStorage.setItem(windowKey, JSON.stringify(value));
    } catch (error) {
      console.error("Failed to save to localStorage:", error);
    }
  }

  static remove(key: string): void {
    const windowKey = this.getWindowSpecificKey(key);
    localStorage.removeItem(windowKey);
  }

  static clear(): void {
    // Only clear presentation-specific keys, not all localStorage
    if (this.USE_PRESENTATION_ISOLATION) {
      getPresentationContext().cleanupPresentationStorage();
    } else {
      localStorage.clear();
    }
  }

  /**
   * Clear all data for the current presentation context
   */
  static clearPresentationData(): void {
    getPresentationContext().cleanupPresentationStorage();
  }

  /**
   * Check if isolation is enabled
   */
  static isIsolationEnabled(): boolean {
    return this.USE_PRESENTATION_ISOLATION;
  }
}
