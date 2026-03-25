import axios from "axios";

import { clearAuthSession, getAccessToken } from "./authStorage";

function buildApiBaseUrl() {
  const raw = import.meta.env.VITE_API_BASE_URL ?? "/api";
  const normalized = raw.endsWith("/") ? raw.slice(0, -1) : raw;
  if (normalized === "/api") {
    return normalized;
  }
  return normalized.endsWith("/api") ? normalized : `${normalized}/api`;
}

export const apiClient = axios.create({
  baseURL: buildApiBaseUrl(),
  timeout: 10000,
});

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url ?? "");
    const hasToken = Boolean(getAccessToken());
    const isAuthRequest = requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");

    if (status === 401 && hasToken && !isAuthRequest) {
      clearAuthSession();
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const nextLocation = `/login?expired=1&from=${encodeURIComponent(currentPath)}`;
      if (window.location.pathname !== "/login") {
        window.location.assign(nextLocation);
      }
    }

    return Promise.reject(error);
  },
);

export function extractApiError(error, fallbackMessage) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (detail && typeof detail === "object" && typeof detail.message === "string") {
    return detail.message;
  }
  if (Array.isArray(detail)) {
    const firstDetail = detail[0];
    if (typeof firstDetail === "string") {
      return detail.join("；");
    }
    if (firstDetail && typeof firstDetail === "object") {
      const location = Array.isArray(firstDetail.loc) ? firstDetail.loc.join(" / ") : "";
      const message = typeof firstDetail.msg === "string" ? firstDetail.msg : "请求参数不正确";
      return location ? `${location}：${message}` : message;
    }
  }
  return fallbackMessage;
}
