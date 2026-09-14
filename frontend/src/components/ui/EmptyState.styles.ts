import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: var(--spacing-2xl, 32px);
    color: var(--gray-600, #4b5563);
  }
  .empty-icon {
    font-size: 3rem;
    margin-bottom: var(--spacing-lg, 16px);
    opacity: 0.8;
  }
  .empty-icon ::slotted(*) {
    width: 48px;
    height: 48px;
    color: var(--gray-400, #9ca3af);
  }
  .empty-title {
    font-size: var(--font-size-xl, 1.25rem);
    font-weight: 600;
    color: var(--gray-800, #1f2937);
    margin: 0 0 var(--spacing-sm, 8px) 0;
  }
  .empty-description {
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-600, #4b5563);
    line-height: 1.5;
    margin: 0 0 var(--spacing-lg, 16px) 0;
    max-width: 400px;
  }
  .empty-action {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: var(--spacing-sm, 8px) var(--spacing-md, 12px);
    background: var(--primary, #234075);
    color: white;
    border: none;
    border-radius: var(--radius-md, 6px);
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    text-decoration: none;
  }
  .empty-action:hover {
    background: var(--primary-dark, #1e3a66);
    transform: translateY(-1px);
  }
  .empty-action svg {
    width: 16px;
    height: 16px;
  }
  .hidden {
    display: none;
  }
`;
