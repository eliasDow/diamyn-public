import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { AuthService } from "../../services/auth.js";
import { styles } from "./AuthModal.styles.js";

@customElement("diamyn-auth-modal")
export class AuthModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @state() private email = "";
  @state() private password = "";
  @state() private displayName = "";
  @state() private loading = false;
  @state() private error = "";
  @state() private isSignUp = false;

  private authService = AuthService.getInstance();

  static styles = styles;

  render() {
    if (!this.open) return html``;

    return html`
      <div class="overlay" @click="${this._handleOverlayClick}">
        <div class="modal" @click="${this._stopPropagation}">
          <div class="modal-header">
            <h2 class="title">
              ${this.isSignUp ? "Create Account" : "Sign In"}
            </h2>
            <p class="subtitle">
              ${this.isSignUp
                ? "Create your account to access the PowerPoint automation service"
                : "Authentication required to access the PowerPoint automation service"}
            </p>
          </div>

          <!-- Social Auth Buttons -->
          <div class="social-auth">
            <button
              type="button"
              class="social-btn google"
              @click="${this._handleGoogleSignIn}"
              .disabled="${this.loading}"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </button>
          </div>

          <div class="divider">
            <span>or</span>
          </div>

          <!-- Email/Password Form -->
          <form class="form" @submit="${this._handleSubmit}">
            ${this.isSignUp
              ? html`
                  <div class="field">
                    <label class="label" for="displayName">Display Name</label>
                    <input
                      id="displayName"
                      type="text"
                      class="input"
                      .value="${this.displayName}"
                      @input="${this._handleDisplayNameInput}"
                      autocomplete="name"
                      required
                    />
                  </div>
                `
              : ""}

            <div class="field">
              <label class="label" for="email"
                >${this.isSignUp ? "Email" : "Email Address"}</label
              >
              <input
                id="email"
                type="email"
                class="input"
                .value="${this.email}"
                @input="${this._handleEmailInput}"
                autocomplete="email"
                required
              />
            </div>

            <div class="field">
              <label class="label" for="password"
                >${this.isSignUp ? "Create Password" : "Password"}</label
              >
              <input
                id="password"
                type="password"
                class="input"
                .value="${this.password}"
                @input="${this._handlePasswordInput}"
                autocomplete="${this.isSignUp
                  ? "new-password"
                  : "current-password"}"
                required
              />
            </div>

            ${this.error ? html` <div class="error">${this.error}</div> ` : ""}

            <div class="actions">
              <button
                type="submit"
                class="login-btn"
                .disabled="${this.loading}"
              >
                ${this.loading
                  ? html`
                      <div class="loading-spinner"></div>
                      ${this.isSignUp ? "Creating Account..." : "Signing In..."}
                    `
                  : this.isSignUp
                    ? "Create Account"
                    : "Sign In"}
              </button>

              <button
                type="button"
                class="switch-mode-btn"
                @click="${this._toggleMode}"
                .disabled="${this.loading}"
              >
                ${this.isSignUp
                  ? "Already have an account? Sign In"
                  : "Don't have an account? Sign Up"}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  show(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.open = true;
      this.email = "";
      this.password = "";
      this.displayName = "";
      this.error = "";
      this.loading = false;
      this.isSignUp = false;

      this._resolve = resolve;
      this._reject = reject;
    });
  }

  hide() {
    this.open = false;
    if (this._reject) {
      this._reject(new Error("Authentication cancelled"));
    }
  }

  private _resolve?: () => void;
  private _reject?: (error: Error) => void;

  private _handleOverlayClick(e: Event) {
    // Prevent closing the modal by clicking outside - authentication is required
    // Users must sign in to proceed
    e.stopPropagation();
  }

  private _stopPropagation(e: Event) {
    e.stopPropagation();
  }

  private _handleDisplayNameInput(e: Event) {
    this.displayName = (e.target as HTMLInputElement).value;
  }

  private _handleEmailInput(e: Event) {
    this.email = (e.target as HTMLInputElement).value;
  }

  private _handlePasswordInput(e: Event) {
    this.password = (e.target as HTMLInputElement).value;
  }

  private _toggleMode() {
    this.isSignUp = !this.isSignUp;
    this.error = "";
    this.displayName = "";
  }

  private async _handleGoogleSignIn() {
    this.loading = true;
    this.error = "";

    // Dispatch auth started event
    this.dispatchEvent(new CustomEvent("auth-started", { bubbles: true }));

    try {
      await this.authService.signInWithGoogle();

      // Dispatch auth completed event
      this.dispatchEvent(new CustomEvent("auth-completed", { bubbles: true }));

      if (this._resolve) {
        this._resolve();
      }
      this.open = false;
    } catch (error: any) {
      console.error("Google sign in error:", error);
      this.error = this._getErrorMessage(error);
    } finally {
      this.loading = false;
    }
  }

  private async _handleSubmit(e: Event) {
    e.preventDefault();

    if (this.isSignUp) {
      if (!this.displayName || !this.email || !this.password) {
        this.error = "Please fill in all fields";
        return;
      }
    } else {
      if (!this.email || !this.password) {
        this.error = "Please enter email and password";
        return;
      }
    }

    this.loading = true;
    this.error = "";

    // Dispatch auth started event
    this.dispatchEvent(new CustomEvent("auth-started", { bubbles: true }));

    try {
      if (this.isSignUp) {
        await this.authService.signUpWithEmail(
          this.email,
          this.password,
          this.displayName,
        );
      } else {
        await this.authService.signInWithEmail(this.email, this.password);
      }

      // Dispatch auth completed event
      this.dispatchEvent(new CustomEvent("auth-completed", { bubbles: true }));

      if (this._resolve) {
        this._resolve();
      }
      this.open = false;
    } catch (error: any) {
      console.error("Auth error:", error);
      this.error = this._getErrorMessage(error);
    } finally {
      this.loading = false;
    }
  }

  private _parsePasswordRequirements(errorMessage: string): string[] {
    // Extract requirements from Firebase error message
    const requirementsMatch = errorMessage.match(/\[([^\]]+)\]/);
    if (!requirementsMatch) return [];

    const requirements = requirementsMatch[1]
      .split(", ")
      .map((req) => req.trim());

    // Map technical requirements to user-friendly messages
    return requirements.map((req) => {
      if (req.includes("at least 6 characters")) {
        return "At least 6 characters long";
      }
      if (req.includes("lower case character")) {
        return "Include a lowercase letter (a-z)";
      }
      if (req.includes("upper case character")) {
        return "Include an uppercase letter (A-Z)";
      }
      if (req.includes("non-alphanumeric character")) {
        return "Include a special character (!@#$%^&*)";
      }
      if (req.includes("numeric character")) {
        return "Include a number (0-9)";
      }
      // Return original requirement if no mapping found
      return req
        .replace("Password must contain ", "")
        .replace("Password must ", "");
    });
  }

  private _getErrorMessage(error: any): string {
    if (error.code) {
      switch (error.code) {
        // Email/Password specific errors
        case "auth/invalid-email":
          return "Please enter a valid email address";
        case "auth/user-disabled":
          return "This account has been disabled. Please contact support for assistance.";
        case "auth/user-not-found":
          return "No account found with this email address. Please check your email or sign up for a new account.";
        case "auth/wrong-password":
          return "Incorrect password. Please try again or reset your password.";
        case "auth/email-already-in-use":
          return "An account already exists with this email. Please sign in instead.";
        case "auth/weak-password":
          return "Password should be at least 6 characters long. Please choose a stronger password.";
        case "auth/operation-not-allowed":
          return "Email/password sign-in is currently disabled. Please try a different sign-in method.";
        case "auth/password-does-not-meet-requirements":
          const requirements = this._parsePasswordRequirements(error.message);
          if (requirements.length > 0) {
            return `Your password must meet these requirements:\n• ${requirements.join("\n• ")}`;
          }
          return "Password should be at least 6 characters long. Please choose a stronger password.";
        // Network and connectivity errors
        case "auth/network-request-failed":
          return "Network connection failed. Please check your internet connection and try again.";
        case "auth/too-many-requests":
          return "Too many failed attempts. Please wait a few minutes before trying again.";
        case "auth/timeout":
          return "The request timed out. Please check your connection and try again.";

        // Pop-up and social auth errors
        case "auth/popup-closed-by-user":
          return "Sign-in was cancelled. Please try again when ready.";
        case "auth/cancelled-popup-request":
          return "Another sign-in popup is already open. Please close it and try again.";
        case "auth/popup-blocked":
          return "Sign-in popup was blocked by your browser. Please enable popups for this site and try again.";
        case "auth/account-exists-with-different-credential":
          return "An account already exists with the same email address but different sign-in method. Please use your original sign-in method.";

        // Token and session errors
        case "auth/invalid-credential":
          return "The sign-in credentials are invalid or have expired. Please try again.";
        case "auth/expired-action-code":
          return "This action code has expired. Please request a new one.";
        case "auth/invalid-action-code":
          return "This action code is invalid. It may have already been used.";

        // Generic Firebase errors
        case "auth/internal-error":
          return "An internal error occurred. Please try again later.";
        case "auth/invalid-api-key":
          return "Configuration error. Please contact support.";

        default:
          // Try to make the default Firebase message more user-friendly
          if (error.message && error.message.includes("Firebase")) {
            return "A technical error occurred. Please try again or contact support if the problem persists.";
          }
          return (
            error.message || "An unexpected error occurred. Please try again."
          );
      }
    }

    // Handle non-Firebase errors
    if (error.message) {
      // Check for common patterns and provide user-friendly messages
      if (error.message.toLowerCase().includes("network")) {
        return "Network connection issue. Please check your internet and try again.";
      }
      if (error.message.toLowerCase().includes("permission")) {
        return "You do not have permission to perform this action.";
      }
      if (error.message.toLowerCase().includes("not found")) {
        return "The requested resource was not found.";
      }
      return error.message;
    }

    return "An unexpected error occurred. Please try again or contact support.";
  }
}
