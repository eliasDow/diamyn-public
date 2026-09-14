import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
  }
  .bar {
    width: 100%;
    background: var(--surface, #fff);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-xl, 10px) var(--radius-xl, 10px) 0 0;
    box-shadow: var(--shadow-md, 0 2px 8px rgba(35, 64, 117, 0.04));
    padding: var(--spacing-md, 12px) var(--spacing-xl, 20px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    user-select: none;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    min-height: 44px;
    box-sizing: border-box;
  }
  .bar:hover {
    background: var(--gray-50, #f9fafb);
    border-color: var(--gray-300, #d1d5db);
  }
  .bar-content {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
    min-width: 0;
  }
  .chevron {
    width: 16px;
    height: 16px;
    transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    color: var(--gray-500, #6b7280);
    flex-shrink: 0;
  }
  .chevron.expanded {
    transform: rotate(90deg);
  }
  .summary {
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: 500;
    color: var(--gray-700, #374151);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .counts {
    display: flex;
    gap: 8px;
    font-size: var(--font-size-xs, 0.75rem);
    color: var(--gray-500, #6b7280);
  }
  .count-item {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    background: var(--gray-100, #f3f4f6);
    border-radius: 4px;
  }
  .count-item.files {
    color: var(--primary, #234075);
    background: rgba(35, 64, 117, 0.08);
  }
  .count-item.tags {
    color: var(--success, #198155);
    background: rgba(25, 129, 85, 0.08);
  }
  .expand {
    width: 100%;
    background: var(--surface, #fff);
    border: 1px solid var(--border-light, #e5e7eb);
    border-top: none;
    border-radius: 0;
    box-shadow: var(--shadow-md, 0 2px 8px rgba(35, 64, 117, 0.04));
    overflow: hidden;
    max-height: 0;
    opacity: 0;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    box-sizing: border-box;
  }
  .expand.expanded {
    max-height: 200px;
    opacity: 1;
    padding: var(--spacing-md, 12px) var(--spacing-xl, 20px)
      var(--spacing-lg, 16px);
  }
  .tabs {
    display: flex;
    background: var(--gray-50, #f9fafb);
    border-radius: 6px;
    padding: 2px;
    margin-bottom: 12px;
    position: relative;
  }
  .tab {
    flex: 1;
    padding: 6px 12px;
    font-size: var(--font-size-sm, 0.875rem);
    font-weight: 500;
    text-align: center;
    cursor: pointer;
    border-radius: 4px;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    color: var(--gray-600, #4b5563);
    position: relative;
    z-index: 1;
  }
  .tab.active {
    background: var(--surface, #fff);
    color: var(--primary, #234075);
    box-shadow: var(--shadow-sm, 0 1px 2px rgba(0, 0, 0, 0.05));
  }
  .search-container {
    margin-bottom: 8px;
  }
  .search-input {
    width: 100%;
    padding: 6px 10px;
    font-size: var(--font-size-sm, 0.875rem);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: 4px;
    outline: none;
    transition: border-color 0.2s;
  }
  .search-input:focus {
    border-color: var(--primary, #234075);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 120px;
    overflow-y: auto;
    padding-right: 2px;
  }
  .list::-webkit-scrollbar {
    width: 4px;
  }
  .list::-webkit-scrollbar-thumb {
    background: var(--gray-300, #d1d5db);
    border-radius: 2px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
    font-size: var(--font-size-sm, 0.875rem);
  }
  .item:hover {
    background: var(--gray-50, #f9fafb);
  }
  .item-icon {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    border-radius: 2px;
  }
  .item-icon.file {
    background: rgba(35, 64, 117, 0.1);
    color: var(--primary, #234075);
  }
  .item-icon.tag {
    background: rgba(25, 129, 85, 0.1);
    color: var(--success, #198155);
  }
  .item-label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--gray-700, #374151);
    font-weight: 400;
  }
  .item-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
  }
  .item-counts {
    display: flex;
    gap: 4px;
    margin-top: 2px;
  }
  .count-pill {
    background: var(--gray-100, #f3f4f6);
    color: var(--gray-600, #4b5563);
    font-size: 10px;
    font-weight: 500;
    padding: 1px 4px;
    border-radius: 3px;
    white-space: nowrap;
  }
  .count-pill.files {
    background: rgba(35, 64, 117, 0.1);
    color: var(--primary, #234075);
  }
  .count-pill.content {
    background: rgba(25, 129, 85, 0.1);
    color: var(--success, #198155);
  }
  .empty-state {
    padding: 16px;
    text-align: center;
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-sm, 0.875rem);
  }
`;
