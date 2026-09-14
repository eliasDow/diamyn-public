import { css } from "lit";

export const styles = css`
  :host {
    position: fixed;
    bottom: var(--spacing-lg, 16px);
    left: var(--spacing-lg, 16px);
    z-index: 100;
  }

  /* Move to left side for chat interface to avoid send button */
  :host(.in-chat) {
    bottom: 80px;
    left: var(--spacing-lg, 16px);
    right: auto;
  }

  .indicator {
    background: rgba(255, 255, 255, 0.95);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 8px);
    padding: var(--spacing-sm, 8px) var(--spacing-md, 12px);
    box-shadow: var(--shadow-md, 0 2px 8px rgba(0, 0, 0, 0.1));
    cursor: pointer;
    transition: all var(--transition-fast, 0.2s ease);
    font-size: var(--font-size-xs, 0.75rem);
    display: flex;
    align-items: center;
    gap: var(--spacing-xs, 6px);
    backdrop-filter: blur(8px);
    font-family: var(--font-family);
  }

  .indicator:hover {
    box-shadow: var(--shadow-lg, 0 4px 12px rgba(0, 0, 0, 0.15));
    transform: translateY(-1px);
  }

  .platform-icon {
    font-size: var(--font-size-sm, 0.875rem);
  }

  .platform-text {
    font-weight: var(--font-weight-medium, 500);
    color: var(--text, #374151);
    white-space: nowrap;
  }

  .expand-icon {
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-400, #9ca3af);
    margin-left: var(--spacing-xs, 4px);
  }

  .details-panel {
    position: absolute;
    bottom: 100%;
    left: 0;
    margin-bottom: var(--spacing-sm, 8px);
    background: var(--surface, white);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 8px);
    padding: var(--spacing-lg, 16px);
    box-shadow: var(--shadow-lg, 0 8px 24px rgba(0, 0, 0, 0.1));
    min-width: 280px;
    max-width: 320px;
    opacity: 0;
    visibility: hidden;
    transform: translateY(8px);
    transition: all var(--transition-fast, 0.2s ease);
  }

  .details-panel.show {
    opacity: 1;
    visibility: visible;
    transform: translateY(0);
  }

  .panel-header {
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin-bottom: var(--spacing-sm, 8px);
    font-size: var(--font-size-sm, 0.875rem);
  }

  .panel-subtitle {
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-xs, 0.75rem);
    margin-bottom: var(--spacing-md, 12px);
    line-height: 1.4;
  }

  .feature-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs, 6px);
  }

  .feature-item {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm, 8px);
    font-size: var(--font-size-xs, 0.75rem);
    padding: var(--spacing-xs, 4px) 0;
  }

  .feature-status {
    width: 16px;
    font-size: var(--font-size-xs, 0.75rem);
    text-align: center;
  }

  .feature-status.available {
    color: var(--success, #10b981);
  }

  .feature-status.unavailable {
    color: var(--error, #ef4444);
  }

  .feature-name {
    color: var(--text, #374151);
    flex: 1;
  }

  .upgrade-hint {
    margin-top: var(--spacing-md, 12px);
    padding-top: var(--spacing-md, 12px);
    border-top: 1px solid var(--gray-100, #f3f4f6);
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
    line-height: 1.4;
  }

  .upgrade-hint strong {
    color: var(--text, #374151);
  }

  /* Adjust positioning on small screens */
  @media (max-width: 400px) {
    :host {
      bottom: var(--spacing-sm, 8px);
      left: var(--spacing-sm, 8px);
    }

    :host(.in-chat) {
      bottom: 70px;
      left: var(--spacing-sm, 8px);
    }

    .details-panel {
      min-width: 260px;
      max-width: calc(100vw - 32px);
    }
  }

  /* Hide on very small screens where it would be too cramped */
  @media (max-width: 320px) {
    :host {
      display: none;
    }
  }
`;
