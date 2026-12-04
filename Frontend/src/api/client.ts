import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export const AUTH_SESSION_EXPIRED_EVENT = "auth:session-expired";

const handleSessionExpired = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
  const path = window.location.pathname;
  if (path.startsWith("/dashboard") || path.startsWith("/admin")) {
    window.location.href = "/login";
  }
};

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("access_token");
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/logout")
    ) {
      const hasSessionTokens =
        Boolean(localStorage.getItem("access_token")) ||
        Boolean(localStorage.getItem("refresh_token"));

      if (!hasSessionTokens) {
        return Promise.reject(error);
      }

      if (isRefreshing) {
        originalRequest._retry = true;
        return new Promise((resolve, reject) => {
          failedQueue.push({
            resolve: (token: string) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
              }
              resolve(apiClient(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem("refresh_token");
      if (!refreshToken) {
        processQueue(error, null);
        isRefreshing = false;
        handleSessionExpired();
        return Promise.reject(error);
      }

      try {
        const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
          refresh_token: refreshToken,
        });

        localStorage.setItem("access_token", data.access_token);
        if (data.refresh_token) {
          localStorage.setItem("refresh_token", data.refresh_token);
        }

        processQueue(null, data.access_token);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
        }
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        handleSessionExpired();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

interface ValidationErrorItem {
  msg?: unknown;
  loc?: Array<string | number>;
}

function formatValidationItem(item: unknown): string | null {
  if (typeof item === "string") {
    const trimmed = item.trim();
    return trimmed || null;
  }
  if (!item || typeof item !== "object") {
    return null;
  }
  const { msg, loc } = item as ValidationErrorItem;
  if (typeof msg !== "string" || !msg.trim()) {
    return null;
  }
  const cleanMsg = msg
    .trim()
    .replace(/^(Value error|Assertion failed),\s*/i, "");

  if (Array.isArray(loc) && loc.length > 0) {
    const fieldParts = loc
      .filter((part, idx) => !(idx === 0 && (part === "body" || part === "query" || part === "path")))
      .map((part) => String(part).replace(/_/g, " "));
    const fieldName = fieldParts[fieldParts.length - 1];
    if (fieldName && !cleanMsg.toLowerCase().includes(fieldName.toLowerCase())) {
      return `${fieldName}: ${cleanMsg}`;
    }
  }
  return cleanMsg;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as {
    response?: {
      data?: {
        detail?: unknown;
        message?: unknown;
      };
    };
    message?: unknown;
  };
  const detail = axiosErr?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = Array.from(
      new Set(
        detail
          .map(formatValidationItem)
          .filter((msg): msg is string => Boolean(msg)),
      ),
    );
    if (messages.length > 0) {
      return messages.join("; ");
    }
  } else if (detail && typeof detail === "object") {
    const formatted = formatValidationItem(detail);
    if (formatted) {
      return formatted;
    }
  }

  const dataMessage = axiosErr?.response?.data?.message;
  if (typeof dataMessage === "string" && dataMessage.trim()) {
    return dataMessage.trim();
  }

  return typeof axiosErr?.message === "string" &&
    axiosErr.message.trim() &&
    !axiosErr.message.startsWith("Request failed")
    ? axiosErr.message
    : fallback;
}
