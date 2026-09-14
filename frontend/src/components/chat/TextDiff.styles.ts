import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    margin: var(--spacing-4) 0;
  }

  .text-refinements-section {
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    background: var(--surface);
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    margin: var(--spacing-4) 0;
  }

  .refinements-header {
    padding: var(--spacing-4) var(--spacing-5);
    background: var(--gray-50);
    border-bottom: 1px solid var(--border);
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    user-select: none;
    transition: background-color var(--transition-fast);
  }

  .refinements-header:hover {
    background: var(--gray-100);
  }

  .refinements-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .refinements-toggle {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    transition: transform var(--transition-fast);
  }

  .text-refinements-section.expanded .refinements-toggle {
    transform: rotate(180deg);
  }

  .refinements-content {
    max-height: 0;
    overflow: hidden;
    transition: max-height 0.3s ease;
  }

  .text-refinements-section.expanded .refinements-content {
    max-height: 2000px;
  }

  .refinements-list {
    margin: 0;
    padding: var(--spacing-5);
    list-style: none;
  }

  .refinement-item {
    margin-bottom: var(--spacing-5);
    padding: var(--spacing-5);
    background: var(--white);
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-sm);
  }

  .refinement-item:last-child {
    margin-bottom: 0;
  }

  .refinement-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .shape-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .shape-name {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .shape-id {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }

  .confidence-badge {
    background: var(--success);
    color: var(--white);
    padding: var(--spacing-1) var(--spacing-2);
    border-radius: var(--radius-full);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
  }

  .diff-label {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    color: var(--text-muted);
    margin-bottom: var(--spacing-2);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .diff-text {
    padding: var(--spacing-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--gray-50);
    font-size: var(--font-size-sm);
    line-height: 1.5;
    color: var(--text);
    white-space: pre-wrap;
    word-wrap: break-word;
    min-height: 60px;
    max-height: 300px;
    overflow-y: auto;
    font-family:
      "SF Mono", Monaco, "Cascadia Code", "Roboto Mono", Consolas,
      "Courier New", monospace;
  }

  /* Diff highlighting styles */
  .diff-added {
    background-color: var(--success-50);
    color: var(--success-700);
    padding: var(--spacing-0) var(--spacing-1);
    border-radius: var(--radius-sm);
  }

  .diff-removed {
    background-color: var(--error-50);
    color: var(--error-700);
    padding: var(--spacing-0) var(--spacing-1);
    border-radius: var(--radius-sm);
    text-decoration: line-through;
  }

  .diff-unchanged {
    color: var(--text-muted);
  }

  .reasoning {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    font-style: italic;
    margin-top: var(--spacing-2);
    padding: var(--spacing-2);
    background: var(--gray-50);
    border-radius: var(--radius-lg);
    border-left: 3px solid var(--primary);
  }

  .actions {
    display: flex;
    gap: var(--spacing-2);
    justify-content: flex-end;
  }

  .insert-btn {
    background: var(--gray-600);
    color: var(--white);
    border: 1px solid var(--gray-600);
    border-radius: var(--radius-lg);
    padding: var(--spacing-1) var(--spacing-3);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: var(--spacing-1);
    height: 28px;
    white-space: nowrap;
    transition: all var(--transition-fast);
  }

  .insert-btn:hover:not(:disabled) {
    background: var(--gray-700);
    border-color: var(--gray-700);
    transform: translateY(-1px);
  }

  .insert-btn:disabled {
    background: var(--gray-300);
    border-color: var(--gray-300);
    cursor: not-allowed;
    transform: none;
  }

  .insert-btn svg {
    width: 14px;
    height: 14px;
  }

  .no-refinements {
    padding: var(--spacing-6);
    text-align: center;
    color: var(--text-muted);
    font-size: var(--font-size-sm);
  }

  .no-refinements-icon {
    width: 48px;
    height: 48px;
    background: var(--gray-100);
    border-radius: var(--radius-full);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto var(--spacing-3);
    color: var(--text-muted);
    font-size: 20px;
  }

  @media (max-width: 768px) {
    .diff-container {
      grid-template-columns: 1fr;
      gap: 12px;
    }
  }
`;
