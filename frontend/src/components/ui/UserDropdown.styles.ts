import { css } from "lit";

export const styles = css`
  :host {
    position: relative;
    display: inline-block;
  }

  .user-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--primary, #4b5563);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: var(--font-weight-medium, 500);
    cursor: pointer;
    border: 2px solid transparent;
    transition: all var(--transition-fast, 0.2s ease);
    user-select: none;
  }

  .user-avatar:hover {
    border-color: var(--gray-200, #e5e7eb);
    transform: scale(1.05);
  }

  .user-avatar.open {
    border-color: var(--primary, #4b5563);
    box-shadow: 0 0 0 2px rgba(75, 85, 99, 0.1);
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    width: 220px;
    max-width: calc(100vw - 24px); /* Ensure it fits on narrow screens */
    background: var(--surface, #ffffff);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 12px);
    box-shadow:
      0 10px 15px -3px rgba(0, 0, 0, 0.1),
      0 4px 6px -2px rgba(0, 0, 0, 0.05);
    z-index: 1000;
    opacity: 0;
    transform: translateY(-8px);
    transition: all var(--transition-fast, 0.2s ease);
    pointer-events: none;
  }

  .dropdown.open {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }

  .dropdown-content {
    padding: var(--spacing-md, 12px);
  }

  .user-info {
    padding-bottom: var(--spacing-md, 12px);
    border-bottom: 1px solid var(--gray-100, #f3f4f6);
    margin-bottom: var(--spacing-md, 12px);
  }

  .user-name {
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: var(--font-weight-medium, 500);
    color: var(--text, #1f2937);
    margin-bottom: var(--spacing-xs, 4px);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-email {
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .logout-btn {
    width: 100%;
    padding: var(--spacing-sm, 8px) var(--spacing-md, 12px);
    background: var(--gray-50, #f9fafb);
    border: 1px solid var(--gray-200, #e5e7eb);
    border-radius: var(--radius-md, 8px);
    color: var(--gray-700, #374151);
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: var(--font-weight-medium, 500);
    cursor: pointer;
    transition: all var(--transition-fast, 0.2s ease);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-xs, 4px);
  }

  .logout-btn:hover {
    background: var(--gray-100, #f3f4f6);
    border-color: var(--gray-300, #d1d5db);
    color: var(--gray-800, #1f2937);
  }

  .logout-btn:active {
    transform: translateY(1px);
  }

  .logout-icon {
    font-size: var(--font-size-sm, 0.875rem);
    opacity: 0.7;
  }

  /* Backdrop to close dropdown */
  .backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    z-index: 999;
    cursor: default;
  }

  /* Responsive adjustments for narrow screens */
  @media (max-width: 400px) {
    .dropdown {
      width: 180px;
      font-size: var(--font-size-xs, 0.75rem);
    }

    .user-name {
      font-size: var(--font-size-xs, 0.75rem);
    }

    .user-email {
      font-size: 0.625rem; /* Even smaller for very narrow screens */
    }

    .logout-btn {
      font-size: var(--font-size-xs, 0.75rem);
      padding: var(--spacing-xs, 6px) var(--spacing-sm, 8px);
    }
  }
`;
