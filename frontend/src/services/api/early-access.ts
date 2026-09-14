// ABOUTME: API service methods for early access code validation and user access status checks.
// ABOUTME: Handles communication with backend early access endpoints and proper error handling.

import { API_CONFIG } from "../../constants.js";
import { ApiCore } from "./core.js";

export interface AccessInfo {
  hasAccess: boolean;
  accessTier: string | null;
  grantedAt: string | null;
  accessCode: string | null;
}

export interface ValidationResult {
  success: boolean;
  message?: string;
  error?: string;
  accessInfo?: AccessInfo;
}

export interface UserAccessStatusResponse {
  success: boolean;
  accessInfo: AccessInfo;
  error?: string;
}

export class EarlyAccessAPI {
  private static readonly BASE_URL = API_CONFIG.BASE_URL;

  /**
   * Validate an early access code for the current user
   */
  static async validateAccessCode(code: string): Promise<ValidationResult> {
    try {
      if (!code || !code.trim()) {
        throw new Error("Access code is required");
      }

      const response = await ApiCore.authenticatedFetch(
        `${this.BASE_URL}/access-codes/validate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ code: code.trim().toUpperCase() }),
          timeout: 10000, // 10 second timeout
        },
      );

      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Access code validation failed:", error);

      // Handle specific error cases
      if (error instanceof Error) {
        if (error.message.includes("429")) {
          throw new Error(
            "Too many validation attempts. Please wait before trying again.",
          );
        }
        if (error.message.includes("400")) {
          throw new Error("Invalid access code format.");
        }
        if (error.message.includes("403")) {
          throw new Error("Access denied. Please check your code.");
        }
        if (error.message.includes("500")) {
          throw new Error("Server error during validation. Please try again.");
        }
      }

      throw error;
    }
  }

  /**
   * Get the current user's early access status
   */
  static async getUserAccessStatus(): Promise<UserAccessStatusResponse> {
    try {
      const response = await ApiCore.authenticatedFetch(
        `${this.BASE_URL}/users/access-status`,
        {
          method: "GET",
          timeout: 5000, // 5 second timeout
        },
      );

      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Failed to get user access status:", error);
      throw error;
    }
  }

  /**
   * Check if the current user has early access (convenience method)
   */
  static async userHasAccess(): Promise<boolean> {
    try {
      const response = await this.getUserAccessStatus();
      return response.success && response.accessInfo.hasAccess;
    } catch (error) {
      console.error("Error checking user access:", error);
      return false;
    }
  }
}

// Create singleton instance for backwards compatibility
export const earlyAccessAPI = EarlyAccessAPI;
