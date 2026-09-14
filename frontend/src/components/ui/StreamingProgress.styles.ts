import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    width: 100%;
    font-family: var(--font-family);
  }

  .progress-container {
    background: var(--surface);
    border-radius: var(--radius-md);
    padding: var(--spacing-md);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .progress-container.compact {
    padding: var(--spacing-sm);
  }

  .progress-container.minimal {
    background: none;
    box-shadow: none;
    padding: var(--spacing-xs) 0;
  }

  .progress-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--spacing-md);
  }

  .progress-header.compact {
    margin-bottom: var(--spacing-sm);
  }

  .progress-header.minimal {
    margin-bottom: var(--spacing-xs);
  }

  .progress-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
  }

  .progress-title.compact {
    font-size: var(--font-size-xs);
  }

  .progress-percentage {
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    font-weight: var(--font-weight-medium);
  }

  .progress-percentage.compact {
    font-size: var(--font-size-xs);
  }

  .overall-progress {
    width: 100%;
    height: 8px;
    background: var(--gray-200);
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: var(--spacing-md);
  }

  .overall-progress.compact {
    height: 4px;
    margin-bottom: var(--spacing-sm);
  }

  .overall-progress.minimal {
    height: 2px;
    margin-bottom: var(--spacing-xs);
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--primary-500), var(--primary-600));
    border-radius: 4px;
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
      rgba(255, 255, 255, 0.3),
      transparent
    );
    animation: shimmer 1.5s infinite;
  }

  .stages-container {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
  }

  .stages-container.compact {
    gap: var(--spacing-xs);
  }

  .stage-item {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    padding: var(--spacing-xs) var(--spacing-sm);
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
  }

  .stage-item.active {
    background: var(--primary-50);
    border-left: 3px solid var(--primary-500);
  }

  .stage-item.complete {
    background: var(--green-50);
    border-left: 3px solid var(--green-500);
  }

  .stage-item.error {
    background: var(--red-50);
    border-left: 3px solid var(--red-500);
  }

  .stage-indicator {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    flex-shrink: 0;
    transition: all var(--transition-fast);
  }

  .stage-indicator.compact {
    width: 12px;
    height: 12px;
    font-size: 8px;
  }

  .stage-indicator.pending {
    background: var(--gray-300);
    color: var(--gray-600);
  }

  .stage-indicator.active {
    background: var(--primary-500);
    color: white;
    animation: pulse 2s infinite;
  }

  .stage-indicator.complete {
    background: var(--green-500);
    color: white;
  }

  .stage-indicator.error {
    background: var(--red-500);
    color: white;
  }

  .stage-content {
    flex: 1;
    min-width: 0;
  }

  .stage-name {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0 0 2px 0;
  }

  .stage-name.compact {
    font-size: var(--font-size-xs);
  }

  .stage-message {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    margin: 0;
    line-height: 1.3;
  }

  .stage-timing {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    margin-left: auto;
    text-align: right;
  }

  .stage-progress {
    width: 100%;
    height: 2px;
    background: var(--gray-200);
    border-radius: 1px;
    overflow: hidden;
    margin-top: var(--spacing-xs);
  }

  .stage-progress-fill {
    height: 100%;
    background: var(--primary-500);
    border-radius: 1px;
    transition: width 0.3s ease;
  }

  .status-pills {
    display: flex;
    gap: var(--spacing-xs);
    margin-top: var(--spacing-sm);
    flex-wrap: wrap;
  }

  .status-pill {
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-size: 10px;
    font-weight: var(--font-weight-medium);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .status-pill.thinking {
    background: var(--purple-100);
    color: var(--purple-700);
  }

  .status-pill.processing {
    background: var(--blue-100);
    color: var(--blue-700);
  }

  .status-pill.validating {
    background: var(--orange-100);
    color: var(--orange-700);
  }

  .status-pill.complete {
    background: var(--green-100);
    color: var(--green-700);
  }

  .status-pill.error {
    background: var(--red-100);
    color: var(--red-700);
  }

  .status-pill.streaming {
    background: var(--primary-100);
    color: var(--primary-700);
    animation: pulse 1.5s infinite;
  }

  .time-estimate {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    margin-top: var(--spacing-sm);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .time-estimate.compact {
    margin-top: var(--spacing-xs);
  }

  .hidden {
    display: none;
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

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .stage-item {
    animation: slideIn 0.3s ease-out;
  }
`;
