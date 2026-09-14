import {
  createUserWithEmailAndPassword,
  GithubAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
  UserCredential,
} from "firebase/auth";
import { auth } from "../config/firebase.js";

export class AuthService {
  private static instance: AuthService;
  private currentUser: User | null = null;
  private authStateListeners: ((user: User | null) => void)[] = [];
  private earlyAccessListeners: ((hasAccess: boolean) => void)[] = [];
  private _hasEarlyAccess: boolean = false;
  private _earlyAccessChecked: boolean = false;
  private _earlyAccessCheckTime: number = 0;
  private tokenRefreshInterval?: number;
  private readonly EARLY_ACCESS_CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  private readonly TOKEN_REFRESH_INTERVAL = 45 * 60 * 1000; // 45 minutes

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  constructor() {
    // Set up Firebase auth state listener with proper error handling
    onAuthStateChanged(auth, async (user) => {
      this.currentUser = user;
      if (user) {
        try {
          // Set up token refresh interval
          this.setupTokenRefreshInterval();
        } catch (error) {
          // Log error but don't block auth state change
          console.error("Error during auth state change:", error);
        }
      } else {
        // User signed out - don't clear early access cache
        // The backend remembers if they have access, so we shouldn't forget
        this.clearTokenRefreshInterval();
        // Still notify listeners that there's no active user
        this.notifyEarlyAccessListeners(false);
      }
      this.notifyAuthStateListeners(user);
    });
  }

  // Google Sign In
  async signInWithGoogle(): Promise<UserCredential> {
    try {
      const googleProvider = new GoogleAuthProvider();
      googleProvider.addScope("email");
      googleProvider.addScope("profile");
      return await signInWithPopup(auth, googleProvider);
    } catch (error) {
      throw error;
    }
  }

  // GitHub Sign In
  async signInWithGithub(): Promise<UserCredential> {
    try {
      const githubProvider = new GithubAuthProvider();
      githubProvider.addScope("user:email");
      return await signInWithPopup(auth, githubProvider);
    } catch (error) {
      throw error;
    }
  }

  // Email/Password Sign In
  async signInWithEmail(
    email: string,
    password: string,
  ): Promise<UserCredential> {
    try {
      return await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw error;
    }
  }

