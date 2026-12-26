import { html } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appStore, resetStore } from "../services/store.js";
import { fixture } from "../test/fixture.js";
import type { DiamynApp } from "./DiamynApp.js";
import "./DiamynApp.js";

const firebase = vi.hoisted(() => ({
  currentUser: { uid: "analyst", getIdToken: async () => "test-token" },
  listen: vi.fn(),
  signIn: vi.fn(),
}));
vi.mock("../config/firebase.js", () => ({ auth: firebase }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: firebase.listen,
  signInWithEmailAndPassword: firebase.signIn,
}));
vi.mock("../services/unified-office-service.js", () => ({
  UnifiedOfficeService: {
    initialize: async () => true,
    getPlatform: () => "browser",
  },
}));

const request = vi.fn<typeof fetch>();
let app: DiamynApp;
let notify: (user: typeof firebase.currentUser | null) => Promise<void>;

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", request);
  request.mockImplementation(async (url, options) => {
    expect(new Headers(options?.headers).get("Authorization")).toBe(
      "Bearer test-token",
    );
    switch (new URL(String(url)).pathname) {
      case "/userWorkspaces/fetch-or-create":
        return Response.json({ id: "quarterly" });
      case "/userWorkspaces/quarterly/files":
      case "/userWorkspaces/quarterly/tags":
        return Response.json([]);
      default:
        throw new Error(`Unexpected request: ${url}`);
    }
  });
  app = await fixture<DiamynApp>(html`<diamyn-app></diamyn-app>`);
  notify = firebase.listen.mock.calls[0][1];
});

afterEach(() => {
  resetStore();
  vi.unstubAllGlobals();
});

describe("task pane startup", () => {
  it("opens the signed-in user's workspace and loads files and tags once", async () => {
    await notify(firebase.currentUser);
    await app.updateComplete;
    expect(appStore.get().userWorkspaceId).toBe("quarterly");
    expect(app.renderRoot.querySelector("diamyn-chat-interface")).toBeTruthy();
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    expect(
      request.mock.calls.map(([url]) => new URL(String(url)).pathname).sort(),
    ).toEqual([
      "/userWorkspaces/fetch-or-create",
      "/userWorkspaces/quarterly/files",
      "/userWorkspaces/quarterly/tags",
    ]);
  });

  it("keeps the form available after a rejected sign-in", async () => {
    await notify(null);
    await app.updateComplete;
    const modal = app.renderRoot.querySelector("diamyn-auth-modal")!;
    firebase.signIn.mockRejectedValueOnce({ code: "auth/invalid-credential" });
    modal.shadowRoot!.querySelector("form")!.dispatchEvent(new Event("submit"));
    await vi.waitFor(() =>
      expect(
        modal.shadowRoot!.querySelector('[role="alert"]')?.textContent,
      ).toContain("email"),
    );
    expect(request).not.toHaveBeenCalled();
  });

  it("lets the user retry a failed workspace request", async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await notify(firebase.currentUser);
    await app.updateComplete;
    expect(app.renderRoot.querySelector("diamyn-chat-interface")).toBeNull();
    app.renderRoot
      .querySelector<HTMLButtonElement>('[role="alert"] button')!
      .click();
    await vi.waitFor(() =>
      expect(appStore.get().userWorkspaceId).toBe("quarterly"),
    );
  });

  it("ignores a workspace response that arrives after sign-out", async () => {
    let finish!: (response: Response) => void;
    request.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    const pending = notify(firebase.currentUser);
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
    await notify(null);
    finish(Response.json({ id: "stale" }));
    await pending;
    expect(appStore.get().userWorkspaceId).toBeNull();
    expect(app.renderRoot.querySelector("diamyn-auth-modal")).toBeTruthy();
  });
});
