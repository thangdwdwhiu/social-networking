import { redirect } from "next/navigation";
import authService from "@/services/auth.service";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";

type ApiOptions = RequestInit & {
  cookie?: string;
};

const configuredApiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim();

/**
 * Địa chỉ API được quyết định lúc chạy (runtime) thay vì nhúng cứng lúc build.
 * - Nếu cấu hình là đường dẫn tương đối (vd: /api/v1) thì trình duyệt gọi cùng origin
 *   qua reverse proxy, còn lúc render phía server thì gọi thẳng backend nội bộ.
 * - Nếu cấu hình là URL tuyệt đối thì dùng nguyên giá trị đó.
 * Nhờ vậy đổi tên miền Cloudflare Tunnel không cần build lại frontend.
 */
export const resolveApiBaseUrl = (): string => {
  if (!configuredApiBaseUrl) {
    return typeof window === "undefined"
      ? process.env.API_INTERNAL_URL || "http://127.0.0.1:8080/api/v1"
      : "/api/v1";
  }

  if (configuredApiBaseUrl.startsWith("/")) {
    return typeof window === "undefined"
      ? process.env.API_INTERNAL_URL || "http://127.0.0.1:8080/api/v1"
      : configuredApiBaseUrl;
  }

  return configuredApiBaseUrl;
};

const api = async <T>(
  endpoint: string,
  options?: ApiOptions
): Promise<T> => {

  const headers = new Headers(
    options?.headers ?? (!(options?.body instanceof FormData) ? {
      "Content-Type": "application/json",
    } : {})
  );

  if (options?.cookie) {
    headers.set("cookie", options.cookie);
  }

  const response = await fetch(
    `${resolveApiBaseUrl()}${endpoint}`,
    {
      credentials: "include",
      headers,
      ...options,
    }
  );



  let data = null;

  const contentType = response.headers.get("content-type");

  if (contentType?.includes("application/json")) {
    data = await response.json();
  }

  // Debug log

  if(response.status === 401 && data?.code === "INVALID_SESSION") {
    if (endpoint !== "/users/logout") {
      if (typeof window !== "undefined") {
        try {
          await authService.logout();
        } catch (error) {
          console.error("Logout failed during invalid session handling", error);
        }
        localStorage.removeItem("user");
        localStorage.removeItem("token");
        document.cookie = getExpiredCookieHeader(CLIENT_AUTH_COOKIE);
        document.cookie = getExpiredCookieHeader(LEGACY_AUTH_COOKIE);
        window.location.href = "/auth?clear=1";
        return new Promise(() => {});
      } else {
        redirect("/auth?clear=1");
      }
    }
  }
  if (!response.ok) {
    throw new Error(data?.message || "Something went wrong");
  }

  return data as T;
};

export default api;
