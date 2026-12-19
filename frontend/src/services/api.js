const base = import.meta.env.VITE_AWS_API || "/local";
export const aws = base != "/local";
export async function api(path, method = "GET", data) {
  if (aws && !base.startsWith("https://")) throw Error("AWS requires HTTPS");
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(aws ? { Authorization: "Bearer " + sessionStorage.token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(30000),
  });
  const value = await res
    .json()
    .catch(() => ({ error: "Backend unavailable" }));
  if (!res.ok || value.error)
    throw Error(value.error || value.message || "Request failed");
  return value;
}
