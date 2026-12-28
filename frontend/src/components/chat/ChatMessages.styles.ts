import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    min-width: 0;
  }

  section {
    max-width: 400px;
    margin: 32px auto;
    padding: 0 16px;
    text-align: center;
    color: var(--text-secondary);
    font-size: var(--font-size-sm);
  }

  h2 {
    color: var(--text);
    font-size: var(--font-size-xl);
    margin: 0 0 8px;
  }

  details {
    margin: var(--spacing-3) 0;
    font-size: var(--font-size-sm);
    color: var(--text-secondary);
  }

  summary {
    padding-block: var(--spacing-3);
    cursor: pointer;
    font-weight: var(--font-weight-semibold);
  }

  ol {
    padding-left: 2em;
    margin: 0;
    overflow-wrap: anywhere;
  }

  li + li {
    margin-top: var(--spacing-2);
  }
`;
