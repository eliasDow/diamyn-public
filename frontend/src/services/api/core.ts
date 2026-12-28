import { API_CONFIG } from "../../constants.js";
import { auth } from "../../config/firebase.js";
import { HttpError, fetchWithTimeout, requireSuccess, retry } from "./http.js";

interface ApiRequestOptions extends RequestInit {
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number;
}

function describeFailure(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 401) return "Authentication failed. Sign in again.";
    if (error.status === 403) return "You don't have access to this resource.";
    if (error.status === 429) return "Too many requests. Try again shortly.";
    if (error.status >= 500) return "Server error. Try again shortly.";
    return error.message;
  }
  if (error instanceof Error && /timed out|timeout/i.test(error.message))
    return "Request timed out. Try again.";
  if (error instanceof TypeError)
    return "Connection failed. Check your network.";
  return "Could not complete the request. Try again.";
}

export class ApiCore {
  static async authenticatedFetch(
    url: string,
    options: ApiRequestOptions = {},
  ): Promise<Response> {
    const {
      timeout = API_CONFIG.TIMEOUT_MS,
      maxRetries = 0,
      retryDelay = 1000,
      ...init
    } = options;
    const user = auth?.currentUser;
    try {
      if (!user) throw new HttpError(401);
      const send = async (refresh: boolean) => {
        const token = await user.getIdToken(refresh);
        if (!token || auth?.currentUser !== user) throw new HttpError(401);
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return fetchWithTimeout(url, { ...init, headers }, timeout);
      };
      return await retry(
        async () => {
          let response = await send(false);
          if (response.status === 401) response = await send(true);
          return requireSuccess(response);
        },
        (init.method ?? "GET").toUpperCase() === "GET" ? maxRetries : 0,
        retryDelay,
      );
    } catch (cause) {
      if (init.signal?.aborted) throw init.signal.reason ?? cause;
      const error = new Error(describeFailure(cause));
      Object.defineProperty(error, "cause", { value: cause });
      throw error;
    }
  }
}
