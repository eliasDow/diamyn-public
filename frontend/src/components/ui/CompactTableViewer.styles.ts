import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    width: 100%;
    font-family: var(--font-family);
    background: var(--background);
  }

  .viewer-header {
    padding: var(--spacing-sm) var(--spacing-md);
    background: var(--surface);
    border-bottom: 1px solid var(--border-light);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-sm);
  }

  .table-selector {
    flex: 1;
    min-width: 0;
  }

  .table-select {
    width: 100%;
    padding: var(--spacing-xs) var(--spacing-sm);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
    background: var(--surface);
    color: var(--text);
  }

  .view-mode-toggle {
    display: flex;
    background: var(--gray-100);
    border-radius: var(--radius-sm);
    padding: 2px;
  }

  .view-mode-btn {
    padding: var(--spacing-xs) var(--spacing-sm);
    font-size: var(--font-size-xs);
    border: none;
    background: none;
    color: var(--text-secondary);
    cursor: pointer;
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
  }

  .view-mode-btn.active {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  }

  .table-container {
    flex: 1;
    overflow: auto;
    padding: var(--spacing-sm);
  }

  .table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-sm);
    background: var(--surface);
    border-radius: var(--radius-sm);
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    table-layout: fixed; /* Make columns equal width */
  }

  .table-cell {
    padding: var(--spacing-sm);
    border: 1px solid var(--border-light);
    text-align: left;
    vertical-align: top;
    width: auto; /* Remove fixed width */
    min-width: 60px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    position: relative;
    transition: all var(--transition-fast);
  }

  .table-cell.header {
    background: var(--gray-50);
    font-weight: var(--font-weight-medium);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .table-cell.changed {
    background: var(--green-100) !important;
    border-color: var(--green-300) !important;
    color: var(--green-800);
    font-weight: var(--font-weight-medium);
    animation: cellUpdate 0.6s ease-out;
  }

  .table-cell.processing {
    background: var(--blue-50);
    border-color: var(--blue-200);
    position: relative;
  }

  .table-cell.processing::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--blue-500);
    animation: progress 1.5s ease-in-out infinite;
  }

  .cell-content {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .original-value {
    text-decoration: line-through;
    color: var(--red-600);
    font-size: 10px;
    opacity: 0.8;
  }

  .new-value {
    color: var(--green-700);
    font-weight: var(--font-weight-medium);
  }

  .diff-indicator {
    display: inline-block;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    margin-right: 4px;
  }

  .diff-indicator.added {
    background: var(--green-500);
  }

  .diff-indicator.modified {
    background: var(--blue-500);
  }

  .diff-indicator.removed {
    background: var(--red-500);
  }

  .citation-tooltip {
    position: absolute;
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%);
    background: var(--gray-900);
    color: var(--white);
    padding: var(--spacing-xs);
    border-radius: var(--radius-sm);
    font-size: 10px;
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--transition-fast);
    z-index: 10;
  }

  .table-cell:hover .citation-tooltip {
    opacity: 1;
  }

  .citation-indicator {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 6px;
    height: 6px;
    background: var(--blue-500);
    border-radius: 50%;
    font-size: 8px;
    color: var(--white);
    display: flex;
    align-items: center;
    justify-content: center;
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
    font-size: 32px;
    margin-bottom: var(--spacing-md);
    opacity: 0.5;
  }

  .table-meta {
    padding: var(--spacing-xs) var(--spacing-sm);
    background: var(--gray-50);
    border-top: 1px solid var(--border-light);
    font-size: 10px;
    color: var(--text-secondary);
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .legend {
    display: flex;
    gap: var(--spacing-sm);
    align-items: center;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
  }

  .legend-color {
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  .legend-color.changed {
    background: var(--green-500);
  }

  .legend-color.processing {
    background: var(--blue-500);
  }

  .scroll-indicator {
    text-align: center;
    padding: var(--spacing-xs);
    color: var(--text-secondary);
    font-size: 10px;
    background: var(--gray-50);
  }

  @keyframes cellUpdate {
    0% {
      background: var(--green-200);
      transform: scale(1.05);
    }
    50% {
      background: var(--green-100);
    }
    100% {
      background: var(--green-50);
      transform: scale(1);
    }
  }

  @keyframes progress {
    0% {
      transform: translateX(-100%);
      opacity: 0;
    }
    50% {
      opacity: 1;
    }
    100% {
      transform: translateX(100%);
      opacity: 0;
    }
  }

  .compact .table-cell {
    padding: var(--spacing-xs);
    min-width: 50px;
    font-size: var(--font-size-xs);
  }

  .compact .table-container {
    min-height: 200px;
    max-height: 400px;
  }
`;
