import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    margin-bottom: var(--spacing-lg, 14px);
  }
  .container {
    background: var(--gray-50, #f8f9fa);
    border: 1px solid var(--border-light, #d1d5db);
    border-radius: var(--radius-lg, 7px);
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-md, 10px) var(--spacing-lg, 14px);
    cursor: pointer;
    transition: background
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
    background: var(--surface, #fff);
    border-bottom: 1px solid var(--border-light, #d1d5db);
  }
  .header:hover {
    background: var(--gray-50, #f8f9fa);
  }
  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs, 2px);
    font-weight: var(--font-weight-medium, 500);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--primary, #234075);
  }
  .file-icon {
    width: 20px;
    height: 20px;
    background: var(--primary, #234075);
    border-radius: var(--radius-sm, 3px);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white, #fff);
    font-size: 12px;
    font-weight: var(--font-weight-semibold, 600);
  }
  .chevron {
    width: 16px;
    height: 16px;
    color: var(--gray-400, #9ca3af);
    transition: transform
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
  }
  .chevron.collapsed {
    transform: rotate(-90deg);
  }
  .file-list {
    padding: 0;
    margin: 0;
    list-style: none;
  }
  .file-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-md, 10px) var(--spacing-lg, 14px);
    border-bottom: 1px solid var(--gray-100, #f3f4f6);
    transition: background
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
  }
  .file-item:last-child {
    border-bottom: none;
  }
  .file-item:hover {
    background: var(--gray-50, #f8f9fa);
  }
  .file-info {
    display: flex;
    align-items: center;
    gap: var(--spacing-md, 10px);
    flex: 1;
    min-width: 0;
  }
  .file-type-icon {
    width: 32px;
    height: 32px;
    background: linear-gradient(
      135deg,
      var(--primary, #234075) 0%,
      var(--secondary, #3b4756) 100%
    );
    border-radius: var(--radius-md, 5px);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white, #fff);
    font-size: 14px;
    font-weight: var(--font-weight-semibold, 600);
    flex-shrink: 0;
  }
  .file-details {
    flex: 1;
    min-width: 0;
  }
  .file-name {
    font-weight: var(--font-weight-medium, 500);
    color: var(--primary, #234075);
    font-size: var(--font-size-sm, 0.875rem);
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .file-size {
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
    margin: 2px 0 0 0;
  }
  .remove-btn {
    width: 24px;
    height: 24px;
    border: none;
    background: var(--gray-100, #f3f4f6);
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--gray-500, #6b7280);
    transition:
      background var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1)),
      color var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
    flex-shrink: 0;
  }
  .remove-btn:hover {
    background: var(--error-light, #fbeaea);
    color: var(--error, #c0392b);
  }
  @keyframes slideDown {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;
