import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayNumber } from '@/domain/dates';
import { eventsOf } from '@/domain/events';
import { ApiError } from '@/lib/api';
import { syntheticLog } from '@/test/fixtures';
import { Dashboard } from './dashboard.svelte';
import { Logs } from './logs.svelte';
import { Selection, SETTLE_MS } from './selection.svelte';
import { SettingsStore } from './settings.svelte';

const BIRTH = '2024-03-10';
const TODAY = '2025-04-20';
const data = syntheticLog(BIRTH, TODAY);
const today = dayNumber(TODAY);
type Request = { from: string; to: string };

/** A dashboard on a fake API. `respond` can throw to fail a request. */
function setup(respond: (request: Request) => void | Promise<void> = () => undefined, birthDate: string | null = BIRTH) {
  const requests: string[] = [];
  const access = { token: () => 'token' as string | null, expire: vi.fn() };
  const logs = new Logs(access, async ({ from, to }) => {
    requests.push(`${from}..${to}`);
    await respond({ from, to });
    return data.filter((d) => d.date >= from && d.date <= to);
  });
  localStorage.setItem('baby-log-settings', JSON.stringify({ birthDate }));
  return { view: new Dashboard(new SettingsStore(), logs), logs, access, requests };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(`${TODAY}T15:00:00`) });
});
afterEach(() => vi.useRealTimers());

describe('loading', () => {
  it('loads the week with its lookback, then the rest since birth', async () => {
    const { view, logs, requests } = setup();
    await view.start();
    expect(requests).toEqual(['2025-03-13..2025-04-20', '2024-03-10..2025-03-12']);
    expect(logs.loadedFrom).toBe(dayNumber(BIRTH));
    expect(view.model.days).toHaveLength(407);
  });
  it('stops at three months without a birth date and loads older days when asked', async () => {
    const { view, requests } = setup(undefined, null);
    await view.start();
    expect(requests.at(-1)).toBe('2025-01-20..2025-03-12');
    await view.show({ preset: 'custom', from: dayNumber('2024-12-01'), to: dayNumber('2024-12-10') });
    expect(requests).toHaveLength(3);
    expect(view.range.n).toBe(10);
  });
  it('waits for Retry after a failed first load', async () => {
    let down = true;
    const { view, logs, requests } = setup(() => {
      if (down) throw new Error('offline');
    });
    await view.start();
    expect([view.ready, logs.failed, requests.length]).toEqual([false, true, 1]);
    down = false;
    await view.retry();
    expect([view.ready, logs.failed, view.range.n]).toEqual([true, false, 7]);
  });
  it('keeps the week when the history fails, and Retry finishes the requested range', async () => {
    let down = true;
    const { view, logs } = setup(({ from }) => {
      if (down && from < '2025-03-01') throw new Error('offline');
    });
    await view.start();
    await view.show({ preset: 'all' });
    expect([view.range.n, view.waiting, logs.failed]).toEqual([7, true, true]);
    down = false;
    await view.retry();
    expect([view.range.n, view.waiting, logs.failed]).toEqual([407, false, false]);
  });
  it('clears a failed refresh on Retry', async () => {
    let down = false;
    const { view, logs } = setup(() => {
      if (down) throw new Error('offline');
    });
    await view.start();
    down = true;
    await view.resume();
    expect(logs.failed).toBe(true);
    down = false;
    await view.retry();
    expect(logs.failed).toBe(false);
  });
  it('signs out on 401', async () => {
    const { view, access } = setup(() => {
      throw new ApiError(401, '/logs');
    });
    await view.start();
    expect(access.expire).toHaveBeenCalledOnce();
  });
  it('leaves no gap when the tab returns weeks later', async () => {
    const { view, requests } = setup();
    await view.start();
    vi.setSystemTime(new Date('2025-05-20T09:00:00'));
    await view.resume();
    expect(requests.at(-1)).toBe('2025-04-13..2025-05-20');
  });
});

describe('ranges', () => {
  it.each([['week', 7], ['2weeks', 14], ['month', 30], ['3months', 91], ['all', 407]] as const)('%s has %i days and opens the newest', async (preset, n) => {
    const { view } = setup();
    await view.start();
    await view.show({ preset });
    expect(view.range.n).toBe(n);
    expect(view.day?.num).toBe(today);
  });
  it('keeps the selected day while history arrives', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { view } = setup(({ from }) => (from < '2025-03-01' ? gate : undefined));
    const started = view.start();
    await vi.waitFor(() => expect(view.ready).toBe(true));
    view.pick(today - 3);
    release();
    await started;
    expect(view.day?.num).toBe(today - 3);
  });
  it('steps through events and past both ends', async () => {
    const { view } = setup();
    await view.start();
    const events = eventsOf(view.day!);
    view.step(1);
    expect(view.shown.event?.key).toBe(events[0].key);
    view.step(1);
    expect(view.shown.event?.key).toBe(events[1].key);
    view.step(-1);
    view.step(-1);
    expect(view.shown.event).toBeNull();
    view.step(-1);
    expect(view.shown.event?.key).toBe(events.at(-1)!.key);
  });
});

describe('selection', () => {
  const day = (num: number) => ({ num, event: null });
  it('commits a tap after the cloth settles', () => {
    const s = new Selection();
    s.pick(1);
    s.open(day(5));
    expect([s.selected.num, s.target.num]).toEqual([1, 5]);
    vi.advanceTimersByTime(SETTLE_MS);
    expect([s.selected.num, s.peek]).toEqual([5, null]);
  });
  it('reverts a hover', () => {
    const s = new Selection();
    s.pick(1);
    s.hover(day(4));
    expect([s.selected.num, s.target.num]).toEqual([1, 4]);
    s.leave();
    expect(s.target.num).toBe(1);
  });
  it('drops a pending tap when a day is picked elsewhere', () => {
    const s = new Selection();
    s.open(day(5));
    s.pick(2);
    vi.advanceTimersByTime(SETTLE_MS * 2);
    expect(s.target.num).toBe(2);
  });
  it('keeps a hover that moved on during a pending tap', () => {
    const s = new Selection();
    s.open(day(5));
    s.hover(day(8));
    vi.advanceTimersByTime(SETTLE_MS);
    expect([s.selected.num, s.target.num]).toEqual([5, 8]);
  });
});

it('ignores broken stored settings', () => {
  localStorage.setItem('baby-log-settings', '{"birthDate":"soon","nightStartHour":99}');
  localStorage.setItem('baby-log-hidden-yarns', 'nonsense');
  const store = new SettingsStore();
  expect(store.current).toEqual({ birthDate: null, nightStartHour: 21, nightEndHour: 8 });
  expect(store.hidden).toEqual({});
});
