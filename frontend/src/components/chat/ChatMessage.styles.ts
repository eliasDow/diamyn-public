import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }

  .message {
    display: flex;
    gap: var(--spacing-3);
    align-items: flex-start;
    padding: var(--spacing-4) 0;
    margin: 0;
  }

  .avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    margin-top: 2px;
  }

  .message.user .avatar {
    background: var(--gray-600);
    color: var(--white);
    order: 2;
  }

  .message.llm .avatar {
    background: var(--primary-600);
    color: var(--white);
  }

  .content {
    flex: 1;
    min-width: 0;
    max-width: 100%;
    overflow-wrap: break-word;
  }

  .message.user .content {
    order: 1;
    text-align: right;
  }

  .message-content {
    font-size: var(--font-size-base);
    line-height: var(--line-height-relaxed);
    color: var(--text);
    word-wrap: break-word;
    overflow-wrap: break-word;
    margin: 0;
    padding: 0;
  }

  .message.user .message-content {
    background: var(--gray-600);
    color: var(--white);
    padding: var(--spacing-3) var(--spacing-4);
    border-radius: var(--radius-lg);
    border-bottom-right-radius: var(--radius-sm);
    display: inline-block;
    max-width: 80%;
  }

  .message.llm .message-content {
    background: transparent;
    color: var(--text);
    border-left: 2px solid var(--gray-200);
    padding-left: var(--spacing-4);
    margin-left: var(--spacing-2);
  }
  .message-content p {
    margin: 0 0 var(--spacing-3) 0;
  }
  .message-content p:last-child {
    margin-bottom: 0;
  }
  /* File message styling */
  .file-message {
    display: flex;
    align-items: center;
    gap: var(--spacing-lg, 14px);
    padding: var(--spacing-lg, 14px) var(--spacing-xl, 20px);
    background: linear-gradient(
      135deg,
      var(--gray-50, #f8f9fa) 0%,
      var(--gray-100, #f3f4f6) 100%
    );
    border: 1px solid var(--border-light, #d1d5db);
    border-radius: var(--radius-lg, 7px);
    margin: var(--spacing-sm, 6px) 0;
  }
  .file-icon {
    width: 48px;
    height: 48px;
    background: var(--primary, #234075);
    border-radius: var(--radius-lg, 7px);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white, #fff);
    font-size: var(--font-size-base, 1rem);
    font-weight: var(--font-weight-semibold, 600);
    flex-shrink: 0;
  }
  .file-details {
    flex: 1;
    min-width: 0;
  }
  .file-name {
    font-weight: var(--font-weight-semibold, 600);
    color: var(--primary, #234075);
    font-size: var(--font-size-base, 1rem);
    margin: 0 0 4px 0;
    word-break: break-word;
    text-decoration: none;
    cursor: pointer;
    transition: color var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
  }
  .file-name:hover {
    color: var(--primary-hover, #1a2e4f);
    text-decoration: underline;
  }
  .file-name.no-link {
    color: var(--text, #23272e);
    cursor: default;
  }
  .file-name.no-link:hover {
    text-decoration: none;
  }
  .file-meta {
    display: flex;
    align-items: center;
    gap: var(--spacing-md, 10px);
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
  }
  .message-timestamp {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    margin-top: var(--spacing-2);
    opacity: 0.7;
    transition: opacity var(--transition-fast);
  }

  .message:hover .message-timestamp {
    opacity: 1;
  }
  .file-size {
    color: var(--gray-500, #6b7280);
  }
  .file-type {
    background: var(--gray-200, #e5e7eb);
    color: var(--gray-700, #374151);
    padding: 2px 8px;
    border-radius: var(--radius-sm, 3px);
    font-weight: var(--font-weight-medium, 500);
    text-transform: uppercase;
  }
  .upload-status {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--success, #198155);
    font-weight: var(--font-weight-medium, 500);
  }
  .upload-icon {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--success, #198155);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white, #fff);
    font-size: 10px;
  }
  .file-preview {
    margin-top: var(--spacing-xs, 2px);
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
    font-style: italic;
  }

  .streaming-display-container {
    margin: var(--spacing-md, 10px) 0;
    border-radius: var(--radius-lg, 7px);
    overflow: hidden;
    background: var(--background);
    border: 1px solid var(--border-light);
    animation: slideInUp 0.4s ease-out;
    opacity: 0;
    transform: translateY(20px);
    animation-fill-mode: forwards;
  }

  @keyframes slideInUp {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  .attached-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-xs, 6px);
    margin-bottom: var(--spacing-sm, 8px);
    padding-top: var(--spacing-xs, 4px); /* Prevent tag cutoff */
    width: 100%; /* Ensure full width available */
    overflow: visible; /* Allow tags to be fully visible */
  }
  .attached-tag-pill {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-2);
    padding: var(--spacing-3) var(--spacing-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    cursor: pointer;
    transition: all var(--transition-fast);
    box-shadow: var(--shadow-sm);
    min-width: 0;
    flex-shrink: 0;
    white-space: nowrap; /* Prevent text wrapping */
    overflow: visible; /* Ensure content is not clipped */
  }
  .attached-tag-pill:hover {
    background: var(--surface-hover);
    border-color: var(--border-hover);
    box-shadow: var(--shadow-md);
    transform: translateY(-1px);
  }
  .attached-tag-pill:hover .tag-icon {
    background: var(--primary-200);
    color: var(--primary-700);
  }
  .attached-tag-pill:hover .tag-name {
    color: var(--primary-600);
  }
  .tag-name {
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    flex-shrink: 0;
  }
  .tag-icon {
    width: 16px;
    height: 16px;
    border-radius: var(--radius-sm);
    background: var(--primary-100);
    color: var(--primary-600);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    flex-shrink: 0;
  }
  .tag-metadata {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }
  .tag-count {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    line-height: 1;
    white-space: nowrap;
  }
  .tag-date {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    line-height: 1;
    white-space: nowrap;
  }
  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;