  // Email/Password Sign Up
  async signUpWithEmail(
    email: string,
    password: string,
    displayName: string,
  ): Promise<UserCredential> {
    try {
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );

      // Keep the display name in Firebase Authentication.
      if (result.user) {
        await updateProfile(result.user, { displayName });
      }

      return result;
    } catch (error) {
      throw error;
    }
  }

  // Sign Out
  async signOut(): Promise<void> {
    try {
      await signOut(auth);
    } catch (error) {
      throw error;
    }
  }

  // Get current user
  getCurrentUser(): User | null {
    return this.currentUser;
  }

  // Get current user ID token (for API calls)
  async getIdToken(forceRefresh: boolean = false): Promise<string | null> {
    if (!this.currentUser) return null;
    try {
      return await this.currentUser.getIdToken(forceRefresh);
    } catch (error) {
      console.error("Error getting ID token:", error);
      return null;
    }
  }

  // Get a fresh token, ensuring it's not expired
  async getFreshIdToken(): Promise<string | null> {
    return this.getIdToken(true);
  }

  // Get authorization header with Bearer token (for API calls)
  async getAuthHeader(): Promise<string | null> {
    const token = await this.getIdToken();
    return token ? `Bearer ${token}` : null;
  }

  // Check if user is authenticated
  isAuthenticated(): boolean {
    return !!this.currentUser;
  }

  // Add auth state listener
  onAuthStateChanged(callback: (user: User | null) => void): () => void {
    this.authStateListeners.push(callback);

    // Return unsubscribe function
    return () => {
      const index = this.authStateListeners.indexOf(callback);
      if (index > -1) {
        this.authStateListeners.splice(index, 1);
      }
    };
  }

  // Notify all auth state listeners
  private notifyAuthStateListeners(user: User | null): void {
    this.authStateListeners.forEach((callback) => callback(user));
  }

  // Early Access methods
  async checkEarlyAccess(forceCheck: boolean = false): Promise<boolean> {
    if (!this.currentUser) {
      this._hasEarlyAccess = false;
      this._earlyAccessChecked = false;
      this.notifyEarlyAccessListeners(false);
      return false;
    }

    // Check cache unless forced
    const now = Date.now();
    if (
      !forceCheck &&
      this._earlyAccessChecked &&
      now - this._earlyAccessCheckTime < this.EARLY_ACCESS_CACHE_DURATION
    ) {
      return this._hasEarlyAccess;
    }

    try {
      const { EarlyAccessAPI } = await import("./api/early-access.js");
      const hasAccess = await EarlyAccessAPI.userHasAccess();
      this._hasEarlyAccess = hasAccess;
      this._earlyAccessChecked = true;
      this._earlyAccessCheckTime = now;
      this.notifyEarlyAccessListeners(hasAccess);

      return hasAccess;
    } catch (error) {
      console.error("❌ Error checking early access:", error);

      // If it's an auth error (401/403), try to refresh token and retry once
      if (
        error instanceof Error &&
        (error.message.includes("401") || error.message.includes("403"))
      ) {
        try {
          // Try to get fresh token
          const freshToken = await this.getFreshIdToken();
          if (freshToken) {
            const { EarlyAccessAPI } = await import("./api/early-access.js");
            const hasAccess = await EarlyAccessAPI.userHasAccess();
            this._hasEarlyAccess = hasAccess;
            this._earlyAccessChecked = true;
            this._earlyAccessCheckTime = now;
            this.notifyEarlyAccessListeners(hasAccess);

            return hasAccess;
          }
        } catch (retryError) {
          console.error("❌ Token refresh and retry failed:", retryError);
        }

        // Only set to false if we still get 403 after token refresh (true no access)
        if (error.message.includes("403")) {
          this._hasEarlyAccess = false;
          this._earlyAccessChecked = true;
          this._earlyAccessCheckTime = now;
          this.notifyEarlyAccessListeners(false);
          return false;
        }
      }

      // For other errors (network, timeout, transient issues), keep existing status
      // Don't change access state on network errors - user might already have valid access

      return this._earlyAccessChecked ? this._hasEarlyAccess : false;
    }
  }

  hasEarlyAccess(): boolean {
    return this._hasEarlyAccess;
  }

  // Early access listeners
  onEarlyAccessChanged(callback: (hasAccess: boolean) => void): () => void {
    this.earlyAccessListeners.push(callback);

    // Return unsubscribe function
    return () => {
      const index = this.earlyAccessListeners.indexOf(callback);
      if (index > -1) {
        this.earlyAccessListeners.splice(index, 1);
      }
    };
  }

  private notifyEarlyAccessListeners(hasAccess: boolean): void {
    this.earlyAccessListeners.forEach((callback) => callback(hasAccess));
  }

  async refreshEarlyAccessStatus(): Promise<void> {
    await this.checkEarlyAccess(true);
  }

  // Token refresh management
  private setupTokenRefreshInterval(): void {
    this.clearTokenRefreshInterval();

    this.tokenRefreshInterval = window.setInterval(() => {
      this.refreshTokenSilently();
    }, this.TOKEN_REFRESH_INTERVAL);
  }

  private clearTokenRefreshInterval(): void {
    if (this.tokenRefreshInterval) {
      clearInterval(this.tokenRefreshInterval);
      this.tokenRefreshInterval = undefined;
    }
  }

  private async refreshTokenSilently(): Promise<void> {
    if (!this.currentUser) return;

    try {
      await this.getFreshIdToken();
    } catch (error) {
      console.error("❌ Silent token refresh failed:", error);
    }
  }

  // Attempt to recover from auth failure
  async attemptTokenRecovery(): Promise<boolean> {
    if (!this.currentUser) return false;

    try {
      const freshToken = await this.getFreshIdToken();
      if (freshToken) {
        return true;
      }
      return false;
    } catch (error) {
      console.error("❌ Token recovery failed:", error);
      return false;
    }
  }
}

// Export singleton instance
export const authService = AuthService.getInstance();
