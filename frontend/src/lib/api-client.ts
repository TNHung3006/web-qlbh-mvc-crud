import type { ApiResponse, ProblemDetails } from "@/types/api";

export class ApiError extends Error {
  public readonly status: number;
  public readonly errors?: string[];
  public readonly problem?: ProblemDetails;

  constructor(
    status: number,
    message: string,
    errors?: string[],
    problem?: ProblemDetails
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.problem = problem;
  }
}

const AUTH_SKIP_REFRESH_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
];

let refreshPromise: Promise<boolean> | null = null;

function shouldAttemptRefresh(url: string, hasRetried: boolean): boolean {
  if (hasRetried) {
    return false;
  }

  const pathname = url.split("?")[0];
  return !AUTH_SKIP_REFRESH_PATHS.some((skip) => pathname.endsWith(skip));
}

async function performSingleFlightRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

function flattenValidationErrors(
  errors: Record<string, string[]> | undefined
): string[] | undefined {
  if (!errors) {
    return undefined;
  }

  const list = Object.values(errors).flat().filter(Boolean);
  return list.length > 0 ? list : undefined;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";

  if (
    contentType.includes("json") ||
    contentType.includes("problem+json")
  ) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    try {
      const text = await response.text();
      if (text.trim()) {
        return new ApiError(response.status, text.trim());
      }
    } catch {
      // Ignore body read error and fall back to status text.
    }
  }

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;

    // ApiResponse<T> failure envelope
    if ("success" in obj && obj.success === false) {
      const message =
        typeof obj.message === "string" && obj.message.trim()
          ? obj.message
          : "Yêu cầu không thành công.";
      const errors = Array.isArray(obj.errors)
        ? obj.errors.filter((e): e is string => typeof e === "string")
        : undefined;
      return new ApiError(response.status, message, errors);
    }

    // RFC 7807 / RFC 9110 ProblemDetails or ASP.NET Core ValidationProblemDetails
    const problem = payload as ProblemDetails;
    const errors = flattenValidationErrors(problem.errors);
    const message =
      (typeof problem.detail === "string" && problem.detail.trim()) ||
      (errors && errors[0]) ||
      (typeof problem.title === "string" && problem.title.trim()) ||
      `Lỗi máy chủ (${response.status})`;

    return new ApiError(response.status, message, errors, problem);
  }

  return new ApiError(
    response.status,
    response.statusText || `Lỗi máy chủ (${response.status})`
  );
}

async function rawFetchWithRefresh(
  url: string,
  init: RequestInit,
  hasRetried = false
): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
  });

  if (response.status === 401 && shouldAttemptRefresh(url, hasRetried)) {
    const refreshed = await performSingleFlightRefresh();
    if (refreshed) {
      return rawFetchWithRefresh(url, init, true);
    }
  }

  return response;
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = init.body instanceof FormData;
  if (!isFormData && init.body != null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await rawFetchWithRefresh(url, {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    return undefined as T;
  }

  const body = (await response.json()) as ApiResponse<T> | T;
  if (
    body &&
    typeof body === "object" &&
    "success" in body &&
    typeof (body as ApiResponse<T>).success === "boolean"
  ) {
    const envelope = body as ApiResponse<T>;
    if (!envelope.success) {
      throw new ApiError(
        response.status,
        envelope.message || "Yêu cầu không thành công.",
        envelope.errors ?? undefined
      );
    }
    return envelope.data as T;
  }

  return body as T;
}

function extractFilenameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }

  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ""));
    } catch {
      return utf8Match[1].trim();
    }
  }

  const basicMatch = header.match(/filename=([^;]+)/i);
  if (basicMatch?.[1]) {
    return basicMatch[1].trim().replace(/^["']|["']$/g, "");
  }

  return null;
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | null | undefined>
): string {
  if (!params) {
    return "";
  }

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }

  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const apiClient = {
  get<T>(url: string, init?: RequestInit): Promise<T> {
    return request<T>(url, { ...init, method: "GET" });
  },

  post<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    return request<T>(url, {
      ...init,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  put<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    return request<T>(url, {
      ...init,
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  patch<T>(url: string, body?: unknown, init?: RequestInit): Promise<T> {
    return request<T>(url, {
      ...init,
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  delete<T>(url: string, init?: RequestInit): Promise<T> {
    return request<T>(url, { ...init, method: "DELETE" });
  },

  uploadFormData<T>(
    url: string,
    formData: FormData,
    init?: RequestInit
  ): Promise<T> {
    return request<T>(url, {
      ...init,
      method: init?.method ?? "POST",
      body: formData,
    });
  },

  async downloadBlob(
    url: string,
    fallbackFilename?: string
  ): Promise<{ blob: Blob; filename: string }> {
    const response = await rawFetchWithRefresh(url, { method: "GET" });
    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    const blob = await response.blob();
    const filename =
      extractFilenameFromDisposition(
        response.headers.get("content-disposition")
      ) ??
      fallbackFilename ??
      "download";

    return { blob, filename };
  },
};
