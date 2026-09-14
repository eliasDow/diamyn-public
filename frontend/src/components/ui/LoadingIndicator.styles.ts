import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }
  .loading-indicator {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: var(--spacing-lg, 16px);
    color: var(--gray-600, #4b5563);
    font-size: var(--font-size-sm, 0.875rem);
  }
  .loading-indicator.sm {
    padding: var(--spacing-sm, 8px);
    gap: 8px;
    font-size: var(--font-size-xs, 0.75rem);
  }
  .loading-indicator.lg {
    padding: var(--spacing-xl, 24px);
    gap: 16px;
    font-size: var(--font-size-base, 1rem);
  }

  /* Dots Animation */
  .loading-dots {
    display: flex;
    gap: 4px;
  }
  .loading-dot {
    width: 6px;
    height: 6px;
    background: var(--primary, #234075);
    border-radius: 50%;
    animation: loading-dot-bounce 1.4s ease-in-out infinite both;
  }
  .loading-dot:nth-child(1) {
    animation-delay: -0.32s;
  }
  .loading-dot:nth-child(2) {
    animation-delay: -0.16s;
  }
  .loading-dot:nth-child(3) {
    animation-delay: 0;
  }
  @keyframes loading-dot-bounce {
    0%,
    80%,
    100% {
      transform: scale(0);
      opacity: 0.5;
    }
    40% {
      transform: scale(1);
      opacity: 1;
    }
  }

  /* Spinner Animation */
  .loading-spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--gray-300, #d1d5db);
    border-top: 2px solid var(--primary, #234075);
    border-radius: 50%;
    animation: loading-spin 1s linear infinite;
  }
  .loading-indicator.sm .loading-spinner {
    width: 16px;
    height: 16px;
    border-width: 2px;
  }
  .loading-indicator.lg .loading-spinner {
    width: 24px;
    height: 24px;
    border-width: 3px;
  }
  @keyframes loading-spin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  /* Pulse Animation */
  .loading-pulse {
    width: 12px;
    height: 12px;
    background: var(--primary, #234075);
    border-radius: 50%;
    animation: loading-pulse 1.5s ease-in-out infinite;
  }
  .loading-indicator.sm .loading-pulse {
    width: 10px;
    height: 10px;
  }
  .loading-indicator.lg .loading-pulse {
    width: 16px;
    height: 16px;
  }
  @keyframes loading-pulse {
    0%,
    100% {
      opacity: 0.4;
      transform: scale(1);
    }
    50% {
      opacity: 1;
      transform: scale(1.2);
    }
  }

  .loading-message {
    font-weight: 500;
  }
`;
