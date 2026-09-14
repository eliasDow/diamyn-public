import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--surface);
    border-radius: var(--radius-lg);
    overflow: hidden;
    opacity: 0;
    transform: translateY(10px);
    transition:
      opacity 0.4s ease,
      transform 0.4s ease;
  }

  :host(.fade-in) {
    opacity: 1;
    transform: translateY(0);
  }

  .tab-header {
    display: flex;
    border-bottom: 1px solid var(--border-light);
    background: var(--gray-50);
  }

  .tab-btn {
    flex: 1;
    padding: var(--spacing-sm) var(--spacing-md);
    border: none;
    background: none;
    cursor: pointer;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text-secondary);
    transition: all var(--transition-fast);
  }

  .tab-btn.active {
    background: var(--surface);
    color: var(--text);
    border-bottom: 2px solid var(--primary-500);
  }

  .tab-btn:hover:not(.active) {
    background: var(--gray-100);
  }

  .tab-content {
    flex: 1;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .streaming-container {
    flex: 1;
    padding: var(--spacing-lg);
    font-family: var(--font-family);
    line-height: 1.6;
    color: var(--text);
    background: linear-gradient(to bottom, var(--surface), var(--gray-25));
    max-height: 400px;
    overflow-y: auto;
    scroll-behavior: smooth;
    position: relative;
  }

  /* Add a subtle gradient at the top when scrolled */
  .streaming-container::before {
    content: "";
    position: sticky;
    top: 0;
    left: 0;
    right: 0;
    height: 20px;
    background: linear-gradient(var(--surface), transparent);
    pointer-events: none;
    z-index: 1;
    opacity: 0;
    transition: opacity var(--transition-fast);
  }

  .streaming-container.scrolled::before {
    opacity: 1;
  }

  .streaming-container::-webkit-scrollbar {
    width: 6px;
  }

  .streaming-container::-webkit-scrollbar-track {
    background: transparent;
  }

  .streaming-container::-webkit-scrollbar-thumb {
    background: var(--gray-300);
    border-radius: 3px;
  }

  .streaming-container::-webkit-scrollbar-thumb:hover {
    background: var(--gray-400);
  }

  .update-group {
    margin-bottom: var(--spacing-md);
    opacity: 0;
    transform: translateY(4px);
    animation: slideIn 0.2s ease-out forwards;
  }

  .update-content {
    font-size: var(--font-size-sm);
    color: var(--text);
    transition: all 0.15s ease;
  }

  .thinking {
    color: var(--blue-600);
    font-style: italic;
  }

  .processing {
    color: var(--gray-600);
  }

  .cell-update {
    color: var(--green-700);
    background: var(--green-50);
    padding: var(--spacing-xs) var(--spacing-sm);
    border-radius: var(--radius-md);
    border-left: 3px solid var(--green-400);
    margin: var(--spacing-xs) 0;
  }

  .progress {
    color: var(--primary-600);
    font-weight: var(--font-weight-medium);
  }

  .complete {
    color: var(--green-600);
    font-weight: var(--font-weight-medium);
  }

  .error {
    color: var(--red-600);
    background: var(--red-50);
    padding: var(--spacing-xs) var(--spacing-sm);
    border-radius: var(--radius-md);
    border-left: 3px solid var(--red-400);
    margin: var(--spacing-xs) 0;
  }

  .tool-call {
    background: var(--surface);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-lg);
    padding: var(--spacing-md);
    margin: var(--spacing-sm) 0;
    position: relative;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    opacity: 0;
    transform: translateY(8px) scale(0.95) translateZ(0);
    animation: slideInTool 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
    animation-fill-mode: none;
    will-change: transform, opacity;
    contain: layout style paint;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    backface-visibility: hidden;
    perspective: 1000px;
  }

  .tool-call.running {
    border-left: 4px solid var(--blue-500);
    background: var(--blue-25);
    animation:
      slideInTool 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards,
      pulseRunning 2s ease-in-out infinite 0.5s;
    transform: none;
  }

  .tool-call.complete {
    border-left: 4px solid var(--green-500);
    background: var(--green-25);
    animation:
      slideInTool 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards,
      completeEffect 0.4s ease-out 0.3s forwards;
    transform: translateZ(0);
  }

  .tool-call.error {
    border-left: 4px solid var(--red-500);
    background: var(--red-25);
    animation:
      slideInTool 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards,
      errorEffect 0.3s ease-out 0.3s forwards;
  }

  /* Stagger multiple tool calls */
  .tool-call:nth-of-type(1) {
    animation-delay: 0.1s;
  }

  .tool-call:nth-of-type(2) {
    animation-delay: 0.2s;
  }

  .tool-call:nth-of-type(3) {
    animation-delay: 0.3s;
  }

  .tool-call:nth-of-type(4) {
    animation-delay: 0.4s;
  }

  .tool-call:nth-of-type(n + 5) {
    animation-delay: 0.5s;
  }

  /* Final state after animation completes */
  .tool-call.animated {
    opacity: 1;
    transform: none;
    will-change: auto;
  }

  .thinking-section {
    margin-bottom: var(--spacing-md);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-md);
    background: var(--gray-25);
    overflow: hidden;
  }

  .thinking-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-sm) var(--spacing-md);
    background: var(--gray-50);
    border-bottom: 1px solid var(--border-light);
    cursor: pointer;
    transition: background-color var(--transition-fast);
  }

  .thinking-header:hover {
    background: var(--gray-100);
  }

  .thinking-header-left {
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

  .thinking-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
  }

  .thinking-expand {
    font-size: 12px;
    color: var(--text-secondary);
    transition: transform var(--transition-fast);
  }

  .thinking-expand.expanded {
    transform: rotate(180deg);
  }

  .thinking-content {
    max-height: 60px;
    overflow-y: auto;
    transition: max-height var(--transition-fast) ease-out;
    position: relative;
  }

  .thinking-content.expanded {
    max-height: 300px;
  }

  .thinking-content::-webkit-scrollbar {
    width: 4px;
  }

  .thinking-content::-webkit-scrollbar-track {
    background: transparent;
  }

  .thinking-content::-webkit-scrollbar-thumb {
    background: var(--gray-300);
    border-radius: 2px;
  }

  .thinking-text {
    padding: var(--spacing-sm) var(--spacing-md);
    color: var(--blue-600);
    font-style: italic;
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  .thinking-content:not(.expanded)::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 20px;
    background: linear-gradient(transparent, var(--gray-25));
    pointer-events: none;
  }

  .llm-message {
    padding: var(--spacing-md);
    margin-top: var(--spacing-md);
    border-top: 1px solid var(--border-light);
    line-height: 1.6;
    color: var(--text);
  }

  .event-stream {
    padding: var(--spacing-sm);
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }

  .event-item {
    padding: var(--spacing-xs);
    margin: var(--spacing-xs) 0;
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    border-left: 3px solid var(--gray-300);
    opacity: 0;
    transform: translateX(-4px);
    animation: slideInLeft 0.2s ease-out forwards;
  }

  .event-timestamp {
    color: var(--blue-600);
    font-weight: var(--font-weight-medium);
  }

  .event-stage {
    color: var(--purple-600);
    font-weight: var(--font-weight-medium);
  }

  .tool-header {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-xs);
  }

  .tool-name {
    font-weight: 600;
    color: var(--text);
    transform: translateZ(0);
    -webkit-font-smoothing: antialiased;
    font-smooth: always;
    text-rendering: optimizeLegibility;
    transform-origin: left center;
    will-change: auto;
  }

  .tool-status {
    font-size: var(--font-size-xs);
    padding: 2px 8px;
    border-radius: var(--radius-full);
    font-weight: var(--font-weight-medium);
  }

  .tool-status.running {
    background: var(--blue-100);
    color: var(--blue-700);
  }

  .tool-status.complete {
    background: var(--green-100);
    color: var(--green-700);
  }

  .tool-status.error {
    background: var(--red-100);
    color: var(--red-700);
  }

  .tool-spinner {
    width: 12px;
    height: 12px;
    border: 2px solid var(--blue-200);
    border-top: 2px solid var(--blue-500);
    border-radius: 50%;
    animation: spin 0.8s ease-in-out infinite;
    opacity: 0;
    animation-delay: 0.2s;
    animation:
      fadeInSpin 0.3s ease-out forwards,
      spin 0.8s ease-in-out infinite 0.3s;
  }

  .tool-progress {
    margin-top: var(--spacing-sm);
    font-size: var(--font-size-xs);
    color: var(--text-muted);
  }

  .progress-bar {
    width: 200px;
    height: 4px;
    background: var(--gray-200);
    border-radius: 2px;
    overflow: hidden;
    margin: var(--spacing-xs) 0;
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--primary-500), var(--primary-400));
    border-radius: 2px;
    transition: width 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94);
    transform-origin: left center;
    animation: progressAppear 0.3s ease-out forwards;
  }

  .cell-details {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    margin-top: var(--spacing-xs);
    font-family: "Monaco", "Menlo", monospace;
  }

  .value-change {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-xs);
    margin-top: var(--spacing-xs);
  }

  .old-value {
    background: var(--red-100);
    color: var(--red-700);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    text-decoration: line-through;
    font-size: var(--font-size-xs);
  }

  .new-value {
    background: var(--green-100);
    color: var(--green-700);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: var(--font-weight-medium);
    font-size: var(--font-size-xs);
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--text-muted);
    text-align: center;
  }

  .empty-icon {
    font-size: 48px;
    margin-bottom: var(--spacing-md);
    opacity: 0.5;
  }

  .status-indicator {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    padding: var(--spacing-sm) var(--spacing-lg);
    background: var(--gray-50);
    border-bottom: 1px solid var(--border-light);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text-muted);
  }

  .streaming-dot {
    width: 8px;
    height: 8px;
    background: var(--primary-500);
    border-radius: 50%;
    animation: pulse 2s infinite;
  }

  @keyframes slideInTool {
    0% {
      opacity: 0;
      transform: translateY(8px) scale(0.95);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1) translateZ(0);
    }
  }

  @keyframes slideInLeft {
    from {
      opacity: 0;
      transform: translateX(-4px);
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
      opacity: 0.5;
      transform: scale(1.2);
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

  @keyframes pulseRunning {
    0%,
    100% {
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    }
    50% {
      box-shadow: 0 2px 8px rgba(59, 130, 246, 0.15);
    }
  }

  @keyframes completeEffect {
    0% {
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      background-color: var(--green-25);
    }
    50% {
      box-shadow: 0 4px 12px rgba(34, 197, 94, 0.2);
      background-color: var(--green-50);
    }
    100% {
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      background-color: var(--green-25);
    }
  }

  @keyframes errorEffect {
    0%,
    100% {
      transform: translateX(0) translateZ(0);
    }
    20%,
    60% {
      transform: translateX(-2px) translateZ(0);
    }
    40%,
    80% {
      transform: translateX(2px) translateZ(0);
    }
  }

  @keyframes fadeInSpin {
    from {
      opacity: 0;
      transform: scale(0.8);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes progressAppear {
    from {
      transform: scaleX(0);
      opacity: 0;
    }
    to {
      transform: scaleX(1);
      opacity: 1;
    }
  }
`;
