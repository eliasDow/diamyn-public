export const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8080",
  TIMEOUT_MS: 360000,
} as const;

export const ENDPOINTS = {
  AUTOCOMPLETE: `${API_CONFIG.BASE_URL}/autocomplete`,
  CONVERSATIONS: `${API_CONFIG.BASE_URL}/conversations`,
  DOWNLOAD: `${API_CONFIG.BASE_URL}/download`,
  GENERATE_UPLOAD_URL: `${API_CONFIG.BASE_URL}/generate-upload-url`,
  TEXT_REFINE: `${API_CONFIG.BASE_URL}/text-refine`,
  TAG_CHAT: `${API_CONFIG.BASE_URL}/tag-chat`,
  USER_WORKSPACES: `${API_CONFIG.BASE_URL}/userWorkspaces`,
} as const;
