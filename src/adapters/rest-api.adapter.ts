export interface RestApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export class RestApiAdapter {
  private readonly headers: Record<string, string>;

  constructor(
    private readonly baseUrl: string,
    user: string,
    appPassword: string,
  ) {
    const token = Buffer.from(`${user}:${appPassword}`).toString("base64");
    this.headers = {
      Authorization: `Basic ${token}`,
      "Content-Type": "application/json",
    };
  }

  async get<T = unknown>(path: string): Promise<RestApiResult<T>> {
    return this.request<T>("GET", path);
  }

  async post<T = unknown>(path: string, body: unknown): Promise<RestApiResult<T>> {
    return this.request<T>("POST", path, body);
  }

  async put<T = unknown>(path: string, body: unknown): Promise<RestApiResult<T>> {
    return this.request<T>("PUT", path, body);
  }

  async delete<T = unknown>(path: string): Promise<RestApiResult<T>> {
    return this.request<T>("DELETE", path);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<RestApiResult<T>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: this.headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message = (data as { message?: string } | null)?.message ?? `HTTP ${response.status}`;
        return { ok: false, status: response.status, error: message };
      }

      return { ok: true, status: response.status, data: data as T };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return { ok: false, status: 0, error: "REST API request timed out after 15s" };
      }

      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, status: 0, error: message };
    } finally {
      clearTimeout(timeout);
    }
  }
}
