import { css } from "lit";

export const styles = css`
  :host {
    display: contents;
  }
  .modal-item-details {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .modal-detail-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--font-size-sm, 0.875rem);
  }
  .modal-detail-label {
    font-weight: 500;
    color: var(--gray-600, #4b5563);
    min-width: 80px;
  }
  .modal-detail-value {
    color: var(--gray-900, #111827);
    flex: 1;
  }
  .attachment-item {
    padding: 8px 12px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
    margin-bottom: 4px;
    background: var(--gray-50, #f9fafb);
    border: 1px solid var(--gray-200, #e5e7eb);
  }
  .attachment-item:hover {
    background: var(--gray-100, #f3f4f6);
    border-color: var(--gray-300, #d1d5db);
  }
  .attachment-item:last-child {
    margin-bottom: 0;
  }
  .item-count {
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
    margin-left: 4px;
  }
  .empty-state {
    text-align: center;
    color: var(--gray-500, #6b7280);
    font-style: italic;
  }
`;
