// ABOUTME: Configuration constants for Office integration services
// ABOUTME: Centralized configuration to avoid magic numbers and improve maintainability

export const OFFICE_CONFIG = {
  // Timeouts
  COM_MESSAGE_TIMEOUT: 20000, // 10 seconds
  OFFICE_READY_TIMEOUT: 2000, // 2 seconds

  // Loading states
  LOADING_MIN_DURATION: 500, // Minimum duration to show loading (avoid flash)
  LOADING_PROGRESS_INTERVAL: 100, // Progress update interval

  // Retry logic
  MAX_RETRY_ATTEMPTS: 3,
  RETRY_DELAY_BASE: 1000, // Base delay for exponential backoff

  // Platform detection
  CAPABILITY_CHECK_TIMEOUT: 5000,

  // Event handling
  EVENT_DEBOUNCE_DELAY: 250,

  // Table operations
  MAX_TABLE_SIZE: 1000, // Max rows × columns
  MAX_CELL_LENGTH: 10000, // Max characters per cell

  // Text operations
  MAX_TEXT_LENGTH: 50000, // Max text insertion length

  // Error messages
  MESSAGES: {
    COM_NOT_AVAILABLE: "COM add-in not available",
    COM_TIMEOUT: "COM operation timed out",
    COM_CONNECTION_FAILED: "Failed to connect to COM add-in",
    OFFICE_JS_NOT_AVAILABLE: "Office.js not available",
    OFFICE_JS_TIMEOUT: "Office.js initialization timed out",
    BROWSER_FALLBACK: "Browser mode - limited features available",
    TABLE_TOO_LARGE: "Table exceeds maximum size limit",
    TEXT_TOO_LONG: "Text exceeds maximum length limit",
    INVALID_OPERATION: "Invalid operation for current platform",
    UNKNOWN_ERROR: "An unknown error occurred",
  },

  // Platform capabilities
  PLATFORM_FEATURES: {
    "windows-com": {
      hasFormatting: true,
      hasTableSupport: true,
      hasSelectionSupport: true,
      hasEventSupport: true,
      hasShapeManipulation: true,
    },
    "office-js": {
      hasFormatting: false,
      hasTableSupport: true,
      hasSelectionSupport: true,
      hasEventSupport: false,
      hasShapeManipulation: false,
    },
    browser: {
      hasFormatting: false,
      hasTableSupport: false,
      hasSelectionSupport: false,
      hasEventSupport: false,
      hasShapeManipulation: false,
    },
  },

  // Badge display text
  PLATFORM_BADGES: {
    "windows-com": "🖥️ Windows (Full Features)",
    "office-js": "🍎 Mac/Web (Standard Features)",
    browser: "🌐 Browser (Limited Features)",
  } as const,
};

export type PlatformFeatures =
  (typeof OFFICE_CONFIG.PLATFORM_FEATURES)[keyof typeof OFFICE_CONFIG.PLATFORM_FEATURES];
export type PlatformBadge =
  (typeof OFFICE_CONFIG.PLATFORM_BADGES)[keyof typeof OFFICE_CONFIG.PLATFORM_BADGES];
