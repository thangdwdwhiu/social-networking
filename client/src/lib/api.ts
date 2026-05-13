const api = async <T> (
  endpoint: string,
  options?: RequestInit
): Promise<T> => {

  const response = await fetch(

    `${process.env.NEXT_PUBLIC_API_URL}${endpoint}`,

    {
      credentials: "include",

      headers: {
        "Content-Type":
          "application/json",
      },

      ...options,
    }
  );

  // parse data
  const data = await response.json();

  // nếu request fail
  if (!response.ok) {

    throw new Error(
      data.message || "Something went wrong"
    );
  }

  return data;
};

export default api;