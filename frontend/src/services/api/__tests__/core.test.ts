import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StorageService } from "../../storage.js";
import { ApiCore } from "../core.js";
import { HttpError, fetchWithTimeout, retry } from "../http.js";

const auth = vi.hoisted(() => ({
  isAuthenticated: vi.fn(),
  getIdToken: vi.fn(),
  getFreshIdToken: vi.fn(),
}));
vi.mock("../../auth.js", () => ({ AuthService: { getInstance: () => auth } }));
vi.mock("../../storage.js", () => ({
  StorageService: { getAuth: vi.fn(), setAuth: vi.fn(), clearAuth: vi.fn() },
}));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  auth.isAuthenticated.mockReturnValue(true);
  auth.getIdToken.mockResolvedValue("original-token");
  auth.getFreshIdToken.mockResolvedValue("refreshed-token");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function abortableFetch(
  _url: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const fail = () => reject(new DOMException("Aborted", "AbortError"));
    if (init?.signal?.aborted) fail();
    else init?.signal?.addEventListener("abort", fail, { once: true });
  });
}

describe("API authentication", () => {
  it("uses a current Firebase token and replaces stale caller authorization", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    await ApiCore.authenticatedFetch("/data", {
      headers: new Headers({ Authorization: "stale", "X-Trace": "test" }),
    });
    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get("Authorization")).toBe("Bearer original-token");
    expect(headers.get("X-Trace")).toBe("test");
  });

  it("refreshes a rejected token once before returning the response", async () => {
    const headers: string[] = [];
    fetchMock.mockImplementation(async (_url, options) => {
      headers.push(new Headers(options?.headers).get("Authorization")!);
      return new Response("{}", { status: headers.length === 1 ? 401 : 200 });
    });
    expect((await ApiCore.authenticatedFetch("/data")).ok).toBe(true);
    expect(headers).toEqual([
      "Bearer original-token",
      "Bearer refreshed-token",
    ]);
    expect(auth.getFreshIdToken).toHaveBeenCalledOnce();
  });

  it("clears rejected credentials and does not retry a 401", async () => {
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 401 }),
    );
    await expect(
      ApiCore.authenticatedFetch("/data", { maxRetries: 3 }),
    ).rejects.toThrow("Authentication failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(StorageService.clearAuth).toHaveBeenCalled();
  });

  it("does not trust a cached bearer token after sign-out", async () => {
    auth.isAuthenticated.mockReturnValue(false);
    vi.mocked(StorageService.getAuth).mockReturnValue("Bearer stale");
    await expect(ApiCore.authenticatedFetch("/data")).rejects.toThrow(
      "Authentication failed",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("supports explicit Basic credentials for the legacy admin flow", async () => {
    auth.isAuthenticated.mockReturnValue(false);
    vi.mocked(StorageService.getAuth).mockReturnValue("Basic fixture");
    expect(await ApiCore.getAuthHeader()).toBe("Basic fixture");
  });

  it("allows public requests without accessing authentication", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    await ApiCore.baseFetch("/public");
    expect(auth.isAuthenticated).not.toHaveBeenCalled();
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).has("Authorization"),
    ).toBe(false);
  });
});

describe("transport lifecycle", () => {
  it("times out and releases its timer", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(abortableFetch);
    const result = expect(fetchWithTimeout("/slow", {}, 1000)).rejects.toThrow(
      "timed out",
    );
    await vi.advanceTimersByTimeAsync(1000);
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("preserves caller cancellation instead of reporting a timeout", async () => {
    fetchMock.mockImplementation(abortableFetch);
    const controller = new AbortController();
    const result = expect(
      fetchWithTimeout("/slow", { signal: controller.signal }, 1000),
    ).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await result;
  });

  it("handles a signal cancelled before the request starts", async () => {
    fetchMock.mockImplementation(abortableFetch);
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchWithTimeout("/slow", { signal: controller.signal }, 1000),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("retries server failures with bounded exponential backoff", async () => {
    vi.useFakeTimers();
    const operation = vi
      .fn()
      .mockRejectedValueOnce(new HttpError(503))
      .mockResolvedValue("ok");
    const result = retry(operation, 2, 100);
    await vi.advanceTimersByTimeAsync(99);
    expect(operation).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe("ok");
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 403, 404, 422, 429])(
    "does not retry HTTP %i",
    async (status) => {
      const operation = vi
        .fn()
        .mockRejectedValue(new HttpError(status, "Request rejected"));
      await expect(retry(operation, 2, 0)).rejects.toMatchObject({ status });
      expect(operation).toHaveBeenCalledOnce();
    },
  );

  it("preserves HTTP status even when the server supplies its own error message", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"error":"Invalid table"}', { status: 422 }),
    );
    await expect(
      ApiCore.baseFetch("/data", { maxRetries: 2 }),
    ).rejects.toMatchObject({ cause: { status: 422 } });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("rejects invalid retry settings", async () => {
    await expect(retry(async () => 1, -1, 10)).rejects.toThrow(RangeError);
  });
});
