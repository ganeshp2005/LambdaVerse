const endpoint = (import.meta.env.VITE_FILES_API || "/api").replace(/\/$/, "");
export const cloud = endpoint !== "/api";
let token = "";
export function setToken(value) {
  token = value.trim();
}

export async function request(path, method = "GET", data) {
  if (cloud && (!endpoint.startsWith("https://") || !token))
    throw Error("An HTTPS endpoint and an authorized token are required.");
  const headers = {};
  if (cloud) headers.Authorization = "Bearer " + token;
  if (data) headers["Content-Type"] = "application/json";
  const response = await fetch(endpoint + path, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(30000),
    cache: "no-store",
    redirect: "error",
  });
  if (response.ok && path.endsWith("/file")) return response.blob();
  const json = await response
    .json()
    .catch(() => ({ error: "Invalid response. Check the file server." }));
  if (!response.ok || (json.error && !json.state))
    throw Error(json.error || json.message || "Request failed.");
  return json;
}

export function saveAs(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(Error("File could not be read."));
    reader.readAsDataURL(file);
  });
}

export function sample() {
  return new File(
    [
      "Product, City, Units\nNotebook, Chennai, 12\n Pen, Pune, 40\nNotebook,Chennai,12\n\nMarker, Delhi, 18\nPen,Pune,40\nFolder, Mumbai, 25\n",
    ],
    "inventory.csv",
    { type: "text/csv" },
  );
}
