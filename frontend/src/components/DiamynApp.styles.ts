import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100%;
    max-width: 100vw;
    overflow-x: hidden;
    background: var(--background, #f8f9fa);
    font-family: var(--font-family);
    box-sizing: border-box;
  }

  .header {
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: var(--spacing-3) var(--spacing-6);
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: sticky;
    top: 0;
    z-index: 10;
    height: 48px;
    box-sizing: border-box;
  }

  .header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    min-width: 0; /* Allow flex items to shrink */
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-6);
    min-width: 0; /* Allow flex items to shrink */
    flex: 1;
  }

  .header-logo {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-base);
    color: var(--text);
    text-decoration: none;
  }

  .header-logo-icon {
    width: 24px;
    height: 24px;
    background: linear-gradient(
      135deg,
      var(--primary-600) 0%,
      var(--primary-700) 100%
    );
    border-radius: var(--radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-xs);
  }

  .header-nav {
    display: flex;
    align-items: center;
    gap: var(--spacing-1);
  }

  .nav-tab {
    display: flex;
    align-items: center;
    padding: var(--spacing-2) var(--spacing-4);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text-secondary);
    background: transparent;
    border: none;
    cursor: pointer;
    transition: all var(--transition-fast);
    font-family: inherit;
  }

  .nav-tab:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .nav-tab.active {
    background: var(--gray-100);
    color: var(--text);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-3);
    flex-shrink: 0; /* Prevent actions from shrinking */
  }

  .conversations-dropdown {
    min-width: 200px;
  }

  /* Responsive design for narrow widths */
  @media (max-width: 500px) {
    .header-left {
      gap: var(--spacing-2);
    }

    .header-logo span {
      display: none; /* Hide "Diamyn" text on narrow screens */
    }

    .nav-tab {
      padding: var(--spacing-1) var(--spacing-2);
      font-size: var(--font-size-xs, 0.75rem);
    }

    .conversations-dropdown {
      min-width: 160px;
    }

    .header-actions {
      gap: var(--spacing-2);
    }
  }

  @media (max-width: 400px) {
    .header-nav {
      gap: var(--spacing-1);
    }

    .nav-tab {
      padding: var(--spacing-1) var(--spacing-1);
    }

    .conversations-dropdown {
      min-width: 120px;
    }

    .header-actions {
      gap: var(--spacing-1);
    }
  }

  .main-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 100%;
    padding: 0 var(--spacing-md, 12px);
    box-sizing: border-box;
    overflow-x: hidden;
    position: relative;
    isolation: isolate; /* Create new stacking context for better scroll isolation */
  }

  .tab-content {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.3s ease,
      visibility 0.3s ease;
    padding: 0 var(--spacing-md, 12px);
    box-sizing: border-box;
    overflow: hidden; /* Prevent scroll interference */
    contain: layout style; /* Better containment */
  }

  .tab-content.active {
    opacity: 1;
    visibility: visible;
    position: relative;
    overflow: visible; /* Allow scrolling in active tab */
    contain: none; /* Remove containment when active to allow scrolling */
  }

  .content-area {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: var(--spacing-xxl, 24px) 0;
    max-width: 400px;
    margin: 0 auto;
    width: 100%;
  }

  .welcome-section {
    text-align: center;
    margin-bottom: var(--spacing-xxl, 32px);
  }

  .welcome-icon {
    width: 64px;
    height: 64px;
    background: linear-gradient(
      135deg,
      var(--primary, #667eea) 0%,
      #764ba2 100%
    );
    border-radius: var(--radius-xl, 16px);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto var(--spacing-xxl, 24px);
    font-size: var(--font-size-xxl, 1.5rem);
  }

  .welcome-title {
    font-size: var(--font-size-xxl, 1.5rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin: 0 0 var(--spacing-sm, 8px) 0;
  }

  .welcome-description {
    font-size: var(--font-size-lg, 1.125rem);
    color: var(--gray-500, #6b7280);
    margin: 0;
    line-height: 1.5;
  }

  .status {
    background: var(--surface, #ffffff);
    border: 1px solid var(--border-light, #e5e7eb);
    color: var(--text, #374151);
    padding: var(--spacing-md, 12px) var(--spacing-lg, 16px);
    border-radius: var(--radius-lg, 12px);
    margin-bottom: var(--spacing-xl, 24px);
    text-align: center;
    font-weight: var(--font-weight-medium, 500);
    font-size: var(--font-size-sm, 0.875rem);
  }

  .status.error {
    background: #fef2f2;
    border-color: #fecaca;
    color: #dc2626;
  }

  .status.success {
    background: #f0fdf4;
    border-color: #bbf7d0;
    color: #16a34a;
  }

  .chat-section {
    margin-bottom: var(--spacing-xl, 24px);
  }

  .chat-input-container {
    background: var(--surface, #ffffff);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 16px);
    padding: var(--spacing-md, 12px);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition:
      border-color var(--transition-fast, 0.2s ease),
      box-shadow var(--transition-fast, 0.2s ease);
  }

  .chat-input-container:focus-within {
    border-color: var(--primary, #667eea);
    box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
  }

  .chat-input-wrapper {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm, 8px);
  }

  .chat-input {
    flex: 1;
    border: none;
    outline: none;
    font-size: var(--font-size-base, 1rem);
    color: var(--text, #1f2937);
    background: transparent;
    font-family: var(--font-family);
    padding: var(--spacing-xs, 4px) 0;
  }

  .chat-input::placeholder {
    color: var(--gray-400, #9ca3af);
  }

  .chat-send-btn {
    width: 32px;
    height: 32px;
    border: none;
    background: var(--primary, #667eea);
    border-radius: var(--radius-sm, 8px);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all var(--transition-fast, 0.2s ease);
    color: var(--white, white);
  }

  .chat-send-btn:hover {
    background: var(--primary-dark, #5a67d8);
    transform: translateY(-1px);
  }

  .chat-send-btn:disabled {
    background: var(--gray-300, #d1d5db);
    cursor: not-allowed;
    transform: none;
  }

  .attach-btn {
    width: 32px;
    height: 32px;
    border: none;
    background: var(--gray-100, #f3f4f6);
    border-radius: var(--radius-sm, 8px);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all var(--transition-fast, 0.2s ease);
    color: var(--gray-500, #6b7280);
    margin-right: var(--spacing-sm, 8px);
  }

  .attach-btn:hover {
    background: var(--gray-200, #e5e7eb);
    color: var(--text, #374151);
  }

  .file-input {
    display: none;
  }

  .drag-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(102, 126, 234, 0.1);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-xl, 16px);
    pointer-events: none;
  }

  .drag-content {
    background: white;
    border: 2px dashed var(--primary, #667eea);
    border-radius: var(--radius-lg, 16px);
    padding: var(--spacing-xxl, 32px);
    text-align: center;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
    pointer-events: auto;
    animation: dragBounce var(--transition-fast, 0.2s ease-out);
  }

  @keyframes dragBounce {
    0% {
      transform: scale(0.9);
      opacity: 0;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .drag-icon {
    width: 64px;
    height: 64px;
    background: var(--primary, #667eea);
    border-radius: var(--radius-lg, 16px);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto var(--spacing-xl, 16px);
    color: var(--white, white);
    font-size: var(--font-size-xxl, 1.5rem);
  }

  .drag-title {
    font-size: var(--font-size-lg, 1.125rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin: 0 0 var(--spacing-sm, 8px) 0;
  }

  .drag-description {
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
    margin: 0;
  }

  .diamyn-link {
    text-align: center;
    margin-top: var(--spacing-xl, 24px);
    display: flex;
    flex-direction: column;
    gap: var(--spacing-md, 12px);
    align-items: center;
  }

  .diamyn-link a {
    color: var(--primary, #667eea);
    text-decoration: none;
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: var(--font-weight-medium, 500);
    transition: color var(--transition-fast, 0.2s ease);
  }

  .diamyn-link a:hover {
    color: var(--primary-dark, #5a67d8);
    text-decoration: underline;
  }

  .feature-status-btn {
    background: var(--gray-50, #f8f9fa);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-sm, 8px);
    padding: var(--spacing-sm, 8px) var(--spacing-xl, 16px);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
    cursor: pointer;
    transition: all var(--transition-fast, 0.2s ease);
    display: flex;
    align-items: center;
    gap: var(--spacing-xs, 6px);
    font-weight: var(--font-weight-medium, 500);
  }

  .feature-status-btn:hover {
    background: var(--gray-100, #f3f4f6);
    border-color: var(--gray-200, #d1d5db);
    color: var(--text, #374151);
  }

  .feature-btn-icon {
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--primary, #667eea);
  }

  .divider {
    height: 1px;
    background: var(--border-light, #e5e7eb);
    margin: var(--spacing-xl, 16px) 0;
  }

  /* Feature Status Modal */
  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    backdrop-filter: blur(4px);
  }

  .feature-modal {
    background: white;
    border-radius: var(--radius-lg, 12px);
    box-shadow:
      0 20px 25px -5px rgba(0, 0, 0, 0.1),
      0 10px 10px -5px rgba(0, 0, 0, 0.04);
    min-width: 320px;
    max-width: 480px;
    max-height: 90vh;
    overflow-y: auto;
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-md, 20px) var(--spacing-xl, 24px)
      var(--spacing-sm, 16px);
    border-bottom: 1px solid var(--gray-100, #f3f4f6);
  }

  .modal-title {
    font-size: var(--font-size-lg, 1.125rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--text, #1f2937);
    margin: 0;
  }

  .modal-close {
    background: none;
    border: none;
    font-size: var(--font-size-lg, 1.5rem);
    color: var(--gray-400, #9ca3af);
    cursor: pointer;
    padding: var(--spacing-xs, 4px);
    line-height: 1;
    transition: color var(--transition-fast, 0.2s ease);
  }

  .modal-close:hover {
    color: var(--gray-500, #6b7280);
  }

  .modal-content {
    padding: var(--spacing-sm, 16px) var(--spacing-xl, 24px)
      var(--spacing-xl, 24px);
  }

  .modal-subtitle {
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-sm, 0.875rem);
    margin: 0 0 var(--spacing-xl, 16px) 0;
    line-height: 1.4;
  }

  .feature-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs, 8px);
  }

  .feature-item {
    display: flex;
    align-items: center;
    gap: var(--spacing-md, 12px);
    padding: var(--spacing-xs, 8px) 0;
    font-size: var(--font-size-sm, 0.875rem);
  }

  .feature-status {
    width: 20px;
    font-size: var(--font-size-sm, 0.875rem);
    text-align: center;
    font-weight: var(--font-weight-semibold, 600);
  }

  .feature-status.available {
    color: #10b981;
  }

  .feature-status.unavailable {
    color: #ef4444;
  }

  .feature-name {
    color: var(--text, #374151);
    flex: 1;
  }

  .upgrade-hint {
    margin-top: var(--spacing-xl, 16px);
    padding-top: var(--spacing-xl, 16px);
    border-top: 1px solid var(--gray-100, #f3f4f6);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
    line-height: 1.4;
  }

  .upgrade-hint strong {
    color: var(--text, #374151);
  }

  @media (max-width: 400px) {
    .main-content {
      padding: 0 var(--spacing-md, 12px);
    }

    .content-area {
      padding: var(--spacing-sm, 16px) 0;
      max-width: 100%;
    }

    .welcome-icon {
      width: 48px;
      height: 48px;
      font-size: var(--font-size-xl, 1.25rem);
      margin-bottom: var(--spacing-sm, 16px);
    }

    .welcome-title {
      font-size: var(--font-size-xl, 1.25rem);
    }

    .welcome-description {
      font-size: var(--font-size-sm, 0.875rem);
    }

    .action-button {
      padding: var(--spacing-sm, 14px) var(--spacing-xl, 20px);
      font-size: var(--font-size-base, 1rem);
    }
  }

  .early-access-required {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    text-align: center;
    padding: var(--spacing-8);
    color: var(--text-secondary);
  }

  .access-icon {
    font-size: 4rem;
    margin-bottom: var(--spacing-4);
  }

  .early-access-required h2 {
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-semibold);
    margin: 0 0 var(--spacing-3) 0;
    color: var(--text);
  }

  .early-access-required p {
    font-size: var(--font-size-base);
    margin: 0;
    max-width: 400px;
    line-height: var(--line-height-relaxed);
  }

  .loading-spinner-large {
    width: 32px;
    height: 32px;
    border: 3px solid var(--border);
    border-radius: 50%;
    border-top-color: var(--primary);
    animation: spin 1s linear infinite;
    margin-bottom: var(--spacing-4);
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
`;
