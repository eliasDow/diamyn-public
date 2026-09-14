import { OFFICE_CONFIG } from "../../config/office.js";

export interface WebViewPort {
  addEventListener(
    event: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
  removeEventListener(
    event: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
  postMessage(message: unknown): void;
}

const responseTypes: Record<string, string> = {
  DETECT_TABLES: "TABLES_DETECTED",
  INSERT_AT_SELECTION: "INSERTED_AT_SELECTION",
  UPDATE_TABLE: "TABLE_UPDATED",
  UPDATE_TEXT_SHAPE: "TEXT_SHAPE_UPDATED",
  INSERT_CHART_DATA: "CHART_DATA_INSERTED",
};

/** Request IDs isolate concurrent replies and discard late replies after a timeout. */
export class ComBridge {
  constructor(
    private readonly port: () => WebViewPort | undefined = () =>
      window.chrome?.webview,
    private readonly timeoutMs: number = OFFICE_CONFIG.COM_MESSAGE_TIMEOUT,
  ) {}

  request<T>(type: string, data: unknown = {}): Promise<T> {
    const port = this.port();
    if (!port)
      return Promise.reject(
        new Error(OFFICE_CONFIG.MESSAGES.COM_NOT_AVAILABLE),
      );
    const requestId = crypto.randomUUID();
    const expectedType =
      responseTypes[type] ?? (type.startsWith("GET_") ? type.slice(4) : type);

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        port.removeEventListener("message", receive);
      };
      const receive = (event: { data: unknown }) => {
        let message: unknown = event.data;
        if (typeof message === "string") {
          try {
            message = JSON.parse(message);
          } catch {
            return;
          }
        }
        if (
          !message ||
          typeof message !== "object" ||
          !("requestId" in message) ||
          message.requestId !== requestId ||
          !("type" in message)
        )
          return;
        if (message.type !== expectedType && message.type !== "ERROR") return;
        cleanup();
        if (message.type === "ERROR") {
          reject(
            new Error(
              "message" in message && typeof message.message === "string"
                ? message.message
                : "Office operation failed",
            ),
          );
        } else if ("data" in message) {
          resolve(message.data as T);
        } else {
          reject(new Error("Office response is missing data"));
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`${OFFICE_CONFIG.MESSAGES.COM_TIMEOUT}: ${type}`));
      }, this.timeoutMs);
      try {
        port.addEventListener("message", receive);
        port.postMessage({ requestId, type, data });
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }
}
