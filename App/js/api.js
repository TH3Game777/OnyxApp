// Comunicación con el servidor del PC.
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { timeout = 15000, ...options }, binary) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
      signal: controller.signal,
      headers: { ...(!binary && { "Content-Type": "application/json" }), ...options.headers },
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new ApiError(data.error || "HTTP " + response.status, response.status);
    }
    return await (binary ? response.blob() : response.json());
  } finally {
    clearTimeout(timer);
  }
}

export const api = (path, options = {}) => request(path, options, false);
export const fetchBlob = path => request(path, { timeout: 60000 }, true);
export const postJson = (path, body) => api(path, { method: "POST", body: JSON.stringify(body) });

/** Sube un adjunto como binario (sin base64). */
export async function uploadAttachment(id, blob, name, mime) {
  return api("/api/attachments/" + encodeURIComponent(id), {
    method: "PUT",
    timeout: 60000,
    body: blob,
    headers: { "Content-Type": mime, "X-File-Name": encodeURIComponent(name) },
  });
}
