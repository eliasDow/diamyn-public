import { getPresentationContext } from "./presentation-context.js";

export class StorageService {
  private static getWindowSpecificKey(baseKey: string): string {
    return getPresentationContext().createStorageKey(baseKey);
  }

  static get<T>(key: string): T | null {
    try {
      const windowKey = this.getWindowSpecificKey(key);
      let item = localStorage.getItem(windowKey);

      // Fallback to non-isolated key for backward compatibility
      if (
        !item &&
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
}
