import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    margin: 12px 0;
    color: var(--text);
    font-size: var(--font-size-sm);
  }

  details {
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    overflow: hidden;
    background: var(--surface);
  }

  summary {
    padding: 12px;
    background: var(--gray-50);
    font-weight: var(--font-weight-semibold);
    cursor: pointer;
  }

  .refinement-item {
    padding: 12px;
    border-top: 1px solid var(--border);
    overflow-wrap: anywhere;
  }

  .shape-info,
  .reasoning {
    color: var(--text-muted);
    font-size: var(--font-size-xs);
  }

  .diff-text {
    margin: 10px 0;
    white-space: pre-wrap;
    line-height: 1.5;
  }

  .diff-added {
    color: #14532d;
    background: #dcfce7;
    text-decoration: underline;
  }

  .diff-removed {
    color: #991b1b;
    background: #fee2e2;
    text-decoration: line-through;
  }

  .actions {
    text-align: right;
    margin-top: 10px;
  }

  button {
    padding: 6px 12px;
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
    color: var(--text);
    font: inherit;
    background: var(--gray-50);
    cursor: pointer;
  }

  button:hover {
    background: var(--gray-100);
  }
`;
