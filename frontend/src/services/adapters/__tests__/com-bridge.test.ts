import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComBridge, type WebViewPort } from "../com-bridge.js";

function harness() {
  const listeners = new Set<(event: { data: unknown }) => void>();
  const postMessage = vi.fn();
  const port: WebViewPort = {
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
    postMessage,
  };
  const receive = (data: unknown) =>
    [...listeners].forEach((listener) => listener({ data }));
  return {
    bridge: new ComBridge(() => port, 1000),
    postMessage,
    receive,
    listeners,
  };
}
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Office bridge protocol", () => {
  it("correlates concurrent responses even when they arrive out of order", async () => {
    const h = harness();
    const first = h.bridge.request("GET_PRESENTATION_INFO");
    const second = h.bridge.request("GET_PRESENTATION_INFO");
    const [a, b] = h.postMessage.mock.calls.map(
      ([message]) => message.requestId,
    );
    h.receive({
      requestId: b,
      type: "PRESENTATION_INFO",
      data: { name: "Second" },
    });
    h.receive(
      JSON.stringify({
        requestId: a,
        type: "PRESENTATION_INFO",
        data: { name: "First" },
      }),
    );
    expect(await first).toEqual({ name: "First" });
    expect(await second).toEqual({ name: "Second" });
    expect(h.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores malformed, unsolicited, and mismatched response types", async () => {
    const h = harness();
    const result = h.bridge.request("UPDATE_TABLE", { data: [["1"]] });
    const requestId = h.postMessage.mock.calls[0][0].requestId;
    h.receive("{broken");
    h.receive(null);
    h.receive({ type: "TABLE_UPDATED", data: {} });
    h.receive({ requestId, type: "PRESENTATION_INFO", data: {} });
    expect(h.listeners.size).toBe(1);
    h.receive({ requestId, type: "TABLE_UPDATED", data: { success: true } });
    expect(await result).toEqual({ success: true });
  });

  it("cleans up on timeouts and does not consume late replies", async () => {
    const h = harness();
    const first = expect(
      h.bridge.request("GET_PRESENTATION_INFO"),
    ).rejects.toThrow("timed out");
    const oldId = h.postMessage.mock.calls[0][0].requestId;
    await vi.advanceTimersByTimeAsync(1000);
    await first;
    expect(h.listeners.size).toBe(0);
    const next = h.bridge.request("GET_PRESENTATION_INFO");
    h.receive({ requestId: oldId, type: "PRESENTATION_INFO", data: "late" });
    expect(h.listeners.size).toBe(1);
    h.receive({
      requestId: h.postMessage.mock.calls[1][0].requestId,
      type: "PRESENTATION_INFO",
      data: "current",
    });
    expect(await next).toBe("current");
  });

  it("rejects correlated errors and releases listeners", async () => {
    const h = harness();
    const result = expect(h.bridge.request("UPDATE_TABLE")).rejects.toThrow(
      "Document closed",
    );
    h.receive({
      requestId: h.postMessage.mock.calls[0][0].requestId,
      type: "ERROR",
      message: "Document closed",
    });
    await result;
    expect(h.listeners.size).toBe(0);
  });

  it("cleans up synchronous postMessage failures", async () => {
    const h = harness();
    h.postMessage.mockImplementation(() => {
      throw new Error("Host gone");
    });
    await expect(h.bridge.request("GET_PRESENTATION_INFO")).rejects.toThrow(
      "Host gone",
    );
    expect(h.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails immediately when the host is absent", async () => {
    await expect(
      new ComBridge(() => undefined).request("GET_PRESENTATION_INFO"),
    ).rejects.toThrow("not available");
  });
});
