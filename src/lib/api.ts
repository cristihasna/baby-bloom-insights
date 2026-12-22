import { apiEnv } from '@/lib/env';
import type { DaySummary } from '@/types/baby-log';

interface ApiRequestOptions extends RequestInit {
  accessToken?: string;
}

interface ApiResponse<T> {
  items: T[];
}

function joinApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiEnv.baseUrl}${normalizedPath}`;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`[api] Request failed (${status}) for ${path}`);
    this.name = 'ApiError';
  }
}

export async function apiFetch(path: string, options: ApiRequestOptions = {}) {
  const { accessToken, headers, ...init } = options;

  const requestHeaders = new Headers(headers);

  if (accessToken) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`);
  }

  if (!requestHeaders.has('Accept')) {
    requestHeaders.set('Accept', 'application/json');
  }

  const response = await fetch(joinApiUrl(path), {
    ...init,
    headers: requestHeaders,
  });

  if (!response.ok) {
    throw new ApiError(response.status, path);
  }

  return response;
}

interface FetchLogsParams {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  accessToken: string;
}

// The API rejects ranges longer than 366 days, so long ranges are split into windows.
const MAX_WINDOW_DAYS = 300;

export function splitDateRange(from: string, to: string, maxDays = MAX_WINDOW_DAYS): Array<{ from: string; to: string }> {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const toUtc = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  const start = toUtc(from);
  const end = toUtc(to);
  const windows: Array<{ from: string; to: string }> = [];
  for (let cursor = start; cursor <= end; cursor += maxDays * DAY_MS) {
    windows.push({ from: fmt(cursor), to: fmt(Math.min(cursor + (maxDays - 1) * DAY_MS, end)) });
  }
  return windows.length > 0 ? windows : [{ from, to }];
}

export async function fetchLogs({ from, to, accessToken }: FetchLogsParams): Promise<DaySummary[]> {
  const windows = splitDateRange(from, to);

  const results = await Promise.all(
    windows.map(async (window) => {
      const query = new URLSearchParams({ from: window.from, to: window.to });
      const response = await apiFetch(`/logs?${query.toString()}`, {
        method: 'GET',
        accessToken,
      });
      return (await response.json()) as ApiResponse<DaySummary>;
    }),
  );

  const byDate = new Map<string, DaySummary>();
  for (const result of results) {
    for (const item of result.items) byDate.set(item.date, item);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
