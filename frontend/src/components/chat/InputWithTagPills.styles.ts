import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
  }

  .input-card {
    width: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    padding: var(--spacing-4);
    display: flex;
    flex-direction: column;
    gap: var(--spacing-3);
    box-sizing: border-box;
    transition: border-color var(--transition-fast);
  }

  .input-card:focus-within {
    border-color: var(--gray-400);
  }

  .attached-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-2);
    margin-bottom: var(--spacing-2);
    min-height: 0;
  }

  .attached-tag-pill {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-1);
    padding: var(--spacing-1) var(--spacing-3);
    background: var(--gray-100);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--radius-full);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    box-sizing: border-box;
    cursor: pointer;
    transition: all var(--transition-fast);
    height: 24px;
  }

  .attached-tag-pill:hover {
    background: var(--gray-200);
    border-color: var(--gray-300);
  }

  .attached-tag-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 120px;
  }

  .remove-tag-btn {
    width: 14px;
    height: 14px;
    border: none;
    background: var(--gray-300);
    color: var(--white);
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    flex-shrink: 0;
    transition: background var(--transition-fast);
  }

  .remove-tag-btn:hover {
    background: var(--gray-500);
  }

  .tag-search-section {
    width: 100%;
    box-sizing: border-box;
    overflow: hidden;
  }

  .tag-search-input {
    width: 100%;
    padding: var(--spacing-2) var(--spacing-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-sm);
    margin-bottom: var(--spacing-3);
    background: var(--surface);
    box-sizing: border-box;
    max-width: 100%;
    transition: border-color var(--transition-fast);
  }

  .tag-search-input:focus {
    outline: none;
    border-color: var(--gray-400);
  }

  .available-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-2);
    margin-bottom: var(--spacing-3);
    width: 100%;
    box-sizing: border-box;
  }

  .show-more-btn {
    width: 100%;
    padding: var(--spacing-2) var(--spacing-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--surface);
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
    cursor: pointer;
    transition: all var(--transition-fast);
    margin-bottom: var(--spacing-3);
    box-sizing: border-box;
    max-width: 100%;
  }

  .show-more-btn:hover {
    background: var(--gray-50);
    color: var(--text);
  }

  .available-tag-pill {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-full);
    padding: var(--spacing-1) var(--spacing-3);
    cursor: pointer;
    transition: all var(--transition-fast);
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-1);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    height: 24px;
    white-space: nowrap;
    box-sizing: border-box;
  }

  .available-tag-pill:hover {
    border-color: var(--gray-300);
    background: var(--gray-50);
  }

  .available-tag-name {
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .available-tag-meta {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .input-wrapper {
    display: flex;
    align-items: flex-end;
    gap: var(--spacing-3);
    min-height: 40px;
  }

  .input-field {
    flex: 1;
    border: none;
    outline: none;
    font-size: var(--font-size-base);
    line-height: var(--line-height-normal);
    color: var(--text);
    background: transparent;
    font-family: inherit;
    resize: none;
    min-height: 20px;
    max-height: 120px;
    padding: 0;
  }

  .input-field::placeholder {
    color: var(--text-muted);
  }

  .input-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    flex-shrink: 0;
  }

  .action-btn {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: var(--radius-lg);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all var(--transition-fast);
    flex-shrink: 0;
  }

  .attach-btn {
    background: transparent;
    color: var(--text-muted);
  }

  .attach-btn:hover:not(:disabled) {
    background: var(--gray-100);
    color: var(--text);
  }

  .send-btn {
    background: var(--gray-600);
    color: var(--white);
  }

  .send-btn:hover:not(:disabled) {
    background: var(--gray-700);
  }

  .send-btn.needs-tag {
    border: 2px solid var(--warning-400, #fbbf24);
    animation: pulse-warning 2s infinite;
  }

  @keyframes pulse-warning {
    0%,
    100% {
      border-color: var(--warning-400, #fbbf24);
      box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.4);
    }
    50% {
      border-color: var(--warning-500, #f59e0b);
      box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.1);
    }
  }

  .action-btn:disabled {
    background: transparent;
    color: var(--text-muted);
    cursor: not-allowed;
    opacity: 0.5;
  }

  .tag-requirement-notice {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    padding: var(--spacing-3);
    background: var(--warning-50, #fef3c7);
    border: 1px solid var(--warning-200, #fde68a);
    border-radius: var(--radius-lg);
    color: var(--warning-800, #92400e);
    font-size: var(--font-size-sm);
    margin-top: var(--spacing-2);
  }

  .notice-icon {
    flex-shrink: 0;
    color: var(--warning-600, #d97706);
  }

  .empty-state {
    padding: var(--spacing-3);
    text-align: center;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
    font-style: italic;
  }

  @media (max-width: 480px) {
    .available-tags {
      grid-template-columns: 1fr;
    }

    .input-card {
      padding: var(--space-3, 12px);
    }

    .attached-tag-name {
      max-width: 100px;
    }
  }
`;
