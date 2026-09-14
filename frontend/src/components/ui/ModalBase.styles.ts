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
    z-index: var(--z-modal);
    opacity: 0;
    visibility: hidden;
    transition: all var(--transition-normal);
  }
  .modal-overlay.open {
    opacity: 1;
    visibility: visible;
  }
  .modal {
    background: var(--surface);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-xl);
    border: 1px solid var(--border);
    max-width: 90vw;
    max-height: 90vh;
    overflow: hidden;
    transform: scale(0.95) translateY(20px);
    transition: transform var(--transition-normal);
  }
  .modal-overlay.open .modal {
    transform: scale(1) translateY(0);
  }
  .modal.sm {
    width: 320px;
  }
  .modal.md {
    width: 400px;
  }
  .modal.lg {
    width: 600px;
  }
  .modal.xl {
    width: 800px;
  }
  .modal-header {
    padding: var(--spacing-5) var(--spacing-6);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: var(--gray-50);
  }
  .modal-title {
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0;
  }
  .modal-close {
    background: none;
    border: none;
    cursor: pointer;
    padding: var(--spacing-2);
    border-radius: var(--radius-lg);
    color: var(--text-muted);
    transition: all var(--transition-fast);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .modal-close:hover {
    background: var(--gray-200);
    color: var(--text);
  }
  .modal-close:focus {
    outline: 2px solid var(--gray-400);
    outline-offset: 2px;
  }
  .modal-body {
    padding: var(--spacing-6);
    overflow-y: auto;
    max-height: 60vh;
  }
  .modal-actions {
    padding: var(--spacing-4) var(--spacing-6);
    border-top: 1px solid var(--border);
    background: var(--gray-50);
    display: flex;
    justify-content: flex-end;
    gap: var(--spacing-3);
  }
  .modal-actions ::slotted(.modal-button) {
    padding: var(--spacing-2) var(--spacing-4);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
    border: 1px solid transparent;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .modal-actions ::slotted(.modal-button.secondary) {
    background: var(--gray-100);
    color: var(--text);
    border-color: var(--border);
  }
  .modal-actions ::slotted(.modal-button.secondary:hover) {
    background: var(--gray-200);
    border-color: var(--gray-300);
  }
  .modal-actions ::slotted(.modal-button.primary) {
    background: var(--gray-600);
    color: var(--white);
    border-color: var(--gray-600);
  }
  .modal-actions ::slotted(.modal-button.primary:hover) {
    background: var(--gray-700);
    border-color: var(--gray-700);
  }
  .modal-actions ::slotted(.modal-button.danger) {
    background: var(--red-600);
    color: var(--white);
    border-color: var(--red-600);
  }
  .modal-actions ::slotted(.modal-button.danger:hover) {
    background: var(--red-700);
    border-color: var(--red-700);
  }
`;
