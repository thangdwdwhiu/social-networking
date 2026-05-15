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

  if (!response.ok) {
    throw new Error(data?.message || "Something went wrong");
  }

  return data as T;
};

export default api;