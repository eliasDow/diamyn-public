import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    font-family: var(--font-family);
    padding: 16px;
    background: var(--surface-background);
    border-radius: 8px;
    margin: 16px 0;
  }

  .progress-container {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .progress-header {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 500;
    color: var(--text-primary);
  }

  .status-indicator {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    background: var(--background-subtle);
    border-radius: 8px;
    margin: 12px 0;
  }

  .status-icon {
    font-size: 18px;
    min-width: 18px;
  }

  .status-text {
    flex: 1;
    font-weight: 500;
    color: var(--text-primary);
  }

  .progress-message {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .spinner {
    width: 16px;
    height: 16px;
    border: 2px solid var(--border-subtle);
    border-top-color: var(--accent-primary);
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .progress-details {
    margin-top: 12px;
    padding: 12px;
    background: var(--background-subtle, #f8f9fa);
    border-radius: 6px;
    font-size: 13px;
    color: var(--text-secondary, #6c757d);
    line-height: 1.4;
    border: 1px solid var(--border-subtle, #e9ecef);
  }

  .progress-details div {
    margin-bottom: 4px;
  }

  .progress-details div:last-child {
    margin-bottom: 0;
  }

  .error-message {
    color: var(--error-color);
    background: var(--error-background);
    padding: 8px 12px;
    border-radius: 4px;
    margin-top: 8px;
  }

  .success-message {
    color: var(--success-color);
    background: var(--success-background);
    padding: 8px 12px;
    border-radius: 4px;
    margin-top: 8px;
  }
`;
