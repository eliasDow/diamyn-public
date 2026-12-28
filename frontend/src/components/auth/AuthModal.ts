import { LitElement, html } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type Auth,
} from "@firebase/auth";
import { styles } from "./AuthModal.styles.js";

@customElement("diamyn-auth-modal")
export class AuthModal extends LitElement {
  @property({ attribute: false }) auth!: Auth;
  @state() private email = "";
  @state() private password = "";
  @state() private displayName = "";
  @state() private loading = false;
  @state() private error = "";
  @state() private isSignUp = false;

  static styles = styles;

  render() {
    return html`
      <div class="overlay">
        <div class="modal">
          <div class="modal-header">
            <h2 class="title">
              ${this.isSignUp ? "Create Account" : "Sign In"}
            </h2>
            <p class="subtitle">Sign in to open your Diamyn workspace.</p>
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

            ${this.error
              ? html` <div class="error" role="alert">${this.error}</div> `
              : ""}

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

  private _handleGoogleSignIn() {
    return this.signIn(() =>
      signInWithPopup(this.auth, new GoogleAuthProvider()),
    );
  }

  private _handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    return this.signIn(async () => {
      if (this.isSignUp) {
        const { user } = await createUserWithEmailAndPassword(
          this.auth,
          this.email,
          this.password,
        );
        await updateProfile(user, { displayName: this.displayName });
      } else {
        await signInWithEmailAndPassword(this.auth, this.email, this.password);
      }
    });
  }

  private async signIn(action: () => Promise<unknown>) {
    if (this.loading) return;
    this.loading = true;
    this.error = "";
    try {
      await action();
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      this.error =
        messages[code] ??
        "Could not sign in. Check your details and try again.";
    } finally {
      this.loading = false;
    }
  }
}

const messages: Record<string, string> = {
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-credential": "Check your email address and password.",
  "auth/email-already-in-use":
    "This email is already registered. Sign in instead.",
  "auth/weak-password":
    "Choose a stronger password with at least six characters.",
  "auth/password-does-not-meet-requirements":
    "Choose a password that meets the project password policy.",
  "auth/operation-not-allowed":
    "This sign-in method is disabled. Try another method.",
  "auth/network-request-failed": "Check your connection and try again.",
  "auth/too-many-requests": "Too many attempts. Try again in a few minutes.",
  "auth/popup-closed-by-user": "Google sign-in was cancelled.",
  "auth/popup-blocked": "Allow pop-ups to sign in with Google.",
};
