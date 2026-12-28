import { css } from "lit";

export const styles = css`
  article {
    padding: var(--spacing-4) 0;
    font-size: var(--font-size-base);
    overflow-wrap: anywhere;
  }

  header {
    margin-bottom: var(--spacing-2);
    font-weight: var(--font-weight-semibold);
  }

  time {
    margin-left: var(--spacing-2);
    font-size: var(--font-size-xs);
    font-weight: normal;
    color: var(--text-secondary);
  }

  .tag {
    display: inline-block;
    padding: 2px 6px;
    margin: 0 0 var(--spacing-2) var(--spacing-2);
    font-size: var(--font-size-sm);
    background: var(--primary-100);
    color: var(--primary);
    border-radius: var(--radius-sm);
  }

  .message-content {
    white-space: pre-wrap;
  }

  .user {
    text-align: right;
  }

  .user .message-content,
  .file {
    display: inline-block;
    max-width: 85%;
    text-align: left;
    background: var(--primary);
    color: var(--white);
    padding: var(--spacing-3) var(--spacing-4);
    border-radius: var(--radius-lg);
    border-bottom-right-radius: var(--radius-sm);
  }
`;
