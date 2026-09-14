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
    min-width: 360px;
    max-width: 90vw;
    animation: slideIn var(--transition-fast) ease-out;
    border: 1px solid var(--border);
  }

  .modal-header {
    margin-bottom: var(--spacing-6);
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
    padding: var(--spacing-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    font-family: var(--font-family);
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
  }

  .error {
    color: var(--error);
    font-size: var(--font-size-sm);
    margin-top: var(--spacing-2);
    white-space: pre-line;
    line-height: var(--line-height-relaxed);
  }

  .actions {
    margin-top: var(--spacing-6);
  }

  .login-btn,
  .social-btn {
    width: 100%;
    background: var(--primary);
    color: var(--white);
    border: none;
    padding: var(--spacing-3);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
    font-family: var(--font-family);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-2);
  }

  .social-btn {
    background: var(--surface-secondary);
    color: var(--text);
    border: 1px solid var(--border);
  }

  .social-btn:hover:not(:disabled) {
    background: var(--surface);
    border-color: var(--primary);
  }

  .social-btn.google {
    background: #4285f4;
    color: white;
  }

  .social-btn.github {
    background: #24292e;
    color: white;
  }

  .social-btn.microsoft {
    background: #0078d4;
    color: white;
  }

  .login-btn:hover:not(:disabled) {
    background: var(--primary-dark);
  }

  .login-btn:disabled {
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
    margin-right: var(--spacing-2);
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

  .social-auth {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-3);
    margin-bottom: var(--spacing-6);
  }

  .divider {
    position: relative;
    text-align: center;
    margin: var(--spacing-6) 0;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }

  .divider::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    height: 1px;
    background: var(--border);
  }

  .divider span {
    background: var(--surface);
    padding: 0 var(--spacing-4);
    position: relative;
    z-index: 1;
  }

  .switch-mode-btn {
    width: 100%;
    background: transparent;
    color: var(--primary);
    border: none;
    padding: var(--spacing-2) var(--spacing-3);
    border-radius: var(--radius-md);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
    font-family: var(--font-family);
    margin-top: var(--spacing-3);
  }

  .switch-mode-btn:hover:not(:disabled) {
    background: var(--surface-secondary);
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

  /* Responsive design */
  @media (max-width: 480px) {
    .modal {
      min-width: auto;
      margin: var(--spacing-4);
      padding: var(--spacing-6);
    }

    .modal-icon {
      width: 48px;
      height: 48px;
      font-size: var(--font-size-xl);
    }

    .title {
      font-size: var(--font-size-xl);
    }
  }
`;
