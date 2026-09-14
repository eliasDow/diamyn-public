import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }

  .overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: var(--z-modal-backdrop);
    animation: fadeIn var(--transition-fast) ease-out;
  }

  .modal {
    background: var(--surface);
    padding: var(--spacing-8);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-xl);
    min-width: 420px;
    max-width: 90vw;
    animation: slideIn var(--transition-fast) ease-out;
    border: 1px solid var(--border);
  }

  .modal-header {
    text-align: center;
    margin-bottom: var(--spacing-6);
  }

  .icon {
    width: 64px;
    height: 64px;
    background: linear-gradient(
      135deg,
      var(--primary) 0%,
      var(--primary-dark) 100%
    );
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto var(--spacing-4) auto;
    color: var(--white);
    font-size: 24px;
  }

  .title {
    margin: 0 0 var(--spacing-2) 0;
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .subtitle {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    line-height: var(--line-height-normal);
    max-width: 360px;
    margin-left: auto;
    margin-right: auto;
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-6);
  }

  .field {
    margin-bottom: var(--spacing-4);
  }

  .label {
    display: block;
    font-weight: var(--font-weight-medium);
    color: var(--text);
    font-size: var(--font-size-sm);
    margin-bottom: var(--spacing-2);
  }

  .input {
    width: 100%;
    padding: var(--spacing-4);
    border: 2px solid var(--border);
    border-radius: var(--radius-md);
    font-size: var(--font-size-base);
    font-family: var(--font-family-mono);
    font-weight: var(--font-weight-medium);
    letter-spacing: 2px;
    text-transform: uppercase;
    text-align: center;
    transition: all var(--transition-fast);
    background: var(--surface);
    color: var(--text);
    box-sizing: border-box;
  }

  .input:focus {
    border-color: var(--primary);
    outline: none;
    box-shadow: 0 0 0 1px var(--primary);
  }

  .input::placeholder {
    color: var(--text-muted);
    letter-spacing: 1px;
    text-transform: none;
    font-family: var(--font-family);
    font-weight: var(--font-weight-normal);
  }

  .error {
    color: var(--error);
    font-size: var(--font-size-sm);
    margin-top: var(--spacing-2);
    white-space: pre-line;
    line-height: var(--line-height-relaxed);
    text-align: center;
    padding: var(--spacing-3);
    background: var(--error-bg);
    border: 1px solid var(--error-border);
    border-radius: var(--radius-md);
  }

  .actions {
    margin-top: var(--spacing-6);
  }

  .validate-btn {
    width: 100%;
    background: var(--primary);
    color: var(--white);
    border: none;
    padding: var(--spacing-4);
    border-radius: var(--radius-md);
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
    font-family: var(--font-family);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-2);
    min-height: 48px;
  }

  .validate-btn:hover:not(:disabled) {
    background: var(--primary-dark);
  }

  .validate-btn:disabled {
    background: var(--gray-300);
    color: var(--gray-500);
    cursor: not-allowed;
  }

  .loading-spinner {
    display: inline-block;
    width: 16px;
    height: 16px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-radius: 50%;
    border-top-color: var(--white);
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(-20px) scale(0.95);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .info-section {
    margin-top: var(--spacing-6);
    padding: var(--spacing-4);
    background: var(--surface-secondary);
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
  }

  .info-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0 0 var(--spacing-2) 0;
  }

  .info-text {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    line-height: var(--line-height-relaxed);
    margin: 0;
  }

  /* Responsive design */
  @media (max-width: 480px) {
    .modal {
      min-width: auto;
      margin: var(--spacing-4);
      padding: var(--spacing-6);
    }

    .icon {
      width: 48px;
      height: 48px;
      font-size: 20px;
    }

    .title {
      font-size: var(--font-size-lg);
    }
  }
`;
