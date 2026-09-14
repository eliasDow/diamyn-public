import { css } from "lit";

export const styles = css`
  :host {
    position: fixed;
    top: 68px;
    left: 50%;
    transform: translateX(-50%) translateY(-20px);
    z-index: 10000;
    pointer-events: none;
    transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
    opacity: 0;
  }
  :host([visible]) {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  .toast {
    background: #181a1b;
    color: #fff;
    padding: 12px 20px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
    max-width: 400px;
    word-wrap: break-word;
    border: 1px solid #e0e6ed;
    letter-spacing: 0.01em;
    font-family:
      -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  }
  .toast.success {
    background: #198155;
    color: #fff;
  }
  .toast.error {
    background: #c0392b;
    color: #fff;
  }
  .toast.info {
    background: #234075;
    color: #fff;
  }
`;
