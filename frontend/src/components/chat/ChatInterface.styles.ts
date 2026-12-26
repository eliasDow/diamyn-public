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
  [role="status"],
  [role="alert"] {
    margin: 12px 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  [role="alert"] {
    color: var(--error, #a12520);
  }
  [role="alert"] button {
    cursor: pointer;
    background: transparent;
    color: inherit;
    text-decoration: underline;
    border: none;
  }
`;
