import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
    font-family: var(--font-family);
    z-index: 100;
  }

  .progress-indicator {
    background: var(--surface);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-md);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    overflow: hidden;
    transition: all var(--transition-fast);
    margin-bottom: var(--spacing-sm);
  }

  .progress-indicator.sticky {
    position: sticky;
    top: var(--spacing-sm);
    z-index: 100;
  }

  .progress-indicator.hidden {
    opacity: 0;
    transform: translateY(-10px);
    pointer-events: none;
  }

  .progress-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-sm) var(--spacing-md);
    cursor: pointer;
    transition: background-color var(--transition-fast);
    min-height: 32px;
  }

  .progress-header:hover {
    background: var(--gray-50);
  }

  .progress-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    flex: 1;
    min-width: 0;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    transition: all var(--transition-fast);
  }

  .status-dot.active {
    background: var(--primary-500);
    animation: pulse 2s infinite;
  }

  .status-dot.complete {
    background: var(--green-500);
  }

  .status-dot.error {
    background: var(--red-500);
  }

  .status-dot.idle {
    background: var(--gray-300);
  }

  .progress-text {
    flex: 1;
    min-width: 0;
  }

  .stage-name {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
    text-transform: capitalize;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .progress-message {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .progress-stats {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    flex-shrink: 0;
  }

  .progress-percentage {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    min-width: 40px;
    text-align: right;
  }

  .update-count {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    background: var(--gray-100);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: var(--font-weight-medium);
  }

  .expand-icon {
    font-size: 10px;
    color: var(--text-secondary);
    transition: transform var(--transition-fast);
    margin-left: var(--spacing-xs);
  }

  .expand-icon.expanded {
    transform: rotate(180deg);
  }

  .progress-bar {
    height: 2px;
    background: var(--gray-200);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--primary-500), var(--primary-600));
    transition: width 0.3s ease;
    position: relative;
  }

  .progress-fill.active::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(255, 255, 255, 0.4),
      transparent
    );
    animation: shimmer 1.5s infinite;
  }

  .progress-details {
    max-height: 0;
    overflow: hidden;
    transition: max-height var(--transition-fast) ease-out;
    border-top: 1px solid var(--border-light);
  }

  .progress-details.expanded {
    max-height: 200px;
  }

  .details-content {
    padding: var(--spacing-md);
  }

  .stage-pills {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-xs);
    margin-bottom: var(--spacing-sm);
  }

  .stage-pill {
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-size: 10px;
    font-weight: var(--font-weight-medium);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    transition: all var(--transition-fast);
  }

  .stage-pill.completed {
    background: var(--green-100);
    color: var(--green-700);
  }

  .stage-pill.active {
    background: var(--primary-100);
    color: var(--primary-700);
    animation: pulse 2s infinite;
  }

  .stage-pill.pending {
    background: var(--gray-100);
    color: var(--gray-600);
  }

  .stage-pill.error {
    background: var(--red-100);
    color: var(--red-700);
  }

  .time-estimate {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    text-align: center;
    margin-top: var(--spacing-sm);
  }

  .close-button {
    background: none;
    border: none;
    font-size: 12px;
    color: var(--text-secondary);
    cursor: pointer;
    padding: 2px;
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
    margin-left: var(--spacing-xs);
  }

  .close-button:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .minimized {
    padding: var(--spacing-xs) var(--spacing-md);
  }

  .minimized .stage-name {
    font-size: var(--font-size-xs);
  }

  .minimized .progress-message {
    display: none;
  }

  .minimized .progress-percentage {
    font-size: var(--font-size-xs);
    min-width: 30px;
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

  @keyframes shimmer {
    0% {
      transform: translateX(-100%);
    }
    100% {
      transform: translateX(100%);
    }
  }

  @keyframes slideDown {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .progress-indicator.entering {
    animation: slideDown 0.3s ease-out;
  }

  /* Sidebar optimizations */
  @media (max-width: 400px) {
    .progress-header {
      padding: var(--spacing-xs) var(--spacing-sm);
      min-height: 24px;
    }

    .progress-title {
      font-size: var(--font-size-xs);
    }

    .progress-percentage {
      font-size: var(--font-size-xs);
      min-width: 30px;
    }

    .update-count {
      font-size: 10px;
      padding: 1px 4px;
    }

    .stage-pill {
      font-size: 8px;
      padding: 1px 4px;
    }

    .progress-details.expanded {
      max-height: 150px;
    }

    .details-content {
      padding: var(--spacing-sm);
    }
  }

  /* Container query for tight spaces */
  @container (max-width: 350px) {
    .progress-message {
      display: none;
    }

    .stage-pills {
      gap: 2px;
    }

    .close-button {
      padding: 1px;
      font-size: 10px;
    }
  }
`;
