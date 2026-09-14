import { css } from "lit";

export const styles = css`
  :host {
    /* Use fixed positioning to escape parent tab constraints */
    position: fixed !important;
    top: 60px; /* Account for app header */
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1;

    /* CSS Grid for reliable layout */
    display: grid;
    grid-template-rows: 1fr auto; /* Messages take available space, input fixed */

    box-sizing: border-box;
    overflow: hidden;

    /* Only show when chat tab is active */
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }

  :host([active]) {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
  }
  .header {
    background: var(--surface, #fff);
    border-bottom: 1px solid var(--border-light, #d1d5db);
    padding: var(--spacing-sm, 6px) var(--spacing-lg, 14px);
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: sticky;
    top: 0;
    z-index: 10;
    gap: var(--spacing-md, 10px);
  }
  .header-content {
    display: flex;
    align-items: center;
    gap: var(--spacing-md, 10px);
    flex: 1;
    min-width: 0;
  }
  .header-text {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xs, 2px);
    flex: 1;
    min-width: 0;
  }
  .header-title {
    font-size: var(--font-size-lg, 1.125rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--primary, #234075);
    margin: 0;
  }
  .main-content {
    /* Grid item 1 - takes available space */
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 640px;
    min-width: 320px;
    margin: 0 auto;
    box-sizing: border-box;
    background: var(--background, #f5f6fa);
    overflow: hidden;
  }
  .messages-container {
    /* Scrollable area within main content */
    width: 100%;
    box-sizing: border-box;
    height: 100%; /* Fill available grid space */
    overflow-y: auto;
    overflow-x: hidden;
    padding: var(--spacing-lg, 20px) var(--spacing-md, 12px)
      var(--spacing-lg, 16px) var(--spacing-md, 12px); /* Extra top and bottom padding to prevent cutoff */

    /* CSS smooth scrolling and scroll anchoring */
    scroll-behavior: smooth;
    overflow-anchor: auto;
    overscroll-behavior: contain; /* Prevent scroll chaining */
  }
  .messages-container::-webkit-scrollbar {
    width: 6px;
  }
  .messages-container::-webkit-scrollbar-thumb {
    background: var(--gray-300, #d1d5db);
    border-radius: 3px;
  }
  .messages-container::-webkit-scrollbar-thumb:hover {
    background: var(--gray-400, #9ca3af);
  }
  .input-area {
    /* Grid item 2 - fixed height at bottom */
    width: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    background: var(--background, #f5f6fa);
    /* Softer border and shadow for cleaner look */
    border-top: 1px solid rgba(229, 231, 235, 0.6);
    box-shadow: 0 -1px 3px rgba(0, 0, 0, 0.02);
    padding: var(--spacing-md, 12px) 0;
    z-index: 10;
  }
  .input-container {
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
  }
  .loading-indicator {
    display: flex;
    align-items: center;
    gap: var(--spacing-md, 10px);
    padding: var(--spacing-lg, 14px) var(--spacing-xl, 20px);
    color: var(--gray-500, #6b7280);
    font-size: var(--font-size-base, 1rem);
  }
  .loading-dots {
    display: flex;
    gap: 4px;
  }
  .loading-dot {
    width: 6px;
    height: 6px;
    background: var(--gray-400, #9ca3af);
    border-radius: 50%;
    animation: pulse 1.4s ease-in-out infinite both;
  }
  .loading-dot:nth-child(1) {
    animation-delay: -0.32s;
  }
  .loading-dot:nth-child(2) {
    animation-delay: -0.16s;
  }
  @keyframes pulse {
    0%,
    80%,
    100% {
      transform: scale(0.8);
      opacity: 0.5;
    }
    40% {
      transform: scale(1);
      opacity: 1;
    }
  }
  .file-input {
    display: none;
  }
  .drag-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(35, 64, 117, 0.08);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-lg, 14px);
    pointer-events: none;
  }
  .drag-content {
    background: var(--surface, #fff);
    border: 2px dashed var(--primary, #234075);
    border-radius: var(--radius-xl, 10px);
    padding: var(--spacing-xxl, 28px);
    text-align: center;
    box-shadow: var(--shadow-lg, 0 4px 16px rgba(0, 0, 0, 0.08));
    pointer-events: auto;
    animation: dragBounce
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
  }
  @keyframes dragBounce {
    0% {
      transform: scale(0.9);
      opacity: 0;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }
  .drag-icon {
    width: 64px;
    height: 64px;
    background: var(--primary, #234075);
    border-radius: var(--radius-xl, 10px);
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto var(--spacing-md, 10px);
    color: var(--white, #fff);
    font-size: var(--font-size-xl, 1.25rem);
  }
  .drag-title {
    font-size: var(--font-size-lg, 1.125rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--primary, #234075);
    margin: 0 0 var(--spacing-xs, 2px) 0;
  }
  .drag-description {
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-500, #6b7280);
    margin: 0;
  }
  .references-section {
    background: var(--surface, #fff);
    border: 1px solid var(--border-light, #e5e7eb);
    border-radius: var(--radius-lg, 10px);
    margin: var(--spacing-lg, 14px) 0;
    padding: 0;
    font-size: var(--font-size-sm, 0.875rem);
    color: var(--gray-700, #374151);
    box-shadow: var(--shadow-sm, 0 1px 2px rgba(0, 0, 0, 0.03));
    overflow: hidden;
    transition: box-shadow
      var(--transition-fast, 0.12s cubic-bezier(0.4, 0, 0.2, 1));
  }
  .references-header {
    display: flex;
    align-items: center;
    cursor: pointer;
    padding: var(--spacing-lg, 14px) var(--spacing-xl, 20px);
    user-select: none;
    font-size: var(--font-size-base, 1rem);
    font-weight: var(--font-weight-semibold, 600);
    color: var(--primary, #234075);
    background: var(--surface, #fff);
    border-bottom: 1px solid var(--border-light, #e5e7eb);
  }
  .references-arrow {
    margin-right: 10px;
    transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1);
    width: 18px;
    height: 18px;
    display: inline-block;
  }
  .references-arrow.open {
    transform: rotate(90deg);
  }
  .references-list {
    margin: 0;
    padding: var(--spacing-md, 10px) var(--spacing-xl, 20px);
    font-size: var(--font-size-sm, 0.875rem);
    background: var(--surface, #fff);
    border-radius: 0 0 var(--radius-lg, 10px) var(--radius-lg, 10px);
    max-height: 240px;
    overflow-y: auto;
    transition: max-height 0.18s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .references-list li {
    margin-bottom: 2px;
    line-height: 1.5;
  }
  .references-section h3 {
    font-size: var(--font-size-base, 1rem);
    font-weight: var(--font-weight-semibold, 600);
    margin: 0 0 var(--spacing-sm, 8px) 0;
    color: var(--primary, #234075);
  }
  .references-list {
    margin: 0;
    padding-left: 20px;
    font-size: var(--font-size-sm, 0.875rem);
  }
  .references-list li {
    margin-bottom: 2px;
    line-height: 1.5;
  }
  @media (max-width: 700px) {
    .main-content,
    .input-card {
      max-width: 100vw;
      min-width: 0;
      border-radius: var(--radius-lg, 8px);
      padding-left: var(--spacing-md, 10px);
      padding-right: var(--spacing-md, 10px);
    }
  }

  /* Sidebar-specific optimizations (350-400px width) */
  @media (max-width: 400px) {
    .main-content {
      max-width: 100%;
      padding: 0;
    }

    .header {
      padding: var(--spacing-xs) var(--spacing-sm);
    }

    .header-title {
      font-size: var(--font-size-base);
    }

    .messages-container {
      /* Removed padding-bottom - no overlap with input */
    }

    .input-area {
      padding: 0 0 var(--spacing-sm) 0;
    }

    .input-container {
      max-width: 100%;
    }

    /* Optimize keyboard help for sidebar */
    .keyboard-help-modal {
      max-width: 320px;
      width: 95%;
    }

    .shortcut-item {
      padding: var(--spacing-xs) 0;
    }

    .keys {
      font-size: 10px;
    }

    .description {
      font-size: var(--font-size-xs);
    }
  }

  /* Ultra-compact mode for very narrow sidebars */
  @media (max-width: 350px) {
    .header-text {
      gap: 1px;
    }

    .messages-container {
      /* Removed padding-bottom - no overlap with input */
    }

    .keyboard-help-content {
      padding: var(--spacing-sm);
    }

    .shortcut-section {
      margin-bottom: var(--spacing-sm);
    }
  }
  /* Citations section styles */
  .citations-section {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #f9fafb;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .citations-header {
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

  .citations-header:hover {
    background: #e5e7eb;
  }

  .citations-title {
    font-size: 14px;
    font-weight: 600;
    color: #374151;
  }

  .citations-toggle {
    font-size: 12px;
    color: #6b7280;
    transition: transform 0.2s ease;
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

  /* Keyboard Help Overlay */
  .keyboard-help-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: fadeIn 0.2s ease-out;
  }

  .keyboard-help-modal {
    background: var(--surface);
    border-radius: var(--radius-lg);
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
    max-width: 400px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
    animation: slideIn 0.3s ease-out;
  }

  .keyboard-help-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-lg);
    border-bottom: 1px solid var(--border-light);
  }

  .keyboard-help-header h3 {
    margin: 0;
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-semibold);
    color: var(--text);
  }

  .close-button {
    background: none;
    border: none;
    font-size: var(--font-size-lg);
    color: var(--text-secondary);
    cursor: pointer;
    padding: var(--spacing-xs);
    border-radius: var(--radius-sm);
    transition: all var(--transition-fast);
  }

  .close-button:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .keyboard-help-content {
    padding: var(--spacing-lg);
  }

  .shortcut-section {
    margin-bottom: var(--spacing-lg);
  }

  .shortcut-section:last-child {
    margin-bottom: 0;
  }

  .shortcut-section h4 {
    margin: 0 0 var(--spacing-md) 0;
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .shortcut-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-sm) 0;
    border-bottom: 1px solid var(--gray-100);
  }

  .shortcut-item:last-child {
    border-bottom: none;
  }

  .keys {
    display: flex;
    gap: var(--spacing-xs);
    font-family: "Monaco", "Menlo", monospace;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
  }

  .keys::before {
    content: "";
    display: inline-block;
    padding: 2px 6px;
    background: var(--gray-100);
    border: 1px solid var(--border-light);
    border-radius: var(--radius-sm);
    margin-right: var(--spacing-xs);
  }

  .description {
    font-size: var(--font-size-sm);
    color: var(--text);
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes slideIn {
    from {
      opacity: 0;
      transform: scale(0.9) translateY(-20px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }
`;
