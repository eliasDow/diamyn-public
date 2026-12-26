import { css } from "lit";

export const styles = css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100%;
    max-width: 100vw;
    overflow-x: hidden;
    background: var(--background, #f8f9fa);
    font-family: var(--font-family);
    box-sizing: border-box;
  }

  .header {
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    padding: var(--spacing-3) var(--spacing-6);
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: sticky;
    top: 0;
    z-index: 10;
    height: 48px;
    box-sizing: border-box;
  }

  .header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    min-width: 0; /* Allow flex items to shrink */
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: var(--spacing-6);
    min-width: 0; /* Allow flex items to shrink */
    flex: 1;
  }

  .header-logo {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-base);
    color: var(--text);
    text-decoration: none;
  }

  .header-logo-icon {
    width: 24px;
    height: 24px;
    background: linear-gradient(
      135deg,
      var(--primary-600) 0%,
      var(--primary-700) 100%
    );
    border-radius: var(--radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--white);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-xs);
  }

  .header-nav {
    display: flex;
    align-items: center;
    gap: var(--spacing-1);
  }

  .nav-tab {
    display: flex;
    align-items: center;
    padding: var(--spacing-2) var(--spacing-4);
    border-radius: var(--radius-lg);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--text-secondary);
    background: transparent;
    border: none;
    cursor: pointer;
    transition: all var(--transition-fast);
    font-family: inherit;
  }

  .nav-tab:hover {
    background: var(--gray-100);
    color: var(--text);
  }

  .nav-tab.active {
    background: var(--gray-100);
    color: var(--text);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: var(--spacing-3);
    flex-shrink: 0; /* Prevent actions from shrinking */
  }

  .conversations-dropdown {
    min-width: 200px;
  }

  /* Responsive design for narrow widths */
  @media (max-width: 500px) {
    .header-left {
      gap: var(--spacing-2);
    }

    .header-logo span {
      display: none; /* Hide "Diamyn" text on narrow screens */
    }

    .nav-tab {
      padding: var(--spacing-1) var(--spacing-2);
      font-size: var(--font-size-xs, 0.75rem);
    }

    .conversations-dropdown {
      min-width: 160px;
    }

    .header-actions {
      gap: var(--spacing-2);
    }
  }

  @media (max-width: 400px) {
    .header-nav {
      gap: var(--spacing-1);
    }

    .nav-tab {
      padding: var(--spacing-1) var(--spacing-1);
    }

    .conversations-dropdown {
      min-width: 120px;
    }

    .header-actions {
      gap: var(--spacing-1);
    }
  }

  .main-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 100%;
    padding: 0 var(--spacing-md, 12px);
    box-sizing: border-box;
    overflow-x: hidden;
    position: relative;
    isolation: isolate; /* Create new stacking context for better scroll isolation */
  }

  .tab-content {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.3s ease,
      visibility 0.3s ease;
    padding: 0 var(--spacing-md, 12px);
    box-sizing: border-box;
    overflow: hidden; /* Prevent scroll interference */
    contain: layout style; /* Better containment */
  }

  .tab-content.active {
    opacity: 1;
    visibility: visible;
    position: relative;
    overflow: visible; /* Allow scrolling in active tab */
    contain: none; /* Remove containment when active to allow scrolling */
  }

  .status {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    text-align: center;
    padding: var(--spacing-8);
    color: var(--text-secondary);
  }

  .status h2 {
    font-size: var(--font-size-xl);
    font-weight: var(--font-weight-semibold);
    margin: 0 0 var(--spacing-3) 0;
    color: var(--text);
  }

  .status p {
    font-size: var(--font-size-base);
    margin: 0;
    max-width: 400px;
    line-height: var(--line-height-relaxed);
  }

  .status button {
    margin-top: 1rem;
  }
`;
