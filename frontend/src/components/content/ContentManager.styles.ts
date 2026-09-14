import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
    font-family: var(--font-family);
    height: 100%;
    isolation: isolate; /* Create new stacking context for better scroll isolation */
    overflow: hidden; /* Prevent scroll interference */
  }

  .content-manager {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: var(--spacing-4);
    background: var(--background);
    gap: var(--spacing-4);
  }

  .content-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-4);
    background: var(--surface);
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-sm);
  }

  .content-title {
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0;
  }

  .content-stats {
    display: flex;
    gap: var(--spacing-4);
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
    font-weight: var(--font-weight-medium);
  }

  .content-body {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: var(--spacing-4);
    min-height: 0;
    isolation: isolate; /* Create new stacking context for scroll isolation */
  }

  .tags-section,
  .files-section {
    background: var(--surface);
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-sm);
    padding: var(--spacing-4);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .tags-section {
    /* Dynamic sizing based on content */
  }

  .files-section {
    /* Dynamic sizing based on content */
  }

  /* Dynamic section sizing based on content count */
  .tags-section.has-many-tags {
    flex: 3;
    min-height: 400px;
  }

  .tags-section.has-some-tags {
    flex: 2;
    min-height: 280px;
  }

  .tags-section.has-few-tags {
    flex: 1;
    min-height: 180px;
  }

  .files-section.has-many-files {
    flex: 2;
    min-height: 300px;
  }

  .files-section.has-some-files {
    flex: 1;
    min-height: 200px;
  }

  .files-section.has-few-files {
    flex: 0;
    min-height: 140px;
  }

  /* No content states - minimal height */
  .tags-section.has-no-tags {
    flex: 0;
    min-height: 120px;
  }

  .files-section.has-no-files {
    flex: 0;
    min-height: 120px;
  }

  /* Empty state handling */
  .tags-section:empty .section-content,
  .files-section:empty .section-content {
    min-height: 80px;
  }

  /* When one section is empty, let the other take more space */
  .content-body:has(.tags-section.has-few-tags) .files-section {
    flex-grow: 1;
  }

  .content-body:has(.files-section.has-few-files) .tags-section {
    flex-grow: 1;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--spacing-3);
    padding-bottom: var(--spacing-2);
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }

  .section-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
  }

  .create-tag-btn {
    background: var(--primary);
    color: var(--white);
    border: none;
    border-radius: var(--radius-md);
    padding: var(--spacing-2) var(--spacing-3);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: background-color var(--transition-fast);
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    font-family: var(--font-family);
  }

  .create-tag-btn:hover {
    background: var(--primary-dark);
  }

  .section-title {
    font-size: var(--font-size-base);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
    margin: 0;
  }

  .section-content {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
  }

  .section-content::-webkit-scrollbar {
    width: 6px;
  }

  .section-content::-webkit-scrollbar-track {
    background: transparent;
  }

  .section-content::-webkit-scrollbar-thumb {
    background: var(--border, #e2e8f0);
    border-radius: 3px;
  }

  .section-content::-webkit-scrollbar-thumb:hover {
    background: var(--text-secondary, #64748b);
  }

  .tags-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: var(--space-2, 8px);
  }

  .tag-card {
    background: var(--surface, #ffffff);
    border: 1px solid var(--border, #e2e8f0);
    border-radius: var(--radius, 8px);
    padding: var(--space-3, 12px);
    cursor: pointer;
    transition: all 0.2s ease;
    min-height: var(--touch-target, 44px);
    display: flex;
    flex-direction: column;
    gap: var(--space-1, 4px);
    position: relative;
  }

  .tag-delete-btn {
    position: absolute;
    top: var(--space-1, 4px);
    right: var(--space-1, 4px);
    width: 20px;
    height: 20px;
    border: none;
    background: rgba(0, 0, 0, 0.05);
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transition: all 0.2s ease;
    color: var(--text-secondary, #64748b);
    z-index: 2;
  }

  .tag-card:hover .tag-delete-btn {
    opacity: 1;
  }

  .tag-delete-btn:hover {
    background: #fee2e2;
    color: #dc2626;
    transform: scale(1.1);
  }

  .tag-delete-btn.confirming {
    background: #dc2626;
    color: #ffffff;
    opacity: 1;
  }

  .tag-edit-btn {
    position: absolute;
    top: var(--space-1, 4px);
    right: 30px;
    width: 20px;
    height: 20px;
    border: none;
    background: rgba(0, 0, 0, 0.05);
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    transition: all 0.2s ease;
    color: var(--text-secondary, #64748b);
    z-index: 2;
    font-size: 10px;
  }

  .tag-card:hover .tag-edit-btn {
    opacity: 1;
  }

  .tag-edit-btn:hover {
    background: #dbeafe;
    color: #2563eb;
    transform: scale(1.1);
  }

  .tag-edit-form {
    position: absolute;
    top: var(--space-1, 4px);
    right: 30px;
    z-index: 3;
  }

  .tag-edit-input {
    width: 120px;
    height: 20px;
    border: 1px solid var(--primary, #2563eb);
    border-radius: var(--radius-sm, 4px);
    padding: 2px 6px;
    font-size: var(--text-xs, 12px);
    background: var(--white, #ffffff);
    color: var(--text-primary, #1e293b);
    outline: none;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.1);
  }

  .tag-edit-input:focus {
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
  }

  .tag-card:hover {
    border: 1px solid var(--accent, #0f172a) !important;
    box-shadow: var(--hover-shadow, 0 4px 12px rgba(0, 0, 0, 0.15));
  }

  .tag-card.drag-over {
    border-color: #059669;
    background: #f0fdf4;
    box-shadow: 0 0 0 2px rgba(5, 150, 105, 0.2);
  }

  .tag-primary {
    font-size: var(--text-sm, 14px);
    font-weight: 600;
    color: var(--text-primary, #1e293b);
    line-height: 1.3;
    display: flex;
    align-items: center;
    gap: var(--space-1, 4px);
  }

  .tag-slide-icon {
    font-size: var(--text-xs, 12px);
    opacity: 0.8;
  }

  .tag-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }

  .tag-metadata {
    font-size: var(--text-xs, 12px);
    color: var(--text-secondary, #64748b);
    font-weight: 500;
    margin-top: auto;
  }

  .loading {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-6, 24px);
    color: var(--text-secondary, #64748b);
    flex-direction: column;
    gap: var(--space-4, 16px);
  }

  .loading-text {
    font-size: var(--text-sm, 14px);
    font-weight: 500;
  }

  @media (max-width: 480px) {
    .tags-grid {
      grid-template-columns: 1fr;
    }

    .content-manager {
      padding: var(--space-1, 4px);
      gap: var(--space-2, 8px);
    }

    .tags-section,
    .files-section {
      padding: var(--space-3, 12px);
    }
  }
`;
