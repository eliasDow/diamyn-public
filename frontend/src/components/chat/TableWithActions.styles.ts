import { css } from "lit";
export const styles = css`
  :host {
    display: block;
    min-width: 0;
    color: var(--text);
    font-size: 14px;
  }
  .table-section {
    border: 1px solid var(--border);
    border-radius: 10px;
    background: white;
    overflow: hidden;
  }
  .table-header,
  .table-actions {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 14px 16px;
  }
  button {
    font: inherit;
    cursor: pointer;
    border: 0;
    background: transparent;
    color: inherit;
  }
  button:hover {
    background: var(--gray-100);
  }
  button:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }
  .table-header {
    width: 100%;
    text-align: left;
    justify-content: space-between;
    font-weight: 600;
    min-height: 54px;
  }
  .table-title {
    overflow-wrap: anywhere;
  }
  .table-toggle {
    font-size: 11px;
    color: var(--text-secondary);
  }
  .table-section.expanded .table-toggle {
    transform: rotate(180deg);
  }
  .table-container {
    display: flex;
    flex-direction: column;
  }
  .table-actions {
    flex-wrap: wrap;
    order: 1;
    justify-content: flex-end;
    padding: 10px 16px;
    font-size: 13px;
  }
  .table-actions button {
    font-weight: 550;
    padding: 6px 14px;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .table-actions .insert-button {
    background: var(--primary);
    color: white;
  }
  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  .table-scroll {
    overflow: auto;
    max-height: 50vh;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }
  td {
    padding: 12px 16px;
    text-align: right;
    border-block: 1px solid var(--border);
    max-width: 240px;
    overflow-wrap: anywhere;
  }
  td:first-child {
    text-align: left;
  }
  tr:first-child {
    font-weight: 600;
    font-size: 13px;
    color: var(--text-secondary);
    background: var(--gray-50);
  }
  .changed-cell {
    background: #e6f6ee;
    color: #126340;
    font-weight: 650;
  }
  .previous-value {
    color: #75524a;
    font-weight: 400;
    text-decoration: line-through;
  }
  sup {
    margin-left: 3px;
    font-size: 11px;
    cursor: help;
  }
`;
