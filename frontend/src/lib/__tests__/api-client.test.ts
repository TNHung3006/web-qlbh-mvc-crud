import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, ApiError, buildQueryString } from "@/lib/api-client";

describe("apiClient", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("unwraps ApiResponse<T> and sends credentials include", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { id: 1, name: "Trà xanh" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    globalThis.fetch = fetchMock;

    const data = await apiClient.get<{ id: number; name: string }>("/api/v1/products/1");
    expect(data).toEqual({ id: 1, name: "Trà xanh" });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/products/1",
      expect.objectContaining({ credentials: "include", method: "GET" })
    );
  });

  it("parses RFC 7807 ProblemDetails into ApiError", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 400,
          title: "Yêu cầu không hợp lệ",
          detail: "Số lượng tồn kho không đủ.",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/problem+json; charset=utf-8" },
        }
      )
    );

    await expect(apiClient.post("/api/v1/orders", {})).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      message: "Số lượng tồn kho không đủ.",
    });
  });

  it("deduplicates concurrent 401 refresh requests (single-flight) and retries once", async () => {
    let refreshCalls = 0;
    const attemptCount = new Map<string, number>();
    const refreshGate = Promise.withResolvers<Response>();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/v1/auth/refresh") {
        refreshCalls += 1;
        return refreshGate.promise;
      }

      const count = (attemptCount.get(url) ?? 0) + 1;
      attemptCount.set(url, count);
      if (count === 1) {
        return new Response(JSON.stringify({ status: 401, detail: "Expired" }), {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        });
      }

      return new Response(JSON.stringify({ success: true, data: { url } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const p1 = apiClient.get<{ url: string }>("/api/v1/orders");
    const p2 = apiClient.get<{ url: string }>("/api/v1/auth/me");

    // Allow both initial 401 responses to settle before releasing the single refresh gate.
    await Promise.resolve();
    await Promise.resolve();
    refreshGate.resolve(
      new Response(JSON.stringify({ success: true, data: { id: 1 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const [r1, r2] = await Promise.all([p1, p2]);

    expect(refreshCalls).toBe(1);
    expect(r1.url).toBe("/api/v1/orders");
    expect(r2.url).toBe("/api/v1/auth/me");
  });

  it("skips token refresh on /api/v1/auth/login 401", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 401, detail: "Sai mật khẩu." }), {
        status: 401,
        headers: { "Content-Type": "application/problem+json" },
      })
    );
    globalThis.fetch = fetchMock;

    try {
      await apiClient.post("/api/v1/auth/login", { username: "a", password: "b" });
      expect.unreachable("Should throw ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(401);
      expect((error as ApiError).message).toBe("Sai mật khẩu.");
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("builds query string ignoring empty values", () => {
    expect(
      buildQueryString({ page: 1, search: "trà", empty: "", missing: undefined, nil: null, onSale: true })
    ).toBe("?page=1&search=tr%C3%A0&onSale=true");
    expect(buildQueryString({ a: undefined, b: "" })).toBe("");
  });
});
