// ABOUTME: Authentication API service for login, token management, and auth state
// ABOUTME: Handles Basic auth, token storage, and session management

import type { AuthCredentials } from "../../types.js";
import { StorageService } from "../storage.js";
import { ApiCore } from "./core.js";

export class AuthApi {
  /**
   * Authenticate user with credentials and store auth header
   */
  static async authenticate(credentials: AuthCredentials): Promise<string> {
    const authHeader = `Basic ${btoa(`${credentials.username}:${credentials.password}`)}`;
    StorageService.setAuth(authHeader);
    return authHeader;
  }

  /**
   * Get current authentication header
   */
  static async getAuthHeader(): Promise<string | null> {
    return await ApiCore.getAuthHeader();
  }

  /**
   * Check if user is currently authenticated
   */
  static async isAuthenticated(): Promise<boolean> {
    const authHeader = await this.getAuthHeader();
    return authHeader !== null;
  }

  /**
   * Clear authentication and logout user
   */
  static clearAuth(): void {
    ApiCore.clearAuth();
  }

  /**
   * Require authentication - throws if not authenticated
   */
  static async requireAuth(): Promise<string> {
    const authHeader = await this.getAuthHeader();
    if (!authHeader) {
      throw new Error("Authentication required");
    }
    return authHeader;
  }
}
