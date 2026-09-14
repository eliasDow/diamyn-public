import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    width: 100%;
    font-family: var(--font-family);
    background: var(--background);
    border-radius: var(--radius-md);
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-sm) var(--spacing-md);
    background: var(--surface);
    border-bottom: 1px solid var(--border-light);
    cursor: pointer;
    transition: background-color var(--transition-fast);
  }

  .panel-header:hover {
    background: var(--gray-50);
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
  }

  .thinking-icon {
    width: 16px;
    height: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
  }

  .thinking-icon.active {
    animation: pulse 2s infinite;
  }

  .panel-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
  }

  .thought-count {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    background: var(--gray-100);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
  }

  .expand-icon {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    transition: transform var(--transition-fast);
  }

  .expand-icon.expanded {
    transform: rotate(180deg);
  }

  .panel-content {
    max-height: 0;
    overflow: hidden;
    transition: max-height var(--transition-fast) ease-out;
  }

  .panel-content.expanded {
    max-height: 400px;
    overflow-y: auto;
  }

  .thoughts-container {
    padding: var(--spacing-sm);
  }

  .thought-item {
    display: flex;
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) 0;
    border-bottom: 1px solid var(--border-light);
    animation: slideInFromTop 0.3s ease-out;
  }

  .thought-item:last-child {
    border-bottom: none;
  }

  .thought-indicator {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    flex-shrink: 0;
    margin-top: 2px;
  }

  .thought-indicator.analysis {
    background: var(--blue-100);
    color: var(--blue-700);
  }

  .thought-indicator.decision {
    background: var(--purple-100);
    color: var(--purple-700);
  }

  .thought-indicator.extraction {
    background: var(--green-100);
    color: var(--green-700);
  }

  .thought-indicator.validation {
    background: var(--orange-100);
    color: var(--orange-700);
  }

  .thought-indicator.reasoning {
    background: var(--gray-100);
    color: var(--gray-700);
  }

  .thought-indicator.streaming {
    animation: pulse 1.5s infinite;
    background: var(--primary-100);
    color: var(--primary-700);
  }

  .thought-content {
    flex: 1;
    min-width: 0;
  }

  .thought-header {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-xs);
  }

  .thought-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
  }

  .thought-timestamp {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .confidence-meter {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    margin-left: auto;
  }

  .confidence-bar {
    width: 40px;
    height: 4px;
    background: var(--gray-200);
    border-radius: 2px;
    overflow: hidden;
  }

  .confidence-fill {
    height: 100%;
    background: var(--green-500);
    border-radius: 2px;
    transition: width var(--transition-fast);
  }

  .confidence-text {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    font-weight: var(--font-weight-medium);
  }

  .thought-text {
    font-size: var(--font-size-sm);
    color: var(--text);
    line-height: 1.4;
    margin: 0;
    word-wrap: break-word;
  }

  .thought-details {
    margin-top: var(--spacing-xs);
    padding: var(--spacing-xs);
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .detail-item {
    display: flex;
    justify-content: space-between;
    margin-bottom: 2px;
  }

  .detail-item:last-child {
    margin-bottom: 0;
  }

  .detail-key {
    font-weight: var(--font-weight-medium);
  }

  .streaming-indicator {
    display: inline-block;
    margin-left: var(--spacing-xs);
    animation: blink 1s infinite;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--spacing-xl);
    color: var(--text-secondary);
    text-align: center;
  }

  .empty-icon {
    font-size: 32px;
    margin-bottom: var(--spacing-md);
    opacity: 0.5;
  }

  .clear-button {
    padding: var(--spacing-xs) var(--spacing-sm);
    font-size: var(--font-size-xs);
    background: none;
    border: 1px solid var(--border-light);
    color: var(--text-secondary);
    border-radius: var(--radius-sm);
    cursor: pointer;
    transition: all var(--transition-fast);
  }

  .clear-button:hover {
    background: var(--gray-50);
    border-color: var(--gray-300);
  }

  @keyframes slideInFromTop {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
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
      transform: scale(1.05);
    }
  }

  @keyframes blink {
    0%,
    50% {
      opacity: 1;
    }
    51%,
    100% {
      opacity: 0;
    }
  }
`;
