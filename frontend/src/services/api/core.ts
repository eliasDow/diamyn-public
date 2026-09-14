// ABOUTME: Core API utilities for authentication, retries, error handling, and base fetch operations
// ABOUTME: Shared infrastructure used by all domain-specific API services

import { API_CONFIG } from "../../constants.js";
import { StorageService } from "../storage.js";
import { HttpError, fetchWithTimeout, requireSuccess, retry } from "./http.js";

export interface ApiRequestOptions extends RequestInit {
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number;
}

export class ApiCore {
  static async getAuthHeader(
    forceRefresh: boolean = false,
  ): Promise<string | null> {
    // First check if user is authenticated with Firebase
    const { AuthService } = await import("../auth.js");
    const authService = AuthService.getInstance();
    const isAuthenticated = authService.isAuthenticated();

    if (isAuthenticated) {
      // For Firebase users, get Bearer token (fresh if requested)
      const token = forceRefresh
        ? await authService.getFreshIdToken()
        : await authService.getIdToken();
      const authHeader = token ? `Bearer ${token}` : null;

      // Clear any cached Basic auth that might interfere
      const cachedAuth = StorageService.getAuth();
      if (cachedAuth && cachedAuth.startsWith("Basic ")) {
        StorageService.clearAuth();
      }

      // Cache the Bearer token
      if (authHeader && authHeader.startsWith("Bearer ")) {
        StorageService.setAuth(authHeader);
      }

      return authHeader;
    }

    // For non-Firebase users, try cached auth (Basic auth for admin operations)
    const cachedAuth = StorageService.getAuth();
    if (cachedAuth && cachedAuth.startsWith("Basic ")) {
      return cachedAuth;
    }

    return null;
  }

  static clearAuth(): void {
    StorageService.clearAuth();
  }

  /**
   * Convert errors to user-friendly messages
   */
  static getUserFriendlyError(error: unknown): string {
    if (error instanceof Error) {
      const message =
        `${error instanceof HttpError ? error.status : ""} ${error.message}`.toLowerCase();

      // Network errors
      if (message.includes("network") || message.includes("fetch")) {
        return "Connection failed. Please check your internet connection and try again.";
      }

      // Timeout errors
      if (message.includes("timeout") || message.includes("abort")) {
        return "Request timed out. Please try again.";
      }

      // Authentication errors
      if (message.includes("authentication") || message.includes("401")) {
        return "Authentication failed. Please log in again.";
      }

      // Server errors
      if (message.includes("500") || message.includes("server")) {
        return "Server error. Please try again in a few moments.";
      }

      // Rate limiting
      if (message.includes("429") || message.includes("rate")) {
        return "Too many requests. Please wait a moment and try again.";
      }

      // File upload errors
      if (message.includes("upload") || message.includes("file")) {
        return "File upload failed. Please try again.";
      }
    }

    return "Something went wrong. Please try again.";
  }

  static retryOperation<T>(
    operation: () => Promise<T>,
    maxRetries = 0,
    delayMs = 1000,
  ): Promise<T> {
    return retry(operation, maxRetries, delayMs);
  }

  static authenticatedFetch(
    url: string,
    options: ApiRequestOptions = {},
  ): Promise<Response> {
    return this.request(url, options, true);
  }

  static baseFetch(
    url: string,
    options: ApiRequestOptions = {},
  ): Promise<Response> {
    return this.request(url, options, false);
  }

  private static async request(
    url: string,
    options: ApiRequestOptions,
    authenticated: boolean,
  ): Promise<Response> {
    const {
      timeout = API_CONFIG.TIMEOUT_MS,
      maxRetries = 0,
      retryDelay = 1000,
      ...init
    } = options;
    try {
      return await retry(
        async () => {
          const headers = new Headers(init.headers);
          headers.set("ngrok-skip-browser-warning", "true");
          const token = authenticated ? await this.getAuthHeader() : null;
          if (authenticated && !token)
            throw new HttpError(401, "Authentication required");
          if (token) headers.set("Authorization", token);

          const send = () =>
            fetchWithTimeout(url, { ...init, headers }, timeout);
          let response = await send();
          if (authenticated && response.status === 401) {
            const freshToken = await this.getAuthHeader(true);
            if (freshToken && freshToken !== token) {
              headers.set("Authorization", freshToken);
              response = await send();
            }
            if (response.status === 401) this.clearAuth();
          }
          return requireSuccess(response);
        },
        maxRetries,
        retryDelay,
      );
    } catch (cause) {
      const error = new Error(this.getUserFriendlyError(cause));
      Object.defineProperty(error, "cause", { value: cause });
      throw error;
    }
  }
}
