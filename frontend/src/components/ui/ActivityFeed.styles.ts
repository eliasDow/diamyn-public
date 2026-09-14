import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: var(--background);
    font-family: var(--font-family);
    overflow: hidden;
  }

  .feed-container {
    flex: 1;
    overflow-y: auto;
    padding: var(--spacing-md);
    scroll-behavior: smooth;
  }

  .activity-item {
    display: flex;
    align-items: flex-start;
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) 0;
    border-left: 2px solid transparent;
    margin-left: var(--spacing-md);
    position: relative;
    animation: slideInLeft 0.3s ease-out;
    margin-bottom: var(--spacing-xs);
    min-height: 24px;
  }

  .activity-item.thinking {
    border-left-color: var(--primary-500);
  }

  .activity-item.processing {
    border-left-color: var(--blue-500);
  }

  .activity-item.cell_update {
    border-left-color: var(--green-500);
  }

  .activity-item.error {
    border-left-color: var(--red-500);
  }

  .activity-item.complete {
    border-left-color: var(--green-600);
  }

  .activity-icon {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    flex-shrink: 0;
    margin-top: 2px;
    position: relative;
    z-index: 1;
  }

  .activity-icon.thinking {
    background: var(--primary-500);
    color: white;
    animation: pulse 2s infinite;
  }

  .activity-icon.processing {
    background: var(--blue-500);
    color: white;
    animation: spin 1s linear infinite;
  }

  .activity-icon.cell_update {
    background: var(--green-500);
    color: white;
  }

  .activity-icon.complete {
    background: var(--green-600);
    color: white;
  }

  .activity-icon.error {
    background: var(--red-500);
    color: white;
  }

  .activity-content {
    flex: 1;
    min-width: 0;
  }

  .activity-message {
    font-size: var(--font-size-sm);
    color: var(--text);
    line-height: 1.4;
    margin: 0;
    word-wrap: break-word;
  }

  .activity-timestamp {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    margin-top: var(--spacing-xs);
  }

  .activity-details {
    margin-top: var(--spacing-xs);
    padding: var(--spacing-xs) var(--spacing-sm);
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .progress-bar {
    width: 100%;
    height: 4px;
    background: var(--gray-200);
    border-radius: 2px;
    overflow: hidden;
    margin-top: var(--spacing-xs);
  }

  .progress-fill {
    height: 100%;
    background: var(--primary-500);
    border-radius: 2px;
    transition: width 0.3s ease;
  }

  .cell-update {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    margin-top: var(--spacing-xs);
    padding: var(--spacing-xs);
    background: var(--green-50);
    border-radius: var(--radius-sm);
    border-left: 3px solid var(--green-500);
  }

  .cell-coordinate {
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-xs);
    background: var(--gray-100);
    padding: 2px 4px;
    border-radius: 3px;
    color: var(--gray-700);
  }

  .value-change {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-xs);
  }

  .old-value {
    background: var(--red-100);
    color: var(--red-700);
    padding: 2px 4px;
    border-radius: 3px;
    text-decoration: line-through;
  }

  .new-value {
    background: var(--green-100);
    color: var(--green-700);
    padding: 2px 4px;
    border-radius: 3px;
    font-weight: 500;
  }

  .citation {
    font-size: var(--font-size-xs);
    color: var(--blue-600);
    font-style: italic;
    margin-top: var(--spacing-xs);
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 200px;
    color: var(--text-secondary);
    text-align: center;
  }

  .empty-icon {
    font-size: 48px;
    margin-bottom: var(--spacing-md);
    opacity: 0.5;
  }

  .section-header {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    padding: var(--spacing-sm) 0;
    cursor: pointer;
    font-weight: var(--font-weight-medium);
    font-size: var(--font-size-sm);
    color: var(--text);
    border-bottom: 1px solid var(--border-light);
    margin-bottom: var(--spacing-sm);
  }

  .section-header:hover {
    background: var(--gray-50);
    margin: 0 calc(-1 * var(--spacing-md));
    padding-left: var(--spacing-md);
    padding-right: var(--spacing-md);
  }

  .collapse-icon {
    transition: transform 0.2s ease;
  }

  .collapse-icon.collapsed {
    transform: rotate(-90deg);
  }

  .section-content {
    overflow: hidden;
    transition: max-height 0.3s ease;
  }

  .section-content.collapsed {
    max-height: 0;
  }

  @keyframes slideInLeft {
    from {
      opacity: 0;
      transform: translateX(-20px);
    }
    to {
      opacity: 1;
      transform: translateX(0);
    }
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.7;
      transform: scale(1.1);
    }
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  .fade-out {
    animation: fadeOut 0.5s ease-out forwards;
  }

  @keyframes fadeOut {
    from {
      opacity: 1;
      max-height: 100px;
    }
    to {
      opacity: 0;
      max-height: 0;
      padding: 0;
      margin: 0;
    }
  }
`;
