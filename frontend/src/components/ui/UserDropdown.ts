import { styles } from "./UserDropdown.styles.js";
// ABOUTME: User dropdown component with profile info and logout functionality
// ABOUTME: Compact design for sidebar add-in with avatar, user info, and sign out button

import type { User } from "firebase/auth";
import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";

@customElement("user-dropdown")
export class UserDropdown extends LitElement {
  @property({ type: Object })
  user: User | null = null;

  @state()
  private isOpen = false;

  static styles = styles;

  connectedCallback() {
    super.connectedCallback();
    // Close dropdown when clicking outside
    document.addEventListener("click", this._handleOutsideClick);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener("click", this._handleOutsideClick);
  }

  private _handleOutsideClick = (event: Event) => {
    if (!this.contains(event.target as Node)) {
      this.isOpen = false;
      this.requestUpdate();
    }
  };

  private _toggleDropdown(event: Event) {
    event.stopPropagation();
    this.isOpen = !this.isOpen;
    this.requestUpdate();
  }

  private _handleKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this._toggleDropdown(event);
    }
    if (event.key === "Escape" && this.isOpen) {
      this.isOpen = false;
      this.requestUpdate();
    }
  }

  private _closeDropdown() {
    this.isOpen = false;
    this.requestUpdate();
  }

  private _stopPropagation(event: Event) {
    event.stopPropagation();
  }

  private _handleLogout() {
    this.isOpen = false;
    this.dispatchEvent(
      new CustomEvent("user-logout", {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _getInitials(user: User | null): string {
    if (!user) return "?";

    if (user.displayName) {
      const names = user.displayName.trim().split(" ");
      if (names.length >= 2) {
        return (names[0][0] + names[names.length - 1][0]).toUpperCase();
      }
      return user.displayName[0].toUpperCase();
    }

    if (user.email) {
      return user.email[0].toUpperCase();
    }

    return "?";
  }

  private _getDisplayName(user: User | null): string {
    if (!user) return "Unknown User";
    return user.displayName || user.email?.split("@")[0] || "User";
  }

  render() {
    if (!this.user) {
      return html``;
    }

    return html`
      ${this.isOpen
        ? html`<div class="backdrop" @click=${this._closeDropdown}></div>`
        : ""}

      <div
        class="user-avatar ${this.isOpen ? "open" : ""}"
        @click=${this._toggleDropdown}
        @keydown=${this._handleKeydown}
        title=${this._getDisplayName(this.user)}
        tabindex="0"
        role="button"
        aria-expanded=${this.isOpen}
        aria-haspopup="true"
      >
        ${this._getInitials(this.user)}
      </div>

      <div
        class="dropdown ${this.isOpen ? "open" : ""}"
        @click=${this._stopPropagation}
      >
        <div class="dropdown-content">
          <div class="user-info">
            <div class="user-name">${this._getDisplayName(this.user)}</div>
            <div class="user-email">${this.user.email || ""}</div>
          </div>

          <button
            class="logout-btn"
            @click=${this._handleLogout}
            title="Sign out of your account"
          >
            <span class="logout-icon">↗</span>
            Sign Out
          </button>
        </div>
      </div>
    `;
  }
}
