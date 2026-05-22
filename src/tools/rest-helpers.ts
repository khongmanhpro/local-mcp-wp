import type { RestApiResult } from "../adapters/rest-api.adapter.js";
import { textResponse } from "./tool-response.js";

export function missingCredentialsResponse() {
  return textResponse(
    {
      error:
        "REST API not configured - set WP_REST_USER and WP_REST_APP_PASSWORD in the MCP server env",
    },
    true,
  );
}

export function mapRestError(result: RestApiResult): string {
  if (result.status === 401) return "Invalid credentials - check WP_REST_APP_PASSWORD";
  if (result.status === 403) return "Permission denied - check Application Password scope";
  if (result.status === 404) return "Resource not found";
  if (result.error) return result.error;
  return `HTTP ${result.status}`;
}
