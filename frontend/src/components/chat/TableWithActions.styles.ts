import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    margin: var(--spacing-md, 10px) 0;
    opacity: 0;
    transform: translateY(8px) scale(0.95);
    animation: slideInTable 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
    animation-delay: 0.15s;
    animation-fill-mode: both;
    will-change: transform, opacity;
    contain: layout style paint;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    backface-visibility: hidden;
  }

  .table-section {
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    background: var(--surface);
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    margin: var(--spacing-4) 0;
  }

  .table-header {
    width: 100%;
    border: none;
    text-align: left;
    font: inherit;
    padding: var(--spacing-4) var(--spacing-5);
    background: var(--gray-50);
    border-bottom: 1px solid var(--border);
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    user-select: none;
    transition: background-color var(--transition-fast);
  }

  .table-header:hover {
    background: var(--gray-100);
  }

  .table-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .table-toggle {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    transition: transform var(--transition-fast);
  }

  .table-section.expanded .table-toggle {
    transform: rotate(180deg);
  }

  .table-content {
    max-height: 0;
    overflow: hidden;
    transition:
      max-height 0.2s ease-out,
      opacity 0.15s ease;
    position: relative;
    opacity: 0;
  }

  .table-section.expanded .table-content {
    max-height: 800px;
    opacity: 1;
  }

  .table-container {
    position: relative;
    padding: var(--spacing-5);
  }

  .table-actions {
    display: flex;
    gap: var(--spacing-2);
    position: absolute;
    top: var(--spacing-3);
    right: var(--spacing-3);
    z-index: 10;
    align-items: center;
    opacity: 0;
    transition: opacity var(--transition-fast);
  }

  .table-container:focus-within .table-actions,
  .table-container:hover .table-actions {
    opacity: 1;
  }

  .copy-button,
  .insert-button {
    background: var(--gray-100);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--spacing-1) var(--spacing-3);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
    transition: all var(--transition-fast);
    display: flex;
    align-items: center;
    gap: var(--spacing-1);
    height: 28px;
    white-space: nowrap;
  }

  .insert-button {
    background: var(--gray-600);
    color: var(--white);
    border-color: var(--gray-600);
  }

  .copy-button:hover {
    background: var(--gray-200);
    border-color: var(--gray-300);
  }

  .copy-button.copied {
    background: var(--success-100);
    color: var(--success-600);
    border-color: var(--success-200);
  }

  .insert-button:hover {
    background: var(--gray-700);
    border-color: var(--gray-700);
  }

  .insert-button:disabled {
    background: var(--gray-100);
    color: var(--text-muted);
    border-color: var(--border);
    cursor: not-allowed;
    opacity: 0.6;
  }

  .table-scroll {
    overflow: auto;
    border-radius: var(--radius-lg, 7px);
    max-width: 100%;
    max-height: 400px;
    -webkit-overflow-scrolling: touch;
  }

  .table-scroll::-webkit-scrollbar {
    height: 6px;
    width: 6px;
  }

  .table-scroll::-webkit-scrollbar-track {
    background: var(--gray-100);
    border-radius: var(--radius-sm);
  }

  .table-scroll::-webkit-scrollbar-thumb {
    background: var(--gray-300);
    border-radius: var(--radius-sm);
  }

  .table-scroll::-webkit-scrollbar-thumb:hover {
    background: var(--gray-400);
  }

  /* Progressive reveal for table cells */
  .table-scroll table {
    animation: fadeInTable 0.4s ease-out forwards;
    animation-delay: 0.2s;
    opacity: 0;
  }

  .table-scroll td,
  .table-scroll th {
    opacity: 0;
    animation: fadeInCell 0.25s ease-out forwards;
  }

  /* Stagger the cell animations */
  .table-scroll tr:nth-child(1) td,
  .table-scroll tr:nth-child(1) th {
    animation-delay: 0.25s;
  }

  .table-scroll tr:nth-child(2) td,
  .table-scroll tr:nth-child(2) th {
    animation-delay: 0.3s;
  }

  .table-scroll tr:nth-child(3) td,
  .table-scroll tr:nth-child(3) th {
    animation-delay: 0.35s;
  }

  .table-scroll tr:nth-child(4) td,
  .table-scroll tr:nth-child(4) th {
    animation-delay: 0.4s;
  }

  .table-scroll tr:nth-child(5) td,
  .table-scroll tr:nth-child(5) th {
    animation-delay: 0.45s;
  }

  .table-scroll tr:nth-child(n + 6) td,
  .table-scroll tr:nth-child(n + 6) th {
    animation-delay: 0.5s;
  }

  /* Modern table styling with clean design */
  .table-scroll table {
    width: 100%;
    min-width: 400px;
    border-collapse: separate;
    border-spacing: 0;
    border-radius: var(--radius-lg);
    overflow: hidden;
    margin: 0;
    background: var(--surface);
    table-layout: auto;
    border: 1px solid var(--table-border-light);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.02);
  }

  .table-scroll th,
  .table-scroll td {
    padding: var(--spacing-4) var(--spacing-4);
    text-align: left;
    border-bottom: 1px solid var(--table-border-light);
    font-size: var(--font-size-sm);
    min-width: 80px;
    vertical-align: top;
    position: relative;
  }

  /* Modern header styling with column numbering */
  .table-scroll th {
    background: var(--table-header-bg);
    font-weight: var(--font-weight-semibold);
    color: var(--table-header-text);
    border-bottom: 1px solid var(--table-border);
    font-size: var(--font-size-sm);
    line-height: var(--line-height-tight);
    padding-top: var(--spacing-5);
  }

  .table-scroll th:not(:first-child)::before {
    content: counter(column-counter);
    counter-increment: column-counter;
    position: absolute;
    top: var(--spacing-1);
    left: var(--spacing-2);
    font-size: var(--column-number-size);
    font-weight: var(--font-weight-medium);
    color: var(--column-number-text);
    background: var(--column-number-bg);
    border-radius: var(--radius-sm);
    padding: 2px 6px;
    line-height: 1;
  }

  .table-scroll thead tr {
    counter-reset: column-counter;
  }

  .table-scroll tr:last-child td {
    border-bottom: none;
  }

  .table-scroll tbody tr:nth-child(even) td {
    background: var(--table-row-alt);
  }

  .table-scroll tbody tr:hover td {
    background: var(--table-row-hover);
    transition: background-color var(--transition-fast);
  }

  /* Modern change indicators with clean styling */
  .table-scroll .changed-cell {
    background: var(--value-highlight-bg) !important;
    border-left: 3px solid var(--value-highlight);
    padding-left: calc(var(--spacing-4) - 3px);
  }

  .current-value {
    color: var(--table-text);
    font-weight: var(--font-weight-normal);
    font-size: var(--font-size-sm);
    line-height: var(--line-height-tight);
  }

  /* Modern "Previous" value styling */
  .previous-value {
    font-size: var(--font-size-xs);
    color: var(--table-text-muted);
    margin-top: var(--spacing-2);
    font-weight: var(--font-weight-normal);
    line-height: var(--line-height-normal);
  }

  /* Clean financial values without additional styling */
  .table-scroll .financial-value {
    font-weight: inherit;
  }

  /* Section headers with clean styling */
  .table-scroll .section-header {
    background: var(--table-header-bg);
    font-weight: var(--font-weight-semibold);
    color: var(--table-header-text);
    font-size: var(--font-size-sm);
    text-transform: none;
  }

  @keyframes slideInTable {
    0% {
      opacity: 0;
      transform: translateY(8px) scale(0.95);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1) translateZ(0);
    }
  }

  @keyframes fadeInTable {
    from {
      opacity: 0;
      transform: scale(0.98) translateZ(0);
    }
    to {
      opacity: 1;
      transform: scale(1) translateZ(0);
    }
  }

  @keyframes fadeInCell {
    from {
      opacity: 0;
      transform: translateY(2px) translateZ(0);
    }
    to {
      opacity: 1;
      transform: translateY(0) translateZ(0);
    }
  }
`;
