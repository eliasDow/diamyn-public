// ABOUTME: Unit tests for AuthApi authentication service
// ABOUTME: Tests authentication workflows, token management, and auth state

import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorageService } from "../../storage.js";
import { AuthApi } from "../auth.js";
import { ApiCore } from "../core.js";

// Mock dependencies
vi.mock("../../storage.js", () => ({
  StorageService: {
    getAuth: vi.fn(),
    setAuth: vi.fn(),
    clearAuth: vi.fn(),
  },
}));

vi.mock("../core.js", () => ({
  ApiCore: {
    getAuthHeader: vi.fn(),
    clearAuth: vi.fn(),
  },
}));

describe("AuthApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("authenticate", () => {
    it("should create and store auth header from credentials", async () => {
      const credentials = {
        username: "testuser",
        password: "testpass",
      };

      const result = await AuthApi.authenticate(credentials);

      const expectedHeader = `Basic ${btoa("testuser:testpass")}`;
      expect(result).toBe(expectedHeader);
      expect(StorageService.setAuth).toHaveBeenCalledWith(expectedHeader);
    });

    it("should handle special characters in credentials", async () => {
      const credentials = {
        username: "user@domain.com",
        password: "p@ss:w0rd!",
      };

      const result = await AuthApi.authenticate(credentials);

      const expectedHeader = `Basic ${btoa("user@domain.com:p@ss:w0rd!")}`;
      expect(result).toBe(expectedHeader);
      expect(StorageService.setAuth).toHaveBeenCalledWith(expectedHeader);
    });
  });

  describe("getAuthHeader", () => {
    it("should return auth header from ApiCore", async () => {
      const mockHeader = "Bearer token123";
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue(mockHeader);

      const result = await AuthApi.getAuthHeader();

      expect(result).toBe(mockHeader);
      expect(ApiCore.getAuthHeader).toHaveBeenCalled();
    });

    it("should return null when no auth header exists", async () => {
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue(null);

      const result = await AuthApi.getAuthHeader();

      expect(result).toBeNull();
    });
  });

  describe("isAuthenticated", () => {
    it("should return true when auth header exists", async () => {
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue("Bearer token123");

      const result = await AuthApi.isAuthenticated();

      expect(result).toBe(true);
    });

    it("should return false when no auth header exists", async () => {
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue(null);

      const result = await AuthApi.isAuthenticated();

      expect(result).toBe(false);
    });
  });

  describe("clearAuth", () => {
    it("should call ApiCore.clearAuth", () => {
      AuthApi.clearAuth();

      expect(ApiCore.clearAuth).toHaveBeenCalled();
    });
  });

  describe("requireAuth", () => {
    it("should return auth header when authenticated", async () => {
      const mockHeader = "Bearer token123";
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue(mockHeader);

      const result = await AuthApi.requireAuth();

      expect(result).toBe(mockHeader);
    });

    it("should throw error when not authenticated", async () => {
      vi.mocked(ApiCore.getAuthHeader).mockResolvedValue(null);

      await expect(AuthApi.requireAuth()).rejects.toThrow(
        "Authentication required",
      );
    });
  });
});
