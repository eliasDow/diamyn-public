import { css } from "lit";

export const styles = css`
  :host {
    display: block;
  }

  .file-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: var(--space-2, 8px);
    margin: 0;
    padding: 0;
    list-style: none;
    width: 100%;
    max-width: 100%;
    overflow: visible;
  }

  .file-item {
    display: flex;
    flex-direction: column;
    gap: var(--space-1, 4px);
    background: var(--surface, #ffffff);
    border-radius: var(--radius, 8px);
    padding: var(--space-3, 12px);
    border: 1px solid var(--border, #e2e8f0);
    box-shadow: var(--card-shadow, 0 1px 3px rgba(0, 0, 0, 0.1));
    transition: all 0.2s ease;
    cursor: pointer;
    user-select: none;
    position: relative;
    min-height: var(--touch-target, 44px);
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .file-item:hover {
    border: 1px solid var(--accent, #0f172a) !important;
    box-shadow: var(--hover-shadow, 0 4px 12px rgba(0, 0, 0, 0.15));
  }

  .file-item.selected {
    border-color: var(--accent, #0f172a);
    background: var(--surface-secondary, #f8fafc);
  }

  .file-item.dragging {
    opacity: 0.5;
    transform: scale(0.95);
  }

  .file-header {
    display: flex;
    align-items: center;
    gap: var(--space-2, 8px);
    width: 100%;
    min-width: 0;
  }

  .file-icon {
    flex-shrink: 0;
    min-width: 32px;
    padding: 4px 2px;
    border-radius: var(--radius-sm);
    color: var(--primary);
    background: var(--primary-100);
    text-align: center;
    font-size: 10px;
    font-weight: 600;
  }

  .file-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1, 4px);
  }

  .file-name {
    font-weight: 600;
    color: var(--text-primary, #1e293b);
    font-size: var(--text-sm, 14px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-meta {
    font-size: var(--text-xs, 12px);
    color: var(--text-secondary, #64748b);
    font-weight: 500;
    margin-top: auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-actions {
    display: flex;
    align-items: center;
    gap: var(--space-1, 4px);
    opacity: 0;
    transition: opacity 0.2s ease;
    position: relative;
  }

  .file-item:hover .file-actions {
    opacity: 1;
  }

  .file-delete-btn {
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

  .file-item:hover .file-delete-btn {
    opacity: 1;
  }

  .file-delete-btn:hover {
    background: #fee2e2;
    color: #dc2626;
    transform: scale(1.1);
  }

  .file-delete-btn.confirming {
    background: #dc2626;
    color: #ffffff;
    opacity: 1;
  }

  .file-menu-btn {
    width: 24px;
    height: 24px;
    background: none;
    border: none;
    color: var(--text-secondary, #64748b);
    cursor: pointer;
    border-radius: var(--radius, 8px);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    flex-shrink: 0;
  }

  .file-menu-btn:hover {
    background: var(--surface-secondary, #f8fafc);
    color: var(--text-primary, #1e293b);
  }

  .file-menu-btn.active {
    background: var(--primary, #667eea);
    color: var(--white, #ffffff);
  }

  .file-menu-dropdown {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    background: var(--surface, #ffffff);
    border: 1px solid var(--border, #e2e8f0);
    border-radius: var(--radius, 8px);
    box-shadow: var(--hover-shadow, 0 4px 12px rgba(0, 0, 0, 0.15));
    padding: var(--space-1, 4px);
    z-index: 9999;
    min-width: 120px;
    opacity: 1;
    visibility: visible;
  }

  .file-menu-dropdown button {
    width: 100%;
    padding: var(--space-2, 8px) var(--space-3, 12px);
    background: none;
    border: none;
    text-align: left;
    font-size: var(--text-sm, 14px);
    color: var(--text-primary, #1e293b);
    cursor: pointer;
    border-radius: var(--radius, 8px);
    transition: all 0.2s ease;
    min-height: var(--touch-target, 44px);
    display: flex;
    align-items: center;
    font-family: var(--font-family);
    font-weight: var(--font-weight-medium);
    gap: var(--space-2, 8px);
  }

  .file-menu-dropdown button:first-child {
    border-bottom: 1px solid var(--border, #e2e8f0);
    border-radius: var(--radius, 8px) var(--radius, 8px) 0 0;
  }

  .file-menu-dropdown button:last-child {
    border-radius: 0 0 var(--radius, 8px) var(--radius, 8px);
  }

  .file-menu-dropdown button:hover {
    background: var(--surface-secondary, #f8fafc);
    color: var(--text-primary, #1e293b);
    transform: translateY(-1px);
  }

  .file-menu-dropdown button:active {
    transform: translateY(0);
  }

  .bulk-bar {
    background: var(--surface-secondary, #f8fafc);
    border-radius: var(--radius, 8px);
    padding: var(--space-3, 12px);
    margin-bottom: var(--space-3, 12px);
    display: flex;
    align-items: center;
    gap: var(--space-3, 12px);
    font-size: var(--text-sm, 14px);
    border: 1px solid var(--border, #e2e8f0);
  }

  .bulk-bar button {
    background: var(--accent, #0f172a);
    color: var(--surface, #ffffff);
    border: none;
    border-radius: var(--radius, 8px);
    padding: var(--space-1, 4px) var(--space-2, 8px);
    font-size: var(--text-sm, 14px);
    cursor: pointer;
    font-weight: 500;
    transition: all 0.2s ease;
    min-height: var(--touch-target, 44px);
  }

  .bulk-bar button:hover {
    background: var(--accent-hover, #334155);
    transform: translateY(-1px);
  }

  .upload-link {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1, 4px);
    color: var(--accent, #0f172a);
    font-size: var(--text-sm, 14px);
    cursor: pointer;
    margin-top: var(--space-3, 12px);
    padding: var(--space-2, 8px);
    border-radius: var(--radius, 8px);
    transition: all 0.2s ease;
    font-weight: 500;
  }

  .upload-link:hover {
    background: var(--surface-secondary, #f8fafc);
    transform: translateY(-1px);
  }

  @media (max-width: 480px) {
    .file-list {
      grid-template-columns: 1fr;
    }
  }
`;
