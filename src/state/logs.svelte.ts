import { isoDate } from '@/domain/dates';
import { ApiError, fetchLogs } from '@/lib/api';
import type { DaySummary } from '@/types/baby-log';

type Fetch = typeof fetchLogs;

interface Access {
  token(): string | null;
  expire(): void;
}

/** Days fetched again on a refresh. Older ones rarely change. */
const RECENT_DAYS = 7;

/**
 * The logs, as one growing stretch of days that ends today. The visible range is loaded first and older days
 * are added in front of it, so changing the range later needs no network.
 */
export class Logs {
  days = $state.raw<DaySummary[]>([]);
  /** First day number asked for and received. Infinity until the first load. */
  loadedFrom = $state(Infinity);
  loading = $state(false);
  failed = $state(false);

  private wanted = Infinity;
  private loadedTo = -Infinity;
  private running: Promise<void> | null = null;

  constructor(
    private readonly access: Access,
    private readonly fetch: Fetch = fetchLogs,
  ) {}

  /** Makes sure every day from `from` to `today` is loaded. */
  ensure(from: number, today: number): Promise<void> {
    this.wanted = Math.min(this.wanted, from);
    this.running ??= this.run(today).finally(() => (this.running = null));
    return this.running;
  }

  /** Fetches the latest days again, then anything still missing. */
  refresh(today: number): Promise<void> {
    if (this.loadedFrom === Infinity) return this.ensure(this.wanted, today);
    this.running ??= this.update(today).finally(() => (this.running = null));
    return this.running;
  }

  private async update(today: number) {
    // Start from the last day received, so a tab left open for weeks has no gap.
    const from = Math.max(this.loadedFrom, Math.min(today, this.loadedTo) - RECENT_DAYS);
    if (await this.load(from, today)) await this.run(today);
  }

  private async run(today: number) {
    while (this.wanted < this.loadedFrom) {
      this.loading = true;
      const from = this.wanted;
      const to = this.loadedFrom === Infinity ? today : this.loadedFrom - 1;
      if (!(await this.load(from, to))) break;
      this.loadedFrom = from;
    }
    this.loading = false;
  }

  private async load(from: number, to: number): Promise<boolean> {
    const accessToken = this.access.token();
    if (!accessToken) return false;
    this.failed = false;
    try {
      const fresh = await this.fetch({ from: isoDate(from), to: isoDate(to), accessToken });
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local lookup, never read by a component
      const byDate = new Map(this.days.map((day) => [day.date, day]));
      for (const day of fresh) byDate.set(day.date, day);
      this.loadedTo = Math.max(this.loadedTo, to);
      this.days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) this.access.expire();
      else this.failed = true;
      return false;
    }
  }
}
