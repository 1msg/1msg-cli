export const EXIT_OK = 0;
const EXIT_USAGE = 1;
export const EXIT_API_4XX = 2;
const EXIT_API_5XX = 3;
const EXIT_NETWORK = 4;
const EXIT_NOT_CONFIGURED = 5;

export class CliExit extends Error {
  readonly exitCode: number;
  constructor(exitCode: number, message = '') {
    super(message);
    this.name = 'CliExit';
    this.exitCode = exitCode;
  }
}

export class UsageError extends Error {
  readonly exitCode = EXIT_USAGE;
  readonly see: string | undefined;
  constructor(message: string, see?: string) {
    super(message);
    this.name = 'UsageError';
    this.see = see;
  }
}

export class NotConfiguredError extends Error {
  readonly exitCode = EXIT_NOT_CONFIGURED;
  constructor(message = 'no channel configured — run 1msg init') {
    super(message);
    this.name = 'NotConfiguredError';
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly rawBody: string;
  readonly jsonBody: unknown;
  constructor(status: number, rawBody: string, jsonBody: unknown, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.rawBody = rawBody;
    this.jsonBody = jsonBody;
  }

  get exitCode(): number {
    return this.status >= 500 ? EXIT_API_5XX : EXIT_API_4XX;
  }
}

class NetworkError extends Error {
  readonly exitCode = EXIT_NETWORK;
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

export function usage(message: string, see?: string): never {
  throw new UsageError(message, see);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Prefer structured upstream error details, then a short raw body; avoid dumping large response payloads into CLI errors. */
function extractErrorMessage(jsonBody: unknown, rawBody: string): string {
  if (isRecord(jsonBody) && typeof jsonBody.error === 'string' && jsonBody.error.trim()) {
    return jsonBody.error;
  }
  if (
    isRecord(jsonBody) &&
    isRecord(jsonBody.response) &&
    typeof jsonBody.response.error === 'string'
  ) {
    return jsonBody.response.error;
  }
  const trimmed = rawBody.trim();
  if (trimmed && trimmed.length < 400) return trimmed;
  return `request failed`;
}

/** Read an HTTP error response body without letting a secondary read failure hide the status. */
async function apiErrorFromResponse(response: {
  status: number;
  text?: () => Promise<string>;
}): Promise<ApiError> {
  let rawBody = '';
  try {
    if (typeof response.text === 'function') {
      rawBody = await response.text();
    }
  } catch {
    rawBody = '';
  }
  let jsonBody: unknown;
  try {
    jsonBody = rawBody ? JSON.parse(rawBody) : undefined;
  } catch {
    jsonBody = undefined;
  }
  return new ApiError(response.status, rawBody, jsonBody, extractErrorMessage(jsonBody, rawBody));
}

/** Detect transport failures from the error name, message and cause. */
function networkErrorFrom(error: unknown): NetworkError | undefined {
  const err = error instanceof Error ? error : new Error(String(error));
  const cause = isRecord(error) ? error.cause : undefined;
  const causeMsg =
    cause instanceof Error
      ? cause.message
      : isRecord(cause) && typeof cause.message === 'string'
        ? cause.message
        : '';
  const combined = `${err.name || ''} ${err.message || String(error)} ${causeMsg}`.toLowerCase();
  if (
    err.name === 'FetchError' ||
    /enotfound|econnrefused|econnreset|etimedout|network|fetch failed|socket/.test(combined)
  ) {
    return new NetworkError(err.message || 'network error');
  }
  return undefined;
}

/** Translate SDK and transport failures into stable CLI error classes while retaining HTTP status and response details. */
export async function normalizeThrown(error: unknown): Promise<Error> {
  if (
    error instanceof UsageError ||
    error instanceof NotConfiguredError ||
    error instanceof ApiError ||
    error instanceof NetworkError ||
    error instanceof CliExit
  ) {
    return error;
  }

  if (isRecord(error) && isRecord(error.response) && typeof error.response.status === 'number') {
    return apiErrorFromResponse(
      error.response as {
        status: number;
        text?: () => Promise<string>;
      },
    );
  }

  return networkErrorFrom(error) ?? (error instanceof Error ? error : new Error(String(error)));
}

/** Return an actionable token hint only for authentication failures; other errors keep their original explanation. */
export function hintFor(error: Error): string | undefined {
  if (error instanceof ApiError && error.status === 401) {
    return 'set ONE_MSG_TOKEN or run `1msg init`';
  }
  return undefined;
}
