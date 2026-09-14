// ABOUTME: Feature flags configuration for enabling/disabling application features
// ABOUTME: Centralized place to control experimental or temporary feature toggles

export interface FeatureFlags {
  enableDuplicateFileDetection: boolean;
  enableAdvancedAnalytics: boolean;
  enableExperimentalUI: boolean;
}

export const FEATURE_FLAGS: FeatureFlags = {
  // Temporarily disable duplicate file detection
  enableDuplicateFileDetection: false,

  // Future feature flags
  enableAdvancedAnalytics: false,
  enableExperimentalUI: false,
};

/**
 * Check if a feature flag is enabled
 */
export function isFeatureEnabled(flag: keyof FeatureFlags): boolean {
  return FEATURE_FLAGS[flag];
}

/**
 * Override feature flags at runtime (for testing)
 */
export function setFeatureFlag(
  flag: keyof FeatureFlags,
  enabled: boolean,
): void {
  FEATURE_FLAGS[flag] = enabled;
}
