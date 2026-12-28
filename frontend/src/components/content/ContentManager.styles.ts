import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
    font-family: var(--font-family);
    height: 100%;
    isolation: isolate;
    overflow: hidden;
  }

  .content-manager {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: var(--spacing-4);
    background: var(--background);
    gap: var(--spacing-4);
  }

  .link-hint {
    color: var(--text-secondary);
    margin: 0 0 10px;
    font-size: var(--font-size-xs);
  }

  .content-body {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: var(--spacing-4);
    min-height: 0;
    isolation: isolate;
  }

  .tags-section,
  .files-section {
    background: var(--surface);
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-sm);
    padding: var(--spacing-4);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex: 1;
    min-height: 0;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--spacing-3);
    padding-bottom: var(--spacing-2);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }

  .section-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
  }

  .create-tag-btn {
    background: var(--primary);
    color: var(--white);
    border: none;
    border-radius: var(--radius-md);
    padding: var(--spacing-2) var(--spacing-3);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: background-color var(--transition-fast);
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    font-family: var(--font-family);
  }

  .create-tag-btn:hover {
    background: var(--primary-dark);
  }

  .section-title {
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0;
  }

  .section-content {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
  }

  .section-content::-webkit-scrollbar {
    width: 6px;
  }

  .section-content::-webkit-scrollbar-track {
    background: transparent;
  }

  .section-content::-webkit-scrollbar-thumb {
    background: var(--border, #e2e8f0);
    border-radius: 3px;
  }

  .section-content::-webkit-scrollbar-thumb:hover {
    background: var(--text-secondary, #64748b);
  }

  .tags-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: var(--space-2, 8px);
  }

  .tag-card {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: 9px;
    min-width: 0;
  }
  .tag-card.drag-over {
    border-color: var(--primary);
    background: var(--primary-100);
  }
  .tag-card button {
    background: none;
    border: none;
    padding: 4px 0;
    font: inherit;
    color: var(--primary);
    cursor: pointer;
  }
  .tag-card button:hover {
    text-decoration: underline;
  }
  .tag-card .tag-title,
  .tag-edit-input {
    box-sizing: border-box;
    display: block;
    width: 100%;
    text-align: left;
    font-size: var(--font-size-sm);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tag-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }
  .tag-actions span {
    margin-right: auto;
  }
  .tag-actions .confirm {
    color: var(--error);
  }
  .loading {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-6, 24px);
    color: var(--text-secondary, #64748b);
    flex-direction: column;
    gap: var(--space-4, 16px);
  }

  .loading-text {
    font-size: var(--text-sm, 14px);
    font-weight: 500;
  }

  @media (max-width: 480px) {
    .tags-grid {
      grid-template-columns: 1fr;
    }

    .content-manager {
      padding: var(--space-1, 4px);
      gap: var(--space-2, 8px);
    }

    .tags-section,
    .files-section {
      padding: var(--space-3, 12px);
    }
  }
`;
