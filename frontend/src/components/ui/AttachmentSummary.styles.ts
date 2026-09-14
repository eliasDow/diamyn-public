import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }
  .attachment-summary {
    background: var(--gray-50, #f9fafb);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-md, 6px);
    padding: 8px 12px;
    margin-bottom: 8px;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    transition: all 0.15s ease;
    font-size: var(--font-size-sm, 0.875rem);
  }
  .attachment-summary:hover {
    background: var(--gray-100, #f3f4f6);
    border-color: var(--gray-300, #d1d5db);
  }
  .attachment-summary.readonly {
    cursor: default;
    background: var(--gray-100, #f3f4f6);
  }
  .attachment-summary.readonly:hover {
    background: var(--gray-100, #f3f4f6);
    border-color: var(--border-light, #e5e7eb);
  }
  .summary-icon {
    width: 16px;
    height: 16px;
    color: var(--gray-500, #6b7280);
    flex-shrink: 0;
  }
  .summary-text {
    flex: 1;
    color: var(--gray-700, #374151);
    font-weight: 500;
  }
  .summary-actions {
    display: flex;
    gap: 4px;
  }
  .summary-btn {
    background: none;
    border: none;
    cursor: pointer;
    padding: 4px;
    border-radius: 3px;
    color: var(--gray-500, #6b7280);
    transition: all 0.15s ease;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .summary-btn:hover {
    background: var(--gray-200, #e5e7eb);
    color: var(--gray-700, #374151);
  }
  .summary-btn svg {
    width: 12px;
    height: 12px;
  }
  .hidden {
    display: none;
  }
  .attached-items {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .attached-tag {
    background: rgba(25, 129, 85, 0.1);
    color: var(--success, #198155);
    border: 1px solid rgba(25, 129, 85, 0.2);
    border-radius: var(--radius-sm, 4px);
    padding: 2px 6px;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .attached-tag:hover {
    background: rgba(25, 129, 85, 0.15);
    border-color: rgba(25, 129, 85, 0.3);
  }
  .attached-file {
    background: rgba(35, 64, 117, 0.1);
    color: var(--primary, #234075);
    border: 1px solid rgba(35, 64, 117, 0.2);
    border-radius: var(--radius-sm, 4px);
    padding: 2px 6px;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .attached-file:hover {
    background: rgba(35, 64, 117, 0.15);
    border-color: rgba(35, 64, 117, 0.3);
  }
`;
