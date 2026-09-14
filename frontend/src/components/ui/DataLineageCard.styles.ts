import { css } from "lit";

export const styles = css`
  :host {
    position: relative;
    display: inline-block;
  }

  .lineage-card {
    position: fixed;
    background: var(--surface);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-md);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
    padding: var(--spacing-md);
    max-width: 320px;
    z-index: 1000;
    font-family: var(--font-family);
    opacity: 0;
    transform: translateY(-10px);
    transition: all var(--transition-fast);
    pointer-events: none;
  }

  .lineage-card.visible {
    opacity: 1;
    transform: translateY(0);
    pointer-events: auto;
  }

  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--spacing-sm);
    padding-bottom: var(--spacing-sm);
    border-bottom: 1px solid var(--border-light);
  }

  .card-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0;
  }

  .close-button {
    background: none;
    border: none;
    font-size: var(--font-size-lg);
    color: var(--text-secondary);
    cursor: pointer;
    padding: 0;
    width: 20px;
    height: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
  }

  .close-button:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .value-info {
    margin-bottom: var(--spacing-md);
  }

  .current-value {
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text);
    background: var(--gray-50);
    padding: var(--spacing-xs) var(--spacing-sm);
    border-radius: var(--radius-sm);
    margin-bottom: var(--spacing-xs);
  }

  .value-change {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }

  .old-value {
    text-decoration: line-through;
    color: var(--red-600);
  }

  .citations-section {
    margin-bottom: var(--spacing-md);
  }

  .section-title {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin: 0 0 var(--spacing-sm) 0;
  }

  .citations-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
  }

  .citation-item {
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    padding: var(--spacing-sm);
    border-left: 3px solid var(--primary-500);
  }

  .citation-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--spacing-xs);
  }

  .source-info {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
  }

  .source-icon {
    width: 16px;
    height: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    background: var(--primary-100);
    color: var(--primary-700);
    border-radius: var(--radius-sm);
  }

  .source-name {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    color: var(--text);
  }

  .confidence-badge {
    font-size: var(--font-size-xs);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: var(--font-weight-medium);
  }

  .confidence-badge.high {
    background: var(--green-100);
    color: var(--green-700);
  }

  .confidence-badge.medium {
    background: var(--yellow-100);
    color: var(--yellow-700);
  }

  .confidence-badge.low {
    background: var(--red-100);
    color: var(--red-700);
  }

  .citation-location {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    margin-bottom: var(--spacing-xs);
  }

  .extracted-text {
    font-size: var(--font-size-xs);
    color: var(--text);
    background: var(--white);
    padding: var(--spacing-xs);
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-light);
    font-style: italic;
    line-height: 1.3;
  }

  .extraction-method {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
    color: var(--text-secondary);
    background: var(--gray-100);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    margin-top: var(--spacing-xs);
  }

  .transformations-section {
    margin-bottom: var(--spacing-md);
  }

  .transformations-list {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs);
  }

  .transformation-item {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    padding: var(--spacing-xs);
    background: var(--blue-50);
    border-radius: var(--radius-sm);
    border-left: 2px solid var(--blue-500);
  }

  .lineage-flow {
    display: flex;
    align-items: center;
    gap: var(--spacing-xs);
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    padding: var(--spacing-sm);
    background: var(--gray-50);
    border-radius: var(--radius-sm);
    border: 1px dashed var(--border-light);
  }

  .flow-step {
    padding: 2px 6px;
    background: var(--white);
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-light);
    font-weight: var(--font-weight-medium);
  }

  .flow-arrow {
    color: var(--text-secondary);
  }

  .metadata {
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
    text-align: center;
    padding-top: var(--spacing-sm);
    border-top: 1px solid var(--border-light);
  }

  .view-source-btn {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-xs);
    font-size: var(--font-size-xs);
    color: var(--primary-600);
    text-decoration: none;
    padding: var(--spacing-xs) var(--spacing-sm);
    border: 1px solid var(--primary-200);
    border-radius: var(--radius-sm);
    background: var(--primary-50);
    transition: all var(--transition-fast);
    margin-top: var(--spacing-xs);
  }

  .view-source-btn:hover {
    background: var(--primary-100);
    border-color: var(--primary-300);
    text-decoration: none;
  }
`;
