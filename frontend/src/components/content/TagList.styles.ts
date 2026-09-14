import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }
  .tag-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tag-item {
    background: var(--surface);
    border-radius: var(--radius-sm);
    padding: var(--spacing-sm) var(--spacing-md);
    margin-bottom: var(--spacing-xs);
    border: 1px solid var(--border);
    transition:
      background var(--transition-fast),
      border-color var(--transition-fast);
    cursor: pointer;
    user-select: none;
  }
  .tag-item:hover,
  .tag-item:focus-within {
    background: var(--gray-100);
    border-color: var(--primary);
  }
  .tag-item.drag-over {
    background: var(--primary-light);
    border-color: var(--primary);
  }
  .tag-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .tag-name {
    font-weight: 500;
    color: var(--text);
    font-size: var(--font-size-base);
    flex: 1;
    margin-right: var(--spacing-sm);
  }
  .tag-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    opacity: 0;
    transition: opacity var(--transition-fast);
  }
  .tag-item:hover .tag-actions {
    opacity: 1;
  }
  .tag-action-btn {
    background: none;
    border: none;
    color: var(--gray-500);
    cursor: pointer;
    font-size: 14px;
    padding: 2px 4px;
    border-radius: var(--radius-sm);
    transition:
      background var(--transition-fast),
      color var(--transition-fast);
  }
  .tag-action-btn:hover {
    background: var(--gray-100);
    color: var(--primary);
  }
  .tag-content {
    margin-top: var(--spacing-sm);
    padding-top: var(--spacing-sm);
    border-top: 1px solid var(--border-light);
  }
  .linked-files {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
  }
  .linked-file {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-xs) var(--spacing-sm);
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
  }
  .tag-content-section {
    margin-top: var(--spacing-sm);
    padding: var(--spacing-sm);
    background: var(--gray-25);
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-light);
  }
  .content-header {
    font-weight: 500;
    color: var(--text);
    margin-bottom: var(--spacing-xs);
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
  }
  .content-source {
    background: var(--primary);
    color: var(--white);
    font-size: var(--font-size-xs);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: 500;
  }
  .slide-info {
    background: var(--gray-100);
    padding: var(--spacing-xs);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
    margin-bottom: var(--spacing-xs);
  }
  .content-items {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
  }
  .content-item {
    padding: var(--spacing-xs);
    background: var(--white);
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-light);
    font-size: var(--font-size-sm);
  }
  .unlink-btn {
    background: none;
    border: none;
    color: var(--gray-400);
    cursor: pointer;
    padding: 2px;
    border-radius: var(--radius-sm);
    transition: color var(--transition-fast);
  }
  .unlink-btn:hover {
    color: var(--error);
  }
  .add-tag-row {
    display: flex;
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-md);
  }
  .add-tag-input {
    flex: 1;
    padding: var(--spacing-xs, 4px) var(--spacing-sm, 8px);
    border: 1px solid var(--border-light, #d1d5db);
    border-radius: var(--radius-sm, 3px);
    font-size: var(--font-size-sm, 0.875rem);
    font-family: var(--font-family);
    background: var(--surface, #fff);
    color: var(--text, #23272e);
  }
  .add-tag-btn {
    background: var(--primary, #234075);
    color: var(--white, #fff);
    border: none;
    border-radius: var(--radius-sm, 3px);
    padding: var(--spacing-xs, 4px) var(--spacing-md, 12px);
    font-size: var(--font-size-sm, 0.875rem);
    cursor: pointer;
    font-weight: var(--font-weight-medium, 500);
    transition: background
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
    font-family: var(--font-family);
  }
  .add-tag-btn:hover {
    background: var(--primary-hover, #1a2e4f);
  }
  .tag-selection-btn {
    background: var(--success, #198155);
    color: var(--white, #fff);
    border: none;
    border-radius: var(--radius-sm, 3px);
    padding: var(--spacing-xs, 4px) var(--spacing-md, 12px);
    font-size: var(--font-size-sm, 0.875rem);
    cursor: pointer;
    font-weight: var(--font-weight-medium, 500);
    transition: background
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
    font-family: var(--font-family);
  }
  .tag-selection-btn:hover {
    background: var(--success-hover, #166534);
  }
  .edit-tag-input {
    flex: 1;
    padding: var(--spacing-xs, 2px) var(--spacing-sm, 6px);
    border: 1px solid var(--border-light, #d1d5db);
    border-radius: var(--radius-sm, 3px);
    font-size: var(--font-size-sm, 0.875rem);
    margin-right: var(--spacing-xs, 2px);
    font-family: var(--font-family);
    background: var(--surface, #fff);
    color: var(--text, #23272e);
  }
`;
