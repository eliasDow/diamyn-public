// ABOUTME: Test setup file for API service tests
// ABOUTME: Global mocks and test utilities for consistent testing environment

import { vi } from "vitest";

// Mock console.log, console.error to reduce noise in tests
global.console = {
  ...console,
  log: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
};

// Mock localStorage for StorageService tests
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
});

// Mock btoa for Basic auth encoding
global.btoa = vi.fn((str: string) => Buffer.from(str).toString("base64"));

// Export mocks for test files to use
export { localStorageMock };
