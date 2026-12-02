const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function ensureCsrfCookie(): Promise<string | null> {
  let token = getCookie("csrftoken");
  if (!token) {
    const res = await fetch(`${API_BASE}/auth/csrf/`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      token = data.csrfToken || getCookie("csrftoken");
    }
  }
  return token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrf = await ensureCsrfCookie();
    if (csrf) {
      headers.set("X-CSRFToken", csrf);
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const data = await res.json();
      if (data.detail) {
        msg = data.detail;
      } else if (typeof data === "object") {
        const firstVal = Object.values(data)[0];
        if (Array.isArray(firstVal)) msg = String(firstVal[0]);
        else if (typeof firstVal === "string") msg = firstVal;
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(msg, res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function getExportUrl(path: string): string {
  return `${API_BASE}${path}`;
}
