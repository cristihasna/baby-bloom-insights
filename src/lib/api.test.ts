import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, ApiError, splitDateRange } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('splitDateRange', () => {
  it('keeps a short range whole', () => {
    expect(splitDateRange('2025-01-01', '2025-01-31')).toEqual([{ from: '2025-01-01', to: '2025-01-31' }]);
  });
  it('covers a long range without gaps or overlaps', () => {
    const windows = splitDateRange('2023-01-01', '2024-12-31');
    expect(windows).toHaveLength(3);
    expect(windows[0].from).toBe('2023-01-01');
    expect(windows[2].to).toBe('2024-12-31');
    windows.slice(1).forEach((w, i) => expect(Date.parse(w.from) - Date.parse(windows[i].to)).toBe(864e5));
  });
});

it('reports the status of a failed request', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 401 }));
  await expect(apiFetch('/logs')).rejects.toMatchObject({ status: 401 });
  await expect(apiFetch('/logs')).rejects.toBeInstanceOf(ApiError);
});
