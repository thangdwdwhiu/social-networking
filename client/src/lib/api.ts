import { redirect } from "next/navigation";
import authService from "@/services/auth.service";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";

type ApiOptions = RequestInit & {
  cookie?: string;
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
    `${process.env.NEXT_PUBLIC_API_URL}${endpoint}`,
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
  console.log(`API ${endpoint}: status=${response.status}, data=`, data);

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
