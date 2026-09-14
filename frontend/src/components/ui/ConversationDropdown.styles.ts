import { css } from "lit";

export const styles = css`
  :host {
    position: relative;
    display: flex;
    justify-content: flex-end;
    width: 100%;
  }

  .dropdown-trigger {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs, 6px);
    padding: var(--spacing-xs, 4px) var(--spacing-sm, 8px);
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--radius-md, 6px);
    cursor: pointer;
    transition: all var(--transition-fast, 0.2s ease);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
    min-width: 0;
    max-width: none;
    font-family: var(--font-family);
  }

  .dropdown-trigger:hover {
    background: var(--gray-50, #f8f9fa);
    border-color: var(--border-light, #e5e7eb);
    color: var(--gray-700, #374151);
  }

  .dropdown-trigger:focus {
    outline: none;
    background: var(--gray-50, #f8f9fa);
    border-color: var(--primary, #667eea);
    box-shadow: 0 0 0 2px rgba(102, 126, 234, 0.1);
  }

  .trigger-content {
    flex: 1;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .trigger-icon {
    width: 14px;
    height: 14px;
    color: var(--gray-400, #9ca3af);
    transition: transform var(--transition-fast, 0.2s ease);
    flex-shrink: 0;
  }

  .trigger-icon.open {
    transform: rotate(180deg);
  }

  .dropdown-menu {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    background: var(--surface, white);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 8px);
    box-shadow: var(--shadow-lg, 0 10px 25px -5px rgba(0, 0, 0, 0.1));
    z-index: 1000;
    max-height: 300px;
    overflow-y: auto;
    margin-top: var(--spacing-xs, 4px);
  }

  .dropdown-menu::-webkit-scrollbar {
    width: 6px;
  }

  .dropdown-menu::-webkit-scrollbar-track {
    background: transparent;
  }

  .dropdown-menu::-webkit-scrollbar-thumb {
    background: var(--gray-300, #d1d5db);
    border-radius: 3px;
  }

  .dropdown-menu::-webkit-scrollbar-thumb:hover {
    background: var(--gray-400, #9ca3af);
  }

  .dropdown-item {
    display: block;
    width: 100%;
    padding: var(--spacing-md, 12px) var(--spacing-lg, 16px);
    text-align: left;
    border: none;
    background: none;
    cursor: pointer;
    transition: background-color var(--transition-fast, 0.2s ease);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-700, #374151);
    border-bottom: 1px solid var(--gray-100, #f3f4f6);
    font-family: var(--font-family);
  }

  .dropdown-item:last-child {
    border-bottom: none;
  }

  .dropdown-item:hover {
    background: var(--gray-50, #f8f9fa);
  }

  .dropdown-item:focus {
    outline: none;
    background: var(--gray-100, #f3f4f6);
  }

  .dropdown-item.current {
    background: var(--primary, #667eea);
    color: var(--white, white);
  }

  .dropdown-item.current:hover {
    background: var(--primary-hover, #5a67d8);
  }

  .item-title {
    font-weight: var(--font-weight-medium, 500);
    margin: 0 0 var(--spacing-xs, 4px) 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item-date {
    font-size: var(--font-size-xs, 0.75rem);
    opacity: 0.7;
    margin: 0;
  }

  .empty-state {
    padding: var(--spacing-xl, 20px);
    text-align: center;
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-sm, 0.875rem);
    font-family: var(--font-family);
  }

  .loading-state {
    padding: var(--spacing-xl, 20px);
    text-align: center;
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-sm, 0.875rem);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-sm, 8px);
    font-family: var(--font-family);
  }

  .loading-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid var(--border-light, #e5e7eb);
    border-top: 2px solid var(--primary, #667eea);
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  .new-conversation-item {
    border-bottom: 2px solid var(--border-light, #e5e7eb);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--primary, #667eea);
    background: var(--primary-50, #f0f4ff);
  }

  .new-conversation-item:hover {
    background: var(--primary-100, #e0e7ff);
  }
`;
