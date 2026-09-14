import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    font-family: var(--font-family);
    width: 100%;
  }

  .diff-container {
    border: 1px solid var(--border-light);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--surface);
  }

  .diff-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-sm) var(--spacing-md);
    background: var(--gray-50);
    border-bottom: 1px solid var(--border-light);
  }

  .diff-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    margin: 0;
  }

  .diff-stats {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
    font-size: var(--font-size-xs);
  }

  .stat-item {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
  }

  .stat-indicator {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .stat-indicator.added {
    background: var(--green-500);
  }

  .stat-indicator.removed {
    background: var(--red-500);
  }

  .stat-indicator.modified {
    background: var(--blue-500);
  }

  .collapse-button {
    background: none;
    border: none;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    cursor: pointer;
    padding: var(--spacing-xs);
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
  }

  .collapse-button:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .diff-content {
    overflow: hidden;
    transition: max-height var(--transition-fast) ease-out;
  }

  .diff-content.collapsed {
    max-height: 0;
  }

  .diff-content.expanded {
    max-height: 500px;
    overflow-y: auto;
  }

  /* Inline Mode */
  .inline-diff {
    padding: var(--spacing-md);
    line-height: 1.6;
    font-size: var(--font-size-sm);
    word-wrap: break-word;
    white-space: pre-wrap;
  }

  .diff-text {
    display: inline;
  }

  .diff-change {
    position: relative;
    transition: all var(--transition-fast);
    border-radius: 2px;
    padding: 1px 2px;
    margin: 0 1px;
  }

  .diff-change.highlight {
    box-shadow: 0 0 0 2px var(--primary-300);
    z-index: 1;
  }

  .diff-equal {
    /* No styling for unchanged text */
  }

  .diff-insert {
    background: var(--green-100);
    color: var(--green-800);
    border-bottom: 2px solid var(--green-500);
  }

  .diff-delete {
    background: var(--red-100);
    color: var(--red-800);
    text-decoration: line-through;
    border-bottom: 2px solid var(--red-500);
  }

  .diff-replace {
    background: var(--blue-100);
    color: var(--blue-800);
    border-bottom: 2px solid var(--blue-500);
  }

  .diff-replace .old-text {
    background: var(--red-100);
    color: var(--red-800);
    text-decoration: line-through;
    margin-right: var(--spacing-xs);
  }

  .diff-replace .new-text {
    background: var(--green-100);
    color: var(--green-800);
  }

  /* Side-by-side Mode */
  .side-by-side-diff {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .diff-column {
    padding: var(--spacing-md);
    font-size: var(--font-size-sm);
    line-height: 1.6;
    word-wrap: break-word;
  }

  .diff-column.original {
    background: var(--red-25);
    border-right: 1px solid var(--border-light);
  }

  .diff-column.modified {
    background: var(--green-25);
  }

  .column-header {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin-bottom: var(--spacing-sm);
    padding-bottom: var(--spacing-xs);
    border-bottom: 1px solid var(--border-light);
  }

  /* Unified Mode */
  .unified-diff {
    padding: var(--spacing-md);
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-xs);
    line-height: 1.4;
    background: var(--gray-50);
  }

  .diff-line {
    display: flex;
    align-items: flex-start;
    padding: 2px 0;
    border-radius: 2px;
  }

  .line-number {
    width: 40px;
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
    text-align: right;
    padding-right: var(--spacing-sm);
    flex-shrink: 0;
    user-select: none;
  }

  .line-content {
    flex: 1;
    white-space: pre-wrap;
    word-wrap: break-word;
  }

  .line-prefix {
    width: 20px;
    text-align: center;
    font-weight: bold;
    flex-shrink: 0;
  }

  .diff-line.added {
    background: var(--green-50);
  }

  .diff-line.added .line-prefix {
    color: var(--green-600);
  }

  .diff-line.removed {
    background: var(--red-50);
  }

  .diff-line.removed .line-prefix {
    color: var(--red-600);
  }

  .diff-line.context {
    color: var(--text-secondary);
  }

  /* Animations */
  .animated .diff-change {
    animation-duration: 0.6s;
    animation-timing-function: ease-out;
    animation-fill-mode: both;
  }

  .animated .diff-insert {
    animation-name: insertAnimation;
  }

  .animated .diff-delete {
    animation-name: deleteAnimation;
  }

  .animated .diff-replace {
    animation-name: replaceAnimation;
  }

  @keyframes insertAnimation {
    from {
      background: var(--green-300);
      transform: scale(1.1);
    }
    to {
      background: var(--green-100);
      transform: scale(1);
    }
  }

  @keyframes deleteAnimation {
    from {
      background: var(--red-300);
      transform: scale(1.1);
    }
    to {
      background: var(--red-100);
      transform: scale(1);
    }
  }

  @keyframes replaceAnimation {
    from {
      background: var(--blue-300);
      transform: scale(1.1);
    }
    to {
      background: var(--blue-100);
      transform: scale(1);
    }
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

  .source-info {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    font-style: italic;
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
`;
