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
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      margin: var(--spacing-md) 0;
      height: 300px;
      position: relative;
    }

    .resize-handle {
      position: absolute;
      top: -3px;
      left: 0;
      right: 0;
      height: 6px;
      cursor: ns-resize;
      background: transparent;
      z-index: 10;
    }

    .resize-handle:hover {
      background: var(--primary-200);
    }

    .resize-handle::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 50%;
      transform: translateX(-50%);
      width: 30px;
      height: 2px;
      background: var(--border-light);
      border-radius: 1px;
    }

    .resize-handle:hover::after {
      background: var(--primary-500);
    }

    .container-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--spacing-sm) var(--spacing-md);
      background: var(--surface);
      border-bottom: 1px solid var(--border-light);
      cursor: pointer;
      transition: background-color var(--transition-fast);
    }

    .container-header:hover {
      background: var(--gray-50);
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
    }

    .status-indicator {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--gray-300);
      transition: all var(--transition-fast);
    }

    .status-indicator.active {
      background: var(--primary-500);
      animation: pulse 2s infinite;
    }

    .status-indicator.complete {
      background: var(--green-500);
    }

    .container-title {
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-medium);
      color: var(--text);
      margin: 0;
    }

    .update-count {
      font-size: var(--font-size-xs);
      color: var(--text-secondary);
      background: var(--gray-100);
      padding: 2px 6px;
      border-radius: var(--radius-sm);
      margin-left: var(--spacing-xs);
    }

    .header-controls {
      display: flex;
      align-items: center;
      gap: var(--spacing-xs);
    }

    .view-toggle {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
    }

    .view-label {
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-medium);
      color: var(--text);
    }

    .expand-icon {
      font-size: 12px;
      color: var(--text-secondary);
      transition: transform var(--transition-fast);
      margin-left: var(--spacing-xs);
    }

    .expand-icon.expanded {
      transform: rotate(180deg);
    }

    .container-content {
      max-height: 0;
      overflow: hidden;
      transition: max-height 0.3s ease-out;
    }

    .container-content.expanded {
      max-height: calc(100% - 60px); /* Reserve space for header */
      overflow-y: auto;
    }

    .content-panel {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .panel-tabs {
      display: flex;
      border-bottom: 1px solid var(--border-light);
      margin-bottom: var(--spacing-sm);
    }

    .tab-btn {
      flex: 1;
      padding: var(--spacing-xs) var(--spacing-sm);
      font-size: var(--font-size-xs);
      border: none;
      background: none;
      color: var(--text-secondary);
      cursor: pointer;
      border-bottom: 2px solid transparent;
      transition: all var(--transition-fast);
    }

    .tab-btn.active {
      color: var(--primary-500);
      border-bottom-color: var(--primary-500);
    }

    .tab-btn:hover {
      background: var(--gray-50);
    }

    .tab-panel {
      display: none;
      flex: 1;
      overflow-y: auto;
      min-height: 0; /* Allow flex shrinking */
      max-height: 100%; /* Constrain to parent */
    }

    .tab-panel.active {
      display: flex;
      flex-direction: column;
    }

    .tab-panel.hidden {
      display: none !important;
    }

    .summary-view {
      padding: var(--spacing-sm);
      background: var(--surface);
      border-radius: var(--radius-sm);
      margin-bottom: var(--spacing-sm);
      font-size: var(--font-size-xs);
    }

    .summary-stats {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--spacing-xs);
    }

    .stat-item {
      display: flex;
      align-items: center;
      gap: 4px;
      color: var(--text-secondary);
    }

    .stat-indicator {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    .stat-indicator.tables {
      background: var(--green-500);
    }

    .stat-indicator.thoughts {
      background: var(--blue-500);
    }

    .stat-indicator.activities {
      background: var(--purple-500);
    }

    .current-stage {
      font-size: var(--font-size-xs);
      color: var(--primary-600);
      font-weight: var(--font-weight-medium);
      text-transform: capitalize;
    }


    .floating-summary {
      position: absolute;
      top: -8px;
      right: 60px; /* Move left to avoid overlapping with Pro tab */
      background: var(--primary-500);
      color: white;
      font-size: 8px;
      padding: 2px 4px;
      border-radius: 8px;
      font-weight: var(--font-weight-medium);
      z-index: 1;
      animation: slideDown 0.3s ease-out;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 150px;
      color: var(--text-secondary);
      text-align: center;
      font-size: var(--font-size-sm);
    }

    .empty-icon {
      font-size: 24px;
      margin-bottom: var(--spacing-sm);
      opacity: 0.5;
    }

    .hidden {
      display: none;
    }

    @keyframes pulse {
      0%, 100% {
        opacity: 1;
        transform: scale(1);
      }
      50% {
        opacity: 0.7;
        transform: scale(1.1);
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

    /* Compact mode adjustments */
    :host(.compact) .container-header {
      padding: var(--spacing-xs) var(--spacing-sm);
    }

    :host(.compact) .container-title {
      font-size: var(--font-size-xs);
    }


    /* Sidebar-specific optimizations */
    @media (max-width: 400px) {
      :host {
        max-width: 100%;
        margin: var(--spacing-xs) 0;
      }


      .container-title {
        font-size: var(--font-size-xs);
      }

      .update-count {
        font-size: 10px;
        padding: 1px 4px;
      }


      .keyboard-hint {
        display: none; /* Hide in very compact mode */
      }
    }

    }
  `;
