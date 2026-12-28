import { css } from "lit";

export const styles = css`
  :host {
    display: block;
    font-size: var(--font-size-sm);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(235px, 100%), 1fr));
    gap: 8px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: 9px;
    cursor: grab;
  }
  li.selected,
  li:hover {
    border-color: var(--primary);
    background: var(--surface-secondary);
  }
  .actions,
  label,
  .confirm {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .actions,
  .confirm {
    flex-wrap: wrap;
    font-size: var(--font-size-xs);
    color: var(--text-secondary);
  }
  .actions span {
    margin-right: auto;
  }
  li .actions {
    margin-top: 6px;
  }
  label {
    cursor: pointer;
  }
  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    padding: 6px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button:hover {
    background: var(--surface-hover);
  }
  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }
  .confirm {
    margin: 8px 0;
    color: var(--error);
    overflow-wrap: anywhere;
  }
  .confirm span {
    width: 100%;
  }
  .confirm button:last-child {
    color: var(--error);
  }
`;
