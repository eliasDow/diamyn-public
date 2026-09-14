import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    width: 100%;
    /* Fill available space naturally - padding handled by parent container */
    box-sizing: border-box;
  }

  :host::-webkit-scrollbar {
    width: 6px;
  }

  :host::-webkit-scrollbar-thumb {
    background: var(--gray-300, #d1d5db);
    border-radius: 3px;
  }

  :host::-webkit-scrollbar-thumb:hover {
    background: var(--gray-400, #9ca3af);
  }

  /* Citations section styles */
  .citations-section {
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    background: var(--surface);
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    opacity: 0;
    transform: translateY(8px) scale(0.95);
    animation: slideInCitations 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)
      forwards;
    animation-delay: 0.35s;
    animation-fill-mode: both;
    will-change: transform, opacity;
    contain: layout style paint;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    backface-visibility: hidden;
  }

  .citations-header {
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

  .citations-header:hover {
    background: var(--gray-100);
  }

  .citations-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .citations-toggle {
    font-size: var(--font-size-xs);
    color: var(--text-muted);
    transition: transform var(--transition-fast);
  }

  .citations-section.expanded .citations-toggle {
    transform: rotate(180deg);
  }

  .citations-content {
    max-height: 0;
    overflow: hidden;
    transition:
      max-height 0.2s ease-out,
      opacity 0.15s ease;
    opacity: 0;
  }

  .citations-section.expanded .citations-content {
    max-height: 300px;
    opacity: 1;
  }

  .citations-list {
    margin: 0;
    padding: 16px 20px;
    list-style: none;
    counter-reset: citation-counter;
  }

  .citation-item {
    counter-increment: citation-counter;
    margin-bottom: 8px;
    font-size: 13px;
    line-height: 1.4;
    color: #374151;
    padding-left: 0;
    opacity: 0;
    animation: fadeInCitation 0.3s ease-out forwards;
  }

  .citation-item:nth-child(1) {
    animation-delay: 0.45s;
  }

  .citation-item:nth-child(2) {
    animation-delay: 0.5s;
  }

  .citation-item:nth-child(3) {
    animation-delay: 0.55s;
  }

  .citation-item:nth-child(4) {
    animation-delay: 0.6s;
  }

  .citation-item:nth-child(n + 5) {
    animation-delay: 0.65s;
  }

  .citation-item::before {
    content: counter(citation-counter) ". ";
    font-weight: 600;
    color: #667eea;
    margin-right: 8px;
  }

  .citation-item:last-child {
    margin-bottom: 0;
  }

  /* Make citations invisible during selection/copy */
  ::selection .citation-number,
  ::-moz-selection .citation-number {
    background: transparent;
    color: transparent;
  }

  .table-citations-separator {
    height: 1px;
    background: var(--border-light, #e5e7eb);
    margin: var(--spacing-lg, 16px) 0; /* Increased spacing for better visual separation */
  }

  /* Table rendering styles */
  .tables-section {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f9fafb;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    margin-top: var(--spacing-md, 10px);
  }

  .tables-header {
    padding: 12px 16px;
    background: #f3f4f6;
    border-bottom: 1px solid #e5e7eb;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    user-select: none;
    transition: background-color 0.2s ease;
  }

  .tables-header:hover {
    background: #e5e7eb;
  }

  .tables-title {
    font-size: 14px;
    font-weight: 600;
    color: #374151;
  }

  .tables-toggle {
    font-size: 12px;
    color: #6b7280;
    transition: transform 0.2s ease;
  }

  .tables-section.expanded .tables-toggle {
    transform: rotate(180deg);
  }

  .tables-content {
    max-height: 0;
    overflow: hidden;
    transition: max-height 0.3s ease;
  }

  .tables-section.expanded .tables-content {
    max-height: 1000px;
  }

  .tables-container {
    padding: 16px 20px;
  }

  .table-header {
    font-size: 13px;
    font-weight: 600;
    color: #374151;
    margin-bottom: 8px;
    padding: 4px 0;
    border-bottom: 1px solid #e5e7eb;
  }

  .table-separator {
    height: 1px;
    background: #e5e7eb;
    margin: 16px 0;
  }

  .suggestion-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
    margin-bottom: 12px;
  }

  .suggestion-table td {
    padding: 6px 8px;
    border: 1px solid #e5e7eb;
    background: #fff;
  }

  .suggestion-table .updated-cell {
    background: #fef3c7;
    border-color: #f59e0b;
  }

  /* Scroll anchor styling */
  #scroll-anchor {
    height: 1px;
    width: 100%;
    pointer-events: none;
    user-select: none;
    contain: layout style;
  }

  @keyframes slideInCitations {
    0% {
      opacity: 0;
      transform: translateY(8px) scale(0.95);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1) translateZ(0);
    }
  }

  @keyframes fadeInCitation {
    from {
      opacity: 0;
      transform: translateX(-4px) translateZ(0);
    }
    to {
      opacity: 1;
      transform: translateX(0) translateZ(0);
    }
  }
`;
