import { css } from "lit";

export const styles = css`
  :host {
    display: contents;
  }

  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: var(--z-modal, 1000);
    opacity: 0;
    visibility: hidden;
    transition: all var(--transition-normal, 0.2s ease);
  }

  .modal-overlay.open {
    opacity: 1;
    visibility: visible;
  }

  .modal {
    background: var(--surface, white);
    border-radius: var(--radius-xl, 16px);
    box-shadow: var(--shadow-xl, 0 25px 50px -12px rgb(0 0 0 / 0.25));
    border: 1px solid var(--border, #e5e7eb);
    max-width: 90vw;
    width: 480px;
    max-height: 90vh;
    overflow: hidden;
    transform: scale(0.95) translateY(20px);
    transition: transform var(--transition-normal, 0.2s ease);
  }

  .modal-overlay.open .modal {
    transform: scale(1) translateY(0);
  }

  .modal-header {
    padding: var(--spacing-6, 24px);
    border-bottom: 1px solid var(--border, #e5e7eb);
    text-align: center;
  }

  .modal-title {
    font-size: var(--font-size-xl, 20px);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin: 0 0 var(--spacing-2, 8px) 0;
  }

  .modal-subtitle {
    font-size: var(--font-size-sm, 14px);
    color: var(--text-muted, #6b7280);
    margin: 0;
  }

  .chart-info {
    background: var(--info-50, #eff6ff);
    border: 1px solid var(--info-200, #bfdbfe);
    border-radius: var(--radius-lg, 8px);
    padding: var(--spacing-3, 12px);
    margin: var(--spacing-4, 16px);
    display: flex;
    align-items: center;
    gap: var(--spacing-2, 8px);
  }

  .chart-info-icon {
    color: var(--info-600, #2563eb);
    flex-shrink: 0;
  }

  .chart-info-text {
    font-size: var(--font-size-sm, 14px);
    color: var(--info-800, #1e40af);
  }

  .modal-content {
    padding: var(--spacing-6, 24px);
  }

  .action-buttons {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-4, 16px);
  }

  .action-button {
    display: flex;
    align-items: center;
    gap: var(--spacing-4, 16px);
    padding: var(--spacing-4, 16px);
    border: 2px solid var(--border, #e5e7eb);
    border-radius: var(--radius-xl, 16px);
    background: var(--surface, white);
    cursor: pointer;
    transition: all var(--transition-fast, 0.15s ease);
    text-align: left;
    position: relative;
    overflow: hidden;
  }

  .action-button:hover {
    border-color: var(--primary-300, #93c5fd);
    background: var(--primary-25, #f8fafc);
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }

  .action-button.selected {
    border-color: var(--primary-500, #3b82f6);
    background: var(--primary-50, #eff6ff);
    box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
  }

  .action-icon {
    width: 48px;
    height: 48px;
    border-radius: var(--radius-lg, 8px);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    background: var(--gray-100, #f3f4f6);
    color: var(--gray-600, #4b5563);
    flex-shrink: 0;
    transition: all var(--transition-fast, 0.15s ease);
  }

  .action-button:hover .action-icon {
    background: var(--primary-100, #dbeafe);
    color: var(--primary-600, #2563eb);
  }

  .action-button.selected .action-icon {
    background: var(--primary-500, #3b82f6);
    color: white;
  }

  .action-details {
    flex: 1;
  }

  .action-title {
    font-size: var(--font-size-base, 16px);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin: 0 0 var(--spacing-1, 4px) 0;
  }

  .action-description {
    font-size: var(--font-size-sm, 14px);
    color: var(--text-muted, #6b7280);
    margin: 0;
    line-height: var(--line-height-relaxed, 1.625);
  }

  .modal-footer {
    padding: var(--spacing-6, 24px);
    border-top: 1px solid var(--border, #e5e7eb);
    display: flex;
    gap: var(--spacing-3, 12px);
    justify-content: flex-end;
    background: var(--gray-25, #fcfcfd);
  }

  .cancel-button {
    padding: var(--spacing-3, 12px) var(--spacing-4, 16px);
    border: 1px solid var(--border, #e5e7eb);
    border-radius: var(--radius-lg, 8px);
    background: var(--surface, white);
    color: var(--text-muted, #6b7280);
    font-size: var(--font-size-sm, 14px);
    font-weight: var(--font-weight-medium, 500);
    cursor: pointer;
    transition: all var(--transition-fast, 0.15s ease);
  }

  .cancel-button:hover {
    background: var(--gray-50, #f9fafb);
    border-color: var(--gray-300, #d1d5db);
  }

  .confirm-button {
    padding: var(--spacing-3, 12px) var(--spacing-5, 20px);
    border: none;
    border-radius: var(--radius-lg, 8px);
    background: var(--primary-600, #2563eb);
    color: white;
    font-size: var(--font-size-sm, 14px);
    font-weight: var(--font-weight-medium, 500);
    cursor: pointer;
    transition: all var(--transition-fast, 0.15s ease);
    min-width: 120px;
  }

  .confirm-button:hover:not(:disabled) {
    background: var(--primary-700, #1d4ed8);
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
  }

  .confirm-button:disabled {
    background: var(--gray-300, #d1d5db);
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .tag-list {
    font-weight: var(--font-weight-medium, 500);
    color: var(--primary-700, #1d4ed8);
  }
`;
